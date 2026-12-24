#!/bin/sh
# Static checks for the nx2-zeldanotes OpenWrt packages (no SDK required).
# Usage: sh check-nx2-zeldanotes-tree.sh [package-tree-root]
#   defaults to <script-dir>/..; pass a path or set ZN_ROOT to check a live tree.
set -e
export PYTHONDONTWRITEBYTECODE=1
SELF_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=${1:-${ZN_ROOT:-$SELF_DIR/..}}
ROOT=$(cd "$ROOT" && pwd)
cd "$ROOT"

FAIL=0
say() { printf '[check] %s\n' "$1"; }
err() { printf '[FAIL] %s\n' "$1"; FAIL=1; }

# 1. Shell syntax
for f in nx2-zeldanotes/files/etc/init.d/nx2-zeldanotes "$SELF_DIR/check-nx2-zeldanotes-tree.sh"; do
	[ -f "$f" ] || continue
	sh -n "$f" || err "sh -n $f"
done
say "shell syntax OK"

# 2. Python syntax
PYFILES="nx2-zeldanotes/files/usr/bin/nx2-zeldanotes-server.py
nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/grpc_compat.py
nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/uci_config.py
luci-app-nx2-zeldanotes/root/usr/libexec/rpcd/nx2-zeldanotes"
[ -f tests/test_h2c_compat.py ] && PYFILES="$PYFILES
tests/test_h2c_compat.py"
# shellcheck disable=SC2086
python3 -c "import ast,sys; [ast.parse(open(f, encoding='utf-8').read(), f) for f in sys.argv[1:]]" $PYFILES || err "python syntax"
say "python syntax OK"

# 3. JS syntax
if command -v node >/dev/null 2>&1; then
	node --check luci-app-nx2-zeldanotes/htdocs/luci-static/resources/view/nx2-zeldanotes/status.js || err "node --check"
	say "javascript syntax OK"
else
	say "node not installed, skipped JS check"
fi

# 4. JSON syntax + ACL/menu consistency
MENU=luci-app-nx2-zeldanotes/root/usr/share/luci/menu.d/luci-app-nx2-zeldanotes.json
ACL=luci-app-nx2-zeldanotes/root/usr/share/rpcd/acl.d/luci-app-nx2-zeldanotes.json
for f in "$MENU" "$ACL"; do
	python3 -m json.tool "$f" >/dev/null || err "json $f"
done
python3 - "$MENU" "$ACL" <<'PY' || err "menu ACL / ubus declaration mismatch"
import json, sys
menu = json.load(open(sys.argv[1], encoding='utf-8'))
acl = json.load(open(sys.argv[2], encoding='utf-8'))
entry = menu.get('admin/network/nx2-zeldanotes') or {}
deps = entry.get('depends') or {}
group = 'luci-app-nx2-zeldanotes'
if group not in (deps.get('acl') or []) or group not in acl:
    sys.exit('missing depends.acl or acl.d group')
methods = set()
for section in ('read', 'write'):
    methods |= set((acl[group].get(section) or {}).get('ubus', {}).get('nx2-zeldanotes') or [])
for m in (deps.get('ubus') or {}).get('nx2-zeldanotes') or []:
    if m not in methods:
        sys.exit('menu method %s not granted in acl.d' % m)
PY
say "json syntax + ACL/menu OK"

# 5. Version consistency across Makefiles
V=$(grep '^VERSION:=' Makefile | cut -d'=' -f2 | tr -d '\r')
for pkg in nx2-zeldanotes nx2-zeldanotes-atlas luci-app-nx2-zeldanotes; do
	pv=$(grep '^PKG_VERSION:=' "$pkg/Makefile" | cut -d'=' -f2 | tr -d '\r')
	[ "$pv" = "$V" ] || err "$pkg PKG_VERSION ($pv) != VERSION ($V)"
done
say "version consistency OK ($V)"

# 6. LF line endings on scripts / configs / Makefiles / JSON
for f in Makefile nx2-zeldanotes/Makefile nx2-zeldanotes-atlas/Makefile luci-app-nx2-zeldanotes/Makefile \
	nx2-zeldanotes/files/etc/config/nx2-zeldanotes nx2-zeldanotes/files/etc/init.d/nx2-zeldanotes \
	luci-app-nx2-zeldanotes/root/usr/libexec/rpcd/nx2-zeldanotes \
	"$MENU" "$ACL" .github/workflows/build.yml; do
	if grep -q $'\r' "$f"; then err "CRLF in $f"; fi
done
say "LF line endings OK"

# 7. Atlas data pack presence (Makefile copies these at build time)
ATLAS=nx2-zeldanotes-atlas/files/usr/share/nx2-zeldanotes/static
for f in "$ATLAS/atlas.json" \
	"$ATLAS/atlas/LICENSE-Ocarina-Atlas.txt" \
	"$ATLAS/atlas/LICENSE-Clawshot-MIT.txt" \
	"$ATLAS/atlas/hyrule-full.webp" \
	"$ATLAS/assets/zeldanotes/oot_logo_crop.png" \
	nx2-zeldanotes-atlas/NOTICE.txt; do
	[ -s "$f" ] || err "missing atlas data/license: $f"
done
ACOUNT=$(find "$ATLAS" -type f 2>/dev/null | wc -l | tr -d ' ')
[ "$ACOUNT" -ge 200 ] || err "atlas data looks incomplete ($ACOUNT files)"
say "atlas data OK ($ACOUNT files)"

# 8. LuCI RPC call convention (array-style params => positional arguments)
STATUS=luci-app-nx2-zeldanotes/htdocs/luci-static/resources/view/nx2-zeldanotes/status.js
if grep -Eq "call(Action|Set)\(\{" "$STATUS"; then
	err "status.js passes an object to array-style rpc.declare (should be positional args)"
fi
grep -q "expect: { '': {} }" "$STATUS" || err "status.js missing rpc expect guard"

# 9. procd pidfile contract
grep -q "procd_set_param pidfile /var/run/nx2-zeldanotes.pid" nx2-zeldanotes/files/etc/init.d/nx2-zeldanotes \
	|| err "init.d missing pidfile"
grep -q 'PIDFILE = "/var/run/nx2-zeldanotes.pid"' luci-app-nx2-zeldanotes/root/usr/libexec/rpcd/nx2-zeldanotes \
	|| err "rpcd missing pidfile support"
say "LuCI RPC + procd pidfile contract OK"

# 9b. LuCI i18n PO template consistency
PO=luci-app-nx2-zeldanotes/po/zh_Hans/nx2-zeldanotes.po
POT=luci-app-nx2-zeldanotes/po/templates/nx2-zeldanotes.pot
if [ -f "$PO" ] && [ -f "$POT" ]; then
	python3 - "$PO" "$POT" "$STATUS" <<'PY' || err "i18n PO/POT consistency"
import ast, re, sys
def parse(path):
    entries, cur, field = [], None, None
    for raw in open(path, encoding='utf-8'):
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('msgid '):
            if cur is not None: entries.append(cur)
            cur = {'msgid': ast.literal_eval(line[6:]), 'msgstr': ''}
            field = 'msgid'
        elif line.startswith('msgstr '):
            field = 'msgstr'
            cur[field] += ast.literal_eval(line[7:])
        elif line.startswith('"') and cur is not None:
            cur[field] += ast.literal_eval(line)
    if cur is not None: entries.append(cur)
    return {e['msgid']: e['msgstr'] for e in entries if e['msgid']}

po, pot = parse(sys.argv[1]), parse(sys.argv[2])
if not all(po.values()):
    sys.exit('empty zh_Hans translation entry')
src = open(sys.argv[3], encoding='utf-8').read()
literals = set(re.findall(r"_\('([^']+)'\)", src))
if not literals:
    sys.exit('no translatable strings found in status.js')
for s in literals:
    if s not in po:
        sys.exit('missing zh_Hans translation for %r' % s)
for s in po:
    if s not in literals and 'porter.local resolves' not in s and "Add 'list spoof_domain" not in s:
        sys.exit('stale translation entry: %r' % s)
if set(po) != set(pot):
    sys.exit('PO and POT msgid sets differ')
PY
	say "LuCI i18n PO/POT OK"
else
	err "missing zh_Hans PO or POT template"
fi

# 10. Local regression tests (when the tests/ directory is present)
if [ -d tests ]; then
	python3 tests/test_h2c_compat.py >/dev/null || err "h2c compat regression"
	python3 tests/test_uci_smoke.py >/dev/null || err "UCI smoke test"
	python3 tests/test_rpcd.py >/dev/null || err "rpcd unit test"
	if command -v node >/dev/null 2>&1; then
		node tests/test_luci_rpc.js >/dev/null || err "LuCI RPC payload test"
	fi
	say "local regression tests OK"
fi

[ "$FAIL" -eq 0 ] && say "ALL CHECKS PASSED" || { echo "CHECKS FAILED"; exit 1; }
