# Runs both trials in a headless browser and prints the results.
$d = $PSScriptRoot; Set-Location $d
function Invoke-Trial($script, $results) {
  Remove-Item "$d\$results", "$d\dev.log" -ErrorAction SilentlyContinue
  $server = Start-Process -FilePath (Get-Command bun).Source -ArgumentList $script -WorkingDirectory $d -PassThru -WindowStyle Hidden -RedirectStandardOutput "$d\dev.log" -RedirectStandardError "$d\dev.err"
  for ($i = 0; $i -lt 100 -and -not $server.HasExited -and -not ((Get-Content "$d\dev.log" -Raw -ErrorAction SilentlyContinue) -match "Open"); $i++) { Start-Sleep -Milliseconds 100 }
  Start-Process -FilePath "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" -ArgumentList "--headless=new", "--disable-gpu", "--no-first-run", "--user-data-dir=$d\profile", "--remote-debugging-port=0", "http://localhost:4179/" -WindowStyle Hidden
  for ($i = 0; $i -lt 200 -and -not $server.HasExited -and -not (Test-Path "$d\$results"); $i++) { Start-Sleep -Milliseconds 100 }
  Start-Sleep -Milliseconds 200; Get-Content "$d\dev.err"
  Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*$d\profile*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path "$d\$results")) { "NO RESULTS for $script"; return }
  (Get-Content "$d\$results" -Raw | ConvertFrom-Json).results | ForEach-Object { "$(if ($_[1]) {'OK    '} else {'FAILED'}) $($_[0]) | $($_[2])" }
}
bun build.ts; Invoke-Trial "serve.ts" "results.json"; Invoke-Trial "dev.ts" "results-separate.json"
Invoke-Trial "install.ts" "results.json"
Invoke-Trial "fallback.ts" "results.json"
