// Chỉ dùng dữ liệu HƯ CẤU.
import { describe, expect, it } from 'vitest';

import { stringifyCsv } from './csv';
import { lunarToSolar, solarToIso } from './lunar';
import {
  PERSON_CSV_COLUMNS,
  parseLunarDate,
  parseSolarDate,
  toPersonInsertRows,
  validatePersonCsv,
} from './person-csv';

type Row = Partial<
  Record<
    (typeof PERSON_CSV_COLUMNS)[number] | 'quan_he_cha' | 'quan_he_me' | 'ghi_chu_noi_bo',
    string
  >
>;
const HEADER = [...PERSON_CSV_COLUMNS, 'quan_he_cha', 'quan_he_me', 'ghi_chu_noi_bo'] as const;
const csv = (rows: Row[], header: readonly string[] = HEADER) =>
  stringifyCsv([
    header,
    ...rows.map((r) => header.map((h) => (r as Record<string, string>)[h] ?? '')),
  ]);

const FAMILY: Row[] = [
  { ma: '1', ho_ten: 'Nguyễn Mẫu Tổ', gioi_tinh: 'nam', doi: '1', ngay_mat_am: '15/3/1890' },
  {
    ma: '1.v1',
    ho_ten: 'Trần Thị Một',
    gioi_tinh: 'nữ',
    doi: '1',
    ma_vo_chong: '1',
    thu_tu_vo_chong: '1',
  },
  {
    ma: '1.v2',
    ho_ten: 'Lê Thị Hai',
    gioi_tinh: 'nu',
    doi: '1',
    ma_vo_chong: '1',
    thu_tu_vo_chong: '2',
  },
  {
    ma: '1.1',
    ho_ten: 'Nguyễn Mẫu Cả',
    gioi_tinh: 'nam',
    doi: '2',
    ma_cha: '1',
    ma_me: '1.v1',
    thu_tu_con: '1',
    con_song: 'có',
    nam_sinh: '1950',
  },
  {
    ma: '1.2',
    ho_ten: 'Nguyễn Mẫu Hai',
    gioi_tinh: 'nam',
    doi: '2',
    ma_cha: '1',
    ma_me: '1.v2',
    thu_tu_con: '2',
    quan_he_cha: 'nuôi',
    ngay_sinh: '02/09/1955',
  },
  {
    ma: '1.g1',
    ho_ten: 'Nguyễn Mẫu Gái',
    gioi_tinh: 'nữ',
    doi: '2',
    ma_cha: '1',
    ghi_chu_noi_bo: 'ghi chú "nội bộ", có dấu phẩy',
  },
];

describe('parseSolarDate', () => {
  it.each([
    ['1950', '1950'],
    ['9/1950', '1950-09'],
    ['2/9/1955', '1955-09-02'],
    ['02-09-1955', '1955-09-02'],
    ['1955-9-2', '1955-09-02'],
    ['', null],
  ])('%s → %s', (input, expected) => expect(parseSolarDate(input)).toBe(expected));

  it('từ chối ngày không có thật / sai dạng', () => {
    expect(() => parseSolarDate('31/2/1950')).toThrow();
    expect(() => parseSolarDate('13/1950')).toThrow();
    expect(() => parseSolarDate('năm 1950')).toThrow();
    expect(() => parseSolarDate('0999')).toThrow();
  });
});

describe('parseLunarDate', () => {
  it('nhận dạng thường, không năm và tháng nhuận', () => {
    expect(parseLunarDate('15/3/1890')).toEqual({ year: 1890, month: 3, day: 15, isLeap: false });
    expect(parseLunarDate('30/12')).toEqual({ year: null, month: 12, day: 30, isLeap: false });
    expect(parseLunarDate('12/7n/1945')).toEqual({ year: 1945, month: 7, day: 12, isLeap: true });
    expect(parseLunarDate('12/7/1945 (nhuận)')?.isLeap).toBe(true);
    expect(parseLunarDate('1945-07n-12')?.isLeap).toBe(true);
  });
  it('từ chối ngày âm 31', () => expect(() => parseLunarDate('31/1/1900')).toThrow());
});

describe('validatePersonCsv', () => {
  it('nhập được gia đình hợp lệ, đúng quy ước', () => {
    const r = validatePersonCsv(csv(FAMILY));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.persons).toHaveLength(6);

    const by = Object.fromEntries(r.persons.map((p) => [p.code, p]));
    // Cụ tổ: có ngày mất âm → đã mất, ngày giỗ tự suy ra
    expect(by['1']!.values).toMatchObject({
      isLiving: false,
      deathDateLunar: '1890-03-15',
      memorialLunarMonth: 3,
      memorialLunarDay: 15,
      isInFamilyLine: true,
    });
    // Dâu: có ma_vo_chong, không cha mẹ → ngoài dòng họ
    expect(by['1.v1']!.values.isInFamilyLine).toBe(false);
    expect(by['1.v1']!.values.gender).toBe('female');
    // con_song trống → chưa rõ
    expect(by['1.g1']!.values.isLiving).toBeNull();
    expect(by['1.g1']!.values.internalNote).toBe('ghi chú "nội bộ", có dấu phẩy');
    expect(by['1.1']!.values).toMatchObject({
      isLiving: true,
      birthDateSolar: '1950',
      birthOrder: 1,
    });
    expect(by['1.2']!.values).toMatchObject({
      fatherRelation: 'adopted',
      birthDateSolar: '1955-09-02',
    });

    expect(r.marriages.map((m) => [m.personACode, m.personBCode, m.marriageOrder])).toEqual([
      ['1', '1.v1', 1],
      ['1', '1.v2', 2],
    ]);
  });

  it('báo lỗi theo dòng: mã trùng, tham chiếu sai, giới tính cha mẹ', () => {
    const r = validatePersonCsv(
      csv([
        ...FAMILY,
        { ma: '1.1', ho_ten: 'Trùng', gioi_tinh: 'nam', doi: '2' },
        { ma: 'x', ho_ten: 'Con', gioi_tinh: 'nam', doi: '3', ma_cha: '1.g1', ma_me: 'khong-co' },
      ]),
    );
    expect(r.ok).toBe(false);
    expect(r.persons).toEqual([]);
    const msgs = r.errors.map((e) => `${e.line}:${e.column}:${e.message}`);
    expect(msgs).toContain('8:ma:Mã bị trùng với dòng 5');
    expect(msgs).toContain('9:ma_cha:Mã cha "1.g1" là nữ');
    expect(msgs).toContain('9:ma_me:Không tìm thấy mã "khong-co"');
  });

  it('không lặp lại họ tên trong thông báo lỗi', () => {
    const r = validatePersonCsv(
      csv([{ ma: 'a', ho_ten: 'Tên Riêng Tư', gioi_tinh: 'xyz', doi: '0' }]),
    );
    expect(r.errors.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.errors)).not.toContain('Tên Riêng Tư');
  });

  it('phát hiện vòng lặp tổ tiên', () => {
    const r = validatePersonCsv(
      csv([
        { ma: 'a', ho_ten: 'A', gioi_tinh: 'nam', doi: '1', ma_cha: 'c' },
        { ma: 'b', ho_ten: 'B', gioi_tinh: 'nam', doi: '2', ma_cha: 'a' },
        { ma: 'c', ho_ten: 'C', gioi_tinh: 'nam', doi: '3', ma_cha: 'b' },
      ]),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.filter((e) => e.message.startsWith('Vòng lặp tổ tiên'))).toHaveLength(1);
  });

  it('cảnh báo đời con ≠ đời cha + 1 và mẹ chưa là vợ của cha', () => {
    const r = validatePersonCsv(
      csv([
        { ma: 'a', ho_ten: 'A', gioi_tinh: 'nam', doi: '1' },
        { ma: 'm', ho_ten: 'M', gioi_tinh: 'nữ', doi: '1' },
        { ma: 'b', ho_ten: 'B', gioi_tinh: 'nam', doi: '3', ma_cha: 'a', ma_me: 'm' },
      ]),
    );
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.column)).toEqual(expect.arrayContaining(['doi', 'ma_me']));
  });

  it('còn sống nhưng có ngày mất → lỗi', () => {
    const r = validatePersonCsv(
      csv([{ ma: 'a', ho_ten: 'A', gioi_tinh: 'nam', doi: '1', con_song: 'có', ngay_mat: '1990' }]),
    );
    expect(r.errors[0]?.column).toBe('con_song');
  });

  it('nhiều vợ/chồng ngăn cách bằng ";", gộp khai báo hai chiều, tự đánh số thứ tự thiếu', () => {
    const r = validatePersonCsv(
      csv([
        { ma: 'h', ho_ten: 'H', gioi_tinh: 'nam', doi: '1', ma_vo_chong: 'w1' },
        {
          ma: 'w1',
          ho_ten: 'W1',
          gioi_tinh: 'nữ',
          doi: '1',
          ma_vo_chong: 'h',
          thu_tu_vo_chong: '1',
        },
        { ma: 'w2', ho_ten: 'W2', gioi_tinh: 'nữ', doi: '1', ma_vo_chong: 'h' },
        {
          ma: 'x',
          ho_ten: 'X',
          gioi_tinh: 'nam',
          doi: '1',
          ma_vo_chong: 'y;z',
          thu_tu_vo_chong: '1;2',
        },
        { ma: 'y', ho_ten: 'Y', gioi_tinh: 'nữ', doi: '1' },
        { ma: 'z', ho_ten: 'Z', gioi_tinh: 'nữ', doi: '1' },
      ]),
    );
    expect(r.ok).toBe(true);
    const pairs = r.marriages.map((m) => `${m.personACode}-${m.personBCode}:${m.marriageOrder}`);
    expect(pairs).toHaveLength(4);
    // Khai báo hai chiều h↔w1: lấy theo dòng người vợ (chồng là personA)
    expect(pairs).toContain('h-w1:1');
    expect(pairs).toContain('h-w2:2');
    expect(r.warnings.some((w) => w.code === 'w2' && w.message.includes('tự đặt là 2'))).toBe(true);
  });

  it('thiếu cột bắt buộc / cột lạ / file rỗng / lỗi cú pháp', () => {
    expect(
      validatePersonCsv(csv([{ ma: 'a' }], ['ma', 'ho_ten'])).errors.map((e) => e.column),
    ).toEqual(['gioi_tinh', 'doi']);
    const extra = validatePersonCsv(
      csv([{ ma: 'a', ho_ten: 'A', gioi_tinh: 'nam', doi: '1' }], [...HEADER, 'cot_la']),
    );
    expect(extra.ok).toBe(true);
    expect(extra.warnings.some((w) => w.column === 'cot_la')).toBe(true);
    expect(validatePersonCsv('').ok).toBe(false);
    expect(validatePersonCsv('ma,ho_ten\n"a,b\n').errors[0]?.message).toMatch(/cú pháp/);
  });

  it('toPersonInsertRows: cha mẹ đứng trước con, id nối đúng', () => {
    const shuffled = [...FAMILY].reverse();
    const r = validatePersonCsv(csv(shuffled));
    let n = 0;
    const { persons, marriages, idByCode } = toPersonInsertRows(r, () => `id${++n}`);
    const pos = new Map(persons.map((p, i) => [p.id, i]));
    for (const p of persons) {
      if (p.fatherId) expect(pos.get(p.fatherId)!).toBeLessThan(pos.get(p.id!)!);
      if (p.motherId) expect(pos.get(p.motherId)!).toBeLessThan(pos.get(p.id!)!);
    }
    const child = persons.find((p) => p.id === idByCode.get('1.2'))!;
    expect(child.fatherId).toBe(idByCode.get('1'));
    expect(child.motherId).toBe(idByCode.get('1.v2'));
    expect(marriages).toHaveLength(2);
  });
});

describe('ngày mất âm lịch ↔ dương lịch', () => {
  const one = (extra: Row) =>
    validatePersonCsv(
      csv([{ ma: '1', ho_ten: 'Nguyễn Mẫu Tổ', gioi_tinh: 'nam', doi: '1', ...extra }]),
    );

  it('tự điền ngày mất dương lịch từ ngày âm', () => {
    const r = one({ ngay_mat_am: '5/7n/1949' });
    expect(r.ok).toBe(true);
    expect(r.persons[0]!.values.deathDateSolar).toBe(solarToIso(lunarToSolar(1949, 7, 5, true)!));
    expect(r.persons[0]!.values.memorialLunarMonth).toBe(7);
  });

  it('tháng nhuận không có trong năm đó → lỗi', () => {
    const r = one({ ngay_mat_am: '5/7n/1955' });
    expect(r.ok).toBe(false);
    expect(r.errors[0]!.column).toBe('ngay_mat_am');
  });

  it('ngày 30 của tháng thiếu → lỗi', () => {
    expect(one({ ngay_mat_am: '30/12/2024' }).ok).toBe(false);
  });

  it('ngày dương và âm không khớp → cảnh báo, giữ ngày dương đã khai', () => {
    const r = one({ ngay_mat_am: '10/3/2025', ngay_mat: '08/04/2025' });
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.column)).toContain('ngay_mat');
    expect(r.persons[0]!.values.deathDateSolar).toBe('2025-04-08');
  });
});
