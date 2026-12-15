// Phả đồ + hồ sơ, trên dữ liệu HƯ CẤU (pnpm db:reset). Không dùng dữ liệu thật.
import { expect, test } from '@playwright/test';

const INTERNAL_NOTE = 'SEED-INTERNAL-NOTE';

test('ghi chú nội bộ không xuất hiện trên bất kỳ trang công khai nào', async ({ request }) => {
  const tree = await request.get('/pha-do');
  expect(tree.ok()).toBe(true);
  const html = await tree.text();
  expect(html).not.toContain(INTERNAL_NOTE);
  const ids = [
    ...new Set(html.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? []),
  ];
  expect(ids.length).toBeGreaterThanOrEqual(42);
  for (const id of ids) {
    const res = await request.get(`/thanh-vien/${id}`);
    if (res.status() === 404) continue; // id không phải người (vd. ảnh)
    expect(res.ok()).toBe(true);
    expect(await res.text()).not.toContain(INTERNAL_NOTE);
  }
  for (const path of [
    '/',
    '/van-tho',
    '/van-tho/gia-huan-ca-mau',
    '/van-tho/to-duc-luu-phuong',
    '/thu-vien',
    '/thu-vien/gio-to-2025',
    '/su-kien',
    '/su-kien.ics',
    '/tin-tuc',
    '/pha-ky',
    '/bai-viet/nguon-goc-dong-ho-mau',
  ]) {
    expect(await (await request.get(path)).text()).not.toContain(INTERNAL_NOTE);
  }
});

test('hồ sơ không tồn tại trả 404', async ({ request }) => {
  expect((await request.get('/thanh-vien/00000000-0000-4000-8000-000000000000')).status()).toBe(
    404,
  );
  expect((await request.get('/thanh-vien/khong-hop-le')).status()).toBe(404);
});

test('tìm nhanh bỏ dấu → zoom tới người trên cây, URL giữ trạng thái', async ({ page }) => {
  await page.goto('/pha-do');
  await expect(page.locator('.tree-canvas [data-person]').first()).toBeVisible();
  await page.getByRole('combobox').fill('nguyen mau le');
  const option = page.getByRole('option').first();
  await expect(option).toContainText('Đời 4');
  await expect(option).toContainText('con ông');
  await option.click();
  await expect(page).toHaveURL(/focus=[0-9a-f-]{36}/);
  await expect(page.locator('.tree-canvas .ring-son')).toContainText('Nguyễn Mẫu Lễ');
});

test('thư mục: con chưa rõ mẹ xếp sau, tên "…" giữ nguyên; tắt con gái ghi "và N con gái"', async ({
  page,
}) => {
  await page.goto('/pha-do?view=dir&depth=all');
  const masked = page.getByRole('link', { name: 'Nguyễn Thị …', exact: true });
  await expect(masked).toBeVisible();
  // Trong danh sách con của cùng cha, người chưa rõ mẹ đứng sau các con đã rõ mẹ
  const siblings = masked.locator('xpath=ancestor::ul[1]/li/div/a[1]');
  const names = await siblings.allTextContents();
  expect(names.at(-1)).toBe('Nguyễn Thị …');

  await page.getByText('Tuỳ chọn hiển thị').click();
  await page.getByLabel('Hiện con gái').uncheck();
  await expect(page).toHaveURL(/daughters=0/);
  await expect(page.getByText(/và \d+ con gái/).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nguyễn Thị …', exact: true })).toHaveCount(0);
});

test('người chưa rõ còn sống: hồ sơ ghi "Chưa rõ", không hiện "?–?"', async ({ page }) => {
  await page.goto('/pha-do?view=list');
  await page.getByRole('link', { name: /Nguyễn Thị …/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nguyễn Thị …');
  await expect(page.locator('dd', { hasText: 'Chưa rõ' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('?');
});
