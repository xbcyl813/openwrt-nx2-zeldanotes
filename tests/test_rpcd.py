#!/usr/bin/env python3
"""Unit tests for the LuCI rpcd backend (no router / uci binary required)."""
import importlib.util
from importlib.machinery import SourceFileLoader
import json
import os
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


def main():
    with open(rpcd.CONF, "w", encoding="utf-8", newline="\n") as f:
        f.write(rpcd.render_uci(rpcd.uci_config.load(rpcd.CONF)))

    assert set(json.loads(rpcd_main_reply("list"))) == {"get", "set", "action", "log"}
    print("PASS 1: rpcd list advertises 4 methods")

    clean = rpcd.validate_updates({"grpc_port": 7677, "http_port": 7678, "enabled": True})
    assert clean["enabled"] == 1 and clean["grpc_port"] == 7677, clean
    for bad in ({"unknown_key": 1}, {"grpc_port": 80}, {"grpc_port": 7000, "http_port": 7000},
                {"listen_addr": "999.1.2.3"}, {"data_dir": "/etc/../evil"},
                {"advertise_host": "a b"}, {"upload_scheme": "ftp"}, {"max_msg_mb": 999}):
        try:
            rpcd.validate_updates(bad)
        except ValueError:
            continue
        raise AssertionError("expected rejection for %r" % (bad,))
    print("PASS 2: validate_updates accepts valid and rejects invalid inputs")

    r = rpcd.set_cfg({"values": {"grpc_port": 7677, "advertise_host": "porter.local"}, "apply": 1})
    assert r["ok"] is True, r
    assert os.path.isfile(rpcd.BACKUP), "backup not created"
    assert rpcd.uci_config.load(rpcd.CONF)["grpc_port"] == 7677
    assert rpcd.uci_config.load(rpcd.CONF)["advertise_host"] == "porter.local"
    assert calls and calls[-1] == [rpcd.INIT, "restart"], calls
    print("PASS 3: set_cfg validates, roundtrips, backs up, atomically replaces and restarts")

    # export_db captures WAL + SHM alongside the main DB
    db_dir = os.path.join(tmp, "db")
    os.makedirs(db_dir)
    # rpcd's path validator is POSIX-only (correct on the router); on Windows
    # temporarily allow the drive-letter temp path for this one test write.
    real_validate = rpcd.validate_updates
    if os.name == "nt":
        def validate_nt(updates):
            u = dict(updates)
            p = u.pop("data_dir", None)
            clean = real_validate(u)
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
