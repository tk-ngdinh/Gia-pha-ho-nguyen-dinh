// Phản hồi chung cho route ghi: form thường (không JS) → 303 hoặc trang lỗi đơn giản;
// gọi bằng fetch (Accept: application/json) → JSON { ok, message, redirect, ... }.

const NO_STORE = { 'Cache-Control': 'no-store' };

export function wantsJson(request: Request): boolean {
  return (request.headers.get('Accept') ?? '').includes('application/json');
}

export function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE, ...headers },
  });
}

/** Thành công: chuyển về `redirect` (đã là đường dẫn nội bộ an toàn). */
export function done(
  request: Request,
  redirect: string,
  extra: Record<string, unknown> = {},
  headers?: Headers,
): Response {
  if (wantsJson(request)) {
    const res = json({ ok: true, redirect, ...extra });
    headers?.forEach((v, k) => res.headers.append(k, v));
    return res;
  }
  const res = new Response(null, { status: 303, headers: { Location: redirect, ...NO_STORE } });
  headers?.forEach((v, k) => res.headers.append(k, v));
  return res;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Lỗi: JSON cho fetch; trang HTML ngắn (có nút quay lại, giữ nguyên dữ liệu đã nhập) cho form thường. */
export function fail(
  request: Request,
  status: number,
  message: string,
  extra: Record<string, unknown> = {},
): Response {
  if (wantsJson(request)) return json({ ok: false, message, ...extra }, status);
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Chưa lưu được</title><style>body{font:19px/1.6 system-ui,sans-serif;background:#FBF7EF;color:#2b1d14;max-width:40rem;margin:3rem auto;padding:0 1rem}a,button{display:inline-block;min-height:48px;padding:.6rem 1.2rem;border-radius:.6rem;background:#8B1E1E;color:#fff;border:0;font:inherit;text-decoration:none;cursor:pointer}</style></head><body><h1>Chưa lưu được</h1><p role="alert">${escapeHtml(message)}</p><button type="button" onclick="history.back()">Quay lại sửa</button></body></html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE },
  });
}

/** 401/403 cho API (luôn JSON) */
export const unauthorized = () => json({ ok: false, message: 'Cần đăng nhập.' }, 401);
export const forbidden = (message = 'Tài khoản không đủ quyền thực hiện thao tác này.') =>
  json({ ok: false, message }, 403);
