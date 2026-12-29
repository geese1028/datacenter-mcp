import {
  define,
  code,
  text,
  num,
  rows,
  choice,
  opt,
  round,
  asRef,
  guide,
  controlled,
  unique,
} from '../core.js';

export const cfd = define({
  slug: 'cfd',
  name: 'review_cfd_validation',
  title: 'CFD validation',
  group: 'Commissioning',
  summary:
    'Compare predicted and measured temperatures at matched inlets, including uncertainty and missing heights.',
  source: guide('data-center-cfd-verification-guide'),
  scope:
    'One operating case per review. List all planned points, including missing readings. Error is prediction minus measurement. Use the tolerances agreed for this case.',
  fields: {
    caseId: code('Case'),
    limit: num('Max point error (K)', 0, 100),
    meanLimit: num('Max mean absolute error (K)', 0, 100),
    mesh: opt(text('Grid refinement record')),
    boundary: opt(text('Boundary condition record')),
    heights: choice('Height coverage', ['low, mid, high', 'as supplied']),
    points: rows(
      'Planned inlet measurements',
      {
        rack: code('Rack'),
        height: choice('Position', ['low', 'mid', 'high', 'other']),
        sensor: opt(code('Sensor ID')),
        observed: opt(num('Measured (°C)', -100, 200)),
        predicted: opt(num('Model (°C)', -100, 200)),
        uncertainty: opt(num('Measurement ± (K)', 0, 100)),
        matched: choice('Same case and point', ['yes', 'no', 'unknown']),
      },
      20000,
    ),
  },
  example: {
    caseId: 'Trial 4',
    limit: 2,
    meanLimit: 1.2,
    mesh: 'Grid comparison 2',
    boundary: 'Duty log A',
    heights: 'low, mid, high',
    points: [
      {
        rack: 'A',
        height: 'low',
        sensor: 'S1',
        observed: 22,
        predicted: 22.5,
        uncertainty: 0.3,
        matched: 'yes',
      },
      {
        rack: 'A',
        height: 'mid',
        sensor: 'S2',
        observed: 24,
        predicted: 23.8,
        uncertainty: 0.3,
        matched: 'yes',
      },
      {
        rack: 'A',
        height: 'high',
        sensor: 'S3',
        observed: 29,
        predicted: 26,
        uncertainty: 0.4,
        matched: 'yes',
      },
    ],
  },
  review({ points, caseId, limit, meanLimit, mesh, boundary, heights }, r) {
    if (!controlled(caseId) || !controlled(mesh) || !controlled(boundary))
      r.gap(
        'MODEL_BASIS',
        caseId,
        'Grid sensitivity or boundary record missing.',
        'Request mesh comparison and a matching test lineup.',
      );
    unique(
      points.map((x) => x.rack + '|' + x.height),
      'rack and height',
    );
    const coverage = new Map(),
      diffs = [];
    let sum = 0,
      sq = 0,
      abs = 0,
      peak = 0;
    for (const [i, p] of points.entries()) {
      const ref = asRef('points', i, p.rack + ' ' + p.height);
      if (!coverage.has(p.rack)) coverage.set(p.rack, new Set());
      if (
        p.matched !== 'yes' ||
        !controlled(p.rack) ||
        !controlled(p.sensor) ||
        p.observed === undefined ||
        p.predicted === undefined
      ) {
        r.gap(
          'UNPAIRED',
          ref,
          'No traceable matched pair.',
          'Verify sensor position, load case, time and model coordinate.',
        );
        continue;
      }
      coverage.get(p.rack).add(p.height);
      const diff = p.predicted - p.observed,
        err = Math.abs(diff);
      sum += diff;
      sq += diff * diff;
      abs += err;
      peak = Math.max(peak, err);
      if (p.uncertainty === undefined)
        r.gap(
          'UNCERTAINTY',
          ref,
          'Measurement uncertainty missing.',
          'Obtain the instrument uncertainty at test conditions.',
        );
      if (err > limit + 1e-9)
        r.flag(
          'POINT_ERROR',
          ref,
          'Absolute residual is ' + round(err, 3) + ' K.',
          'Check the local flow path and review the matched pair.',
        );
      if (p.uncertainty !== undefined && err - p.uncertainty <= limit && err + p.uncertainty >= limit)
        r.flag(
          'NEAR_BOUND',
          ref,
          'Measurement interval touches the error bound.',
          'Assess uncertainty before interpreting the residual.',
        );
      diffs.push({
        rack: p.rack,
        height: p.height,
        sensor: p.sensor,
        measuredC: p.observed,
        predictedC: p.predicted,
        errorK: round(diff, 4),
        absK: round(err, 4),
        uncertaintyK: p.uncertainty ?? '—',
      });
    }
    if (heights !== 'as supplied')
      for (const [rack, covered] of coverage) {
        const missing = ['low', 'mid', 'high'].filter((k) => !covered.has(k));
        if (missing.length)
          r.gap(
            'HEIGHTS',
            rack,
            'Missing matched heights · ' + missing.join(', '),
            'Complete this rack profile.',
          );
      }
    const n = diffs.length;
    if (n && abs / n > meanLimit + 1e-9)
      r.flag(
        'MEAN_ERROR',
        caseId,
        'Mean absolute error exceeds the supplied limit.',
        'Review bias by position before extending this model to a different load.',
      );
    r.metric('Matched', n + ' / ' + points.length);
    r.metric('MAE', n ? round(abs / n, 3) : '—', 'K');
    r.metric('RMSE', n ? round(Math.sqrt(sq / n), 3) : '—', 'K');
    r.metric('Bias', n ? round(sum / n, 3) : '—', 'K');
    r.table(
      'Matched pairs',
      diffs.sort((a, b) => b.absK - a.absK),
    );
    r.note(
      'Peak absolute error ' +
        (n ? round(peak, 3) + ' K' : 'unavailable') +
        '. Statistics exclude unpaired points and do not quantify model uncertainty. They apply only to the supplied case.',
    );
  },
});
