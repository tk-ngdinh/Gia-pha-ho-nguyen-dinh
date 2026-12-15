// Quy tắc hiển thị công khai của thành viên (SPEC mục 4, 5.2, 5.3).
// Lọc ở server: trang công khai chỉ nhận đối tượng PublicPerson, không bao giờ có
// internal_note, điện thoại/địa chỉ hay ngày sinh đầy đủ khi không được phép.
import type { persons } from '~/db/schema';

type Person = typeof persons.$inferSelect;

export type LivingStatus = 'living' | 'deceased' | 'unknown';

export function livingStatus(isLiving: boolean | null): LivingStatus {
  return isLiving === true ? 'living' : isLiving === false ? 'deceased' : 'unknown';
}

export const LIVING_STATUS_LABELS: Record<LivingStatus, string> = {
  living: 'Còn sống',
  deceased: 'Đã mất',
  unknown: 'Chưa rõ',
};

/** Ảnh đen trắng chỉ cho người ĐÃ MẤT; "chưa rõ" giữ màu (SPEC M2). */
export function shouldGrayscale(isLiving: boolean | null): boolean {
  return isLiving === false;
}

/** Người chưa rõ còn sống hay không dùng ảnh mặc định thay vì ảnh riêng. */
export function shouldUseDefaultAvatar(p: Pick<Person, 'photoKey' | 'isLiving'>): boolean {
  return !p.photoKey || p.isLiving === null;
}

/**
 * Hồ sơ được vào sitemap và cho máy tìm kiếm lập chỉ mục? Chỉ người ĐÃ MẤT. Người còn sống và
 * người "chưa rõ" (có thể còn sống) đều `noindex`, không vào sitemap — trang vẫn mở bằng đường dẫn.
 * Xem docs/DECISIONS.md, mục "Phát hành".
 */
export function isIndexablePerson(isLiving: boolean | null): boolean {
  return isLiving === false;
}

/** Ngày sinh công khai: người còn sống chỉ hiện năm, trừ khi show_contact = true. */
export function publicBirthDate(p: Pick<Person, 'birthDateSolar' | 'isLiving' | 'showContact'>) {
  if (!p.birthDateSolar) return null;
  if (p.isLiving === true && !p.showContact) return p.birthDateSolar.slice(0, 4);
  return p.birthDateSolar;
}

export type PublicPerson = Omit<
  Person,
  'internalNote' | 'phone' | 'address' | 'birthDateLunar' | 'birthLunarLeap'
> & {
  phone: string | null;
  address: string | null;
  birthDateLunar: string | null;
  birthLunarLeap: boolean;
};

/** Bản sao an toàn để gửi ra trang công khai. */
export function toPublicPerson(p: Person): PublicPerson {
  const { internalNote: _internalNote, ...rest } = p;
  const revealFull = p.isLiving !== true || p.showContact;
  return {
    ...rest,
    birthDateSolar: publicBirthDate(p),
    birthDateLunar: revealFull ? p.birthDateLunar : null,
    birthLunarLeap: revealFull ? p.birthLunarLeap : false,
    phone: p.showContact ? p.phone : null,
    address: p.showContact ? p.address : null,
  };
}
