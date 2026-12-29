#!/bin/sh
# Refresh just the upstream procedural artwork. Run from any directory.
set -eu
here=$(CDPATH= cd "$(dirname "$0")" && pwd) || exit 1
cd "$here/../../web"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git clone -q --depth 1 --branch v1.1.0 https://github.com/marmottajr/habblaud.git "$tmp/src"
test "$(git -C "$tmp/src" rev-parse HEAD)" = 467f102c1cae1a3d439e5a9b68da32bc4545c5c8
git -C "$tmp/src" apply "$here/daemon-art.patch"
cp "$tmp/src/LICENSE" Habblaud-LICENSE
echo "export {appearanceFromSeed,characterSprite,poseFrameCount,poseFrameDuration,furnitureSprites,drawFloor,drawWallFace,drawRug,drawScreen,drawBoard,drawClock,drawWindowView,roomTheme,iconSprite} from './src/client/src/art/index'" > "$tmp/art.ts"
echo "export {drawRackLights} from './src/client/src/art/furniture/infrastructure';export {configuredRoomTheme} from './src/client/src/art/theme'" >> "$tmp/art.ts"
# Omit the unused appearance editor translation dictionaries.
echo 'export const tr = key => key' > "$tmp/src/shared/i18n.ts"
npx --yes esbuild@0.28.2 "$tmp/art.ts" --bundle --format=iife --global-name=HabArt --minify --banner:js="/*! Habblaud v1.1.0 — see /Habblaud-LICENSE
$(cat Habblaud-LICENSE)
*/" --outfile=hab-art.js
