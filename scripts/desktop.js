import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { zipSync, unzipSync } from 'fflate';
import assert from 'node:assert/strict';
import { VERSION } from '../lib/core.js';

const plugin = 'plugins/dcfg-field-tools';
const entry = 'server/index.mjs';
const repo = 'https://github.com/geese1028/datacenter-mcp';
const website = 'https://datacenterfieldguides.com/ai-auditor';
const identifier = 'dcfg-field-tools';
const name = identifier + '.mcpb';
const dest = 'artifacts/';
const allowed = JSON.parse(
  execFileSync(process.execPath, ['scripts/check.js', '--list'], { encoding: 'utf8' }),
);
const client = new Client({ name: 'dcfg-desktop-build', version: VERSION });
const transport = new StdioClientTransport({ command: process.execPath, args: [plugin + '/' + entry] });
let tools;
try {
  await client.connect(transport);
  assert.equal(client.getServerVersion().version, VERSION);
  const live = await client.listTools();
  tools = live.tools
    .map(({ name, description }) => ({ name, description }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  assert.equal(new Set(tools.map((t) => t.name)).size, 17);
  assert.equal((await client.listPrompts()).prompts.length, 3);
  assert.equal((await client.listResources()).resources.length, 10);
} finally {
  await client.close();
}
const title = 'DCFG Field Tools';
const description =
  'Review data center maintenance windows, commissioning records, telemetry, cooling and site capacity.';
const manifest = {
  manifest_version: '0.3',
  name: identifier,
  display_name: title,
  version: VERSION,
  description,
  long_description:
    'Local evidence checks with fictional examples. Use approved redacted inputs. The optional query_public_idc tool reads two fixed public DCFG files. Other tools run locally. AI clients may process records under their own policies. No control of facility equipment or permission to operate.',
  author: { name: 'Data Center Field Guides', url: 'https://datacenterfieldguides.com/' },
  repository: { type: 'git', url: repo + '.git' },
  homepage: website,
  documentation: repo + '#readme',
  support: repo + '/issues',
  license: 'MIT',
  keywords: ['data center', 'maintenance', 'telemetry', 'commissioning', 'liquid cooling'],
  server: {
    type: 'node',
    entry_point: entry,
    mcp_config: { command: 'node', args: ['${__dirname}/' + entry] },
  },
  compatibility: { runtimes: { node: '>=20.0.0' } },
  tools,
  prompts_generated: true,
};
const pretty = (data) => JSON.stringify(data, null, 2) + '\n';
const archive = { 'manifest.json': Buffer.from(pretty(manifest)) };
for (const file of [entry, 'server/data/protocols.json', 'server/THIRD-PARTY-NOTICES.txt', 'LICENSE']) {
  const path = plugin + '/' + file;
  assert.ok(allowed.includes(path));
  archive[file] = readFileSync(path);
}
const bytes = zipSync(archive, { level: 8, mtime: new Date(2026, 0, 1, 0, 0, 0) });
const extracted = unzipSync(bytes);
assert.deepEqual(Object.keys(extracted), Object.keys(archive));
for (const [key, payload] of Object.entries(extracted)) assert.ok(archive[key].equals(payload));
const sha = createHash('sha256').update(bytes).digest('hex');
const server = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: 'io.github.geese1028/datacenter-mcp',
  title,
  description,
  version: VERSION,
  repository: { url: repo, source: 'github' },
  websiteUrl: website,
  packages: [
    {
      registryType: 'mcpb',
      identifier: repo + '/releases/download/v' + VERSION + '/' + name,
      fileSha256: sha,
      transport: { type: 'stdio' },
    },
    {
      registryType: 'npm',
      identifier: 'datacenter-mcp',
      version: VERSION,
      transport: { type: 'stdio' },
    },
  ],
  remotes: [
    {
      type: 'streamable-http',
      url: 'https://mcp.datacenterfieldguides.com/mcp',
    },
  ],
};
mkdirSync(dest, { recursive: true });
writeFileSync(dest + name, bytes);
writeFileSync(dest + name + '.sha256', sha + '  ' + name + '\n');
writeFileSync(dest + 'server.json', pretty(server));
writeFileSync('server.json', pretty(server));
console.log(
  'Desktop release · ' + tools.length + ' tools · ' + bytes.length + ' bytes · ' + dest + name,
);
