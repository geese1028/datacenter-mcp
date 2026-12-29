import { z } from 'zod';

export const VERSION = '2.0.0';
export const LIMIT = 10000;
export const NOTICE =
  'Screening only. A qualified reviewer must verify the records and decide what to do. This report grants no work, acceptance or investment authority.';
export const validDay = (v) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
export const validStamp = (v) =>
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(
    v,
  ) &&
  validDay(v.slice(0, 10)) &&
  Number.isFinite(Date.parse(v));
export const text = (label, opts = {}) => ({ type: 'text', label, ...opts });
export const code = (label, opts = {}) => text(label, { id: true, max: 96, ...opts });
export const num = (label, min = 0, max = 1e9, opts = {}) => ({
  type: 'number',
  label,
  min,
  max,
  ...opts,
});
export const choice = (label, choices, opts = {}) => ({ type: 'choice', label, choices, ...opts });
export const day = (label, opts = {}) => ({ type: 'date', label, ...opts });
export const stamp = (label, opts = {}) => ({ type: 'stamp', label, ...opts });
export const rows = (label, fields, max = 1000, opts = {}) => ({
  type: 'rows',
  label,
  fields,
  max,
  ...opts,
});
export const opt = (f) => ({ ...f, optional: true });
export function blank(v) {
  return (
    v == null ||
    (typeof v === 'string' &&
      /^(?:\s*|[-–—]+|n\/?a|none|unknown|tbd|pending|missing|absent|unavailable|not (?:available|provided|recorded|verified)|todo|null|\?+)$/i.test(
        v.trim(),
      ))
  );
}
export const round = (x, p = 2) => {
  if (!Number.isFinite(x)) throw new Error('A calculation exceeded its supported range.');
  return Number(x.toFixed(p));
};
export function requireThat(test, message) {
  if (!test) throw new Error(message);
}
export function unique(values, label) {
  requireThat(
    new Set(values.map((x) => String(x).toLowerCase())).size === values.length,
    'Duplicate ' + label + '. Give every record a unique identifier.',
  );
}
export function keys(value) {
  if (!value) return [];
  const parts = value.split('|').map((s) => s.trim());
  requireThat(parts.every(Boolean), 'Empty list entry. Use | only between two identifiers.');
  return parts;
}
export const groups = (records, key) => {
  const result = new Map();
  records.forEach((item, i) => {
    const k = key(item, i);
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(item);
  });
  return result;
};
export const iso = (ms) => new Date(ms).toISOString().replace(':00.000Z', 'Z').replace('.000Z', 'Z');
export const list = (obj) => Object.entries(obj);
export const asRef = (key, i, id) => key + '[' + (i + 1) + ']' + (id ? ' · ' + id : '');
export const controlled = (v) =>
  !blank(v) &&
  !/\b(missing|not available|not provided|tbd|awaiting|pending|not assigned|no evidence)\b/i.test(v);
export const urlOK = (s) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
};
function schema(f) {
  let v;
  if (f.type === 'rows')
    v = z
      .array(z.object(shape(f.fields)).strict())
      .min(f.optional ? 0 : 1)
      .max(f.max);
  else if (f.type === 'number') {
    v = z.number().finite().min(f.min).max(f.max);
    if (f.integer) v = v.int();
  } else if (f.type === 'choice') v = z.enum(f.choices);
  else {
    v = z
      .string()
      .trim()
      .min(1)
      .max(f.max ?? 400)
      .regex(/^[^\u0000-\u0008\u000B\u000C\u000E-\u001F]*$/, 'Remove control characters');
    if (f.id) v = v.regex(/^[\p{L}\p{N}][\p{L}\p{N}_.:/@+ -]*$/u, 'Use a short identifier');
    if (f.type === 'stamp') v = v.refine(validStamp, 'Use a valid ISO timestamp with Z or UTC offset');
    if (f.type === 'date') v = v.refine(validDay, 'Use a valid calendar date YYYY-MM-DD');
    if (f.url) v = v.refine(urlOK, 'Use a public HTTPS reference');
  }
  if (f.optional) v = v.optional();
  return v.describe(
    f.label + (f.hint ? ' · ' + f.hint : '') + (f.type === 'stamp' ? ' · ISO 8601 with UTC offset' : ''),
  );
}
export const shape = (fields) => Object.fromEntries(list(fields).map(([k, f]) => [k, schema(f)]));
export class Review {
  constructor(tool) {
    this.tool = tool.slug;
    this.title = tool.title;
    this.version = VERSION;
    this.status = 'NO_FLAGS_IN_SCOPE';
    this.metrics = [];
    this.findings = [];
    this.findingCount = 0;
    this.tables = [];
    this.notes = [];
    this.reference = tool.source;
    this.scope = tool.scope;
    this.notice = NOTICE;
  }
  flag(code, ref, issue, action, level = 'review') {
    this.findingCount++;
    if (level === 'missing') this.status = 'INSUFFICIENT_EVIDENCE';
    else if (this.status === 'NO_FLAGS_IN_SCOPE') this.status = 'REVIEW_REQUIRED';
    if (this.findings.length < LIMIT) this.findings.push({ code, level, ref, issue, action });
  }
  gap(code, ref, issue, action) {
    this.flag(code, ref, issue, action, 'missing');
  }
  metric(label, value, unit = '') {
    this.metrics.push({ label, value, unit });
  }
  table(title, records) {
    if (records.length)
      this.tables.push({ title, count: records.length, rows: records.slice(0, LIMIT) });
  }
  note(text) {
    this.notes.push(text);
  }
  done() {
    if (this.findingCount > LIMIT || this.tables.some((t) => t.count > LIMIT))
      this.note(
        'Each list shows the first ' +
          LIMIT +
          ' rows. Filter the input for the remaining detail. Totals cover all records.',
      );
    return this;
  }
}
export function define(spec) {
  const inputSchema = z.object(shape(spec.fields)).strict();
  return {
    ...spec,
    inputSchema,
    run(input) {
      for (const [key, f] of list(spec.fields)) {
        if (f.type === 'rows' && Array.isArray(input?.[key]) && input[key].length > f.max)
          throw new Error(key + ' exceeds the ' + f.max + ' row limit.');
      }
      const result = inputSchema.safeParse(input);
      if (!result.success) {
        throw new Error(
          result.error.issues
            .slice(0, 5)
            .map(
              (i) =>
                i.path.map((k) => (typeof k === 'number' ? k + 1 : k)).join('.') + ' · ' + i.message,
            )
            .join(' / '),
        );
      }
      const r = new Review(spec);
      spec.review(result.data, r);
      return r.done();
    },
  };
}
export function convertField(value, f) {
  if (value === undefined || value === null || String(value).trim() === '') return undefined;
  if (
    f.type === 'number' &&
    typeof value === 'string' &&
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())
  )
    return Number(value);
  return value;
}
export const guide = (slug) => 'https://datacenterfieldguides.com/blog/' + slug;
