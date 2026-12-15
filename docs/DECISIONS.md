# Nhật ký quyết định

Quyết định nhỏ do agent tự chọn, và quyết định lớn đã được chủ dự án chốt. Mới nhất ở trên.

## Milestone 4 — Phả đồ + hồ sơ thành viên (15/12/2026)

### Vẽ cây

- **Tự viết bằng `d3-hierarchy` + `d3-zoom`**, không thử `family-chart`: bản tự viết đã đáp ứng
  nhiều vợ + nối con đúng mẹ + con chưa rõ mẹ, nên không cần dành nửa ngày thử thư viện khác.
- Mỗi nút cây là một **khối gia đình**: người trong họ + vợ/chồng (theo `marriage_order`) xếp liền
  bên phải (cây dọc) hoặc bên dưới (cây ngang). Bề rộng khối khác nhau → `separation` của d3 tính
  theo bề rộng thực (`src/lib/tree-layout.ts`, test 500 người không chồng thẻ).
- Đường nối: con của vợ thứ k đi ra từ khe ngay trước thẻ bà ấy (nối qua vạch vàng vợ–chồng);
  **con chưa rõ mẹ đi ra từ dưới thẻ người cha và xếp sau cùng**, không gán cho vợ cả.
- Dâu/rể (người ngoài họ) chỉ hiện cạnh vợ/chồng, không thành gốc riêng; tìm họ thì cây zoom tới
  khối của người trong họ.
- **"Hiện con gái"** (mặc định bật, `?daughters=0` khi tắt): khi tắt chỉ ẩn con gái **không có con
  trên phả đồ**; con gái có hậu duệ vẫn hiện để không đứt nhánh. Ô của cha ghi "và N con gái".
- Mở sẵn 3 đời (`?depth=`, chọn 2–7 hoặc tất cả); nút tròn dưới thẻ mở/đóng từng nhánh, ghi số
  người đang ẩn ("+12"). Khi mở/đóng, người vừa bấm giữ nguyên vị trí trên màn hình.
- URL: `view` (tree/dir/list), `focus`, `root` ("Xem đời sau"), `depth`, `daughters`, `spouses`,
  `dir=h`. Mở link có `focus` sẽ tự mở đường từ gốc tới người đó và zoom tới.
- Chọn kết quả tìm nhanh: chuyển sang chế độ Cây, cuộn tới khung cây, zoom và viền đỏ người đó;
  **không** mở panel (trên điện thoại panel che mất người vừa tìm). Bấm vào thẻ mới mở panel.
- "Chưa rõ" (còn sống) hiện trong panel và hồ sơ, không in trên thẻ: dữ liệu thật hiện cả 420 người
  đều chưa rõ, in lên thẻ chỉ thêm nhiễu. Không có năm thì bỏ trống dòng năm.

### Hiệu năng (mục tiêu 500 người)

- Island React `client:only` (không SSR) → Worker không tốn CPU dựng cây. Dữ liệu truyền dạng một
  chuỗi JSON (Astro tự tuần tự hoá mảng đối tượng tốn gấp đôi): 420 người ≈ 260 KiB HTML, **≈ 28 KiB
  gzip**.
- Pan/zoom gán `transform` thẳng vào DOM (không qua state React). Lớp GPU (`will-change`) được giữ
  giữa các lần kéo; chỉ bỏ một khung hình sau khi **tỉ lệ zoom đổi** để chữ vẽ lại sắc nét. Bỏ lớp
  sau mỗi lần kéo (cách làm ban đầu) gây khựng ~60ms/lần khi mở cả 420 thẻ.
- Đo bằng `pnpm perf:tree` (Playwright + Edge có sẵn, DevTools Protocol `setCPUThrottlingRate` 4x,
  viewport 390×844 @2x), trên bản build tối ưu (`astro build --mode perf` để `preview` dùng D1 local),
  **dữ liệu thật 420 người** (chỉ in số liệu). Máy đo: laptop Windows; CPU chậm 4x chỉ xấp xỉ điện
  thoại tầm trung. Kết quả 15/12/2026:

  | Trường hợp | Thẻ | Hiện cây (đã làm nóng) | Kéo: khung chậm nhất | Zoom: khung chậm nhất | Tác vụ dài | Mở/đóng nhánh |
  |---|---:|---:|---|---|---:|---:|
  | Lần đầu, chưa có cache (mặc định) | 50 | 790–860 ms | — | — | — | — |
  | Mặc định (3 đời) | 50 | ≈ 290 ms | 21–28 ms | 8–10 ms | 0 | 41–55 ms |
  | Mở toàn bộ | 420 | ≈ 545 ms | 14–15 ms | 7–14 ms | 0 | 55–57 ms |
  | Mở toàn bộ, ẩn con gái | 250 | ≈ 420 ms | 14–15 ms | 7 ms | 0 | 38–56 ms |

  "Hiện cây" là `performance.now()` lúc thẻ đầu tiên vào DOM (tính từ lúc bắt đầu điều hướng),
  trung vị 5 lần tải, khoảng là của 2 lượt chạy script. Màn hình máy đo 144 Hz nên khung bình
  thường ≈ 7 ms.

  **Vì sao bảng đo lần đầu (M4) có "mặc định 50 thẻ: 991 ms" chậm hơn "420 thẻ: 706 ms"?**
  Trường hợp mặc định được đo **đầu tiên**, trong trình duyệt mới: con số gồm cả tải và biên dịch
  JS của island (~300 KiB chưa nén, CPU chậm 4x), tải phông chữ và ảnh đại diện. Hai trường hợp sau
  dùng lại cache nên chỉ còn thời gian dựng cây. Cách đo cũ còn cộng thêm độ trễ của Playwright
  (đồng hồ Node, chờ sự kiện `load`, dò phần tử). Đo lại tách riêng lần đầu (≈ 800 ms; HTML về
  sau ~30 ms, phần còn lại là JS + phông) và các lần đã làm nóng: khi đó 50 thẻ (≈ 290 ms) nhanh
  hơn 420 thẻ (≈ 545 ms) đúng như kỳ vọng.

### Dữ liệu và quyền riêng tư

- Loader phả đồ chỉ `select` các cột trong `TREE_PERSON_COLUMNS` (không có `internal_note`,
  điện thoại, địa chỉ, ngày đầy đủ); hồ sơ đi qua `toPublicPerson`. Test đơn vị + test Playwright
  quét **mọi** trang hồ sơ của seed tìm chuỗi ghi chú nội bộ mẫu.
- Tên có "…" hiển thị nguyên văn (React/Astro tự thoát ký tự).
- Tìm kiếm: bỏ dấu, mọi từ khoá phải có trong tên; kết quả kèm "Đời N · con ông X" (dâu: "vợ ông Y")
  để phân biệt người trùng tên; đúng tên/khớp tên gọi xếp trước, rồi theo đời.
- **Nhập CSV quy ngày mất âm → dương**: thiếu ngày dương thì tự điền; ngày âm không tồn tại (tháng
  nhuận sai năm, ngày 30 tháng thiếu) là **lỗi**; dương và âm lệch nhau là cảnh báo. Nhờ đó phát hiện
  seed ghi "mất tháng 7 nhuận 1955" (năm 1955 nhuận tháng 3) → sửa thành 1949.
- Tiểu sử tạm hiện dạng văn bản thuần, giữ xuống dòng; markdown sẽ dùng chung bộ render có sanitize
  chọn ở M5.
- Playwright (`pnpm test:e2e`) chạy bằng Edge/Chrome có sẵn trên máy (không tải trình duyệt);
  CI đặt `PW_CHANNEL=chromium`. Test chỉ dùng dữ liệu hư cấu.

## Milestone 3 — Âm lịch (15/12/2026)

- `src/lib/lunar.ts` cài thuật toán Hồ Ngọc Đức, múi giờ 7, ngày biểu diễn bằng `{year, month, day}`
  (không dùng `Date` bên trong để tránh lệch múi giờ). Hàm nhận `Date` sẽ quy về ngày theo giờ
  Việt Nam (`toSolarDate`).
- **Sửa lỗi biên của bản gốc**: `convertSolar2Lunar` gốc chỉ thử sóc thứ k+1 rồi k; với 07/05/2054 và
  09/04/2062 ước lượng k lệch nên ra "ngày 0". Bản này dò tiến/lùi đến khi đúng tháng. Phát hiện
  nhờ test khứ hồi 1900–2100 (cũng kiểm tra ngày âm tăng liên tục); có test hồi quy riêng.
- `lunarToSolar` trả `null` cho ngày không tồn tại (tháng nhuận sai năm, ngày 30 của tháng thiếu)
  thay vì tràn sang tháng sau như bản gốc.
- Ngày giỗ: `nextMemorialDate(tháng, ngày, từNgày)` chỉ nhận tháng/ngày (không có cờ nhuận) nên
  luôn tính theo tháng thường; tháng thiếu thì lấy ngày 29 (`adjusted = true`). Tính cả chính ngày
  `từNgày`.
- Hiển thị: ngày 1–10 là "Mùng N", từ 11 là "Ngày N"; tháng 1 "Giêng", 11 "Mười Một", 12 "Chạp";
  tháng nhuận thêm chữ "nhuận".
- Ngày đối chiếu trong test lấy từ lịch nghỉ Tết / Giỗ Tổ Hùng Vương chính thức, bảng âm lịch Hồ
  Ngọc Đức và các mốc lịch sử (Tết 1968, 1985); nguồn ghi ngay trong test.

## Milestone 2 — Dữ liệu mẫu, nhập phả hệ thật (15/12/2026)

### Chủ dự án đã chốt

- `persons.internal_note` (chỉ admin; CSV `ghi_chu_noi_bo`). `persons.is_living` cho phép NULL =
  "chưa rõ": ảnh mặc định, không đen trắng (`src/lib/person-display.ts`).
- CSV: hôn nhân khai ở dòng người vợ (`ma_vo_chong` + `thu_tu_vo_chong`); `ma_me` được để trống; mã
  ("1.2.3", "1.2.g1", "1.2.v1") chỉ để nối quan hệ khi nhập, không lưu làm khoá.
- Mục tiêu hiệu năng phả đồ: 500 người. Câu đối, khẩu hiệu mặc định; banner local lấy từ
  `data/private/`, production do admin tải lên R2 (M6).

### Agent tự quyết

- **Migration tạo lại thành `0000_init.sql`** (chưa deploy lần nào nên không cần migration nối
  tiếp). D1 local cũ phải `pnpm db:reset`.
- **CSV**: module thuần `src/lib/csv.ts` (RFC 4180, BOM, CRLF, xuống dòng trong ô) +
  `src/lib/person-csv.ts` (kiểm tra, dùng lại cho trang nhập ở M6). Thêm cột tuỳ chọn `quan_he_cha`,
  `quan_he_me` (`ruột`/`nuôi`/`riêng`). Thiếu cột chuẩn chỉ cảnh báo, thiếu cột bắt buộc
  (`ma`, `ho_ten`, `gioi_tinh`, `doi`) là lỗi.
- **Lỗi** (chặn nhập): mã trùng/thiếu, tham chiếu không tồn tại, cha là nữ / mẹ là nam, vòng tổ
  tiên, ngày không đọc được, mất trước sinh, `con_song = có` mà có ngày mất. **Cảnh báo**: đời con ≠
  đời cha + 1, mẹ không phải vợ của cha, thứ tự vợ trùng/thiếu, ngày giỗ khác ngày mất âm lịch.
- `con_song` để trống nhưng có ngày mất / nơi an táng / ngày giỗ → suy ra đã mất. Người có vợ/chồng
  mà không có cha mẹ → dâu/rể (`is_in_family_line = false`).
- Hôn nhân lưu `person_a` = chồng, `person_b` = vợ; nếu khai cả hai phía thì gộp làm một.
- Thông báo lỗi chỉ ghi số dòng, mã và tên cột, **không ghi họ tên** (script nhập in ra terminal).
- `pnpm db:import-private` chỉ nhận file trong `data/private/`, chỉ ghi D1/R2 local, có `--dry-run`.
  Ảnh banner lưu thành `site/banner-<sha256 12 ký tự>.webp`; seed không ghi đè `banner_key`.
- **Seed hư cấu** dùng họ "Nguyễn Mẫu" (42 người, 6 đời) đi qua đúng module CSV như dữ liệu thật,
  nên test seed cũng là test tích hợp của bộ kiểm tra. Ảnh album là SVG tự vẽ, lưu R2 local dưới
  `seed/` (seed xoá và tạo lại).
- Lệnh ghi D1 chia lô 50 câu lệnh, mỗi dòng một câu (D1 giới hạn 100 tham số mỗi câu lệnh).

### Ảnh và bảo mật route `/media/<key>`

- Key chỉ gồm `[a-z0-9._-]` và `/`, cấm `..`; key không hợp lệ trả 404 mà không đọc R2.
- `Cache-Control: public, max-age=31536000, immutable` (mỗi lần tải lên dùng key mới), ETag và
  `If-None-Match` → 304, `X-Content-Type-Options: nosniff`,
  `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` để SVG mở trực
  tiếp không chạy được script.

### Banner trang chủ và độ tương phản

- Ảnh nhà thờ họ chụp ngược sáng (trời gần trắng). Phủ gradient màu `#1a0f0a` từ trên xuống:
  độ mờ đục 0.15 ở mép trên, 0.66 tại 10rem, 0.8 ở 60%, 0.9 ở đáy. Chữ chỉ bắt đầu dưới khoảng đệm
  10rem.
- Trường hợp xấu nhất (nền ảnh trắng tuyệt đối), alpha 0.66: màu tổng hợp ≈ `#5c5653`, độ sáng
  tương đối ≈ 0.095 → tương phản với chữ trắng ≈ (1.05)/(0.145) ≈ **7.2:1** (AA cần 4.5:1; chữ lớn
  3:1 chỉ cần alpha ≥ 0.45). Thêm `text-shadow` để chắc chắn.
- Mobile: ảnh cao 26rem, mép dưới mờ dần (`mask-image`) vào nền nâu gỗ.
- Câu đối dùng `@fontsource/noto-serif-tc` (700), chỉ import trong `Couplet.astro`; phông chia
  ~100 phần theo `unicode-range`, trang chủ chỉ tải ~8 phần. Khẩu hiệu ở header ẩn trên mobile
  (đã có trong hero) để header gọn.

## Milestone 1 — Khung dự án (15/12/2026)

### Chủ dự án đã chốt

- **Băm mật khẩu**: PBKDF2-SHA256 qua Web Crypto, 100.000 vòng (mức tối đa Workers), chuỗi lưu
  `pbkdf2-sha256$100000$<salt>$<hash>`. Module `src/lib/password.ts` không import gì nên dùng chung
  cho Worker và Node. Test `src/lib/password.test.ts` kiểm tra hash tạo trên Node verify được trong
  workerd (Miniflare) và ngược lại. Lý do: scrypt mặc định của Better Auth vượt giới hạn CPU gói Free.
- **Deploy lên Workers** (`*.workers.dev`), không dùng Pages.
- **Con nuôi / con riêng**: `persons.father_relation`, `persons.mother_relation`
  (`biological` | `adopted` | `step`, mặc định `biological`).
- **Quyền riêng tư người còn sống**: công khai chỉ năm sinh; ngày sinh đầy đủ, điện thoại, địa chỉ
  chỉ hiện khi `show_contact = true` (áp dụng từ M4).
- **Phả đồ**: ưu tiên tự viết bằng `d3-hierarchy` + `d3-zoom`; `family-chart` thử tối đa nửa ngày ở M4.
- **Font Hán–Nôm**: tự host, chia phần theo `unicode-range`. **Ảnh OG**: ảnh tĩnh theo loại trang.

### Cấu hình Cloudflare: `cloudflare.config.ts` thay cho `wrangler.jsonc`

- `@astrojs/cloudflare` 15 **không còn đọc file Wrangler** (gặp `wrangler.jsonc` mà thiếu
  `cloudflare.config.ts` thì báo lỗi) và dùng `@cloudflare/vite-plugin` 2: `astro dev` chạy thẳng
  trong workerd, binding lấy qua `import { env } from 'cloudflare:workers'`.
- Wrangler 4.173 **không đọc `cloudflare.config.ts` cho lệnh `d1`** → lệnh D1 local chạy qua CLI
  `cf` (devDependency, gọi trong script với `CF_SEND_TELEMETRY=false`). Đã bỏ `wrangler` khỏi
  devDependencies vì không còn dùng.
- Trạng thái local chung: `.cloudflare/state/v3` (vite plugin và `cf --local` cùng mặc định). Đã
  thêm `.cloudflare/` vào `.gitignore` (chứa DB local và output build).
- D1 local cần một ID: `LOCAL_D1_ID` trong `cloudflare.config.ts`, chỉ gắn khi mode khác
  `production`. Khi build production, D1/R2 chỉ có `name` → lúc deploy Cloudflare sẽ tự tạo tài
  nguyên (cần chủ dự án đồng ý, M7). Đã kiểm tra `worker.config.json` sau build không chứa ID giả.
- `pnpm db:seed` mở D1 local bằng Miniflare (cùng `resourcePersistencePath`) và ghi bằng Drizzle,
  để seed có kiểm tra kiểu. Đã kiểm tra chỉ có một file SQLite được dùng chung.
- Tắt Astro sessions (`session: false`) để adapter không tự thêm KV `SESSION`; ảnh dùng
  `imageService: 'passthrough'` (ảnh đã nén ở trình duyệt) để không cần binding Images.
- Build ra `.cloudflare/output/v1/workers/default/` (không còn `dist/`).

### Phiên bản thư viện

- **TypeScript ~6.0** thay vì 7.0 (bản `latest`): `typescript-eslint` 8.75 yêu cầu `<6.1`,
  `@astrojs/check` yêu cầu `^5 || ^6`.
- **Bỏ `eslint-plugin-jsx-a11y`**: bản 6.10 chưa hỗ trợ ESLint 10. Khả năng truy cập sẽ kiểm tra
  bằng Lighthouse/Playwright ở M7; xem lại khi plugin hỗ trợ ESLint 10.
- `engines.node` là `>=22.23.4` (mức tối thiểu của astro và @astrojs/react).
- pnpm 12 chặn script cài đặt: chỉ cho phép `workerd`, `esbuild` (`allowBuilds` trong
  `pnpm-workspace.yaml`).
- Script Node viết bằng TypeScript, chạy qua `tsx` (import được schema và `src/lib`).

### Schema

- Cột thứ tự hôn nhân tên `marriage_order` (tránh từ khoá `order`); thêm `birth_lunar_leap`.
- Thêm `status` (nháp/xuất bản) và `is_featured` cho `poems` (SPEC mục 6 và trang chủ cần), `status`
  cho `events`; `contact_messages.ip_hash` (băm IP, không lưu IP thô) để giới hạn tần suất.
- Thời gian lưu dạng số nguyên Unix ms; khóa chính UUID (`crypto.randomUUID()`).
- `albums.occasion` lưu mã dạng slug: `gio-to`, `thanh-minh`, `hop-ho`, `khuyen-hoc`, `khac`.
- `albums.cover_photo_id` không đặt khóa ngoại để tránh phụ thuộc vòng với `photos`.
- Bảng Better Auth (`user`, `session`, `account`, `verification`) viết tay theo schema lõi, kèm cột
  của plugin admin (`role`, `banned`, `ban_reason`, `ban_expires`, `impersonated_by`) để khoá tài
  khoản ở M6. `role` mặc định `editor`.

### Giao diện

- Cỡ chữ gốc 17px (`html { font-size: 106.25% }`), mọi kích thước theo rem để nút tăng/giảm cỡ
  chữ (M7) chỉ cần đổi cỡ chữ gốc.
- Phông: Noto Serif (variable) cho tiêu đề, Be Vietnam Pro cho thân bài; tự host qua `@fontsource`.
- Vàng đồng `#B8860B` trên nền ngà chỉ đạt ~3:1 → chỉ dùng cho viền/trang trí, không dùng cho chữ
  nhỏ. Chữ dùng đỏ son (`#8B1E1E`, ~8:1) và nâu gỗ (`#5B3A29`, ~9:1); footer nền nâu gỗ chữ ngà.
- Menu mobile dùng `<dialog>` gốc của trình duyệt (bẫy focus, phím Esc) thay vì React island.
- Layout và trang chủ đọc `site_settings` qua `loadSiteSettings(request)` có cache theo request;
  DB chưa migrate thì trả giá trị mặc định để trang vẫn hiển thị.
