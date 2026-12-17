// @ts-check
import { fileURLToPath } from 'node:url';

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

/** Chỉ thị `client:interaction` (src/lib/client-interaction.ts): hydrate island khi người dùng chạm/gõ. */
/** @type {import('astro').AstroIntegration} */
const interactionDirective = {
  name: 'client-interaction',
  hooks: {
    'astro:config:setup': ({ addClientDirective }) => {
      addClientDirective({
        name: 'interaction',
        entrypoint: fileURLToPath(new URL('./src/lib/client-interaction.ts', import.meta.url)),
      });
    },
  },
};

export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    // Ảnh đã được nén ở trình duyệt trước khi tải lên R2 → không cần biến đổi ảnh.
    imageService: 'passthrough',
  }),
  // Không dùng Astro sessions (đăng nhập do Cloudflare Access lo) → không cần KV.
  session: false,
  // CSRF: Astro từ chối form POST khác nguồn; middleware (src/middleware.ts) còn kiểm tra
  // Origin cho MỌI request ghi (kể cả JSON, PUT/PATCH/DELETE). Cả hai so với origin của chính
  // request → dùng được ngay cho workers.dev lẫn tên miền riêng sau này, không cần danh sách.
  security: { checkOrigin: true },
  integrations: [react(), interactionDirective],
  vite: {
    plugins: [tailwindcss()],
  },
});
