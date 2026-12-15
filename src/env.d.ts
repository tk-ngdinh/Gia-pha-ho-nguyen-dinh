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
