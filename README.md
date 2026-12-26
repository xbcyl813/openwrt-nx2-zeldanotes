# nx2-zeldanotes — OpenWrt 插件

> [!WARNING]
> **重要：对已破解的 Switch 2 主机，阻止其连接任天堂服务器是首要前提，请务必在部署本插件前完成！**
>
> 本插件只提供本地 Zelda Notes 服务，**本身不负责阻断主机联网**。如果主机仍能连上任天堂服务器，存在**主机系统升级、在线验证、账号/设备封禁或屏蔽破解入口**等风险。请使用以下任一方案彻底阻断任天堂服务：
>
> 1. **推荐：配合 `luci-app-switch2-block`** —— 启用后按本文档配置 `list spoof_domain 'porter.local'` 与 `option spoof_ip '<路由器 IP>'`，同时由该插件阻断任天堂服务器域名/IP 并劫持主机 DNS；若已安装 `switch2-block` 但漏配 `porter.local`，本插件 LuCI 页面会提供「一键配置 switch2-block DNS」按钮（详见下文）；
> 2. **或使用最新版 AdGuard Home** —— 在「过滤器」→「已阻止的服务」（Filters → Blocked services）中直接勾选屏蔽任天堂服务（Nintendo），**无需自行导入或维护第三方规则列表**；确认该设置对 Switch 2 主机生效。
>
> **插件安装后默认不启用，也不会开机自启，必须手动启用。** 启用前插件会自动验证路由器是否已完全阻断任天堂服务器（内置与 `luci-app-switch2-block` 一致的 46 个域名清单）；若仍能连通，则拒绝启用并列出可连通域名与上述风险提示。完成阻断并通过预检后，再在 LuCI 页面手动勾选「Enable」并保存，同时确认 `porter.local` 解析到路由器本机 IP。

> [!CAUTION]
> **OpenWrt 公网暴露风险：除非固件已升级到修补版本，否则不要为了使用 Zelda Notes 把路由器管理界面或端口暴露到公网！**
>
> OpenWrt 的 `uhttpd` / `uhttpd-mod-ubus` 曾存在**免登录即可获取 root 权限** 的严重漏洞（GHSA-788h-w5m4-j5xv / CVE-2026-53921，CVSS 9.8）：只要能访问 LuCI Web 管理页面，无需账号密码就可能执行命令。**修改管理员密码无法缓解**，且 OpenWrt 24.10 及更早版本已停止安全维护、没有对应修复版本。
>
> - 已修复版本：**OpenWrt 25.12.7 及以上**（或单独升级 `uhttpd` 到 `2026.11.05~93b05e0b` 及以上）；24.10 系列如需修复须迁移到 25.12.7+。
> - Zelda Notes 只需要 Switch 2 与手机在**局域网内**访问路由器的 `6677` / `6678` 端口，**完全不需要开放 WAN 端口或公网管理（LuCI / SSH）**。
> - 若确需远程访问，请先升级到已修补固件，并优先使用 VPN（如 WireGuard）而非直接把管理口或 6677/6678 映射到公网；同时检查防火墙，确保 WAN 侧默认拒绝访问。

本项目基于https://github.com/xiangpenpendexiaoye/zelda-notes-offline-nx2 重构，特感谢项目作者 xiangpenpendexiaoye 的出色工作！

把 `zelda-notes-offline-nx2`（塞尔达传说：时之笛 Switch 2 版 Zelda Notes 本地服务端）移植到 OpenWrt 的插件。

- **gRPC h2c :6677**：NPLN 明文 13 个 RPC（登录、appconfig、地图心跳、文档、排行榜、上传 URI 等）
- **HTTP :6678**：手机页、`/api/full`、`/api/state`、`/api/db`、`/api/photos`、`/upload/<id>`、`/prepo`
- **零新依赖**：OpenWrt feed 无 `python3-grpcio`，用纯标准库 `grpc_compat.py`（579 行 h2c + HPACK/Huffman + gRPC 帧）替代；仅依赖 `python3` + `python3-sqlite3`
- **DNS 可独立自足**：未部署 `luci-app-switch2-block` 时，可由本插件复用系统 dnsmasq 自动把 `porter.local` 映射到路由器（默认启用；不另起 53/80 服务）；若 `switch2-block` 已启用则自动让位

## 前置条件

1. **已阻断 Switch 2 连接任天堂服务器（安全前提，不可跳过）**：安装并配置 `luci-app-switch2-block`，或使用最新版 AdGuard Home 在「过滤器」→「已阻止的服务」中勾选屏蔽任天堂服务（详见顶部警告）。此步未完成前，插件会拒绝启用。
2. Switch 2 已运行打好 NUP 的 OoT 1.1.1（NUP 端点默认指向 `porter.local:6677`，也可自定义域名与端口，须与插件设置一致；NUP 修改属于 PC 侧一次性动作，可使用本仓库附带的 `tools/zn-nup-patcher/ZnNupPatcher.exe`，详见下文「NUP 改造小工具」与「自定义 NUP 端点域名与端口」）。
3. 完成所选端点域名（默认 `porter.local`）解析到路由器本机 IP：
   - 使用 `luci-app-switch2-block` 时配置 `list spoof_domain 'porter.local'`、`option spoof_ip '<路由器 IP>'`；若检测到 `switch2-block` 已启用但缺少该条，可在插件 LuCI 页面点击「一键配置 switch2-block DNS」自动补齐；
   - 使用 AdGuard Home 阻断时，在「过滤器」→「已阻止的服务」中勾选任天堂服务，并添加 `porter.local` 指向路由器的本地 DNS 重写（或让主机 DNS 走路由器 dnsmasq 并启用本插件 `dns_spoof=1`）；
   - 两者都不装时，保持本插件 `dns_spoof=1`（默认），并让 Switch 2 使用路由器作为 DNS（见下文）。
4. 路由器有 Python 3 与 sqlite3 支持（`python3` + `python3-sqlite3`，可运行 `scripts/install-nx2-zeldanotes-deps.sh` 一键补齐）。
5. 在《塞尔达传说：时之笛》游戏中进入**设置**，打开**笔记功能**；只有游戏内开启笔记后，才会向插件发送地图、图鉴、每日报告等数据，手机页才能收到实时内容。

> **AdGuard Home 阻断示例**：在「过滤器 → 已阻止的服务」中直接勾选 **Nintendo**（无需自行导入或维护第三方规则列表），确认对 Switch 2 生效。
>
> <img src="pics/09-adguard-nintendo.png" width="520" alt="AdGuard Home 已阻止的服务中勾选 Nintendo">

## 三个包

| 包 | 内容 | 依赖 | 体积 |
|---|---|---|---|
| `nx2-zeldanotes` | 服务端 `/usr/bin/nx2-zeldanotes-server`、`grpc_compat.py`、`uci_config.py`、手机页三件套、地图图鉴与 UI 静态素材（Ocarina Atlas 数据已内置）、UCI、procd init | `+python3 +python3-sqlite3` | ~8.5 MB |
| `luci-app-nx2-zeldanotes` | LuCI 管理页 + Python rpcd 后端 + menu/ACL（英文界面） | `+nx2-zeldanotes +luci-base +rpcd` | ~31 KB |
| `luci-i18n-nx2-zeldanotes-zh-cn` | LuCI 简体中文语言包（可选，独立安装） | `+luci-app-nx2-zeldanotes` | ~2 KB |

全部 `PKG_ARCH:=all`（纯脚本/数据）。翻译源文件在 `luci-app-nx2-zeldanotes/po/zh_Hans/nx2-zeldanotes.po`，模板在 `po/templates/nx2-zeldanotes.pot`；新增其它语言只需添加 `po/<LuCI语言码>/*.po` 即可由 `luci.mk` 自动生成 `luci-i18n-nx2-zeldanotes-<lang>` 包。

## 界面预览

LuCI 管理页（服务状态、任天堂阻断预检、`PORTER.LOCAL` DNS 自检、配置与日志）：

<img src="pics/01-luci.png" width="680" alt="LuCI 插件界面">

手机页（`http://<路由器 LAN IP>:6678/`，完整地图、图鉴与记录功能）：

| 主界面 | 全景地图 | 收集图鉴 |
|---|---|---|
| <img src="pics/02-home.png" width="260" alt="Zelda Notes 主界面"> | <img src="pics/03-overworld-map.png" width="260" alt="全景地图"> | <img src="pics/04-collection.png" width="260" alt="收集图鉴"> |

| 实时地图 | 传闻任务 | 个人档案 |
|---|---|---|
| <img src="pics/05-live-map.png" width="260" alt="实时地图"> | <img src="pics/06-rumors.png" width="260" alt="传闻任务"> | <img src="pics/07-profile.png" width="260" alt="个人档案"> |

今日记录（时间线与 RPC 日志，便于确认 Switch 2 与服务端通信状态）：

<img src="pics/08-daily-log.png" width="520" alt="今日记录">

## 编译

### GitHub 在线编译（无需本机 SDK）

`.github/workflows/build.yml` **仅在发布 GitHub Release 时自动编译一次**；推送代码、打标签、PR 均不会自动触发，需要编译时到 **Actions → Build nx2-zeldanotes → Run workflow** 手动触发：

- 自动触发：`release: published`（在 GitHub 上点 **Releases → Draft a new release → Publish release** 即自动编译并把全部产物上传到该 Release）
- 手动触发：**Actions → Run workflow**（可填 `version` 覆盖包版本号，可填 `release_tag` 把产物直接上传到指定已有 Release；两者都留空则只产出 Artifacts）
- SDK 目录使用 `actions/cache` 缓存，重复编译跳过下载与 feeds 更新；直接编译目标包目录（不触发 509 个内核模块与 toolchain 全编译），并预先编译 LuCI 宿主工具 `po2lmo`/`jsmin`
- `packages` job：按矩阵编译 `24.10.5`（`.ipk`）与 `25.12.7`（`.apk`，已修补 OpenWrt 高危漏洞），产出三个独立安装包（`nx2-zeldanotes` 已内置地图图鉴与 UI 素材，另有 LuCI 管理页与单独的简体中文语言包）。**只编译插件安装包，不构建完整 OpenWrt 固件。**
- `zn-nup-patcher` job：在 Windows runner 上在线编译 `ZnNupPatcher.exe` 单文件工具（不包含 .NET 运行库）
- 编译产物在对应 Run 页面的 **Artifacts** 下载；发布 Release 或填写 `release_tag` 时 `release` job 会把安装包按平台各打成一个 zip（`openwrt-nx2-zeldanotes-24.10.5-ipk.zip`、`openwrt-nx2-zeldanotes-25.12.7-apk.zip`），连同 `ZnNupPatcher.exe` 一起发布到对应 GitHub Release，不再散放单个 ipk/apk
- 已关闭自动 changelog；发布时在 **Releases → Describe this release** 简短说明本次版本内容与适用 OpenWrt 版本即可，重复上传产物不会覆盖已有说明

本机无 OpenWrt SDK 时，直接使用上述在线编译即可。

本地有 SDK 时：

```sh
make sync SDK_DIR=/path/to/openwrt-sdk
make build SDK_DIR=/path/to/openwrt-sdk
# 产物在 $SDK_DIR/bin/packages/<arch>/base/*nx2-zeldanotes*.ipk|apk
```

## 安装与配置

### 安装前：一键检查并补齐依赖

如果打算在 LuCI 网页端手动上传安装插件本体，先通过 SSH 在路由器上运行：

```sh
sh scripts/install-nx2-zeldanotes-deps.sh
```

脚本会自动识别 `opkg`（24.10）/ `apk`（25.12），检查以下外部依赖并**自动安装缺少的包**（含 `Provides` 虚拟包与 ABI 版本化包名兼容，安装后二次复核）：

| 分组 | 依赖包 | 用途 |
|---|---|---|
| 核心运行 | `python3`、`python3-sqlite3` | 服务端与 rpcd 后端运行时 |
| LuCI 管理页 | `luci`、`luci-base`、`rpcd`、`rpcd-mod-luci`、`uci`、`jshn`、`jsonfilter`、`uhttpd` | 网页配置页、RPC 与 UCI 读写 |
| 网页端装包 | `luci-app-package-manager`（或 `luci-app-opkg`） | 网页端「系统 → 软件包」上传安装 ipk/apk |
| DNS 映射 | `dnsmasq`（`dnsmasq-full` 通过 Provides 满足） | 无 `switch2-block` 时的 `porter.local` 映射 |

同时做运行态检查（`python3 -c 'import sqlite3'`、`uci`/`nslookup` 命令、dnsmasq/rpcd 状态、6677/6678 端口占用），并提示插件本体是否已安装。

常用参数：

```sh
sh scripts/install-nx2-zeldanotes-deps.sh --check      # 仅检查，不安装、不刷新源
sh scripts/install-nx2-zeldanotes-deps.sh --no-update  # 跳过 opkg/apk update
sh scripts/install-nx2-zeldanotes-deps.sh --with-zh-cn # 额外装 luci-i18n-base-zh-cn（LuCI 中文基础包）
```

依赖齐备后，在 LuCI「系统 → 软件包 → 上传软件包」手动安装 `nx2-zeldanotes`（已内置地图图鉴与 UI 素材）、`luci-app-nx2-zeldanotes`、`luci-i18n-nx2-zeldanotes-zh-cn`（可选，插件中文界面）。

### 命令行直接安装

```sh
opkg install nx2-zeldanotes_*.ipk luci-app-nx2-zeldanotes_*.ipk
opkg install luci-i18n-nx2-zeldanotes-zh-cn_*.ipk   # 可选：简体中文界面
# 或 25.12+: apk add --allow-untrusted .../*.apk
# apk add --allow-untrusted luci-i18n-nx2-zeldanotes-zh-cn-*.apk
/etc/init.d/nx2-zeldanotes enable
/etc/init.d/nx2-zeldanotes start
sh scripts/check-nx2-zeldanotes-deps.sh   # 安装后：含插件本体的依赖与运行态自检
```

> 两个脚本分工：`install-nx2-zeldanotes-deps.sh` 用于**安装前**补齐外部依赖并支持自动安装；`check-nx2-zeldanotes-deps.sh` 用于**安装后**连插件本体一起做只读自检。

LuCI：网络 → Zelda Notes（`admin/network/nx2-zeldanotes`），可查看服务状态、DNS 自检、数据库信息、结构化最近日志（时间 / 级别 / 内容，新记录在上，可单独刷新），并编辑配置 / 启停 / 导出或重置数据库。

### UCI（唯一配置源 `/etc/config/nx2-zeldanotes`）

```
config service 'main'
	option enabled '1'
	option listen_addr '0.0.0.0'
	option advertise_host ''          # 留空自动用 LAN IP；用 spoof_domain 时可填 porter.local
	option nup_domain 'porter.local'  # 模拟 NUP 端点域名，须与 NUP 改造工具一致
	option grpc_port '6677'           # 模拟 NUP 端点端口 (gRPC h2c)
	option http_port '6678'
	option data_dir '/etc/nx2-zeldanotes'  # 小闪存建议指向 USB 挂载点
	option db_cache_memory '1'        # SQLite 缓存到内存，定期持久化
	option db_flush_min '5'           # 持久化间隔（分钟，0=仅手动，或 1-1440）
	option static_dir '/usr/share/nx2-zeldanotes/static'
	option max_msg_mb '8'             # 1..64
	option upload_scheme 'https'      # https|http
	option dns_spoof '1'              # 无 switch2-block 时自动映射 nup_domain
```

### 设置项说明、推荐默认值与保存时校验

每个设置项在 LuCI 页面都有说明与推荐默认值；点击「保存并应用」时由 rpcd 做合理性校验，失败时给出明确错误且不覆盖配置，非致命问题以黄色提示展示。

| 设置项 | 推荐默认 | 说明 | 应用时校验 |
|---|---|---|---|
| `enabled` | `0`（安装后默认关闭） | 开关本机服务；设为 `1` 前必须通过任天堂服务器阻断预检 | 布尔值 + 阻断预检 |
| `listen_addr` | `0.0.0.0` | 监听 IPv4；`0.0.0.0` 覆盖 LAN IP 与 spoof IP | 合法 IPv4；非 `0.0.0.0` 时必须是路由器本机 IP |
| `advertise_host` | 留空（自动用 LAN IP） | 写入上传 URL / 手机页链接；配 `spoof_domain` 时可填 `porter.local`（注意：此时 PC 无法通过该链接打开手机页，详见下文） | 合法主机名或本机 IPv4；拒绝 `0.0.0.0`、`127.0.0.1`、`localhost` |
| `nup_domain` | `porter.local` | 模拟 NUP 端点域名，须与 NUP 改造工具填写的域名一致；DNS 映射、阻断预检白名单与一键配置均跟随该域名 | 合法 DNS 域名（含点），拒绝 IP / `localhost`；`nup_domain:grpc_port` 总长 ≤ 35 字节 |
| `grpc_port` | `6677` | 模拟 NUP 端点端口，Switch 2 Porter gRPC(h2c) 端口 | `1024-65535`，与 `http_port` 不同，不与系统保留端口或被占用端口冲突；与 `nup_domain` 合计 ≤ 35 字节 |
| `http_port` | `6678` | 手机页与本地 API 端口 | 同上 |
| `data_dir` | `/etc/nx2-zeldanotes` | SQLite 持久快照与照片目录；数据量大建议 USB 挂载点 | 绝对路径、禁 `..`、禁只读系统目录（`/rom`、`/proc`、`/sys`、`/dev`、`/usr`），父目录可写；位于闪存时提示改用 USB |
| `db_cache_memory` | `1`（启用） | SQLite 数据库常驻内存，定期原子持久化到 `data_dir/zeldanotes.db`；设为 `0` 回退旧版磁盘 WAL 模式 | 布尔值 |
| `db_flush_min` | `5` | 内存数据库快照落盘间隔（分钟），可自定义；`0` 表示关闭定时落盘（仅手动 / 正常停止时保存）；正常停止服务或点「立即保存数据库」时也会落盘 | `0` 或 `1-1440`；修改后服务自动重载生效 |
| `max_msg_mb` | `8` | gRPC 单消息上限（1–64 MB） | `1-64`；超过 32 提示内存风险 |
| `upload_scheme` | `https` | 上传 URL 协议 | 仅 `https`/`http`；选 `http` 提示未加密 |
| `dns_spoof` | `1`（启用） | 无 `switch2-block` 时用 dnsmasq 映射 `nup_domain`；`switch2-block` 生效时自动让位 | 布尔值 |

- 服务端 `--config <file>` 读取 UCI；命令行单项参数可覆盖。
- `enabled=0` 时 init 直接返回；`conffiles` 保护配置在升级时不被覆盖。
- 手机页：`http://<advertise_host 或 LAN IP>:6678/`；电脑请用路由器真实 IP 打开，例如 `http://192.168.10.51:6678/`。LuCI 页面上的「Phone page」链接依次取 `advertise_host`、非通配 `listen_addr`、路由器 LAN IP（`network.lan.ipaddr`）、当前 LuCI 主机名，不会显示 `http://0.0.0.0:6678/`。
- LuCI DNS 自检会从 Switch 2 实际使用的解析器（`switch2-block.global.spoof_ip`、`redirect_dns`、LAN IP 或本机 dnsmasq）探测 `porter.local`，要求解析到本机非回环 IP（解析到 `127.0.0.1` 会提示把域名放到 `spoof_domain` 而非 `block_domain`）。
- **一键配置 `switch2-block` DNS**：当检测到 `luci-app-switch2-block` 已安装且启用、但 `spoof_domain` 中缺少当前 `nup_domain` 时，DNS 警告区会显示「一键配置 switch2-block DNS」按钮。点击后仅执行幂等的 `uci add_list switch2-block.global.spoof_domain=<nup_domain>` + `uci commit switch2-block`，随后 reload `switch2-block`（会短暂重启 dnsmasq/uhttpd/firewall，LuCI 页面可能瞬断）。执行前自动备份 `/etc/config/switch2-block` 到 `/tmp/switch2-block.nx2-zeldanotes.bak.<时间戳>`，失败时自动回滚；不会删除用户已有条目，卸载本插件时也不会改动 `switch2-block` 配置。

### 自定义 NUP 端点域名与端口

NUP 改造工具与插件按同一对「域名 + 端口」工作，默认为 `porter.local:6677`：

1. 在 `ZnNupPatcher.exe` 中填写「NUP 端点域名」与「NUP 端点端口」（或命令行 `--domain zn.local --port 7788` / `--host zn.local:7788`）；因游戏 NUP 的字符串槽只有 **35 字节**，`域名:端口` 总长不得超过 35 字节，工具会实时校验并拒绝过长端点。
2. 在插件 LuCI 中把「NUP 端点域名」设为相同域名、`grpc_port` 设为相同端口（保存时会做同样的 35 字节校验）。服务端监听该端口，DNS 自动映射、`switch2-block` 一键配置、LuCI DNS 自检和任天堂阻断预检白名单均跟随 `nup_domain`。
3. 若使用 `switch2-block` 的 `spoof_domain` 或 AdGuard Home 本地重写，请同步把新域名加入对应配置；`porter.local` 之外的新域名不会被误判为需阻断的任天堂域名。

### SQLite 内存缓存与定期持久化

默认 `db_cache_memory=1`：服务端把 SQLite 数据库加载/创建在内存中（`journal_mode=MEMORY`、`synchronous=OFF`），游戏事件、轨迹、存档快照等写入**完全不产生 WAL 写盘**；每 `db_flush_min`（默认 5 分钟，可自定义为 `0` 或 `1-1440` 分钟）用 SQLite backup API 原子写入 `data_dir/zeldanotes.db`（先写 `.flush.tmp` 再 `os.replace`，单文件、无 `-wal`/`-shm` 残留），服务正常停止或点击LuCI「立即保存数据库」时也会立即落盘；LuCI「导出数据库」会先触发一次落盘。修改间隔后 procd 自动重载服务，无需手动重启。

- **自定义落盘间隔**：在 LuCI「服务配置 → 持久化间隔（分钟）」直接修改（或 UCI `option db_flush_min`）；最小 1 分钟，设为 `0` 可完全关闭定时落盘，仅在你点「立即保存数据库」、导出数据库或正常停止服务时写盘。命令行也可用 `--db-flush-min` 覆盖。
- **只读写盘估算与建议**：LuCI「服务配置 → 持久化间隔（分钟）」设置项下方会根据当前 SQLite 数据库大小与存储介质（路由器闪存 / USB）显示建议间隔区间（推荐下限，上限 +60% 向上取整）、该区间对应的每日写盘次数与容量范围，以及按当前设置估算的每日写盘量；超出建议范围时会提示，但**不会自动修改配置**，由你自行决定。
- **数据丢失窗口**：若路由器突然断电/死机，最多丢失最近 `db_flush_min` 分钟内写入内存的数据库记录（设为 `0` 时则丢失自上次手动保存以来的全部内存记录）；调小间隔可降低损失，但会增加写盘频率。对数据安全性要求更高时，可设 `db_cache_memory=0` 回退旧版磁盘 WAL 模式。
- **非数据库文件**：上传的照片、日报等二进制文件仍直接写入 `data_dir`，不受此开关影响。

### `porter.local` 只对 Switch 2 生效吗？PC 如何打开手机页？

**仅在路由器上部署并启用了 `luci-app-switch2-block` 时，Switch 2 才有独立的 DNS 通道**：该插件按 `device` 中的 MAC 地址为 Switch 2 绑定固定 IP、专用 DNS 服务（`dhcp.nintendo_dns`，监听 `spoof_ip:53`）以及防火墙重定向规则；`spoof_domain` 中的 `porter.local` 只写入这个专用 DNS 实例。因此：

- **Switch 2** 查询 `porter.local` → 得到 `spoof_ip`，可访问 `porter.local:6677` / `porter.local:6678`。
- **电脑、手机等其它网络设备**仍然走路由器默认 dnsmasq（`network.lan.ipaddr:53`），其中没有 `porter.local` 记录（返回 `NXDOMAIN`），所以 **`http://porter.local:6678/` 在 PC 上打不开**。
- **PC 访问手机页必须用路由器的真实 IP 地址**，例如 `http://192.168.10.51:6678/`（即 `network.lan.ipaddr`）。若 `spoof_ip`（如 `192.168.10.253`）也已绑定在路由器 LAN 接口上，`http://192.168.10.253:6678/` 同样可用，因为服务监听 `0.0.0.0`。推荐 `advertise_host` 留空（自动用 LAN IP），这样 LuCI 页面上的「Phone page」链接在 PC 上可直接点击打开。
- 若希望 PC 也能用 `porter.local` 访问，可在 PC 的 `hosts` 文件中添加 `<路由器 IP> porter.local`，或把 PC 的 DNS 手动指向 `switch2-block.global.spoof_ip`。

**未部署 / 未启用 `luci-app-switch2-block` 时**，不存在 Switch 2 独立 DNS 通道：本插件 `dns_spoof=1` 会把 `porter.local` 写入路由器默认 dnsmasq（`/tmp/dnsmasq.d/nx2-zeldanotes.conf`），此时所有以路由器为 DNS 的设备（包括 PC）都能解析 `porter.local`。

### 启用前安全预检（防止 Switch 2 连接任天堂）

插件安装后 `enabled=0`，`postinst` 不执行 `enable` / `start`，**必须手动启用**。启用前由 `/usr/lib/nx2-zeldanotes/nintendo_block_check.py` 执行预检，域名清单与 `luci-app-switch2-block` 默认配置一致（39 个 `block_domain` + 7 个 ctest `spoof_domain`），并动态合并 `/etc/config/switch2-block` 中用户自定义的域名：

- **已启用 `luci-app-switch2-block`**：按其 `test_redirect.sh` 的语义做全量域名重定向验证 —— `spoof_domain` 必须解析到 `spoof_ip`、`block_domain` 必须解析到 `127.0.0.1`、IPv6 被阻断，并检查 `Block_Switch2_` 防火墙规则已加载；全部通过才视为已阻断。
- **未启用 `luci-app-switch2-block`**：从路由器默认 DNS 逐一解析上述全部域名（A / AAAA），对解析出的公网 IP 尝试 TCP 80 / 443 连接；只要任一域名可连通，即判定**未阻断**，拒绝启用并在 LuCI 页面列出可连通主机与风险提示（主机系统升级、在线验证或屏蔽破解入口）。此时请先部署 `luci-app-switch2-block`，或在最新版 AdGuard Home 的「过滤器」→「已阻止的服务」中勾选屏蔽任天堂服务（确认对 Switch 2 生效）。
- 门禁同时作用于 LuCI「保存并应用」与 `/etc/init.d/nx2-zeldanotes start`；服务运行中若阻断规则被撤销，下次启动也会被拒绝。页面状态区的「任天堂服务器阻断」可随时点击「检测任天堂服务器阻断」手动复检。

### 不部署 `luci-app-switch2-block` 怎么办？

> **注意**：不装 `switch2-block` 并不意味着可以不阻断任天堂服务器。请改用最新版 AdGuard Home，在「过滤器」→「已阻止的服务」中勾选屏蔽任天堂服务完成阻断，再按本小节配置 DNS 映射；否则已破解主机仍有联网风险。

插件**本身完全可以独立运行**：`nx2-zeldanotes` 不依赖 `switch2-block`，安装后 `0.0.0.0:6677/6678` 立即监听，手机页可直接用 `http://<路由器 LAN IP>:6678/` 打开。

唯一需要处理的是 **Switch 2 通过 `porter.local` 找服务器**：

1. 保持 `dns_spoof=1`（默认）。启动/重启服务时，`/etc/init.d/nx2-zeldanotes` 会写入 `/tmp/dnsmasq.d/nx2-zeldanotes.conf`：
   ```
   address=/porter.local/<advertise_host 的 IPv4，或 network.lan.ipaddr>
   ```
   然后重启系统 dnsmasq 使规则生效；停止服务时自动移除。它复用 OpenWrt 自带 dnsmasq，不额外占用端口。
2. 确保 Switch 2 的 DNS 指向本路由器（DHCP 默认即路由器；若在主机上手动设了公网 DNS，需改回路由器 IP，或用防火墙把 53 端口重定向到路由器）。
3. 自检：
   ```sh
   cat /tmp/dnsmasq.d/nx2-zeldanotes.conf
   nslookup -type=a porter.local 127.0.0.1
   ```
   若返回路由器 LAN IP 即生效；同时 LuCI 页面会显示 `PORTER.LOCAL DNS: OK`。
4. 一旦启用 `luci-app-switch2-block`，本插件会自动删除自己的映射文件并让位，避免冲突；此时按 `spoof_domain` 方式配置即可。如需完全关闭自动映射，把 `dns_spoof` 设为 `0`。

### 能否不改游戏 NUP，只靠劫持 Switch 2 的 DNS 重定向到路由器本地？

**不能。** DNS 劫持只决定「域名解析到哪个 IP」，而上游 `zelda-notes-offline-nx2` 的 NUP 补丁解决的是「客户端用哪套协议、哪个端口、什么身份去连」，这是三道不同的门：

| 门 | 原版行为 | NUP 补丁 | 为什么 DNS 劫持过不去 |
|---|---|---|---|
| **TLS** | `exefs/main data+0x4E5761 = 0x01`，NPLN「use TLS」开启，连 `:443` | 改为 `0x00`，关闭 TLS，走明文 h2c | 把 `*.t.npln.srv.nintendo.net` 指向路由器后，客户端仍会发起 TLS 握手并校验证书；路由器没有任天堂域名的受信任证书，握手必然失败（上游 README 中游戏 `/upload` 因 libcurl 的 HTTPS 证书校验失败也是同一机制） |
| **端点 / 端口** | `exefs/main ro+0x10DBED` 端点模板 `%s.%s%s.t.npln.srv.nintendo.net:443`（动态拼接） | 改为 `porter.local:6677` | 本插件服务是明文 h2c `:6677`；即使用 NAT 把 443 转到 6677，TLS ClientHello 与明文 h2c 也不兼容，且 DNS 需覆盖整个 `*.t.npln.srv.nintendo.net` 域族 |
| **SDK 账号 / 时钟** | `exefs/sdk` 中 `nn::account` 的 `EnsureNetworkServiceAccountAvailable` / `IdToken` 检查、`nn::time` 的 `AsyncEnsureNetworkClockAvailabilityTask` 与网络时钟 | 绕过检查，伪造本地 token 与用户时钟 | 这些是主机系统服务调用，不是游戏发出的 NPLN DNS 请求，DNS 劫持碰不到；本插件也没有实现任天堂的账号/时钟服务 |

理论上「完全不改 NUP」需要同时在主机系统信任库导入自签根 CA、由路由器在 443 做 TLS 终止反代（若存在证书固定仍会失败），并伪造整套 SDK 账号/时钟服务，复杂度和脆弱性都远高于修改 NUP 的 36 字节加两个 SDK 门。

**更关键的是安全反效果**：不改 NUP 就必须允许 Switch 2 解析 `*.t.npln.srv.nintendo.net`，这与「彻底阻断任天堂服务器」的前提直接冲突；一旦 DNS 劫持失效（主机改 DNS、DoH、IPv6 泄漏），客户端就会直连真任天堂服务器。打完 NUP 后客户端不再请求任天堂域名，DNS 与防火墙才能一刀切全阻断。

因此 DNS 劫持在现方案中的定位是**「已改 NUP 的最后一公里」**：只负责把 `porter.local` 解析到路由器 IP（`switch2-block` 的 `spoof_domain`、AdGuard Home 本地 DNS 重写，或未装前两者时本插件的 `dns_spoof=1`）。NUP 补丁仍需在 PC 侧打一次，之后服务端与 DNS 配置才全部在路由器上完成。

## NUP 改造小工具（附加代码）

`tools/zn-nup-patcher/` 是本插件附带的 Windows 独立小工具，延续 `NupEditor` 风格，把原始 NUP 改造成可使用 `nx2-zeldanotes` 的版本：

- 成品 `dist/ZnNupPatcher.exe` 为**单一应用程序**，不包含 .NET 运行库（需系统已安装 **.NET 8 Desktop Runtime x64**）；纯托管实现，内置 ZBIC ↔ zstd 与 LZ4 编解码，无需 Python / native DLL。
- **版本无关**：不硬编码单一版本偏移，沿 `endpoint 字符串 VA → text 段 ADRP+ADD → data 段 ADRP+LDR 指针槽 → TLS 标志字节` 的 AArch64 引用链自动定位，同时支持 base 与 update 两个 pkg。
- **安全约定**：原件始终只读；默认仅诊断/dry-run；只输出新文件 `<原名>_zn.nup`；写回后校验 TOC/记录/NSO 全部 SHA-256，并可开启整文件区间哈希 full-verify。
- **自定义端点**：「NUP 端点域名」与「NUP 端点端口」可自由修改（须与插件配置一致，`域名:端口` ≤ 35 字节）；内置规则与 `--host` / `--domain` / `--port` 均支持自定义端点并正确识别已改造状态。
- 图形界面：选 NUP → 「只读诊断」→「生成新文件」；也支持同一 exe 的 `inspect` / `discover` / `patch` 命令行模式。
- 详细用法、规则格式与重新编译方式见 `tools/zn-nup-patcher/README.md`。

## 本地验证（不需要 SDK / 路由器）

```sh
bash scripts/check-nx2-zeldanotes-tree.sh   # 语法/版本/LF/素材/ACL/RPC 约定 + 全部回归
python3 tests/test_h2c_compat.py            # 6 项真实 h2c 协议回归
python3 tests/test_db_cache.py              # SQLite 内存缓存与原子落盘
```

`tests/test_h2c_compat.py` 默认加载本包内随附的服务端与 `grpc_compat.py`，CI 可直接运行；可用 `ZN_SERVER` / `ZN_COMPAT` 环境变量指向其它副本。

## 已知边界与限制

| 项目 | 说明 |
|---|---|
| 游戏 `/upload` 截图 | `IssueUploadUri` 默认返回 `https://`，路由器 443 自签证书未获主机信任；可在 UCI 试 `upload_scheme=http`（游戏 libcurl 是否接受明文需真机验证）。手机页 `/api/photos` 上传可用。 |
| 系统 `/prepo` | 严格 90DNS 下主机不发此请求；服务端解析已保留，待主机侧拦截。 |
| `GetDocument .../dailyReport` | 本地无该文档，返回 gRPC `NOT_FOUND`（5）属预期：游戏随后调用 `IssueUploadUri` 上传日报；日志中的 `(absent -> gRPC NOT_FOUND, expected on first run)` 不是故障。 |
| 全球统计 / 好友榜 / amiibo NFC | 任天堂云端与主机硬件功能，本地以替代数据实现。 |
| 图鉴精度 / 原版素材 | 深层功能依赖 romfs 数据，需 PC 解包导出后导入。 |
| 闪存磨损 | 默认 `db_cache_memory=1` 已把 SQLite 放在内存并定期原子落盘，大幅减少 WAL 写盘；若关闭该选项（`db_cache_memory=0`）或上传照片量大，仍建议把 `data_dir` 设为 USB 挂载点。 |
| 版权 | 见 `nx2-zeldanotes/NOTICE.txt`（内置 Ocarina Atlas 数据版权声明）；UI 素材公开再分发前需确认权利。 |

## 与上游的关系

上游 `E:\Switch2\zelda-notes-offline-nx2` 未被修改。本插件仅对 `server/zelda_notes_server.py` 做最小 UCI 化改造（见 `nx2-zeldanotes/files/usr/bin/nx2-zeldanotes-server.py`），业务逻辑保持不变。
