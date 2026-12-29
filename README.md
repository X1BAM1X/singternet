# luci-app-singternet (Singternet)

[English](README.md) | [简体中文](README.zh-CN.md)

[![Build and Release](https://github.com/X1BAM1X/singternet/actions/workflows/release.yml/badge.svg)](https://github.com/X1BAM1X/singternet/actions/workflows/release.yml)
![AI-Assisted](https://img.shields.io/badge/AI-assisted-blueviolet)

> Singternet keeps the legacy internal service name `sing-box-raw`, backend path
> `/usr/libexec/singbox-raw` and config directory `/etc/sing-box/` for compatibility.

LuCI app for managing the `sing-box-raw` service: multiple proxy protocols (Hysteria2, VLESS + Reality / TLS,
Trojan, Shadowsocks, VMess), subscriptions (URI / Base64 / Clash YAML), rule sets, routing/DNS rules,
node testing, backups and GPL-3.0-or-later licensed open source.

- Repository: <https://github.com/X1BAM1X/singternet>
- License: GPL-3.0-or-later
- Release packages: `.ipk` (`Architecture: all`) for opkg and `.apk` (`arch: noarch`) for apk-tools 3.
  Both are architecture-independent and work on all OpenWrt architectures (x86_64, aarch64/arm64,
  arm, mips, riscv64, etc.) as long as `sing-box` for that target is installed.

## Screenshots

| Import Link | Subscription |
| --- | --- |
| ![Import Link](docs/screenshots/import-link.png) | ![Subscription](docs/screenshots/subscription.png) |
| **Rule Sets** | **Manual Node Form** |
| ![Rule Sets](docs/screenshots/rule-sets.png) | ![Node Form](docs/screenshots/node-form.png) |

## Files

```text
root/
├── etc/init.d/sing-box-raw
├── usr/libexec/singbox-raw
├── usr/share/luci/menu.d/luci-app-singternet.json
├── usr/share/rpcd/acl.d/luci-app-singternet.json
└── www/luci-static/resources/view/singternet/main.js
```

## Protocol features

### Hysteria2

- Full Hysteria2 outbound options: port hopping (`server_ports`, `hop_interval`, `hop_interval_max`),
  bandwidth (`up_mbps`/`down_mbps`), BBR profile, Salamander/Gecko obfs, TLS/ECH, QUIC/HTTP2 fields,
  dial fields, and optional Realm rendezvous.
- `hy2://` / `hysteria2://` link import parses `mport`, `alpn`, `pinSHA256`, SNI, obfs and insecure.

### VLESS + Reality / TLS

- VLESS outbound with UUID, optional `flow` (`xtls-rprx-vision`), SNI, uTLS fingerprint,
  Reality (`public_key`, `short_id`), or normal TLS fallback, plus transport `tcp`/`ws`/`grpc`/`httpupgrade`.
- `vless://` link import parses UUID, `flow`, `security=reality|tls`, `sni`/`peer`, `fp`, `pbk`, `sid`,
  `alpn`, `insecure`/`allowInsecure`, `type`, `path`, `host`, `serviceName`, and `#` name.
- Reality requires TCP transport, SNI, a 43-character base64url `pbk`, optional even-length hex `sid`
  (max 16 chars), and automatically enables uTLS (default fingerprint `chrome`).

### Trojan

- `trojan://` link import and manual form support TLS parameters, SNI, insecure, ALPN, uTLS fingerprint,
  and `tcp`/`ws`/`grpc`/`httpupgrade` transport.

### Shadowsocks

- Supports common legacy and AEAD methods including `aes-*-gcm`, `chacha20-ietf-poly1305`,
  `2022-blake3-*` and `none`.
- Supports SIP002 (`ss://base64(method:password)@host:port`) and legacy (`ss://base64(method:password@host:port)`)
  links. Shadowsocks plugins are not supported yet.

### VMess

- Supports `vmess://base64(JSON)` links with UUID, `scy`, `aid`, TLS, SNI, ALPN, uTLS fingerprint,
  and `tcp`/`ws`/`grpc`/`httpupgrade` transport.

### Subscription

- In the UI: set a subscription URL and update interval (minutes; `0` disables auto updates),
  save settings, or click “Update Subscription Now”.
- Supports standard Base64-encoded or plain-text URI lists containing
  `hy2://`, `vless://`, `trojan://`, `ss://` and `vmess://`.
- Subscription nodes are tagged `source: subscription`; refreshes replace subscription nodes only and
  keep manually added nodes. Existing node IDs and the active node are preserved by server/credential key.
- When interval > 0, a tagged block in `/etc/crontabs/root` runs `singbox-raw subscription-auto` every
  minute; the backend only fetches when the configured interval has elapsed.
- Subscription metadata lives in `/etc/sing-box/servers.json` under `subscription`.
- Supports Clash / Mihomo YAML subscriptions (common VLESS/Reality, VMess, Trojan, SS and HY2 fields),
  with optional configurable User-Agent in the UI (default `sing-box-raw/1.4`).
- Subscription error handling records last attempt time, node count and skipped count.

### Node management

- Per-node availability/latency test using a temporary sing-box instance and local SOCKS/mixed
  listener; does not switch or interrupt the active proxy.
- Search, source filter (manual/subscription), protocol filter, batch test, and delete all
  subscription-sourced nodes.
- Share link export with QR code modal (HY2, VLESS, Trojan, SS, VMess).

### Routing and DNS rules

- Edit `route.rules` and `dns.rules` as individual JSON rule objects with add/edit/delete/move.
- Change `route.final` and `dns.final` defaults from dropdowns.
- All changes run `sing-box check` first, back up `raw.json`, and automatically restart with rollback
  on restart failure.

### Safety and recovery

- Restore previous `raw.json` / `servers.json` backup with one click (swaps current and backup).
- Mutating actions use a lock directory to avoid cron/UI update races.
- Failed service restart rolls back to the previous raw/store/cron snapshot.
- Rule set list shows reference counts and the exact route/DNS rule indices.

### Rule Set Editor

- Lists `route.rule_set` entries from `/etc/sing-box/raw.json` with referenced/unused status.
- Supports adding, editing, renaming and deleting `remote` (URL, format, update interval, http_client)
  and `local` (path, format) rule sets.
- Renaming a tag automatically updates references in `route.rules` and `dns.rules`.
- Rule sets still referenced by route or DNS rules cannot be deleted.
- Every change is validated with `sing-box check`; `raw.json.bak` is kept and a running
  `sing-box-raw` service is restarted automatically.

- Note: this app targets sing-box 1.14.x (`certificate_public_key_sha256` instead of certificate hash).

## Runtime config

- `/etc/sing-box/raw.json` — main sing-box config used by `sing-box-raw`
- `/etc/sing-box/servers.json` — node database managed by this app
- `/etc/sing-box/raw.json.bak` and `/etc/sing-box/servers.json.bak` — automatic previous-version backups
- Switching nodes automatically updates the TUN `route_exclude_address` entry for the active node's IP literal
- Start/stop controls do not change boot autostart; use the separate autostart button
- `/etc/sing-box/singternet.json` — optional compatibility settings: service name, config path, outbound tag, TUN interface, and whether to manage dnsmasq
- Logs tab shows recent sing-box `logread` output (last 300 lines, ANSI colors stripped)

## Language support

- The UI and backend error messages support Simplified Chinese (source) and English.
- English catalog: `/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo`
- Translation source: `po/en/luci-app-singternet.po`
- Rebuild catalog after editing the source strings or translations:

```sh
python3 scripts/po2lmo.py po/en/luci-app-singternet.po \
  root/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo
```

- Switch UI language in LuCI: System → System → Language and Style → Language, or set
  `uci set luci.main.lang='en' && uci commit luci` and re-login.

## First-time Setup (from zero)

If `/etc/sing-box/raw.json` does not exist yet, the UI shows an initialization section:

- Generates a minimal working config: TUN inbound, DNS `127.0.0.1:5333`, mixed `127.0.0.1:5330` (all interfaces), `direct-out` and a placeholder `main-out`.
- Validates the generated config with `sing-box check` before writing.
- Shows warnings before initialization:
  - TUN conflict warning if other TUN interfaces exist (OpenClash / PassWall / HomeProxy etc. must be stopped first).
  - dnsmasq warning showing current `server` / `noresolv` / `cachesize`; users with custom DNS should disable "Manage dnsmasq" before initializing.
- After initialization, import a node/subscription or add a node manually, then start the service.
- Existing non-empty config files are never overwritten by the initialization action.

## Install on router

Download the latest release from the GitHub Releases page:
<https://github.com/X1BAM1X/singternet/releases>

### OpenWrt 25.12+ (apk)

```sh
scp luci-app-singternet_1.0.0-r1_noarch.apk root@192.168.2.1:/tmp/
ssh root@192.168.2.1
apk add --allow-untrusted /tmp/luci-app-singternet_1.0.0-r1_noarch.apk
```

### OpenWrt 24.10 / 23.05 and older (opkg)

```sh
scp luci-app-singternet_1.0.0-1_all.ipk root@192.168.2.1:/tmp/
ssh root@192.168.2.1
opkg install /tmp/luci-app-singternet_1.0.0-1_all.ipk
```

The packages are unsigned; `--allow-untrusted` is required for apk. They depend on
`luci-base`, `sing-box`, `rpcd-mod-file`, `ucode`, and `kmod-tun`. Install the `sing-box`
package matching your router architecture first.

## Build

### GitHub Actions

The `Build and Release` workflow builds both package formats and uploads artifacts on every push.
Pushing a tag such as `v1.0.0` creates a GitHub Release with:

- `luci-app-singternet_1.0.0-r1_noarch.apk`
- `luci-app-singternet_1.0.0-1_all.ipk`
- `SHA256SUMS`

### Local build

```sh
# Build both packages into dist/ (APK requires apk-tools 3.x)
sh scripts/build-all.sh dist

# Or build separately
python3 scripts/build-ipk.py dist
sh scripts/build-apk.sh dist
```

### OpenWrt SDK

Copy this directory into `package/` of an OpenWrt/ImmortalWrt buildroot and select
`luci-app-singternet` in menuconfig.

## AI-Assisted Build

This project was built with AI assistance: code implementation, English/Chinese localization,
packaging scripts, CI workflows and documentation were drafted with AI and reviewed/maintained
by the repository owner. All AI-assisted contributions are released under the same
GPL-3.0-or-later license, without warranty.

## Pull Requests

Pull requests are welcome, but maintainer time is limited and this is a best-effort,
whenever-I-have-time project. There is no SLA:

- Small, focused PRs with a clear description are the most likely to be reviewed and merged.
- For large refactors or new protocol/runtime features, please open an issue first to discuss direction.
- A PR may sit for a while, be closed, or be cherry-picked/rewritten later; don't take it personally.
- AI-assisted PRs are welcome, but please test your changes and explain what changed.
- By submitting a PR you agree that your contribution is licensed under GPL-3.0-or-later.

## License

This project is licensed under the GNU General Public License v3.0 or later.
See [LICENSE](LICENSE) for the full text.
