// Soạn markdown: ô chữ + nút "Xem trước" (render ở server bằng cùng bộ lọc an toàn với trang công khai).
import { useId, useState } from 'react';

import { postForm } from './resize-image';

interface Props {
  name: string;
  label: string;
  value?: string;
  rows?: number;
  hint?: string;
}

export default function MarkdownEditor({ name, label, value = '', rows = 12, hint }: Props) {
  const uid = useId();
  const [text, setText] = useState(value);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');

  const preview = async () => {
    setTab('preview');
    setError('');
    const data = new FormData();
    data.set('markdown', text);
    const res = await postForm('/api/quan-tri/xem-truoc-markdown', data);
    if (res.ok) setHtml(String(res.html ?? ''));
    else setError(res.message ?? 'Không xem trước được.');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${uid}-t`} className="text-lg font-semibold">
          {label}
        </label>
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
      <textarea
        id={`${uid}-t`}
        name={name}
        rows={rows}
        className="adm-input"
        hidden={tab === 'preview'}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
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
      <p className="adm-hint">
        {hint ??
          'Markdown: **đậm**, *nghiêng*, "## Tiêu đề", "- gạch đầu dòng", [chữ](https://link). Không nhận thẻ HTML.'}
      </p>
    </div>
  );
}
