import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { tools } from '../lib/catalog.js';
import { VERSION } from '../lib/core.js';
test('MCP handshake and end-to-end calls', async (t) => {
  const c = new Client({ name: 'local-tests', version: '1.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL(process.env.DCFG_TEST_SERVER || '../index.js', import.meta.url))],
  });
  t.after(() => c.close());
  await c.connect(transport);
  assert.equal(c.getServerVersion().version, VERSION);
  const prompts = (await c.listPrompts()).prompts;
  assert.equal(prompts.length, 3);
  const resources = (await c.listResources()).resources;
  assert.equal(resources.length, 10);
  for (const t of tools) {
    const demo = await c.readResource({ uri: 'dcfg://examples/' + t.slug });
    assert.deepEqual(JSON.parse(demo.contents[0].text), t.example);
  }
  for (const p of prompts) {
    const prompt = await c.getPrompt({ name: p.name });
    assert.match(prompt.messages[0].content.text, /dcfg:\/\/examples/);
  }
  const registry = (await c.listTools()).tools;
  assert.equal(new Set(registry.map((x) => x.name)).size, 17);
  for (const item of tools) {
    const spec = registry.find((s) => s.name === item.name);
    assert.equal(spec.annotations.readOnlyHint, true);
    assert.deepEqual(
      Object.keys(spec.inputSchema.properties).sort(),
      [...Object.keys(item.fields), 'page'].sort(),
    );
    const result = await c.callTool({ name: item.name, arguments: item.example });
    assert.ok(!result.isError, item.name + ' ' + result.content[0].text.slice(0, 300));
    const expected = item.run(item.example);
    assert.equal(result.structuredContent.status, expected.status);
    assert.deepEqual(result.structuredContent.metrics, expected.metrics);
    assert.deepEqual(result.structuredContent.findings, expected.findings);
    assert.deepEqual(result.structuredContent.tables, expected.tables);
    assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text));
  }
  for (const text of ['', 'Draft awaiting content.', 'MOP: PONR and back-out plan are missing.']) {
    const res = await c.callTool({
      name: 'audit_commissioning_script',
      arguments: { script_text: text },
    });
    assert.doesNotMatch(res.content[0].text, /PASSED/);
    assert.match(res.content[0].text, text.startsWith('MOP') ? /CAT-A-04/ : /INSUFFICIENT EVIDENCE/);
  }
  const bad = await c.callTool({ name: tools[0].name, arguments: { jobs: [] } });
  assert.ok(bad.isError);
  const title = await c.callTool({
    name: 'search_field_protocols',
    arguments: { query: 'data-center-procedure-register' },
  });
  assert.match(title.content[0].text, /blog\/data-center-procedure-register/);
  if (process.env.DCFG_LIVE_TEST === '1') {
    const res = await c.callTool({
      name: 'query_public_idc',
      arguments: { from: '2026-01-01', through: '2027-12-31', view: 'insider' },
    });
    assert.ok(!res.isError, res.content[0].text.slice(0, 150));
    assert.ok(res.structuredContent.metrics[0].value > 0);
  }
});
