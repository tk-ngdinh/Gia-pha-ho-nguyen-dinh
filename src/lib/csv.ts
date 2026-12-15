// Đọc/ghi CSV theo RFC 4180 (dấu phẩy, ngoặc kép, xuống dòng trong ô, BOM, CRLF).
// Module thuần, dùng được ở Worker, trình duyệt và Node.

export interface CsvRecord {
  /** Các ô của bản ghi */
  fields: string[];
  /** Số dòng (bắt đầu từ 1) nơi bản ghi bắt đầu trong file — dùng để báo lỗi theo dòng */
  line: number;
}

export class CsvSyntaxError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
    this.name = 'CsvSyntaxError';
  }
}

/** Tách văn bản CSV thành các bản ghi. Bỏ qua dòng trống hoàn toàn. */
export function parseCsv(input: string): CsvRecord[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = '';
  /** 'start' = đầu ô, 'plain' = ô thường, 'quoted' = trong ngoặc kép, 'closed' = vừa đóng ngoặc */
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start';
  let line = 1;
  let recordLine = 1;
  let quoteLine = 1;

  const pushField = () => {
    fields.push(field);
    field = '';
    state = 'start';
  };
  const endRecord = () => {
    const isBlankLine = fields.length === 0 && field === '' && state === 'start';
    pushField();
    if (!isBlankLine) records.push({ fields, line: recordLine });
    fields = [];
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const isNewline = c === '\n' || c === '\r';
    if (isNewline && c === '\r' && text[i + 1] === '\n') i++;

    if (state === 'quoted') {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          state = 'closed';
        }
      } else if (isNewline) {
        field += '\n';
        line++;
      } else {
        field += c;
      }
      continue;
    }

    if (c === ',') {
      pushField();
    } else if (isNewline) {
      endRecord();
      line++;
      recordLine = line;
    } else if (state === 'closed') {
      throw new CsvSyntaxError('Có ký tự thừa sau dấu ngoặc kép đóng', line);
    } else if (c === '"') {
      if (state !== 'start') throw new CsvSyntaxError('Dấu ngoặc kép (") phải nằm ở đầu ô', line);
      state = 'quoted';
      quoteLine = line;
    } else {
      field += c;
      state = 'plain';
    }
  }
  if (state === 'quoted') throw new CsvSyntaxError('Thiếu dấu ngoặc kép đóng', quoteLine);
  if (fields.length > 0 || field !== '' || state !== 'start') endRecord();
  return records;
}

/** Ghi một ô CSV, thêm ngoặc kép khi cần. */
export function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Ghi nhiều dòng thành văn bản CSV (CRLF, có BOM để Excel đọc đúng tiếng Việt). */
export function stringifyCsv(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  { bom = true }: { bom?: boolean } = {},
): string {
  const body = rows.map((r) => r.map(escapeCsvField).join(',')).join('\r\n');
  return (bom ? '﻿' : '') + body + '\r\n';
}
