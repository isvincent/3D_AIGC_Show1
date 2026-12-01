# =========================================================
# 影片壓縮工具（選用）
# GitHub Pages 單一網站上限約 1 GB、單檔上限 100 MB。
# 來源：Movies_original（原始高解析影片），輸出：Movies_web（720p，每支約 25~35 MB）。
# 需求：已安裝 ffmpeg（https://ffmpeg.org/）
# 用法：在專案根目錄執行  powershell -ExecutionPolicy Bypass -File tools\compress-videos.ps1
# 完成後會產生 Movies_web 資料夾，確認無誤再取代 Movies 資料夾。
# =========================================================
$src = Join-Path $PSScriptRoot "..\Movies_original"
$dst = Join-Path $PSScriptRoot "..\Movies_web"
New-Item -ItemType Directory -Force $dst | Out-Null

Get-ChildItem $src -Filter *.mp4 | ForEach-Object {
    $out = Join-Path $dst $_.Name
    if (Test-Path $out) { Write-Host "略過（已存在）：$($_.Name)"; return }
    Write-Host "壓縮中：$($_.Name)"
    & ffmpeg -hide_banner -loglevel error -i $_.FullName `
        -vf "scale=-2:720" -c:v libx264 -preset medium -crf 28 `
        -c:a aac -b:a 96k -movflags +faststart $out
}
Write-Host "完成！輸出位置：$dst"
