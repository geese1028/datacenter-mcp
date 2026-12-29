import {
  define,
  code,
  num,
  text,
  rows,
  choice,
  day,
  opt,
  asRef,
  round,
  groups,
  requireThat,
  controlled,
} from '../core.js';
const kinds = [
  'earnings',
  'insider',
  'proposed',
  'material',
  'ownership',
  'buyback',
  'credit',
  'research',
];
const stages = [
  'announced',
  'contracted',
  'financed',
  'energized',
  'delivered',
  'in service',
  'cancelled',
];
export const filters = {
  ticker: opt(
    text('Tickers', { hint: 'Separate by comma. Leave blank for all. Research matches titles.' }),
  ),
  from: day('From'),
  through: day('Through'),
  view: choice('View', ['all', ...kinds, 'upcoming', 'capex', 'projects']),
  search: opt(text('Title, form or project contains')),
};
const link = opt(text('HTTPS source', { max: 1200, url: true }));
function amount(row) {
  const m = row.capex?.match(/^\$([\d.]+)([KMBT]) \((\d+)d\)$/i);
  if (
    !m ||
    !Number.isFinite(Number(m[1])) ||
    Number(m[1]) > 1e10 ||
    Number(m[3]) < 1 ||
    Number(m[3]) > 730
  )
    return;
  return {
    millions: Number(m[1]) * { K: 0.001, M: 1, B: 1000, T: 1e6 }[m[2].toUpperCase()],
    days: Number(m[3]),
  };
}
export const intelligence = define({
  slug: 'idc',
  name: 'review_idc_evidence',
  title: 'IDC intelligence',
  group: 'Research',
  summary: 'Filter issuer disclosures, compare matched CapEx periods and reconcile project milestones.',
  source: 'https://datacenterfieldguides.com/calendar/',
  scope:
    'Dates filter event dates inclusively. Public data is a current snapshot, unsuitable for historical backtests. Enter verified milestones separately using a stable phase ID. MW totals cannot be inferred from article mentions.',
  fields: {
    ...filters,
    snapshot: opt(text('Snapshot label')),
    records: opt(
      rows(
        'Events',
        {
          id: text('Event ID'),
          ticker: code('Ticker'),
          date: day('Event date'),
          kind: choice('Type', kinds),
          status: choice('Status', ['reported', 'scheduled', 'estimated', 'proposed', 'published']),
          form: opt(text('Form')),
          title: text('Title', { max: 1200 }),
          url: link,
          period: opt(day('Matched period end')),
          capex: opt(text('Matched CapEx', { hint: 'USD and duration, e.g. $0.85B (91d)' })),
        },
        55000,
      ),
    ),
    projects: opt(
      rows(
        'Project evidence',
        {
          ticker: code('Ticker'),
          phase: code('Project and phase'),
          date: day('Evidence date'),
          stage: choice('Stage', stages),
          mw: num('Phase MW', 0, 1e6),
          evidence: choice('Evidence', ['primary', 'secondary', 'unverified']),
          url: link,
        },
        5000,
      ),
    ),
  },
  example: {
    from: '2027-01-01',
    through: '2027-03-31',
    view: 'all',
    snapshot: 'Fictional exercise',
    records: [
      {
        id: 'F1',
        ticker: 'EXM',
        date: '2027-01-06',
        kind: 'proposed',
        status: 'proposed',
        form: 'Form 144',
        title: 'Proposed transaction',
        url: 'https://example.org/notice',
      },
      {
        id: 'F2',
        ticker: 'EXM',
        date: '2027-01-12',
        kind: 'insider',
        status: 'reported',
        form: 'Form 4',
        title: 'Ownership change',
        url: 'https://example.org/filing',
      },
      {
        id: 'F3',
        ticker: 'EXM',
        date: '2027-03-10',
        kind: 'earnings',
        status: 'estimated',
        title: 'Quarterly results expected',
      },
    ],
    projects: [
      {
        ticker: 'EXM',
        phase: 'Site A-1',
        date: '2027-01-07',
        stage: 'announced',
        mw: 24,
        evidence: 'secondary',
        url: 'https://example.org/story',
      },
      {
        ticker: 'EXM',
        phase: 'Site A-1',
        date: '2027-02-01',
        stage: 'contracted',
        mw: 24,
        evidence: 'primary',
        url: 'https://example.org/contract',
      },
    ],
  },
  review({ ticker, from, through, view, search, snapshot, records = [], projects = [] }, r) {
    requireThat(from <= through, 'Through must be on or after From.');
    requireThat(records.length + projects.length > 0, 'Load a snapshot or enter evidence records.');
    const tickers = (ticker || '')
      .toUpperCase()
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const term = search?.toLowerCase();
    const select = (x) =>
      x.date >= from &&
      x.date <= through &&
      (!tickers.length ||
        tickers.includes(x.ticker.toUpperCase()) ||
        (x.kind === 'research' &&
          tickers.some((t) =>
            x.title
              .toUpperCase()
              .split(/[^A-Z0-9.]+/)
              .includes(t),
          ))) &&
      (!term || [x.title, x.form, x.phase, x.ticker, x.id].some((v) => v?.toLowerCase().includes(term)));
    const seen = new Set(),
      events = [],
      excluded = [];
    const agenda = (x) => ['scheduled', 'estimated'].includes(x.status);
    for (const [i, x] of records.entries()) {
      if (!select(x)) continue;
      const amended = /^(?:Form\s*)?144\s*\/\s*A\b/i.test(x.form || '');
      const isProposal = !amended && (x.kind === 'proposed' || /^(?:Form\s*)?144\b/i.test(x.form || ''));
      if (amended) {
        x.kind = 'ownership';
        x.status = 'proposal amendment';
      }
      if (isProposal) {
        x.kind = 'proposed';
        x.status = 'proposed';
      }
      if (
        !(
          view === 'all' ||
          view === x.kind ||
          (view === 'upcoming' && agenda(x)) ||
          (view === 'capex' && x.kind === 'earnings' && x.status === 'reported')
        )
      )
        continue;
      requireThat(
        controlled(x.id) && controlled(x.ticker),
        'Provide a valid event identifier and ticker.',
      );
      const key = x.ticker.toUpperCase() + '|' + x.id;
      const ref = asRef('records', i, x.id);
      if (seen.has(key)) {
        r.flag(
          'DUPLICATE',
          ref,
          'Repeated issuer and event ID. First selected row retained.',
          'Compare the filing accession and any amendment.',
        );
        continue;
      }
      seen.add(key);
      if (!x.url)
        r.gap('SOURCE', ref, 'No HTTPS source link.', 'Locate the issuer or regulator record.');
      if (view === 'capex' && (!x.period || !amount(x) || x.period > x.date || !x.url)) {
        excluded.push({
          ticker: x.ticker,
          date: x.date,
          id: x.id,
          reason: 'Missing matched USD period, duration or source',
        });
        continue;
      }
      events.push(x);
    }
    events.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const milestones = [],
      history = [];
    const scoped = view === 'all' || view === 'projects' ? projects.filter(select) : [];
    for (const [, phases] of groups(
      scoped,
      (v) => v.ticker.toUpperCase() + '|' + v.phase.toUpperCase(),
    )) {
      const series = phases.sort((a, b) => a.date.localeCompare(b.date));
      const latest = series.at(-1);
      const ref = latest.ticker + ' · ' + latest.phase;
      requireThat(
        controlled(latest.ticker) && controlled(latest.phase),
        'Use an identified issuer and phase for project reconciliation.',
      );
      const simultaneous = series.filter((x) => x.date === latest.date);
      const ambiguous = new Set(simultaneous.map((x) => x.stage + '|' + x.mw)).size > 1;
      const verified = series.filter((x) => x.evidence === 'primary' && x.url);
      const current = verified.at(-1);
      if (ambiguous)
        r.flag(
          'CONFLICT',
          ref,
          'Conflicting latest records on one date.',
          'Check amendments and separate the phase boundary.',
          'conflict',
        );
      if (!current || current.date !== latest.date)
        r.gap(
          'MILESTONE',
          ref,
          'Latest milestone lacks a primary record.',
          'Obtain a dated primary reference.',
        );
      if (new Set(series.map((x) => x.mw)).size > 1)
        r.flag(
          'MW_CHANGE',
          ref,
          'Reported MW changed.',
          'Reconcile IT vs utility MW and overlapping phases.',
        );
      const supported = !!current && !ambiguous && current.date === latest.date;
      milestones.push({
        project: ref,
        records: series.length,
        date: latest.date,
        reported: ambiguous ? 'Conflict' : latest.stage,
        primaryStage: supported ? current.stage : '—',
        statedMW: supported ? current.mw : '—',
        source: supported ? current.url : '—',
      });
      for (const x of series)
        history.push({
          project: ref,
          date: x.date,
          stage: x.stage,
          mw: x.mw,
          basis: x.evidence,
          url: x.url || '—',
        });
    }
    r.metric('Events', events.length);
    r.metric('Proposals', events.filter((e) => e.status === 'proposed').length);
    r.metric('Scheduled / estimated', events.filter(agenda).length);
    r.metric('Distinct phases', milestones.length);
    if (!events.length && !milestones.length)
      r.gap(
        'NO_MATCH',
        'Filter',
        'No supported rows matched this selection.',
        'Check ticker, date range, view and source coverage.',
      );
    if (view === 'capex') {
      const changes = [];
      for (const [symbol, series] of groups(events, (e) => e.ticker.toUpperCase())) {
        const sorted = series.sort((a, b) => b.period.localeCompare(a.period));
        const byPeriod = groups(sorted, (x) => x.period);
        const queue = [...byPeriod.values()].map((a) => a[0]);
        for (const [i, x] of queue.entries()) {
          if (byPeriod.get(x.period).length > 1) {
            r.flag(
              'MULTIPLE_FILINGS',
              symbol + ' · ' + x.period,
              'Multiple records for the same period. Amount and changes withheld.',
              'Reconcile the original filing, any amendments and their period basis.',
              'conflict',
            );
            for (const e of byPeriod.get(x.period))
              excluded.push({
                ticker: symbol,
                date: e.date,
                id: e.id,
                reason: 'Multiple filings for ' + x.period,
              });
            continue;
          }
          const older = queue[i + 1],
            a = amount(x),
            b = older && amount(older);
          const paired =
            b &&
            a.days === b.days &&
            a.days > 0 &&
            byPeriod.get(older.period).length === 1 &&
            byPeriod.get(x.period).length === 1 &&
            Date.parse(x.period) - Date.parse(older.period) >= a.days * 86400000;
          if (older && !paired)
            r.gap(
              'PERIOD',
              symbol + ' · ' + x.period,
              'Periods differ in duration, overlap or include multiple filings.',
              'Reconcile duration and amendments in the source documents.',
            );
          changes.push({
            ticker: symbol,
            periodEnd: x.period,
            days: a.days,
            usdMillions: round(a.millions, 4),
            vs: paired ? older.period : '—',
            deltaUSDm: paired ? round(a.millions - b.millions, 4) : '—',
            source: x.url,
          });
        }
      }
      if (excluded.length)
        r.gap(
          'CAPEX_COVERAGE',
          'Reported results',
          excluded.length + ' rows excluded from CapEx comparisons.',
          'Check the XBRL period and concept in each filing.',
        );
      r.table('Matched CapEx · USD millions', changes);
      r.table('Excluded results', excluded);
      r.note(
        'Changes compare adjacent available, non-overlapping periods of equal duration. Verify concept, basis and rounding in each source. No historical-reference substitution.',
      );
    }
    r.table('Latest project evidence', milestones);
    r.table('Phase history', history);
    r.table(
      'Events by date',
      events.map((x) => ({
        date: x.date,
        ticker: x.ticker,
        kind: x.kind,
        status: x.status,
        form: x.form || '—',
        title: x.title,
        source: x.url || '—',
        id: x.id,
      })),
    );
    r.note(
      'Snapshot · ' +
        (snapshot || 'User input') +
        '. Form 144 indicates a proposal. Form 144/A amends a proposal and is grouped with ownership records. Form 4 covers different ownership changes. Neither a filing count nor a proposed transaction is a sale total.',
    );
    r.note(
      'The projects view uses supplied milestone rows only. Capacity is never summed across announcements. Credit and buyback snapshots are dated observations. Follow the source links to verify each claim.',
    );
  },
});
