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
for f in nx2-zeldanotes/files/etc/init.d/nx2-zeldanotes \
	"$SELF_DIR/check-nx2-zeldanotes-tree.sh" \
	"$SELF_DIR/check-nx2-zeldanotes-deps.sh" \
	"$SELF_DIR/install-nx2-zeldanotes-deps.sh"; do
	[ -f "$f" ] || continue
	sh -n "$f" || err "sh -n $f"
done
say "shell syntax OK"

# 2. Python syntax
PYFILES="nx2-zeldanotes/files/usr/bin/nx2-zeldanotes-server.py
nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/grpc_compat.py
nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/uci_config.py
nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/nintendo_block_check.py
luci-app-nx2-zeldanotes/root/usr/libexec/rpcd/nx2-zeldanotes"
[ -f tests/test_h2c_compat.py ] && PYFILES="$PYFILES
tests/test_h2c_compat.py"
[ -f tests/test_nintendo_block_check.py ] && PYFILES="$PYFILES
tests/test_nintendo_block_check.py"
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
for pkg in nx2-zeldanotes luci-app-nx2-zeldanotes; do
	pv=$(grep '^PKG_VERSION:=' "$pkg/Makefile" | cut -d'=' -f2 | tr -d '\r')
	[ "$pv" = "$V" ] || err "$pkg PKG_VERSION ($pv) != VERSION ($V)"
done
say "version consistency OK ($V)"

# 6. LF line endings on scripts / configs / Makefiles / JSON (Python check is
#    reliable across Git Bash / MSYS2 where grep $'\r' can be swallowed).
python3 - <<'PY' || err "CRLF line endings"
import os
import subprocess
skip = {'.git', '__pycache__', 'ipk', 'apk', 'assets', 'static'}
ext = {'.md', '.py', '.js', '.sh', '.json', '.yml', '.yaml', '.pot', '.po', '.txt', '.gitignore'}
tracked = None
try:
    if subprocess.run(['git', 'rev-parse', '--is-inside-work-tree'],
                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
        out = subprocess.check_output(['git', 'ls-files', '-z'])
        tracked = {p.decode('utf-8', 'replace') for p in out.split(b'\0') if p}
except (OSError, subprocess.CalledProcessError):
    tracked = None
bad = []
for root, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in skip]
    for name in files:
        p = os.path.join(root, name)
        rel = os.path.relpath(p, '.').replace(os.sep, '/')
        if tracked is not None and rel not in tracked:
            continue
        if os.path.splitext(name)[1] not in ext and name not in ('Makefile', '.gitignore', 'nx2-zeldanotes'):
            continue
        if b'\r' in open(p, 'rb').read():
            bad.append(p)
if bad:
    raise SystemExit('CRLF in: %s' % ', '.join(bad))
PY
say "LF line endings OK"

# 7. Atlas data pack presence (Makefile copies these at build time)
ATLAS=nx2-zeldanotes/files/usr/share/nx2-zeldanotes/static
for f in "$ATLAS/atlas.json" \
	"$ATLAS/atlas/LICENSE-Ocarina-Atlas.txt" \
	"$ATLAS/atlas/LICENSE-Clawshot-MIT.txt" \
	"$ATLAS/atlas/hyrule-full.webp" \
	"$ATLAS/assets/zeldanotes/oot_logo_crop.png" \
	nx2-zeldanotes/NOTICE.txt; do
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

# 9a. Safety gate: disabled by default, no auto-enable on install
grep -q "option enabled '0'" nx2-zeldanotes/files/etc/config/nx2-zeldanotes \
	|| err "default config must have enabled=0"
grep -q '"enabled": 0,' nx2-zeldanotes/files/usr/lib/nx2-zeldanotes/uci_config.py \
	|| err "uci_config default enabled must be 0"
if grep -Eq '/etc/init\.d/nx2-zeldanotes (enable|start)' nx2-zeldanotes/Makefile; then
	err "postinst must not auto-enable or start the service"
fi
grep -q 'nintendo_block_check.py' nx2-zeldanotes/Makefile || err "Makefile missing nintendo_block_check.py"
say "safety gate contract OK"

# 9b. LuCI i18n PO template consistency + field descriptions
PO=luci-app-nx2-zeldanotes/po/zh_Hans/nx2-zeldanotes.po
POT=luci-app-nx2-zeldanotes/po/templates/nx2-zeldanotes.pot
RPCD=luci-app-nx2-zeldanotes/root/usr/libexec/rpcd/nx2-zeldanotes
if [ -f "$PO" ] && [ -f "$POT" ]; then
	python3 - "$PO" "$POT" "$STATUS" "$RPCD" <<'PY' || err "i18n PO/POT consistency"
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
hints = set()
for node in ast.walk(ast.parse(open(sys.argv[4], encoding='utf-8').read())):
    if isinstance(node, ast.Assign) and any(getattr(t, 'id', '') == 'HINTS' for t in node.targets):
        hints |= set(ast.literal_eval(node.value).values())
needed = literals | hints
if not literals:
    sys.exit('no translatable strings found in status.js')
if set(po) != set(pot):
    sys.exit('PO and POT msgid sets differ')
if needed - set(po):
    sys.exit('missing zh_Hans translations: %r' % sorted(needed - set(po)))
if set(po) - needed:
    sys.exit('stale translation entries: %r' % sorted(set(po) - needed))
opts = len(re.findall(r"s\.option\(", src))
descs = len(re.findall(r"f\.description\s*=", src))
defaults = len(re.findall(r"f\.default\s*=", src))
if opts < 8 or descs < opts or defaults < opts:
    sys.exit('form options missing description/default: options=%d desc=%d default=%d' % (opts, descs, defaults))
PY
	say "LuCI i18n + field descriptions OK"
else
	err "missing zh_Hans PO or POT template"
fi

# 10. Local regression tests (when the tests/ directory is present)
if [ -d tests ]; then
	python3 tests/test_h2c_compat.py >/dev/null || err "h2c compat regression"
	python3 tests/test_uci_smoke.py >/dev/null || err "UCI smoke test"
	python3 tests/test_rpcd.py >/dev/null || err "rpcd unit test"
	python3 tests/test_db_cache.py >/dev/null || err "SQLite memory cache test"
	python3 tests/test_nintendo_block_check.py >/dev/null || err "Nintendo block gate test"
	if command -v node >/dev/null 2>&1; then
		node tests/test_luci_rpc.js >/dev/null || err "LuCI RPC payload test"
	fi
	say "local regression tests OK"
fi

[ "$FAIL" -eq 0 ] && say "ALL CHECKS PASSED" || { echo "CHECKS FAILED"; exit 1; }
