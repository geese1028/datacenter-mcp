import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { zipSync, unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { VERSION } from '../lib/core.js';

const paths = JSON.parse(
  execFileSync(process.execPath, ['scripts/check.js', '--list'], { encoding: 'utf8' }),
);
const dir = 'artifacts';
const root = 'plugins/dcfg-field-tools/';
const hashes = [];
mkdirSync(dir, { recursive: true });
function record(name) {
  const bytes = readFileSync(dir + '/' + name);
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
  console.log(name + ' · ' + bytes.length + ' bytes');
}
function bundle(output, files) {
  const content = Object.fromEntries(
    Object.entries(files).map(([path, source]) => [path, readFileSync(source)]),
  );
  const buffer = zipSync(content, { level: 8, mtime: new Date(2026, 0, 1, 0, 0, 0) });
  const unpacked = unzipSync(buffer);
  assert.deepEqual(Object.keys(unpacked), Object.keys(content));
  for (const [path, data] of Object.entries(unpacked)) assert.ok(content[path].equals(data));
  writeFileSync(dir + '/' + output, buffer);
  record(output);
}
function group(prefix) {
  return Object.fromEntries(
    paths.filter((x) => x.startsWith(prefix)).map((x) => [x.slice(prefix.length), x]),
  );
}
copyFileSync('index.html', dir + '/dcfg-field-tools.html');
bundle('dcfg-offline.zip', { 'dcfg-field-tools.html': 'index.html' });
bundle('dcfg-field-tools.zip', group(root));
bundle('dcfg-skills.zip', { ...group(root + 'skills/'), LICENSE: 'LICENSE' });
bundle('dcfg-examples.zip', { ...group('examples/'), LICENSE: 'LICENSE' });
writeFileSync(dir + '/SHA256SUMS.txt', hashes.join('\n') + '\n');
console.log('Verified bundles ' + VERSION);
