#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

cd "$repo_root/frontend"
npm audit
npm run test:coverage -- --run
npm run build
export PLAYWRIGHT_HEADLESS=1
npm run test:e2e
