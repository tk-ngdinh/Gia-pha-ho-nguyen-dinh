// Soạn markdown: ô chữ + nút "Xem trước" (render ở server bằng cùng bộ lọc an toàn với trang công khai).
// `imageUpload` (bài viết — góp ý mục 5): nút "Chèn ảnh", dán ảnh (Ctrl+V) hoặc kéo thả ảnh vào ô
// soạn. Ảnh nén ở trình duyệt (≤ 1600px + bản vừa 800px), tải lên R2 qua đúng luồng kiểm tra ảnh
// hiện có, rồi chèn `![](…)` tại con trỏ. Ảnh đầu tiên trong bài tự làm ảnh bìa (server tính khi lưu).
import { useId, useRef, useState } from 'react';

import { POST_IMAGE_EDGE, POST_IMAGE_SMALL_EDGE } from '~/lib/image-upload';

import { checkOriginal, postForm, resizeImage } from './resize-image';

interface Props {
  name: string;
  label: string;
  value?: string;
  rows?: number;
  hint?: string;
  imageUpload?: boolean;
}

const DEFAULT_HINT =
  'Markdown: **đậm**, *nghiêng*, "## Tiêu đề", "- gạch đầu dòng", [chữ](https://link). Không nhận thẻ HTML.';

export default function MarkdownEditor({
  name,
  label,
  value = '',
  rows = 12,
  hint,
  imageUpload = false,
}: Props) {
  const uid = useId();
  const [text, setTextState] = useState(value);
  // Bản sao đồng bộ của nội dung: các lần chèn ảnh nối tiếp nhau cần vị trí mới ngay lập tức
  const textRef = useRef(value);
  const setText = (t: string) => {
    textRef.current = t;
    setTextState(t);
  };
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const preview = async () => {
    setTab('preview');
    setError('');
    const data = new FormData();
    data.set('markdown', text);
    // Bài văn thơ xem trước với xuống dòng giữ nguyên, như trang công khai
    const muc = area.current?.form?.elements.namedItem('muc');
    if (muc instanceof HTMLSelectElement) data.set('muc', muc.value);
    const res = await postForm('/api/quan-tri/xem-truoc-markdown', data);
    if (res.ok) setHtml(String(res.html ?? ''));
    else setError(res.message ?? 'Không xem trước được.');
  };

  /** Chèn đoạn markdown thành một đoạn riêng tại vị trí `pos`; trả về vị trí ngay sau đoạn chèn. */
  const insertAt = (pos: number, snippet: string): number => {
    const t = textRef.current;
    const at = Math.min(pos, t.length);
    const before = t.slice(0, at);
    const after = t.slice(at);
    const pre =
      before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const post = after.startsWith('\n') ? '\n' : '\n\n';
    const head = before + pre + snippet + post;
    setText(head + after);
    return head.length;
  };

  const uploadImages = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    setError('');
    let pos = area.current?.selectionEnd ?? textRef.current.length;
    let ok = 0;
    for (const [i, file] of images.entries()) {
      const bad = checkOriginal(file);
      if (bad) {
        setError(bad);
        continue;
      }
      setStatus(`Đang tải ảnh ${i + 1}/${images.length}…`);
      try {
        const r = await resizeImage(file, POST_IMAGE_EDGE, POST_IMAGE_SMALL_EDGE);
        const data = new FormData();
        data.set('anh', r.main, `anh.${r.ext}`);
        data.set('anh_vua', r.medium ?? r.main, `anh-vua.${r.ext}`);
        const res = await postForm('/api/quan-tri/bai-viet/anh', data);
        if (!res.ok || typeof res.markdown !== 'string') {
          setError(res.message ?? 'Không tải được ảnh.');
          continue;
        }
        pos = insertAt(pos, res.markdown);
        ok++;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không xử lý được ảnh.');
      }
    }
    setStatus(ok ? `Đã chèn ${ok} ảnh. Nhớ bấm Lưu bài.` : '');
    // Đưa con trỏ về sau ảnh vừa chèn
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${uid}-t`} className="text-lg font-semibold">
          {label}
        </label>
        <div className="flex flex-wrap gap-2">
          {imageUpload && tab === 'write' && (
            <>
              <button
                type="button"
                className="btn-small"
                onClick={() => picker.current?.click()}
                aria-describedby={`${uid}-img`}
              >
                Chèn ảnh
              </button>
              <input
                ref={picker}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                aria-label="Chọn ảnh để chèn vào bài"
                data-testid="chen-anh"
                onChange={(e) => {
                  void uploadImages([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
            </>
          )}
          <div role="group" aria-label="Chế độ soạn" className="flex gap-2">
            <button
              type="button"
              className="btn-small"
              aria-pressed={tab === 'write'}
              onClick={() => setTab('write')}
            >
              Soạn
            </button>
            <button
              type="button"
              className="btn-small"
              aria-pressed={tab === 'preview'}
              onClick={() => void preview()}
            >
              Xem trước
            </button>
          </div>
        </div>
      </div>
      <textarea
        ref={area}
        id={`${uid}-t`}
        name={name}
        rows={rows}
        className="adm-input"
        hidden={tab === 'preview'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={
          imageUpload
            ? (e) => {
                const files = [...e.clipboardData.files];
                if (files.some((f) => f.type.startsWith('image/'))) {
                  e.preventDefault();
                  void uploadImages(files);
                }
              }
            : undefined
        }
        onDragOver={
          imageUpload
            ? (e) => {
                if (e.dataTransfer.types.includes('Files')) e.preventDefault();
              }
            : undefined
        }
        onDrop={
          imageUpload
            ? (e) => {
                const files = [...e.dataTransfer.files];
                if (files.length) {
                  e.preventDefault();
                  void uploadImages(files);
                }
              }
            : undefined
        }
      />
      {status && (
        <p role="status" className="text-wood">
          {status}
        </p>
      )}
      {error && tab === 'write' && (
        <p role="alert" className="font-semibold text-son">
          {error}
        </p>
      )}
      {tab === 'preview' && (
        <div className="min-h-40 rounded-lg border-2 border-dashed border-gold/60 bg-white p-4">
          {error ? (
            <p role="alert">{error}</p>
          ) : html ? (
            // HTML do server render qua markdown-it (html: false, lọc link) — giống trang công khai
            <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="text-wood">Chưa có nội dung.</p>
          )}
        </div>
      )}
      <p className="adm-hint">{hint ?? DEFAULT_HINT}</p>
      {imageUpload && (
        <p id={`${uid}-img`} className="adm-hint">
          Ảnh: bấm "Chèn ảnh", dán (Ctrl+V) hoặc kéo thả ảnh vào ô soạn. Ảnh đầu tiên trong bài tự
          làm ảnh bìa (hiện ở danh sách tin, trang chủ, khi chia sẻ lên Zalo/Facebook). Gõ mô tả ảnh
          giữa dấu [ ] cho người dùng trình đọc màn hình.
        </p>
      )}
    </div>
  );
}
