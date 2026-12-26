#!/usr/bin/env python3
"""Unit tests for the LuCI rpcd backend (no router / uci binary required)."""
import importlib.util
from importlib.machinery import SourceFileLoader
import json
import os
import re
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RPCD = os.path.join(ROOT, "luci-app-nx2-zeldanotes", "root", "usr", "libexec", "rpcd", "nx2-zeldanotes")
LIBDIR = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "lib", "nx2-zeldanotes")
sys.path.insert(0, LIBDIR)

spec = importlib.util.spec_from_loader("zn_rpcd", SourceFileLoader("zn_rpcd", RPCD))
rpcd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rpcd)

tmp = tempfile.mkdtemp(prefix="zn-rpcd-")
rpcd.CONF = os.path.join(tmp, "nx2-zeldanotes")
rpcd.BACKUP = rpcd.CONF + ".luci-backup"
rpcd.INIT = os.path.join(tmp, "init.d")
rpcd.PIDFILE = os.path.join(tmp, "nx2-zeldanotes.pid")
rpcd.BACKUP_DIR = os.path.join(tmp, "backup")
os.makedirs(rpcd.BACKUP_DIR)
calls = []
rpcd.run = lambda cmd, timeout=5: (calls.append(cmd), "")[1]
rpcd.pid = lambda: ""
# No router / uci binary in unit tests: stub the safety gate to "blocked".
rpcd.nintendo_block_check.check_block = lambda cache=True: {
    "ok": True, "mode": "switch2-block", "checked": 46, "reachable": []}
rpcd.nintendo_block_check.read_cache = lambda: None


def main():
    with open(rpcd.CONF, "w", encoding="utf-8", newline="\n") as f:
        f.write(rpcd.render_uci(rpcd.uci_config.load(rpcd.CONF)))

    assert set(json.loads(rpcd_main_reply("list"))) == {
        "get", "set", "action", "log", "configure_block_dns", "check_nintendo_block"}
    print("PASS 1: rpcd list advertises 6 methods")

    clean = rpcd.validate_updates({"grpc_port": 7677, "http_port": 7678, "enabled": True})
    assert clean["enabled"] == 1 and clean["grpc_port"] == 7677, clean
    for bad in ({"unknown_key": 1}, {"grpc_port": 80}, {"grpc_port": 53},
                {"grpc_port": 7000, "http_port": 7000},
                {"listen_addr": "999.1.2.3"}, {"data_dir": "/etc/../evil"},
                {"data_dir": "/rom"}, {"data_dir": "/etc/"},
                {"advertise_host": "a b"}, {"advertise_host": "0.0.0.0"},
                {"advertise_host": "127.0.0.1"}, {"advertise_host": "localhost"},
                {"upload_scheme": "ftp"}, {"max_msg_mb": 999}, {"max_msg_mb": 0}):
        try:
            rpcd.validate_updates(bad)
        except ValueError:
            continue
        raise AssertionError("expected rejection for %r" % (bad,))
    print("PASS 2: validate_updates accepts valid and rejects invalid inputs")

    # Runtime reasonableness: listen_addr must belong to this router, and
    # occupied ports must be refused while our own server's ports are allowed.
    real_local = rpcd.local_ipv4s
    real_listening = rpcd.listening_ports
    try:
        rpcd.local_ipv4s = lambda: {"192.168.10.51", "192.168.10.253"}
        # 6677/6678 belong to our own server (excluded via pid); 8080 is foreign.
        rpcd.listening_ports = lambda exclude_pid="": {8080}
        assert rpcd.validate_updates({"listen_addr": "192.168.10.51"})["listen_addr"] == "192.168.10.51"
        assert rpcd.validate_updates({"grpc_port": 6677, "http_port": 6678})
        for bad in ({"listen_addr": "8.8.8.8"}, {"advertise_host": "8.8.8.8"}, {"grpc_port": 8080}):
            try:
                rpcd.validate_updates(bad)
            except ValueError:
                continue
            raise AssertionError("expected runtime rejection for %r" % (bad,))
    finally:
        rpcd.local_ipv4s, rpcd.listening_ports = real_local, real_listening
    print("PASS 2b: validate_updates checks local IP ownership and port conflicts")

    r = rpcd.set_cfg({"values": {"grpc_port": 7677, "advertise_host": "porter.local"}, "apply": 1})
    assert r["ok"] is True, r
    assert os.path.isfile(rpcd.BACKUP), "backup not created"
    assert rpcd.uci_config.load(rpcd.CONF)["grpc_port"] == 7677
    assert rpcd.uci_config.load(rpcd.CONF)["advertise_host"] == "porter.local"
    assert [rpcd.INIT, "restart"] in calls, calls
    print("PASS 3: set_cfg validates, roundtrips, backs up, atomically replaces and restarts")

    # export_db captures WAL + SHM alongside the main DB
    db_dir = os.path.join(tmp, "db")
    os.makedirs(db_dir)
    # rpcd's path validator is POSIX-only (correct on the router); on Windows
    # temporarily allow the drive-letter temp path for this one test write.
    real_validate = rpcd.validate_updates
    if os.name == "nt":
        def validate_nt(updates, current=None):
            u = dict(updates)
            p = u.pop("data_dir", None)
            clean = real_validate(u, current)
            if p is not None:
                clean["data_dir"] = p
            return clean
        rpcd.validate_updates = validate_nt
    try:
        assert rpcd.set_cfg({"values": {"data_dir": db_dir}, "apply": 0})["ok"]
    finally:
        rpcd.validate_updates = real_validate
    for suffix in ("", "-wal", "-shm"):
        with open(os.path.join(db_dir, "zeldanotes.db" + suffix), "wb") as f:
            f.write(b"x")
    r = rpcd.action({"op": "export_db"})
    assert r["ok"] and len(r["files"]) == 3, r
    assert all(os.path.isfile(p) for p in r["files"]), r
    print("PASS 4: export_db copies .db, .db-wal, .db-shm")

    r = rpcd.action({"op": "reset_db"})
    assert r["ok"], r
    assert not os.path.exists(os.path.join(db_dir, "zeldanotes.db"))
    assert any(n.startswith("zeldanotes.db.bak.") for n in os.listdir(db_dir)), os.listdir(db_dir)
    print("PASS 5: reset_db renames DB files to .bak.<ts> (non-destructive)")

    # DNS check must probe the Switch 2 resolver (spoof_ip), ignore the
    # resolver's "Address: 127.0.0.1:53" line, and reject 127.0.0.1 answers
    # (that would be the console's own loopback, not the router).
    real_run = rpcd.run
    try:
        def fake_run(cmd, timeout=5):
            if cmd[:1] == ["uci"]:
                if cmd[-1] == "switch2-block.global.enabled":
                    return "1"
                return "192.168.10.253" if cmd[-1] == "switch2-block.global.spoof_ip" else ""
            if cmd[:1] == ["ip"]:
                return ("5: br-lan    inet 192.168.10.51/24 brd 192.168.10.255 scope global br-lan\n"
                        "    inet 192.168.10.253/24 brd 192.168.10.255 scope global secondary br-lan\n")
            if cmd[:1] == ["nslookup"]:
                if cmd[-1] == "192.168.10.253":
                    return ("Server:\t192.168.10.253\nAddress:\t192.168.10.253:53\n\n"
                            "Name:\tporter.local\nAddress: 192.168.10.253\n")
                return ("Server:\t127.0.0.1\nAddress:\t127.0.0.1:53\n\n"
                        "** server can't find porter.local: NXDOMAIN\n")
            return ""
        rpcd.run = fake_run
        d = rpcd.dns_check(rpcd.uci_config.load(rpcd.CONF))
        assert d["ok"] is True and d["answers"] == ["192.168.10.253"], d
        assert d["resolver"] == "192.168.10.253", d

        rpcd.run = lambda cmd, timeout=5: (
            "Server:\t127.0.0.1\nAddress:\t127.0.0.1:53\n\n"
            "Name:\tporter.local\nAddress: 127.0.0.1\n") if cmd[:1] == ["nslookup"] else ""
        d = rpcd.dns_check(rpcd.uci_config.load(rpcd.CONF))
        assert d["ok"] is False and "block_domain" in d["hint"], d

        # dnsmasq can emit a local answer plus an upstream NXDOMAIN note.
        rpcd.run = lambda cmd, timeout=5: (
            "Server:\t192.168.10.253\nAddress:\t192.168.10.253:53\n\n"
            "Name:\tporter.local\nAddress: 192.168.10.253\n\n"
            "** server can't find porter.local: NXDOMAIN\n") if cmd[:1] == ["nslookup"] else ""
        d = rpcd.dns_check(rpcd.uci_config.load(rpcd.CONF))
        assert d["ok"] is True and d["answers"] == ["192.168.10.253"], d
    finally:
        rpcd.run = real_run
    print("PASS 6: dns_check uses Switch 2 resolver and rejects loopback/NXDOMAIN answers")

    # Structured log parsing strips syslog envelope and duplicate timestamp.
    e = rpcd.parse_log_line(
        "Thu Dec 24 23:18:00 2026 daemon.info nx2-zeldanotes-server[7971]: "
        "[23:18:00] ready gRPC(h2c) on 0.0.0.0:6677, HTTP on 0.0.0.0:6678")
    assert e["time"] == "23:18:00" and e["level"] == "info" and e["tag"] == "nx2-zeldanotes-server", e
    assert e["text"].startswith("ready gRPC(h2c)"), e
    e2 = rpcd.parse_log_line("Thu Dec 24 23:19:01 2026 daemon.err nx2-zeldanotes-server[7971]: bind failed")
    assert e2["level"] == "error" and e2["text"] == "bind failed", e2
    print("PASS 7: parse_log_line produces clean structured entries")

    # Config warnings are informational, not hard errors.
    cfg = rpcd.uci_config.load(rpcd.CONF)
    cfg.update({"upload_scheme": "http", "max_msg_mb": 48})
    w = rpcd.config_warnings(cfg)
    assert any("unencrypted" in x for x in w) and any("RAM" in x for x in w), w
    print("PASS 8: config_warnings reports non-fatal sanity hints")

    # Without switch2-block, dns_check explains the built-in auto DNS mapping.
    real_block = rpcd._block_switch2_enabled
    real_local_target = rpcd._local_dns_target
    try:
        rpcd._block_switch2_enabled = lambda: False
        rpcd._local_dns_target = lambda domain="porter.local": ""
        rpcd.run = lambda cmd, timeout=5: ""
        d = rpcd.dns_check(cfg)
        assert d["ok"] is False and d["switch2_block"] is False, d
        assert d["hint"] == rpcd.HINTS["dns_spoof_off"], d
        rpcd._local_dns_target = lambda domain="porter.local": "192.168.10.51"
        d = rpcd.dns_check(cfg)
        assert d["hint"] == rpcd.HINTS["no_block"], d
    finally:
        rpcd.run = real_run
        rpcd._block_switch2_enabled, rpcd._local_dns_target = real_block, real_local_target
    print("PASS 9: dns_check supports standalone mode without switch2-block")

    # One-click switch2-block DNS configuration: inspect, add idempotently,
    # and roll back on failure without deleting any user entries.
    real_run = rpcd.run
    real_rc = rpcd.run_rc
    real_block_conf = rpcd.BLOCK_CONF
    real_block_init = rpcd.BLOCK_INIT
    block_conf = os.path.join(tmp, "switch2-block")
    rpcd.BLOCK_CONF = block_conf
    rpcd.BLOCK_INIT = os.path.join(tmp, "init.d-switch2-block")
    calls.clear()
    fail_add = {"on": False}

    def write_block(enabled="1", spoof="ctest.cdn.nintendo.net",
                    block="nintendo.net", spoof_ip="192.168.10.253"):
        lines = ["config global 'global'", "\toption enabled '%s'" % enabled]
        if spoof_ip:
            lines.append("\toption spoof_ip '%s'" % spoof_ip)
        for d in spoof.split():
            lines.append("\tlist spoof_domain '%s'" % d)
        for d in block.split():
            lines.append("\tlist block_domain '%s'" % d)
        with open(block_conf, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(lines) + "\n")

    def block_fields():
        text = open(block_conf, encoding="utf-8").read()
        def opt(name):
            m = re.search(r"^\s*option\s+%s\s+'([^']*)'" % name, text, re.M)
            return m.group(1) if m else ""
        def lst(name):
            return re.findall(r"^\s*list\s+%s\s+'([^']*)'" % name, text, re.M)
        return opt, lst

    def uci_sim(cmd, timeout=5):
        rc, out = uci_rc_sim(cmd, timeout)
        return "error: " + out if rc else out

    def uci_rc_sim(cmd, timeout=10):
        calls.append(cmd)
        if cmd[0] == rpcd.BLOCK_INIT:
            return 0, ""
        if cmd[:1] != ["uci"]:
            return 0, ""
        if "get" in cmd:
            if not os.path.isfile(block_conf):
                return 1, "entry not found"
            _, _, option = cmd[-1].split(".")
            opt, lst = block_fields()
            return 0, " ".join(lst(option)) if option in ("spoof_domain", "block_domain") else opt(option)
        if "add_list" in cmd:
            if fail_add["on"] or not os.path.isfile(block_conf):
                return 1, "entry not found"
            key, value = cmd[-1].split("=", 1)
            option = key.split(".")[-1]
            with open(block_conf, "a", encoding="utf-8", newline="\n") as f:
                f.write("\tlist %s '%s'\n" % (option, value))
            return 0, ""
        if "commit" in cmd:
            return 0, ""
        return 0, ""

    try:
        rpcd.run = uci_sim
        rpcd.run_rc = uci_rc_sim
        if os.path.exists(block_conf):
            os.remove(block_conf)
        r = rpcd.configure_block_dns({})
        assert r["ok"] is False and r["error"] == rpcd.HINTS["block_not_installed"], r

        write_block(enabled="0")
        r = rpcd.configure_block_dns({})
        assert r["ok"] is False and r["error"] == rpcd.HINTS["block_disabled"], r

        write_block(spoof_ip="")
        r = rpcd.configure_block_dns({})
        assert r["ok"] is False and r["error"] == rpcd.HINTS["block_no_spoof_ip"], r

        write_block(spoof="ctest.cdn.nintendo.net", block="nintendo.net")
        d = rpcd.dns_check(rpcd.uci_config.load(rpcd.CONF))
        assert d["block_state"]["needs_config"] is True, d

        calls.clear()
        r = rpcd.configure_block_dns({})
        assert r["ok"] is True and r["changed"] is True and os.path.isfile(r["backup"]), r
        assert r["state"]["in_spoof_domain"] is True, r
        _, lst = block_fields()
        assert "porter.local" in lst("spoof_domain")
        assert lst("block_domain") == ["nintendo.net"], "user entries must be preserved"
        assert [rpcd.BLOCK_INIT, "reload"] in calls, calls

        r2 = rpcd.configure_block_dns({})
        assert r2["ok"] is True and r2["changed"] is False, r2
        assert r2["error"] == rpcd.hint("block_no_change"), r2

        write_block(spoof="ctest.cdn.nintendo.net", block="nintendo.net")
        before = open(block_conf, encoding="utf-8").read()
        fail_add["on"] = True
        r3 = rpcd.configure_block_dns({})
        fail_add["on"] = False
        assert r3["ok"] is False and r3["error"] == rpcd.HINTS["block_failed"], r3
        assert open(block_conf, encoding="utf-8").read() == before, "rollback failed"
    finally:
        rpcd.run, rpcd.run_rc = real_run, real_rc
        rpcd.BLOCK_CONF, rpcd.BLOCK_INIT = real_block_conf, real_block_init
    print("PASS 10: configure_block_dns is opt-in, idempotent and rolls back on failure")

    real_gate = rpcd.nintendo_block_check.check_block
    try:
        rpcd.nintendo_block_check.check_block = lambda cache=True: {
            "ok": False, "mode": "router-dns", "checked": 46,
            "reachable": [{"domain": "nintendo.net", "ip": "13.107.42.14"}],
            "state": {"enabled": False}}
        try:
            rpcd.validate_updates({"enabled": 1})
        except ValueError as e:
            assert "Nintendo servers are reachable" in str(e) and "nintendo.net" in str(e), str(e)
        else:
            raise AssertionError("enabling must be refused when Nintendo is reachable")
        assert rpcd.validate_updates({"enabled": 0})["enabled"] == 0
        v = rpcd.check_nintendo_block({})
        assert v["ok"] is False and v["hint"] == rpcd.HINTS["nintendo_reachable"], v
    finally:
        rpcd.nintendo_block_check.check_block = real_gate
    print("PASS 11: enabling is refused when Nintendo servers are reachable")

    # Custom NUP endpoint domain + port and SQLite memory cache settings.
    clean = rpcd.validate_updates({"nup_domain": "zn.local", "grpc_port": 7788,
                                   "db_cache_memory": True, "db_flush_min": 5})
    assert clean["nup_domain"] == "zn.local" and clean["db_cache_memory"] == 1
    assert clean["db_flush_min"] == 5, clean
    for good in (0, 1, 1440):
        assert rpcd.validate_updates({"db_flush_min": good})["db_flush_min"] == good
    for bad in ({"nup_domain": "localhost"}, {"nup_domain": "127.0.0.1"},
                {"nup_domain": "192.168.10.1"}, {"nup_domain": "bad domain"},
                {"nup_domain": "a" * 31}, {"db_flush_min": -1}, {"db_flush_min": 1441}):
        try:
            rpcd.validate_updates(bad)
        except ValueError:
            continue
        raise AssertionError("expected rejection for %r" % (bad,))
    assert "zn.local" in rpcd.hint("spoof_domain", {"nup_domain": "zn.local"})
    # Blank NUP domain / ports restore the built-in defaults instead of failing.
    blank = rpcd.validate_updates({"nup_domain": "  ", "grpc_port": "", "http_port": ""})
    assert blank["nup_domain"] == "porter.local" and blank["grpc_port"] == 6677 and blank["http_port"] == 6678, blank
    for bad in ({"grpc_port": "abc"}, {"http_port": "abc"}, {"db_flush_min": ""}):
        try:
            rpcd.validate_updates(bad)
        except ValueError as e:
            assert "must be an integer" in str(e), e
            continue
        raise AssertionError("expected friendly integer error for %r" % (bad,))
    print("PASS 12: custom NUP endpoint domain, 35-byte limit, blank-to-default and DB cache settings")

    # export_db must flush the RAM snapshot before copying the backup.
    flush_calls = []
    real_flush = rpcd._flush_db
    try:
        rpcd._flush_db = lambda cfg: (flush_calls.append(cfg), {"ok": True})[1]
        rpcd.pid = lambda: "123"
        db_dir = os.path.join(tmp, "db")
        with open(os.path.join(db_dir, "zeldanotes.db"), "wb") as f:
            f.write(b"snapshot")
        r = rpcd.action({"op": "export_db"})
        assert r["ok"] and len(flush_calls) == 1, (r, flush_calls)
        assert open(r["path"], "rb").read() == b"snapshot"
        r = rpcd.action({"op": "flush_db"})
        assert r["ok"] and len(flush_calls) == 2, r
    finally:
        rpcd._flush_db = real_flush
        rpcd.pid = lambda: ""
    print("PASS 13: export_db flushes RAM snapshot first; flush_db action available")

    # Read-only write estimate & suggested interval (never mutates config).
    base = {"data_dir": "/etc/nx2-zeldanotes", "db_cache_memory": 1, "db_flush_min": 5}
    est = rpcd.db_write_estimate(base, {"memory_bytes": 176128})
    assert est["db_bytes"] == 176128 and est["flush_min"] == 5
    assert est["daily_bytes"] == int(176128 * 1440 / 5) and est["on_flash"] is True
    assert est["rec_min"] == 5 and est["rec_max"] == 8 and est["in_range"] is True, est
    assert est["rec_daily_min"] == int(176128 * 1440 / 8), est
    assert est["rec_daily_max"] == int(176128 * 1440 / 5), est
    manual = rpcd.db_write_estimate(dict(base, db_flush_min=0), {"memory_bytes": 176128})
    assert manual["daily_bytes"] == 0 and manual["in_range"] is True, manual
    assert manual["rec_daily_min"] == est["rec_daily_min"] and manual["rec_daily_max"] == est["rec_daily_max"], manual
    big = rpcd.db_write_estimate(dict(base, data_dir="/mnt/usb/nx2-zeldanotes"),
                                 {"memory_bytes": 20 * 1024 * 1024})
    assert big["on_flash"] is False and big["rec_min"] == 30 and big["rec_max"] == 48, big
    assert big["rec_daily_min"] == int(20 * 1024 * 1024 * 1440 / 48), big
    assert big["rec_daily_max"] == int(20 * 1024 * 1024 * 1440 / 30), big
    mid = rpcd.db_write_estimate(dict(base, db_flush_min=12), {"memory_bytes": 5 * 1024 * 1024})
    assert mid["rec_min"] == 10 and mid["rec_max"] == 16 and mid["in_range"] is True, mid
    huge = rpcd.db_write_estimate(dict(base, db_flush_min=100), {"memory_bytes": 80 * 1024 * 1024})
    assert huge["rec_min"] == 120 and huge["rec_max"] == 192, huge
    slow = rpcd.db_write_estimate(dict(base, db_flush_min=1440), {"memory_bytes": 176128})
    assert slow["in_range"] is False, slow
    print("PASS 14: read-only DB write estimate and suggested interval")
    print("ALL PASS")


def rpcd_main_reply(cmd):
    import io
    import contextlib
    out = io.StringIO()
    old = sys.argv
    sys.argv = ["nx2-zeldanotes", cmd]
    try:
        with contextlib.redirect_stdout(out):
            rpcd.main()
    finally:
        sys.argv = old
    return out.getvalue().strip()


if __name__ == "__main__":
    main()
