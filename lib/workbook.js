import { zipSync, strToU8 } from 'fflate';

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const types = 'http://schemas.openxmlformats.org/package/2006/content-types';
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const xml = (s) =>
  String(s ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const encode = (x) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + x);
const column = (i) =>
  i < 26 ? String.fromCharCode(65 + i) : column(Math.floor(i / 26) - 1) + column(i % 26);
function sheet(rows) {
  const cols = Object.keys(rows[0]);
  const widths = cols.map((key, i) => {
    const max = Math.max(key.length, ...rows.slice(0, 500).map((row) => String(row[key] ?? '').length));
    const w = Math.max(14, Math.min(65, max + 4));
    return w;
  });
  const lines = [cols, ...rows.map((r) => cols.map((k) => r[k]))];
  const bounds = 'A1:' + column(cols.length - 1) + lines.length;
  const contents = lines
    .map((line, n) => {
      const height = Math.min(
        360,
        Math.max(1, ...line.map((v, i) => Math.ceil(String(v ?? '').length / (widths[i] - 3)))) * 18 +
          10,
      );
      const cells = line.map((v, k) => {
        const attr = 'r="' + column(k) + (n + 1) + '" s="' + (n === 0 ? 1 : 2) + '"';
        return typeof v === 'number' && Number.isFinite(v)
          ? '<c ' + attr + '><v>' + v + '</v></c>'
          : '<c ' + attr + ' t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
      });
      return (
        '<row r="' + (n + 1) + '" ht="' + height + '" customHeight="1">' + cells.join('') + '</row>'
      );
    })
    .join('');
  const colXml = widths
    .map(
      (v, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + v + '" customWidth="1"/>',
    )
    .join('');
  return encode(
    `<worksheet xmlns="${main}"><dimension ref="${bounds}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colXml}</cols><sheetData>${contents}</sheetData><autoFilter ref="${bounds}"/></worksheet>`,
  );
}
export function workbook(r) {
  const summary = [
    ['Review', r.title],
    ['Version', r.version],
    ['Status', r.status],
    ['Scope', r.scope],
    ['Use', r.notice],
    ['Findings', r.findingCount],
    ...r.metrics.map((m) => [m.label + (m.unit ? ' (' + m.unit + ')' : ''), m.value]),
    ...r.notes.map((n) => ['Note', n]),
    ['Reference', r.reference],
  ];
  const tables = [
    { title: 'Overview', rows: summary.map(([Field, Value]) => ({ Field, Value })) },
    {
      title: 'Review queue',
      rows: r.findings.length
        ? r.findings.map((x) => ({ ...x, owner: '', due: '', retest: '' }))
        : [{ observation: 'No findings recorded in this screen.', status: r.status }],
    },
    ...r.tables,
  ];
  const files = {};
  function links(pairs) {
    return encode(
      `<Relationships xmlns="${relationships}">${pairs.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${target}"/>`).join('')}</Relationships>`,
    );
  }
  files['_rels/.rels'] = links([['officeDocument', 'xl/workbook.xml']]);
  files['xl/_rels/workbook.xml.rels'] = links([
    ...tables.map((_, i) => ['worksheet', 'worksheets/sheet' + (i + 1) + '.xml']),
    ['styles', 'styles.xml'],
  ]);
  const sheets = tables.map((t, i) => {
    const id = i + 1;
    files['xl/worksheets/sheet' + id + '.xml'] = sheet(t.rows);
    const title = t.title.replace(/[\\/?*:\[\]]/g, ' ').slice(0, 31);
    return `<sheet name="${xml(title)}" sheetId="${id}" r:id="rId${id}"/>`;
  });
  files['xl/workbook.xml'] = encode(
    `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.join('')}</sheets></workbook>`,
  );
  files['xl/styles.xml'] = encode(`<styleSheet xmlns="${main}">
    <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFE5E9EE"/><sz val="11"/><name val="Calibri"/></font></fonts>
    <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D354B"/><bgColor indexed="64"/></patternFill></fill></fills>
    <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`);
  const part = (path, kind) => `<Override PartName="/xl/${path}.xml" ContentType="${mime}${kind}+xml"/>`;
  files['[Content_Types].xml'] = encode(
    `<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('workbook', 'sheet.main')}${part('styles', 'styles')}${tables.map((_, i) => part('worksheets/sheet' + (i + 1), 'worksheet')).join('')}</Types>`,
  );
  return zipSync(files, { level: 4 });
}
