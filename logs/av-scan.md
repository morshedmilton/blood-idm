# Blood IDM v0.2.0 — AV / SmartScreen scan

> **Historical (pre-G7 rebuild):** the SHA-256 values below are for earlier build artifacts. Final hashes: `docs/release-notes-v0.2.0.md` / `logs/FINAL-REPORT-v0.2.0.md`.

- Date (UTC): 2026-12-28
- Scanner: Windows Defender `C:\Program Files\Windows Defender\MpCmdRun.exe` custom scan (`-Scan -ScanType 3 -File <path> -DisableRemediation`).
- Command pattern: `MpCmdRun.exe -Scan -ScanType 3 -File "<absolute path>" -DisableRemediation`; exit code captured after each.

| Artifact | Size (bytes) | SHA-256 | Defender result | Exit |
|---|---:|---|---|---:|
| `build/BloodIDM.exe` | 2,620,416 | `A071B4EC6FEE53BC64A7881115348CCAF7F806349047A769996EA837AB546FF8` | Scan finished. found no threats. | 0 |
| `build/blood-nmh.exe` | 612,864 | `28CD2B2DF235E2E69F5192D8D2FA83076E63A7EF7762C02C315A3E3775EF86F5` | Scan finished. found no threats. | 0 |
| `build/BloodIDM-Shell.exe` | 50,111,195 | `9255A3FF38A658DAF4450AE3609CC41BBE41612E162944DFE744CF143130C13B` | Scan finished. found no threats. | 0 |
| `dist/BloodIDM-Setup-0.2.0.exe` | 48,543,069 | `C9A6B03619B6B9670F1CCF10B577C1581447FC745FBCA609987AA36E6C54BD9D` | Scan finished. found no threats. | 0 |

Raw output excerpts:

```
Scanning E:\! Don't Sleep\Blood IDM\build\BloodIDM.exe found no threats.
Scanning E:\! Don't Sleep\Blood IDM\build\blood-nmh.exe found no threats.
Scanning E:\! Don't Sleep\Blood IDM\build\BloodIDM-Shell.exe found no threats.
Scanning E:\! Don't Sleep\Blood IDM\dist\BloodIDM-Setup-0.2.0.exe found no threats.
```

`Get-MpThreatDetection` returned no rows in this session. `Get-MpComputerStatus` returned no rows (Defender status cmdlet unavailable/blocked in this shell), so signature version/date could not be recorded; the on-demand scanner itself ran and returned exit 0 for all four files.

## Signature status / SmartScreen

`Get-AuthenticodeSignature build\BloodIDM.exe,build\blood-nmh.exe,build\BloodIDM-Shell.exe,dist\BloodIDM-Setup-0.2.0.exe` → all four `NotSigned` (no code-signing certificate).

Unsigned release warning (also in `docs/release-notes-v0.2.0.md`): these binaries and the installer are not Authenticode-signed. Windows SmartScreen / browser download protection may show an "unknown publisher" warning or block the download on some machines; users must verify the SHA-256 hashes above and choose "More info → Run anyway" only if they trust the source. This is expected for an unsigned open-source preview, not a malware detection. Code signing is an owner action for a later release.

Not run: VirusTotal / online multi-engine scan (no API key; not attempted) and an actual SmartScreen UI warning capture in a clean browser profile (behavior is inferred from `NotSigned` status; the Defender on-demand scans above are the direct evidence).
