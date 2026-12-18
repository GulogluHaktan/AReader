🇬🇧 English · 🇹🇷 [Türkçe](README.tr.md)

# aReader

**A phone-first reader for scientific papers: search all of science, paste any paper link, read it as clean reflowable text, and get recommendations when you finish.**

Inspired by [LNReader](https://github.com/lnreader/lnreader), but for research papers instead of light novels. Papers come from open sources (arXiv, Semantic Scholar, OpenAlex, open-access PDFs) instead of novel sites. PDFs are converted to a readable format **on your phone**, with no server.

![aReader screens: library, search, reader, stats](assets/demo.png)

*Library, global search, the reader on a paper, and reading stats.*

## Summary

| Problem | Method | Platform | Paper |
|---|---|---|---|
| Papers are PDFs that are painful to read on a phone, and finding them means going into arXiv or a publisher site | Global search + paste-a-link lookup, arXiv HTML reader, on-device PDF→text conversion (pdf.js), library-based recommendations | Android (Expo / React Native, minSdk 24); iOS should build but is untested | — (software project) |

Features:

- **Global search** across all fields (Semantic Scholar, OpenAlex fallback), limited to papers with a free full text.
- **Paste a link** — arXiv, ar5iv, DOI, Semantic Scholar or a plain PDF link — straight into the search box and it opens that paper.
- **Reader** — single-column serif text, themes (light / sepia / dark), font size, remembers your place, offline cache, figures, inline math (MathML), and a **side panel** to jump to Abstract / Method / Results / … or any section.
- **PDF → readable converter** — for papers without an HTML version (and your own PDFs: *Library → +*). Handles two-column layouts, hyphenation, headers/footers, headings and references. Text only: no figures from converted PDFs.
- **Recommendations** — when you finish a paper it offers similar ones; the *For You* tab learns from your whole library (✕ hides a paper).
- **Stats** — time spent reading, articles finished, streak, a 7-day chart and your most-read papers.

### System architecture

```mermaid
flowchart LR
  subgraph App["aReader (Expo / React Native)"]
    UI["Screens: Library · Search · For You · Stats · Reader"]
    DB[("SQLite: library, progress,<br/>cached text, reading log")]
    RD["Reader WebView<br/>(styles + TOC + progress)"]
    CV["Hidden WebView<br/>pdf.js + converter"]
  end
  UI --> DB
  UI --> RD
  RD --> CV
  UI -->|search, lookup, recommendations| S2["Semantic Scholar API"]
  UI -->|fallback search / related works| OA["OpenAlex"]
  RD -->|HTML full text| AX["arxiv.org/html · ar5iv"]
  CV -->|free PDFs| PDF["arXiv / open-access PDF hosts"]
```

*The app talks directly to the public APIs; there is no backend. pdf.js runs inside a hidden WebView, so conversion works offline once a PDF is downloaded.*

### Flow diagram (how it works)

```mermaid
flowchart TD
  A["Type a topic or paste a link"] --> B{"Is it a link / DOI / arXiv ID?"}
  B -- "no" --> C["Search Semantic Scholar<br/>(open-access only; OpenAlex fallback)"]
  B -- "yes" --> D["Look the paper up<br/>(Semantic Scholar, arXiv API fallback)"]
  C --> E["Paper page → Read"]
  D --> E
  E --> F{"Cached text?"}
  F -- "yes" --> L["Open in reader"]
  F -- "no" --> G{"arXiv HTML available?"}
  G -- "yes" --> H["Download article HTML,<br/>cache in SQLite"]
  G -- "no" --> I["Find a free PDF<br/>(arXiv, Semantic Scholar, OpenAlex)"]
  I --> J["Convert on-device with pdf.js"]
  J --> H
  H --> L
  L --> M["Track scroll position and active reading time"]
  M --> N{"Reached the end?"}
  N -- "no" --> M
  N -- "yes" --> O["Mark finished → similar papers"]
  O --> P["For You feed and Stats update"]
```

## Selected results

### Result 1: Jump to any section from a side panel

![Contents side panel](assets/screenshots/contents.png)

The list button opens a panel with one-tap jumps (Abstract, Method, Results, …, shown only for sections the paper has) and the full section tree, highlighting where you are.

### Result 2: A paper page and global search

| Search | Paper page |
|---|---|
| ![Search](assets/screenshots/search.png) | ![Paper page](assets/screenshots/paper.png) |

### Result 3: Recommendations and stats

| For You | Stats |
|---|---|
| ![For You](assets/screenshots/for-you.png) | ![Stats](assets/screenshots/stats.png) |

*All screenshots are in `assets/screenshots/`. The reader and contents screenshots show "Mamba: Linear-Time Sequence Modeling with Selective State Spaces" by Albert Gu and Tri Dao ([arXiv:2312.00752](https://arxiv.org/abs/2312.00752), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).*

## Installation

**Use the app (Android):** download `aReader-v1.0.0.apk` from the [Releases](../../releases) page and open it on your phone. Android will ask you to allow installing from this source. The APK is signed with a debug key — fine for personal use, not for the Play Store.

**Build from source** — requirements: Linux/macOS, Node 20+, JDK 17+, Android SDK (platform 37, build-tools 37, NDK 27.1.12297006, CMake 3.22.1).

```bash
git clone https://github.com/GulogluHaktan/AReader.git
cd AReader
npm install
npx tsc --noEmit            # sanity check
```

## Usage

```bash
npx expo start                                   # dev server (Expo Go / emulator)
npx expo prebuild --platform android             # generate android/ (not committed)
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

In the app: **Search** a topic or paste a link → open the paper → **Read**. Finished papers feed **For You**.
Optional: add a free [Semantic Scholar API key](https://www.semanticscholar.org/product/api#api-key-form) under *Settings* to avoid rate limits. The key is stored only on your device.

Expected output: the app opens on the **Library** tab; pasting `https://arxiv.org/abs/2312.00752` into Search opens the Mamba paper page.

## Reproducing the results

| Artifact | Command |
|---|---|
| Type check | `npx tsc --noEmit` |
| Release APK | `npx expo prebuild --platform android && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` |
| Run the PDF converter on a file | `npm i --no-save pdfjs-dist@3.11.174 && node scripts/test-convert.cjs paper.pdf` |
| Regenerate the embedded pdf.js bundle after editing `src/pdf/convert.js` | `python3 scripts/gen-pdfjs.py <dir containing node_modules/pdfjs-dist@3.11.174>` |
| Screenshots | `adb exec-out screencap -p > shot.png` on a device running the release build |

## Project structure

```
AReader/
├── App.tsx               # navigation (tabs + stack)
├── app.json              # Expo config (name, package id)
├── assets/               # README images and app icons
│   └── screenshots/
├── scripts/              # converter test + pdf.js bundle generator
├── src/
│   ├── api/              # Semantic Scholar / OpenAlex / arXiv clients, link parser
│   ├── components/       # cover, paper card, shared UI, recommendation list
│   ├── pdf/              # PDF → HTML converter (convert.js) and WebView host
│   ├── screens/          # Library, Search, Paper, Reader, For You, Stats, Settings
│   ├── db.ts             # SQLite: library, progress, offline text, reading stats
│   ├── importPdf.ts      # import a PDF file or link
│   └── settings.tsx      # themes, font size, API key
├── LICENSE
├── THIRD_PARTY_NOTICES.md
└── README.md / README.tr.md
```

## Legal notes

- aReader is a **client**: it stores no papers on any server. It fetches full text from open sources at your request and keeps a cache on your own device. Search only lists papers that have a free full text; it does not bypass paywalls.
- Every paper keeps the license chosen by its authors or publisher. Respect it if you redistribute anything you read.
- Be considerate with the public APIs (arXiv, Semantic Scholar, OpenAlex). The app makes only user-triggered requests.
- Not affiliated with arXiv, Semantic Scholar, OpenAlex or LNReader. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Citation, license, contact

```bibtex
@misc{areader2026,
  title  = {aReader: a phone-first reader for scientific papers},
  author = {GulogluHaktan},
  year   = {2026},
  url    = {https://github.com/GulogluHaktan/AReader}
}
```

Released under the [MIT License](LICENSE). Questions and bug reports: open a [GitHub issue](../../issues).
