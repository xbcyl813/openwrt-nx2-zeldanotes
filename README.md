# nx2-zeldanotes — OpenWrt 插件

本项目基于https://github.com/xiangpenpendexiaoye/zelda-notes-offline-nx2 重构，特感谢项目作者 xiangpenpendexiaoye 的出色工作！

把 `zelda-notes-offline-nx2`（塞尔达传说：时之笛 Switch 2 版 Zelda Notes 本地服务端）移植到 OpenWrt 的三包插件。

- **gRPC h2c :6677**：NPLN 明文 13 个 RPC（登录、appconfig、地图心跳、文档、排行榜、上传 URI 等）
- **HTTP :6678**：手机页、`/api/full`、`/api/state`、`/api/db`、`/api/photos`、`/upload/<id>`、`/prepo`
- **零新依赖**：OpenWrt feed 无 `python3-grpcio`，用纯标准库 `grpc_compat.py`（579 行 h2c + HPACK/Huffman + gRPC 帧）替代；仅依赖 `python3` + `python3-sqlite3`
- **不触碰 53/80**：DNS 与连接测试由现有 `luci-app-switch2-block` 负责

## 前置条件

1. Switch 2 已运行打好 NUP 的 OoT 1.1.1（NUP 端点已指向 `porter.local:6677`；NUP 修改属于 PC 侧一次性动作，不在本插件内）。
2. `luci-app-switch2-block` 已配置：
   - `list spoof_domain 'porter.local'`
   - `option spoof_ip '<路由器 LAN IP 或专用 IP>'`
3. 路由器有 Python 3 与 sqlite3 支持（`python3` + `python3-sqlite3`）。

## 四个包

| 包 | 内容 | 依赖 | 体积 |
|---|---|---|---|
| `nx2-zeldanotes` | 服务端 `/usr/bin/nx2-zeldanotes-server`、`grpc_compat.py`、`uci_config.py`、手机页三件套、UCI、procd init | `+python3 +python3-sqlite3` | ~385 KB |
| `nx2-zeldanotes-atlas` | 8.19 MB 图鉴/地图/UI 静态素材（可选；不装则图鉴页为空） | `+nx2-zeldanotes` | ~8.2 MB |
| `luci-app-nx2-zeldanotes` | LuCI 管理页 + Python rpcd 后端 + menu/ACL（英文界面） | `+nx2-zeldanotes +luci-base +rpcd` | ~31 KB |
| `luci-i18n-nx2-zeldanotes-zh-cn` | LuCI 简体中文语言包（可选，独立安装） | `+luci-app-nx2-zeldanotes` | ~2 KB |

全部 `PKG_ARCH:=all`（纯脚本/数据）。翻译源文件在 `luci-app-nx2-zeldanotes/po/zh_Hans/nx2-zeldanotes.po`，模板在 `po/templates/nx2-zeldanotes.pot`；新增其它语言只需添加 `po/<LuCI语言码>/*.po` 即可由 `luci.mk` 自动生成 `luci-i18n-nx2-zeldanotes-<lang>` 包。

## 编译

本机无 OpenWrt SDK 时，直接把本目录推到 GitHub，`.github/workflows/build.yml` 会在 GitHub Actions 上按矩阵编译：

- `24.10.5` → `.ipk`，`25.12.6` → `.apk`
- `packages` job：产出四个独立安装包（含单独的简体中文语言包；自动从官方源拉取 `python3`、`python3-sqlite3` 依赖）
- `firmware` job：用 Image Builder 把 `luci`、`python3`、`python3-sqlite3` 与三个插件包一起预装进 `x86/64` 的 squashfs sysupgrade 固件（内置文件不占 overlay，刷机即用）

本地有 SDK 时：

```sh
make sync SDK_DIR=/path/to/openwrt-sdk
make build SDK_DIR=/path/to/openwrt-sdk
# 产物在 $SDK_DIR/bin/packages/<arch>/base/*nx2-zeldanotes*.ipk|apk
```

## 安装与配置

```sh
opkg install nx2-zeldanotes_*.ipk nx2-zeldanotes-atlas_*.ipk luci-app-nx2-zeldanotes_*.ipk
opkg install luci-i18n-nx2-zeldanotes-zh-cn_*.ipk   # 可选：简体中文界面
# 或 25.12+: apk add --allow-untrusted .../*.apk
# apk add --allow-untrusted luci-i18n-nx2-zeldanotes-zh-cn-*.apk
/etc/init.d/nx2-zeldanotes enable
/etc/init.d/nx2-zeldanotes start
sh scripts/check-nx2-zeldanotes-deps.sh   # 设备侧依赖与运行态自检
```

LuCI：网络 → Zelda Notes（`admin/network/nx2-zeldanotes`），可查看服务状态、DNS 自检、数据库信息、最近日志，并编辑配置 / 启停 / 导出或重置数据库。

### UCI（唯一配置源 `/etc/config/nx2-zeldanotes`）

```
config service 'main'
	option enabled '1'
	option listen_addr '0.0.0.0'
	option advertise_host ''          # 建议 porter.local
	option grpc_port '6677'
	option http_port '6678'
	option data_dir '/etc/nx2-zeldanotes'  # 小闪存建议指向 USB 挂载点
	option static_dir '/usr/share/nx2-zeldanotes/static'
	option max_msg_mb '8'             # 1..64
	option upload_scheme 'https'      # https|http
```

- 服务端 `--config <file>` 读取 UCI；命令行单项参数可覆盖。
- `enabled=0` 时 init 直接返回；`conffiles` 保护配置在升级时不被覆盖。
- 手机页：`http://<spoof_ip>:6678/`；LuCI 页面上的「Phone page」链接依次取 `advertise_host`、非通配 `listen_addr`、路由器 LAN IP（`network.lan.ipaddr`）、当前 LuCI 主机名，不会显示 `http://0.0.0.0:6678/`。
- LuCI DNS 自检会从 `switch2-block.global.spoof_ip` 等 Switch 2 实际使用的解析器探测 `porter.local`，要求解析到本机非回环 IP（解析到 `127.0.0.1` 会提示把域名放到 `spoof_domain` 而非 `block_domain`）。

## 本地验证（不需要 SDK / 路由器）

```sh
bash scripts/check-nx2-zeldanotes-tree.sh   # 语法/版本/LF/素材/ACL/RPC 约定
python3 tests/test_h2c_compat.py            # 5 项真实 h2c 协议回归
```

`tests/test_h2c_compat.py` 默认加载本包内随附的服务端与 `grpc_compat.py`，CI 可直接运行；可用 `ZN_SERVER` / `ZN_COMPAT` 环境变量指向其它副本。

## 已知边界与限制

| 项目 | 说明 |
|---|---|
| 游戏 `/upload` 截图 | `IssueUploadUri` 默认返回 `https://`，路由器 443 自签证书未获主机信任；可在 UCI 试 `upload_scheme=http`（游戏 libcurl 是否接受明文需真机验证）。手机页 `/api/photos` 上传可用。 |
| 系统 `/prepo` | 严格 90DNS 下主机不发此请求；服务端解析已保留，待主机侧拦截。 |
| `GetDocument .../dailyReport` | 本地无该文档，返回 404 属预期。 |
| 全球统计 / 好友榜 / amiibo NFC | 任天堂云端与主机硬件功能，本地以替代数据实现。 |
| 图鉴精度 / 原版素材 | 深层功能依赖 romfs 数据，需 PC 解包导出后导入。 |
| 闪存磨损 | SQLite WAL 频繁写盘，建议把 `data_dir` 设为 USB 挂载点。 |
| 版权 | 见 `nx2-zeldanotes-atlas/NOTICE.txt`；UI 素材公开再分发前需确认权利。 |

## 与上游的关系

上游 `E:\Switch2\zelda-notes-offline-nx2` 未被修改。本插件仅对 `server/zelda_notes_server.py` 做最小 UCI 化改造（见 `nx2-zeldanotes/files/usr/bin/nx2-zeldanotes-server.py`），业务逻辑保持不变。
