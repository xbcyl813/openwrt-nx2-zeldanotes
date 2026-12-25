#!/usr/bin/env python3
"""Stdlib-only gRPC-over-h2c server for nx2-zeldanotes on OpenWrt.

Replaces grpcio (not packaged in OpenWrt feeds) for the small API surface used by
zelda_notes_server.py: GenericRpcHandler, stream_stream_rpc_method_handler,
server(), StatusCode, GenericRpcContext.abort()/is_active().

Implements:
  * RFC 7540 HTTP/2 cleartext prior-knowledge (h2c), SETTINGS/PING/WINDOW_UPDATE/
    RST_STREAM/GOAWAY, basic flow control
  * RFC 7541 HPACK (static + dynamic table, integer/string/Huffman decoding)
  * gRPC length-prefixed messages and grpc-status trailers
No third-party dependencies; Python 3.6+.
"""
import queue
import socket
import struct
import threading
import time
from collections import deque
from types import SimpleNamespace

PREFACE = b"PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"

DATA, HEADERS, PRIORITY, RST_STREAM, SETTINGS, PUSH_PROMISE, PING, GOAWAY, WINDOW_UPDATE, CONTINUATION = range(10)
FLAG_END_STREAM = 0x01
FLAG_ACK = 0x01
FLAG_END_HEADERS = 0x04
FLAG_PADDED = 0x08
FLAG_PRIORITY = 0x20

SETTINGS_HEADER_TABLE_SIZE = 0x1
SETTINGS_INITIAL_WINDOW_SIZE = 0x4
SETTINGS_MAX_FRAME_SIZE = 0x5

DEFAULT_WINDOW = 65535
DEFAULT_MAX_FRAME = 16384
MAX_FRAME_SIZE_LIMIT = 1 << 20
MAX_HEADER_BLOCK = 256 * 1024


class StatusCode:
    OK = 0
    CANCELLED = 1
    UNKNOWN = 2
    INVALID_ARGUMENT = 3
    DEADLINE_EXCEEDED = 4
    NOT_FOUND = 5
    ALREADY_EXISTS = 6
    PERMISSION_DENIED = 7
    RESOURCE_EXHAUSTED = 8
    FAILED_PRECONDITION = 9
    ABORTED = 10
    OUT_OF_RANGE = 11
    UNIMPLEMENTED = 12
    INTERNAL = 13
    UNAVAILABLE = 14
    DATA_LOSS = 15
    UNAUTHENTICATED = 16


class AbortError(Exception):
    def __init__(self, code, detail=""):
        super().__init__(detail)
        self.code = int(code)
        self.detail = str(detail)


class GenericRpcContext:
    def __init__(self, stream):
        self._stream = stream

    def is_active(self):
        return not self._stream.cancelled and not self._stream.conn.closed

    def abort(self, code, detail=""):
        raise AbortError(code, detail)


class GenericRpcHandler:
    def service(self, details):
        raise NotImplementedError


class MethodHandler:
    def __init__(self, handle):
        self.handle = handle


def stream_stream_rpc_method_handler(handle):
    return MethodHandler(handle)


# ---------------------------------------------------------------- RFC 7541 Appendix A
STATIC_TABLE = (
    (":authority", ""), (":method", "GET"), (":method", "POST"), (":path", "/"),
    (":path", "/index.html"), (":scheme", "http"), (":scheme", "https"),
    (":status", "200"), (":status", "204"), (":status", "206"), (":status", "304"),
    (":status", "400"), (":status", "404"), (":status", "500"),
    ("accept-charset", ""), ("accept-encoding", "gzip, deflate"), ("accept-language", ""),
    ("accept-ranges", ""), ("accept", ""), ("access-control-allow-origin", ""),
    ("age", ""), ("allow", ""), ("authorization", ""), ("cache-control", ""),
    ("content-disposition", ""), ("content-encoding", ""), ("content-language", ""),
    ("content-length", ""), ("content-location", ""), ("content-range", ""),
    ("content-type", ""), ("cookie", ""), ("date", ""), ("etag", ""), ("expect", ""),
    ("expires", ""), ("from", ""), ("host", ""), ("if-match", ""),
    ("if-modified-since", ""), ("if-none-match", ""), ("if-range", ""),
    ("if-unmodified-since", ""), ("last-modified", ""), ("link", ""), ("location", ""),
    ("max-forwards", ""), ("proxy-authenticate", ""), ("proxy-authorization", ""),
    ("range", ""), ("referer", ""), ("refresh", ""), ("retry-after", ""),
    ("server", ""), ("set-cookie", ""), ("strict-transport-security", ""),
    ("transfer-encoding", ""), ("user-agent", ""), ("vary", ""), ("via", ""),
    ("www-authenticate", ""),
)

# ---------------------------------------------------------------- RFC 7541 Appendix B
HUFF_TABLE = (
    (13,8184), (23,8388568), (28,268435426), (28,268435427), (28,268435428), (28,268435429), (28,268435430), (28,268435431),
    (28,268435432), (24,16777194), (30,1073741820), (28,268435433), (28,268435434), (30,1073741821), (28,268435435), (28,268435436),
    (28,268435437), (28,268435438), (28,268435439), (28,268435440), (28,268435441), (28,268435442), (30,1073741822), (28,268435443),
    (28,268435444), (28,268435445), (28,268435446), (28,268435447), (28,268435448), (28,268435449), (28,268435450), (28,268435451),
    (6,20), (10,1016), (10,1017), (12,4090), (13,8185), (6,21), (8,248), (11,2042),
    (10,1018), (10,1019), (8,249), (11,2043), (8,250), (6,22), (6,23), (6,24),
    (5,0), (5,1), (5,2), (6,25), (6,26), (6,27), (6,28), (6,29),
    (6,30), (6,31), (7,92), (8,251), (15,32764), (6,32), (12,4091), (10,1020),
    (13,8186), (6,33), (7,93), (7,94), (7,95), (7,96), (7,97), (7,98),
    (7,99), (7,100), (7,101), (7,102), (7,103), (7,104), (7,105), (7,106),
    (7,107), (7,108), (7,109), (7,110), (7,111), (7,112), (7,113), (7,114),
    (8,252), (7,115), (8,253), (13,8187), (19,524272), (13,8188), (14,16380), (6,34),
    (15,32765), (5,3), (6,35), (5,4), (6,36), (5,5), (6,37), (6,38),
    (6,39), (5,6), (7,116), (7,117), (6,40), (6,41), (6,42), (5,7),
    (6,43), (7,118), (6,44), (5,8), (5,9), (6,45), (7,119), (7,120),
    (7,121), (7,122), (7,123), (15,32766), (11,2044), (14,16381), (13,8189), (28,268435452),
    (20,1048550), (22,4194258), (20,1048551), (20,1048552), (22,4194259), (22,4194260), (22,4194261), (23,8388569),
    (22,4194262), (23,8388570), (23,8388571), (23,8388572), (23,8388573), (23,8388574), (24,16777195), (23,8388575),
    (24,16777196), (24,16777197), (22,4194263), (23,8388576), (24,16777198), (23,8388577), (23,8388578), (23,8388579),
    (23,8388580), (21,2097116), (22,4194264), (23,8388581), (22,4194265), (23,8388582), (23,8388583), (24,16777199),
    (22,4194266), (21,2097117), (20,1048553), (22,4194267), (22,4194268), (23,8388584), (23,8388585), (21,2097118),
    (23,8388586), (22,4194269), (22,4194270), (24,16777200), (21,2097119), (22,4194271), (23,8388587), (23,8388588),
    (21,2097120), (21,2097121), (22,4194272), (21,2097122), (23,8388589), (22,4194273), (23,8388590), (23,8388591),
    (20,1048554), (22,4194274), (22,4194275), (22,4194276), (23,8388592), (22,4194277), (22,4194278), (23,8388593),
    (26,67108832), (26,67108833), (20,1048555), (19,524273), (22,4194279), (23,8388594), (22,4194280), (25,33554412),
    (26,67108834), (26,67108835), (26,67108836), (27,134217694), (27,134217695), (26,67108837), (24,16777201), (25,33554413),
    (19,524274), (21,2097123), (26,67108838), (27,134217696), (27,134217697), (26,67108839), (27,134217698), (24,16777202),
    (21,2097124), (21,2097125), (26,67108840), (26,67108841), (28,268435453), (27,134217699), (27,134217700), (27,134217701),
    (20,1048556), (24,16777203), (20,1048557), (21,2097126), (22,4194281), (21,2097127), (21,2097128), (23,8388595),
    (22,4194282), (22,4194283), (25,33554414), (25,33554415), (24,16777204), (24,16777205), (26,67108842), (23,8388596),
    (26,67108843), (27,134217702), (26,67108844), (26,67108845), (27,134217703), (27,134217704), (27,134217705), (27,134217706),
    (27,134217707), (28,268435454), (27,134217708), (27,134217709), (27,134217710), (27,134217711), (27,134217712), (26,67108846),
    (30,1073741823),
)


def _build_huffman_trie():
    root = {}
    for sym, (bl, code) in enumerate(HUFF_TABLE):
        node = root
        for shift in range(bl - 1, -1, -1):
            bit = (code >> shift) & 1
            if shift == 0:
                node[bit] = sym
            else:
                node = node.setdefault(bit, {})
    return root


HUFF_TRIE = _build_huffman_trie()


def huffman_decode(data):
    out = bytearray()
    node = HUFF_TRIE
    for byte in data:
        for shift in range(7, -1, -1):
            bit = (byte >> shift) & 1
            node = node[bit]
            if isinstance(node, int):
                if node == 256:
                    raise ValueError("EOS in Huffman data")
                out.append(node)
                node = HUFF_TRIE
    return bytes(out)


def _decode_int(buf, pos, prefix_bits):
    mask = (1 << prefix_bits) - 1
    val = buf[pos] & mask
    pos += 1
    if val < mask:
        return val, pos
    m = 0
    while True:
        if pos >= len(buf):
            raise ValueError("truncated HPACK int")
        b = buf[pos]
        pos += 1
        val += (b & 0x7F) << m
        if not (b & 0x80):
            return val, pos
        m += 7
        if m > 35:
            raise ValueError("HPACK int overflow")


def _decode_str(buf, pos):
    if pos >= len(buf):
        raise ValueError("truncated HPACK string")
    huff = bool(buf[pos] & 0x80)
    length, pos = _decode_int(buf, pos, 7)
    if pos + length > len(buf):
        raise ValueError("truncated HPACK string data")
    raw = buf[pos:pos + length]
    return (huffman_decode(raw) if huff else raw).decode("latin-1"), pos + length


class HPACKDecoder:
    def __init__(self, max_size=4096):
        self.max_size = max_size
        self.dynamic = deque()

    def _evict(self):
        size = sum(len(n) + len(v) + 32 for n, v in self.dynamic)
        while size > self.max_size and self.dynamic:
            n, v = self.dynamic.popleft()
            size -= len(n) + len(v) + 32

    def _get(self, index):
        # RFC 7541 Appendix A: HPACK indices are 1-based; STATIC_TABLE is 0-based.
        if index < 1:
            raise ValueError("HPACK index out of range: %d" % index)
        if index <= len(STATIC_TABLE):
            return STATIC_TABLE[index - 1]
        idx = index - len(STATIC_TABLE) - 1
        if idx >= len(self.dynamic):
            raise ValueError("HPACK index out of range: %d" % index)
        return self.dynamic[idx]

    def decode(self, block):
        out = []
        pos = 0
        n = len(block)
        while pos < n:
            b = block[pos]
            if b & 0x80:
                idx, pos = _decode_int(block, pos, 7)
                out.append(self._get(idx))
            elif b & 0x40:
                idx, pos = _decode_int(block, pos, 6)
                if idx:
                    name = self._get(idx)[0]
                else:
                    name, pos = _decode_str(block, pos)
                value, pos = _decode_str(block, pos)
                self.dynamic.appendleft((name, value))
                self._evict()
                out.append((name, value))
            elif b & 0x20:
                size, pos = _decode_int(block, pos, 5)
                self.max_size = size
                self._evict()
            else:
                idx, pos = _decode_int(block, pos, 4)
                if idx:
                    name = self._get(idx)[0]
                else:
                    name, pos = _decode_str(block, pos)
                value, pos = _decode_str(block, pos)
                out.append((name, value))
        return out


def _encode_int(val, prefix_bits, first_byte=0):
    mask = (1 << prefix_bits) - 1
    if val < mask:
        return bytes((first_byte | val,))
    out = bytearray((first_byte | mask,))
    val -= mask
    while val >= 128:
        out.append((val & 0x7F) | 0x80)
        val >>= 7
    out.append(val)
    return bytes(out)


def _encode_str(s):
    raw = s.encode("latin-1")
    return _encode_int(len(raw), 7) + raw


def hpack_encode(headers):
    """Encode headers without indexing; use static index 8 for ':status: 200'."""
    out = bytearray()
    for name, value in headers:
        if name == ":status" and value == "200":
            out.append(0x80 | 8)
        elif name == ":status" and value == "204":
            out.append(0x80 | 9)
        else:
            out.append(0x00)  # literal without indexing, new name
            out += _encode_str(name)
            out += _encode_str(value)
    return bytes(out)


# ---------------------------------------------------------------- HTTP/2 transport
def _read_exact(sock, n):
    chunks = []
    left = n
    while left:
        chunk = sock.recv(min(left, 65536))
        if not chunk:
            raise EOFError("connection closed")
        chunks.append(chunk)
        left -= len(chunk)
    return b"".join(chunks)


def _send_frame(sock, lock, ftype, flags, sid, payload=b""):
    hdr = struct.pack(">I", len(payload))[1:] + bytes((ftype, flags)) + struct.pack(">I", sid & 0x7FFFFFFF)
    with lock:
        sock.sendall(hdr + payload)


class Stream:
    def __init__(self, conn, sid):
        self.conn = conn
        self.sid = sid
        self.headers = {}
        self.msgs = queue.Queue()
        self._buf = bytearray()
        self._req_done = False
        self.req_end_stream = False
        self.cancelled = False
        self.send_window = DEFAULT_WINDOW
        self.recv_window = DEFAULT_WINDOW
        self.header_fragment = bytearray()

    def feed_data(self, data, end_stream):
        self._buf.extend(data)
        while len(self._buf) >= 5:
            length = struct.unpack_from(">I", self._buf, 1)[0]
            if len(self._buf) < 5 + length:
                break
            # compressed flag ignored (gRPC clients use 0)
            msg = bytes(self._buf[5:5 + length])
            del self._buf[:5 + length]
            self.msgs.put(msg)
        if end_stream:
            self._req_done = True
            self.msgs.put(None)

    def requests(self):
        while True:
            item = self.msgs.get()
            if item is None:
                return
            yield item


class Conn:
    def __init__(self, sock, server):
        self.sock = sock
        self.server = server
        self.lock = threading.Lock()
        self.dyn_cond = threading.Condition()
        self.closed = False
        self.decoder = HPACKDecoder()
        self.peer_max_frame = DEFAULT_MAX_FRAME
        self.conn_send_window = DEFAULT_WINDOW
        self.conn_recv_window = DEFAULT_WINDOW
        self.streams = {}
        self.last_sid = 0

    def send(self, ftype, flags, sid, payload=b""):
        _send_frame(self.sock, self.lock, ftype, flags, sid, payload)

    def send_data(self, stream, data):
        while data and not self.closed and not stream.cancelled:
            with self.dyn_cond:
                while (not self.closed and not stream.cancelled
                       and (stream.send_window <= 0 or self.conn_send_window <= 0)):
                    self.dyn_cond.wait(0.5)
            if self.closed or stream.cancelled:
                return
            chunk_len = min(len(data), stream.send_window, self.conn_send_window,
                            self.peer_max_frame, DEFAULT_MAX_FRAME)
            if chunk_len <= 0:
                continue
            chunk = data[:chunk_len]
            data = data[chunk_len:]
            self.send(DATA, 0, stream.sid, chunk)
            with self.dyn_cond:
                stream.send_window -= chunk_len
                self.conn_send_window -= chunk_len

    def run(self):
        try:
            self.sock.settimeout(None)
            preface = _read_exact(self.sock, len(PREFACE))
            if preface != PREFACE:
                return
            self.send(SETTINGS, 0, 0)
            while not self.closed:
                hdr = _read_exact(self.sock, 9)
                length = int.from_bytes(hdr[:3], "big")
                if length > MAX_FRAME_SIZE_LIMIT:
                    return
                ftype, flags, sid = hdr[3], hdr[4], struct.unpack(">I", hdr[5:])[0] & 0x7FFFFFFF
                payload = _read_exact(self.sock, length) if length else b""
                if ftype == SETTINGS:
                    if not (flags & FLAG_ACK):
                        self.send(SETTINGS, FLAG_ACK, 0)
                        for i in range(0, len(payload) - 5, 6):
                            k, v = struct.unpack_from(">HI", payload, i)
                            if k == SETTINGS_HEADER_TABLE_SIZE:
                                self.decoder.max_size = v
                            elif k == SETTINGS_INITIAL_WINDOW_SIZE:
                                delta = v - DEFAULT_WINDOW
                                for st in self.streams.values():
                                    st.send_window += delta
                                with self.dyn_cond:
                                    self.dyn_cond.notify_all()
                            elif k == SETTINGS_MAX_FRAME_SIZE:
                                self.peer_max_frame = min(max(v, DEFAULT_MAX_FRAME), MAX_FRAME_SIZE_LIMIT)
                elif ftype == PING:
                    if not (flags & FLAG_ACK):
                        self.send(PING, FLAG_ACK, 0, payload[:8])
                elif ftype == WINDOW_UPDATE:
                    inc = struct.unpack(">I", payload[:4])[0] & 0x7FFFFFFF if len(payload) >= 4 else 0
                    with self.dyn_cond:
                        if sid == 0:
                            self.conn_send_window += inc
                        elif sid in self.streams:
                            self.streams[sid].send_window += inc
                        self.dyn_cond.notify_all()
                elif ftype == RST_STREAM:
                    st = self.streams.get(sid)
                    if st:
                        st.cancelled = True
                        with self.dyn_cond:
                            self.dyn_cond.notify_all()
                elif ftype == GOAWAY:
                    for st in self.streams.values():
                        st.cancelled = True
                    with self.dyn_cond:
                        self.dyn_cond.notify_all()
                elif ftype in (HEADERS, CONTINUATION):
                    st = self.streams.get(sid)
                    if st is None and ftype == HEADERS:
                        self.last_sid = sid
                        st = Stream(self, sid)
                        self.streams[sid] = st
                    if st is None:
                        continue
                    if ftype == HEADERS:
                        st.req_end_stream = bool(flags & FLAG_END_STREAM)
                    frag = payload
                    if flags & FLAG_PADDED:
                        pad = frag[0]
                        frag = frag[1:len(frag) - pad]
                    if flags & FLAG_PRIORITY:
                        frag = frag[5:]
                    st.header_fragment.extend(frag)
                    if flags & FLAG_END_HEADERS:
                        block = bytes(st.header_fragment)
                        st.header_fragment.clear()
                        if len(block) > MAX_HEADER_BLOCK:
                            continue
                        try:
                            st.headers = dict(self.decoder.decode(block))
                        except Exception:
                            continue
                        if st.req_end_stream:
                            st._req_done = True
                            st.msgs.put(None)
                        threading.Thread(target=self._rpc, args=(st,), daemon=True).start()
                elif ftype == DATA:
                    st = self.streams.get(sid)
                    if st is not None:
                        pad = 0
                        body = payload
                        if flags & FLAG_PADDED:
                            pad = body[0]
                            body = body[1:len(body) - pad]
                        st.feed_data(body, bool(flags & FLAG_END_STREAM))
                        inc = len(payload)
                        if inc:
                            self.send(WINDOW_UPDATE, 0, 0, struct.pack(">I", inc))
                            self.send(WINDOW_UPDATE, 0, sid, struct.pack(">I", inc))
        except (EOFError, OSError, ConnectionResetError):
            pass
        finally:
            self.closed = True
            for st in self.streams.values():
                st.cancelled = True
            with self.dyn_cond:
                self.dyn_cond.notify_all()
            try:
                self.sock.close()
            except OSError:
                pass

    def _rpc(self, st):
        path = st.headers.get(":path", "")
        details = SimpleNamespace(method=path)
        handler = None
        for h in self.server.handlers:
            try:
                handler = h.service(details)
            except Exception:
                handler = None
            if handler is not None:
                break
        if handler is None:
            self._trailers(st, StatusCode.UNIMPLEMENTED, path)
            return
        self.send(HEADERS, FLAG_END_HEADERS, st.sid,
                  hpack_encode(((":status", "200"), ("content-type", "application/grpc"))))
        try:
            for msg in handler.handle(st.requests(), GenericRpcContext(st)):
                if isinstance(msg, (bytes, bytearray)):
                    frame = b"\x00" + struct.pack(">I", len(msg)) + bytes(msg)
                    self.send_data(st, frame)
            self._trailers(st, StatusCode.OK, "")
        except AbortError as e:
            self._trailers(st, e.code, e.detail)
        except Exception:
            self._trailers(st, StatusCode.INTERNAL, "server error")

    def _trailers(self, st, code, detail):
        if self.closed or st.cancelled:
            return
        # RFC 7540 8.1.2.1 / gRPC over HTTP/2: trailing HEADERS must not
        # repeat ':status' or 'content-type' from the initial response; strict
        # clients (e.g. console SDKs) reject pseudo-headers in trailers.
        hdrs = [("grpc-status", str(code))]
        if detail:
            hdrs.append(("grpc-message", detail[:512].encode("utf-8").decode("latin-1")))
        try:
            self.send(HEADERS, FLAG_END_STREAM | FLAG_END_HEADERS, st.sid, hpack_encode(hdrs))
        except OSError:
            pass


class Server:
    def __init__(self, executor=None, handlers=None, options=None):
        self.executor = executor
        self.handlers = list(handlers or [])
        self.options = dict(options or [])
        self._socks = []
        self._threads = []
        self.closed = False

    def add_insecure_port(self, addr):
        host, port = addr.rsplit(":", 1)
        port = int(port)
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind((host, port))
        s.listen(64)
        self._socks.append(s)
        return s.getsockname()[1]

    def start(self):
        for s in self._socks:
            t = threading.Thread(target=self._accept, args=(s,), daemon=True)
            t.start()
            self._threads.append(t)

    def _accept(self, s):
        while not self.closed:
            try:
                conn, _ = s.accept()
            except OSError:
                return
            threading.Thread(target=Conn(conn, self).run, daemon=True).start()

    def stop(self, grace=None):
        self.closed = True
        for s in self._socks:
            try:
                s.close()
            except OSError:
                pass


def server(executor=None, handlers=None, options=None):
    return Server(executor, handlers, options)
