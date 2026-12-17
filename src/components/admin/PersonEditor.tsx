// Khung sửa một người ở trang "Sửa cây" (góp ý mục 11): MỌI trường của bảng persons, cha/mẹ
// (PersonPicker), ngày sinh/mất dương hoặc âm (DualDateField), ảnh chân dung (PortraitField),
// vợ/chồng + thứ tự; thêm người mới kèm quan hệ (con / vợ chồng / cha mẹ) với đời, thứ tự tự đề xuất.
// Ghi qua API có sẵn (thanh-vien/luu, thanh-vien/xoa, hon-nhan/*): server kiểm tra lại mọi thứ.
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import {
  NEW_RELATION_LABELS,
  type NewRelation,
  parentRoleOf,
  type Suggestion,
  suggestChild,
  suggestParent,
  suggestSpouse,
} from '~/lib/admin/tree-edit';
import type { FamilyIndex } from '~/lib/family-tree';

import DualDateField from './DualDateField';
import PersonPicker from './PersonPicker';
import PortraitField from './PortraitField';
import { postForm } from './resize-image';

export type EditorMode =
  | { kind: 'edit'; id: string; notice?: string; justCreated?: { gender: string } }
  | {
      kind: 'new';
      relation: NewRelation;
      relatedId?: string | null;
      fatherId?: string | null;
      motherId?: string | null;
    };

interface Detail {
  id: string;
  fullName: string;
  generation: number;
  photoUrl: string | null;
  form: Record<string, string>;
  ngaySinh: string;
  ngaySinhAm: string;
  ngayMat: string;
  ngayMatAm: string;
  fatherLabel: string | null;
  motherLabel: string | null;
  childrenCount: number;
  marriages: { id: string; spouseId: string; spouseLabel: string; order: number }[];
}

interface Props {
  mode: EditorMode;
  index: FamilyIndex;
  headingId: string;
  /** Sau khi lưu / thêm: vẽ lại cây (created → zoom tới người mới) */
  onSaved: (id: string, created: boolean, name: string) => void;
  onDeleted: (id: string, name: string) => void;
  /** Vợ/chồng, ảnh đổi: vẽ lại cây, giữ chỗ đang xem */
  onTreeChanged: () => void;
  onSwitch: (mode: EditorMode) => void;
  onClose: () => void;
}

type Messages = Record<string, string[]>;

const RELATION_CODE: Record<NewRelation, string> = {
  child: 'con',
  spouse: 'vo-chong',
  parent: 'cha-me',
  none: '',
};
const PARENT_RELATIONS = [
  ['biological', 'Con ruột'],
  ['adopted', 'Con nuôi'],
  ['step', 'Con riêng (của vợ/chồng)'],
] as const;
const LIVING = [
  ['chua-ro', 'Chưa rõ'],
  ['con-song', 'Còn sống'],
  ['da-mat', 'Đã mất'],
] as const;

export default function PersonEditor({
  mode,
  index,
  headingId,
  onSaved,
  onDeleted,
  onTreeChanged,
  onSwitch,
  onClose,
}: Props) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const isNew = mode.kind === 'new';
  const editId = mode.kind === 'edit' ? mode.id : null;
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [version, setVersion] = useState(0);
  // Tăng khi dữ liệu mới ĐÃ về: form (giá trị mặc định) chỉ dựng lại lúc đó, không mang giá trị cũ
  const [loaded, setLoaded] = useState(0);
  const [errors, setErrors] = useState<Messages>({});
  const [warnings, setWarnings] = useState<Messages>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(mode.kind === 'edit' ? (mode.notice ?? '') : '');
  const justCreated = mode.kind === 'edit' ? mode.justCreated : undefined;

  const label = (id: string | null | undefined) => {
    const p = id ? index.byId.get(id) : undefined;
    return p ? `${p.name} (đời ${p.generation})` : null;
  };

  // ---------- Người mới: quan hệ + đề xuất đời / thứ tự ----------
  const [relation, setRelation] = useState<NewRelation>(isNew ? mode.relation : 'none');
  const [relatedId, setRelatedId] = useState<string | null>(
    isNew ? (mode.relatedId ?? null) : null,
  );
  const [fatherId, setFatherId] = useState<string | null>(isNew ? (mode.fatherId ?? null) : null);
  const [motherId, setMotherId] = useState<string | null>(isNew ? (mode.motherId ?? null) : null);
  // Đề xuất theo quan hệ đang chọn (người dùng vẫn sửa được sau khi tự điền)
  const suggestFor = (
    r: NewRelation,
    f: string | null,
    m: string | null,
    rel: string | null,
    g: string,
  ): Suggestion | null => {
    if (!isNew) return null;
    if (r === 'child') return suggestChild(index, f, m);
    if (r === 'spouse') return suggestSpouse(index, rel);
    if (r === 'parent') return suggestParent(index, rel, parentRoleOf(g));
    return null;
  };
  const hintOf = (r: NewRelation, s: Suggestion | null) => {
    if (!s || s.generation === null) return '';
    const parts = [`đời ${s.generation}`];
    if (r === 'child' && s.birthOrder) parts.push(`con thứ ${s.birthOrder}`);
    if (r === 'spouse') parts.push(`vợ/chồng thứ ${s.spouseOrder}`, 'dâu/rể');
    return `Đã tự điền ${parts.join(', ')} — sửa lại nếu chưa đúng.`;
  };
  const [initial] = useState(() => suggestFor(relation, fatherId, motherId, relatedId, 'unknown'));
  // Ô điều khiển (để tự điền khi chọn quan hệ)
  const [gender, setGender] = useState<string>(initial?.gender ?? 'unknown');
  const [generation, setGeneration] = useState(
    initial?.generation != null ? String(initial.generation) : '',
  );
  const [birthOrder, setBirthOrder] = useState(
    relation === 'child' && initial?.birthOrder ? String(initial.birthOrder) : '',
  );
  const [branch, setBranch] = useState(initial?.branch ?? '');
  const [inLine, setInLine] = useState(initial?.inLine ?? true);
  const [spouseOrder, setSpouseOrder] = useState(String(initial?.spouseOrder ?? 1));
  const [hint, setHint] = useState(() => hintOf(relation, initial));

  /** Gọi từ các thao tác chọn quan hệ / người liên quan / giới tính */
  const applySuggestion = (
    next: Partial<{
      relation: NewRelation;
      fatherId: string | null;
      motherId: string | null;
      relatedId: string | null;
      gender: string;
    }>,
  ) => {
    const r = next.relation ?? relation;
    const g = next.gender ?? gender;
    const s = suggestFor(
      r,
      next.fatherId !== undefined ? next.fatherId : fatherId,
      next.motherId !== undefined ? next.motherId : motherId,
      next.relatedId !== undefined ? next.relatedId : relatedId,
      g,
    );
    setHint(hintOf(r, s));
    if (!s || s.generation === null) return;
    setGeneration(String(s.generation));
    setInLine(s.inLine);
    if (s.branch !== null) setBranch(s.branch);
    if (r === 'child') setBirthOrder(String(s.birthOrder ?? ''));
    if (s.gender && r === 'spouse' && next.gender === undefined) setGender(s.gender);
    if (s.spouseOrder) setSpouseOrder(String(s.spouseOrder));
  };

  // ---------- Người có sẵn: tải đủ thông tin ----------
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    void (async () => {
      const res = await fetch(
        `/api/quan-tri/thanh-vien/chi-tiet?id=${encodeURIComponent(editId)}`,
        {
          headers: { Accept: 'application/json' },
        },
      ).catch(() => null);
      const body = (await res?.json().catch(() => null)) as {
        person?: Detail;
        message?: string;
      } | null;
      if (!alive) return;
      if (!body?.person) return setLoadError(body?.message ?? 'Không tải được thông tin.');
      const p = body.person;
      setDetail(p);
      setLoaded((n) => n + 1);
      setGender(p.form.gioi_tinh ?? 'unknown');
      setGeneration(p.form.doi ?? '');
      setBirthOrder(p.form.thu_tu_con ?? '');
      setBranch(p.form.chi_phai ?? '');
      setInLine(p.form.trong_ho === '1');
      setFatherId(p.form.cha_id ?? null);
      setMotherId(p.form.me_id ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [editId, version]);

  const reload = () => setVersion((v) => v + 1);

  const submit = async (confirmed: boolean) => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    if (confirmed) data.set('xac_nhan', '1');
    setBusy(true);
    setNotice('');
    const res = await postForm('/api/quan-tri/thanh-vien/luu', data);
    setBusy(false);
    if (res.ok) {
      setErrors({});
      setWarnings({});
      const id = String(res.id);
      const name = String(data.get('ho_ten') ?? '');
      onSaved(id, isNew, name);
      if (isNew) {
        onSwitch({
          kind: 'edit',
          id,
          notice: `Đã thêm ${name}.`,
          justCreated: { gender: String(data.get('gioi_tinh') ?? '') },
        });
      } else {
        setNotice('Đã lưu.');
        reload();
      }
      return;
    }
    if (res.needConfirm) {
      setErrors({});
      setWarnings((res.fieldWarnings as Messages) ?? { '': (res.warnings as string[]) ?? [] });
      return;
    }
    setWarnings({});
    setErrors((res.fieldErrors as Messages) ?? { '': [res.message ?? 'Chưa lưu được.'] });
  };

  // Lỗi/cảnh báo đầu tiên: đưa con trỏ tới để người dùng thấy ngay
  useEffect(() => {
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-loi]');
    first?.focus();
  }, [errors]);

  // ---------- Hiển thị lỗi cạnh ô ----------
  const msgId = (field: string) => `${uid}-m-${field}`;
  const fieldMsgs = (field: string) => [...(errors[field] ?? []), ...(warnings[field] ?? [])];
  const invalid = (field: string) =>
    fieldMsgs(field).length
      ? { 'aria-invalid': true as const, 'aria-describedby': msgId(field) }
      : {};
  const msg = (field: string) => {
    const e = errors[field] ?? [];
    const w = warnings[field] ?? [];
    if (!e.length && !w.length) return null;
    return (
      <p id={msgId(field)} className={`adm-msg ${e.length ? 'adm-msg-error' : 'adm-msg-warn'}`}>
        {[...e, ...w].join(' ')}
      </p>
    );
  };
  const generalErrors = errors[''] ?? [];
  const anyWarning = Object.values(warnings).some((l) => l.length);
  const anyError = Object.values(errors).some((l) => l.length);

  if (editId && !detail) {
    return (
      <div className="flex flex-col gap-3">
        <PanelHeading headingId={headingId} title="Đang tải…" onClose={onClose} />
        {loadError && (
          <p role="alert" className="adm-msg adm-msg-error">
            {loadError}
          </p>
        )}
      </div>
    );
  }

  const f = detail?.form ?? {};
  const title = isNew ? 'Thêm thành viên' : `Sửa: ${detail!.fullName}`;
  const parentFields = (legend: string) => (
    <fieldset className="adm-group">
      <legend>{legend}</legend>
      <div className="flex flex-col gap-3">
        <div>
          <PersonPicker
            key={`cha-${loaded}`}
            name="cha_id"
            label="Cha"
            initialId={fatherId}
            initialLabel={label(fatherId) ?? detail?.fatherLabel}
            excludeId={editId ?? undefined}
            onSelect={(id) => {
              setFatherId(id);
              if (isNew && relation === 'child') applySuggestion({ fatherId: id });
            }}
          />
          {msg('cha_id')}
        </div>
        <label className="adm-label">
          Quan hệ với cha
          <select
            name="quan_he_cha"
            className="adm-input"
            defaultValue={f.quan_he_cha ?? 'biological'}
          >
            {PARENT_RELATIONS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div>
          <PersonPicker
            key={`me-${loaded}`}
            name="me_id"
            label="Mẹ"
            initialId={motherId}
            initialLabel={label(motherId) ?? detail?.motherLabel}
            excludeId={editId ?? undefined}
            onSelect={(id) => {
              setMotherId(id);
              if (isNew && relation === 'child') applySuggestion({ motherId: id });
            }}
          />
          {msg('me_id')}
        </div>
        <label className="adm-label">
          Quan hệ với mẹ
          <select
            name="quan_he_me"
            className="adm-input"
            defaultValue={f.quan_he_me ?? 'biological'}
          >
            {PARENT_RELATIONS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );

  return (
    <div className="flex flex-col gap-4">
      <PanelHeading headingId={headingId} title={title} onClose={onClose} />

      {notice && (
        <div role="status" className="adm-msg adm-msg-ok flex flex-wrap items-center gap-3">
          <span>{notice}</span>
          {justCreated && detail && (
            <button
              type="button"
              className="btn-small btn-outline"
              onClick={() =>
                onSwitch({
                  kind: 'new',
                  relation: 'child',
                  ...(justCreated.gender === 'female'
                    ? { motherId: detail.id }
                    : { fatherId: detail.id }),
                })
              }
            >
              Thêm con cho người này
            </button>
          )}
        </div>
      )}

      {!isNew && detail && (
        <div className="flex flex-wrap gap-2" aria-label="Thêm nhanh">
          <button
            type="button"
            className="btn-small btn-outline"
            onClick={() =>
              onSwitch({
                kind: 'new',
                relation: 'child',
                ...(gender === 'female' ? { motherId: detail.id } : { fatherId: detail.id }),
              })
            }
          >
            + Thêm con
          </button>
          <button
            type="button"
            className="btn-small btn-outline"
            onClick={() => onSwitch({ kind: 'new', relation: 'spouse', relatedId: detail.id })}
          >
            + Thêm vợ/chồng
          </button>
          <button
            type="button"
            className="btn-small btn-outline"
            onClick={() => onSwitch({ kind: 'new', relation: 'parent', relatedId: detail.id })}
          >
            + Thêm cha/mẹ
          </button>
        </div>
      )}

      {!isNew && detail && (
        <PortraitField
          personId={detail.id}
          name={detail.fullName}
          photoUrl={detail.photoUrl}
          onChange={(photoUrl) => {
            setDetail({ ...detail, photoUrl });
            onTreeChanged();
          }}
          onError={(m) => setErrors({ '': [m] })}
        />
      )}

      <form
        ref={formRef}
        key={`${editId ?? 'moi'}-${loaded}`}
        className="flex flex-col gap-4"
        data-testid="khung-sua"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        {editId && <input type="hidden" name="id" value={editId} />}

        {(generalErrors.length > 0 || (anyError && !generalErrors.length)) && (
          <div role="alert" className="adm-msg adm-msg-error" data-loi tabIndex={-1}>
            {generalErrors.length
              ? generalErrors.join(' ')
              : 'Chưa lưu được: xem các ô ghi đỏ bên dưới.'}
          </div>
        )}
        {anyWarning && (
          <div
            role="alert"
            className="adm-msg adm-msg-warn flex flex-col gap-2"
            data-loi
            tabIndex={-1}
          >
            <p className="font-semibold">Xin kiểm tra lại trước khi lưu:</p>
            <ul className="list-disc pl-5">
              {Object.values(warnings)
                .flat()
                .map((w) => (
                  <li key={w}>{w}</li>
                ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => void submit(true)}
              >
                Vẫn lưu
              </button>
              <button type="button" className="btn-outline" onClick={() => setWarnings({})}>
                Sửa lại
              </button>
            </div>
          </div>
        )}

        {isNew && (
          <fieldset className="adm-group">
            <legend>Quan hệ</legend>
            <input type="hidden" name="quan_he" value={RELATION_CODE[relation]} />
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {(['child', 'spouse', 'parent', 'none'] as const).map((r) => (
                <label key={r} className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="kieu_quan_he"
                    value={r}
                    checked={relation === r}
                    onChange={() => {
                      setRelation(r);
                      applySuggestion({ relation: r });
                    }}
                    className="size-5"
                  />
                  {NEW_RELATION_LABELS[r]}
                </label>
              ))}
            </div>
            {relation === 'child' && (
              <p className="adm-hint mt-2">
                Chọn cha và/hoặc mẹ ngay dưới (gõ tên, có hiện đời để khỏi nhầm).
              </p>
            )}
            {(relation === 'spouse' || relation === 'parent') && (
              <div className="mt-3 flex flex-col gap-3">
                <PersonPicker
                  key={`lq-${relation}`}
                  name="lien_quan_id"
                  label={
                    relation === 'spouse' ? 'Là vợ / chồng của' : 'Là cha / mẹ của (người con)'
                  }
                  initialId={relatedId}
                  initialLabel={label(relatedId)}
                  onSelect={(id) => {
                    setRelatedId(id);
                    applySuggestion({ relatedId: id });
                  }}
                />
                {relation === 'spouse' && (
                  <label className="adm-label">
                    Thứ tự vợ/chồng (vợ cả = 1)
                    <input
                      name="thu_tu_vo_chong"
                      inputMode="numeric"
                      className="adm-input w-28"
                      value={spouseOrder}
                      onChange={(e) => setSpouseOrder(e.target.value)}
                    />
                  </label>
                )}
                {relation === 'parent' && (
                  <>
                    <label className="adm-label">
                      Người con là
                      <select
                        name="quan_he_voi_con"
                        className="adm-input"
                        defaultValue="biological"
                      >
                        {PARENT_RELATIONS.map(([v, t]) => (
                          <option key={v} value={v}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="adm-hint">
                      Giới tính Nam → thêm làm cha, Nữ → làm mẹ. Không thêm được nếu người con đã có
                      cha/mẹ ở vai đó, hoặc nếu sẽ tạo vòng lặp tổ tiên.
                    </p>
                  </>
                )}
              </div>
            )}
            {hint && (
              <p className="adm-hint mt-2" role="status">
                {hint}
              </p>
            )}
          </fieldset>
        )}

        {isNew && relation === 'child' && parentFields('Cha mẹ của người mới')}

        <fieldset className="adm-group">
          <legend>Họ tên</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="adm-label sm:col-span-2">
              Họ và tên (bắt buộc)
              <input
                name="ho_ten"
                className="adm-input"
                defaultValue={f.ho_ten ?? ''}
                autoComplete="off"
                required
                {...invalid('ho_ten')}
              />
              {msg('ho_ten')}
            </label>
            <label className="adm-label">
              Tên huý
              <input
                name="ten_huy"
                className="adm-input"
                defaultValue={f.ten_huy ?? ''}
                {...invalid('ten_huy')}
              />
              {msg('ten_huy')}
            </label>
            <label className="adm-label">
              Tên tự / hiệu
              <input
                name="ten_tu"
                className="adm-input"
                defaultValue={f.ten_tu ?? ''}
                {...invalid('ten_tu')}
              />
              {msg('ten_tu')}
            </label>
          </div>
        </fieldset>

        <fieldset className="adm-group">
          <legend>Vị trí trong dòng họ</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="adm-label">
              Giới tính
              <select
                name="gioi_tinh"
                className="adm-input"
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value);
                  if (relation === 'parent') applySuggestion({ gender: e.target.value });
                }}
              >
                <option value="male">Nam</option>
                <option value="female">Nữ</option>
                <option value="unknown">Chưa rõ</option>
              </select>
            </label>
            <label className="adm-label">
              Đời thứ (bắt buộc)
              <input
                name="doi"
                inputMode="numeric"
                className="adm-input"
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                {...invalid('doi')}
              />
              {msg('doi')}
            </label>
            <label className="adm-label">
              Chi / phái
              <input
                name="chi_phai"
                className="adm-input"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                {...invalid('chi_phai')}
              />
              {msg('chi_phai')}
            </label>
            <label className="adm-label">
              Con thứ (trong gia đình)
              <input
                name="thu_tu_con"
                inputMode="numeric"
                className="adm-input"
                value={birthOrder}
                onChange={(e) => setBirthOrder(e.target.value)}
                {...invalid('thu_tu_con')}
              />
              {msg('thu_tu_con')}
            </label>
            <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                name="trong_ho"
                value="1"
                checked={inLine}
                onChange={(e) => setInLine(e.target.checked)}
                className="size-5"
              />
              Người trong họ (bỏ chọn nếu là dâu / rể)
            </label>
          </div>
        </fieldset>

        {!(isNew && relation === 'child') && parentFields('Cha mẹ')}

        <fieldset className="adm-group">
          <legend>Tình trạng</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {LIVING.map(([v, text]) => (
              <label key={v} className="flex min-h-11 items-center gap-2">
                <input
                  type="radio"
                  name="con_song"
                  value={v}
                  defaultChecked={(f.con_song ?? 'chua-ro') === v}
                  className="size-5"
                  {...invalid('con_song')}
                />
                {text}
              </label>
            ))}
          </div>
          {msg('con_song')}
        </fieldset>

        <div>
          <DualDateField
            label="Ngày sinh"
            solarName="ngay_sinh"
            lunarName="ngay_sinh_am"
            solarValue={detail?.ngaySinh ?? ''}
            lunarValue={detail?.ngaySinhAm ?? ''}
          />
          {msg('ngay_sinh')}
        </div>
        <div>
          <DualDateField
            label="Ngày mất"
            solarName="ngay_mat"
            lunarName="ngay_mat_am"
            solarValue={detail?.ngayMat ?? ''}
            lunarValue={detail?.ngayMatAm ?? ''}
          />
          {msg('ngay_mat')}
        </div>
        <fieldset className="adm-group">
          <legend>Ngày giỗ (âm lịch)</legend>
          <div className="flex flex-wrap items-end gap-3">
            <label className="adm-label">
              Ngày
              <input
                name="gio_ngay"
                inputMode="numeric"
                className="adm-input w-24"
                defaultValue={f.gio_ngay ?? ''}
                {...invalid('gio')}
              />
            </label>
            <label className="adm-label">
              Tháng
              <input
                name="gio_thang"
                inputMode="numeric"
                className="adm-input w-24"
                defaultValue={f.gio_thang ?? ''}
                {...invalid('gio')}
              />
            </label>
            <span className="adm-hint pb-3">Để trống: tự lấy theo ngày mất âm lịch.</span>
          </div>
          {msg('gio')}
        </fieldset>

        <fieldset className="adm-group">
          <legend>Thông tin khác</legend>
          <div className="flex flex-col gap-3">
            <TextField
              name="noi_an_tang"
              label="Nơi an táng"
              value={f.noi_an_tang}
              invalid={invalid}
              message={msg('noi_an_tang')}
            />
            <label className="adm-label">
              Tiểu sử (hiện ở trang công khai)
              <textarea
                name="tieu_su"
                rows={4}
                className="adm-input"
                defaultValue={f.tieu_su ?? ''}
                {...invalid('tieu_su')}
              />
              {msg('tieu_su')}
            </label>
            <label className="adm-label">
              Ghi chú nội bộ (chỉ ban quản trị thấy)
              <textarea
                name="ghi_chu_noi_bo"
                rows={3}
                className="adm-input"
                defaultValue={f.ghi_chu_noi_bo ?? ''}
                {...invalid('ghi_chu_noi_bo')}
              />
              {msg('ghi_chu_noi_bo')}
            </label>
            <TextField
              name="dien_thoai"
              label="Điện thoại"
              value={f.dien_thoai}
              invalid={invalid}
              message={msg('dien_thoai')}
            />
            <TextField
              name="dia_chi"
              label="Địa chỉ"
              value={f.dia_chi}
              invalid={invalid}
              message={msg('dia_chi')}
            />
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="hien_lien_lac"
                value="1"
                defaultChecked={f.hien_lien_lac === '1'}
                className="size-5"
              />
              Cho hiện điện thoại, địa chỉ ở trang công khai
            </label>
          </div>
        </fieldset>

        <div className="sticky bottom-0 -mx-1 flex flex-wrap gap-2 border-t border-gold/40 bg-paper px-1 py-3">
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Đang lưu…' : isNew ? 'Thêm thành viên' : 'Lưu thay đổi'}
          </button>
          <button type="button" className="btn-outline" onClick={onClose}>
            Huỷ
          </button>
        </div>
      </form>

      {!isNew && detail && (
        <Spouses
          key={loaded}
          detail={detail}
          onChanged={(msg) => {
            setNotice(msg);
            reload();
            onTreeChanged();
          }}
          onError={(m) => setErrors({ '': [m] })}
        />
      )}

      {!isNew && detail && (
        <DeletePerson detail={detail} onDeleted={() => onDeleted(detail.id, detail.fullName)} />
      )}
    </div>
  );
}

function PanelHeading({
  headingId,
  title,
  onClose,
}: {
  headingId: string;
  title: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <h2 id={headingId} tabIndex={-1} className="flex-1 text-2xl font-bold outline-none">
        {title}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng khung sửa"
        className="flex size-11 shrink-0 items-center justify-center rounded-[2px] text-2xl text-wood hover:bg-paper-dark"
      >
        ×
      </button>
    </div>
  );
}

function TextField({
  name,
  label,
  value,
  invalid,
  message,
}: {
  name: string;
  label: string;
  value: string | undefined;
  invalid: (field: string) => object;
  message: ReactNode;
}) {
  return (
    <label className="adm-label">
      {label}
      <input name={name} className="adm-input" defaultValue={value ?? ''} {...invalid(name)} />
      {message}
    </label>
  );
}

/** Vợ/chồng: thứ tự, bỏ quan hệ (hỏi lại ngay trong trang), thêm người có sẵn. */
function Spouses({
  detail,
  onChanged,
  onError,
}: {
  detail: Detail;
  onChanged: (message: string) => void;
  onError: (message: string) => void;
}) {
  const uid = useId();
  const [orders, setOrders] = useState(() =>
    Object.fromEntries(detail.marriages.map((m) => [m.id, String(m.order)])),
  );
  const [confirming, setConfirming] = useState<string | null>(null);
  const [newSpouse, setNewSpouse] = useState<string | null>(null);
  const [newOrder, setNewOrder] = useState(String(detail.marriages.length + 1));
  const [pickerKey, setPickerKey] = useState(0);

  const post = async (url: string, fields: Record<string, string>, ok: string) => {
    const data = new FormData();
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    const r = await postForm(url, data);
    if (r.ok) onChanged(ok);
    else onError(r.message ?? 'Chưa lưu được.');
  };

  return (
    <section className="adm-group" aria-labelledby={`${uid}-h`}>
      <h3 id={`${uid}-h`} className="text-lg font-semibold">
        Vợ / chồng
      </h3>
      {detail.marriages.length === 0 ? (
        <p className="adm-hint">Chưa ghi vợ/chồng nào.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {detail.marriages.map((m) => (
            <li key={m.id} className="flex flex-wrap items-end gap-2 border-b border-gold/30 pb-3">
              <span className="min-w-0 flex-1 basis-48 font-semibold">{m.spouseLabel}</span>
              <label className="adm-label">
                Thứ tự
                <input
                  inputMode="numeric"
                  className="adm-input w-20"
                  value={orders[m.id] ?? ''}
                  onChange={(e) => setOrders({ ...orders, [m.id]: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="btn-small btn-outline"
                onClick={() =>
                  void post(
                    '/api/quan-tri/hon-nhan/thu-tu',
                    { id: m.id, thu_tu: orders[m.id] ?? '' },
                    'Đã đổi thứ tự vợ/chồng.',
                  )
                }
              >
                Lưu thứ tự
              </button>
              {confirming === m.id ? (
                <span
                  className="flex flex-wrap items-center gap-2"
                  role="group"
                  aria-label="Xác nhận bỏ quan hệ"
                >
                  <span>Bỏ quan hệ vợ chồng với người này?</span>
                  <button
                    type="button"
                    className="btn-danger btn-small"
                    onClick={() =>
                      void post(
                        '/api/quan-tri/hon-nhan/xoa',
                        { id: m.id, person_id: detail.id },
                        'Đã bỏ quan hệ vợ/chồng.',
                      )
                    }
                  >
                    Bỏ
                  </button>
                  <button
                    type="button"
                    className="btn-small btn-outline"
                    onClick={() => setConfirming(null)}
                  >
                    Không
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-small btn-outline"
                  onClick={() => setConfirming(m.id)}
                >
                  Bỏ quan hệ
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-col gap-2">
        <PersonPicker
          key={pickerKey}
          name="vo_chong_moi"
          label="Thêm vợ/chồng là người đã có trong phả hệ"
          excludeId={detail.id}
          onSelect={setNewSpouse}
        />
        <div className="flex flex-wrap items-end gap-2">
          <label className="adm-label">
            Thứ tự
            <input
              inputMode="numeric"
              className="adm-input w-20"
              value={newOrder}
              onChange={(e) => setNewOrder(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn-outline"
            disabled={!newSpouse}
            onClick={async () => {
              await post(
                '/api/quan-tri/hon-nhan/them',
                { person_id: detail.id, spouse_id: newSpouse ?? '', thu_tu: newOrder },
                'Đã thêm vợ/chồng.',
              );
              setNewSpouse(null);
              setPickerKey((k) => k + 1);
            }}
          >
            Ghi là vợ/chồng
          </button>
        </div>
        <p className="adm-hint">Người chưa có trong phả hệ: bấm "+ Thêm vợ/chồng" ở trên.</p>
      </div>
    </section>
  );
}

/** Xoá thành viên: hộp xác nhận trong trang nêu rõ hậu quả. */
function DeletePerson({ detail, onDeleted }: { detail: Detail; onDeleted: () => void }) {
  const uid = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const consequences = [
    detail.childrenCount > 0 &&
      `${detail.childrenCount} người con sẽ mất liên kết cha/mẹ với ${detail.fullName} (vẫn còn trong phả hệ, hiện thành nhánh riêng).`,
    detail.marriages.length > 0 &&
      `${detail.marriages.length} quan hệ vợ/chồng bị xoá (người vợ/chồng vẫn còn).`,
    detail.photoUrl && 'Ảnh chân dung bị xoá.',
    'Không hoàn tác được. Muốn khôi phục phải nhập lại từ bản sao lưu (Nhập / sao lưu nâng cao).',
  ].filter((x): x is string => Boolean(x));

  return (
    <div className="border-t border-gold/40 pt-4">
      <button
        ref={openerRef}
        type="button"
        className="btn-danger"
        aria-haspopup="dialog"
        onClick={() => {
          setError('');
          dialogRef.current?.showModal();
          // Con trỏ vào "Huỷ" (không phải "Xoá hẳn") để lỡ bấm Enter cũng không xoá nhầm
          cancelRef.current?.focus();
        }}
      >
        Xoá thành viên
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${uid}-t`}
        className="m-auto max-w-lg border-t-4 border-son bg-card p-6 backdrop:bg-ink/50"
        onClose={() => openerRef.current?.focus()}
      >
        <h3 id={`${uid}-t`} className="text-xl font-bold">
          Xoá {detail.fullName}?
        </h3>
        <ul className="mt-3 list-disc pl-5">
          {consequences.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="adm-msg adm-msg-error mt-3">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn bg-red-800 text-white"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const data = new FormData();
              data.set('id', detail.id);
              const r = await postForm('/api/quan-tri/thanh-vien/xoa', data);
              setBusy(false);
              if (!r.ok) return setError(r.message ?? 'Chưa xoá được.');
              dialogRef.current?.close();
              onDeleted();
            }}
          >
            Xoá hẳn
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="btn-outline"
            onClick={() => dialogRef.current?.close()}
          >
            Huỷ
          </button>
        </div>
      </dialog>
    </div>
  );
}
