# Prompt cho Agent Coding — Website Gia phả Dòng họ

> Dán toàn bộ nội dung file này cho agent coding (Claude Code, Copilot Agent, Cursor…) ở thư mục gốc của dự án. Agent nên lưu file này vào `docs/SPEC.md` và đọc lại khi bắt đầu mỗi milestone.

---

## 0. Vai trò & cách làm việc

Bạn là kỹ sư full-stack, xây website gia phả cho một dòng họ Việt Nam khoảng 100 người. Chủ dự án là lập trình viên, dùng **Windows**, sẽ review code của bạn.

Thư mục dự án: `D:\GiaPhaGiongHo`. Repo: https://github.com/tk-ngdinh/Gia-pha-ho-nguyen-dinh (công khai, nhánh `main`) → **không bao giờ commit dữ liệu cá nhân thật, file `.dev.vars`, file DB local hay ảnh của dòng họ vào repo**; dữ liệu thật chỉ nằm trong D1/R2.

Môi trường máy chủ dự án (đã kiểm tra 15/12/2026): Windows x64, **Node.js 26.15.0**, npm 11.21.3, **pnpm 12.28.0** (cài global qua npm; Node 26 không còn kèm corepack nên đừng dùng `corepack`), Git 2.55.0, VS Code 1.150. Không cài CLI Cloudflare global → thêm `cf` làm devDependency, gọi qua script `pnpm db:*` hoặc `pnpm exec cf`. Ghi `"engines": { "node": ">=22.23.4" }` (mức tối thiểu astro yêu cầu) và `"packageManager"` tương ứng trong `package.json`. Nếu một thư viện chưa hỗ trợ Node 26, báo lại thay vì tự hạ phiên bản Node.

Quy tắc làm việc:
- Làm **lần lượt từng milestone** (mục 8). Hết mỗi milestone: chạy `typecheck`, `lint`, `test`, `build`, sửa lỗi, commit với message rõ ràng, rồi tóm tắt cho chủ dự án những gì đã làm và cách kiểm tra.
- **Không deploy** lên Cloudflare và **không tạo tài nguyên thật** (D1, R2) trên tài khoản Cloudflare khi chưa được chủ dự án đồng ý. Phát triển hoàn toàn bằng môi trường local (workerd/Miniflare qua `astro dev`, lệnh `cf … --local`).
- **Không commit bí mật**: dùng `.dev.vars` (đã thêm vào `.gitignore`) và có `.dev.vars.example`.
- Lệnh và script phải chạy được trên **Windows (PowerShell)**: không dùng `rm -rf`, `cp`, `export VAR=` trong `package.json`; dùng `rimraf`/`cross-env` hoặc script Node nếu cần.
- Giao diện, nội dung, thông báo lỗi bằng **tiếng Việt có dấu**. Code, tên biến, tên bảng bằng tiếng Anh. Comment ngắn gọn, tiếng Việt hoặc tiếng Anh đều được.
- Khi gặp quyết định không có trong tài liệu này và ảnh hưởng lớn, hỏi trước. Quyết định nhỏ thì tự chọn và ghi lại trong `docs/DECISIONS.md`.

## 1. Mục tiêu sản phẩm

Website lưu giữ và giới thiệu dòng họ, **công khai toàn bộ** (không có mã bảo mật để xem). Ba nội dung cốt lõi:
1. **Phả đồ** (cây gia phả) trực quan, tra cứu được.
2. **Văn thơ truyền đời** — các bài thơ, gia huấn, câu đối qua nhiều thế hệ.
3. **Thư viện ảnh** các ngày lễ hằng năm (Giỗ Tổ, Thanh Minh, họp họ…).

Kèm theo: Phả ký (lịch sử dòng họ), Lịch giỗ & Sự kiện (âm lịch + dương lịch), Tin tức & Công đức, Liên hệ Ban tộc biểu.

Có **trang quản trị** để chủ dự án tạo tài khoản cho người khác trong họ cập nhật nội dung.

Tham khảo giao diện/tính năng: https://id.giaphadaiviet.vn/demo-honguyen (trang chủ, `/pha-do`, `/album`, `/lich-su-kien`, `/cong-duc`). Học bố cục và tính năng, **không sao chép** mã nguồn, hình ảnh hay văn bản của họ.

Hiện **chưa có dữ liệu thật** → mọi trang phải đẹp cả khi trống (empty state có hướng dẫn) và có dữ liệu mẫu (seed) để phát triển.

## 2. Ràng buộc

- **Chi phí 0đ**: chỉ dùng gói miễn phí của Cloudflare. Deploy lên **Cloudflare Workers** (static assets + SSR), không dùng Pages. Chưa có tên miền → chạy trên subdomain miễn phí `*.workers.dev`; thiết kế để sau gắn tên miền riêng chỉ cần cấu hình.
- Gói Workers miễn phí giới hạn ~10ms CPU/request và ~3 MB bundle (nén) → tránh tác vụ nặng CPU trong request, theo dõi kích thước bundle sau mỗi lần build (`pnpm bundle-size`).
- Người xem chủ yếu mở bằng **điện thoại** qua link Zalo, nhiều người lớn tuổi → **mobile-first**, chữ to, nút lớn, độ tương phản cao.
- Nội dung có thể chứa **chữ Hán – Nôm**.

## 3. Stack (đã chốt)

| Phần | Lựa chọn |
|---|---|
| Framework | **Astro** (bản ổn định mới nhất), `output: 'server'`, adapter `@astrojs/cloudflare` |
| | Phiên bản ổn định trên npm ngày 15/12/2026 để tham chiếu: astro 7.5.x, @astrojs/cloudflare 15.x, @astrojs/react 7.1.x, tailwindcss 4.3.x (dùng `@tailwindcss/vite`, không dùng `@astrojs/tailwind`), cf 1.x (CLI Cloudflare), better-auth 1.7.x, drizzle-orm 0.45.x. Luôn đọc tài liệu của đúng phiên bản đã cài trước khi cấu hình. |
| UI tương tác | **React** islands (phả đồ, trang quản trị, lightbox, form) |
| CSS | **Tailwind CSS** |
| Ngôn ngữ | **TypeScript** strict |
| Database | **Cloudflare D1** (SQLite) qua **Drizzle ORM** + drizzle-kit migrations |
| Lưu ảnh | **Cloudflare R2** (binding), phục vụ ảnh qua route của Worker có cache header dài |
| Xác thực | **Cloudflare Access** (Zero Trust, đăng nhập bằng mã PIN gửi qua email) bảo vệ `/quan-tri/*` và `/api/quan-tri/*`. Không có mật khẩu trong ứng dụng. Middleware kiểm tra JWT `Cf-Access-Jwt-Assertion` (chữ ký RS256 bằng JWKS của team domain, `aud`, `iss`, `exp`); thiếu/sai → 401, kể cả khi gọi thẳng `*.workers.dev`. Email phải có trong bảng `users` (không có hoặc bị khoá → 403). Cấu hình `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`. Dev local giả lập bằng `DEV_AUTH_EMAIL` (chỉ khi không phải production). *(Chủ dự án đổi từ Better Auth + PBKDF2 sang Access ở M6 vì CPU đăng nhập vượt gói Free — xem DECISIONS.md.)* |
| Vẽ phả đồ | **Ưu tiên tự viết** bằng `d3-hierarchy` + `d3-zoom`. Chỉ thử `family-chart` tối đa nửa ngày ở M4; không đáp ứng nhiều vợ/chồng thì bỏ. Ghi lý do vào `docs/DECISIONS.md` |
| Lightbox ảnh | PhotoSwipe |
| Soạn bài viết | Markdown (textarea + xem trước), render bằng thư viện markdown có sanitize |
| Test | Vitest (unit), Playwright (smoke test vài trang chính) |
| Package manager | **pnpm** |

Cách `astro dev` lấy binding D1/R2 local làm **theo tài liệu của phiên bản `@astrojs/cloudflare` đã cài**. Với bản 15 (đã kiểm tra ở M1, chi tiết trong `docs/DECISIONS.md`): cấu hình Worker nằm trong **`cloudflare.config.ts`** (adapter không còn đọc `wrangler.jsonc`), `astro dev` chạy trong workerd qua `@cloudflare/vite-plugin`, binding lấy từ `cloudflare:workers`. Lệnh D1 local (migration) chạy bằng CLI **`cf`** (devDependency, thay cho `wrangler` vì Wrangler không đọc `cloudflare.config.ts` cho lệnh `d1`): `pnpm db:migrate` → `cf d1 migrations apply <id> --local`. `astro dev`, `cf --local` và script seed dùng chung trạng thái trong `.cloudflare/state`.

## 4. Mô hình dữ liệu (Drizzle schema)

Đặt tên bảng/cột tiếng Anh, snake_case trong DB. Mọi bảng có `created_at`, `updated_at`. Khóa chính dùng id chuỗi (nanoid/uuid) trừ khi có lý do khác.

**persons** — thành viên
- `id`, `full_name` (họ tên thường gọi), `taboo_name` (tên húy), `courtesy_name` (tên tự/hiệu), `gender` (`male`/`female`/`unknown`)
- `generation` (int, đời thứ mấy, cụ thủy tổ = 1), `branch` (chi/phái, text, nullable)
- `father_id`, `mother_id` (FK → persons, nullable)
- `father_relation`, `mother_relation` (enum `biological` | `adopted` | `step`, mặc định `biological`) — quan hệ với cha/mẹ (con đẻ, con nuôi, con riêng của vợ/chồng)
- `birth_date_solar`, `death_date_solar` (text ISO, cho phép chỉ có năm: lưu `YYYY`, `YYYY-MM` hoặc `YYYY-MM-DD`)
- `birth_date_lunar`, `death_date_lunar` (text dạng `YYYY-MM-DD` âm lịch, kèm cờ `birth_lunar_leap` / `death_lunar_leap` nếu tháng nhuận)
- `memorial_lunar_month`, `memorial_lunar_day` (ngày giỗ âm lịch, int, nullable)
- `is_living` (bool, **cho phép NULL = chưa rõ**), `burial_place`, `biography` (markdown), `photo_key` (R2 key). Giao diện với `is_living = NULL`: hiện "chưa rõ", dùng ảnh đại diện mặc định, **không** tô đen trắng.
- `internal_note` (text) — ghi chú nội bộ, **chỉ hiện trong trang quản trị**, không bao giờ gửi ra trang công khai.
- `birth_order` (int, thứ tự con trong nhà, để sắp xếp anh chị em)
- `is_in_family_line` (bool: người trong họ hay dâu/rể từ họ khác)
- `show_contact` (bool, mặc định `false`), `phone`, `address` — chỉ hiện công khai khi `show_contact = true`
- **Quyền riêng tư người còn sống** (`is_living = true`): trang công khai chỉ hiện **năm sinh**; ngày sinh đầy đủ (dương và âm), điện thoại, địa chỉ chỉ hiện khi `show_contact = true`. Lọc ở server, không gửi dữ liệu ẩn xuống trình duyệt.

**marriages** — hôn nhân (một người có thể có nhiều vợ/chồng)
- `id`, `person_a_id`, `person_b_id`, `marriage_order` (vợ cả = 1, vợ thứ = 2…; không đặt tên `order` vì là từ khoá SQL), `note`
- Con cái nối với cha mẹ qua `father_id`/`mother_id`, từ đó suy ra con thuộc vợ nào.

~~**poems** — văn thơ~~ — đã bỏ sau M7 (góp ý mục 4): văn thơ là bài viết chuyên mục `van-tho` trong `posts`; migration `0003` chuyển bài cũ sang `posts` rồi xoá bảng.

**albums** & **photos**
- albums: `id`, `slug`, `title`, `year`, `occasion` (Giỗ Tổ, Thanh Minh, Họp họ, Khuyến học, Khác), `date_solar`, `date_lunar`, `location`, `description`, `cover_photo_id`
- photos: `id`, `album_id`, `r2_key`, `thumb_r2_key`, `width`, `height`, `caption`, `sort_order`

**events** — sự kiện tự tạo (họp họ, khuyến học…)
- `id`, `title`, `description`, `calendar` (`lunar`/`solar`), `month`, `day`, `year` (nullable = lặp hằng năm), `location`
- Ngày giỗ **không** lưu ở đây: sinh tự động từ `persons.memorial_lunar_*`.

**posts** — bài viết
- `id`, `slug`, `title`, `category` (`tin-tuc`, `pha-ky`, `van-tho`, `cong-duc` — thứ tự = thứ tự tab), `excerpt`, `body`, `body_format` (`markdown` = bài cũ | `html` = soạn bằng trình soạn thảo kiểu Word, lọc an toàn ở server khi lưu), `cover_key`, `is_featured`, `published_at`, `status` (`draft`/`published`), `author_user_id`
- `cover_key` **tự lấy** từ ảnh `/media/...` đầu tiên trong `body` mỗi lần lưu (không chọn tay); bài không có ảnh dùng ảnh mặc định.

~~**donation_batches** & **donations**~~ — đã bỏ khi gọn trang quản trị (sau M7): migration `0004` chuyển mỗi đợt thành một bài chuyên mục Công đức (khung bảng Excel trong nội dung) rồi xoá hai bảng.

**contact_messages** — tin nhắn liên hệ (lưu DB, admin đọc trong trang quản trị)
- `id`, `name`, `contact`, `message`, `is_read`

**site_settings** — key/value: tên dòng họ, câu khẩu hiệu, câu đối (hai vế, mỗi vế có chữ Hán và phiên âm), giới thiệu ngắn, địa chỉ nhà thờ họ, toạ độ bản đồ, số điện thoại/Zalo Ban tộc biểu, ảnh banner (R2 key), tên dòng họ bằng chữ Hán và dòng chữ Hán trên banner (để trống thì ẩn — giao diện không tự đặt chữ Hán riêng của dòng họ).
- Mặc định: khẩu hiệu "Nhân sinh do tổ – Uống nước nhớ nguồn"; câu đối "Mộc xuất thiên chi do hữu bản (木出千枝由有本) / Thủy lưu vạn phái tố tòng nguyên (水流萬派溯從源)".
- Ảnh banner: ở local, `pnpm db:import-private` nạp `data/private/bia_nha_tho_ho.webp` vào R2 local; ở production admin tải lên R2 (M6). Ảnh có thể chụp ngược sáng → hero phủ gradient tối từ dưới lên để chữ trắng đạt tương phản AA.

**`users`**: `email` (duy nhất, đúng email Access xác nhận), `name`, `role`: `admin` (toàn quyền, quản lý tài khoản), `editor` (sửa nội dung, không quản lý tài khoản), `banned`. Không lưu mật khẩu, không có phiên.

**audit_log** — ai sửa gì, lúc nào (`user_id`, `entity`, `entity_id`, `action`, `diff` JSON). Gia phả cần truy vết thay đổi.

## 5. Trang công khai

Menu chính (5 mục, sau góp ý mục 4): **Trang chủ · Phả đồ · Tin tức · Lịch giỗ & Sự kiện · Thư viện ảnh** (thứ tự chủ dự án chốt) — Phả ký, Văn thơ, Công đức là tab trong Tin tức. Trên mobile dùng menu dạng ngăn kéo với nút lớn. Footer: thông tin liên hệ Ban tộc biểu, liên kết nhanh.

### 5.1 Trang chủ `/`
1. Hero: tên dòng họ, câu khẩu hiệu, giới thiệu ngắn, ảnh banner, hai nút **Xem Phả đồ** và **Lịch giỗ & Sự kiện**.
2. Số liệu tự tính: **2 ô — số đời, số thành viên** (góp ý mục 6), cùng cỡ, nằm giữa, không giãn hết bề ngang.
3. Giới thiệu dòng họ: bài Phả ký được **ghim lên trang chủ** (ô "Ghim lên trang chủ" khi soạn), có nút "Xem thêm". Không ghim bài nào thì ẩn mục (chủ dự án chốt).
4. Xem trước phả đồ: ô tìm nhanh theo tên + nút mở phả đồ.
5. Văn thơ truyền đời: tối đa 3 bài Văn thơ được ghim lên trang chủ; không ghim thì ẩn mục.
6. Lịch giỗ & sự kiện sắp tới: 4 mục gần nhất, hiện **ngày âm + ngày dương + số ngày còn lại**.
7. Album mới nhất.
8. Tin tức mới nhất (có ảnh bìa nếu bài có ảnh).
9. Liên hệ: thông tin Ban tộc biểu, nút gọi/Zalo (`https://zalo.me/<số>`), form liên hệ, bản đồ (iframe Google Maps nhúng, không cần API key).

### 5.2 Phả đồ `/pha-do`
Ba chế độ xem, chuyển bằng tab:
- **Cây**: kéo để di chuyển, cuộn/chụm ngón tay để phóng to; mỗi người là một thẻ (ảnh, họ tên, năm sinh–mất, đời). Vợ/chồng hiển thị cạnh nhau; người nhiều vợ/chồng thì nối con với đúng mẹ/cha. Cây hiện **toàn bộ các đời** ngay khi vào trang, không có nút thu gọn/mở nhánh (chủ dự án chốt sau M7; Thư mục vẫn thu gọn được). Bấm vào thẻ mở panel: **Xem chi tiết**, **Xem đời sau** (chỉ hiện nhánh con của người này), **Về gốc**. Không có tuỳ chọn hiển thị (chủ dự án chốt sau M7): luôn hiện con gái và vợ/chồng, cây dọc. Người đã mất: ảnh đen trắng (CSS `grayscale`), người còn sống: ảnh màu. Không có ảnh thì dùng avatar mặc định theo giới tính.
- **Thư mục**: danh sách lồng nhau thu gọn được, mỗi dòng có số đời trong vòng tròn.
- **Danh sách**: lưới thẻ thành viên, lọc theo đời, chi/phái, tìm theo tên (bỏ dấu khi tìm: "nguyen van an" khớp "Nguyễn Văn An").
- Ô **Tìm nhanh** dùng chung: chọn kết quả sẽ cuộn/zoom tới người đó trên cây.
- Phải mượt với **tối đa 500 người** trên điện thoại tầm trung (dữ liệu thật hiện đã 420 người).
- URL giữ trạng thái (`?view=tree&focus=<id>`) để gửi link cho nhau.

### 5.3 Hồ sơ thành viên `/thanh-vien/[id]`
Ảnh, họ tên, tên húy, tên tự, đời, chi/phái, ngày sinh/mất (dương + âm; người còn sống chỉ hiện năm sinh trừ khi `show_contact = true`), ngày giỗ âm lịch và ngày dương tương ứng năm nay, nơi an táng, tiểu sử, cha mẹ, vợ/chồng, con cái (đều là link). (Mục "văn thơ sáng tác" đã bỏ khi văn thơ thành bài viết — chủ dự án chốt.) Thông tin liên lạc chỉ hiện khi `show_contact = true`.

### 5.4 Văn thơ — tab `/tin-tuc?muc=van-tho` (sau góp ý mục 4)
- Văn thơ là **bài viết chuyên mục `van-tho`**, soạn ở mục Bài viết của trang quản trị, hiện ở tab Văn thơ của `/tin-tuc`, chi tiết ở `/bai-viet/[slug]`. Người soạn tự chia mục (ví dụ `## Nguyên tác`, `## Phiên âm`, `## Dịch nghĩa`).
- Bài Văn thơ **giữ nguyên xuống dòng** (mỗi dòng thơ một dòng) và dùng phông serif.
- `/van-tho` → 301 `/tin-tuc?muc=van-tho`; `/van-tho/<slug>` → 301 `/bai-viet/<slug>` (không còn bài thì về tab Văn thơ).
- Phông: chữ Việt dùng một serif đẹp có đủ dấu (ví dụ Noto Serif); chữ Hán – Nôm dùng phông dự phòng có hỗ trợ CJK Ext (ví dụ Noto Serif TC / Nom Na Tong) — **tự host, chia phần theo `unicode-range`** (ví dụ `@fontsource/noto-serif-tc`) để trình duyệt chỉ tải phần ký tự cần dùng, và chỉ nạp CSS phông khi trang có nội dung Hán – Nôm.

### 5.5 Thư viện ảnh `/thu-vien`, `/thu-vien/[slug]`
- Album nhóm theo **năm** (mới nhất trước), lọc theo dịp lễ. Mỗi album: ảnh bìa, tên, ngày âm/dương, địa điểm, số ảnh.
- Trang album: mô tả, lưới ảnh (thumbnail, lazy-load), mở PhotoSwipe xem ảnh lớn kèm chú thích.

### 5.6 Lịch giỗ & Sự kiện `/su-kien`
- Gộp: (a) ngày giỗ tự sinh từ `persons` đã mất có ngày giỗ âm lịch, (b) `events`.
- Hiện 12 tháng tới, mỗi mục: ngày âm, ngày dương tương ứng, đếm ngược, link tới hồ sơ.
- Có xem dạng lịch tháng (âm + dương trong cùng ô).
- Cung cấp file **.ics** (`/su-kien.ics`) để con cháu thêm vào lịch điện thoại.

### 5.7 Tin tức `/tin-tuc` (tab Tin tức · Phả ký · Văn thơ · Công đức)
- Một trang, tab chọn bằng `?muc=pha-ky|van-tho|cong-duc` (không có = Tin tức): bài nổi bật, phân trang, ảnh bìa nhỏ. Trang chi tiết bài `/bai-viet/[slug]`. `/pha-ky` → 301 `/tin-tuc?muc=pha-ky`.
- Tab **Công đức**: bài viết chuyên mục Công đức; danh sách công đức là **khung Excel** trong bài (người soạn kéo file `.xlsx` vào ô soạn), dạng bảng cuộn ngang được trên mobile. Tab và các bài Công đức có `noindex`, không vào sitemap (danh sách họ tên + số tiền).
- Markdown bài viết vẫn render bảng đẹp, cuộn ngang được trên mobile.

### 5.8 Khác
- Trang 404 thân thiện; sitemap.xml (hồ sơ thành viên chỉ gồm người **đã mất**; hồ sơ người còn sống hoặc chưa rõ không vào sitemap và có `noindex` — chủ dự án chốt khi phát hành); robots.txt; thẻ Open Graph (ảnh xem trước đẹp khi gửi link qua Zalo/Facebook). Ảnh OG là **ảnh tĩnh theo loại trang** (phả đồ, văn thơ, album…, 1200×630, không ghi tên dòng họ; album/bài viết có thể dùng ảnh bìa sẵn có), **không tạo ảnh động** trên Worker. Trang chủ có banner thì dùng **ảnh chia sẻ 1200×630 JPEG vẽ từ banner ngay trên trình duyệt của admin** khi tải banner (tên dòng họ + khẩu hiệu từ site_settings), lưu R2, URL có mã băm nội dung. Có favicon SVG + PNG 32px và apple-touch-icon 180px.
- ~~Nút tăng/giảm cỡ chữ trên header~~ — đã bỏ sau M7 theo góp ý chủ dự án (máy tính dùng Ctrl + cuộn; điện thoại dùng cỡ mặc định ≥ 17px).

## 6. Trang quản trị `/quan-tri`

- Đăng nhập qua **Cloudflare Access** (mã PIN qua email, xem mục 2 và docs/DEPLOY.md). Mọi route `/quan-tri/*` và API ghi dữ liệu kiểm tra JWT của Access + email/role trong bảng `users` ở server (middleware Astro).
- **Tài khoản đầu tiên**: `pnpm create-admin -- <email>` (thêm email + role `admin` vào bảng `users`; `--role editor`, `--name`) — chạy được với D1 local và `--remote --database-id <uuid>`. Email cũng phải nằm trong policy của ứng dụng Cloudflare Access (docs/DEPLOY.md).
- **Sửa cây** `/quan-tri/sua-cay` (góp ý mục 11, thay trang "Nhập / xuất"; `/quan-tri/nhap-csv` và `/quan-tri/thanh-vien*` chuyển hướng 301 về đây). Quản trị viên và biên tập viên đều dùng được.
  - **Cây để sửa**: cùng component cây với `/pha-do` (bố cục thẻ, ô tìm nhanh không dấu, phóng to/thu nhỏ), hiện toàn bộ các đời. Bấm một người (cả dâu/rể) → **khung sửa** cạnh cây (màn hình ≥ 1024px) hoặc phủ toàn màn hình (điện thoại); Escape / nút Huỷ / × để đóng.
  - Khung sửa có **mọi trường** của `persons`: họ tên, tên huý, tên tự/hiệu, giới tính, đời, chi phái, con thứ, người trong họ / dâu rể, cha, mẹ (ô tìm có hiện đời), quan hệ với cha/mẹ (ruột/nuôi/riêng), tình trạng, ngày sinh và ngày mất (dương **hoặc** âm, tự quy đổi và hiện ngày còn lại), ngày giỗ âm, nơi an táng, tiểu sử, ghi chú nội bộ, điện thoại, địa chỉ, cho hiện liên lạc; ảnh chân dung; danh sách **vợ/chồng** (đổi thứ tự, bỏ quan hệ, thêm người đã có). Kiểm tra bằng đúng quy tắc server cũ (`parsePersonForm`, chặn vòng lặp tổ tiên); lỗi hiện **cạnh ô**, cảnh báo (đời lệch, giỗ khác ngày mất…) có nút "Vẫn lưu".
  - **Lưu** → cây vẽ lại ngay, giữ nguyên chỗ đang xem. **Xoá thành viên**: hộp hỏi trong trang nêu hậu quả (số con mất liên kết, số quan hệ vợ chồng bị xoá, ảnh bị xoá, không hoàn tác).
  - **Thêm thành viên** (nút trên đầu trang, hoặc "+ Thêm con / vợ/chồng / cha/mẹ" trong khung sửa của một người) với phần **Quan hệ**: *Con của …* (đời = cha/mẹ + 1, con thứ = số tiếp theo, chi phái theo cha), *Vợ / chồng của …* (cùng đời, dâu/rể, thứ tự vợ/chồng tiếp theo, giới tính ngược lại), *Cha / mẹ của …* (đời = con − 1; Nam → cha, Nữ → mẹ; chặn nếu người con đã có cha/mẹ ở vai đó hoặc tạo vòng lặp), hoặc *Chưa nối với ai*. Các ô tự điền vẫn sửa được. Thêm xong cây zoom tới người mới, viền nổi bật, có nút "Thêm con cho người này".
  - API (đều ghi `audit_log`, kiểm tra quyền + CSRF): `thanh-vien/chi-tiet`, `thanh-vien/luu` (sửa / tạo kèm `quan_he`), `thanh-vien/xoa`, `thanh-vien/anh`, `thanh-vien/xoa-anh`, `hon-nhan/them|thu-tu|xoa`, `cay/du-lieu` (dữ liệu cây — chỉ các cột công khai). `thanh-vien/sua-nhanh` giữ lại cho tương thích.
  - **Xuất Excel** `gia-pha-nguyen-dinh-<ngày>.xlsx` (`src/lib/person-xlsx-export.ts` + bộ ghi `writeWorkbook` trong `src/lib/xlsx.ts`, không thêm thư viện): trang tính **Danh sách** (STT, Đời, Họ và tên, Tên huý, Tên tự / hiệu, Giới tính, Con thứ, Chi phái, Cha, Mẹ, Vợ / Chồng, Số con, Năm / ngày sinh, Tình trạng, Ngày mất dương/âm, Ngày giỗ, Nơi an táng, Tiểu sử, Ghi chú nội bộ, Điện thoại, Địa chỉ, Trong họ / Dâu rể; tiêu đề nền son chữ trắng, cố định dòng tiêu đề + 3 cột đầu, bộ lọc, nền xen kẽ theo đời, dâu/rể chữ nghiêng; in ngang, lặp dòng tiêu đề), **Theo đời** (mỗi đời một khối "Đời N (x người)"), **Hướng dẫn** (giải thích cột, ngày xuất, cảnh báo riêng tư). Chỉ người đã đăng nhập quản trị tải được; mỗi lần xuất ghi `audit_log`.
  - Khung phụ **"Nhập / sao lưu nâng cao"** ở cuối trang (đóng sẵn, có cảnh báo Nhập CSV thay toàn bộ phả hệ): Nhập CSV, tải file mẫu, Xuất CSV, Sao lưu JSON — như mô tả dưới đây.
- **Nhập từ CSV**: tải file CSV theo mẫu (có nút tải mẫu), xem trước, báo lỗi theo dòng, rồi mới ghi. Cột mẫu: `ma, ho_ten, ten_huy, ten_tu, gioi_tinh, doi, chi_phai, ma_cha, ma_me, ma_vo_chong, thu_tu_vo_chong, thu_tu_con, nam_sinh, ngay_sinh, ngay_mat, ngay_mat_am, gio_am_thang, gio_am_ngay, con_song, noi_an_tang, tieu_su`. `ma` là mã tạm trong file để nối quan hệ; nhiều vợ/chồng ngăn cách bằng `;`.
  - Cột tuỳ chọn: `ghi_chu_noi_bo` → `persons.internal_note`; `quan_he_cha`, `quan_he_me` (`ruột` | `nuôi` | `riêng`, trống = ruột) → `father_relation`, `mother_relation`.
  - **Quy ước**: quan hệ vợ chồng ghi ở **dòng người vợ** (`ma_vo_chong` + `thu_tu_vo_chong`). Người có `ma_vo_chong` mà không có cha/mẹ trong file là dâu/rể (`is_in_family_line = false`). `ma_me` có thể trống khi cha có nhiều vợ.
  - Mã `ma` dạng `1.2.3`, `1.2.g1` (con gái), `1.2.v1` (vợ) **chỉ dùng để nối quan hệ lúc nhập**, không lưu làm khoá chính.
  - `con_song` trống = chưa rõ (`NULL`); nếu có ngày mất/ngày giỗ thì coi là đã mất.
  - Module parse + validate CSV dùng chung (`src/lib/person-csv.ts`) cho script nhập và trang quản trị.
- **Xuất dữ liệu**: nút xuất toàn bộ thành viên ra CSV và toàn bộ DB ra JSON (sao lưu).
- **Menu quản trị** (chủ dự án chốt sau M7; mục 11 đổi "Nhập / xuất" → "Sửa cây"): Tổng quan · Sửa cây · Tin tức · Sự kiện · Album ảnh · Tin nhắn · Cài đặt · Tài khoản · Nhật ký. Link cũ `/quan-tri/bai-viet*`, `/quan-tri/cong-duc*`, `/quan-tri/thanh-vien*`, `/quan-tri/nhap-csv` chuyển hướng 301.
- **Tin tức** (gộp Bài viết + Công đức cũ): danh sách mọi bài, lọc theo chuyên mục. Form soạn chỉ có **Tiêu đề**, **Mục** (Tin tức · Phả ký · Văn thơ · Công đức), **Nội dung**, ô **Ghim lên trang chủ**; nút **Lưu nháp** / **Đăng bài**. Đường dẫn (slug) tự tạo từ tiêu đề lúc tạo bài và không đổi khi sửa tiêu đề; tóm tắt tự lấy từ đầu nội dung; ngày đăng = lần đầu đăng.
  - **Ô nội dung kiểu Word** (TipTap, chỉ nạp ở trang quản trị): phông Times New Roman (mặc định), Arial, Noto Serif, Be Vietnam Pro — Times New Roman/Arial có phông thay thế tự host Tinos/Arimo cùng số đo cho máy không có sẵn (Android); cỡ chữ 10–36pt (mặc định 13pt ≈ 17px); đậm, nghiêng, gạch chân, gạch ngang, IN HOA, màu chữ; căn trái/giữa/phải/đều; tiêu đề mục; danh sách; trích dẫn; bảng; link; hoàn tác.
  - **Chèn** (nút, kéo thả hoặc dán): ảnh (nén ở trình duyệt ≤ 1600px + bản 800px, căn trái/giữa/phải, mô tả ảnh); video **MP4** tải lên (≤ 95 MB — giới hạn thân request của Workers Free) hoặc dán link **YouTube / Facebook** (khung nhúng `youtube-nocookie.com` / plugin Facebook, có `sandbox`); file **PDF, Word (.docx), Excel (.xlsx)** (≤ 20 MB) hiện thành **khung xem** trong bài kèm nút tải file gốc. Khung xem chuyển **sẵn ở trình duyệt người soạn lúc chèn** (chủ dự án chốt): Excel → bảng từng trang tính (ô gộp, định dạng số/ngày kiểu Việt Nam); Word → nội dung văn bản (mammoth); PDF → ảnh từng trang (pdf.js, tối đa 40 trang). File `.doc`/`.xls` đời cũ: báo lưu lại thành `.docx`/`.xlsx`.
  - Server lọc HTML bằng danh sách cho phép (`src/lib/rich-html.ts`): chỉ các thẻ/thuộc tính/kiểu chữ trình soạn thảo tạo ra; link chỉ http(s)/mailto/tel/trong site; ảnh chỉ `/media/…`/https; video chỉ file đã tải lên; iframe chỉ YouTube/Facebook. File tải lên kiểm tra chữ ký đầu file (MP4 `ftyp`, PDF `%PDF-`, DOCX/XLSX zip), lưu R2 `posts/tep/<uuid>.<đuôi>`, tải về kèm tên gốc (`Content-Disposition`). Xoá bài / bỏ khỏi bài thì xoá file khỏi R2 nếu không bài nào khác dùng.
  - Bài cũ soạn bằng markdown vẫn hiển thị như trước; mở sửa thì chuyển sang HTML.
  - **Công đức**: không còn mục riêng — bài chuyên mục Công đức, kéo file Excel danh sách vào (file Excel mẫu 6 cột `STT, Họ và tên, Chi/Địa chỉ, Số tiền (đồng), Hiện vật, Ghi chú` tải ở `/quan-tri/mau-cong-duc.xlsx`).
- **Sự kiện**: CRUD, trạng thái nháp/xuất bản.
- **Album & ảnh**: tạo album, tải nhiều ảnh cùng lúc. **Nén và resize ở trình duyệt trước khi tải** (cạnh dài tối đa 2000px, WebP/JPEG chất lượng ~0.82; thumbnail 480px) để tiết kiệm dung lượng R2. Kéo thả sắp xếp, sửa chú thích, chọn ảnh bìa.
- **Kiểm tra ảnh tải lên** (mọi chỗ nhận ảnh: album, chân dung, banner, ảnh trong bài viết): server chỉ nhận **JPEG, PNG, WebP**, kiểm tra **cả** MIME khai báo **lẫn magic bytes** của nội dung (`FF D8 FF`; `89 50 4E 47 0D 0A 1A 0A`; `RIFF....WEBP`), hai bên phải khớp nhau. **Không nhận SVG** (và mọi định dạng khác). Content-Type lưu vào R2 lấy theo magic bytes, không theo khai báo của trình duyệt. Ảnh SVG placeholder của seed hư cấu chỉ có ở local.
- **Route `/media/<key>`**: hỗ trợ `Range` (206 — Safari/iPhone cần để phát video); mọi phản hồi (200, 206, 304, 404, 416) đều có `X-Content-Type-Options: nosniff` và CSP chặt `default-src 'none'; style-src 'unsafe-inline'; sandbox`.
- **Tin nhắn liên hệ**: danh sách, đánh dấu đã đọc.
- **Cài đặt chung**: các key trong `site_settings`.
- **Tài khoản** (chỉ admin): thêm email, khoá/mở khoá, đổi role (không có mật khẩu để đặt lại).
- **Nhật ký thay đổi**: xem `audit_log`.
- Form liên hệ công khai có chống spam đơn giản (honeypot + giới hạn tần suất theo IP).

## 7. Âm lịch

- Tự cài đặt thuật toán chuyển đổi âm – dương lịch của **Hồ Ngọc Đức** trong `src/lib/lunar.ts` với **múi giờ 7** (lịch Việt Nam; không dùng thư viện lịch Trung Quốc vì có năm lệch ngày).
- Hàm cần có: `solarToLunar(date)`, `lunarToSolar(y, m, d, isLeap)`, `nextMemorialDate(lunarMonth, lunarDay, fromDate)`, tên Can Chi của năm.
- Quy tắc ngày giỗ: giỗ tính theo tháng **thường** kể cả khi người mất trong tháng nhuận; nếu năm đó tháng không có ngày 30 thì dùng ngày 29.
- Unit test bắt buộc, tối thiểu:
  - Mùng 1 Tết Ất Tỵ → 29/01/2025
  - Mùng 1 Tết Bính Ngọ → 17/02/2026
  - Mùng 1 Tết Đinh Mùi → 06/02/2027
  - Chuyển đổi khứ hồi (dương → âm → dương) đúng cho mọi ngày từ 1900 đến 2100.

## 8. Milestones

1. **Khung dự án**: Astro + React + Tailwind + TS, cấu hình Cloudflare adapter, `cloudflare.config.ts` với binding D1 (`DB`) và R2 (`MEDIA`) dùng local, Drizzle schema + migration, ESLint/Prettier, Vitest, layout chung (header/menu mobile/footer), theme màu, module băm mật khẩu PBKDF2 + test, script báo kích thước bundle. Script `pnpm dev`, `pnpm db:migrate`, `pnpm db:seed`. **Tiêu chí xong**: sau `pnpm db:migrate` và `pnpm db:seed`, `pnpm dev` đọc được `site_settings` vừa seed và hiện trên header/footer.
2. **Dữ liệu mẫu**: seed ~40 người hư cấu, 6 đời, có trường hợp một người hai vợ, con nuôi, người thiếu năm sinh; 4 bài thơ (1 bài có chữ Hán), 3 album (ảnh placeholder tạo bằng SVG), 5 bài viết, 3 sự kiện. Seed hư cấu dùng cho test và CI. Module parse + validate CSV dùng chung + unit test; script `pnpm db:import-private` nạp CSV thật trong `data/private/` (gitignore, không commit, không sao chép vào chỗ khác trong repo) vào **D1 local**, dừng nếu không có file. Hero trang chủ có banner + câu đối.
3. **Âm lịch** + test.
4. **Phả đồ** (3 chế độ xem, tìm kiếm, URL state) + hồ sơ thành viên.
5. **Văn thơ, Thư viện ảnh, Sự kiện (+ .ics), Bài viết, Trang chủ**.
6. **Xác thực + trang quản trị** (đủ mục 6), audit log, nhập/xuất CSV.
7. **Hoàn thiện**: SEO/OG, 404, cỡ chữ, kiểm tra Lighthouse mobile (Performance & Accessibility ≥ 90), Playwright smoke test, `README.md` hướng dẫn chạy local và **hướng dẫn deploy từng bước** lên Cloudflare Workers (tạo D1, R2, chạy migration remote, tạo admin, kết nối GitHub để tự deploy). Chỉ deploy khi chủ dự án đồng ý.

## 9. Thiết kế

- Phong cách truyền thống, trang nghiêm nhưng sạch sẽ, hiện đại, theo bản mẫu Figma đã duyệt (góp ý mục 9). Bảng màu (token trong `src/styles/global.css`):
  - Nền giấy #F6F0E3, nền thẻ #FBF8F0, nền phụ #EBE0CB, lụa #E4D6BB.
  - Chữ mực #1F1915, chữ phụ #4C3F35, chữ mờ #756556 (không đặt trên nền #EBE0CB: 4,28:1).
  - Đỏ son #96261D (đậm #6F1912) cho nút chính, trạng thái đang chọn, ngày giỗ.
  - Vàng thếp #B5893E (sáng #D9B872, nhạt #EFE0BC) chỉ dùng cho viền/hoạ tiết; chữ Hán nhỏ màu vàng trên nền sáng dùng #87672D (4,6:1).
  - Ngọc bích #36574F (nhạt #E5EEE9, dịu #5F7D74) cho sự kiện và thẻ dâu/rể; sơn mài #1B1310 (vừa #2C1F19) cho hero trang chủ và chân trang.
  - Góc bo 2px, thẻ viền vàng mảnh + bóng trong. Kiểm tra độ tương phản WCAG AA.
- Chữ Hán trang trí (ấn triện, nhãn mục, menu, nhãn đời trên phả đồ) dùng phông subset `Han Trang Tri` tự host (`pnpm fonts:han`), `aria-hidden` khi chỉ để trang trí.
- Tiêu đề serif (Noto Serif hoặc tương đương có đủ dấu tiếng Việt), thân bài sans dễ đọc. Cỡ chữ thân bài tối thiểu 17px trên mobile; vùng chạm tối thiểu 44×44px.
- Hoạ tiết trang trí (hoa văn, viền) vẽ bằng SVG tự tạo, dùng tiết chế.
- Hỗ trợ bàn phím và trình đọc màn hình cho các thành phần tương tác (menu, tab, lightbox, phả đồ có chế độ Thư mục làm phương án thay thế dễ tiếp cận).

## 10. Tiêu chí hoàn thành

- `pnpm install && pnpm db:migrate && pnpm db:seed && pnpm dev` chạy được trên Windows từ một máy sạch, theo README.
- Mọi trang công khai hoạt động với dữ liệu mẫu và khi DB trống.
- Editor không vào được trang Tài khoản; người chưa đăng nhập không gọi được API ghi.
- Test âm lịch và smoke test đều qua; build không có lỗi TypeScript.
