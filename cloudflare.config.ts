// Cấu hình Worker (định dạng mới thay cho wrangler.jsonc — @astrojs/cloudflare 15
// không còn đọc file Wrangler, Wrangler 4.173 cũng không đọc file này cho lệnh `d1`,
// nên lệnh D1 local chạy qua CLI `cf`). Xem docs/DECISIONS.md.
//
// Khi build (mode "production") D1 không có `id` → lúc deploy Cloudflare sẽ tự tạo
// tài nguyên theo `name`. CHƯA deploy khi chủ dự án chưa đồng ý.
import { bindings, defineConfig } from 'cf/config';

/** ID giả cho D1 local (dev, `pnpm db:migrate`, `pnpm db:seed` đều dùng). */
export const LOCAL_D1_ID = '00000000-0000-4000-8000-00000000d1d1';

export default defineConfig((ctx) => ({
  worker: {
    name: 'gia-pha-ho-nguyen-dinh',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      DB: bindings.d1({
        name: 'gia-pha-db',
        ...(ctx.mode === 'production' ? {} : { id: LOCAL_D1_ID }),
      }),
      MEDIA: bindings.r2({ name: 'gia-pha-media' }),
      // Secret: local đọc từ .dev.vars, production đặt bằng `wrangler secret put`
      IP_HASH_SECRET: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
    },
  },
}));
