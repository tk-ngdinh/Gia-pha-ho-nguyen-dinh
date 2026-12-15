# Triển khai lên Cloudflare

Hướng dẫn đầy đủ (tạo D1, R2, migration remote, deploy, kết nối GitHub) sẽ được viết ở Milestone
7. Tài liệu này hiện chỉ có phần **đăng nhập quản trị** để chủ dự án làm tay trước.

> Tên nút và mục trong bảng điều khiển của Cloudflare thay đổi theo thời gian; nếu không thấy đúng
> chữ như dưới đây, tìm mục có ý nghĩa tương tự. Mọi bước đều làm trong tài khoản Cloudflare của
> dòng họ, không bước nào do script tự làm.

## Cấu hình Cloudflare Access

Website không có mật khẩu. Trang quản trị (`/quan-tri/...`) và API ghi (`/api/quan-tri/...`)
được **Cloudflare Access** đứng trước bảo vệ: ai mở trang sẽ được hỏi email, Cloudflare gửi **mã
PIN** tới email đó, nhập đúng mã mới vào được. Sau đó Access gắn một "vé" (JWT) vào mỗi request;
Worker kiểm tra chữ ký của vé và tra email trong bảng `users` để biết vai trò (admin / editor).

Có **hai lớp** danh sách, cả hai đều phải có email của người quản trị:

| Lớp                                        | Quyết định                              | Sửa ở đâu                                    |
| ------------------------------------------ | --------------------------------------- | -------------------------------------------- |
| Policy của ứng dụng Access                 | Email nào **nhận được mã PIN**          | Bảng điều khiển Cloudflare Zero Trust        |
| Bảng `users` của website                   | Email nào **được vào**, vai trò gì, khoá | `pnpm create-admin` hoặc mục **Tài khoản**  |

Email có mã PIN nhưng không có trong bảng `users` (hoặc bị khoá) → trang báo "Chưa được cấp
quyền" (403) và lần thử được ghi vào Nhật ký.

### Bước 0 — Điều kiện

- Website đã chạy trên **tên miền riêng** đã thêm vào Cloudflare (ví dụ `giapha.example.vn`).
  Access bảo vệ theo tên miền + đường dẫn; nó **không** bảo vệ địa chỉ `*.workers.dev` (xem bước 6).
- Bảng `users` trên D1 thật đã có ít nhất một admin (bước 5) — làm trước hay sau bước 1–4 đều được.

### Bước 1 — Bật Zero Trust và chọn team domain

1. Vào <https://one.dash.cloudflare.com> (hoặc dash.cloudflare.com → **Zero Trust**).
2. Lần đầu, Cloudflare hỏi **tên nhóm (team name)**, ví dụ `giapha-nguyen-dinh`. Team domain sẽ là
   `giapha-nguyen-dinh.cloudflareaccess.com`.
3. Chọn gói **Free** (miễn phí tới 50 người dùng). Cloudflare có thể yêu cầu khai phương thức thanh
   toán dù gói là 0 USD.
4. Xem lại team domain bất cứ lúc nào ở **Settings → Custom Pages** (mục *Team domain*) hoặc
   **Settings → General**. Ghi lại: đây là giá trị `CF_ACCESS_TEAM_DOMAIN`.

### Bước 2 — Bật đăng nhập bằng mã PIN qua email

1. **Settings → Authentication → Login methods**.
2. Đảm bảo có **One-time PIN** (thường có sẵn). Không cần thêm Google/Facebook.

### Bước 3 — Tạo ứng dụng Access cho trang quản trị

1. **Access → Applications → Add an application → Self-hosted**.
2. **Application name**: `Quản trị gia phả`.
3. **Session duration**: ví dụ `24 hours` (hết hạn thì phải nhập mã PIN lại; ngắn hơn = an toàn
   hơn).
4. **Public hostname / Application domain** — thêm **hai** dòng, cùng tên miền của website:
   - Subdomain/Domain: `giapha.example.vn`, **Path**: `quan-tri`
   - Subdomain/Domain: `giapha.example.vn`, **Path**: `api/quan-tri`

   Path bảo vệ cả các trang con (`/quan-tri/thanh-vien/...`). Nếu website có cả `www.` thì thêm
   hai dòng tương tự cho `www.giapha.example.vn`.
5. **Identity providers**: chỉ chọn **One-time PIN**. Có thể bật *Instant Auth* (bỏ qua trang chọn
   cách đăng nhập khi chỉ có một cách).
6. **Policies → Add a policy**:
   - Policy name: `Người quản trị`
   - Action: **Allow**
   - Include → Selector **Emails** → nhập từng email người quản trị (đúng email họ dùng để nhận
     mã). Có thể dùng *Emails ending in* cho cả một tên miền, nhưng danh sách email cụ thể an toàn
     hơn.
7. Phần **CORS**, **Cookie settings**: để mặc định. Lưu ứng dụng.

### Bước 4 — Lấy AUD tag và đặt secret cho Worker

1. Mở lại ứng dụng vừa tạo (**Access → Applications → Quản trị gia phả → Configure / Overview**).
2. Chép **Application Audience (AUD) Tag** (chuỗi dài ~64 ký tự). Đây là `CF_ACCESS_AUD`.
3. Trong thư mục dự án (PowerShell), đặt hai secret cho Worker (mỗi lệnh hỏi giá trị, dán vào):

```powershell
npx wrangler secret put CF_ACCESS_TEAM_DOMAIN
```

```powershell
npx wrangler secret put CF_ACCESS_AUD
```

   - `CF_ACCESS_TEAM_DOMAIN`: ví dụ `giapha-nguyen-dinh.cloudflareaccess.com` (có hay không có
     `https://` đều được).
   - `CF_ACCESS_AUD`: AUD tag vừa chép.

   Hai giá trị này không phải mật khẩu nhưng là thông tin riêng của tài khoản: **không** ghi vào
   repo. Thiếu một trong hai, trang quản trị báo "Chưa cấu hình đăng nhập" (500) thay vì mở cửa.

Worker tự tải khoá công khai từ `https://<team domain>/cdn-cgi/access/certs` và giữ trong bộ nhớ
tối đa 1 giờ; Cloudflare xoay khoá định kỳ thì Worker tự tải lại. Không cần làm gì thêm.

### Bước 5 — Cho email quyền vào website (bảng `users`)

Lấy id của D1 thật (`pnpm exec cf d1 list`), rồi:

```powershell
pnpm create-admin -- ban-toc-bieu@example.com --remote --database-id <uuid-của-D1> --name "Ban tộc biểu"
```

Mặc định vai trò `admin`; thêm `--role editor` cho biên tập viên. Sau khi có một admin, những
người khác thêm ở trang **Quản trị → Tài khoản** — nhớ thêm **cả** email đó vào policy ở bước 3.6.

### Bước 6 — Địa chỉ `*.workers.dev`

Địa chỉ `https://<tên-worker>.<tài-khoản>.workers.dev` đi thẳng tới Worker, **không qua Access**.
Worker đã tự chặn: request tới `/quan-tri` hay `/api/quan-tri` không có JWT hợp lệ luôn nhận
**401**, kể cả khi ai đó tự đặt header giả. Để gọn hơn, có thể tắt hẳn địa chỉ này: **Workers &
Pages → (worker) → Settings → Domains & Routes → workers.dev → Disable** (và *Preview URLs* nếu có).

### Bước 7 — Kiểm tra

1. Mở cửa sổ ẩn danh, vào `https://giapha.example.vn/quan-tri` → thấy trang đăng nhập của
   Cloudflare Access → nhập email → nhận mã PIN qua email → nhập mã → vào trang Tổng quan. Góc trên
   hiện email và vai trò.
2. Thử một email **không** có trong policy: Access vẫn báo "đã gửi mã" nhưng không có mã nào tới.
3. Thử một email có trong policy nhưng **chưa** có trong bảng `users`: trang "Chưa được cấp quyền"
   (403); Nhật ký ghi lại lần bị từ chối.
4. Kiểm tra `*.workers.dev` (nếu chưa tắt) trả 401:

```powershell
curl.exe -i "https://<tên-worker>.<tài-khoản>.workers.dev/api/quan-tri/thanh-vien/tim?q=a"
```

5. Nút **Đăng xuất** dẫn tới `/cdn-cgi/access/logout` (xoá phiên Access trên tên miền này).

### Thu hồi quyền

- **Ngay lập tức**: trang **Tài khoản → Khoá** (mỗi request đều tra bảng `users`, nên có hiệu lực
  từ request kế tiếp).
- Rồi xoá email khỏi policy (bước 3.6) để người đó không nhận mã PIN nữa; muốn huỷ cả phiên Access
  đang mở: **Zero Trust → My Team → Users → (người dùng) → Revoke session**.

### Chạy ở máy local

`pnpm dev` không có Access. Biến `DEV_AUTH_EMAIL` trong `.dev.vars` giả lập người đã đăng nhập
(email phải có trong bảng `users` local, ví dụ tài khoản mẫu `quan-tri@vi-du.test` sau
`pnpm db:reset`). Biến này và header thử nghiệm `X-Dev-Auth-Email` **bị bỏ qua hoàn toàn** ở bản
build production (có unit test).
