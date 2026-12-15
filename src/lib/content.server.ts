// Đọc nội dung công khai: album/ảnh, bài viết (cả văn thơ), công đức, sự kiện, ngày giỗ.
// Chỉ lấy bản đã xuất bản; chỉ chọn cột cần hiển thị (không bao giờ select persons.*).
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';

import { getDb } from '~/db/client';
import {
  type AlbumOccasion,
  albums,
  donationBatches,
  donations,
  events,
  persons,
  photos,
  type PostCategory,
  posts,
} from '~/db/schema';

import type { EventSource, MemorialSource } from './calendar';
import { cached } from './edge-cache.server';

// ---------------- Lịch giỗ & sự kiện ----------------

export async function loadCalendarSources(): Promise<{
  memorials: MemorialSource[];
  events: EventSource[];
}> {
  const db = getDb();
  const [memorialRows, eventRows] = await Promise.all([
    db
      .select({
        personId: persons.id,
        name: persons.fullName,
        generation: persons.generation,
        month: persons.memorialLunarMonth,
        day: persons.memorialLunarDay,
      })
      .from(persons)
      .where(
        and(
          isNotNull(persons.memorialLunarMonth),
          isNotNull(persons.memorialLunarDay),
          // Người còn sống không có ngày giỗ (dữ liệu sai thì cũng không hiện)
          or(sql`${persons.isLiving} IS NULL`, ne(persons.isLiving, true)),
        ),
      ),
    db
      .select({
        id: events.id,
        title: events.title,
        description: events.description,
        calendar: events.calendar,
        month: events.month,
        day: events.day,
        year: events.year,
        location: events.location,
      })
      .from(events)
      .where(eq(events.status, 'published')),
  ]);
  return {
    memorials: memorialRows.filter(
      (m): m is MemorialSource =>
        m.month !== null &&
        m.day !== null &&
        m.month >= 1 &&
        m.month <= 12 &&
        m.day >= 1 &&
        m.day <= 30,
    ),
    events: eventRows,
  };
}

// ---------------- Album & ảnh ----------------

export interface AlbumListItem {
  slug: string;
  title: string;
  year: number;
  occasion: AlbumOccasion;
  dateSolar: string | null;
  dateLunar: string | null;
  location: string | null;
  photoCount: number;
  cover: { key: string; width: number | null; height: number | null } | null;
}

export async function loadAlbumList(): Promise<AlbumListItem[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: albums.id,
      slug: albums.slug,
      title: albums.title,
      year: albums.year,
      occasion: albums.occasion,
      dateSolar: albums.dateSolar,
      dateLunar: albums.dateLunar,
      location: albums.location,
      coverPhotoId: albums.coverPhotoId,
    })
    .from(albums)
    .orderBy(desc(albums.year), desc(albums.dateSolar), asc(albums.title));
  const counts = await db
    .select({ albumId: photos.albumId, n: count() })
    .from(photos)
    .groupBy(photos.albumId);
  const countByAlbum = new Map(counts.map((c) => [c.albumId, c.n]));
  const coverIds = rows.map((r) => r.coverPhotoId).filter((x): x is string => !!x);
  const covers = coverIds.length
    ? await db
        .select({
          id: photos.id,
          key: photos.thumbR2Key,
          full: photos.r2Key,
          width: photos.width,
          height: photos.height,
        })
        .from(photos)
        .where(inArray(photos.id, coverIds))
    : [];
  const coverById = new Map(covers.map((c) => [c.id, c]));
  return rows.map(({ id, coverPhotoId, ...r }) => {
    const c = coverPhotoId ? coverById.get(coverPhotoId) : undefined;
    return {
      ...r,
      photoCount: countByAlbum.get(id) ?? 0,
      cover: c ? { key: c.key ?? c.full, width: c.width, height: c.height } : null,
    };
  });
}

export async function loadAlbum(slug: string) {
  const db = getDb();
  const [album] = await db.select().from(albums).where(eq(albums.slug, slug)).limit(1);
  if (!album) return null;
  const photoRows = await db
    .select({
      id: photos.id,
      key: photos.r2Key,
      thumbKey: photos.thumbR2Key,
      width: photos.width,
      height: photos.height,
      caption: photos.caption,
    })
    .from(photos)
    .where(eq(photos.albumId, album.id))
    .orderBy(asc(photos.sortOrder));
  return { album, photos: photoRows };
}

// ---------------- Bài viết ----------------

export const POSTS_PER_PAGE = 10;

const postListColumns = {
  slug: posts.slug,
  title: posts.title,
  category: posts.category,
  excerpt: posts.excerpt,
  coverKey: posts.coverKey,
  isFeatured: posts.isFeatured,
  publishedAt: posts.publishedAt,
};

const published = and(eq(posts.status, 'published'), isNotNull(posts.publishedAt));

export async function loadPostPage(category: PostCategory, page: number) {
  const db = getDb();
  const where = and(published, eq(posts.category, category));
  const [[total], items, featured] = await Promise.all([
    db.select({ n: count() }).from(posts).where(where),
    db
      .select(postListColumns)
      .from(posts)
      .where(where)
      .orderBy(desc(posts.publishedAt))
      .limit(POSTS_PER_PAGE)
      .offset((page - 1) * POSTS_PER_PAGE),
    db
      .select(postListColumns)
      .from(posts)
      .where(and(where, eq(posts.isFeatured, true)))
      .orderBy(desc(posts.publishedAt))
      .limit(1),
  ]);
  return {
    items,
    featured: featured[0] ?? null,
    total: total?.n ?? 0,
    pages: Math.max(1, Math.ceil((total?.n ?? 0) / POSTS_PER_PAGE)),
  };
}

export async function loadPost(slug: string) {
  const [row] = await getDb()
    .select({ ...postListColumns, body: posts.body })
    .from(posts)
    .where(and(eq(posts.slug, slug), published))
    .limit(1);
  return row ?? null;
}

// ---------------- Công đức (nhập từ Excel) ----------------

export interface DonationBatchView {
  id: string;
  title: string;
  totalAmount: number;
  rowCount: number;
  createdAt: Date;
  rows: {
    stt: string | null;
    fullName: string;
    branch: string | null;
    amount: number | null;
    inKind: string | null;
    note: string | null;
  }[];
}

/** Mọi đợt công đức, mới nhất trước, kèm các dòng (theo thứ tự trong file Excel). */
export async function loadDonationBatches(): Promise<DonationBatchView[]> {
  const db = getDb();
  const batches = await db
    .select({
      id: donationBatches.id,
      title: donationBatches.title,
      totalAmount: donationBatches.totalAmount,
      rowCount: donationBatches.rowCount,
      createdAt: donationBatches.createdAt,
    })
    .from(donationBatches)
    .orderBy(desc(donationBatches.createdAt));
  if (batches.length === 0) return [];
  const rows = await db
    .select({
      batchId: donations.batchId,
      stt: donations.stt,
      fullName: donations.fullName,
      branch: donations.branch,
      amount: donations.amount,
      inKind: donations.inKind,
      note: donations.note,
    })
    .from(donations)
    .orderBy(asc(donations.batchId), asc(donations.position));
  const byBatch = new Map<string, DonationBatchView['rows']>();
  for (const { batchId, ...r } of rows) {
    if (!byBatch.has(batchId)) byBatch.set(batchId, []);
    byBatch.get(batchId)!.push(r);
  }
  return batches.map((b) => ({ ...b, rows: byBatch.get(b.id) ?? [] }));
}

// ---------------- Trang chủ (cache 5 phút) ----------------

export const HOME_CACHE_KEY = 'home-v2';
export const HOME_CACHE_SECONDS = 300;

export interface HomePostCard {
  slug: string;
  title: string;
  excerpt: string | null;
  coverKey: string | null;
  publishedAt: number | null;
}

export interface HomeData {
  /** Góp ý mục 6: trang chủ chỉ còn 2 ô số liệu */
  stats: { generations: number; members: number };
  intro: { slug: string; title: string; excerpt: string | null } | null;
  /** Văn thơ nổi bật (bài viết chuyên mục van-tho) */
  poems: HomePostCard[];
  latestAlbum: AlbumListItem | null;
  news: HomePostCard[];
  calendar: { memorials: MemorialSource[]; events: EventSource[] };
}

const cardColumns = {
  slug: posts.slug,
  title: posts.title,
  excerpt: posts.excerpt,
  coverKey: posts.coverKey,
  publishedAt: posts.publishedAt,
};

const toCard = (n: {
  slug: string;
  title: string;
  excerpt: string | null;
  coverKey: string | null;
  publishedAt: Date | null;
}): HomePostCard => ({ ...n, publishedAt: n.publishedAt?.getTime() ?? null });

async function queryHomeData(): Promise<HomeData> {
  const db = getDb();
  const [[personStats], intro, poemRows, albumList, news, calendar] = await Promise.all([
    db.select({ members: count(), generations: countDistinct(persons.generation) }).from(persons),
    db
      .select({ slug: posts.slug, title: posts.title, excerpt: posts.excerpt })
      .from(posts)
      .where(and(published, eq(posts.category, 'pha-ky')))
      .orderBy(desc(posts.isFeatured), desc(posts.publishedAt))
      .limit(1),
    db
      .select({ ...cardColumns, isFeatured: posts.isFeatured })
      .from(posts)
      .where(and(published, eq(posts.category, 'van-tho')))
      .orderBy(desc(posts.isFeatured), desc(posts.publishedAt))
      .limit(3),
    loadAlbumList(),
    db
      .select(cardColumns)
      .from(posts)
      .where(and(published, eq(posts.category, 'tin-tuc')))
      .orderBy(desc(posts.publishedAt))
      .limit(3),
    loadCalendarSources(),
  ]);
  return {
    stats: {
      generations: personStats?.generations ?? 0,
      members: personStats?.members ?? 0,
    },
    intro: intro[0] ?? null,
    // Ưu tiên bài nổi bật; nếu không có bài nổi bật nào thì lấy 1 bài mới nhất
    poems: (poemRows.some((p) => p.isFeatured)
      ? poemRows.filter((p) => p.isFeatured)
      : poemRows.slice(0, 1)
    ).map(({ isFeatured: _f, ...p }) => toCard(p)),
    latestAlbum: albumList[0] ?? null,
    news: news.map(toCard),
    calendar,
  };
}

/** Dữ liệu trang chủ, cache 5 phút (một lượt xem không truy vấn D1 nếu cache còn hạn). */
export function loadHomeData(): Promise<HomeData> {
  return cached(HOME_CACHE_KEY, HOME_CACHE_SECONDS, queryHomeData);
}
