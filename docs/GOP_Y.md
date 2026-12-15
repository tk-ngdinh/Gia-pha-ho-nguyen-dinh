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
