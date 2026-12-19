# Telegram bot tokenini clipboard'dan olib .env.local ga yozadi (tokenni ekranga chiqarmaydi)
$tok = (Get-Clipboard | Out-String).Trim()
if ($tok -notmatch '^\d{6,12}:[A-Za-z0-9_-]{30,}$') { Write-Host "Clipboard'da bot tokeni topilmadi. BotFather bergan tokenni nusxalab, qayta ishga tushiring." -ForegroundColor Red; exit 1 }
$f = Join-Path $PSScriptRoot ".env.local"
$lines = @(); if (Test-Path $f) { $lines = Get-Content $f | Where-Object { $_ -notmatch '^TELEGRAM_BOT_TOKEN=' } }
$lines += "TELEGRAM_BOT_TOKEN=$tok"
Set-Content -Path $f -Value $lines -Encoding utf8
$me = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$tok/getMe"
# Bot tavsifi va buyruqlari
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$tok/setMyDescription" -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes('{"description":"Me''mor: biznesingiz tizimiga oddiy gap bilan yozing — men kiritib qo''yaman."}')) | Out-Null
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$tok/setMyCommands" -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes('{"commands":[{"command":"start","description":"Tizimga ulanish"}]}')) | Out-Null
Set-Clipboard -Value " "
Write-Host "Tayyor: @$($me.result.username) ulandi. Token .env.local ga yozildi, clipboard tozalandi." -ForegroundColor Green
