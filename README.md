# Kagaz — a quieter place to read

Kagaz (कागज़, "paper") is a reading room for **PDFs, newspapers, books (EPUB / TXT / Markdown), image pages, and text you paste yourself**. Pages look like real paper — deckled handmade sheets, ruled notebook pages, parchment, newsprint, or clean classic — and every word you highlight is looked up automatically and filed in a **Wordbook** you can revisit.

It is a local-first **PWA** (installable on Android from Chrome, works offline) and also ships as a **Capacitor Android project** with a native text-to-speech bridge.

![Kagaz icon](public/icons/icon-512.png)

---

## What it does

| Area | Details |
| --- | --- |
| **Formats** | PDF (multi-page, rendered with pdf.js, with a selectable text layer), EPUB 3/2 (chapters + table of contents + cover), TXT, Markdown, images (JPG/PNG/WEBP/GIF/BMP/AVIF with on-device OCR), pasted text. |
| **Paper styles** | Handmade (deckled edge, stitching, tape), Ruled (aligned rules, punched holes, margin line), Parchment, Newsprint (masthead + fold), Classic. Change it any time from **Appearance** without losing your place. |
| **Highlight → meaning → Wordbook** | Select any word, phrase, or idiom on a page. Press **Highlight & define**: Kagaz looks up the meaning, shows phonetics and senses, paints a gold highlight on the page, and saves the entry with its context sentence and source to your Wordbook. No manual definition typing. |
| **Wordbook** | Search, filter by words / phrases / idioms, review with flip cards ("Show meaning" → "Got it" / "Review again"), add a personal note, jump **In context** back to the highlight, or remove entries. |
| **Listen (TTS)** | Reading dock with **Pause**, **Resume**, and **Stop**, speed control (0.6×–2×), voice picker, and automatic page turns. The sentence being read is highlighted live. Works with the browser's speech engine, or with Android's native `TextToSpeech` inside the APK. |
| **Reading comfort** | Contents & bookmarks, full-text search with jump, bookmarks, appearance popover (paper, typeface, text size, line height), light/dark theme, reading goals, streaks, and weekly minutes. |
| **Privacy** | Everything — documents, images, highlights, Wordbook, stats, settings — is stored in the browser's IndexedDB on your device. No account, no sync, no telemetry. |
| **Offline** | The app shell, fonts, PDF worker, and the OCR engine (worker + WASM cores + English model) are precached by the service worker. |

### Keyboard shortcuts (reader)

| Key | Action |
| --- | --- |
| `→` / `←` | Next / previous page (when no panel is open) |
| `Esc` | Close the open panel, result card, or Listen dock |

---

## Run it on the web

Requirements: **Node 24+** (developed on Node 26; the Capacitor CLI used for the Android build refuses anything older than 24) and npm.

```bash
cd kagaz
npm install          # also runs postinstall → scripts/setup-ocr.mjs
npm run dev          # http://localhost:5173
```

Production build and local preview:

```bash
npm run build        # type-checks (tsc --noEmit), builds with Vite, generates the PWA service worker
npm run preview      # http://localhost:4173
```

> `public/tesseract/` (about 22 MB: worker, three LSTM WASM cores, `eng.traineddata.gz`) is created by the `postinstall` script. If it is ever missing, run `npm run setup:ocr`.

### Install as an app on Android (PWA)

1. Serve the production build over **HTTPS** (or `localhost`). `npm run preview` works for testing on the same machine; for your phone, deploy `dist/` to any static HTTPS host (Netlify, Vercel, GitHub Pages, Cloudflare Pages…).
2. Open the site in **Chrome on Android**.
3. Tap the browser menu → **Install app** / **Add to Home screen** (or the in-app **Install app** / **Get the app** button when Chrome offers it).
4. Open Kagaz from the home screen once while online — from then on it opens offline.

The **Get the app** button in the sidebar and the **Install** row in Settings show step-by-step instructions for Android, iPhone/iPad, and desktop.

Offline notes:

- PDFs, EPUBs, TXT/MD, pasted text, highlights, Wordbook, and Listen all work offline.
- Image OCR works offline too, because the Tesseract assets are precached.
- When online, definitions come from the Free Dictionary API (primary) and Wiktionary (fallback). **Offline**, Kagaz falls back to its built-in glossary and a contextual "meaning not found online" card, and still files the word in your Wordbook so you can look it up later.

---

## Native Android app (Capacitor)

The `android/` folder is a ready Capacitor 9 project (`appId: com.kagaz.reader`, `appName: Kagaz`, `webDir: dist`).

```
android/app/src/main/java/com/kagaz/reader/
├── MainActivity.java        # registers NativeTtsPlugin before super.onCreate
└── NativeTtsPlugin.java     # TextToSpeech bridge: speak({text, rate, pitch, lang}), stop(), "done"/"error" events
```

- `src/reader/useNarrator.ts` detects `Capacitor.isNativePlatform()` and `NativeTts`. On Android it speaks one short sentence at a time through `NativeTts.speak(...)` and waits for the `done` event before sending the next.
- Android's `TextToSpeech` has no pause API, so **Pause** stops the engine and **Resume** re-speaks the current sentence from its start; **Stop** cancels everything. The web build uses the browser's Speech Synthesis hold-mode pause instead.
- `AndroidManifest.xml` declares the Android 11+ `<queries>` entry for `android.intent.action.TTS_SERVICE` so the app can bind to the device's speech engine.
- Launcher icons (adaptive + legacy) and splash screens are generated by `node scripts/make-android-icons.mjs` (already applied in `android/app/src/main/res`).

### Build the APK with GitHub Actions (recommended)

`.github/workflows/android.yml` builds a **debug APK** on GitHub's runners, which already provide Java 21 and the Android SDK:

1. Push this folder as the root of a GitHub repository (the workflow reads `package.json` at the repo root).
2. Open **Actions → Build Android APK → Run workflow** (it also runs on pushes to `main`).
3. When it finishes, download the artifact **`kagaz-debug-apk`** → `app-debug.apk` and install it on your phone (allow "Install unknown apps" for your file manager/browser).

### Build locally instead

Prerequisites: **JDK 21** and the **Android SDK** (platform 37, build-tools 37.0.0) with `ANDROID_HOME` set.

```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug          # Windows: gradlew.bat assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Useful scripts:

| Script | What it does |
| --- | --- |
| `npm run android:sync` | `npm run build && cap sync android` |
| `npm run android:open` | Opens the project in Android Studio |
| `node scripts/make-icons.mjs` | Regenerates PWA icons in `public/icons/` |
| `node scripts/make-android-icons.mjs` | Regenerates Android launcher icons and splash screens |

The Android project ships with a synced copy of the latest web build in `android/app/src/main/assets/public`. Re-run `npm run android:sync` (or `npx cap sync android`) after any change to the web app so the APK picks it up.

For a **release** build you will need your own keystore (`keytool` + `apksigner` / Android Studio's Generate Signed App Bundle). Then replace `npx cap sync android` inputs as usual and run `./gradlew assembleRelease`.

> **Honest note:** the Android project, Java plugin, icons, and Gradle/CI configuration are complete, but the APK was **not compiled in this environment** because no JDK or Android SDK is installed here. The GitHub Actions workflow (or a machine with the toolchain above) performs the actual build; the web app itself was built and exercised end-to-end in headless Chrome.

---

## How the pieces work

### Meaning lookup (`src/lib/lookup.ts`)

1. Long selections are trimmed to a sensible phrase (a whole paragraph is not sent for lookup).
2. Curated idioms and phrasal expressions are checked first.
3. **Free Dictionary API** (`api.dictionaryapi.dev`) → senses are cleaned, deduplicated (max 3), and the richest meaning group leads so homographs show the everyday meaning first.
4. **Wiktionary** REST API as fallback.
5. **Built-in glossary** of words that show up in the sample reads.
6. **Contextual fallback** card when offline or unknown — the word is still saved so nothing is lost.

### Listen (`src/reader/useNarrator.ts`)

- Every reader (reflow, PDF, image) exposes plain-text chunks with page + position info, so the same narrator drives all of them.
- On web: `speechSynthesis` with hold-mode pause/resume; on Android: the `NativeTts` plugin.
- If the layout changes mid-sentence the narrator stops cleanly with a readable message; the reflow reader reserves a fixed footer strip so opening the dock never re-paginates the page.

### OCR (`src/lib/ocr.ts`)

- `tesseract.js` runs entirely on-device (`workerBlobURL: false` keeps the worker same-origin so the service worker can serve precached assets offline).
- Importing an image starts OCR in the background; the "Read text" panel shows progress and the extracted text, where you can highlight, look up, search, and Listen.

### Storage (`src/lib/db.ts`)

IndexedDB database `kagaz-reading-room` with stores: `docs`, `assets` (PDF/image blobs), `highlights`, `vocab`, `bookmarks`, `stats`, `settings`. On first launch three sample reads are seeded: a handmade essay, a newsprint Sunday paper, and a ruled notebook.

---

## Project layout

```
kagaz/
├── src/
│   ├── pages/         Home, Library, Reader, Wordbook, Settings
│   ├── reader/        ReflowReader, PdfReader, ImageReader, ReaderShell, useNarrator, HighlightPopover
│   ├── components/    AppShell, Cover, DocCard, modals (paste text, install guide, delete)
│   ├── context/       LibraryContext (documents, highlights, vocab, stats), ToastContext
│   ├── lib/           db (IndexedDB), parsers (EPUB/TXT/MD/paste), pdf, paginate, lookup, ocr, ttsChunks, demoContent
│   ├── styles/        global.css (app, tokens, components), reader.css (reader, papers, dock, panels)
│   └── types.ts
├── public/            icons/, tesseract/ (generated by setup:ocr), manifest assets
├── scripts/           setup-ocr.mjs, make-icons.mjs, make-android-icons.mjs
├── android/           Capacitor Android project (+ NativeTtsPlugin.java)
├── .github/workflows/ android.yml (debug APK build)
├── capacitor.config.ts
├── vite.config.ts     React + vite-plugin-pwa (Workbox precache, manifest)
└── README.md
```

## Technology

React 19 · TypeScript · Vite 8 · React Router (HashRouter) · `vite-plugin-pwa` / Workbox · `pdfjs-dist` · `jszip` (EPUB) · `tesseract.js` v7 · `idb` · `lucide-react` · Fontsource variable fonts (Fraunces, Newsreader, DM Sans, Caveat) · Capacitor 9.

## Credits & licences

- Definitions: [Free Dictionary API](https://dictionaryapi.dev/) and [Wiktionary](https://www.wiktionary.org/) (CC BY-SA). Dictionary lookups require network access; nothing else leaves the device.
- [PDF.js](https://mozilla.github.io/pdf.js/) (Apache-2.0), [Tesseract.js](https://tesseract.projectnaptha.com/) and its English traineddata (Apache-2.0), [JSZip](https://stuk.github.io/jszip/) (MIT/GPLv3), [Capacitor](https://capacitorjs.com/) (MIT).
- Fonts via Fontsource: Fraunces, Newsreader, DM Sans, Caveat (SIL Open Font License).
- The three sample reads are original text written for Kagaz.
