// Nhập một đợt công đức từ file Excel (góp ý mục 5): nhập tiêu đề → chọn file .xlsx → XEM TRƯỚC
// (đọc ngay trên trình duyệt, chưa gửi gì) → Lưu. Server kiểm tra lại bằng cùng hàm và báo lỗi
// theo số dòng Excel. Có `batchId` = nhập lại file thay thế toàn bộ dòng của đợt đó.
import { useId, useState } from 'react';

import {
  type DonationSheetResult,
  formatIssue,
  formatVnd,
  MAX_GRID_ROWS,
  validateDonationSheet,
} from '~/lib/donations';
import { type CellValue, readXlsx, XlsxError } from '~/lib/xlsx';

import { postForm } from './resize-image';

interface Props {
  batchId?: string;
  initialTitle?: string;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PREVIEW_ROWS = 50;

/** Bỏ ô/hàng trống ở cuối cho gọn dữ liệu gửi lên. */
function trimGrid(grid: CellValue[][]): CellValue[][] {
  const rows = grid.slice(0, MAX_GRID_ROWS).map((r) => {
    let end = r.length;
    while (end > 0 && (r[end - 1] === null || r[end - 1] === undefined)) end--;
    return r.slice(0, Math.min(end, 50)).map((v) => v ?? null);
  });
  while (rows.length && rows[rows.length - 1]!.length === 0) rows.pop();
  return rows;
}

export default function DonationImport({ batchId, initialTitle = '' }: Props) {
  const uid = useId();
  const [title, setTitle] = useState(initialTitle);
  const [fileName, setFileName] = useState('');
  const [grid, setGrid] = useState<CellValue[][] | null>(null);
  const [sheet, setSheet] = useState<DonationSheetResult | null>(null);
  const [error, setError] = useState('');
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    setGrid(null);
    setSheet(null);
    setError('');
    setServerErrors([]);
    setFileName(file?.name ?? '');
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      setError('Chỉ nhận file Excel .xlsx (file .xls cũ: mở bằng Excel rồi "Lưu thành" .xlsx).');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('File quá lớn (tối đa 5 MB).');
      return;
    }
    setBusy(true);
    try {
      const g = trimGrid(await readXlsx(await file.arrayBuffer()));
      setGrid(g);
      setSheet(validateDonationSheet(g));
    } catch (e) {
      setError(e instanceof XlsxError ? e.message : 'Không đọc được file Excel này.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!grid || !sheet?.ok) return;
    const data = new FormData();
    if (batchId) data.set('id', batchId);
    data.set('tieu_de', title);
    data.set('ten_tep', fileName.slice(0, 200));
    data.set('du_lieu', JSON.stringify(grid));
    setBusy(true);
    setError('');
    setServerErrors([]);
    const res = await postForm('/api/quan-tri/cong-duc/luu', data);
    if (res.ok && typeof res.redirect === 'string') {
      window.location.assign(res.redirect);
      return;
    }
    setBusy(false);
    setError(res.message ?? 'Chưa lưu được.');
    if (Array.isArray(res.errors)) setServerErrors(res.errors.map(String));
  };

  const canSave = !!sheet?.ok && title.trim().length > 0 && !busy;

  return (
    <div className="flex flex-col gap-5">
      <label className="adm-label">
        Tiêu đề đợt công đức (bắt buộc)
        <input
          className="adm-input"
          value={title}
          maxLength={200}
          required
          placeholder="Ví dụ: Công đức tu bổ nhà thờ họ 2026"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-f`} className="text-lg font-semibold">
          {batchId ? 'Chọn file Excel mới (thay toàn bộ danh sách của đợt này)' : 'Chọn file Excel'}
        </label>
        <input
          id={`${uid}-f`}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="text-lg"
          aria-describedby={`${uid}-h`}
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <p id={`${uid}-h`} className="adm-hint">
          Dùng <a href="/quan-tri/mau-cong-duc.xlsx">file Excel mẫu</a>: STT, Họ và tên, Chi/Địa
          chỉ, Số tiền (đồng), Hiện vật, Ghi chú. Mỗi dòng cần họ tên và số tiền hoặc hiện vật. Dòng
          "Tổng cộng" (nếu có) tự bỏ qua — web tự cộng.
        </p>
      </div>

      {busy && (
        <p role="status" className="text-wood">
          Đang xử lý…
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-lg border-2 border-son bg-white p-4 text-son">
          <p className="font-semibold">{error}</p>
          {serverErrors.length > 0 && (
            <ul className="mt-2 list-disc pl-6">
              {serverErrors.slice(0, 50).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {sheet && (
        <section aria-labelledby={`${uid}-p`} className="flex flex-col gap-3">
          <h2 id={`${uid}-p`} className="text-2xl font-bold">
            Xem trước
          </h2>
          <p className="text-lg" data-testid="donation-summary">
            {sheet.rows.length.toLocaleString('vi-VN')} dòng · tổng cộng{' '}
            <strong>{formatVnd(sheet.total)} đồng</strong>
            {sheet.headerLine &&
              sheet.headerLine > 1 &&
              ` · dòng tiêu đề cột: dòng ${sheet.headerLine}`}
          </p>
          {sheet.errors.length > 0 && (
            <div role="alert" className="rounded-lg border-2 border-son bg-white p-4">
              <p className="font-semibold text-son">
                Có {sheet.errors.length} lỗi — sửa trong Excel rồi chọn lại file:
              </p>
              <ul className="mt-2 list-disc pl-6">
                {sheet.errors.slice(0, 50).map((i) => (
                  <li key={formatIssue(i)}>{formatIssue(i)}</li>
                ))}
              </ul>
            </div>
          )}
          {sheet.warnings.length > 0 && (
            <ul className="list-disc pl-6 text-wood">
              {sheet.warnings.slice(0, 20).map((i) => (
                <li key={formatIssue(i)}>{formatIssue(i)}</li>
              ))}
            </ul>
          )}
          {sheet.rows.length > 0 && (
            <div
              className="overflow-x-auto card"
              tabIndex={0}
              role="region"
              aria-label="Bảng xem trước"
            >
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">Dòng</th>
                    <th scope="col">STT</th>
                    <th scope="col">Họ và tên</th>
                    <th scope="col">Chi/Địa chỉ</th>
                    <th scope="col">Số tiền (đồng)</th>
                    <th scope="col">Hiện vật</th>
                    <th scope="col">Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.rows.slice(0, PREVIEW_ROWS).map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      <td>{r.stt}</td>
                      <td>{r.fullName}</td>
                      <td>{r.branch}</td>
                      <td className="text-right whitespace-nowrap">
                        {r.amount === null ? '' : formatVnd(r.amount)}
                      </td>
                      <td>{r.inKind}</td>
                      <td>{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sheet.rows.length > PREVIEW_ROWS && (
                <p className="p-3 text-wood">
                  … và {(sheet.rows.length - PREVIEW_ROWS).toLocaleString('vi-VN')} dòng nữa.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={!canSave}
          onClick={() => void save()}
        >
          {batchId ? 'Lưu, thay danh sách cũ' : 'Lưu đợt công đức'}
        </button>
        {!title.trim() && sheet?.ok && (
          <p className="self-center text-wood">Cần nhập tiêu đề đợt.</p>
        )}
      </div>
    </div>
  );
}
