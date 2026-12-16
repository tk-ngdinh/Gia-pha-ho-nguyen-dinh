// sitemap.xml: trang tĩnh + bài viết đã xuất bản (cả văn thơ; trừ Công đức), album, hồ sơ người ĐÃ MẤT.
// Hồ sơ người còn sống hoặc CHƯA RÕ không đưa vào sitemap (và trang của họ có noindex) để tên
// người có thể đang sống không bị máy tìm kiếm lập chỉ mục; trang vẫn mở được cho con cháu có
// link. Cùng quy tắc với isIndexablePerson (src/lib/person-display.ts).
import type { APIRoute } from 'astro';
import { and, eq, isNotNull, ne } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { albums, persons, posts } from '~/db/schema';
import { cached } from '~/lib/edge-cache.server';
import { buildSitemap, SITEMAP_CACHE_KEY, type SitemapEntry, STATIC_PATHS } from '~/lib/sitemap';

async function loadEntries(): Promise<SitemapEntry[]> {
  const db = getDb();
  const [postRows, albumRows, personRows] = await db.batch([
    db
      .select({ slug: posts.slug, at: posts.updatedAt })
      .from(posts)
      .where(
        and(
          eq(posts.status, 'published'),
          isNotNull(posts.publishedAt),
          // Bài Công đức có danh sách họ tên + số tiền: không lập chỉ mục (trang có noindex)
          ne(posts.category, 'cong-duc'),
        ),
      ),
    db.select({ slug: albums.slug, at: albums.updatedAt }).from(albums),
    db
      .select({ id: persons.id, at: persons.updatedAt })
      .from(persons)
      .where(eq(persons.isLiving, false)),
  ]);
  const ms = (d: Date | null) => (d ? d.getTime() : null);
  return [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...postRows.map((r) => ({ path: `/bai-viet/${r.slug}`, lastmod: ms(r.at) })),
    ...albumRows.map((r) => ({ path: `/thu-vien/${r.slug}`, lastmod: ms(r.at) })),
    ...personRows.map((r) => ({ path: `/thanh-vien/${r.id}`, lastmod: ms(r.at) })),
  ];
}

export const GET: APIRoute = async ({ url }) => {
  const entries = await cached(SITEMAP_CACHE_KEY, 3600, loadEntries);
  return new Response(buildSitemap(url.origin, entries), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
