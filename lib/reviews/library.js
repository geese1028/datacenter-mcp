import {
  define,
  code,
  text,
  rows,
  choice,
  day,
  opt,
  keys,
  groups,
  controlled,
  asRef,
  guide,
  requireThat,
} from '../core.js';
const usable = (d) => d && d.state === 'current' && [d.id, d.area, d.revision].every(controlled);
const types = ['SOP', 'MOP', 'EOP'];
const registerColumns = [
  'Service and boundary',
  'Trigger',
  'Procedure type',
  'Controlled document and section',
  'Revision or status',
  'Responsible role',
  'Evidence required',
  'Decision and limit',
  'Receiving role',
  'Latest action or recheck',
  'Record and acknowledgment',
  'Review owner and date',
];

export function fromRegister(data) {
  requireThat(
    data.every(
      (row) => registerColumns.every((c) => Object.hasOwn(row, c)) && Object.keys(row).length === 12,
    ),
    'Use the public twelve-column register or the native procedure template.',
  );
  return data.map((row, i) => {
    const [area, trigger, type, title, revision, owner, evidence, limit, receiver, , ack] =
      registerColumns.map((k) => row[k]?.trim());
    return Object.fromEntries(
      Object.entries({
        id: 'Row-' + (i + 1),
        area,
        type,
        title,
        revision,
        owner,
        receiver,
        trigger,
        evidence,
        limit,
        ack,
        state: 'unverified',
      }).filter(([, v]) => v),
    );
  });
}
export const library = define({
  slug: 'library',
  name: 'audit_procedure_library',
  title: 'Procedure library',
  group: 'Operations',
  summary: 'Trace missing handoffs, obsolete revisions and gaps across SOPs, MOPs and EOPs.',
  source: guide('data-center-procedure-register'),
  scope:
    'One row per current document. One set of required types applies to all services. Each row uses one receiving role for every outgoing link. Include linked targets across services. List direct transfers as ID@revision. Records imported from the twelve-column register need controlled IDs and review dates.',
  fields: {
    asOf: day('Review date'),
    required: choice('Required types', [
      'SOP|MOP|EOP',
      'SOP|MOP',
      'SOP|EOP',
      'MOP|EOP',
      'SOP',
      'MOP',
      'EOP',
      'inventory only',
    ]),
    documents: rows(
      'Procedure register',
      {
        id: code('ID'),
        area: code('Service'),
        type: choice('Type', types),
        title: opt(text('Title or section')),
        revision: opt(code('Revision')),
        state: choice('State', ['current', 'draft', 'retired', 'unverified']),
        owner: opt(text('Owner')),
        receiver: opt(text('Receiving role')),
        reviewBy: opt(day('Review due')),
        trigger: opt(text('Trigger')),
        evidence: opt(text('Evidence')),
        limit: opt(text('Decision limit')),
        ack: opt(text('Acknowledgment')),
        links: opt(text('Next documents', { hint: 'ID@revision separated by |' })),
        ponr: opt(text('Point of no return')),
        backout: opt(text('Back-out reference')),
        safeState: opt(text('Stabilized state')),
      },
      3000,
    ),
  },
  example: {
    asOf: '2027-01-14',
    required: 'SOP|MOP|EOP',
    documents: [
      {
        id: 'R1',
        area: 'Bay 4',
        type: 'SOP',
        title: 'Coverage check',
        revision: '3',
        state: 'current',
        owner: 'Shift lead',
        receiver: 'Planner',
        reviewBy: '2027-04-30',
        trigger: 'Work request',
        evidence: 'Duty record A',
        limit: 'Roster confirmed',
        ack: 'Read back in log',
        links: 'R2@1',
      },
      {
        id: 'R2',
        area: 'Bay 4',
        type: 'MOP',
        title: 'Planned exercise',
        revision: '2',
        state: 'current',
        owner: 'Planner',
        receiver: 'Shift lead',
        reviewBy: '2026-12-09',
        trigger: 'Exercise begins',
        evidence: 'Signed exercise form',
        limit: 'Window on booking',
        ack: 'Return receipt',
        ponr: 'See exercise card section 4',
        links: 'R9@3',
      },
    ],
  },
  review({ documents, asOf, required }, r) {
    const ids = new Map(),
      handoffs = [],
      matrix = [];
    const needs = required === 'inventory only' ? [] : keys(required);
    let stale = 0;
    for (const [i, d] of documents.entries()) {
      const ref = asRef('documents', i, d.id);
      requireThat(
        !d.id.includes('@') && !d.revision?.includes('@'),
        ref + ' · reserve @ for revision links.',
      );
      const k = d.id.toLowerCase();
      if (ids.has(k)) {
        r.flag(
          'DUPLICATE_ID',
          ref,
          'Several records use ' + d.id + '.',
          'Resolve duplicate controlled IDs before relying on a transfer.',
          'conflict',
        );
        ids.set(k, null);
      } else ids.set(k, d);
      const missing = [
        'id',
        'area',
        'title',
        'revision',
        'owner',
        'receiver',
        'reviewBy',
        'trigger',
        'evidence',
        'limit',
        'ack',
      ];
      if (d.type === 'MOP') missing.push('ponr', 'backout');
      if (d.type === 'EOP') missing.push('safeState');
      const absent = missing.filter((f) => !controlled(d[f]));
      if (absent.length)
        r.gap(
          'DOCUMENT_GAPS',
          ref,
          'Unverified fields · ' + absent.join(', '),
          'Locate the controlled sections and obtain a review date.',
        );
      if (d.state !== 'current')
        r.gap(
          'UNCONTROLLED',
          ref,
          'State is ' + d.state + '.',
          'Verify the approved revision and replace temporary IDs.',
        );
      if (d.reviewBy < asOf) {
        stale++;
        r.flag(
          'OVERDUE',
          ref,
          'Review date was ' + d.reviewBy + '.',
          'Confirm the review owner and disposition.',
        );
      }
    }
    for (const [area, docs] of groups(documents, (d) => d.area.toLowerCase())) {
      const current = docs.filter((d) => usable(d) && ids.get(d.id.toLowerCase()) === d);
      const counts = Object.fromEntries(
        types.map((t) => [t, current.filter((d) => d.type === t).length]),
      );
      const gaps = needs.filter((t) => !counts[t]);
      if (gaps.length)
        r.gap(
          'COVERAGE',
          docs[0].area,
          'No uniquely identified current revision for ' + gaps.join(', ') + '.',
          'Confirm the scope or link the required procedure.',
        );
      matrix.push({ service: docs[0].area, ...counts, missing: gaps.join(', ') || '—' });
    }
    for (const [i, d] of documents.entries()) {
      const ref = asRef('documents', i, d.id);
      for (const link of keys(d.links)) {
        const [id, rev, ...rest] = link.split('@');
        const next = ids.get(id.toLowerCase());
        let issue = '';
        if (!usable(d) || ids.get(d.id.toLowerCase()) !== d) issue = 'Unresolved source';
        else if (rest.length || !controlled(rev) || !controlled(id)) issue = 'No unique revision';
        else if (!next) issue = next === null ? 'Ambiguous ID' : 'Target absent from supplied register';
        else if (next.revision !== rev || !usable(next)) issue = 'Revision unavailable';
        else if (!controlled(d.receiver) || !controlled(next.owner)) issue = 'Role evidence missing';
        else if (d.receiver.toLowerCase() !== next.owner.toLowerCase()) issue = 'Role mismatch';
        if (issue)
          r.flag(
            'HANDOFF',
            ref,
            link + ' · ' + issue + '.',
            'Check the target revision and who receives the task.',
            issue === 'Role mismatch' ? 'conflict' : 'missing',
          );
        handoffs.push({
          from: d.id,
          revision: d.revision || '—',
          state: d.state,
          to: link,
          availableRevision: next?.revision || '—',
          receiver: d.receiver ?? '—',
          owner: usable(next) && next.revision === rev ? next.owner || '—' : '—',
          observation: issue || 'Fields align',
        });
      }
    }
    if (!handoffs.length)
      r.gap(
        'NO_LINKS',
        'documents',
        'No cross-document transfers were supplied.',
        'Check whether the scope includes handoffs. Supply the link register where applicable.',
      );
    r.metric('Documents', documents.length);
    r.metric('Overdue', stale);
    r.metric('Transfers', handoffs.length);
    r.table('Coverage by service', matrix);
    r.table(
      'Procedure inventory',
      documents.map((d) => ({
        id: d.id,
        revision: d.revision ?? '—',
        state: d.state,
        service: d.area,
        title: d.title ?? '—',
        type: d.type,
        owner: d.owner ?? '—',
        receiver: d.receiver ?? '—',
        reviewBy: d.reviewBy ?? '—',
      })),
    );
    r.table('Transfer register', handoffs);
    r.note(
      'Coverage counts current identified revisions. Content accuracy, training and authority require separate checks. Inspect the underlying records before drawing conclusions.',
    );
  },
});
