#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$repo_root/frontend"

if [[ ! -x node_modules/.bin/playwright ]]; then
  echo "Playwright dependencies are missing. Run 'npm ci' in frontend/ first." >&2
  exit 1
fi

browser_executable="$(node -e 'console.log(require("@playwright/test").chromium.executablePath())')"
if [[ ! -x "$browser_executable" ]]; then
  echo "Playwright Chromium is missing; installing the browser." >&2
  npx playwright install chromium
fi

if [[ -n "${DISPLAY:-}" || -n "${WAYLAND_DISPLAY:-}" || "$(uname -s)" == "Darwin" ]]; then
  export PLAYWRIGHT_HEADLESS=0
  npm run test:e2e -- --headed "$@"
else
  if [[ " $* " == *" --debug "* ]]; then
    echo "Playwright debug mode needs a graphical display. Connect a display or X server and retry." >&2
    exit 1
  fi

  export PLAYWRIGHT_HEADLESS=1
  echo "No graphical display detected; running the tests headlessly." >&2
  npm run test:e2e -- "$@"
fi
