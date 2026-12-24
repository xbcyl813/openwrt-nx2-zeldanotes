#!/bin/sh
# 检查并自动补齐 nx2-zeldanotes（含 LuCI 管理页）在路由器上的运行依赖。
# 只安装外部依赖，不安装插件本体；依赖齐备后可在 LuCI 网页端手动上传安装插件包。
# 支持 opkg（OpenWrt 24.10）与 apk（OpenWrt 25.12）。
#
# 用法（在路由器上以 root 执行）：
#   sh install-nx2-zeldanotes-deps.sh               # 检查并自动安装缺失依赖
#   sh install-nx2-zeldanotes-deps.sh --check        # 仅检查，不安装、不刷新源
#   sh install-nx2-zeldanotes-deps.sh --no-update    # 跳过 opkg/apk update
#   sh install-nx2-zeldanotes-deps.sh --with-zh-cn   # 额外安装 LuCI 简体中文基础包
#
# 环境变量：ZN_DEPS_NO_UPDATE=1 等价于 --no-update
PATH=/usr/sbin:/usr/bin:/sbin:/bin:$PATH
WORK="${TMPDIR:-/tmp}/nx2-zeldanotes-deps.$$"
cleanup() {
	rm -f "$WORK/installed" "$WORK/provides" "$WORK/to-install" 2>/dev/null
	rmdir "$WORK" 2>/dev/null
}
trap cleanup EXIT INT TERM
mkdir -p "$WORK" || exit 2

CHECK_ONLY=0
NO_UPDATE=0
WITH_ZH_CN=0
for arg in "$@"; do
	case "$arg" in
		--check|-c)     CHECK_ONLY=1 ;;
		--no-update)    NO_UPDATE=1 ;;
		--with-zh-cn)   WITH_ZH_CN=1 ;;
		--yes|-y)       : ;;  # 默认即为非交互自动安装，保留参数兼容
		-h|--help)
			sed -n '2,12p' "$0"
			exit 0
			;;
		*)
			echo "未知参数：$arg（使用 --help 查看用法）" >&2
			exit 2
			;;
	esac
done
[ "${ZN_DEPS_NO_UPDATE:-0}" = "1" ] && NO_UPDATE=1

if [ "$(id -u)" != "0" ]; then
	echo "错误：需要 root 权限才能安装软件包，请用 root 登录或加 sudo。" >&2
	exit 2
fi

INSTALLED="$WORK/installed"
PROVIDES="$WORK/provides"
TO_INSTALL="$WORK/to-install"
: > "$PROVIDES"
: > "$TO_INSTALL"

refresh_installed() {
	: > "$PROVIDES"
	if [ "$MANAGER" = "opkg" ]; then
		opkg list-installed 2>/dev/null | awk 'NF { print $1 }' | tr -d '\r' | sort -u > "$INSTALLED"
		if [ -r /usr/lib/opkg/status ]; then
			awk '
				/^Package:[ \t]/ { print $2 }
				/^Provides:[ \t]/ {
					sub(/^Provides:[ \t]*/, "")
					n = split($0, a, ",")
					for (i = 1; i <= n; i++) {
						split(a[i], b, " ")
						if (b[1] != "") print b[1]
					}
				}
			' /usr/lib/opkg/status | tr -d '\r' | sort -u > "$PROVIDES"
		fi
	else
		if apk list --manifest >/dev/null 2>&1; then
			apk list --manifest 2>/dev/null | awk 'NF { print $1 }' | tr -d '\r' | sort -u > "$INSTALLED"
		elif [ -r /lib/apk/db/installed ]; then
			# apk-tools 2 的文本数据库回退
			awk '/^P:/ { print substr($0, 3) }' /lib/apk/db/installed | tr -d '\r' | sort -u > "$INSTALLED"
			awk '
				/^p:/ {
					line = substr($0, 3)
					n = split(line, a, " ")
					for (i = 1; i <= n; i++) {
						split(a[i], b, "=")
						if (b[1] != "") print b[1]
					}
				}
			' /lib/apk/db/installed | tr -d '\r' | sort -u > "$PROVIDES"
		else
			echo "错误：无法通过 apk 获取已安装软件包列表。" >&2
			return 2
		fi
	fi
	return 0
}

if command -v opkg >/dev/null 2>&1; then
	MANAGER="opkg"
elif command -v apk >/dev/null 2>&1; then
	MANAGER="apk"
else
	echo "错误：未检测到 opkg 或 apk，请在 OpenWrt 路由器上运行本脚本。" >&2
	exit 2
fi
refresh_installed || exit 2

is_installed() {
	pkg="$1"
	grep -qxF "$pkg" "$INSTALLED" 2>/dev/null && return 0
	grep -qxF "$pkg" "$PROVIDES" 2>/dev/null && return 0
	if [ "$MANAGER" = "apk" ] && apk info -e "$pkg" >/dev/null 2>&1; then
		return 0
	fi
	# 兼容 OpenWrt 的 ABI 版本化包名，如 libsqlite3-0、libubox20240329
	grep -Eq "^${pkg}(-[0-9]+|[0-9]+)$" "$INSTALLED" 2>/dev/null && return 0
	return 1
}

# 检查一组依赖；打印状态并把缺失项累加到 $TO_INSTALL
check_group() {
	title="$1"
	shift
	echo
	echo "== $title =="
	for pkg in "$@"; do
		if is_installed "$pkg"; then
			printf '  [OK]    %s\n' "$pkg"
		else
			printf '  [缺失]  %s\n' "$pkg"
			printf '%s\n' "$pkg" >> "$TO_INSTALL"
		fi
	done
}

# 检查二选一依赖（任一满足即通过；都缺时安装首选包）
check_any() {
	title="$1"
	preferred="$2"
	shift 2
	echo
	echo "== $title =="
	for pkg in "$@"; do
		if is_installed "$pkg"; then
			printf '  [OK]    %s\n' "$pkg"
			return 0
		fi
	done
	printf '  [缺失]  %s\n' "$*"
	printf '%s\n' "$preferred" >> "$TO_INSTALL"
}

echo "nx2-zeldanotes 依赖检查与补齐"
echo "包管理器：$MANAGER"
[ "$CHECK_ONLY" = "1" ] && echo "模式：仅检查（--check）"

# 依赖来源：三个 Makefile 的 DEPENDS / LUCI_DEPENDS 以及运行态命令
check_group "核心运行依赖（必需）" \
	python3 python3-sqlite3

check_group "LuCI 管理页依赖（必需）" \
	luci luci-base rpcd rpcd-mod-luci uci jshn jsonfilter uhttpd

check_any "网页端软件包管理（必需，用于手动安装插件本体）" \
	luci-app-package-manager luci-app-opkg

check_group "DNS 映射依赖（必需，porter.local 独立解析）" \
	dnsmasq

if [ "$WITH_ZH_CN" = "1" ]; then
	check_group "简体中文界面（可选）" \
		luci-i18n-base-zh-cn
fi

# 去重后的缺失列表
MISSING=$(sort -u "$TO_INSTALL" | tr '\n' ' ' | sed 's/ *$//')
: > "$TO_INSTALL"
[ -n "$MISSING" ] && printf '%s\n' $MISSING > "$TO_INSTALL"

echo
echo "== 运行态检查 =="
if command -v python3 >/dev/null 2>&1 && python3 -c 'import sqlite3' >/dev/null 2>&1; then
	echo "  [OK]    python3 sqlite3 模块可用"
else
	echo "  [缺失]  python3 sqlite3 模块不可用"
fi
if command -v uci >/dev/null 2>&1; then
	echo "  [OK]    uci 命令可用"
else
	echo "  [缺失]  uci 命令不可用"
fi
if command -v nslookup >/dev/null 2>&1; then
	echo "  [OK]    nslookup 命令可用"
else
	echo "  [缺失]  nslookup 命令不可用"
fi
if [ -x /etc/init.d/dnsmasq ]; then
	echo "  [OK]    dnsmasq init 脚本存在"
else
	echo "  [缺失]  dnsmasq init 脚本不存在"
fi
if [ -x /etc/init.d/rpcd ]; then
	if /etc/init.d/rpcd enabled >/dev/null 2>&1; then
		echo "  [OK]    rpcd 已启用"
	else
		echo "  [提示]  rpcd 未启用（可执行 /etc/init.d/rpcd enable）"
	fi
fi
if command -v netstat >/dev/null 2>&1; then
	for p in 6677 6678; do
		if netstat -lnt 2>/dev/null | grep -q ":$p "; then
			echo "  [提示]  端口 $p 已被占用，安装插件后请检查端口冲突"
		fi
	done
fi
if is_installed nx2-zeldanotes; then
	echo "  [提示]  插件本体 nx2-zeldanotes 已安装"
else
	echo "  [提示]  尚未安装插件本体，依赖补齐后请在 LuCI 网页端上传安装"
fi

COUNT=$(wc -l < "$TO_INSTALL" | tr -d ' ')
echo
echo "缺失依赖：$COUNT 项"
if [ "$COUNT" -gt 0 ]; then
	printf '  - '; tr '\n' ' ' < "$TO_INSTALL"; echo

	if [ "$CHECK_ONLY" = "1" ]; then
		echo "仅检查模式，未执行安装。请运行：sh $0"
		exit 1
	fi

	if [ "$NO_UPDATE" = "1" ]; then
		echo "跳过软件源刷新（--no-update）。"
	else
		echo "刷新软件源索引..."
		if [ "$MANAGER" = "opkg" ]; then
			if ! opkg update; then
				# 某个可选 feed 暂时不可达不应阻断其它已成功刷新的源
				if ls /var/opkg-lists/* >/dev/null 2>&1; then
					echo "警告：部分软件源刷新失败，继续使用已刷新的源安装。" >&2
				else
					echo "错误：opkg update 失败且无可用索引，请检查网络与 /etc/opkg/distfeeds.conf。" >&2
					exit 1
				fi
			fi
		else
			if ! apk update; then
				echo "警告：apk update 失败，继续使用现有索引安装（若失败请检查 /etc/apk/repositories）。" >&2
			fi
		fi
	fi

	echo "安装缺失依赖..."
	if [ "$MANAGER" = "opkg" ]; then
		opkg install $MISSING
		RC=$?
		if [ "$RC" -ne 0 ]; then
			echo "批量安装失败，改为逐个安装以定位问题包："
			for pkg in $MISSING; do
				if is_installed "$pkg"; then
					continue
				fi
				printf '  -> %s: ' "$pkg"
				if opkg install "$pkg" >/dev/null 2>&1; then
					echo "OK"
				else
					echo "失败"
				fi
			done
		fi
	else
		apk add $MISSING
		RC=$?
		if [ "$RC" -ne 0 ]; then
			echo "批量安装失败，改为逐个安装以定位问题包："
			for pkg in $MISSING; do
				if is_installed "$pkg"; then
					continue
				fi
				printf '  -> %s: ' "$pkg"
				if apk add "$pkg" >/dev/null 2>&1; then
					echo "OK"
				else
					echo "失败"
				fi
			done
		fi
	fi

	refresh_installed || exit 2
	STILL=""
	for pkg in $MISSING; do
		is_installed "$pkg" || STILL="${STILL}${pkg} "
	done
	if [ -n "$STILL" ]; then
		echo
		echo "以下依赖仍未补齐：$STILL" >&2
		echo "请检查软件源配置后重试，或手动安装上述包。" >&2
		exit 1
	fi
fi

echo
if command -v python3 >/dev/null 2>&1 && ! python3 -c 'import sqlite3' >/dev/null 2>&1; then
	echo "警告：python3 已安装但 sqlite3 模块仍不可用，请检查 python3-sqlite3。" >&2
	exit 1
fi

echo "依赖已全部就绪。现在可在 LuCI 网页端（系统 → 软件包 → 上传软件包）手动安装插件本体："
echo "  nx2-zeldanotes、nx2-zeldanotes-atlas（可选）、luci-app-nx2-zeldanotes、luci-i18n-nx2-zeldanotes-zh-cn（可选）"
exit 0
