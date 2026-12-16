/// <reference types="astro/client" />

// Binding khai báo trong cloudflare.config.ts
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    MEDIA: R2Bucket;
    IP_HASH_SECRET?: string;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    /** Chỉ có ở bản không phải production */
    DEV_AUTH_EMAIL?: string;
    CF_ACCESS_CERTS_URL?: string;
  }
}

// Kiểu `Env` toàn cục mà @astrojs/cloudflare dùng (ExportedHandler<Env>).
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface Env extends Cloudflare.Env {}

declare namespace App {
  interface Locals {
    /** Người quản trị (chỉ có ở /quan-tri/*, /api/quan-tri/*): xác thực qua Cloudflare Access */
    // File khai báo toàn cục: không dùng `import type` ở đầu file (sẽ biến thành module)
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports
    user: import('./db/schema').User | null;
  }
}

// Bản dựng trình duyệt của mammoth (Word → HTML), cùng API với gói chính
declare module 'mammoth/mammoth.browser.js' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const mammoth: typeof import('mammoth');
  export default mammoth;
}
