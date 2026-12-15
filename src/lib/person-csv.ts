// Nhập phả hệ từ CSV: parse + kiểm tra + chuyển thành các dòng để ghi DB.
// Dùng chung cho script `pnpm db:import-private`, seed hư cấu và trang quản trị (M6).
// Module thuần (chỉ import kiểu từ schema) → chạy được ở Worker, trình duyệt, Node.
//
// Quy ước (SPEC mục 6):
// - `ma` là mã tạm trong file ("1.2.3", "1.2.g1", "1.2.v1"), chỉ để nối quan hệ, không lưu.
// - Quan hệ vợ chồng ghi ở dòng người vợ: `ma_vo_chong` (+ `thu_tu_vo_chong`).
// - Người có `ma_vo_chong` mà không có cha/mẹ trong file là dâu/rể (ngoài dòng họ).
// - `con_song` trống = chưa rõ (null); có ngày mất/ngày giỗ thì coi là đã mất.
// - Thông báo lỗi chỉ nêu mã và tên cột, không lặp lại họ tên hay nội dung riêng tư.
import type { Gender, marriages, ParentRelation, persons } from '~/db/schema';

import { CsvSyntaxError, parseCsv } from './csv';
import { formatSolarDate, lunarToSolar, solarToIso } from './lunar';
import { foldVietnamese } from './vn-text';

export type NewPerson = typeof persons.$inferInsert;
export type NewMarriage = typeof marriages.$inferInsert;

/** Cột chuẩn theo mẫu trong SPEC, đúng thứ tự của file mẫu. */
export const PERSON_CSV_COLUMNS = [
  'ma',
  'ho_ten',
  'ten_huy',
  'ten_tu',
  'gioi_tinh',
  'doi',
  'chi_phai',
  'ma_cha',
  'ma_me',
  'ma_vo_chong',
  'thu_tu_vo_chong',
  'thu_tu_con',
  'nam_sinh',
  'ngay_sinh',
  'ngay_mat',
  'ngay_mat_am',
  'gio_am_thang',
  'gio_am_ngay',
  'con_song',
  'noi_an_tang',
  'tieu_su',
] as const;

/** Cột tuỳ chọn, ghi thêm sau các cột chuẩn. */
export const PERSON_CSV_OPTIONAL_COLUMNS = ['quan_he_cha', 'quan_he_me', 'ghi_chu_noi_bo'] as const;

/** Cột bắt buộc phải có trong dòng tiêu đề. */
export const PERSON_CSV_REQUIRED_COLUMNS = ['ma', 'ho_ten', 'gioi_tinh', 'doi'] as const;

/** Giới hạn số dòng để bảo vệ Worker (CPU) khi nhập qua trang quản trị. */
export const PERSON_CSV_MAX_ROWS = 5000;

type Column = (typeof PERSON_CSV_COLUMNS)[number] | (typeof PERSON_CSV_OPTIONAL_COLUMNS)[number];

export interface CsvIssue {
  severity: 'error' | 'warning';
  /** Dòng trong file (dòng tiêu đề = 1) */
  line: number;
  code?: string;
  column?: string;
  message: string;
}

export interface ImportedPerson {
  code: string;
  line: number;
  fatherCode: string | null;
  motherCode: string | null;
  values: Omit<NewPerson, 'id' | 'fatherId' | 'motherId' | 'createdAt' | 'updatedAt'>;
}

export interface ImportedMarriage {
  /** Người được tham chiếu (theo quy ước: người chồng) */
  personACode: string;
  /** Dòng khai báo quan hệ (theo quy ước: người vợ) */
  personBCode: string;
  marriageOrder: number;
  line: number;
}

export interface PersonCsvResult {
  ok: boolean;
  persons: ImportedPerson[];
  marriages: ImportedMarriage[];
  errors: CsvIssue[];
  warnings: CsvIssue[];
}

// ---------------------------------------------------------------------------
// Chuyển đổi giá trị từng ô
// ---------------------------------------------------------------------------
class CellError extends Error {}

const GENDER_VALUES: Record<string, Gender> = {
  nam: 'male',
  'nam gioi': 'male',
  trai: 'male',
  male: 'male',
  m: 'male',
  nu: 'female',
  'nu gioi': 'female',
  gai: 'female',
  female: 'female',
  f: 'female',
  '': 'unknown',
  'khong ro': 'unknown',
  'chua ro': 'unknown',
  khac: 'unknown',
};

const LIVING_VALUES: Record<string, boolean> = {
  co: true,
  con: true,
  'con song': true,
  song: true,
  '1': true,
  x: true,
  true: true,
  yes: true,
  khong: false,
  mat: false,
  'da mat': false,
  '0': false,
  false: false,
  no: false,
};

const RELATION_VALUES: Record<string, ParentRelation> = {
  '': 'biological',
  ruot: 'biological',
  'con ruot': 'biological',
  de: 'biological',
  'con de': 'biological',
  nuoi: 'adopted',
  'con nuoi': 'adopted',
  rieng: 'step',
  'con rieng': 'step',
  ke: 'step',
};

function parseGender(value: string): Gender {
  const g = GENDER_VALUES[foldVietnamese(value)];
  if (!g) throw new CellError('Giới tính phải là "nam", "nữ" hoặc để trống');
  return g;
}

function parseLiving(value: string): boolean | null {
  const folded = foldVietnamese(value);
  if (folded === '' || folded === 'chua ro' || folded === 'khong ro') return null;
  const v = LIVING_VALUES[folded];
  if (v === undefined)
    throw new CellError('Còn sống phải là "có", "không" hoặc để trống (chưa rõ)');
  return v;
}

function parseRelation(value: string): ParentRelation {
  const r = RELATION_VALUES[foldVietnamese(value)];
  if (!r) throw new CellError('Quan hệ phải là "ruột", "nuôi", "riêng" hoặc để trống');
  return r;
}

function parsePositiveInt(value: string, label: string, max = 10_000): number | null {
  if (value === '') return null;
  if (!/^\d+$/.test(value)) throw new CellError(`${label} phải là số nguyên dương`);
  const n = Number(value);
  if (n < 1 || n > max) throw new CellError(`${label} phải từ 1 đến ${max}`);
  return n;
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0');
const MIN_YEAR = 1000;

function checkYear(year: number) {
  const maxYear = new Date().getFullYear() + 1;
  if (year < MIN_YEAR || year > maxYear)
    throw new CellError(`Năm phải từ ${MIN_YEAR} đến ${maxYear}`);
}

function isRealSolarDate(y: number, m: number, d: number) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Ngày dương: `YYYY`, `MM/YYYY`, `DD/MM/YYYY` (cho phép `-` hoặc `.`), `YYYY-MM`, `YYYY-MM-DD`. */
export function parseSolarDate(value: string): string | null {
  const v = value.trim();
  if (v === '') return null;
  let y: number;
  let m: number | undefined;
  let d: number | undefined;
  let match: RegExpMatchArray | null;
  if ((match = v.match(/^(\d{4})$/))) {
    y = +match[1]!;
  } else if ((match = v.match(/^(\d{1,2})[/.-](\d{4})$/))) {
    [m, y] = [+match[1]!, +match[2]!];
  } else if ((match = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) {
    [d, m, y] = [+match[1]!, +match[2]!, +match[3]!];
  } else if ((match = v.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/))) {
    y = +match[1]!;
    m = +match[2]!;
    d = match[3] === undefined ? undefined : +match[3];
  } else {
    throw new CellError('Ngày dương không đúng dạng (dd/mm/yyyy, mm/yyyy, yyyy hoặc yyyy-mm-dd)');
  }
  checkYear(y);
  if (m !== undefined && (m < 1 || m > 12)) throw new CellError('Tháng phải từ 1 đến 12');
  if (d !== undefined && !isRealSolarDate(y, m!, d))
    throw new CellError('Ngày dương không có thật');
  return d !== undefined
    ? `${y}-${pad(m!)}-${pad(d)}`
    : m !== undefined
      ? `${y}-${pad(m)}`
      : `${y}`;
}

export interface LunarDateValue {
  year: number | null;
  month: number;
  day: number;
  isLeap: boolean;
}

/**
 * Ngày âm: `DD/MM/YYYY`, `DD/MM` (không rõ năm) hoặc `YYYY-MM-DD`.
 * Tháng nhuận: thêm "n" sau tháng (`12/7n/1945`) hoặc chữ "nhuận".
 */
export function parseLunarDate(value: string): LunarDateValue | null {
  let v = value.trim();
  if (v === '') return null;
  let isLeap = false;
  if (/nhu[aâậ]n/i.test(v)) {
    isLeap = true;
    v = v.replace(/\(?\s*(th[aá]ng\s*)?nhu[aâậ]n\s*\)?/gi, '').trim();
  }
  let match: RegExpMatchArray | null;
  let y: number | null;
  let m: number;
  let d: number;
  if ((match = v.match(/^(\d{1,2})[/.-](\d{1,2})(n?)(?:[/.-](\d{4}))?$/i))) {
    d = +match[1]!;
    m = +match[2]!;
    if (match[3]) isLeap = true;
    y = match[4] === undefined ? null : +match[4];
  } else if ((match = v.match(/^(\d{4})-(\d{1,2})(n?)-(\d{1,2})$/i))) {
    y = +match[1]!;
    m = +match[2]!;
    if (match[3]) isLeap = true;
    d = +match[4]!;
  } else {
    throw new CellError('Ngày âm không đúng dạng (dd/mm/yyyy hoặc dd/mm; tháng nhuận: 12/7n/1945)');
  }
  if (y !== null) checkYear(y);
  if (m < 1 || m > 12) throw new CellError('Tháng âm phải từ 1 đến 12');
  if (d < 1 || d > 30) throw new CellError('Ngày âm phải từ 1 đến 30');
  return { year: y, month: m, day: d, isLeap };
}

// ---------------------------------------------------------------------------
// Kiểm tra toàn bộ file
// ---------------------------------------------------------------------------
export function validatePersonCsv(text: string): PersonCsvResult {
  const errors: CsvIssue[] = [];
  const warnings: CsvIssue[] = [];
  const result = (persons: ImportedPerson[] = [], marriages: ImportedMarriage[] = []) => ({
    ok: errors.length === 0,
    persons: errors.length === 0 ? persons : [],
    marriages: errors.length === 0 ? marriages : [],
    errors,
    warnings,
  });

  let records;
  try {
    records = parseCsv(text);
  } catch (error) {
    if (error instanceof CsvSyntaxError) {
      errors.push({
        severity: 'error',
        line: error.line,
        message: `Lỗi cú pháp CSV: ${error.message}`,
      });
      return result();
    }
    throw error;
  }
  const [header, ...rows] = records;
  if (!header) {
    errors.push({ severity: 'error', line: 1, message: 'File trống' });
    return result();
  }

  // --- Dòng tiêu đề ---
  const index = new Map<string, number>();
  header.fields.forEach((name, i) => {
    const key = name.trim().toLowerCase();
    if (index.has(key)) {
      errors.push({ severity: 'error', line: 1, column: key, message: `Cột "${key}" bị lặp` });
    }
    index.set(key, i);
  });
  const known = new Set<string>([...PERSON_CSV_COLUMNS, ...PERSON_CSV_OPTIONAL_COLUMNS]);
  for (const col of PERSON_CSV_REQUIRED_COLUMNS) {
    if (!index.has(col))
      errors.push({
        severity: 'error',
        line: 1,
        column: col,
        message: `Thiếu cột bắt buộc "${col}"`,
      });
  }
  for (const col of PERSON_CSV_COLUMNS) {
    if (!index.has(col) && !(PERSON_CSV_REQUIRED_COLUMNS as readonly string[]).includes(col)) {
      warnings.push({
        severity: 'warning',
        line: 1,
        column: col,
        message: `Không có cột "${col}", coi như để trống`,
      });
    }
  }
  for (const key of index.keys()) {
    if (key !== '' && !known.has(key)) {
      warnings.push({
        severity: 'warning',
        line: 1,
        column: key,
        message: `Cột lạ "${key}" sẽ bị bỏ qua`,
      });
    }
  }
  if (rows.length === 0)
    errors.push({ severity: 'error', line: 2, message: 'File không có dòng dữ liệu nào' });
  if (rows.length > PERSON_CSV_MAX_ROWS) {
    errors.push({
      severity: 'error',
      line: 1,
      message: `File quá lớn: tối đa ${PERSON_CSV_MAX_ROWS} dòng`,
    });
  }
  if (errors.length > 0) return result();

  // --- Từng dòng ---
  interface Draft extends ImportedPerson {
    spouseCodes: string[];
    spouseOrders: (number | null)[];
    hasDeathInfo: boolean;
  }
  const drafts: Draft[] = [];
  const byCode = new Map<string, Draft>();

  for (const record of rows) {
    const line = record.line;
    const get = (col: Column) => (record.fields[index.get(col) ?? -1] ?? '').trim();
    const raw = (col: Column) => record.fields[index.get(col) ?? -1] ?? '';
    const code = get('ma');
    const rowErrors: CsvIssue[] = [];
    const fail = (column: string, message: string) =>
      rowErrors.push({ severity: 'error', line, code: code || undefined, column, message });
    const cell = <T>(column: Column, fn: () => T): T | undefined => {
      try {
        return fn();
      } catch (error) {
        if (error instanceof CellError) {
          fail(column, error.message);
          return undefined;
        }
        throw error;
      }
    };

    if (record.fields.length !== header.fields.length) {
      fail('', `Dòng có ${record.fields.length} cột, tiêu đề có ${header.fields.length} cột`);
    }
    if (code === '') fail('ma', 'Thiếu mã (cột "ma")');
    else if (/[\s;,]/.test(code)) fail('ma', 'Mã không được chứa khoảng trắng, dấu phẩy hoặc ";"');
    else if (byCode.has(code)) fail('ma', `Mã bị trùng với dòng ${byCode.get(code)!.line}`);

    const fullName = get('ho_ten');
    if (fullName === '') fail('ho_ten', 'Thiếu họ tên');
    const gender = cell('gioi_tinh', () => parseGender(get('gioi_tinh')));
    const generation = cell('doi', () => {
      const n = parsePositiveInt(get('doi'), 'Đời', 200);
      if (n === null) throw new CellError('Thiếu đời');
      return n;
    });
    const birthOrder = cell('thu_tu_con', () =>
      parsePositiveInt(get('thu_tu_con'), 'Thứ tự con', 100),
    );

    // Ngày sinh
    const birthYear = cell('nam_sinh', () => {
      const v = get('nam_sinh');
      if (v === '') return null;
      if (!/^\d{4}$/.test(v)) throw new CellError('Năm sinh phải có 4 chữ số');
      checkYear(+v);
      return v;
    });
    const birthDate = cell('ngay_sinh', () => parseSolarDate(get('ngay_sinh')));
    if (birthYear && birthDate && !birthDate.startsWith(birthYear)) {
      fail('nam_sinh', 'Năm sinh không khớp với ngày sinh');
    }
    // Ngày mất
    const deathDate = cell('ngay_mat', () => parseSolarDate(get('ngay_mat')));
    if (birthDate && deathDate && deathDate.slice(0, 4) < birthDate.slice(0, 4)) {
      fail('ngay_mat', 'Năm mất trước năm sinh');
    }
    const deathLunar = cell('ngay_mat_am', () => parseLunarDate(get('ngay_mat_am')));
    const memMonth = cell('gio_am_thang', () =>
      parsePositiveInt(get('gio_am_thang'), 'Tháng giỗ', 12),
    );
    const memDay = cell('gio_am_ngay', () => parsePositiveInt(get('gio_am_ngay'), 'Ngày giỗ', 30));
    if ((memMonth == null) !== (memDay == null) && memMonth !== undefined && memDay !== undefined) {
      fail(memMonth == null ? 'gio_am_thang' : 'gio_am_ngay', 'Ngày giỗ cần đủ cả tháng và ngày');
    }
    let memorialMonth = memMonth ?? null;
    let memorialDay = memDay ?? null;
    if (deathLunar) {
      if (memorialMonth === null && memorialDay === null) {
        // Giỗ tính theo tháng thường kể cả khi mất trong tháng nhuận (SPEC mục 7)
        memorialMonth = deathLunar.month;
        memorialDay = deathLunar.day;
      } else if (memorialMonth !== deathLunar.month || memorialDay !== deathLunar.day) {
        warnings.push({
          severity: 'warning',
          line,
          code,
          column: 'gio_am_thang',
          message: 'Ngày giỗ khác ngày mất âm lịch',
        });
      }
    }
    // Ngày mất âm có năm → quy ra dương: kiểm tra khớp, hoặc điền khi thiếu ngày dương
    let derivedDeathSolar: string | null = null;
    if (deathLunar && deathLunar.year !== null) {
      const solar = lunarToSolar(
        deathLunar.year,
        deathLunar.month,
        deathLunar.day,
        deathLunar.isLeap,
      );
      if (!solar) {
        fail(
          'ngay_mat_am',
          deathLunar.isLeap
            ? 'Năm âm lịch này không có tháng nhuận đó'
            : 'Ngày âm không tồn tại (tháng đó chỉ có 29 ngày)',
        );
      } else {
        derivedDeathSolar = solarToIso(solar);
        if (deathDate && deathDate.length === 10 && deathDate !== derivedDeathSolar) {
          warnings.push({
            severity: 'warning',
            line,
            code,
            column: 'ngay_mat',
            message: `Ngày mất dương lịch không khớp ngày âm (âm lịch quy ra ${formatSolarDate(solar)})`,
          });
        }
      }
    }
    const hasDeathInfo = Boolean(deathDate || deathLunar || memorialMonth);
    let isLiving = cell('con_song', () => parseLiving(get('con_song')));
    if (isLiving === true && hasDeathInfo)
      fail('con_song', 'Ghi "còn sống" nhưng lại có ngày mất/ngày giỗ');
    if (isLiving === null && hasDeathInfo) isLiving = false;

    const fatherRelation = cell('quan_he_cha', () => parseRelation(get('quan_he_cha')));
    const motherRelation = cell('quan_he_me', () => parseRelation(get('quan_he_me')));
    const fatherCode = get('ma_cha') || null;
    const motherCode = get('ma_me') || null;
    if (fatherCode && fatherCode === code)
      fail('ma_cha', 'Một người không thể là cha của chính mình');
    if (motherCode && motherCode === code)
      fail('ma_me', 'Một người không thể là mẹ của chính mình');
    if (!fatherCode && fatherRelation && fatherRelation !== 'biological') {
      warnings.push({
        severity: 'warning',
        line,
        code,
        column: 'quan_he_cha',
        message: 'Có quan hệ với cha nhưng không có mã cha',
      });
    }
    if (!motherCode && motherRelation && motherRelation !== 'biological') {
      warnings.push({
        severity: 'warning',
        line,
        code,
        column: 'quan_he_me',
        message: 'Có quan hệ với mẹ nhưng không có mã mẹ',
      });
    }

    // Vợ/chồng (nhiều người ngăn cách bằng ";")
    const spouseCodes = get('ma_vo_chong')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const orderTexts = get('thu_tu_vo_chong')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    let spouseOrders: (number | null)[] = spouseCodes.map(() => null);
    if (orderTexts.length > 0) {
      if (spouseCodes.length === 0) {
        fail('thu_tu_vo_chong', 'Có thứ tự vợ/chồng nhưng không có mã vợ/chồng');
      } else if (orderTexts.length !== spouseCodes.length) {
        fail('thu_tu_vo_chong', 'Số thứ tự vợ/chồng phải bằng số mã vợ/chồng');
      } else {
        spouseOrders = orderTexts.map(
          (t) => cell('thu_tu_vo_chong', () => parsePositiveInt(t, 'Thứ tự vợ/chồng', 20)) ?? null,
        );
      }
    }
    if (spouseCodes.includes(code))
      fail('ma_vo_chong', 'Một người không thể là vợ/chồng của chính mình');
    if (new Set(spouseCodes).size !== spouseCodes.length) fail('ma_vo_chong', 'Mã vợ/chồng bị lặp');

    const text = (col: Column) => get(col) || null;
    const biography = raw('tieu_su').trim() || null;
    const internalNote = raw('ghi_chu_noi_bo').trim() || null;

    errors.push(...rowErrors);
    if (rowErrors.length > 0 || code === '') continue;

    const draft: Draft = {
      code,
      line,
      fatherCode,
      motherCode,
      spouseCodes,
      spouseOrders,
      hasDeathInfo,
      values: {
        fullName,
        tabooName: text('ten_huy'),
        courtesyName: text('ten_tu'),
        gender: gender!,
        generation: generation!,
        branch: text('chi_phai'),
        fatherRelation: fatherRelation ?? 'biological',
        motherRelation: motherRelation ?? 'biological',
        birthDateSolar: birthDate ?? birthYear ?? null,
        deathDateSolar: deathDate ?? derivedDeathSolar,
        deathDateLunar:
          deathLunar && deathLunar.year !== null
            ? `${deathLunar.year}-${pad(deathLunar.month)}-${pad(deathLunar.day)}`
            : null,
        deathLunarLeap: deathLunar?.isLeap ?? false,
        memorialLunarMonth: memorialMonth,
        memorialLunarDay: memorialDay,
        isLiving: isLiving ?? null,
        burialPlace: text('noi_an_tang'),
        biography,
        birthOrder: birthOrder ?? null,
        isInFamilyLine: !(spouseCodes.length > 0 && !fatherCode && !motherCode),
        internalNote,
      },
    };
    drafts.push(draft);
    byCode.set(code, draft);
  }

  // --- Tham chiếu giữa các dòng ---
  const refError = (d: Draft, column: string, message: string) =>
    errors.push({ severity: 'error', line: d.line, code: d.code, column, message });
  const warn = (d: Draft, column: string, message: string) =>
    warnings.push({ severity: 'warning', line: d.line, code: d.code, column, message });

  for (const d of drafts) {
    for (const [column, parentCode, expected] of [
      ['ma_cha', d.fatherCode, 'female'],
      ['ma_me', d.motherCode, 'male'],
    ] as const) {
      if (!parentCode) continue;
      const parent = byCode.get(parentCode);
      if (!parent) {
        refError(d, column, `Không tìm thấy mã "${parentCode}"`);
        continue;
      }
      if (parent.values.gender === expected) {
        refError(
          d,
          column,
          column === 'ma_cha' ? `Mã cha "${parentCode}" là nữ` : `Mã mẹ "${parentCode}" là nam`,
        );
      }
      if (d.values.generation !== parent.values.generation! + 1) {
        warn(
          d,
          'doi',
          `Đời ${d.values.generation} khác đời của ${column === 'ma_cha' ? 'cha' : 'mẹ'} (${parent.values.generation}) + 1`,
        );
      }
    }
    for (const spouseCode of d.spouseCodes) {
      if (!byCode.has(spouseCode)) refError(d, 'ma_vo_chong', `Không tìm thấy mã "${spouseCode}"`);
    }
  }

  // Vòng lặp tổ tiên (một người là tổ tiên của chính mình)
  const color = new Map<string, 1 | 2>(); // 1 = đang duyệt, 2 = xong
  const reported = new Set<string>();
  const visit = (start: Draft) => {
    const stack: { d: Draft; parents: Draft[]; i: number }[] = [];
    const parentsOf = (d: Draft) =>
      [d.fatherCode, d.motherCode].flatMap((c) => (c && byCode.get(c) ? [byCode.get(c)!] : []));
    stack.push({ d: start, parents: parentsOf(start), i: 0 });
    color.set(start.code, 1);
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      if (top.i >= top.parents.length) {
        color.set(top.d.code, 2);
        stack.pop();
        continue;
      }
      const p = top.parents[top.i++]!;
      const state = color.get(p.code);
      if (state === 1) {
        const from = stack.findIndex((s) => s.d.code === p.code);
        const cycle = stack.slice(from).map((s) => s.d.code);
        if (!cycle.some((c) => reported.has(c))) {
          cycle.forEach((c) => reported.add(c));
          refError(p, 'ma_cha', `Vòng lặp tổ tiên: ${[...cycle, p.code].join(' → ')}`);
        }
      } else if (state === undefined) {
        color.set(p.code, 1);
        stack.push({ d: p, parents: parentsOf(p), i: 0 });
      }
    }
  };
  for (const d of drafts) if (!color.has(d.code)) visit(d);

  // Hôn nhân: gộp cặp khai báo hai chiều, tự đánh số thứ tự còn thiếu
  const marriagesByPair = new Map<string, ImportedMarriage>();
  const pending: ImportedMarriage[] = [];
  for (const d of drafts) {
    d.spouseCodes.forEach((spouseCode, i) => {
      if (!byCode.has(spouseCode)) return;
      const key = [d.code, spouseCode].sort().join('\u0000');
      const order = d.spouseOrders[i] ?? null;
      const existing = marriagesByPair.get(key);
      if (existing) {
        if (order !== null && existing.marriageOrder !== 0 && existing.marriageOrder !== order) {
          warn(
            d,
            'thu_tu_vo_chong',
            `Thứ tự vợ/chồng với "${spouseCode}" khác với dòng ${existing.line}`,
          );
        }
        // Khai báo hai chiều: ưu tiên dòng theo quy ước (dòng người vợ) hoặc dòng có thứ tự
        const existingDeclarer = byCode.get(existing.personBCode)!;
        const preferNew =
          (existing.marriageOrder === 0 && order !== null) ||
          (d.values.gender === 'female' && existingDeclarer.values.gender !== 'female');
        if (preferNew) {
          const pendingIndex = pending.indexOf(existing);
          existing.personACode = spouseCode;
          existing.personBCode = d.code;
          existing.line = d.line;
          if (order !== null) {
            existing.marriageOrder = order;
            if (pendingIndex >= 0) pending.splice(pendingIndex, 1);
          }
        }
        return;
      }
      const m: ImportedMarriage = {
        personACode: spouseCode,
        personBCode: d.code,
        marriageOrder: order ?? 0,
        line: d.line,
      };
      marriagesByPair.set(key, m);
      if (order === null) pending.push(m);
    });
  }
  const allMarriages = [...marriagesByPair.values()];
  const maxOrder = new Map<string, number>();
  for (const m of allMarriages)
    maxOrder.set(m.personACode, Math.max(maxOrder.get(m.personACode) ?? 0, m.marriageOrder));
  for (const m of pending) {
    const next = (maxOrder.get(m.personACode) ?? 0) + 1;
    m.marriageOrder = next;
    maxOrder.set(m.personACode, next);
    const countForA = allMarriages.filter((x) => x.personACode === m.personACode).length;
    if (countForA > 1) {
      warn(
        byCode.get(m.personBCode)!,
        'thu_tu_vo_chong',
        `Thiếu thứ tự vợ/chồng, tự đặt là ${next}`,
      );
    }
  }
  const seenOrder = new Map<string, ImportedMarriage>();
  for (const m of allMarriages) {
    const key = `${m.personACode}#${m.marriageOrder}`;
    const other = seenOrder.get(key);
    if (other)
      warn(
        byCode.get(m.personBCode)!,
        'thu_tu_vo_chong',
        `Trùng thứ tự ${m.marriageOrder} với dòng ${other.line}`,
      );
    else seenOrder.set(key, m);
  }

  // Mẹ không phải vợ của cha → cảnh báo (có thể thiếu dòng hôn nhân)
  const married = new Set(
    allMarriages.map((m) => [m.personACode, m.personBCode].sort().join('\u0000')),
  );
  for (const d of drafts) {
    if (d.fatherCode && d.motherCode && byCode.has(d.fatherCode) && byCode.has(d.motherCode)) {
      if (!married.has([d.fatherCode, d.motherCode].sort().join('\u0000'))) {
        warn(d, 'ma_me', `Mẹ "${d.motherCode}" chưa được ghi là vợ của cha "${d.fatherCode}"`);
      }
    }
  }

  const sortIssues = (a: CsvIssue, b: CsvIssue) => a.line - b.line;
  errors.sort(sortIssues);
  warnings.sort(sortIssues);
  const persons: ImportedPerson[] = drafts.map(
    ({ code, line, fatherCode, motherCode, values }) => ({
      code,
      line,
      fatherCode,
      motherCode,
      values,
    }),
  );
  return result(
    persons,
    allMarriages.sort((a, b) => a.line - b.line),
  );
}

/**
 * Gán id và sắp xếp để ghi DB: cha mẹ đứng trước con (khoá ngoại tự tham chiếu).
 * Chỉ gọi khi `result.ok`.
 */
export function toPersonInsertRows(
  result: PersonCsvResult,
  newId: () => string = () => crypto.randomUUID(),
): { persons: NewPerson[]; marriages: NewMarriage[]; idByCode: Map<string, string> } {
  if (!result.ok) throw new Error('Không thể ghi: file CSV còn lỗi');
  const idByCode = new Map(result.persons.map((p) => [p.code, newId()]));
  const byCode = new Map(result.persons.map((p) => [p.code, p]));
  const ordered: NewPerson[] = [];
  const done = new Set<string>();
  const place = (p: ImportedPerson) => {
    // Duyệt lặp (không đệ quy) để không tràn stack với cây sâu
    const stack: ImportedPerson[] = [p];
    while (stack.length > 0) {
      const cur = stack[stack.length - 1]!;
      if (done.has(cur.code)) {
        stack.pop();
        continue;
      }
      const missing = [cur.fatherCode, cur.motherCode]
        .filter((c): c is string => Boolean(c) && !done.has(c!))
        .map((c) => byCode.get(c)!);
      if (missing.length > 0) {
        stack.push(...missing);
        continue;
      }
      done.add(cur.code);
      ordered.push({
        ...cur.values,
        id: idByCode.get(cur.code)!,
        fatherId: cur.fatherCode ? idByCode.get(cur.fatherCode)! : null,
        motherId: cur.motherCode ? idByCode.get(cur.motherCode)! : null,
      });
      stack.pop();
    }
  };
  result.persons.forEach(place);
  const marriages: NewMarriage[] = result.marriages.map((m) => ({
    id: newId(),
    personAId: idByCode.get(m.personACode)!,
    personBId: idByCode.get(m.personBCode)!,
    marriageOrder: m.marriageOrder,
  }));
  return { persons: ordered, marriages, idByCode };
}

/** Tóm tắt lỗi/cảnh báo để in ra console hoặc hiển thị. */
export function formatCsvIssue(issue: CsvIssue): string {
  const where = [
    `dòng ${issue.line}`,
    issue.code && `mã ${issue.code}`,
    issue.column && `cột ${issue.column}`,
  ]
    .filter(Boolean)
    .join(', ');
  return `[${where}] ${issue.message}`;
}
