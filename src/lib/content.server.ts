// Đọc nội dung công khai: văn thơ, album/ảnh, bài viết, sự kiện, ngày giỗ.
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
  events,
  persons,
  photos,
  poems,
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

// ---------------- Văn thơ ----------------

export interface PoemListItem {
  slug: string;
  title: string;
  genre: string;
  composedYear: number | null;
  isFeatured: boolean;
  authorId: string | null;
  authorName: string | null;
  authorGeneration: number | null;
  /** Vài dòng đầu (phiên âm/dịch nghĩa ưu tiên hơn chữ Hán) */
  excerpt: string;
}

const poemListColumns = {
  slug: poems.slug,
  title: poems.title,
  genre: poems.genre,
  composedYear: poems.composedYear,
  isFeatured: poems.isFeatured,
  authorId: poems.authorPersonId,
  authorText: poems.authorNameText,
  personName: persons.fullName,
  authorGeneration: persons.generation,
  originalText: poems.originalText,
  transliteration: poems.transliteration,
  translation: poems.translation,
};

type PoemListRow = {
  slug: string;
  title: string;
  genre: string;
  composedYear: number | null;
  isFeatured: boolean;
  authorId: string | null;
  authorText: string | null;
  personName: string | null;
  authorGeneration: number | null;
  originalText: string | null;
  transliteration: string | null;
  translation: string | null;
};

const HAN = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u;
export const containsHan = (s: string | null | undefined) => !!s && HAN.test(s);

function poemExcerpt(
  r: Pick<PoemListRow, 'originalText' | 'transliteration' | 'translation'>,
  lines = 2,
) {
  const text = [r.transliteration, r.originalText, r.translation].find(
    (t) => t?.trim() && !containsHan(t),
  );
  return (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, lines)
    .join('\n');
}

const toPoemItem = (r: PoemListRow): PoemListItem => ({
  slug: r.slug,
  title: r.title,
  genre: r.genre,
  composedYear: r.composedYear,
  isFeatured: r.isFeatured,
  authorId: r.personName ? r.authorId : null,
  authorName: r.personName ?? r.authorText,
  authorGeneration: r.personName ? r.authorGeneration : null,
  excerpt: poemExcerpt(r),
});

export async function loadPoemList(): Promise<PoemListItem[]> {
  const rows = await getDb()
    .select(poemListColumns)
    .from(poems)
    .leftJoin(persons, eq(poems.authorPersonId, persons.id))
    .where(eq(poems.status, 'published'))
    .orderBy(asc(poems.sortOrder), asc(poems.title));
  return rows.map(toPoemItem);
}

export async function loadPoem(slug: string) {
  const [row] = await getDb()
    .select({
      ...poemListColumns,
      context: poems.context,
    })
    .from(poems)
    .leftJoin(persons, eq(poems.authorPersonId, persons.id))
    .where(and(eq(poems.slug, slug), eq(poems.status, 'published')))
    .limit(1);
  if (!row) return null;
  return {
    ...toPoemItem(row),
    originalText: row.originalText,
    transliteration: row.transliteration,
    translation: row.translation,
    context: row.context,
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

// ---------------- Trang chủ (cache 5 phút) ----------------

export const HOME_CACHE_KEY = 'home-v1';
export const HOME_CACHE_SECONDS = 300;

export interface HomeData {
  stats: { generations: number; members: number; poems: number; albums: number; photos: number };
  intro: { slug: string; title: string; excerpt: string | null } | null;
  poems: PoemListItem[];
  latestAlbum: AlbumListItem | null;
  news: { slug: string; title: string; excerpt: string | null; publishedAt: number | null }[];
  calendar: { memorials: MemorialSource[]; events: EventSource[] };
}

async function queryHomeData(): Promise<HomeData> {
  const db = getDb();
  const [
    [personStats],
    [poemCount],
    [albumCount],
    [photoCount],
    intro,
    poemRows,
    albumList,
    news,
    calendar,
  ] = await Promise.all([
    db.select({ members: count(), generations: countDistinct(persons.generation) }).from(persons),
    db.select({ n: count() }).from(poems).where(eq(poems.status, 'published')),
    db.select({ n: count() }).from(albums),
    db.select({ n: count() }).from(photos),
    db
      .select({ slug: posts.slug, title: posts.title, excerpt: posts.excerpt })
      .from(posts)
      .where(and(published, eq(posts.category, 'pha-ky')))
      .orderBy(desc(posts.isFeatured), desc(posts.publishedAt))
      .limit(1),
    db
      .select(poemListColumns)
      .from(poems)
      .leftJoin(persons, eq(poems.authorPersonId, persons.id))
      .where(eq(poems.status, 'published'))
      .orderBy(desc(poems.isFeatured), asc(poems.sortOrder))
      .limit(3),
    loadAlbumList(),
    db
      .select({
        slug: posts.slug,
        title: posts.title,
        excerpt: posts.excerpt,
        publishedAt: posts.publishedAt,
      })
      .from(posts)
      .where(and(published, eq(posts.category, 'tin-tuc')))
      .orderBy(desc(posts.publishedAt))
      .limit(3),
    loadCalendarSources(),
  ]);
  const featuredPoems = poemRows.map(toPoemItem);
  return {
    stats: {
      generations: personStats?.generations ?? 0,
      members: personStats?.members ?? 0,
      poems: poemCount?.n ?? 0,
      albums: albumCount?.n ?? 0,
      photos: photoCount?.n ?? 0,
    },
    intro: intro[0] ?? null,
    // Ưu tiên bài nổi bật; nếu không có bài nổi bật nào thì lấy 1 bài đầu
    poems: featuredPoems.some((p) => p.isFeatured)
      ? featuredPoems.filter((p) => p.isFeatured)
      : featuredPoems.slice(0, 1),
    latestAlbum: albumList[0] ?? null,
    news: news.map((n) => ({ ...n, publishedAt: n.publishedAt?.getTime() ?? null })),
    calendar,
  };
}

/** Dữ liệu trang chủ, cache 5 phút (một lượt xem không truy vấn D1 nếu cache còn hạn). */
export function loadHomeData(): Promise<HomeData> {
  return cached(HOME_CACHE_KEY, HOME_CACHE_SECONDS, queryHomeData);
}
