// Góp ý mục 5 (trang quản trị), trên dữ liệu HƯ CẤU: Công đức nhập Excel; chèn ảnh khi soạn bài,
// ảnh đầu tiên làm ảnh bìa, xoá bài thì xoá ảnh. Danh tính giả lập bằng X-Dev-Auth-Email (chỉ `astro dev`).
import { type Browser, expect, type Page, request as pwRequest, test } from '@playwright/test';

import { SEED_EDITOR } from '../scripts/seed/accounts';
import { DONATION_COLUMNS } from '../src/lib/donations';
import { readXlsx, writeXlsx } from '../src/lib/xlsx';

const BASE = 'http://localhost:4321';
const RUN = Date.now().toString(36);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const HEADER = DONATION_COLUMNS.map((c) => c.header);

test.describe.configure({ mode: 'serial' });

async function editorPage(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'X-Dev-Auth-Email': SEED_EDITOR.email },
  });
  return context.newPage();
}

/** Đợi island React hydrate xong (astro dev chậm) — trước đó chọn file sẽ không có ai xử lý. */
const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);

const editorApi = () =>
  pwRequest.newContext({
    baseURL: BASE,
    maxRedirects: 0,
    extraHTTPHeaders: {
      'X-Dev-Auth-Email': SEED_EDITOR.email,
      Origin: BASE,
      Accept: 'application/json',
    },
  });

const xlsxFile = (name: string, rows: (string | number | null)[][]) => ({
  name,
  mimeType: XLSX,
  buffer: Buffer.from(writeXlsx('Công đức', rows)),
});

test('công đức: file mẫu, xem trước báo lỗi theo dòng, lưu, nhập lại thay thế, xoá', async ({
  browser,
}) => {
  const api = await editorApi();
  const tpl = await api.get('/quan-tri/mau-cong-duc.xlsx');
  expect(tpl.status()).toBe(200);
  expect(tpl.headers()['content-type']).toBe(XLSX);
  expect((await readXlsx(await tpl.body()))[0]).toEqual(HEADER);

  const page = await editorPage(browser);
  await page.goto('/quan-tri/cong-duc');
  await hydrated(page);
  const file = page.getByLabel('Chọn file Excel');
  const title = `Công đức thử ${RUN}`;

  // File có lỗi: xem trước báo đúng số dòng Excel, không cho lưu
  await file.setInputFiles(
    xlsxFile('loi.xlsx', [
      HEADER,
      [1, 'Người thử A', null, 'một triệu'],
      [2, null, null, 50000, 'x'],
    ]),
  );
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Dòng 2: Số tiền "một triệu" không hợp lệ');
  await expect(alert).toContainText('Dòng 3: Thiếu họ và tên.');
  await expect(page.getByRole('button', { name: 'Lưu đợt công đức' })).toBeDisabled();

  // File đúng (số tiền ghi kiểu "1.000.000", dòng tổng tự bỏ qua)
  await file.setInputFiles(
    xlsxFile('dung.xlsx', [
      HEADER,
      [1, 'Người thử A', 'Chi Cả', '1.000.000', null, null],
      [2, 'Người thử B', null, 500000, null, 'Gửi từ xa'],
      [3, 'Người thử C', null, 200000, 'Bộ ấm chén', null],
      [null, 'Tổng cộng', null, 1700000, null, null],
    ]),
  );
  await expect(page.getByTestId('donation-summary')).toContainText('3 dòng');
  await expect(page.getByTestId('donation-summary')).toContainText('1.700.000 đồng');
  await page.getByLabel('Tiêu đề đợt công đức (bắt buộc)').fill(title);
  await page.getByRole('button', { name: 'Lưu đợt công đức' }).click();
  await expect(page).toHaveURL(/\/quan-tri\/cong-duc\/[0-9a-f-]{36}\?tb=da-tao$/);
  const id = page.url().match(/[0-9a-f-]{36}/)![0];
  await expect(page.getByTestId('batch-summary')).toContainText('3 dòng');
  await hydrated(page);

  // Trang công khai: bảng + tổng cộng
  const pub = await browser.newPage();
  await pub.goto('/tin-tuc?muc=cong-duc');
  const batch = pub.locator(`#dot-${id}`);
  await expect(batch).toContainText(title);
  await expect(batch.locator('tfoot')).toContainText('1.700.000');
  await expect(batch.locator('tbody tr')).toHaveCount(3);

  // Nhập lại file thay thế toàn bộ dòng của đợt
  await page
    .getByLabel(/Chọn file Excel mới/)
    .setInputFiles(xlsxFile('sua.xlsx', [HEADER, [1, 'Người thử D', null, 300000]]));
  await page.getByRole('button', { name: 'Lưu, thay danh sách cũ' }).click();
  await expect(page).toHaveURL(new RegExp(`/quan-tri/cong-duc/${id}\\?tb=da-luu$`));
  await expect(page.getByTestId('batch-summary')).toContainText('1 dòng');
  await pub.reload();
  await expect(batch.locator('tbody tr')).toHaveCount(1);
  await expect(batch.locator('tfoot')).toContainText('300.000');

  // Server kiểm tra lại (không tin dữ liệu trình duyệt gửi)
  const bad = await api.post('/api/quan-tri/cong-duc/luu', {
    form: { tieu_de: 'x', du_lieu: JSON.stringify([HEADER, [1, 'A', null, -5]]) },
  });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).errors).toEqual([
    'Dòng 2: Số tiền "-5" không hợp lệ (ghi số, ví dụ 500000 hoặc 500.000).',
  ]);
  const junk = await api.post('/api/quan-tri/cong-duc/luu', {
    form: { tieu_de: 'x', du_lieu: '{"a":1}' },
  });
  expect(junk.status()).toBe(400);

  // Xoá đợt
  expect((await api.post('/api/quan-tri/cong-duc/xoa', { form: { id } })).status()).toBe(200);
  await pub.reload();
  await expect(pub.locator(`#dot-${id}`)).toHaveCount(0);
  const log = await page.goto('/quan-tri/nhat-ky');
  expect(log?.status()).toBe(200);
  const entries = page.locator('main li').filter({ hasText: `đợt công đức "${title}"` });
  await expect(entries).toHaveCount(3); // nhập file, sửa, xoá

  await pub.close();
  await page.context().close();
  await api.dispose();
});

test('soạn bài: nút Chèn ảnh tải ảnh lên R2, chèn markdown tại con trỏ; ảnh đầu làm ảnh bìa; xoá bài xoá ảnh', async ({
  browser,
}) => {
  const page = await editorPage(browser);
  await page.goto('/quan-tri/bai-viet/moi');
  await hydrated(page);
  // Ảnh PNG thật (trình duyệt phải giải mã được để nén)
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 800;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8b1e1e';
    g.fillRect(0, 0, 1200, 800);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });

  const title = `Bài thử ảnh ${RUN}`;
  await page.getByLabel('Tiêu đề (bắt buộc)').fill(title);
  const body = page.getByLabel('Nội dung');
  await body.fill('Đoạn mở đầu.');
  await page.getByTestId('chen-anh').setInputFiles({
    name: 'anh.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png),
  });
  await expect(page.getByRole('status')).toContainText('Đã chèn 1 ảnh');
  const text = await body.inputValue();
  const m = text.match(/!\[\]\(\/media\/(posts\/[0-9a-f-]{36})\.(webp|jpg)\?w=1200&h=800\)/);
  expect(m, text).not.toBeNull();
  expect(text.startsWith('Đoạn mở đầu.\n\n![](')).toBe(true);
  const [, base, ext] = m!;
  const key = `${base}.${ext}`;
  const small = `${base}-vua.${ext}`;

  await page.locator('select[name="trang_thai"]').selectOption('published');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page).toHaveURL(/\/quan-tri\/bai-viet\/[0-9a-f-]{36}\?tb=da-tao$/);
  const id = page.url().match(/[0-9a-f-]{36}/)![0];

  // Ảnh bìa (bản vừa) ở danh sách tin; ảnh gốc phục vụ được
  const pub = await browser.newPage();
  await pub.goto('/tin-tuc');
  await expect(pub.getByRole('listitem').filter({ hasText: title }).locator('img')).toHaveAttribute(
    'src',
    `/media/${small}`,
  );
  expect((await pub.request.get(`/media/${key}`)).status()).toBe(200);
  expect((await pub.request.get(`/media/${small}`)).status()).toBe(200);

  // Xoá bài → ảnh trong R2 bị xoá theo
  const api = await editorApi();
  expect((await api.post('/api/quan-tri/bai-viet/xoa', { form: { id } })).status()).toBe(200);
  expect((await pub.request.get(`/media/${key}`)).status()).toBe(404);
  expect((await pub.request.get(`/media/${small}`)).status()).toBe(404);

  await pub.close();
  await page.context().close();
  await api.dispose();
});

test('chèn ảnh: server chỉ nhận ảnh thật, cần đăng nhập biên tập', async () => {
  const api = await editorApi();
  const fake = await api.post('/api/quan-tri/bai-viet/anh', {
    multipart: {
      anh: { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') },
      anh_vua: { name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') },
    },
  });
  expect(fake.status()).toBe(400);
  await api.dispose();
});
