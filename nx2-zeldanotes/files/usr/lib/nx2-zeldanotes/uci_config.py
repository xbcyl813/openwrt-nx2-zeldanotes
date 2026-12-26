#!/usr/bin/env python3
"""Minimal UCI reader for /etc/config/nx2-zeldanotes (no libuci dependency).

Follows the UCI-only discipline: /etc/config/nx2-zeldanotes is the single source of
truth.  Only the `service main` section is read.
"""
import os

DEFAULT_CONFIG = "/etc/config/nx2-zeldanotes"
DEFAULTS = {
    "enabled": 0,
    "listen_addr": "0.0.0.0",
    "advertise_host": "",
    "nup_domain": "porter.local",
    "grpc_port": 6677,
    "http_port": 6678,
    "data_dir": "/etc/nx2-zeldanotes",
    "db_cache_memory": 1,
    "db_flush_sec": 300,
    "static_dir": "/usr/share/nx2-zeldanotes/static",
    "max_msg_mb": 8,
    "upload_scheme": "https",
    "dns_spoof": 1,
}


def _unquote(val):
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        return val[1:-1]
    return val


def load(path=DEFAULT_CONFIG):
    cfg = dict(DEFAULTS)
    if not os.path.isfile(path):
        return cfg
    section = None
    with open(path, encoding="utf-8", errors="replace") as f:
        for raw in f:
            line = raw.split("#", 1)[0].split(";", 1)[0].strip()
            if not line:
                continue
            if line.startswith("config "):
                parts = line.split()
                section = parts[2].strip("'\"") if len(parts) >= 3 else ""
                continue
            if section != "main":
                continue
            if line.startswith("option "):
                parts = line.split(None, 2)
                if len(parts) < 3:
                    continue
                key, val = parts[1].strip("'\""), _unquote(parts[2])
                if key in cfg:
                    if isinstance(cfg[key], int):
                        try:
                            cfg[key] = int(val)
                        except ValueError:
                            pass
                    else:
                        cfg[key] = val
    return cfg
