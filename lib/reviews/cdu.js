import {
  define,
  code,
  num,
  rows,
  choice,
  stamp,
  opt,
  round,
  asRef,
  guide,
  controlled,
} from '../core.js';
export const cdu = define({
  slug: 'cdu',
  name: 'audit_cdu_commissioning',
  title: 'CDU heat balance',
  group: 'Commissioning',
  summary: 'Compare coolant heat pickup with an aligned, metered liquid duty and check project limits.',
  source: guide('liquid-cooling-commissioning-cdu-checklist'),
  scope:
    'Use steady readings on one boundary. Enter the liquid share of metered power, fluid properties at test conditions and the project tolerances. Values in the example are fictional.',
  fields: {
    density: num('Density (kg/m³)', 0.01, 10000),
    cp: num('Specific heat (kJ/kg·K)', 0.001, 100),
    maxError: num('Balance tolerance (%)', 0, 100),
    minDewMargin: num('Min dew margin (K)', 0, 100),
    maxApproach: num('Max approach (K)', 0, 150),
    basis: opt(code('Property record')),
    meter: opt(code('Calibration record')),
    readings: rows(
      'Aligned readings',
      {
        time: stamp('Time'),
        flow: num('Liquid flow (L/min)', 0, 1e6),
        supply: num('Liquid supply (°C)', -100, 200),
        returnTemp: num('Liquid return (°C)', -100, 200),
        power: num('Liquid duty (kW)', 0.001, 1e7),
        facilitySupply: opt(num('Facility supply (°C)', -100, 200)),
        dewPoint: opt(num('Room dew point (°C)', -100, 200)),
        steady: choice('Same steady period', ['yes', 'no', 'unknown']),
      },
      15000,
    ),
  },
  example: {
    density: 1000,
    cp: 4.18,
    maxError: 5,
    minDewMargin: 3,
    maxApproach: 6,
    basis: 'Fluid record 1',
    meter: 'Cal set A',
    readings: [
      {
        time: '2027-01-14T20:50:00Z',
        flow: 120,
        supply: 25,
        returnTemp: 35,
        power: 84,
        facilitySupply: 20,
        dewPoint: 17,
        steady: 'yes',
      },
      {
        time: '2027-01-14T21:10:00Z',
        flow: 102,
        supply: 25,
        returnTemp: 34,
        power: 92,
        facilitySupply: 18,
        dewPoint: 23,
        steady: 'yes',
      },
    ],
  },
  review({ density, cp, maxError, minDewMargin, maxApproach, basis, meter, readings }, r) {
    if (!controlled(basis) || !controlled(meter))
      r.gap(
        'BASIS',
        'Test setup',
        'Fluid properties or meter calibration have no record.',
        'Reference the test-temperature property sheet and instrument records.',
      );
    const results = [],
      times = new Set();
    let peak = 0,
      valid = 0,
      low = Infinity;
    for (const [i, x] of readings.entries()) {
      const ref = asRef('readings', i, x.time);
      if (times.has(Date.parse(x.time)))
        r.gap('REPEAT_TIME', ref, 'Timestamp repeats.', 'Resolve the acquisition interval.');
      times.add(Date.parse(x.time));
      const dt = x.returnTemp - x.supply;
      const mass = (density * x.flow) / 60000,
        q = mass * cp * dt,
        residual = ((q - x.power) * 100) / x.power;
      const dew = x.dewPoint === undefined ? null : x.supply - x.dewPoint;
      const approach = x.facilitySupply === undefined ? null : x.supply - x.facilitySupply;
      if (dt <= 0 || x.flow <= 0)
        r.gap(
          'DIRECTION',
          ref,
          'No positive heat pickup from flow and temperature rise.',
          'Verify direction, point map and instrument zero.',
        );
      if (x.steady !== 'yes')
        r.gap(
          'ALIGNMENT',
          ref,
          'Common steady interval unconfirmed.',
          'Align the meters and determine a suitable dwell.',
        );
      if (dew === null || approach === null)
        r.gap(
          'BOUNDARY',
          ref,
          'Facility supply or room dew point absent.',
          'Obtain coincident boundary readings.',
        );
      if (dew !== null) {
        low = Math.min(low, dew);
        if (dew < minDewMargin)
          r.flag(
            'DEW_MARGIN',
            ref,
            'Supply minus dew point is ' + round(dew) + ' K.',
            'Check local conditions and the agreed margin.',
          );
      }
      if (approach !== null && (approach > maxApproach || approach < 0))
        r.flag(
          'APPROACH',
          ref,
          'Supply approach is ' + round(approach) + ' K.',
          'Verify exchanger scope, inlet locations and project limit.',
        );
      const comparable = dt > 0 && x.flow > 0 && x.steady === 'yes';
      if (comparable) {
        valid++;
        peak = Math.max(peak, Math.abs(residual));
        if (Math.abs(residual) > maxError + 1e-9)
          r.flag(
            'BALANCE',
            ref,
            'Signed difference is ' + round(residual) + '% of liquid duty.',
            'Review bypass paths, time alignment, heat split and measurement uncertainty.',
          );
      }
      results.push({
        time: x.time,
        kgPerSec: round(mass, 4),
        riseK: round(dt),
        heatKW: round(q),
        dutyKW: x.power,
        errorPct: comparable ? round(residual) : '—',
        dewMarginK: dew === null ? '—' : round(dew),
        approachK: approach === null ? '—' : round(approach),
      });
    }
    r.metric('Compared', valid, 'rows');
    r.metric('Peak imbalance', valid ? round(peak) : '—', '%');
    r.metric('Lowest dew margin', low === Infinity ? '—' : round(low), 'K');
    r.table('Heat balance', results);
    r.note(
      'Heat in kW = density × flow / 60,000 × specific heat × (return − supply). Residual = (heat − liquid duty) / liquid duty. A balance alone cannot diagnose a bypass.',
    );
  },
});
