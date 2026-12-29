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
  guide,
  controlled,
  unique,
} from '../core.js';
export const handover = define({
  slug: 'handover',
  name: 'audit_handover',
  title: 'Handover evidence',
  group: 'Operations',
  summary:
    'Separate document receipt, witnessed results and accepted scope. Track open items to their owners.',
  source: guide('do-not-test-in-the-handover-meeting'),
  scope:
    'List each required deliverable once. Record the evidence actually in hand. Signatures, custody boundaries and the final decision stay with the designated people.',
  fields: {
    asOf: day('As of'),
    receiver: opt(text('Receiving role')),
    items: rows(
      'Required deliverables',
      {
        id: code('Item'),
        scope: text('Required scope'),
        critical: choice('Priority', ['blocking', 'routine']),
        expected: code('Required revision'),
        supplied: opt(code('Received revision')),
        evidence: opt(text('Record reference')),
        requiresTest: choice('Test required', ['yes', 'no']),
        witness: opt(code('Witness record')),
        result: choice('Test result', ['met', 'exception', 'unverified', 'out of scope']),
        decision: choice('Disposition', ['pending', 'accepted', 'deferred', 'returned']),
        authorization: opt(code('Decision record')),
        owner: opt(text('Accountable role')),
        due: opt(day('Next check')),
      },
      3000,
    ),
    defects: opt(
      rows(
        'Linked defects',
        {
          id: code('Defect'),
          item: code('Item ID'),
          condition: text('Open condition'),
          owner: opt(text('Owner')),
          due: opt(day('Due')),
          state: choice('State', ['open', 'reported fixed', 'retested']),
          proof: opt(text('Retest reference')),
        },
        5000,
      ),
    ),
  },
  example: {
    asOf: '2027-01-14',
    receiver: 'Operations lead',
    items: [
      {
        id: 'H1',
        scope: 'Alarm history export',
        critical: 'blocking',
        expected: 'R4',
        supplied: 'R3',
        evidence: 'Receipt 7',
        requiresTest: 'yes',
        result: 'unverified',
        decision: 'accepted',
        authorization: 'Record 1',
        owner: 'Controls lead',
        due: '2027-01-10',
      },
      {
        id: 'H2',
        scope: 'Document index',
        critical: 'routine',
        expected: 'R2',
        supplied: 'R2',
        evidence: 'Register 9',
        requiresTest: 'no',
        result: 'out of scope',
        decision: 'accepted',
        authorization: 'Receipt 9',
        owner: 'Custodian',
      },
    ],
    defects: [
      {
        id: 'D1',
        item: 'H1',
        condition: 'Time source unresolved',
        owner: 'Controls lead',
        due: '2027-01-18',
        state: 'reported fixed',
      },
    ],
  },
  review({ asOf, receiver, items, defects = [] }, r) {
    unique(
      items.map((a) => a.id),
      'deliverable',
    );
    unique(
      defects.map((a) => a.id),
      'defect',
    );
    if (!controlled(receiver))
      r.gap(
        'RECEIVER',
        'Review',
        'No receiving role.',
        'Identify the party responsible for the handover.',
      );
    const known = new Set(items.map((a) => a.id)),
      unresolved = new Set(),
      register = [],
      open = [];
    for (const [i, d] of defects.entries()) {
      const ref = asRef('defects', i, d.id);
      if (!controlled(d.id) || !controlled(d.condition))
        r.gap(
          'DEFECT_SCOPE',
          ref,
          'No traceable defect identifier or condition.',
          'Check the original exception.',
        );
      if (!known.has(d.item))
        r.gap(
          'ORPHAN',
          ref,
          'No deliverable for ' + d.item + '.',
          'Map the defect to the controlled scope.',
        );
      if (d.state === 'retested' && controlled(d.proof)) continue;
      unresolved.add(d.item);
      if (d.state !== 'open')
        r.gap(
          'RETEST',
          ref,
          'Remedy lacks a documented retest.',
          'Request a repeat test tied to the original exception.',
        );
      if (!controlled(d.owner) || !d.due)
        r.gap('ASSIGN', ref, 'Missing owner or due date.', 'Assign the next check.');
      if (d.due < asOf)
        r.flag(
          'LATE_DEFECT',
          ref,
          'Defect check overdue.',
          'Escalate the record to the designated owner.',
        );
      open.push({
        id: d.id,
        item: d.item,
        condition: d.condition,
        owner: d.owner || '—',
        due: d.due || '—',
        state: d.state,
      });
    }
    let pending = 0,
      blocking = 0;
    for (const [i, x] of items.entries()) {
      const ref = asRef('items', i, x.id),
        issues = [];
      if (!controlled(x.id) || !controlled(x.scope)) issues.push('scope identity');
      if (!controlled(x.evidence) || !controlled(x.supplied)) issues.push('receipt');
      if (x.expected !== x.supplied || !controlled(x.expected)) issues.push('revision');
      if (x.requiresTest === 'yes' && (!controlled(x.witness) || x.result !== 'met'))
        issues.push('witnessed result');
      if (x.result === 'exception') issues.push('test exception');
      if (unresolved.has(x.id)) issues.push('linked defect');
      if (!controlled(x.authorization)) issues.push('decision record');
      if (!controlled(x.owner)) issues.push('accountable role');
      if (issues.length)
        r.gap(
          'SCOPE',
          ref,
          'Unresolved · ' + issues.join(', ') + '.',
          'Trace the exact scope to a current record.',
        );
      if (x.decision === 'accepted' && issues.length)
        r.flag(
          'CONTRADICTION',
          ref,
          'Acceptance recorded with unresolved evidence.',
          'Ask the signer to clarify the scope and restrictions.',
          'conflict',
        );
      if (x.decision !== 'accepted' || issues.length) {
        pending++;
        if (x.critical === 'blocking') blocking++;
        if (!x.due)
          r.gap(
            'UNSCHEDULED',
            ref,
            'Next review date missing.',
            'Set a follow-up with the accountable role.',
          );
        else if (x.due < asOf)
          r.flag('OVERDUE', ref, 'Item review date passed.', 'Request an updated disposition.');
        if (x.decision !== 'accepted')
          r.flag(
            'OPEN',
            ref,
            'Disposition · ' + x.decision + '.',
            'Maintain the scope restriction until the receiver decides.',
          );
      }
      register.push({
        id: x.id,
        scope: x.scope,
        priority: x.critical,
        decision: x.decision,
        unresolved: issues.join(', ') || '—',
        owner: x.owner || '—',
        due: x.due || '—',
      });
    }
    r.metric('Deliverables', items.length);
    r.metric('Need follow-up', pending);
    r.metric('Blocking items', blocking);
    r.metric('Open defects', open.length);
    r.table('Scope register', register);
    r.table('Defects to recheck', open);
    r.note(
      'A reported repair stays open without a retest reference. No records outside the supplied lists were checked.',
    );
  },
});
