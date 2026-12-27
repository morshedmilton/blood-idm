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
| `engine/` | Blood | Job model, segmented transfer, protocols, queue/scheduler/limits, `.bloodpart` store, local JSON-RPC API and the static UI route `GET /ui/…` on the same loopback listener (Amendment A). Only module that opens network sockets or writes downloaded files. | Expose UI code in the core; use FFI outside the `os/` boundary. |
| `nmh/` | Blood | Native-messaging stdio framing (Chromium/Firefox length-prefixed JSON) and forwarding to the local API. | Talk to the network; hold job state; parse job data. |
| `ext/` | JS (MV3 Chrome, WebExtension Firefox) | Capture/hand-off in the browser; sends download requests through native messaging. | Talk to the local API directly; contain any core rule (classification is a suggestion only). |
| `ui/` | Blood WebView2 shell + HTML/CSS/JS | Dashboard, queue, progress, settings; the shell loads the frontend from the engine's loopback origin `http://127.0.0.1:<port>/ui/` (Amendment A) and reads and changes state only through the local API. | Read/write files, touch the network, or call OS APIs from the frontend. |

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
    API["engine/api<br/>POST /rpc · GET /ui/<br/>127.0.0.1 + token"]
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
  FE -- "same origin + Bearer token" --> API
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

### Amendment A — PB test-plan gates (2026-12-25; revised at gates 2 and 3)

Resolves the ADR-owned gaps of `tests/TEST-PLAN.md`: G-18 (now G-01), G-39, and the stale note of G-25.
Lines above are unchanged in number, so existing `ADR 0001:<line>` citations stay valid.

- **G-01 — where the UI document is served (FR-04, FR-35 AC2, FRD §5 #5, engine-spec §6.1).**
  The engine's single loopback listener (`127.0.0.1:<port>`) serves two routes: `POST /rpc`
  (JSON-RPC, Bearer token) and `GET /ui/…` (the static `ui/` files, no token, GET only, path
  confined to `ui_root`). The WebView2 shell navigates to `http://127.0.0.1:<port>/ui/` and
  injects the API endpoint and token; the shell opens no listener of its own, and the frontend
  never runs on a `file://` or virtual-host origin. The document origin is therefore exactly
  `http://127.0.0.1:<port>`, so the frontend's same-origin `fetch('/rpc')` sends
  `Origin: http://127.0.0.1:<port>` and `Host: 127.0.0.1:<port>` — what the guard accepts
  (`engine-spec §6.1`, FR-35 AC2). `Origin: null` never reaches the API.
  The route prefix is `/ui/` (`UI_PATH_PREFIX`), the same in FR-04, `engine-spec §6.1` and `ui-spec §1`;
  the document is served on the API port, never on a separate UI port. Serving the static files does
  not make `ui/` a second network module: `engine/` stays the only module that opens network
  sockets or writes downloaded files.
- **G-39 — the Progress stream (FR-37 AC2).** "Progress stream" means the in-process `Progress`
  channel `engine/engine` → `engine/queue` (folded by `apply_progress`), emitted at most every
  `PROGRESS_INTERVAL_NS` (250 ms); `engine/api` reads the folded registry when answering
  `job.list` / `job.details`. It is not a wire event — there is no server push in v1.0, the UI
  polls at ≤ 10 Hz. The seam is `transfer.run`'s `progress: Sink<Progress>` with a fixed clock
  (`engine-spec §3.6`, "Progress seam"), captured in tests with `std.sync.Channel<Progress>.sink()`.

## Amendments

- **Amendment B — PL desktop shell host (2026-12-28).** The desktop shell host added in v0.2 lives in `ui/shell/` and is written in C# (.NET 10, WinForms) with the Microsoft.Web.WebView2 SDK. It is a thin host only: one window, WebView2 navigation to `http://127.0.0.1:<port>/ui/`, injection of `window.bloodShell` (apiBase, token, prefs, openPath, pickFolder, integrationStatus), tray icon, close-to-tray, single-instance activation, and child `BloodIDM.exe` lifecycle. No download, queue, protocol, persistence or listener logic; engine/nmh/api stay 100% Blood. This is an explicit exception to the Blood-only shell process rule above. Rationale: the Blood toolchain cannot pass `@c_fn` callbacks to Win32/WebView2 COM without a C thunk shim, and the owner directed nonstop completion of the v0.2 plan. Full decision record: ADR 0003. Revoke by removing `ui/shell/` and `build/BloodIDM-Shell.exe` and reverting installer shortcuts; a future Blood FFI port can replace the host without changing the engine contract.
