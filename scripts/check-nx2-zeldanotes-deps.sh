#!/bin/sh
# Device-side dependency and runtime check for nx2-zeldanotes.
# Supports opkg (OpenWrt 24.10) and apk (OpenWrt 25.12).
# Usage (on the router): sh check-nx2-zeldanotes-deps.sh
PATH=/usr/sbin:/usr/bin:/sbin:/bin:$PATH
WORK="${TMPDIR:-/tmp}/nx2-zeldanotes-deps.$$"
cleanup() {
	rm -f "$WORK/installed" "$WORK/provides" 2>/dev/null
	rmdir "$WORK" 2>/dev/null
}
trap cleanup EXIT INT TERM
mkdir -p "$WORK" || exit 2

INSTALLED="$WORK/installed"
PROVIDES="$WORK/provides"
: > "$PROVIDES"

if command -v opkg >/dev/null 2>&1; then
	MANAGER="opkg"
	opkg list-installed 2>/dev/null | awk 'NF { print $1 }' | tr -d '\r' | sort -u > "$INSTALLED"
elif command -v apk >/dev/null 2>&1; then
	MANAGER="apk"
	if apk list --manifest >/dev/null 2>&1; then
		apk list --manifest 2>/dev/null | awk 'NF { print $1 }' | tr -d '\r' | sort -u > "$INSTALLED"
	elif [ -r /lib/apk/db/installed ]; then
		awk '/^P:/ { print substr($0, 3) }' /lib/apk/db/installed | tr -d '\r' | sort -u > "$INSTALLED"
	else
		echo "ERROR: cannot query installed packages via apk" >&2
		exit 2
	fi
else
	echo "ERROR: neither opkg nor apk found (run this on the router)" >&2
	exit 2
fi

is_installed() {
	pkg="$1"
	grep -qxF "$pkg" "$INSTALLED" 2>/dev/null && return 0
	grep -qxF "$pkg" "$PROVIDES" 2>/dev/null && return 0
	if [ "$MANAGER" = "apk" ] && apk info -e "$pkg" >/dev/null 2>&1; then
		return 0
	fi
	return 1
}

TOTAL=0
OK=0
MISSING=""

check_group() {
	title="$1"
	shift
	echo
	echo "== $title =="
	for pkg in "$@"; do
		TOTAL=$((TOTAL + 1))
		if is_installed "$pkg"; then
			printf '  [OK]      %s\n' "$pkg"
			OK=$((OK + 1))
		else
			printf '  [MISSING] %s\n' "$pkg"
			MISSING="${MISSING}${pkg}
"
		fi
	done
}

echo "nx2-zeldanotes dependency check"
echo "package manager: $MANAGER"

check_group "core (required)" python3 python3-sqlite3 nx2-zeldanotes
check_group "LuCI (optional)" luci-app-nx2-zeldanotes luci-base rpcd
check_group "atlas data (optional)" nx2-zeldanotes-atlas

echo
echo "== runtime =="
if command -v python3 >/dev/null 2>&1 && python3 -c 'import sqlite3' >/dev/null 2>&1; then
	echo "  [OK]      python3 sqlite3 module"
else
	echo "  [MISSING] python3 sqlite3 module"
	MISSING="${MISSING}python3-sqlite3
"
fi
if [ -x /etc/init.d/nx2-zeldanotes ]; then
	if /etc/init.d/nx2-zeldanotes enabled >/dev/null 2>&1; then
		echo "  [OK]      init script enabled"
	else
		echo "  [WARN]    init script disabled (run: /etc/init.d/nx2-zeldanotes enable)"
	fi
fi
if [ -f /var/run/nx2-zeldanotes.pid ]; then
	echo "  [OK]      pidfile present ($(cat /var/run/nx2-zeldanotes.pid))"
else
	echo "  [WARN]    service not running or pidfile missing"
fi
if [ -r /etc/config/switch2-block ] && grep -q 'porter.local' /etc/config/switch2-block; then
	echo "  [OK]      switch2-block whitelists porter.local"
else
	echo "  [WARN]    add \"list spoof_domain 'porter.local'\" to /etc/config/switch2-block"
fi
if command -v netstat >/dev/null 2>&1; then
	for p in 6677 6678; do
		if netstat -lnt 2>/dev/null | grep -q ":$p "; then
			echo "  [OK]      listening on :$p"
		else
			echo "  [WARN]    nothing listening on :$p"
		fi
	done
fi

echo
echo "done: $TOTAL package checks, $OK installed, $((TOTAL - OK)) missing"
if [ -n "$MISSING" ]; then
	echo "missing packages:"
	printf '%s' "$MISSING" | while IFS= read -r pkg; do
		[ -n "$pkg" ] && printf '  - %s\n' "$pkg"
	done
	exit 1
fi
echo "all required packages present."
exit 0
