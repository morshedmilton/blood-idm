#!/usr/bin/env python3
"""PD gate e2e driver orchestrator (scaffold)."""
import argparse
import hashlib
import http.client
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

PATTERN_SIZE = 1 << 20
PATTERN = hashlib.shake_256(b"blood-idm-pd-gate-pattern-v1").digest(PATTERN_SIZE)
DEST_REL = os.path.join("BloodIDM", "Other", "gate.bin")


def safe_under(base: str, path: str) -> str:
    rb = os.path.realpath(base)
    rp = os.path.realpath(path)
    if os.path.commonpath([rb, rp]) != rb:
        raise ValueError("path escapes allowed directory")
    return rp


def expected_sha256(total: int) -> str:
    h = hashlib.sha256()
    left = total
    while left > 0:
        n = min(PATTERN_SIZE, left)
        h.update(PATTERN[:n])
        left -= n
    return h.hexdigest()


def file_sha256(path: str, root: str) -> str:
    rp = safe_under(root, path)
    h = hashlib.sha256()
    with open(rp, "rb") as f:
        while True:
            b = f.read(1 << 20)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


class FixtureState:
    def __init__(self, total: int, rate_bps: float):
        self.total = total
        self.rate_bps = rate_bps
        self.lock = threading.Lock()
        self.next_free = time.monotonic()
        self.active = 0
        self.max_active = 0
        self.bytes_sent = 0
        self.requests = []
        self.aborted = 0
        self.total_requests = 0

    def reserve(self, nbytes: int) -> float:
        with self.lock:
            now = time.monotonic()
            start = max(now, self.next_free)
            self.next_free = start + (nbytes / self.rate_bps) if self.rate_bps > 0 else now
            return max(0.0, start - now)

    def begin_request(self):
        with self.lock:
            self.active += 1
            self.max_active = max(self.max_active, self.active)
            self.total_requests += 1

    def end_request(self):
        with self.lock:
            self.active -= 1

    def add_sent(self, nbytes: int):
        with self.lock:
            self.bytes_sent += nbytes

    def add_request(self, path, rng, status, sent, aborted):
        with self.lock:
            self.requests.append({"path": path, "range": rng, "status": status, "sent": sent, "aborted": aborted})
            if aborted:
                self.aborted += 1

    def snapshot(self):
        with self.lock:
            return {
                "total_requests": self.total_requests,
                "active": self.active,
                "max_active": self.max_active,
                "bytes_sent": self.bytes_sent,
                "aborted": self.aborted,
                "requests": list(self.requests),
            }


class FixtureHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _range(self, rng, total):
        if rng is None:
            return 0, total - 1, 200
        val = rng.strip()
        if not val.lower().startswith("bytes="):
            return None
        spec = val[6:].split(",", 1)[0].strip()
        if "-" not in spec:
            return None
        a, b = spec.split("-", 1)
        try:
            if a == "":
                suffix = int(b)
                if suffix <= 0:
                    return None
                start = max(0, total - suffix)
                end = total - 1
            else:
                start = int(a)
                end = int(b) if b != "" else total - 1
        except ValueError:
            return None
        if start < 0 or start >= total or end < start:
            return None
        return start, min(end, total - 1), 206

    def do_HEAD(self):
        self.do_GET(head_only=True)

    def do_GET(self, head_only=False):
        st: FixtureState = self.server.fixture
        st.begin_request()
        sent = 0
        aborted = False
        status = 500
        rng = self.headers.get("Range")
        parsed = self._range(rng, st.total)
        try:
            if parsed is None:
                status = 416
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{st.total}")
                self.send_header("Content-Length", "0")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True
                return
            start, end, status = parsed
            length = end - start + 1
            self.send_response(status)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("ETag", "gate-v1")
            if status == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{st.total}")
            self.send_header("Content-Length", str(length))
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            if head_only:
                return
            pos = start
            remaining = length
            while remaining > 0:
                off = pos % PATTERN_SIZE
                n = min(65536, remaining, PATTERN_SIZE - off)
                wait = st.reserve(n)
                if wait > 0:
                    time.sleep(wait)
                chunk = PATTERN[off:off + n]
                try:
                    self.wfile.write(chunk)
                    self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                    aborted = True
                    break
                sent += n
                st.add_sent(n)
                pos += n
                remaining -= n
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            aborted = True
        finally:
            st.add_request(self.path.split("?", 1)[0], rng, status, sent, aborted)
            st.end_request()


class FixtureServer:
    def __init__(self, total: int, rate_bps: float):
        self.state = FixtureState(total, rate_bps)
        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        self.httpd.daemon_threads = True
        self.httpd.fixture = self.state
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        self.thread.start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Driver:
    def __init__(self, exe: str, root: str, index: int):
        self.exe = os.path.realpath(exe)
        self.root = os.path.realpath(root)
        self.data_dir = os.path.join(self.root, "data")
        self.downloads_dir = os.path.join(self.root, "downloads")
        self.ui_root = os.path.join(self.root, "ui")
        self.marker = os.path.join(self.root, f"marker-{index}.json")
        os.makedirs(self.data_dir, exist_ok=True)
        os.makedirs(self.downloads_dir, exist_ok=True)
        os.makedirs(self.ui_root, exist_ok=True)
        if os.path.exists(self.marker):
            os.remove(self.marker)
        self.proc = subprocess.Popen(
            [self.exe, self.data_dir, self.downloads_dir, self.ui_root, self.marker],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        self.port = None
        self.token = None
        self._wait_ready()

    def _read_desc(self):
        p = os.path.join(self.data_dir, "api.json")
        try:
            with open(p, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def _wait_ready(self, timeout=20.0):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            if self.proc.poll() is not None:
                out, err = self.proc.communicate()
                raise RuntimeError(f"driver exited before ready rc={self.proc.returncode} out={out!r} err={err!r}")
            d = self._read_desc()
            if d and d.get("pid") == self.proc.pid and isinstance(d.get("port"), int) and len(str(d.get("token", ""))) == 64:
                self.port = d["port"]
                self.token = d["token"]
                try:
                    st, obj = self.rpc("ping", {})
                    if st == 200 and "result" in obj:
                        return
                except Exception as e:
                    last = e
            time.sleep(0.02)
        raise RuntimeError(f"driver not ready: {last}")

    def rpc(self, method, params=None, timeout=15.0):
        body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=timeout)
        try:
            conn.request("POST", "/rpc", body=body, headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "Origin": f"http://127.0.0.1:{self.port}",
            })
            resp = conn.getresponse()
            raw = resp.read()
            return resp.status, json.loads(raw.decode("utf-8"))
        finally:
            conn.close()

    def call(self, method, params=None, timeout=15.0):
        st, obj = self.rpc(method, params, timeout)
        if st != 200 or "error" in obj:
            raise RuntimeError(f"rpc {method} failed http={st} obj={obj}")
        return obj["result"]

    def read_marker(self):
        try:
            with open(self.marker, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def wait_marker_exit(self, timeout=120.0):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.proc.poll() is not None:
                break
            time.sleep(0.05)
        if self.proc.poll() is None:
            self.proc.kill()
            self.proc.wait()
            raise RuntimeError("driver timed out waiting for terminal job")
        out, err = self.proc.communicate()
        return self.read_marker(), self.proc.returncode, out, err

    def kill(self):
        self.proc.kill()
        try:
            self.proc.wait(timeout=5)
        except Exception:
            pass
        try:
            return self.proc.communicate(timeout=1)
        except Exception:
            return "", ""

    def close(self):
        if self.proc.poll() is None:
            self.proc.kill()
            try:
                self.proc.wait(timeout=5)
            except Exception:
                pass
        try:
            self.proc.communicate(timeout=1)
        except Exception:
            pass


def seg_len(s):
    end = s.get("end")
    if end is None:
        return None
    return end - s["start"] + 1


def poll_details(drv, job_id, timeout, on_tick):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if drv.proc.poll() is not None:
            return
        try:
            det = drv.call("job.details", {"jobId": job_id})
            on_tick(det)
        except Exception:
            if drv.proc.poll() is not None:
                return
        time.sleep(0.05)


def wait_complete_with_details(drv, job_id, timeout, observed):
    def tick(det):
        segs = det["details"]["segments"]
        observed["samples"] += 1
        if len(segs) > observed["max_segments"]:
            observed["max_segments"] = len(segs)
            observed["snapshot"] = segs
            lens = [seg_len(s) for s in segs if seg_len(s) is not None]
            observed["min_len"] = min(lens) if lens else None
            observed["max_len"] = max(lens) if lens else None
            observed["all_ge_mib"] = bool(lens) and all(x >= (1 << 20) for x in lens)
        job = det["job"]
        observed["last_state"] = job["state"]
        observed["last_downloaded"] = job["bytesDone"]
        observed["max_conn"] = det["details"]["maxConnections"]
    poll_details(drv, job_id, timeout, tick)
    return drv.wait_marker_exit(timeout=timeout)


def wait_state(drv, job_id, want_state, timeout, interval=0.01):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        res = drv.call("job.status", {"jobId": job_id})
        job = res["job"]
        if job["state"] == want_state:
            return job, time.monotonic()
        time.sleep(interval)
    raise RuntimeError(f"state {want_state} not reached within {timeout}s")


def setup_job(drv: Driver, fixture_port: int, scheme="http", start=True, max_conn=16, url_path="/gate.bin", speed_cap=None):
    drv.call("settings.set", {"values": {"general.max_connections": max_conn}})
    url = f"{scheme}://127.0.0.1:{fixture_port}{url_path}"
    res = drv.call("download.add", {"url": url, "start": start})
    jid = res["jobId"]
    if speed_cap is not None:
        drv.call("job.set_limits", {"jobId": jid, "speedCapBps": speed_cap, "maxConnections": max_conn})
    if not start:
        drv.call("queue.start", {"queue": "Main"})
    return jid, url


def verify_output(root: str, total: int, exp_sha: str):
    path = safe_under(root, os.path.join(root, "downloads", DEST_REL))
    exists = os.path.exists(path)
    size = os.path.getsize(path) if exists else -1
    sha = file_sha256(path, root) if exists else None
    return {
        "path": path,
        "exists": exists,
        "size": size,
        "size_ok": size == total,
        "sha256": sha,
        "sha_ok": sha == exp_sha,
    }


def diff_stats(before, after):
    return {
        "requests": after["total_requests"] - before["total_requests"],
        "bytes_sent": after["bytes_sent"] - before["bytes_sent"],
        "max_active": after["max_active"],
        "aborted": after["aborted"] - before["aborted"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("exe")
    ap.add_argument("--size", type=int, default=1 << 30)
    ap.add_argument("--rate-mib", type=float, default=48.0)
    ap.add_argument("--speed-cap-mib", type=float, default=32.0)
    ap.add_argument("--min-segments", type=int, default=16)
    ap.add_argument("--keep", action="store_true")
    ap.add_argument("--skip-https", action="store_true")
    args = ap.parse_args()

    exe = os.path.realpath(args.exe)
    total = args.size
    rate_bps = args.rate_mib * 1024 * 1024
    cap_bps = int(args.speed_cap_mib * 1024 * 1024)
    root = tempfile.mkdtemp(prefix="blood-pd-gate-")
    server = FixtureServer(total, rate_bps)
    exp_sha = expected_sha256(total)
    started = time.time()
    results = []
    errors = []

    def log(s=""):
        print(s, flush=True)

    log("# PD gate evidence (engine-spec / AGENT.md §3)")
    log()
    log(f"- Date (UTC): {time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime())}")
    log(f"- Host: {os.name} {sys.platform}; Python {sys.version.split()[0]}")
    log(f"- Driver: `{exe}` (built by `scripts\\pd-gate.cmd`) via `scripts\\native.cmd build engine.gate.main -o build\\pd_gate.exe`")
    log(f"- Fixture: Python stdlib ThreadingHTTPServer on 127.0.0.1:{server.port}, deterministic 1 MiB SHAKE-256 pattern, total {total} bytes, global rate {args.rate_mib} MiB/s")
    log(f"- Expected SHA-256: `{exp_sha}`")
    log("- Per scenario: real `bloodidm.queue.boot` + `bloodidm.api.serve` + `download.add` over local JSON-RPC + `bloodidm.queue.run_engine` + `bloodidm.transfer.run`.")
    log(f"- Reproduce: `MSYS_NO_PATHCONV=1 cmd /c \"scripts\\pd-gate.cmd\"` (builds driver, runs `python tests\\pd_gate.py build\\pd_gate.exe` with size={total}, rate={args.rate_mib} MiB/s, speed-cap={args.speed_cap_mib} MiB/s, min-segments={args.min_segments}; stdout is this file).")
    log()
    if total != (1 << 30):
        log(f"> NOTE: non-default size {total} bytes (default PD gate is 1 GiB = 1073741824).")
        log()

    try:
        if not args.skip_https:
            log("## HTTPS attempt (required by PD gate)")
            log()
            hroot = os.path.join(root, "https-attempt")
            os.makedirs(hroot, exist_ok=True)
            hd = None
            try:
                hd = Driver(exe, hroot, 1)
                jid, url = setup_job(hd, server.port, scheme="https", start=True)
                log(f"- URL `{url}`; jobId `{jid}`; `download.add start=true` over local JSON-RPC.")
                time.sleep(3.0)
                stjob = hd.call("job.status", {"jobId": jid})["job"]
                fsnap = server.state.snapshot()
                log(f"- After 3 s: job state=`{stjob['state']}`, bytesDone={stjob['bytesDone']}, error=`{stjob.get('error')}`; fixture requests so far={fsnap['total_requests']} (must stay 0: no plaintext downgrade).")
                try:
                    marker, rc, out, err = hd.wait_marker_exit(5)
                    log(f"- Driver exited rc={rc}; marker=`{marker}`")
                except Exception as e:
                    log(f"- No terminal job state: {e}")
                log("- Engine fails closed before TLS: `engine/protocols/http.blood:1090` returns `ProtoError.Tls { reason: \"https is not supported in this build\" }`.")
                log("- Per engine-spec §3.3.4/§3.5, `ProtoError.Tls` is retried with backoff (transient network, never downgraded to plaintext), so the job stays non-terminal.")
                log("- pkg/tls is not wired into `bloodidm.http` (no TLS wrap of the engine Conn); HTTPS gate cannot run in this build. Explicit gap, not a pass.")
                log()
                results.append({"name": "https", "ok": False, "expected_gap": True, "detail": f"state={stjob['state']} bytesDone={stjob['bytesDone']} fixture_requests={fsnap['total_requests']}"})
            except Exception as e:
                log(f"- HTTPS attempt error: {e}")
                log()
                results.append({"name": "https", "ok": False, "expected_gap": True, "detail": str(e)})
            finally:
                if hd:
                    hd.close()

        log("## Scenario 1: fresh download, 16 connections/segments")
        log()
        froot = os.path.join(root, "full")
        os.makedirs(froot, exist_ok=True)
        fd = Driver(exe, froot, 1)
        try:
            before = server.state.snapshot()
            obs = {"samples": 0, "max_segments": 0, "snapshot": [], "min_len": None, "max_len": None, "all_ge_mib": False, "last_state": None, "last_downloaded": 0}
            t0 = time.monotonic()
            jid, url = setup_job(fd, server.port, scheme="http", start=True, max_conn=16)
            marker, rc, out, err = wait_complete_with_details(fd, jid, 120.0, obs)
            elapsed = time.monotonic() - t0
            after = server.state.snapshot()
            dstat = diff_stats(before, after)
            ver = verify_output(froot, total, exp_sha)
            ok = bool(marker and marker.get("state") == "complete" and rc == 0 and ver["size_ok"] and ver["sha_ok"] and obs["max_segments"] >= args.min_segments)
            if obs["max_segments"] < args.min_segments:
                errors.append(f"full: only {obs['max_segments']} segments observed in job.details (need {args.min_segments})")
            if not (ver["size_ok"] and ver["sha_ok"]):
                errors.append(f"full: output verify failed size={ver['size']} sha_ok={ver['sha_ok']}")
            log(f"- jobId `{jid}`, URL `{url}`; `settings.set general.max_connections=16`; `download.add start=true`.")
            log(f"- Elapsed {elapsed:.3f} s; marker=`{marker}`; driver rc={rc}")
            log(f"- Output `{ver['path']}` size={ver['size']} (ok={ver['size_ok']}); SHA-256 `{ver['sha256']}` (match={ver['sha_ok']})")
            log(f"- job.details polling: samples={obs['samples']}, max_segments={obs['max_segments']}, min_len={obs['min_len']}, max_len={obs['max_len']}, all_ge_1MiB={obs['all_ge_mib']}, job_max_connections={obs.get('max_conn')}")
            if obs["snapshot"]:
                log(f"- Segment snapshot: `{json.dumps(obs['snapshot'])}`")
            log(f"- Fixture stats: requests={dstat['requests']}, bytes_sent={dstat['bytes_sent']}, max_concurrent_connections={dstat['max_active']}, aborted={dstat['aborted']}")
            rngs = [r.get("range") for r in after["requests"] if r.get("range")]
            log(f"- Range requests seen ({len(rngs)}): `{rngs[:40]}`")
            log()
            results.append({"name": "full", "ok": ok, "elapsed": elapsed, "max_segments": obs["max_segments"], "min_len": obs["min_len"], "all_ge_mib": obs["all_ge_mib"], "stats": dstat, "verify": ver, "marker": marker})
            if not ok:
                errors.append("full scenario failed")
        finally:
            fd.close()

        log("## Scenario 2: resume after killing the engine mid-transfer")
        log()
        rroot = os.path.join(root, "resume")
        os.makedirs(rroot, exist_ok=True)
        rd = Driver(exe, rroot, 1)
        killed_downloaded = 0
        kill_target = max(1024 * 1024, total // 4)
        try:
            before = server.state.snapshot()
            jid, url = setup_job(rd, server.port, scheme="http", start=True, max_conn=16)
            t0 = time.monotonic()
            last = None
            while time.monotonic() - t0 < 60 and rd.proc.poll() is None:
                last = rd.call("job.status", {"jobId": jid})
                if last["job"]["bytesDone"] >= kill_target:
                    break
                time.sleep(0.01)
            killed_downloaded = last["job"]["bytesDone"]
            rd.kill()
            after_kill = server.state.snapshot()
            st_kill = diff_stats(before, after_kill)
            mid = server.state.snapshot()
            log(f"- Run 1: jobId `{jid}`, killed at bytesDone={killed_downloaded} after {time.monotonic() - t0:.3f} s; fixture bytes_sent={st_kill['bytes_sent']}, requests={st_kill['requests']}.")
        finally:
            rd.close()
        rd2 = Driver(exe, rroot, 2)
        try:
            boot_status = rd2.call("job.status", {"jobId": jid})
            boot_state = boot_status["job"]["state"]
            boot_done = boot_status["job"]["bytesDone"]
            log(f"- Restart: boot state `{boot_state}`, bytesDone={boot_done}; `job.resume` issued.")
            t1 = time.monotonic()
            rd2.call("job.resume", {"jobId": jid})
            obs2 = {"samples": 0, "max_segments": 0, "snapshot": [], "min_len": None, "max_len": None, "all_ge_mib": False, "last_state": None, "last_downloaded": 0}
            marker2, rc2, out2, err2 = wait_complete_with_details(rd2, jid, 120.0, obs2)
            elapsed2 = time.monotonic() - t1
            after2 = server.state.snapshot()
            post = diff_stats(mid, after2)
            ver2 = verify_output(rroot, total, exp_sha)
            ok = bool(boot_state == "paused" and marker2 and marker2.get("state") == "complete" and rc2 == 0 and ver2["size_ok"] and ver2["sha_ok"])
            if not ok:
                errors.append(f"resume: boot_state={boot_state} marker={marker2} verify={ver2}")
            log(f"- Resume elapsed {elapsed2:.3f} s; marker=`{marker2}`; rc={rc2}")
            log(f"- Output `{ver2['path']}` size={ver2['size']} (ok={ver2['size_ok']}); SHA-256 match={ver2['sha_ok']}")
            log(f"- After restart: fixture requests={post['requests']}, bytes_sent={post['bytes_sent']} (expected remaining ~{total - killed_downloaded}; extra/overhead={post['bytes_sent'] - (total - killed_downloaded)}), max_concurrent={post['max_active']}")
            log()
            results.append({"name": "resume", "ok": ok, "killed_downloaded": killed_downloaded, "elapsed": elapsed2, "boot_state": boot_state, "post_stats": post, "verify": ver2, "marker": marker2})
        finally:
            rd2.close()

        log("## Scenario 3: pause mid-transfer then resume")
        log()
        proot = os.path.join(root, "pause")
        os.makedirs(proot, exist_ok=True)
        pd = Driver(exe, proot, 1)
        try:
            before = server.state.snapshot()
            jid, url = setup_job(pd, server.port, scheme="http", start=True, max_conn=16)
            t0 = time.monotonic()
            pause_target = max(1024 * 1024, total // 8)
            last = None
            while time.monotonic() - t0 < 60 and pd.proc.poll() is None:
                last = pd.call("job.status", {"jobId": jid})
                if last["job"]["bytesDone"] >= pause_target:
                    break
                time.sleep(0.01)
            pre_pause_done = last["job"]["bytesDone"]
            tp = time.monotonic()
            pd.call("job.pause", {"jobId": jid})
            pjob, t_paused = wait_state(pd, jid, "paused", 2.0, 0.005)
            pause_ms = (t_paused - tp) * 1000.0
            paused_done = pjob["bytesDone"]
            time.sleep(0.5)
            after_pause = pd.call("job.status", {"jobId": jid})["job"]
            tr = time.monotonic()
            pd.call("job.resume", {"jobId": jid})
            obs3 = {"samples": 0, "max_segments": 0, "snapshot": [], "min_len": None, "max_len": None, "all_ge_mib": False, "last_state": None, "last_downloaded": 0}
            marker3, rc3, out3, err3 = wait_complete_with_details(pd, jid, 120.0, obs3)
            elapsed_after_resume = time.monotonic() - tr
            after = server.state.snapshot()
            dstat = diff_stats(before, after)
            ver3 = verify_output(proot, total, exp_sha)
            ok = bool(marker3 and marker3.get("state") == "complete" and rc3 == 0 and ver3["size_ok"] and ver3["sha_ok"] and after_pause["state"] == "paused")
            if not ok:
                errors.append(f"pause: marker={marker3} verify={ver3} after_pause={after_pause['state']}")
            log(f"- jobId `{jid}`; pause target bytesDone={pre_pause_done}; `job.pause` → paused after {pause_ms:.1f} ms (paused bytesDone={paused_done}); still `{after_pause['state']}` after 0.5 s")
            log(f"- `job.resume` → complete in {elapsed_after_resume:.3f} s; marker=`{marker3}`; rc={rc3}")
            log(f"- Output `{ver3['path']}` size={ver3['size']} (ok={ver3['size_ok']}); SHA-256 match={ver3['sha_ok']}")
            log(f"- Fixture stats: requests={dstat['requests']}, bytes_sent={dstat['bytes_sent']} (file {total}; extra={dstat['bytes_sent'] - total}), max_concurrent={dstat['max_active']}")
            log()
            results.append({"name": "pause_resume", "ok": ok, "pause_ms": pause_ms, "pre_pause_done": pre_pause_done, "paused_done": paused_done, "elapsed_after_resume": elapsed_after_resume, "stats": dstat, "verify": ver3, "marker": marker3})
        finally:
            pd.close()

        log("## Scenario 4: per-job speed cap via job.set_limits")
        log()
        sroot = os.path.join(root, "speed")
        os.makedirs(sroot, exist_ok=True)
        sd = Driver(exe, sroot, 1)
        try:
            before = server.state.snapshot()
            jid, url = setup_job(sd, server.port, scheme="http", start=False, max_conn=16, speed_cap=cap_bps)
            t0 = time.monotonic()
            obs4 = {"samples": 0, "max_segments": 0, "snapshot": [], "min_len": None, "max_len": None, "all_ge_mib": False, "last_state": None, "last_downloaded": 0}
            max_speed_seen = 0
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline and sd.proc.poll() is None:
                try:
                    det = sd.call("job.details", {"jobId": jid})
                    segs = det["details"]["segments"]
                    if len(segs) > obs4["max_segments"]:
                        obs4["max_segments"] = len(segs)
                        obs4["snapshot"] = segs
                        lens = [seg_len(s) for s in segs if seg_len(s) is not None]
                        obs4["min_len"] = min(lens) if lens else None
                        obs4["all_ge_mib"] = bool(lens) and all(x >= (1 << 20) for x in lens)
                    sp = det["job"]["speedBps"]
                    max_speed_seen = max(max_speed_seen, sp)
                except Exception:
                    pass
                time.sleep(0.1)
            elapsed = time.monotonic() - t0
            if sd.proc.poll() is None:
                sd.proc.kill()
                sd.proc.wait()
                raise RuntimeError("speed scenario timed out")
            out4, err4 = sd.proc.communicate()
            marker4 = sd.read_marker()
            after = server.state.snapshot()
            dstat = diff_stats(before, after)
            ver4 = verify_output(sroot, total, exp_sha)
            rate = total / elapsed if elapsed > 0 else 0
            expected_min = (total - (1 << 16)) / cap_bps
            ok = bool(marker4 and marker4.get("state") == "complete" and ver4["size_ok"] and ver4["sha_ok"] and elapsed >= expected_min * 0.98 and rate <= cap_bps + 65536)
            if not ok:
                errors.append(f"speed: elapsed={elapsed} expected_min={expected_min} rate={rate} cap={cap_bps} marker={marker4} verify={ver4}")
            log(f"- jobId `{jid}`; `download.add start=false`, `job.set_limits speedCapBps={cap_bps} maxConnections=16`, `queue.start Main`")
            log(f"- Elapsed {elapsed:.3f} s; expected min (total−64KiB)/cap = {expected_min:.3f} s; avg rate={rate:.0f} B/s; bound cap+64KiB={cap_bps + 65536}; max speedBps={max_speed_seen}")
            log(f"- Output `{ver4['path']}` size={ver4['size']} (ok={ver4['size_ok']}); SHA-256 match={ver4['sha_ok']}; marker=`{marker4}`")
            log(f"- Fixture stats: requests={dstat['requests']}, bytes_sent={dstat['bytes_sent']}, max_concurrent={dstat['max_active']}")
            log()
            results.append({"name": "speed", "ok": ok, "elapsed": elapsed, "rate": rate, "cap": cap_bps, "expected_min": expected_min, "max_speed_seen": max_speed_seen, "max_segments": obs4["max_segments"], "stats": dstat, "verify": ver4, "marker": marker4})
        finally:
            sd.close()

    except Exception as e:
        errors.append(f"gate exception: {e}")
        log(f"\n**Gate exception:** `{e}`\n")
    finally:
        try:
            server.close()
        except Exception:
            pass
        if not args.keep:
            shutil.rmtree(root, ignore_errors=True)
        else:
            log(f"- Temp artifacts kept at `{root}`")

    log("## Summary")
    log()
    for r in results:
        log(f"- `{r['name']}`: {'PASS' if r.get('ok') else ('GAP' if r.get('expected_gap') else 'FAIL')} — {json.dumps({k: v for k, v in r.items() if k not in ('verify', 'marker', 'stats', 'post_stats')}, default=str)}")
    log()
    if errors:
        log("### Errors")
        for e in errors:
            log(f"- {e}")
        log()
    overall = not errors and all(r.get("ok") for r in results if not r.get("expected_gap"))
    log(f"**Overall HTTP gate: {'PASS' if overall else 'FAIL'}** (HTTPS gate: documented gap; see above)")
    log()
    log(f"- Total wall time: {time.time() - started:.1f} s")
    return 0 if overall else 1


if __name__ == "__main__":
    sys.exit(main())
