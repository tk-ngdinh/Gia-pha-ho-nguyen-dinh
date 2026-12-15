// Ảnh chia sẻ trang chủ (og:image) sinh từ banner, trên dữ liệu HƯ CẤU: banner thử là một ảnh
// OG tĩnh của chính site. Danh tính giả lập bằng X-Dev-Auth-Email (chỉ `astro dev`).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, type Page, test } from '@playwright/test';

import { SEED_EDITOR } from '../scripts/seed/accounts';
import { imageSize, sniffImageType } from '../src/lib/image-upload';

const SHARE_URL = /^http:\/\/localhost:4321\/media\/site\/og-[0-9a-f]{16}\.jpg$/;

test.describe.configure({ mode: 'serial' });

const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);

async function homeOg(page: Page) {
  await page.goto('/');
  const meta = (p: string) => page.locator(`meta[property="${p}"]`).getAttribute('content');
  return {
    url: await meta('og:image'),
    width: await meta('og:image:width'),
    height: await meta('og:image:height'),
  };
}

async function expectShareJpeg(page: Page, url: string) {
  const res = await page.request.get(url);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/jpeg');
  const bytes = new Uint8Array(await res.body());
  expect(sniffImageType(bytes)).toBe('image/jpeg');
  expect(imageSize(bytes)).toEqual({ width: 1200, height: 630 });
}

test('tải banner → trang chủ dùng ảnh chia sẻ 1200×630 từ /media; tạo lại được', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'X-Dev-Auth-Email': SEED_EDITOR.email },
  });
  const page = await context.newPage();

  await page.goto('/quan-tri/cai-dat');
  await hydrated(page);
  await page.getByLabel('Tải banner mới').setInputFiles({
    name: 'banner-thu.png',
    mimeType: 'image/png',
    buffer: readFileSync(resolve(import.meta.dirname, '../public/og/thu-vien.png')),
  });
  await expect(page).toHaveURL(/tb=da-tai-len/, { timeout: 30_000 });
  const preview = await page.getByTestId('anh-chia-se').getAttribute('src');
  expect(preview).toMatch(/^\/media\/site\/og-[0-9a-f]{16}\.jpg$/);

  // Trang chủ (khách, không đăng nhập): og:image tuyệt đối trỏ tới ảnh chia sẻ, đúng kích thước
  const anon = await browser.newPage();
  const og = await homeOg(anon);
  expect(og.url).toMatch(SHARE_URL);
  expect(og.url!.endsWith(preview!)).toBe(true);
  expect([og.width, og.height]).toEqual(['1200', '630']);
  await expectShareJpeg(anon, og.url!);
  // Trang khác vẫn dùng ảnh tĩnh
  await anon.goto('/pha-do');
  expect(await anon.locator('meta[property="og:image"]').getAttribute('content')).toBe(
    'http://localhost:4321/og/pha-do.png',
  );

  // Vẽ lại từ banner hiện tại (vd. sau khi đổi khẩu hiệu)
  await page.goto('/quan-tri/cai-dat');
  await hydrated(page);
  await page.getByRole('button', { name: 'Tạo lại ảnh chia sẻ' }).click();
  await expect(page).toHaveURL(/tb=da-tai-len/, { timeout: 30_000 });
  const again = await homeOg(anon);
  expect(again.url).toMatch(SHARE_URL);
  await expectShareJpeg(anon, again.url!);

  await anon.close();
  await context.close();
});

test('API từ chối ảnh chia sẻ sai định dạng hoặc sai kích thước', async ({ playwright }) => {
  const api = await playwright.request.newContext({
    baseURL: 'http://localhost:4321',
    extraHTTPHeaders: {
      'X-Dev-Auth-Email': SEED_EDITOR.email,
      Origin: 'http://localhost:4321',
      Accept: 'application/json',
    },
  });
  const png = readFileSync(resolve(import.meta.dirname, '../public/og/pha-do.png'));
  const res = await api.post('/api/quan-tri/cai-dat/anh-chia-se', {
    multipart: { anh_chia_se: { name: 'x.png', mimeType: 'image/png', buffer: png } },
  });
  expect(res.status()).toBe(400);
  expect((await res.json()).message).toMatch(/JPEG/);
  await api.dispose();
});
