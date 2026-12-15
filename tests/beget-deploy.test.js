import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  assert.ok(script.includes("--exclude='*.local.php'"));
  assert.ok(script.includes('source=server/beget-api/ target=./api/'));
  assert.ok(script.includes("--exclude='/api/'"));
});

test('configuration checks do not apply migrations and the calculator checks the deployed SHA', () => {
  assert.ok(script.includes('options+=(--dry-run)'));
  assert.ok(read('.github/workflows/beget-api-migrate.yml').includes("if: steps.transfer.outputs.dry_run != 'true'"));
  assert.match(read('.github/workflows/beget.yml'), /deployed.revision!==expected.revision/);
});
