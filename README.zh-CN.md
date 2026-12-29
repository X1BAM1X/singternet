# luci-app-singternet (Singternet)

[English](README.md) | [简体中文](README.zh-CN.md)

[![Build and Release](https://github.com/X1BAM1X/singternet/actions/workflows/release.yml/badge.svg)](https://github.com/X1BAM1X/singternet/actions/workflows/release.yml)
![AI 辅助构建](https://img.shields.io/badge/AI-%E8%BE%85%E5%8A%A9%E6%9E%84%E5%BB%BA-blueviolet)

> Singternet 为避免破坏已有配置，保留旧内部服务名 `sing-box-raw`、后端路径
> `/usr/libexec/singbox-raw` 和配置目录 `/etc/sing-box/`。

Singternet 是一个用于管理 `sing-box-raw` 服务的 LuCI 应用，支持多种代理协议（Hysteria2、
VLESS + Reality/TLS、Trojan、Shadowsocks、VMess）、订阅（URI / Base64 / Clash YAML）、
规则集、路由/DNS 规则、节点测试、备份恢复等功能，基于 GPL-3.0-or-later 开源。

- 仓库：<https://github.com/X1BAM1X/singternet>
- 许可证：GPL-3.0-or-later
- 发布包：opkg 使用的 `.ipk`（`Architecture: all`）和 apk-tools 3 使用的 `.apk`（`arch: noarch`）。
  两者均为架构无关包，适用于所有 OpenWrt 架构（x86_64、aarch64/arm64、arm、mips、riscv64 等），
  只需先为目标架构安装对应的 `sing-box` 包。

## 界面截图

| 导入链接 | 订阅链接 |
| --- | --- |
| ![导入链接](docs/screenshots/import-link.png) | ![订阅链接](docs/screenshots/subscription.png) |
| **规则集** | **手动添加 / 编辑节点** |
| ![规则集](docs/screenshots/rule-sets.png) | ![手动添加节点](docs/screenshots/node-form.png) |

## 文件结构

```text
root/
├── etc/init.d/sing-box-raw
├── usr/libexec/singbox-raw
├── usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo
├── usr/share/luci/menu.d/luci-app-singternet.json
├── usr/share/rpcd/acl.d/luci-app-singternet.json
└── www/luci-static/resources/view/singternet/main.js
```

## 协议支持

### Hysteria2

- 完整 Hysteria2 出站选项：端口跳跃（`server_ports`、`hop_interval`、`hop_interval_max`）、
  带宽（`up_mbps`/`down_mbps`）、BBR 配置、Salamander/Gecko 混淆、TLS/ECH、QUIC/HTTP2 字段、
  拨号字段，以及可选的 Realm 会合。
- `hy2://` / `hysteria2://` 链接导入支持 `mport`、`alpn`、`pinSHA256`、SNI、obfs、insecure。

### VLESS + Reality / TLS

- VLESS 出站支持 UUID、可选 `flow`（`xtls-rprx-vision`）、SNI、uTLS 指纹、Reality
  （`public_key`、`short_id`）或普通 TLS，以及 `tcp`/`ws`/`grpc`/`httpupgrade` 传输。
- `vless://` 链接导入解析 UUID、`flow`、`security=reality|tls`、`sni`/`peer`、`fp`、`pbk`、`sid`、
  `alpn`、`insecure`/`allowInsecure`、`type`、`path`、`host`、`serviceName` 和 `#` 名称。
- Reality 需要 TCP 传输、SNI、43 位 base64url `pbk`、可选偶数位十六进制 `sid`（最多 16 位），
  并会自动启用 uTLS（默认指纹 `chrome`）。

### Trojan

- `trojan://` 链接导入和手动表单支持 TLS 参数、SNI、insecure、ALPN、uTLS 指纹，以及
  `tcp`/`ws`/`grpc`/`httpupgrade` 传输。

### Shadowsocks

- 支持常见旧版和 AEAD 方法，包括 `aes-*-gcm`、`chacha20-ietf-poly1305`、`2022-blake3-*`、`none` 等。
- 支持 SIP002（`ss://base64(method:password)@host:port`）和旧版
  （`ss://base64(method:password@host:port)`）链接；暂不支持 Shadowsocks plugin。

### VMess

- 支持 `vmess://base64(JSON)` 链接，解析 UUID、`scy`、`aid`、TLS、SNI、ALPN、uTLS 指纹，
  以及 `tcp`/`ws`/`grpc`/`httpupgrade` 传输。

## 订阅功能

- 界面可填写订阅 URL、更新间隔（分钟，`0` 关闭自动更新）、User-Agent，保存设置或“立即更新订阅”。
- 支持标准 Base64 编码、纯文本 URI 列表和 Clash / Mihomo YAML 订阅。
- 支持常见 Clash VLESS/Reality、VMess、Trojan、SS、HY2 字段。
- 订阅节点标记为 `source: subscription`，刷新时只替换订阅来源节点，手动添加的节点保留；
  节点 ID 和当前激活节点按服务器/凭据匹配保留。
- 更新间隔大于 0 时写入 `/etc/crontabs/root` 标记块，每分钟由 `subscription-auto` 检查是否到期。
- 订阅元数据保存在 `/etc/sing-box/servers.json` 的 `subscription` 字段中。
- 记录最近更新时间、最近尝试时间、节点数、跳过节点数和上次错误。

## 节点管理

- 节点可用性/延迟测试：启动临时 sing-box 实例和本地 SOCKS/混合端口，不切换、不中断当前代理。
- 支持搜索、来源筛选（手动/订阅）、协议筛选、批量测试、删除全部订阅来源节点。
- 节点支持上移/下移排序。
- 分享链接导出与二维码弹窗（HY2、VLESS、Trojan、SS、VMess）。

## 路由与 DNS 规则

- 以独立 JSON 规则对象编辑 `route.rules` 和 `dns.rules`，支持添加、编辑、删除、上移、下移。
- 下拉框修改 `route.final` 和 `dns.final` 默认出站。
- 所有修改先执行 `sing-box check`，保留 `raw.json` 备份，重启失败时自动回滚。

## 规则集编辑

- 列出 `/etc/sing-box/raw.json` 中 `route.rule_set` 条目，显示引用状态、引用次数和具体引用位置。
- 支持新增、编辑、重命名、删除 `remote`（URL、format、update_interval、http_client）和
  `local`（路径、format）规则集。
- 重命名 tag 时自动更新 `route.rules` 和 `dns.rules` 中的引用。
- 仍被路由或 DNS 规则引用的规则集禁止删除。
- 所有修改执行 `sing-box check`，保留 `raw.json.bak`，运行时自动重启。

## 安全与恢复

- 状态栏“恢复上一份配置”：交换当前配置与上一份备份并重启服务。
- 修改操作使用锁目录，避免 cron 自动更新与网页操作并发写配置。
- 服务重启失败时自动回滚到操作前的 raw/store/cron 快照。
- 规则集列表显示引用次数和具体引用位置。

- 注意：本应用面向 sing-box 1.14.x（使用 `certificate_public_key_sha256` 而非旧证书哈希字段）。

## 运行时配置

- `/etc/sing-box/raw.json` — `sing-box-raw` 使用的主 sing-box 配置
- `/etc/sing-box/servers.json` — 本应用管理的节点数据库
- `/etc/sing-box/raw.json.bak` 和 `/etc/sing-box/servers.json.bak` — 自动保留的上一版备份
- 切换节点时自动更新 TUN `route_exclude_address` 中的当前节点 IP 字面量
- 启动/停止不会改变开机自启，开机自启使用单独按钮控制
- `/etc/sing-box/singternet.json` — 可选兼容设置：服务名、配置路径、出站标签、TUN 接口名以及是否管理 dnsmasq
- 日志选项卡显示最近的 sing-box `logread` 日志（最近 300 行，自动去除 ANSI 颜色码）

## 语言支持

- 界面与后端错误信息支持简体中文（源语言）和英文。
- 英文翻译目录：`/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo`
- 翻译源文件：`po/en/luci-app-singternet.po`
- 修改源字符串或翻译后重新生成：

```sh
python3 scripts/po2lmo.py po/en/luci-app-singternet.po \
  root/usr/lib/lua/luci/i18n/luci-app-singternet.en.lmo
```

- LuCI 切换语言：系统 → 系统 → 语言和界面 → 语言，或执行
  `uci set luci.main.lang='en' && uci commit luci` 后重新登录。

## 从零开始（首次初始化）

如果 `/etc/sing-box/raw.json` 不存在，页面会显示初始化区域：

- 生成最小可用基础配置：TUN 入站、DNS `127.0.0.1:5333`、mixed `127.0.0.1:5330`（所有接口）、`direct-out` 和 `main-out` 占位。
- 写入前会先执行 `sing-box check` 校验。
- 初始化前会显示警告：
  - 如果检测到其他 TUN 接口（OpenClash / PassWall / HomeProxy 等），提示先停用，避免 TUN / 路由冲突。
  - 显示当前 dnsmasq 的 `server` / `noresolv` / `cachesize`；已有自定义 DNS 的用户建议先关闭“管理 dnsmasq”。
- 初始化后导入节点/订阅或手动添加节点，再启动服务。
- 初始化操作不会覆盖已存在的非空配置文件。

## 路由器安装

从 GitHub Releases 下载最新版本：
<https://github.com/X1BAM1X/singternet/releases>

### OpenWrt 25.12+（apk）

```sh
scp luci-app-singternet_1.0.0-r1_noarch.apk root@192.168.2.1:/tmp/
ssh root@192.168.2.1
apk add --allow-untrusted /tmp/luci-app-singternet_1.0.0-r1_noarch.apk
```

### OpenWrt 24.10 / 23.05 及更早版本（opkg）

```sh
scp luci-app-singternet_1.0.0-1_all.ipk root@192.168.2.1:/tmp/
ssh root@192.168.2.1
opkg install /tmp/luci-app-singternet_1.0.0-1_all.ipk
```

包未签名，apk 安装需要 `--allow-untrusted`。依赖 `luci-base`、`sing-box`、
`rpcd-mod-file`、`ucode` 和 `kmod-tun`，请先为路由器架构安装对应的 `sing-box`。

## 构建

### GitHub Actions

`Build and Release` 工作流会在每次推送时构建两种包格式并上传 artifacts。
推送类似 `v1.0.0` 的 tag 会创建 GitHub Release，包含：

- `luci-app-singternet_1.0.0-r1_noarch.apk`
- `luci-app-singternet_1.0.0-1_all.ipk`
- `SHA256SUMS`

### 本地构建

```sh
# 构建两种包到 dist/（APK 需要 apk-tools 3.x）
sh scripts/build-all.sh dist

# 或分别构建
python3 scripts/build-ipk.py dist
sh scripts/build-apk.sh dist
```

### OpenWrt SDK

将本目录复制到 OpenWrt/ImmortalWrt buildroot 的 `package/` 下，在 menuconfig 中勾选
`luci-app-singternet`。

## AI 辅助构建

本项目在 AI 辅助下构建：代码实现、中英文国际化、打包脚本、CI 工作流和文档由 AI 起草，
并由仓库维护者审核维护。所有 AI 辅助贡献均按 GPL-3.0-or-later 许可证发布，不提供任何担保。

## 关于 PR

欢迎 PR，但维护者精力有限，这个项目基本是随缘维护，没有响应 SLA：

- 小而聚焦、说明清楚的 PR 最容易被合并。
- 大型重构、新协议或新运行模式，建议先开 Issue 讨论方向。
- PR 可能会放很久、被关闭，或者只摘录其中一部分重写，别往心里去。
- 欢迎 AI 辅助写的 PR，但请自己先测试并说明改了什么。
- 提交 PR 即表示同意你的贡献按 GPL-3.0-or-later 发布。

## 许可证

本项目采用 GNU General Public License v3.0 或更高版本许可证。
完整文本见 [LICENSE](LICENSE)。
