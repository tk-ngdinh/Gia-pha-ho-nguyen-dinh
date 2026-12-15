// Bảo mật trang quản trị (SPEC mục 6), chạy trên dữ liệu HƯ CẤU (pnpm db:reset → tài khoản mẫu
// trong scripts/seed/accounts.ts). Đăng nhập thật do Cloudflare Access lo; ở `astro dev` danh tính
// được giả lập bằng header X-Dev-Auth-Email (chỉ có hiệu lực khi DEV — unit test chứng minh
// production bỏ qua nó). Giá trị không có "@" = khách chưa đăng nhập.
import { type APIRequestContext, expect, request as pwRequest, test } from '@playwright/test';

import { SEED_ADMIN, SEED_EDITOR } from '../scripts/seed/accounts';
import { ADMIN_ROUTES } from '../src/lib/admin/route-table';

const BASE = 'http://localhost:4321';
const RUN = Date.now().toString(36);
const ANON = 'khach';

async function as(
  email: string,
  opts: { origin?: string | null; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {
    'X-Dev-Auth-Email': email,
    Accept: 'application/json',
    ...opts.headers,
  };
  if (opts.origin !== null) headers.Origin = opts.origin ?? BASE;
  return pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: headers, maxRedirects: 0 });
}

const callRoute = (
  ctx: APIRequestContext,
  key: string,
  method: 'GET' | 'POST',
  form: Record<string, string> = {},
) =>
  method === 'GET' ? ctx.get(`/api/quan-tri/${key}`) : ctx.post(`/api/quan-tri/${key}`, { form });

const ADMIN_PAGES = [
  '/quan-tri',
  '/quan-tri/cong-duc',
  '/quan-tri/mau-cong-duc.xlsx',
  '/quan-tri/thanh-vien',
  '/quan-tri/tai-khoan',
  '/quan-tri/nhat-ky',
];

const b64url = (s: string) => Buffer.from(s).toString('base64url');

test.describe.configure({ mode: 'serial' });

test('chưa đăng nhập: MỌI API quản trị và trang quản trị trả 401', async () => {
  const ctx = await as(ANON);
  for (const [key, spec] of Object.entries(ADMIN_ROUTES)) {
    const res = await callRoute(ctx, key, spec.method);
    expect(res.status(), `${spec.method} ${key} (${spec.label})`).toBe(401);
  }
  // Phương thức ghi khác cũng bị chặn trước khi tới handler
  for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
    const res = await ctx.fetch('/api/quan-tri/thanh-vien/luu', { method });
    expect(res.status(), method).toBe(401);
  }
  for (const path of ADMIN_PAGES) {
    const res = await ctx.get(path, { headers: { Accept: 'text/html' } });
    expect(res.status(), path).toBe(401);
    expect(res.headers()['cache-control']).toContain('no-store');
    expect(await res.text()).toContain('Cần đăng nhập');
  }
  // Trang công khai không cần đăng nhập
  expect((await ctx.get('/')).status()).toBe(200);
  await ctx.dispose();
});

test('JWT Cloudflare Access giả hoặc hỏng → 401 (JWT luôn được ưu tiên kiểm tra)', async () => {
  const header = (alg: string) => b64url(JSON.stringify({ alg, kid: 'kid-gia', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ email: SEED_ADMIN.email, aud: ['x'], exp: 9_999_999_999 }),
  );
  for (const token of [
    'gia.mao.token',
    `${header('none')}.${payload}.`,
    `${header('HS256')}.${payload}.${b64url('chu-ky')}`,
    `${header('RS256')}.${payload}.${b64url('chu-ky-gia')}`,
  ]) {
    // Kèm cả header giả lập của admin: có JWT thì JWT quyết định, sai là 401
    const ctx = await as(SEED_ADMIN.email, { headers: { 'Cf-Access-Jwt-Assertion': token } });
    expect((await ctx.get('/api/quan-tri/thanh-vien/tim?q=a')).status(), token).toBe(401);
    expect((await ctx.get('/quan-tri')).status(), token).toBe(401);
    await ctx.dispose();
  }
});

test('email hợp lệ nhưng không có trong bảng users → 403 và được ghi nhật ký', async () => {
  const stranger = `nguoi-la-${RUN}@vi-du.test`;
  const ctx = await as(stranger);
  expect((await ctx.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(403);
  const page = await ctx.get('/quan-tri', { headers: { Accept: 'text/html' } });
  expect(page.status()).toBe(403);
  expect(await page.text()).toContain('chưa được cấp quyền');
  await ctx.dispose();

  const admin = await as(SEED_ADMIN.email);
  const log = await (await admin.get('/quan-tri/nhat-ky?muc=auth')).text();
  expect(log).toContain(`${stranger}: bị từ chối vào`);
  await admin.dispose();
});

test('biên tập viên gọi thẳng API quản lý tài khoản nhận 403', async () => {
  const ctx = await as(SEED_EDITOR.email);
  const adminKeys = Object.entries(ADMIN_ROUTES).filter(([, s]) => s.role === 'admin');
  expect(adminKeys.length).toBeGreaterThanOrEqual(4);
  for (const [key, spec] of adminKeys) {
    const res = await callRoute(ctx, key, spec.method, {
      user_id: '00000000-0000-4000-8000-000000000000',
      email: `x-${RUN}@vi-du.test`,
    });
    expect(res.status(), key).toBe(403);
  }
  // Trang tài khoản: chuyển về tổng quan kèm thông báo
  const page = await ctx.get('/quan-tri/tai-khoan');
  expect(page.status()).toBe(303);
  expect(page.headers().location).toContain('khong-du-quyen');
  // Quyền biên tập vẫn dùng được
  expect((await ctx.get('/api/quan-tri/thanh-vien/tim?q=mau')).status()).toBe(200);
  const home = await ctx.get('/quan-tri');
  expect(home.status()).toBe(200);
  expect(home.headers()['x-robots-tag']).toContain('noindex');
  expect(home.headers()['cache-control']).toContain('no-store');
  await ctx.dispose();
});

test('CSRF: request ghi khác nguồn bị từ chối (403), kể cả đã đăng nhập', async () => {
  const variants: Record<string, Record<string, string>> = {
    'Origin lạ': { Origin: 'https://ke-gia-mao.example' },
    'Origin null': { Origin: 'null' },
    'Sec-Fetch-Site cross-site, không Origin': { 'Sec-Fetch-Site': 'cross-site' },
  };
  for (const [name, headers] of Object.entries(variants)) {
    const evil = await as(SEED_ADMIN.email, { origin: null, headers });
    for (const [path, method] of [
      ['/api/quan-tri/su-kien/luu', 'POST'],
      ['/api/quan-tri/thanh-vien/xoa', 'DELETE'],
      ['/api/quan-tri/tai-khoan/khoa', 'PATCH'],
      ['/api/quan-tri/tai-khoan/tao', 'POST'],
      ['/api/lien-he', 'POST'],
    ] as const) {
      const res = await evil.fetch(path, { method, form: { tieu_de: 'x' } });
      expect(res.status(), `${name}: ${method} ${path}`).toBe(403);
    }
    await evil.dispose();
  }
  // Không Origin, không Sec-Fetch-Site (công cụ dòng lệnh) cũng bị từ chối
  const bare = await as(SEED_ADMIN.email, { origin: null });
  expect(
    (await bare.post('/api/quan-tri/tai-khoan/tao', { form: { email: 'a@b.c' } })).status(),
  ).toBe(403);
  await bare.dispose();
  // Cùng nguồn thì qua
  const good = await as(SEED_ADMIN.email);
  expect((await good.get('/api/quan-tri/thanh-vien/tim?q=mau')).status()).toBe(200);
  await good.dispose();
});

test('tài khoản: thêm email, đổi vai trò, khoá (403 ngay), mở khoá; nhật ký ghi email', async () => {
  const admin = await as(SEED_ADMIN.email);
  const email = `thu-${RUN}@vi-du.test`;
  const user = await as(email);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(403);

  const add = (form: Record<string, string>) => admin.post('/api/quan-tri/tai-khoan/tao', { form });
  expect((await add({ email: 'khong-phai-email', vai_tro: 'editor' })).status()).toBe(400);
  expect((await add({ email: email.toUpperCase(), vai_tro: 'editor' })).status()).toBe(200);
  expect((await add({ email, vai_tro: 'editor' })).status()).toBe(409);

  // Đã có trong bảng users → vào được với quyền biên tập
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(200);
  expect((await user.get('/quan-tri/tai-khoan')).status()).toBe(303);

  const list = await (await admin.get('/quan-tri/tai-khoan')).text();
  const userId = list.match(
    new RegExp(`${email.replace(/[.]/g, '\\.')}[\\s\\S]*?name="user_id" value="([0-9a-f-]{36})"`),
  )?.[1];
  expect(userId).toBeTruthy();
  const post = (key: string, form: Record<string, string>) =>
    admin.post(`/api/quan-tri/tai-khoan/${key}`, { form: { user_id: userId!, ...form } });

  expect((await post('doi-vai-tro', { vai_tro: 'admin' })).status()).toBe(200);
  expect((await user.get('/quan-tri/tai-khoan')).status()).toBe(200);
  // Không tự khoá / tự đổi vai trò được
  const self = (key: string, form: Record<string, string> = {}) =>
    user.post(`/api/quan-tri/tai-khoan/${key}`, { form: { user_id: userId!, ...form } });
  expect((await self('khoa')).status()).toBe(400);
  expect((await self('doi-vai-tro', { vai_tro: 'editor' })).status()).toBe(400);
  expect((await post('doi-vai-tro', { vai_tro: 'editor' })).status()).toBe(200);

  // Khoá: có hiệu lực ngay ở request kế tiếp
  expect((await post('khoa', {})).status()).toBe(200);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(403);
  expect((await post('mo-khoa', {})).status()).toBe(200);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(200);

  const log = await (await admin.get('/quan-tri/nhat-ky?muc=user')).text();
  for (const label of ['thêm tài khoản', 'đổi vai trò', 'khoá tài khoản', 'mở khoá tài khoản'])
    expect(log).toContain(`${SEED_ADMIN.email}: ${label}`);

  await admin.dispose();
  await user.dispose();
});

test('tài khoản: xoá hẳn chỉ khi đã khoá, hỏi lại bằng hộp trong trang; nhắc policy Access', async ({
  browser,
}) => {
  const admin = await as(SEED_ADMIN.email);
  const editor = await as(SEED_EDITOR.email);
  const email = `xoa-${RUN}@vi-du.test`;
  expect(
    (
      await admin.post('/api/quan-tri/tai-khoan/tao', { form: { email, vai_tro: 'editor' } })
    ).status(),
  ).toBe(200);
  const list = await (await admin.get('/quan-tri/tai-khoan')).text();
  const userId = list.match(
    new RegExp(`${email.replace(/[.]/g, '\\.')}[\\s\\S]*?name="user_id" value="([0-9a-f-]{36})"`),
  )?.[1];
  expect(userId).toBeTruthy();
  const del = (ctx: APIRequestContext) =>
    ctx.post('/api/quan-tri/tai-khoan/xoa', { form: { user_id: userId! } });
  // Chưa khoá → server từ chối; biên tập viên không có quyền
  expect((await del(admin)).status()).toBe(400);
  expect((await del(editor)).status()).toBe(403);

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'X-Dev-Auth-Email': SEED_ADMIN.email },
  });
  const page = await context.newPage();
  // Không được dùng alert/confirm của trình duyệt
  page.on('dialog', (d) => {
    throw new Error(`Không được dùng hộp ${d.type()} của trình duyệt`);
  });
  await page.goto('/quan-tri/tai-khoan');
  await expect(page.getByTestId('nhac-policy')).toContainText(
    'Zero Trust → Access controls → Policies → Quan tri vien',
  );
  const row = page.getByRole('row').filter({ hasText: email });
  await expect(row.getByRole('button', { name: /^Xoá/ })).toHaveCount(0); // chưa khoá: không có nút

  expect(
    (await admin.post('/api/quan-tri/tai-khoan/khoa', { form: { user_id: userId! } })).status(),
  ).toBe(200);
  await page.reload();
  const delBtn = row.getByRole('button', { name: `Xoá ${email}` });
  await expect(delBtn).toBeVisible();

  // Huỷ: không xoá gì
  await delBtn.click();
  const dialog = page.getByRole('dialog', { name: 'Xoá hẳn tài khoản?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(email);
  await expect(dialog).toContainText('Không hoàn tác được');
  await expect(dialog).toContainText('Quan tri vien');
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();
  await expect(delBtn).toBeFocused();
  await expect(row).toHaveCount(1);

  // Xoá hẳn
  await delBtn.click();
  await dialog.getByRole('button', { name: 'Xoá hẳn' }).click();
  await expect(page).toHaveURL(/tb=da-xoa-tai-khoan/);
  await expect(
    page
      .getByRole('status')
      .or(page.getByText(/Đã xoá tài khoản/))
      .first(),
  ).toContainText('Nhớ gỡ email');
  await expect(page.getByRole('row').filter({ hasText: email })).toHaveCount(0);

  // Không xoá lần nữa được; nhật ký ghi lại
  expect((await del(admin)).status()).toBe(404);
  const log = await (await admin.get('/quan-tri/nhat-ky?muc=user')).text();
  expect(log).toContain(`${SEED_ADMIN.email}: xoá tài khoản`);

  await context.close();
  await admin.dispose();
  await editor.dispose();
});

test('ghi chú nội bộ không bao giờ công khai; liên lạc theo show_contact', async () => {
  const admin = await as(SEED_ADMIN.email);
  const note = `E2E-NOTE-${RUN}`;
  const phone = `0900${RUN.slice(-4)}`;
  const base = {
    ho_ten: 'Nguyễn Mẫu Kiểm Thử',
    gioi_tinh: 'male',
    doi: '9',
    con_song: 'con-song',
    trong_ho: '1',
    dien_thoai: phone,
    dia_chi: 'Xóm Mẫu',
    ghi_chu_noi_bo: note,
  };
  const res = await admin.post('/api/quan-tri/thanh-vien/luu', {
    form: { ...base, hien_lien_lac: '1' },
  });
  expect(res.status()).toBe(200);
  const id = String((await res.json()).redirect).match(/[0-9a-f-]{36}/)![0];

  const anon = await as(ANON);
  // show_contact bật: điện thoại, địa chỉ hiện công khai; ghi chú nội bộ thì không
  let html = await (await anon.get(`/thanh-vien/${id}`)).text();
  expect(html).toContain(phone);
  expect(html).toContain('Xóm Mẫu');
  expect(html).not.toContain(note);
  // Người đã đăng nhập xem trang công khai cũng không thấy ghi chú nội bộ
  expect(await (await admin.get(`/thanh-vien/${id}`)).text()).not.toContain(note);
  expect(await (await admin.get(`/quan-tri/thanh-vien/${id}`)).text()).toContain(note);

  // show_contact tắt: ẩn liên lạc
  expect(
    (await admin.post('/api/quan-tri/thanh-vien/luu', { form: { ...base, id } })).status(),
  ).toBe(200);
  html = await (await anon.get(`/thanh-vien/${id}`)).text();
  expect(html).not.toContain(phone);
  expect(html).not.toContain('Xóm Mẫu');
  expect(html).not.toContain(note);

  expect((await admin.post('/api/quan-tri/thanh-vien/xoa', { form: { id } })).status()).toBe(200);
  await anon.dispose();
  await admin.dispose();
});

test('bản sao lưu dưới private/ không tải được qua /media', async () => {
  const anon = await as(ANON);
  expect((await anon.get('/media/private/sao-luu/x.json')).status()).toBe(404);
  await anon.dispose();
});
