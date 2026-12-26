#!/usr/bin/env python3
"""SQLite in-memory cache + periodic snapshot persistence tests (no router required)."""
import importlib.machinery
import importlib.util
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SERVER = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "bin", "nx2-zeldanotes-server.py")
LIBDIR = os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "lib", "nx2-zeldanotes")
sys.path.insert(0, LIBDIR)

spec = importlib.util.spec_from_loader("zn_server", importlib.machinery.SourceFileLoader("zn_server", SERVER))
zns = importlib.util.module_from_spec(spec)
spec.loader.exec_module(zns)


def reset():
    zns.DB = None
    zns.DB_DIRTY = False
    zns.DB_LAST_FLUSH = 0.0


def main():
    tmp = tempfile.mkdtemp(prefix="zn-db-cache-")
    try:
        data_dir = os.path.join(tmp, "data")
        os.makedirs(data_dir, exist_ok=True)
        zns.DATA_DIR = data_dir
        zns.DB_CACHE_MEMORY = True
        zns.DB_FLUSH_SEC = 30
        reset()

        # 1. Writes stay in RAM: no DB file until flush.
        zns.kv_set("cache-test", {"hello": "world"})
        zns.say("cache-test", "event persisted")
        info = zns.db_info()
        assert info["mode"] == "memory" and info["dirty"] is True, info
        assert not os.path.exists(os.path.join(data_dir, "zeldanotes.db")), "unexpected disk write"
        assert info["memory_bytes"] > 0, info
        print("PASS 1: SQLite writes stay in RAM without touching disk")

        # 2. Flush writes an atomic, WAL-free snapshot.
        assert zns.db_flush() is True
        assert zns.DB_DIRTY is False
        disk = os.path.join(data_dir, "zeldanotes.db")
        assert os.path.isfile(disk) and os.path.getsize(disk) > 0
        assert not os.path.exists(disk + "-wal") and not os.path.exists(disk + "-shm")
        assert not os.path.exists(disk + ".flush.tmp")
        con = sqlite3.connect(disk)
        try:
            assert con.execute("PRAGMA journal_mode").fetchone()[0].lower() == "delete"
            assert con.execute("SELECT COUNT(*) FROM events").fetchone()[0] >= 1
        finally:
            con.close()
        print("PASS 2: db_flush writes an atomic single-file snapshot")

        # 3. Fresh connection recovers the persisted snapshot.
        reset()
        assert zns.kv_get("cache-test") == {"hello": "world"}
        assert zns.DB_DIRTY is False
        assert zns.db_flush() is False, "clean load should not rewrite disk"
        print("PASS 3: restart reloads persisted snapshot without dirty state")

        # 4. Legacy WAL mode still works when DB_CACHE_MEMORY=0.
        legacy_dir = os.path.join(tmp, "legacy")
        os.makedirs(legacy_dir, exist_ok=True)
        zns.DATA_DIR = legacy_dir
        zns.DB_CACHE_MEMORY = False
        reset()
        zns.kv_set("legacy", 42)
        assert zns.kv_get("legacy") == 42
        assert os.path.isfile(os.path.join(legacy_dir, "zeldanotes.db"))
        assert zns.db_flush() is False
        print("PASS 4: DB_CACHE_MEMORY=0 keeps legacy on-disk WAL mode")

        # 5. HTTP /api/flush forces an immediate snapshot.
        zns.DATA_DIR = data_dir
        zns.DB_CACHE_MEMORY = True
        reset()
        zns.kv_set("manual", {"ok": True})
        import http.server
        import threading
        import urllib.request
        web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), zns.Http)
        threading.Thread(target=web.serve_forever, daemon=True).start()
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/api/db" % web.server_address[1], timeout=3) as r:
                d = json.loads(r.read().decode())
                assert d["mode"] == "memory" and d["dirty"] is True, d
            req = urllib.request.Request("http://127.0.0.1:%d/api/flush" % web.server_address[1],
                                         data=b"", method="POST")
            with urllib.request.urlopen(req, timeout=3) as r:
                d = json.loads(r.read().decode())
                assert d["ok"] and d["saved"] is True and d["db"]["dirty"] is False, d
            reset()
            assert zns.kv_get("manual") == {"ok": True}
        finally:
            web.shutdown()
        print("PASS 5: /api/db reports memory mode and POST /api/flush persists immediately")

        # 6. Custom interval: 0 disables automatic flush but keeps manual save.
        assert zns.normalize_flush_sec(0) == 0
        assert zns.normalize_flush_sec(10) == 10
        assert zns.normalize_flush_sec(300) == 300
        assert zns.normalize_flush_sec(86400) == 86400
        assert zns.normalize_flush_sec(5) == 10
        assert zns.normalize_flush_sec(999999) == 86400
        assert zns.normalize_flush_sec("bogus") == 300
        zns.DB_FLUSH_SEC = 0
        zns.kv_set("manual-only", {"on": True})
        assert zns.db_info()["flush_sec"] == 0
        assert zns.db_flush() is True
        reset()
        assert zns.kv_get("manual-only") == {"on": True}
        print("PASS 6: custom flush interval accepts 0 (manual only) and 10-86400 seconds")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print("ALL PASS")


if __name__ == "__main__":
    main()
