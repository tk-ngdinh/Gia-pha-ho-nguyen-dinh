import { DEFAULT_SITE_SETTINGS, type SiteSettings } from '../../src/lib/site-settings';

/**
 * Cài đặt mẫu cho môi trường phát triển (liên hệ, địa chỉ là hư cấu).
 * Không ghi `bannerKey`: banner do `pnpm db:import-private` (local) hoặc admin (M6) đặt,
 * chạy lại seed không xoá mất.
 */
export const SEED_SITE_SETTINGS: Omit<
  SiteSettings,
  'bannerKey' | 'bannerSmallKey' | 'bannerOgKey'
> = {
  clanName: 'Nguyễn Đình',
  motto: DEFAULT_SITE_SETTINGS.motto,
  // Chữ Hán tên dòng họ / banner: để trống (chỉ dòng họ xác nhận mới điền) → giao diện ẩn
  clanHanName: '',
  bannerHanText: '',
  coupletFirstHan: DEFAULT_SITE_SETTINGS.coupletFirstHan,
  coupletFirstViet: DEFAULT_SITE_SETTINGS.coupletFirstViet,
  coupletSecondHan: DEFAULT_SITE_SETTINGS.coupletSecondHan,
  coupletSecondViet: DEFAULT_SITE_SETTINGS.coupletSecondViet,
  intro:
    'Trang gia phả lưu giữ phả đồ, văn thơ truyền đời và hình ảnh các ngày lễ của dòng họ, để con cháu muôn đời ghi nhớ công đức tổ tiên. (Dữ liệu mẫu)',
  templeAddress: 'Nhà thờ họ — thôn Mẫu, xã Ví Dụ, tỉnh Thử Nghiệm (địa chỉ mẫu)',
  mapLat: '21.0285',
  mapLng: '105.8542',
  contactName: 'Ban tộc biểu (thông tin mẫu)',
  contactPhone: '0900 000 000',
  zaloPhone: '0900000000',
};
