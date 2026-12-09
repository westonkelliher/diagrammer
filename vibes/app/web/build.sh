#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Bundles the page (web/src/main.ts) into web/dist/app.js with esbuild, as proc2's
# web/build.sh does. The bundle holds a build-time copy of the backend's stateless draw modules (Render, Shapes,
# Bezier, Links, with Shapes' text width table and the color helper: src/backend.ts imports them from
# vibes/backend/modules) and the real molten-key:
# an export of the commit in web/molten-key.commit into web/molten-key/ (git ignores it), never its working tree.
# env: MOLTEN_KEY_REPO (~/dev/molten-key)
set -euo pipefail
HERE=$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)
APP=$(dirname "$HERE")
fail() { echo "build.sh: $*" >&2; exit 1; }

# -- the pinned molten-key -- #
repo=${MOLTEN_KEY_REPO:-$HOME/dev/molten-key}
files="modules command_pane/keys.ts command_pane/default_bindings.ts"
want=$(cat "$HERE/molten-key.commit") || fail "no web/molten-key.commit"
if [ "$(cat "$HERE/molten-key/.commit" 2>/dev/null)" != "$want $files" ]; then
    tmp=$(mktemp -d "$HERE/molten-key.tmp.XXXXXX")
    trap 'rm -rf "$tmp"' EXIT
    # shellcheck disable=SC2086
    git -C "$repo" archive "$want:vibes" $files 2>/dev/null | tar -x -C "$tmp" 2>/dev/null \
        || fail "cannot export molten-key $want from $repo"
    echo "$want $files" > "$tmp/.commit"
    rm -rf "$HERE/molten-key"
    mv -T "$tmp" "$HERE/molten-key"
fi

# -- the bundle -- #
[ -x "$APP/node_modules/.bin/esbuild" ] || (cd "$APP" && npm install --no-audit --no-fund >/dev/null) || fail "npm install failed"
mkdir -p "$HERE/dist"
"$APP/node_modules/.bin/esbuild" "$HERE/src/main.ts" --bundle --format=esm --platform=browser --target=es2022 \
    --log-level=warning --outfile="$HERE/dist/app.js.tmp"
mv "$HERE/dist/app.js.tmp" "$HERE/dist/app.js"
