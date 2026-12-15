// Xuất toàn bộ thành viên ra CSV theo đúng mẫu nhập (SPEC mục 6) → nhập lại được.
// Mã `ma` sinh mới (T1, T2…) chỉ để nối quan hệ trong file.
import type { marriages, persons } from '~/db/schema';

import { stringifyCsv } from './csv';
import { PERSON_CSV_COLUMNS, PERSON_CSV_OPTIONAL_COLUMNS } from './person-csv';

type Person = Pick<
  typeof persons.$inferSelect,
  | 'id'
  | 'fullName'
  | 'tabooName'
  | 'courtesyName'
  | 'gender'
  | 'generation'
  | 'branch'
  | 'fatherId'
  | 'motherId'
  | 'fatherRelation'
  | 'motherRelation'
  | 'birthDateSolar'
  | 'deathDateSolar'
  | 'deathDateLunar'
  | 'deathLunarLeap'
  | 'memorialLunarMonth'
  | 'memorialLunarDay'
  | 'isLiving'
  | 'burialPlace'
  | 'biography'
  | 'birthOrder'
  | 'isInFamilyLine'
  | 'internalNote'
>;
type Marriage = Pick<typeof marriages.$inferSelect, 'personAId' | 'personBId' | 'marriageOrder'>;

const COLUMNS = [...PERSON_CSV_COLUMNS, ...PERSON_CSV_OPTIONAL_COLUMNS];
const GENDER = { male: 'nam', female: 'nữ', unknown: '' } as const;
const RELATION = { biological: '', adopted: 'nuôi', step: 'riêng' } as const;

const solarText = (iso: string | null) => {
  if (!iso) return { year: '', date: '' };
  if (iso.length === 4) return { year: iso, date: '' };
  const [y, m, d] = iso.split('-');
  return { year: '', date: d ? `${d}/${m}/${y}` : `${m}/${y}` };
};

export function personsToCsv(people: Person[], marriageRows: Marriage[]): string {
  // Cha mẹ trước con (theo đời) cho dễ đọc
  const sorted = [...people].sort(
    (a, b) =>
      a.generation - b.generation ||
      (a.birthOrder ?? 99) - (b.birthOrder ?? 99) ||
      a.fullName.localeCompare(b.fullName, 'vi'),
  );
  const code = new Map(sorted.map((p, i) => [p.id, `T${i + 1}`]));
  const inLine = new Map(people.map((p) => [p.id, p.isInFamilyLine]));

  // Quan hệ vợ chồng ghi ở dòng người "từ họ khác" (dâu/rể) nếu có, mặc định dòng người B (vợ)
  const spouses = new Map<string, { code: string; order: number }[]>();
  for (const m of marriageRows) {
    if (!code.has(m.personAId) || !code.has(m.personBId)) continue;
    const declareOnA = inLine.get(m.personBId) && !inLine.get(m.personAId);
    const [row, other] = declareOnA ? [m.personAId, m.personBId] : [m.personBId, m.personAId];
    const list = spouses.get(row) ?? [];
    list.push({ code: code.get(other)!, order: m.marriageOrder });
    spouses.set(row, list);
  }

  const rows: string[][] = [COLUMNS as unknown as string[]];
  for (const p of sorted) {
    const birth = solarText(p.birthDateSolar);
    const death = solarText(p.deathDateSolar);
    const sp = spouses.get(p.id) ?? [];
    let lunar = '';
    if (p.deathDateLunar) {
      const [y, m, d] = p.deathDateLunar.split('-').map(Number);
      lunar = `${d}/${m}${p.deathLunarLeap ? 'n' : ''}/${y}`;
    }
    const values: Record<(typeof COLUMNS)[number], string> = {
      ma: code.get(p.id)!,
      ho_ten: p.fullName,
      ten_huy: p.tabooName ?? '',
      ten_tu: p.courtesyName ?? '',
      gioi_tinh: GENDER[p.gender],
      doi: String(p.generation),
      chi_phai: p.branch ?? '',
      ma_cha: p.fatherId ? (code.get(p.fatherId) ?? '') : '',
      ma_me: p.motherId ? (code.get(p.motherId) ?? '') : '',
      ma_vo_chong: sp.map((s) => s.code).join(';'),
      thu_tu_vo_chong: sp.map((s) => String(s.order)).join(';'),
      thu_tu_con: p.birthOrder ? String(p.birthOrder) : '',
      nam_sinh: birth.year,
      ngay_sinh: birth.date,
      ngay_mat: death.date || death.year,
      ngay_mat_am: lunar,
      gio_am_thang: p.memorialLunarMonth ? String(p.memorialLunarMonth) : '',
      gio_am_ngay: p.memorialLunarDay ? String(p.memorialLunarDay) : '',
      con_song: p.isLiving === true ? 'có' : p.isLiving === false ? 'không' : '',
      noi_an_tang: p.burialPlace ?? '',
      tieu_su: p.biography ?? '',
      quan_he_cha: p.fatherId ? RELATION[p.fatherRelation] : '',
      quan_he_me: p.motherId ? RELATION[p.motherRelation] : '',
      ghi_chu_noi_bo: p.internalNote ?? '',
    };
    rows.push(COLUMNS.map((c) => values[c]));
  }
  return stringifyCsv(rows);
}
