/** Bỏ dấu tiếng Việt, đổi đ→d, chữ thường, gộp khoảng trắng. Dùng cho tìm kiếm và so khớp giá trị. */
export function foldVietnamese(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
