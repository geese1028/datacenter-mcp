import { define, choice, opt, guide, requireThat } from '../core.js';
// Each scene has two follow-ups, selected by the trainee's first decision.
const drills = {
  freshness: {
    scene:
      'At 14:00 a training dashboard reopens. It reads “Normal” with zero alarms. The display clock is live and the last sample time is hidden. The handover log agrees.',
    question: 'What would you enter in the exercise record?',
    options: [
      'Confirm the readings from the display clock.',
      'Record the readings as unverified and request source times.',
      'Declare that an alarm occurred.',
    ],
    answer: 1,
    why: 'The clock can advance independently of the measurements. An old value cannot establish a current event.',
    follow: [
      'The source log arrives. The status sample is at 14:00 and the alarm-count sample is at 13:12.',
      'A reviewer challenges the entry. The alarm count comes from a cache with no dated source record.',
    ],
    question2: 'What can the reviewer substantiate?',
    options2: [
      'Both readings are current.',
      'A plant failure occurred.',
      'The alarm count has no current support.',
    ],
    answer2: 2,
    why2: 'Record each signal with its own sample time and quality. Assign a role and next check for the unresolved reading.',
  },
  witness: {
    scene:
      'Two fictional test records list different job titles for the witness. Both checks need an uninterrupted 15 minutes. The roster maps both titles to reviewer K. A ends at 10:40 and K leaves at 10:50.',
    question: 'What belongs in the planning log?',
    options: [
      'A five-minute shortfall for the second check.',
      'Two independent witnesses.',
      'A completed second check.',
    ],
    answer: 0,
    why: 'One person holds both roles. Only ten minutes remain.',
    follow: [
      'The customer extends access by 30 minutes. K’s booking is unchanged.',
      'A second booking request went out. Nobody has acknowledged it.',
    ],
    question2: 'Which record would resolve the coverage question?',
    options2: [
      'A longer access window.',
      'A confirmed booking for a qualified witness covering the entire check.',
      'An outgoing request for another witness.',
    ],
    answer2: 1,
    why2: 'An access extension and an unanswered request leave the person’s availability unresolved.',
  },
  handback: {
    scene:
      'The training packet contains a maintenance completion note for unit B. The duty register requires a witnessed performance record tied to unit B and a named receiving role.',
    question: 'Which conclusion can the note support?',
    options: [
      'All duty tests were witnessed.',
      'The receiver has accepted B.',
      'The contractor reported completion.',
    ],
    answer: 2,
    why: 'Work completion and demonstrated duty have distinct records.',
    follow: [
      'The signed test sheet arrives. It identifies unit A.',
      'A supervisor requests evidence. The attached sheet omits the unit identifier.',
    ],
    question2: 'How would you close the exercise?',
    options2: [
      'Keep B unverified and request a traceable record and receiver.',
      'Treat the sheet as proof for both units.',
      'Copy the previous acceptance date.',
    ],
    answer2: 0,
    why2: 'Require a match between the test, asset, duty and receiving role. Do not change a record to hide a mismatch.',
  },
};
const letters = ['A', 'B', 'C'];
const formatted = (q, options) => q + ' ' + options.map((v, i) => letters[i] + '. ' + v).join(' ');
export const drill = define({
  slug: 'drill',
  name: 'run_shift_drill',
  title: 'Shift exercise',
  group: 'Operations',
  summary: 'Rehearse a handover decision and test it again when a new record arrives.',
  source: guide('a-drill-is-not-an-incident'),
  scope:
    'Fictional tabletop exercise. Start with both answers blank. Record a choice, read the follow-up, then answer again. No live plant instructions or staff assessment.',
  fields: {
    scenario: choice('Exercise', ['freshness', 'witness', 'handback']),
    first: opt(choice('Initial answer', letters)),
    second: opt(choice('Follow-up answer', letters)),
  },
  example: { scenario: 'freshness' },
  review({ scenario, first, second }, r) {
    requireThat(first || !second, 'Answer the first question before the follow-up.');
    const d = drills[scenario],
      a = letters.indexOf(first),
      b = letters.indexOf(second);
    const q1 = formatted(d.question, d.options),
      q2 = formatted(d.question2, d.options2);
    const next = d.follow[a === d.answer ? 0 : 1];
    r.metric('Stage', second ? 'Debrief' : first ? 'Follow-up' : 'Opening');
    r.metric('Responses', second ? '2 / 2' : first ? '1 / 2' : '0 / 2');
    if (!second) {
      r.status = 'IN_PROGRESS';
      r.note(first ? next : d.scene);
      r.note(first ? q2 : q1);
      r.prompt = {
        text: first ? next : d.scene,
        question: first ? d.question2 : d.question,
        choices: first ? d.options2 : d.options,
        field: first ? 'second' : 'first',
      };
      return;
    }
    const records = [
      {
        stage: 'Initial',
        context: d.scene,
        answer: d.options[a],
        supported: a === d.answer,
        review: d.why,
      },
      {
        stage: 'Follow-up',
        context: next,
        answer: d.options2[b],
        supported: b === d.answer2,
        review: d.why2,
      },
    ];
    for (const entry of records)
      if (!entry.supported) r.flag('DISCUSS', entry.stage, entry.answer, entry.review);
    r.metric('Supported choices', records.filter((x) => x.supported).length + ' / 2');
    r.table('Exercise record', records);
    r.note(
      'Debrief with the receiving role. Identify the missing record, its owner and the next check. Keep exercise records separate from incident records.',
    );
  },
});
