# ADR 0001 — Module boundaries and data flow

**Status:** Accepted (phase PB)

## Context

- `AGENT.md` §1 rule 3 (`AGENT.md:36-39`) requires the download engine, native messaging
  host (NMH) and local API server to be written in Blood only; foreign code is allowed only
  through Blood's FFI and only after the Blood Readiness Gate (`AGENT.md:130-146`) passes.
- `AGENT.md:54-68` fixes the top-level folders: `engine/`, `nmh/`, `ext/`, `ui/`, `tests/`,
  `scripts/`.
- Evidence shows the same seams in the reference product:
  - the browser-side host is a thin stdio relay with no network imports
    (`docs/rea-evidence/browser-integration.md:100-116`);
  - queue/scheduling is a separate policy layer from the connection state machine
    (`docs/rea-evidence/queue-and-state.md:67-97`, `docs/rea-evidence/engine-segmentation.md:9-37`);
  - the UI consumes state owned by the core, not the other way round (`docs/rea-evidence/ui-behavior.md:19-28`).
- Scope is Windows first, Chrome + Firefox only (`AGENT.md:46-47`).

## Decision

### Modules and ownership

| Module | Language | Owns | Must not |
|---|---|---|---|
| `engine/` | Blood | Job model, segmented transfer, protocols, queue/scheduler/limits, `.bloodpart` store, local JSON-RPC API. Only module that makes outbound network connections or writes downloaded files (the `ui/` shell has one loopback-only static-asset listener — Amendment A). | Expose UI code in the core; use FFI outside the `os/` boundary. |
| `nmh/` | Blood | Native-messaging stdio framing (Chromium/Firefox length-prefixed JSON) and forwarding to the local API. | Talk to the network; hold job state; parse job data. |
| `ext/` | JS (MV3 Chrome, WebExtension Firefox) | Capture/hand-off in the browser; sends download requests through native messaging. | Talk to the local API directly; contain any core rule (classification is a suggestion only). |
| `ui/` | Blood WebView2 shell + HTML/CSS/JS | Dashboard, queue, progress, settings; serves the static frontend on a loopback origin (Amendment A); reads and changes state only through the local API. | Read/write files, touch the network, or call OS APIs from the frontend. |

`engine/` sub-folders follow `AGENT.md:60`: `engine/` (segmented transfer), `queue/`,
`protocols/`, `statestore/`, plus `api/` (the local JSON-RPC server named in `AGENT.md:107`)
and `os/` (the single FFI wrapper).

### Data flow

```mermaid
flowchart LR
  EXT["ext/<br/>capture + hand-off<br/>(JS, browser APIs only)"]

  subgraph UI["ui/"]
    FE["frontend<br/>HTML / CSS / JS"]
    SHELL["WebView2 shell (Blood)"]
    SHELL --> FE
  end

  subgraph CORE["Blood core — 100% Blood"]
    NMH["nmh/<br/>native messaging host"]
    API["engine/api<br/>local JSON-RPC<br/>127.0.0.1 + token"]
    Q["engine/queue<br/>queue · scheduler · limits"]
    ENG["engine/engine<br/>segmented transfer"]
    P["engine/protocols<br/>HTTP(S) · FTP · HLS · DASH"]
    SS["engine/statestore<br/>.bloodpart"]
    Q --> ENG --> P
    ENG --> SS
  end

  OS["Windows OS + network<br/>(only via engine/os FFI)"]

  EXT -- "native messaging (stdio)" --> NMH
  NMH -- "loopback + Bearer token" --> API
  FE -- "loopback origin + Bearer token" --> API
  API --> Q
  SS -- "files" --> OS
  P -- "sockets / TLS" --> OS
```

One API serves both clients: `nmh/` and the UI call the same `engine/api` endpoints
(ponytail: one contract, no second IPC mechanism). `nmh/` never spawns the engine in v1 — if
the API is unreachable it returns an "engine not running" error; the engine app is started by
the user or by the UI shell. *Add when the PF gate needs it:* have `nmh/` start the app.

### 100% Blood core rule

- `engine/`, `nmh/`, `engine/api` and the WebView2 shell process are Blood only. No core
  logic in C, Python or Node (`AGENT.md:36-39`).
- `ext/` is JavaScript because the browser requires it (`AGENT.md:62`); it is a client,
  not core.
- If Blood cannot carry the core, the only route is the WAIT-mode ADR and human decision
  described in `AGENT.md:140-145`; no silent fallback language.

### OS boundaries (FFI only where allowed)

- OS calls go through Blood's foreign interface, and only after the Blood Readiness Gate
  (`AGENT.md:130-146`) has passed.
- FFI is confined to `engine/os/`: sockets/TLS, file and memory-mapped IO, the Win32 registry
  (NMH manifest, `AGENT.md:110-111`), the process/loopback socket the API needs, and the
  WebView2 loader. Rest of the core calls `engine/os/` functions, never foreign symbols.
- The `ui/` frontend gets no FFI (WebView2 sandbox cannot call OS APIs).
- `scripts/` and tests may use any tooling; nothing from `scripts/` ships in a build.

## Consequences

- `docs/specs/nmh-protocol.md` is the browser↔NMH schema and the local API schema lives in
  `docs/specs/engine-spec.md`; both are versioned, and `nmh/` + `ui/` must match `engine/`.
- The local API is a loopback listener; its auth is decided in ADR 0002.
- `nmh/` stays small and auditable (framing + forward only), matching the evidence's thin
  relay shape (`docs/rea-evidence/browser-integration.md:100-116`).
- Adding an OS API means editing `engine/os/` and this ADR; no other module may import
  foreign code.
- Fewer moving parts: no WebSocket fallback channel (the evidence notes the reference product
  tries one, `docs/rea-evidence/browser-integration.md:50-56`; we rely on the standard native
  messaging channel for Chrome and Firefox only).

---

### Amendment A — PB test-plan gate (2026-12-25)

Resolves the two gaps of `tests/TEST-PLAN.md` that this ADR owns. Lines above are unchanged in
number, so existing `ADR 0001:<line>` citations stay valid.

- **G-18 — the UI's origin (FR-35, FR-04, FRD §5 #5).** The WebView2 shell serves the static `ui/`
  frontend from its own loopback-only listener (`http://127.0.0.1:<ui-port>`, ephemeral port
  chosen per launch) and loads the window from that origin — never a `file://` or virtual-host
  origin. Frontend requests therefore carry `Origin: http://127.0.0.1:<ui-port>`, a loopback
  origin the API guard accepts (`engine-spec §6.1`, FR-35); `Origin: null` never reaches the API.
  The listener binds `127.0.0.1`, serves the bundled static assets only and answers no other
  path; it makes no outbound connection and writes no downloaded file, so `engine/` stays the
  only module that does. The frontend itself still reads no files and calls no host but the API.
- **G-39 — the Progress stream (FR-37 AC2).** "Progress stream" means the in-process `Progress`
  channel `engine/engine` → `engine/queue` (folded by `apply_progress`), emitted at most every
  `PROGRESS_INTERVAL_NS` (250 ms); `engine/api` reads the folded registry when answering
  `job.list` / `job.details`. It is not a wire event — there is no server push in v1.0, the UI
  polls at ≤ 10 Hz. The engine test seam (to be added to `engine-spec §6.8`) drives it with a
  fixture clock: advancing the clock emits `Progress` on the 250 ms cadence, `apply_progress`
  folds it with the same `now_s`, and the next `job.list` / `job.details` read-back returns
  those values.
