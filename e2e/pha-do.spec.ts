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
    '/tin-tuc?muc=van-tho',
    '/bai-viet/gia-huan-ca-mau',
    '/bai-viet/to-duc-luu-phuong',
    '/tin-tuc?muc=cong-duc',
    '/thu-vien',
    '/thu-vien/gio-to-2025',
    '/su-kien',
    '/su-kien.ics',
    '/tin-tuc',
    '/tin-tuc?muc=pha-ky',
    '/bai-viet/nguon-goc-dong-ho-mau',
    '/pha-do.json',
  ]) {
    expect(await (await request.get(path)).text()).not.toContain(INTERNAL_NOTE);
  }
});

test('/pha-do.json (gợi ý ở trang chủ) chỉ có đúng các trường công khai mà /pha-do đang dùng', async ({
  request,
}) => {
  const res = await request.get('/pha-do.json');
  expect(res.ok()).toBe(true);
  const data = (await res.json()) as { persons: Record<string, unknown>[]; marriages: unknown[] };
  expect(data.persons.length).toBe(42);
  const allowed = new Set([
    ...['id', 'name', 'gender', 'generation', 'branch', 'fatherId', 'motherId'],
    ...['fatherRelation', 'motherRelation', 'birthYear', 'deathYear', 'living', 'photo'],
    ...['order', 'inLine'],
  ]);
  for (const p of data.persons) for (const k of Object.keys(p)) expect(allowed).toContain(k);
  // Cùng dữ liệu với trang /pha-do (nhúng trong island)
  const html = await (await request.get('/pha-do')).text();
  for (const p of data.persons.slice(0, 5)) expect(html).toContain(String(p.id));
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
  await expect(page.locator('.tree-canvas [data-highlighted]')).toContainText('Nguyễn Mẫu Lễ');

  // Mở lại link có focus: vẫn zoom tới đúng người, thẻ nằm trong khung nhìn
  await page.reload();
  const target = page.locator('.tree-canvas [data-highlighted]');
  await expect(target).toContainText('Nguyễn Mẫu Lễ');
  await expect(target).toBeInViewport();
});

test('thư mục: con chưa rõ mẹ xếp sau, tên "…" giữ nguyên; luôn hiện con gái', async ({ page }) => {
  await page.goto('/pha-do?view=dir');
  // Mở sẵn 3 đời: bấm mở từng nhánh còn thu gọn cho tới hết (dữ liệu mẫu ~42 người)
  await expect(page.getByRole('list', { name: 'Phả đồ dạng thư mục' })).toBeVisible();
  const collapsed = page.getByRole('button', { name: /^Mở con cháu của / });
  while (await collapsed.count()) await collapsed.first().click();
  const masked = page.getByRole('link', { name: 'Nguyễn Thị …', exact: true });
  await expect(masked).toBeVisible();
  // Trong danh sách con của cùng cha, người chưa rõ mẹ đứng sau các con đã rõ mẹ
  const siblings = masked.locator('xpath=ancestor::ul[1]/li/div/a[1]');
  const names = await siblings.allTextContents();
  expect(names.at(-1)).toBe('Nguyễn Thị …');
  await expect(page.getByText(/và \d+ con gái/)).toHaveCount(0);
});

test('cây hiện toàn bộ các đời, không nút thu gọn; link cũ có depth/daughters/spouses/dir vẫn mở', async ({
  page,
}) => {
  await page.goto('/pha-do?depth=all&daughters=0&spouses=0&dir=h');
  const tree = page.locator('.tree-canvas');
  await expect(tree.locator('[data-person]').first()).toBeVisible();
  await expect(page.getByText('Tuỳ chọn hiển thị')).toHaveCount(0);
  await expect(page.getByLabel('Hiện con gái')).toHaveCount(0);
  // URL được viết lại gọn: không còn tham số cũ
  await expect(page).toHaveURL(/\/pha-do$/);
  // Cây dọc, hiện TOÀN BỘ các đời ngay khi vào trang (dữ liệu mẫu: 42 người, 6 đời), có
  // vợ/chồng; không còn nút +/− thu gọn nhánh (chỉ còn hai nút phóng to / thu nhỏ khung)
  const cards = await tree.locator('[data-person]').evaluateAll((els) =>
    els.map((el) => ({
      y: Math.round((el as HTMLElement).offsetTop),
      spouse: el.textContent?.includes('(vợ/chồng)') ?? false,
    })),
  );
  expect(cards).toHaveLength(42);
  expect(new Set(cards.map((c) => c.y)).size).toBe(6);
  expect(cards.some((c) => c.spouse)).toBe(true);
  await expect(tree.locator('button[aria-expanded]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /nhánh con/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Phóng to' })).toBeVisible();
  // Vào trang: khung nhìn ở phần gốc (thẻ đời 1 nằm trong khung cây)
  await expect(tree.locator('[data-person]').first()).toBeInViewport();
});

test('người chưa rõ còn sống: hồ sơ ghi "Chưa rõ", không hiện "?–?"', async ({ page }) => {
  await page.goto('/pha-do?view=list');
  await page.getByRole('link', { name: /Nguyễn Thị …/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nguyễn Thị …');
  await expect(page.locator('dd', { hasText: 'Chưa rõ' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('?');
});
