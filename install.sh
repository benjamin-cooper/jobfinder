#!/usr/bin/env bash
# Job Finder installer / updater for Mac and Linux.
#   curl -fsSL https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/install.sh | bash
# Installs into ~/JobFinder (set JOBFINDER_DIR to change). Re-run to update; your data is kept
# (it lives in your browser and in ~/.job-finder, not in the app folder).
set -euo pipefail

REPO="benjamin-cooper/jobfinder"
DIR="${JOBFINDER_DIR:-$HOME/JobFinder}"
MARKER=".job-finder-install"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Get the LTS version from https://nodejs.org, then run this again."
  exit 1
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Node.js $NODE_MAJOR is too old (need 20 or newer). Update it from https://nodejs.org, then run this again."
  exit 1
fi

if [ -d "$DIR" ] && [ ! -f "$DIR/$MARKER" ]; then
  echo "$DIR already exists and wasn't created by this installer, so it won't be touched."
  echo "Set JOBFINDER_DIR to another folder, e.g.:  JOBFINDER_DIR=\$HOME/JobFinder2 bash install.sh"
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Downloading Job Finder..."
curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" -o "$TMP/jf.tar.gz"
mkdir -p "$TMP/src"
tar -xzf "$TMP/jf.tar.gz" -C "$TMP/src" --strip-components=1

mkdir -p "$DIR"
# Replace the app files but keep installed packages
find "$DIR" -mindepth 1 -maxdepth 1 ! -name node_modules ! -name "$MARKER" -exec rm -rf {} +
cp -R "$TMP/src/." "$DIR/"
touch "$DIR/$MARKER"

cd "$DIR"
echo "Installing (this takes a minute the first time)..."
npm install --no-audit --no-fund --loglevel=error

# ── Optional: run in the background (Mac only) ─────────────────────────────
# Asked only on the first install; re-running to update keeps whatever was chosen.
ask() {
  local ans=""
  if [ -r /dev/tty ]; then read -r -p "$1 [y/N] " ans < /dev/tty || ans=""; fi
  case "$ans" in [yY]*) return 0 ;; *) return 1 ;; esac
}
xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

APP_LABEL="com.jobfinder.app"
MORNING_LABEL="com.jobfinder.morning"
AGENTS="$HOME/Library/LaunchAgents"
SERVICE=0

if [ "$(uname)" = "Darwin" ]; then
  NODE_BIN="$(command -v node)"
  ENV_PATH="$(dirname "$NODE_BIN"):/usr/bin:/bin:/usr/sbin:/sbin"
  UID_NUM="$(id -u)"
  mkdir -p "$AGENTS" "$HOME/Library/Logs"

  if [ -f "$AGENTS/$APP_LABEL.plist" ]; then
    SERVICE=1
    echo ""
    echo "Job Finder already runs in the background; restarting it with the new version."
  else
    echo ""
    if ask "Run Job Finder in the background, starting when you log in? Then it's always at http://localhost:4173 without keeping Terminal open."; then
      cat > "$AGENTS/$APP_LABEL.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$APP_LABEL</string>
  <key>ProgramArguments</key>
  <array><string>$(xml "$NODE_BIN")</string><string>$(xml "$DIR/scripts/start.mjs")</string></array>
  <key>WorkingDirectory</key><string>$(xml "$DIR")</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$(xml "$ENV_PATH")</string>
    <key>JOBFINDER_NO_OPEN</key><string>1</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$(xml "$HOME/Library/Logs/jobfinder.log")</string>
  <key>StandardErrorPath</key><string>$(xml "$HOME/Library/Logs/jobfinder-error.log")</string>
</dict>
</plist>
PLIST
      SERVICE=1
      if ask "Also open Job Finder at 8am each day so it scans for new jobs? (Skipped when it's already open in a tab.)"; then
        cat > "$AGENTS/$MORNING_LABEL.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$MORNING_LABEL</string>
  <key>ProgramArguments</key>
  <array><string>$(xml "$NODE_BIN")</string><string>$(xml "$DIR/scripts/morning.mjs")</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$(xml "$ENV_PATH")</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>8</integer><key>Minute</key><integer>0</integer></dict>
</dict>
</plist>
PLIST
        launchctl bootout "gui/$UID_NUM/$MORNING_LABEL" 2>/dev/null || true
        launchctl bootstrap "gui/$UID_NUM" "$AGENTS/$MORNING_LABEL.plist"
      fi
    fi
  fi
fi

echo ""
if [ "$SERVICE" = 1 ]; then
  if launchctl print "gui/$UID_NUM/$APP_LABEL" >/dev/null 2>&1; then
    launchctl kickstart -k "gui/$UID_NUM/$APP_LABEL"
  else
    launchctl bootstrap "gui/$UID_NUM" "$AGENTS/$APP_LABEL.plist"
  fi
  printf "Starting Job Finder"
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null http://localhost:4173/ 2>/dev/null; then break; fi
    printf "."; sleep 1
  done
  echo ""
  open http://localhost:4173/
  echo "Done. Job Finder is running at http://localhost:4173 and starts when you log in."
  echo "To stop it running in the background:"
  echo "  launchctl bootout gui/$UID_NUM/$APP_LABEL; launchctl bootout gui/$UID_NUM/$MORNING_LABEL 2>/dev/null; rm -f $AGENTS/com.jobfinder.*.plist"
else
  echo "Done. Starting Job Finder at http://localhost:4173 (press Ctrl+C to stop)."
  echo "To start it again later:  cd \"$DIR\" && npm start"
  echo ""
  npm start
fi
