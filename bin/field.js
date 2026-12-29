#!/usr/bin/env node
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { tools, bySlug } from '../lib/catalog.js';
import { VERSION, requireThat } from '../lib/core.js';
import { parseCalendar, liveCalendar } from '../lib/calendar.js';
import { importRows, csv, summaryText } from '../lib/io.js';
import { workflow, runPack, packExample } from '../lib/workflows.js';
import { workbook } from '../lib/workbook.js';

const help = `DCFG Field Tools ${VERSION}
  dcfg-field list
  dcfg-field example <tool>
  dcfg-field template <tool> <table>
  dcfg-field run <tool> [input.json | - | --demo] [--csv table=file.csv]
      [--format json|text|csv|xlsx] [--out report.xlsx]
  dcfg-field run idc filters.json [--public | --calendar calendar_data.js]
  dcfg-field run idc --public --from YYYY-MM-DD --through YYYY-MM-DD --view earnings [--ticker TICKER]
  dcfg-field pack <maintenance|commissioning|capacity> [input.json | - | --demo]
  dcfg-field compare <tool> before.json after.json

All inputs are local unless --public is selected. CSV imports replace one table.
Use redacted copies. File output refuses to overwrite existing reports.`;

function read(path) {
  if (path !== '-' && statSync(path).size > 32 * 1024 * 1024) throw new Error('Input exceeds 32 MiB.');
  const value = readFileSync(path === '-' ? 0 : path, 'utf8');
  requireThat(value.length <= 32 * 1024 * 1024, 'Input exceeds 32 MiB.');
  return value.replace(/^\uFEFF/, '');
}
const json = (object) => JSON.stringify(object, null, 2) + '\n';
async function main() {
  const {
    positionals: [command, slug, path, extra, ...rest],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean' },
      demo: { type: 'boolean' },
      format: { type: 'string' },
      out: { type: 'string' },
      csv: { type: 'string', multiple: true },
      calendar: { type: 'string' },
      public: { type: 'boolean' },
      ...Object.fromEntries(
        ['ticker', 'from', 'through', 'view', 'search'].map((k) => [k, { type: 'string' }]),
      ),
    },
  });
  if (v.version) return console.log(VERSION);
  if (v.help || !command) return console.log(help);
  requireThat(!rest.length, 'Too many arguments.');
  const output = (body) => {
    if (v.out) writeFileSync(v.out, body, { flag: 'wx', mode: 0o600 });
    else process.stdout.write(body);
  };
  if (command === 'list')
    return output(tools.map((t) => t.slug.padEnd(13) + t.summary).join('\n') + '\n');
  if (command === 'pack') {
    const w = workflow(slug);
    requireThat(
      (v.demo ? !path : !!path) && !extra && Object.keys(v).every((k) => ['demo', 'out'].includes(k)),
      'Choose --demo or a single local JSON package and optional --out.',
    );
    return output(json(runPack(w, v.demo ? packExample(w) : JSON.parse(read(path)), !!v.demo)));
  }
  const t = bySlug(slug);
  if (command === 'example') return output(json(t.example));
  if (command === 'template') {
    const field = t.fields[path];
    requireThat(
      field?.type === 'rows',
      'Choose a table · ' +
        Object.keys(t.fields)
          .filter((k) => t.fields[k].type === 'rows')
          .join(', '),
    );
    return output(csv([], Object.keys(field.fields)));
  }
  if (command === 'compare') {
    requireThat(path && extra, 'Supply two JSON input files.');
    const [before, after] = [path, extra].map((p) => t.run(JSON.parse(read(p))));
    requireThat(
      [before, after].every((x) => x.findingCount === x.findings.length),
      'Narrow the input to compare all findings without truncation.',
    );
    const key = (f) => JSON.stringify([f.code, f.ref, f.issue]);
    const a = new Set(before.findings.map(key)),
      b = new Set(after.findings.map(key));
    return output(
      json({
        tool: slug,
        before: before.status,
        after: after.status,
        noLongerFlagged: before.findings.filter((f) => !b.has(key(f))),
        retained: after.findings.filter((f) => a.has(key(f))),
        newFlags: after.findings.filter((f) => !a.has(key(f))),
        notice:
          'Differences reflect supplied records and row order. Confirm resolution manually. ' +
          before.notice,
      }),
    );
  }
  requireThat(command === 'run' && !extra, help);
  const queryKeys = ['ticker', 'from', 'through', 'view', 'search'];
  if (t.slug !== 'idc')
    requireThat(
      !v.public && !v.calendar && !queryKeys.some((k) => v[k]),
      'Snapshot options apply only to idc.',
    );
  requireThat(!(v.public && v.calendar), 'Choose one data source.');
  requireThat(
    !(v.demo && (path || v.public || v.calendar || v.csv)),
    'Keep fictional demo data separate from your inputs.',
  );
  const input = v.demo ? structuredClone(t.example) : path ? JSON.parse(read(path)) : {};
  requireThat(input && typeof input === 'object' && !Array.isArray(input), 'Expected a JSON object.');
  for (const pair of v.csv ?? []) {
    const i = pair.indexOf('=');
    requireThat(i > 0, 'Use --csv table=file.csv');
    const key = pair.slice(0, i);
    input[key] = importRows(t, key, read(pair.slice(i + 1)));
  }
  if (v.public || v.calendar) {
    requireThat(
      !input.records?.length && !input.projects?.length,
      'Use a filters-only file when loading public data.',
    );
    input.view ??= 'all';
    requireThat((v.view || input.view) !== 'projects', 'Projects require local phase records.');
    Object.assign(input, v.public ? await liveCalendar() : parseCalendar(read(v.calendar)));
  }
  for (const k of queryKeys) if (v[k] !== undefined) input[k] = v[k];
  const report = t.run(input);
  if (v.demo) report.notes.unshift('Fictional demonstration data.');
  const format = v.format || (v.out?.endsWith('.xlsx') ? 'xlsx' : 'json');
  if (format === 'xlsx') {
    requireThat(v.out, 'Select a new output path with --out file.xlsx.');
    return output(workbook(report));
  }
  if (format === 'text') return output(summaryText(report) + '\n');
  if (format === 'csv') return output(csv(report.findings, ['code', 'level', 'ref', 'issue', 'action']));
  requireThat(format === 'json', 'Choose json, text, csv or xlsx.');
  output(json(report));
}
main().catch((error) => {
  console.error('DCFG · ' + error.message);
  process.exitCode = 2;
});
