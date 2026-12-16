// Tải MỘT ảnh (chân dung, banner): kiểm tra ảnh gốc ≤ 10 MB, nén ở trình duyệt rồi gửi.
import { useId, useState } from 'react';

import { checkOriginal, postForm, resizeImage } from './resize-image';
import { SHARE_IMAGE_FIELD, shareImageFrom, type ShareText } from './share-image';

interface Props {
  endpoint: string;
  /** Trường thêm gửi kèm (ví dụ id người) */
  fields?: Record<string, string>;
  label: string;
  maxEdge?: number;
  /** Gửi thêm bản cỡ vừa (trường `anh_vua`), vd. 1000 cho banner trên điện thoại */
  mediumEdge?: number;
  /** Banner: vẽ thêm ảnh chia sẻ 1200×630 (trường `anh_chia_se`) với chữ này */
  shareText?: ShareText;
  /** Có thì gọi khi xong (không chuyển trang) */
  onDone?: (res: Record<string, unknown>) => void;
}

export default function ImageUpload({
  endpoint,
  fields = {},
  label,
  maxEdge,
  mediumEdge,
  shareText,
  onDone,
}: Props) {
  const uid = useId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = checkOriginal(file);
    if (problem) return setMessage(problem);
    setBusy(true);
    setMessage('Đang nén và tải ảnh lên…');
    try {
      const r = await resizeImage(file, maxEdge, mediumEdge);
      const data = new FormData();
      for (const [k, v] of Object.entries(fields)) data.set(k, v);
      data.set('anh', r.main, `anh.${r.ext}`);
      if (r.medium) data.set('anh_vua', r.medium, `anh-vua.${r.ext}`);
      if (shareText) {
        // Không vẽ được thì vẫn tải banner; trang chủ dùng ảnh OG tĩnh
        const share = await shareImageFrom(file, shareText).catch(() => null);
        if (share) data.set(SHARE_IMAGE_FIELD, share, 'anh-chia-se.jpg');
      }
      const res = await postForm(endpoint, data);
      if (res.ok && onDone) {
        onDone(res);
        setMessage('Đã tải ảnh lên.');
      } else if (res.ok && res.redirect) window.location.assign(res.redirect);
      else setMessage(res.message ?? 'Chưa tải lên được.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không xử lý được ảnh.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={uid} className="btn-outline w-fit cursor-pointer">
        {busy ? 'Đang tải…' : label}
      </label>
      <input
        id={uid}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={busy}
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <p className="adm-hint" role="status" aria-live="polite">
        {message || 'Ảnh JPEG, PNG hoặc WebP, tối đa 10 MB. Ảnh được thu nhỏ trước khi tải lên.'}
      </p>
    </div>
  );
}
