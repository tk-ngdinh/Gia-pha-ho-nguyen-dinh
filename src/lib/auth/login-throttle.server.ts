// Đọc/ghi lần đăng nhập sai trong D1 (dùng chung mọi isolate của Worker).
import { and, eq, gt, inArray, lt } from 'drizzle-orm';

import type { Db } from '~/db/client';
import { loginFailures } from '~/db/schema';
import { hashIp } from '~/lib/ip-hash';
import { getIpHashSecret } from '~/lib/secrets.server';

import {
  combineLocks,
  lockStatus,
  LOOKBACK_MS,
  normalizeEmail,
  type LockStatus,
} from './login-throttle';

export interface ThrottleKeys {
  email: string;
  ip: string;
}

/** Khoá HMAC cho email và IP (không lưu email/IP thô trong bảng này). */
export async function throttleKeys(email: string, ip: string): Promise<ThrottleKeys> {
  const secret = getIpHashSecret();
  return {
    email: await hashIp(normalizeEmail(email), secret, 'dang-nhap-email'),
    ip: await hashIp(ip, secret, 'dang-nhap-ip'),
  };
}

export async function checkLoginLock(
  db: Db,
  keys: ThrottleKeys,
  now = Date.now(),
): Promise<LockStatus> {
  const rows = await db
    .select({ keyHash: loginFailures.keyHash, createdAt: loginFailures.createdAt })
    .from(loginFailures)
    .where(
      and(
        inArray(loginFailures.keyHash, [keys.email, keys.ip]),
        gt(loginFailures.createdAt, new Date(now - LOOKBACK_MS)),
      ),
    );
  const times = (key: string) =>
    rows.filter((r) => r.keyHash === key).map((r) => r.createdAt.getTime());
  return combineLocks(lockStatus(times(keys.email), now), lockStatus(times(keys.ip), now));
}

export async function recordLoginFailure(db: Db, keys: ThrottleKeys, now = new Date()) {
  await db.batch([
    db.insert(loginFailures).values([
      { kind: 'email', keyHash: keys.email, createdAt: now, updatedAt: now },
      { kind: 'ip', keyHash: keys.ip, createdAt: now, updatedAt: now },
    ]),
    // Dọn bản ghi cũ (> 1 ngày) để bảng không phình
    db
      .delete(loginFailures)
      .where(lt(loginFailures.createdAt, new Date(now.getTime() - 86_400_000))),
  ]);
}

/** Đăng nhập đúng: xoá các lần sai của TÀI KHOẢN (không xoá theo IP, để kẻ dò không tự mở khoá IP). */
export async function clearEmailFailures(db: Db, keys: ThrottleKeys) {
  await db.delete(loginFailures).where(eq(loginFailures.keyHash, keys.email));
}
