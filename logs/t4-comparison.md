# T4 comparison log: raw measured output (IDM 6.43.19 vs Blood IDM)

- Date of runs: 2026-12-28T22:58:06Z (IDM smoke), 2026-12-28T23:01:08Z (Blood full), 2026-12-28T23:03:04Z (IDM full), 2026-12-28T23:05:40Z and 23:05:49Z (startup). Local date 2026-12-29, Asia/Dhaka.
- Owner: readme-v04 (T4). Analyzed docs: `docs/comparison-v04.md`. README table: `README.md#how-blood-idm-compares`.
- Host: Windows 11 Pro 10.0.26300 x64; i7-13650HX (14C/20T); 16,849,256,448 bytes RAM.
- Fixture: Node.js stdlib HTTP server, 32 MiB deterministic payload, Range requests, 1 MiB/s per connection, loopback only.
- Blood engine: `build\BloodIDM.exe`, 2,621,440 B, SHA-256 `b864910d6e269366fd77420b74ef01522ca37d8618c91322cbd2d26ce6464bd9`.
- IDM: 6.43.19.2 `IDMan.exe` 6,724,096 B, SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02`; `MaxConnectionsNumber` original 32, restored to 32 after runs.
- FDM 6.38.0.7290: default-settings run measured later in this log (see "FDM 6.38.0.7290 run (defaults)" below); its default connections were left unchanged (16 concurrent observed), so the 1/8/16-connection and startup rows are marked not measured. Winget install was rejected by tool auto-review; FDM was installed from the official installer for the defaults run and removed afterwards.

## Summary

| App | conns | server window (s) | server MiB/s | max concurrent | requests | bytes served | peak WS (MiB) | idle WS (MiB) | SHA-256 ok |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Blood IDM | 1 | 31.976 | 1.00 | 1 | 1 | 33,554,432 | 9.24 | 8.73 | yes |
| Blood IDM | 8 | 8.134 | 3.94 | 7 | 8 | 33,570,816 | 10.70 | 8.70 | yes |
| Blood IDM | 16 | 8.141 | 3.94 | 7 | 8 | 33,636,352 | 10.72 | 8.69 | yes |
| IDM 6.43.19 | 1 | 31.980 | 1.00 | 1 | 1 | 33,554,432 | 48.51 | 41.51 | yes |
| IDM 6.43.19 | 8 | 4.686 | 6.87 | 8 | 12 | 33,763,902 | 53.29 | 41.51 | yes |
| IDM 6.43.19 | 16 | 3.886 | 8.28 | 16 | 17 | 33,738,529 | 52.85 | 41.51 | yes |

Expected payload SHA-256: `b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783`.

Blood RPC wall times (download.add -> terminal job.status): 32.01 s (1 conn), 8.205 s (8), 8.233 s (16). IDM spawn-to-stable-file wall times: 33.263 s (1), 6.160 s (8), 5.326 s (16).

Startup (cold launch to first HTTP request for a 64 KiB file):

| App | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| Blood engine | 34 ms | 59 ms | 60 ms | 59 ms |
| IDM | 685 ms | 695 ms | 636 ms | 685 ms |

Blood engine API-ready times: 27 / 34 / 35 ms.

Installer sizes (HEAD checks, 2026-12-29): IDM trial setup `idman643build21.exe` 12,565,904 B (11.98 MiB); FDM `fdm_x64_setup.exe` 54,556,344 B; Blood v0.3.0 setup 350,238,672 B; Blood v0.4.0 pending T2.

## Notes observed during runs

- IDM `/q` did not exit IDM within 240 s in the first harness; completion is detected from the output file (32 MiB, stable 600 ms) and IDM is stopped by the harness afterwards. Final runs omit `/q`.
- IDM served slightly more than the payload at 8 and 16 connections (overlapping range re-requests after aborted connections). SHA-256 of the saved file still matched.
- Blood IDM at 8 and 16 connection settings both opened 8 requests (max 7 concurrent on this 32 MiB fixture). This is the measured behavior; do not describe it as 16 simultaneous connections for this fixture.
- IDM and Blood downloaded into separate temporary folders. Temp folders were deleted after the runs.
- The original IDM instance was started `/onboot`; the harness stopped it for the settings changes, restored `MaxConnectionsNumber=32`, and relaunched `IDMan.exe /onboot` at the end.

## Raw output: Blood IDM (32 MiB, 1/8/16 connections)

```json
{
  "app": "blood",
  "bytes": 33554432,
  "rateBytesPerSecPerConn": 1048576,
  "sha256": "b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783",
  "date": "2026-12-28T23:01:08.083Z",
  "results": [
    {
      "app": "blood",
      "engine": "<repo>\\build\\BloodIDM.exe",
      "engineBytes": 2621440,
      "conns": 1,
      "rpcS": 32.01,
      "rpcMiBs": 1,
      "idleWsMiB": 8.73,
      "peakWsMiB": 9.24,
      "job": {
        "state": "complete",
        "bytes": null
      },
      "sha256": "b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783",
      "server": {
        "requests": 1,
        "maxConcurrent": 1,
        "windowMs": 31976,
        "serverS": 31.976,
        "serverMiBs": 1,
        "bytes": 33554432,
        "aborted": 0,
        "ranges": [
          null
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 33554432,
            "aborted": false,
            "durMs": 31976
          }
        ]
      }
    },
    {
      "app": "blood",
      "engine": "<repo>\\build\\BloodIDM.exe",
      "engineBytes": 2621440,
      "conns": 8,
      "rpcS": 8.205,
      "rpcMiBs": 3.9,
      "idleWsMiB": 8.7,
      "peakWsMiB": 10.7,
      "job": {
        "state": "complete",
        "bytes": null
      },
      "sha256": "b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783",
      "server": {
        "requests": 8,
        "maxConcurrent": 7,
        "windowMs": 8134,
        "serverS": 8.134,
        "serverMiBs": 3.94,
        "bytes": 33570816,
        "aborted": 4,
        "ranges": [
          null,
          "bytes=17334272-33554431",
          "bytes=9764864-17334271",
          "bytes=26542080-33554431",
          "bytes=23576576-26542079",
          "bytes=31129600-33554431",
          "bytes=8159232-9764863",
          "bytes=16121856-17334271"
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 8159232,
            "aborted": true,
            "durMs": 7763
          },
          {
            "range": "bytes=17334272-33554431",
            "status": 206,
            "sent": 6258688,
            "aborted": true,
            "durMs": 5950
          },
          {
            "range": "bytes=9764864-17334271",
            "status": 206,
            "sent": 6356992,
            "aborted": true,
            "durMs": 6034
          },
          {
            "range": "bytes=26542080-33554431",
            "status": 206,
            "sent": 4587520,
            "aborted": true,
            "durMs": 4348
          },
          {
            "range": "bytes=23576576-26542079",
            "status": 206,
            "sent": 2965504,
            "aborted": false,
            "durMs": 2819
          },
          {
            "range": "bytes=31129600-33554431",
            "status": 206,
            "sent": 2424832,
            "aborted": false,
            "durMs": 2285
          },
          {
            "range": "bytes=8159232-9764863",
            "status": 206,
            "sent": 1605632,
            "aborted": false,
            "durMs": 1514
          },
          {
            "range": "bytes=16121856-17334271",
            "status": 206,
            "sent": 1212416,
            "aborted": false,
            "durMs": 1131
          }
        ]
      }
    },
    {
      "app": "blood",
      "engine": "<repo>\\build\\BloodIDM.exe",
      "engineBytes": 2621440,
      "conns": 16,
      "rpcS": 8.233,
      "rpcMiBs": 3.89,
      "idleWsMiB": 8.69,
      "peakWsMiB": 10.72,
      "job": {
        "state": "complete",
        "bytes": null
      },
      "sha256": "b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783",
      "server": {
        "requests": 8,
        "maxConcurrent": 7,
        "windowMs": 8141,
        "serverS": 8.141,
        "serverMiBs": 3.94,
        "bytes": 33636352,
        "aborted": 4,
        "ranges": [
          null,
          "bytes=17317888-33554431",
          "bytes=25976832-33554431",
          "bytes=10297344-17317887",
          "bytes=7327744-10297343",
          "bytes=14888960-17317887",
          "bytes=31944704-33554431",
          "bytes=24776704-25976831"
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 7340032,
            "aborted": true,
            "durMs": 6982
          },
          {
            "range": "bytes=17317888-33554431",
            "status": 206,
            "sent": 7471104,
            "aborted": true,
            "durMs": 7103
          },
          {
            "range": "bytes=25976832-33554431",
            "status": 206,
            "sent": 5996544,
            "aborted": true,
            "durMs": 5701
          },
          {
            "range": "bytes=10297344-17317887",
            "status": 206,
            "sent": 4620288,
            "aborted": true,
            "durMs": 4378
          },
          {
            "range": "bytes=7327744-10297343",
            "status": 206,
            "sent": 2969600,
            "aborted": false,
            "durMs": 2812
          },
          {
            "range": "bytes=14888960-17317887",
            "status": 206,
            "sent": 2428928,
            "aborted": false,
            "durMs": 2323
          },
          {
            "range": "bytes=31944704-33554431",
            "status": 206,
            "sent": 1609728,
            "aborted": false,
            "durMs": 1540
          },
          {
            "range": "bytes=24776704-25976831",
            "status": 206,
            "sent": 1200128,
            "aborted": false,
            "durMs": 1130
          }
        ]
      }
    }
  ]
}
```

## Raw output: IDM 6.43.19 (32 MiB, 1/8/16 connections; idle 41.51 MiB)

```json
{
  "app": "idm",
  "bytes": 33554432,
  "rateBytesPerSecPerConn": 1048576,
  "sha256": "b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783",
  "date": "2026-12-28T23:03:04.627Z",
  "results": [
    {
      "originalMaxConnectionsNumber": 32
    },
    {
      "idmIdleWsMiB": 41.51
    },
    {
      "app": "idm",
      "exe": "C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe",
      "exeBytes": 6724096,
      "conns": 1,
      "completed": true,
      "wallS": 33.263,
      "fileBytes": 33554432,
      "shaOk": true,
      "files": [
        "%TEMP%\\blood-t4-idm-57tHHa\\idm-1.bin"
      ],
      "peakWsMiB": 48.51,
      "server": {
        "requests": 1,
        "maxConcurrent": 1,
        "windowMs": 31980,
        "serverS": 31.98,
        "serverMiBs": 1,
        "bytes": 33554432,
        "aborted": 0,
        "ranges": [
          null
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 33554432,
            "aborted": false,
            "durMs": 31980
          }
        ]
      }
    },
    {
      "app": "idm",
      "exe": "C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe",
      "exeBytes": 6724096,
      "conns": 8,
      "completed": true,
      "wallS": 6.16,
      "fileBytes": 33554432,
      "shaOk": true,
      "files": [
        "%TEMP%\\blood-t4-idm-343NsL\\idm-8.bin"
      ],
      "peakWsMiB": 53.29,
      "server": {
        "requests": 12,
        "maxConcurrent": 8,
        "windowMs": 4686,
        "serverS": 4.686,
        "serverMiBs": 6.87,
        "bytes": 33763902,
        "aborted": 8,
        "ranges": [
          null,
          "bytes=236810-33554431",
          "bytes=16907431-33554431",
          "bytes=25230931-33554431",
          "bytes=466186-16907494",
          "bytes=17136807-25230994",
          "bytes=25460307-33554431",
          "bytes=8703192-16907494",
          "bytes=13329599-16907494",
          "bytes=5125360-8703255",
          "bytes=30031657-33554431",
          "bytes=21708156-25230994"
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 262144,
            "aborted": true,
            "durMs": 234
          },
          {
            "range": "bytes=236810-33554431",
            "status": 206,
            "sent": 4915200,
            "aborted": true,
            "durMs": 4671
          },
          {
            "range": "bytes=16907431-33554431",
            "status": 206,
            "sent": 4816896,
            "aborted": true,
            "durMs": 4568
          },
          {
            "range": "bytes=25230931-33554431",
            "status": 206,
            "sent": 4816896,
            "aborted": true,
            "durMs": 4568
          },
          {
            "range": "bytes=466186-16907494",
            "status": 206,
            "sent": 32768,
            "aborted": true,
            "durMs": 0
          },
          {
            "range": "bytes=17136807-25230994",
            "status": 206,
            "sent": 32768,
            "aborted": true,
            "durMs": 0
          },
          {
            "range": "bytes=25460307-33554431",
            "status": 206,
            "sent": 32768,
            "aborted": true,
            "durMs": 1
          },
          {
            "range": "bytes=8703192-16907494",
            "status": 206,
            "sent": 4653056,
            "aborted": true,
            "durMs": 4417
          },
          {
            "range": "bytes=13329599-16907494",
            "status": 206,
            "sent": 3577896,
            "aborted": false,
            "durMs": 3411
          },
          {
            "range": "bytes=5125360-8703255",
            "status": 206,
            "sent": 3577896,
            "aborted": false,
            "durMs": 3411
          },
          {
            "range": "bytes=30031657-33554431",
            "status": 206,
            "sent": 3522775,
            "aborted": false,
            "durMs": 3348
          },
          {
            "range": "bytes=21708156-25230994",
            "status": 206,
            "sent": 3522839,
            "aborted": false,
            "durMs": 3349
          }
        ]
      }
    },
    {
      "app": "idm",
      "exe": "C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe",
      "exeBytes": 6724096,
      "conns": 16,
      "completed": true,
      "wallS": 5.326,
      "fileBytes": 33554432,
      "shaOk": true,
      "files": [
        "%TEMP%\\blood-t4-idm-gLsQrc\\idm-16.bin"
      ],
      "peakWsMiB": 52.85,
      "server": {
        "requests": 17,
        "maxConcurrent": 16,
        "windowMs": 3886,
        "serverS": 3.886,
        "serverMiBs": 8.28,
        "bytes": 33738529,
        "aborted": 9,
        "ranges": [
          null,
          "bytes=236810-33554431",
          "bytes=16907431-33554431",
          "bytes=25230931-33554431",
          "bytes=8686808-16907494",
          "bytes=13283935-16907494",
          "bytes=5068016-8686871",
          "bytes=29994185-33554431",
          "bytes=21670684-25230994",
          "bytes=4290812-5068079",
          "bytes=12509083-13283998",
          "bytes=16139554-16907494",
          "bytes=7921283-8686871",
          "bytes=29246253-29994248",
          "bytes=20927457-21670747",
          "bytes=24494679-25230994",
          "bytes=32818180-33554431"
        ],
        "events": [
          {
            "range": null,
            "status": 200,
            "sent": 262144,
            "aborted": true,
            "durMs": 228
          },
          {
            "range": "bytes=236810-33554431",
            "status": 206,
            "sent": 4063232,
            "aborted": true,
            "durMs": 3851
          },
          {
            "range": "bytes=16907431-33554431",
            "status": 206,
            "sent": 4030464,
            "aborted": true,
            "durMs": 3813
          },
          {
            "range": "bytes=25230931-33554431",
            "status": 206,
            "sent": 4030464,
            "aborted": true,
            "durMs": 3813
          },
          {
            "range": "bytes=8686808-16907494",
            "status": 206,
            "sent": 3833856,
            "aborted": true,
            "durMs": 3625
          },
          {
            "range": "bytes=13283935-16907494",
            "status": 206,
            "sent": 2883584,
            "aborted": true,
            "durMs": 2731
          },
          {
            "range": "bytes=5068016-8686871",
            "status": 206,
            "sent": 2883584,
            "aborted": true,
            "durMs": 2731
          },
          {
            "range": "bytes=29994185-33554431",
            "status": 206,
            "sent": 2850816,
            "aborted": true,
            "durMs": 2699
          },
          {
            "range": "bytes=21670684-25230994",
            "status": 206,
            "sent": 2850816,
            "aborted": true,
            "durMs": 2699
          },
          {
            "range": "bytes=4290812-5068079",
            "status": 206,
            "sent": 777268,
            "aborted": false,
            "durMs": 730
          },
          {
            "range": "bytes=12509083-13283998",
            "status": 206,
            "sent": 774916,
            "aborted": false,
            "durMs": 728
          },
          {
            "range": "bytes=16139554-16907494",
            "status": 206,
            "sent": 767941,
            "aborted": false,
            "durMs": 729
          },
          {
            "range": "bytes=7921283-8686871",
            "status": 206,
            "sent": 765589,
            "aborted": false,
            "durMs": 730
          },
          {
            "range": "bytes=29246253-29994248",
            "status": 206,
            "sent": 747996,
            "aborted": false,
            "durMs": 700
          },
          {
            "range": "bytes=20927457-21670747",
            "status": 206,
            "sent": 743291,
            "aborted": false,
            "durMs": 698
          },
          {
            "range": "bytes=24494679-25230994",
            "status": 206,
            "sent": 736316,
            "aborted": false,
            "durMs": 698
          },
          {
            "range": "bytes=32818180-33554431",
            "status": 206,
            "sent": 736252,
            "aborted": false,
            "durMs": 696
          }
        ]
      }
    }
  ]
}
```

## Raw output: startup, Blood engine

```json
{
  "app": "blood",
  "size": 65536,
  "date": "2026-12-28T23:05:40.085Z",
  "results": [
    {
      "app": "blood",
      "run": 1,
      "rpcReadyMs": 27,
      "firstReqMs": 34
    },
    {
      "app": "blood",
      "run": 2,
      "rpcReadyMs": 34,
      "firstReqMs": 59
    },
    {
      "app": "blood",
      "run": 3,
      "rpcReadyMs": 35,
      "firstReqMs": 60
    }
  ]
}
```

## Raw output: startup, IDM

```json
{
  "app": "idm",
  "size": 65536,
  "date": "2026-12-28T23:05:49.601Z",
  "results": [
    {
      "app": "idm",
      "run": 1,
      "firstReqMs": 685
    },
    {
      "app": "idm",
      "run": 2,
      "firstReqMs": 695
    },
    {
      "app": "idm",
      "run": 3,
      "firstReqMs": 636
    }
  ]
}
```

## Appendix: harness source (`compare2.mjs`, temp copy used for these runs)

Kept in the log because repo scope for T4 is README/docs/logs. Blood legs are sandboxed; IDM legs change and restore one HKCU value.

```js

import http from "node:http";
import { createHash } from "node:crypto";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";

const ROOT = "<repo>";
const APP = process.env.T4_APP || "blood";
const TOTAL = Number(process.env.T4_BYTES || 33554432);
const RATE = Number(process.env.T4_RATE || 1048576);
const CONNS = (process.env.T4_CONNS || "1,8,16").split(",").map(Number);
const EXE = process.env.T4_BLOOD_EXE || path.join(ROOT, "build", "BloodIDM.exe");
const IDM_EXE = "C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe";
const IDM_KEY = "HKCU\\Software\\DownloadManager";
const TMP = path.join(os.tmpdir(), "blood-t4");
const CHUNK = 32768;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DATA = Buffer.alloc(TOTAL);
for (let i = 0; i < TOTAL; i++) DATA[i] = (i * 31 + 7) & 255;
const SHA = createHash("sha256").update(DATA).digest("hex");

const reqLog = [];
let leg = "init";
const server = http.createServer(async (req, res) => {
  const entry = { leg, t0: performance.now(), t1: null, method: req.method, url: req.url, range: req.headers.range || null, status: 0, bytesSent: 0, aborted: false };
  reqLog.push(entry);
  if (req.method === "HEAD") {
    entry.status = 200; entry.t1 = performance.now();
    res.writeHead(200, { "Content-Length": String(TOTAL), "Accept-Ranges": "bytes", "Content-Type": "application/octet-stream" });
    res.end(); return;
  }
  let start = 0, end = TOTAL - 1, status = 200;
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  if (m) { start = Number(m[1]); end = m[2] === "" ? TOTAL - 1 : Math.min(Number(m[2]), TOTAL - 1); status = 206; }
  if (start >= TOTAL || end < start) {
    entry.status = 416; entry.t1 = performance.now();
    res.writeHead(416, { "Content-Range": "bytes */" + TOTAL }); res.end(); return;
  }
  entry.status = status;
  const headers = { "Content-Type": "application/octet-stream", "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" };
  if (status === 206) headers["Content-Range"] = "bytes " + start + "-" + end + "/" + TOTAL;
  res.writeHead(status, headers);
  let closed = false;
  res.on("close", () => { if (entry.t1 === null) entry.t1 = performance.now(); closed = true; });
  let pos = start;
  const interval = (CHUNK / RATE) * 1000;
  let nextAt = performance.now();
  while (pos <= end && !closed && !res.destroyed) {
    const n = Math.min(CHUNK, end - pos + 1);
    const ok = res.write(DATA.subarray(pos, pos + n));
    pos += n; entry.bytesSent += n;
    if (!ok) { try { await once(res, "drain"); } catch { closed = true; } }
    nextAt += interval;
    const wait = nextAt - performance.now();
    if (wait > 0) await sleep(wait);
  }
  if (!res.destroyed) { try { res.end(); } catch {} }
  if (entry.t1 === null) entry.t1 = performance.now();
  entry.aborted = entry.bytesSent < (end - start + 1);
});

function rpc(port, token, method, params, timeout = 30000) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || {} });
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method: "POST", path: "/rpc", timeout,
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), "Origin": "http://127.0.0.1:" + port, "Authorization": "Bearer " + token } },
      (res) => { let raw = ""; res.on("data", (d) => { raw += d; }); res.on("end", () => { try { const o = JSON.parse(raw); if (res.statusCode !== 200 || o.error) reject(new Error("rpc " + method + ": http=" + res.statusCode + " " + raw.slice(0, 300))); else resolve(o.result); } catch (e) { reject(new Error("rpc bad body " + res.statusCode + " " + raw.slice(0, 200))); } }); });
    req.on("timeout", () => req.destroy(new Error("rpc " + method + " timeout")));
    req.on("error", reject); req.end(body);
  });
}
function walkFiles(dir, out = []) { for (const name of readdirSync(dir)) { const p = path.join(dir, name); const st = statSync(p); if (st.isDirectory()) walkFiles(p, out); else out.push(p); } return out; }
function sha256File(file) { const h = createHash("sha256"); h.update(readFileSync(file)); return h.digest("hex"); }
function ps(cmd) { const r = spawnSync("powershell", ["-NoProfile", "-Command", cmd], { encoding: "utf8" }); return (r.stdout || "").trim(); }
function psNum(cmd) { const n = Number(ps(cmd)); if (!Number.isFinite(n)) throw new Error("psNum failed: " + cmd); return n; }
function legStats(fromIdx, toIdx) {
  const evs = reqLog.slice(fromIdx, toIdx).filter((e) => e.method === "GET" && e.status !== 416);
  if (!evs.length) return null;
  const starts = evs.map((e) => e.t0), ends = evs.map((e) => e.t1 ?? performance.now());
  const t0 = Math.min(...starts), t1 = Math.max(...ends);
  // max concurrent GETs
  const points = [];
  for (const e of evs) { points.push([e.t0, 1]); points.push([e.t1 ?? performance.now(), -1]); }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, maxc = 0; for (const p of points) { cur += p[1]; if (cur > maxc) maxc = cur; }
  const bytes = evs.reduce((s, e) => s + e.bytesSent, 0);
  const aborted = evs.filter((e) => e.aborted).length;
  return { requests: evs.length, maxConcurrent: maxc, windowMs: Math.round(t1 - t0), serverS: Number(((t1 - t0) / 1000).toFixed(3)), serverMiBs: Number((bytes / 1048576 / ((t1 - t0) / 1000)).toFixed(2)), bytes, aborted, ranges: evs.map((e) => e.range).slice(0, 40), events: evs.map((e) => ({ range: e.range, status: e.status, sent: e.bytesSent, aborted: e.aborted, durMs: Math.round((e.t1 ?? performance.now()) - e.t0) })) };
}

async function bloodLeg(conns) {
  const sandbox = mkdtempSync(path.join(os.tmpdir(), "blood-t4-sb-"));
  const localAppData = path.join(sandbox, "LocalAppData");
  const userProfile = path.join(sandbox, "UserProfile");
  mkdirSync(localAppData, { recursive: true }); mkdirSync(userProfile, { recursive: true });
  const dataDir = path.join(localAppData, "BloodIDM");
  const env = { ...process.env, LOCALAPPDATA: localAppData, USERPROFILE: userProfile };
  const eng = spawn(EXE, ["--ui", path.join(ROOT, "ui")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let engErr = ""; eng.stderr.on("data", (d) => { engErr += d; }); eng.stdout.on("data", () => {});
  try {
    let desc = null;
    const readyDeadline = Date.now() + 20000;
    while (Date.now() < readyDeadline) {
      if (eng.exitCode !== null) throw new Error("engine exited " + eng.exitCode + ": " + engErr);
      try { const d = JSON.parse(readFileSync(path.join(dataDir, "api.json"), "utf8")); if (d.pid === eng.pid && Number.isInteger(d.port) && String(d.token || "").length === 64) { const pong = await rpc(d.port, d.token, "ping", {}); if (pong && pong.ok === true) { desc = d; break; } } } catch {}
      await sleep(25);
    }
    if (!desc) throw new Error("engine not ready " + engErr);
    const { port, token } = desc;
    await rpc(port, token, "settings.set", { values: { "general.max_connections": conns } });
    const idleWs = psNum("(Get-Process -Id " + eng.pid + ").WorkingSet64");
    const from = reqLog.length; leg = "blood-" + conns;
    const t0 = performance.now();
    const add = await rpc(port, token, "download.add", { url: "http://127.0.0.1:" + server.address().port + "/blood-" + conns + ".bin", start: true });
    let job = null; const deadline = Date.now() + 240000;
    while (Date.now() < deadline) { const res = await rpc(port, token, "job.status", { jobId: add.jobId }); job = res.job; if (["complete", "error", "cancelled"].includes(job.state)) break; if (eng.exitCode !== null) throw new Error("engine exited mid: " + engErr); await sleep(20); }
    const elapsedMs = performance.now() - t0;
    const to = reqLog.length;
    if (!job || job.state !== "complete") throw new Error("job not complete " + JSON.stringify(job) + " " + engErr);
    const peakWs = psNum("(Get-Process -Id " + eng.pid + ").PeakWorkingSet64");
    const files = walkFiles(userProfile).filter((p) => !p.includes(path.sep + "."));
    const dest = files.find((p) => statSync(p).size === TOTAL);
    if (!dest) throw new Error("file not found: " + files.join(", "));
    const sha = sha256File(dest);
    if (sha !== SHA) throw new Error("sha mismatch");
    return { app: "blood", engine: EXE, engineBytes: statSync(EXE).size, conns, rpcS: Number((elapsedMs / 1000).toFixed(3)), rpcMiBs: Number((TOTAL / 1048576 / (elapsedMs / 1000)).toFixed(2)), idleWsMiB: Number((idleWs / 1048576).toFixed(2)), peakWsMiB: Number((peakWs / 1048576).toFixed(2)), job: { state: job.state, connections: job.maxConnections, bytes: job.totalBytes ?? null }, sha256: sha, server: legStats(from, to) };
  } finally {
    try { eng.kill(); } catch {}
    await sleep(150);
    try { rmSync(sandbox, { recursive: true, force: true }); } catch {}
  }
}

function stopIdm() {
  ps("Get-Process IDMan -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue");
  for (let i = 0; i < 40; i++) { if (!ps("(Get-Process IDMan -ErrorAction SilentlyContinue | Measure-Object).Count").match(/^[1-9]/)) break; spawnSync("powershell", ["-NoProfile", "-Command", "Start-Sleep -Milliseconds 150"]); }
}
function regGet() { const out = execFileSync("reg", ["query", IDM_KEY, "/v", "MaxConnectionsNumber"], { encoding: "utf8" }); const m = /MaxConnectionsNumber\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out); return m ? parseInt(m[1], 16) : null; }
function regSet(v) { execFileSync("reg", ["add", IDM_KEY, "/v", "MaxConnectionsNumber", "/t", "REG_DWORD", "/d", String(v), "/f"], { stdio: "ignore" }); }

function trace(msg) { try { writeFileSync(path.join(TMP, "idm-progress.log"), new Date().toISOString() + " " + msg + "\n", { flag: "a" }); } catch {} }
async function idmLeg(conns, original) {
  trace("start leg " + conns);
  stopIdm();
  regSet(conns);
  const dir = mkdtempSync(path.join(os.tmpdir(), "blood-t4-idm-"));
  const fname = "idm-" + conns + ".bin";
  const destPath = path.join(dir, fname);
  const from = reqLog.length; leg = "idm-" + conns;
  const t0 = performance.now();
  spawn(IDM_EXE, ["/n", "/d", "http://127.0.0.1:" + server.address().port + "/" + fname, "/p", dir, "/f", fname], { stdio: "ignore" });
  trace("spawned idm for " + conns);
  let done = false, stableSince = 0, wallMs = 0;
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    let size = -1;
    try { if (existsSync(destPath)) size = statSync(destPath).size; } catch {}
    if (size >= TOTAL) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince > 600) { done = true; wallMs = performance.now() - t0; break; }
    }
    await sleep(50);
  }
  trace("loop end done=" + done + " wallMs=" + Math.round(wallMs));
  wallMs = wallMs || (performance.now() - t0);
  const to = reqLog.length;
  await sleep(300);
  const files = existsSync(dir) ? walkFiles(dir) : [];
  const dest = files.find((q) => q.toLowerCase().endsWith(".bin")) || files[0];
  let size = 0, sha = null;
  if (dest) { size = statSync(dest).size; try { sha = sha256File(dest); } catch {} }
  const peakVal = ps("(Get-Process IDMan -ErrorAction SilentlyContinue | Measure-Object PeakWorkingSet64 -Maximum).Maximum");
  trace("peakVal=" + peakVal);
  stopIdm();
  await sleep(300);
  return { app: "idm", exe: IDM_EXE, exeBytes: statSync(IDM_EXE).size, conns, completed: done, wallS: Number((wallMs / 1000).toFixed(3)), fileBytes: size, shaOk: sha === SHA, files, peakWsMiB: peakVal && peakVal !== "" ? Number((Number(peakVal) / 1048576).toFixed(2)) : null, server: legStats(from, to) };
}
async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const results = [];
  if (APP === "blood") {
    for (const c of CONNS) { console.error("blood leg", c); results.push(await bloodLeg(c)); }
  } else if (APP === "idm") {
    const original = regGet();
    results.push({ originalMaxConnectionsNumber: original });
    try {
      stopIdm();
      // idle RAM measurement
      const idle = spawn(IDM_EXE, [], { stdio: "ignore" });
      await sleep(8000);
      const idleWs = psNum("(Get-Process IDMan -ErrorAction SilentlyContinue | Sort-Object StartTime -Descending | Select-Object -First 1).WorkingSet64");
      stopIdm();
      results.push({ idmIdleWsMiB: Number((idleWs / 1048576).toFixed(2)) });
      for (const c of CONNS) { console.error("idm leg", c); results.push(await idmLeg(c, original)); }
    } finally {
      trace("finally");
      stopIdm();
      if (original !== null) regSet(original);
      trace("restored reg");
      try { spawn(IDM_EXE, ["/onboot"], { stdio: "ignore", detached: true }).unref(); } catch {}
    }
  }
  console.log(JSON.stringify({ app: APP, bytes: TOTAL, rateBytesPerSecPerConn: RATE, sha256: SHA, date: new Date().toISOString(), results }, null, 2));
  try { server.closeAllConnections?.(); server.close(); } catch {}
  process.exit(0);
}
main().catch((e) => { console.error("FAIL", e && e.stack || e); try { server.close(); } catch {} process.exit(1); });
```
## FDM 6.38.0.7290 run (defaults; measured after the Blood/IDM harness runs)

- Date: 2026-12-28T23:55Z to 2026-12-29T00:10Z (local 2026-12-29 05:55-06:09, Asia/Dhaka).
- Installer: official `https://files2.freedownloadmanager.org/6/latest/fdm_x64_setup.exe`, downloaded 2026-12-29: 54,556,344 bytes, SHA-256 `f9910b896b96b7f6561f1ad958aae89065955d536726be021c4d6ee84a776520`, FileVersion 6.38.0.7290, Softdeluxe, Authenticode Valid.
- The installer ignored `/S /D=...` and opened the wizard (Select Setup Install Mode). Installed through the wizard using UI Automation: Install for me only -> English -> Next -> Next -> Next -> Install -> Finish. Installed path `C:\Program Files\Softdeluxe\Free Download Manager\fdm.exe` (11,996,672 bytes).
- Download driven through the FDM window: Add download -> URL `http://127.0.0.1:18099/fdm.bin` -> OK -> New download dialog (Save to `%USERPROFILE%\Downloads`, file name `fdm.bin`) -> Download.
- The New download dialog opened a metadata probe request (one GET, range null, 294,912 bytes sent, connection closed after about 90 s). It is excluded from the transfer window. The real download began at fixture time 337,671 ms and ended at 340,010 ms.
- Result (default settings, not configured): 22 requests, max concurrent 16, server window 2.340 s, payload 32 MiB -> 13.68 MiB/s, 33,734,656 bytes served, SHA-256 of `fdm.bin` = `b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783` (match), `PeakWorkingSet64` of `fdm.exe` 293.90 MiB.
- Idle RAM: after a fresh launch and 15 s, WorkingSet64 = 268.76 MiB (PeakWorkingSet64 275.91 MiB); after 27 s = 268.77 MiB. (In the earlier long-lived session working set was 226.96 MiB before download and 184.10 MiB after completion.)
- Clean-up: FDM uninstalled with `unins000.exe /VERYSILENT /NORESTART /SUPPRESSMSGBOXES`, exit 0; install dir and registry entry gone; `%USERPROFILE%\AppData\Local\Softdeluxe` (240 files) and `%USERPROFILE%\Downloads\fdm.bin` removed after hash check. Installer copy remains at `%TEMP%\blood-t4\fdm_setup.exe`.
- Limitation: FDM connection count was left at defaults (16 concurrent observed), so its 1/8/16-connection rows are marked not measured. Startup to first request was not timed for FDM.

### FDM fixture log (`fdm-fixture.jsonl`, raw; note the duplicate close/end lines per request id)

```jsonl
{"type":"meta","date":"2026-12-28T23:55:21.507Z","total":33554432,"sha256":"b1ef2080b7d65133586bd09a53db3aa0839754e9e256e7958f953604ebcc5783","ratePerConn":1048576}
{"type":"get","id":0,"t0":146366.2636,"t1":236374.7303,"method":"GET","url":"/fdm.bin","range":null,"status":200,"sent":294912,"done":false,"start":0,"end":33554431}
{"type":"get","id":1,"t0":337670.6838,"t1":339679.9533,"method":"GET","url":"/fdm.bin","range":null,"status":200,"sent":2129920,"done":false,"start":0,"end":33554431}
{"type":"get","id":2,"t0":337675.2103,"t1":339681.1868,"method":"GET","url":"/fdm.bin","range":"bytes=16777216-33554431","status":206,"sent":2129920,"done":false,"start":16777216,"end":33554431}
{"type":"get","id":3,"t0":337687.2081,"t1":339695.3495,"method":"GET","url":"/fdm.bin","range":"bytes=25165824-33554431","status":206,"sent":2129920,"done":false,"start":25165824,"end":33554431}
{"type":"get","id":6,"t0":337691.9576,"t1":339696.1989,"method":"GET","url":"/fdm.bin","range":"bytes=20987904-25165823","status":206,"sent":2129920,"done":false,"start":20987904,"end":25165823}
{"type":"get","id":5,"t0":337690.3313,"t1":339696.552,"method":"GET","url":"/fdm.bin","range":"bytes=4218880-8404991","status":206,"sent":2129920,"done":false,"start":4218880,"end":8404991}
{"type":"get","id":4,"t0":337688.9261,"t1":339696.8117,"method":"GET","url":"/fdm.bin","range":"bytes=8404992-16777215","status":206,"sent":2129920,"done":false,"start":8404992,"end":16777215}
{"type":"get","id":7,"t0":337695.0495,"t1":339697.0815,"method":"GET","url":"/fdm.bin","range":"bytes=29376512-33554431","status":206,"sent":2129920,"done":false,"start":29376512,"end":33554431}
{"type":"get","id":9,"t0":337698.3301,"t1":339710.9085,"method":"GET","url":"/fdm.bin","range":"bytes=2125824-4218879","status":206,"sent":2093056,"done":true,"start":2125824,"end":4218879}
{"type":"get","id":9,"t0":337698.3301,"t1":339711.6868,"method":"GET","url":"/fdm.bin","range":"bytes=2125824-4218879","status":206,"sent":2093056,"done":true,"start":2125824,"end":4218879}
{"type":"get","id":10,"t0":337700.0418,"t1":339712.0795,"method":"GET","url":"/fdm.bin","range":"bytes=18898944-20987903","status":206,"sent":2088960,"done":true,"start":18898944,"end":20987903}
{"type":"get","id":10,"t0":337700.0418,"t1":339712.4174,"method":"GET","url":"/fdm.bin","range":"bytes=18898944-20987903","status":206,"sent":2088960,"done":true,"start":18898944,"end":20987903}
{"type":"get","id":11,"t0":337702.3763,"t1":339712.6654,"method":"GET","url":"/fdm.bin","range":"bytes=27287552-29376511","status":206,"sent":2088960,"done":true,"start":27287552,"end":29376511}
{"type":"get","id":11,"t0":337702.3763,"t1":339712.8724,"method":"GET","url":"/fdm.bin","range":"bytes=27287552-29376511","status":206,"sent":2088960,"done":true,"start":27287552,"end":29376511}
{"type":"get","id":12,"t0":337703.7063,"t1":339713.1598,"method":"GET","url":"/fdm.bin","range":"bytes=10522624-12607487","status":206,"sent":2084864,"done":true,"start":10522624,"end":12607487}
{"type":"get","id":12,"t0":337703.7063,"t1":339713.3476,"method":"GET","url":"/fdm.bin","range":"bytes=10522624-12607487","status":206,"sent":2084864,"done":true,"start":10522624,"end":12607487}
{"type":"get","id":13,"t0":337706.3525,"t1":339713.5447,"method":"GET","url":"/fdm.bin","range":"bytes=6328320-8404991","status":206,"sent":2076672,"done":true,"start":6328320,"end":8404991}
{"type":"get","id":13,"t0":337706.3525,"t1":339713.805,"method":"GET","url":"/fdm.bin","range":"bytes=6328320-8404991","status":206,"sent":2076672,"done":true,"start":6328320,"end":8404991}
{"type":"get","id":14,"t0":337707.7254,"t1":339714.146,"method":"GET","url":"/fdm.bin","range":"bytes=23093248-25165823","status":206,"sent":2072576,"done":true,"start":23093248,"end":25165823}
{"type":"get","id":14,"t0":337707.7254,"t1":339714.4065,"method":"GET","url":"/fdm.bin","range":"bytes=23093248-25165823","status":206,"sent":2072576,"done":true,"start":23093248,"end":25165823}
{"type":"get","id":15,"t0":337709.265,"t1":339714.6555,"method":"GET","url":"/fdm.bin","range":"bytes=31481856-33554431","status":206,"sent":2072576,"done":true,"start":31481856,"end":33554431}
{"type":"get","id":15,"t0":337709.265,"t1":339714.9255,"method":"GET","url":"/fdm.bin","range":"bytes=31481856-33554431","status":206,"sent":2072576,"done":true,"start":31481856,"end":33554431}
{"type":"get","id":8,"t0":337696.6337,"t1":339854.2469,"method":"GET","url":"/fdm.bin","range":"bytes=12607488-16777215","status":206,"sent":2293760,"done":false,"start":12607488,"end":16777215}
{"type":"get","id":18,"t0":339684.4525,"t1":339946.513,"method":"GET","url":"/fdm.bin","range":"bytes=16250880-16777215","status":206,"sent":294912,"done":false,"start":16250880,"end":16777215}
{"type":"get","id":17,"t0":339683.3362,"t1":339946.8942,"method":"GET","url":"/fdm.bin","range":"bytes=15149056-15691775","status":206,"sent":294912,"done":false,"start":15149056,"end":15691775}
{"type":"get","id":21,"t0":339719.1493,"t1":339977.7831,"method":"GET","url":"/fdm.bin","range":"bytes=15436800-15691775","status":206,"sent":254976,"done":true,"start":15436800,"end":15691775}
{"type":"get","id":21,"t0":339719.1493,"t1":339978.0611,"method":"GET","url":"/fdm.bin","range":"bytes=15436800-15691775","status":206,"sent":254976,"done":true,"start":15436800,"end":15691775}
{"type":"get","id":22,"t0":339721.2708,"t1":339978.2294,"method":"GET","url":"/fdm.bin","range":"bytes=16530432-16777215","status":206,"sent":246784,"done":true,"start":16530432,"end":16777215}
{"type":"get","id":22,"t0":339721.2708,"t1":339978.5755,"method":"GET","url":"/fdm.bin","range":"bytes=16530432-16777215","status":206,"sent":246784,"done":true,"start":16530432,"end":16777215}
{"type":"get","id":16,"t0":339681.5343,"t1":339978.882,"method":"GET","url":"/fdm.bin","range":"bytes=15691776-16777215","status":206,"sent":327680,"done":false,"start":15691776,"end":16777215}
{"type":"get","id":19,"t0":339715.3804,"t1":340009.043,"method":"GET","url":"/fdm.bin","range":"bytes=14877696-15149055","status":206,"sent":271360,"done":true,"start":14877696,"end":15149055}
{"type":"get","id":19,"t0":339715.3804,"t1":340009.677,"method":"GET","url":"/fdm.bin","range":"bytes=14877696-15149055","status":206,"sent":271360,"done":true,"start":14877696,"end":15149055}
{"type":"get","id":20,"t0":339717.4788,"t1":340010.0596,"method":"GET","url":"/fdm.bin","range":"bytes=15987712-16250879","status":206,"sent":263168,"done":true,"start":15987712,"end":16250879}
{"type":"get","id":20,"t0":339717.4788,"t1":340010.4011,"method":"GET","url":"/fdm.bin","range":"bytes=15987712-16250879","status":206,"sent":263168,"done":true,"start":15987712,"end":16250879}
```
## Post-run update: T1a/T1b/T2 evidence landed (2026-12-29 06:10-06:25 local)

- T1a: `logs/t1a-auto-takeover.md` — Chrome 159 headless CDP, real engine + NMH: 9/9 takeover rows PASS with SHA-256 match, toggle OFF PASS, site exclusion PASS, cold-start engine auto-start PASS (build/blood-nmh-v04-start.exe 753,664 B, SHA-256 43dcef0d...), ext tests 93/93, lint clean.
- T1b: `logs/t1b-contextmenu.md` — menu disable logic removed; menus created enabled for link/image/video/audio/selection/page; stale HKCU NMH paths fixed; unit/API evidence (no native menu screenshot in headless Chrome).
- T2: `logs/t2-install-v04.md`, `logs/t2-native-attempts.md`, `logs/t5-integration-v04.md` — Path C framework-dependent .NET host 1,995,051 B (sha 64168b19...) + WebView2Loader.dll 195,440 B + system WebView2; hard cap < 11,980,000 B passed.
- Dist artifact measured directly 2026-12-29 06:17 local: `dist\BloodIDM-Setup-0.4.0.exe` = 6,125,404 bytes, SHA-256 `f1051d04078585d46d529ae033d75fdc90b7fd99718c7121e866b52f7421d2a9`; inner 6,118,220 bytes. `logs/t2-install-v04.md` text still records 6,115,939 bytes / `dda18a71...` / inner 6,108,755 (earlier build) — drift reported to lead; reconcile before T7. README/comparison cite the current measured artifact and label the pending log mismatch.
- Still not landed when this log was written: T1c overlay/YouTube real-browser E2E log, T2 shell startup/RAM re-bench and fresh-profile install, T6 tester E2E, T7 release.

## Final v0.4.0 evidence and host-load log (2026-12-29 06:40 local)

- Final installer candidate measured on disk: `dist\BloodIDM-Setup-0.4.0.exe` = 6,118,056 bytes, SHA-256 `120e1be791d606cbacadf18e21058ae9996cfa149a105421bcb7ebaf6f19423a` (matches lead's confirmation). Host `build\host-v04\BloodIDM-Shell.exe` 1,995,051 B, SHA-256 `64168b19e3def1d4e4f9727823d5df9e175937f31be15cdf8703e40e35917d50`; `WebView2Loader.dll` 195,440 B, SHA-256 `dd047a017443d2464760e48a135908e95a87d4b2a08e12e2b60ce54d94596044`; NMH `blood-nmh-v04.exe` 753,664 B, SHA-256 `43dcef0d13618b254f156ff1251a2bbb0b2aa4d753ccc36ea4119d80a0a6c30c`.
- T1a final evidence: Chrome 9/9 rows PASS, Edge 2/2 PASS, Firefox 3/3 PASS (WebDriver BiDi), cold-start engine auto-start PASS, toggle OFF + site exclusion PASS, menus present-enabled; ext tests 100/100, lint clean (`logs/t1a-auto-takeover.md`).
- T1c overlay: Chrome and Edge live YouTube overlay + menu with SABR-only notice; Chrome fixture 360p download 788,493 B and generic w3schools mp4 download, SHA-256 match, ffprobe h264+aac; Edge deterministic CDP fixture interception failed; Firefox overlay runtime pass not completed (`logs/t1c-overlay.md`).
- T6 Chrome human-flow E2E 6/6 PASS on pinned v0.4.0 extension + `build/blood-nmh-v04-start.exe` (`logs/tester-e2e-v04.md`, `logs/t6-e2e-chrome-v040.json`). Remaining T6 items pending at 06:25: fresh-profile install, headed native context menu, YouTube overlay, Firefox/Edge, full matrix rerun.
- T5: installer writes Start Menu/Desktop shortcut, App Paths alias `BloodIDM.exe`, AUMID `BloodIDM.App`, search keywords script, NMH Chrome/Edge/Firefox; current-machine search 19/19 PASS; fresh-profile second-user check pending (`logs/t5-integration-v04.md`, `docs/t5-windows-search.md`).
- Host-load log excerpt (`build\v04-host-test.log`, local untracked build log, times 2026-12-29 05:47:55-56):

```text
2026-12-29 05:47:55.576 engine-stdout Blood IDM ready at http://127.0.0.1:58706/ui/
2026-12-29 05:47:55.708 engine-ready pid=39144 port=58706
2026-12-29 05:47:55.884 tray-icon-created
2026-12-29 05:47:55.891 glass=dwm-system-backdrop acrylic=true
2026-12-29 05:47:56.587 webview-ready origin=http://127.0.0.1:58706 runtime=evergreen version=159.0.4402.78
2026-12-29 05:47:56.694 navigation-completed success=True
```

Derived relative to engine-stdout .576: engine-ready +132 ms, tray +308 ms, acrylic +315 ms, WebView2 ready +1,011 ms, navigation done +1,118 ms. Not a process-spawn cold start.

## FDM matched-connection measurement attempt (2026-12-29 08:26-08:52 local, goal round): FDM 6.38.0.7290 was reinstalled from the cached official installer (same SHA-256 f9910b89...), its sqlite setting `MaxConnectionsPerServer` was changed from default 15 to 1, a fixture was started on port 18091 and the Add download dialog was driven to the Download button. The lead stopped the run at the time-box and ordered abort before the 1-connection leg completed; no FDM 1/8/16 or startup numbers were produced. FDM was uninstalled again (unins000.exe /VERYSILENT, exit 0), AppData\Local\Softdeluxe and Downloads\fdm.bin removed, no fdm process remains. `dist\BloodIDM-Setup-0.4.0.exe` was not touched (still 6,118,206 B, SHA-256 2e625e90ab4c62887f35dfaceec8813d2faf6f501a7206d9eb0c1498ea02f17c). FDM rows stay "not measured" except the earlier defaults row.

