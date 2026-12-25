#!/usr/bin/env python3
"""Local regression test for grpc_compat.py against the real zelda_notes_server.py.

Uses only stdlib + the compat module; no grpcio / msgpack needed.
"""
import importlib.util
import json
import os
import socket
import struct
import sys
import tempfile
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def _first_existing(*cands):
    for c in cands:
        if c and os.path.exists(c):
            return c
    raise SystemExit("test_h2c_compat: none of these exist: %r" % (cands,))


# Resolution order: $ZN_COMPAT -> shipped package copy -> skill-local copy.
COMPAT_PATH = _first_existing(
    os.environ.get("ZN_COMPAT"),
    os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "lib", "nx2-zeldanotes", "grpc_compat.py"),
    os.path.join(HERE, "grpc_compat.py"),
    os.path.join(ROOT, "skeleton", "nx2-zeldanotes", "files", "usr", "lib", "nx2-zeldanotes", "grpc_compat.py"),
)
# $ZN_SERVER -> shipped adapted server (portable for CI), else upstream project.
# Neither upstream nor the package source is modified by this test.
ORIG_SERVER = _first_existing(
    os.environ.get("ZN_SERVER"),
    os.path.join(ROOT, "nx2-zeldanotes", "files", "usr", "bin", "nx2-zeldanotes-server.py"),
    r"E:\Switch2\zelda-notes-offline-nx2\server\zelda_notes_server.py",
)

spec = importlib.util.spec_from_file_location("grpc", COMPAT_PATH)
grpc = importlib.util.module_from_spec(spec)
sys.modules["grpc"] = grpc
spec.loader.exec_module(grpc)

spec2 = importlib.util.spec_from_file_location("zelda_notes_server", ORIG_SERVER)
zns = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(zns)


def huff_encode(s):
    raw = s.encode("latin-1")
    bits = []
    for ch in raw:
        bl, code = grpc.HUFF_TABLE[ch]
        bits.append(format(code, "0%db" % bl))
    bitstr = "".join(bits)
    pad = (8 - len(bitstr) % 8) % 8
    bitstr += "1" * pad
    return bytes(int(bitstr[i:i + 8], 2) for i in range(0, len(bitstr), 8))


def enc_str(s, huff=True):
    raw = huff_encode(s) if huff else s.encode("latin-1")
    flag = 0x80 if huff else 0
    return grpc._encode_int(len(raw), 7, flag) + raw


def client_headers(pairs, huff=True):
    out = bytearray()
    for k, v in pairs:
        out.append(0x00)  # literal without indexing, new name (prefix 4 bits = 0)
        out += enc_str(k, huff)
        out += enc_str(v, huff)
    return bytes(out)


def frame(ftype, flags, sid, payload=b""):
    return struct.pack(">I", len(payload))[1:] + bytes((ftype, flags)) + struct.pack(">I", sid) + payload


def grpc_msg(payload):
    return b"\x00" + struct.pack(">I", len(payload)) + payload


def read_exact(sock, n):
    buf = b""
    while len(buf) < n:
        c = sock.recv(n - len(buf))
        if not c:
            raise EOFError("closed")
        buf += c
    return buf


def call(host, port, path, payload, sid=1, huff=True):
    s = socket.create_connection((host, port), timeout=10)
    s.sendall(grpc.PREFACE)
    s.sendall(frame(grpc.SETTINGS, 0, 0))
    hdrs = client_headers((
        (":method", "POST"), (":scheme", "http"), (":path", path),
        (":authority", "%s:%d" % (host, port)),
        ("content-type", "application/grpc"), ("te", "trailers"),
    ), huff=huff)
    s.sendall(frame(grpc.HEADERS, grpc.FLAG_END_HEADERS, sid, hdrs))
    s.sendall(frame(grpc.DATA, grpc.FLAG_END_STREAM, sid, grpc_msg(payload)))
    dec = grpc.HPACKDecoder()
    out = bytearray()
    trailers = {}
    buf = bytearray()
    end = False
    while not end:
        h = read_exact(s, 9)
        length = int.from_bytes(h[:3], "big")
        ftype, flags, rsid = h[3], h[4], struct.unpack(">I", h[5:])[0] & 0x7FFFFFFF
        data = read_exact(s, length) if length else b""
        if rsid != sid:
            continue
        if ftype == grpc.SETTINGS and not (flags & grpc.FLAG_ACK):
            s.sendall(frame(grpc.SETTINGS, grpc.FLAG_ACK, 0))
        elif ftype == grpc.DATA:
            out.extend(data[5:struct.unpack_from(">I", data, 1)[0] + 5] if len(data) >= 5 else data)
        elif ftype == grpc.HEADERS:
            block = dict(dec.decode(data))
            trailers.update(block)
            if flags & grpc.FLAG_END_STREAM:
                # RFC 7540 8.1.2.1: no pseudo-headers / :status in trailers.
                assert ":status" not in block, "pseudo-header in trailers: %r" % block
                assert "grpc-status" in block, "missing grpc-status in trailers: %r" % block
                end = True
    s.close()
    return bytes(out), trailers.get("grpc-status"), trailers.get("grpc-message")


def field_bytes(n, v):
    if isinstance(v, str):
        v = v.encode()
    return bytes(((n << 3) | 2,)) + grpc._encode_int(len(v), 7) + v


def main():
    tmp = tempfile.mkdtemp(prefix="zn-test-")
    zns.DATA_DIR = os.path.join(tmp, "data")
    _base = os.path.join(ROOT, "skeleton") if os.path.isdir(os.path.join(ROOT, "skeleton")) else ROOT
    zns.STATIC_DIR = os.path.join(_base, "nx2-zeldanotes", "files", "usr", "share", "nx2-zeldanotes", "static")
    os.makedirs(zns.DATA_DIR, exist_ok=True)
    zns.db_bootstrap()
    zns.load_docs()

    srv = grpc.server(handlers=[zns.Handler()], options=[("grpc.max_receive_message_length", 64 << 20)])
    port = srv.add_insecure_port("127.0.0.1:0")
    srv.start()
    web = zns.http.server.ThreadingHTTPServer(("127.0.0.1", 0), zns.Http)
    wport = web.server_address[1]
    threading.Thread(target=web.serve_forever, daemon=True).start()
    print("test servers: h2c 127.0.0.1:%d, http 127.0.0.1:%d" % (port, wport))

    try:
        # 1. Unary with literal (non-Huffman) headers
        user = "tenants/t-12f3952d-lp1/users/0000000000000001"
        resp, status, msg = call("127.0.0.1", port,
                                 "/nn.npln.auth.v1.Auth/IssuePrearrangedUserToken",
                                 field_bytes(1, "tenants/current/users/0000000000000001"),
                                 huff=False)
        assert status == "0", (status, msg)
        assert b"local-access-token" in resp, resp
        print("PASS 1: Auth/IssuePrearrangedUserToken (literal HPACK)")

        # 2. Unary with Huffman-encoded headers
        resp, status, msg = call("127.0.0.1", port,
                                 "/nn.npln.appconfig.v1.Appconfig/FindApplicationConfig",
                                 field_bytes(2, "virtualAmiiboNumberingIdList"))
        assert status == "0", (status, msg)
        assert b"virtualAmiiboNumberingIdList" in resp
        print("PASS 2: Appconfig/FindApplicationConfig (Huffman HPACK + dynamic table)")

        # 3. Error status -> grpc-status trailer
        resp, status, msg = call("127.0.0.1", port,
                                 "/nn.npln.ugcstore.v1.Ugcstore/GetDocument",
                                 field_bytes(1, "tenants/t/documents/nonexistent/doc"))
        assert status == "5", (status, msg)
        print("PASS 3: Ugcstore/GetDocument NOT_FOUND trailer (5)")

        # 4. Unknown method -> UNIMPLEMENTED
        resp, status, msg = call("127.0.0.1", port, "/unknown.Service/Call", b"", sid=4)
        assert status == "12", (status, msg)
        print("PASS 4: unknown method UNIMPLEMENTED trailer (12)")

        # 5. SendMessage -> data visible on HTTP /api/full
        content = field_bytes(1, "msg-key-1") + field_bytes(4, "map_sync_player_info")
        req = field_bytes(3, content) + field_bytes(2, "tenants/current/users/0000000000000001/profiles/concierge")
        resp, status, msg = call("127.0.0.1", port,
                                 "/nn.npln.messaging.v1.Messaging/SendMessage", req, sid=5)
        assert status == "0", (status, msg)
        with urllib.request.urlopen("http://127.0.0.1:%d/api/full" % wport, timeout=5) as r:
            snap = json.loads(r.read().decode())
        assert len(snap["trail"]) == 1 and any(e["kind"] == "map sync" for e in snap["events"]), snap
        print("PASS 5: SendMessage map_sync -> /api/full (trail + event populated)")

        # 6. Optional: real grpcio client (uses indexed static HPACK entries such as
        #    :method POST = 0x83). Guards against RFC 7541 1-based index off-by-one
        #    regressions, which made strict clients dispatch every call to '/'.
        saved = sys.modules.get("grpc")
        try:
            sys.modules.pop("grpc", None)
            import grpc as real_grpc
            ch = real_grpc.insecure_channel("127.0.0.1:%d" % port)
            try:
                r = list(ch.stream_stream("/nn.npln.auth.v1.Auth/ValidateToken")(iter([b""])))
                assert r == [b""], r
                # Unknown method must report UNIMPLEMENTED, not silently succeed on '/'
                try:
                    list(ch.stream_stream("/unknown.Service/Call")(iter([b""])))
                    raise AssertionError("expected UNIMPLEMENTED")
                except real_grpc.RpcError as e:
                    assert e.code() == real_grpc.StatusCode.UNIMPLEMENTED, e
                print("PASS 6: real grpcio indexed-HPACK method dispatch")
            finally:
                ch.close()
        except ImportError:
            print("SKIP 6: grpcio not installed")
        finally:
            if saved is not None:
                sys.modules["grpc"] = saved

        print("ALL PASS")
    finally:
        srv.stop(0)
        web.shutdown()


if __name__ == "__main__":
    main()
