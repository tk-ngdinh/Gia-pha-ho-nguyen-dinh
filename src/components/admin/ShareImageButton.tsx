// Vẽ lại ảnh chia sẻ trang chủ từ banner hiện tại — dùng sau khi đổi tên dòng họ hoặc khẩu hiệu.
import { useState } from 'react';

import { postForm } from './resize-image';
import { SHARE_IMAGE_FIELD, shareImageFrom, type ShareText } from './share-image';

interface Props {
  /** URL /media của banner hiện tại (cùng origin nên canvas không bị "taint") */
  bannerUrl: string;
  shareText: ShareText;
}

export default function ShareImageButton({ bannerUrl, shareText }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async () => {
    setBusy(true);
    setMessage('Đang vẽ ảnh chia sẻ…');
    try {
      const res = await fetch(bannerUrl, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Không tải được ảnh banner.');
      const share = await shareImageFrom(await res.blob(), shareText);
      const data = new FormData();
      data.set(SHARE_IMAGE_FIELD, share, 'anh-chia-se.jpg');
      const r = await postForm('/api/quan-tri/cai-dat/anh-chia-se', data);
      if (r.ok && r.redirect) window.location.assign(r.redirect);
      else setMessage(r.message ?? 'Chưa lưu được.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không tạo được ảnh chia sẻ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="btn-outline w-fit"
        disabled={busy}
        onClick={() => void run()}
      >
        {busy ? 'Đang tạo…' : 'Tạo lại ảnh chia sẻ'}
      </button>
      <p className="adm-hint" role="status" aria-live="polite">
        {message ||
          'Sau khi đổi tên dòng họ hoặc khẩu hiệu, bấm để vẽ lại ảnh hiện khi gửi link trang chủ qua Zalo, Facebook.'}
      </p>
    </div>
  );
}
