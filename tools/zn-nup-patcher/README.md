# Zelda Notes NUP 改造工具（nx2-zeldanotes 附加工具）

延续 `NupEditor` 风格的 Windows 单文件应用，用于把《塞尔达传说：时之笛》Switch 2 Edition 的原始 NUP 改造成可使用 `nx2-zeldanotes` / `zelda-notes-offline-nx2` 的版本。不硬编码单一游戏版本偏移，内置版本无关的 AArch64 引用链定位规则。

- 项目：`ZnNupPatcher.csproj`（`net8.0-windows`、`WinExe`、`UseWindowsForms=true`）
- 发布方式：`dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true`
- 产物：`dist/ZnNupPatcher.exe`（单一 exe，**不包含 .NET 运行库**，与 `NupEditor.exe` 一样需要系统已安装 **.NET 8 Desktop Runtime x64**）
- 纯托管实现：自带 ZBIC ↔ 标准 zstd 帧转换（BIC NCount）、LZ4 raw / LZ4B 容器、`ZstdSharp.Port 0.8.8`，无 Python / 无 native DLL 依赖

## 安全约定（硬性）

- 输入 `.nup` **始终只读打开**，任何情况下都不会写回原文件。
- 默认仅做「只读诊断」；命令行 `patch` 默认 dry-run，不产生任何文件。
- 写文件只输出到**新路径**（默认 `<原名>_zn.nup`），拒绝覆盖（除非显式勾选/传 `--force`），且拒绝输出路径等于输入路径。
- 写入完成后自动复验：superblock、TOC SHA-256、每个被改文件记录的 SHA-256、NSO 三段 SHA-256 与解压后内容。开启「完整校验」/`--full-verify` 时，还会对整份新旧文件做区间哈希，证明**除允许修改的区域外所有字节完全一致**。

## 版本无关定位原理

上游 G2 补丁需要改两处（均在 `exefs/main` 这个 NSO0 内）：

1. **NPLN endpoint 字符串**（ro 段）：`%s.%s%s.t.npln.srv.nintendo.net:443` → `<端点域名>:<端口>`（默认 `porter.local:6677`）
   按字面量搜索，找到到首个 NUL 的槽位后原地 NUL 填充，不增大槽位；槽位上限 **35 字节**，因此域名:端口总长不得超过 35 字节（例如 `zn.local:7788` 合法，`this-domain-is-way-too-long.example.com:6677` 会被拒绝）。
2. **NPLN TLS 开关**（data 段，1 字节）：`0x01` → `0x00`
   沿代码引用链自动定位，无固定偏移：
   ```
   endpoint 字符串 VA (ro)
     → text 段中唯一计算该 VA 的 ADRP+ADD 指令位置
     → 其前方 32 条指令内 ADRP+LDR 加载的 data 段指针槽位
     → 解引用得到 TLS 标志字节的段内偏移
     → 校验该字节为 0x01 且指针唯一后改写为 0x00
   ```
   同一套规则在 1.0.0（base，pkg0）与 1.1.1（update，pkg1）上自动定位到不同偏移，无需为每个版本单独维护补丁。

## 图形界面用法

双击 `ZnNupPatcher.exe`（或 `dotnet ZnNupPatcher.dll`）：

1. 「原始 NUP」选择游戏 `.nup`；「NUP 端点域名」默认 `porter.local`、「NUP 端点端口」默认 `6677`，可自定义，但须与 OpenWrt 插件 LuCI 中的「模拟 NUP 端点域名」和「gRPC h2c 端口」完全一致。
2. 点「只读诊断」查看 TOC SHA-256、NSO 段编解码格式与规则命中情况。
3. 点「生成新文件」输出 `<原名>_zn.nup`；默认勾选「完整校验」。
4. 把新文件复制到 Switch 2 的 NUP 安装目录；**原文件完全不变**。

若新版本无法自动定位 TLS 标志，点「指针候选」列出 `data` 段内「指针 → 单字节标志」候选，再用 `--tls-offset` 或自定义 `rules.json` 适配。

## 命令行用法（同一个 exe）

```bat
REM 只读诊断
ZnNupPatcher.exe inspect "游戏.nup"

REM dry-run：预览将要修改的记录与位置（不写文件）
ZnNupPatcher.exe patch "游戏.nup" --host porter.local:6677

REM 生成新文件（原件不动），并做全量字节复验
ZnNupPatcher.exe patch "游戏.nup" --apply --full-verify

REM 自定义端点域名和端口（须与插件设置一致，域名:端口 <= 35 字节）
ZnNupPatcher.exe patch "游戏.nup" --domain zn.local --port 7788 --apply
REM 等价写法
ZnNupPatcher.exe patch "游戏.nup" --host zn.local:7788 --apply

REM 新版本无法自动定位时，列出指针 -> 单字节标志候选
ZnNupPatcher.exe discover "游戏.nup" --pkg 0

REM 自定义规则 / 显式 TLS 偏移 / 把日志保存到文件
ZnNupPatcher.exe patch "游戏.nup" --rules rules.json --apply --log patch.log
ZnNupPatcher.exe patch "游戏.nup" --tls-offset 0x4DF779 --apply
```

可选参数：`-o/--output`、`--force`、`--allow-partial`（不推荐）、`--log <path>`。

## 规则文件格式

见同目录 `rules.json`。支持的 `type`：

| 类型 | 说明 |
|---|---|
| `string` | 在指定段搜索字面量，找到到首个 NUL 的槽位并 NUL 填充替换。`{host}` 替换为 `<端点域名>:<端点端口>`（`find` / `replace` / `already` 均支持） |
| `npln_tls_auto` | 沿 endpoint 字符串的代码引用链自动定位 TLS 标志字节（推荐） |
| `pointer_flag` | 校验 data 段中存在唯一 8 字节指针指向 `data_mem + target_offset`，并改写该字节 |
| `hex` | 支持 `??` 通配的字节模式搜索，在匹配位置 + `offset` 处校验并改写一字节 |

## 从源码重新编译

需要 .NET 8 SDK（本机编译仅需 `dotnet build`；发布 Windows 单文件可执行）：

```bat
build.bat
```

或用 PowerShell（若执行策略允许）：

```powershell
.\build.ps1
```

或手动：

```powershell
dotnet publish ZnNupPatcher.csproj -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o dist
```

## 源码结构

| 文件 | 职责 |
|---|---|
| `BicTable.cs` | ZBIC BIC 插值编码的 768 项索引表 |
| `ZbicCodec.cs` | 纯托管 ZBIC ↔ 标准 zstd 帧转换（仅转换 magic 与 FSE NCount 表，其余 bitstream 原样保留） |
| `Lz4Codec.cs` | 纯托管 LZ4 raw block 与 LZ4B 容器编解码 |
| `NupContainer.cs` | NUP v1 只读容器视图、路径遍历、记录解码、安全写回与 digest/full-verify |
| `Nso.cs` | NSO0 段解析、SHA-256 校验与按原槽位重压缩 |
| `Rules.cs` | 版本无关 AArch64 规则引擎（`string` / `npln_tls_auto` / `pointer_flag` / `hex`） |
| `Patcher.cs` | 扫描计划、生成新记录、写出与复验 |
| `MainForm.cs` / `Program.cs` | NupEditor 风格 WinForms 界面、CLI 分发 |
| `Cli.cs` | 与 GUI 共用同一套核心逻辑的无界面命令行入口 |
| `Endpoint.cs` | 端点域名/端口解析与长度校验（≤35 字节） |

## 配套服务端要求

- 把**所选端点域名**（默认 `porter.local`）解析到运行 Zelda Notes 服务的主机：OpenWrt 插件按 LuCI 中的「模拟 NUP 端点域名」自动配置 DNS（`switch2-block` 的 `spoof_domain` 或自带 dnsmasq 映射）；PC 端可用 90DNS / hosts。
- 服务端 gRPC h2c 端口须与 NUP 中的端点端口一致（默认 `6677`）。
- **已破解 Switch 2 必须阻断任天堂服务器**，详见仓库根目录 `README.md`。

## 已知限制

- 仅处理 NUP v1 容器，`codec` 支持 0（raw）、1（zstd）、2（LZ4B/LZ4）。
- 重压缩后的 NSO 段必须能塞回原槽位；若某版本压缩率变大放不下会明确报错，不会破坏文件。
- 只做 G2 两处 NPLN 修改，不含 `sdk.nso` 的账号检查补丁（当前已验证版本不需要）。
- 若新版本编译器改变了 endpoint 引用链的指令形态，`npln_tls_auto` 会报 `unresolved` 并拒绝写出；此时用「指针候选」/ `discover` 找候选，再用 `--tls-offset` 或自定义 `rules.json` 适配。
