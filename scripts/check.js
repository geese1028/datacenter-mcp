import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { VERSION } from '../lib/core.js';
import { tools } from '../lib/catalog.js';
import { workflows, packExample } from '../lib/workflows.js';
import { importRows } from '../lib/io.js';

const read = (path) => readFileSync(path, 'utf8');
const json = (path) => JSON.parse(read(path));
const folder = 'plugins/dcfg-field-tools';
const manifest = json('package.json');
const plugin = json(folder + '/plugin.json');
assert.equal(manifest.version, VERSION);
assert.equal(plugin.version, VERSION);
assert.equal(manifest.homepage, 'https://datacenterfieldguides.com/ai-auditor');
assert.equal(plugin.homepage, manifest.homepage);
assert.equal(json('package-lock.json').packages[''].version, VERSION);
assert.equal(json('.agents/plugins/marketplace.json').plugins[0].source.path, './' + folder);
assert.deepEqual(json(folder + '/mcp.json').mcpServers['dcfg-field'].args, [
  '\u0024{PLUGIN_ROOT}/server/index.mjs',
]);
assert.equal(read(folder + '/LICENSE'), read('LICENSE'));
assert.equal(read(folder + '/server/data/protocols.json'), read('data/protocols.json'));
const index = json('data/protocols.json');
assert.ok(index.length > 0);
assert.equal(index.length, new Set(index.map((x) => x.url)).size);
for (const record of index) {
  assert.deepEqual(Object.keys(record).sort(), ['title', 'url']);
  assert.ok(record.title.length <= 240 && record.title.length > 0 && !record.title.includes('\n'));
  assert.match(record.url, /^https:\/\/datacenterfieldguides\.com\/blog\/[a-z0-9-]+$/);
}
const page = read('index.html').replace(/\r\n/g, '\n');
const script = page.match(/<script>([\s\S]+)<\/script>/)?.[1];
assert.ok(script);
assert.ok(
  page.includes("script-src 'sha256-" + createHash('sha256').update(script).digest('base64') + "'"),
);
assert.doesNotMatch(page, /<script [^>]*src|<iframe[\s>]|<form [^>]*action=/i);
assert.match(
  page,
  /connect-src https:\/\/datacenterfieldguides.com\/calendar\/calendar_data.js https:\/\/datacenterfieldguides.com\/feed.json;/,
);
const files = new Set([
  '.agents/plugins/marketplace.json',
  '.dockerignore',
  '.gitattributes',
  '.gitignore',
  'Dockerfile',
  'LICENSE',
  'README.md',
  'README.zh-CN.md',
  'bin/field.js',
  'data/corpus.txt',
  'data/protocols.json',
  'examples/README.md',
  'glama.json',
  'index.html',
  'index.js',
  'package-lock.json',
  'package.json',
  'server.json',
  'smithery.yaml',
  ...['calendar', 'catalog', 'core', 'io', 'server', 'workbook', 'workflows'].map(
    (x) => 'lib/' + x + '.js',
  ),
  ...['build', 'check', 'plugin', 'skills', 'release', 'desktop', 'discovery'].map(
    (x) => 'scripts/' + x + '.js',
  ),
  ...['mcp', 'interfaces', 'intelligence', 'measurements', 'operations', 'transport'].map(
    (x) => 'test/' + x + '.test.js',
  ),
  ...['app.js', 'report.js', 'shell.html', 'style.css'].map((x) => 'web/' + x),
  ...[
    'plugin.json',
    'mcp.json',
    'LICENSE',
    'assets/mark.svg',
    'server/index.mjs',
    'server/data/protocols.json',
    'server/THIRD-PARTY-NOTICES.txt',
  ].map((x) => folder + '/' + x),
]);
for (const w of workflows) {
  const path = 'examples/packs/' + w.slug + '.json';
  files.add(path);
  assert.deepEqual(json(path), packExample(w));
}
const skills = readdirSync(folder + '/skills').filter((x) => x.startsWith('dcfg-'));
assert.equal(skills.length, tools.length);
for (const t of tools) {
  const dir = 'examples/' + t.slug;
  files.add('lib/reviews/' + (t.slug === 'diligence' ? 'tdd' : t.slug) + '.js');
  assert.deepEqual(json(dir + '/input.json'), t.example);
  files.add(dir + '/input.json');
  const keys = Object.keys(t.fields).filter((k) => t.fields[k].type === 'rows');
  if (keys.length) {
    const input = json(dir + '/settings.json');
    files.add(dir + '/settings.json');
    for (const k of keys) {
      const path = dir + '/' + k + '.csv';
      files.add(path);
      input[k] = importRows(t, k, read(path));
    }
    assert.deepEqual(input, t.example);
  }
  const matches = skills.filter((k) =>
    read(folder + '/skills/' + k + '/SKILL.md').includes(t.name),
  );
  assert.equal(matches.length, 1, t.name);
  const dirSkill = folder + '/skills/' + matches[0];
  const body = read(dirSkill + '/SKILL.md');
  assert.ok(body.startsWith('---\nname: ' + matches[0] + '\ndescription: '));
  assert.ok(
    body.includes(
      'https://github.com/geese1028/datacenter-mcp/blob/main/' + dirSkill + '/references/input.md',
    ),
  );
  assert.ok(body.includes(manifest.homepage + '#' + t.slug + ')'));
  assert.ok(body.includes(JSON.stringify(t.example, null, 2)));
  assert.ok(read(dirSkill + '/references/input.md').includes(JSON.stringify(t.example, null, 2)));
  for (const item of ['SKILL.md', 'references/input.md', 'agents/openai.yaml'])
    files.add(dirSkill + '/' + item);
}
for (const path of files) {
  assert.ok(lstatSync(path).isFile(), 'Unexpected file type · ' + path);
  const content = read(path);
  assert.ok(!content.includes('chatgpt' + '.site'), 'Non-canonical tools link in ' + path);
  assert.doesNotMatch(
    content,
    /\u0000|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:ghp_|gho_|github_pat_|sk-proj-)[A-Za-z0-9_-]{25,}|\/Users\/[^/]+\/|\/home\/[^/]+\/|[a-z]:\\Users\\[^\\]+\\/i,
    path,
  );
}
if (process.argv.includes('--git')) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
  assert.deepEqual(tracked.sort(), [...files].sort(), 'Review every file in the release index.');
}
if (process.argv.includes('--list')) process.stdout.write(JSON.stringify([...files].sort()));
else {
  const [summary] = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }),
  );
  for (const file of summary.files)
    assert.ok(files.has(file.path), 'Unexpected package file · ' + file.path);
  console.log(
    'Review passed · ' +
      files.size +
      ' allowed source files · ' +
      summary.entryCount +
      ' package files · ' +
      skills.length +
      ' skills · ' +
      index.length +
      ' public titles.',
  );
}
