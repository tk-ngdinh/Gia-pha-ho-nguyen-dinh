// File đính kèm trong bài viết (trình soạn thảo kiểu Word): video MP4, PDF, Word (.docx), Excel
// (.xlsx). Module thuần — dùng ở Worker (kiểm tra khi tải lên) và trình duyệt (kiểm tra trước).
//
// Giới hạn: Workers gói Free nhận thân request tối đa 100 MB → video ≤ 95 MB. Tài liệu ≤ 20 MB.
// Kiểm tra "chữ ký" đầu file (magic bytes), không tin đuôi/khai báo của trình duyệt:
//   MP4: byte 4–7 là "ftyp"; PDF: "%PDF-"; DOCX/XLSX: zip "PK\x03\x04".
// File tải về luôn kèm Content-Disposition attachment (tên gốc) + nosniff (route /media).

export const POST_FILE_SPECS = {
  mp4: { label: 'Video MP4', contentType: 'video/mp4', maxBytes: 95 * 1024 * 1024 },
  pdf: { label: 'File PDF', contentType: 'application/pdf', maxBytes: 20 * 1024 * 1024 },
  docx: {
    label: 'File Word (.docx)',
    contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    maxBytes: 20 * 1024 * 1024,
  },
  xlsx: {
    label: 'File Excel (.xlsx)',
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    maxBytes: 20 * 1024 * 1024,
  },
} as const;

export type PostFileKind = keyof typeof POST_FILE_SPECS;

export const isPostFileKind = (v: string): v is PostFileKind =>
  Object.prototype.hasOwnProperty.call(POST_FILE_SPECS, v);

/** Loại file theo đuôi tên (trình duyệt). .doc/.xls đời cũ: null kèm lời nhắc ở giao diện. */
export function postFileKindOf(name: string): PostFileKind | null {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  if (ext === 'mp4' || ext === 'm4v') return 'mp4';
  return ext && isPostFileKind(ext) ? ext : null;
}

const ascii = (b: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...b.subarray(from, Math.min(to, b.length)));

/** Các byte đầu có đúng loại file không. */
export function matchesPostFile(kind: PostFileKind, b: Uint8Array): boolean {
  switch (kind) {
    case 'mp4':
      return b.length >= 12 && ascii(b, 4, 8) === 'ftyp';
    case 'pdf':
      return ascii(b, 0, 5) === '%PDF-';
    case 'docx':
    case 'xlsx':
      return b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  }
}

/** Tên file an toàn để hiển thị/tải về: bỏ đường dẫn, ký tự điều khiển; giữ chữ có dấu. */
export function cleanFileName(raw: string, kind: PostFileKind): string {
  let name = raw
    .split(/[\\/]/)
    .pop()!
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f"<>|*?:]/g, '')
    .normalize('NFC')
    .trim();
  if (name.length > 120) name = name.slice(0, 120).trim();
  const ext = kind === 'mp4' ? '.mp4' : `.${kind}`;
  if (!name.toLowerCase().endsWith(ext))
    name = `${name.replace(/\.[a-z0-9]{1,5}$/i, '') || 'tep'}${ext}`;
  return name;
}

/** Content-Disposition tải về kèm tên gốc (RFC 6266/5987: tên ASCII dự phòng + tên UTF-8). */
export function contentDisposition(name: string): string {
  const fallback =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_') || 'tep';
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
