// @ts-check
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    // Ảnh đã được nén ở trình duyệt trước khi tải lên R2 → không cần biến đổi ảnh.
    imageService: 'passthrough',
  }),
  // Không dùng Astro sessions (Better Auth tự quản lý phiên trong D1) → không cần KV.
  session: false,
  // CSRF: Astro từ chối form POST khác nguồn; middleware (src/middleware.ts) còn kiểm tra
  // Origin cho MỌI request ghi (kể cả JSON, PUT/PATCH/DELETE).
  security: { checkOrigin: true },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
});
