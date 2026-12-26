#!/usr/bin/env python3
"""UCI config smoke test for the shipped OpenWrt server (no router required).

Starts nx2-zeldanotes-server.py --config <temp UCI>, verifies /api/full,
IssueUploadUri (advertise_host + upload_scheme + port), and CLI override.
"""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SERVER = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "bin", "nx2-zeldanotes-server.py")
LIBDIR = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "lib", "nx2-zeldanotes")
STATIC = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "share", "nx2-zeldanotes", "static")
sys.path.insert(0, HERE)
import test_h2c_compat as h2c


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_http(port, timeout=8):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/api/full" % port, timeout=1) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            time.sleep(0.1)
    raise RuntimeError("server did not become ready on :%d" % port)


def main():
    grpc_port, http_port = free_port(), free_port()
    tmp = tempfile.mkdtemp(prefix="zn-uci-smoke-")
    data_dir = os.path.join(tmp, "data")
    uci = os.path.join(tmp, "nx2-zeldanotes")
    with open(uci, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join([
            "config service 'main'",
            "\toption enabled '1'",
            "\toption listen_addr '127.0.0.1'",
            "\toption advertise_host 'porter.local'",
            "\toption grpc_port '%d'" % grpc_port,
            "\toption http_port '%d'" % http_port,
            "\toption data_dir '%s'" % data_dir,
            "\toption static_dir '%s'" % STATIC,
            "\toption max_msg_mb '4'",
            "\toption upload_scheme 'http'",
            "",
        ]))
    env = dict(os.environ)
    env["PYTHONPATH"] = LIBDIR + os.pathsep + env.get("PYTHONPATH", "")
    cmd = [sys.executable, SERVER, "--config", uci]
    proc = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        snap = wait_http(http_port)
        assert "now" in snap, snap
        print("PASS 1: UCI --config started server, /api/full has 'now'")
        assert os.path.isdir(data_dir), "data_dir from UCI not created"
        resp, status, msg = h2c.call("127.0.0.1", grpc_port,
                                     "/nn.npln.ugcstore.v1.Ugcstore/IssueUploadUri",
                                     h2c.field_bytes(1, "tenants/t/documents/d/upload"))
        assert status == "0", (status, msg)
        assert b"http://porter.local:%d/upload/" % http_port in resp, resp
        print("PASS 2: UCI advertise_host/upload_scheme/http_port reflected in IssueUploadUri")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    # CLI flag overrides UCI value
    grpc_port2, http_port2 = free_port(), free_port()
    uci2 = os.path.join(tmp, "nx2-zeldanotes-2")
    with open(uci, encoding="utf-8") as f:
        txt = f.read()
    with open(uci2, "w", encoding="utf-8", newline="\n") as f:
        f.write(txt.replace("option grpc_port '%d'" % grpc_port, "option grpc_port '%d'" % grpc_port2)
                    .replace("option http_port '%d'" % http_port, "option http_port '%d'" % http_port2))
    cmd2 = [sys.executable, SERVER, "--config", uci2, "--upload-scheme", "https"]
    proc2 = subprocess.Popen(cmd2, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        wait_http(http_port2)
        resp, status, msg = h2c.call("127.0.0.1", grpc_port2,
                                     "/nn.npln.ugcstore.v1.Ugcstore/IssueUploadUri",
                                     h2c.field_bytes(1, "tenants/t/documents/d/upload"))
        assert status == "0", (status, msg)
        assert b"https://porter.local:%d/upload/" % http_port2 in resp, resp
        print("PASS 3: CLI --upload-scheme overrides UCI upload_scheme")
    finally:
        proc2.terminate()
        try:
            proc2.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc2.kill()

    # Custom NUP endpoint domain + port, and SQLite memory cache over UCI.
    grpc_port3, http_port3 = free_port(), free_port()
    data_dir3 = os.path.join(tmp, "data3")
    uci3 = os.path.join(tmp, "nx2-zeldanotes-3")
    with open(uci3, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join([
            "config service 'main'",
            "\toption enabled '1'",
            "\toption listen_addr '127.0.0.1'",
            "\toption advertise_host '192.168.10.1'",
            "\toption nup_domain 'zn.local'",
            "\toption grpc_port '%d'" % grpc_port3,
            "\toption http_port '%d'" % http_port3,
            "\toption data_dir '%s'" % data_dir3,
            "\toption static_dir '%s'" % STATIC,
            "\toption db_cache_memory '1'",
            "\toption db_flush_sec '30'",
            "\toption upload_scheme 'http'",
            "",
        ]))
    proc3 = subprocess.Popen([sys.executable, SERVER, "--config", uci3],
                             env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        wait_http(http_port3)
        with urllib.request.urlopen("http://127.0.0.1:%d/api/db" % http_port3, timeout=3) as r:
            db = json.loads(r.read().decode("utf-8"))
        assert db["mode"] == "memory" and db["flush_sec"] == 30, db
        req = urllib.request.Request("http://127.0.0.1:%d/api/flush" % http_port3,
                                     data=b"", method="POST")
        with urllib.request.urlopen(req, timeout=3) as r:
            assert json.loads(r.read().decode("utf-8"))["ok"] is True
        assert os.path.isfile(os.path.join(data_dir3, "zeldanotes.db"))
        print("PASS 4: UCI nup_domain/grpc_port and SQLite memory cache + flush")
    finally:
        proc3.terminate()
        try:
            out = proc3.communicate(timeout=5)[0]
        except subprocess.TimeoutExpired:
            proc3.kill()
            out = proc3.communicate(timeout=5)[0]
        assert "NUP endpoint zn.local:%d" % grpc_port3 in out.decode("utf-8", "replace"), out
    print("ALL PASS")


if __name__ == "__main__":
    main()
