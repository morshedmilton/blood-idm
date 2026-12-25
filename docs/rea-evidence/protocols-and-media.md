# Protocols and media detection — behavioural evidence

**Target & method.** Shipped IDM 6.43 (`IDMan.exe`, SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02`, 6,724,096 bytes; identity from `[I1]`).
Observed PE header is PE32 / x86 (32-bit) in the PE tables (REA `inspect-pe-imports`, `[I1]`); downstream specs must not assume x64.
Read-only study only: no IDMan.exe execution, no download, no network capture (all checks were the static REA/Ghidra runs listed in the Evidence key: `[S1]`, `[S2]`, `[I1]`, `[I3]`, `[I4]`, `[I5]`, `[X1]`, `[X5]`, `[G]`). Everything below is **static** evidence
(code/strings/PE tables), not runtime observation.

**Evidence key** (REA 7.1.0 CLI, Ghidra 12.2 provider; analysis project built from an identical copy by `analyzeHeadless` 12.2):
- `[S1]` REA string search `ev_874f7c5b579dee0acc961f16f501e23011ab2bda7a85023826edce208bedefe2` (protocol/HTTP regex, 60 matches)
- `[S2]` REA string search `ev_c46bd76f4a901531de00b5dfa72b1c68a10daf244d8d2600c420ac86bd2b9d66` (media/HTTP-header regex, 37 matches)
- `[I1]` REA PE imports `ev_faef787d05d56ef54072e0ce336edee650d03f2846a468fabbdfc76456fdd741` (IDMan.exe, parent `ev_ff933b08…`)
- `[I3]` REA PE imports `ev_09dc4632cf743a7636130dcc4ba73e9aa16ad6167dec6efd789ff0fbee486636` (IDMNetMon64.dll)
- `[I4]` REA PE imports `ev_9b9d79c6ca68939296fff2bbd101f9ddc355e8fe1ab41ba94bd876ad4a3e78f8` (IDMMsgHost.exe)
- `[I5]` REA PE imports `ev_edcf5b2b3b41bf2fd98b03f98a6389e074cd9b12eb79b36d343becde5d6d5901` (IDMGetAll64.dll)
- `[X1]` REA native exports `ev_a0ea3702b50624db9da67c6cba67a2d22d712fb5bcb0095de28d72bd5704e838` (IDMFType64.dll)
- `[X5]` REA native exports `ev_3ab45ba8844117462ed87857316db7a54fb878ea6fe11334a594f32e7c7d2fed` (IDMVMPrs64.dll)
- `[G]` Ghidra 12.2 post-script decompilation / xref on the analyzed copy (image base 0x400000; addresses below are VAs)
- `[raw]` printable-string scan of the binary; offsets below are file offsets (rdata VA = offset + 0x401000)

## 1. Observed behaviors

### URL schemes and HTTP request construction
- Recognised URL schemes: `http`, `https`, `ftp`, `mms`, `rtmp`, `rtmpt`, `rtmpe`; an unknown scheme is rejected with an error message `[raw 0x3070c0, 0x3070a0, 0x3074e0, 0x307098, 0x3070b8, 0x3070ac, 0x30c7b0, 0x329af8]`.
- Request writer emits `METHOD target HTTP/1.1`, `Host`, `User-Agent`, `Accept`, up to 16 optional header slots, then CRLFCRLF; two template variants exist (`0x740b68`, `0x743198`) `[S1]`, filled by `FUN_0058e630` `[G]`.
- Methods observed: `GET` (default), `HEAD`, `POST` (`raw 0x33fe64/0x33fe6c/0x33fe70`), chosen by flags in `FUN_0058e630` `[G]`.
- `FUN_0058e630` replaces characters outside an ASCII allowlist (alphanumerics plus a small punctuation set) in the request target with `_` `[G]`.
- Default User-Agent fallback is the MSIE-10 / Windows NT 6.1 / Trident 6.0 compatibility string (`0x70e050`, `FUN_0042dfe0`, also `FUN_00485af0`); a configured UA overrides it, and a UI option exists for a UA used on manually added downloads `[raw 0x415a94; G]`.
- `FUN_005defe0` ingests browser/extension-supplied headers into the request: `Cookie`, `Cookie2`, `Accept`, `Accept-Encoding`, `Accept-Language`, `Accept-Charset`, `Origin`, `Content-Type`, `Range` (incl. `bytes=0-N`), `Authorization: Basic`, `Proxy-Authorization`; conditional/hop-by-hop headers (`If-Range`, `If-Match`, `If-None-Match`, `Upgrade`, `TE`, `Trailer`, `DNT`, `Upgrade-Insecure-Requests`) are filtered out `[G; S1 0x746800–0x746ee4; raw 0x345754–0x3458d0]`.
- Range request templates: `bytes=0-`, `bytes=0-N`, `bytes=N-`, `bytes=N-M` (`0x740d84/0x740d6c/0x740d98/0x740db0`) `[S1]`, chosen in `FUN_0058e630` `[G]`.
- Response header handling (`FUN_0058fb50`, pumped per line by `FUN_00592b60`): `Accept-Ranges` (`none` selects a distinct no-range state), `Content-Range` (total length and bounds), `Content-Length`, `Transfer-Encoding` (`chunked` recognised case-insensitively in a comma-separated token list), `Content-Encoding` (`gzip`, `x-gzip`, `deflate`, `x-deflate`, `br`/`brotli`, `zstd`), `multipart/byteranges` + `boundary`, `Content-Type` (incl. charset parsing) `[G; S2 0x7403e8, 0x740420, 0x741070; raw 0x33f3a8–0x33f3e8]`.
- Range restart failures fall back to re-downloading from offset zero (server restart-unsupported error path) `[raw 0x34100c, 0x341050; G FUN_0059ffa0]`.
- Requests advertise `Accept-Encoding: gzip, deflate` by default; alternate `identity` and explicit value forms exist `[raw 0x33fc20–0x33fc54]`. A `.gz`/`.tgz` response target sets an automatic-decompress flag `[G FUN_00592b60]`.
- 3xx handling: `301`, `302`, `303`, `307`, `308` are the redirect codes in the status dispatcher; `300`, `305`, `306` do not appear there. On redirect it extracts `Location` (`FUN_00585390`, `0x740478`) and re-issues the request; missing/empty Location is an error `[G FUN_00587f30 @0x587f30 immediates 0x12d,0x12e,0x12f,0x133,0x134; S1]`.
- Other explicit status branches in `FUN_00587f30`: `200`, `206` (updates range offset/total from `Content-Range`), `401`, `403` (YouTube-specific sub-branch), `404`, `406`, `407`, `416` `[G]`.
- Besides 3xx, redirect-check helpers with stage markers (s1/s2/s3) and buffer/read counters exist in the connection state machine; HTML/JS `location=` / `location.href` patterns also appear, suggesting page-level redirect detection `[raw 0x340e18–0x340f40, 0x32f1b0; G FUN_0059df40]`.
- `Content-Disposition` is parsed only on status 200 and 206; `attachment` vs `inline` is noted; `filename` quoted/unquoted and RFC 5987 `filename*` (`UTF-8''`, `ISO-8859-*`, `windows-125*`) are handled `[G FUN_0058fb50; S2 0x740fac]`.
- Within `Content-Disposition` handling, a derived filename beginning with `text/html` is rejected via an exception path `[G FUN_0058fb50]`.

### Authentication, cookies, proxies, FTP
- `WWW-Authenticate` parser recognises `Basic`, `Digest` (when the value does not contain NTLM), `Bearer`, and records an NTLM marker; Digest parameters extracted: `realm`, `nonce`, `qop`, `algorithm`, `opaque`, `stale` `[G FUN_0058fb50; S1 0x740fd8, 0x741010]`.
- Basic auth header = Base64 of `user:password`; username `anonymous` skips the header unless a flag is set `[G FUN_00586310; S1 0x7405f4]`.
- Digest header emits `username, realm, nonce, uri, qop, nc, cnonce, response, opaque`; `md5-sess` and `auth-int` literals exist (`raw 0x33d064/0x33d070`) `[G FUN_0058e630; S1 0x740dd0; raw]`.
- `Proxy-Authenticate` handles Basic and Digest similarly; digest proxy auth includes optional `charset=utf-8`, `hashed-dirs`, `service-name`, `channel-binding` fields `[G FUN_0058fb50, FUN_00592440; S1 0x741138, 0x741158]`.
- Cookies: the `Set-Cookie` response field is processed by the header handler (`0x740ef0` xref 0x591d7d) and a dedicated set-cookie processing error path exists (`raw 0x33f9b4`). Cookie sources include Chromium-family SQLite stores (Chrome, Edge, Brave, Vivaldi, Opera, Yandex paths; host-keyed SQL queries) and Firefox `cookies.sqlite`; `sqlite3_*` names appear but not in the PE import table. IE cookie API `InternetGetCookieExA`/`InternetSetCookieA` is referenced in the network path `[G FUN_0056eee0, FUN_00570560, FUN_0056ec50, FUN_0058a48d; raw 0x33c62c–0x33cc80, 0x31b820]`.
- Proxy configuration has separate HTTP, HTTPS and FTP proxy entries plus SOCKS settings (host, port, credentials, SOCKS type, remote-DNS flag) `[raw 0x3083b8–0x3084fc]`.
- HTTPS through proxy uses `CONNECT host:port HTTP/1.1` with `Host`, `User-Agent` and optional `Proxy-Authorization` `[G FUN_00592440; S1 0x7410f8]`.
- SOCKS4/SOCKS5 hand-shakes include IPv4/IPv6/domain-name connect and username/password auth; preset local proxy pairs on ports 9050 and 9150 exist `[raw 0x33c008–0x33c25c, 0x31912c–0x319180]`.
- Automatic proxy: `WinHttpGetProxyForUrl` referenced in `FUN_004b9650`; IE auto-proxy DLL init `InternetInitializeAutoProxyDll` referenced in `FUN_004b9ca0`; PAC scripts are cached in IDM's own settings storage as `.pac` files `[G; raw 0x318f90, 0x319044, 0x31adfc–0x31af04]`.
- FTP control connection sequence observed in strings: read banner, `USER`/`PASS` (also proxy `USER`/`PASS`), `TYPE`, `PASV` (or active `PORT %d,%d,%d,%d,%d,%d`) for the data channel, `REST %I64d` to resume, `MDTM` for modification time, file size parsed from the `RETR` reply (with a size-not-found fallback), `CWD`, `LIST`, `RETR`, `NOOP`, `QUIT`; an explicit `SIZE` command literal and `EPSV` were not found `[raw 0x33d1f8–0x33df60, 0x32c9e8–0x32cad0]`.
- PE imports of IDMan.exe: WS2_32 delay-loaded (23 entries whose names were empty/ordinal in the parsed table) and WININET delay-loaded (7 URL/cookie helpers: `InternetCrackUrlA`, `InternetCanonicalizeUrlA/W`, `InternetCombineUrlA`, `InternetGetCookieA`, `InternetSetCookieA`, `GetUrlCacheEntryInfoW`); no WinHTTP static import `[I1]`.
- HTTP/2 markers exist: `PRI * HTTP/2.0`, SETTINGS/HEADERS error strings, pseudo-header names `:method/:path/:scheme/:authority/:status`, OpenSSL ALPN calls; TLS stack tries Schannel (`schannel.dll`) and a bundled OpenSSL, including TLS 1.3 `[raw 0x34c218–0x34d0e0, 0x345f90–0x345fbc, 0x34fc50, 0x33f16c–0x33f1ac, 0x309444]`.

### MIME/extension classification and streaming media
- Category sets exist for video, audio, programs, documents and archives, each defined as a fixed extension allowlist; the video/audio sets cover common container and codec file extensions `[raw 0x31a158–0x31a20b]`.
- MIME table maps common `video/*`, `audio/*`, `text/*`, `image/*`, `application/*` types to extensions and includes standard HLS and MPEG-TS media types; Windows registry content-type mappings and `FindMimeFromData` appear `[raw 0x30d974–0x30e000, 0x340550–0x34057c, 0x30d934, 0x344d34; S2 0x74155c, 0x74157c]`.
- `FUN_005d59a0` lazily loads `IDMFType64.dll` from the IDM directory and resolves two exported lookup functions (file-type and extension-for-MIME lookup) `[G; X1]`. The companion `IDMFType.dat` (~180 KB) starts with a product signature header — a content-signature (magic) database whose format was not decoded `[raw file header, xxd]`.
- HLS master-playlist parsing: standard RFC 8216 master tags (`#EXTM3U`, version, media, stream-info with audio/resolution/codecs/bandwidth/program-id attributes); the next non-comment line is the variant URI `[G FUN_005a60c0; raw 0x3413c4–0x341430]`.
- HLS media-playlist parsing: standard RFC 8216 media tags (version, target-duration, media-sequence, playlist-type, key, program-date-time, byterange, extinf, map with URI/BYTERANGE, endlist, discontinuity); a key tag sets a protected/encrypted flag, and one unrecognised vendor segment-info comment is ignored `[G FUN_005a6240; raw 0x341438–0x34151c; S1/S2]`.
- DASH/MPD: XML parsing yields segment-URL entries with media/source URL attributes (absolute http/https checked), plus initialization, segment-list and duration structures `[G FUN_0055ebb0 @0x55ebb0, FUN_00567460 @0x567460; raw 0x33a670, 0x33bad8]`.
- `IDMVMPrs64.dll` exports MPD-parser entry points (plus libxml2-style symbols), i.e. MPD XML is parsed by this sibling library `[X5]`.
- ISO-BMFF segment handling: movie-fragment and segment-index boxes are parsed with sanity guards (incomplete/oversized fragment); a temporary DASH-init name suffix and an init-segment parse-error path exist `[G FUN_0063f870; raw 0x39b348–0x39b5e0, 0x34073c, 0x341154]`.
- FLV: tag parser reads FLV tag headers, treats video and script-data tag types as such, bounds-checks tag body length against an 11-byte tag header, parses `onMetaData`, flags small video packets and video info/command packets `[G FUN_005ba7f0; raw 0x343068, 0x343048, 0x340c6c]`; completeness heuristic compares duration with last timestamp `[G FUN_00592e30; raw 0x340328]`.
- HLS/DASH→MP4 conversion artefacts: temporary MP4 work-file naming, separate audio-file naming, MP4 conversion stages and WebM normalisation exist `[raw 0x34452c–0x3445d8; G FUN_005cd5c0]`.
- Player detection in IDMNetMon64.dll: request/response headers examined include Content-Type, Content-Encoding, Content-Disposition, Content-Length, Location, Content-Range, Transfer-Encoding, Host, Referer, Cookie, User-Agent, Range, Authorization and prefetch-purpose headers; the module carries allowlists for media extensions and for audio/subtitle segments, a URL rule matching HLS/DASH manifest filenames (extension at path/query end), a generic-MIME fallback set, a non-download web-asset exclusion set, and player-client identifiers `[raw 0x77760–0x81f80]`.
- Site-specific extractors in IDMNetMon64 recognise popular video-site domains, manifest/JSON field names and per-site video-page URL patterns for several large streaming sites `[raw 0x7fb58–0x82cb0]`.
- Video download panel criteria (option labels paraphrased): panel shown when a multimedia request from a web player is detected; configurable panel file-type list; minimum media size (KB) thresholds separately for video and audio panel buttons; per-site exceptions; option for protected content `[UTF-16 resources raw 0x4194b8, 0x4196e4, 0x31f358, 0x31f3c8, 0x41998c, 0x41b932]`.
- Media/stream URL handoff into IDMan.exe: dispatcher `FUN_00429e30` recognises several families of internal URI schemes (HLS playlist and HLS-to-MP4 variants, DASH/MPD manifest variants including a triple-slash form rewritten by prepending an internal host to rebuild an http URL, stream/YouTube-style media handlers, Flash/FCS http/ftp variants, registration/static helpers, RTMP/RTMPE, and start/stop-network-monitor commands); it strips the scheme prefix and sets a per-request media-type flag `[G FUN_00429e30; S2 0x70d91c–0x70da18; raw 0x30c8ec–0x30cb94]`.
- Browser integration channel: the two native-messaging manifests in the install directory (`IDMMsgHost.json` Chromium variant; `IDMMsgHostMoz.json` Firefox variant) declare a stdio host named for the IDM extension, allow two Chrome extension origins and one Firefox add-on id, and point to the host executable `[both manifest files read; registry-key strings at raw 0x30a404–0x30b22c]`. IDMMsgHost.exe imports only CRT/KERNEL32/ADVAPI32/ole32 and stdio/pipe/semaphore APIs — no networking `[I4]`.
- IDMNetMon64.dll uses a product-specific named pipe whose name embeds the PID (matching prefix appears in IDMan.exe), imports WS2_32 (20 functions), USER32 (34 functions) and PSAPI, has hook API names as strings, and monitors named browser processes `[raw 0x7ee00 (UTF-16), 0x39a8f0, 0x77320; I3]`.
- Batch link capture: `IDMGetAll64.dll` exposes a COM automation class for batch link processing and imports WININET `[I5; raw 0x12da6–0x12f7e]`.

## 2. Inferred behaviors

- **INFERENCE** — Media interception is a scoring/fallback decision combining media MIME families, media file extension, a URL rule matching HLS/DASH manifest filenames, and player client identifiers; generic MIME types fall back to extension/content sniffing. *Reason:* IDMNetMon64 lists and IDMan MIME/IDMFType components above `[raw 0x77760–0x81f80, 0x30d974–0x30e000; X1]`; no single rule function decompiled, so exact precedence is unverified.
- **INFERENCE** — The video panel is suppressed for media below the configured KB thresholds when the file size is known. *Reason:* option text says the limit works only when size is known `[raw 0x31f268, 0x31f358]`; parser receives Content-Length/Content-Range before panel decision `[G FUN_0058fb50]`.
- **INFERENCE** — HLS playlists containing `#EXT-X-KEY` are treated as protected and not decrypted/downloaded by default (protected-content option exists). *Reason:* parser sets protected flag `[G FUN_005a6240]`; no AES key/decrypt code strings found; UI states protected streams cannot be downloaded `[raw 0x3217e8, 0x41998c]`.
- **INFERENCE** — HLS and DASH downloads are assembled into MP4 using the HLS-to-MP4 scheme variants, temporary MP4 work files, DASH init-segment temp files, an init-segment parse-error path, sidx/moof box parsing and explicit MP4 conversion stages. *Reason:* consistent set of conversion/assembly strings and ISOBMFF box parser functions `[raw 0x34452c–0x3445d8; G FUN_0063f870, FUN_005cd5c0; S2]`.
- **INFERENCE** — IDM reuses the browser's cookies and request headers because the extension/monitor forwards them and `FUN_005defe0`/cookie DB readers import them. *Reason:* header ingestion function + browser cookie-store paths + SQL queries `[G FUN_005defe0, FUN_0056eee0; raw 0x33c62c–0x33cc80]`.
- **INFERENCE** — Redirects re-issue the request to the `Location` URI; whether 303 forces GET or cross-host credentials are dropped is not visible in the strings traced. *Reason:* all five redirect codes share the same Location extraction helper `[G FUN_00587f30, FUN_00585390; S1 0x740478]`; no method-rewrite literal observed.
- **INFERENCE** — Native messaging host is a thin stdio↔IDM relay (likely named-pipe/window IPC), not a network component. *Reason:* imports limited to stdio/pipe/mutex/semaphore APIs `[I4]`.
- **INFERENCE** — IDMNetMon64 observes browser traffic by hooking/injecting into named browser processes (hooks, named pipe, WS2_32). *Reason:* browser process allowlist, hook API strings and imports `[raw 0x77320, 0x7ee00; I3]`; exact hook mechanism not disassembled.
- **INFERENCE** — HTTP/2 is used when negotiated via ALPN, with HTTP/1.1 fallback. *Reason:* bundled nghttp2-like error strings and ALPN symbols `[raw 0x34c218–0x34d0e0, 0x34fc50]`; no HTTP/2 runtime trace.
- **INFERENCE** — Proxies: automatic PAC/WPAD lookup via WinHTTP/IE APIs with cached PAC files; FTP negotiates passive mode with an active-mode fallback. *Reason:* FTP session state messages mention capability probing, passive-mode setup and active PORT sending `[raw 0x33d1f8–0x33df60]`; plus PAC paths observed in the automatic-proxy code `[G FUN_004b9650, FUN_004b9ca0; raw 0x318f90, 0x319044, 0x31adfc–0x31af04]`.
- **INFERENCE** — Content sniffing uses Windows `FindMimeFromData`/registry plus the `IDMFType.dat` magic database when MIME/extension are inconclusive. *Reason:* dynamic string presence and IDMFType export `[raw 0x344d34, 0x30d934; X1; G FUN_005d59a0]`; invocation point not decompiled.

## 3. Public standard mapping

- HTTP semantics: RFC 9110 — methods GET/HEAD/POST/CONNECT (§9.3), Host/`:authority` (§7.2), range requests (§14: Accept-Ranges, Range, Content-Range, 206, 416), conditional requests (§13: If-Modified-Since, If-Range, If-None-Match, ETag), authentication (§11.6 WWW-Authenticate, §11.7 Proxy-Authenticate/Proxy-Authorization), status codes (§15: 200/206/301/302/303/307/308/401/403/404/406/407/416), Location (§10.2.2), Content-Disposition (RFC 6266), Content-Encoding (§8.4), Transfer-Encoding (§7.6), `multipart/byteranges` (§14.6).
- HTTP/1.1 message syntax: RFC 9112 — request-line, Host, Transfer-Encoding chunked (§7.1), Connection handling.
- HTTP caching/validation: RFC 9111 — Cache-Control, Pragma, ETag, Date/Last-Modified, conditional revalidation.
- HTTP/2: RFC 9113 — pseudo-headers `:method/:scheme/:path/:authority/:status`, HTTP/2 preface `PRI * HTTP/2.0`; TCP connection setup per RFC 9113 (ALPN RFC 7301).
- TLS: RFC 8446 (TLS 1.3 string observed); Schannel/OpenSSL implementation details outside standard scope.
- Authentication: RFC 7617 (Basic), RFC 7616 (Digest, MD5/md5-sess/auth-int, qop, nc, cnonce, opaque, stale), RFC 6750 (Bearer); NTLM is MS-NLMP (not an IETF RFC).
- Cookies: RFC 6265 / 6265bis (Cookie, Set-Cookie); Cookie2/Cookie2 header belongs to obsolete RFC 2965.
- Filename encoding: RFC 8187 / RFC 5987 (Content-Disposition `filename*`).
- Compression: RFC 1952 (gzip), RFC 1951/RFC 9110 (deflate), RFC 7932 (Brotli), RFC 8878 (Zstandard).
- FTP: RFC 959 (USER/PASS/PASV/PORT/TYPE/REST/RETR/CWD/LIST/NOOP/QUIT), RFC 3659 (SIZE, MDTM, REST), RFC 2428 (EPSV — not observed).
- Proxy/socks: RFC 1928 (SOCKS5), RFC 1929 (SOCKS5 username/password auth); SOCKS4 original NEC spec (no RFC); proxy auto-config = Netscape PAC format + WPAD draft; HTTP proxy tunnelling via RFC 9110 CONNECT.
- HLS: RFC 8216 — media/master playlist tags (`#EXTM3U`, `#EXT-X-*`), `EXT-X-BYTERANGE`, `EXT-X-KEY`, `EXT-X-MAP`, `EXT-X-ENDLIST`; MIME types `application/vnd.apple.mpegurl`, `video/mp2t`, `audio/mp4`.
- DASH: DASH-IF IOP / ISO/IEC 23009-1 (MPD, SegmentList/SegmentURL, Initialization, `sidx`/`moof` segment indexing); ISOBMFF per ISO/IEC 14496-12.
- FLV: Adobe FLV/F4V File Format Specification (header + tags type 8/9/18; `onMetaData` script tag; AMF0).
- MIME/type: RFC 6838 (media types), Windows registry `MIME\Database\Content Type` and `FindMimeFromData` (OS API, not RFC).
- Browser handoff: Chromium native messaging protocol (length-prefixed JSON over stdio — public Chromium docs); URI schemes per RFC 3986; Windows shell URL-protocol handling (OS mechanism).

## 4. Open questions

- Runtime proof (assigned follow-up outside this static pass): exact redirect limit, method rewriting on 301/302/303 vs 307/308, cross-origin header/cookie stripping, and 401/407 retry policy.
- Digest support beyond MD5/md5-sess/auth-int (SHA-256, `userhash`, `algorithm` values) was not seen; Bearer/NTLM handling is only partially evidenced (no complete flow decompiled).
- Is HTTP/2 actually negotiated in deployment, and which TLS backend (Schannel vs OpenSSL) is selected by default?
- Encrypted HLS: is `#EXT-X-KEY` always refused, or does the protected-content option permit saving encrypted segments? No decryption implementation strings found.
- DASH profile coverage: IDMan.exe parses segment-URL entries and iso-bmff fragments `[G FUN_0055ebb0, FUN_0063f870]`; IDMNetMon64 mentions the DASH MPD schema and Representation/SegmentList/SegmentURL markers `[IDMNetMon64 raw 0x7ff98–0x80008]`; whether SegmentTemplate, Period and AdaptationSet are handled was not established, and `IDMVMPrs64.dll` internals were not decompiled.
- How content-based MIME sniffing (IDMFType.dat / FindMimeFromData) influences download interception vs extension-only classification is not mapped.
- Native-messaging / named-pipe message schema between extension, IDMMsgHost.exe, IDMNetMon64.dll and IDMan.exe was not reversed (only endpoints and imported APIs observed).
- FTP details: passive/active preference, EPSV support, FTPS/TLS upgrade (an ftps scheme token appears only in IDMNetMon64 `[IDMNetMon64 raw 0x81bd8]`), FTP-through-HTTP-proxy semantics.
- Proxy details: WPAD/PAC retrieval method and caching policy, SOCKS remote-DNS default, fallback order direct vs proxy.
- Cookie handling: browser cookie DB decryption method (Local State key handling) not inspected; whether browser cookies are attached on cross-host redirects is unknown.
- Default panel file-type list, minimum size defaults and per-site exception storage were not read from user configuration (would require live config/registry access; skipped to keep study read-only).
- Architecture note: PE tables show PE32 x86 (32-bit); confirm which architecture statement downstream specs should carry.
