#!/usr/bin/env python3
"""G4 Subtask B probes: TLS 1.2-only server, TLS 1.3 session resumption, HTTPS_PROXY ignoring.
Runs the real gate engine (build/pd_gate-g4.exe) against local fixtures and records
server-side observations. Read-only probe; does not weaken any gate threshold."""
import importlib.util, json, os, socket, ssl, sys, tempfile, threading, time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('pd_gate', os.path.join(HERE, 'tests', 'pd_gate.py'))
pg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pg)

CA = os.path.join(HERE, 'tests', 'fixtures', 'tls', 'ca.pem')
CERT = os.path.join(HERE, 'tests', 'fixtures', 'tls', 'server-chain.pem')
KEY = os.path.join(HERE, 'tests', 'fixtures', 'tls', 'server.key')


class RecordingHTTPServer(pg.http.server.ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, addr, handler, state):
        self.fixture = state
        self.lock = threading.Lock()
        self.tls_records = []
        self.tls_errors = []
        super().__init__(addr, handler)
    def get_request(self):
        try:
            conn, addr = self.socket.accept()
        except ssl.SSLError as e:
            with self.lock:
                self.tls_errors.append(f'{type(e).__name__}: {e}')
            raise
        try:
            rec = {'reused': bool(getattr(conn, 'session_reused', False)),
                   'version': conn.version() if hasattr(conn, 'version') else None}
        except Exception as e:
            rec = {'reused': None, 'version': None, 'inspect_error': str(e)}
        with self.lock:
            self.tls_records.append(rec)
        conn.settimeout(self.timeout)
        return conn, addr


class ProbeServer:
    def __init__(self, total, rate_bps, max_version=None, min_version=None):
        self.state = pg.FixtureState(total, rate_bps)
        self.httpd = RecordingHTTPServer(('127.0.0.1', 0), pg.FixtureHandler, self.state)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(CERT, KEY)
        if max_version is not None: ctx.maximum_version = max_version
        if min_version is not None: ctx.minimum_version = min_version
        self.httpd.socket = ctx.wrap_socket(self.httpd.socket, server_side=True)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, kwargs={'poll_interval': 0.05}, daemon=True)
        self.thread.start()
    def tls_records(self):
        with self.httpd.lock: return list(self.httpd.tls_records)
    def tls_errors(self):
        with self.httpd.lock: return list(self.httpd.tls_errors)
    def close(self):
        self.httpd.shutdown(); self.httpd.server_close()


class ProxyRecorder:
    def __init__(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind(('127.0.0.1', 0))
        self.sock.listen(16)
        self.sock.settimeout(0.2)
        self.port = self.sock.getsockname()[1]
        self.connections = []
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()
    def _run(self):
        while not self.stop.is_set():
            try:
                conn, addr = self.sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            data = b''
            try:
                conn.settimeout(0.5)
                data = conn.recv(4096)
                conn.sendall(b'HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
            except Exception:
                pass
            finally:
                try: conn.close()
                except Exception: pass
            self.connections.append({'from': list(addr), 'first_bytes': data.decode('latin1')})
    def close(self):
        self.stop.set()
        try: self.sock.close()
        except Exception: pass
        self.thread.join(timeout=2)


def python_tls_get(port, ctx, session=None):
    raw = socket.create_connection(('127.0.0.1', port), timeout=10)
    s = ctx.wrap_socket(raw, server_hostname='127.0.0.1', session=session)
    s.sendall(b'GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n')
    n = 0
    while True:
        b = s.recv(65536)
        if not b: break
        n += len(b)
    sess = s.session
    s.close()
    return sess, n


def main():
    def find_file(root, name):
        for dirpath, _dirs, files in os.walk(root):
            if name in files: return os.path.join(dirpath, name)
        return None
    exe = os.path.realpath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'build', 'pd_gate-g4.exe'))
    out = {'exe': exe, 'probes': {}}
    env = {'BLOODIDM_TLS_ROOT_PEM': CA}
    # Probe 1: TLS 1.2-only server; engine must not downgrade to plaintext or complete.
    srv12 = ProbeServer(1024 * 1024, 48 * 1024 * 1024, max_version=ssl.TLSVersion.TLSv1_2)
    d = None
    try:
        d = pg.Driver(exe, tempfile.mkdtemp(prefix='blood-g4-tls12-'), 1, env_extra=env)
        jid, url = pg.setup_job(d, srv12.port, scheme='https', start=True, max_conn=1, url_path='/tls12.bin')
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline and len(srv12.tls_errors()) < 2:
            time.sleep(0.05)
        time.sleep(0.2)
        st = d.call('job.status', {'jobId': jid})
        snap_mid = srv12.state.snapshot()
        errs = srv12.tls_errors()
        canc = d.call('job.cancel', {'jobId': jid})
        try:
            marker, rc, _out, _err = d.wait_marker_exit(timeout=10)
        except Exception as e:
            marker, rc = {'wait_error': str(e)}, None
        snap_after = srv12.state.snapshot()
        out['probes']['tls12_only'] = {
            'url': url, 'job_state_before_cancel': st, 'job_marker': marker, 'driver_rc': rc,
            'tls_errors': errs, 'tls_records': srv12.tls_records(),
            'fixture_before_cancel': snap_mid, 'fixture_after_cancel': snap_after,
            'cancel_response': canc,
        }
    except Exception as e:
        out['probes']['tls12_only'] = {'error': repr(e)}
    finally:
        if d: d.close()
        srv12.close()

    # Probe 2a: control shows the server's session_reused recorder reports True
    # when a Python client resumes a TLS 1.2 session. (Python's ssl session arg
    # does not expose TLS 1.3 post-handshake tickets.)
    ctrl = ProbeServer(256 * 1024, 1024 * 1024 * 1024, max_version=ssl.TLSVersion.TLSv1_2)
    try:
        # Local throwaway fixture: Python's strict X.509 path check wants an AKI
        # the Blood fixture certificate omits, so the control client skips verification.
        pctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        pctx.check_hostname = False
        pctx.verify_mode = ssl.CERT_NONE
        s1, n1 = python_tls_get(ctrl.port, pctx)
        s2, n2 = python_tls_get(ctrl.port, pctx, session=s1)
        out['probes']['resumption_control'] = {
            'client_first_has_session': s1 is not None,
            'client_second_has_session': s2 is not None,
            'bytes_recv': [n1, n2],
            'server_tls_records': ctrl.tls_records(),
        }
    except Exception as e:
        out['probes']['resumption_control'] = {'error': repr(e), 'server_tls_records': ctrl.tls_records()}
    finally:
        ctrl.close()

    # Probe 2b: two sequential Blood downloads on the same TLS 1.3 server; if the
    # client cached/resumed sessions the second handshake would report reused=True.
    srvr = ProbeServer(2 * 1024 * 1024, 1024 * 1024 * 1024, min_version=ssl.TLSVersion.TLSv1_3)
    d = None
    try:
        exp_sha = pg.expected_sha256(2 * 1024 * 1024)
        jobs = []
        for i, path in enumerate(['/resume1.bin', '/resume2.bin'], 1):
            # The gate driver exits after one terminal job, so use one fresh engine
            # process per download; server-side session_reused still records whether
            # each handshake resumed a ticket.
            rootr = tempfile.mkdtemp(prefix=f'blood-g4-resume{i}-')
            d = pg.Driver(exe, rootr, 1, env_extra=env)
            jid, url = pg.setup_job(d, srvr.port, scheme='https', start=True, max_conn=1, url_path=path)
            marker, rc, _out, _err = d.wait_marker_exit(timeout=30)
            fn = path.lstrip('/')
            fp = find_file(d.downloads_dir, fn)
            sha = pg.file_sha256(fp, d.downloads_dir) if fp else None
            jobs.append({'job': i, 'job_id': jid, 'url': url, 'marker': marker, 'rc': rc,
                         'file': fp, 'size': os.path.getsize(fp) if fp else None,
                         'sha256': sha, 'sha_ok': sha == exp_sha})
            d.close(); d = None
        out['probes']['resumption_blood'] = {
            'server_tls_records': srvr.tls_records(), 'jobs': jobs,
            'fixture': srvr.state.snapshot(),
        }
    except Exception as e:
        out['probes']['resumption_blood'] = {'error': repr(e), 'server_tls_records': srvr.tls_records()}
    finally:
        if d: d.close()
        srvr.close()

    # Probe 3: HTTPS_PROXY is set to a local recorder; engine has no proxy support.
    prox = ProxyRecorder()
    srvt = ProbeServer(1024 * 1024, 1024 * 1024 * 1024, min_version=ssl.TLSVersion.TLSv1_3)
    d = None
    try:
        envp = dict(env)
        envp['HTTPS_PROXY'] = f'http://127.0.0.1:{prox.port}'
        envp['HTTP_PROXY'] = f'http://127.0.0.1:{prox.port}'
        envp['ALL_PROXY'] = f'http://127.0.0.1:{prox.port}'
        d = pg.Driver(exe, tempfile.mkdtemp(prefix='blood-g4-proxy-'), 1, env_extra=envp)
        jid, url = pg.setup_job(d, srvt.port, scheme='https', start=True, max_conn=1, url_path='/proxy.bin')
        marker, rc, _out, _err = d.wait_marker_exit(timeout=30)
        fp = find_file(d.downloads_dir, 'proxy.bin')
        sha = pg.file_sha256(fp, d.downloads_dir) if fp else None
        out['probes']['proxy_env'] = {
            'proxy_url': envp['HTTPS_PROXY'], 'target_port': srvt.port, 'url': url,
            'marker': marker, 'rc': rc, 'file': fp, 'size': os.path.getsize(fp) if fp else None,
            'sha_ok': sha == pg.expected_sha256(1024 * 1024),
            'proxy_connections': prox.connections, 'target_fixture': srvt.state.snapshot(),
        }
    except Exception as e:
        out['probes']['proxy_env'] = {'error': repr(e), 'proxy_connections': prox.connections}
    finally:
        if d: d.close()
        srvt.close()
        prox.close()

    print(json.dumps(out, indent=2))
    out_path = os.path.join(HERE, 'logs', 'g4-tls-limits-probe.json')
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2)

if __name__ == '__main__':
    main()
