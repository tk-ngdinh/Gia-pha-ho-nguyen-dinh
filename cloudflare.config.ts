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
    // Địa chỉ chính của website là <tên-worker>.<tài-khoản>.workers.dev (chưa có tên miền riêng).
    workersDev: true,
    // Tắt Preview URLs (Version URLs): không có địa chỉ phụ cho từng phiên bản ngoài địa chỉ chính.
    previewUrls: false,
    env: {
      DB: bindings.d1({
        name: 'gia-pha-db',
        ...(ctx.mode === 'production' ? {} : { id: LOCAL_D1_ID }),
      }),
      MEDIA: bindings.r2({ name: 'gia-pha-media' }),
      // Secret: local đọc từ .dev.vars, production đặt bằng `cf workers secrets update` (docs/DEPLOY.md)
      IP_HASH_SECRET: bindings.secret(),
      // Cloudflare Access (xem docs/DEPLOY.md): team domain + Application Audience (AUD) Tag.
      // Không thật sự bí mật nhưng là thông tin riêng của tài khoản → không ghi vào repo công khai.
      CF_ACCESS_TEAM_DOMAIN: bindings.secret(),
      CF_ACCESS_AUD: bindings.secret(),
      // CHỈ khi không phải production: giả lập người đăng nhập (dev) và JWKS local (đo hiệu năng).
      // Bản build production không có hai binding này; code cũng chặn thêm một lớp.
      ...(ctx.mode === 'production'
        ? {}
        : { DEV_AUTH_EMAIL: bindings.secret(), CF_ACCESS_CERTS_URL: bindings.secret() }),
    },
  },
}));
