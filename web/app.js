import { tools } from '../lib/catalog.js';
import { convertField, VERSION, NOTICE } from '../lib/core.js';
import { csv, importRows } from '../lib/io.js';
import { workbook } from '../lib/workbook.js';
import { liveCalendar } from '../lib/calendar.js';
import { el, $, button, pager, showReport } from './report.js';

const sample = 'Fictional example';
const sessions = new Map();
const hub = $('fieldhub');
const hubTitle = document.title;
function selectPage(slug, review) {
  const companion = document.querySelector(
    '[data-companion="' + (['review', 'auditor', 'gb300'].includes(slug) ? slug : 'none') + '"]',
  );
  const active = !!(review || companion);
  hub.classList.toggle('is-active', active);
  $('workspace').hidden = !active;
  $('calculator').hidden = !review;
  $('toolpick').value = active ? slug : '';
  $('tool-index').hidden = active;
  for (const section of document.querySelectorAll('[data-companion]'))
    section.hidden = section !== companion;
  for (const a of $('tools').querySelectorAll('a')) {
    if (active && a.hash === '#' + slug) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (!review) {
    document.title = companion
      ? companion.querySelector('h2').textContent + ' · ' + hubTitle
      : hubTitle;
    if (!companion) $('toolpick').value = '';
  }
  if (slug === 'downloads') {
    $('downloads').scrollIntoView({ block: 'start' });
    $('downloads').focus({ preventScroll: true });
  } else {
    window.scrollTo(0, 0);
    if (active) $('workspace').focus({ preventScroll: true });
    else if (slug === 'all') $('hub-heading').focus({ preventScroll: true });
  }
  return !!review;
}
let tool,
  state,
  timer,
  loadID = 0;
function toast(msg) {
  clearTimeout(timer);
  $('notify').textContent = msg;
  timer = setTimeout(() => ($('notify').textContent = ''), 4500);
}
function fail(error) {
  const box = $('validation');
  box.hidden = false;
  box.textContent = error.message || String(error);
  box.scrollIntoView({ block: 'nearest' });
  $('freshness').textContent = 'Check the input';
}
function save(body, file, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = el('a');
  a.download = 'dcfg-' + tool.slug + '-' + file;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function choose(accept, handler) {
  const picker = el('input');
  picker.type = 'file';
  picker.accept = accept;
  const id = ++loadID;
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file || id !== loadID) return;
    try {
      if (file.size > 32 * 1024 * 1024) throw new Error('Choose a UTF-8 file under 32 MiB.');
      const content = await file.text();
      if (id === loadID) handler(content.replace(/^\uFEFF/, ''));
    } catch (e) {
      if (id === loadID) fail(e);
    }
  };
  picker.click();
}
function renderReport(print = false) {
  showReport(
    state,
    (field, letter) => {
      state.input[field] = letter;
      state.origin = 'Tabletop exercise';
      state.edited = true;
      renderEditor();
      run();
    },
    print,
  );
}
function invalidate(table = false) {
  loadID++;
  if (table && state.origin === 'Public DCFG snapshot') state.origin = 'Edited public snapshot';
  state.edited = true;
  if (state.origin === sample) state.origin = 'Edited example';
  if (state.origin === 'Blank inputs') state.origin = 'Local inputs';
  $('datalabel').textContent = state.origin;
  $('validation').hidden = true;
  if (state.report) {
    state.report = null;
    renderReport();
  }
}
function run() {
  $('validation').hidden = true;
  try {
    const r = tool.run(state.input);
    r.inputOrigin = state.origin;
    r.notes.unshift('Input · ' + state.origin);
    state.report = r;
    renderReport();
    if (!matchMedia('print').matches && $('stage').getBoundingClientRect().top < 0)
      $('stage').scrollIntoView({ block: 'start' });
  } catch (e) {
    state.report = null;
    renderReport();
    fail(e);
  }
}
function formField(data, k, f, prefix = '') {
  const label = el('label', 'field' + (['stamp', 'text'].includes(f.type) && !f.id ? ' wide' : ''));
  const name = el('span', '', f.label);
  if (f.optional) name.append(el('small', '', ' · optional'));
  const control = el(f.type === 'choice' ? 'select' : 'input');
  control.setAttribute('aria-label', prefix + f.label);
  if (f.type === 'choice') {
    control.append(new Option('Select…', ''));
    for (const s of f.choices) control.append(new Option(s, s));
  } else {
    control.type = f.type === 'stamp' ? 'text' : f.type;
    if (f.type === 'number') {
      control.step = f.integer ? '1' : 'any';
      control.min = f.min;
      control.max = f.max;
    }
    if (f.type === 'stamp') control.placeholder = '2027-01-14T12:00Z';
    else if (f.hint) control.placeholder = f.hint;
    control.autocomplete = 'off';
    control.spellcheck = false;
  }
  if (f.hint) control.title = f.hint;
  control.required = !f.optional;
  control.value = data[k] ?? '';
  control.addEventListener('input', () => {
    const value = convertField(control.value, f);
    if (value === undefined) delete data[k];
    else data[k] = value;
    invalidate();
    if (
      tool.slug === 'idc' &&
      (prefix || k === 'snapshot') &&
      state.origin === 'Public DCFG snapshot'
    ) {
      state.origin = 'Edited public snapshot';
      $('datalabel').textContent = state.origin;
    }
    if (tool.slug === 'drill' && ['scenario', 'first'].includes(k)) {
      if (k === 'scenario') delete data.first;
      delete data.second;
      renderEditor();
      run();
    } else if (tool.slug === 'drill') run();
  });
  label.append(name, control);
  return label;
}
function rowEditor(key, f) {
  const box = el('div');
  function draw(page = 0) {
    const dataset = state.input[key] ?? [],
      perPage = dataset.length <= 2 ? 2 : 1,
      total = dataset.length;
    const toolsBar = el('div', 'actionbar');
    toolsBar.append(
      el('h3', '', f.label + ' · ' + total),
      button('Template', () =>
        save(csv([], Object.keys(f.fields)), key + '.csv', 'text/csv;charset=utf-8'),
      ),
      button('Open CSV', () =>
        choose('.csv', (body) => {
          const rows = importRows(tool, key, body);
          if (
            !canReplace(
              ['Edited example', 'Edited public snapshot'].includes(state.origin)
                ? 'Clear the edited example or public snapshot including all settings, then load this table?'
                : 'Replace the ' + f.label.toLowerCase() + ' table?',
            )
          )
            return;
          const input = [
            sample,
            'Edited example',
            'Public DCFG snapshot',
            'Edited public snapshot',
          ].includes(state.origin)
            ? {}
            : state.input;
          input[key] = rows;
          reset(input, 'Local CSV', false, true);
          toast('Loaded ' + rows.length + ' rows. Check all required settings.');
        }),
      ),
      button('Add row', () => {
        if (total >= f.max) {
          fail(new Error('This table accepts at most ' + f.max + ' records.'));
          return;
        }
        invalidate(true);
        (state.input[key] ??= []).push({});
        draw(total + 1 > 2 ? total : 0);
      }),
    );
    box.replaceChildren(toolsBar);
    if (total === 0)
      box.append(el('p', 'note', f.optional ? 'Optional table' : 'Add a row or open a CSV file.'));
    const navigation = () => pager(total, page, perPage, draw);
    if (total > perPage) box.append(navigation());
    const begin = page * perPage;
    for (let i = begin; i < Math.min(begin + perPage, total); i++) {
      const row = dataset[i],
        pane = el('fieldset', 'inputrow'),
        bar = el('div', 'rowhead');
      const prefix = f.label + ' ' + (i + 1) + ' · ';
      pane.setAttribute('aria-label', f.label + ' ' + (i + 1));
      const name = el('strong');
      name.append(
        el('span', 'index', 'Row ' + (i + 1)),
        row.id ?? row.point ?? row.phase ?? row.batch ?? row.rack ?? row.domain ?? row.ticker ?? '',
      );
      bar.append(
        name,
        button('Remove', () => {
          invalidate(true);
          dataset.splice(i, 1);
          draw(dataset.length <= 2 ? 0 : Math.min(page, dataset.length - 1));
        }),
      );
      const grid = el('div', 'labelgrid');
      for (const [k, col] of Object.entries(f.fields)) grid.append(formField(row, k, col, prefix));
      pane.append(bar, grid);
      box.append(pane);
    }
    if (total > perPage) box.append(navigation());
  }
  draw();
  return box;
}
function canReplace(msg) {
  return (
    !state.edited || window.confirm(msg + ' Unsaved edits to the replaced inputs will be lost.')
  );
}
function idcLoad() {
  const btn = button('Load public data', async () => {
    if (!canReplace('Load the public DCFG calendar and research feed?')) return;
    const token = ++loadID;
    btn.textContent = 'Reading public data…';
    btn.disabled = true;
    try {
      const data = await liveCalendar();
      if (token !== loadID) return;
      const ends = data.records.map((d) => d.date).sort();
      const start = data.snapshot.match(/^\d{4}-\d\d-\d\d/)?.[0] || ends[0];
      const from = new Date(Date.parse(start) - 30 * 86400000).toISOString().slice(0, 10);
      reset(
        { from, through: ends.at(-1), view: 'all', ...data },
        'Public DCFG snapshot',
        true,
        false,
      );
      toast('Read ' + data.records.length + ' event, credit, repurchase and research records.');
    } catch (e) {
      if (token === loadID)
        fail(
          new Error(
            'Could not load DCFG. Use a local input or check your connection. ' + e.message,
          ),
        );
    } finally {
      btn.textContent = 'Load public data';
      btn.disabled = false;
    }
  });
  return btn;
}
function renderEditor() {
  $('datalabel').textContent = state.origin;
  $('run').textContent = tool.slug === 'drill' ? 'Show exercise' : 'Run review';
  const node = $('fields'),
    params = el('div', 'labelgrid');
  node.replaceChildren();
  if (tool.slug === 'idc') {
    const info = el(
      'p',
      'note',
      'Optional network request. Reads two public files from datacenterfieldguides.com. Replaces the current inputs.',
    );
    const bar = el('div', 'actionbar');
    bar.append(idcLoad(), info);
    node.append(bar);
  }
  const tables = [];
  for (const [key, f] of Object.entries(tool.fields)) {
    if (f.type === 'rows') tables.push(rowEditor(key, f));
    else params.append(formField(state.input, key, f));
  }
  if (params.children.length) node.append(params);
  if (tables.length) node.append(...tables);
}
function reset(input, origin, automatic = true, edited = false) {
  loadID++;
  state = { input, origin, report: null, edited };
  sessions.set(tool.slug, state);
  $('validation').hidden = true;
  renderEditor();
  if (automatic) run();
  else renderReport();
}
function openTool() {
  loadID++;
  const slug = location.hash.slice(1);
  const requested = tools.find((t) => t.slug === slug);
  if (hub && !selectPage(slug, requested)) return;
  tool = requested ?? tools[0];
  const idx = tools.indexOf(tool);
  for (const a of $('tools').querySelectorAll('a')) {
    if (a.hash === '#' + tool.slug) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('toolpick').value = tool.slug;
  $('category').textContent = hub
    ? tool.group
    : tool.group + ' / ' + String(idx + 1).padStart(2, '0');
  $('title').textContent = tool.title;
  $('intro').textContent = tool.summary;
  $('scope').textContent = tool.scope;
  $('source').href = tool.source;
  $('source').textContent = tool.slug === 'idc' ? 'Open IDC calendar' : 'Read the field note';
  document.title = tool.title + ' · ' + (hub ? hubTitle : 'DCFG Field Tools');
  if (hub) {
    $('sample-report').href = '/downloads/ai-tools/samples/' + tool.slug + '.xlsx';
    $('sample-report').textContent = 'Sample Excel report';
  }
  $('validation').hidden = true;
  if (sessions.has(tool.slug)) {
    state = sessions.get(tool.slug);
    renderEditor();
    renderReport();
  } else reset(structuredClone(tool.example), sample);
  window.scrollTo(0, 0);
}
function boot() {
  $('offline').hidden = location.protocol === 'file:';
  $('version').textContent = 'Version ' + VERSION;
  $('notice').textContent = NOTICE;
  let group;
  if (!hub)
    for (const [i, t] of tools.entries()) {
      if (t.group !== group) {
        group = t.group;
        $('tools').append(el('h2', '', group));
      }
      const link = el('a');
      link.href = '#' + t.slug;
      link.append(el('span', '', String(i + 1).padStart(2, '0')), t.title);
      $('tools').append(link);
      $('toolpick').append(new Option(t.title, t.slug));
    }
  $('toolpick').onchange = (e) => {
    location.hash = e.target.value || 'all';
  };
  $('privacy').onclick = () => $('info').showModal();
  $('example').onclick = () => {
    if (canReplace('Load the fictional example?')) reset(structuredClone(tool.example), sample);
  };
  $('blank').onclick = () => {
    if (canReplace('Clear this tool?')) reset({}, 'Blank inputs', false);
  };
  $('editor').onsubmit = (event) => {
    event.preventDefault();
    run();
  };
  $('import').onclick = () =>
    choose('.json', (body) => {
      const parsed = JSON.parse(body);
      // Run the same row limits and schema before replacing any current work.
      tool.run(parsed);
      const result = tool.inputSchema.safeParse(parsed);
      if (!result.success) throw new Error('The current input file could not be loaded.');
      if (canReplace('Open this JSON file?')) reset(result.data, 'Local JSON', true, true);
    });
  $('save').onclick = () => save(JSON.stringify(state.input, null, 2), 'inputs.json');
  $('json').onclick = () => save(JSON.stringify(state.report, null, 2), 'review.json');
  $('excel').onclick = () =>
    save(
      workbook(state.report),
      'review.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  $('issues').onclick = () =>
    save(
      csv(state.report.findings, ['code', 'level', 'ref', 'issue', 'action']),
      'findings.csv',
      'text/csv;charset=utf-8',
    );
  $('print').onclick = () => window.print();
  const canPrint = () => state && (!hub || !$('calculator').hidden);
  window.addEventListener('beforeprint', () => {
    if (canPrint()) renderReport(true);
  });
  window.addEventListener('afterprint', () => {
    if (canPrint()) renderReport();
  });
  window.addEventListener('hashchange', openTool);
  openTool();
}
boot();
