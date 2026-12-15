// Better Auth trong Worker: D1 qua Drizzle, tuỳ chọn chung ở options.ts.
// Không mở route `/api/auth/*` mặc định của Better Auth: mọi thao tác đi qua route riêng
// (src/pages/api/auth/*) để luôn có giới hạn đăng nhập + audit log.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

import { getDb } from '~/db/client';
import * as schema from '~/db/schema';
import { getAuthSecret } from '~/lib/secrets.server';

import { authOptions } from './options';

function createAuth(origin: string) {
  return betterAuth(
    authOptions({
      database: drizzleAdapter(getDb(), { provider: 'sqlite', schema }),
      secret: getAuthSecret(),
      baseURL: origin,
      // Production luôn https (workers.dev / tên miền riêng); `astro dev` chạy http://localhost
      secure: origin.startsWith('https:'),
    }),
  );
}

export type Auth = ReturnType<typeof createAuth>;
const byOrigin = new Map<string, Auth>();

/** Một instance cho mỗi origin (workers.dev hay tên miền riêng đều chạy được). */
export function getAuth(request: Request): Auth {
  const origin = new URL(request.url).origin;
  let auth = byOrigin.get(origin);
  if (!auth) {
    auth = createAuth(origin);
    byOrigin.set(origin, auth);
  }
  return auth;
}

export type SessionData = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
export type SessionUser = SessionData['user'];

/** Đọc phiên từ cookie; trả kèm Set-Cookie khi Better Auth gia hạn phiên. */
export async function readSession(request: Request) {
  const { headers, response } = await getAuth(request).api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  return { data: response, setCookie: headers.getSetCookie() };
}

/** Địa chỉ IP người gọi (Cloudflare đặt CF-Connecting-IP, client không giả được ở production). */
export function clientIp(request: Request, fallback?: string): string {
  return request.headers.get('CF-Connecting-IP') ?? fallback ?? 'khong-ro';
}
