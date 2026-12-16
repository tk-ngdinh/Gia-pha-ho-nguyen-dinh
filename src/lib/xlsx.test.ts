import { deflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import {
  columnIndex,
  decodeXml,
  formatCellNumber,
  readWorkbook,
  readXlsx,
  writeXlsx,
  XlsxError,
} from './xlsx';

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

const HEADER = ['STT', 'Họ và tên', 'Chi/Địa chỉ', 'Số tiền (đồng)', 'Hiện vật', 'Ghi chú'];

describe('xlsx', () => {
  it('ghi rồi đọc lại đúng (file mẫu)', async () => {
    const file = writeXlsx('Công đức', [HEADER, [1, 'Nguyễn Văn <A> & B', null, 500000]], [6, 30]);
    const grid = await readXlsx(file);
    expect(grid[0]).toEqual(HEADER);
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

describe('đọc cả sổ (khung xem Excel trong bài)', () => {
  it('mọi trang tính (bỏ trang ẩn), định dạng số/ngày/phần trăm, ô gộp, cắt hàng/cột trống', async () => {
    const zip = zipDeflate({
      'xl/workbook.xml':
        '<workbook><sheets><sheet name="Đợt 1" r:id="rId1"/><sheet name="Ẩn" state="hidden" r:id="rId2"/><sheet name="Tổng &amp; hợp" r:id="rId3"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>DANH SÁCH</t></si><si><t>Tên</t></si></sst>',
      'xl/styles.xml':
        '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="#,##0 &quot;đ&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="10"/></cellXfs></styleSheet>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"><v>1500000</v></c><c r="C2" s="2"><v>45658</v></c><c r="D2" s="3"><v>0.125</v></c><c r="E2"><v>2026</v></c></row><row r="5"/></sheetData><mergeCells><mergeCell ref="A1:D1"/></mergeCells></worksheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>',
      'xl/worksheets/sheet3.xml':
        '<worksheet><sheetData><row r="1"><c r="A1"><v>12345678</v></c></row></sheetData></worksheet>',
    });
    const sheets = await readWorkbook(zip);
    expect(sheets.map((s) => s.name)).toEqual(['Đợt 1', 'Tổng & hợp']);
    expect(sheets[0]!.rows).toEqual([
      ['DANH SÁCH', '', '', '', ''],
      ['Tên', '1.500.000', '01/01/2025', '12,5%', '2026'],
    ]);
    expect(sheets[0]!.merges).toEqual([{ r: 0, c: 0, rows: 1, cols: 4 }]);
    expect(sheets[1]!.rows).toEqual([['12.345.678']]);
  });

  it('định dạng số kiểu Việt Nam', () => {
    expect(formatCellNumber(5000000, 'general')).toBe('5.000.000');
    expect(formatCellNumber(2026, 'general')).toBe('2026');
    expect(formatCellNumber(1.5, 'general')).toBe('1,5');
    expect(formatCellNumber(1234, 'thousands')).toBe('1.234');
  });

  it('báo lỗi rõ với file .xls cũ', async () => {
    const xls = new Uint8Array(600);
    xls.set([0xd0, 0xcf, 0x11, 0xe0]);
    await expect(readWorkbook(xls)).rejects.toThrow(/\.xls/);
  });
});
