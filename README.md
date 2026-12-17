# Gia phả họ Nguyễn Đình

Website lưu giữ phả đồ, văn thơ truyền đời, thư viện ảnh các ngày lễ và danh sách công đức của dòng họ Nguyễn Đình.

- Đặc tả: [`docs/SPEC.md`](docs/SPEC.md)
- Nhật ký quyết định: [`docs/DECISIONS.md`](docs/DECISIONS.md)
- Hướng dẫn cho agent coding: [`AGENTS.md`](AGENTS.md)
- Prompt khởi động agent: [`PROMPT_BAT_DAU.md`](PROMPT_BAT_DAU.md)

Stack: Astro 7 (SSR) trên Cloudflare Workers · React · Tailwind CSS 4 · TypeScript · D1 + Drizzle ·
R2 · Cloudflare Access (đăng nhập quản trị).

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

Biến bí mật: sao chép `.dev.vars.example` thành `.dev.vars` rồi thay mỗi giá trị bằng một chuỗi
ngẫu nhiên (lệnh tạo có trong file). Thiếu `.dev.vars` thì khi chạy `pnpm dev` dùng giá trị mặc
định kèm cảnh báo; bản production thiếu secret sẽ báo lỗi rõ ràng.

### Đăng nhập quản trị

- Trang quản trị: `/quan-tri`. Đăng nhập do **Cloudflare Access** lo (mã PIN gửi qua email), ứng
  dụng không có mật khẩu. Cấu hình khi deploy: `docs/DEPLOY.md` mục "Cấu hình Cloudflare Access".
- Ở local (`pnpm dev`) không có Access: biến `DEV_AUTH_EMAIL` trong `.dev.vars` giả lập người đã
  đăng nhập (chỉ hoạt động khi không phải production). Để trống = khách.
- `pnpm db:seed` tạo hai tài khoản **mẫu** (chỉ ở D1 local): `quan-tri@vi-du.test` (admin) và
  `bien-tap@vi-du.test` (biên tập viên).
- Cho một email quyền vào trang quản trị: `pnpm create-admin -- ten@example.com` (mặc định role
  admin; thêm `--role editor`, `--name "Tên"`). Lên D1 thật:
  `pnpm create-admin -- ten@example.com --remote --database-id <uuid>`. Sau khi có một admin, thêm
  người khác ở mục **Tài khoản**.

### Nội dung trong trang quản trị

- **Tin tức** (chuyên mục Tin tức · Phả ký · Văn thơ · Công đức): chỉ có Tiêu đề, Mục, Nội dung;
  nút **Lưu nháp** / **Đăng bài**, ô **Ghim lên trang chủ**. Ô nội dung kiểu Word (phông Times New
  Roman mặc định, cỡ chữ, đậm/nghiêng/gạch chân, IN HOA, màu, căn lề, bảng, link). Chèn (nút, kéo
  thả, dán): ảnh, video MP4 (≤ 95 MB) hoặc link YouTube/Facebook, file PDF / Word (.docx) / Excel
  (.xlsx) — hiện thành khung xem trong bài kèm nút tải file gốc. Ảnh đầu tiên tự làm ảnh bìa.
- **Công đức**: viết bài chuyên mục Công đức, kéo file Excel danh sách vào ô nội dung (file mẫu:
  `/quan-tri/mau-cong-duc.xlsx`).
- **Sửa cây** (`/quan-tri/sua-cay`, trước là "Nhập / xuất"): bấm một người trên cây để sửa mọi
  thông tin (cả ảnh chân dung, cha mẹ, vợ/chồng), xoá người; **Thêm thành viên** theo quan hệ con /
  vợ chồng / cha mẹ (đời, thứ tự tự điền); **Xuất Excel** danh sách thành viên dễ đọc. Nhập CSV, xuất
  CSV, sao lưu JSON nằm trong khung "Nhập / sao lưu nâng cao" ở cuối trang.

### Dữ liệu mẫu và dữ liệu thật

- `pnpm db:seed` nạp dữ liệu **hư cấu** (họ "Nguyễn Mẫu", 42 người; album ảnh SVG, bài viết các
  chuyên mục Tin tức · Phả ký · Văn thơ · Công đức — có bài soạn bằng trình soạn thảo mới và bài công đức có khung Excel, sự kiện mẫu). Dùng cho test và CI.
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
| `pnpm perf:admin`   | Đo CPU request quản trị (JWT Access) trong workerd (`docs/DECISIONS.md`) |
| `pnpm create-admin` | Thêm email + vai trò vào bảng `users` (local / `--remote`)     |
| `pnpm bundle-size`  | Báo kích thước bundle Worker so với giới hạn gói Free (3 MiB)  |
| `pnpm lighthouse`   | Chấm Lighthouse mobile các trang chính (cần `pnpm preview` ở cổng 4393, xem dưới) |
| `pnpm og:images`    | Vẽ lại ảnh chia sẻ tĩnh (`public/og/*.png`, 1200×630) và favicon PNG |

Đổi schema: sửa `src/db/schema.ts` → `pnpm db:generate` → `pnpm db:migrate`.

### Kiểm tra trước khi phát hành

```powershell
pnpm typecheck; pnpm lint; pnpm test
pnpm db:reset; pnpm test:e2e     # smoke test mọi trang công khai + axe (WCAG 2.1 AA)
pnpm build
```

Lighthouse (mobile, gần giống production): build ở chế độ `perf` (bật cache như production nhưng
vẫn dùng D1/R2 local), chạy thử rồi chấm ở cửa sổ PowerShell thứ hai:

```powershell
pnpm exec astro build --mode perf
pnpm preview --port 4393
```

```powershell
pnpm lighthouse
```

Dùng Edge có sẵn trên Windows (hoặc đặt `CHROME_PATH`). Báo cáo chi tiết ở `.cache/lighthouse/`.

## Deploy

Website chạy trên **Cloudflare Workers** (gói miễn phí), địa chỉ
`https://gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev`. Hướng dẫn từng bước — deploy lần đầu (tự
tạo D1, R2), migration trên D1 thật, secret, đăng nhập bằng Cloudflare Access, admin đầu tiên,
nhập dữ liệu thật, kết nối GitHub để tự deploy, quay lại bản cũ, sao lưu — ở
[`docs/DEPLOY.md`](docs/DEPLOY.md).

Tóm tắt (chạy trong thư mục dự án, sau `pnpm exec cf auth login`):

```powershell
pnpm build
pnpm exec cf deploy --prebuilt --dry-run   # kiểm tra, không tải lên
pnpm exec cf deploy --prebuilt             # deploy thật (tạo D1 + R2 lần đầu)
pnpm exec cf d1 list
pnpm exec cf d1 migrations apply <uuid-của-gia-pha-db>
```

Mỗi bản có migration mới (thư mục `migrations/`) phải chạy lệnh `migrations apply` trên D1 thật
*trước* khi deploy mã mới (Workers Builds đã gộp sẵn hai bước, xem `docs/DEPLOY.md`).
