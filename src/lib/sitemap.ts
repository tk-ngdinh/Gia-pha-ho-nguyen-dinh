// sitemap.xml + robots.txt (thuần, test được). Đường dẫn tuyệt đối theo origin của request.

export interface SitemapEntry {
  path: string;
  /** ms */
  lastmod?: number | null;
}

/** Trang tĩnh công khai luôn có trong sitemap */
/** Khoá cache danh sách URL của sitemap (xoá sau mỗi thao tác ghi ở trang quản trị). */
export const SITEMAP_CACHE_KEY = 'sitemap-entries-v1';

export const STATIC_PATHS = [
  '/',
  '/pha-do',
  '/thu-vien',
  '/su-kien',
  '/tin-tuc',
  // Tab chuyên mục (góp ý mục 4). Tab Công đức không đưa vào: có tên người đóng góp (noindex).
  '/tin-tuc?muc=pha-ky',
  '/tin-tuc?muc=van-tho',
] as const;

const escapeXml = (s: string) =>
  s.replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!,
  );

export function buildSitemap(origin: string, entries: SitemapEntry[]): string {
  const urls = entries.map((e) => {
    const loc = escapeXml(new URL(e.path, origin).toString());
    const lastmod = e.lastmod
      ? `<lastmod>${new Date(e.lastmod).toISOString().slice(0, 10)}</lastmod>`
      : '';
    return `<url><loc>${loc}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function buildRobots(origin: string): string {
  return [
    'User-agent: *',
    'Disallow: /quan-tri',
    'Disallow: /api/',
    '',
    `Sitemap: ${new URL('/sitemap.xml', origin).toString()}`,
    '',
  ].join('\n');
}
