// Khai báo kiểu cho chỉ thị island tự viết (xem astro.config.mjs, src/lib/client-interaction.ts)
import 'astro';

declare module 'astro' {
  interface AstroClientDirectives {
    /** Hydrate khi người dùng chạm/gõ vào island; giá trị là URL JSON tải trước (tuỳ chọn) */
    'client:interaction'?: string | boolean;
  }
}
