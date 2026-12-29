import {
  define,
  code,
  num,
  text,
  stamp,
  rows,
  opt,
  keys,
  unique,
  asRef,
  iso,
  round,
  requireThat,
  guide,
  controlled,
} from '../core.js';
const mins = (label) => num(label, 0, 43200, { integer: true });
const at = (time) => '2027-01-14T' + time + 'Z';

export const windowTool = define({
  slug: 'window',
  name: 'audit_maintenance_window',
  title: 'Maintenance window',
  group: 'Operations',
  summary: 'Find double bookings and the first deadline a delayed job would miss.',
  scope:
    'Rows set priority. Each job needs every listed resource exclusively for its entire duration. Enter the earliest resource release deadline. Include closeout in the duration if it belongs in this window.',
  source: guide('two-mops-one-maintenance-window'),
  fields: {
    jobs: rows(
      'Bookings in priority order',
      {
        id: code('Job'),
        resources: text('Exclusive resources', {
          hint: 'Use | between identifiers. Use the same ID for one person across jobs.',
        }),
        ready: stamp('Ready at'),
        duration: num('Duration (min)', 1, 43200, { integer: true }),
        delay: mins('Delay (min)'),
        transfer: mins('Transfer (min)'),
        accessEnd: stamp('Access ends'),
        availableUntil: stamp('Resource leaves'),
        after: opt(text('Wait for', { hint: 'Earlier job IDs separated by |' })),
      },
      500,
    ),
  },
  example: {
    jobs: [
      {
        id: 'Check A',
        resources: 'Witness 1',
        ready: at('21:10'),
        duration: 15,
        delay: 15,
        transfer: 0,
        accessEnd: at('22:00'),
        availableUntil: at('21:45'),
      },
      {
        id: 'Check B',
        resources: 'Witness 1',
        ready: at('21:30'),
        duration: 15,
        delay: 0,
        transfer: 0,
        accessEnd: at('22:00'),
        availableUntil: at('21:45'),
      },
    ],
  },
  review({ jobs }, r) {
    unique(
      jobs.map((j) => j.id),
      'job ID',
    );
    const actual = [],
      busy = new Map(),
      finished = new Map(),
      conflicts = [];
    let worst = Infinity,
      missed = 0,
      first;
    for (const [i, j] of jobs.entries()) {
      const ref = asRef('jobs', i, j.id);
      const resources = keys(j.resources);
      requireThat(
        resources.length > 0 && resources.length <= 32 && resources.every(controlled),
        ref + ' · identify each exclusive resource.',
      );
      unique(resources, 'resource in ' + j.id);
      const ready = Date.parse(j.ready) + j.delay * 60000;
      let start = ready,
        driver = 'Ready time',
        predecessor,
        release;
      requireThat(controlled(j.id), ref + ' · supply a job identifier.');
      for (const pred of keys(j.after)) {
        requireThat(
          finished.has(pred.toLowerCase()),
          ref + ' · ' + pred + ' must appear earlier in the plan.',
        );
        const t = finished.get(pred.toLowerCase());
        predecessor = Math.max(predecessor ?? t, t);
        if (t > start) {
          start = t;
          driver = 'After ' + pred;
        }
      }
      for (const resource of resources) {
        const prev = busy.get(resource.toLowerCase());
        if (!prev) continue;
        const t = prev.end + j.transfer * 60000;
        release = Math.max(release ?? t, t);
        if (t > ready)
          conflicts.push({
            resource,
            previous: prev.id,
            job: j.id,
            requested: iso(ready),
            available: iso(t),
            waitMin: round((t - ready) / 60000, 6),
          });
        if (t > start) {
          start = t;
          driver = prev.id + ' · ' + resource;
        }
      }
      if (start > ready)
        r.flag(
          'WAIT',
          ref,
          driver + ' shifts the requested start by ' + round((start - ready) / 60000, 6) + ' min.',
          'Confirm the waiting point and review downstream reservations.',
        );
      const end = start + j.duration * 60000;
      const access = Date.parse(j.accessEnd),
        leave = Date.parse(j.availableUntil),
        deadline = Math.min(access, leave);
      const bound = access === leave ? 'Both deadlines' : access < leave ? 'Access' : 'Resource';
      const slack = (deadline - end) / 60000;
      if (slack < worst) {
        worst = slack;
        first = j.id;
      }
      if (slack < 0) {
        missed++;
        r.flag(
          'SHORTFALL',
          ref,
          bound + ' deadline falls ' + round(-slack, 6) + ' min before the earliest finish.',
          'Confirm additional coverage or a revised booking. Recheck every dependent job.',
          'conflict',
        );
      } else if (slack === 0)
        r.flag(
          'NO_BUFFER',
          ref,
          'The job ends at its limiting deadline.',
          'Verify transfer and closeout allowances.',
        );
      actual.push({
        job: j.id,
        resources: j.resources,
        ready: iso(ready),
        start: iso(start),
        finish: iso(end),
        deadline: iso(deadline),
        bound,
        marginMin: round(slack, 6),
        planned: iso(Date.parse(j.ready)),
        delayMin: j.delay,
        predecessorEnd: predecessor === undefined ? '—' : iso(predecessor),
        resourceReady: release === undefined ? '—' : iso(release),
        transferMin: j.transfer,
        accessEnd: iso(access),
        resourceEnd: iso(leave),
        driver,
      });
      finished.set(j.id.toLowerCase(), end);
      for (const k of resources) busy.set(k.toLowerCase(), { id: j.id, end });
    }
    r.metric('Tightest margin', round(worst, 6), 'min');
    r.metric('Limiting job', first);
    r.metric('Missed deadlines', missed);
    r.table('Earliest schedule · UTC', actual);
    r.table('Resource waits', conflicts);
    r.note(
      'Transfer time applies to resources moving from an earlier booking. A resource is assumed available for its first job. Check qualification, travel, relief and recovery separately.',
    );
  },
});
