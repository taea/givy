#!/usr/bin/env bash
# Build givy and install it locally, then restart the LaunchAgent if one exists.
#
#   scripts/install-local.sh            # version from `git describe`
#   VERSION=v0.7.0-taea.9 scripts/install-local.sh
#
# Env:
#   GIVY_INSTALL_DIR   install directory           (default: ~/.local/bin)
#   GIVY_LAUNCH_LABEL  LaunchAgent label to restart (default: jp.taea.givy)
#   GIVY_PORT          port to health-check         (default: 6271)
#
# macOS notes (both bit us on 2026-12-14):
#   - Overwriting the binary in place keeps the old inode, and the kernel's
#     cached code signature no longer matches -> launchd refuses to spawn it
#     (OS_REASON_CODESIGNING). We copy to a new file and rename it over.
#   - The copy is ad-hoc re-signed, and the first kickstart right after the
#     swap can still be refused, so the restart is retried.
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION="${VERSION:-$(git describe --tags --always --dirty)}"
DEST="${GIVY_INSTALL_DIR:-$HOME/.local/bin}"
LABEL="${GIVY_LAUNCH_LABEL:-jp.taea.givy}"
PORT="${GIVY_PORT:-6271}"

run() {
  if command -v mise >/dev/null 2>&1; then
    mise exec go node pnpm -- "$@"
  else
    "$@"
  fi
}

echo "==> Building givy ${VERSION}"
run make build VERSION="${VERSION}"

echo "==> Installing to ${DEST}/givy"
mkdir -p "${DEST}"
cp givy "${DEST}/givy.new"
if [[ "$(uname -s)" == "Darwin" ]]; then
  codesign -s - -f "${DEST}/givy.new" 2>/dev/null
fi
if [[ -f "${DEST}/givy" ]]; then
  mv -f "${DEST}/givy" "${DEST}/givy.prev"
fi
mv -f "${DEST}/givy.new" "${DEST}/givy"
"${DEST}/givy" --version

if [[ "$(uname -s)" == "Darwin" ]] && launchctl print "gui/$(id -u)/${LABEL}" >/dev/null 2>&1; then
  echo "==> Restarting LaunchAgent ${LABEL}"
  for attempt in 1 2 3 4 5; do
    launchctl kickstart -k "gui/$(id -u)/${LABEL}" || true
    sleep 2
    if curl -fsS -o /dev/null "http://localhost:${PORT}/"; then
      echo "==> givy is up on http://localhost:${PORT} (attempt ${attempt})"
      exit 0
    fi
  done
  echo "!! givy did not come back on port ${PORT}." >&2
  echo "   Previous binary kept at ${DEST}/givy.prev" >&2
  launchctl print "gui/$(id -u)/${LABEL}" | grep -E 'state|last exit' >&2 || true
  exit 1
fi
