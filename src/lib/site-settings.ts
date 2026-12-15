// Cài đặt chung của site (bảng site_settings, dạng key/value).
// Module thuần — không phụ thuộc môi trường, dùng được trong Worker, script seed và test.

export const SITE_SETTING_KEYS = {
  clanName: 'clan_name',
  motto: 'motto',
  /** Tên dòng họ bằng chữ Hán (đầu trang, chân trang) do dòng họ xác nhận; trống = ẩn */
  clanHanName: 'clan_han_name',
  /** Dòng chữ Hán trong khung trên banner trang chủ; trống = ẩn khung */
  bannerHanText: 'banner_han_text',
  coupletFirstHan: 'couplet_first_han',
  coupletFirstViet: 'couplet_first_viet',
  coupletSecondHan: 'couplet_second_han',
  coupletSecondViet: 'couplet_second_viet',
  intro: 'intro',
  templeAddress: 'temple_address',
  mapLat: 'map_lat',
  mapLng: 'map_lng',
  contactName: 'contact_name',
  contactPhone: 'contact_phone',
  zaloPhone: 'zalo_phone',
  bannerKey: 'banner_key',
  /** Bản nhỏ (~1000px) của banner cho điện thoại; trống = chỉ có bản lớn */
  bannerSmallKey: 'banner_small_key',
  /** Ảnh chia sẻ 1200×630 JPEG sinh từ banner (og:image trang chủ); trống = ảnh OG tĩnh */
  bannerOgKey: 'banner_og_key',
} as const;

export type SiteSettingField = keyof typeof SITE_SETTING_KEYS;
export type SiteSettings = Record<SiteSettingField, string>;

/**
 * Tên hiển thị của dòng họ: "Dòng họ " + họ (clanName chỉ lưu phần họ, vd. "Nguyễn Đình").
 * Người quản trị lỡ gõ cả "Dòng họ …", "Họ …" hay "Gia phả (dòng) họ …" thì bỏ phần đầu đó
 * để không lặp chữ. Header viết hoa bằng CSS (`uppercase`, trang có lang="vi").
 */
export function clanTitle(clanName: string): string {
  const surname = clanName
    .normalize('NFC')
    .trim()
    .replace(/^(gia phả\s+)?(dòng\s+)?họ(\s+|$)/iu, '')
    .trim();
  return surname ? `Dòng họ ${surname}` : 'Dòng họ';
}

/** Giá trị dùng khi DB trống (chưa seed / chưa cấu hình). */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  clanName: 'Nguyễn Đình',
  motto: 'Nhân sinh do tổ – Uống nước nhớ nguồn',
  clanHanName: '',
  bannerHanText: '',
  coupletFirstHan: '木出千枝由有本',
  coupletFirstViet: 'Mộc xuất thiên chi do hữu bản',
  coupletSecondHan: '水流萬派溯從源',
  coupletSecondViet: 'Thủy lưu vạn phái tố tòng nguyên',
  intro: '',
  templeAddress: '',
  mapLat: '',
  mapLng: '',
  contactName: '',
  contactPhone: '',
  zaloPhone: '',
  bannerKey: '',
  bannerSmallKey: '',
  bannerOgKey: '',
};

/** Nhãn tiếng Việt cho trang quản trị. */
export const SITE_SETTING_LABELS: Record<SiteSettingField, string> = {
  clanName: 'Họ của dòng họ (vd. Nguyễn Đình — đầu trang hiện "DÒNG HỌ NGUYỄN ĐÌNH")',
  motto: 'Câu khẩu hiệu',
  clanHanName: 'Tên dòng họ bằng chữ Hán (đầu và chân trang; để trống thì ẩn)',
  bannerHanText: 'Dòng chữ Hán trên banner trang chủ (để trống thì ẩn)',
  coupletFirstHan: 'Câu đối – vế trên (chữ Hán)',
  coupletFirstViet: 'Câu đối – vế trên (phiên âm)',
  coupletSecondHan: 'Câu đối – vế dưới (chữ Hán)',
  coupletSecondViet: 'Câu đối – vế dưới (phiên âm)',
  intro: 'Giới thiệu ngắn',
  templeAddress: 'Địa chỉ nhà thờ họ',
  mapLat: 'Vĩ độ (bản đồ)',
  mapLng: 'Kinh độ (bản đồ)',
  contactName: 'Người liên hệ (Ban tộc biểu)',
  contactPhone: 'Số điện thoại Ban tộc biểu',
  zaloPhone: 'Số Zalo Ban tộc biểu',
  bannerKey: 'Ảnh banner (R2 key)',
  bannerSmallKey: 'Ảnh banner bản nhỏ (R2 key)',
  bannerOgKey: 'Ảnh chia sẻ trang chủ (R2 key)',
};

const FIELD_BY_KEY = new Map<string, SiteSettingField>(
  Object.entries(SITE_SETTING_KEYS).map(([field, key]) => [key, field as SiteSettingField]),
);

/** Gộp các dòng từ DB vào giá trị mặc định; bỏ qua key lạ và giá trị rỗng. */
export function parseSiteSettings(
  rows: ReadonlyArray<{ key: string; value: string }>,
): SiteSettings {
  const result: SiteSettings = { ...DEFAULT_SITE_SETTINGS };
  for (const { key, value } of rows) {
    const field = FIELD_BY_KEY.get(key);
    if (field && value.trim() !== '') result[field] = value.trim();
  }
  return result;
}

/** Chuyển SiteSettings (một phần) thành các dòng để ghi DB. */
export function toSiteSettingRows(
  settings: Partial<SiteSettings>,
): { key: string; value: string }[] {
  return (Object.entries(settings) as [SiteSettingField, string | undefined][])
    .filter((entry): entry is [SiteSettingField, string] => entry[1] !== undefined)
    .map(([field, value]) => ({ key: SITE_SETTING_KEYS[field], value }));
}

/**
 * Tách khẩu hiệu thành các vế theo dấu gạch (– — -) có khoảng trắng hai bên, giữ dấu ở cuối vế
 * trước: "A – B" → ["A –", "B"]. Mỗi vế hiển thị như một khối để chỉ ngắt dòng sau dấu gạch.
 */
export function mottoParts(motto: string): string[] {
  return motto
    .split(/(?<=\s[–—-])\s+/u)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Chỉ giữ chữ số, dùng cho link `tel:` và `https://zalo.me/<số>`. */
export function phoneDigits(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}
