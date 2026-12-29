import {
  define,
  text,
  code,
  num,
  rows,
  choice,
  day,
  opt,
  round,
  asRef,
  guide,
  controlled,
  unique,
} from '../core.js';
export const corrosion = define({
  slug: 'corrosion',
  name: 'review_corrosion_report',
  title: 'Corrosion reports',
  group: 'Commissioning',
  summary:
    'Check copper and silver pairs, exposure dates, field blanks and whether two lab results are comparable.',
  source: guide('what-the-coupon-report-must-show'),
  scope:
    'Use one row per co-located pair. Enter the lab’s final 30-day rates or measured films for exactly 30 days. Keep blanks separate. Supply your own exclusive upper bounds in Å per 30 days.',
  fields: {
    cuLimit: num('Copper bound (Å)', 0.001, 1e8),
    agLimit: num('Silver bound (Å)', 0.001, 1e8),
    basis: opt(text('Limit reference')),
    pairs: rows('Lab pairs', {
      batch: code('Pair ID'),
      location: code('Position'),
      start: day('Exposed'),
      end: day('Retrieved'),
      unit: choice('Reported units', ['Å/30d', 'nm/30d', 'Å film', 'nm film']),
      cu: opt(num('Copper')),
      ag: opt(num('Silver')),
      lot: opt(code('Sample lot')),
      blankLot: opt(code('Blank lot')),
      cuBlank: opt(num('Cu blank (Å)')),
      agBlank: opt(num('Ag blank (Å)')),
      method: opt(text('Lab method / revision')),
      treatment: choice('Lab blank treatment', ['reported separately', 'corrected by lab', 'unknown']),
    }),
  },
  example: {
    cuLimit: 300,
    agLimit: 200,
    basis: 'Example project brief R3',
    pairs: [
      {
        batch: 'A1',
        location: 'Inlet A',
        start: '2027-01-01',
        end: '2027-01-31',
        unit: 'Å/30d',
        cu: 205,
        ag: 125,
        lot: 'Set 1',
        blankLot: 'Set 1',
        cuBlank: 3,
        agBlank: 1,
        method: 'Lab method A',
        treatment: 'reported separately',
      },
      {
        batch: 'A2',
        location: 'Inlet A',
        start: '2027-02-01',
        end: '2027-03-03',
        unit: 'nm/30d',
        cu: 24,
        ag: 21.6,
        lot: 'Set 2',
        blankLot: 'Set 2',
        cuBlank: 2,
        agBlank: 1,
        method: 'Lab method A',
        treatment: 'reported separately',
      },
    ],
  },
  review({ pairs, basis, cuLimit, agLimit }, r) {
    unique(
      pairs.map((x) => x.batch),
      'pair ID',
    );
    if (!controlled(basis))
      r.gap(
        'LIMIT_SOURCE',
        'Limits',
        'No acceptance basis supplied.',
        'Identify the governing document, edition and measurement basis.',
      );
    const results = [],
      history = new Map(),
      changes = [];
    let comparable = 0,
      atLimit = 0;
    const items = pairs
      .map((p, i) => ({ ...p, ref: asRef('pairs', i, p.batch) }))
      .sort((a, b) => a.start.localeCompare(b.start));
    for (const p of items) {
      const { ref } = p;
      const n = r.findingCount;
      const days = (Date.parse(p.end) - Date.parse(p.start)) / 86400000;
      if (days <= 0) throw new Error(ref + ' · Retrieval must follow exposure.');
      if (
        !controlled(p.batch) ||
        !controlled(p.location) ||
        !controlled(p.method) ||
        p.treatment === 'unknown'
      )
        r.gap(
          'METHOD',
          ref,
          'Position, method or blank handling is unresolved.',
          'Ask for the sampling map and final laboratory method.',
        );
      if (
        !controlled(p.lot) ||
        p.lot !== p.blankLot ||
        p.cuBlank === undefined ||
        p.agBlank === undefined
      )
        r.gap(
          'BLANK',
          ref,
          'No complete matching blank record.',
          'Match both blank readings to the sample lot.',
        );
      if (p.cu === undefined || p.ag === undefined)
        r.gap('PAIR', ref, 'Both metals are required.', 'Request the missing companion reading.');
      const usable = p.unit.endsWith('/30d') || days === 30;
      if (!usable)
        r.gap(
          'EXPOSURE',
          ref,
          'Raw film was exposed for ' + days + ' days.',
          'Request laboratory normalization and its basis. No linear extrapolation was applied.',
        );
      const factor = p.unit.startsWith('nm') ? 10 : 1;
      const cu = usable && p.cu !== undefined ? p.cu * factor : null,
        ag = usable && p.ag !== undefined ? p.ag * factor : null;
      const eligible = r.findingCount === n && controlled(basis);
      const metals = [
        cu !== null && cu >= cuLimit ? 'Cu' : '',
        ag !== null && ag >= agLimit ? 'Ag' : '',
      ].filter(Boolean);
      if (metals.length) {
        atLimit++;
        r.flag(
          'BOUND',
          ref,
          metals.join(' and ') + ' at or above the supplied bound.',
          'Ask the lab to confirm the rate and uncertainty before comparing results.',
        );
      }
      results.push({
        pair: p.batch,
        location: p.location,
        days,
        cuAngstrom30d: cu === null ? '—' : round(cu, 4),
        agAngstrom30d: ag === null ? '—' : round(ag, 4),
        atBound: metals.join(' + ') || '—',
        record: eligible ? 'Paired' : 'Incomplete',
      });
      const prev = history.get(p.location);
      if (prev) {
        if (
          p.start < prev.end ||
          !eligible ||
          !prev.eligible ||
          prev.method !== p.method ||
          prev.treatment !== p.treatment ||
          prev.days !== days
        )
          r.gap(
            'COMPARABILITY',
            ref,
            'Comparison with ' + prev.batch + ' withheld.',
            'Check overlap, exposure duration, pairing, method and blank convention.',
          );
        else {
          comparable++;
          changes.push({
            position: p.location,
            from: prev.batch,
            to: p.batch,
            cuChange: round(cu - prev.cu, 4),
            agChange: round(ag - prev.ag, 4),
          });
        }
      }
      history.set(p.location, { ...p, days, cu, ag, eligible });
    }
    r.metric('Lab pairs', pairs.length);
    r.metric('At a bound', atLimit);
    r.metric('Comparisons', comparable);
    r.table('Reported rates · Å per 30 days', results);
    r.table('Changes · Å per 30 days', changes);
    r.note(
      '1 nm = 10 Å. Blank values are recorded separately and never subtracted automatically. Confirm the lab’s convention. This screen cannot establish compliance, warranty terms or root cause.',
    );
  },
});
