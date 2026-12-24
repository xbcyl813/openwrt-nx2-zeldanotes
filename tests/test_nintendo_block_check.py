#!/usr/bin/env python3
"""Unit tests for the pre-enable Nintendo server blocking gate (no router)."""
import importlib.util
from importlib.machinery import SourceFileLoader
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "lib",
                   "nx2-zeldanotes", "nintendo_block_check.py")
spec = importlib.util.spec_from_loader("nintendo_block_check", SourceFileLoader("nintendo_block_check", SRC))
nbc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nbc)


def main():
    # Domain list mirrors luci-app-switch2-block default config (39 + 7).
    assert len(nbc.NINTENDO_DOMAINS) == 46, len(nbc.NINTENDO_DOMAINS)
    assert "nintendo.net" in nbc.NINTENDO_DOMAINS
    assert "ctest.p01.ctest.srv.nintendo.net" in nbc.NINTENDO_DOMAINS
    assert "porter.local" not in nbc.NINTENDO_DOMAINS
    print("PASS 1: built-in Nintendo domain list has 46 entries")

    # Never mistake the resolver's "Address: 127.0.0.1:53" line for an answer.
    sample = ("Server:\t192.168.10.253\nAddress:\t192.168.10.253:53\n\n"
              "Name:\tnintendo.net\nAddress: 127.0.0.1\n\n"
              "** server can't find nintendo.net: NXDOMAIN\n")
    assert nbc.parse_dns_answers(sample, "A") == ["127.0.0.1"], nbc.parse_dns_answers(sample, "A")
    assert nbc.parse_dns_answers("Server:\t127.0.0.1\nAddress:\t127.0.0.1:53\n", "A") == []
    assert nbc.is_public_ip("13.107.42.14") is True
    for local in ("127.0.0.1", "0.0.0.0", "192.168.10.253", "10.0.0.1", "::1", "fc00::1"):
        assert nbc.is_public_ip(local) is False, local
    print("PASS 2: DNS answer parsing and public-IP classification")

    real_uci_list = nbc._uci_list
    try:
        nbc._uci_list = lambda p, s, o: (
            ["custom.nintendo.test", "porter.local"] if o == "spoof_domain" else ["nintendo.net"])
        ds = nbc.domains()
        assert "custom.nintendo.test" in ds and "porter.local" not in ds
        assert len(ds) == 47, len(ds)
    finally:
        nbc._uci_list = real_uci_list
    print("PASS 3: UCI domain list merged with built-ins, porter.local excluded")

    # Simulated switch2-block full redirection verification (test_redirect.sh).
    real_uci_get, real_run = nbc._uci_get, nbc.run
    real_tcp = nbc.tcp_open
    try:
        nbc._uci_get = lambda p, s, o: {
            "switch2-block.global.enabled": "1",
            "switch2-block.global.spoof_ip": "192.168.10.253",
            "switch2-block.global.work_mode": "dns_redirect",
            "network.lan.ipaddr": "192.168.10.51",
        }.get("%s.%s.%s" % (p, s, o), "")
        nbc._uci_list = lambda p, s, o: (
            ["ctest.p01.ctest.srv.nintendo.net"] if o == "spoof_domain" else ["nintendo.net"])

        def fake_run(cmd, timeout=4):
            if cmd[:3] == ["nft", "list", "ruleset"]:
                return 0, "table inet fw4 { chain forward { comment \"Block_Switch2_All_Forward\" } }"
            if cmd[:1] == ["nslookup"]:
                domain, resolver = cmd[-2], cmd[-1]
                if "-type=AAAA" in cmd:
                    return 0, "Server:\t%s\nAddress:\t%s:53\n** server can't find: NXDOMAIN" % (resolver, resolver)
                expected = "192.168.10.253" if domain.startswith("ctest") else "127.0.0.1"
                return 0, "Server:\t%s\nAddress:\t%s:53\n\nName:\t%s\nAddress: %s" % (
                    resolver, resolver, domain, expected)
            return 0, ""
        nbc.run = fake_run
        state = nbc.switch2_block_status()
        assert state["ok"] is True and state["passed"] == 2 and state["total"] == 2, state
        verdict = nbc.check_block(cache=False)
        assert verdict["ok"] is True and verdict["mode"] == "switch2-block", verdict

        # One mismatched redirect must fail the switch2-block verification.
        def bad_run(cmd, timeout=4):
            if cmd[:1] == ["nslookup"] and cmd[-2] == "nintendo.net" and "-type=AAAA" not in cmd:
                return 0, "Server:\t192.168.10.253\nAddress:\t192.168.10.253:53\n\nName:\tnintendo.net\nAddress: 13.107.42.14"
            return fake_run(cmd, timeout)
        nbc.run = bad_run
        assert nbc.switch2_block_status()["ok"] is False
    finally:
        nbc._uci_get, nbc.run, nbc.tcp_open = real_uci_get, real_run, real_tcp
        nbc._uci_list = real_uci_list
    print("PASS 4: switch2-block redirection verification passes/fails as expected")

    # Without switch2-block: router DNS fully blocked vs reachable Nintendo.
    real_uci_get, real_run, real_tcp = nbc._uci_get, nbc.run, nbc.tcp_open
    real_domains = nbc.domains
    try:
        nbc._uci_get = lambda p, s, o: "192.168.10.51" if (p, s, o) == ("network", "lan", "ipaddr") else ""
        nbc._uci_list = lambda p, s, o: []
        nbc.domains = lambda: ["nintendo.net", "accounts.nintendo.com"]

        def blocked_run(cmd, timeout=4):
            return 0, "Server:\t127.0.0.1\nAddress:\t127.0.0.1:53\n\nName:\tnintendo.net\nAddress: 127.0.0.1"
        nbc.run = blocked_run
        assert nbc.check_block(cache=False)["ok"] is True

        def open_run(cmd, timeout=4):
            return 0, "Server:\t127.0.0.1\nAddress:\t127.0.0.1:53\n\nName:\tnintendo.net\nAddress: 13.107.42.14"
        nbc.run = open_run
        nbc.tcp_open = lambda ip, port, timeout=1.2: port == 443
        verdict = nbc.check_block(cache=False)
        assert verdict["ok"] is False and verdict["reachable"], verdict
        assert verdict["reachable"][0]["domain"] == "nintendo.net", verdict
    finally:
        nbc._uci_get, nbc.run, nbc.tcp_open = real_uci_get, real_run, real_tcp
        nbc._uci_list, nbc.domains = real_uci_list, real_domains
    print("PASS 5: standalone router DNS gate blocks enabling when Nintendo is reachable")
    print("ALL PASS")


if __name__ == "__main__":
    main()
