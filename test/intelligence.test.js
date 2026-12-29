import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intelligence as idc } from '../lib/reviews/idc.js';
import { parseCalendar, liveCalendar, calendarURL, feedURL } from '../lib/calendar.js';

const url = 'https://example.org/filing';
const row = {
  id: 'A1',
  ticker: 'FAL',
  date: '2026-01-07',
  kind: 'earnings',
  status: 'reported',
  form: '10-Q',
  title: 'Financial results',
  url,
  period: '2025-09-30',
  capex: '$0.5B (92d)',
};
const next = { ...row, id: 'A2', date: '2026-01-12', period: '2025-12-31', capex: '$810M (92d)' };
const run = (records, view = 'capex', filters = {}) =>
  idc.run({ records, view, from: '2026-01-01', through: '2026-12-31', ...filters });
const codes = (r) => r.findings.map((f) => f.code);
const matched = (r) => r.tables.find((t) => t.title.startsWith('Matched CapEx'))?.rows ?? [];
test('Matched periods compare across case and dollar units', () => {
  const r = run([{ ...row, ticker: 'fal' }, next], 'capex', { ticker: 'FAL' });
  assert.equal(matched(r)[0].deltaUSDm, 310);
  assert.equal(matched(r)[0].vs, row.period);
  assert.deepEqual(r.findings, []);
});
test('Ambiguous period withheld, including when there is only one date', () => {
  const dupe = { ...row, id: 'A9', capex: '$3.99B (92d)' };
  const r = run([row, dupe]);
  assert.deepEqual(matched(r), []);
  assert.ok(codes(r).includes('MULTIPLE_FILINGS'));
  const combined = run([row, dupe, next]);
  assert.equal(matched(combined).length, 1);
  assert.equal(matched(combined)[0].vs, '—');
});
test('Missing source, implausible duration, overlapping dates and foreign units cannot produce a change', () => {
  for (const change of [
    { url: undefined },
    { period: '2027-08-29' },
    { capex: '€0.5B (92d)' },
    { capex: '$0.5B (0d)' },
    { capex: '$0.5B (900d)' },
    { capex: '$0..1B (92d)' },
  ]) {
    const r = run([{ ...row, ...change }, next]);
    assert.equal(matched(r).length, 1);
    assert.ok(codes(r).includes('CAPEX_COVERAGE'));
    assert.equal(matched(r)[0].deltaUSDm, '—');
  }
  for (const change of [{ capex: '$0.5B (365d)' }, { period: '2025-11-30' }]) {
    const r = run([{ ...row, ...change }, next]);
    assert.ok(codes(r).includes('PERIOD'));
    assert.equal(matched(r)[0].deltaUSDm, '—');
  }
});
test('Separate proposal, amendment and ownership change even when the source mislabels a record', () => {
  const records = ['Form 144', '144/A', 'Form 144 / A', 'Form 4'].map((form, i) => ({
    ...row,
    kind: 'insider',
    form,
    id: String(i),
  }));
  const r = run(records, 'all');
  assert.equal(r.metrics[1].value, 1);
  assert.equal(run(records, 'insider').metrics[0].value, 1);
  assert.equal(run(records, 'ownership').metrics[0].value, 2);
  assert.equal(r.tables[0].rows.filter((e) => e.status === 'proposal amendment').length, 2);
  assert.equal(records[0].kind, 'insider');
});
test('Date cutoff and phase identity prevent future and secondary claims becoming established capacity', () => {
  const x = structuredClone(idc.example);
  x.view = 'projects';
  const prior = x.projects.at(-1);
  x.projects.push(
    {
      ...prior,
      phase: 'SITE a-1',
      date: '2027-03-15',
      stage: 'in service',
      mw: 32,
      evidence: 'secondary',
    },
    { ...prior, date: '2027-04-01', stage: 'delivered' },
    { ...prior, ticker: 'XYZ' },
  );
  const r = idc.run(x);
  assert.equal(r.metrics[3].value, 2);
  assert.equal(r.tables[0].rows[0].primaryStage, '—');
  assert.equal(r.tables[0].rows[0].statedMW, '—');
  assert.equal(r.tables[1].count, 4);
  assert.ok(codes(r).includes('MILESTONE'));
  x.projects.push({ ...prior, date: '2027-03-15', stage: 'contracted' });
  assert.ok(codes(idc.run(x)).includes('CONFLICT'));
});
test('Snapshot parser discards article bodies and unmatched XBRL, never evaluates executable statements', () => {
  const event = {
    id: 'Ev',
    ticker: 'FAL',
    event_type: 'earnings',
    status: 'REPORTED',
    date: row.date,
    form: '10-Q',
    title: row.title,
    url,
    earnings: {
      period_end: row.period,
      xbrl_status: 'period_matched',
      period_xbrl: { period_end: next.period, capex: row.capex },
    },
  };
  const snapshot = 'window.DCFG_CALENDAR_DATA = ' + JSON.stringify({ events: [event] }) + ';';
  const feed = JSON.stringify({
    items: [
      {
        tags: ['IDC Investing'],
        title: 'FAL',
        url,
        date_published: row.date,
        content_text: 'hidden-test-body',
      },
    ],
  });
  const x = parseCalendar(snapshot, feed);
  assert.equal(x.records.length, 2);
  assert.equal(x.records[0].capex, undefined);
  assert.doesNotMatch(JSON.stringify(x), /hidden-test-body/);
  assert.throws(() => parseCalendar(snapshot + ' throw new Error()'));
  assert.throws(() => parseCalendar('{"events":[]}'));
});
test('Opt-in public loader sends only the two fixed requests with credentials omitted', async (t) => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (address, options) => {
    requests.push(address);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body, undefined);
    return new Response(
      JSON.stringify(
        address === feedURL
          ? { items: [] }
          : { events: [{ ...row, event_type: 'earnings', status: 'REPORTED' }] },
      ),
    );
  });
  const data = await liveCalendar();
  const r = run(data.records, 'all', { search: 'private-query' });
  assert.deepEqual(requests.sort(), [calendarURL, feedURL].sort());
  assert.ok(codes(r).includes('NO_MATCH'));
});
test('Filters reject invalid dates and unsupported schemes. Duplicate issuer IDs warn', () => {
  assert.throws(() => run([row], 'all', { from: '2027-01-01' }));
  assert.throws(() => run([{ ...row, url: 'file:///tmp/test' }]));
  assert.throws(() => run([{ ...row, url: 'https://user@example.org/' }]));
  assert.ok(codes(run([row, row], 'all')).includes('DUPLICATE'));
});
