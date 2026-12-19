# Me'mor muhandisini internetga ulaydi: sayt (memor-seven.vercel.app) shu noutbukdagi muhandisdan foydalanadi.
# Noutbuk yoqiq va studiya (localhost:3030) ishlab turishi kerak. Oynani yopmang.
$log = Join-Path $env:TEMP "memor-tunnel.log"
Remove-Item $log -ErrorAction SilentlyContinue
$cf = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
while ($true) {
  $p = Start-Process $cf -ArgumentList "tunnel","--no-autoupdate","--url","http://localhost:3030","--logfile",$log -PassThru -WindowStyle Hidden
  $url = $null
  for ($i = 0; $i -lt 60 -and -not $url; $i++) {
    Start-Sleep 1
    if (Test-Path $log) { $m = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -Last 1; if ($m) { $url = $m.Matches[0].Value } }
  }
  if ($url) {
    Start-Sleep 4
    try {
      Invoke-RestMethod -Method Post -Uri "http://localhost:3030/api/engine" -ContentType "application/json" -Body (@{ url = $url } | ConvertTo-Json) | Out-Null
      Write-Host "Tayyor: muhandis internetga ulandi ($url)" -ForegroundColor Green
    } catch { Write-Host "Studiya javob bermadi: localhost:3030 ishlayaptimi?" -ForegroundColor Red }
  } else { Write-Host "Tunnel ochilmadi, qayta urinaman..." -ForegroundColor Yellow }
  $p.WaitForExit()
  Write-Host "Tunnel uzildi, qayta ulanmoqda..." -ForegroundColor Yellow
  Remove-Item $log -ErrorAction SilentlyContinue
}
