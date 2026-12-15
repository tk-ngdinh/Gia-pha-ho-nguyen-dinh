// Quản lý ảnh trong album: tải nhiều ảnh cùng lúc (nén ở trình duyệt), kéo thả hoặc nút ↑↓ để
// sắp xếp, sửa chú thích, chọn ảnh bìa, xoá.
import { useId, useRef, useState } from 'react';

import { checkOriginal, postForm, resizeImage } from './resize-image';

export interface AdminPhoto {
  id: string;
  thumbUrl: string;
  caption: string | null;
  width: number | null;
  height: number | null;
}

interface Props {
  albumId: string;
  coverId: string | null;
  photos: AdminPhoto[];
}

export default function AlbumPhotos({ albumId, coverId, photos: initial }: Props) {
  const uid = useId();
  const [photos, setPhotos] = useState(initial);
  const [dirtyOrder, setDirtyOrder] = useState(false);
  const [progress, setProgress] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const dragFrom = useRef<number | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const log: string[] = [];
    let okCount = 0;
    for (const [i, file] of [...files].entries()) {
      const prefix = `Ảnh ${i + 1}/${files.length}`;
      const problem = checkOriginal(file);
      if (problem) {
        log.push(`${prefix}: ${problem}`);
        setProgress([...log]);
        continue;
      }
      log.push(`${prefix}: đang nén…`);
      setProgress([...log]);
      try {
        const r = await resizeImage(file);
        const data = new FormData();
        data.set('album_id', albumId);
        data.set('anh', r.main, `anh.${r.ext}`);
        data.set('anh_nho', r.thumb, `nho.${r.ext}`);
        const res = await postForm('/api/quan-tri/anh/tai-len', data);
        log[log.length - 1] = res.ok
          ? `${prefix}: đã tải lên.`
          : `${prefix}: ${res.message ?? 'lỗi'}`;
        if (res.ok) okCount++;
      } catch (e) {
        log[log.length - 1] =
          `${prefix}: ${e instanceof Error ? e.message : 'không xử lý được ảnh'}`;
      }
      setProgress([...log]);
    }
    setBusy(false);
    if (okCount > 0) window.location.assign(`/quan-tri/album/${albumId}?tb=da-tai-len`);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= photos.length || from === to) return;
    const next = [...photos];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    setPhotos(next);
    setDirtyOrder(true);
    setStatus(`Đã chuyển ảnh ${from + 1} tới vị trí ${to + 1}. Bấm "Lưu thứ tự" để lưu.`);
  };

  const saveOrder = async () => {
    const data = new FormData();
    data.set('album_id', albumId);
    data.set('thu_tu', photos.map((p) => p.id).join(','));
    const res = await postForm('/api/quan-tri/anh/sap-xep', data);
    if (res.ok) {
      setDirtyOrder(false);
      setStatus('Đã lưu thứ tự ảnh.');
    } else setStatus(res.message ?? 'Chưa lưu được thứ tự.');
  };

  const act = async (endpoint: string, fields: Record<string, string>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const data = new FormData();
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    const res = await postForm(endpoint, data);
    if (res.ok && res.redirect) window.location.assign(res.redirect);
    else setStatus(res.message ?? 'Chưa thực hiện được.');
  };

  return (
    <section aria-labelledby={`${uid}-h`} className="flex flex-col gap-4">
      <h2 id={`${uid}-h`} className="text-2xl font-bold">
        Ảnh trong album ({photos.length})
      </h2>
      <div className="flex flex-col gap-2 card p-4">
        <label htmlFor={`${uid}-f`} className="btn-primary w-fit cursor-pointer">
          {busy ? 'Đang tải ảnh…' : 'Chọn ảnh để tải lên (chọn được nhiều ảnh)'}
        </label>
        <input
          id={`${uid}-f`}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => void upload(e.target.files)}
        />
        <p className="adm-hint">
          JPEG, PNG hoặc WebP, mỗi ảnh tối đa 10 MB. Ảnh được thu nhỏ (cạnh dài 2000px) ngay trên
          máy trước khi tải lên.
        </p>
        {progress.length > 0 && (
          <ul className="list-disc pl-6" aria-live="polite">
            {progress.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {dirtyOrder && (
          <button type="button" className="btn-primary" onClick={() => void saveOrder()}>
            Lưu thứ tự
          </button>
        )}
        <p role="status" aria-live="polite" className="text-wood">
          {status}
        </p>
      </div>

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((p, i) => (
          <li
            key={p.id}
            draggable
            onDragStart={() => (dragFrom.current = i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom.current !== null) move(dragFrom.current, i);
              dragFrom.current = null;
            }}
            className="flex cursor-grab flex-col gap-2 card p-3"
          >
            <img
              src={p.thumbUrl}
              alt={p.caption ?? `Ảnh ${i + 1}`}
              width={480}
              height={320}
              loading="lazy"
              className="aspect-[3/2] w-full rounded-lg bg-paper-dark object-cover"
            />
            <p className="text-sm text-wood">
              Ảnh {i + 1}
              {p.id === coverId && <strong className="ml-2 text-son">· Ảnh bìa</strong>}
            </p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const caption = new FormData(e.currentTarget).get('chu_thich');
                void act('/api/quan-tri/anh/sua', { id: p.id, chu_thich: String(caption ?? '') });
              }}
            >
              <label className="sr-only" htmlFor={`${uid}-c-${p.id}`}>
                Chú thích ảnh {i + 1}
              </label>
              <input
                id={`${uid}-c-${p.id}`}
                name="chu_thich"
                defaultValue={p.caption ?? ''}
                maxLength={500}
                placeholder="Chú thích"
                className="adm-input min-h-11 text-base"
              />
              <button type="submit" className="btn-small">
                Lưu
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-small"
                aria-label={`Chuyển ảnh ${i + 1} lên trước`}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
              >
                ↑ Lên
              </button>
              <button
                type="button"
                className="btn-small"
                aria-label={`Chuyển ảnh ${i + 1} xuống sau`}
                disabled={i === photos.length - 1}
                onClick={() => move(i, i + 1)}
              >
                ↓ Xuống
              </button>
              {p.id !== coverId && (
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => void act('/api/quan-tri/album/anh-bia', { photo_id: p.id })}
                >
                  Làm ảnh bìa
                </button>
              )}
              <button
                type="button"
                className="btn-small border-red-800 text-red-800"
                onClick={() =>
                  void act(
                    '/api/quan-tri/anh/xoa',
                    { id: p.id },
                    `Xoá ảnh ${i + 1}? Không khôi phục được.`,
                  )
                }
              >
                Xoá
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
