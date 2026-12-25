# ADR 0002 — `.bloodpart` state store, local API auth token, clean-room policy

**Status:** Accepted (phase PB)

## Context

- The reference product keeps per-download progress in a per-user settings store and keeps
  partial data in a per-download working folder; resume reads part-file sizes, and a broken
  part sequence is rebuilt (`docs/rea-evidence/queue-and-state.md:113-129`,
  `docs/rea-evidence/engine-segmentation.md:93-107`). Its record format and field names are
  out of bounds for us (`AGENT.md:22-30`).
- `.bloodpart` is our own state store (`AGENT.md:60`, `AGENT.md:107`); the local JSON-RPC
  API (`AGENT.md:107`) listens on loopback and is reachable by any local process, so it
  needs an auth token (`AGENT.md:110-111`).
- Clean-room law (`AGENT.md:22-30`): evidence is a question generator only; public standards
  are the default spec source.

## Decision

### `.bloodpart` state store

- **One file per job** plus a per-job temp folder:
  - `<temp>/<job-id>/job.bloodpart` — JSON document, `"version": 1` field for format changes;
  - `<temp>/<job-id>/part-<n>` — raw bytes for segment `n`.
- The `.bloodpart` holds only what resume needs: job id, save path, source URL, non-secret
  request fields (method, `Range`-relevant length, `Last-Modified`/`ETag` validators),
  queue id, job state, and the ordered segment table `{id, start, end, done}`. It holds no
  download bytes.
- **Committed offset** for a segment = the part file's actual size, cut back to
  `min(done, file size)`. On load the state is trusted only after this check.
- **Writes are atomic**: write `job.bloodpart.tmp`, flush, then replace the old file with an
  OS rename. Save on every job state change (start, pause, stop, segment complete) and at
  most once per second while bytes are landing.
- **Recovery rule**: if the state file is missing/corrupt, or the segment table does not
  cover `[0, size)`, discard the parts and restart the job from zero (matching the "rebuild"
  behaviour in `docs/rea-evidence/engine-segmentation.md:103-107`). Complete files are
  assembled by appending parts in order, then the parts and the `.bloodpart` are removed
  (`docs/rea-evidence/engine-segmentation.md:124-128`).
- **No credentials in `.bloodpart`**: `Authorization`/`Cookie` values are re-attached on
  resume from the user's site-credential store. Temp parts stay under the user's per-user
  temp area.
- Rejected: a registry-backed store like the reference product (format would be copied
  expression and it does not suit large structured state) and an append-only journal
  (ponytail: JSON snapshot is enough; add a journal only if crash-loss in the 1 s window
  shows up in the PH crash-recovery test).

### Local API auth token

- `engine/api` binds `127.0.0.1` only (never `0.0.0.0`), port chosen at start; the port and
  a 32-byte random token (hex) are written to a per-user runtime file under
  `%LOCALAPPDATA%\BloodIDM\` readable by the current user and no one else.
- The token is generated from the OS random source at each engine start, never logged, and
  replaced on start.
- Every request must send `Authorization: Bearer <token>`; missing/wrong token → `401`.
  The server rejects a non-loopback `Host`/`Origin` header (DNS-rebinding guard).
- Holders: `nmh/` (ADR 0001) and the WebView2 shell read the runtime file. The browser
  extension never sees the token — it only speaks native messaging.
- Ceiling: any same-user process that reads the runtime file can call the API. This is the
  accepted threat model for v1 (no per-client permissions).

### Clean-room policy

- **Inputs to specs** are: behaviour facts in `docs/rea-evidence/*.md` and public standards
  (RFC 9110/9112/8216/6266/6265, RFC 959, DASH-IF IOP, Chromium/MDN native messaging docs
  listed in the evidence notes' "Public standard mapping" sections). Standards win on any
  conflict; evidence only tells us *what* a user sees.
- **Never copied**, in any form: code, decompiler output, literal strings, resource ids,
  icons, layouts, config/registry formats, wire opcode numbers, field names of the reference
  product. Our identifiers and formats come from our own definitions (`.bloodpart` JSON,
  NMH message kinds, API method names).
- Specs describe observable behaviour ("resume continues from the last committed byte",
  "grows to N connections"), never how the reference implements it.
- **Traceability**: every FRD line cites either an evidence note (section/line) or a standard
  clause, as required by the PA gate (`AGENT.md:93-94`). A line with neither is deleted, and
  when evidence is doubtful we drop it and re-derive from the standard.
- Review question for every spec sentence: "does this read like a description of the
  reference product's internals?" If yes, rewrite or delete.

## Consequences

- A downloaded job is resumable after kill/power loss with at most ~1 s of rework; corrupt
  state is recoverable by restarting the job, never by half-trusting it.
- State format changes need a `version` bump and a migration/restart path.
- The local API is safe from other machines and from casual browser-origin probes, not from
  a same-user process — documented above as the v1 ceiling.
- Clean-room review stays checkable: each spec line points to a standard clause or an
  evidence note, and anything implementation-shaped is flagged.
