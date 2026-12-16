// Đọc/ghi file Excel (.xlsx) TỐI GIẢN, không thư viện ngoài (góp ý mục 5).
// - Đọc: chạy ở TRÌNH DUYỆT. .xlsx là file zip chứa XML; giải nén bằng
//   DecompressionStream('deflate-raw') có sẵn trong trình duyệt (và Node ≥ 18 để test).
//   `readXlsx`: lưới giá trị trang tính ĐẦU TIÊN. `readWorkbook`: mọi trang tính, chữ đã định dạng
//   như Excel hiển thị + ô gộp — cho khung xem Excel trong bài viết.
// - Ghi: tạo file mẫu (zip "store", không nén) — chạy được trong Worker, không cần thư viện.
// Không hỗ trợ: .xls (định dạng cũ), file có mật khẩu, zip64. Gặp các trường hợp đó → báo lỗi rõ.

export type CellValue = string | number | boolean | null;

export class XlsxError extends Error {}

const td = new TextDecoder();

// ---------------------------------------------------------------- zip

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  offset: number;
}

function readZipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory: tìm từ cuối (comment tối đa 64 KB)
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65_535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError('Không phải file Excel .xlsx (hoặc file bị hỏng).');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries = new Map<string, ZipEntry>();
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) {
      throw new XlsxError('File Excel bị hỏng (mục lục zip không đọc được).');
    }
    const flags = view.getUint16(p + 8, true);
    if (flags & 1) throw new XlsxError('File Excel có mật khẩu — hãy bỏ mật khẩu rồi nhập lại.');
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const name = td.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, {
      name,
      method: view.getUint16(p + 10, true),
      compressedSize: view.getUint32(p + 20, true),
      offset: view.getUint32(p + 42, true),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readEntry(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const p = entry.offset;
  if (view.getUint32(p, true) !== 0x04034b50) throw new XlsxError('File Excel bị hỏng.');
  const start = p + 30 + view.getUint16(p + 26, true) + view.getUint16(p + 28, true);
  const raw = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return td.decode(raw);
  if (entry.method === 8) return td.decode(await inflateRaw(raw));
  throw new XlsxError('File Excel dùng kiểu nén không hỗ trợ.');
}

// ---------------------------------------------------------------- XML

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

/** Ghép mọi <t>…</t> (bỏ phiên âm <rPh>) — chuỗi thường lẫn chuỗi nhiều định dạng (rich text). */
function textOf(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let out = '';
  for (const m of clean.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)) {
    out += decodeXml(m[1] ?? '');
  }
  return out;
}

const attr = (attrs: string, name: string) =>
  new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? null;

/** "B12" → cột 1 (0-based). */
export function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? '';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

const resolveTarget = (target: string) =>
  target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;

/** Lưới giá trị của trang tính đầu tiên. Hàng i của lưới = hàng i+1 trong Excel. */
export async function readXlsx(
  input: ArrayBuffer | Uint8Array,
  limits = { maxRows: 10_000, maxCols: 50 },
): Promise<CellValue[][]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new XlsxError(
      'Đây là file .xls (Excel đời cũ). Hãy mở bằng Excel và lưu lại dạng .xlsx.',
    );
  }
  const zip = readZipDirectory(bytes);
  const get = async (name: string) => {
    const e = zip.get(name);
    return e ? readEntry(bytes, e) : null;
  };

  // Trang tính đầu tiên theo workbook.xml (không mặc định là sheet1.xml — người dùng có thể đã
  // sắp xếp lại các trang)
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const workbook = await get('xl/workbook.xml');
  const rels = await get('xl/_rels/workbook.xml.rels');
  const firstSheet = workbook && /<sheet\b([^>]*)\/?>/.exec(workbook)?.[1];
  const rid = firstSheet ? attr(firstSheet, 'r:id') : null;
  if (rels && rid) {
    for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
      if (attr(m[1]!, 'Id') === rid) {
        const target = attr(m[1]!, 'Target');
        if (target) sheetPath = resolveTarget(target);
      }
    }
  }
  const sheet = await get(sheetPath);
  if (sheet === null) throw new XlsxError('Không tìm thấy trang tính trong file Excel.');

  const sharedXml = await get('xl/sharedStrings.xml');
  const shared = sharedXml
    ? [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)].map((m) =>
        textOf(m[1] ?? ''),
      )
    : [];

  const grid: CellValue[][] = [];
  for (const row of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attr(row[1]!, 'r') ?? grid.length + 1) - 1;
    if (!(r >= 0)) continue;
    if (r >= limits.maxRows) {
      throw new XlsxError(
        `File có quá nhiều dòng (tối đa ${limits.maxRows.toLocaleString('vi-VN')}).`,
      );
    }
    const cells: CellValue[] = [];
    let next = 0;
    for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1]!, 'r');
      const col = ref ? columnIndex(ref) : next;
      next = col + 1;
      if (col < 0 || col >= limits.maxCols) continue;
      const type = attr(c[1]!, 't');
      const body = c[2] ?? '';
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value: CellValue;
      if (type === 'inlineStr') value = textOf(body);
      else if (v === undefined) value = null;
      else if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'str' || type === 'e') value = decodeXml(v);
      else if (type === 'b') value = v === '1';
      else {
        const n = Number(v);
        value = Number.isFinite(n) ? n : decodeXml(v);
      }
      if (typeof value === 'string' && value.trim() === '') value = null;
      cells[col] = value;
    }
    for (let i = 0; i < cells.length; i++) cells[i] ??= null;
    grid[r] = cells;
  }
  for (let i = 0; i < grid.length; i++) grid[i] ??= [];
  return grid;
}

// ---------------------------------------------------------------- đọc cả sổ (khung xem Excel)

export interface SheetView {
  name: string;
  /** Chữ hiển thị của từng ô (đã định dạng số/ngày như Excel), '' = ô trống */
  rows: string[][];
  /** Ô gộp: hàng/cột bắt đầu (0-based) + số hàng/cột */
  merges: { r: number; c: number; rows: number; cols: number }[];
  /** Cắt bớt vì quá nhiều dòng/cột */
  truncated: boolean;
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
const BUILTIN_TIME_FORMATS = new Set([18, 19, 20, 21, 45, 46, 47]);
const BUILTIN_PERCENT = new Set([9, 10]);
const BUILTIN_THOUSANDS = new Set([3, 4, 37, 38, 39, 40]);

type NumKind = 'date' | 'datetime' | 'time' | 'percent' | 'thousands' | 'general';

function kindOfFormat(id: number, code: string | undefined): NumKind {
  if (BUILTIN_DATE_FORMATS.has(id)) return id === 22 ? 'datetime' : 'date';
  if (BUILTIN_TIME_FORMATS.has(id)) return 'time';
  if (BUILTIN_PERCENT.has(id)) return 'percent';
  if (BUILTIN_THOUSANDS.has(id)) return 'thousands';
  if (!code) return 'general';
  // Bỏ phần trong ngoặc kép / [màu] / ký tự thoát trước khi tìm d m y h s
  const bare = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  if (/[dy]/i.test(bare) || /m{3,}/i.test(bare)) return /[hs]/i.test(bare) ? 'datetime' : 'date';
  if (/[hs]/i.test(bare)) return 'time';
  if (bare.includes('%')) return 'percent';
  if (/#[,.]##0|0[,.]000/.test(bare)) return 'thousands';
  return 'general';
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Số ngày kiểu Excel (1900) → ngày giờ. */
function excelDate(serial: number) {
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(ms);
  return {
    date: `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
    time: `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`,
  };
}

/** Chữ hiển thị của một số theo loại định dạng (kiểu Việt Nam: 1.234.567; 12,5). */
export function formatCellNumber(n: number, kind: NumKind): string {
  switch (kind) {
    case 'date':
      return n > 0 && n < 2958466 ? excelDate(n).date : String(n);
    case 'datetime': {
      if (!(n > 0 && n < 2958466)) return String(n);
      const d = excelDate(n);
      return `${d.date} ${d.time}`;
    }
    case 'time':
      return excelDate(n).time;
    case 'percent':
      return `${(n * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
    case 'thousands':
      return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
    default:
      // Không định dạng: số nguyên lớn (tiền) vẫn tách nghìn; số nhỏ (STT, năm) giữ nguyên
      if (Number.isInteger(n)) return Math.abs(n) >= 10_000 ? n.toLocaleString('vi-VN') : String(n);
      return n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  }
}

function parseRange(ref: string) {
  const [a, b] = ref.split(':');
  const rowOf = (x: string) => Number(/\d+$/.exec(x)?.[0] ?? '0') - 1;
  if (!a || !b) return null;
  const r1 = rowOf(a);
  const r2 = rowOf(b);
  const c1 = columnIndex(a);
  const c2 = columnIndex(b);
  if (r1 < 0 || c1 < 0 || r2 < r1 || c2 < c1) return null;
  return { r: r1, c: c1, rows: r2 - r1 + 1, cols: c2 - c1 + 1 };
}

/**
 * Đọc MỌI trang tính (trừ trang ẩn) để hiện khung xem Excel trong bài viết. Chạy ở trình duyệt
 * người soạn, lúc chèn file. Giá trị đã định dạng thành chữ như Excel hiển thị (gần đúng).
 */
export async function readWorkbook(
  input: ArrayBuffer | Uint8Array,
  limits = { maxRows: 2000, maxCols: 40, maxSheets: 20 },
): Promise<SheetView[]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new XlsxError(
      'Đây là file .xls (Excel đời cũ). Hãy mở bằng Excel và lưu lại dạng .xlsx.',
    );
  }
  const zip = readZipDirectory(bytes);
  const get = async (name: string) => {
    const e = zip.get(name);
    return e ? readEntry(bytes, e) : null;
  };
  const workbook = await get('xl/workbook.xml');
  if (!workbook) throw new XlsxError('Không phải file Excel .xlsx (thiếu workbook).');
  const rels = (await get('xl/_rels/workbook.xml.rels')) ?? '';
  const targets = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = attr(m[1]!, 'Id');
    const target = attr(m[1]!, 'Target');
    if (id && target) targets.set(id, resolveTarget(target));
  }

  const sharedXml = await get('xl/sharedStrings.xml');
  const shared = sharedXml
    ? [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)].map((m) =>
        textOf(m[1] ?? ''),
      )
    : [];

  // Định dạng số: style (thuộc tính s của ô) → numFmtId → loại
  const stylesXml = (await get('xl/styles.xml')) ?? '';
  const customFormats = new Map<number, string>();
  for (const m of stylesXml.matchAll(/<numFmt\b([^>]*)\/?>/g)) {
    const id = Number(attr(m[1]!, 'numFmtId'));
    const code = attr(m[1]!, 'formatCode');
    if (Number.isFinite(id) && code) customFormats.set(id, decodeXml(code));
  }
  const xfKinds: NumKind[] = [];
  const cellXfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? '';
  for (const m of cellXfs.matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)) {
    const id = Number(attr(m[1]!, 'numFmtId') ?? '0');
    xfKinds.push(kindOfFormat(id, customFormats.get(id)));
  }

  const sheets: SheetView[] = [];
  for (const sm of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    if (sheets.length >= limits.maxSheets) break;
    const a = sm[1]!;
    if (/state="(hidden|veryHidden)"/.test(a)) continue;
    const name = decodeXml(attr(a, 'name') ?? `Trang ${sheets.length + 1}`);
    const path = targets.get(attr(a, 'r:id') ?? '');
    const xml = path ? await get(path) : null;
    if (!xml) continue;

    const rows: string[][] = [];
    let truncated = false;
    for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(attr(row[1]!, 'r') ?? rows.length + 1) - 1;
      if (!(r >= 0)) continue;
      if (r >= limits.maxRows) {
        truncated = true;
        break;
      }
      const cells: string[] = [];
      let next = 0;
      for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1]!, 'r');
        const col = ref ? columnIndex(ref) : next;
        next = col + 1;
        if (col < 0) continue;
        if (col >= limits.maxCols) {
          truncated = true;
          continue;
        }
        const type = attr(c[1]!, 't');
        const body = c[2] ?? '';
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let text: string;
        if (type === 'inlineStr') text = textOf(body);
        else if (v === undefined) text = '';
        else if (type === 's') text = shared[Number(v)] ?? '';
        else if (type === 'str' || type === 'e') text = decodeXml(v);
        else if (type === 'b') text = v === '1' ? 'TRUE' : 'FALSE';
        else {
          const n = Number(v);
          const kind = xfKinds[Number(attr(c[1]!, 's') ?? '0')] ?? 'general';
          text = Number.isFinite(n) ? formatCellNumber(n, kind) : decodeXml(v);
        }
        cells[col] = text;
      }
      for (let i = 0; i < cells.length; i++) cells[i] ??= '';
      rows[r] = cells;
    }
    for (let i = 0; i < rows.length; i++) rows[i] ??= [];

    const merges: SheetView['merges'] = [];
    for (const m of xml.matchAll(/<mergeCell\b[^>]*\bref="([^"]+)"/g)) {
      const range = parseRange(m[1]!);
      if (range && range.r < rows.length && range.c < limits.maxCols) merges.push(range);
    }
    // Bỏ hàng trống ở đầu và cuối, cột trống ở bên phải
    let last = rows.length - 1;
    while (
      last >= 0 &&
      rows[last]!.every((x) => x === '') &&
      !merges.some((g) => g.r <= last && last < g.r + g.rows)
    )
      last--;
    const trimmed = rows.slice(0, last + 1);
    let width = 0;
    for (const r of trimmed) {
      for (let i = r.length - 1; i >= 0; i--) {
        if (r[i] !== '') {
          width = Math.max(width, i + 1);
          break;
        }
      }
    }
    for (const g of merges) width = Math.max(width, Math.min(g.c + g.cols, limits.maxCols));
    sheets.push({
      name,
      rows: trimmed.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')),
      merges,
      truncated,
    });
  }
  if (sheets.length === 0) throw new XlsxError('File Excel không có trang tính nào để hiển thị.');
  return sheets;
}

// ---------------------------------------------------------------- ghi (file mẫu)

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of data) crc = crcTable[(crc ^ b) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Zip không nén (store). */
export function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const te = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = te.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // tên file UTF-8
    lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    locals.push(local, f.data);
    centrals.push(central);
    offset += local.length + f.data.length;
  }
  const centralSize = centrals.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

const escapeXml = (s: string) =>
  s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);

const columnName = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
};

/**
 * File .xlsx một trang tính. Hàng đầu (tiêu đề cột) in đậm và cố định khi cuộn.
 * `widths`: độ rộng cột (đơn vị ký tự).
 */
export function writeXlsx(
  sheetName: string,
  rows: (string | number | null)[][],
  widths: number[] = [],
): Uint8Array {
  const te = new TextEncoder();
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const sheetRows = rows
    .map((row, r) => {
      const cells = row
        .map((v, c) => {
          if (v === null || v === '') return '';
          const ref = `${columnName(c)}${r + 1}`;
          const style = r === 0 ? ' s="1"' : '';
          return typeof v === 'number'
            ? `<c r="${ref}"${style}><v>${v}</v></c>`
            : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const NS = 'http://schemas.openxmlformats.org';
  const files: Record<string, string> = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${sheetRows}</sheetData></worksheet>`,
  };
  return zipStore(Object.entries(files).map(([name, xml]) => ({ name, data: te.encode(xml) })));
}
