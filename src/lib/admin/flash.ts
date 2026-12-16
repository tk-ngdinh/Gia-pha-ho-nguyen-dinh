// Thông báo ngắn sau khi chuyển trang (?tb=…, ?loi=…). Chỉ hiện chữ trong bảng này (mã lạ bỏ qua)
// để URL không thể chèn nội dung tuỳ ý vào trang quản trị.

export const FLASH_OK = {
  'da-luu': 'Đã lưu.',
  'da-tao': 'Đã tạo.',
  'da-luu-nhap': 'Đã lưu bản nháp (chưa hiện ở trang công khai).',
  'da-dang': 'Đã đăng bài lên trang công khai.',
  'da-xoa': 'Đã xoá.',
  'da-nhap': 'Đã nhập dữ liệu.',
  'da-tai-len': 'Đã tải ảnh lên.',
  'da-khoa':
    'Đã khoá: người này không vào được trang quản trị nữa (có hiệu lực ngay). Nhớ gỡ email khỏi policy "Quan tri vien" trong Cloudflare Access.',
  'da-xoa-tai-khoan':
    'Đã xoá tài khoản. Nhớ gỡ email khỏi policy "Quan tri vien" trong Cloudflare Access (Zero Trust → Access controls → Policies).',
  'da-mo-khoa': 'Đã mở khoá tài khoản.',
  'da-doi-vai-tro': 'Đã đổi vai trò.',
} as const;

export const FLASH_ERROR = {
  'khong-du-quyen': 'Tài khoản của anh/chị không có quyền vào mục đó.',
  'khong-tim-thay': 'Không tìm thấy mục cần sửa (có thể đã bị xoá).',
} as const;

export function flashFrom(url: URL): { kind: 'ok' | 'error'; message: string } | null {
  const ok = url.searchParams.get('tb');
  if (ok && ok in FLASH_OK) return { kind: 'ok', message: FLASH_OK[ok as keyof typeof FLASH_OK] };
  const err = url.searchParams.get('loi');
  if (err && err in FLASH_ERROR) {
    return { kind: 'error', message: FLASH_ERROR[err as keyof typeof FLASH_ERROR] };
  }
  return null;
}
