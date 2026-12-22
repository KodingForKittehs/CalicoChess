#!/usr/bin/env sh
set -eu

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || {
  echo "Skipping Git hook setup outside a Git working tree."
  exit 0
}

configured_path="$(git -C "$repo_root" config --get core.hooksPath || true)"
if [ -n "$configured_path" ] && [ "$configured_path" != ".githooks" ]; then
  echo "Keeping existing core.hooksPath: $configured_path"
  exit 0
fi

git -C "$repo_root" config core.hooksPath .githooks
