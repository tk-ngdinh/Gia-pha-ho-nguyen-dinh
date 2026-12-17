// Ảnh chân dung một người: xem, tải lên (nén ở trình duyệt), xoá. Tách từ "Sửa nhanh"
// (QuickPersonEdit) để dùng chung với khung sửa ở trang Sửa cây.
import ImageUpload from './ImageUpload';
import { postForm } from './resize-image';

interface Props {
  personId: string;
  name: string;
  photoUrl: string | null;
  onChange: (photoUrl: string | null) => void;
  onError: (message: string) => void;
}

export default function PortraitField({ personId, name, photoUrl, onChange, onError }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <img
        src={photoUrl ?? '/avatar/khac.svg'}
        alt={photoUrl ? `Ảnh ${name}` : ''}
        width={88}
        height={88}
        className="size-22 rounded-[2px] border border-gold/60 object-cover"
      />
      <div className="flex flex-wrap gap-2">
        <ImageUpload
          endpoint="/api/quan-tri/thanh-vien/anh"
          fields={{ id: personId }}
          label={photoUrl ? 'Đổi ảnh chân dung' : 'Tải ảnh chân dung'}
          onDone={(r) => onChange(typeof r.photoUrl === 'string' ? r.photoUrl : photoUrl)}
        />
        {photoUrl && (
          <button
            type="button"
            className="btn-outline h-fit"
            onClick={async () => {
              const data = new FormData();
              data.set('id', personId);
              const r = await postForm('/api/quan-tri/thanh-vien/xoa-anh', data);
              if (r.ok) onChange(null);
              else onError(r.message ?? 'Chưa xoá được ảnh.');
            }}
          >
            Xoá ảnh
          </button>
        )}
      </div>
    </div>
  );
}
