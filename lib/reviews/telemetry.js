import {
  define,
  code,
  num,
  stamp,
  rows,
  opt,
  asRef,
  round,
  groups,
  guide,
  controlled,
} from '../core.js';

export const telemetry = define({
  slug: 'telemetry',
  name: 'audit_telemetry',
  title: 'Telemetry integrity',
  group: 'Commissioning',
  summary: 'Find gaps, repeats, stale timestamps and ambiguous event order in sensor exports.',
  source: guide('a-failed-poll-is-a-gap'),
  scope:
    'Use one value and source timestamp per point. Enter the planned interval, the allowed timing error and the repeat count to investigate. Preserve original row order. Omit the value field for a missing JSON measurement. Leave its CSV cell empty.',
  fields: {
    interval: num('Expected interval (s)', 0.001, 86400),
    tolerance: num('Timing tolerance (s)', 0, 86400),
    repeats: num('Flat run (samples)', 3, 100000, { integer: true }),
    samples: rows(
      'Source log',
      {
        point: code('Point'),
        time: stamp('Sample time'),
        value: opt(num('Value', -1e12, 1e12)),
        quality: opt(code('Quality', { hint: 'GOOD, VALID or OK only for trusted records' })),
        received: opt(stamp('Recorded at')),
        event: opt(code('Shared event ID')),
      },
      100000,
    ),
  },
  example: {
    interval: 1,
    tolerance: 0.25,
    repeats: 3,
    samples: [
      {
        point: 'T1',
        time: '2027-01-14T21:00:00Z',
        value: 23.1,
        quality: 'GOOD',
        received: '2027-01-14T21:00:00.100Z',
      },
      { point: 'T1', time: '2027-01-14T21:00:01Z', value: 23.1, quality: 'GOOD' },
      { point: 'T1', time: '2027-01-14T21:00:02Z', value: 23.1, quality: 'GOOD', event: 'E1' },
      {
        point: 'T1',
        time: '2027-01-14T21:00:05Z',
        value: 23.4,
        quality: 'BAD',
        received: '2027-01-14T21:00:06Z',
      },
      { point: 'T2', time: '2027-01-14T21:00:03Z', value: 23.8, quality: 'GOOD', event: 'E1' },
      { point: 'T2', time: '2027-01-14T21:00:04Z', value: 23.9, quality: 'GOOD' },
    ],
  },
  review({ samples, interval, tolerance, repeats }, r) {
    if (tolerance >= interval)
      throw new Error('Timing tolerance must be smaller than the sampling interval.');
    const log = samples.map((s, i) => ({
      ...s,
      row: i + 1,
      t: Date.parse(s.time),
      ref: asRef('samples', i, s.point),
    }));
    const points = [],
      events = [],
      gaps = [];
    let bad = 0,
      flat = 0,
      missing = 0,
      unpaired = 0;
    for (const [point, series] of groups(log, (x) => x.point)) {
      let prev,
        still = 0,
        pointBad = 0,
        pointMiss = 0,
        high = -Infinity,
        start,
        pointFlat = 0;
      const stamps = new Set();
      if (!controlled(point))
        r.gap(
          'POINT',
          series[0].ref,
          'Missing point identifier.',
          'Verify the point map before grouping readings.',
        );
      if (series.length < 2)
        r.gap(
          'SHORT_SERIES',
          series[0].ref,
          'Only one sample for this point.',
          'Provide at least two successive samples.',
        );
      for (const s of series) {
        const good = s.value !== undefined && ['GOOD', 'VALID', 'OK'].includes(s.quality?.toUpperCase());
        if (!good) {
          bad++;
          pointBad++;
          r.gap(
            'UNTRUSTED',
            s.ref,
            s.value === undefined
              ? 'Missing measured value.'
              : 'Quality is ' + (s.quality || 'absent') + '.',
            'Check the original point quality and record. Keep the gap visible.',
          );
        }
        if (s.received) {
          const lag = (Date.parse(s.received) - s.t) / 1000;
          if (Math.abs(lag) > tolerance)
            r.flag(
              'ARRIVAL_OFFSET',
              s.ref,
              'Recording time minus sample time is ' + round(lag, 3) + ' s.',
              'Check clock offsets and buffering independently.',
            );
        } else unpaired++;
        if (stamps.has(s.t))
          r.flag(
            'DUPLICATE',
            s.ref,
            'Time repeats for ' + point + '.',
            'Compare raw sequence numbers and quality flags.',
          );
        else if (s.t < high)
          r.flag(
            'OUT_OF_ORDER',
            s.ref,
            'Timestamp precedes an earlier row.',
            'Verify source order and clock resets.',
          );
        stamps.add(s.t);
        high = Math.max(s.t, high);
        const consecutive = prev && Math.abs((s.t - prev.t) / 1000 - interval) <= tolerance + 1e-9;
        if (good && still && consecutive && prev.value === s.value) still++;
        else {
          still = good ? 1 : 0;
          start = s.row;
        }
        if (still === repeats) {
          flat++;
          pointFlat++;
          r.flag(
            'FLAT_RUN',
            s.ref,
            'Repeated value since row ' + start + ' (' + repeats + ' samples).',
            'Compare with source counter and resolution. A steady process can also repeat.',
          );
        }
        prev = s;
      }
      // Chronological unique times avoid inventing holes when a late row fills a gap.
      const times = [...new Map(series.map((s) => [s.t, s])).values()].sort((a, b) => a.t - b.t);
      for (let i = 1; i < times.length; i++) {
        const a = times[i - 1],
          b = times[i],
          elapsed = (b.t - a.t) / 1000;
        if (elapsed > interval + tolerance + 1e-9) {
          const skipped = Math.max(0, Math.round(elapsed / interval) - 1);
          missing += skipped;
          pointMiss += skipped;
          gaps.push({
            point,
            fromRow: a.row,
            toRow: b.row,
            elapsedSec: elapsed,
            estimatedMissing: skipped,
          });
          r.gap(
            'GAP',
            b.ref,
            elapsed + ' s after row ' + a.row + ' against ' + interval + ' s expected.',
            'Check acquisition history. Never fill gaps with the previous reading.',
          );
        } else if (elapsed < interval - tolerance - 1e-9)
          r.flag(
            'SHORT_INTERVAL',
            b.ref,
            'Only ' + elapsed + ' s since row ' + a.row + '.',
            'Review resampling and timestamp precision.',
          );
      }
      if (times.length < 2 && series.length > 1)
        r.gap('ONE_TIME', point, 'No distinct pair of sample times.', 'Obtain a time series.');
      points.push({
        point,
        rows: series.length,
        untrusted: pointBad,
        flatRuns: pointFlat,
        estimatedMissing: pointMiss,
      });
    }
    for (const [event, rows] of groups(
      log.filter((s) => controlled(s.event)),
      (x) => x.event,
    )) {
      const spread =
        (rows.reduce((a, s) => Math.max(a, s.t), -Infinity) -
          rows.reduce((a, s) => Math.min(a, s.t), Infinity)) /
        1000;
      if (new Set(rows.map((s) => s.point)).size !== rows.length || rows.length < 2)
        r.gap(
          'EVENT_PAIR',
          event,
          'Need one observation per point and at least two points.',
          'Confirm unique event IDs and the instrument map.',
        );
      else if (spread > tolerance)
        r.flag(
          'EVENT_SPREAD',
          event,
          'Observed spread is ' + round(spread, 3) + ' s.',
          'Review source clocks and transport delays before inferring order.',
        );
      events.push({
        event,
        observations: rows.length,
        spreadSec: spread,
        firstRow: rows[0].row,
        lastRow: rows.at(-1).row,
      });
    }
    r.metric('Source rows', samples.length);
    r.metric('Gap intervals', gaps.length);
    r.metric('Untrusted', bad);
    r.metric('Flat runs', flat);
    r.table('Point summary', points);
    r.table('Gap intervals', gaps);
    r.table('Shared event times', events);
    r.note(
      'Row numbers exclude the CSV header. Gap estimates use distinct sorted times. A late interval can exceed tolerance with zero estimated missing samples. ' +
        unpaired +
        ' rows lack recording times. ' +
        (events.length
          ? 'Event spread alone cannot establish cause.'
          : 'No shared events supplied for clock comparison.'),
    );
  },
});
