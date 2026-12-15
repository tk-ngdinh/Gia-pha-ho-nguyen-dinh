// Sao lưu toàn bộ DB ra JSON (SPEC mục 6). KHÔNG chứa mật khẩu (chuỗi băm), phiên đăng nhập,
// mã IP băm. Bản sao lưu tự động trước khi nhập CSV đè lưu ở R2 dưới `private/` — route /media
// không bao giờ phục vụ tiền tố này; chỉ tải qua /api/quan-tri/sao-luu/tai (cần đăng nhập).
import { desc } from 'drizzle-orm';

import type { Db } from '~/db/client';
import {
  albums,
  auditLog,
  contactMessages,
  events,
  marriages,
  persons,
  photos,
  poems,
  posts,
  siteSettings,
  user,
} from '~/db/schema';

export const BACKUP_PREFIX = 'private/sao-luu/';
export const BACKUP_FORMAT = 'gia-pha-nguyen-dinh/sao-luu';

export async function buildBackup(db: Db, reason: string) {
  const [p, m, po, al, ph, ev, ps, cm, ss, us, au] = await db.batch([
    db.select().from(persons),
    db.select().from(marriages),
    db.select().from(poems),
    db.select().from(albums),
    db.select().from(photos),
    db.select().from(events),
    db.select().from(posts),
    db
      .select({
        id: contactMessages.id,
        name: contactMessages.name,
        contact: contactMessages.contact,
        message: contactMessages.message,
        isRead: contactMessages.isRead,
        createdAt: contactMessages.createdAt,
      })
      .from(contactMessages),
    db.select().from(siteSettings),
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        banned: user.banned,
        createdAt: user.createdAt,
      })
      .from(user),
    db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(5000),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: 1,
    createdAt: new Date().toISOString(),
    reason,
    counts: {
      persons: p.length,
      marriages: m.length,
      poems: po.length,
      albums: al.length,
      photos: ph.length,
      events: ev.length,
      posts: ps.length,
    },
    tables: {
      persons: p,
      marriages: m,
      poems: po,
      albums: al,
      photos: ph,
      events: ev,
      posts: ps,
      contactMessages: cm,
      siteSettings: ss,
      users: us,
      auditLog: au,
    },
  };
}

/** Tên file an toàn, ví dụ `2026-12-15T09-30-00Z-truoc-nhap-csv.json` */
export function backupKey(reason: string, now = new Date()) {
  const stamp = now
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
    .replace(/:/g, '-');
  return `${BACKUP_PREFIX}${stamp}-${reason}.json`;
}

export const isBackupKey = (key: string) =>
  key.startsWith(BACKUP_PREFIX) &&
  /^[a-z0-9/._-]+$/i.test(key) &&
  !key.includes('..') &&
  key.endsWith('.json');
