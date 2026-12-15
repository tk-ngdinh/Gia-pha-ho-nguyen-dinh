// Bảo mật trang quản trị (SPEC mục 6), chạy trên dữ liệu HƯ CẤU (pnpm db:reset → tài khoản mẫu
// trong scripts/seed/accounts.ts). Mỗi nhóm test dùng một IP giả riêng (CF-Connecting-IP) để
// khoá theo IP của test này không ảnh hưởng test khác.
import { type APIRequestContext, expect, request as pwRequest, test } from '@playwright/test';

import { SEED_ADMIN, SEED_EDITOR } from '../scripts/seed/accounts';
import { ADMIN_ROUTES, OTHER_AUTH_WRITE_ROUTES } from '../src/lib/admin/route-table';

const BASE = 'http://localhost:4321';
const RUN = Date.now().toString(36);
let ipCounter = Math.floor(Math.random() * 60_000);
/** IP dải thử nghiệm (198.18.0.0/15, RFC 2544), mỗi lần gọi một IP mới. */
const freshIp = () => {
  const n = ipCounter++ % 65_536;
  return `198.18.${n >> 8}.${n & 255}`;
};

async function client(opts: { ip?: string; origin?: string | null } = {}) {
  const headers: Record<string, string> = {
    'CF-Connecting-IP': opts.ip ?? freshIp(),
    Accept: 'application/json',
  };
  if (opts.origin !== null) headers.Origin = opts.origin ?? BASE;
  return pwRequest.newContext({ baseURL: BASE, extraHTTPHeaders: headers, maxRedirects: 0 });
}

async function login(ctx: APIRequestContext, email: string, password: string) {
  const res = await ctx.post('/api/auth/dang-nhap', { form: { email, password } });
  return {
    status: res.status(),
    body: (await res.json().catch(() => null)) as Record<string, unknown> | null,
    res,
  };
}

async function loggedIn(email: string, password: string) {
  const ctx = await client();
  const r = await login(ctx, email, password);
  expect(r.status, `đăng nhập ${email}`).toBe(200);
  return ctx;
}

const callRoute = (
  ctx: APIRequestContext,
  key: string,
  method: 'GET' | 'POST',
  form: Record<string, string> = {},
) =>
  method === 'GET' ? ctx.get(`/api/quan-tri/${key}`) : ctx.post(`/api/quan-tri/${key}`, { form });

test.describe.configure({ mode: 'serial' });

test('chưa đăng nhập: MỌI API quản trị và API ghi của tài khoản trả 401', async () => {
  const ctx = await client();
  for (const [key, spec] of Object.entries(ADMIN_ROUTES)) {
    const res = await callRoute(ctx, key, spec.method);
    expect(res.status(), `${spec.method} ${key} (${spec.label})`).toBe(401);
  }
  for (const path of OTHER_AUTH_WRITE_ROUTES) {
    expect((await ctx.post(path, { form: {} })).status(), path).toBe(401);
  }
  // Phương thức ghi khác cũng bị chặn trước khi tới handler
  for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
    const res = await ctx.fetch('/api/quan-tri/thanh-vien/luu', { method });
    expect(res.status(), method).toBe(401);
  }
  // Trang quản trị chuyển sang trang đăng nhập
  for (const path of [
    '/quan-tri',
    '/quan-tri/thanh-vien',
    '/quan-tri/tai-khoan',
    '/quan-tri/nhat-ky',
  ]) {
    const res = await ctx.get(path);
    expect(res.status(), path).toBe(303);
    expect(res.headers().location).toContain('/dang-nhap');
  }
  await ctx.dispose();
});

test('biên tập viên gọi thẳng API quản lý tài khoản nhận 403', async () => {
  const ctx = await loggedIn(SEED_EDITOR.email, SEED_EDITOR.password);
  const adminKeys = Object.entries(ADMIN_ROUTES).filter(([, s]) => s.role === 'admin');
  expect(adminKeys.length).toBeGreaterThanOrEqual(5);
  for (const [key, spec] of adminKeys) {
    const res = await callRoute(ctx, key, spec.method, {
      user_id: '00000000-0000-4000-8000-000000000000',
    });
    expect(res.status(), `${key}`).toBe(403);
  }
  // Trang tài khoản: chuyển về tổng quan kèm thông báo
  const page = await ctx.get('/quan-tri/tai-khoan');
  expect(page.status()).toBe(303);
  expect(page.headers().location).toContain('khong-du-quyen');
  // Quyền biên tập vẫn dùng được
  expect((await ctx.get('/api/quan-tri/thanh-vien/tim?q=mau')).status()).toBe(200);
  await ctx.dispose();
});

test('CSRF: request ghi khác nguồn bị từ chối (403), kể cả đã đăng nhập', async () => {
  const good = await loggedIn(SEED_ADMIN.email, SEED_ADMIN.password);
  const state = await good.storageState();
  const ip = freshIp();
  const variants: Record<string, Record<string, string>> = {
    'Origin lạ': { Origin: 'https://ke-gia-mao.example' },
    'Origin null': { Origin: 'null' },
    'Sec-Fetch-Site cross-site, không Origin': { 'Sec-Fetch-Site': 'cross-site' },
  };
  for (const [name, headers] of Object.entries(variants)) {
    const evil = await pwRequest.newContext({
      baseURL: BASE,
      storageState: state,
      extraHTTPHeaders: { 'CF-Connecting-IP': ip, Accept: 'application/json', ...headers },
      maxRedirects: 0,
    });
    for (const [path, method] of [
      ['/api/quan-tri/su-kien/luu', 'POST'],
      ['/api/quan-tri/thanh-vien/xoa', 'DELETE'],
      ['/api/quan-tri/tai-khoan/khoa', 'PATCH'],
      ['/api/auth/dang-xuat', 'POST'],
      ['/api/auth/dang-nhap', 'POST'],
      ['/api/lien-he', 'POST'],
    ] as const) {
      const res = await evil.fetch(path, { method, form: { tieu_de: 'x' } });
      expect(res.status(), `${name}: ${method} ${path}`).toBe(403);
    }
    await evil.dispose();
  }
  // Không Origin, không Sec-Fetch-Site (công cụ dòng lệnh) cũng bị từ chối
  const bare = await client({ origin: null });
  expect(
    (await bare.post('/api/auth/dang-nhap', { form: { email: 'a@b.c', password: 'x' } })).status(),
  ).toBe(403);
  await bare.dispose();
  // Cùng nguồn thì qua
  expect((await good.get('/api/quan-tri/thanh-vien/tim?q=mau')).status()).toBe(200);
  await good.dispose();
});

test('cookie phiên: HttpOnly, SameSite=Lax, hết hạn 30 ngày', async () => {
  const ctx = await client();
  const r = await login(ctx, SEED_ADMIN.email, SEED_ADMIN.password);
  expect(r.status).toBe(200);
  const cookie =
    r.res
      .headersArray()
      .find((h) => h.name.toLowerCase() === 'set-cookie' && h.value.includes('session_token'))
      ?.value ?? '';
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toMatch(/Max-Age=2592000/);
  await ctx.dispose();
});

test('sai email hay sai mật khẩu: cùng một thông báo; sai 5 lần thì khoá 15 phút', async () => {
  const ip = freshIp();
  const ctx = await client({ ip });
  const wrongEmail = await login(ctx, `khong-co-${RUN}@vi-du.test`, 'mat-khau-bat-ky-123');
  const wrongPass = await login(ctx, SEED_EDITOR.email, 'mat-khau-sai-hoan-toan');
  expect(wrongEmail.status).toBe(401);
  expect(wrongPass.status).toBe(401);
  expect(wrongEmail.body?.message).toBe(wrongPass.body?.message);
  await ctx.dispose();

  // Khoá theo TÀI KHOẢN: 5 lần sai (từ nhiều IP) → lần đúng cũng bị chặn
  const target = `khoa-${RUN}@vi-du.test`;
  for (let i = 0; i < 5; i++) {
    const c = await client();
    expect((await login(c, target, `sai-lan-thu-${i}-abc`)).status).toBe(401);
    await c.dispose();
  }
  const c6 = await client();
  const locked = await login(c6, target, 'sai-lan-thu-6-abc');
  expect(locked.status).toBe(429);
  expect(String(locked.body?.message)).toContain('15 phút');
  await c6.dispose();

  // Khoá theo IP: 5 lần sai với các email khác nhau từ cùng IP → mật khẩu ĐÚNG từ IP đó cũng bị chặn
  const badIp = freshIp();
  const fromBadIp = await client({ ip: badIp });
  for (let i = 0; i < 5; i++) {
    expect(
      (await login(fromBadIp, `do-${i}-${RUN}@vi-du.test`, 'mat-khau-do-tim-123')).status,
    ).toBe(401);
  }
  expect((await login(fromBadIp, SEED_ADMIN.email, SEED_ADMIN.password)).status).toBe(429);
  await fromBadIp.dispose();
  // IP khác vẫn đăng nhập được tài khoản đó
  const other = await client();
  expect((await login(other, SEED_ADMIN.email, SEED_ADMIN.password)).status).toBe(200);
  await other.dispose();
});

test('mật khẩu tạm: buộc đổi; đổi/đặt lại mật khẩu và khoá tài khoản huỷ mọi phiên', async () => {
  const admin = await loggedIn(SEED_ADMIN.email, SEED_ADMIN.password);
  const email = `thu-${RUN}@vi-du.test`;
  const temp1 = `tam-thoi-${RUN}-a1`;

  // Mật khẩu dưới 10 ký tự bị từ chối
  expect(
    (
      await admin.post('/api/quan-tri/tai-khoan/tao', {
        form: { ten: 'Thử', email, vai_tro: 'editor', mat_khau: 'ngan123' },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await admin.post('/api/quan-tri/tai-khoan/tao', {
        form: { ten: 'Thử nghiệm', email, vai_tro: 'editor', mat_khau: temp1 },
      })
    ).status(),
  ).toBe(200);

  // Đăng nhập bằng mật khẩu tạm → chỉ được đổi mật khẩu
  const user = await client();
  const first = await login(user, email, temp1);
  expect(first.status).toBe(200);
  expect(first.body?.redirect).toBe('/quan-tri/doi-mat-khau');
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(403);
  const page = await user.get('/quan-tri/thanh-vien');
  expect(page.status()).toBe(303);
  expect(page.headers().location).toBe('/quan-tri/doi-mat-khau');

  // Một phiên thứ hai (máy khác) của cùng người
  const otherDevice = await client();
  expect((await login(otherDevice, email, temp1)).status).toBe(200);

  const newPass = `mat-khau-rieng-${RUN}`;
  expect(
    (
      await user.post('/api/auth/doi-mat-khau', {
        form: { mat_khau_cu: temp1, mat_khau_moi: 'ngan', nhap_lai: 'ngan' },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await user.post('/api/auth/doi-mat-khau', {
        form: { mat_khau_cu: temp1, mat_khau_moi: newPass, nhap_lai: newPass },
      })
    ).status(),
  ).toBe(200);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(200);
  // Đổi mật khẩu → phiên ở máy kia bị huỷ
  expect((await otherDevice.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(401);

  // Admin đặt lại mật khẩu → phiên hiện tại bị huỷ, lần sau lại buộc đổi
  const list = await (await admin.get('/quan-tri/tai-khoan')).text();
  const userId = list.match(
    new RegExp(`${email.replace(/[.]/g, '\\.')}[\\s\\S]*?name="user_id" value="([0-9a-f-]{36})"`),
  )?.[1];
  expect(userId).toBeTruthy();
  const temp2 = `tam-thoi-${RUN}-b2`;
  expect(
    (
      await admin.post('/api/quan-tri/tai-khoan/dat-lai-mat-khau', {
        form: { user_id: userId!, mat_khau: temp2 },
      })
    ).status(),
  ).toBe(200);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(401);
  const again = await login(user, email, temp2);
  expect(again.body?.redirect).toBe('/quan-tri/doi-mat-khau');

  // Khoá tài khoản → phiên bị huỷ ngay, không đăng nhập lại được
  expect(
    (await admin.post('/api/quan-tri/tai-khoan/khoa', { form: { user_id: userId! } })).status(),
  ).toBe(200);
  expect((await user.get('/api/quan-tri/thanh-vien/tim?q=a')).status()).toBe(401);
  const banned = await login(await client(), email, temp2);
  expect(banned.status).toBe(403);

  // Nhật ký ghi đủ các thao tác
  const log = await (await admin.get('/quan-tri/nhat-ky?muc=user')).text();
  for (const label of ['khoá tài khoản', 'đặt lại mật khẩu', 'thêm tài khoản', 'đổi mật khẩu'])
    expect(log).toContain(label);
  const authLog = await (await admin.get('/quan-tri/nhat-ky?muc=auth')).text();
  for (const label of ['đăng nhập thành công', 'đăng nhập SAI', 'đăng nhập bị chặn'])
    expect(authLog).toContain(label);

  await admin.dispose();
  await user.dispose();
  await otherDevice.dispose();
});

test('ghi chú nội bộ không bao giờ công khai; liên lạc chỉ người đã đăng nhập thấy', async () => {
  const admin = await loggedIn(SEED_ADMIN.email, SEED_ADMIN.password);
  const note = `E2E-NOTE-${RUN}`;
  const phone = `0900${RUN.slice(-4)}`;
  const res = await admin.post('/api/quan-tri/thanh-vien/luu', {
    form: {
      ho_ten: 'Nguyễn Mẫu Kiểm Thử',
      gioi_tinh: 'male',
      doi: '9',
      con_song: 'con-song',
      trong_ho: '1',
      dien_thoai: phone,
      dia_chi: 'Xóm Mẫu',
      ghi_chu_noi_bo: note,
      hien_lien_lac: '1',
    },
  });
  expect(res.status()).toBe(200);
  const id = String((await res.json()).redirect).match(/[0-9a-f-]{36}/)![0];

  const anon = await client();
  const publicHtml = await (await anon.get(`/thanh-vien/${id}`)).text();
  expect(publicHtml).not.toContain(note);
  expect(publicHtml).not.toContain(phone);
  expect(publicHtml).not.toContain('Xóm Mẫu');

  const asAdmin = await admin.get(`/thanh-vien/${id}`);
  const adminPublicHtml = await asAdmin.text();
  expect(adminPublicHtml).toContain(phone);
  expect(adminPublicHtml).not.toContain(note);
  expect(asAdmin.headers()['cache-control']).toContain('no-store');
  expect(await (await admin.get(`/quan-tri/thanh-vien/${id}`)).text()).toContain(note);

  expect((await admin.post('/api/quan-tri/thanh-vien/xoa', { form: { id } })).status()).toBe(200);
  await anon.dispose();
  await admin.dispose();
});

test('bản sao lưu dưới private/ không tải được qua /media', async () => {
  const anon = await client();
  expect((await anon.get('/media/private/sao-luu/x.json')).status()).toBe(404);
  await anon.dispose();
});
