# Triển khai lên Cloudflare

Thứ tự làm lần đầu (mỗi phần một mục bên dưới):

1. [Chuẩn bị tài khoản](#chuẩn-bị-tài-khoản) — đăng nhập `cf`, đăng ký subdomain workers.dev, bật R2.
2. [Cấu hình Cloudflare Access](#cấu-hình-cloudflare-access), **bước 1–4** — lấy team domain và
   AUD tag. Phải làm **trước** khi deploy: Worker khai báo ba secret bắt buộc, lần deploy đầu phải
   có đủ cả ba (xem [Deploy lần đầu](#deploy-lần-đầu-từ-máy)).
3. [Deploy lần đầu từ máy](#deploy-lần-đầu-từ-máy) — tạo Worker, D1, R2 và đặt ba secret trong một
   lệnh; chạy migration; thêm admin đầu tiên; kiểm tra.
4. [Nhập dữ liệu thật](#nhập-dữ-liệu-thật) — qua trang quản trị, không qua repo.
5. [Kết nối GitHub để tự deploy](#kết-nối-github-để-tự-deploy) — mỗi lần push `main` tự deploy.
6. [Cập nhật, quay lại bản cũ, sao lưu](#cập-nhật-quay-lại-bản-cũ-sao-lưu).

Mọi thứ nằm trong gói **miễn phí** của Cloudflare (Workers Free, D1, R2, Zero Trust Free).

Website chạy ở địa chỉ **workers.dev** của Cloudflare (chưa có tên miền riêng):
`https://gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev` — `<tài-khoản>` là subdomain workers.dev
của tài khoản Cloudflare (xem ở **Workers & Pages**, góc phải, mục *Subdomain*).

> Tên nút và mục trong bảng điều khiển của Cloudflare thay đổi theo thời gian; nếu không thấy đúng
> chữ như dưới đây, tìm mục có ý nghĩa tương tự. Mọi bước đều làm trong tài khoản Cloudflare của
> dòng họ, không bước nào do script tự làm.

## Chuẩn bị tài khoản

Các lệnh dưới đây dùng CLI **`cf`** đã cài sẵn trong dự án (chạy bằng `pnpm exec cf …` trong thư
mục dự án). Đăng nhập một lần (mở trình duyệt, nhập mã thiết bị mà lệnh in ra):

```powershell
pnpm exec cf auth login
```

Trên máy không có kho khoá của hệ điều hành, `cf` lưu phiên đăng nhập ở file văn bản trong thư mục
người dùng (ngoài repo); phiên hết hạn sau khoảng 1 giờ, hết thì đăng nhập lại.

Hai việc làm một lần trên bảng điều khiển (thiếu thì `cf deploy` lỗi, nhưng chưa tạo gì):

- **Đăng ký subdomain workers.dev**: dash.cloudflare.com → **Workers & Pages** → trang bắt đầu
  (onboarding) hỏi subdomain, ví dụ `nguyendinh`. Không cần tạo Worker mẫu. Thiếu bước này:
  *"You need to register a workers.dev subdomain before publishing to workers.dev"*. Subdomain hiện
  công khai trong địa chỉ website và khó đổi về sau.
- **Bật R2**: **R2 Object Storage → Enable / Purchase R2**, gói Free (Cloudflare có thể đòi khai
  phương thức thanh toán dù 0 USD). Thiếu bước này: lỗi `10042 Please enable R2 through the
  Cloudflare Dashboard`. **Không** tạo bucket bằng tay — `cf deploy` tự tạo.

## Deploy lần đầu từ máy

**Chỉ làm khi chủ dự án đã đồng ý deploy.** Lệnh `cf deploy` tạo tài nguyên thật trên tài khoản.

**Điều kiện:** đã [chuẩn bị tài khoản](#chuẩn-bị-tài-khoản) và đã làm **bước 1–4** của
[Cấu hình Cloudflare Access](#cấu-hình-cloudflare-access) (có team domain và AUD tag).
`cloudflare.config.ts` khai báo ba secret bắt buộc (`IP_HASH_SECRET`, `CF_ACCESS_TEAM_DOMAIN`,
`CF_ACCESS_AUD`). Khi Worker chưa tồn tại, `cf deploy` **từ chối** tạo Worker nếu thiếu secret, và
`cf workers secrets update` cũng không đặt trước được → lần đầu phải truyền cả ba bằng
`--secrets-file` (bước B, C).

### Bước A — Kiểm tra trước, không tải gì lên

```powershell
pnpm install
pnpm build
pnpm exec cf deploy --prebuilt --dry-run
```

`pnpm build` báo kích thước Worker (phải dưới giới hạn 3 MiB gzip của gói Free). Lệnh `--dry-run`
liệt kê các binding sẽ có: `env.DB (gia-pha-db)` D1, `env.MEDIA (gia-pha-media)` R2,
`env.ASSETS`. Không tải lên, không tạo gì.

### Bước B — File secret tạm, NGOÀI thư mục dự án

`IP_HASH_SECRET` mã hoá IP người gửi form liên hệ (chống spam, không lưu IP thật) — tạo ngẫu
nhiên, không cần ghi lại ở đâu. Hai giá trị Access lấy ở bước 1 và 4 của phần Access. Trong
PowerShell (thay phần `<…>`):

```powershell
$f = Join-Path $env:TEMP "gia-pha-secrets.env"
$ip = node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))"
Set-Content -Encoding ascii -Path $f -Value @("IP_HASH_SECRET=$ip", "CF_ACCESS_TEAM_DOMAIN=<team>.cloudflareaccess.com", "CF_ACCESS_AUD=<AUD tag>")
```

File này **không bao giờ** nằm trong repo; xoá ngay sau bước C.

### Bước C — Deploy (tự tạo D1, R2 và đặt secret)

```powershell
pnpm exec cf deploy --prebuilt --secrets-file $f
Remove-Item $f
```

- `--prebuilt`: dùng đúng bản vừa `pnpm build` (thư mục `.cloudflare/output`), không build lại.
- Lần đầu, `cf` **tự tạo** D1 `gia-pha-db` và R2 `gia-pha-media` theo `cloudflare.config.ts`
  (không cần tạo tay; `--provision` mặc định bật). Lần sau dùng lại đúng hai tài nguyên đó.
- Danh sách binding in ra có ba dòng `Secret` với giá trị `(hidden)`.
- Kết quả in ra địa chỉ `https://gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev`.

Lúc này website đã chạy nhưng DB **chưa có bảng** → trang công khai báo lỗi/trống cho tới bước D.

Các lần deploy sau **không** cần `--secrets-file`: secret đã nằm trên Worker. Đổi một secret sau
này: bảng điều khiển (**Workers & Pages → gia-pha-ho-nguyen-dinh → Settings → Variables and Secrets
→ Type: Secret**), hoặc

```powershell
pnpm exec cf workers secrets update IP_HASH_SECRET --worker gia-pha-ho-nguyen-dinh --type secret_text --text "<giá trị>"
```

(lệnh này để giá trị trong lịch sử PowerShell; với `IP_HASH_SECRET` nên dùng bảng điều khiển).

### Bước D — Tạo bảng trên D1 thật (migration remote)

```powershell
pnpm exec cf d1 list
pnpm exec cf d1 migrations apply <uuid-của-gia-pha-db>
```

Lệnh thứ hai áp mọi file `migrations/*.sql` chưa chạy, theo thứ tự số, và ghi lại vào bảng
`d1_migrations` (chạy lại nhiều lần không sao). Xem migration nào chưa áp:
`pnpm exec cf d1 migrations list <uuid>`.

### Bước E — Admin đầu tiên

Làm [bước 5 của phần Access](#bước-5--cho-email-quyền-vào-website-bảng-users) (`pnpm create-admin
-- <email> --remote --database-id <uuid>`).

### Bước F — Kiểm tra nhanh

- Trang chủ, `/pha-do`, `/su-kien` mở được (DB trống → hiện thông báo "Chưa có …").
- `/robots.txt` có dòng `Sitemap: https://…workers.dev/sitemap.xml`; `/sitemap.xml` mở được.
- **Settings → Domains & Routes** của Worker: *workers.dev* **Enabled**, *Preview URLs* **Disabled**.
  Xem bằng lệnh (chỉ đọc): `pnpm exec cf workers get gia-pha-ho-nguyen-dinh` → mục `subdomain`
  phải có `"enabled": true` và `"previews_enabled": false`.
- Rồi làm [bước 6–7 của phần Access](#bước-6--không-có-địa-chỉ-phụ-preview-urls).

## Cấu hình Cloudflare Access

Website không có mật khẩu. Trang quản trị (`/quan-tri/...`) và API ghi (`/api/quan-tri/...`)
được **Cloudflare Access** đứng trước bảo vệ: ai mở trang sẽ được hỏi email, Cloudflare gửi **mã
PIN** tới email đó, nhập đúng mã mới vào được. Sau đó Access gắn một "vé" (JWT) vào mỗi request;
Worker kiểm tra chữ ký của vé và tra email trong bảng `users` để biết vai trò (admin / editor).
Phần còn lại của website (phả đồ, văn thơ, ảnh…) vẫn công khai, không cần đăng nhập.

Có **hai lớp** danh sách, cả hai đều phải có email của người quản trị:

| Lớp                        | Quyết định                               | Sửa ở đâu                                   |
| -------------------------- | ---------------------------------------- | ------------------------------------------- |
| Policy của ứng dụng Access | Email nào **nhận được mã PIN**           | Bảng điều khiển Cloudflare Zero Trust       |
| Bảng `users` của website   | Email nào **được vào**, vai trò gì, khoá | `pnpm create-admin` hoặc mục **Tài khoản** |

Email có mã PIN nhưng không có trong bảng `users` (hoặc bị khoá) → trang báo "Chưa được cấp
quyền" (403) và lần thử được ghi vào Nhật ký.

> **CẢNH BÁO: KHÔNG bật Access cho cả Worker.** Trong trang của Worker có nút bật Access một chạm
> (**Settings → Domains & Routes → workers.dev → Enable Cloudflare Access**, hoặc tab **Access →
> Protect this Worker behind Access**, hoặc thẻ **Protect all Workers** ở trang Workers & Pages).
> Các nút này khoá **toàn bộ** Worker — cả trang công khai của dòng họ — sau trang đăng nhập.
> **Chỉ** làm theo bước 3: tạo ứng dụng Self-hosted cho **đúng hai đường dẫn** quản trị.

### Bước 0 — Điều kiện

- Đã [chuẩn bị tài khoản](#chuẩn-bị-tài-khoản) (biết subdomain workers.dev → biết hostname của
  website). Bước 1–4 **không** cần Worker tồn tại: làm trước lần deploy đầu, vì deploy cần team
  domain và AUD tag.
- Bước 5–7 làm **sau** lần deploy đầu (cần D1 thật đã có bảng).

### Bước 1 — Bật Zero Trust và chọn team domain

1. Vào <https://one.dash.cloudflare.com> (hoặc dash.cloudflare.com → **Zero Trust**).
2. Lần đầu, Cloudflare hỏi **tên nhóm (team name)**, ví dụ `giapha-nguyen-dinh`. Team domain sẽ là
   `giapha-nguyen-dinh.cloudflareaccess.com`.
3. Chọn gói **Free** (miễn phí tới 50 người dùng). Cloudflare có thể yêu cầu khai phương thức thanh
   toán dù gói là 0 USD.
4. Xem lại team domain ở **Settings → Custom Pages** (mục *Team domain*) hoặc **Settings →
   General**. Ghi lại: đây là giá trị `CF_ACCESS_TEAM_DOMAIN`.

### Bước 2 — Bật đăng nhập bằng mã PIN qua email

1. **Settings → Authentication → Login methods**.
2. Đảm bảo có **One-time PIN** (thường có sẵn). Không cần thêm Google/Facebook.

### Bước 3 — Tạo ứng dụng Access (Self-hosted) cho hai đường dẫn quản trị

Cloudflare cho phép ứng dụng Access loại Self-hosted dùng hostname workers.dev kèm path
([tài liệu](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)).

1. **Access → Applications → Add an application → Self-hosted**.
2. **Application name**: `Quản trị gia phả`.
3. **Session duration**: ví dụ `24 hours` (hết hạn thì phải nhập mã PIN lại; ngắn hơn = an toàn
   hơn).
4. **Public hostname / Application domain** — thêm **hai** dòng, cùng hostname workers.dev của
   website (không có `https://`):
   - Domain: `gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev`, **Path**: `quan-tri`
   - Domain: `gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev`, **Path**: `api/quan-tri`

   Path bảo vệ cả các trang con (`/quan-tri/thanh-vien/...`). **Không** để trống Path (để trống =
   khoá cả website).
5. **Identity providers**: chỉ chọn **One-time PIN**. Có thể bật *Instant Auth* (bỏ qua trang chọn
   cách đăng nhập khi chỉ có một cách).
6. **Policies → Add a policy**:
   - Policy name: `Quan tri vien` (trang Tài khoản và các lời nhắc trong web gọi đúng tên này)
   - Action: **Allow**
   - Include → Selector **Emails** → nhập từng email người quản trị (đúng email họ dùng để nhận
     mã). Không dùng *Everyone* hay *Emails ending in* `@gmail.com` (ai có Gmail cũng nhận được mã;
     bảng `users` vẫn chặn, nhưng không nên mở rộng lớp ngoài).
7. Phần **CORS**, **Cookie settings**: để mặc định. Lưu ứng dụng.

### Bước 4 — Lấy AUD tag (giá trị cho secret của Worker)

1. Mở lại ứng dụng vừa tạo: **Access → Applications → Quản trị gia phả → Edit → Additional
   settings** (hoặc trang *Overview*). Chép **Application Audience (AUD) Tag** (chuỗi dài ~64 ký
   tự). Đây là `CF_ACCESS_AUD`.
2. **Lần đầu**: đưa team domain và AUD tag vào file secret tạm ở
   [bước B của phần Deploy](#bước-b--file-secret-tạm-ngoài-thư-mục-dự-án) — Worker chưa tồn tại
   nên chưa đặt được bằng lệnh dưới đây. **Về sau** (đổi ứng dụng Access, đổi team), khi Worker
   đã có, đặt lại từng secret (thay phần trong `<…>`):

```powershell
pnpm exec cf workers secrets update CF_ACCESS_TEAM_DOMAIN --worker gia-pha-ho-nguyen-dinh --type secret_text --text "<team>.cloudflareaccess.com"
```

```powershell
pnpm exec cf workers secrets update CF_ACCESS_AUD --worker gia-pha-ho-nguyen-dinh --type secret_text --text "<AUD tag>"
```

   - `CF_ACCESS_TEAM_DOMAIN`: có hay không có `https://` đều được.
   - Cách khác (không để giá trị trong lịch sử lệnh PowerShell): **Workers & Pages →
     gia-pha-ho-nguyen-dinh → Settings → Variables and Secrets → Add → Type: Secret**.

   Hai giá trị này không phải mật khẩu nhưng là thông tin riêng của tài khoản: **không** ghi vào
   repo. Thiếu một trong hai, trang quản trị báo "Chưa cấu hình đăng nhập" (500) thay vì mở cửa.
   Secret `IP_HASH_SECRET` (form liên hệ) đặt cùng cách; giá trị đó **là** bí mật thật, nên dùng
   cách bảng điều khiển.

Worker tự tải khoá công khai từ `https://<team domain>/cdn-cgi/access/certs` và giữ trong bộ nhớ
tối đa 1 giờ; Cloudflare xoay khoá định kỳ thì Worker tự tải lại. Không cần làm gì thêm.

### Bước 5 — Cho email quyền vào website (bảng `users`)

Lấy id của D1 thật:

```powershell
pnpm exec cf d1 list
```

Rồi thêm admin đầu tiên (thay `<uuid-của-D1>`):

```powershell
pnpm create-admin -- ban-toc-bieu@example.com --remote --database-id <uuid-của-D1> --name "Ban tộc biểu"
```

Mặc định vai trò `admin`; thêm `--role editor` cho biên tập viên. Sau khi có một admin, những
người khác thêm ở trang **Quản trị → Tài khoản** — nhớ thêm **cả** email đó vào policy ở bước 3.6.

### Bước 6 — Không có địa chỉ phụ (Preview URLs)

- **Giữ nguyên workers.dev** — đó là địa chỉ chính của website.
- **Preview URLs** (còn gọi *Version URLs*, dạng `<mã>-gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev`)
  là địa chỉ phụ cho từng phiên bản, cũng chạy trên dữ liệu thật. Ứng dụng Access ở bước 3 chỉ
  gắn với hostname chính, nên đã **tắt sẵn** trong `cloudflare.config.ts` (`previewUrls: false`,
  áp dụng khi deploy). Kiểm tra lại sau lần deploy đầu: **Workers & Pages → gia-pha-ho-nguyen-dinh
  → Settings → Domains & Routes** → dòng *Preview URLs / Version URLs* phải là *Disabled* (nếu
  không, bấm **Disable**).
- Dù request đi bằng địa chỉ nào không qua Access, Worker vẫn tự chặn: `/quan-tri` và
  `/api/quan-tri` không có JWT hợp lệ (đúng chữ ký, đúng AUD) luôn nhận **401**, kể cả khi ai đó tự
  đặt header giả.

### Bước 7 — Kiểm tra

1. Mở trang chủ `https://gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev/` trong cửa sổ ẩn danh:
   phải mở **thẳng**, không hỏi đăng nhập (nếu bị hỏi → đã bật nhầm Access cho cả Worker, xem
   cảnh báo ở trên).
2. Vào `/quan-tri` → thấy trang đăng nhập của Cloudflare Access → nhập email → nhận mã PIN qua
   email → nhập mã → vào trang Tổng quan. Góc trên hiện email và vai trò.
3. Thử một email **không** có trong policy: Access vẫn báo "đã gửi mã" nhưng không có mã nào tới.
4. Thử một email có trong policy nhưng **chưa** có trong bảng `users`: trang "Chưa được cấp quyền"
   (403); Nhật ký ghi lại lần bị từ chối.
5. Gọi API quản trị không qua trình duyệt (không có vé Access) phải bị chặn — Access trả trang đăng
   nhập (mã 302/401/403), không bao giờ là dữ liệu:

```powershell
curl.exe -i "https://gia-pha-ho-nguyen-dinh.<tài-khoản>.workers.dev/api/quan-tri/thanh-vien/tim?q=a"
```

6. Kiểm tra secret đã có (chỉ hiện tên, không hiện giá trị):

```powershell
pnpm exec cf workers secrets get CF_ACCESS_AUD --worker gia-pha-ho-nguyen-dinh
```

7. Nút **Đăng xuất** dẫn tới `/cdn-cgi/access/logout` (xoá phiên Access trên hostname này).

### Thu hồi quyền

- **Ngay lập tức**: trang **Tài khoản → Khoá** (mỗi request đều tra bảng `users`, nên có hiệu lực
  từ request kế tiếp).
- Rồi xoá email khỏi policy (bước 3.6; **Zero Trust → Access controls → Policies → Quan tri vien**)
  để người đó không nhận mã PIN nữa; muốn huỷ cả phiên Access đang mở: **Zero Trust → My Team →
  Users → (người dùng) → Revoke session**.
- **Xoá hẳn** (không cần giữ người đó trong danh sách nữa): khoá trước, rồi bấm **Xoá** ở cùng dòng
  (nút chỉ hiện với tài khoản đã khoá; trang hỏi lại trong một hộp xác nhận). Không xoá được chính
  mình hay quản trị viên đang hoạt động cuối cùng. Nhật ký thay đổi, bài viết và đợt công đức do
  người đó tạo **vẫn giữ nguyên** (chỉ bỏ liên kết tới tài khoản; nhật ký còn ghi email). Xoá trong
  trang web **không** gỡ email khỏi policy Access — vẫn phải gỡ bằng tay như trên.
- Muốn người đó quay lại sau khi đã xoá: thêm lại email ở **Tài khoản → Thêm người quản trị** (và
  thêm lại vào policy).

### Sau này khi có tên miền riêng

1. Thêm tên miền vào Cloudflare và gắn vào Worker: **Workers & Pages → gia-pha-ho-nguyen-dinh →
   Settings → Domains & Routes → Add → Custom domain** (ví dụ `giapha.example.vn`).
2. Mở **cùng** ứng dụng Access ở bước 3 → thêm hai dòng hostname mới: `giapha.example.vn` path
   `quan-tri` và `giapha.example.vn` path `api/quan-tri` (thêm cả `www.` nếu dùng). Giữ nguyên
   AUD tag → **không** cần đổi secret.
3. Kiểm tra nguồn gốc (CSRF): `security.checkOrigin` của Astro và middleware đều so `Origin` với
   origin của **chính request**, nên tên miền mới dùng được ngay, không có danh sách "allowed
   origins" nào phải sửa. Chỉ lưu ý: form mở ở hostname này phải gửi về đúng hostname đó (đã đúng
   vì mọi form dùng đường dẫn tương đối).
4. Muốn mọi người chỉ dùng tên miền mới: thêm quy tắc chuyển hướng workers.dev → tên miền mới, hoặc
   khi đó mới tắt workers.dev (`workersDev: false` trong `cloudflare.config.ts`) — và nhớ xoá hai
   dòng hostname workers.dev khỏi ứng dụng Access cho gọn.

### Chạy ở máy local

`pnpm dev` không có Access. Biến `DEV_AUTH_EMAIL` trong `.dev.vars` giả lập người đã đăng nhập
(email phải có trong bảng `users` local, ví dụ tài khoản mẫu `quan-tri@vi-du.test` sau
`pnpm db:reset`). Biến này và header thử nghiệm `X-Dev-Auth-Email` **bị bỏ qua hoàn toàn** ở bản
build production (có unit test).

## Nhập dữ liệu thật

Dữ liệu thật của dòng họ **không bao giờ** đi qua repo (repo công khai). Đưa lên bằng trang quản
trị, sau khi đăng nhập được:

1. **Quản trị → Nhập / xuất**: chọn file `data/private/pha_do_tieu_chi_III.csv` trên máy → **Xem
   trước** (báo lỗi theo số dòng nếu có) → **Ghi**. Trang tự tạo bản sao lưu trước khi ghi.
2. **Quản trị → Cài đặt**: điền tên dòng họ, câu đối, địa chỉ nhà thờ, người liên hệ; tải
   ảnh banner (trình duyệt tự thu nhỏ, tạo thêm bản ~1000px cho điện thoại).
3. Văn thơ, album ảnh, bài viết, sự kiện: thêm ở các mục tương ứng.

## Kết nối GitHub để tự deploy

Sau khi deploy lần đầu chạy ổn, có thể để Cloudflare **tự build và deploy mỗi lần push nhánh
`main`** (Workers Builds, miễn phí):

1. **Workers & Pages → gia-pha-ho-nguyen-dinh → Settings → Builds → Connect** → chọn GitHub, cho
   phép Cloudflare đọc repo `Gia-pha-ho-nguyen-dinh` → nhánh production: `main`.
2. Cấu hình build:

   | Mục              | Giá trị                                                                   |
   | ---------------- | ------------------------------------------------------------------------- |
   | Build command    | `pnpm build`                                                              |
   | Deploy command   | `pnpm exec cf d1 migrations apply <uuid-của-gia-pha-db> && pnpm exec cf deploy --prebuilt` |
   | Root directory   | để trống                                                                  |

   Tên Worker trong bảng điều khiển phải trùng `name` trong `cloudflare.config.ts`
   (`gia-pha-ho-nguyen-dinh`), nếu không build sẽ lỗi. Phiên bản Node lấy từ `.node-version`,
   pnpm lấy từ `packageManager` trong `package.json`. UUID của D1 chỉ nằm trong cấu hình build
   trên Cloudflare, không ghi vào repo.
3. **Tắt build cho nhánh khác** (*Non-production branch builds* / *Preview builds* → tắt): mỗi
   build nhánh phụ sinh ra một **Preview URL** — một địa chỉ phụ không nằm trong ứng dụng Access.
   (Worker vẫn trả 401 cho trang quản trị ở đó, nhưng không nên có địa chỉ phụ.)
4. Push một commit lên `main` → xem tiến trình ở **Deployments → View build history**.

Nếu bước migration trong deploy command báo thiếu quyền (token build không có quyền sửa D1), bỏ
phần `cf d1 migrations apply … &&` khỏi deploy command và chạy migration bằng tay như bước D
**trước** khi push code có migration mới.

## Cập nhật, quay lại bản cũ, sao lưu

- **Cập nhật từ máy** (khi chưa kết nối GitHub): `git pull` → `pnpm build` →
  `pnpm exec cf d1 migrations apply <uuid>` (nếu có file mới trong `migrations/`) →
  `pnpm exec cf deploy --prebuilt`. Luôn áp migration **trước** khi deploy code dùng bảng mới.
- **Quay lại bản trước**: **Workers & Pages → gia-pha-ho-nguyen-dinh → Deployments** → chọn phiên
  bản cũ → **Rollback**. Rollback chỉ đổi code, **không** đổi dữ liệu D1.
- **Sao lưu dữ liệu**: **Quản trị → Nhập / xuất** (CSV thành viên, JSON toàn bộ DB) — lưu file ở
  máy, **không** đưa vào repo. D1 còn có *Time Travel* (khôi phục DB về một thời điểm trong 7 ngày
  gần nhất ở gói Free) trong trang của database trên bảng điều khiển.
