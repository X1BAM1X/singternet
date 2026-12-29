#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
set -eu

ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$ROOT"
DIST=${1:-dist}
mkdir -p "$DIST"

PKG_NAME=$(sed -n 's/^PKG_NAME:=//p' Makefile | head -n 1)
PKG_VERSION=$(sed -n 's/^PKG_VERSION:=//p' Makefile | head -n 1)
PKG_RELEASE=$(sed -n 's/^PKG_RELEASE:=//p' Makefile | head -n 1)
if [ -z "${PKG_NAME:-}" ] || [ -z "${PKG_VERSION:-}" ]; then
	echo "Failed to parse PKG_NAME/PKG_VERSION from Makefile" >&2
	exit 1
fi
PKG_RELEASE=${PKG_RELEASE:-1}
VERSION="${PKG_VERSION}-r${PKG_RELEASE}"

if command -v python3 >/dev/null 2>&1; then
	python3 scripts/po2lmo.py po/en/luci-app-singternet.po \
		root/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo >/dev/null
fi

OUT="$DIST/${PKG_NAME}_${VERSION}_noarch.apk"
rm -f "$OUT"

apk mkpkg \
	--files root \
	--info "name:${PKG_NAME}" \
	--info "version:${VERSION}" \
	--info "description:LuCI support for Singternet sing-box proxy manager" \
	--info "arch:noarch" \
	--info "license:GPL-3.0-or-later" \
	--info "origin:local/luci-app-singternet" \
	--info "maintainer:X1BAM1X" \
	--info "url:https://github.com/X1BAM1X/singternet" \
	--info "depends:luci-base sing-box rpcd-mod-file ucode kmod-tun" \
	--script post-install:scripts/post-install.sh \
	-o "$OUT"

echo "Built $OUT"
