// "Sửa nhanh một người" ở trang Nhập / xuất (thay trang Thành viên đã bỏ — chủ dự án chốt):
// tìm tên → sửa ảnh chân dung, tình trạng còn sống / đã mất, ngày mất (dương hoặc âm, tự quy đổi),
// ngày giỗ. Sửa nhiều người hoặc sửa tên/quan hệ: xuất CSV, sửa, nhập lại.
import { useId, useState } from 'react';

import DualDateField from './DualDateField';
import ImageUpload from './ImageUpload';
import PersonPicker from './PersonPicker';
import { postForm } from './resize-image';

interface Detail {
  id: string;
  fullName: string;
  generation: number;
  photoUrl: string | null;
  conSong: 'con-song' | 'da-mat' | 'chua-ro';
  ngayMat: string;
  ngayMatAm: string;
  gioThang: number | null;
  gioNgay: number | null;
}

const LIVING = [
  ['chua-ro', 'Chưa rõ'],
  ['con-song', 'Còn sống'],
  ['da-mat', 'Đã mất'],
] as const;

export default function QuickPersonEdit() {
  const uid = useId();
  const [person, setPerson] = useState<Detail | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const select = async (id: string | null) => {
    setPerson(null);
    setMessage(null);
    if (!id) return;
    const res = await fetch(`/api/quan-tri/thanh-vien/chi-tiet?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
    });
    const body = (await res.json().catch(() => ({}))) as { person?: Detail; message?: string };
    if (body.person) setPerson(body.person);
    else setMessage({ kind: 'error', text: body.message ?? 'Không tải được thông tin.' });
  };

  const save = async (form: HTMLFormElement) => {
    setBusy(true);
    setMessage(null);
    const res = await postForm('/api/quan-tri/thanh-vien/sua-nhanh', new FormData(form));
    setBusy(false);
    const warnings = Array.isArray(res.warnings) ? (res.warnings as string[]) : [];
    setMessage(
      res.ok
        ? { kind: 'ok', text: `Đã lưu.${warnings.length ? ` Lưu ý: ${warnings.join(' ')}` : ''}` }
        : { kind: 'error', text: res.message ?? 'Chưa lưu được.' },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <PersonPicker name="nguoi" label="Tìm người cần sửa" onSelect={(id) => void select(id)} />
      {person && (
        <form
          key={person.id}
          className="flex flex-col gap-4"
          data-testid="sua-nhanh-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <input type="hidden" name="id" value={person.id} />
          <div className="flex flex-wrap items-center gap-4">
            <img
              src={person.photoUrl ?? '/avatar/khac.svg'}
              alt={person.photoUrl ? `Ảnh ${person.fullName}` : ''}
              width={88}
              height={88}
              className="size-22 rounded-[2px] border border-gold/60 object-cover"
            />
            <div className="flex flex-col gap-2">
              <p className="text-lg font-semibold">
                {person.fullName}{' '}
                <span className="font-normal text-wood">— đời {person.generation}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <ImageUpload
                  endpoint="/api/quan-tri/thanh-vien/anh"
                  fields={{ id: person.id }}
                  label={person.photoUrl ? 'Đổi ảnh chân dung' : 'Tải ảnh chân dung'}
                  onDone={(r) =>
                    setPerson((p) => (p ? { ...p, photoUrl: String(r.photoUrl ?? p.photoUrl) } : p))
                  }
                />
                {person.photoUrl && (
                  <button
                    type="button"
                    className="btn-outline h-fit"
                    onClick={async () => {
                      const data = new FormData();
                      data.set('id', person.id);
                      const r = await postForm('/api/quan-tri/thanh-vien/xoa-anh', data);
                      if (r.ok) setPerson({ ...person, photoUrl: null });
                      else setMessage({ kind: 'error', text: r.message ?? 'Chưa xoá được ảnh.' });
                    }}
                  >
                    Xoá ảnh
                  </button>
                )}
              </div>
            </div>
          </div>
          <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
            <legend className="mb-1 text-lg font-semibold">Tình trạng</legend>
            {LIVING.map(([v, text]) => (
              <label key={v} className="flex min-h-11 items-center gap-2 text-lg">
                <input
                  type="radio"
                  name="con_song"
                  value={v}
                  defaultChecked={person.conSong === v}
                  className="size-5"
                />
                {text}
              </label>
            ))}
          </fieldset>
          <DualDateField
            label="Ngày mất"
            solarName="ngay_mat"
            lunarName="ngay_mat_am"
            solarValue={person.ngayMat}
            lunarValue={person.ngayMatAm}
          />
          <fieldset className="flex flex-wrap items-end gap-3">
            <legend className="mb-1 text-lg font-semibold">Ngày giỗ (âm lịch)</legend>
            <label className="adm-label" htmlFor={`${uid}-gn`}>
              Ngày
              <input
                id={`${uid}-gn`}
                name="gio_ngay"
                inputMode="numeric"
                className="adm-input w-24"
                defaultValue={person.gioNgay ?? ''}
              />
            </label>
            <label className="adm-label" htmlFor={`${uid}-gt`}>
              Tháng
              <input
                id={`${uid}-gt`}
                name="gio_thang"
                inputMode="numeric"
                className="adm-input w-24"
                defaultValue={person.gioThang ?? ''}
              />
            </label>
            <span className="adm-hint pb-3">Để trống: tự lấy theo ngày mất âm lịch.</span>
          </fieldset>
          <div>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      )}
      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-[2px] px-4 py-3 text-lg font-semibold ${message.kind === 'ok' ? 'bg-green-100 text-green-900' : 'bg-red-100 text-red-900'}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
