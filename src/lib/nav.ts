export interface NavItem {
  href: string;
  label: string;
}

/** Menu chính (≤ 7 mục) — SPEC mục 5. */
export const MAIN_NAV: readonly NavItem[] = [
  { href: '/', label: 'Trang chủ' },
  { href: '/pha-do', label: 'Phả đồ' },
  { href: '/pha-ky', label: 'Phả ký' },
  { href: '/van-tho', label: 'Văn thơ' },
  { href: '/thu-vien', label: 'Thư viện ảnh' },
  { href: '/su-kien', label: 'Lịch giỗ & Sự kiện' },
  { href: '/tin-tuc', label: 'Tin tức' },
];

export function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
