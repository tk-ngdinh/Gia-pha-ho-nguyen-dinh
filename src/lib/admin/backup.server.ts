// Sao lưu toàn bộ DB ra JSON (SPEC mục 6). KHÔNG chứa mã IP băm (không có mật khẩu nào để lộ:
// đăng nhập do Cloudflare Access lo). Bản sao lưu tự động trước khi nhập CSV đè lưu ở R2 dưới `private/` — route /media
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
  posts,
  siteSettings,
  users,
} from '~/db/schema';

export const BACKUP_PREFIX = 'private/sao-luu/';
export const BACKUP_FORMAT = 'gia-pha-nguyen-dinh/sao-luu';

export async function buildBackup(db: Db, reason: string) {
  const [p, m, al, ph, ev, ps, cm, ss, us, au] = await db.batch([
    db.select().from(persons),
    db.select().from(marriages),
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
    db.select().from(users),
    db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(5000),
  ]);
  return {
    format: BACKUP_FORMAT,
    // v3: bỏ bảng công đức riêng (đợt công đức thành bài viết), posts có body_format
    version: 3,
    createdAt: new Date().toISOString(),
    reason,
    counts: {
      persons: p.length,
      marriages: m.length,
      albums: al.length,
      photos: ph.length,
      events: ev.length,
      posts: ps.length,
    },
    tables: {
      persons: p,
      marriages: m,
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
