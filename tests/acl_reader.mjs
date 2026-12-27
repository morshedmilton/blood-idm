// G2 regression reader: runs under the scheduled-task limited token (Medium integrity).
// Reads %LOCALAPPDATA%\BloodIDM\api.json and speaks native-messaging hello to the real host.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const manifestPath = process.argv[2];
const outPath = process.argv[3];
const result = { pid: process.pid, localAppData: process.env.LOCALAPPDATA, manifestPath, apiRead: false, hello: null, error: null };
let finished = false;
function finish() {
  if (finished) return;
  finished = true;
  try { fs.writeFileSync(outPath, JSON.stringify(result, null, 2)); } catch (e) {}
  process.exit(0);
}
(async () => {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const hostPath = path.isAbsolute(manifest.path) ? manifest.path : path.resolve(path.dirname(manifestPath), manifest.path);
    const origin = (manifest.allowed_origins || [])[0];
    result.hostPath = hostPath;
    result.hostSha256 = crypto.createHash('sha256').update(fs.readFileSync(hostPath)).digest('hex');
    result.origin = origin;
    const apiPath = path.join(process.env.LOCALAPPDATA, 'BloodIDM', 'api.json');
    result.apiPath = apiPath;
    let descText;
    try {
      descText = fs.readFileSync(apiPath, 'utf8');
      result.apiRead = true;
      result.apiBytes = Buffer.byteLength(descText);
    } catch (e) {
      result.error = 'api.json read failed: ' + (e.code || e.name) + ': ' + e.message;
      return finish();
    }
    try {
      const d = JSON.parse(descText);
      result.descriptor = { version: d.version, port: d.port, pid: d.pid };
    } catch (e) {
      result.error = 'api.json parse failed: ' + e.message;
      return finish();
    }
    const child = spawn(hostPath, [origin], { stdio: ['pipe', 'pipe', 'ignore'], env: process.env });
    const frame = Buffer.from(JSON.stringify({ v: 1, id: 'g2-hello', type: 'request', method: 'hello', params: { client: { name: 'blood-ext-chrome', version: '1.0.0' } } }), 'utf8');
    const len = Buffer.alloc(4);
    len.writeUInt32LE(frame.length, 0);
    let buf = Buffer.alloc(0);
    const timer = setTimeout(() => { result.error = result.error || 'hello timeout'; try { child.kill(); } catch (e) {} finish(); }, 12000);
    child.stdout.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 4) {
        const n = buf.readUInt32LE(0);
        if (buf.length < 4 + n) break;
        const msg = JSON.parse(buf.subarray(4, 4 + n).toString('utf8'));
        buf = buf.subarray(4 + n);
        if (msg.id === 'g2-hello') {
          clearTimeout(timer);
          result.hello = msg;
          if (msg.ok && msg.result && msg.result.engine) result.engineStatus = msg.result.engine.status;
          try { child.stdin.end(); } catch (e) {}
          setTimeout(() => { try { child.kill(); } catch (e) {} finish(); }, 300);
        }
      }
    });
    child.on('error', (e) => { result.error = 'spawn host failed: ' + e.message; clearTimeout(timer); finish(); });
    child.stdin.write(Buffer.concat([len, frame]));
  } catch (e) {
    result.error = 'reader exception: ' + (e && e.stack ? e.stack : e);
    finish();
  }
})();

