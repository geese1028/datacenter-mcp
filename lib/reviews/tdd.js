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
  guide,
  controlled,
  unique,
} from '../core.js';
const domains = ['Utility', 'Electrical', 'Standby', 'Cooling', 'Space'];
export const diligence = define({
  slug: 'diligence',
  name: 'review_site_capacity',
  title: 'Site due diligence',
  group: 'Research',
  summary:
    'Reconcile a claimed IT load against dated, like-for-like limits and unresolved site dependencies.',
  source: guide('data-center-technical-due-diligence-checklist'),
  scope:
    'Use a single boundary, design condition and contingency. Each limit must already be a net IT figure or be converted with a documented factor. Shared or serial limits are never added.',
  fields: {
    campus: code('Site or phase'),
    claim: num('Claim (MW IT)', 0.001, 1e6),
    asOf: day('As of'),
    condition: text('Condition and contingency'),
    limits: rows(
      'Independent constraints',
      {
        domain: choice('Boundary', domains),
        amount: num('Limit (MW)', 0, 1e6),
        netFactor: num('IT fraction', 0, 1),
        other: num('Other commitments (MW IT)', 0, 1e6),
        status: choice('Evidence', ['verified', 'tentative', 'unverified']),
        basis: opt(text('Conversion basis')),
        record: opt(text('Source record')),
        validFrom: opt(day('From')),
        validTo: opt(day('Through')),
        sameCase: choice('Same condition', ['yes', 'no', 'unknown']),
      },
      500,
    ),
    dependencies: opt(
      rows(
        'Site dependencies',
        {
          item: code('Dependency'),
          state: choice('Status', ['verified', 'open', 'unverified']),
          source: opt(text('Source')),
          owner: opt(text('Role')),
          due: opt(day('Next check')),
        },
        200,
      ),
    ),
  },
  example: {
    campus: 'Phase A',
    claim: 32,
    asOf: '2027-01-14',
    condition: 'Example peak-day case A with one resource unavailable',
    limits: domains.map((domain, i) => ({
      domain,
      amount: [50, 40, 36, 31, 37][i],
      netFactor: i === 0 ? 0.8 : 1,
      other: 2,
      status: i === 0 ? 'tentative' : 'verified',
      basis: i === 0 ? 'Example conversion sheet' : 'Net IT from exercise',
      record: 'Record ' + (i + 1),
      validFrom: '2027-01-01',
      validTo: '2027-12-31',
      sameCase: 'yes',
    })),
    dependencies: [{ item: 'Diverse routes', state: 'open', owner: 'Site team', due: '2027-02-14' }],
  },
  review({ campus, claim, asOf, condition, limits, dependencies = [] }, r) {
    const included = new Set(),
      register = [],
      checks = [];
    let low = Infinity,
      driver;
    if (!controlled(campus) || !controlled(condition))
      r.gap('CASE', campus, 'Unspecified contingency.', 'Define the exact site state and boundary.');
    for (const [i, x] of limits.entries()) {
      const ref = asRef('limits', i, x.domain),
        net = x.amount * x.netFactor - x.other;
      const valid = x.validFrom && x.validTo && x.validFrom <= asOf && x.validTo >= asOf;
      const ok = !!(
        valid &&
        x.status === 'verified' &&
        x.sameCase === 'yes' &&
        controlled(x.basis) &&
        controlled(x.record) &&
        controlled(campus) &&
        controlled(condition)
      );
      if (!ok)
        r.gap(
          'EXCLUDED',
          ref,
          'No current, verified, same-case limit with a source and conversion basis.',
          'Check dates, reservations, loss assumptions and contingency with the document owner.',
        );
      else {
        included.add(x.domain);
        if (net < low) {
          low = net;
          driver = x.domain;
        }
        if (net < claim - 1e-9)
          r.flag(
            'CONSTRAINT',
            ref,
            'Claim exceeds this boundary by ' + round(claim - net, 4) + ' MW IT.',
            'Reconcile the claim against commitments, losses and the limiting case.',
            'conflict',
          );
      }
      if (net < 0)
        r.flag(
          'OVERCOMMITTED',
          ref,
          'Commitments exceed the converted limit.',
          'Reconcile the allocation before comparing capacity.',
        );
      register.push({
        boundary: x.domain,
        grossMW: x.amount,
        itFactor: x.netFactor,
        reservedIT: x.other,
        netIT: round(net, 4),
        used: ok ? 'Yes' : 'Excluded',
        record: x.record || '—',
      });
    }
    const absent = domains.filter((x) => !included.has(x));
    if (absent.length)
      r.gap(
        'BOUNDARIES',
        campus,
        'Unverified boundaries · ' + absent.join(', ') + '.',
        'Obtain current limits for each missing boundary.',
      );
    if (!dependencies.length)
      r.gap(
        'SITE_SCOPE',
        campus,
        'No site dependencies were supplied.',
        'Confirm survey scope, permits, routes and land constraints separately.',
      );
    unique(
      dependencies.map((x) => x.item),
      'dependency',
    );
    for (const [i, d] of dependencies.entries()) {
      const ref = asRef('dependencies', i, d.item);
      if (d.state !== 'verified' || !controlled(d.item) || !controlled(d.source)) {
        r.gap(
          'DEPENDENCY',
          ref,
          'Evidence remains open.',
          'Identify source, owner and a dated next check.',
        );
        if (d.due < asOf)
          r.flag('DEADLINE', ref, 'Next check is overdue.', 'Request an updated record.');
        checks.push({ item: d.item, owner: d.owner || '—', due: d.due || '—', state: d.state });
      }
    }
    r.metric('Claim', claim, 'MW IT');
    r.metric('Lowest traced limit', driver ? round(low, 4) : '—', 'MW IT');
    r.metric('Driver', driver || 'Unresolved');
    r.metric('Boundaries', included.size + ' / ' + domains.length);
    r.table('Constraint ledger', register);
    r.table('Dependency follow-up', checks);
    r.note(
      'Each net limit = supplied MW × IT fraction − other IT commitments. The minimum is a partial upper bound under the stated assumptions. It cannot establish delivered power, financeability or site readiness.',
    );
  },
});
