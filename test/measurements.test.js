import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bySlug } from '../lib/catalog.js';
const [log, cdu, coupon, cfd] = ['telemetry', 'cdu', 'corrosion', 'cfd'].map(bySlug);
const codes = (r) => r.findings.map((f) => f.code);
const sample = (tool) => structuredClone(tool.example);
const metric = (r, k) => r.metrics.find((x) => x.label === k).value;

test('Log isolates missing samples, repeats, clock offsets and bad quality', () => {
  const x = sample(log),
    r = log.run(x);
  assert.equal(r.tables[1].rows[0].estimatedMissing, 2);
  assert.equal(metric(r, 'Untrusted'), 1);
  assert.equal(metric(r, 'Flat runs'), 1);
  for (const c of ['FLAT_RUN', 'ARRIVAL_OFFSET', 'UNTRUSTED', 'GAP', 'EVENT_SPREAD'])
    assert.ok(codes(r).includes(c));
  assert.equal(r.findings.find((f) => f.code === 'UNTRUSTED').ref, 'samples[4] · T1');
});
test('Late rows can fill earlier intervals. Offsets identify repeated instants', () => {
  const x = sample(log),
    [a, b, c] = x.samples;
  delete c.event;
  x.samples = [a, c, b, { ...b, time: '2027-01-15T05:00:01+08:00' }];
  const r = log.run(x);
  assert.equal(metric(r, 'Gap intervals'), 0);
  assert.deepEqual(codes(r).sort(), ['DUPLICATE', 'OUT_OF_ORDER']);
  assert.equal(r.tables[0].rows[0].flatRuns, 0);
});
test('Small timing deviations are visible independently of estimated loss', () => {
  const x = sample(log);
  x.samples = x.samples.slice(0, 2);
  x.tolerance = 0.15;
  x.samples[1].time = '2027-01-14T21:00:01.200Z';
  const r = log.run(x);
  assert.equal(r.tables[1].rows[0].estimatedMissing, 0);
  assert.ok(codes(r).includes('GAP'));
  x.tolerance = x.interval;
  assert.throws(() => log.run(x), /smaller/);
});
test('Missing values stay absent. A single event or timestamp cannot establish ordering', () => {
  const x = sample(log);
  x.samples = x.samples.slice(0, 2);
  delete x.samples[0].value;
  x.samples[1].time = x.samples[0].time;
  x.samples[1].event = 'X';
  const r = log.run(x);
  for (const c of ['ONE_TIME', 'EVENT_PAIR', 'UNTRUSTED']) assert.ok(codes(r).includes(c));
  assert.equal(r.status, 'INSUFFICIENT_EVIDENCE');
  x.samples[0].value = null;
  assert.throws(() => log.run(x), /samples\.1\.value/);
});
test('Heat balance uses L/min and signed kW error. Limits are supplied', () => {
  const x = sample(cdu),
    r = cdu.run(x);
  const a = r.tables[0].rows[0];
  assert.equal(a.kgPerSec, 2);
  assert.equal(a.heatKW, 83.6);
  assert.equal(a.errorPct, -0.48);
  assert.equal(a.approachK, 5);
  assert.equal(metric(r, 'Lowest dew margin'), 2);
  assert.deepEqual(codes(r).sort(), ['APPROACH', 'BALANCE', 'DEW_MARGIN']);
  x.readings = x.readings.slice(0, 1);
  Object.assign(x.readings[0], { power: 83.6, dewPoint: 22, facilitySupply: 19 });
  x.maxError = 0;
  assert.equal(cdu.run(x).status, 'NO_FLAGS_IN_SCOPE');
  x.readings[0].power = 0;
  assert.throws(() => cdu.run(x));
});
test('Heat balances with no alignment, flow or calibration stay unresolved', () => {
  const x = sample(cdu);
  delete x.basis;
  x.readings[0].steady = 'unknown';
  delete x.readings[0].dewPoint;
  x.readings[1].flow = 0;
  x.readings[1].time = x.readings[0].time;
  const r = cdu.run(x);
  assert.equal(metric(r, 'Compared'), 0);
  assert.equal(metric(r, 'Peak imbalance'), '—');
  for (const c of ['BASIS', 'BOUNDARY', 'ALIGNMENT', 'DIRECTION', 'REPEAT_TIME'])
    assert.ok(codes(r).includes(c));
  assert.ok(r.tables[0].rows.every((x) => x.errorPct === '—'));
});
test('Corrosion converts nm, never subtracts blanks, and flags equality', () => {
  const x = sample(coupon);
  x.pairs[1].ag = 20;
  const r = coupon.run(x);
  assert.equal(r.tables[0].rows[1].agAngstrom30d, 200);
  assert.equal(r.tables[1].rows[0].agChange, 75);
  assert.equal(r.tables[1].rows[0].cuChange, 35);
  assert.equal(metric(r, 'Comparisons'), 1);
  assert.deepEqual(codes(r), ['BOUND']);
});
test('Raw film is not scaled. Mixed bases, overlap or missing blanks prevent a trend', () => {
  for (const [k, v, why] of [
    ['blankLot', 'Other', 'BLANK'],
    ['ag', undefined, 'PAIR'],
    ['treatment', 'unknown', 'METHOD'],
    ['method', 'Lab method B', 'COMPARABILITY'],
    ['start', '2027-01-25', 'COMPARABILITY'],
  ]) {
    const x = sample(coupon);
    x.pairs[1][k] = v;
    const r = coupon.run(x);
    assert.equal(metric(r, 'Comparisons'), 0, k);
    assert.ok(codes(r).includes(why));
  }
  const x = sample(coupon);
  Object.assign(x.pairs[1], { unit: 'nm film', end: '2027-03-04' });
  const r = coupon.run(x);
  assert.equal(r.tables[0].rows[1].agAngstrom30d, '—');
  assert.ok(codes(r).includes('EXPOSURE'));
  x.pairs[1].end = x.pairs[1].start;
  assert.throws(() => coupon.run(x), /Retrieval/);
});
test('CFD reports signed bias, mean absolute error, RMS error and worst inlet', () => {
  const r = cfd.run(sample(cfd));
  assert.equal(metric(r, 'MAE'), 1.233);
  assert.equal(metric(r, 'Bias'), -0.9);
  assert.equal(metric(r, 'RMSE'), 1.76);
  assert.equal(r.tables[0].rows[0].errorK, -3);
  assert.deepEqual(codes(r), ['POINT_ERROR', 'MEAN_ERROR']);
});
test('Incomplete profiles and boundary uncertainty cannot go silent', () => {
  const x = sample(cfd);
  x.points[2].matched = 'unknown';
  x.points[0].predicted = 23.8;
  delete x.points[1].uncertainty;
  delete x.mesh;
  const r = cfd.run(x);
  assert.equal(metric(r, 'Matched'), '2 / 3');
  for (const c of ['UNPAIRED', 'NEAR_BOUND', 'HEIGHTS', 'UNCERTAINTY', 'MODEL_BASIS'])
    assert.ok(codes(r).includes(c));
  x.points.forEach((p) => delete p.observed);
  assert.equal(metric(cfd.run(x), 'RMSE'), '—');
  x.points.push({ ...x.points[0] });
  assert.throws(() => cfd.run(x), /Duplicate/);
});
