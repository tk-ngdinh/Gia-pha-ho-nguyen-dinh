import { describe, expect, it } from 'vitest';

import { cleanFileName, contentDisposition, matchesPostFile, postFileKindOf } from './post-files';

const bytes = (s: string | number[]) =>
  typeof s === 'string' ? new TextEncoder().encode(s) : new Uint8Array(s);

describe('file đính kèm trong bài', () => {
  it('loại theo đuôi tên; .doc/.xls cũ không nhận', () => {
    expect(postFileKindOf('Danh sách.XLSX')).toBe('xlsx');
    expect(postFileKindOf('video.m4v')).toBe('mp4');
    expect(postFileKindOf('a.pdf')).toBe('pdf');
    expect(postFileKindOf('a.doc')).toBeNull();
    expect(postFileKindOf('a.exe')).toBeNull();
  });

  it('kiểm tra chữ ký đầu file, không tin đuôi tên', () => {
    expect(matchesPostFile('pdf', bytes('%PDF-1.7\n'))).toBe(true);
    expect(matchesPostFile('pdf', bytes('<html>'))).toBe(false);
    expect(matchesPostFile('mp4', bytes([0, 0, 0, 24, ...bytes('ftypisom'), 0, 0, 0, 0]))).toBe(
      true,
    );
    expect(matchesPostFile('mp4', bytes('RIFF....AVI '))).toBe(false);
    expect(matchesPostFile('xlsx', bytes([0x50, 0x4b, 3, 4, 20, 0]))).toBe(true);
    expect(matchesPostFile('docx', bytes('MZ\x90\x00'))).toBe(false);
  });

  it('tên file an toàn + Content-Disposition có tên tiếng Việt', () => {
    expect(cleanFileName('C:\\Users\\x\\Danh "sách" <1>.xlsx', 'xlsx')).toBe('Danh sách 1.xlsx');
    expect(cleanFileName('bao-cao', 'pdf')).toBe('bao-cao.pdf');
    expect(cleanFileName('a.exe', 'pdf')).toBe('a.pdf');
    expect(contentDisposition('Công đức 2025.xlsx')).toBe(
      `attachment; filename="Cong duc 2025.xlsx"; filename*=UTF-8''C%C3%B4ng%20%C4%91%E1%BB%A9c%202025.xlsx`,
    );
  });
});
