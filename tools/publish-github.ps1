# Đưa game lên GitHub: tạo repo công khai "meo-ve-o", push code và bật GitHub Pages.
# Chạy trong PowerShell đã đăng nhập gh:
#   powershell -ExecutionPolicy Bypass -File D:\game_puzzles\meo-ve-o\tools\publish-github.ps1
$ErrorActionPreference = 'Stop'
$gh = 'C:\Program Files\GitHub CLI\gh.exe'
Set-Location (Split-Path $PSScriptRoot -Parent)

$login = & $gh api user --jq .login
$id = & $gh api user --jq .id
Write-Host "Tai khoan GitHub: $login"

# Dùng email noreply của GitHub để không lộ email thật trong commit công khai
git config user.name $login
git config user.email "$id+$login@users.noreply.github.com"

git add -A
git commit -q -m "Meo Ve O: game xep meo ve o (web, 5 man, bo giai, 4 booster)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"

& $gh repo create meo-ve-o --public --source . --remote origin --push --description "Meo Ve O - game giai do xep meo (HTML/JS), co bo giai kiem tra man"

# Bật GitHub Pages từ nhánh main, thư mục gốc
& $gh api -X POST "repos/$login/meo-ve-o/pages" -f "source[branch]=main" -f "source[path]=/" | Out-Null

Write-Host ""
Write-Host "Repo:    https://github.com/$login/meo-ve-o"
Write-Host "Choi:    https://$login.github.io/meo-ve-o/  (cho 1-2 phut de Pages build)"
