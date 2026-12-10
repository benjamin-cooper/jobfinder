# Job Finder installer / updater for Windows.
#   irm https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/install.ps1 | iex
# Installs into %USERPROFILE%\JobFinder (set $env:JOBFINDER_DIR to change). Re-run to update; your data is kept
# (it lives in your browser and in %USERPROFILE%\.job-finder, not in the app folder).
$ErrorActionPreference = 'Stop'

$Repo = 'benjamin-cooper/jobfinder'
$Dir = if ($env:JOBFINDER_DIR) { $env:JOBFINDER_DIR } else { Join-Path $HOME 'JobFinder' }
$Marker = '.job-finder-install'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js isn't installed. Get the LTS version from https://nodejs.org, then run this again."
  return
}
$major = [int](node -p 'process.versions.node.split(".")[0]')
if ($major -lt 20) {
  Write-Host "Node.js $major is too old (need 20 or newer). Update it from https://nodejs.org, then run this again."
  return
}

if ((Test-Path $Dir) -and -not (Test-Path (Join-Path $Dir $Marker))) {
  Write-Host "$Dir already exists and wasn't created by this installer, so it won't be touched."
  Write-Host 'Set $env:JOBFINDER_DIR to another folder and run this again.'
  return
}

$TaskApp = 'JobFinder'
$TaskMorning = 'JobFinder Morning'
$existingTask = Get-ScheduledTask -TaskName $TaskApp -ErrorAction SilentlyContinue
if ($existingTask) {
  # Running in the background from an earlier install: stop it so its files can be replaced.
  Stop-ScheduledTask -TaskName $TaskApp -ErrorAction SilentlyContinue
  Get-NetTCPConnection -LocalPort 4173,4174 -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}

$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("jobfinder-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  Write-Host 'Downloading Job Finder...'
  $zip = Join-Path $Tmp 'jf.zip'
  Invoke-WebRequest -UseBasicParsing "https://codeload.github.com/$Repo/zip/refs/heads/main" -OutFile $zip
  Expand-Archive $zip -DestinationPath $Tmp
  $src = Get-ChildItem $Tmp -Directory | Select-Object -First 1

  New-Item -ItemType Directory -Force -Path $Dir | Out-Null
  Get-ChildItem $Dir -Force | Where-Object { $_.Name -ne 'node_modules' -and $_.Name -ne $Marker } | Remove-Item -Recurse -Force
  Copy-Item (Join-Path $src.FullName '*') $Dir -Recurse -Force
  New-Item -ItemType File -Force -Path (Join-Path $Dir $Marker) | Out-Null
} finally {
  Remove-Item $Tmp -Recurse -Force -ErrorAction SilentlyContinue
}

Set-Location $Dir
Write-Host 'Installing (this takes a minute the first time)...'
npm install --no-audit --no-fund --loglevel=error

# ── Optional: run in the background ───────────────────────────────────────
# Asked only on the first install; re-running to update keeps whatever was chosen.
function Ask($question) { $a = Read-Host "$question [y/N]"; return ($a -match '^[yY]') }

$service = [bool]$existingTask
if ($service) {
  Write-Host ''
  Write-Host 'Job Finder already runs in the background; restarting it with the new version.'
} else {
  Write-Host ''
  if (Ask 'Run Job Finder in the background, starting when you log in? Then it is always at http://localhost:4173 without keeping this window open.') {
    $node = (Get-Command node).Source
    $cmd = "`$env:JOBFINDER_NO_OPEN='1'; Set-Location '$Dir'; & '$node' 'scripts\start.mjs'"
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"$cmd`"" -WorkingDirectory $Dir
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $TaskApp -Action $action -Trigger $trigger -Settings $settings -Description 'Runs Job Finder at http://localhost:4173' -Force | Out-Null
    $service = $true

    if (Ask 'Also open Job Finder at 8am each day so it scans for new jobs? (Skipped when it is already open in a tab.)') {
      $mAction = New-ScheduledTaskAction -Execute $node -Argument "`"$Dir\scripts\morning.mjs`"" -WorkingDirectory $Dir
      $mTrigger = New-ScheduledTaskTrigger -Daily -At 8am
      $mSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
      Register-ScheduledTask -TaskName $TaskMorning -Action $mAction -Trigger $mTrigger -Settings $mSettings -Description 'Opens Job Finder so it runs its daily scan' -Force | Out-Null
    }
  }
}

Write-Host ''
if ($service) {
  Start-ScheduledTask -TaskName $TaskApp
  Write-Host -NoNewline 'Starting Job Finder'
  for ($i = 0; $i -lt 90; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://localhost:4173/ | Out-Null; break } catch { Write-Host -NoNewline '.'; Start-Sleep 1 }
  }
  Write-Host ''
  Start-Process 'http://localhost:4173/'
  Write-Host 'Done. Job Finder is running at http://localhost:4173 and starts when you log in.'
  Write-Host 'To stop it running in the background:'
  Write-Host "  Unregister-ScheduledTask -TaskName '$TaskApp' -Confirm:`$false; Unregister-ScheduledTask -TaskName '$TaskMorning' -Confirm:`$false -ErrorAction SilentlyContinue"
} else {
  Write-Host 'Done. Starting Job Finder at http://localhost:4173 (press Ctrl+C to stop).'
  Write-Host "To start it again later:  cd `"$Dir`"; npm start"
  Write-Host ''
  npm start
}
