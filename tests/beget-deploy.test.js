import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../src/react/data/app-version.js';
import { verifyBeget } from '../scripts/verify-beget.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const script = read('scripts/deploy-beget.sh');

test('production Beget transfers use pinned public-key SSH and the assigned directory', () => {
  for (const [file, target, key] of [
    ['beget', 'calculator', 'CALC'],
    ['beget-site', 'site', 'WEB'],
    ['beget-api-migrate', 'api', 'WEB'],
  ]) {
    const workflow = read('.github/workflows/' + file + '.yml');
    assert.match(workflow, /push:\s+branches: \[main\]/);
    assert.ok(workflow.includes("if: github.ref == 'refs/heads/main'"));
    assert.ok(workflow.includes('secrets.BEGET_' + key + '_DEPLOY_KEY'));
    assert.ok(workflow.includes('run: bash scripts/deploy-beget.sh ' + target));
    assert.doesNotMatch(workflow, /sshpass|SSH_PASSWORD|PreferredAuthentications=password/);
  }
  assert.match(script, /StrictHostKeyChecking=yes/);
  assert.match(script, /PreferredAuthentications=publickey/);
  assert.match(script, /BatchMode=yes/);
  assert.doesNotMatch(script, /--delete|ssh-keyscan/);
  assert.ok(script.includes("'*.local.php'"));
  assert.ok(script.includes('source=server/beget-api/'));
  assert.ok(script.includes("'api/*'"));
});

test('configuration checks do not apply migrations and the calculator checks the deployed SHA', () => {
  assert.ok(script.includes('mode=check'));
  assert.ok(read('.github/workflows/beget-api-migrate.yml').includes("if: steps.transfer.outputs.dry_run != 'true'"));
  const workflow = read('.github/workflows/beget.yml');
  assert.match(workflow, /run: node scripts\/verify-beget\.mjs\r?\n/);
  const retry=workflow.split('  retry-website-check:')[1];
  assert.match(retry,/needs\.build-and-deploy\.outputs\.retry_entry/);
  assert.match(retry,/node scripts\/verify-beget\.mjs --retry/);
  assert.doesNotMatch(retry,/secrets\.|deploy-beget\.sh/);
});

const expected = {version:APP_VERSION,revision:'a'.repeat(40),entry:'assets/react-QwE-A12.js'};
const root = '<title>ЭФТ — React-калькулятор СИП-домов</title><script type="module" crossorigin src="./'+expected.entry+'"></script>';
const body = JSON.stringify({version:APP_VERSION,revision:expected.revision});
const failure = code => Object.assign(new Error('curl error'),{code});
const probe = get => verifyBeget(expected,{get,wait:async()=>{},log:()=>{}});

test('HTTP verification recovers from timeout and TLS interruption, checking both endpoints together',async()=>{
  const results=[failure(28),root,failure(35),root,body];
  const attempts=[];
  await probe(async path=>{
    attempts.push(path);
    const value=results.shift();
    if(value instanceof Error)throw value;
    return value;
  });
  assert.deepEqual(attempts.map(p=>p.split('?')[0]),['/','/','/build-info.json','/','/build-info.json']);
  assert.notEqual(attempts[2],attempts[4]);
});

test('release check rejects stale versions, mismatched SHA, old JS, invalid HTML and metadata',async()=>{
  for(const [html,meta] of [
    [root,JSON.stringify({...expected,version:APP_VERSION-1})],
    [root,JSON.stringify({...expected,revision:'b'.repeat(40)})],
    [root.replace('QwE','old'),body],['maintenance',body],[root,'not json'],[root,'null'],
  ])await assert.rejects(probe(async path=>path==='/'?html:meta),{networkOnly:false});
});

test('only persistent transport failures can be handed to the second runner',async()=>{
  for (const [code,networkOnly] of [[28,true],[35,true],[6,true],[60,false],[22,false]]) {
    let count=0;
    await assert.rejects(probe(async()=>{count++;throw failure(code);}),{networkOnly});
    assert.equal(count,3);
  }
  let mixed=0;
  await assert.rejects(probe(async()=>{if(!mixed++)return 'wrong site';throw failure(28);}),{networkOnly:false});
});
