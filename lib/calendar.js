import { validDay, urlOK, requireThat } from './core.js';

export const calendarURL = 'https://datacenterfieldguides.com/calendar/calendar_data.js';
export const feedURL = 'https://datacenterfieldguides.com/feed.json';
const types = {
  form4: 'insider',
  form144: 'proposed',
  material: 'material',
  ownership_gov: 'ownership',
  earnings: 'earnings',
};
const states = {
  EXECUTED: 'reported',
  REPORTED: 'reported',
  SCHEDULED: 'scheduled',
  ESTIMATED: 'estimated',
  PROPOSED_NOT_EXECUTED: 'proposed',
};
const limit = 16 * 1024 * 1024;
function unpack(source) {
  requireThat(
    typeof source === 'string' && source.length <= limit,
    'Snapshot exceeds the 16 MiB limit.',
  );
  const clean = source
    .trim()
    .replace(/^window\.DCFG_CALENDAR_DATA\s*=\s*/, '')
    .replace(/;$/, '');
  return JSON.parse(clean);
}
const safeLink = (v) => (v && urlOK(v) ? v : undefined);
const compact = (record) =>
  Object.fromEntries(
    Object.entries(record).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
export function parseCalendar(raw, articles) {
  const snapshot = unpack(raw);
  requireThat(
    Array.isArray(snapshot?.events) && snapshot.events.length > 0 && snapshot.events.length <= 50000,
    'Expected DCFG calendar events.',
  );
  const records = snapshot.events.map((e) => {
    const kind = Object.hasOwn(types, e.event_type) ? types[e.event_type] : undefined;
    const status = Object.hasOwn(states, e.status) ? states[e.status] : undefined;
    requireThat(
      kind && status && validDay(e.date),
      'Unrecognized event type, date or status. Check snapshot format.',
    );
    const x = e.earnings;
    const matched =
      x?.xbrl_status === 'period_matched' && x.period_end && x.period_xbrl?.period_end === x.period_end;
    const label =
      e.event_type === 'form4' && e.insider?.trade_class
        ? e.form + ' · ' + e.insider.trade_class
        : e.form;
    return compact({
      id: e.id,
      ticker: e.ticker,
      date: e.date,
      kind,
      status,
      form: label,
      title: e.title,
      url: safeLink(e.url),
      capex: matched ? x.period_xbrl.capex : undefined,
      period: matched ? x.period_end : undefined,
    });
  });
  for (const x of snapshot.credit_ratings ?? []) {
    if (!validDay(x.as_of)) continue;
    records.push(
      compact({
        id: 'credit-' + x.ticker + '-' + x.as_of,
        ticker: x.ticker,
        date: x.as_of,
        kind: 'credit',
        status: 'reported',
        title:
          [x.ig_label, x.sp_rating, x.moodys_rating, x.fitch_rating].filter(Boolean).join(' · ') ||
          'Credit snapshot',
        url: safeLink(x.source_url),
      }),
    );
  }
  for (const x of snapshot.buybacks ?? []) {
    if (!validDay(x.as_of)) continue;
    records.push(
      compact({
        id: 'buyback-' + x.ticker + '-' + x.as_of,
        ticker: x.ticker,
        date: x.as_of,
        kind: 'buyback',
        status: 'reported',
        title:
          [
            x.status_label,
            x.program_name,
            x.authorized_display ? 'Authorized ' + x.authorized_display : null,
            x.executed_cum_display ? 'Cumulative ' + x.executed_cum_display : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Repurchase snapshot',
        url: safeLink(x.source_url),
      }),
    );
  }
  if (articles) {
    const feed = unpack(articles);
    requireThat(Array.isArray(feed.items), 'Expected a DCFG JSON Feed.');
    for (const [i, a] of feed.items.entries()) {
      if (
        !a.tags?.includes('IDC Investing') ||
        !safeLink(a.url) ||
        !validDay(a.date_published?.slice(0, 10))
      )
        continue;
      records.push({
        id: 'article-' + i,
        ticker: 'DCFG',
        date: a.date_published.slice(0, 10),
        title: a.title,
        kind: 'research',
        status: 'published',
        url: a.url,
      });
    }
  }
  return { records, snapshot: snapshot.metadata?.generated_utc || 'Date unavailable' };
}
async function readPublic(url) {
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20000),
  });
  requireThat(response.ok, 'Public data unavailable · HTTP ' + response.status);
  const reader = response.body.getReader();
  const chunks = [],
    decoder = new TextDecoder();
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      requireThat(size <= limit, 'Public snapshot is too large.');
      chunks.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    await reader.cancel();
  }
  return chunks.join('') + decoder.decode();
}
// These are the only two URLs. No user filters, tokens or local data are sent.
export async function liveCalendar() {
  const [raw, feed] = await Promise.all([readPublic(calendarURL), readPublic(feedURL)]);
  return parseCalendar(raw, feed);
}
