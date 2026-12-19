# Odamdek o'zbekcha ovozni (Azure Speech, Madina) ulaydi. Kalit ekranga chiqarilmaydi.
# 1) Azure portalda Speech resursining "Keys and Endpoint" sahifasidan KEY 1 ni nusxalang.
# 2) Shu skriptni ishga tushiring va region nomini yozing (masalan: westeurope).
Set-Location $PSScriptRoot
$key = (Get-Clipboard -Raw).Trim()
if ($key -notmatch '^[A-Za-z0-9]{32,100}$') { Write-Host "Clipboard'da Azure kaliti topilmadi. KEY 1 ni nusxalab qayta ishga tushiring." -ForegroundColor Red; exit 1 }
$region = (Read-Host "Region (Azure'dagi 'Location/Region', masalan westeurope)").Trim().ToLower() -replace '\s',''
if ($region -notmatch '^[a-z0-9]+$') { Write-Host "Region noto'g'ri." -ForegroundColor Red; exit 1 }

# Sinov: kalit ishlayaptimi
try {
  $ssml = '<speak version="1.0" xml:lang="uz-UZ"><voice name="uz-UZ-MadinaNeural">Salom</voice></speak>'
  Invoke-WebRequest -Method Post -Uri "https://$region.tts.speech.microsoft.com/cognitiveservices/v1" -UseBasicParsing `
    -Headers @{ "Ocp-Apim-Subscription-Key" = $key; "X-Microsoft-OutputFormat" = "audio-24khz-48kbitrate-mono-mp3"; "User-Agent" = "memor" } `
    -ContentType "application/ssml+xml" -Body $ssml | Out-Null
} catch { Write-Host "Kalit yoki region ishlamadi: $($_.Exception.Message)" -ForegroundColor Red; exit 1 }

# .env.local
$envf = ".env.local"
$lines = @(); if (Test-Path $envf) { $lines = Get-Content $envf | Where-Object { $_ -notmatch '^AZURE_SPEECH_(KEY|REGION)=' } }
$lines += "AZURE_SPEECH_KEY=$key"; $lines += "AZURE_SPEECH_REGION=$region"
Set-Content $envf $lines -Encoding utf8

# Vercel (sayt)
foreach ($n in "AZURE_SPEECH_KEY","AZURE_SPEECH_REGION") { vercel env rm $n production --yes 2>$null | Out-Null }
$key | vercel env add AZURE_SPEECH_KEY production 2>$null | Out-Null
$region | vercel env add AZURE_SPEECH_REGION production 2>$null | Out-Null
Set-Clipboard -Value " "
Write-Host "Tayyor: Madina ovozi ulandi. Claude'ga 'ovoz ulandi' deb yozing — saytni qayta joylaydi." -ForegroundColor Green
