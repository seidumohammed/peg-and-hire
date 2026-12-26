#!/usr/bin/env bash
# Opens the private settings for the live site in Notepad.
set -euo pipefail
FILE="$HOME/.peg-and-hire/live-render-settings.txt"
if [ ! -f "$FILE" ]; then
  echo "Not found: $FILE"
  exit 1
fi
notepad.exe "$(cygpath -w "$FILE")" &
echo "Opened $FILE"
