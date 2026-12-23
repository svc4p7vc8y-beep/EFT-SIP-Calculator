import { execFile } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { APP_VERSION } from '../src/react/data/app-version.js';

const run = promisify(execFile);
const origin = 'https://calc.eftsip.ru';
const transportCodes = new Set([6, 7, 28, 35, 52, 55, 56, 92]);

export function calculatorEntry(html) {
  const script = html.match(/<script\b[^>]*\bsrc=["'](?:\.\/|\/)(assets\/react-[\w-]+\.js)["']/i);
  if (!html.includes('React-калькулятор СИП-домов') || !script)
    throw new Error('Missing employee calculator title or application script');
  return script[1];
}

async function request(path) {
  const { stdout } = await run('curl', [
    '--disable', '--silent', '--show-error', '--fail', '--proto', '=https',
    '--ipv4', '--http1.1', '--connect-timeout', '7', '--max-time', '16',
    '--header', 'Cache-Control: no-cache', '--write-out',
    '\n%{http_code} connect=%{time_connect}s TLS=%{time_appconnect}s total=%{time_total}s',
    origin + path,
  ], { encoding: 'utf8', timeout: 20000 });
  const end = stdout.lastIndexOf('\n');
  const status = stdout.slice(end+1);
  console.log(path.split('?')[0], status);
  if (!status.startsWith('200 ')) throw new Error('Unexpected HTTP response '+status);
  return stdout.slice(0,end);
}

// A retry always checks the website again, without uploading or modifying any files.
export async function verifyBeget(expected, {get=request, wait=sleep, log=console.warn}={}) {
  if (!/^[a-f0-9]{40}$/.test(expected.revision) || expected.version !== APP_VERSION ||
      !/^assets\/react-[\w-]+\.js$/.test(expected.entry)) throw new Error('Invalid release identity');
  let networkOnly = true;
  const delays = [0, 3000, 8000];
  for (const [index, delay] of delays.entries()) {
    if (delay) await wait(delay);
    const query = '?revision='+expected.revision+'&probe='+Date.now()+'-'+index;
    let path = '/';
    try {
      // Check the unqualified URL used by employees, including its exact JS bundle.
      const entry = calculatorEntry(await get(path));
      if (entry !== expected.entry) throw new Error('Homepage still links to a different calculator build');
      path = '/build-info.json';
      let deployed;
      try {
        const body = await get(path+query);
        deployed = JSON.parse(body);
      } catch (error) {
        if (error instanceof SyntaxError) throw new Error('Invalid release metadata');
        throw error;
      }
      if (deployed?.revision !== expected.revision || deployed?.version !== expected.version)
        throw new Error('Beget is serving a different calculator build');
      return;
    } catch (error) {
      networkOnly &&= transportCodes.has(error.code);
      const reason = error.stderr?.trim() || error.message;
      log('Probe '+(index+1)+'/'+delays.length+' '+path+' failed: '+reason);
      if (index === delays.length-1)
        throw Object.assign(new Error('Could not verify '+path+': '+reason), {networkOnly});
    }
  }
}

async function main() {
  const { GITHUB_SHA, GITHUB_OUTPUT, RETRY_ENTRY } = process.env;
  const retry = process.argv[2] === '--retry';
  const expected = retry
    ? { revision:GITHUB_SHA, version:APP_VERSION, entry:RETRY_ENTRY }
    : { ...JSON.parse(readFileSync('dist/build-info.json','utf8')), entry:calculatorEntry(readFileSync('dist/index.html','utf8')) };
  if (expected.revision !== GITHUB_SHA) throw new Error('Unexpected build revision');
  try {
    await verifyBeget(expected);
    console.log('Verified Beget calculator version '+expected.version+' at '+expected.revision);
  } catch (error) {
    // Hand off only transport failures. Wrong content, TLS certificate errors
    // and unsuccessful checks on the second runner must fail the workflow.
    if (retry || !error.networkOnly || !GITHUB_OUTPUT) throw error;
    appendFileSync(GITHUB_OUTPUT, 'retry_entry='+expected.entry+'\n');
    console.log('::warning::Network unavailable on upload runner. Verification pending on a fresh runner.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
