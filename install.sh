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

echo ""
echo "Done. Starting Job Finder at http://localhost:4173 (press Ctrl+C to stop)."
echo "To start it again later:  cd \"$DIR\" && npm start"
echo ""
npm start
