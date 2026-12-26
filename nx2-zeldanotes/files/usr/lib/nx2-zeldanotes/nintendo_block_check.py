#!/usr/bin/env python3
"""Pre-enable safety gate for nx2-zeldanotes: verify Nintendo servers are blocked.

The domain list mirrors the block_domain / spoof_domain entries of
luci-app-switch2-block and is extended at runtime with any user entries in
/etc/config/switch2-block. When switch2-block is active, its DNS redirection
and firewall rules are verified (same semantics as test_redirect.sh).
Otherwise every Nintendo domain is probed through the router's default DNS;
a public A/AAAA answer that accepts TCP/80 or TCP/443 means the console could
reach Nintendo and enabling the plugin must be refused.
"""
import concurrent.futures
import ipaddress
import json
import os
import re
import socket
import subprocess
import sys

BLOCK_CONF = "/etc/config/switch2-block"
CACHE_FILE = "/tmp/nx2-zeldanotes-block-check.json"
PORTER_DOMAIN = "porter.local"

# Mirrors luci-app-switch2-block defaults (block_domain + ctest spoof_domain).
NINTENDO_DOMAINS = (
    "nintendo.net",
    "nintendo.com",
    "sun.hac.lp1.d4c.nintendo.net",
    "accounts.nintendo.com",
    "api.p01.lp1.nega.srv.nintendo.net",
    "app.lp1.five.nintendo.net",
    "aqua.p01.lp1.d4c.srv.nintendo.net",
    "atum.p01.lp1.d4c.srv.nintendo.net",
    "c-lp1.accounts.nintendo.com",
    "capi.lp1.op2.nintendo.net",
    "cdn-image-e0d67c509fb203858ebcb2fe3f88c2aa.baas.nintendo.com",
    "cdn.accounts.nintendo.com",
    "data.p01.lp1.bcat.srv.nintendo.net",
    "dragons.p01.lp1.dragons.nintendo.net",
    "dragonst.p01.lp1.dragons.nintendo.net",
    "e0d67c509fb203858ebcb2fe3f88c2aa.baas.nintendo.com",
    "enishi.p01.lp1.idobata.srv.nintendo.net",
    "fro-2.p01.lp1.penne.srv.nintendo.net",
    "ginmaku-3-67-221-22.p01.lp1.idobata.srv.nintendo.net",
    "gw.p01.lp1.vermillion.srv.nintendo.net",
    "list.p01.lp1.bcat.srv.nintendo.net",
    "lp1.nso.nintendo.net",
    "nega-lp1-upload.s3.us-east-1.amazonaws.com",
    "nemof.p01.lp1.nemo.srv.nintendo.net",
    "nncs1.p01.lp1.n.n.srv.nintendo.net",
    "nncs2.p01.lp1.n.n.srv.nintendo.net",
    "p01.lp1.savanna.srv.nintendo.net",
    "p01.lp1.znma.srv.nintendo.net",
    "pushmo.p01.lp1.eshop.nintendo.net",
    "receive.p01.lp1.dg.srv.nintendo.net",
    "receive.p01.lp1.er.srv.nintendo.net",
    "scsi-upload-lp1.s3.us-west-2.amazonaws.com",
    "storage.p01.lp1.scsi.srv.nintendo.net",
    "sun.p01.lp1.d4c.srv.nintendo.net",
    "superfly.p01.lp1.d4c.srv.nintendo.net",
    "t-dce9377b-lp1.lp1.t.npln.srv.nintendo.net",
    "tigers.p01.lp1.dragons.nintendo.net",
    "val.p01.lp1.penne.srv.nintendo.net",
    "veer.p01.lp1.d4c.srv.nintendo.net",
    "ctest.p01.ctest.srv.nintendo.net",
    "ctest.cdn.nintendo.net",
    "conntest.nintendowifi.net",
    "ctest-dl.p01.lp1.ctest.srv.nintendo.net",
    "ctest-ul.p01.lp1.ctest.srv.nintendo.net",
    "api.p01.lp1.ctest.srv.nintendo.net",
    "api-ipv6.p01.lp1.ctest.srv.nintendo.net",
)

RISK_TEXT = (
    "Nintendo servers are reachable from this router. Enabling the plugin is "
    "blocked: a patched Switch 2 connecting to Nintendo may receive a system "
    "update or have the homebrew entry point banned. Block Nintendo servers "
    "first with luci-app-switch2-block or the latest AdGuard Home."
)


def run(cmd, timeout=4):
    try:
        p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           text=True, errors="replace", timeout=timeout)
        return p.returncode, p.stdout.strip()
    except Exception as e:
        return 1, "error: %s" % e


def _uci_get(package, section, option):
    rc, out = run(["uci", "-q", "get", "%s.%s.%s" % (package, section, option)])
    return out.strip() if rc == 0 and not out.startswith("error:") else ""


def _uci_list(package, section, option):
    val = _uci_get(package, section, option)
    return val.split() if val else []


def local_porter_domains():
    """Domains that must never be treated as Nintendo hosts to block."""
    ds = {PORTER_DOMAIN}
    custom = _uci_get("nx2-zeldanotes", "main", "nup_domain").strip().lower()
    if custom:
        ds.add(custom)
    return ds


def domains():
    """Built-in Nintendo list merged with switch2-block UCI lists."""
    ds = list(NINTENDO_DOMAINS)
    local = local_porter_domains()
    for opt in ("block_domain", "spoof_domain"):
        for d in _uci_list("switch2-block", "global", opt):
            if d.lower() not in local and d not in ds:
                ds.append(d)
    return ds


def is_public_ip(ip):
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return not (addr.is_loopback or addr.is_private or addr.is_link_local or
                addr.is_multicast or addr.is_reserved or addr.is_unspecified or
                getattr(addr, "is_site_local", False))


def parse_dns_answers(out, rrtype="A"):
    """Extract answer IPs after 'Name:' (never the 'Server:' resolver line)."""
    ips = []
    after_name = False
    for line in out.splitlines():
        line = line.strip()
        if line.startswith("Name:"):
            after_name = True
            continue
        if (line.startswith("Server:") or "can't find" in line or
                "NXDOMAIN" in line or "SERVFAIL" in line or "REFUSED" in line):
            after_name = False
            continue
        m = re.match(r"^Address(?:\s+\d+)?:\s*(\S+)", line)
        if not m or not after_name:
            continue
        try:
            addr = ipaddress.ip_address(m.group(1).split("%")[0])
        except ValueError:
            continue
        if rrtype == "A" and addr.version != 4:
            continue
        if rrtype == "AAAA" and addr.version != 6:
            continue
        if str(addr) not in ips:
            ips.append(str(addr))
    return ips


def tcp_open(ip, port, timeout=1.2):
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def _default_resolver():
    for candidate in ("127.0.0.1", _uci_get("network", "lan", "ipaddr")):
        if candidate and is_valid_ipv4(candidate):
            rc, out = run(["nslookup", "-type=A", "nintendo.net", candidate], timeout=2)
            if rc == 0 and not out.startswith("error:"):
                return candidate
    return "127.0.0.1"


def is_valid_ipv4(ip):
    try:
        return ipaddress.IPv4Address(ip).version == 4
    except (ipaddress.AddressValueError, ValueError):
        return False


def probe_domain(domain, resolver, rrtype="A"):
    """Return {domain, ip} if Nintendo is reachable, else None."""
    cmd = ["nslookup", "-type=" + rrtype, domain, resolver] if rrtype == "A" else [
        "nslookup", "-type=AAAA", domain, resolver]
    rc, out = run(cmd, timeout=2.5)
    ips = parse_dns_answers(out, rrtype)
    if not ips:
        return None
    for ip in ips[:3]:
        if is_public_ip(ip) and (tcp_open(ip, 443) or tcp_open(ip, 80)):
            return {"domain": domain, "ip": ip}
    return None


def switch2_block_status():
    """Full DNS redirection verification, mirroring test_redirect.sh.

    Every spoof_domain must resolve to spoof_ip and every block_domain to
    127.0.0.1 via the isolated nintendo_dns instance, plus a firewall rule
    must be loaded for the Switch 2 MAC. In block_spoof mode only spoof
    domains are redirected and WAN/MAC firewall rules carry the block.
    """
    enabled = _uci_get("switch2-block", "global", "enabled") == "1"
    spoof_ip = _uci_get("switch2-block", "global", "spoof_ip")
    work_mode = _uci_get("switch2-block", "global", "work_mode")
    if not enabled:
        return {"enabled": False, "ok": False, "reason": "disabled"}
    if not (spoof_ip and is_valid_ipv4(spoof_ip)):
        return {"enabled": True, "ok": False, "reason": "no_spoof_ip"}

    _, nft = run(["nft", "list", "ruleset"], timeout=4)
    firewall_ok = "Block_Switch2_" in nft
    if not firewall_ok:
        _, ipt = run(["iptables", "-S", "FORWARD"], timeout=4)
        firewall_ok = "Block_Switch2_" in ipt

    spoof = _uci_list("switch2-block", "global", "spoof_domain") or [
        d for d in NINTENDO_DOMAINS if d.startswith("ctest") or "conntest" in d]
    block = _uci_list("switch2-block", "global", "block_domain") or [
        d for d in NINTENDO_DOMAINS if d not in spoof]
    pairs = [(d, spoof_ip) for d in spoof]
    if work_mode == "dns_redirect":
        pairs += [(d, "127.0.0.1") for d in block if d not in spoof]

    total, passed, bad = len(pairs), 0, []
    for domain, expected in pairs:
        _, out = run(["nslookup", "-type=A", domain, spoof_ip], timeout=2.5)
        ips = parse_dns_answers(out, "A")
        if ips and ips[0] == expected:
            passed += 1
        else:
            bad.append("%s -> %s (expected %s)" % (
                domain, ",".join(ips) or "NO_ANSWER", expected))

    # IPv6 AAAA check on the first spoof domain (test_redirect.sh parity).
    sample = spoof[0] if spoof else "nintendo.net"
    _, aaaa_out = run(["nslookup", "-type=AAAA", sample, spoof_ip], timeout=2.5)
    ipv6_answers = [ip for ip in parse_dns_answers(aaaa_out, "AAAA")
                    if is_public_ip(ip)]
    ipv6_blocked = not ipv6_answers

    ok = bool(firewall_ok and passed == total and ipv6_blocked)
    return {"enabled": True, "ok": ok, "work_mode": work_mode,
            "firewall": firewall_ok, "ipv6_blocked": ipv6_blocked,
            "spoof_ip": spoof_ip, "total": total, "passed": passed,
            "bad": bad[:8]}


def _write_cache(result):
    try:
        tmp = CACHE_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8", newline="\n") as f:
            json.dump(result, f, ensure_ascii=False)
        os.replace(tmp, CACHE_FILE)
    except OSError:
        pass


def read_cache():
    try:
        with open(CACHE_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def check_block(cache=True):
    """Return structured verdict; ok=True means Nintendo servers are blocked."""
    state = switch2_block_status()
    if state["ok"]:
        result = {"ok": True, "mode": "switch2-block",
                  "checked": state.get("total", 0),
                  "reachable": [], "state": state}
        if cache:
            _write_cache(result)
        return result

    ds = domains()
    resolver = _default_resolver()
    reachable = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(probe_domain, d, resolver, "A") for d in ds]
        for fut in concurrent.futures.as_completed(futures):
            hit = fut.result()
            if hit:
                reachable.append(hit)
                for other in futures:
                    other.cancel()
                break
    if not reachable:
        # AAAA bypass check on representative domains.
        for d in ds[:8]:
            hit = probe_domain(d, resolver, "AAAA")
            if hit:
                reachable.append(hit)
                break
    result = {"ok": not reachable, "mode": "router-dns", "checked": len(ds),
              "reachable": reachable, "resolver": resolver, "state": state}
    if cache:
        _write_cache(result)
    return result


def main():
    if "--check" in sys.argv:
        result = check_block(cache=True)
        print(json.dumps(result, ensure_ascii=False))
        return 0 if result["ok"] else 1
    print(json.dumps({"ok": False, "error": "use --check"}, ensure_ascii=False))
    return 2


if __name__ == "__main__":
    sys.exit(main())
