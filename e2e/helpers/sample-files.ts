// File mẫu HƯ CẤU cho e2e trình soạn thảo: Word (.docx) và Excel (.xlsx) dựng bằng zip tự viết,
// PDF in từ trình duyệt (page.pdf), ảnh PNG vẽ bằng canvas, video MP4 1 giây (e2e/fixtures).
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';

import type { Browser } from '@playwright/test';

import { writeXlsx, zipStore } from '../../src/lib/xlsx';

const te = new TextEncoder();

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Excel công đức mẫu (một trang tính). */
export function sampleXlsx(name = 'cong-duc-thu.xlsx') {
  return {
    name,
    mimeType: XLSX_MIME,
    buffer: Buffer.from(
      writeXlsx('Công đức', [
        ['STT', 'Họ và tên', 'Chi/Địa chỉ', 'Số tiền (đồng)', 'Hiện vật', 'Ghi chú'],
        [1, 'Nguyễn Mẫu Thử', 'Chi Cả', 2500000, null, null],
        [2, 'Nguyễn Thị Mẫu', 'Chi Hai', null, '1 bộ đỉnh', 'Gửi từ xa'],
      ]),
    ),
  };
}

/** Word tối thiểu: tiêu đề + một đoạn chữ. */
export function sampleDocx(name = 'thu-moi-thu.docx') {
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Thư mời họp họ (thử)</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Kính mời con cháu về dự </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>lễ giỗ Tổ</w:t></w:r><w:r><w:t>.</w:t></w:r></w:p>
</w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>`;
  const files = [
    {
      name: '[Content_Types].xml',
      data: te.encode(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
      ),
    },
    {
      name: '_rels/.rels',
      data: te.encode(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
    },
    {
      name: 'word/_rels/document.xml.rels',
      data: te.encode(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      ),
    },
    { name: 'word/document.xml', data: te.encode(doc) },
    { name: 'word/styles.xml', data: te.encode(styles) },
  ];
  return { name, mimeType: DOCX_MIME, buffer: Buffer.from(zipStore(files)) };
}

/** PDF 2 trang, in từ một trang HTML trong trình duyệt. */
export async function samplePdf(browser: Browser, name = 'van-ban-thu.pdf') {
  const page = await browser.newPage();
  await page.setContent(
    '<h1>Trang một (thử)</h1><p style="page-break-after: always">Nội dung trang 1</p><h1>Trang hai</h1>',
  );
  const buffer = await page.pdf({ format: 'A5' });
  await page.close();
  return { name, mimeType: 'application/pdf', buffer };
}

export function sampleMp4(name = 'video-thu.mp4') {
  return {
    name,
    mimeType: 'video/mp4',
    buffer: readFileSync(resolve(import.meta.dirname, '../fixtures/video-mau.mp4')),
  };
}

/** Ảnh PNG 64×48 một màu, mã hoá tại chỗ (zlib của Node). */
export function samplePng(name = 'anh-thu.png') {
  const w = 64;
  const h = 48;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) raw.set([150, 38, 29], y * (w * 3 + 1) + 1 + x * 3);
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const buffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return { name, mimeType: 'image/png', buffer };
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of data) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
