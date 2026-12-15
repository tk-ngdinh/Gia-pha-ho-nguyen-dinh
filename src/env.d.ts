/// <reference types="astro/client" />

// Binding khai báo trong cloudflare.config.ts
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
    IP_HASH_SECRET?: string;
    BETTER_AUTH_SECRET?: string;
  }
}

// Kiểu `Env` toàn cục mà @astrojs/cloudflare dùng (ExportedHandler<Env>).
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface Env extends Cloudflare.Env {}

declare namespace App {
  interface Locals {
    /** Người đăng nhập (chỉ có ở /quan-tri, /api/quan-tri, /dang-nhap, /api/auth) */
    // File khai báo toàn cục: không dùng `import type` ở đầu file (sẽ biến thành module)
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    user: import('./lib/auth/auth.server').SessionUser | null;
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    session: import('./lib/auth/auth.server').SessionData['session'] | null;
  }
}
