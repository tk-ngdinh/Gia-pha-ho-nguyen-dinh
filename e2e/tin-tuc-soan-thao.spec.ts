// Trang quản trị gọn lại (chủ dự án chốt sau M7), trên dữ liệu HƯ CẤU:
//  - menu 9 mục, link cũ (Bài viết, Công đức, Thành viên) chuyển hướng;
//  - soạn Tin tức bằng trình soạn thảo kiểu Word: định dạng chữ, chèn ảnh / Excel / Word / PDF /
//    video MP4 / YouTube, Lưu nháp → Đăng bài → trang công khai, tải file, phát video (Range),
//    xoá bài thì xoá file;
//  - Đánh dấu một người đã mất + ảnh chân dung ở trang Sửa cây (góp ý mục 11).
// Danh tính giả lập bằng X-Dev-Auth-Email (chỉ `astro dev`).
import { type Browser, expect, type Page, request as pwRequest, test } from '@playwright/test';

import { SEED_ADMIN, SEED_EDITOR } from '../scripts/seed/accounts';
import { readXlsx } from '../src/lib/xlsx';
import {
  sampleDocx,
  sampleMp4,
  samplePdf,
  samplePng,
  sampleXlsx,
  XLSX_MIME,
} from './helpers/sample-files';

const BASE = 'http://localhost:4321';
const RUN = Date.now().toString(36);

test.describe.configure({ mode: 'serial' });

async function adminPage(browser: Browser, email = SEED_EDITOR.email) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'X-Dev-Auth-Email': email },
  });
  return context.newPage();
}

const api = (email = SEED_EDITOR.email) =>
  pwRequest.newContext({
    baseURL: BASE,
    maxRedirects: 0,
    extraHTTPHeaders: { 'X-Dev-Auth-Email': email, Origin: BASE, Accept: 'application/json' },
  });

/** Chờ 2 khung hình: lệnh focus() của trình soạn thảo trả con trỏ về ô soạn ở khung hình sau. */
const nextFrame = (page: Page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Đợi island React hydrate xong (astro dev chậm). */
const hydrated = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);

test('menu quản trị gọn: 9 mục; link cũ chuyển hướng', async ({ browser }) => {
  const page = await adminPage(browser, SEED_ADMIN.email);
  await page.goto('/quan-tri');
  const nav = page.getByRole('navigation', { name: 'Mục quản trị' });
  await expect(nav.getByRole('link')).toHaveText([
    'Tổng quan',
    'Sửa cây',
    'Tin tức',
    'Sự kiện',
    'Album ảnh',
    'Tin nhắn',
    'Cài đặt',
    'Tài khoản',
    'Nhật ký',
  ]);
  for (const [from, to] of [
    ['/quan-tri/bai-viet', /\/quan-tri\/tin-tuc$/],
    ['/quan-tri/bai-viet/moi', /\/quan-tri\/tin-tuc\/moi$/],
    ['/quan-tri/cong-duc', /\/quan-tri\/tin-tuc\?muc=cong-duc$/],
    ['/quan-tri/thanh-vien', /\/quan-tri\/sua-cay$/],
    ['/quan-tri/nhap-csv', /\/quan-tri\/sua-cay$/],
  ] as const) {
    await page.goto(from);
    await expect(page, from).toHaveURL(to);
  }
  // Form soạn chỉ còn Tiêu đề, Mục, Nội dung (+ ô ghim)
  await page.goto('/quan-tri/tin-tuc/moi');
  await expect(page.locator('select[name="muc"]')).toHaveValue('tin-tuc');
  await expect(
    page.locator('input[name="slug"], input[name="tom_tat"], input[name="ngay_dang"]'),
  ).toHaveCount(0);
  // File Excel mẫu công đức vẫn tải được
  const tpl = await page.request.get('/quan-tri/mau-cong-duc.xlsx');
  expect(tpl.headers()['content-type']).toBe(XLSX_MIME);
  expect((await readXlsx(await tpl.body()))[0]).toEqual([
    'STT',
    'Họ và tên',
    'Chi/Địa chỉ',
    'Số tiền (đồng)',
    'Hiện vật',
    'Ghi chú',
  ]);
  await page.context().close();
});

test('soạn tin kiểu Word: định dạng, ảnh, Excel, Word, PDF, MP4, YouTube → nháp → đăng → xoá', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const page = await adminPage(browser);
  // Không tải player YouTube thật: lỗi mạng bên trong khung YouTube (CORS googleapis…) báo về
  // `pageerror` làm test hỏng thất thường. Test chỉ cần kiểm tra khung nhúng (src, sandbox).
  await page
    .context()
    .route(/^https:\/\/([a-z0-9-]+\.)*(youtube-nocookie|youtube|ytimg|googlevideo)\.com\//, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>YouTube</title>',
      }),
    );
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/quan-tri/tin-tuc/moi?muc=cong-duc');
  await hydrated(page);
  await expect(page.locator('select[name="muc"]')).toHaveValue('cong-duc');
  const title = `Bài soạn thử ${RUN}`;
  await page.getByLabel('Tiêu đề', { exact: true }).fill(title);

  // Gõ hai đoạn; đoạn 2 phông Arial nghiêng. Rồi bôi đen đoạn 1: căn giữa, IN HOA, đậm, cỡ 20
  const editor = page.getByTestId('o-soan');
  await editor.click();
  await page.keyboard.type('Danh sách công đức');
  await page.keyboard.press('Enter');
  await page.getByLabel('Phông chữ').selectOption('Arial');
  await nextFrame(page);
  await page.getByLabel('In nghiêng (Ctrl+I)').click();
  await page.keyboard.type('Ghi nhận tấm lòng con cháu.');
  await page.keyboard.press('Enter');
  await editor.locator('p').first().click({ clickCount: 3 });
  await page.getByLabel('Căn giữa').click();
  await page.getByLabel('IN HOA').click();
  await page.getByLabel('In đậm (Ctrl+B)').click();
  await page.getByLabel('Cỡ chữ').selectOption('20');
  await nextFrame(page);
  await expect(editor.locator('p').first()).toHaveText('Danh sách công đức');
  // Bấm vào đoạn trống cuối bài để chèn tiếp
  await editor.locator('p').last().click();

  // Chèn lần lượt: mỗi khối nằm SAU khối trước (không thay nhau)
  const picker = page.getByTestId('chon-tep');
  const status = page.getByTestId('trang-thai-soan');
  for (const f of [
    samplePng(),
    sampleXlsx(),
    sampleDocx(),
    await samplePdf(browser),
    sampleMp4(),
  ]) {
    await picker.setInputFiles(f);
    await expect(status, f.name).toContainText('Đã chèn 1 mục', { timeout: 60_000 });
  }
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Chèn video' });
  await dialog.getByLabel(/Dán link video/).fill('https://example.com/khong-phai-video');
  await dialog.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Không nhận ra link');
  await dialog.getByLabel(/Dán link video/).fill('https://youtu.be/dQw4w9WgXcQ');
  await dialog.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(dialog).toBeHidden();
  await expect(editor.locator('[data-khoi]')).toHaveCount(5); // 3 khung file + video + YouTube
  await expect(editor.locator('img')).toHaveCount(1 + 2); // ảnh + 2 trang PDF

  // Lưu nháp: chưa công khai
  await page.getByRole('button', { name: 'Lưu nháp' }).click();
  await expect(page).toHaveURL(/\/quan-tri\/tin-tuc\/[0-9a-f-]{36}\?tb=da-luu-nhap$/);
  const id = page.url().match(/[0-9a-f-]{36}/)![0];
  const slug = `bai-soan-thu-${RUN}`;
  expect((await page.request.get(`/bai-viet/${slug}`)).status()).toBe(404);

  // Mở lại bản nháp: nội dung còn đủ; Đăng bài
  await hydrated(page);
  await expect(editor.locator('[data-khoi]')).toHaveCount(5);
  // Nội dung cũ phải có sẵn trong ô gửi đi dù chưa sửa gì (nếu không, bấm lưu sẽ xoá trắng bài)
  await expect(page.locator('input[name="noi_dung"]')).toHaveValue(/data-tep="xlsx"/);
  await page.getByRole('button', { name: 'Đăng bài' }).click();
  await expect(page).toHaveURL(/tb=da-dang$/);

  // Trang công khai (điện thoại)
  const pub = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await pub.goto(`/bai-viet/${slug}`);
  const body = pub.getByTestId('noi-dung-bai');
  const first = body.locator('p', { hasText: 'Danh sách công đức' });
  await expect(first).toHaveCSS('text-align', 'center');
  const upper = first.locator('[style*="text-transform: uppercase"]');
  await expect(upper).toHaveCSS('text-transform', 'uppercase');
  await expect(upper).toHaveCSS('font-size', /^26\.6/); // 20pt
  await expect(first.locator('strong')).toHaveText('Danh sách công đức');
  await expect(body.locator('em span, span em').first()).toContainText('Ghi nhận');
  expect(await body.innerHTML()).toContain('font-family: Arial, Arimo, sans-serif');
  // Khung Excel: bảng; Word: đoạn chữ; PDF: 2 trang ảnh; tải file gốc có tên
  const xlsx = body.locator('figure.tep[data-tep="xlsx"]');
  await expect(xlsx.locator('tbody tr')).toHaveCount(2);
  await expect(xlsx).toContainText('2.500.000');
  await expect(body.locator('figure.tep[data-tep="docx"] .tep-xem')).toContainText('lễ giỗ Tổ');
  await expect(body.locator('figure.tep[data-tep="pdf"] img.tep-trang')).toHaveCount(2);
  const href = await xlsx.locator('a.tep-tai').getAttribute('href');
  const file = await pub.request.get(href!);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-disposition']).toContain("filename*=UTF-8''cong-duc-thu.xlsx");
  expect(file.headers()['x-content-type-options']).toBe('nosniff');
  // Video MP4: trả từng đoạn (Range) để Safari/iPhone phát được
  const videoSrc = await body.locator('figure.video video').getAttribute('src');
  const part = await pub.request.get(videoSrc!, { headers: { Range: 'bytes=0-99' } });
  expect(part.status()).toBe(206);
  expect(part.headers()['content-range']).toMatch(/^bytes 0-99\/\d+$/);
  expect((await part.body()).length).toBe(100);
  // YouTube nhúng có sandbox
  await expect(body.locator('iframe')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  );
  await expect(body.locator('iframe')).toHaveAttribute('sandbox', /allow-scripts/);
  // Ảnh bìa = ảnh đầu tiên (không phải trang PDF), hiện ở danh sách Công đức
  const cover = await body.locator(':scope > img').first().getAttribute('src');
  await pub.goto('/tin-tuc?muc=cong-duc');
  await expect(
    pub.locator('article, li').filter({ hasText: title }).locator('img').first(),
  ).toHaveAttribute('src', cover!.replace(/\.(webp|jpg)$/, '-vua.$1'));

  // Xoá bài → ảnh, video, file gốc bị xoá khỏi R2
  const editorApi = await api();
  expect((await editorApi.post('/api/quan-tri/bai-viet/xoa', { form: { id } })).status()).toBe(200);
  for (const url of [cover!, videoSrc!, href!]) {
    expect((await pub.request.get(url)).status(), url).toBe(404);
  }
  expect(errors).toEqual([]);
  await editorApi.dispose();
  await pub.close();
  await page.context().close();
});

test('bài markdown cũ mở được trong trình soạn thảo, lưu lại thành HTML giữ nội dung', async ({
  browser,
}) => {
  const page = await adminPage(browser);
  await page.goto('/quan-tri/tin-tuc?muc=cong-duc');
  await page.getByRole('link', { name: 'Danh sách công đức tu bổ nhà thờ họ (mẫu)' }).click();
  await hydrated(page);
  const editor = page.getByTestId('o-soan');
  await expect(editor.locator('table')).toBeVisible();
  await expect(editor).toContainText('Nguyễn Mẫu Cường');
  await expect(page.locator('input[name="noi_dung"]')).toHaveValue(/<table/);
  await page.context().close();
});

test('tải file: server kiểm tra loại, dung lượng, nội dung; ảnh phải là ảnh thật', async () => {
  const ed = await api();
  const post = (qs: string, data: Buffer) =>
    ed.post(`/api/quan-tri/bai-viet/tep?${qs}`, {
      data,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  expect((await post('loai=exe&ten=a.exe', Buffer.from('MZ'))).status()).toBe(400);
  // Đuôi .pdf nhưng nội dung là HTML → từ chối, không để lại file
  const fake = await post('loai=pdf&ten=a.pdf', Buffer.from('<html><script>alert(1)</script>'));
  expect(fake.status()).toBe(400);
  expect((await fake.json()).message).toMatch(/không phải File PDF/);
  const ok = await post('loai=pdf&ten=van%20ban.pdf', Buffer.from('%PDF-1.4\n%%EOF'));
  expect(ok.status()).toBe(200);
  const body = (await ok.json()) as { url: string; name: string };
  expect(body.name).toBe('van ban.pdf');
  const anon = await pwRequest.newContext({ baseURL: BASE });
  const got = await anon.get(body.url);
  expect(got.headers()['content-type']).toBe('application/pdf');
  expect(got.headers()['content-disposition']).toMatch(/^attachment;/);
  // Ảnh giả
  const img = await ed.post('/api/quan-tri/bai-viet/anh', {
    multipart: {
      anh: { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') },
      anh_vua: { name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') },
    },
  });
  expect(img.status()).toBe(400);
  // Chưa đăng nhập
  expect(
    (
      await anon.post('/api/quan-tri/bai-viet/tep?loai=pdf&ten=a.pdf', {
        data: Buffer.from('%PDF-1.4'),
        // 'khach' = giả lập khách chưa đăng nhập (bỏ qua DEV_AUTH_EMAIL của .dev.vars)
        headers: { Origin: BASE, Accept: 'application/json', 'X-Dev-Auth-Email': 'khach' },
      })
    ).status(),
  ).toBe(401);
  await anon.dispose();
  await ed.dispose();
});

test('Sửa cây: đánh dấu một người đã mất, ngày mất, ảnh chân dung → hồ sơ công khai', async ({
  browser,
}) => {
  const page = await adminPage(browser);
  await page.goto('/quan-tri/sua-cay');
  // Cây (client:only) hiện = đã hydrate; CsvImport nằm trong khung "nâng cao" đóng sẵn nên chưa nạp
  await expect(page.locator('.tree-canvas [data-person]').first()).toBeVisible();
  await page.getByPlaceholder(/Tìm nhanh theo tên/).fill('mau');
  await page.getByRole('option').first().click();
  const section = page.getByTestId('khung-sua-cay');
  const form = section.getByTestId('khung-sua');
  const id = await form.locator('input[name="id"]').inputValue();
  // Giữ lại để trả về như cũ
  const before = (await (
    await page.request.get(`/api/quan-tri/thanh-vien/chi-tiet?id=${id}`)
  ).json()) as { person: Record<string, string | number | null> };

  await form.getByRole('radio', { name: 'Đã mất' }).check();
  await form.locator('input[name="ngay_mat"]').fill('17/02/2026');
  // Ô giỗ để trống → tự lấy theo ngày mất âm lịch mới (để nguyên giỗ cũ thì có cảnh báo "khác ngày mất")
  await form.locator('input[name="gio_ngay"]').fill('');
  await form.locator('input[name="gio_thang"]').fill('');
  await form.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(section.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  // Tải ảnh chân dung
  await section.locator('input[type="file"]').setInputFiles(samplePng('chan-dung.png'));
  await expect(section.locator('img').first()).toHaveAttribute('src', /^\/media\/persons\//);

  const pub = await browser.newPage();
  await pub.goto(`/thanh-vien/${id}`);
  await expect(pub.locator('main')).toContainText('17/02/2026');
  await expect(pub.locator('main')).toContainText('Ngày giỗ');

  // Trả lại như cũ
  const ed = await api();
  const p = before.person;
  await ed.post('/api/quan-tri/thanh-vien/xoa-anh', { form: { id } });
  expect(
    (
      await ed.post('/api/quan-tri/thanh-vien/sua-nhanh', {
        form: {
          id,
          con_song: String(p.conSong),
          ngay_mat: String(p.ngayMat ?? ''),
          ngay_mat_am: String(p.ngayMatAm ?? ''),
          gio_thang: String(p.gioThang ?? ''),
          gio_ngay: String(p.gioNgay ?? ''),
        },
      })
    ).status(),
  ).toBe(200);
  await ed.dispose();
  await pub.close();
  await page.context().close();
});
