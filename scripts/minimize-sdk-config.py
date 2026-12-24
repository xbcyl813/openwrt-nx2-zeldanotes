#!/usr/bin/env python3
"""Shrink an OpenWrt SDK .config to the transitive dependency closure of target packages.

Why this is needed:
  * OpenWrt SDK's `tmp/.config-package.in` defaults every package to `default m if ALL...`,
    so `conf --defconfig` leaves >1000 CONFIG_PACKAGE_*=m lines.
  * `package/Makefile` builds `$(curdir)/builddirs` from `$(package-) $(package-y) $(package-m)`,
    so only packages selected in .config get compile rules.
  * `tmp/.packagedeps` contains static compile dependency edges regardless of .config.
    If a dependency is set to =n, make fails with "No rule to make target .../compile".
  * Conversely, leaving unrelated packages =m makes `package/kernel/linux/compile`
    package hundreds of kmod-*.apk files.

Solution: compute the compile dependency closure from tmp/.packagedeps, keep one
representative CONFIG_PACKAGE_* symbol =m per closure path (so its builddir exists),
set all other CONFIG_PACKAGE_* to =n, and force the requested target symbols.
The script must run AFTER `conf --defconfig` and BEFORE `OPENWRT_BUILD=1 make -r ...`,
and no `conf`/`defconfig`/`prereq` may run afterwards (they would rewrite .config).
"""

import argparse
import collections
import re
import sys

EDGE_RE = re.compile(r"^\$\(curdir\)/([^ /]+(?:/[^ /]+)*)/compile\s*\+=\s*(.*)$")
DEP_RE = re.compile(r"\$\(curdir\)/([^ /]+(?:/[^ /]+)*)/compile")
PKGMAP_RE = re.compile(r"^package-\$\(CONFIG_PACKAGE_([^)]+)\)\s*\+=\s*(.*)$")
CFG_RE = re.compile(r"^(CONFIG_PACKAGE_([^=]+))=(m|y|n)$")
UNSET_RE = re.compile(r"^# (CONFIG_PACKAGE_([^ ]+)) is not set$")


def parse_packagedeps(path):
    deps = {}
    path2sym = collections.defaultdict(set)
    with open(path, encoding="utf-8", errors="replace") as f:
        for raw in f:
            line = raw.strip()
            m = EDGE_RE.match(line)
            if m:
                deps.setdefault(m.group(1), set()).update(DEP_RE.findall(m.group(2)))
            m2 = PKGMAP_RE.match(line)
            if m2:
                sym, paths = m2.group(1), m2.group(2).split()
                for p in paths:
                    path2sym[p].add(sym)
    return deps, path2sym


def closure_from(deps, roots):
    seen = set()
    queue = collections.deque(roots)
    while queue:
        node = queue.popleft()
        if node in seen:
            continue
        seen.add(node)
        for dep in deps.get(node, ()):
            if dep not in seen:
                queue.append(dep)
    return seen


def choose_symbol(syms, leaf):
    # Prefer a non-kmod symbol matching the path leaf; avoid pulling in kmod-* packages.
    preferred = sorted(s for s in syms if not s.startswith("kmod-"))
    if leaf in preferred:
        return leaf
    if preferred:
        return preferred[0]
    return sorted(syms)[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sdk", required=True, help="Path to the OpenWrt SDK root")
    ap.add_argument(
        "--roots",
        default="nx2-zeldanotes,nx2-zeldanotes-atlas,luci-app-nx2-zeldanotes",
        help="Comma-separated target package names",
    )
    ap.add_argument(
        "--force",
        default="python3,python3-sqlite3,rpcd,luci-base,"
        "nx2-zeldanotes,nx2-zeldanotes-atlas,luci-app-nx2-zeldanotes,"
        "luci-i18n-nx2-zeldanotes-zh-cn",
        help="Comma-separated CONFIG_PACKAGE_* symbols to keep enabled",
    )
    args = ap.parse_args()

    deps, path2sym = parse_packagedeps(args.sdk + "/tmp/.packagedeps")
    closure = closure_from(deps, [r.strip() for r in args.roots.split(",") if r.strip()])

    # One representative symbol per closure path ensures package/Makefile's builddirs
    # includes that path so its .../compile rule exists.
    keep = set()
    for path in closure:
        syms = path2sym.get(path)
        if syms:
            keep.add(choose_symbol(syms, path.rsplit("/", 1)[-1]))

    force = {s.strip() for s in args.force.split(",") if s.strip()}
    keep |= force

    cfg_path = args.sdk + "/.config"
    with open(cfg_path, encoding="utf-8", errors="replace") as f:
        lines = f.readlines()

    out = []
    seen = set()
    for line in lines:
        stripped = line.strip()
        m = CFG_RE.match(stripped)
        u = UNSET_RE.match(stripped) if not m else None
        if m or u:
            full, sym = (m.group(1), m.group(2)) if m else (u.group(1), u.group(2))
            val = m.group(3) if m else "n"
            seen.add(full)
            if sym in force:
                out.append(full + ("=y" if sym in ("rpcd", "luci-base") else "=m") + "\n")
            elif u:
                # Leave commented-out symbols untouched; they were never active.
                out.append(line)
            elif sym in keep:
                out.append(full + ("=m" if val == "n" else "=" + val) + "\n")
            else:
                out.append(full + "=n\n")
        else:
            out.append(line)
    # conf --defconfig can drop a symbol whose `depends on` appears later in
    # Config.in (e.g. the LuCI i18n subpackage depends on its parent app).
    # Force-enabled symbols must still be present in .config for rules.mk.
    for sym in sorted(force):
        full = "CONFIG_PACKAGE_" + sym
        if full not in seen:
            out.append(full + ("=y" if sym in ("rpcd", "luci-base") else "=m") + "\n")

    with open(cfg_path, "w", encoding="utf-8") as f:
        f.writelines(out)

    enabled = sum(1 for l in out if l.startswith("CONFIG_PACKAGE_") and l.strip().endswith(("=m", "=y")))
    print(f"minimized .config: closure={len(closure)} keep={len(keep)} enabled={enabled}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
