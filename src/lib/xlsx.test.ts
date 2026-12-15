import { deflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import {
  DONATION_COLUMNS,
  formatIssue,
  normalizeHeader,
  parseAmount,
  validateDonationSheet,
} from './donations';
import { columnIndex, decodeXml, readXlsx, writeXlsx, XlsxError } from './xlsx';

const te = new TextEncoder();

/** Zip NÉN deflate (như file Excel thật) — dựng bằng zlib của Node để thử nhánh giải nén. */
function zipDeflate(files: Record<string, string>): Uint8Array {
  const parts: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, s] of Object.entries(files)) {
    const raw = te.encode(s);
    const comp = new Uint8Array(deflateRawSync(raw));
    const n = te.encode(name);
    const local = new Uint8Array(30 + n.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    const central = new Uint8Array(46 + n.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    central.set(n, 46);
    parts.push(local, comp);
    centrals.push(central);
    offset += local.length + comp.length;
  }
  const size = centrals.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...centrals, end];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const part of all) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

describe('xlsx', () => {
  it('ghi rồi đọc lại đúng (file mẫu)', async () => {
    const file = writeXlsx(
      'Công đức',
      [DONATION_COLUMNS.map((c) => c.header), [1, 'Nguyễn Văn <A> & B', null, 500000]],
      [6, 30],
    );
    const grid = await readXlsx(file);
    expect(grid[0]).toEqual(DONATION_COLUMNS.map((c) => c.header));
    expect(grid[1]).toEqual([1, 'Nguyễn Văn <A> & B', null, 500000]);
  });

  it('đọc file nén deflate, chuỗi dùng chung, rich text, ô trống, trang đầu theo workbook', async () => {
    const zip = zipDeflate({
      'xl/workbook.xml':
        '<workbook><sheets><sheet name="Đợt 1" sheetId="5" r:id="rId9"/><sheet name="Khác" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId9" Target="/xl/worksheets/sheet7.xml"/></Relationships>',
      'xl/sharedStrings.xml':
        '<sst><si><t>Họ và tên</t></si><si><r><t>Nguyễn </t></r><r><rPr><b/></rPr><t xml:space="preserve">Thị B</t></r><rPh><t>x</t></rPh></si><si><t>Số tiền</t></si><si/></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData/></worksheet>',
      'xl/worksheets/sheet7.xml':
        '<worksheet><sheetData><row r="2"><c r="B2" t="s"><v>0</v></c><c r="D2" t="s"><v>2</v></c></row><row r="3"><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>3</v></c><c r="D3"><v>1500000</v></c><c r="E3" t="str"><v>a&amp;b</v></c><c r="F3" t="b"><v>1</v></c></row></sheetData></worksheet>',
    });
    const grid = await readXlsx(zip);
    expect(grid[0]).toEqual([]);
    expect(grid[1]).toEqual([null, 'Họ và tên', null, 'Số tiền']);
    expect(grid[2]).toEqual([null, 'Nguyễn Thị B', null, 1500000, 'a&b', true]);
  });

  it('báo lỗi rõ khi không phải xlsx / là .xls cũ', async () => {
    await expect(readXlsx(te.encode('STT,Họ tên\n1,A'))).rejects.toBeInstanceOf(XlsxError);
    const xls = new Uint8Array(600);
    xls.set([0xd0, 0xcf, 0x11, 0xe0]);
    await expect(readXlsx(xls)).rejects.toThrow(/\.xls/);
  });

  it('tiện ích', () => {
    expect(columnIndex('A1')).toBe(0);
    expect(columnIndex('AB12')).toBe(27);
    expect(decodeXml('&lt;a&gt; &#7871; &#x1EBF; &amp;amp;')).toBe('<a> ế ế &amp;');
  });
});

describe('công đức: kiểm tra bảng', () => {
  const header = DONATION_COLUMNS.map((c) => c.header);

  it('nhận số tiền nhiều kiểu ghi', () => {
    expect(parseAmount(5000000)).toBe(5000000);
    expect(parseAmount('5.000.000')).toBe(5000000);
    expect(parseAmount('5,000,000 đ')).toBe(5000000);
    expect(parseAmount('500000 VND')).toBe(500000);
    expect(parseAmount('2 000 000 đồng')).toBe(2000000);
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount('1.5')).toBeUndefined();
    expect(parseAmount('năm trăm')).toBeUndefined();
    expect(parseAmount(-1)).toBeUndefined();
  });

  it('tiêu đề không phân biệt dấu/hoa thường, cho phép dòng tiêu đề lớn phía trên', () => {
    expect(normalizeHeader(' Số  tiền (đồng) ')).toBe('so tien dong');
    const r = validateDonationSheet([
      ['DANH SÁCH CÔNG ĐỨC TU BỔ NHÀ THỜ'],
      [],
      ['stt', 'HỌ TÊN', 'Chi / địa chỉ', 'Số tiền', 'Hiện vật', 'Ghi chú'],
      [1, 'Người A', 'Chi Cả', '1.000.000', null, null],
      [2, 'Người B', null, null, '2 bộ đỉnh đồng', 'Gửi từ xa'],
      [null, null, null, null, null, null],
      [null, 'Tổng cộng', null, 1000000, null, null],
    ]);
    expect(r.ok).toBe(true);
    expect(r.headerLine).toBe(3);
    expect(r.rows.map((x) => [x.line, x.fullName, x.amount, x.inKind])).toEqual([
      [4, 'Người A', 1000000, null],
      [5, 'Người B', null, '2 bộ đỉnh đồng'],
    ]);
    expect(r.total).toBe(1000000);
    expect(r.warnings.map(formatIssue)).toEqual([
      'Dòng 7: Bỏ qua dòng "Tổng cộng" — web tự cộng tổng.',
    ]);
  });

  it('báo lỗi theo số dòng Excel', () => {
    const r = validateDonationSheet([
      header,
      [1, null, null, 100000],
      [2, 'Người C', null, 'năm trăm'],
      [3, 'Người D', null, null, null],
      [4, 'x'.repeat(201), null, 1],
    ]);
    expect(r.ok).toBe(false);
    expect(r.errors.map(formatIssue)).toEqual([
      'Dòng 3: Số tiền "năm trăm" không hợp lệ (ghi số, ví dụ 500000 hoặc 500.000).',
      'Dòng 4: Cần có số tiền hoặc hiện vật.',
      'Dòng 5: Họ và tên dài quá 200 ký tự.',
    ]);
    expect(r.warnings.map(formatIssue)).toEqual([
      'Dòng 2: Dòng không có họ tên (có thể là dòng tổng) — bỏ qua.',
    ]);
  });

  it('thiếu cột bắt buộc / file trống', () => {
    expect(validateDonationSheet([['A', 'B']]).errors[0]!.message).toMatch(/Họ và tên/);
    expect(validateDonationSheet([['Họ và tên', 'Ghi chú']]).errors[0]!.message).toMatch(/Số tiền/);
    expect(validateDonationSheet([header]).errors[0]!.message).toMatch(/không có dòng/);
  });
});
