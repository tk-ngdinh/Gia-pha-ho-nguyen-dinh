# Góp ý của chủ dự án sau M7 (cần sửa)

Ghi theo thứ tự chủ dự án nêu. Làm lần lượt, mỗi mục xong thì đánh dấu [x].

## 1. Header (src/components/layout/Header.astro)

- [x] Bỏ logo tròn "DH" (ClanSeal ở đầu header). Nếu ClanSeal không còn chỗ dùng nào khác thì xoá component và import thừa.
- [x] Đổi chữ tiêu đề "Gia phả dòng họ" thành **DÒNG HỌ NGUYỄN ĐÌNH** (viết hoa như vậy). Dòng phụ "Nhân sinh do tổ – Uống nước nhớ nguồn" giữ nguyên.
- [x] Bỏ nút cỡ chữ A− / A+ (hiện chỉ hiện từ màn hình `sm` trở lên; không giữ lại ở mobile). Lý do: máy tính đã có Ctrl + cuộn chuột để phóng to/thu nhỏ; điện thoại dùng cỡ chữ mặc định (>= 17px theo SPEC mục 9).
  - Gỡ luôn phần script/CSS/localStorage lưu 4 mức cỡ chữ và các test (unit, e2e, axe) liên quan; cập nhật README, docs/DECISIONS.md (mục M7 "Cỡ chữ" đã bị thay thế).
  - Kiểm tra lại: header gọn trên mobile (menu không vỡ), Lighthouse Accessibility vẫn >= 90, `pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e && pnpm build` đều xanh.
- Ghi chú kỹ thuật: tiêu đề hiện lấy từ `settings.clanName` (site_settings), không cứng trong Header. Tên dòng họ lấy từ site_settings (`clanName`) nếu đã có thì dùng giá trị đó; nếu chưa khớp thì đặt giá trị mặc định/seed là "Nguyễn Đình" và hiển thị chữ hoa bằng CSS hoặc `toUpperCase` có dấu tiếng Việt đúng. Cũng kiểm tra `<title>`, thẻ Open Graph và footer có còn ghi "Gia phả dòng họ" hay không, thống nhất lại nếu cần (hỏi chủ dự án nếu phân vân).

## 2. Phả đồ — bỏ khung "Tuỳ chọn hiển thị" (src/components/tree/FamilyTreeApp.tsx)

Chủ dự án đã chốt: bỏ toàn bộ khung "Tuỳ chọn hiển thị", luôn hiện đầy đủ.

- [x] Xoá khung gồm: "Số đời mở sẵn", "Hiện con gái", "Hiện vợ/chồng", "Hướng cây".
- [x] Mặc định cố định: luôn hiện con gái và vợ/chồng; cây **dọc**; **mở sẵn 3 đời**, người xem bấm nút tròn +/− dưới thẻ để mở/đóng từng nhánh như hiện nay (không mở hết ~418 người ngay từ đầu để giữ cây dễ đọc và mượt trên điện thoại).
- [x] URL: bỏ đọc/ghi các tham số `depth`, `daughters`, `spouses`, `dir`. Link cũ có các tham số này vẫn mở bình thường (bỏ qua tham số). Giữ `view`, `focus`, `root`.
- [x] Xoá code chỉ phục vụ các tuỳ chọn đã bỏ (ví dụ logic ẩn con gái và dòng "và N con gái", chế độ cây ngang) nếu không còn chỗ dùng; sửa/xoá test liên quan (`src/lib/family-tree.test.ts`, `src/lib/tree-layout.test.ts`, `e2e/pha-do.spec.ts`) và `scripts/perf-tree.ts`.
- [x] Cập nhật docs/DECISIONS.md (mục M4 "Vẽ cây": ghi là đã bỏ các tuỳ chọn theo góp ý chủ dự án).
- Kiểm tra: phả đồ dữ liệu mẫu và dữ liệu thật vẫn vẽ đúng, chân trang không nhảy (CLS 0), Lighthouse phả đồ Performance và Accessibility >= 90, e2e + axe xanh.

## 3. Phả đồ — mở toàn bộ cây ngay khi vào trang

Chủ dự án chốt: không mở sẵn 3 đời nữa, vào trang là thấy **toàn bộ** các đời (thay cho quy ước "mở sẵn 3 đời" ở mục 2).

- [x] Luôn hiện toàn bộ cây, mọi nhánh đều mở.
- [x] Bỏ hẳn nút tròn +/− (mở/đóng nhánh, số "+N" người đang ẩn) dưới thẻ ở chế độ Cây. Chế độ Thư mục và Danh sách giữ nguyên (Thư mục là phương án dễ tiếp cận theo SPEC mục 9). Xoá state/logic thu gọn nhánh và test liên quan; link có `focus`/`root` vẫn hoạt động.
- [x] Khi mở trang, cây vừa khung (fit) hoặc zoom vào phần gốc cho dễ định hướng; người xem kéo/zoom để xem tiếp. Link có `focus` vẫn zoom tới người đó.
- [x] Đo lại hiệu năng với dữ liệu thật (418 người) bằng `pnpm perf:tree` và Lighthouse mobile trang /pha-do: Performance và Accessibility >= 90, CLS 0, kéo/zoom vẫn mượt. Nếu không đạt thì báo số liệu và đề xuất cách xử lý, chưa tự đổi mặc định.
- [x] Cập nhật test e2e, docs/DECISIONS.md.

## 4. Menu: gộp Phả ký và Văn thơ vào Tin tức

- [x] Menu chính chỉ còn 5 mục: **Trang chủ · Phả đồ · Thư viện ảnh · Lịch giỗ & Sự kiện · Tin tức** (`src/lib/nav.ts`; footer, sitemap, 404 cũng sửa theo).
- [x] Trang `/tin-tuc` có các tab chuyên mục: **Tin tức · Phả ký · Văn thơ · Công đức**. Thêm `van-tho` vào `POST_CATEGORIES` (migration mới), văn thơ từ nay là bài viết thường, soạn ở mục Bài viết.
- [x] Bỏ module văn thơ riêng (bảng `poems`, trang `/van-tho/*`, admin `/quan-tri/van-tho`). Hiện DB thật chưa có bài văn thơ nào; nếu bảng còn dữ liệu (seed) thì chuyển sang posts trước khi xoá bảng. Bài có chữ Hán – Nôm vẫn nạp phông Hán tự động như trước (HanFont).
- [x] `/pha-ky`, `/van-tho`, `/van-tho/<slug>` chuyển hướng 301 sang tab tương ứng của `/tin-tuc` (hoặc bài viết tương ứng) để link cũ không chết.
- [x] Cập nhật seed hư cấu, test, e2e, ảnh OG theo loại trang, SPEC (mục 5.4, 5.7) và DECISIONS.

## 5. Trang quản trị

- [x] Bỏ mục **Văn thơ** khỏi menu quản trị (đi cùng mục 4).
- [x] Thêm mục **Công đức**: chỉ có chức năng **nhập file Excel (.xlsx)**.
  - Mỗi lần nhập = một đợt công đức: nhập tiêu đề đợt (ví dụ "Công đức tu bổ nhà thờ họ 2026"), chọn file → xem trước bảng → lưu. Kết quả hiện ở tab Công đức của `/tin-tuc` dạng bảng (cuộn ngang được trên điện thoại), có tổng cộng.
  - Có nút tải **file Excel mẫu**. Cột mẫu (chủ dự án đã chốt đủ 6 cột): STT, Họ và tên, Chi/Địa chỉ, Số tiền (đồng), Hiện vật, Ghi chú.
  - Đọc Excel **ở trình duyệt** (không đưa thư viện đọc xlsx vào Worker để giữ bundle nhỏ), gửi JSON lên server; server kiểm tra lại, báo lỗi theo dòng.
  - Sửa/xoá một đợt = nhập lại file thay thế hoặc xoá đợt đó. Ghi audit_log.
- [x] Soạn bài viết (mọi chuyên mục): có nút **chèn ảnh** vào nội dung (tải lên R2 qua đúng luồng kiểm tra ảnh hiện có, nén ở trình duyệt, chèn markdown `![](...)` tại con trỏ; hỗ trợ dán/kéo thả ảnh nếu làm được gọn).
  - **Ảnh đầu tiên trong bài tự làm ảnh bìa** (`posts.cover_key`) hiện ở danh sách tin, trang chủ và thẻ Open Graph. Bài không có ảnh thì dùng ảnh mặc định như hiện nay.
  - Xoá ảnh khỏi R2 khi bài bị xoá (hoặc ghi rõ cách xử lý ảnh mồ côi trong DECISIONS).

## 6. Trang chủ — ô thống kê

- [x] Chỉ giữ **2 ô: số đời, số thành viên**; bỏ ô bài văn thơ, album, ảnh.
- [x] Hai ô cùng kích thước, nằm giữa, cân đối với bề ngang trang (không giãn hết chiều rộng); trên điện thoại hai ô nằm cạnh nhau hoặc xếp dọc đều nhau. Kiểm tra bằng ảnh chụp ở ~390px và ~1280px.

## 7. Phả đồ — thẻ người gọn hơn, đường nối rõ hơn (src/components/tree/, src/lib/tree-layout.ts)

- [x] Đổi bố cục thẻ: **ảnh đại diện (avatar) ở trên, tên ở dưới** (căn giữa), dòng "Đời N" dưới tên. Thẻ hẹp lại để cây bớt dài theo chiều ngang (mỗi khối gia đình có 2–4 thẻ nằm ngang nên tiết kiệm được nhiều).
  - Tên dài cho xuống tối đa 2 dòng, không cắt chữ giữa từ; tên quá dài thì rút gọn có dấu "…" và hiện đủ khi rê chuột/đọc màn hình (aria-label giữ tên đầy đủ).
  - Cập nhật kích thước thẻ trong `tree-layout.ts` để d3 tính khoảng cách đúng, không chồng thẻ (test 500 người vẫn qua).
  - Vùng bấm của thẻ vẫn ≥ 44×44px; chữ vẫn đạt tương phản WCAG AA.
- [x] **Đường nối rõ hơn**: đường cha–con dày hơn (khoảng 2px) và đậm màu hơn (nâu gỗ #5B3A29 hoặc tương đương, tương phản ≥ 3:1 với nền); vạch vợ–chồng màu vàng đồng cũng dày hơn một chút. Giữ đúng quy tắc nối con theo mẹ đã có (DECISIONS M4).
- Kiểm tra: chụp phả đồ dữ liệu thật ở ~390px và ~1280px trước/sau để so; Lighthouse /pha-do vẫn >= 90, CLS 0; `pnpm perf:tree` không chậm hơn đáng kể.

## 8. Tài khoản — xoá hẳn người đã khoá (src/pages/quan-tri/tai-khoan.astro, src/lib/admin/handlers/accounts.server.ts)

- [x] Thêm nút **Xoá** cho tài khoản, **chỉ hiện ở tài khoản đang "Đã khoá"** (phải khoá trước rồi mới xoá được, tránh bấm nhầm). Chỉ admin dùng được (route mới `tai-khoan/xoa`, role `admin`, có CSRF như các route khác).
- [x] Hỏi xác nhận trước khi xoá (hộp xác nhận trong trang, không dùng `alert/confirm` của trình duyệt), ghi rõ email sẽ bị xoá và không hoàn tác được.
- [x] Server: từ chối xoá chính mình và từ chối xoá quản trị viên đang hoạt động cuối cùng (dùng lại `hasOtherActiveAdmin`); từ chối nếu tài khoản chưa bị khoá.
- [x] Xoá dòng khỏi bảng `users`. Khoá ngoại đã `ON DELETE SET NULL` (audit_log, posts, …) và audit_log còn `actor_email`, nên nhật ký và bài viết cũ vẫn giữ nguyên; kiểm tra lại mọi bảng tham chiếu `users.id` (kể cả bảng công đức mới) đều set null, không xoá dây chuyền dữ liệu.
- [x] Ghi audit_log hành động `delete` (entity `user`, kèm email bị xoá).
- [x] Trong khung "Thêm người quản trị" thêm một dòng nhắc: "Email cũng phải được thêm vào policy Access trên Cloudflare (Zero Trust → Access controls → Policies → Quan tri vien) thì mới nhận được mã PIN"; khi xoá/khoá thì nhắc gỡ email khỏi policy đó.
- [x] Test: unit cho handler (không xoá được chính mình, admin cuối, tài khoản chưa khoá; xoá được tài khoản đã khoá), e2e cho nút Xoá; cập nhật docs/DEPLOY.md mục "Thu hồi quyền" và DECISIONS.

## 9. Áp dụng toàn bộ theme của bản Figma — CHỈ đổi giao diện, KHÔNG đổi chức năng

Chủ dự án đã duyệt bản mẫu. Tham chiếu (không commit, đã gitignore): `data/private/mau-giao-dien/trang-chu.html`, `pha-do.html`, `tin-tuc.html` — mở bằng trình duyệt hoặc đọc mã để lấy đúng màu, cỡ, khoảng cách. Các chữ trong `[ngoặc vuông]` là chỗ dữ liệu thật; tên người trong bản mẫu chỉ minh hoạ, KHÔNG chép vào code/seed.

### Nguyên tắc
- Giữ nguyên mọi chức năng, route, điều kiện hiện/ẩn từng mục (trang chủ: mục nào không có dữ liệu thì ẩn như hiện nay), form, URL state phả đồ, trang quản trị (chỉ đổi màu/phông theo token mới), dữ liệu, test logic. Không thêm mục mới của bản Figma mà website chưa có (chi nhánh, dải phân bố theo đời, khu Từ đường, lọc theo nhánh, form "Thư gửi" kiểu mới…).
- Chỉ sửa lớp trình bày: `src/styles/global.css` (token, lớp dùng chung), layout, Header, Footer, Hero, các component/trang công khai.
- Không đưa ảnh/dữ liệu của bản Figma (file `familyData.json`, ảnh) vào repo.

### Token màu và phông (thay `@theme` hiện tại, giữ tên lớp cũ bằng alias nếu cần để khỏi sửa hàng loạt)
- Nền giấy xuyến `#f6f0e3`; nền thẻ `#fbf8f0`; nền phụ `#ebe0cb`; lụa `#e4d6bb`.
- Chữ: mực `#1f1915`, phụ `#4c3f35`, nhạt `#756556`.
- Đỏ son `#96261d` (đậm `#6f1912`), vàng thếp `#b5893e` (sáng `#d9b872`, nhạt `#efe0bc`) — vàng chỉ dùng viền/trang trí; chữ Hán nhỏ màu vàng dùng `#8a6a2e` để đạt tương phản.
- Ngọc bích `#36574f` (nhạt `#e5eee9`) dùng cho thẻ dâu/rể, sự kiện; sơn mài `#1b1310` (vừa `#2c1f19`) cho phần đầu trang chủ và footer.
- Nền trang (body): `#f6f0e3` + `radial-gradient(circle at 20% 0%, rgba(181,137,62,.08), transparent 45%)` + `radial-gradient(circle at 80% 100%, rgba(54,87,79,.05), transparent 50%)` + `repeating-linear-gradient(0deg, rgba(76,63,53,.015) 0 1px, transparent 1px 4px)`.
- Lớp thẻ "khung tranh cuộn" `.card`: nền `#fbf8f0`, viền `1px rgba(181,137,62,.45)`, `box-shadow: inset 0 0 0 4px #fbf8f0, inset 0 0 0 5px rgba(181,137,62,.22), 0 8px 26px -14px rgba(31,25,21,.22)`; bo góc 2px (bỏ bo tròn lớn hiện tại). Nút: góc vuông 2px, đỏ son chữ ngà; nút viền đỏ son.
- Phông giữ như hiện tại (Noto Serif, Be Vietnam Pro, Noto Serif TC tự host). KHÔNG dùng phông thư pháp Ma Shan Zheng.

### Chữ Hán trang trí (header, menu, nhãn mục, footer)
- Vì chữ Hán giờ xuất hiện trên MỌI trang, không nạp toàn bộ Noto Serif TC: tạo một file phông con (subset) chỉ gồm các chữ trang trí cố định (ví dụ 阮廷氏族譜家首頁世系誌祭祀影集代宗親詩文傳春秋書簡長卷一二三四五六七八配典藏祠木出千枝由有本水流萬派溯從源…, lấy đúng danh sách từ bản mẫu), woff2 tự host, `font-display: swap`, preload. Phông Hán đầy đủ vẫn chỉ nạp ở trang có nội dung Hán như hiện nay. Ghi cách tạo subset (script) vào DECISIONS.
- Mọi chữ Hán trang trí có `lang="zh-Hant"` và `aria-hidden="true"` khi chỉ để trang trí (trình đọc màn hình không đọc lặp).

### Header / Footer
- Dải hoa văn chữ hồi (SVG pattern, như bản mẫu) trên cùng.
- **Ấn triện 阮氏家譜** (ô vuông 44px đỏ son, chữ ngà 2×2: 家 阮 / 譜 氏, viền sáng trong, bóng nhẹ) đứng trước tiêu đề "DÒNG HỌ NGUYỄN ĐÌNH" + chữ Hán 阮廷氏族譜 + dòng phụ. Ấn triện THAY cho logo tròn "DH" đã bỏ ở mục 1 (không quay lại logo DH).
- Menu 5 mục giữ thứ tự hiện tại, mỗi mục có chữ Hán nhỏ bên dưới: Trang chủ 首頁, Phả đồ 世系, Tin tức 族誌, Lịch giỗ & Sự kiện 祭祀, Thư viện ảnh 影集; mục đang mở đỏ son + gạch chân. Menu mobile giữ cách hoạt động hiện tại, chỉ đổi kiểu.
- Footer theo đúng footer của bản Figma (xem cuối `trang-chu.html`): dải hoa văn chữ hồi màu vàng nhạt trên cùng, nền sơn mài, 3 cột:
  - Cột 1: ấn triện 阮氏家譜, dòng 阮廷氏族譜 · 小支三, "Dòng họ Nguyễn Đình", dòng phụ, **địa chỉ nhà thờ họ (giữ như footer hiện tại, lấy từ Cài đặt)**; khối câu đối chữ Hán + phiên âm nghiêng, viền trái vàng.
  - Cột 2 "Mục lục gia phả": Trang chủ, Phả đồ (N thành viên), Tin tức · Phả ký · Văn thơ, Lịch giỗ & Sự kiện, Thư viện ảnh nhà thờ họ — các link thật tới route hiện có.
  - Cột 3 "Công đức & Ban tộc biểu": đoạn giới thiệu ngắn + nút viền vàng "Xem danh sách công đức" → tab Công đức của /tin-tuc.
  - Dòng cuối: "© <năm hiện tại> Dòng họ Nguyễn Đình — Tiểu chi III (N đời · M thành viên)." bên trái, 慎終追遠 · 祖德流芳 bên phải.
  - Số thành viên/số đời trong footer lấy từ dữ liệu đã cache (dùng lại số liệu trang chủ, không thêm truy vấn D1 cho mỗi trang; không có dữ liệu thì bỏ phần số). Năm lấy theo giờ Việt Nam. "Tiểu chi III" và 小支三 để thành giá trị trong Cài đặt nếu làm gọn được, không thì hằng số có ghi chú.
  - Trên điện thoại 3 cột xếp dọc; chữ footer không nhỏ hơn 15px, link có vùng chạm đủ 44px chiều cao hoặc khoảng cách đủ (axe target-size).

### Trang chủ (giữ đúng thứ tự và điều kiện hiện có)
- Phần đầu: nền sơn mài + ảnh banner hiện tại + lớp phủ quầng `radial-gradient(ellipse at 50% 42%, rgba(27,19,16,.58) 0%, rgba(27,19,16,.82) 65%, rgba(27,19,16,.94) 100%)`, viền vàng mảnh bên trong; nhãn 阮廷宗祠 · 世系典藏; tiêu đề; dòng phụ nghiêng; vạch chia; câu đối: trên màn hình rộng (≥ lg) chữ Hán dọc hai bên (`writing-mode: vertical-rl`), phiên âm trong hai ô ở giữa; điện thoại giữ cách hiện tại (ngang). Tương phản chữ trên ảnh phải vẫn ≥ 4.5:1 (xem tính toán cũ trong DECISIONS).
- 2 ô số liệu, Giới thiệu dòng họ, Tra cứu phả đồ (thẻ sáng có ấn 尋譜 thay khối nâu tối), Văn thơ truyền đời, Lịch giỗ & sự kiện sắp tới (thẻ ngày âm đỏ son cho giỗ, ngọc bích cho sự kiện, nhãn "Còn N ngày"), Album mới nhất, Tin tức mới nhất, Liên hệ — mỗi tiêu đề mục có nhãn chữ Hán nhỏ phía trên và vạch vàng dưới, như bản mẫu.

### Phả đồ
- Giữ 3 chế độ, ô tìm, nút phóng to/thu nhỏ, panel hồ sơ, toàn bộ logic vẽ cây và quy tắc nối (mục 7).
- Nền khung cây: `#f7f1e4` + chấm lưới `radial-gradient(rgba(181,137,62,.18) 1px, transparent 1px)` 24px. Nhãn đời chữ Hán (世一, 世二…) bên trái mỗi hàng nếu làm gọn được.
- Thẻ người kiểu "phả cách": dải màu 4px trên đầu (đỏ son = thủy tổ/đang chọn, vàng thếp = người trong họ, ngọc bích nhạt `#5f7d74` = dâu/rể, nền thẻ dâu/rể `#f3ede0`), viền vàng, góc 2px; dòng "世二 · Đời 2". Kích thước thẻ không đổi so với mục 7 (để khỏi đụng layout). Chú giải màu ở góc dưới.
- Chế độ Thư mục, Danh sách, panel hồ sơ: đổi màu/thẻ theo token mới.

### Tin tức, Lịch giỗ & Sự kiện, Thư viện ảnh, bài viết, hồ sơ thành viên, 404, trang quản trị
- Áp cùng token, `.card`, tiêu đề mục có ấn triện viền (ví dụ 族誌, 祭祀, 影集) và nhãn chữ Hán, tab đỏ son, phân trang ô vuông, bảng công đức nền tiêu đề `#ebe0cb`, dòng tổng nền `#f6f0e3` (xem `tin-tuc.html`).
- Trang quản trị: chỉ đổi màu/phông theo token, không đổi bố cục.

### Kiểm tra
- [x] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm db:reset && pnpm test:e2e` (cả axe, WCAG 2.1 AA) đều xanh; sửa selector e2e nếu chỉ đổi class.
- [x] Lighthouse mobile trang chủ, /pha-do, /tin-tuc, /su-kien, /thu-vien: Performance và Accessibility ≥ 90; CLS phả đồ vẫn 0. Báo kích thước file phông subset.
- [x] Chụp màn hình các trang công khai ở ~390px và ~1280px, đặt cạnh bản mẫu để so; liệt kê chỗ khác bản mẫu và lý do.
- [x] Cập nhật SPEC mục 9 (Thiết kế: bảng màu mới), DECISIONS (mục "Sau M7 — theme Figma"), README nếu có ảnh/mô tả giao diện.

## 10. Trang chủ — ô "Tra cứu phả đồ" có gợi ý tên như ô tìm ở /pha-do

Hiện tại: gõ tên ở ô tra cứu trang chủ không hiện danh sách gợi ý, phải bấm "Tìm trên phả đồ". Ô tìm ở /pha-do thì hiện ngay danh sách người khớp (ảnh, họ tên, "Đời N · con ông …").

- [x] Ô tra cứu trang chủ hiện gợi ý khi gõ, giống hệt ô ở /pha-do: dùng lại component/logic tìm kiếm của phả đồ (SearchBox, cùng cách so khớp có dấu/không dấu, cùng dòng phụ "Đời N · con ông/bà …"), không viết bộ tìm mới.
- [x] Chọn một gợi ý (chuột, chạm, hoặc ↑/↓ + Enter) → mở /pha-do với người đó được tìm và làm nổi bật (dùng tham số `focus` mà phả đồ đang dùng, xem `src/components/tree/url-state.ts`).
- [x] Enter hoặc bấm "Tìm trên phả đồ" khi chưa chọn gợi ý → giữ hành vi hiện tại (mở /pha-do?q=…). Nút xoá (×) giữ như hiện có; giữ cách hiển thị mobile đã sửa ở commit b124aac (ô không bị kéo cao).
- [x] Hiệu năng trang chủ: KHÔNG tải dữ liệu tìm kiếm khi vào trang. Chỉ nạp island/dữ liệu khi người dùng bấm vào hoặc bắt đầu gõ vào ô, hoặc dùng một API tìm kiếm nhẹ trả tối đa ~8 kết quả. Chọn cách nào thì ghi lý do vào DECISIONS. Lighthouse trang chủ vẫn >= 90, JS tải ban đầu không tăng đáng kể. Form vẫn chạy khi JS chưa tải (submit thường sang /pha-do?q=…).
- [x] Không lộ thêm thông tin: gợi ý chỉ hiện đúng những gì ô tìm ở /pha-do đang hiện cho khách.
- [x] Bàn phím và trình đọc màn hình như ô ở /pha-do (combobox, aria-expanded, aria-activedescendant); axe vẫn xanh.
- [x] Kiểu dáng theo theme mục 9 (khung gợi ý nền thẻ, dòng đang chọn nền vàng nhạt như ở /pha-do).
- [x] Test: e2e gõ tên ở trang chủ → thấy gợi ý → chọn → sang /pha-do đúng người; unit/e2e cũ vẫn qua.

## 11. Trang quản trị — đổi "Nhập / xuất" thành "Sửa cây" (sửa trực tiếp trên cây, thêm thành viên, xuất Excel)

Menu quản trị: mục **Nhập / xuất** (`/quan-tri/nhap-csv`) đổi tên thành **Sửa cây**. Có thể đổi route sang `/quan-tri/sua-cay` nhưng route cũ phải chuyển hướng 301 sang route mới. Chỉ thay giao diện quản trị; giữ nguyên các API ghi, kiểm tra quyền, CSRF, audit_log, kiểm tra vòng lặp tổ tiên, quy đổi âm/dương đang có (tái sử dụng handler `thanh-vien/luu`, `hon-nhan/them|xoa`, `thanh-vien/anh`, `PersonPicker`, `DualDateField`, `QuickPersonEdit`… thay vì viết mới).

### 11.1 Cây để sửa
- [ ] Trang Sửa cây hiện cây phả đồ y như trang công khai /pha-do (dùng lại cùng component cây, cùng bố cục thẻ, ô tìm nhanh, phóng to/thu nhỏ), nhưng ở chế độ quản trị: hiện cả thông tin nội bộ mà trang công khai che (ghi chú nội bộ, ngày sinh đầy đủ của người còn sống…).
- [ ] Bấm vào một người (cả người trong họ lẫn dâu/rể) → mở **khung sửa** cạnh cây (desktop) hoặc toàn màn hình (điện thoại), sửa được MỌI trường thông tin của người đó, ví dụ: họ tên, tên huý, tên tự, giới tính, đời, chi phái, thứ tự con, năm/ngày sinh, tình trạng (còn sống / đã mất / chưa rõ), ngày mất dương hoặc âm (tự quy đổi, hiện ngày còn lại để xác nhận), ngày giỗ âm (tháng/ngày), nơi an táng, tiểu sử, ghi chú nội bộ, ảnh chân dung, cha, mẹ, quan hệ với cha/mẹ (ruột/nuôi/riêng), các vợ/chồng và thứ tự. Danh sách trường lấy đúng theo schema `persons`/`marriages`, không bỏ sót trường nào đang có.
- [ ] Lưu → cây cập nhật ngay (không tải lại cả trang), giữ nguyên vị trí đang xem; báo lỗi rõ ràng cạnh ô bị sai; có nút Huỷ. Mọi lần lưu ghi audit_log như hiện nay.
- [ ] Trong khung sửa có nút **Xoá thành viên** (dùng handler xoá hiện có), có hộp xác nhận trong trang ghi rõ hậu quả (con cái mất liên kết cha/mẹ…), không xoá được nếu handler hiện tại đang chặn.

### 11.2 Thêm thành viên
- [ ] Nút **Thêm thành viên** nổi rõ trên đầu trang Sửa cây. Bấm → mở bảng nhập đầy đủ mọi trường như 11.1, kèm phần **Quan hệ** chọn một trong các kiểu:
  - **Con của …**: chọn cha và/hoặc mẹ (ô tìm theo tên, có hiện đời để khỏi nhầm người trùng tên), chọn quan hệ ruột / nuôi / riêng; đời tự điền = đời cha (hoặc mẹ) + 1 (vẫn sửa được, cảnh báo nếu lệch như hiện nay); thứ tự con tự đề xuất số tiếp theo.
  - **Vợ / chồng của …**: chọn người, thứ tự vợ/chồng tự đề xuất; người mới mặc định là dâu/rể (ngoài dòng họ), đời = đời người kia.
  - **Cha / mẹ của …** (thêm ngược lên trên, ví dụ bổ sung tổ tiên): chọn người con; kiểm tra không tạo vòng lặp.
  - Tuỳ chọn thêm ngay **con cái**: sau khi lưu người mới, có nút "Thêm con cho người này" mở lại bảng với cha/mẹ đã điền sẵn.
- [ ] Cũng có thể thêm nhanh từ khung sửa của một người: nút "Thêm con", "Thêm vợ/chồng" điền sẵn quan hệ với người đang chọn.
- [ ] Sau khi thêm: cây vẽ lại, zoom tới người mới và viền nổi bật.

### 11.3 Xuất Excel danh sách thành viên (dễ nhìn nhất có thể)
- [ ] Nút **Xuất Excel** tạo file `.xlsx` (dùng `src/lib/xlsx.ts` đang có, mở rộng nếu cần; không thêm thư viện nặng vào bundle Worker — kiểm tra kích thước bằng `pnpm bundle-size`). Tên file: `gia-pha-nguyen-dinh-<ngày>.xlsx`.
- [ ] Bố cục đề xuất (chỉnh nếu thấy cách khác dễ đọc hơn, ghi lý do):
  - Trang tính 1 **"Danh sách"**: mỗi người một dòng, sắp theo đời rồi theo chi/thứ tự con; dòng tiêu đề in đậm, nền màu, cố định (freeze) khi cuộn, bật bộ lọc (autofilter); cột: STT, Đời, Họ và tên, Tên huý, Tên tự, Giới tính, Chi phái, Cha, Mẹ, Vợ/Chồng (ghi tên, nhiều người cách nhau bằng "; "), Con (số lượng), Năm/ngày sinh, Tình trạng, Ngày mất (dương), Ngày mất (âm), Ngày giỗ (âm), Nơi an táng, Tiểu sử, Ghi chú nội bộ, Người trong họ/Dâu rể; độ rộng cột vừa nội dung, chữ xuống dòng ở cột dài, ngày định dạng dd/mm/yyyy.
  - Mỗi đời có thể tô nền xen kẽ nhạt để dễ dò dòng; dâu/rể chữ nghiêng hoặc nền khác.
  - Trang tính 2 **"Theo đời"** (nếu làm được gọn): mỗi đời một khối có tiêu đề "Đời N (x người)".
  - Trang tính 3 **"Hướng dẫn"**: giải thích các cột và ký hiệu.
- [ ] File chứa thông tin riêng tư (ghi chú nội bộ, ngày sinh người còn sống) → chỉ tải được khi đã đăng nhập quản trị; ghi audit_log mỗi lần xuất.

### 11.4 Nhập CSV và sao lưu đang có
- [ ] Chủ dự án đã chốt: giữ nguyên chức năng Nhập CSV (ghi đè cả phả hệ, có xem trước và tự sao lưu trước khi ghi như hiện nay), Xuất CSV và Sao lưu JSON; chuyển xuống một khung phụ thu gọn "Nhập / sao lưu nâng cao" ở cuối trang Sửa cây (mặc định đóng, có dòng cảnh báo Nhập CSV sẽ thay toàn bộ phả hệ). Không xoá, vì đây là đường khôi phục khi lỡ tay.

### Kiểm tra
- [ ] Unit test cho phần tính đời/thứ tự tự đề xuất và chặn vòng lặp khi thêm cha/mẹ; e2e: mở Sửa cây → bấm một người → sửa tên → lưu → thấy trên cây và trên /pha-do; thêm con, thêm vợ, thêm cha; xuất Excel tải được file mở đúng (kiểm tra bằng đọc lại file trong test).
- [ ] Editor (biên tập viên) dùng được Sửa cây như hiện nay dùng Nhập/xuất (giữ phân quyền hiện tại); người chưa đăng nhập không gọi được API.
- [ ] Giao diện theo theme mục 9; dùng được trên điện thoại; axe xanh.
- [ ] Cập nhật SPEC mục 6, DECISIONS, README (đổi tên mục).
