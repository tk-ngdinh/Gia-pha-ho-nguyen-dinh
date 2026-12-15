# Khoi tao git va day len GitHub lan dau.
# Chay trong D:\GiaPhaGiongHo:  powershell -ExecutionPolicy Bypass -File .\scripts\init-repo.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

$remote = "https://github.com/tk-ngdinh/Gia-pha-ho-nguyen-dinh.git"

if (-not (git config --global user.name) -or -not (git config --global user.email)) {
    Write-Host 'Chua cau hinh Git. Chay 2 lenh sau roi chay lai script:' -ForegroundColor Yellow
    Write-Host '  git config --global user.name "Ten Cua Ban"'
    Write-Host '  git config --global user.email "email@github"'
    exit 1
}

if (-not (Test-Path ".git")) { git init -b main }
git config core.autocrlf false

$hasOrigin = (git remote) -contains "origin"
if ($hasOrigin) { git remote set-url origin $remote } else { git remote add origin $remote }

git add -A
git status --short
git commit -m "chore: cau hinh ban dau du an (spec, cau hinh editor, git)"
git push -u origin main

Write-Host "`nXong. Repo: https://github.com/tk-ngdinh/Gia-pha-ho-nguyen-dinh" -ForegroundColor Green
