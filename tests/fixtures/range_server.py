#!/usr/bin/env python3
"""Stdlib-only Range-capable HTTP/1.1 server for the Blood PC spike.

Serves one deterministic 8 MiB file at /file.bin, supports HEAD and
`Range: bytes=start-end`, and throttles body writes so a client can be killed
mid-transfer to prove resume. Logs every request with timestamps, the Range
header, and bytes sent so concurrency and resume ranges are auditable.

Usage: python tests/fixtures/range_server.py [--port 18080] [--delay-ms 10]
"""

import argparse
import hashlib
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SIZE = 8 * 1024 * 1024  # 8 MiB
DATA = b"".join(
    hashlib.sha256(i.to_bytes(8, "little")).digest() for i in range(SIZE // 32)
)
DATA_SHA256 = hashlib.sha256(DATA).hexdigest()

_log_lock = threading.Lock()


def log(msg: str) -> None:
    with _log_lock:
        print(f"{time.time():.3f} {msg}", flush=True)


class RangeHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "BloodSpikeRange/1.0"

    def log_message(self, fmt, *args):  # replace default stderr noise
        pass

    def _target(self):
        return self.path.split("?", 1)[0]

    def _not_found(self):
        self.send_response(404)
        self.send_header("Content-Length", "0")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

    def _send_head_fields(self, status: int, length: int, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        self.send_header("Connection", "close")
        for name, value in (extra or []):
            self.send_header(name, value)
        self.end_headers()

    def do_HEAD(self):
        started = time.time()
        if self._target() != "/file.bin":
            log(f"HEAD {self.path} -> 404")
            self._not_found()
            return
        log(f"HEAD /file.bin -> 200 Content-Length={SIZE}")
        self._send_head_fields(200, SIZE)
        self.close_connection = True

    def do_GET(self):
        started = time.time()
        if self._target() != "/file.bin":
            log(f"GET {self.path} -> 404")
            self._not_found()
            return
        rng = self.headers.get("Range")
        if rng is None:
            start, end = 0, SIZE - 1
            status = 200
            log(f"GET /file.bin (no Range) -> 200 bytes=0-{end}")
        else:
            parsed = self._parse_range(rng)
            if parsed is None:
                log(f"GET /file.bin Range={rng!r} -> 416")
                self._send_head_fields(416, 0, [("Content-Range", f"bytes */{SIZE}")])
                self.close_connection = True
                return
            start, end = parsed
            status = 206
            log(f"GET /file.bin Range={rng!r} -> 206 bytes={start}-{end} len={end - start + 1}")
        length = end - start + 1
        extra = []
        if status == 206:
            extra.append(("Content-Range", f"bytes {start}-{end}/{SIZE}"))
        self._send_head_fields(status, length, extra)
        sent = 0
        chunk = self.server.chunk_bytes
        delay = self.server.delay_ms / 1000.0
        try:
            pos = start
            while pos <= end:
                n = min(chunk, end - pos + 1)
                self.wfile.write(DATA[pos:pos + n])
                self.wfile.flush()
                pos += n
                sent += n
                if delay > 0:
                    time.sleep(delay)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            log(f"GET /file.bin bytes={start}-{end} ABORTED after {sent}/{length} bytes "
                f"in {time.time() - started:.3f}s")
            self.close_connection = True
            return
        log(f"GET /file.bin bytes={start}-{end} DONE sent={sent}/{length} "
            f"in {time.time() - started:.3f}s")
        self.close_connection = True

    @staticmethod
    def _parse_range(value: str):
        value = value.strip()
        if not value.startswith("bytes="):
            return None
        spec = value[len("bytes="):].split(",", 1)[0].strip()
        if "-" not in spec:
            return None
        a, b = spec.split("-", 1)
        try:
            if a == "":
                # suffix range: last N bytes
                n = int(b)
                if n <= 0:
                    return None
                start = max(0, SIZE - n)
                end = SIZE - 1
            else:
                start = int(a)
                end = int(b) if b != "" else SIZE - 1
        except ValueError:
            return None
        if start < 0 or start >= SIZE or end < start:
            return None
        end = min(end, SIZE - 1)
        return start, end


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, addr, handler, chunk_bytes: int, delay_ms: int):
        super().__init__(addr, handler)
        self.chunk_bytes = chunk_bytes
        self.delay_ms = delay_ms


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=18080)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--chunk-bytes", type=int, default=16384)
    ap.add_argument("--delay-ms", type=int, default=10)
    args = ap.parse_args()
    if args.port < 18080 or args.port > 65535:
        ap.error("--port must be in 18080..=65535")
    srv = Server((args.host, args.port), RangeHandler, args.chunk_bytes, args.delay_ms)
    log(f"serving {SIZE} bytes at http://{args.host}:{args.port}/file.bin "
        f"sha256={DATA_SHA256} chunk={args.chunk_bytes} delay_ms={args.delay_ms}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main()
