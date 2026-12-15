// Ngữ cảnh chung cho handler quản trị.
import { env } from 'cloudflare:workers';

import { type Db, getDb } from '~/db/client';
import type { User } from '~/db/schema';
import { audit, type AuditEntry } from '~/lib/audit.server';
import { invalidate } from '~/lib/edge-cache.server';
import { HOME_CACHE_KEY } from '~/lib/content.server';

export interface AdminCtx {
  request: Request;
  url: URL;
  db: Db;
  media: R2Bucket;
  user: User;
  /** Đọc FormData một lần */
  form(): Promise<FormData>;
  audit(entry: Omit<AuditEntry, 'userId' | 'actorEmail'>): Promise<void>;
  /** Xoá cache trang chủ sau khi nội dung đổi */
  refreshPublicCache(): Promise<void>;
}

export type AdminHandler = (ctx: AdminCtx) => Promise<Response>;

export function createAdminCtx(request: Request, user: User): AdminCtx {
  const db = getDb();
  let formPromise: Promise<FormData> | null = null;
  return {
    request,
    url: new URL(request.url),
    db,
    media: env.MEDIA,
    user,
    form: () => (formPromise ??= request.formData()),
    audit: (entry) => audit(db, { ...entry, userId: user.id, actorEmail: user.email }),
    refreshPublicCache: () => invalidate(HOME_CACHE_KEY),
  };
}
