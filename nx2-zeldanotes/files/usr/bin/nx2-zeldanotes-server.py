#!/usr/bin/env python3
"""Local, unencrypted Zelda Notes ("Porter") server for Ocarina of Time 1.1.1.

Started from igoticecream's public zelda_notes_demo.py (Longshot PR #2543), extended to
parse and keep everything the native Zelda Notes conversation sends, and to serve a
phone page.

Ports (all plain HTTP):
  6677  gRPC over HTTP/2 (h2c): nn.npln auth / appconfig / messaging / ugcstore / leaderboard
  6678  HTTP:
          POST /prepo                    play report (X-Event-Id header, msgpack body)
          PUT  /upload/<id>              file upload (JCED/JPEG/whatever); 308 until complete
          GET  /                         phone page (static/index.html)
          GET  /api/full                 everything as JSON (the page polls this)
          GET  /api/state                small JSON state
          GET  /api/uploads/<id>         upload bytes (images render inline)
          GET  /api/docfile/<path>       a document's attached file

Data kept under --data-dir (default ./data): docs.json, scores.json, reports.json,
uploads.json, flags.json, events.jsonl, reports/, uploads/.

  pip install grpcio msgpack
  python zelda_notes_server.py --host 0.0.0.0 --advertise-host 192.168.0.105
"""
import argparse
import base64
import http.server
import json
import os
import queue
import signal
import socket
import sqlite3
import struct
import sys
import threading
import time
import traceback
import uuid
from collections import deque
from concurrent import futures
from urllib.parse import unquote, urlparse, parse_qs, quote

# On OpenWrt there is no grpcio in the official feed; fall back to the bundled
# stdlib-only h2c implementation.  On a PC with grpcio installed, use grpcio.
LIBDIR = "/usr/lib/nx2-zeldanotes"
if os.path.isdir(LIBDIR) and LIBDIR not in sys.path:
    sys.path.insert(0, LIBDIR)
try:
    import grpc
except ImportError:
    import grpc_compat as grpc

try:
    import msgpack
except Exception:            # (msgpack is only used to decode /prepo bodies)
    msgpack = None

TENANT = "t-12f3952d-lp1"
USER = "0000000000000001"
SENDER = "tenants/%s/users/%s/profiles/concierge" % (TENANT, USER)   # (the phone app's side)
GAME_ID = 2
REPORT = {"host": "192.168.0.105", "port": 6678, "scheme": "https"}
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

LOCK = threading.RLock()
EVENTS = deque(maxlen=600)
STATE = {"started": time.time(), "map": None, "trail": [], "flags": None,
         "logins": 0, "reports": 0, "docs": 0, "uploads": 0, "scores": 0, "stages": {},
         "play_seconds": 0.0, "sessions": 0, "last_session": None}
REPORTS = []
SCORES = []
UPLOADS_META = []
FLAG_HISTORY = []
PHOTOS = []


def jval(v):
    """JSON-safe copy (bytes become short hex / size strings)."""
    if isinstance(v, (str, int, float, bool)) or v is None:
        return v
    if isinstance(v, (bytes, bytearray)):
        return v.hex() if len(v) <= 48 else "<%d bytes>" % len(v)
    if isinstance(v, dict):
        return {str(k): jval(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [jval(x) for x in v]
    return str(v)


# ---------------------------------------------------------------- SQLite persistence
# Persistent state lives in data/zeldanotes.db.  With DB_CACHE_MEMORY=1 (default)
# the active database is :memory: (journal_mode=MEMORY, synchronous=OFF): every
# game event stays in RAM and a consistent snapshot is written atomically to
# data/zeldanotes.db every DB_FLUSH_MIN minutes (0 = manual only), on clean
# shutdown, or on demand via POST /api/flush.  At most DB_FLUSH_MIN minutes of
# data can be lost on a sudden power cut; uploaded photos / reports are still
# written directly to disk.  With DB_CACHE_MEMORY=0 the legacy on-disk WAL mode
# is used instead.
# Small JSON documents keep their old names as keys in `kv`; events / trail /
# stages / flag bit snapshots and bit-level flag changes have their own tables.
# Old *.json / events.jsonl files are imported once by db_bootstrap().
DB = None
DB_CACHE_MEMORY = True
DB_FLUSH_MIN = 5
DB_DIRTY = False
DB_LAST_FLUSH = 0.0
DB_SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, kind TEXT NOT NULL, text TEXT);
CREATE TABLE IF NOT EXISTS trail (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, x REAL, y REAL, z REAL, stage TEXT, zone TEXT, child INTEGER, indoor INTEGER);
CREATE TABLE IF NOT EXISTS stages (stage TEXT PRIMARY KEY, first REAL NOT NULL, last REAL NOT NULL, n INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS flags_snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS flag_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, group_name TEXT NOT NULL, bit INTEGER NOT NULL, direction INTEGER NOT NULL, stage TEXT, zone TEXT, is_child INTEGER, px REAL, py REAL, pz REAL, UNIQUE(ts, group_name, bit, direction));
CREATE TABLE IF NOT EXISTS collectible_map (group_name TEXT NOT NULL, bit INTEGER NOT NULL, item_id TEXT NOT NULL, place_id TEXT, source TEXT, confidence REAL, updated_at REAL, PRIMARY KEY(group_name, bit));
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_trail_ts ON trail(ts);
CREATE INDEX IF NOT EXISTS idx_flag_changes_ts ON flag_changes(ts);
"""


def disk_db_path():
    return os.path.join(DATA_DIR, "zeldanotes.db")


def normalize_flush_min(value):
    """Normalize the periodic snapshot interval: 0 = manual only, else 1..1440 min."""
    try:
        minutes = int(value)
    except (TypeError, ValueError):
        return 5
    if minutes == 0:
        return 0
    return max(1, min(1440, minutes))


def db():
    global DB, DB_DIRTY, DB_LAST_FLUSH
    with LOCK:
        if DB is None:
            os.makedirs(DATA_DIR, exist_ok=True)
            disk = disk_db_path()
            if DB_CACHE_MEMORY:
                DB = sqlite3.connect(":memory:", check_same_thread=False, timeout=15)
                DB.row_factory = sqlite3.Row
                DB.execute("PRAGMA journal_mode=MEMORY")
                DB.execute("PRAGMA synchronous=OFF")
                if os.path.isfile(disk):
                    try:
                        src = sqlite3.connect("file:%s?mode=ro" % quote(disk), uri=True)
                        try:
                            src.backup(DB)
                        finally:
                            src.close()
                    except Exception as exc:
                        print("WARNING: could not load persisted database %s: %s" % (disk, exc), flush=True)
                DB.executescript(DB_SCHEMA)
                DB.commit()
            else:
                DB = sqlite3.connect(disk, check_same_thread=False, timeout=15)
                DB.row_factory = sqlite3.Row
                DB.execute("PRAGMA journal_mode=WAL")
                DB.execute("PRAGMA synchronous=NORMAL")
                DB.executescript(DB_SCHEMA)
                DB.commit()
            DB_DIRTY = False
            DB_LAST_FLUSH = time.time()
        return DB


def db_commit(c=None):
    """Commit a write transaction and mark the RAM snapshot dirty."""
    global DB_DIRTY
    with LOCK:
        (c or DB).commit()
        if DB_CACHE_MEMORY:
            DB_DIRTY = True


def db_flush(force=False):
    """Atomically persist the in-memory SQLite database to data/zeldanotes.db."""
    global DB_DIRTY, DB_LAST_FLUSH
    if not DB_CACHE_MEMORY:
        return False
    with LOCK:
        if DB is None or (not DB_DIRTY and not force):
            return False
        os.makedirs(DATA_DIR, exist_ok=True)
        final = disk_db_path()
        tmp = final + ".flush.tmp"
        if os.path.exists(tmp):
            os.remove(tmp)
        dst = sqlite3.connect(tmp)
        try:
            dst.execute("PRAGMA journal_mode=DELETE")
            dst.execute("PRAGMA synchronous=FULL")
            DB.backup(dst)
            dst.commit()
        finally:
            dst.close()
        # Legacy WAL/SHM sidecars must not shadow the freshly replaced snapshot.
        for suffix in ("-wal", "-shm"):
            p = final + suffix
            if os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass
        os.replace(tmp, final)
        DB_DIRTY = False
        DB_LAST_FLUSH = time.time()
        return True


def db_info():
    with LOCK:
        c = db()
        counts = {}
        for t in ("kv", "events", "trail", "stages", "flags_snapshots", "flag_changes", "collectible_map"):
            counts[t] = c.execute("SELECT COUNT(*) FROM " + t).fetchone()[0]
        info = {"path": disk_db_path(), "counts": counts,
                "mode": "memory" if DB_CACHE_MEMORY else "disk_wal",
                "dirty": DB_DIRTY, "flush_min": DB_FLUSH_MIN, "last_flush": DB_LAST_FLUSH}
        try:
            info["size_bytes"] = os.path.getsize(info["path"])
        except OSError:
            info["size_bytes"] = 0
        try:
            info["memory_bytes"] = c.execute("PRAGMA page_count").fetchone()[0] * \
                c.execute("PRAGMA page_size").fetchone()[0]
        except Exception:
            info["memory_bytes"] = 0
        return info


def kv_set(key, obj):
    with LOCK:
        c = db()
        c.execute("INSERT INTO kv(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
                  (key, json.dumps(obj, ensure_ascii=False, default=str), time.time()))
        db_commit(c)


def kv_get(key, default=None):
    with LOCK:
        r = db().execute("SELECT value FROM kv WHERE key=?", (key,)).fetchone()
    if r is None:
        return default
    try:
        return json.loads(r[0])
    except Exception:
        return default


def _save_json(name, obj):
    try:
        kv_set(name, obj)
    except Exception:
        pass


def _load_json(name, default):
    try:
        return kv_get(name, default)
    except Exception:
        return default


def db_bootstrap():
    """Import legacy JSON / events.jsonl once into the new SQLite database."""
    c = db()
    have = {r[0] for r in c.execute("SELECT key FROM kv").fetchall()}
    for fn in ("docs.json", "scores.json", "reports.json", "uploads.json", "flags.json",
               "flags_history.json", "photos.json", "playstats.json"):
        if fn in have:
            continue
        fp = os.path.join(DATA_DIR, fn)
        if os.path.exists(fp):
            try:
                with open(fp, encoding="utf-8") as f:
                    kv_set(fn, json.load(f))
            except Exception:
                pass
    try:
        if c.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0:
            ep = os.path.join(DATA_DIR, "events.jsonl")
            if os.path.exists(ep):
                rows = []
                with open(ep, encoding="utf-8", errors="ignore") as f:
                    for line in f:
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            e = json.loads(line)
                            rows.append((float(e.get("ts", 0)), str(e.get("kind", "")), str(e.get("text", ""))))
                        except Exception:
                            pass
                if rows:
                    c.executemany("INSERT INTO events(ts,kind,text) VALUES(?,?,?)", rows)
                    db_commit(c)
    except Exception:
        pass


def say(kind, text=""):
    rec = {"ts": time.time(), "kind": kind, "text": str(text)[:2000]}
    with LOCK:
        EVENTS.append(rec)
    print("[%s] %-16s %s" % (time.strftime("%H:%M:%S"), kind, str(text)[:2000]), flush=True)
    try:
        with LOCK:
            c = db()
            c.execute("INSERT INTO events(ts,kind,text) VALUES(?,?,?)", (rec["ts"], rec["kind"], rec["text"]))
            db_commit(c)
    except Exception:
        pass


# ---------------------------------------------------------------- protobuf (lite, hand-rolled: the game has no descriptors)
def varint(v):
    v &= (1 << 64) - 1
    out = bytearray()
    while True:
        b, v = v & 0x7F, v >> 7
        out.append(b | 0x80 if v else b)
        if not v:
            return bytes(out)


def f_int(field, v):
    return varint(field << 3) + varint(v)


def f_bytes(field, data):
    data = data.encode() if isinstance(data, str) else data
    return varint(field << 3 | 2) + varint(len(data)) + data


def read_varint(b, i):
    v = shift = 0
    while True:
        c = b[i]
        i += 1
        v |= (c & 0x7F) << shift
        shift += 7
        if not c & 0x80:
            return v, i


def fields(b):
    out, i = [], 0
    while i < len(b):
        key, i = read_varint(b, i)
        f, wt = key >> 3, key & 7
        if wt == 0:
            v, i = read_varint(b, i)
        elif wt == 1:
            v, i = b[i:i + 8], i + 8
        elif wt == 5:
            v, i = b[i:i + 4], i + 4
        elif wt == 2:
            n, i = read_varint(b, i)
            v, i = b[i:i + n], i + n
        else:
            raise ValueError("wire type %d" % wt)
        out.append((f, wt, v))
    return out


def get(b, field, default=b""):
    for f, wt, v in fields(b):
        if f == field:
            return v
    return default


def get_all(b, field):
    return [v for f, wt, v in fields(b) if f == field]


def text(b, field):
    v = get(b, field)
    return v.decode("utf-8", "replace") if isinstance(v, bytes) else ""


def timestamp(t=None):
    t = time.time() if t is None else t
    return f_int(1, int(t)) + f_int(2, int(t % 1 * 1e9))


def value(v):
    """NPLN's Value tagged union: 1 int32, 2 bool, 3 int64, 4 float, 5 double, 6 Timestamp,
    7 string, 8 bytes, 9 ListValue, 10 MapValue."""
    if isinstance(v, bool):
        return f_int(2, int(v))
    if isinstance(v, int):
        return f_int(3, v)
    if isinstance(v, float):
        return varint(5 << 3 | 1) + struct.pack("<d", v)
    if isinstance(v, str):
        return f_bytes(7, v)
    if isinstance(v, list):
        return f_bytes(9, b"".join(f_bytes(1, value(x)) for x in v))
    if isinstance(v, dict):
        return f_bytes(10, map_value(v))
    raise TypeError(type(v))


def map_value(d):
    return b"".join(f_bytes(1, f_bytes(1, k) + f_bytes(2, value(v))) for k, v in d.items())


def read_value(b):
    for f, wt, v in fields(b):
        if f in (1, 3):
            return v - (1 << 64) if v >= 1 << 63 else v
        if f == 2:
            return bool(v)
        if f == 4:
            return round(struct.unpack("<f", v)[0], 3)
        if f == 5:
            return round(struct.unpack("<d", v)[0], 3)
        if f == 6:
            return {"seconds": get(v, 1, 0)}
        if f == 7:
            return v.decode("utf-8", "replace")
        if f == 8:
            return bytes(v)
        if f == 9:
            return [read_value(x) for x in get_all(v, 1)]
        if f == 10:
            return read_map(v)
    return None


def read_map(b):
    return {text(e, 1): read_value(get(e, 2)) for e in get_all(b, 1)}


class Status(Exception):
    def __init__(self, code, detail):
        super().__init__(detail)
        self.code, self.detail = code, detail


# ---------------------------------------------------------------- nn.npln.auth.v1.Auth
def user_name(req):
    t = text(req, 1)
    return "tenants/%s/users/%s" % (t.split("/")[1] if t.startswith("tenants/") else TENANT, USER)


def token(req):
    return (f_bytes(1, user_name(req)) + f_bytes(2, "local-access-token") + f_bytes(3, "local-refresh-token") +
            f_bytes(4, f_int(1, 24 * 3600)))


def issue_prearranged_user_token(req):
    with LOCK:
        STATE["logins"] += 1
    say("login", "the game logged in as %s" % user_name(req))
    return f_bytes(1, f_bytes(1, user_name(req))) + f_bytes(2, token(req))


# ---------------------------------------------------------------- nn.npln.appconfig.v1.Appconfig
APP_CONFIGS = {
    "virtualAmiiboNumberingIdList": {"List": [4, 14, 22, 23, 27, 591, 843, 844, 845, 846, 847, 848, 850, 851, 852, 853,
                                              854, 856, 857, 858, 859, 860, 892, 921, 1044, 1048, 1049, 1050, 1277, 1279]},
    "sendMessageIntervalInfo2": {"value": 1000},
}


APP_CONFIG_SEEN = set()


def find_application_config(req):
    name = text(req, 2).rsplit("/", 1)[-1]
    if name not in APP_CONFIG_SEEN:
        APP_CONFIG_SEEN.add(name)
        say("appconfig", "requested %s%s" % (name, "  (UNKNOWN - answered empty)" if name not in APP_CONFIGS else ""))
    v = map_value(APP_CONFIGS.get(name, {}))
    return f_bytes(1, f_bytes(1, "tenants/%s/applicationConfigs/%s" % (TENANT, name)) + f_bytes(3, v)) + f_bytes(3, v)


# ---------------------------------------------------------------- nn.npln.messaging.v1.Messaging
pushes = queue.Queue()
streams = {"newest": 0}
map_sync = {"last_info": 0.0, "last_start": 0.0, "session": None, "last_say": 0.0, "last_stage": None,
            "recv_active": 0, "last_recv": 0.0}


def message_item(kind, values):
    content = f_bytes(1, kind) + f_bytes(3, map_value(dict(values, game_id=GAME_ID))) + f_bytes(4, kind)
    msg = (f_bytes(1, content) + f_bytes(2, "%s/messages/%s" % (SENDER, uuid.uuid4().hex)) + f_bytes(3, SENDER) +
           f_bytes(4, timestamp()))
    return f_bytes(1, msg)


def receipt_item(key, recipient):
    r = (f_bytes(1, f_bytes(1, key)) + f_bytes(2, recipient) +
         f_bytes(3, "%s/receipts/%s" % (recipient, uuid.uuid4().hex)) + f_bytes(4, timestamp()))
    return f_bytes(2, r)


def _trail_add(values):
    pos = values.get("player_pos") or [0, 0, 0]
    try:
        x, y, z = [float(a) for a in pos]
    except Exception:
        x = y = z = 0.0
    rec = {"t": time.time(), "x": round(x, 2), "y": round(y, 2), "z": round(z, 2),
           "stage": values.get("stage_id") or "", "zone": values.get("zone_id") or "",
           "child": bool(values.get("is_child")), "indoor": bool(values.get("is_indoor"))}
    STATE["trail"].append(rec)
    if len(STATE["trail"]) > 600:
        del STATE["trail"][:len(STATE["trail"]) - 600]
    try:
        with LOCK:
            c = db()
            c.execute("INSERT INTO trail(ts,x,y,z,stage,zone,child,indoor) VALUES(?,?,?,?,?,?,?,?)",
                      (rec["t"], rec["x"], rec["y"], rec["z"], rec["stage"], rec["zone"], 1 if rec["child"] else 0, 1 if rec["indoor"] else 0))
            c.execute("DELETE FROM trail WHERE id IN (SELECT id FROM trail ORDER BY id DESC LIMIT -1 OFFSET 20000)")
            db_commit(c)
    except Exception:
        pass


def send_message(req):
    content = get(req, 3)
    key, kind, values = text(content, 1), text(content, 4), read_map(get(content, 3))
    recipient = text(req, 2).replace("tenants/current/", "tenants/%s/" % TENANT, 1)
    if key and recipient:
        pushes.put(receipt_item(key, recipient))
    now = time.time()
    if kind == "map_sync_player_info":
        prev_info = map_sync.get("prev_info", 0.0)
        map_sync["last_info"] = now
        map_sync["prev_info"] = now
        with LOCK:
            STATE["map"] = jval(values)
            _trail_add(values)
            sid = values.get("game_session_id")
            if sid and sid != STATE.get("last_session"):
                STATE["last_session"] = sid
                STATE["sessions"] = STATE.get("sessions", 0) + 1
            if prev_info and 0 < now - prev_info < 30:
                STATE["play_seconds"] = STATE.get("play_seconds", 0.0) + (now - prev_info)
            if int(now) % 20 == 0:
                _save_json("playstats.json", {"play_seconds": STATE["play_seconds"], "sessions": STATE["sessions"]})
            st = values.get("stage_id") or ""
            if st and st != "LoadSaveData":
                rec = STATE["stages"].setdefault(st, {"first": now, "last": now, "n": 0})
                rec["last"], rec["n"] = now, rec["n"] + 1
                try:
                    c = db()
                    c.execute("INSERT INTO stages(stage,first,last,n) VALUES(?,?,?,?) ON CONFLICT(stage) DO UPDATE SET last=excluded.last, n=excluded.n",
                              (st, rec["first"], rec["last"], rec["n"]))
                    db_commit(c)
                except Exception:
                    pass
        # log only on stage change or every 15 s (1/s messages would drown the event log)
        stage = values.get("stage_id")
        if stage != map_sync["last_stage"] or now - map_sync["last_say"] > 15:
            map_sync["last_stage"] = stage
            map_sync["last_say"] = now
            say("map sync", "stage %s zone %s, position %s%s" %
                (stage, values.get("zone_id"), values.get("player_pos"),
                 ", child" if values.get("is_child") else ""))
    elif kind == "map_sync_start_ack":
        say("map sync", "started (game session %s)" % values.get("game_session_id"))
    elif kind == "update_save_data_flags":
        f = _flags_from_values(values)
        with LOCK:
            prev = STATE.get("flags") if isinstance(STATE.get("flags"), dict) else {}
            prev_set = {k: v.get("set") for k, v in prev.items() if isinstance(v, dict) and "set" in v}
            cur_set = {k: v["set"] for k, v in f.items() if isinstance(v, dict) and "set" in v}
            deltas = {k: cur_set[k] - prev_set[k] for k in cur_set if k in prev_set and cur_set[k] != prev_set[k]}
            if prev_set and deltas:
                FLAG_HISTORY.append({"ts": now, "deltas": deltas})
            elif not prev_set:
                FLAG_HISTORY.append({"ts": now, "counts": cur_set})
            STATE["flags"] = f
            _save_json("flags.json", f)
            _save_json("flags_history.json", FLAG_HISTORY[-500:])
            try:
                c = db()
                c.execute("INSERT INTO flags_snapshots(ts,json) VALUES(?,?)",
                          (now, json.dumps({"flags": f, "counts": cur_set}, ensure_ascii=False, default=str)))
                ch = _flag_bit_changes(prev, f)
                if ch:
                    m = STATE.get("map") or {}
                    pp = m.get("player_pos") or []
                    try:
                        px, py, pz = [float(x) for x in pp[:3]]
                    except Exception:
                        px = py = pz = None
                    c.executemany("INSERT OR IGNORE INTO flag_changes(ts,group_name,bit,direction,stage,zone,is_child,px,py,pz) VALUES(?,?,?,?,?,?,?,?,?,?)",
                                  [(now, g, b, d, m.get("stage_id") or "", m.get("zone_id") or "",
                                    1 if m.get("is_child") else 0, px, py, pz) for g, b, d in ch])
                db_commit(c)
            except Exception:
                pass
        say("save flags", "%d groups, set=%s" % (len(f), cur_set))
    else:
        say("game message", "%s %s" % (kind, jval(values)))
    return b""


def _flags_from_values(values):
    out = {}
    for k, v in values.items():
        if isinstance(v, (bytes, bytearray)):
            b = bytes(v)
            out[k] = {"nbytes": len(b), "hex": b.hex(), "set": sum(bin(x).count("1") for x in b), "bits": len(b) * 8}
        elif isinstance(v, dict) and "seconds" in v and len(v) == 1:
            out[k] = {"seconds": v["seconds"]}
        else:
            out[k] = jval(v)
    return out


def _flag_set_bits_of(v):
    if not isinstance(v, dict) or "hex" not in v:
        return set()
    try:
        b = bytes.fromhex(v["hex"])
    except Exception:
        return set()
    return {i for i in range(len(b) * 8) if (b[i // 8] >> (i % 8)) & 1}


def _flag_bit_changes(prev, cur):
    """[(group, bit, +1/-1)] for groups present in both snapshots."""
    out = []
    if not isinstance(prev, dict) or not isinstance(cur, dict):
        return out
    for g, v in cur.items():
        if not isinstance(v, dict) or "hex" not in v:
            continue
        pv = prev.get(g)
        if not isinstance(pv, dict) or "hex" not in pv:
            continue
        a, b = _flag_set_bits_of(pv), _flag_set_bits_of(v)
        # Loading a save briefly sends an all-zero snapshot and then the real one;
        # never treat those as acquisitions (only compare when both sides have data).
        if not a or not b:
            continue
        for bit in sorted(b - a):
            out.append((g, bit, 1))
        for bit in sorted(a - b):
            out.append((g, bit, -1))
    return out


def _flag_bits_now(flags):
    out = {}
    if isinstance(flags, dict):
        for g, v in flags.items():
            if isinstance(v, dict) and "hex" in v:
                out[g] = sorted(_flag_set_bits_of(v))
    return out


def _flag_changes_recent(limit=1000):
    try:
        rows = db().execute("SELECT ts,group_name,bit,direction,stage,zone,is_child,px,py,pz FROM flag_changes ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows[::-1]]
    except Exception:
        return []


def _collectible_map_rows():
    try:
        return [dict(r) for r in db().execute("SELECT group_name,bit,item_id,place_id,source,confidence,updated_at FROM collectible_map").fetchall()]
    except Exception:
        return []


def recv_message(req, context):
    streams["newest"] += 1
    me = streams["newest"]
    map_sync["recv_active"] += 1
    map_sync["last_recv"] = time.time()
    try:
        yield f_bytes(3, f_bytes(1, f_int(1, 3600)))
        while context.is_active() and streams["newest"] == me:
            try:
                item = pushes.get(timeout=1.0)
            except queue.Empty:
                item = None
                now = time.time()
                if now - map_sync["last_info"] > 15 and now - map_sync["last_start"] > 15:
                    map_sync["last_start"] = now
                    map_sync["session"] = str(uuid.uuid4())
                    say("app", "asking for map sync")
                    item = message_item("map_sync_start", {"porter_session_id": map_sync["session"]})
            if item is None:
                continue
            if not context.is_active() or streams["newest"] != me:
                pushes.put(item)
                return
            yield item
    finally:
        map_sync["recv_active"] = max(0, map_sync["recv_active"] - 1)


# ---------------------------------------------------------------- nn.npln.ugcstore.v1.Ugcstore (Firestore-like)
docs = {}
uploads = {}
DOCS_FILE = None


def doc_path(name):
    return name.split("/documents/", 1)[1] if "/documents/" in name else name


def seed(path, values):
    now = time.time()
    docs[path] = {"fields": {k: value(v) for k, v in values.items()}, "create": now, "update": now, "file": b""}


def save_docs():
    try:
        out = {}
        for p, d in docs.items():
            out[p] = {"fields": {k: base64.b64encode(v).decode() for k, v in d["fields"].items()},
                      "create": d["create"], "update": d["update"],
                      "file": base64.b64encode(d["file"]).decode() if d.get("file") else None}
        _save_json("docs.json", out)
    except Exception:
        pass


def load_docs():
    data = _load_json("docs.json", None)
    if not isinstance(data, dict):
        return
    for p, d in data.items():
        try:
            docs[p] = {"fields": {k: base64.b64decode(v) for k, v in d["fields"].items()},
                       "create": d.get("create", 0), "update": d.get("update", 0),
                       "file": base64.b64decode(d["file"]) if d.get("file") else b""}
        except Exception:
            pass


def document(path):
    d = docs[path]
    return (f_bytes(1, "tenants/%s/documents/%s" % (TENANT, path)) +
            f_bytes(2, b"".join(f_bytes(1, f_bytes(1, k) + f_bytes(2, v)) for k, v in d["fields"].items())) +
            f_bytes(3, timestamp(d["create"])) + f_bytes(4, timestamp(d["update"])))


DOC_GET_SEEN = set()


def get_document(req):
    path = doc_path(text(req, 1))
    if path not in DOC_GET_SEEN:
        DOC_GET_SEEN.add(path)
        say("document", "GetDocument %s%s" % (path, "  (absent -> gRPC NOT_FOUND, expected on first run)" if path not in docs else ""))
    with LOCK:
        if path not in docs:
            raise Status(grpc.StatusCode.NOT_FOUND, "no document " + path)
        return document(path)


def bulk_get_documents(req):
    names = [doc_path(x.decode()) for x in get_all(req, 2)]
    miss = [n for n in names if n not in docs]
    if miss:
        say("document", "BulkGet missing: %s" % ", ".join(miss[:20]))
    with LOCK:
        return [(f_bytes(1, document(p)) if p in docs else f_bytes(2, n)) + f_bytes(3, timestamp())
                for n in (x.decode() for x in get_all(req, 2)) for p in [doc_path(n)]]


def precondition_ok(pre, path):
    want = [v for f, wt, v in fields(pre) if f == 1]
    return not want or bool(want[0]) == (path in docs)


def commit_documents(req):
    now = time.time()
    results = []
    with LOCK:
        for op in get_all(req, 2):
            (kind, _, body), = fields(op)[:1]
            if kind == 1:   # Write
                doc = get(body, 1)
                path = doc_path(text(doc, 1))
                new = {text(e, 1): get(e, 2) for e in get_all(get(doc, 2), 1)}
                mask = {p.decode().strip("`") for p in get_all(get(body, 2), 1)}
                if not precondition_ok(get(body, 3), path):
                    raise Status(grpc.StatusCode.FAILED_PRECONDITION, "precondition failed: " + path)
                old = docs.get(path)
                if old and mask and "*" not in mask:
                    new = dict({k: v for k, v in old["fields"].items() if k not in mask},
                               **{k: v for k, v in new.items() if k in mask})
                docs[path] = {"fields": new, "create": old["create"] if old else now, "update": now,
                              "file": (old or {}).get("file", b"")}
                say("document", "%s = %s" % (path, {k: read_value(v) for k, v in new.items()}))
            elif kind == 2:   # Delete
                path = doc_path(text(body, 1))
                if not precondition_ok(get(body, 2), path):
                    raise Status(grpc.StatusCode.FAILED_PRECONDITION, "precondition failed: " + path)
                docs.pop(path, None)
                say("document", "%s deleted" % path)
            elif kind == 5:   # Attach: the uploaded file becomes the document's
                path = doc_path(text(body, 1))
                data = uploads.pop(text(body, 2).rsplit("/", 1)[-1], b"")
                d = docs.setdefault(path, {"fields": {}, "create": now, "update": now, "file": b""})
                d["file"], d["update"] = data, now
                say("document", "%s: file attached (%d bytes%s)" % (path, len(data),
                                                                    ", a JPEG" if data[:2] == b"\xff\xd8" else ""))
            else:
                say("document", "operation %d not known: skipped" % kind)
            results.append(f_bytes(1, f_bytes(1, timestamp(now))))
        STATE["docs"] = len(docs)
        save_docs()
    return b"".join(results) + f_bytes(2, timestamp(now))


def run_query(req):
    parent = doc_path(text(req, 1)).rstrip("/")
    q = get(req, 2)
    colls = [text(f, 2) for f in get_all(q, 2)]
    limit = get(get(q, 5), 1, None)
    base = "" if parent.endswith("/documents") or "/" not in parent else parent
    with LOCK:
        hits = [p for p in docs
                if (not base or p.startswith(base + "/")) and p.split("/")[-2] in (colls or [p.split("/")[-2]])]
        hits = hits[:limit] if limit is not None else hits
        say("query", "%s in %s: %d documents" % (colls, parent, len(hits)))
        return [f_bytes(1, document(p)) + f_bytes(2, timestamp()) for p in hits] or [f_bytes(2, timestamp())]


def issue_upload_uri(req):
    try:
        say("upload", "IssueUploadUri request: %s" % str(jval(read_map(req)))[:600])
    except Exception:
        pass
    return f_bytes(1, "%s://%s:%d/upload/%s" % (REPORT["scheme"], REPORT["host"], REPORT["port"], uuid.uuid4().hex))


# ---------------------------------------------------------------- nn.npln.leaderboard.v1.LeaderboardService
def register_score(req):
    sh = get(req, 1)
    board = text(sh, 1).split("/categories/", 1)[-1].split("/", 1)[0]
    ms = get(sh, 3, 0)
    nickname = read_map(get(sh, 5)).get("nickname")
    rec = {"ts": time.time(), "board": board, "ms": ms, "seconds": round(ms / 1000.0, 2), "nickname": nickname}
    with LOCK:
        SCORES.append(rec)
        _save_json("scores.json", SCORES)
    say("leaderboard", "%s: %.2f s by %s" % (board, ms / 1000.0, nickname))
    return sh


UNARY = {
    "/nn.npln.auth.v1.Auth/IssuePrearrangedUserToken": issue_prearranged_user_token,
    "/nn.npln.auth.v1.Auth/IssueToken": lambda r: f_bytes(1, token(r)),
    "/nn.npln.auth.v1.Auth/RefreshToken": lambda r: f_bytes(1, token(r)),
    "/nn.npln.auth.v1.Auth/ValidateToken": lambda r: b"",
    "/nn.npln.appconfig.v1.Appconfig/FindApplicationConfig": find_application_config,
    "/nn.npln.messaging.v1.Messaging/SendMessage": send_message,
    "/nn.npln.messaging.v1.Messaging/SendAck": lambda r: b"",
    "/nn.npln.ugcstore.v1.Ugcstore/GetDocument": get_document,
    "/nn.npln.ugcstore.v1.Ugcstore/CommitDocuments": commit_documents,
    "/nn.npln.ugcstore.v1.Ugcstore/IssueUploadUri": issue_upload_uri,
    "/nn.npln.leaderboard.v1.LeaderboardService/RegisterScore": register_score,
}
STREAMS = {
    "/nn.npln.ugcstore.v1.Ugcstore/BulkGetDocuments": bulk_get_documents,
    "/nn.npln.ugcstore.v1.Ugcstore/RunQuery": run_query,
}
SEEN_METHODS = set()


class Handler(grpc.GenericRpcHandler):
    def service(self, details):
        method = details.method

        def handle(requests, context):
            for req in requests:
                if method not in SEEN_METHODS:
                    SEEN_METHODS.add(method)
                    say("rpc", method)
                if method == "/nn.npln.messaging.v1.Messaging/RecvMessage":
                    yield from recv_message(req, context)
                    return
                if method not in UNARY and method not in STREAMS:
                    say("not answered", method)
                    context.abort(grpc.StatusCode.UNIMPLEMENTED, method)
                error = None
                try:
                    items = STREAMS[method](req) if method in STREAMS else [UNARY[method](req)]
                except Status as e:
                    error = (e.code, e.detail)
                except Exception:
                    traceback.print_exc()
                    error = (grpc.StatusCode.INTERNAL, "server error")
                if error:
                    context.abort(*error)
                yield from items

        return grpc.stream_stream_rpc_method_handler(handle)


# ---------------------------------------------------------------- HTTP: reports, uploads, phone API
def _file_kind(data):
    if data[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return "bin"


def _document_summary(path, d):
    return {"path": path, "fields": jval({k: read_value(v) for k, v in d["fields"].items()}),
            "create": d.get("create"), "update": d.get("update"),
            "file_size": len(d.get("file") or b""), "file_kind": _file_kind(d.get("file") or b"")}


def _stage_names_from_events():
    out = set()
    try:
        for r in db().execute("SELECT text FROM events WHERE kind='map sync' AND text LIKE 'stage %'").fetchall():
            parts = (r[0] or "").split()
            if len(parts) >= 2 and parts[0] == "stage" and parts[1] not in ("", "LoadSaveData", "zone"):
                out.add(parts[1])
    except Exception:
        pass
    return sorted(out)


def full_snapshot():
    with LOCK:
        return {
            "now": time.time(), "started": STATE["started"],
            "logins": STATE["logins"],
            "game_connected": map_sync["recv_active"] > 0 or (map_sync["last_info"] > 0 and time.time() - map_sync["last_info"] < 60),
            "play_seconds": round(STATE.get("play_seconds", 0.0), 1), "sessions": STATE.get("sessions", 0),
            "counters": {"docs": len(docs), "uploads": len(UPLOADS_META),
                         "reports": len(REPORTS), "scores": len(SCORES), "trail": len(STATE["trail"])},
            "map": STATE["map"], "trail": STATE["trail"][-300:],
            "flags": STATE["flags"],
            "flag_bits": _flag_bits_now(STATE["flags"]),
            "flag_changes": _flag_changes_recent(1000),
            "collectible_map": _collectible_map_rows(),
            "stages": STATE.get("stages", {}),
            "stage_log": _stage_names_from_events(),
            "flags_history": FLAG_HISTORY[-300:],
            "photos": PHOTOS[-120:],
            "docs": [_document_summary(p, d) for p, d in docs.items()],
            "scores": SCORES[-200:], "reports": REPORTS[-60:], "uploads": UPLOADS_META[-60:],
            "events": list(EVENTS)[-150:],
        }


class Http(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def body(self):
        n = int(self.headers.get("Content-Length", "0") or 0)
        return self.rfile.read(n) if n else b""

    def reply(self, code, headers=(), data=b"", ctype="text/plain"):
        self.send_response(code)
        for k, v in headers:
            self.send_header(k, v)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.end_headers()
        if data and self.command != "HEAD":
            self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0]
        try:
            if path == "/":
                html = open(os.path.join(STATIC_DIR, "index.html"), "rb").read()
                return self.reply(200, [("Cache-Control", "no-store")], html, "text/html; charset=utf-8")
            if path == "/favicon.ico":
                return self.reply(204)
            if path in ("/app.js", "/style.css"):
                fn = os.path.join(STATIC_DIR, path.lstrip("/"))
                ct = "application/javascript; charset=utf-8" if path.endswith(".js") else "text/css; charset=utf-8"
                return self.reply(200, [("Cache-Control", "no-store")], open(fn, "rb").read(), ct)
            if path == "/atlas.json":
                return self.reply(200, [("Cache-Control", "no-store")],
                                  open(os.path.join(STATIC_DIR, "atlas.json"), "rb").read(), "application/json; charset=utf-8")
            if path.startswith("/atlas/"):
                base = os.path.abspath(os.path.join(STATIC_DIR, "atlas"))
                fn = os.path.abspath(os.path.join(STATIC_DIR, path.lstrip("/")))
                if fn.startswith(base + os.sep) and os.path.isfile(fn):
                    ctype = "image/svg+xml" if fn.lower().endswith(".svg") else ("text/plain; charset=utf-8" if fn.lower().endswith(".txt") else "application/octet-stream")
                    return self.reply(200, [("Cache-Control", "no-store")], open(fn, "rb").read(), ctype)
                return self.reply(404)
            if path.startswith("/assets/"):
                base = os.path.abspath(os.path.join(STATIC_DIR, "assets"))
                fn = os.path.abspath(os.path.join(STATIC_DIR, path.lstrip("/")))
                if fn.startswith(base + os.sep) and os.path.isfile(fn):
                    ext = fn.lower().rsplit(".", 1)[-1]
                    ctype = {"png": "image/png", "webp": "image/webp", "jpg": "image/jpeg", "jpeg": "image/jpeg", "svg": "image/svg+xml"}.get(ext, "application/octet-stream")
                    return self.reply(200, [("Cache-Control", "no-store")], open(fn, "rb").read(), ctype)
                return self.reply(404)
            if path == "/api/full":
                return self.reply(200, [("Cache-Control", "no-store")],
                                  json.dumps(full_snapshot(), ensure_ascii=False, default=str).encode(),
                                  "application/json; charset=utf-8")
            if path == "/api/db":
                return self.reply(200, [("Cache-Control", "no-store")], json.dumps(db_info(), ensure_ascii=False).encode(), "application/json; charset=utf-8")
            if path == "/api/state":
                with LOCK:
                    st = {"started": STATE["started"], "map": STATE["map"], "logins": STATE["logins"],
                          "game_connected": map_sync["recv_active"] > 0 or (map_sync["last_info"] > 0 and time.time() - map_sync["last_info"] < 60),
                          "recv_active": map_sync["recv_active"],
                          "docs": len(docs), "uploads": len(UPLOADS_META), "reports": len(REPORTS),
                          "scores": len(SCORES), "now": time.time(),
                          "map_age_s": (time.time() - map_sync["last_info"]) if map_sync["last_info"] else None}
                return self.reply(200, [("Cache-Control", "no-store")],
                                  json.dumps(st, ensure_ascii=False, default=str).encode(),
                                  "application/json; charset=utf-8")
            if path.startswith("/api/uploads/"):
                uid = path[len("/api/uploads/"):]
                with LOCK:
                    data = uploads.get(uid)
                    if data is None:
                        fn = os.path.join(DATA_DIR, "uploads", uid + ".bin")
                        data = open(fn, "rb").read() if os.path.exists(fn) else None
                if data is None:
                    return self.reply(404)
                kind = _file_kind(data)
                ctype = {"jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(kind, "application/octet-stream")
                return self.reply(200, [("Cache-Control", "no-store")], data, ctype)
            if path.startswith("/api/docfile/"):
                dpath = unquote(path[len("/api/docfile/"):])
                with LOCK:
                    d = docs.get(dpath)
                    data = d.get("file") if d else None
                if not data:
                    return self.reply(404)
                kind = _file_kind(data)
                ctype = {"jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(kind, "application/octet-stream")
                return self.reply(200, [("Cache-Control", "no-store")], data, ctype)
            if path.startswith("/api/photos/"):
                pid = path[len("/api/photos/"):]
                fn = os.path.join(DATA_DIR, "photos", pid + ".bin")
                if not os.path.exists(fn):
                    return self.reply(404)
                data = open(fn, "rb").read()
                return self.reply(200, [("Cache-Control", "no-store")], data,
                                  {"jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(_file_kind(data), "application/octet-stream"))
            say("http-404", "%s %s" % (self.command, path))
            return self.reply(404)
        except Exception:
            traceback.print_exc()
            return self.reply(500)

    def do_HEAD(self):
        return self.do_GET()

    def do_POST(self):
        b = self.body()
        if self.path.split("?")[0] == "/api/flush":
            saved = db_flush(force=True)
            return self.reply(200, [("Cache-Control", "no-store")],
                              json.dumps({"ok": True, "saved": saved, "db": db_info()}, ensure_ascii=False).encode(),
                              "application/json; charset=utf-8")
        if self.path.startswith("/upload/"):
            return self._upload(b)
        if self.path.split("?")[0] == "/api/collectible-map":
            try:
                j = json.loads(b.decode("utf-8") or "{}")
                g = str(j.get("group") or j.get("group_name") or "")[:40]
                bit = int(j.get("bit"))
                item = str(j.get("item_id") or j.get("item") or "")[:80]
                place = str(j.get("place_id") or j.get("place") or "")[:40]
                src = str(j.get("source") or "auto")[:20]
                conf = float(j.get("confidence") or 1.0)
                if not g or bit < 0 or not item:
                    raise ValueError("bad group/bit/item")
                with LOCK:
                    c = db()
                    c.execute("INSERT INTO collectible_map(group_name,bit,item_id,place_id,source,confidence,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(group_name,bit) DO UPDATE SET item_id=excluded.item_id, place_id=excluded.place_id, source=excluded.source, confidence=excluded.confidence, updated_at=excluded.updated_at",
                              (g, bit, item, place, src, conf, time.time()))
                    db_commit(c)
                return self.reply(200, [("Cache-Control", "no-store")], json.dumps({"ok": True}).encode(), "application/json")
            except Exception as exc:
                return self.reply(400, [("Cache-Control", "no-store")], json.dumps({"ok": False, "error": str(exc)}).encode(), "application/json")
        if self.path.split("?")[0] == "/api/photos":
            q = parse_qs(urlparse(self.path).query)
            name = (q.get("name") or ["photo.jpg"])[0][:80]
            pid = "%d%s" % (int(time.time() * 1000), uuid.uuid4().hex[:6])
            os.makedirs(os.path.join(DATA_DIR, "photos"), exist_ok=True)
            open(os.path.join(DATA_DIR, "photos", pid + ".bin"), "wb").write(b)
            rec = {"id": pid, "name": name, "ts": time.time(), "size": len(b), "kind": _file_kind(b)}
            with LOCK:
                PHOTOS.append(rec)
                _save_json("photos.json", PHOTOS)
            say("photo", "%s (%d B, %s)" % (name, len(b), rec["kind"]))
            return self.reply(200, [("Cache-Control", "no-store")], json.dumps({"ok": True, "id": pid}).encode(), "application/json")
        if self.path.split("?")[0] == "/prepo":
            return self._prepo(b)
        say("http-404", "POST %s" % self.path)
        self.reply(404)

    def _prepo(self, b):
        eid = self.headers.get("X-Event-Id", "")
        now = time.time()
        fn = "%d_%s.bin" % (int(now * 1000), "".join(c if c.isalnum() or c in "-_." else "_" for c in eid)[:60] or "report")
        decoded = None
        if msgpack is not None:
            try:
                decoded = jval(msgpack.unpackb(b, raw=False, strict_map_key=False))
            except Exception as exc:
                decoded = {"_msgpack_error": repr(exc), "_hex_head": b[:64].hex()}
        rec = {"ts": now, "event_id": eid, "size": len(b), "file": fn, "decoded": decoded}
        with LOCK:
            REPORTS.append(rec)
            STATE["reports"] = len(REPORTS)
            _save_json("reports.json", REPORTS)
            try:
                os.makedirs(os.path.join(DATA_DIR, "reports"), exist_ok=True)
                open(os.path.join(DATA_DIR, "reports", fn), "wb").write(b)
            except OSError:
                pass
        say("play report", "%s (%d bytes)%s" % (eid or "?", len(b), "" if decoded is not None else "  [msgpack missing]"))
        self.reply(204)

    def do_PUT(self):
        return self._upload(self.body())

    def _upload(self, b):
        uid = self.path.rsplit("/", 1)[-1].split("?")[0]
        cr = self.headers.get("Content-Range", "")
        total = None
        with LOCK:
            cur = bytearray(uploads.get(uid, b""))
            if cr.startswith("bytes "):
                rng, _, tot = cr[6:].partition("/")
                if tot.isdigit():
                    total = int(tot)
                if rng != "*" and "-" in rng:
                    start = int(rng.split("-")[0])
                    if start > len(cur):
                        cur.extend(b"\0" * (start - len(cur)))
                    cur[start:start + len(b)] = b
                else:
                    cur += b
                uploads[uid] = bytes(cur)
            else:
                uploads[uid] = b
                cur = bytearray(b)
                total = len(b)
            done = total is not None and len(cur) >= total
            if done:
                data = bytes(cur)
                os.makedirs(os.path.join(DATA_DIR, "uploads"), exist_ok=True)
                open(os.path.join(DATA_DIR, "uploads", uid + ".bin"), "wb").write(data)
                UPLOADS_META.append({"ts": time.time(), "id": uid, "size": len(data), "kind": _file_kind(data)})
                STATE["uploads"] = len(UPLOADS_META)
                _save_json("uploads.json", UPLOADS_META)
        if done:
            say("upload", "%s: %d bytes (%s)" % (uid[:12], len(data), _file_kind(data)))
            return self.reply(200)
        self.reply(308, [("Range", "bytes=0-%d" % (len(cur) - 1))] if cur else [])

    def log_message(self, *a):
        pass


def local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.168.0.1", 9))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return "127.0.0.1"


def main():
    global DATA_DIR, STATIC_DIR, DOCS_FILE, DB_CACHE_MEMORY, DB_FLUSH_MIN
    try:
        import uci_config
    except ImportError:
        uci_config = None
    p = argparse.ArgumentParser(description="Local Zelda Notes server (gRPC h2c :6677, HTTP :6678)")
    p.add_argument("--config", default=None, help="UCI config file (default: /etc/config/nx2-zeldanotes)")
    p.add_argument("--host", default=None)
    p.add_argument("--port-service", type=int, default=None)
    p.add_argument("--port-report", type=int, default=None)
    p.add_argument("--advertise-host", default=None,
                   help="host put into upload URLs (default: listen_addr)")
    p.add_argument("--nup-domain", default=None,
                   help="NUP endpoint domain to emulate (default: UCI nup_domain or porter.local)")
    p.add_argument("--upload-scheme", default=None, choices=("https", "http"))
    p.add_argument("--data-dir", default=None)
    p.add_argument("--static-dir", default=None)
    p.add_argument("--max-msg-mb", type=int, default=None)
    p.add_argument("--db-cache-memory", type=int, default=None, choices=(0, 1),
                   help="1 (default): SQLite in RAM with periodic snapshot; 0: on-disk WAL")
    p.add_argument("--db-flush-min", type=int, default=None,
                   help="minutes between RAM SQLite snapshots (0 = manual only, or 1-1440, default 5)")
    a = p.parse_args()

    # UCI is the single source of truth; explicit CLI flags override it.
    if uci_config is not None:
        cfg = uci_config.load(a.config or uci_config.DEFAULT_CONFIG)
    else:
        cfg = {"listen_addr": "0.0.0.0", "advertise_host": "", "nup_domain": "porter.local",
               "grpc_port": 6677, "http_port": 6678, "data_dir": DATA_DIR, "static_dir": STATIC_DIR,
               "max_msg_mb": 8, "upload_scheme": "https", "db_cache_memory": 1, "db_flush_min": 5}
    a.host = a.host or cfg["listen_addr"]
    a.port_service = a.port_service if a.port_service is not None else int(cfg["grpc_port"])
    a.port_report = a.port_report if a.port_report is not None else int(cfg["http_port"])
    a.advertise_host = a.advertise_host or cfg["advertise_host"] or None
    a.nup_domain = a.nup_domain or cfg.get("nup_domain") or "porter.local"
    a.upload_scheme = a.upload_scheme or cfg["upload_scheme"]
    a.data_dir = a.data_dir or cfg["data_dir"]
    a.static_dir = a.static_dir or cfg["static_dir"]
    a.max_msg_mb = a.max_msg_mb if a.max_msg_mb is not None else int(cfg["max_msg_mb"])
    DB_CACHE_MEMORY = bool(a.db_cache_memory if a.db_cache_memory is not None
                           else int(cfg.get("db_cache_memory", 1)))
    DB_FLUSH_MIN = normalize_flush_min(a.db_flush_min if a.db_flush_min is not None
                                       else cfg.get("db_flush_min", 5))
    endpoint = "%s:%d" % (a.nup_domain, a.port_service)
    if len(endpoint.encode("utf-8")) > 35:
        raise ValueError("NUP endpoint %s exceeds 35 bytes; shorten nup_domain" % endpoint)
    DATA_DIR = a.data_dir
    STATIC_DIR = a.static_dir
    os.makedirs(DATA_DIR, exist_ok=True)
    DOCS_FILE = os.path.join(DATA_DIR, "docs.json")
    db_bootstrap()
    adv = a.advertise_host or (a.host if a.host != "0.0.0.0" else local_ip())
    REPORT.update(host=adv, port=a.port_report, scheme=a.upload_scheme)

    load_docs()
    for path, values in (
            ("user_settings/%s" % USER, {"has_ever_selected_title": {"2": True}}),
            ("games/2/user_settings/%s" % USER, {"virtual_amiibo": {"is_activated": True},
                                                 "pandemonium": {"is_activated": True}})):
        if path not in docs:
            seed(path, values)
    save_docs()
    STATE["docs"] = len(docs)
    REPORTS.extend(_load_json("reports.json", []) or [])
    SCORES.extend(_load_json("scores.json", []) or [])
    UPLOADS_META.extend(_load_json("uploads.json", []) or [])
    fl = _load_json("flags.json", None)
    if isinstance(fl, dict) and any(isinstance(v, dict) and "hex" in v for v in fl.values()):
        STATE["flags"] = fl
    FLAG_HISTORY.extend(_load_json("flags_history.json", []) or [])
    PHOTOS.extend(_load_json("photos.json", []) or [])
    ps = _load_json("playstats.json", {}) or {}
    STATE["play_seconds"] = float(ps.get("play_seconds", 0.0))
    STATE["sessions"] = int(ps.get("sessions", 0))
    try:
        c = db()
        for r in c.execute("SELECT ts,kind,text FROM events ORDER BY id DESC LIMIT 600").fetchall()[::-1]:
            EVENTS.append({"ts": r["ts"], "kind": r["kind"], "text": r["text"]})
        for r in c.execute("SELECT ts,x,y,z,stage,zone,child,indoor FROM trail ORDER BY id DESC LIMIT 600").fetchall()[::-1]:
            STATE["trail"].append({"t": r["ts"], "x": r["x"], "y": r["y"], "z": r["z"], "stage": r["stage"],
                                   "zone": r["zone"], "child": bool(r["child"]), "indoor": bool(r["indoor"])})
        for r in c.execute("SELECT stage,first,last,n FROM stages").fetchall():
            STATE["stages"][r["stage"]] = {"first": r["first"], "last": r["last"], "n": r["n"]}
    except Exception:
        pass

    max_msg = max(1, min(a.max_msg_mb, 64)) << 20
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=8), handlers=[Handler()],
                         options=[("grpc.max_receive_message_length", max_msg)])
    server.add_insecure_port("%s:%d" % (a.host, a.port_service))
    server.start()
    web = http.server.ThreadingHTTPServer((a.host, a.port_report), Http)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    say("ready", "gRPC(h2c) on %s:%d, NUP endpoint %s, HTTP on %s:%d (phone page /), upload host %s, data %s, db=%s(flush %s)"
        % (a.host, a.port_service, endpoint, a.host, a.port_report, adv, DATA_DIR,
           "memory" if DB_CACHE_MEMORY else "disk_wal",
           "manual" if DB_FLUSH_MIN == 0 else "%dmin" % DB_FLUSH_MIN))
    stop_event = threading.Event()

    def _on_signal(signum, frame):
        stop_event.set()

    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)
    try:
        last_flush = time.time()
        while not stop_event.is_set():
            # 30 s wake-up keeps the actual snapshot within 30 s of the target minute.
            stop_event.wait(30)
            if DB_CACHE_MEMORY and DB_FLUSH_MIN > 0 and time.time() - last_flush >= DB_FLUSH_MIN * 60:
                try:
                    if db_flush():
                        print("[%s] db_flush   snapshot saved to %s" %
                              (time.strftime("%H:%M:%S"), disk_db_path()), flush=True)
                except Exception as exc:
                    print("WARNING: db_flush failed: %s" % exc, flush=True)
                last_flush = time.time()
    finally:
        if DB_CACHE_MEMORY:
            try:
                db_flush(force=True)
            except Exception as exc:
                print("WARNING: final db_flush failed: %s" % exc, flush=True)
        server.stop(1)
        web.shutdown()


if __name__ == "__main__":
    main()
