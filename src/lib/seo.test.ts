import { describe, expect, it } from 'vitest';

import { absoluteUrl, ogImageFor, ogKindFor, resolveOgImage, truncateDescription } from './seo';
import { buildRobots, buildSitemap } from './sitemap';

const ORIGIN = 'https://gia-pha.vi-du.workers.dev';

describe('SEO', () => {
  it('ảnh OG tĩnh theo loại trang', () => {
    expect(ogKindFor('/')).toBe('trang-chu');
    expect(ogKindFor('/pha-do')).toBe('pha-do');
    expect(ogKindFor('/thanh-vien/abc')).toBe('pha-do');
    expect(ogKindFor('/thu-vien')).toBe('thu-vien');
    expect(ogKindFor('/su-kien')).toBe('su-kien');
    expect(ogKindFor('/bai-viet/x')).toBe('tin-tuc');
    expect(ogKindFor('/tin-tuc')).toBe('tin-tuc');
    expect(ogKindFor('/khong-co')).toBe('trang-chu');
    expect(ogKindFor('/pha-do-gia')).toBe('trang-chu');
    expect(ogImageFor('/tin-tuc')).toBe('/og/tin-tuc.png');
  });

  it('og:image: ảnh riêng của trang > ảnh chia sẻ từ banner (chỉ trang chủ) > ảnh tĩnh', () => {
    const key = 'site/og-0123456789abcdef.jpg';
    expect(resolveOgImage({ origin: ORIGIN, pathname: '/', homeShareKey: key })).toEqual({
      url: `${ORIGIN}/media/site/og-0123456789abcdef.jpg`,
      width: 1200,
      height: 630,
    });
    // Chưa có banner → ảnh tĩnh như cũ
    expect(resolveOgImage({ origin: ORIGIN, pathname: '/', homeShareKey: '' })).toEqual({
      url: `${ORIGIN}/og/trang-chu.png`,
      width: 1200,
      height: 630,
    });
    // Trang khác không dùng ảnh banner
    expect(resolveOgImage({ origin: ORIGIN, pathname: '/pha-do', homeShareKey: key }).url).toBe(
      `${ORIGIN}/og/pha-do.png`,
    );
    expect(resolveOgImage({ origin: ORIGIN, pathname: '/khong-co', homeShareKey: key }).url).toBe(
      `${ORIGIN}/og/trang-chu.png`,
    );
    // Ảnh riêng (bìa album): tuyệt đối, không khai báo kích thước
    expect(
      resolveOgImage({ origin: ORIGIN, pathname: '/thu-vien/x', image: '/media/albums/a.webp' }),
    ).toEqual({ url: `${ORIGIN}/media/albums/a.webp`, width: null, height: null });
  });

  it('URL tuyệt đối theo origin của request', () => {
    expect(absoluteUrl(ORIGIN, '/og/pha-do.png')).toBe(`${ORIGIN}/og/pha-do.png`);
    expect(absoluteUrl(ORIGIN, '/media/albums/a%20b.webp')).toBe(
      `${ORIGIN}/media/albums/a%20b.webp`,
    );
    expect(absoluteUrl(ORIGIN, 'https://khac.example/x.png')).toBe('https://khac.example/x.png');
  });

  it('mô tả: gọn khoảng trắng, bỏ ký hiệu markdown, cắt ở ranh giới từ', () => {
    expect(truncateDescription('  Dòng   họ\n**Nguyễn**  ')).toBe('Dòng họ Nguyễn');
    const long = 'Tổ tiên '.repeat(40);
    const out = truncateDescription(long);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith('…')).toBe(true);
    expect(out).not.toMatch(/\s…$/);
  });
});

describe('sitemap / robots', () => {
  it('sitemap: URL tuyệt đối, thoát ký tự XML, lastmod dạng ngày', () => {
    const xml = buildSitemap(ORIGIN, [
      { path: '/' },
      { path: '/van-tho/a&b', lastmod: Date.UTC(2026, 11, 15, 20) },
    ]);
    expect(xml).toContain(`<loc>${ORIGIN}/</loc>`);
    expect(xml).toContain(`<loc>${ORIGIN}/van-tho/a&amp;b</loc><lastmod>2026-12-15</lastmod>`);
    expect(xml.startsWith('<?xml')).toBe(true);
  });

  it('robots: chặn trang quản trị và API, chỉ tới sitemap', () => {
    const txt = buildRobots(ORIGIN);
    expect(txt).toContain('Disallow: /quan-tri');
    expect(txt).toContain('Disallow: /api/');
    expect(txt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });
});
