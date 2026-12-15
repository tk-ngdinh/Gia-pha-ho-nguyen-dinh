# Nhật ký quyết định

Quyết định nhỏ do agent tự chọn, và quyết định lớn đã được chủ dự án chốt. Mới nhất ở trên.

## Milestone 5 — Văn thơ, Thư viện ảnh, Sự kiện, Bài viết, Trang chủ (15/12/2026)

### Markdown (`src/lib/markdown.ts`)

- **markdown-it** (thuần JS, chạy trên Workers), `html: false`: mọi thẻ HTML thô bị thoát thành chữ.
  `validateLink` riêng: chỉ nhận `http(s)`, `mailto`, `tel`, đường dẫn trong site và đường dẫn
  tương đối; chặn `javascript:`, `vbscript:`, `data:`, `file:` kể cả viết hoa/chèn tab, xuống dòng.
  Link ra ngoài: `rel="noopener nofollow"` + `target="_blank"`. Bảng bọc khung cuộn ngang.
- Test XSS phân tích từng thẻ thật trong HTML đầu ra (chỉ thẻ/thuộc tính trong danh sách cho phép,
  không `on*`, không scheme nguy hiểm) thay vì chỉ tìm chuỗi.
- Dùng cho tiểu sử (hồ sơ), thân bài viết, hoàn cảnh sáng tác. Mô tả/excerpt vẫn là văn bản thuần.

### Lịch giỗ & .ics

- `src/lib/calendar.ts` sinh mọi lần giỗ/sự kiện trong một khoảng ngày (giỗ theo tháng thường,
  ngày 30 → 29 khi tháng thiếu). Lịch tháng: tuần bắt đầu thứ Hai, mỗi ô có ngày dương + âm.
- `/su-kien.ics`: **sinh sẵn từng sự kiện cả ngày cho 3 năm tới** (âm lịch không lặp được bằng
  RRULE). `UID = gio-<id người>-<năm âm>@gia-pha-nguyen-dinh` (sự kiện: `su-kien-<id>-<năm>`):
  hậu tố cố định, **không theo tên miền**, để đổi tên miền cũng không nhân đôi. Lưu ý: nhập lại
  toàn bộ phả hệ từ CSV (xoá rồi tạo lại) sẽ đổi id người → lịch đã đăng ký sẽ thay toàn bộ sự
  kiện một lần (không nhân đôi vì các UID cũ biến mất khỏi file).
- Nhắc: `TRIGGER:-PT15H` = **9 giờ sáng hôm trước** (sự kiện cả ngày bắt đầu 0 giờ; `-P1D` sẽ
  nhắc lúc nửa đêm hôm trước).
- Nút "Đăng ký lịch" dùng `webcal://`; Android (Google Calendar không mở webcal) có hướng dẫn
  từng bước + nút sao chép đường dẫn + link Google Calendar web `?cid=`; tự mở hướng dẫn khi
  trình duyệt là Android. `REFRESH-INTERVAL`/`X-PUBLISHED-TTL` = 1 ngày, `Cache-Control` 1 giờ.
- Chưa có ngày giỗ nào (dữ liệu thật hiện tại): trang Lịch giỗ và khối ở trang chủ hiện lời mời
  gửi ngày giỗ qua mục Liên hệ (`/#lien-he`); có sự kiện mà chưa có giỗ thì hiện một dòng nhắc.

### Trang chủ, cache

- Số liệu (đời = số đời khác nhau, thành viên = mọi người trong phả hệ kể cả dâu/rể như trang
  Phả đồ, bài thơ đã xuất bản, album, ảnh) + các khối nội dung đọc qua `loadHomeData()`, **cache
  5 phút** hai lớp: bộ nhớ isolate → Cache API của Cloudflare → D1. `invalidate()` để M6 xoá cache
  sau khi sửa. **Tắt cache khi `astro dev`** (Cache API local lưu xuống đĩa nên sau `pnpm db:seed`
  sẽ thấy số cũ tới 5 phút). Ngày giỗ sắp tới tính lại mỗi lượt từ dữ liệu cache (đếm ngược đúng ngày).
- Ô tìm ở trang chủ là form GET tới `/pha-do?q=…`; phả đồ mở sẵn danh sách kết quả.
- Form liên hệ là form HTML thường (không cần JS) → `POST /api/lien-he` → 303 về `/#lien-he`
  kèm trạng thái. Chống spam: ô bẫy (bot điền thì báo "đã gửi" nhưng không lưu) + tối đa 3 tin /
  10 phút (cửa sổ trượt) theo mã IP, không lưu IP thô. Bản đồ: iframe Google Maps theo toạ độ
  trong Cài đặt, `loading="lazy"`.
- **Sửa sau duyệt M5 — mã IP dùng HMAC-SHA256 với secret `IP_HASH_SECRET`.** Bản đầu băm
  SHA-256 với muối `lien-he|<ngày>` nằm trong repo công khai → ai có bảng `contact_messages` thử hết
  2^32 IPv4 là dò ngược được. Nay `HMAC(IP_HASH_SECRET, "<mục đích>|<ip>")`, 16 byte đầu; mục đích
  (`lien-he`, `dang-nhap`) tách để mã hai tính năng không nối được. Khoá không đổi theo ngày nên
  cửa sổ 10 phút trượt liên tục, không reset lúc nửa đêm (có test 23:55–00:01). Thiếu secret ở
  production → lỗi `MissingSecretError` nêu tên secret và cách đặt (và runtime Cloudflare cũng báo
  thiếu secret bắt buộc); khi `astro dev` → giá trị mặc định chỉ cho dev + cảnh báo. Giá trị mẫu
  chép nguyên từ `.dev.vars.example` coi như chưa đặt. Đổi secret về sau chỉ làm giới hạn tần suất
  "quên" các tin trong 10 phút gần nhất, không ảnh hưởng gì khác.

### Văn thơ

- Danh sách nhóm theo đời của tác giả (tác giả ngoài phả hệ/khuyết danh ở cuối), lọc `?the-loai=`.
- Chi tiết: desktop (≥ 1024px) các bản hiện thành cột (1–3 tuỳ bản có); mobile là tab ARIA
  (mũi tên, Home/End). Không có JS: các bản hiện liền nhau.
- **Phông Hán chỉ nạp khi trang có chữ Hán**: `src/styles/han-font.css` import bằng `?url` →
  Vite xuất thành file CSS riêng (đã kiểm tra bản build: 108 khối `@font-face` chia theo
  unicode-range, 104 file woff2 đều có), trang chèn `<link>` vào `<head>` (slot `head` mới của
  BaseLayout) chỉ khi `containsHan()`. Câu đối ở hero trang chủ vẫn dùng bản 700 như M2.

### Thư viện ảnh

- Thumbnail có `width`/`height` theo tỉ lệ ảnh gốc + `aspect-[3/2] object-cover` (không xô lệch);
  4 ảnh đầu tải ngay, còn lại `loading="lazy"`.
- PhotoSwipe 5 (tự host, nạp module khi mở): nhãn tiếng Việt, nút đóng 68px nền đỏ son, mũi tên
  64×96px, chú thích chữ 18px trên nền tối (`aria-live`). CSS PhotoSwipe chỉ có ở trang album.
  Test Playwright vuốt bằng sự kiện cảm ứng thật (DevTools Protocol) cả hai chiều.

### Bài viết

- `/tin-tuc` (tab Tin tức · Phả ký · Công đức qua `?muc=`), `/pha-ky`, `/bai-viet/[slug]`; bài nổi
  bật ở trang 1, 10 bài/trang (`?trang=`). Bản nháp và bài chưa có ngày đăng không công khai (404).
- Kích thước Worker sau M5: ~392 KiB gzip (12,8% giới hạn gói Free; markdown-it chiếm phần lớn
  phần tăng thêm).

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
