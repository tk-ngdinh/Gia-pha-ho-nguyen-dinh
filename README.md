# Gia phả họ Nguyễn Đình

Website lưu giữ phả đồ, văn thơ truyền đời và thư viện ảnh các ngày lễ của dòng họ Nguyễn Đình.

- Đặc tả: [`docs/SPEC.md`](docs/SPEC.md)
- Nhật ký quyết định: [`docs/DECISIONS.md`](docs/DECISIONS.md)
- Hướng dẫn cho agent coding: [`AGENTS.md`](AGENTS.md)
- Prompt khởi động agent: [`PROMPT_BAT_DAU.md`](PROMPT_BAT_DAU.md)

Stack: Astro 7 (SSR) trên Cloudflare Workers · React · Tailwind CSS 4 · TypeScript · D1 + Drizzle ·
R2 · Better Auth.

## Yêu cầu môi trường

Node.js ≥ 22.23.4 (đang dùng 26), pnpm 12, Git. Kiểm tra bằng:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\check-env.ps1
```

## Chạy local

Mọi thứ chạy trên máy, không cần tài khoản Cloudflare. DB và ảnh local nằm trong `.cloudflare/`
(không commit).

```powershell
pnpm install
pnpm db:migrate   # tạo bảng trong D1 local
pnpm db:seed      # nạp dữ liệu mẫu (hư cấu)
pnpm dev          # http://localhost:4321
```

Nếu muốn có biến bí mật (từ Milestone 6), sao chép `.dev.vars.example` thành `.dev.vars`.

### Dữ liệu mẫu và dữ liệu thật

- `pnpm db:seed` nạp dữ liệu **hư cấu** (họ "Nguyễn Mẫu", 42 người; văn thơ, album ảnh SVG, bài
  viết, sự kiện mẫu). Dùng cho test và CI.
- Dữ liệu thật của dòng họ để trong `data/private/` (đã gitignore, **không bao giờ commit**):
  `pha_do_tieu_chi_III.csv` (mẫu cột: `docs/SPEC.md` mục 6) và `bia_nha_tho_ho.webp` (banner).
  Nạp vào D1/R2 **local** (thay toàn bộ thành viên của dữ liệu mẫu):

```powershell
pnpm db:import-private -- --dry-run   # chỉ kiểm tra file, báo lỗi theo số dòng
pnpm db:import-private
```

Script dừng nếu không có file hoặc file còn lỗi; chỉ in số lượng, không in họ tên.

## Lệnh thường dùng

| Lệnh                | Việc làm                                                       |
| ------------------- | -------------------------------------------------------------- |
| `pnpm dev`          | Chạy site ở chế độ phát triển (workerd, binding D1/R2 local)   |
| `pnpm build`        | Build production, sau đó báo kích thước bundle Worker           |
| `pnpm preview`      | Chạy thử bản build                                             |
| `pnpm typecheck`    | Kiểm tra kiểu (`astro check`)                                  |
| `pnpm lint`         | ESLint                                                         |
| `pnpm format`       | Prettier                                                       |
| `pnpm test`         | Vitest                                                         |
| `pnpm db:generate`  | Sinh migration SQL từ `src/db/schema.ts` vào `migrations/`     |
| `pnpm db:migrate`   | Áp migration vào D1 local                                      |
| `pnpm db:seed`      | Nạp dữ liệu mẫu vào D1 local (chạy lại nhiều lần được)          |
| `pnpm db:reset`     | Xoá D1 local rồi migrate + seed lại                            |
| `pnpm db:import-private` | Nạp phả hệ thật từ `data/private/` vào D1 local          |
| `pnpm test:e2e`     | Smoke test Playwright (cần dữ liệu hư cấu: `pnpm db:reset` trước) |
| `pnpm perf:tree`    | Đo độ mượt phả đồ, CPU chậm 4x (xem `docs/DECISIONS.md`, M4)    |
| `pnpm bundle-size`  | Báo kích thước bundle Worker so với giới hạn gói Free (3 MiB)  |

Đổi schema: sửa `src/db/schema.ts` → `pnpm db:generate` → `pnpm db:migrate`.

## Deploy

Chưa deploy. Hướng dẫn deploy từng bước lên Cloudflare Workers sẽ có ở Milestone 7.
