import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import assert from 'node:assert/strict';
import { zipSync, unzipSync } from 'fflate';
import { tools } from '../lib/catalog.js';
import { VERSION } from '../lib/core.js';

const origin = 'https://datacenterfieldguides.com';
const page = origin + '/ai-auditor';
const downloads = origin + '/downloads/ai-tools';
const repo = 'https://github.com/geese1028/datacenter-mcp';
const out = 'artifacts/discovery/';
const files = JSON.parse(
  execFileSync(process.execPath, ['scripts/check.js', '--list'], { encoding: 'utf8' }),
);
const skillPaths = files.filter((file) =>
  /^plugins\/dcfg-field-tools\/skills\/dcfg-[a-z0-9-]+\/SKILL\.md$/.test(file),
);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const write = (path, data) => {
  mkdirSync(dirname(out + path), { recursive: true });
  writeFileSync(out + path, data);
};
const json = (path, data) => write(path, JSON.stringify(data, null, 2) + '\n');
const skills = [],
  entries = [],
  reviews = [];
const serverFile = readFileSync('artifacts/server.json');
const server = JSON.parse(serverFile);
assert.equal(server.version, VERSION);
assert.equal(server.websiteUrl, page);
assert.equal(
  server.packages[0].fileSha256,
  digest(readFileSync('artifacts/dcfg-field-tools.mcpb')),
);
assert.equal(skillPaths.length, tools.length);
const prefix = 'urn:air:' + new URL(origin).hostname + ':';
for (const tool of tools) {
  const matches = skillPaths.filter((path) =>
    readFileSync(path, 'utf8').includes('/ai-auditor#' + tool.slug + ')'),
  );
  assert.equal(matches.length, 1, tool.name);
  const dir = dirname(matches[0]);
  const skill = readFileSync(matches[0], 'utf8');
  const name = dir.split('/').at(-1);
  assert.ok(skill.startsWith('---\nname: ' + name + '\ndescription: '));
  const description = JSON.parse(skill.match(/^description: (.+)$/m)[1]);
  assert.ok(
    typeof description === 'string' && description.trim().length && description.length <= 1024,
  );
  assert.ok(name.length <= 64 && !name.includes('--') && !name.endsWith('-'));
  const content = {};
  for (const file of ['SKILL.md', 'references/input.md', 'agents/openai.yaml', 'LICENSE']) {
    const input = file === 'LICENSE' ? file : dir + '/' + file;
    assert.ok(files.includes(input));
    content[file] = readFileSync(input);
  }
  const bytes = zipSync(content, { level: 8, mtime: new Date(2026, 0, 1) });
  const unpacked = unzipSync(bytes);
  assert.deepEqual(Object.keys(unpacked), Object.keys(content));
  for (const [file, data] of Object.entries(unpacked)) assert.ok(content[file].equals(data));
  const path = 'skills/' + name + '.zip';
  write(path, bytes);
  const url = downloads + '/' + path;
  skills.push({ name, description, type: 'archive', url, digest: 'sha256:' + digest(bytes) });
  entries.push({
    identifier: prefix + name + ':skill',
    displayName: 'DCFG ' + tool.title,
    description,
    type: 'application/agent-skills+zip',
    url,
  });
  reviews.push(
    '- [' +
      tool.title +
      '](' +
      page +
      '#' +
      tool.slug +
      ') ' +
      description +
      ' Local MCP tool `' +
      tool.name +
      '`.',
  );
}
assert.equal(new Set(skills.map((s) => s.name)).size, tools.length);
entries.push({
  identifier: prefix + 'dcfg-field-tools:plugin',
  displayName: server.title,
  description: server.description,
  version: VERSION,
  type: 'application/agent-plugins+zip',
  url: downloads + '/dcfg-field-tools.zip',
});
json('.well-known/agent-skills/index.json', {
  $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
  skills,
});
json('.well-known/ai-catalog.json', {
  specVersion: '0.9',
  host: { displayName: 'Data Center Field Guides', documentationUrl: page },
  entries,
});
write('server.json', serverFile);
write(
  'llms.txt',
  [
    '# AI Tools | Data Center Field Guides',
    '',
    '> Ten free data center reviews with fictional exercises. Calculations run locally in a browser, CLI or MCP client.',
    '',
    'Use approved, redacted inputs. Do not include input data in links. Reviews identify missing evidence and do not authorize work, certify compliance or recommend trades. Only explicit IDC public queries read the public calendar and research feed. AI clients have their own data policies.',
    '',
    '## Reviews',
    '',
    ...reviews,
    '',
    '## Install and verify',
    '',
    '- [Instructions](' + repo + '#readme) CLI, MCP, plugin and workflow examples.',
    '- [中文说明](' + repo + '/blob/main/README.zh-CN.md) 使用方法与数据范围。',
    '- [Skill index](' +
      origin +
      '/.well-known/agent-skills/index.json) Individual ZIP files with SHA-256 digests.',
    '- [AI catalog](' + origin + '/.well-known/ai-catalog.json) Skills and local plugin.',
    '- [MCP desktop metadata](' +
      downloads +
      '/server.json) Local stdio package. The desktop bundle is unsigned.',
    '- [Offline browser app](' + downloads + '/dcfg-offline.zip) Extract and open the HTML file.',
    '- [Fictional test files](' + downloads + '/dcfg-examples.zip) JSON inputs and CSV samples.',
    '- [Release files and checksums](' + repo + '/releases/tag/v' + VERSION + ')',
    '',
    '## Public references',
    '',
    '- [Data Center Field Guides](https://datacenterfieldguides.com/) Public engineering articles, research and book listings.',
    '- [License](' +
      repo +
      '/blob/main/LICENSE) MIT for the tools and examples. The books and illustrations are separate copyrighted works.',
    '',
  ].join('\n'),
);
console.log(
  'Static discovery · ' +
    skills.length +
    ' independently verified archives · ' +
    entries.length +
    ' catalog entries.',
);
