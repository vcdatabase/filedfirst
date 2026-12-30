// Writes a plain .xlsx file, so no large spreadsheet library is needed.
// It works in a web page too. There the file is stored without compression, because compressing would need an extra library.
const deflate = globalThis.process?.getBuiltinModule?.('node:zlib')?.deflateRawSync;
const bytes = (text) => new TextEncoder().encode(text);

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (data) => {
  let c = 0xffffffff;
  for (const byte of data) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function joinBytes(list) {
  const out = new Uint8Array(list.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of list) { out.set(part, at); at += part.length; }
  return out;
}
/** fields: [offset, size in bytes, value], lowest byte first. */
function block(length, fields) {
  const view = new DataView(new ArrayBuffer(length));
  for (const [at, size, value] of fields) size === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true);
  return new Uint8Array(view.buffer);
}

function zip(files) {
  const parts = [], directory = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = bytes(content), packed = deflate ? deflate(data) : data, label = bytes(name);
    const info = block(26, [[0, 2, 20], [2, 2, 0x0800], [4, 2, deflate ? 8 : 0], [8, 2, 0x21], [10, 4, crc32(data)], [14, 4, packed.length], [18, 4, data.length], [22, 2, label.length]]);
    parts.push(bytes('PK\x03\x04'), info, label, packed);
    directory.push(bytes('PK\x01\x02\x14\x00'), info, block(14, [[10, 4, offset]]), label);
    offset += 30 + label.length + packed.length;
  }
  const list = joinBytes(directory);
  return joinBytes([...parts, list, bytes('PK\x05\x06'), block(18, [[4, 2, files.length], [6, 2, files.length], [8, 4, list.length], [12, 4, offset]])]);
}

const escape = (value) =>
  String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const column = (n) => (n >= 26 ? column(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';

function sheetXml({ columns, rows }) {
  const links = [];
  const cell = (value, r, c, header) => {
    const ref = column(c) + r;
    if (value === '' || value === null || value === undefined) return '';
    if (typeof value === 'number') return `<c r="${ref}" s="${/year/.test(columns[c].title) ? 0 : 3}"><v>${value}</v></c>`;
    const isLink = !header && /^https:\/\/\S+$/.test(value);
    if (isLink) links.push([ref, value]);
    return `<c r="${ref}" s="${header ? 1 : isLink ? 2 : 0}" t="inlineStr"><is><t xml:space="preserve">${escape(String(value).slice(0, 32000))}</t></is></c>`;
  };
  const body = [columns.map((c) => c.title), ...rows]
    .map((row, i) => `<row r="${i + 1}">${row.map((value, c) => cell(value, i + 1, c, i === 0)).join('')}</row>`).join('');
  const area = `A1:${column(columns.length - 1)}${rows.length + 1}`;
  const xml = `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 18}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${body}</sheetData><autoFilter ref="${area}"/>` +
    (links.length ? `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : '') + '</worksheet>';
  const rels = `${HEAD}<Relationships xmlns="${PKG}">${links.map(([, url], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/hyperlink" Target="${escape(url)}" TargetMode="External"/>`).join('')}</Relationships>`;
  return { xml, rels: links.length ? rels : null };
}

export function workbook(sheets) {
  const files = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E5F"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
  ];
  sheets.forEach((sheet, i) => {
    const { xml, rels } = sheetXml(sheet);
    files.push([`xl/worksheets/sheet${i + 1}.xml`, xml]);
    if (rels) files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels]);
  });
  return zip(files);
}
