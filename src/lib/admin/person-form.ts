// Form thêm/sửa thành viên (SPEC mục 6): đọc + kiểm tra dữ liệu, quy đổi ngày âm ↔ dương,
// chặn vòng lặp tổ tiên, cảnh báo đời của con ≠ đời cha + 1. Module thuần, test được.
import {
  GENDERS,
  PARENT_RELATIONS,
  type Gender,
  type ParentRelation,
  type persons,
} from '~/db/schema';
import { formatSolarDate, lunarToSolar, solarToIso, solarToLunar } from '~/lib/lunar';
import { parseLunarDate, parseSolarDate } from '~/lib/person-csv';

export type PersonValues = Omit<
  typeof persons.$inferInsert,
  'id' | 'createdAt' | 'updatedAt' | 'photoKey'
>;

export interface ParentInfo {
  id: string;
  fatherId: string | null;
  motherId: string | null;
  generation: number;
  fullName: string;
}

export interface PersonFormResult {
  values: PersonValues | null;
  errors: string[];
  warnings: string[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` + cờ nhuận → chữ để điền lại vào ô (`12/7n/1945`) */
export function lunarInputValue(stored: string | null, isLeap: boolean): string {
  if (!stored) return '';
  const [y, m, d] = stored.split('-').map(Number);
  return `${d}/${m}${isLeap ? 'n' : ''}/${y}`;
}

/** `YYYY`, `YYYY-MM`, `YYYY-MM-DD` → chữ để điền lại vào ô (`dd/mm/yyyy`, `mm/yyyy`, `yyyy`) */
export function solarInputValue(stored: string | null): string {
  if (!stored) return '';
  const [y, m, d] = stored.split('-');
  return d ? `${d}/${m}/${y}` : m ? `${m}/${y}` : (y ?? '');
}

interface DatePair {
  solar: string | null;
  lunar: string | null;
  leap: boolean;
}

/**
 * Ngày theo dương HOẶC âm: có một bên đầy đủ thì tự quy đổi bên kia; có cả hai thì kiểm tra khớp.
 * Ngày dương chỉ có năm/tháng thì không quy đổi được.
 */
function datePair(
  label: string,
  solarText: string,
  lunarText: string,
  errors: string[],
  warnings: string[],
): DatePair {
  let solar: string | null = null;
  let lunarParsed: ReturnType<typeof parseLunarDate> = null;
  try {
    solar = parseSolarDate(solarText);
  } catch (e) {
    errors.push(`${label} (dương lịch): ${(e as Error).message}`);
  }
  try {
    lunarParsed = parseLunarDate(lunarText);
  } catch (e) {
    errors.push(`${label} (âm lịch): ${(e as Error).message}`);
  }
  if (lunarParsed && lunarParsed.year === null) {
    errors.push(
      `${label} (âm lịch): cần ghi cả năm (dd/mm/yyyy). Ngày giỗ không rõ năm thì điền ở ô "Ngày giỗ".`,
    );
    lunarParsed = null;
  }
  let lunar: string | null = null;
  let leap = false;
  if (lunarParsed && lunarParsed.year !== null) {
    const converted = lunarToSolar(
      lunarParsed.year,
      lunarParsed.month,
      lunarParsed.day,
      lunarParsed.isLeap,
    );
    if (!converted) {
      errors.push(
        `${label} (âm lịch): ${lunarParsed.isLeap ? 'năm đó không có tháng nhuận này' : 'ngày không tồn tại (tháng đó chỉ có 29 ngày)'}.`,
      );
    } else {
      lunar = `${lunarParsed.year}-${pad(lunarParsed.month)}-${pad(lunarParsed.day)}`;
      leap = lunarParsed.isLeap;
      const iso = solarToIso(converted);
      if (!solar) solar = iso;
      else if (solar.length === 10 && solar !== iso) {
        warnings.push(
          `${label}: ngày dương không khớp ngày âm (âm lịch quy ra ${formatSolarDate(converted)}).`,
        );
      }
    }
  } else if (solar && solar.length === 10) {
    const [y, m, d] = solar.split('-').map(Number) as [number, number, number];
    const l = solarToLunar({ year: y, month: m, day: d });
    lunar = `${l.year}-${pad(l.month)}-${pad(l.day)}`;
    leap = l.isLeap;
  }
  return { solar, lunar, leap };
}

const str = (form: FormData, name: string, max: number, errors: string[], label: string) => {
  const v = String(form.get(name) ?? '')
    .normalize('NFC')
    .trim();
  if (v.length > max) errors.push(`${label} quá dài (tối đa ${max} ký tự).`);
  return v || null;
};

const intOrNull = (
  form: FormData,
  name: string,
  min: number,
  max: number,
  errors: string[],
  label: string,
) => {
  const v = String(form.get(name) ?? '').trim();
  if (v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors.push(`${label} phải là số nguyên từ ${min} đến ${max}.`);
    return null;
  }
  return n;
};

export function parsePersonForm(form: FormData): PersonFormResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const fullName = str(form, 'ho_ten', 150, errors, 'Họ tên');
  if (!fullName) errors.push('Cần nhập họ tên.');
  const genderRaw = String(form.get('gioi_tinh') ?? 'unknown');
  const gender: Gender = (GENDERS as readonly string[]).includes(genderRaw)
    ? (genderRaw as Gender)
    : 'unknown';
  const generation = intOrNull(form, 'doi', 1, 100, errors, 'Đời');
  if (generation === null && !errors.some((e) => e.startsWith('Đời')))
    errors.push('Cần nhập đời thứ mấy.');

  const relation = (name: string): ParentRelation => {
    const v = String(form.get(name) ?? 'biological');
    return (PARENT_RELATIONS as readonly string[]).includes(v)
      ? (v as ParentRelation)
      : 'biological';
  };
  const idOrNull = (name: string) => {
    const v = String(form.get(name) ?? '').trim();
    return /^[0-9a-f-]{8,64}$/i.test(v) ? v : null;
  };

  const birth = datePair(
    'Ngày sinh',
    String(form.get('ngay_sinh') ?? ''),
    String(form.get('ngay_sinh_am') ?? ''),
    errors,
    warnings,
  );
  const death = datePair(
    'Ngày mất',
    String(form.get('ngay_mat') ?? ''),
    String(form.get('ngay_mat_am') ?? ''),
    errors,
    warnings,
  );

  let memorialMonth = intOrNull(form, 'gio_thang', 1, 12, errors, 'Tháng giỗ');
  let memorialDay = intOrNull(form, 'gio_ngay', 1, 30, errors, 'Ngày giỗ');
  if ((memorialMonth === null) !== (memorialDay === null)) {
    errors.push('Ngày giỗ cần đủ cả ngày và tháng (âm lịch).');
  }
  if (memorialMonth === null && memorialDay === null && death.lunar) {
    // Giỗ theo tháng thường kể cả khi mất trong tháng nhuận (SPEC mục 7)
    const [, m, d] = death.lunar.split('-').map(Number);
    memorialMonth = m!;
    memorialDay = d!;
  } else if (death.lunar && memorialMonth !== null) {
    const [, m, d] = death.lunar.split('-').map(Number);
    if (m !== memorialMonth || d !== memorialDay) warnings.push('Ngày giỗ khác ngày mất âm lịch.');
  }

  const hasDeathInfo = Boolean(death.solar || death.lunar || memorialMonth);
  const livingRaw = String(form.get('con_song') ?? 'chua-ro');
  let isLiving: boolean | null =
    livingRaw === 'con-song' ? true : livingRaw === 'da-mat' ? false : null;
  if (isLiving === true && hasDeathInfo)
    errors.push('Đã chọn "còn sống" nhưng lại có ngày mất hoặc ngày giỗ.');
  if (isLiving === null && hasDeathInfo) isLiving = false;

  if (birth.solar && death.solar && death.solar.slice(0, 4) < birth.solar.slice(0, 4)) {
    errors.push('Năm mất trước năm sinh.');
  }

  const values: PersonValues = {
    fullName: fullName ?? '',
    tabooName: str(form, 'ten_huy', 150, errors, 'Tên húy'),
    courtesyName: str(form, 'ten_tu', 150, errors, 'Tên tự/hiệu'),
    gender,
    generation: generation ?? 1,
    branch: str(form, 'chi_phai', 100, errors, 'Chi/phái'),
    fatherId: idOrNull('cha_id'),
    motherId: idOrNull('me_id'),
    fatherRelation: relation('quan_he_cha'),
    motherRelation: relation('quan_he_me'),
    birthDateSolar: birth.solar,
    birthDateLunar: birth.lunar,
    birthLunarLeap: birth.leap,
    deathDateSolar: death.solar,
    deathDateLunar: death.lunar,
    deathLunarLeap: death.leap,
    memorialLunarMonth: memorialMonth,
    memorialLunarDay: memorialDay,
    isLiving,
    burialPlace: str(form, 'noi_an_tang', 300, errors, 'Nơi an táng'),
    biography: str(form, 'tieu_su', 20_000, errors, 'Tiểu sử'),
    birthOrder: intOrNull(form, 'thu_tu_con', 1, 50, errors, 'Thứ tự con'),
    isInFamilyLine: form.get('trong_ho') === '1',
    showContact: form.get('hien_lien_lac') === '1',
    phone: str(form, 'dien_thoai', 50, errors, 'Điện thoại'),
    address: str(form, 'dia_chi', 300, errors, 'Địa chỉ'),
    internalNote: str(form, 'ghi_chu_noi_bo', 5000, errors, 'Ghi chú nội bộ'),
  };
  return { values: errors.length ? null : values, errors, warnings };
}

/** Đi ngược lên tổ tiên của `startId`; true nếu gặp `targetId` (→ gán làm cha/mẹ sẽ tạo vòng). */
export function isAncestorOrSelf(
  targetId: string,
  startId: string,
  parentsOf: (id: string) => readonly (string | null)[] | undefined,
): boolean {
  const seen = new Set<string>();
  const stack = [startId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === targetId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const p of parentsOf(id) ?? []) if (p) stack.push(p);
  }
  return false;
}

/**
 * Kiểm tra quan hệ cha/mẹ của người `personId` (null = người mới):
 * lỗi nếu cha/mẹ là chính người đó hoặc là con cháu của người đó; cảnh báo đời ≠ đời cha + 1.
 */
export function checkParents(
  personId: string | null,
  values: Pick<PersonValues, 'fatherId' | 'motherId' | 'generation'>,
  byId: Map<string, ParentInfo>,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const parentsOf = (id: string) => {
    const p = byId.get(id);
    return p ? [p.fatherId, p.motherId] : undefined;
  };
  for (const [role, pid] of [
    ['cha', values.fatherId],
    ['mẹ', values.motherId],
  ] as const) {
    if (!pid) continue;
    const parent = byId.get(pid);
    if (!parent) {
      errors.push(`Không tìm thấy người được chọn làm ${role}.`);
      continue;
    }
    if (personId && isAncestorOrSelf(personId, pid, parentsOf)) {
      errors.push(
        `Không thể chọn ${parent.fullName} làm ${role}: người này là con cháu (hoặc chính) người đang sửa — sẽ tạo vòng lặp tổ tiên.`,
      );
    }
  }
  if (values.fatherId && values.motherId && values.fatherId === values.motherId) {
    errors.push('Cha và mẹ không thể là cùng một người.');
  }
  const father = values.fatherId ? byId.get(values.fatherId) : undefined;
  const mother = values.motherId ? byId.get(values.motherId) : undefined;
  const ref = father ?? mother;
  if (ref && values.generation !== ref.generation + 1) {
    warnings.push(
      `Đời ${values.generation} khác đời ${father ? 'cha' : 'mẹ'} + 1 (${ref.fullName} thuộc đời ${ref.generation}, con thường là đời ${ref.generation + 1}).`,
    );
  }
  return { errors, warnings };
}

/** Ghép FormData của form đầy đủ từ một bản ghi (để "Sửa nhanh" kiểm tra bằng đúng parsePersonForm). */
export function personToForm(p: typeof persons.$inferSelect): FormData {
  const f = new FormData();
  const set = (k: string, v: string | number | null | undefined) => {
    if (v !== null && v !== undefined && v !== '') f.set(k, String(v));
  };
  set('ho_ten', p.fullName);
  set('ten_huy', p.tabooName);
  set('ten_tu', p.courtesyName);
  set('gioi_tinh', p.gender);
  set('doi', p.generation);
  set('chi_phai', p.branch);
  set('cha_id', p.fatherId);
  set('me_id', p.motherId);
  set('quan_he_cha', p.fatherRelation);
  set('quan_he_me', p.motherRelation);
  set('ngay_sinh', solarInputValue(p.birthDateSolar));
  // Ngày sinh: chỉ gửi bên dương nếu có (tránh cảnh báo "không khớp" do làm tròn cũ)
  if (!p.birthDateSolar) set('ngay_sinh_am', lunarInputValue(p.birthDateLunar, p.birthLunarLeap));
  set('ngay_mat', solarInputValue(p.deathDateSolar));
  if (!p.deathDateSolar) set('ngay_mat_am', lunarInputValue(p.deathDateLunar, p.deathLunarLeap));
  set('gio_thang', p.memorialLunarMonth);
  set('gio_ngay', p.memorialLunarDay);
  set('con_song', p.isLiving === true ? 'con-song' : p.isLiving === false ? 'da-mat' : 'chua-ro');
  set('noi_an_tang', p.burialPlace);
  set('tieu_su', p.biography);
  set('thu_tu_con', p.birthOrder);
  if (p.isInFamilyLine) f.set('trong_ho', '1');
  if (p.showContact) f.set('hien_lien_lac', '1');
  set('dien_thoai', p.phone);
  set('dia_chi', p.address);
  set('ghi_chu_noi_bo', p.internalNote);
  return f;
}

/** Trường "Sửa nhanh" (trang Nhập / xuất) được phép đổi: tình trạng, ngày mất, ngày giỗ. */
export const QUICK_EDIT_FIELDS = [
  'con_song',
  'ngay_mat',
  'ngay_mat_am',
  'gio_thang',
  'gio_ngay',
] as const;

/** Thứ tự kiểm tra quan trọng: "Ngày giỗ" phải đứng trước "Ngày" chung. */
const FIELD_OF_MESSAGE: [RegExp, string][] = [
  [/^(Cần nhập họ tên|Họ tên)/, 'ho_ten'],
  [/^Tên húy/, 'ten_huy'],
  [/^Tên tự/, 'ten_tu'],
  [/^(Cần nhập đời|Đời )/, 'doi'],
  [/^Chi\/phái/, 'chi_phai'],
  [/^Ngày sinh/, 'ngay_sinh'],
  [/^(Ngày giỗ|Tháng giỗ)/, 'gio'],
  [/^(Ngày mất|Năm mất)/, 'ngay_mat'],
  [/^Đã chọn "còn sống"/, 'con_song'],
  [/^Nơi an táng/, 'noi_an_tang'],
  [/^Tiểu sử/, 'tieu_su'],
  [/^Thứ tự con/, 'thu_tu_con'],
  [/^Điện thoại/, 'dien_thoai'],
  [/^Địa chỉ/, 'dia_chi'],
  [/^Ghi chú nội bộ/, 'ghi_chu_noi_bo'],
  [/làm cha\b|^Không tìm thấy người được chọn làm cha/, 'cha_id'],
  [/làm mẹ\b|^Cha và mẹ không thể/, 'me_id'],
];

/**
 * Gắn lỗi / cảnh báo của form thành viên vào đúng ô (khung "Sửa cây" hiện lỗi cạnh ô bị sai).
 * Thông báo không thuộc ô nào nằm ở khoá `''` (hiện ở đầu form).
 */
export function messagesByField(messages: readonly string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const m of messages) {
    const field = FIELD_OF_MESSAGE.find(([re]) => re.test(m))?.[1] ?? '';
    (out[field] ??= []).push(m);
  }
  return out;
}
