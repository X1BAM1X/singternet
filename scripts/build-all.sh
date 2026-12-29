#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$ROOT"
DIST=${1:-dist}
mkdir -p "$DIST"

python3 scripts/po2lmo.py po/en/luci-app-singternet.po \
	root/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo
python3 scripts/build-ipk.py "$DIST"

if command -v apk >/dev/null 2>&1; then
	sh scripts/build-apk.sh "$DIST"
else
	echo "apk-tools not found; skipping APK build" >&2
fi

if ls "$DIST"/*.apk "$DIST"/*.ipk >/dev/null 2>&1; then
	(cd "$DIST" && sha256sum *.apk *.ipk > SHA256SUMS)
fi
