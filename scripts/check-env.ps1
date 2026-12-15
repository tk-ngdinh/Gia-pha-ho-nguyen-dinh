# Kiem tra moi truong cho du an Website Gia pha (Windows)
# Chay:  powershell -ExecutionPolicy Bypass -File .\check-env.ps1
# Tu cai cac phan con thieu (dung winget):  powershell -ExecutionPolicy Bypass -File .\check-env.ps1 -Install

param([switch]$Install)

$results = @()

function Get-Ver($cmd, $args_) {
    $c = Get-Command $cmd -ErrorAction SilentlyContinue
    if (-not $c) { return $null }
    try { return ((& $cmd @args_ 2>$null) | Select-Object -First 1).ToString().Trim() } catch { return "co (khong doc duoc phien ban)" }
}

function Add-Result($name, $ver, $ok, $note) {
    $script:results += [pscustomobject]@{ Thanh_phan = $name; Phien_ban = $(if ($ver) { $ver } else { "-" }); Trang_thai = $(if ($ok) { "OK" } else { "THIEU" }); Ghi_chu = $note }
}

# 1. Node.js >= 22
$node = Get-Ver "node" @("-v")
$nodeOk = $false
if ($node -match "v(\d+)\.") { $nodeOk = [int]$Matches[1] -ge 22 }
Add-Result "Node.js (>= 22 LTS)" $node $nodeOk "Bat buoc"

# 2. npm
$npm = Get-Ver "npm" @("-v")
Add-Result "npm" $npm ([bool]$npm) "Di kem Node.js"

# 3. pnpm (qua corepack hoac cai rieng)
$pnpm = Get-Ver "pnpm" @("-v")
Add-Result "pnpm" $pnpm ([bool]$pnpm) "Bat buoc - goi quan ly thu vien cua du an"

# 4. Git
$git = Get-Ver "git" @("--version")
Add-Result "Git" $git ([bool]$git) "Bat buoc"

# 5. Git user config
$gitName = if ($git) { (git config --global user.name) } else { $null }
$gitEmail = if ($git) { (git config --global user.email) } else { $null }
Add-Result "Git user.name / email" "$gitName <$gitEmail>" ([bool]($gitName -and $gitEmail)) "Can de commit"

# 6. VS Code (khong bat buoc)
$code = Get-Ver "code" @("--version")
Add-Result "VS Code" $code ([bool]$code) "Khuyen nghi"

# 7. winget (de tu cai)
$winget = Get-Ver "winget" @("--version")
Add-Result "winget" $winget ([bool]$winget) "Dung cho -Install"

# 8. Ket noi mang toi npm registry va Cloudflare
foreach ($h in @("registry.npmjs.org", "api.cloudflare.com", "github.com")) {
    $ok = $false
    try { $ok = (Test-NetConnection $h -Port 443 -WarningAction SilentlyContinue).TcpTestSucceeded } catch {}
    Add-Result "Mang: $h" $null $ok "Can de cai thu vien / deploy"
}

# 9. Wrangler da dang nhap Cloudflare chua (chi kiem tra neu co npx)
if ($node) {
    $who = (npx --yes wrangler@latest whoami 2>&1 | Out-String)
    $logged = $who -match "logged in"
    Add-Result "Cloudflare (wrangler whoami)" $null $logged "Chi can khi deploy - chay: npx wrangler login"
}

$results | Format-Table -AutoSize -Wrap

if ($Install) {
    if (-not $winget) { Write-Host "Khong co winget - hay cai thu cong." -ForegroundColor Red; exit 1 }
    if (-not $nodeOk) { winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements }
    if (-not $git)    { winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements }
    if (-not $code)   { winget install --id Microsoft.VisualStudioCode -e --accept-source-agreements --accept-package-agreements }
    if (-not $pnpm)   {
        Write-Host "Bat pnpm qua corepack..." -ForegroundColor Cyan
        corepack enable 2>$null
        if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { npm install -g pnpm }
    }
    if (-not ($gitName -and $gitEmail)) {
        Write-Host 'Nho cau hinh Git:  git config --global user.name "Ten Ban"  va  git config --global user.email "email@vd.com"' -ForegroundColor Yellow
    }
    Write-Host "Xong. Dong cua so PowerShell, mo lai roi chay lai script (khong co -Install) de kiem tra." -ForegroundColor Green
}

$missing = ($results | Where-Object { $_.Trang_thai -eq "THIEU" -and $_.Ghi_chu -match "Bat buoc|Can de" }).Count
if ($missing -eq 0) { Write-Host "`nMoi truong DA SAN SANG." -ForegroundColor Green }
else { Write-Host "`nCon $missing muc can xu ly (xem cot THIEU)." -ForegroundColor Yellow }
