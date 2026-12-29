import { convertField, requireThat } from './core.js';
import { fromRegister } from './reviews/library.js';

// RFC-style quoting, including embedded line breaks. Reject width changes and ambiguous headers.
export function parseCSV(raw, max = 100000) {
  if (typeof raw !== 'string' || raw.length > 32 * 1024 * 1024)
    throw new Error('CSV must be UTF-8 text under 32 MiB.');
  const data = raw.replace(/^\uFEFF/, '');
  const rows = [];
  let headers,
    record = [],
    cell = '',
    quoted = false,
    closed = false;
  const finish = () => {
    record.push(cell);
    cell = '';
    closed = false;
    if (record.length > 128) throw new Error('Too many CSV columns.');
  };
  const emit = () => {
    finish();
    if (record.length === 1 && record[0] === '') {
      record = [];
      return;
    }
    if (!headers) {
      headers = record.map((k) => k.trim());
      requireThat(
        headers.every((k) => k && !['__proto__', 'constructor', 'prototype'].includes(k)) &&
          new Set(headers).size === headers.length,
        'Use unique, non-empty header names.',
      );
    } else {
      requireThat(
        record.length === headers.length,
        'CSV data row ' +
          (rows.length + 1) +
          ' has ' +
          record.length +
          ' fields. Expected ' +
          headers.length +
          '.',
      );
      requireThat(rows.length < max, 'This input accepts up to ' + max + ' rows.');
      rows.push(Object.fromEntries(headers.map((key, i) => [key, record[i]])));
    }
    record = [];
  };
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (quoted) {
      if (c === '"') {
        if (data[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += c;
    } else if (c === ',') finish();
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && data[i + 1] === '\n') i++;
      emit();
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (c === '"' || closed)
      throw new Error(
        'Unexpected quote or text after closing quote at CSV data row ' + (rows.length + 1) + '.',
      );
    else cell += c;
  }
  requireThat(!quoted, 'Unclosed CSV quote.');
  if (record.length || cell || closed) emit();
  requireThat(rows.length > 0, 'CSV needs headers and at least one record.');
  return rows;
}
export function importRows(tool, key, raw) {
  const spec = Object.hasOwn(tool.fields, key) ? tool.fields[key] : null;
  requireThat(spec?.type === 'rows', 'Select an existing table.');
  const records = parseCSV(raw, spec.max);
  if (key === 'documents' && Object.hasOwn(records[0], 'Procedure type')) return fromRegister(records);
  const missing = Object.keys(spec.fields).filter(
    (k) => !spec.fields[k].optional && !Object.hasOwn(records[0], k),
  );
  const unknown = Object.keys(records[0]).filter((k) => !Object.hasOwn(spec.fields, k));
  requireThat(
    !(missing.length + unknown.length),
    [
      missing.length ? 'Missing columns · ' + missing.join(', ') : '',
      unknown.length ? 'Unrecognized columns · ' + unknown.join(', ') : '',
    ]
      .filter(Boolean)
      .join('. '),
  );
  return records.map((row) =>
    Object.fromEntries(
      Object.entries(row)
        .map(([k, v]) => [k, convertField(v, spec.fields[k])])
        .filter(([, v]) => v !== undefined),
    ),
  );
}
export function csv(rows, columns = Object.keys(rows[0] || {})) {
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (typeof v === 'string' && (/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(s) || /^[\r\n\t]/.test(s)))
      s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    '\uFEFF' +
    [columns, ...rows.map((r) => columns.map((k) => r[k]))]
      .map((a) => a.map(cell).join(','))
      .join('\r\n') +
    '\r\n'
  );
}
export function summaryText(r) {
  return [
    r.title + ' · ' + r.status,
    r.notice,
    ...r.metrics.map((m) => (m.label + '  ' + m.value + ' ' + m.unit).trim()),
    '',
    ...r.findings.map((f) => '[' + f.code + '] ' + f.ref + '\n' + f.issue + ' ' + f.action),
    ...r.tables.flatMap((t) => [
      '',
      t.title + ' (' + t.count + ')',
      Object.keys(t.rows[0]).join('  |  '),
      ...t.rows.map((row) => Object.values(row).join('  |  ')),
    ]),
    '',
    ...r.notes,
    r.reference,
  ].join('\n');
}
