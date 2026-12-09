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

Write-Host ''
Write-Host 'Done. Starting Job Finder at http://localhost:4173 (press Ctrl+C to stop).'
Write-Host "To start it again later:  cd `"$Dir`"; npm start"
Write-Host ''
npm start
