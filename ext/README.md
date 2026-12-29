# Blood IDM extension

MV3 extension (Chrome/Edge + Firefox) that hands browser downloads to the Blood IDM engine via the
native messaging host `com.bloodidm.nmh`.

## Build / test

```
node ext/scripts/build.mjs      # ext/dist/chrome + ext/dist/firefox
node ext/scripts/lint.mjs       # static checks
node --test ext/tests           # unit + integration tests
node ext/scripts/t1a-browser-test.mjs   # real Chrome evidence (needs build/BloodIDM.exe + NMH)
```

Stable IDs: Chrome `caggjiglglibaojhnehgfphmopcmapab` (manifest `key`), Firefox
`{bd2f9483-8522-42f4-a849-9ae97a8a22d8}`.

## Settings (popup)

- **Take over file downloads** toggle, default ON. OFF = normal browser downloads.
- **Excluded sites**: one host per line (`example.com` also excludes `*.example.com`). "Exclude this
  site" adds the active tab host. Stored in `chrome.storage.local` key `bloodSettings`.
- Engine status and queued count shown in the popup.

## Auto-takeover (T1a)

- Chrome/Edge: top-level `downloads.onDeterminingFilename` listener holds `suggest` until the
  decision, cancels the browser download, sends `download.add` with Referer/Cookies forwarded, or
  queues when the engine is unreachable.
- Firefox: top-level `downloads.onCreated` pause -> hand-off -> cancel/resume.
- Content-script click net: capture-phase click on `a[href]` with a downloadable extension or
  `download` attribute -> `ext.takeoverClick` -> engine/queue.
- Browser-observed redirects (`webRequest.onBeforeRedirect`) resolve click-net redirect pages;
  browser download events use the resolved `finalUrl`.
- Engine unavailable: extension calls optional NMH `engine.start` (params `{}`), polls ping ~4 s,
  then queues; queue flushes when ready.

## Context menu (T1b)

"Download with Blood IDM" is always enabled for link, image, video, audio, selection and page
contexts; "Download all links…" for page. Engine state never disables a menu. Menu clicks queue
downloads when the engine is down. Keepalive keeps the NMH port warm and reconnects on disconnect.

See `docs/ext-reverse-engineering.md`, `logs/t1a-auto-takeover.md`, `logs/t1b-contextmenu.md`.
