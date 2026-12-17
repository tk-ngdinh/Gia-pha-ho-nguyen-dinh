# Nhật ký quyết định

Quyết định nhỏ do agent tự chọn, và quyết định lớn đã được chủ dự án chốt. Mới nhất ở trên.

## Góp ý mục 11 — "Nhập / xuất" thành "Sửa cây" (17/12/2026)

- **Route** `/quan-tri/sua-cay`; `/quan-tri/nhap-csv` và `/quan-tri/thanh-vien*` chuyển hướng 301
  (`nhap-csv.astro` thay bằng `nhap-csv.ts` chỉ trả 301). Menu "Sửa cây", key `sua-cay`.
- **Dùng lại handler cũ, khôi phục phần đã bỏ ở 801c18a**: `thanh-vien/luu`, `thanh-vien/xoa`,
  `hon-nhan/them|xoa` lấy lại từ trước commit đó, thêm `hon-nhan/thu-tu` (đổi thứ tự vợ/chồng) và
  `cay/du-lieu` (dữ liệu cây sau khi lưu). Trả JSON khi `Accept: application/json` (có
  `fieldErrors`/`fieldWarnings` theo tên ô — `messagesByField` trong `person-form.ts` ghép thông báo
  của `parsePersonForm` với ô tương ứng), redirect như cũ khi gửi form thường.
- **Thêm theo quan hệ trong cùng một lần lưu** (`quan_he` = `con` | `vo-chong` | `cha-me` +
  `lien_quan_id`): tạo người + hôn nhân, hoặc tạo người + gán làm cha/mẹ của người con, trong MỘT
  `db.batch` cùng audit — không có trạng thái nửa vời khi lỗi mạng. Thêm cha/mẹ: chặn khi người con đã
  có cha/mẹ ở vai đó (phải bỏ người cũ trong khung sửa trước, tránh ghi đè nhầm) và khi tạo vòng lặp;
  cảnh báo (cần "Vẫn lưu") khi đời ≠ đời con − 1. Phần tính đề xuất là hàm thuần
  `src/lib/admin/tree-edit.ts` (unit test), server kiểm tra lại.
- **Đề xuất tự điền**: con → đời cha/mẹ + 1, con thứ = max(thứ tự đang có, số con) + 1, chi phái theo
  cha; vợ/chồng → cùng đời, dâu/rể, giới tính ngược lại, thứ tự tiếp theo; cha/mẹ → đời con − 1 (tối
  thiểu 1), cha cùng chi phái và trong họ, mẹ là dâu. Áp khi người dùng chọn quan hệ / người liên quan
  (không dùng effect), sau đó người dùng sửa tự do.
- **Thông tin nội bộ**: thẻ trên cây giữ y như /pha-do (cùng component, chỉ năm sinh/mất). Mọi thông
  tin nội bộ (ghi chú, ngày sinh đầy đủ, điện thoại, địa chỉ) hiện và sửa trong khung sửa. Vì vậy API
  `thanh-vien/chi-tiet` (đã đăng nhập quản trị) nay trả cả ghi chú nội bộ — trước đây "Sửa nhanh"
  cố ý không trả; e2e đổi lại cho đúng: ghi chú có ở file xuất + khung sửa, không có trong dữ liệu
  cây (`cay/du-lieu`, `/pha-do.json`) hay trang công khai. Biên tập viên vốn đã xuất được CSV có ghi
  chú nên không mở thêm quyền.
- **Giữ chỗ đang xem**: `TreeCanvas` thêm lệnh `keep` (vẽ lại, không đổi transform). Lưu → `keep`;
  thêm người → `focus` + viền nổi bật. Dữ liệu cây ban đầu nhúng sẵn trong trang (`client:only`), sau
  mỗi lần ghi tải lại `cay/du-lieu`.
- **Khung sửa**: `<section role="dialog">` cạnh cây (≥ lg) / `fixed inset-0` trên điện thoại; mở thì
  con trỏ vào tiêu đề khung, đóng thì về chỗ cũ. Hộp xoá dùng `<dialog>` của trình duyệt, con trỏ mặc
  định ở "Huỷ" để lỡ Enter không xoá. Form chỉ dựng lại khi dữ liệu mới **đã về** (sửa lỗi lưu lần 2
  trả giá trị cũ). `PortraitField` tách từ `QuickPersonEdit`; `QuickPersonEdit` (UI) bỏ vì khung
  sửa đã có đủ.
- **Excel**: thêm `writeWorkbook` (nhiều trang tính, kiểu chữ/nền/viền, freeze, autofilter, gộp ô, in
  ngang + lặp tiêu đề) vào `src/lib/xlsx.ts` — không thêm thư viện, Worker 15,9% → 16,1% gói Free.
  Thứ tự dòng: theo đời; trong đời theo thứ tự của cha/mẹ, rồi con thứ, ngày sinh, tên; dâu/rể
  đứng ngay sau người phối ngẫu. Thêm cột **Con thứ**, **Điện thoại**, **Địa chỉ** so với đề xuất
  (là trường đang có trong schema, file đã là file nội bộ). Ngày trước 01/03/1900 Excel không lưu
  được dạng ngày → ghi chữ `dd/mm/yyyy`; từ đó trở đi là ô ngày thật (lọc/sắp được).
- **Nhập / sao lưu nâng cao**: `<details>` đóng sẵn; `CsvImport` vẫn `client:visible` nên JS nhập CSV
  chỉ tải khi mở khung.
- **e2e**: `e2e/sua-cay.spec.ts` thêm/xoá người nên chạy ở project Playwright riêng `sua-cay` phụ
  thuộc project `mobile` (chạy sau) — các bài khác đếm đúng 42 người mẫu và chạy song song.

## Góp ý mục 10 — gợi ý tên ở ô "Tra cứu phả đồ" trang chủ (17/12/2026)

- **Chọn cách: island hydrate khi chạm/gõ + tải `/pha-do.json`**, không làm API tìm kiếm riêng.
  Lý do: dùng lại nguyên `SearchBox` + `searchPersons` + `describeRelation` của /pha-do (cùng cách
  so khớp có dấu/không dấu, cùng dòng "Đời N · con ông …"); API tìm ở server sẽ phải viết lại phần
  trả kết quả và gọi mạng mỗi lần gõ. Dữ liệu ~418 người là một lần tải nhỏ, sau đó gõ tức thì.
- **Chỉ thị island tự viết `client:interaction`** (`src/lib/client-interaction.ts`, khai báo trong
  `astro.config.mjs`): JS của React + ô tìm chỉ tải khi có `focusin` / `pointerdown` / `input` /
  `keydown` trong ô; cùng lúc đó tải trước `/pha-do.json`. Ô được render sẵn ở server (cùng HTML),
  React hydrate lên đúng ô đang gõ nên không mất chữ, không mất bàn phím trên điện thoại; chữ gõ
  trước khi hydrate xong được đưa vào state lúc gắn. Vào trang: 0 file JS tải thêm; chỉ thêm
  ~5,5 KB script nội tuyến (bộ khởi động island của Astro + chỉ thị), ~2 KB sau nén.
- **`/pha-do.json`** trả đúng `loadTreeData()` mà /pha-do nhúng sẵn vào trang (chỉ cột
  `TREE_PERSON_COLUMNS`, năm sinh/mất) → không lộ thêm gì; `Cache-Control: public, max-age=120`,
  `noindex`. e2e kiểm tra chỉ có các trường công khai và không có ghi chú nội bộ.
- `SearchBox` thêm tuỳ chọn (mặc định giữ nguyên /pha-do): `submitOnEnter` — ở trang chủ chưa chọn
  gợi ý bằng ↑/↓ thì Enter / nút "Tìm trên phả đồ" gửi form như cũ (`/pha-do?q=…`), không tự chọn
  dòng đầu; `status` — "Đang tải danh sách…" khi dữ liệu chưa về, lỗi tải thì không hiện gợi ý (form
  vẫn chạy); id/name/nhãn/placeholder của ô. Chọn gợi ý → `/pha-do?focus=<id>` (zoom + viền vàng).
- Tắt JavaScript: form vẫn gửi bình thường (e2e). Esc trên ô `type=search` của trình duyệt xoá chữ
  (hành vi gốc, ở /pha-do cũng vậy) — giữ nguyên.
- Lighthouse mobile trang chủ (bản build perf, dữ liệu thật, 3 lần): Hiệu năng 90 / 91 / 91, Tiếp
  cận 100, CLS 0, TBT 0–60 ms. LCP ~3,5 s do phông chữ + banner (có từ mục 9), không do ô tìm.
- e2e "soạn tin kiểu Word" hỏng thất thường cả khi chưa có thay đổi này: lỗi mạng bên trong khung
  YouTube thật (CORS googleapis) báo về `pageerror`. Test nay chặn mạng YouTube (trả trang rỗng);
  vẫn kiểm tra src + sandbox của khung nhúng.

## Trang quản trị gọn lại, trình soạn thảo kiểu Word (16/12/2026)

### Chủ dự án chốt
- Menu 9 mục: Tổng quan · Nhập / xuất · Tin tức · Sự kiện · Album ảnh · Tin nhắn · Cài đặt · Tài
  khoản · Nhật ký. Bỏ **Thành viên** (sửa hàng loạt bằng CSV; "Sửa nhanh một người" ở trang Nhập /
  xuất: ảnh chân dung, tình trạng, ngày mất, ngày giỗ). **Bài viết + Công đức** gộp thành **Tin
  tức**, chọn chuyên mục khi soạn. Form soạn chỉ còn Tiêu đề, Mục, Nội dung (+ ô Ghim lên trang chủ).
- Ô nội dung kiểu Word; phông mặc định Times New Roman. Chèn ảnh, video (MP4 tải lên hoặc link
  YouTube/Facebook), file PDF/Word/Excel hiện **khung xem** trong bài; công đức = kéo file Excel vào
  bài Công đức.
- Khung xem file **chuyển sẵn lúc chèn** ở trình duyệt người soạn (không dùng Microsoft Office Online).
- Đợt công đức đã nhập trước đây **tự chuyển thành bài Công đức** (migration `0004`).
- Trang chủ: "Giới thiệu dòng họ" và "Văn thơ truyền đời" chỉ hiện bài **được ghim**; không ghim thì
  ẩn mục (dùng lại cột `is_featured`).

### Lưu trữ và an toàn
- `posts.body_format`: `markdown` (bài cũ, render như trước) | `html` (bài mới). Bài cũ mở sửa thì
  chuyển sang HTML bằng chính bộ render markdown an toàn; lưu lại thành HTML.
- Server lọc **mọi** lần lưu bằng `xss` (js-xss, thuần JS, chạy trong Worker, ~30 KB) với danh sách
  cho phép riêng (`src/lib/rich-html.ts`): thẻ định dạng + bảng + `figure/details`; thuộc tính kiểm
  từng cái (link an toàn, ảnh `/media/…`/https, video chỉ `posts/tep/*.mp4`, iframe chỉ
  `youtube-nocookie.com/embed` và plugin video Facebook, luôn thêm `sandbox`); `style` chỉ giữ
  `text-align`, `font-family` (4 phông, chuẩn hoá), `font-size` (pt/px trong khoảng), `color`,
  `text-transform`, `text-decoration`, `font-weight/style`, `width` %; `class` chỉ các lớp trình soạn
  thảo tạo. Trang công khai chèn thẳng HTML đã lọc (không lọc lại mỗi lượt xem — đỡ CPU). Không
  dùng HTMLRewriter vì Vitest/Node không có; `xss` cũng chạy được ở script seed.
- Unit test: giữ định dạng hợp lệ + 19 kiểu chèn mã (`javascript:` có thực thể/tab, `onerror`,
  `srcdoc`, `url()` trong style, svg/math/form…).
- Giới hạn bài 1,5 MB HTML (D1 tối đa 2 MB/dòng) — đủ bảng vài nghìn dòng.

### File đính kèm
- `POST /api/quan-tri/bai-viet/tep?loai=&ten=`: thân request là nội dung file, **chuyển thẳng luồng
  vào R2** (video ~95 MB không nạp vào bộ nhớ Worker); sau đó đọc 16 byte đầu để kiểm tra chữ ký
  (MP4 `ftyp`, PDF `%PDF-`, DOCX/XLSX zip `PK\x03\x04`), sai thì xoá. Giới hạn: video 95 MB
  (Workers Free nhận thân request tối đa 100 MB), tài liệu 20 MB. Trình duyệt tải bằng
  XMLHttpRequest để hiện %.
- Tải về: `Content-Disposition: attachment` + tên gốc (RFC 5987) lưu sẵn trong R2; route `/media`
  thêm **Range/206** (Safari trên iPhone không phát `<video>` nếu máy chủ không trả từng đoạn) và
  `HEAD`.
- Khung xem: Excel đọc bằng bộ đọc tự viết (mở rộng `src/lib/xlsx.ts`: mọi trang tính trừ trang
  ẩn, ô gộp, định dạng số/ngày/phần trăm, số nguyên ≥ 10.000 tự tách nghìn; tối đa 2.000 dòng × 40
  cột mỗi trang). Word: `mammoth` (bản trình duyệt), ảnh trong file tải lên như ảnh chèn bài. PDF:
  `pdfjs-dist`, mỗi trang vẽ ảnh WebP rộng 1.240px, tối đa 40 trang. mammoth/pdf.js chỉ nạp khi chèn
  đúng loại (import động); trình soạn thảo ~190 KB gzip chỉ ở trang soạn tin. Bundle Worker 15,8%.
- Ảnh bìa = ảnh đầu tiên của nội dung chính, **không** tính ảnh trang PDF trong khung file.
- Xoá bài / bỏ khối khỏi bài: xoá ảnh (+ bản vừa), ảnh trang PDF, video, file gốc khỏi R2 nếu không
  bài nào khác dùng. File tải lên rồi bỏ, không lưu bài → mồ côi (như ảnh trước đây).
- Phông: Tinos/Arimo (`@fontsource`, chỉ Latin + tiếng Việt) nạp ở trang bài viết và trang soạn,
  tải khi chữ thật sự dùng phông đó.

### Migration 0004
- Thêm `posts.body_format`; mỗi `donation_batches` → một bài `cong-duc` (giữ id, slug
  `cong-duc-<8 ký tự id>`, ngày đăng = ngày nhập), nội dung là khung Excel với bảng 6 cột + dòng
  Tổng cộng; chữ thoát HTML ngay trong SQL, số tiền `printf('%,d')` → dấu chấm. Rồi xoá
  `donations`, `donation_batches`. Unit test chạy migration thật trên D1 (Miniflare).
- Sao lưu JSON lên `version: 3` (không còn hai bảng công đức).

### Chỗ khác / lưu ý
- Sau khi chọn trong danh sách (phông, cỡ chữ…), TipTap trả con trỏ về ô soạn ở khung hình kế tiếp
  (vùng bôi đen giữ nguyên, như Word). e2e chờ 2 khung hình trước khi gõ tiếp.
- Ô ẩn chứa nội dung gửi đi **không** dùng `defaultValue` (với `type=hidden`, React ghi lại mỗi lần
  vẽ lại và xoá nội dung) — đồng bộ qua editor khi tạo và mỗi lần sửa; e2e kiểm tra mở lại bản nháp
  rồi lưu không mất nội dung.
- Trên điện thoại thanh công cụ một hàng vuốt ngang (không che nửa màn hình).
- Lighthouse mobile (`--mode perf`): mọi trang công khai Hiệu năng 96–100, Tiếp cận 100; hai bài
  soạn bằng trình soạn thảo mới 100/100 (SEO 66 ở tab/bài Công đức là do `noindex` cố ý).

## Sửa lỗi trên iPhone: nút menu, ô tìm trang chủ (16/12/2026)

- **Nút menu chỉ còn biểu tượng ☰** (48×48px, `aria-label="Mở menu"`) ở mọi bề rộng dưới `lg`.
  Trước đó từ 400px trở lên nút có thêm chữ "Menu", rộng ~110px, đè lên tên dòng họ (ảnh chụp
  iPhone của chủ dự án). e2e trước chỉ đo 360/390px nên không bắt được; nay đo 360, 390, 393,
  414, 430, 480, 600, 768px: tên không bị cắt, không chạm nút, nút không có chữ.
- **Ô "Tra cứu phả đồ" ở trang chủ cao 340px trên điện thoại**: form xếp dọc (`flex-col`) nên
  `flex-[1_1_20rem]` lấy 20rem làm chiều *cao*. Nay `w-full`, chỉ dùng `flex-basis` từ `sm`
  (form nằm ngang). Ô đường dẫn lịch (`SubscribeCalendar`) sửa cùng kiểu để phòng hờ. e2e kiểm
  tra ô cao 48–64px ở mọi bề rộng trên.

## Trang chủ trên điện thoại — banner, header, chữ Hán (16/12/2026)

- **Chữ Hán riêng của dòng họ** (阮廷氏族譜, 阮廷宗祠…) bỏ khỏi code: chữ "Đình" chưa được dòng họ
  xác nhận là 廷 hay 庭. Thêm hai khoá site_settings, để trống thì ẩn: `clan_han_name` (cạnh tên ở
  đầu trang, chân trang) và `banner_han_text` (khung chữ trên banner). Bỏ luôn 小支三 ở chân trang.
  Ô thay ảnh bìa dùng 家譜 ("gia phả", chung). Giữ ấn triện 家阮譜氏 (阮 = Nguyễn), nhãn chữ Hán
  của menu/mục (首頁, 世系…) và 慎終追遠 · 祖德流芳 vì không riêng dòng họ nào. Chữ do admin nhập
  hiển thị bằng phông Hán đầy đủ/hệ thống (không có trong phông subset trang trí).
- **Banner dưới `lg`**: phủ đều sơn mài 0,12 (nửa trên gần như trong, ảnh căn `50% 20%` để thấy
  mái, nóc); khung chữ phía dưới có lớp riêng 0 → 0,72 trong 3rem đệm trên (chữ bắt đầu từ đó)
  → 0,86 ở đáy. Độ đục tổng tại chữ ≥ 0,754; trên ảnh trắng tuyệt đối: chữ ngà ≥ 7,8:1, khẩu hiệu
  vàng nhạt ≥ 6,3:1. Màn hình rộng giữ lớp phủ quầng cũ (0,70/0,82/0,94).
- Để màn hình 390×844 thấy mép khối kế tiếp, **câu đối và giới thiệu chuyển xuống một thẻ sáng
  ngay dưới banner** trên điện thoại/máy tính bảng (Couplet có `tone="light"`: chữ Hán đỏ son,
  phiên âm nâu gỗ); trên `lg` vẫn nằm trong banner như cũ. Nội dung không đổi.
- Tiêu đề và khẩu hiệu `text-wrap: balance`; khẩu hiệu tách vế sau dấu gạch có khoảng trắng hai
  bên (`mottoParts`), mỗi vế là một khối inline nên chỉ ngắt dòng sau "–".
- **Header dưới `lg`** một hàng: tên dòng họ cỡ `clamp(13px, 4.1vw, 20px)`, không xuống dòng (tên
  dài hơn 22 ký tự thì cho cân dòng); nút menu có `aria-label="Mở menu"`, dưới 400px chỉ còn ☰
  (48×48px). e2e đo ở 390×844 và 360×780.

## Ảnh chia sẻ (og:image) và biểu tượng trang (16/12/2026)

- **Trang chủ** dùng ảnh nhà thờ họ: khi admin tải banner (Cài đặt chung), `ImageUpload` vẽ thêm
  ảnh 1200×630 JPEG trên canvas của trình duyệt (`src/components/admin/share-image.ts`): cắt giữa,
  lớp tối phía dưới, tên dòng họ (`clanTitle`, viết hoa) + khẩu hiệu từ site_settings, phông Noto
  Serif / Be Vietnam Pro đã tự host (nạp đúng phần unicode-range bằng `document.fonts.load` trước
  khi vẽ). Worker chỉ kiểm tra (JPEG, đúng 1200×630 theo header) và lưu R2 ở
  `site/og-<16 hex SHA-256>.jpg`, ghi `banner_og_key`. Key theo mã băm nên đổi banner là đổi URL —
  Zalo/Facebook không giữ ảnh cũ trong cache. Ảnh cũ bị xoá khi thay.
- Trình duyệt không vẽ được thì vẫn tải banner, bỏ ảnh chia sẻ cũ (vẽ từ banner cũ) → trang chủ
  dùng ảnh tĩnh. Chưa có banner cũng dùng ảnh tĩnh như trước.
- Đổi tên dòng họ / khẩu hiệu **không** tự vẽ lại ảnh (Worker không vẽ ảnh): trang Cài đặt có nút
  "Tạo lại ảnh chia sẻ" (vẽ từ banner hiện tại qua /media, cùng origin nên canvas không bị chặn).
  Banner nạp bằng `pnpm db:import-private` thì xoá `banner_og_key` để bấm tạo lại.
- **Ảnh OG tĩnh** (`pnpm og:images`, vẫn bằng Playwright lúc phát triển, không thư viện wasm lúc
  chạy) không còn ghi tên dòng họ — trước đó ảnh cũ ghi "Gia phả họ Nguyễn Đình", lệch site_name.
  Mỗi ảnh: ấn triện chữ Hán chung (家譜, 世系, 詩文, 影集, 祭祀, 族誌 — có trong phông subset), tên
  chuyên mục, một dòng mô tả; màu theo theme Figma. Trang chủ không có banner: "Gia phả dòng họ".
- **Biểu tượng**: `favicon.svg` vẽ lại theo theme (ấn đỏ son, viền vàng, hình cây phả hệ — không
  dùng chữ vì SVG favicon không nạp được phông). Cùng script sinh `favicon-32.png` và
  `apple-touch-icon.png` 180px (nền giấy kín, iOS tự bo góc). Khai báo trong cả BaseLayout và
  AdminLayout.
- Test: unit `resolveOgImage` (ảnh riêng > ảnh banner chỉ ở `/` > ảnh tĩnh), kiểm tra ảnh chia sẻ,
  mọi file `public/og` đúng 1200×630, kích thước biểu tượng; e2e tải banner → og:image trang chủ là
  `/media/site/og-….jpg` tuyệt đối đúng 1200×630, tạo lại được; API từ chối ảnh sai; smoke: mọi
  og:image tuyệt đối, tải được, ảnh có khai báo kích thước thì đúng 1200×630.

## Sau M7 — theme Figma, góp ý mục 9 (16/12/2026)

Chỉ đổi giao diện; không đổi route, dữ liệu, logic phả đồ hay hành vi form.

### Token và lớp dùng chung
- Giữ tên token cũ (`paper`, `son`, `wood`, `gold`…) nhưng trỏ sang màu mới, thêm `card`, `silk`, `lacquer`, `jade*`, `gold-pale`, `gold-text`. Biến bo góc `--radius-*` ghi đè về 2–3px nên các lớp `rounded-*` cũ tự vuông lại, không phải sửa hàng loạt.
- Lớp tiện ích mới: `card` (nền #FBF8F0, viền vàng 45%, bóng trong), `btn-gold`, `han`, `han-label`, `field`, `tree-bg`. Thành phần trang trí ở `src/components/decor/` (HanSeal, SealMark, SectionHeading, PageHeading, NoCover); chữ Hán tập trung ở `src/lib/han-decor.ts`.

### Phông chữ Hán trang trí (subset)
- `scripts/han-subset.ts` (`pnpm fonts:han -- --src <thư mục có NotoSerifTC_400Regular.ttf và _700Bold.ttf>`) lấy đúng các chữ trong `han-decor.ts` (gồm 世一…世九十九 cho nhãn đời) và cắt bằng `subset-font` (HarfBuzz wasm, devDependency) ra `public/fonts/han-trang-tri-400.woff2` (~14 KiB) và `-700.woff2` (~7 KiB). TTF gốc lấy từ gói npm `@expo-google-fonts/noto-serif-tc` (OFL), không đưa vào repo.
- `font-display: swap`, preload cả hai file trong `BaseLayout`. Unit test kiểm tra mọi chữ Hán dùng trong giao diện đều có trong subset; thêm chữ mới thì chạy lại script.
- Phông Hán đầy đủ cho bài văn thơ (`HanFont`) giữ nguyên như trước.

### Chỗ khác bản mẫu và lý do
- Chữ Hán nhỏ màu vàng: #87672D thay #8A6A2E (bản mẫu chỉ đạt 4,42:1 trên nền giấy, chưa đủ AA).
- Hero trang chủ: lớp tối giữa ảnh banner đậm hơn (alpha 0,70 thay 0,58) để chữ ngà đạt 6,4:1 và chữ vàng nhạt 5,2:1 trên ảnh sáng; chữ vàng nhạt chỉ đặt trong hộp nền tối.
- Chân trang giữ tên người liên hệ, nút gọi và Zalo (bản mẫu bỏ) để không mất chức năng liên hệ.
- Dòng 阮廷氏族譜 ở đầu trang ẩn dưới 480px; menu điện thoại không có chữ Hán (giữ tên mục dễ đọc, khớp test).
- Nhãn "Còn N ngày" tô theo loại (giỗ đỏ son, sự kiện viền vàng) thay vì theo độ gấp; trên màn hình hẹp xuống dòng dưới tên để tên không bị ép.
- Phả đồ giữ kích thước thẻ 128×136 (bản mẫu 132×150) để không đổi bố cục và CLS; thẻ đang chọn và thủy tổ dùng dải đỏ son, thẻ được tìm thấy viền vàng (e2e chọn theo `data-highlighted` thay vì class màu). Chú giải màu ẩn dưới 640px để không che cây.
- "Tiểu chi III" ở chân trang là hằng số trong `Footer.astro` (chưa có trường cấu hình).

### Kiểm tra
- typecheck, lint, 255 unit test, `db:reset` + 30 e2e (axe) xanh; build xanh.
- Lighthouse mobile (`--mode perf`): /, /pha-do, /su-kien, /thu-vien Hiệu năng 100, /tin-tuc 97; Tiếp cận 100 cả năm trang; CLS phả đồ 0.

## Sau M7 — góp ý mục 7, 8 (15/12/2026)

### Phả đồ — thẻ dọc, đường nối rõ hơn (mục 7)

- Thẻ **128 × 136px** (trước 184 × 96): ảnh đại diện 44px ở trên, tên căn giữa (tối đa 2 dòng,
  ngắt giữa các từ, dài quá thì "…"; DOM vẫn giữ tên đầy đủ cho trình đọc màn hình, rê chuột thấy
  qua `title`), dòng năm sinh–mất (nếu có), "Đời N". Kích thước nằm ở `tree-layout.ts`
  (`CARD_W`, `CARD_H`, `CARD_PAD_TOP`, `AVATAR_SIZE`) và thẻ trong `TreeCanvas` đọc lại đúng các
  hằng đó. Chiều cao tính cho trường hợp xấu nhất (tên 2 dòng + năm sinh–mất: chữ kết thúc ở 129px).
- Nội dung thẻ xếp từ trên xuống (ảnh đại diện mọi thẻ cùng một độ cao). **Vạch vợ/chồng nối
  ngang giữa chiều cao thẻ** (`SPOUSE_LINK_Y = CARD_H / 2`; bản đầu nối ngang tâm ảnh, chủ dự án
  xem ảnh rồi chốt căn giữa). Đường con của vợ/chồng thứ k vẫn xuất phát từ khe trước thẻ người đó
  (quy tắc M4 giữ nguyên).
- Đường cha–con: nâu gỗ `#5b3a29` (tương phản ~10:1 với nền giấy), 2px (trước `#8c6d5a`, 1,6px).
  Vạch vợ–chồng: vàng đồng `#b8860b`, 3,5px (trước 3px).
- Khoảng cách anh em / họ hàng / giữa các đời giữ nguyên (24 / 40 / 72px).
- Kết quả với dữ liệu thật (418 thẻ): cây rộng **28.216px** (trước 38.457px, −27%), cao 1.480px
  (trước 1.200px).
- `pnpm perf:tree` (bản `--mode perf`, CPU chậm 4x): hiện cây trung vị 575 ms (trước 566 ms), kéo
  p95 21 ms (bằng trước), zoom p95 7 ms, 0 tác vụ dài — không chậm hơn đáng kể.
- Lighthouse mobile `/pha-do` (2 lần): Hiệu năng 96 / 96, **CLS 0**, Thực hành 100, SEO 100. Tiếp
  cận **97** (trước 100): `target-size` báo một thẻ người nằm dưới nút phóng to/thu nhỏ nổi ở góc
  khung cây đúng ở khung nhìn ban đầu Lighthouse chấm (thẻ cao hơn nên một hàng rơi vào chỗ nút).
  Chỉ là trùng vị trí, kéo cây là hết; giữ nút nổi như hiện nay (cùng loại với lỗi đã chấp nhận ở
  mục "Hiệu năng" M7). Nếu muốn 100 thì phải đưa hai nút ra ngoài khung cây.
- Test 500 người không chồng thẻ vẫn qua; thêm kiểm tra vạch vợ/chồng nằm ngang giữa thẻ.

### Tài khoản — xoá hẳn người đã khoá (mục 8)

- Nút **Xoá** chỉ hiện ở tài khoản "Đã khoá"; route `tai-khoan/xoa` (POST, chỉ admin, CSRF chung
  của middleware). Server từ chối: chưa khoá, tự xoá mình, quản trị viên đang hoạt động cuối cùng
  (`hasOtherActiveAdmin`), không có tài khoản (404).
- Hỏi lại bằng `<dialog>` trong trang (không dùng `confirm()` của trình duyệt): ghi email, "Không
  hoàn tác được", nhắc gỡ email khỏi policy Access; Esc / "Huỷ" đóng và trả con trỏ về nút Xoá. Nút
  cần JavaScript (trang quản trị vốn đã cần) — không có bản dự phòng gửi thẳng không hỏi lại.
- Mọi bảng tham chiếu `users.id` (`audit_log`, `posts`, `donation_batches`) đều `ON DELETE SET
  NULL` — đã kiểm tra bằng unit test chạy handler thật trên D1 (Miniflare): bài viết, đợt công đức,
  nhật ký cũ còn nguyên, nhật ký vẫn giữ `actor_email`. Ghi audit `delete` (entity `user`, kèm
  email, tên, vai trò).
- Lời nhắc policy "Quan tri vien" (Zero Trust → Access controls → Policies) ở khung "Thêm người
  quản trị", trong hộp xác nhận xoá, câu hỏi khi khoá và thông báo sau khi khoá / xoá. DEPLOY.md
  bước 3.6 đổi tên policy gợi ý thành `Quan tri vien` cho khớp; mục "Thu hồi quyền" thêm cách xoá.

### Kiểm tra

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (253), `pnpm db:reset` + `pnpm test:e2e` (30, có
  axe), `pnpm build` đều đạt.
- Ảnh chụp phả đồ dữ liệu thật trước/sau ở 390px và 1280px (để ngoài repo vì có họ tên thật).

## Sau M7 — góp ý mục 4, 5, 6 (15/12/2026)

Chủ dự án đã chốt: file Excel công đức đủ 6 cột (`STT, Họ và tên, Chi/Địa chỉ, Số tiền (đồng),
Hiện vật, Ghi chú`); tab Công đức hiện **các đợt Excel + bài viết** chuyên mục Công đức; **bỏ** mục
"Văn thơ sáng tác" ở hồ sơ thành viên.

### Thứ tự menu (chủ dự án chốt sau khi xem bản mục 4)

- **Trang chủ · Phả đồ · Tin tức · Lịch giỗ & Sự kiện · Thư viện ảnh** — một danh sách `MAIN_NAV`
  dùng chung cho header (máy tính, ngăn kéo điện thoại) và footer.

### Văn thơ thành bài viết (mục 4)

- Migration mới `0002_cong_duc` (bảng công đức) và `0003_van_tho_thanh_bai_viet` (không sửa
  migration cũ). `0003` chép từng bài `poems` sang `posts` chuyên mục `van-tho` **trước** khi
  `DROP TABLE poems`: nội dung ghép thành các mục `## Nguyên tác / Phiên âm / Dịch nghĩa / Hoàn cảnh
  sáng tác` (mục trống bỏ qua), tóm tắt = thể loại · năm · tác giả. Trùng slug với bài viết sẵn có
  thì thêm hậu tố `-van-tho`; link cũ `/van-tho/<slug>` tìm cả hai dạng. DB thật chưa có bài văn thơ
  nên chỉ dữ liệu mẫu đi qua đường này (đã chạy thử trên D1 local).
- Bài Văn thơ render markdown với `breaks: true` (mỗi dòng thơ một dòng, không cần hai dấu cách cuối
  dòng) và phông serif; chuyên mục khác giữ markdown thường. Bỏ bố cục 3 cột / tab Nguyên tác –
  Phiên âm – Dịch nghĩa: bài viết là markdown tự do, người soạn tự chia mục.
- Phông Hán – Nôm vẫn chỉ nạp khi bài có chữ Hán (`containsHan`, chuyển sang `src/lib/han.ts`).
- Tab là tham số `?muc=` trên một trang `/tin-tuc` (không tạo `/tin-tuc/van-tho`…), để phân trang
  và tab dùng chung một route. `/pha-ky`, `/van-tho` → 301 sang tab tương ứng, giữ `?trang=`.
- Ảnh OG: trang Tin tức đổi dòng phụ ("Tin dòng họ, phả ký, văn thơ và công đức"); bài Văn thơ
  không có ảnh dùng `/og/van-tho.png`, bài có ảnh dùng ảnh bìa. Sitemap có thêm
  `/tin-tuc?muc=pha-ky`, `/tin-tuc?muc=van-tho`.
- Khoá cache trang chủ đổi thành `home-v2` (dữ liệu trang chủ đổi hình dạng).

### Công đức nhập Excel (mục 5)

- **Không dùng thư viện xlsx** (SheetJS ~400 KiB, bản trên npm cũ có lỗ hổng): tự viết
  `src/lib/xlsx.ts` (~300 dòng) — đọc zip bằng central directory + `DecompressionStream
  ('deflate-raw')` có sẵn trong trình duyệt, lấy sheet đầu tiên, shared strings / inline string /
  số. File `.xls` cũ hay file có mật khẩu báo lỗi dễ hiểu ("Lưu lại dạng .xlsx"). File mẫu cũng do
  module này ghi (zip không nén, có in đậm + cố định dòng tiêu đề). Code đọc chỉ vào bundle trang
  quản trị, không vào Worker.
- Kiểm tra dùng chung một hàm thuần `validateDonationSheet` cho xem trước ở trình duyệt và kiểm tra
  lại ở server (server nhận lưới ô dạng JSON, giới hạn 3 MB / 2.200 dòng / 50 cột / 2.000 ký tự mỗi
  ô). Dòng tiêu đề được tìm trong 10 dòng đầu (file thật hay có dòng tên đợt ở trên); tên cột so
  khớp không dấu, có vài tên gọi khác ("Họ tên", "Số tiền"…). Dòng "Tổng cộng" và dòng có tiền mà
  không có tên được **bỏ qua kèm cảnh báo** — web tự cộng. Số tiền nhận `500000`, `500.000`,
  `500,000 đ`, `2 000 000 đồng`.
- Tối đa 2.000 dòng mỗi đợt. Ghi bằng `INSERT … SELECT FROM json_each(?)` (một tham số, tránh giới
  hạn 100 tham số của D1) trong một `db.batch`: nhập lại = xoá dòng cũ + ghi dòng mới cùng một giao
  dịch, không có lúc đợt trống.
- Tổng tiền và số dòng lưu sẵn ở `donation_batches` để danh sách không phải cộng lại.
- Tab Công đức có `noindex` và **không vào sitemap**: danh sách họ tên + số tiền là để con cháu
  xem, không cần lên Google.
- Sao lưu JSON lên `version: 2` (bỏ `poems`, thêm `donationBatches`, `donations`).

### Chèn ảnh khi soạn bài (mục 5)

- Ảnh nén ở trình duyệt: cạnh dài ≤ 1600px (đủ cho cột chữ, màn hình 2x) và bản nhỏ ≤ 800px (hậu tố
  `-vua`) cho ảnh bìa ở danh sách / trang chủ. Key R2 `posts/<uuid>.<webp|jpg|png>`. Server kiểm tra
  MIME + magic bytes như mọi chỗ nhận ảnh khác.
- Markdown chèn vào: `![](/media/posts/<uuid>.webp?w=1200&h=800)` — tham số `w`, `h` thành thuộc
  tính `width`/`height` của `<img>` (tránh nhảy bố cục); trình render chỉ đọc chúng với link
  `/media/`. Ảnh chèn thành một đoạn riêng tại con trỏ.
- **Ảnh bìa = ảnh `/media/` đầu tiên trong bài**, tính lại mỗi lần lưu (bỏ trong khối code). Không
  có ô chọn ảnh bìa riêng. Trang bài viết không in thêm ảnh bìa ở đầu (ảnh đã nằm trong nội dung).
- **Dọn ảnh**: xoá bài → xoá khỏi R2 mọi ảnh `posts/…` của bài mà không bài nào khác còn dùng; sửa
  bài bỏ ảnh đi rồi lưu → cũng xoá ảnh đó. **Ảnh mồ côi còn lại**: ảnh đã tải lên nhưng người soạn
  rời trang không lưu bài (hoặc chèn vào bài khác rồi bỏ) thì **nằm lại R2** — chấp nhận vì dung
  lượng nhỏ (~200 KB/ảnh, gói R2 miễn phí 10 GB); chưa làm việc quét dọn định kỳ. Ảnh seed (`seed/…`)
  và ảnh album không bao giờ bị xoá theo bài.

### Trang chủ — 2 ô thống kê (mục 6)

- Chỉ còn số đời và số thành viên: lưới 2 cột cố định, rộng tối đa `max-w-md`, căn giữa — cạnh nhau
  cả trên điện thoại 360–390px. Bỏ truy vấn đếm văn thơ / album / ảnh.

### Kiểm tra

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm db:reset` + `pnpm test:e2e` (29 test, có axe),
  `pnpm build` đều đạt. Test e2e mới `e2e/cong-duc-anh-bai-viet.spec.ts`: file mẫu, báo lỗi theo
  dòng, lưu / nhập lại / xoá đợt, server từ chối dữ liệu sai, nhật ký; chèn ảnh → ảnh bìa → xoá bài
  xoá ảnh; ảnh giả bị từ chối.
- Lighthouse mobile (bản `--mode perf`, dữ liệu thật ở local): trang chủ 93, `/tin-tuc` 100,
  `/pha-do` 96. Trang chủ dao động (lần đo thì 93, có lần 82) do phông Hán của câu đối tải cùng lúc
  ảnh banner; production hiện tại cũng đo được 88–93 — không phải do thay đổi lần này.
- Ảnh chụp 390px và 1280px: header, trang chủ, `/tin-tuc` (các tab), tab Công đức, quản trị Công
  đức, ô soạn bài. Sửa sau khi xem: tab chuyên mục dạng lưới 4 cột trên điện thoại (không rớt dòng),
  bảng công đức không bóp tên thành từng chữ.

## Sau M7 — góp ý chủ dự án (15/12/2026)

Theo `docs/GOP_Y.md` (3 mục, chủ dự án đã chốt).

### Phả đồ — chế độ Cây hiện toàn bộ ngay khi vào trang (mục 3, thay "mở sẵn 3 đời" của mục 2)

- Chế độ **Cây** luôn dựng toàn bộ các đời (`buildViewTree` với `depth: Infinity`, không ghi đè),
  **bỏ hẳn nút tròn +/−** dưới thẻ (và số "+N"). Bố cục không còn `toggles`; khung nhìn chỉ còn hai
  lệnh `fit` / `focus` (bỏ `keep` — giữ vị trí khi mở/đóng nhánh).
- Chế độ **Thư mục** giữ nguyên: mở sẵn 3 đời (`DIRECTORY_OPEN_DEPTH`, đổi tên từ
  `TREE_OPEN_DEPTH`), nút ▸/▾ mở/đóng từng nhánh (phương án dễ tiếp cận, SPEC mục 9). Danh sách
  giữ nguyên. Mỗi chế độ chỉ dựng phần của mình: mở/đóng nhánh ở Thư mục không dựng lại bố cục cây.
- Vào trang: giữ cách căn cũ — cỡ chữ vừa bề ngang nhưng không nhỏ hơn 0,55, **gốc ở đầu khung**
  (cây 418 người rộng hơn nhiều so với màn hình nên thực tế là zoom vào phần gốc); người xem kéo/
  zoom để xem tiếp. Link có `focus` vẫn zoom tới người đó (e2e: tải lại link, thẻ nằm trong khung).
- Đo với **dữ liệu thật 418 người** (bản build `--mode perf` + `preview`, Edge, CPU chậm 4×,
  390×844 @2x), mặc định nay là 418 thẻ:
  - `pnpm perf:tree`: hiện cây 536–591 ms (trung vị 559 ms) đã làm nóng, 1 087 ms lần đầu chưa
    cache; kéo p95 14 ms / tối đa 21 ms, zoom p95 7 ms / tối đa 14 ms, **0 tác vụ dài**. (Trước:
    3 đời ≈ 50 thẻ hiện trong ≈ 290 ms; "mở toàn bộ" 420 thẻ ≈ 545 ms — cùng cỡ với bây giờ.)
  - Lighthouse mobile `/pha-do` (2 lần): Hiệu năng 96 / 95, **Tiếp cận 100** (lỗi `target-size`
    của nút +/− 32px không còn), Thực hành 100, SEO 100; LCP 2,3 s, TBT 70–80 ms, **CLS 0**.
  - Đạt ngưỡng (≥ 90, CLS 0) → không cần đổi mặc định.

### Header

- Bỏ logo tròn "DH" (ấn triện tự vẽ): xoá component `ClanSeal.astro` (không còn chỗ dùng).
- Tiêu đề **DÒNG HỌ NGUYỄN ĐÌNH**. `site_settings.clan_name` chỉ lưu **phần họ** (`Nguyễn Đình`,
  mặc định và dữ liệu mẫu); tên hiển thị = `clanTitle()` (`src/lib/site-settings.ts`) = "Dòng họ
  " + họ. Nếu người quản trị gõ cả "Họ …", "Dòng họ …" hay "Gia phả (dòng) họ …" thì phần đầu bị
  bỏ để không lặp chữ (có unit test, kể cả chuỗi Unicode dạng tổ hợp NFD). Header viết hoa bằng
  CSS `uppercase` (trang có `lang="vi"` nên dấu đúng: Ò, Ọ, Ễ, Đ, Ì); chữ gốc trong DOM vẫn
  thường → trình đọc màn hình không đánh vần từng chữ cái.
- Cùng một tên hiển thị cho `<title>` ("Phả đồ · Dòng họ Nguyễn Đình"), `og:site_name`,
  `og:title` của trang chủ, chân trang, tiêu đề lớn trang chủ, tên lịch `.ics`. Ảnh OG tĩnh
  (`public/og/`) vẽ lại với dòng "Dòng họ Nguyễn Đình" (trước: "Gia phả họ Nguyễn Đình").
- Dòng phụ (câu khẩu hiệu) giữ nguyên.
- **Bỏ nút cỡ chữ A− / A+** (cả ngăn menu điện thoại), script đọc `localStorage` trong `<head>`,
  CSS `html[data-co-chu]`, vùng `aria-live` và test. Lý do (chủ dự án): máy tính đã có Ctrl + cuộn
  để phóng to; điện thoại dùng cỡ mặc định 17px (SPEC mục 9). Giá trị `co-chu` cũ còn trong
  `localStorage` của ai đó không còn tác dụng. Thay mục M7 "Cỡ chữ".

### Phả đồ — bỏ khung "Tuỳ chọn hiển thị"

- Xoá khung gồm: số đời mở sẵn, hiện con gái, hiện vợ/chồng, hướng cây. Mặc định cố định: **luôn
  hiện con gái và vợ/chồng, cây dọc, mở sẵn 3 đời** (`TREE_OPEN_DEPTH`); nút tròn +/− dưới thẻ
  vẫn mở/đóng từng nhánh (không mở hết ~418 người ngay từ đầu để cây dễ đọc, mượt trên điện thoại).
  *Đã thay bằng mục 3 ở trên: Cây hiện toàn bộ, không nút +/−; "mở sẵn 3 đời" chỉ còn ở Thư mục.*
- URL chỉ còn `view`, `focus`, `root`. Link cũ có `depth`, `daughters`, `spouses`, `dir` vẫn mở
  bình thường: các tham số đó bị bỏ qua và URL được viết lại gọn (unit test + e2e).
- Xoá code chỉ phục vụ tuỳ chọn đã bỏ: `isHideableDaughter`, `hiddenDaughters` ("và N con gái"),
  `showDaughters`/`showSpouses` trong `buildViewTree`, chế độ cây ngang trong `layoutTree`
  (`Direction`), `DEPTH_OPTIONS`; `pnpm perf:tree` chỉ còn đo mặc định 3 đời.
- Thanh công cụ của phả đồ giờ chỉ còn một hàng (ba tab) trên mọi khổ màn hình → khung giữ chỗ
  "Đang tải phả đồ…" thấp lại tương ứng để chân trang không nhảy (CLS 0).

### Kiểm tra sau góp ý

- Lighthouse mobile (`astro build --mode perf` + `preview`), Hiệu năng / Tiếp cận:
  - Dữ liệu mẫu: trang chủ 100 / 100, phả đồ 100 / 97 (CLS 0).
  - Dữ liệu thật (418 người, banner thật): trang chủ 93 / 100, phả đồ 96 / 97 (CLS 0).
  - CLS trang chủ 0,01–0,02 do phông chữ Hán của câu đối tải sau sự kiện `load` (quyết định M7),
    không liên quan header.
- Header ở khổ 390px: tiêu đề xuống hai dòng cân bằng (`text-balance`: "DÒNG HỌ / NGUYỄN
  ĐÌNH") thay vì để lẻ một chữ; từ ~400px trở lên nằm một dòng.

## Phát hành (15/12/2026)

### Hồ sơ "chưa rõ còn sống" không lập chỉ mục (chủ dự án chốt)

- Dữ liệu thật để trống `con_song` cho **cả** 420 người (= chưa rõ), không có ngày sinh/mất,
  điện thoại hay địa chỉ. Quy tắc cũ chỉ che người `is_living = true`, nên cả 420 hồ sơ — kể cả
  các đời gần đây, nhiều khả năng còn người đang sống — sẽ vào sitemap và được Google lập chỉ mục.
- Chốt: chỉ hồ sơ người **đã mất** (`is_living = false`) vào sitemap và được lập chỉ mục; còn
  sống **và chưa rõ** đều `noindex`, không vào sitemap (`isIndexablePerson` trong
  `src/lib/person-display.ts`). Trang vẫn mở được bằng đường dẫn, phả đồ vẫn hiện đủ.
- Các quy tắc hiển thị khác của "chưa rõ" giữ nguyên (ảnh mặc định, không đen trắng; ngày sinh
  chỉ rút gọn với người còn sống). Khi ban quản trị đánh dấu "Đã mất" cho ai, hồ sơ đó tự vào
  sitemap ở lần làm mới kế tiếp.

## Milestone 7 — Hoàn thiện: SEO/OG, 404, cỡ chữ, Lighthouse, axe, hướng dẫn deploy (15/12/2026)

### SEO và chia sẻ mạng xã hội

- Mọi trang: `<link rel="canonical">`, Open Graph (`og:title/description/url/image/type`,
  `og:locale vi_VN`), Twitter `summary_large_image`. URL tuyệt đối lấy từ origin của **chính
  request** (`Astro.url.origin`) → không cần cấu hình `site`; khi gắn tên miền riêng tự đúng.
- Ảnh OG: 6 ảnh tĩnh 1200×630 trong `public/og/` (trang chủ, phả đồ, văn thơ, thư viện, sự kiện,
  tin tức), vẽ bằng `pnpm og:images` (Edge headless, phông nhúng). **Không** vẽ ảnh OG động theo
  từng người/bài: tốn CPU Worker và dễ lộ dữ liệu; bài viết dùng ảnh bìa, album dùng ảnh bìa album
  nếu có, còn lại dùng ảnh tĩnh của chuyên mục.
- Mô tả (description): cắt ở ranh giới từ, ≤ 160 ký tự, bỏ ký hiệu Markdown (`src/lib/seo.ts`).
- `sitemap.xml` động từ D1: trang tĩnh + văn thơ/bài viết đã xuất bản, album, hồ sơ người **đã
  mất**. Hồ sơ người **còn sống** không vào sitemap và có `noindex` (quyền riêng tư; trang vẫn
  xem được bằng đường dẫn). Danh sách cache 1 giờ ở edge, xoá ngay sau mọi thao tác ghi ở trang
  quản trị (`src/pages/api/quan-tri/[...path].ts`).
- `robots.txt`: chặn `/quan-tri` và `/api/`, trỏ tới sitemap.
- Trang 404: mã 404, `noindex`, không có canonical; ba lối đi tiếp (trang chủ, phả đồ, lịch giỗ).

### Cỡ chữ (đã bỏ sau M7 theo góp ý chủ dự án — xem mục "Sau M7")

- Nút **A− / A+** ở đầu trang (máy tính) và trong ngăn menu (điện thoại); 4 mức: 17px (mặc định),
  ~20, ~22, ~25,5px, đổi `font-size` của `<html>` nên mọi kích thước theo `rem` co giãn theo.
- Lưu ở `localStorage` (`co-chu`); một đoạn script nhỏ trong `<head>` áp mức đã lưu **trước** khi
  vẽ trang (không nhảy chữ). Nút ở giới hạn có `aria-disabled`; mỗi lần đổi đọc thông báo qua vùng
  `aria-live`.

### Khả năng tiếp cận (axe-core) — đã sửa

- `e2e/smoke.spec.ts` chạy axe (WCAG 2.0/2.1 A + AA) trên **mọi loại** trang công khai và trang
  404; lỗi mức *serious*/*critical* làm test thất bại.
- Thẻ người trong phả đồ: bỏ `aria-label` riêng, để tên đọc bằng trình đọc màn hình chính là chữ
  hiển thị (WCAG 2.5.3 *Label in Name*, cho người dùng điều khiển bằng giọng nói); phần "(vợ/chồng)"
  thêm bằng chữ ẩn `sr-only`. Nút mở nhánh: nhãn bắt đầu bằng đúng chữ hiển thị (`+3: mở nhánh…`).
- Lịch tháng: ô ngày ngoài tháng dùng nền đậm hơn thay vì làm mờ chữ (độ tương phản < 4,5:1).

### Lighthouse mobile (mục tiêu Performance & Accessibility ≥ 90)

Đo bằng `pnpm lighthouse` (Lighthouse 13, mặc định mobile: máy chậm, 4G chậm, CPU chậm 4×) trên
`astro build --mode perf` + `astro preview` (workerd). Hai bộ dữ liệu:

| Trang                     | Dữ liệu mẫu: Perf / A11y | Dữ liệu thật (420 người, banner thật): Perf / A11y |
| ------------------------- | ------------------------ | --------------------------------------------------- |
| Trang chủ                 | 100 / 100                | 92 / 100                                            |
| Phả đồ (cây / thư mục / danh sách) | 100 / 97        | 96 / 97–100                                         |
| Văn thơ, bài thơ          | 100 / 100                | —                                                   |
| Thư viện, album           | 96–99 / 100              | —                                                   |
| Sự kiện                   | 100 / 100                | 97–98 / 100                                         |
| Tin tức, bài viết, hồ sơ  | 100 / 100                | —                                                   |

Best Practices và SEO: 100 ở mọi trang. Đã sửa để đạt:

- **Phả đồ, CLS 0,385 → 0**: khung "Đang tải phả đồ…" giữ chỗ đúng bằng chiều cao phả đồ (thanh
  tìm + công cụ + khung cây `70dvh`), chân trang không còn bị đẩy xuống khi cây hiện ra.
- **Trang chủ với banner thật, 75 → 92**:
  - Banner có thêm bản ~1000px (`site_settings.banner_small_key`, `srcset`): điện thoại tải
    ~143 KiB thay vì ~466 KiB. Trang quản trị tạo bản này khi tải banner;
    `pnpm db:import-private` tạo bằng Edge headless (`scripts/lib/browser-resize.ts`, cùng cách
    nén với trình duyệt).
  - Phông chữ Hán đậm của câu đối (~10 phần × ~45 KiB cho 14 chữ) chuyển sang tải **sau** sự kiện
    `load` (`<noscript>` vẫn tải ngay): không còn tranh băng thông với ảnh banner. Trước khi tải
    xong, chữ Hán hiện bằng phông có sẵn của máy rồi đổi sang Noto Serif TC.
- A11y 97 ở phả đồ dạng cây: Lighthouse báo `target-size` cho nút tròn **+N / −** (32px) nằm sát
  thẻ người. Nút vẫn đạt tối thiểu 24px của WCAG 2.2 AA; giữ nguyên để không làm rối cây.
- Script làm nóng máy chủ trước khi chấm (lần tải đầu của workerd làm lệch điểm trang đầu tiên).
- Điểm đo local chỉ là ước lượng (không có độ trễ mạng thật, không nén Brotli như Cloudflare).

### Trang công khai khi DB trống

Đã thử: D1 local chỉ migrate, không seed. Mọi trang công khai trả 200 với thông báo "Chưa có …";
hồ sơ/bài không tồn tại trả 404; sitemap chỉ còn 7 trang tĩnh. Vì vậy deploy lần đầu rồi mới nhập
dữ liệu là an toàn.

### Deploy (chưa thực hiện — chờ chủ dự án đồng ý)

- Deploy bằng `pnpm build` + `pnpm exec cf deploy --prebuilt`; lần đầu `cf` tự tạo D1
  `gia-pha-db` và R2 `gia-pha-media` theo `cloudflare.config.ts` (đã thử `--dry-run`, không tải
  lên). Migration remote: `cf d1 migrations apply <uuid>` (cùng bảng `d1_migrations` như Wrangler).
- Kết nối GitHub bằng Workers Builds: build `pnpm build`, deploy
  `cf d1 migrations apply … && cf deploy --prebuilt`; **tắt** build nhánh phụ vì mỗi build nhánh
  tạo một Preview URL không nằm trong ứng dụng Access. Chi tiết: `docs/DEPLOY.md`.
- Dữ liệu thật đưa lên qua trang quản trị (Nhập CSV, Cài đặt), không qua repo hay script remote.

## Milestone 6 — Trang quản trị, đăng nhập bằng Cloudflare Access (15/12/2026)

### Đăng nhập: Cloudflare Access thay mật khẩu (chủ dự án chốt)

Bản M6 đầu tiên (commit a052448) dùng Better Auth + mật khẩu PBKDF2-SHA256 100.000 vòng. Đo bằng
cách cộng CPU tiến trình workerd: đăng nhập đúng **43–45 ms CPU** mỗi request, riêng PBKDF2 ~36–39
ms — gấp ~4 lần mức 10 ms/request của gói Workers Free. Chủ dự án chọn bỏ hẳn mật khẩu, giao việc
đăng nhập cho **Cloudflare Access** (mã PIN qua email). Đã gỡ: Better Auth, bảng phiên/tài khoản/
xác minh, bảng đếm đăng nhập sai, băm mật khẩu, đặt lại/đổi mật khẩu, trang `/dang-nhap`.

- `/quan-tri/*` và `/api/quan-tri/*` do Access đứng trước (cấu hình tay: `docs/DEPLOY.md`).
  Middleware **không tin** Access một cách mù quáng: mỗi request kiểm tra JWT trong header
  `Cf-Access-Jwt-Assertion` (`src/lib/auth/cf-access.ts`, Web Crypto thuần):
  - chỉ `alg = RS256` (chặn `none`, `HS256`…), có `kid`; chữ ký RSASSA-PKCS1-v1_5 SHA-256 bằng khoá
    lấy từ `https://<team domain>/cdn-cgi/access/certs`;
  - `aud` (chuỗi hoặc mảng) chứa `CF_ACCESS_AUD`; `iss` = `https://<team domain>`; `exp`, `nbf`,
    `iat` với độ lệch đồng hồ 60 giây; phải có claim `email` (token dịch vụ không có email bị từ
    chối); token > 16 KB bị từ chối.
  - Cache khoá JWKS trong bộ nhớ isolate 1 giờ; gặp `kid` lạ (Cloudflare xoay khoá) thì tải lại,
    nhưng tối đa 1 lần / 30 giây để không bị lợi dụng gọi ra ngoài liên tục.
- Thiếu/sai JWT → **401**, kể cả khi gọi thẳng `*.workers.dev` (không qua Access). Email hợp lệ
  nhưng không có trong bảng `users` hoặc bị khoá → **403** + ghi nhật ký `access_denied` (người gọi
  đã qua được Access nên không lo bị spam). Thiếu `CF_ACCESS_TEAM_DOMAIN`/`CF_ACCESS_AUD` ở
  production → 500 "Chưa cấu hình đăng nhập" (đóng cửa, không mở cửa).
- Bảng `users`: `email` (duy nhất, chữ thường), `name`, `role` (admin/editor), `banned`. Mỗi request
  quản trị tra bảng này một lần, nên khoá / đổi vai trò có hiệu lực ngay. Migration
  `0001_cloudflare_access` chép người dùng cũ (nếu có) sang `users`, chép email người thao tác vào
  `audit_log.actor_email`, rồi xoá các bảng của Better Auth. Viết tay vì drizzle-kit sinh câu
  `INSERT` sai cho cột mới; snapshot là trạng thái cuối (`pnpm db:generate` báo không có thay đổi).
- Hai giá trị cấu hình khai báo `bindings.secret()` (không bí mật nhưng là thông tin riêng của tài
  khoản — không ghi vào repo công khai).
- **Dev local**: `DEV_AUTH_EMAIL` (trong `.dev.vars`) giả lập người đã đăng nhập; header
  `X-Dev-Auth-Email` cho test e2e (giá trị không có "@" = khách). Hai cách này chỉ chạy khi
  `import.meta.env.DEV` (hằng số lúc build → bị loại khỏi bản production); binding `DEV_AUTH_EMAIL`
  cũng chỉ được khai báo khi `mode !== 'production'`. Có JWT thì JWT luôn được kiểm tra trước, kể cả
  ở dev. Unit test: production bỏ qua cả hai. `.dev.vars` dùng team domain đuôi `.test` (không
  phân giải được) nên JWT giả ở dev bị từ chối mà không gọi ra Internet.
- `CF_ACCESS_CERTS_URL` (thay URL JWKS) chỉ tồn tại ở bản build không phải production, dùng cho
  `pnpm perf:admin`.
- Đăng xuất: link `/cdn-cgi/access/logout` (Access tự xử lý).
- Ứng dụng không còn phiên riêng; thời hạn phiên do Access quyết định (Session duration). Hết
  phiên, fetch của form bị Access chuyển sang trang đăng nhập (khác nguồn) nên thất bại; form báo
  "mất mạng hoặc phiên đã hết", dữ liệu vẫn nằm trong ô để đăng nhập lại ở tab mới rồi lưu tiếp.

### Đo CPU một request quản trị (sau khi đổi sang Access)

`pnpm perf:admin`: bản `astro build --mode perf` chạy bằng `astro preview` (workerd local); script
tự sinh khoá RSA, mở JWKS giả trên 127.0.0.1, ký JWT như Access cho tài khoản mẫu hư cấu, rồi cộng
CPU tiến trình workerd trước/sau N request. Hai lượt (N=60, N=100):

| Request                                                        | CPU workerd / request |
| -------------------------------------------------------------- | --------------------- |
| Tham chiếu: trang chủ công khai `/`                            | 5,0 – 5,2 ms          |
| API quản trị, không có JWT → 401                               | 3,6 ms                |
| API quản trị, JWT sai chữ ký → 401 (vẫn chạy RSA verify)       | 3,4 – 4,1 ms          |
| API quản trị, JWT hợp lệ (verify + tra `users` + tìm thành viên) | 4,7 – 6,6 ms        |
| Trang `/quan-tri`, JWT hợp lệ (verify + tra `users` + 7 truy vấn) | 6,4 – 6,5 ms       |

Kiểm tra chữ ký RSA-2048 chỉ tốn cỡ 1 ms hoặc ít hơn (nằm trong sai số đo); JWKS chỉ tải 1 lần cả
phiên đo. Số trên gồm cả D1 local (SQLite chạy trong workerd; trên Cloudflare thời gian D1 không
tính vào CPU của Worker) nên là cận trên — đều dưới mức 10 ms của gói Free (so với 43–45 ms của
đăng nhập PBKDF2 trước đây).

### CSRF và phân quyền

- Bật `security.checkOrigin` của Astro VÀ middleware tự kiểm tra mọi POST/PUT/PATCH/DELETE: Origin
  phải trùng origin của site; không có Origin thì chỉ chấp nhận `Sec-Fetch-Site: same-origin`.
  Request ghi không có cả hai (curl, script) bị từ chối 403. (Access dùng cookie
  `CF_Authorization` SameSite=Lax; kiểm tra Origin vẫn cần.)
- Phân quyền ở SERVER, hai lớp: middleware theo đường dẫn (đã chuẩn hoá hoa/thường, `//`, mã hoá
  %, dấu `/` cuối) và bộ điều phối `/api/quan-tri/[...path]` theo bảng `ADMIN_ROUTES` (phương
  thức + vai trò cho từng route). Kiểu `Record<AdminRouteKey, AdminHandler>` buộc route nào cũng có
  handler. Test e2e duyệt cả bảng: chưa đăng nhập → 401 mọi route; JWT giả → 401; email lạ → 403;
  biên tập viên gọi API tài khoản → 403.
- Admin không tự khoá / tự đổi vai trò mình và không khoá/hạ quyền admin cuối cùng còn hoạt động.

### Thông tin riêng tư

- Ghi chú nội bộ chỉ hiện trong trang quản trị (test e2e trên mọi trang công khai, kể cả khi người
  xem đã đăng nhập).
- `show_contact`: giữ quy tắc của SPEC 5.3 — bật thì điện thoại, địa chỉ (và ngày sinh đầy đủ của
  người còn sống) hiện công khai; tắt thì không gửi xuống trình duyệt. (Bản M6 đầu từng đổi thành
  "chỉ người đã đăng nhập thấy"; đã trả lại theo yêu cầu chủ dự án.) Trang công khai không đọc danh
  tính nên không tốn truy vấn xác thực.

### Nhật ký (audit_log)

- Ghi mọi thêm/sửa/xoá (kèm các trường đổi `{trường: [cũ, mới]}` hoặc bản chụp khi xoá), nhập/xuất
  CSV, sao lưu, thêm tài khoản, khoá/mở khoá, đổi vai trò, và lần bị từ chối vào trang quản trị.
  Người thao tác lưu bằng **email** (`actor_email`, Access xác nhận) cạnh `user_id`, nên vẫn đọc
  được khi tài khoản đã đổi. Bỏ trường mật khẩu/token, cắt chuỗi dài.

### Nhập CSV, sao lưu

- Luôn xem trước (không ghi) → ghi. Đang có dữ liệu thì phải tick xác nhận ghi đè; trước khi ghi tự
  sao lưu toàn bộ DB ra JSON vào R2 `private/sao-luu/<thời điểm>-truoc-nhap-csv.json` và trả link
  tải (`/api/quan-tri/sao-luu/tai`, cần đăng nhập). Route `/media` không bao giờ phục vụ tiền tố
  `private/` (có test).
- Ghi thay toàn bộ trong MỘT `db.batch` (giao dịch D1): xoá hôn nhân, xoá người, chèn lại, ghi
  nhật ký — lỗi giữa chừng thì không mất dữ liệu cũ (test bằng Miniflare D1).
- Chèn hàng loạt bằng `INSERT … SELECT json_extract(value, …) FROM json_each(?)`: mỗi câu lệnh một
  tham số JSON (≤ 400 KB) → không vướng giới hạn 100 tham số/câu và ~50 truy vấn/request của gói
  Free. Script `db:seed`/`db:import-private` dùng chung hàm này (`src/db/write.ts`).
- Bản sao lưu không chứa mã IP băm (không có mật khẩu nào để lộ); nhật ký tối đa 5.000 dòng mới nhất.

### Ảnh tải lên

- Trình duyệt kiểm tra ảnh gốc (JPEG/PNG/WebP, ≤ 10 MB) rồi nén: cạnh dài 2000px, WebP 0,82 (trình
  duyệt không mã hoá được WebP thì JPEG), thumbnail 480px; xoay theo EXIF.
- Server kiểm tra lại: MIME khai báo phải khớp magic bytes, chỉ JPEG/PNG/WebP (SVG bị từ chối),
  ≤ 10 MB; Content-Type lưu theo magic bytes; kích thước ảnh đọc từ header file.
- Sắp xếp ảnh: kéo thả hoặc nút Lên/Xuống (dùng được bằng bàn phím); lưu bằng MỘT câu UPDATE với
  danh sách id dạng JSON.

### Giao diện quản trị

- Form gửi bằng `fetch` (nhận JSON) để báo lỗi tại chỗ không mất dữ liệu đã nhập; không có JS thì
  vẫn gửi form thường (303 + trang lỗi có nút quay lại).
- Island trong form quản trị dùng `client:load` (không `client:visible`): gõ trước khi island kịp
  hydrate sẽ mất thao tác (đã gặp khi thử ô ngày âm/dương).
- Cảnh báo (đời con ≠ đời cha + 1, ngày giỗ khác ngày mất) trả 409 kèm nút "Vẫn lưu"; vòng lặp tổ
  tiên là lỗi chặn hẳn.
- `pnpm create-admin -- <email> [--role editor] [--name …] [--remote --database-id <uuid>]`: thêm
  hoặc cập nhật (vai trò + mở khoá) một email trong bảng `users`; thiếu email thì hỏi trong
  terminal. `--remote` ghi qua `cf d1 query --batch` (chưa chạy với Cloudflare thật).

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
- *Sau M7: các tuỳ chọn hiển thị (số đời, hiện con gái, hiện vợ/chồng, hướng cây) đã bỏ theo góp
  ý chủ dự án — luôn hiện đủ, cây dọc; chế độ Cây hiện toàn bộ các đời, không nút +/− (Thư mục
  vẫn mở sẵn 3 đời); xem mục "Sau M7". Ba gạch đầu dòng dưới đây là thiết kế ban đầu.*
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
