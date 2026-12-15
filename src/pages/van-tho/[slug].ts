// /van-tho/<slug> → /bai-viet/<slug> (301). Migration 0003 chuyển bài văn thơ sang posts, giữ slug;
// trùng slug thì đã thêm "-van-tho". Không tìm thấy bài → về tab Văn thơ.
import { and, eq, inArray } from 'drizzle-orm';

import type { APIRoute } from 'astro';

import { getDb } from '~/db/client';
import { posts } from '~/db/schema';
import { categoryHref } from '~/lib/labels';
import { permanentRedirect } from '~/lib/legacy-redirects';

export const GET: APIRoute = async ({ params }) => {
  const slug = (params.slug ?? '').toLowerCase();
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return permanentRedirect(categoryHref('van-tho'));
  const rows = await getDb()
    .select({ slug: posts.slug })
    .from(posts)
    .where(
      and(
        inArray(posts.slug, [slug, `${slug}-van-tho`]),
        eq(posts.category, 'van-tho'),
        eq(posts.status, 'published'),
      ),
    );
  const hit = rows.find((r) => r.slug === slug) ?? rows[0];
  return permanentRedirect(hit ? `/bai-viet/${hit.slug}` : categoryHref('van-tho'));
};
