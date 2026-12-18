<div align="center">

# GATVer — GAT Verbal Studio

**An offline-first GAT Verbal prep platform: 14 modules (799 questions), official ETEC 24-question sections, 17 full mock tests, an AI tutor, deep statistics, and a mistake notebook — 100% offline with single-file backup.**

[![Deploy](https://github.com/Anonyoumss/GATVer/actions/workflows/deploy.yml/badge.svg)](https://github.com/Anonyoumss/GATVer/actions/workflows/deploy.yml)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev)

**[Live app](https://anonyoumss.github.io/GATVer/)**

</div>

---

GATVer turns your GAT Verbal question bank into a realistic exam simulator and a spaced-repetition study system. Every module supports a full quiz plus 4 dedicated sub-quizzes (Analogies, Sentence Completion, Contextual Error, Reading Comprehension), alongside 24-question ETEC-proportioned Parts and 48-question Full Verbal Mock Tests.

| Mode | Structure | Timing |
|---|---|---|
| **Modules (14)** | Full module or by question type | 1 min/Q or Untimed |
| **24-Q Parts (14)** | Official ETEC Verbal proportions, grouped passages | 24 min or Untimed |
| **48-Q Mocks (17)** | Full Verbal mock exams, grouped passages | 48 min or Untimed |
| **Mistake Notebook** | All missed questions + Repeat Mistakes (2+ misses) | 1 min/Q or Untimed |
| **Previous Tests** | Full history with per-question review & one-click retake | — |

## Screenshots

| Modules & Mastery | Statistics | Previous Tests | Settings |
|---|---|---|---|
| ![Modules](docs/screenshots/modules.png) | ![Statistics](docs/screenshots/stats.png) | ![Previous Tests](docs/screenshots/history.png) | ![Settings](docs/screenshots/settings.png) |

## Features

- **Clean Question Bank**: 14 modules, 799 questions, and 54 reading passages with `[Generated]` tags stripped and Contextual Error target words cleanly underlined.
- **Grouped Reading Passages**: 24-question Parts and 48-question Mocks group reading comprehension questions by passage so you never read an entire passage for one isolated question.
- **Mistake Notebook**: Automatically logs every wrong answer, tracks miss counts, highlights repeat mistakes (2+ misses), and launches custom review quizzes.
- **Statistics Dashboard**: Animated charts — accuracy trend line, per-module score bars, questions-practiced-by-topic bars, question-type donut, and mistakes-per-module heatmap.
- **Previous Tests**: Every completed attempt is stored with full per-question review. Retake any test in one click; finishing a module shows your score vs. your previous best with an improvement delta.
- **Module Mastery**: At-a-glance status on every module (Mastered ≥85%, Good, Needs Review, Retake Advised <70%) so you instantly know what to redo.
- **AI Tutor (Gemini / OpenAI)**: Per-question hints during quizzes and AI-generated study plans. Model picker covers Gemini 2.5 Flash → Gemini 4 Hydrogen, with a built-in connection tester. Keys are stored locally only.
- **Adaptive Study Plan & Streaks**: Day-by-day schedule from your exam date covering all 14 modules (3 passes each), 14 parts, and 17 mock tests, with automatic task check-off — or let AI tailor it to your weak spots.
- **Portable Persistence**: Name-only profile stored in `localStorage` with one-click JSON Export/Import backup and optional GitHub Gist sync.
- **Offline-ready installable app**: The complete quiz app is cached after the first visit. Quiz data and progress remain available offline; AI hints/plans and cloud sync require internet.
- **Bundled typography**: Roboto Flex and Plus Jakarta Sans ship with the app, so fonts don't need a network request.
- **Electron desktop build**: Linux AppImage via CI (`npm run package:appimage`).

## How it works

```mermaid
flowchart LR
    HTML["File_10_Redesigned_Fixed_v2.html"] -->|"scripts/parse_gat.py"| JSON["src/data/gatBank.json (799 Qs)"]
    JSON --> Engine["Quiz Engine (Modules / 24-Q Parts / 48-Q Mocks)"]
    Engine --> Store["localStorage (Profile, Attempts, Mistakes, Plan)"]
    Store --> Stats["Statistics & Previous Tests"]
    Store --> Backup["JSON Export / GitHub Gist"]
```

## Tech stack

- **Frontend**: React 19, TypeScript 5, Vite 6
- **Desktop**: Electron (AppImage builds)
- **AI**: Google Gemini (`generativelanguage` v1beta) or OpenAI, key stored in localStorage
- **Animation**: `motion` (`motion/react`) for layout transitions and animated SVG charts, `animejs` for SVG progress rings
- **Design**: Material 3 Expressive typography & layout hierarchy

## Local setup

```bash
npm install
cp .env.example .env.local   # optional: preconfigure keys/URLs
npm run dev
```

Environment variables (all optional — see `.env.example`):

| Variable | Purpose |
|---|---|
| `VITE_GEMINI_API_KEY` | Preconfigure a Gemini key (Settings still wins if you paste one) |

## Offline use

Open the deployed site once while online so the browser can cache the app, then use your browser's **Install app** or **Add to Home Screen** option. The app shell, question bank, quizzes, bundled fonts, and locally stored progress are available offline; AI hints/plans, cloud sync, and Gist sync still require internet.

To sync progress across browsers without a backend, enter a GitHub token with Gist access in Settings and select **Sync Gist** once. Sync is a one-way upload; keep using Export JSON for an additional backup.

To build a Linux desktop AppImage, manually run the **Build Linux AppImage** workflow from the repository's Actions tab, or run `npm ci && npm run package:appimage` locally.

To rebuild the question bank from the source HTML:

```bash
python3 scripts/parse_gat.py
```

## Deploying

Push to `main` and enable **Settings → Pages → Source: GitHub Actions**. The included `.github/workflows/deploy.yml` builds `dist/` and deploys to GitHub Pages automatically.

## Contributing

Contributions welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) first — it covers the question schema, commit style, and how to run checks locally.

1. Fork the repo and create a branch (`git checkout -b feat/my-change`)
2. Keep changes focused; run `npm run build` before pushing
3. Open a PR describing what changed and why

## Honest limits

- Primary storage is `localStorage`; clearing browser data without a JSON backup or cloud sync will reset progress.
- Gist sync uploads this device's data and does not download or merge remote edits.
- AI features need your own API key and consume that provider's quota; free tiers are per-model and rate-limited.
- Questions without an explicit `review-box` key in the source HTML are marked with an auto-verified key indicator in post-quiz review.

## Credits & licenses

Built with React, TypeScript, Vite, Electron, `motion`, and `animejs`.
