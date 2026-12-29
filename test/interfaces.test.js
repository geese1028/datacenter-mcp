import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { tools, bySlug } from '../lib/catalog.js';
import { csv, parseCSV, importRows } from '../lib/io.js';
import { workbook } from '../lib/workbook.js';
import { runPack, workflows, packExample } from '../lib/workflows.js';
const cli = (args, input) =>
  spawnSync(process.execPath, ['bin/field.js', ...args], { encoding: 'utf8', input });
const ok = (args, input) => {
  const r = cli(args, input);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

test('All ten reviews can run from the examples and a local JSON stream', () => {
  assert.equal(tools.length, 10);
  for (const t of tools) {
    const input = readFileSync('examples/' + t.slug + '/input.json', 'utf8');
    const initial = JSON.parse(input);
    assert.deepEqual(initial, t.example);
    const r = JSON.parse(ok(['run', t.slug, '-'], input));
    assert.deepEqual(r, JSON.parse(JSON.stringify(t.run(t.example))));
    assert.deepEqual(initial, t.example);
    assert.throws(() => t.run({ ...initial, extra: 'unrecognized' }));
    assert.throws(() => t.run({}));
  }
});
test('All synthetic CSV tables round-trip with UTF-8 and the documented settings', () => {
  for (const t of tools) {
    const tables = Object.keys(t.fields).filter((k) => t.fields[k].type === 'rows');
    if (!tables.length) continue;
    const input = JSON.parse(readFileSync('examples/' + t.slug + '/settings.json', 'utf8'));
    for (const k of tables) {
      input[k] = importRows(t, k, readFileSync('examples/' + t.slug + '/' + k + '.csv', 'utf8'));
    }
    assert.deepEqual(input, t.example);
  }
});
test('CSV quotes, line breaks and missing cells survive. Ambiguous files fail', () => {
  const data = [{ id: 'A', value: 'alpha "one",\r\ntwo', x: '' }];
  assert.deepEqual(parseCSV(csv(data)), data);
  for (const s of [
    'name,name\none,two',
    'a,b\n1',
    'a,b\n1,2,3',
    'a\n"unclosed',
    'a\nx"yz',
    'a\n"A"x',
    '__proto__\nvalue',
    'id,\nA,B',
    'a,b\n',
  ])
    assert.throws(() => parseCSV(s));
  assert.throws(() => parseCSV('a\n1\n2', 1));
  assert.throws(() => importRows(bySlug('window'), 'jobs', 'id,name\n1,2'));
  const x = importRows(
    bySlug('telemetry'),
    'samples',
    'point,time,value,quality\nT1,2027-01-01T00:00Z,,GOOD\nT1,2027-01-01T00:01Z,0,GOOD',
  );
  assert.equal(x[0].value, undefined);
  assert.equal(x[1].value, 0);
});
test('CSV output treats formula prefixes as text. Excel exports contain no formulas or remote relationships', () => {
  for (const text of ['=1+3', '  +3', '@x', '-3', '\t123', '＠A']) {
    assert.equal(parseCSV(csv([{ x: text }]))[0].x, "'" + text);
  }
  for (const t of tools) {
    const r = t.run(t.example);
    r.notes.push('=1+3 & <holder>');
    const archive = unzipSync(workbook(r));
    const xml = Object.values(archive).map(strFromU8Safe).join('');
    assert.match(xml, /=1\+3 &amp; &lt;holder&gt;/);
    assert.doesNotMatch(xml, /<f(?: |>|\s)|TargetMode="External"|<hyperlink\b/);
    assert.ok(archive['xl/worksheets/sheet2.xml']);
    assert.match(xml, /Review queue/);
  }
  function strFromU8Safe(data) {
    return strFromU8(data);
  }
});
test('CLI keeps demo and user files separate, produces reports and refuses overwrites', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'dcfg-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const xlsx = join(temp, 'demo.xlsx');
  ok(['run', 'window', '--demo', '--out', xlsx]);
  const len = statSync(xlsx).size;
  assert.ok(len > 1000);
  assert.equal(cli(['run', 'drill', '--demo', '--out', xlsx]).status, 2);
  assert.equal(statSync(xlsx).size, len);
  assert.match(
    ok([
      'run',
      'window',
      'examples/window/settings.json',
      '--csv',
      'jobs=examples/window/jobs.csv',
      '--format',
      'text',
    ]),
    /SHORTFALL/,
  );
  assert.match(ok(['run', 'window', '--demo', '--format', 'csv']), /WAIT/);
  assert.match(ok(['template', 'window', 'jobs']), /"id","resources"/);
  for (const args of [
    ['run', 'window', '--demo', '--public'],
    ['run', 'window', '--demo', '--csv', 'jobs=abc'],
    ['run', 'window', '--demo', '--format', 'xlsx'],
    ['run', 'idc', '--public', '--calendar', 'X'],
    ['run', 'idc', 'examples/idc/input.json', '--public'],
  ])
    assert.equal(cli(args).status, 2);
  const after = structuredClone(bySlug('window').example);
  after.jobs[0].delay = 0;
  const diff = JSON.parse(
    ok(['compare', 'window', 'examples/window/input.json', '-'], JSON.stringify(after)),
  );
  assert.ok(diff.noLongerFlagged.some((f) => f.code === 'SHORTFALL'));
  assert.ok(diff.newFlags.some((f) => f.code === 'NO_BUFFER'));
});
test('Local review packs validate each input and aggregate evidence without external calls', () => {
  for (const w of workflows) {
    const expected = runPack(w, packExample(w), true);
    assert.deepEqual(JSON.parse(ok(['pack', w.slug, '--demo'])), JSON.parse(JSON.stringify(expected)));
    assert.equal(expected.summary.length, w.steps.length);
    assert.equal(
      expected.queue.length,
      expected.reports.reduce((n, r) => n + r.findingCount, 0),
    );
    assert.throws(() => runPack(w, {}), /Missing/);
    const input = packExample(w);
    input[w.steps[0]] = {};
    assert.throws(() => runPack(w, input));
    assert.equal(cli(['pack', w.slug, '--public']).status, 2);
  }
});
