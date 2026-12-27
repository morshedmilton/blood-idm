# CRT shim (vendored)

Minimal MSVC-compatible CRT import stubs so Blood/clang can link native test
binaries on Windows without Visual Studio Build Tools installed.

These files are project-built compatibility stubs, not Microsoft CRT binaries.
`scripts/native.cmd` prepends this directory to `LIB` and `INCLUDE` and appends
the installed Windows SDK 10 x64 `um`/`ucrt` directories. No files are loaded
from `%TEMP%` or from caller-provided `LIB`/`INCLUDE`.

## Contents

| File | Role |
| --- | --- |
| `crt_shim.c` / `crt_shim.obj` | Entry point (`mainCRTStartup`), command-line parsing, `printf`/`snprintf`, mem* helpers, TLS directory |
| `chkstk_x64.s` / `chkstk_x64.obj` | x64 `__chkstk` stack probe |
| `empty.c` / `empty.obj` | Empty object member used to make placeholder archives valid |
| `msvcrt.lib` | Import library for the UCRT `api-ms-win-crt-*` DLL exports |
| `vcruntime.def` / `vcruntime.exp` / `vcruntime.lib` | Import library for `vcruntime140.dll` exports |
| `legacy_stdio_definitions.lib`, `oldnames.lib` | Placeholder archives (empty member) satisfying default link inputs |

## Rebuild notes

Compiled with LLVM clang targeting x86_64-pc-windows-msvc (from the same
machine) and archived with `llvm-lib`/`llvm-ar`. Outputs are checked in so a
clean checkout links without running a build step first. If the stubs change,
rebuild the `.obj` files and re-archive `vcruntime.lib`/`msvcrt.lib` with
LLVM's `lib.exe` (`llvm-lib`).

## SHA-256

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| chkstk_x64.obj | 318 | 9c3d651eb0c118d3e2e68c5b16ee2b998603bec060b024412210f91627893bf8 |
| chkstk_x64.s | 302 | ec8261680975f51346e3b604923be9ad96a70269dc0a7500466016ddef35abec |
| crt_shim.c | 3343 | 5fe138a88a7b3df048d97c7d5e8c78879f58f7a1a5cc2e46883aa92d79a6650f |
| crt_shim.obj | 3035 | f8d525b88a813ab977e2bf328b9f8880014cbad136925bbc02e029d3e106b530 |
| empty.c | 0 | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| empty.obj | 624 | 43ef5f5f77db1215b13a686234444ecc213f6ce2be7c9436806c41d138b42f03 |
| legacy_stdio_definitions.lib | 948 | 5be43ac42e4baecd173086e05fb819ff989d14d751ad8a6f9f94416adc67dae0 |
| msvcrt.lib | 285588 | 7ef4eac926bf597d2f243f16cdfed7e0db22cb3ca34a1d7e088a84c994a03d66 |
| oldnames.lib | 948 | 6b67887df1df5df7d8122b9a704e161bd6aed1a8ae4e2cb59b6299f4dcd77851 |
| vcruntime.def | 1414 | ccc3da9b24aeeb0487b9d25ef4fc1f08bc6f3581677f2fdbabfa329c30a628b7 |
| vcruntime.exp | 10042 | 0206fc5d9881cf80460c5ab220a506b484089017de9207de3a75571aac142f7f |
| vcruntime.lib | 4146 | f4fada87dbd47230982ff206e3833a10a1d041fd5d4afdc97ca86565a7aac45d |

## License

Project-authored test/link shim for Blood IDM; same license as the repository
(see `LICENSE` at the repo root). No Microsoft source or binaries are included.
