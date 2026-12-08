#!/usr/bin/env bash
set -euo pipefail

# Verify real fontconfig resolution (document.fonts.check() returns true even when
# fonts are missing if no @font-face rules exist, so fc-match is mandatory).
for pair in \
  "Inter:Inter" \
  "Noto Sans SC:Noto Sans CJK" \
  "JetBrains Mono:JetBrains Mono"
do
  family="${pair%%:*}"
  expected="${pair##*:}"
  resolved="$(fc-match "$family")"
  echo "[fontconfig] $family -> $resolved"
  if ! echo "$resolved" | grep -qi "$expected"; then
    echo "ERROR: Expected font family '$expected' for query '$family', got '$resolved'" >&2
    exit 1
  fi
done

echo "All required SIL OFL fonts resolved successfully."
