// Smoke test + khả năng tiếp cận (axe-core, WCAG 2.1 A/AA) cho MỌI loại trang công khai, trên
// dữ liệu HƯ CẤU (pnpm db:reset). Đường dẫn chi tiết (album, bài viết, hồ sơ) lấy từ
// sitemap.xml nên test tự theo dữ liệu mẫu.
import AxeBuilder from '@axe-core/playwright';
import { expect, request as pwRequest, test } from '@playwright/test';

import { SEED_ADMIN } from '../scripts/seed/accounts';
import { imageSize } from '../src/lib/image-upload';

const BASE = 'http://localhost:4321';

async function samplePaths() {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const xml = await (await ctx.get('/sitemap.xml')).text();
  await ctx.dispose();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  const first = (prefix: string) => paths.find((p) => p.startsWith(prefix));
  return [
    ...new Set([
      '/',
      '/pha-do',
      '/pha-do?view=dir',
      '/pha-do?view=list',
      '/thu-vien',
      '/su-kien',
      '/tin-tuc',
      '/tin-tuc?muc=pha-ky',
      '/tin-tuc?muc=van-tho',
      '/tin-tuc?muc=cong-duc',
      '/bai-viet/to-duc-luu-phuong',
      // Bài soạn bằng trình soạn thảo kiểu Word (HTML), có khung Excel
      '/bai-viet/thu-moi-hop-ho-mau',
      '/bai-viet/cong-duc-tu-bo-nha-tho-2025-mau',
      first('/thu-vien/'),
      first('/bai-viet/'),
      first('/thanh-vien/'),
    ]),
  ].filter((p): p is string => Boolean(p));
}

test('mọi loại trang công khai: 200, có h1 và thẻ OG, không lỗi console, axe không lỗi nặng', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const paths = await samplePaths();
  expect(paths.length).toBeGreaterThanOrEqual(14);
  const consoleErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`${page.url()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()}: ${e.message}`));
  const ogImages = new Map<string, { path: string; width: string | null; height: string | null }>();

  for (const path of paths) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1').first(), path).toBeVisible();
    for (const prop of ['og:title', 'og:description', 'og:image', 'og:url']) {
      const content = await page.locator(`meta[property="${prop}"]`).getAttribute('content');
      expect(content, `${path} ${prop}`).toBeTruthy();
    }
    const ogImage = (await page.locator('meta[property="og:image"]').getAttribute('content'))!;
    expect(ogImage, path).toMatch(/^http:\/\/localhost:4321\//);
    // Không dùng locator.getAttribute: thẻ kích thước có thể không có, locator sẽ chờ tới hết giờ
    const [width, height] = await page.evaluate(() =>
      ['og:image:width', 'og:image:height'].map(
        (p) => document.querySelector(`meta[property="${p}"]`)?.getAttribute('content') ?? null,
      ),
    );
    ogImages.set(ogImage, { path, width: width ?? null, height: height ?? null });

    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(
      serious.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`),
      path,
    ).toEqual([]);
  }
  expect(consoleErrors).toEqual([]);

  // Mọi og:image tải được; ảnh site tự tạo (có khai báo kích thước) đúng 1200×630 như khai báo.
  // Ảnh riêng của trang (bìa album, ảnh trong bài) không khai báo kích thước.
  for (const [url, meta] of ogImages) {
    const res = await page.request.get(url);
    expect(res.status(), `${meta.path} ${url}`).toBe(200);
    expect(res.headers()['content-type'], url).toMatch(/^image\//);
    if (meta.width || meta.height) {
      expect([meta.width, meta.height], url).toEqual(['1200', '630']);
      expect(imageSize(new Uint8Array(await res.body())), url).toEqual({
        width: 1200,
        height: 630,
      });
    }
  }
  expect([...ogImages.values()].some((m) => m.width === '1200')).toBe(true);
});

test('biểu tượng trang: favicon SVG + PNG 32px, apple-touch-icon 180px', async ({ page }) => {
  await page.goto('/');
  const icons = [
    ['link[rel="icon"][type="image/svg+xml"]', null],
    ['link[rel="icon"][type="image/png"][sizes="32x32"]', 32],
    ['link[rel="apple-touch-icon"]', 180],
  ] as const;
  for (const [selector, px] of icons) {
    const href = await page.locator(selector).getAttribute('href');
    expect(href, selector).toBeTruthy();
    const res = await page.request.get(href!);
    expect(res.status(), href!).toBe(200);
    if (px)
      expect(imageSize(new Uint8Array(await res.body())), href!).toEqual({ width: px, height: px });
  }
});

test('trang 404: mã 404, noindex, có đường về trang chủ', async ({ page }) => {
  const res = await page.goto('/duong-dan-khong-ton-tai');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang');
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex');
  await expect(page.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
});

test('đầu trang: tiêu đề "DÒNG HỌ NGUYỄN ĐÌNH", không logo tròn, không nút cỡ chữ; cỡ chữ 17px', async ({
  page,
}) => {
  await page.goto('/');
  const brand = page.getByTestId('site-brand');
  // innerText theo CSS text-transform: viết hoa đúng dấu tiếng Việt
  expect(await page.getByTestId('clan-name').innerText()).toBe('DÒNG HỌ NGUYỄN ĐÌNH');
  expect(await page.getByTestId('clan-name').textContent()).toContain('Dòng họ Nguyễn Đình');
  await expect(brand.locator('svg')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Cỡ chữ' })).toHaveCount(0);
  await expect(page).toHaveTitle('Dòng họ Nguyễn Đình');
  expect(
    await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)),
  ).toBe(17);
  // Menu điện thoại vẫn mở/đóng bình thường, không còn khối cỡ chữ; đúng 5 mục (góp ý mục 4)
  await page.getByRole('banner').getByRole('button', { name: 'Mở menu', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('navigation').getByRole('link')).toHaveText([
    'Trang chủ',
    'Phả đồ',
    'Tin tức',
    'Lịch giỗ & Sự kiện',
    'Thư viện ảnh',
  ]);
  await expect(dialog.getByText('Cỡ chữ')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();
});

test('trang chủ trên điện thoại: header một hàng, nút ☰ 48px, thấy mép khối dưới banner, không chữ Hán tự đặt', async ({
  page,
}) => {
  // Cả dải điện thoại / máy tính bảng dọc (trước đây chữ "Menu" hiện từ 400px và đè lên tên)
  for (const [width, height] of [
    [390, 844],
    [360, 780],
    [393, 852],
    [414, 896],
    [430, 932],
    [480, 900],
    [600, 960],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const name = page.getByTestId('clan-name');
    const button = page.getByRole('banner').getByRole('button', { name: 'Mở menu', exact: true });
    const [nameBox, buttonBox] = [(await name.boundingBox())!, (await button.boundingBox())!];
    // Cùng một hàng; tên một dòng (không tràn sang nút)
    expect(
      Math.abs(nameBox.y + nameBox.height / 2 - (buttonBox.y + buttonBox.height / 2)),
    ).toBeLessThan(12);
    expect(nameBox.height, `${width}`).toBeLessThan(32);
    expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(buttonBox.x);
    // Chỉ biểu tượng ☰, không chữ "Menu"; vùng chạm 48px
    expect(buttonBox.width, `${width}`).toBeGreaterThanOrEqual(48);
    expect(buttonBox.width, `${width}`).toBeLessThanOrEqual(52);
    expect(buttonBox.height).toBeGreaterThanOrEqual(48);
    await expect(button).not.toContainText('Menu');
    // Tên không bị cắt: chiều rộng hiển thị bằng chiều rộng nội dung
    const clipped = await name.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, `${width}`).toBe(false);
    if (width < 768) {
      // Mép trên khối nội dung kế tiếp nằm trong màn hình đầu
      const next = page.locator('section.hero + *');
      const nextTop = (await next.boundingBox())!.y;
      expect(nextTop, `${width}×${height}`).toBeLessThan(height - 24);
    }
    // Ô tìm trên phả đồ ở trang chủ: cao một dòng (form xếp dọc không được kéo cao ô nhập)
    const search = page.getByTestId('home-search-input');
    const searchBox = (await search.boundingBox())!;
    expect(searchBox.height, `${width}`).toBeGreaterThanOrEqual(48);
    expect(searchBox.height, `${width}`).toBeLessThan(64);
  }
  // Chữ Hán riêng của dòng họ chỉ hiện khi có trong cài đặt (dữ liệu mẫu để trống)
  await expect(page.getByTestId('banner-han')).toHaveCount(0);
  await expect(page.locator('[lang="zh-Hant"]', { hasText: '廷' })).toHaveCount(0);
});

test('sitemap + robots: không có trang quản trị; hồ sơ người còn sống / chưa rõ không vào sitemap, có noindex; người đã mất thì có', async ({
  page,
}) => {
  const admin = await pwRequest.newContext({
    baseURL: BASE,
    extraHTTPHeaders: {
      'X-Dev-Auth-Email': SEED_ADMIN.email,
      Origin: BASE,
      Accept: 'application/json',
    },
  });
  // Trang Thành viên đã bỏ: đổi tình trạng 3 người mẫu bằng "Sửa nhanh", xong trả lại như cũ
  type Detail = {
    id: string;
    conSong: string;
    ngayMat: string;
    ngayMatAm: string;
    gioThang: number | null;
    gioNgay: number | null;
  };
  const found = (await (await admin.get('/api/quan-tri/thanh-vien/tim?q=mau')).json()) as {
    items: { id: string }[];
  };
  const blank: Detail[] = [];
  for (const { id } of found.items) {
    const d = (
      (await (await admin.get(`/api/quan-tri/thanh-vien/chi-tiet?id=${id}`)).json()) as {
        person: Detail;
      }
    ).person;
    if (!d.ngayMat && !d.ngayMatAm && d.gioThang === null) blank.push(d);
    if (blank.length === 3) break;
  }
  expect(blank).toHaveLength(3);
  const setLiving = async (d: Detail, con_song: string) => {
    const res = await admin.post('/api/quan-tri/thanh-vien/sua-nhanh', {
      form: {
        id: d.id,
        con_song,
        ngay_mat: d.ngayMat,
        ngay_mat_am: d.ngayMatAm,
        gio_thang: String(d.gioThang ?? ''),
        gio_ngay: String(d.gioNgay ?? ''),
      },
    });
    expect(res.status()).toBe(200);
  };
  const [living, unknown, deceased] = blank.map((d) => d.id) as [string, string, string];
  await setLiving(blank[0]!, 'con-song');
  await setLiving(blank[1]!, 'chua-ro');
  await setLiving(blank[2]!, 'da-mat');

  const anon = await pwRequest.newContext({ baseURL: BASE });
  const xml = await (await anon.get('/sitemap.xml')).text();
  expect(xml).toContain('<loc>http://localhost:4321/pha-do</loc>');
  expect(xml).not.toContain(living);
  expect(xml).not.toContain(unknown);
  expect(xml).toContain(`/thanh-vien/${deceased}</loc>`);
  expect(xml).not.toContain('/quan-tri');
  const robots = await (await anon.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /quan-tri');
  expect(robots).toContain('Sitemap: http://localhost:4321/sitemap.xml');

  for (const id of [living, unknown]) {
    await page.goto(`/thanh-vien/${id}`);
    expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex');
  }
  await page.goto(`/thanh-vien/${deceased}`);
  expect(await page.locator('meta[name="robots"]').count()).toBe(0);

  for (const d of blank) await setLiving(d, d.conSong);
  await admin.dispose();
  await anon.dispose();
});
