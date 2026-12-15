import { describe, expect, it } from 'vitest';

import { CsvSyntaxError, parseCsv, stringifyCsv } from './csv';

const fields = (text: string) => parseCsv(text).map((r) => r.fields);

describe('parseCsv', () => {
  it('đọc dòng cơ bản, bỏ BOM, nhận CRLF và LF', () => {
    expect(fields('﻿a,b,c\r\n1,2,3\n4,5,6')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
      ['4', '5', '6'],
    ]);
  });

  it('ô trống, ô cuối trống, dòng trống bị bỏ qua', () => {
    expect(fields('a,,\r\n\r\n,b,\r\n')).toEqual([
      ['a', '', ''],
      ['', 'b', ''],
    ]);
  });

  it('ngoặc kép: dấu phẩy, ngoặc kép kép, xuống dòng trong ô', () => {
    expect(fields('"x, y","nói ""chào""","dòng 1\r\ndòng 2"\r\n')).toEqual([
      ['x, y', 'nói "chào"', 'dòng 1\ndòng 2'],
    ]);
  });

  it('ghi số dòng bắt đầu của mỗi bản ghi (kể cả khi ô có xuống dòng)', () => {
    const records = parseCsv('h1,h2\n"a\nb",c\n\nd,e\n');
    expect(records.map((r) => r.line)).toEqual([1, 2, 5]);
  });

  it('dòng chỉ có một ô trống trong ngoặc vẫn là bản ghi', () => {
    expect(fields('""\n')).toEqual([['']]);
  });

  it('giữ chữ Hán – Nôm và dấu tiếng Việt', () => {
    expect(fields('Mộc xuất,木出千枝由有本,𡨸喃')).toEqual([
      ['Mộc xuất', '木出千枝由有本', '𡨸喃'],
    ]);
  });

  it('báo lỗi cú pháp kèm số dòng', () => {
    expect(() => parseCsv('a,b\n"chưa đóng,c\n')).toThrow(CsvSyntaxError);
    try {
      parseCsv('a\nb"c\n');
    } catch (error) {
      expect((error as CsvSyntaxError).line).toBe(2);
    }
    expect(() => parseCsv('"a"b\n')).toThrow(/thừa/);
  });
});

describe('stringifyCsv', () => {
  it('khứ hồi với parseCsv', () => {
    const rows = [
      ['ma', 'ghi chú'],
      ['1.2', 'có "ngoặc", dấu phẩy\nvà xuống dòng'],
      ['', ' khoảng trắng '],
    ];
    const text = stringifyCsv(rows);
    expect(text.startsWith('﻿')).toBe(true);
    expect(fields(text)).toEqual(rows);
  });
});
