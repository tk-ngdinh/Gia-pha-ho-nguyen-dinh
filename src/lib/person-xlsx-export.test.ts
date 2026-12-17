// Xuất Excel danh sách thành viên: ghi bằng writeWorkbook rồi ĐỌC LẠI bằng readWorkbook (cùng bộ
// đọc của khung xem Excel) để chắc file mở đúng. Dữ liệu HƯ CẤU.
import { describe, expect, it } from 'vitest';

import type { persons } from '~/db/schema';

import { buildMemberWorkbook, LIST_COLUMNS, orderPersons } from './person-xlsx-export';
import { readWorkbook, writeWorkbook } from './xlsx';

type Person = typeof persons.$inferSelect;

const td = new TextDecoder();
let n = 0;
const person = (over: Partial<Person>): Person => ({
  id: `p${++n}`,
  fullName: 'Nguyễn Mẫu',
  tabooName: null,
  courtesyName: null,
  gender: 'male',
  generation: 1,
  branch: null,
  fatherId: null,
  motherId: null,
  fatherRelation: 'biological',
  motherRelation: 'biological',
  birthDateSolar: null,
  deathDateSolar: null,
  birthDateLunar: null,
  birthLunarLeap: false,
  deathDateLunar: null,
  deathLunarLeap: false,
  memorialLunarMonth: null,
  memorialLunarDay: null,
  isLiving: null,
  burialPlace: null,
  biography: null,
  photoKey: null,
  birthOrder: null,
  isInFamilyLine: true,
  showContact: false,
  phone: null,
  address: null,
  internalNote: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...over,
});

// Thủy tổ A + vợ B; con: C (thứ 2), D (thứ 1, có vợ E); con của C: F
const A = person({ id: 'A', fullName: 'Nguyễn Mẫu Tổ', birthDateSolar: '1850', isLiving: false });
const B = person({ id: 'B', fullName: 'Trần Thị Bà', gender: 'female', isInFamilyLine: false });
const C = person({
  id: 'C',
  fullName: 'Nguyễn Mẫu Hai',
  generation: 2,
  fatherId: 'A',
  motherId: 'B',
  birthOrder: 2,
  branch: 'Chi Hai',
});
const D = person({
  id: 'D',
  fullName: 'Nguyễn Mẫu Cả',
  generation: 2,
  fatherId: 'A',
  motherId: 'B',
  birthOrder: 1,
  birthDateSolar: '1880-03-05',
  deathDateSolar: '1950-07-01',
  deathDateLunar: '1950-05-17',
  memorialLunarMonth: 5,
  memorialLunarDay: 17,
  isLiving: false,
  internalNote: 'Ghi chú nội bộ mẫu',
});
const E = person({
  id: 'E',
  fullName: 'Lê Thị Dâu',
  gender: 'female',
  generation: 2,
  isInFamilyLine: false,
});
const F = person({
  id: 'F',
  fullName: 'Nguyễn Mẫu Cháu',
  generation: 3,
  fatherId: 'C',
  fatherRelation: 'adopted',
  isLiving: true,
});
const people = [F, E, C, B, D, A];
const marriageRows = [
  { personAId: 'A', personBId: 'B', marriageOrder: 1 },
  { personAId: 'D', personBId: 'E', marriageOrder: 1 },
];

describe('thứ tự dòng', () => {
  it('theo đời; con theo thứ tự con; dâu ngay sau chồng; cháu theo vị trí cha', () => {
    expect(orderPersons(people, marriageRows).map((p) => p.id)).toEqual([
      'A',
      'B',
      'D',
      'E',
      'C',
      'F',
    ]);
  });
});

describe('file Excel danh sách thành viên', () => {
  const sheets = buildMemberWorkbook(people, marriageRows, { exportedOn: '2026-12-17' });
  const file = writeWorkbook(sheets);

  it('3 trang tính, đọc lại đúng: tiêu đề, ngày dd/mm/yyyy, cha/mẹ, vợ chồng, ghi chú nội bộ', async () => {
    const book = await readWorkbook(file);
    expect(book.map((s) => s.name)).toEqual(['Danh sách', 'Theo đời', 'Hướng dẫn']);
    const [list, byGen, guide] = book;
    expect(list!.rows[0]).toEqual([...LIST_COLUMNS]);
    expect(list!.rows).toHaveLength(7);
    const col = (name: (typeof LIST_COLUMNS)[number]) => LIST_COLUMNS.indexOf(name);
    const rowOf = (name: string) => list!.rows.find((r) => r[col('Họ và tên')] === name)!;
    const d = rowOf('Nguyễn Mẫu Cả');
    expect(d[col('STT')]).toBe('3');
    // Trước 1900: chữ dd/mm/yyyy (Excel không có ngày trước 1900); từ 1900: ô ngày thật
    expect(d[col('Năm / ngày sinh')]).toBe('05/03/1880');
    expect(d[col('Ngày mất (dương)')]).toBe('01/07/1950');
    expect(d[col('Ngày mất (âm)')]).toBe('17/05/1950');
    expect(d[col('Ngày giỗ (âm)')]).toBe('17/05');
    expect(d[col('Cha')]).toBe('Nguyễn Mẫu Tổ');
    expect(d[col('Mẹ')]).toBe('Trần Thị Bà');
    expect(d[col('Vợ / Chồng')]).toBe('Lê Thị Dâu');
    expect(d[col('Ghi chú nội bộ')]).toBe('Ghi chú nội bộ mẫu');
    expect(d[col('Tình trạng')]).toBe('Đã mất');
    expect(rowOf('Nguyễn Mẫu Tổ')[col('Số con')]).toBe('2');
    expect(rowOf('Nguyễn Mẫu Tổ')[col('Năm / ngày sinh')]).toBe('1850');
    expect(rowOf('Lê Thị Dâu')[col('Trong họ / Dâu rể')]).toBe('Dâu / rể');
    expect(rowOf('Nguyễn Mẫu Cháu')[col('Cha')]).toBe('Nguyễn Mẫu Hai (con nuôi)');
    expect(rowOf('Nguyễn Mẫu Cháu')[col('Tình trạng')]).toBe('Còn sống');

    expect(byGen!.rows[0]![0]).toBe('Đời 1 (2 người)');
    expect(byGen!.merges).toContainEqual({ r: 0, c: 0, rows: 1, cols: 8 });
    expect(byGen!.rows.map((r) => r[0]).filter((v) => v?.startsWith('Đời'))).toEqual([
      'Đời 1 (2 người)',
      'Đời 2 (3 người)',
      'Đời 3 (1 người)',
    ]);
    expect(guide!.rows.flat().join(' ')).toContain('Xuất ngày 17/12/2026');
  });

  it('dòng tiêu đề cố định + bộ lọc, in khổ ngang, dâu/rể chữ nghiêng, nền xen kẽ theo đời', () => {
    // File "store" (không nén): đọc thẳng XML trong zip
    const xml = td.decode(file);
    expect(xml).toContain(
      '<pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/>',
    );
    expect(xml).toMatch(/<autoFilter ref="A1:W7"\/>/);
    expect(xml).toContain('_xlnm._FilterDatabase');
    expect(xml).toContain('orientation="landscape"');
    expect(xml).toContain('<numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>');
    expect(xml).toMatch(/<c r="O4" s="\d+"><v>18445<\/v><\/c>/); // 01/07/1950 = số ngày 18445
    expect(xml).toMatch(/<font><i\/><sz val="11"\/><color rgb="FF36574F"\/>/);
    expect(xml).toContain('<fgColor rgb="FFFBF5E6"/>');
    expect(xml).toContain('<fgColor rgb="FF96261D"/>');
  });
});
