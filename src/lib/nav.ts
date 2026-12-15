export interface NavItem {
  href: string;
  label: string;
}

/** Menu chính — SPEC mục 5. Phả ký và Văn thơ là tab của Tin tức (góp ý mục 4); thứ tự chủ dự án chốt. */
export const MAIN_NAV: readonly NavItem[] = [
  { href: '/', label: 'Trang chủ' },
  { href: '/pha-do', label: 'Phả đồ' },
  { href: '/tin-tuc', label: 'Tin tức' },
  { href: '/su-kien', label: 'Lịch giỗ & Sự kiện' },
  { href: '/thu-vien', label: 'Thư viện ảnh' },
];

export function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
