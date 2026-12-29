#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build an OpenWrt opkg .ipk package (Architecture: all) for Singternet."""
import gzip
import io
import os
import stat
import sys
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def parse_makefile():
    vals = {}
    for line in (ROOT / "Makefile").read_text().splitlines():
        for key in ("PKG_NAME", "PKG_VERSION", "PKG_RELEASE"):
            if line.startswith(key + ":="):
                vals[key] = line.split(":=", 1)[1].strip()
    return vals


def tar_info(name, mode, size=0, mtime=0):
    info = tarfile.TarInfo(name)
    info.mode = mode
    info.size = size
    info.mtime = mtime
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    return info


def make_data_tar_gz():
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tf:
        root = ROOT / "root"
        paths = [root] + sorted(root.rglob("*"), key=lambda p: p.as_posix())
        for p in paths:
            rel = "." if p == root else "./" + p.relative_to(root).as_posix()
            st = p.lstat()
            if p.is_dir():
                tf.addfile(tar_info(rel if rel != "." else "./", 0o755))
            elif p.is_symlink():
                info = tar_info(rel, 0o777)
                info.type = tarfile.SYMTYPE
                info.linkname = os.readlink(p)
                tf.addfile(info)
            elif p.is_file():
                data = p.read_bytes()
                mode = 0o755 if (st.st_mode & stat.S_IXUSR) else 0o644
                info = tar_info(rel, mode, len(data))
                tf.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def make_control_tar_gz(control_text):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tf:
        data = control_text.encode()
        tf.addfile(tar_info("./control", 0o644, len(data)), io.BytesIO(data))
        postinst = (ROOT / "scripts" / "post-install.sh").read_bytes()
        tf.addfile(tar_info("./postinst", 0o755, len(postinst)), io.BytesIO(postinst))
    return buf.getvalue()


def main():
    dist = Path(sys.argv[1] if len(sys.argv) > 1 else "dist")
    if not dist.is_absolute():
        dist = ROOT / dist
    dist.mkdir(parents=True, exist_ok=True)

    vals = parse_makefile()
    name = vals["PKG_NAME"]
    version = vals["PKG_VERSION"]
    release = vals.get("PKG_RELEASE", "1")
    ipk_version = f"{version}-{release}"

    data_tar = make_data_tar_gz()
    data_bytes = sum(len(p.read_bytes()) for p in (ROOT / "root").rglob("*") if p.is_file())

    control = f"""Package: {name}
Version: {ipk_version}
Depends: luci-base, sing-box, rpcd-mod-file, ucode, kmod-tun
Source: local/luci-app-singternet
SourceName: {name}
License: GPL-3.0-or-later
Section: luci
URL: https://github.com/X1BAM1X/singternet
Maintainer: X1BAM1X
Architecture: all
Installed-Size: {data_bytes}
Description: LuCI support for Singternet sing-box proxy manager
"""
    control_tar = make_control_tar_gz(control)

    out = dist / f"{name}_{ipk_version}_all.ipk"
    with tarfile.open(out, "w:gz", format=tarfile.GNU_FORMAT) as tf:
        for fname, data in (
            ("./debian-binary", b"2.0\n"),
            ("./data.tar.gz", data_tar),
            ("./control.tar.gz", control_tar),
        ):
            tf.addfile(tar_info(fname, 0o644, len(data)), io.BytesIO(data))
    print(f"Built {out}")


if __name__ == "__main__":
    main()
