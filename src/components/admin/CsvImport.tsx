// Nhập CSV phả hệ: chọn file → XEM TRƯỚC (không ghi) → xác nhận → ghi. Đang có dữ liệu thì
// server tự sao lưu JSON trước khi ghi đè và trả link tải bản sao lưu.
import { useId, useState } from 'react';

import { postForm } from './resize-image';

interface Preview {
  valid: boolean;
  fileName: string;
  existing: number;
  summary: {
    persons: number;
    generations: number;
    marriages: number;
    inLaws: number;
    unknownLiving: number;
    memorials: number;
  };
  errors: string[];
  errorCount: number;
  warnings: string[];
  warningCount: number;
  sample: { code: string; name: string; generation: number; father: string | null }[];
}

interface Committed {
  persons: number;
  marriages: number;
  replaced: number;
  backupUrl: string | null;
}

export default function CsvImport() {
  const uid = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Committed | null>(null);

  const send = async (endpoint: string, extra: Record<string, string> = {}) => {
    if (!file) return null;
    const data = new FormData();
    data.set('tep', file);
    for (const [k, v] of Object.entries(extra)) data.set(k, v);
    setBusy(true);
    setError('');
    const res = await postForm(endpoint, data);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'Có lỗi.');
      return null;
    }
    return res;
  };

  const doPreview = async () => {
    setPreview(null);
    setDone(null);
    setConfirmed(false);
    const res = await send('/api/quan-tri/nhap-csv/xem-truoc');
    if (res) setPreview(res as unknown as Preview);
  };

  const doCommit = async () => {
    const res = await send('/api/quan-tri/nhap-csv/ghi', confirmed ? { xac_nhan_ghi_de: '1' } : {});
    if (res) {
      setDone(res as unknown as Committed);
      setPreview(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 card p-5">
        <label htmlFor={`${uid}-f`} className="text-lg font-semibold">
          Bước 1 — Chọn file CSV (UTF-8)
        </label>
        <input
          id={`${uid}-f`}
          type="file"
          accept=".csv,text/csv"
          className="adm-input py-3"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreview(null);
            setDone(null);
          }}
        />
        <button
          type="button"
          className="btn-primary w-fit"
          disabled={!file || busy}
          onClick={() => void doPreview()}
        >
          {busy && !preview ? 'Đang kiểm tra…' : 'Bước 2 — Xem trước (chưa ghi gì)'}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-100 px-4 py-3 text-lg text-red-900">
          {error}
        </p>
      )}

      {preview && (
        <section aria-label="Kết quả xem trước" className="flex flex-col gap-4 card p-5">
          <h2 className="text-2xl font-bold">Xem trước: {preview.fileName}</h2>
          <p className="text-lg">
            {preview.summary.persons} người, {preview.summary.generations} đời,{' '}
            {preview.summary.marriages} hôn nhân ({preview.summary.inLaws} dâu/rể,{' '}
            {preview.summary.unknownLiving} chưa rõ còn sống, {preview.summary.memorials} có ngày
            giỗ).
          </p>
          {preview.errorCount > 0 && (
            <div role="alert" className="rounded-xl bg-red-100 p-4 text-red-900">
              <p className="font-semibold">
                File còn {preview.errorCount} lỗi — sửa file rồi xem trước lại. Chưa ghi gì.
              </p>
              <ul className="mt-2 max-h-80 list-disc overflow-y-auto pl-6">
                {preview.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.warningCount > 0 && (
            <details className="rounded-xl bg-amber-100 p-4 text-amber-950">
              <summary className="cursor-pointer font-semibold">
                {preview.warningCount} cảnh báo (không chặn việc nhập)
              </summary>
              <ul className="mt-2 max-h-80 list-disc overflow-y-auto pl-6">
                {preview.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
          {preview.sample.length > 0 && (
            <div className="overflow-x-auto">
              <table className="adm-table">
                <caption className="mb-2 text-left text-wood">Vài dòng đầu</caption>
                <thead>
                  <tr>
                    <th scope="col">Mã</th>
                    <th scope="col">Họ tên</th>
                    <th scope="col">Đời</th>
                    <th scope="col">Mã cha</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.sample.map((s) => (
                    <tr key={s.code}>
                      <td>{s.code}</td>
                      <td>{s.name}</td>
                      <td>{s.generation}</td>
                      <td>{s.father ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.valid && (
            <div className="flex flex-col gap-3 border-t border-gold/40 pt-4">
              {preview.existing > 0 && (
                <label className="flex items-start gap-3 text-lg">
                  <input
                    type="checkbox"
                    className="mt-1 size-6"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  <span>
                    Phả hệ đang có <strong>{preview.existing} người</strong>. Tôi đồng ý{' '}
                    <strong>thay toàn bộ</strong> bằng file này. Hệ thống sẽ tự sao lưu dữ liệu cũ
                    (file JSON) trước khi ghi.
                  </span>
                </label>
              )}
              <button
                type="button"
                className="btn-primary w-fit"
                disabled={busy || (preview.existing > 0 && !confirmed)}
                onClick={() => void doCommit()}
              >
                {busy ? 'Đang ghi…' : 'Bước 3 — Ghi vào phả hệ'}
              </button>
            </div>
          )}
        </section>
      )}

      {done && (
        <section role="status" className="flex flex-col gap-3 card bg-green-50 p-5">
          <h2 className="text-2xl font-bold text-green-900">Đã nhập xong</h2>
          <p className="text-lg">
            Đã ghi {done.persons} người, {done.marriages} hôn nhân
            {done.replaced > 0 && ` (thay cho ${done.replaced} người cũ)`}.
          </p>
          {done.backupUrl && (
            <p className="text-lg">
              Bản sao lưu dữ liệu cũ:{' '}
              <a href={done.backupUrl} className="font-semibold text-son underline" download>
                Tải về (JSON)
              </a>
              . Nên tải về và cất giữ cẩn thận.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
