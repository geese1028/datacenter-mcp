export function el(tag, cls = '', text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
export const $ = (id) => document.getElementById(id);
export const button = (label, handler, cls = '') => {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', handler);
  return b;
};
const displayValue = (v) => (typeof v === 'number' && v < 0 ? '−' + Math.abs(v) : String(v));
const time = (v) => new Date(v).toISOString().slice(11, 16);
const align = (val, lo, hi) => (100 * (val - lo)) / (hi - lo) + '%';
const human = (k) =>
  k
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (s) => s.toUpperCase())
    .replaceAll('_', ' ');
export function pager(total, current, size, change) {
  const p = el('div', 'pager');
  const last = Math.ceil(total / size) - 1;
  const prev = button('Previous', () => change(current - 1)),
    next = button('Next', () => change(current + 1));
  prev.disabled = current === 0;
  next.disabled = current >= last;
  p.append(
    prev,
    el('span', '', current * size + 1 + '–' + Math.min(total, (current + 1) * size) + ' of ' + total),
    next,
  );
  if (last >= 3) {
    const jump = el('input', 'jump');
    jump.type = 'number';
    jump.step = 1;
    jump.min = 1;
    jump.max = last + 1;
    const label = size === 1 ? 'Row' : 'Page';
    jump.placeholder = label;
    jump.setAttribute('aria-label', 'Go to ' + label.toLowerCase() + ' (1–' + (last + 1) + ')');
    const go = () => {
      if (!jump.value || !jump.checkValidity()) {
        jump.focus();
        jump.reportValidity();
        return;
      }
      change(Number(jump.value) - 1);
    };
    jump.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        go();
      }
    });
    p.append(jump, button('Go', go));
  }
  return p;
}
function timeline(summary, r) {
  const rows = r.tables[0].rows;
  const [margin, driver, missed] = r.metrics;
  const main = el('div', 'timeMetric');
  const value = el('div', 'heroNumber' + (margin.value < 0 ? ' late' : ''), displayValue(margin.value));
  value.append(el('small', '', ' min'));
  main.append(
    el('span', 'cap', 'Tightest margin'),
    value,
    el(
      'p',
      '',
      driver.value + ' · ' + missed.value + ' missed deadline' + (missed.value === 1 ? '' : 's'),
    ),
  );
  const plot = el('div', 'plot'),
    head = el('div', 'plotHead'),
    legend = el('div', 'legend');
  legend.append(el('span', '', 'Booked'), el('span', '', 'Overrun'));
  head.append(el('span', '', 'Schedule · UTC'), legend);
  plot.append(head);
  const shown =
    rows.length > 5
      ? [...rows.slice(0, 4), rows.find((j) => j.job === driver.value)].filter(
          (x, i, a) => x && a.indexOf(x) === i,
        )
      : rows;
  const lo = Math.min(...shown.flatMap((j) => [Date.parse(j.ready), Date.parse(j.deadline)]));
  const hi = Math.max(...shown.flatMap((j) => [Date.parse(j.finish), Date.parse(j.deadline)]));
  const axis = el('div', 'trackrow'),
    labels = el('div', 'timeLabels');
  for (const item of [lo, (lo + hi) / 2, hi]) labels.append(el('span', '', time(item)));
  axis.append(el('span', '', rows.length > shown.length ? 'Selected' : ''), labels);
  const dateSpan = new Date(lo).toISOString().slice(0, 10) !== new Date(hi).toISOString().slice(0, 10);
  for (const j of shown) {
    const line = el('div', 'trackrow'),
      track = el('div', 'track'),
      label = el('span', 'job', j.job);
    const start = Date.parse(j.start),
      end = Date.parse(j.finish),
      deadline = Date.parse(j.deadline);
    const segment = (a, b, css) => {
      if (b <= a) return;
      const bar = el('span', css);
      bar.style.left = align(a, lo, hi);
      bar.style.width = align(b - a, 0, hi - lo);
      track.append(bar);
    };
    segment(start, Math.min(end, deadline), 'bar');
    segment(Math.max(start, deadline), end, 'bar excess');
    const cut = el('span', 'deadline');
    cut.style.left = align(deadline, lo, hi);
    const caption = 'Start ' + j.start + ' · finish ' + j.finish + ' · deadline ' + j.deadline;
    track.append(cut);
    track.title = caption;
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', caption);
    label.title = j.job;
    line.append(label, track);
    plot.append(line);
  }
  plot.append(axis);
  if (dateSpan) plot.append(el('span', 'small', 'Crosses a UTC date boundary. See the schedule below.'));
  summary.append(main, plot);
}
function tableView(table, print) {
  const section = el('section');
  const draw = (page = 0) => {
    const max = print ? Math.min(table.rows.length, 250) : 15;
    const rows = table.rows.slice(page * max, page * max + max);
    const scroll = el('div', 'scroll'),
      grid = el('table'),
      head = el('thead'),
      header = el('tr'),
      body = el('tbody');
    const keys = Object.keys(rows[0]);
    const caption = table.title + ' · ' + table.count;
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', caption);
    grid.setAttribute('aria-label', caption);
    for (const k of keys) header.append(el('th', '', human(k)));
    head.append(header);
    for (const x of rows) {
      const tr = el('tr');
      for (const k of keys) {
        const v = x[k],
          td = el('td');
        if (['source', 'url'].includes(k) && typeof v === 'string' && /^https:\/\//.test(v) && !print) {
          const link = el('a', '', new URL(v).hostname + '');
          link.href = v;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          td.append(link);
        } else td.textContent = displayValue(v ?? '—');
        tr.append(td);
      }
      body.append(tr);
    }
    grid.append(head, body);
    scroll.append(grid);
    section.replaceChildren(el('h2', '', caption), scroll);
    if (print && table.rows.length > max)
      section.append(
        el(
          'p',
          'note',
          'Printout limited to the first 250 rows. See exported report for further entries.',
        ),
      );
    if (table.rows.length > max) section.append(pager(table.rows.length, page, max, draw));
  };
  draw();
  return section;
}
function findings(r, print) {
  const container = $('findings');
  if (!r.findings.length) {
    container.replaceChildren(
      el(
        'div',
        'flag',
        r.status === 'IN_PROGRESS'
          ? 'The exercise record appears after the second answer.'
          : 'No flags in the supplied scope. Verify the source records before relying on this result.',
      ),
    );
    return;
  }
  const draw = (page = 0) => {
    const max = print ? Math.min(r.findings.length, 250) : 4;
    container.replaceChildren();
    for (const f of r.findings.slice(page * max, page * max + max)) {
      const card = el('article', 'flag'),
        top = el('div', 'cap');
      top.append(
        el(
          'span',
          f.level === 'missing' || f.level === 'conflict' ? 'missing' : 'caution',
          f.code.replaceAll('_', ' '),
        ),
        el('span', '', f.ref),
      );
      card.append(top, el('h3', '', f.issue), el('p', '', f.action));
      container.append(card);
    }
    if (print && r.findings.length > max)
      container.append(el('p', 'note', 'Printout limited to the first 250 findings.'));
    if (r.findings.length > max) container.append(pager(r.findings.length, page, max, draw));
  };
  draw();
}
export function showReport(state, answer, print = false) {
  const r = state.report;
  const stage = $('stage');
  for (const id of ['stage', 'findings', 'tables', 'notes', 'count']) $(id).replaceChildren();
  $('export').hidden = !r;
  $('freshness').textContent = r ? 'Results up to date' : 'Run to refresh results';
  if (!r) {
    stage.append(el('div', 'statusline', 'Edit the inputs and run a new review.'));
    $('findings').append(el('div', 'flag', 'Waiting for a valid input set.'));
    return;
  }
  const summary = el('div', 'summary');
  if (r.tool === 'window') timeline(summary, r);
  else if (r.prompt) {
    const q = r.prompt,
      card = el('div', 'quiz');
    card.append(el('p', '', q.text), el('h2', '', q.question));
    q.choices.forEach((v, i) =>
      card.append(button('ABC'[i] + '. ' + v, () => answer(q.field, 'ABC'[i]))),
    );
    summary.append(card);
  } else {
    const list = el('div', 'readouts');
    for (const m of r.metrics) {
      const cell = el('div', 'metric'),
        value = el('strong', '', displayValue(m.value));
      if (m.unit) value.append(el('small', '', ' ' + m.unit));
      cell.append(el('span', '', m.label), value);
      list.append(cell);
    }
    summary.append(list);
  }
  const status = el('div', 'statusline');
  const names = {
    NO_FLAGS_IN_SCOPE: 'No flags in scope',
    INSUFFICIENT_EVIDENCE: 'Evidence missing',
    REVIEW_REQUIRED: 'Review required',
    IN_PROGRESS: 'Exercise in progress',
  };
  status.append(
    el(
      'span',
      'state ' +
        (r.status === 'REVIEW_REQUIRED'
          ? 'caution'
          : r.status === 'INSUFFICIENT_EVIDENCE'
            ? 'missing'
            : ''),
      names[r.status],
    ),
    el('span', '', state.origin),
  );
  const jump = el('a', '', 'View records');
  jump.href = '#tables';
  if (r.tables.length) {
    jump.addEventListener('click', (e) => {
      e.preventDefault();
      $('tables').scrollIntoView({ block: 'start' });
    });
    status.append(el('span', 'spacer'), jump);
  }
  summary.append(status);
  stage.append(summary);
  $('count').textContent = r.findingCount + ' finding' + (r.findingCount === 1 ? '' : 's');
  findings(r, print);
  for (const t of r.tables) $('tables').append(tableView(t, print));
  for (const note of r.notes) $('notes').append(el('p', '', note));
}
