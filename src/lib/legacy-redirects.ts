// Chuyển hướng 301 cho đường dẫn cũ (góp ý mục 4): Phả ký, Văn thơ nay là tab của /tin-tuc.
// Giữ tham số phân trang `trang` để link "trang 2" cũ vẫn đúng chỗ.
import type { PostCategory } from '~/db/schema';

import { categoryHref } from './labels';

export function legacyListRedirect(url: URL, category: PostCategory): Response {
  const target = new URL(categoryHref(category), url);
  const page = url.searchParams.get('trang');
  if (page && /^\d{1,4}$/.test(page)) target.searchParams.set('trang', page);
  return permanentRedirect(target.pathname + target.search);
}

export const permanentRedirect = (location: string) =>
  new Response(null, { status: 301, headers: { Location: location } });
