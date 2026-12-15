// Công đức nhập từ Excel (góp ý mục 5). Module THUẦN, dùng chung cho trình duyệt (xem trước)
// và server (kiểm tra lại trước khi ghi) → hai bên báo lỗi giống hệt nhau, theo số dòng Excel.
import type { CellValue } from './xlsx';

/** Cột của file mẫu (chủ dự án chốt: đủ 6 cột). */
export const DONATION_COLUMNS = [
  { key: 'stt', header: 'STT', width: 6 },
  { key: 'fullName', header: 'Họ và tên', width: 30 },
  { key: 'branch', header: 'Chi/Địa chỉ', width: 26 },
  { key: 'amount', header: 'Số tiền (đồng)', width: 18 },
  { key: 'inKind', header: 'Hiện vật', width: 26 },
  { key: 'note', header: 'Ghi chú', width: 30 },
] as const;

export type DonationField = (typeof DONATION_COLUMNS)[number]['key'];

export const MAX_DONATION_ROWS = 2000;
export const DONATION_TITLE_MAX = 200;
const MAX_AMOUNT = 1_000_000_000_000; // 1 nghìn tỉ đồng — chặn số gõ nhầm

const LIMITS: Record<Exclude<DonationField, 'amount'>, number> = {
  stt: 20,
  fullName: 200,
  branch: 200,
  inKind: 500,
  note: 500,
};

export interface DonationRow {
  /** Số dòng trong Excel (để báo lỗi, đối chiếu) */
  line: number;
  stt: string | null;
  fullName: string;
  branch: string | null;
  /** Đồng; null = không có (chỉ hiện vật) */
  amount: number | null;
  inKind: string | null;
  note: string | null;
}

export interface DonationIssue {
  line: number | null;
  message: string;
}

export interface DonationSheetResult {
  ok: boolean;
  rows: DonationRow[];
  errors: DonationIssue[];
  warnings: DonationIssue[];
  total: number;
  headerLine: number | null;
}

/** Bỏ dấu, chữ thường, gộp khoảng trắng — để so tên cột. */
export function normalizeHeader(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[()[\].:*]/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
}

const HEADER_ALIASES: Record<DonationField, string[]> = {
  stt: ['stt', 'so tt', 'so thu tu', 'tt'],
  fullName: ['ho va ten', 'ho ten', 'ten', 'nguoi cong duc', 'ho ten nguoi cong duc'],
  branch: ['chi/dia chi', 'chi', 'dia chi', 'chi/phai', 'que quan', 'noi o'],
  amount: ['so tien dong', 'so tien', 'so tien vnd', 'so tien d', 'tien', 'tien cong duc'],
  inKind: ['hien vat', 'cong duc hien vat'],
  note: ['ghi chu', 'chu thich'],
};

function matchHeader(cells: CellValue[]): Partial<Record<DonationField, number>> {
  const map: Partial<Record<DonationField, number>> = {};
  cells.forEach((cell, i) => {
    if (typeof cell !== 'string') return;
    const h = normalizeHeader(cell);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [DonationField, string[]][]) {
      if (map[field] === undefined && aliases.includes(h)) map[field] = i;
    }
  });
  return map;
}

/**
 * Số tiền: nhận số Excel, hoặc chữ như "5.000.000", "5,000,000", "5 000 000 đ", "5000000 VND".
 * Trả `undefined` nếu không hợp lệ.
 */
export function parseAmount(v: CellValue): number | null | undefined {
  if (v === null || v === '') return null;
  if (typeof v === 'boolean') return undefined;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0 || v > MAX_AMOUNT) return undefined;
    return Math.round(v);
  }
  const s = v
    .toLowerCase()
    .replace(/(đồng|dong|vnđ|vnd|đ)\s*$/u, '')
    .replace(/[\s\u00a0]/g, '');
  if (s === '' || s === '-' || s === '0') return s === '0' ? 0 : null;
  let digits: string;
  if (/^\d+$/.test(s)) digits = s;
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) digits = s.replace(/\./g, '');
  else if (/^\d{1,3}(,\d{3})+$/.test(s)) digits = s.replace(/,/g, '');
  else return undefined;
  const n = Number(digits);
  return n <= MAX_AMOUNT ? n : undefined;
}

const cellText = (v: CellValue | undefined): string | null => {
  if (v === null || v === undefined) return null;
  const s = (typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'Có' : '') : v)
    .replace(/\s+/g, ' ')
    .trim();
  return s === '' ? null : s;
};

/** Dòng "Tổng cộng" người nhập tự thêm ở cuối — bỏ qua (web tự cộng). */
const isTotalRow = (name: string) => /^tong( cong| so)?\b/.test(normalizeHeader(name));

/**
 * Kiểm tra lưới ô đọc từ Excel (hàng i = dòng i+1). Hàng tiêu đề: hàng đầu tiên (trong 10 hàng đầu)
 * có cột "Họ và tên" — cho phép có dòng tiêu đề lớn phía trên.
 */
export function validateDonationSheet(grid: CellValue[][]): DonationSheetResult {
  const errors: DonationIssue[] = [];
  const warnings: DonationIssue[] = [];
  const rows: DonationRow[] = [];
  const fail = (message: string) => ({
    ok: false,
    rows: [],
    errors: [{ line: null, message }],
    warnings,
    total: 0,
    headerLine: null,
  });

  let headerIndex = -1;
  let map: Partial<Record<DonationField, number>> = {};
  for (let i = 0; i < Math.min(10, grid.length); i++) {
    const m = matchHeader(grid[i] ?? []);
    if (m.fullName !== undefined) {
      headerIndex = i;
      map = m;
      break;
    }
  }
  if (headerIndex < 0) {
    return fail(
      'Không thấy dòng tiêu đề có cột "Họ và tên". Hãy dùng file mẫu (nút "Tải file Excel mẫu").',
    );
  }
  if (map.amount === undefined && map.inKind === undefined) {
    return fail('Thiếu cột "Số tiền (đồng)" hoặc "Hiện vật".');
  }

  for (let i = headerIndex + 1; i < grid.length; i++) {
    const r = grid[i] ?? [];
    const line = i + 1;
    if (r.every((c) => c === null || c === undefined || (typeof c === 'string' && !c.trim()))) {
      continue;
    }
    const get = (f: DonationField) => (map[f] === undefined ? null : (r[map[f]!] ?? null));
    const fullName = cellText(get('fullName'));
    const amount = parseAmount(get('amount'));
    const inKind = cellText(get('inKind'));
    if (!fullName) {
      if (amount !== null && amount !== undefined && !inKind) {
        warnings.push({ line, message: 'Dòng không có họ tên (có thể là dòng tổng) — bỏ qua.' });
      } else {
        errors.push({ line, message: 'Thiếu họ và tên.' });
      }
      continue;
    }
    if (isTotalRow(fullName)) {
      warnings.push({ line, message: `Bỏ qua dòng "${fullName}" — web tự cộng tổng.` });
      continue;
    }
    const row: DonationRow = {
      line,
      stt: cellText(get('stt')),
      fullName,
      branch: cellText(get('branch')),
      amount: amount ?? null,
      inKind,
      note: cellText(get('note')),
    };
    if (amount === undefined) {
      errors.push({
        line,
        message: `Số tiền "${String(get('amount'))}" không hợp lệ (ghi số, ví dụ 500000 hoặc 500.000).`,
      });
    } else if (amount === null && !inKind) {
      errors.push({ line, message: 'Cần có số tiền hoặc hiện vật.' });
    }
    for (const f of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
      const v = row[f];
      if (v && v.length > LIMITS[f]) {
        const header = DONATION_COLUMNS.find((c) => c.key === f)!.header;
        errors.push({ line, message: `${header} dài quá ${LIMITS[f]} ký tự.` });
      }
    }
    rows.push(row);
  }

  if (rows.length === 0 && errors.length === 0) {
    errors.push({ line: null, message: 'File không có dòng công đức nào dưới dòng tiêu đề.' });
  }
  if (rows.length > MAX_DONATION_ROWS) {
    errors.push({
      line: null,
      message: `Mỗi đợt tối đa ${MAX_DONATION_ROWS.toLocaleString('vi-VN')} dòng (file có ${rows.length.toLocaleString('vi-VN')}).`,
    });
  }
  const total = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  return { ok: errors.length === 0, rows, errors, warnings, total, headerLine: headerIndex + 1 };
}

export const formatIssue = (i: DonationIssue) =>
  i.line ? `Dòng ${i.line}: ${i.message}` : i.message;

/** 5000000 → "5.000.000" */
export const formatVnd = (n: number) => n.toLocaleString('vi-VN');

/** Lưới gửi lên server: cắt bớt về đúng phần cần (≤ 6 cột tiêu đề + dữ liệu). */
export const MAX_GRID_ROWS = MAX_DONATION_ROWS + 200;
