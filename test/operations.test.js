import test from 'node:test';
import assert from 'node:assert/strict';
import { bySlug } from '../lib/catalog.js';
import {
  auditCommissioningScript,
  searchFieldProtocols,
  classifyCorrosionSeverity,
  verifyHydraulicBoundary,
  calculatePipeFrictionLoss,
} from '../index.js';
const example = (t) => structuredClone(t.example);
const windowTool = bySlug('window'),
  library = bySlug('library'),
  handover = bySlug('handover'),
  drill = bySlug('drill'),
  tdd = bySlug('diligence');
const codes = (r) => r.findings.map((f) => f.code);
const first = (r) => r.metrics[0].value;

test('Shared witness, late job and transfer use the earliest cutoff', () => {
  for (const [delay, transfer, margin] of [
    [0, 0, 0],
    [15, 0, -10],
    [15, 4, -14],
    [45, 1, -41],
  ]) {
    const input = example(windowTool);
    input.jobs[0].delay = delay;
    input.jobs[1].transfer = transfer;
    const r = windowTool.run(input);
    assert.equal(first(r), margin);
    assert.ok(codes(r).includes(margin === 0 ? 'NO_BUFFER' : 'SHORTFALL'));
  }
});
test('Different timezones and midnight compare absolute times', () => {
  const data = example(windowTool);
  const [a, b] = data.jobs;
  Object.assign(a, {
    ready: '2027-01-15T00:50+01:00',
    availableUntil: '2027-01-15T01:30+01:00',
    accessEnd: '2027-01-15T02:00+01:00',
    delay: 0,
  });
  Object.assign(b, {
    ready: '2027-01-14T23:55Z',
    accessEnd: '2027-01-15T00:17Z',
    availableUntil: '2027-01-15T00:50Z',
    transfer: 2,
    resources: 'Meter|Witness 1',
  });
  const r = windowTool.run(data);
  assert.equal(first(r), -5);
  assert.equal(Date.parse(r.tables[0].rows[1].start), Date.parse('2027-01-15T00:07Z'));
  assert.equal(r.tables[0].rows[1].bound, 'Access');
});
test('Two independent jobs can overlap until an explicit predecessor links them', () => {
  const data = example(windowTool);
  const [a, b] = data.jobs;
  b.resources = 'Second person';
  b.availableUntil = '2027-01-14T22:00Z';
  assert.equal(first(windowTool.run(data)), 5);
  b.after = a.id;
  b.availableUntil = '2027-01-14T21:45Z';
  assert.equal(first(windowTool.run(data)), -10);
  a.after = b.id;
  assert.throws(() => windowTool.run(data), /earlier/);
});
test('Reject bad roster, dates, duplicate IDs and intervals', () => {
  for (const [field, value] of [
    ['id', 'Check B'],
    ['resources', 'unknown'],
    ['resources', 'R|r'],
    ['duration', 0],
    ['transfer', -4],
    ['ready', '2027-01-14T21:03'],
    ['ready', '2027-02-29T12:00Z'],
    ['ready', '2027-01-14T12:60Z'],
  ]) {
    const data = example(windowTool);
    data.jobs[0][field] = value;
    assert.throws(() => windowTool.run(data), Error);
  }
});
test('Register carries the scope into each cross-document decision', () => {
  const data = example(library);
  const [s, m] = data.documents;
  const r = library.run(data);
  assert.equal(r.status, 'INSUFFICIENT_EVIDENCE');
  assert.equal(codes(r).filter((c) => c === 'HANDOFF').length, 2);
  assert.ok(codes(r).includes('COVERAGE'));
  data.required = 'SOP|MOP';
  s.links = 'R2@2';
  m.links = 'R1@3';
  m.backout = 'Section 5';
  m.reviewBy = data.asOf;
  assert.equal(library.run(data).status, 'NO_FLAGS_IN_SCOPE');
  m.receiver = 'Scheduler';
  assert.equal(
    library.run(data).tables.find((t) => t.title === 'Transfer register').rows[1].observation,
    'Role mismatch',
  );
  m.receiver = s.owner;
  m.state = 'retired';
  assert.ok(codes(library.run(data)).includes('UNCONTROLLED'));
});
test('Duplicate IDs cannot satisfy a current revision', () => {
  const data = example(library);
  data.documents.push({ ...data.documents[0] });
  assert.ok(codes(library.run(data)).includes('DUPLICATE_ID'));
});
test('Reported fixed remains open until a retest is evidenced', () => {
  const data = example(handover);
  let r = handover.run(data);
  assert.ok(codes(r).includes('CONTRADICTION'));
  assert.equal(r.metrics[3].value, 1);
  const d = data.defects[0];
  d.state = 'retested';
  d.proof = 'pending';
  assert.ok(codes(handover.run(data)).includes('RETEST'));
  d.proof = 'Test note F7';
  r = handover.run(data);
  assert.equal(r.metrics[3].value, 0);
  assert.equal(r.metrics[1].value, 1);
});
test('A closed defect outside scope still needs reconciliation', () => {
  const data = example(handover);
  Object.assign(data.defects[0], { item: 'H5', state: 'retested', proof: 'Test' });
  assert.ok(codes(handover.run(data)).includes('ORPHAN'));
});
test('Shift drill reveals new evidence only after a choice', () => {
  for (const scenario of drill.fields.scenario.choices) {
    const opening = drill.run({ scenario });
    assert.equal(opening.prompt.field, 'first');
    assert.equal(opening.findings.length, 0);
    const followups = new Set();
    let successful = 0;
    for (const first of ['A', 'B', 'C']) {
      const next = drill.run({ scenario, first });
      followups.add(next.prompt.text);
      assert.equal(next.prompt.field, 'second');
      for (const second of ['A', 'B', 'C']) {
        const r = drill.run({ scenario, first, second });
        if (!r.findings.length) successful++;
        assert.equal(r.tables[0].rows.length, 2);
      }
    }
    assert.equal(followups.size, 2);
    assert.equal(successful, 1);
  }
  assert.throws(() => drill.run({ scenario: 'witness', second: 'B' }));
});
test('Site constraints are intersected, never summed', () => {
  const x = example(tdd);
  let r = tdd.run(x);
  assert.equal(r.metrics[1].value, 29);
  assert.equal(r.metrics[3].value, '4 / 5');
  x.limits[0].amount = 15;
  assert.equal(tdd.run(x).metrics[1].value, 29);
  x.limits[0].status = 'verified';
  r = tdd.run(x);
  assert.equal(r.metrics[1].value, 10);
  assert.equal(r.metrics[2].value, 'Utility');
  x.limits.forEach((l) => (l.validTo = '2026-01-01'));
  r = tdd.run(x);
  assert.equal(r.metrics[1].value, '—');
  assert.equal(r.status, 'INSUFFICIENT_EVIDENCE');
});
test('Empty, draft and negated material cannot earn a pass', () => {
  for (const script_text of [
    '',
    '  ',
    'Draft awaiting content.',
    'MOP: PONR and back-out plan are missing.',
    'MOP with no point of no return and no rollback for exercise',
    'MOP. PONR: unknown. Back-out: NONE.',
  ]) {
    const r = auditCommissioningScript({ script_text });
    assert.doesNotMatch(r.verdict, /PASS/);
    if (script_text.startsWith('MOP'))
      assert.ok(
        r.findings.some((f) => f.code === 'CAT-A-04') && r.findings.some((f) => f.code === 'CAT-B-04'),
      );
  }
});
test('Legacy screens remain bounded', () => {
  assert.throws(() => classifyCorrosionSeverity({ copper_angstroms_30d: -1, silver_angstroms_30d: 5 }));
  assert.throws(() => verifyHydraulicBoundary({ heat_load_kw: 100, delta_t_c: 0 }));
  assert.throws(() => calculatePipeFrictionLoss({ flow_lpm: 12, pipe_length_m: -1, pipe_dn: 'DN50' }));
  const hits = searchFieldProtocols({ query: 'commissioning cdu checklist' }).matches;
  assert.ok(hits.some((h) => h.url.endsWith('liquid-cooling-commissioning-cdu-checklist')));
  assert.ok(hits.every((x) => Object.keys(x).join(',') === 'title,url'));
});

test('Placeholder IDs and old revisions do not carry coverage or an owner', () => {
  const x = example(library);
  assert.equal(library.run(x).tables.find((t) => t.title === 'Transfer register').rows[0].owner, '—');
  x.documents[1].id = 'TBD';
  x.documents[0].links = 'TBD@2';
  x.required = 'SOP|MOP';
  const r = library.run(x);
  assert.equal(r.tables[0].rows[0].MOP, 0);
  assert.ok(codes(r).includes('COVERAGE'));
  assert.ok(
    r.tables
      .find((t) => t.title === 'Transfer register')
      .rows.every((item) => item.observation !== 'Fields align'),
  );
});

test('Malformed lists cannot silently erase a transfer or a predecessor', () => {
  for (const s of ['||', 'ID01|', '|ID01', 'item| |item']) {
    const a = example(library),
      b = example(windowTool);
    a.documents[0].links = s;
    b.jobs[1].after = s;
    assert.throws(() => library.run(a), /Empty list/);
    assert.throws(() => windowTool.run(b), /Empty list/);
  }
});
test('A one millisecond shortfall stays negative and the record shows both time constraints', () => {
  const x = example(windowTool);
  const [a, b] = x.jobs;
  b.after = 'check a';
  b.resources = 'Other';
  b.availableUntil = '2027-01-14T21:54:59.999Z';
  const r = windowTool.run(x),
    row = r.tables[0].rows[1];
  assert.ok(first(r) < 0);
  assert.ok(row.marginMin < 0);
  assert.match(row.predecessorEnd, /21:40Z/);
  assert.match(r.tables[0].rows[0].planned, /21:10Z/);
  assert.equal(row.bound, 'Resource');
  assert.equal(row.deadline, b.availableUntil);
});
test('Separate missing evidence from conflicting roles and never resolve duplicate sources', () => {
  const x = example(library),
    [s, m] = x.documents;
  s.links = 'R2@2';
  delete s.receiver;
  let r = library.run(x);
  let f = r.findings.find((f) => f.code === 'HANDOFF');
  assert.equal(f.level, 'missing');
  assert.match(f.issue, /evidence missing/);
  s.receiver = 'Observer';
  r = library.run(x);
  f = r.findings.find((f) => f.code === 'HANDOFF');
  assert.equal(f.level, 'conflict');
  s.receiver = m.owner;
  x.documents.push({ ...s, revision: '4' });
  const transfers = library.run(x).tables.at(-1).rows;
  assert.deepEqual(
    transfers.map((x) => x.revision),
    ['3', '2', '4'],
  );
  assert.equal(transfers[0].observation, 'Unresolved source');
  assert.equal(transfers[2].observation, 'Unresolved source');
});
