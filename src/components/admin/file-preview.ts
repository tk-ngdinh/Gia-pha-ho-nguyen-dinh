// Chuyển file người soạn chèn vào bài thành "khung xem" HTML (chủ dự án chốt: chuyển SẴN lúc chèn,
// ở trình duyệt người soạn) → người xem trên điện thoại nào cũng thấy ngay, không cần thư viện hay
// dịch vụ ngoài:
//   - Excel (.xlsx): bảng của từng trang tính (bộ đọc tự viết src/lib/xlsx.ts).
//   - Word (.docx): nội dung văn bản (mammoth; ảnh trong file tải lên R2 như ảnh chèn bài).
//   - PDF: mỗi trang vẽ thành ảnh WebP (pdf.js), tải lên R2.
// File gốc vẫn được tải lên để người xem bấm "Tải file". Server lọc lại toàn bộ HTML khi lưu bài.
// mammoth và pdf.js nặng → chỉ nạp (import động) khi người soạn chèn đúng loại file đó.
import { formatBytes } from '~/lib/rich-html';
import type { PostFileKind } from '~/lib/post-files';
import { readWorkbook, type SheetView } from '~/lib/xlsx';

import { postForm } from './resize-image';

/** Giới hạn trang PDF vẽ thành ảnh (file dài hơn: hiện các trang đầu + nhắc tải file). */
export const PDF_MAX_PAGES = 40;
const PDF_PAGE_WIDTH = 1240;

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const KIND_LABEL: Record<Exclude<PostFileKind, 'mp4'>, string> = {
  xlsx: 'Excel',
  docx: 'Word',
  pdf: 'PDF',
};

/** Khung file hoàn chỉnh (đầu khung: loại, tên, nút tải; thân: bản xem). Không có key (đợt công
 *  đức cũ chuyển sang bài) thì không có nút tải. */
export function fileFigureHtml(opts: {
  kind: Exclude<PostFileKind, 'mp4'>;
  key: string;
  url: string;
  name: string;
  size: number;
  inner: string;
}): string {
  const { kind, key, url, name, size, inner } = opts;
  const keyAttr = key ? ` data-key="${escapeHtml(key)}"` : '';
  const sizeAttr = size > 0 ? ` data-co="${size}"` : '';
  const download = key
    ? `<a class="tep-tai" href="${escapeHtml(url)}" download>Tải file${size > 0 ? ` (${formatBytes(size)})` : ''}</a>`
    : '';
  return (
    `<figure class="tep" data-tep="${kind}"${keyAttr} data-ten="${escapeHtml(name)}"${sizeAttr}>` +
    `<figcaption class="tep-dau"><span class="tep-loai">${KIND_LABEL[kind]}</span>` +
    `<span class="tep-ten">${escapeHtml(name)}</span>${download}</figcaption>` +
    `<div class="tep-xem">${inner}</div></figure>`
  );
}

// ------------------------------------------------------------------ Excel

/** Bảng HTML của một trang tính (ô gộp, hàng đầu làm tiêu đề, số canh phải). */
export function sheetTable(sheet: SheetView): string {
  const covered = new Set<string>();
  const startAt = new Map<string, { rows: number; cols: number }>();
  for (const m of sheet.merges) {
    startAt.set(`${m.r}:${m.c}`, { rows: m.rows, cols: m.cols });
    for (let r = m.r; r < m.r + m.rows; r++)
      for (let c = m.c; c < m.c + m.cols; c++) if (r !== m.r || c !== m.c) covered.add(`${r}:${c}`);
  }
  // Hàng đầu làm tiêu đề bảng (trừ khi có ô gộp dọc từ hàng đầu xuống)
  const headerRow = sheet.rows.length > 1 && !sheet.merges.some((m) => m.r === 0 && m.rows > 1);
  const rowHtml = (cells: string[], r: number, header: boolean) => {
    let out = '<tr>';
    cells.forEach((text, c) => {
      if (covered.has(`${r}:${c}`)) return;
      const span = startAt.get(`${r}:${c}`);
      const attrs =
        (span && span.cols > 1 ? ` colspan="${span.cols}"` : '') +
        (span && span.rows > 1 ? ` rowspan="${span.rows}"` : '');
      // Số canh phải như Excel
      const numeric =
        !header && /^-?[\d.]+(,\d+)?%?$/.test(text) ? ' style="text-align: right"' : '';
      const tag = header ? 'th' : 'td';
      out += `<${tag}${attrs}${header ? ' scope="col"' : numeric}>${escapeHtml(text)}</${tag}>`;
    });
    return `${out}</tr>`;
  };
  let html = '<table>';
  sheet.rows.forEach((cells, r) => {
    if (r === 0 && headerRow) html += `<thead>${rowHtml(cells, 0, true)}</thead><tbody>`;
    else {
      if (r === 0) html += '<tbody>';
      html += rowHtml(cells, r, false);
    }
  });
  html += '</tbody></table>';
  return `<div class="tep-bang" role="region" aria-label="${escapeHtml(sheet.name)}" tabindex="0">${html}</div>`;
}

export async function xlsxPreview(file: File): Promise<string> {
  const sheets = (await readWorkbook(await file.arrayBuffer())).filter((s) => s.rows.length > 0);
  if (sheets.length === 0) return '<p class="tep-ghi-chu">File Excel không có dữ liệu.</p>';
  const note = sheets.some((s) => s.truncated)
    ? '<p class="tep-ghi-chu">File lớn: chỉ hiện 2.000 dòng / 40 cột đầu mỗi trang. Bấm "Tải file" để xem đủ.</p>'
    : '';
  if (sheets.length === 1) return sheetTable(sheets[0]!) + note;
  return (
    sheets
      .map(
        (s, i) =>
          `<details class="tep-sheet"${i === 0 ? ' open' : ''}><summary>${escapeHtml(s.name)}</summary>${sheetTable(s)}</details>`,
      )
      .join('') + note
  );
}

// ------------------------------------------------------------------ ảnh (Word, PDF)

async function encodeCanvas(canvas: HTMLCanvasElement, type: string, quality: number) {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
  if (!blob) throw new Error('Không mã hoá được ảnh.');
  return blob;
}

function scaled(src: CanvasImageSource, w: number, h: number, maxEdge: number) {
  const k = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Tải ảnh (vẽ sẵn trên canvas) lên qua đúng luồng "Chèn ảnh": bản chính + bản vừa 800px. */
export async function uploadCanvasImage(
  canvas: HTMLCanvasElement,
  maxEdge = 1600,
): Promise<{ url: string; width: number; height: number }> {
  const webp = document
    .createElement('canvas')
    .toDataURL('image/webp')
    .startsWith('data:image/webp');
  const type = webp ? 'image/webp' : 'image/jpeg';
  const ext = webp ? 'webp' : 'jpg';
  const main = scaled(canvas, canvas.width, canvas.height, maxEdge);
  const small = scaled(canvas, canvas.width, canvas.height, 800);
  const data = new FormData();
  data.set('anh', await encodeCanvas(main, type, 0.82), `anh.${ext}`);
  data.set('anh_vua', await encodeCanvas(small, type, 0.8), `anh-vua.${ext}`);
  const res = await postForm('/api/quan-tri/bai-viet/anh', data);
  if (!res.ok || typeof res.url !== 'string') throw new Error(res.message ?? 'Không tải được ảnh.');
  return { url: res.url, width: Number(res.width), height: Number(res.height) };
}

// ------------------------------------------------------------------ Word

export async function docxPreview(file: File, onStatus: (s: string) => void): Promise<string> {
  // Bản dựng cho trình duyệt (bản Node cần module 'fs'…); kiểu lấy từ gói chính
  const mammoth = (await import('mammoth/mammoth.browser.js')).default;
  let n = 0;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    {
      // h1 của file Word → h2 (bài đã có tiêu đề h1)
      styleMap: [
        "p[style-name='Title'] => h2:fresh",
        "p[style-name='Heading 1'] => h2:fresh",
        "p[style-name='Heading 2'] => h3:fresh",
        "p[style-name='Heading 3'] => h4:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        n++;
        onStatus(`Đang tải ảnh thứ ${n} trong file Word…`);
        try {
          const bytes = await image.readAsArrayBuffer();
          const bitmap = await createImageBitmap(new Blob([bytes], { type: image.contentType }));
          const canvas = scaled(bitmap, bitmap.width, bitmap.height, 1600);
          bitmap.close();
          const up = await uploadCanvasImage(canvas);
          return { src: up.url, width: String(up.width), height: String(up.height) } as {
            src: string;
          };
        } catch {
          return { src: '' }; // ảnh dạng lạ (EMF/WMF…): bỏ qua, server lọc thẻ img trống
        }
      }),
    },
  );
  const html = result.value
    .replace(/<h1\b/g, '<h2')
    .replace(/<\/h1>/g, '</h2>')
    .replace(/<img src=""[^>]*>/g, '');
  return html.trim() || '<p class="tep-ghi-chu">File Word không có nội dung chữ.</p>';
}

// ------------------------------------------------------------------ PDF

export async function pdfPreview(file: File, onStatus: (s: string) => void): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    const total = doc.numPages;
    const count = Math.min(total, PDF_MAX_PAGES);
    const pages: string[] = [];
    for (let i = 1; i <= count; i++) {
      onStatus(`Đang chuyển trang ${i}/${count} của file PDF…`);
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PDF_PAGE_WIDTH / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: g, viewport }).promise;
      page.cleanup();
      const up = await uploadCanvasImage(canvas, PDF_PAGE_WIDTH);
      pages.push(
        `<img class="tep-trang" src="${escapeHtml(up.url)}" width="${up.width}" height="${up.height}" alt="Trang ${i}" loading="lazy" decoding="async" />`,
      );
    }
    const note =
      total > count
        ? `<p class="tep-ghi-chu">Hiện ${count}/${total} trang đầu. Bấm "Tải file" để xem đủ.</p>`
        : '';
    return pages.join('') + note;
  } finally {
    await task.destroy();
  }
}

// ------------------------------------------------------------------ tải file gốc

export interface UploadedFile {
  key: string;
  url: string;
  name: string;
  size: number;
}

/**
 * Tải file gốc (thân request = nội dung file) — dùng XMLHttpRequest để có % tiến độ (video lớn).
 */
export function uploadPostFile(
  file: File,
  kind: PostFileKind,
  onProgress: (percent: number) => void,
): Promise<UploadedFile> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const qs = new URLSearchParams({ loai: kind, ten: file.name });
    xhr.open('POST', `/api/quan-tri/bai-viet/tep?${qs}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { ok?: boolean; message?: string } & Partial<UploadedFile> = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        /* để trống */
      }
      if (xhr.status < 300 && body.ok && body.key && body.url) {
        resolve({
          key: body.key,
          url: body.url,
          name: body.name ?? file.name,
          size: body.size ?? file.size,
        });
      } else {
        reject(
          new Error(
            body.message ??
              (xhr.status === 413
                ? 'File quá lớn.'
                : xhr.status === 401
                  ? 'Phiên đăng nhập đã hết.'
                  : `Không tải được file (lỗi ${xhr.status}).`),
          ),
        );
      }
    };
    xhr.onerror = () => reject(new Error('Mất kết nối mạng khi tải file.'));
    xhr.send(file);
  });
}
