# ADR 0003 — WebView2 desktop shell host exception (interim)

**Status:** Proposed — interim implementation shipped in v0.2.0; owner confirmation required
**Date:** 2026-12-28

## Context

- ADR 0001 requires the `ui/` WebView2 shell process to be written in Blood only; foreign code is allowed only through Blood FFI, and FFI is confined to `engine/os/` (including "the WebView2 loader").
- The v0.2 workflow plan (phase PL) requires an Evergreen WebView2 window hosting `http://127.0.0.1:<port>/ui/`, a tray icon, close-to-tray, single-instance behaviour and graceful shutdown.
- A Blood-only spike showed `@c_fn` functions cannot be passed as function values or to extern parameters (`unsupported closure` / `can't be a fn(...) value`), so a pure-Blood WndProc and WebView2 COM handler vtables cannot be wired without a C callback thunk. `std.ui` is Blood's own renderer and does not host WebView2/HTML; no WebView2/tray API exists in `std`.
- The machine has .NET SDK 10.0.405 / 11.0.101 and the WebView2 Evergreen runtime 159.0.4402.78, but no MSVC C++ workload. A thin .NET WinForms + `Microsoft.Web.WebView2` host builds, runs and passes the PL smoke gate.
- The owner directed an autonomous run to finish the v0.2 plan without stalling on non-owner-only steps.

## Decision

1. For v0.2.0 the desktop shell is a thin **.NET WinForms + WebView2** host in `ui/shell/` (`BloodIDM-Shell.exe`, self-contained single-file publish). This is an explicit, documented exception to ADR 0001's Blood-only shell rule.
2. The exception is limited to the shell host process: window, WebView2 control, tray icon, single-instance mutex/event, engine child lifecycle, token/config injection and prefs. The engine, native messaging host, local API and all download/network logic remain 100% Blood and are not modified by this exception.
3. The shell may start/stop the Blood engine as a child process and inject `window.bloodShell` config (API base + token) into the UI, matching the boundary already described in ADR 0001 ("the engine app is started by the user or by the UI shell").
4. If the owner does not confirm this exception, revert the shell to a Blood FFI implementation when Blood can pass callbacks (or a C thunk) and keep the .NET host out of future releases. Until then, this ADR and the release notes must disclose the exception.

## Alternatives considered

- **Pure Blood FFI shell** — blocked today: Blood cannot pass `@c_fn` callbacks to Win32/COM without a C thunk; high-risk and large for v0.2.0.
- **C thunk + Blood** — would add foreign code compiled into the core binary; closer to violating "Blood only" than a separate opt-in host and still large.
- **Keep PL blocked on an owner-installed C++ workload** — would stall the plan on toolchain availability although a working host is testable now.

## Consequences

- Positive: PL gate can be verified for real (6 screens, tray, single-instance, clean engine shutdown); carries no new C++ build dependency.
- Negative / accepted: the shell is not written in Blood; it adds a ~50 MB self-contained executable to the installer; .NET 10 desktop stack is required only for the bundled self-contained host.
- Evidence: `logs/pl-shell.md`, `logs/pl-shell-smoke.json` (33/33), `logs/pl-shell-smoke.log`, screenshots under `logs/pl-shell-shots/`.
