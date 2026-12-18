<div align="center">

# ScholarGAT Verbal Studio

**An interactive GAT Verbal quiz platform, mistake notebook, and adaptive study planner built from 14 modules (799 questions) and the official ETEC GAT Test-Taker's Guide.**

[![Deploy](https://github.com/Anonyoumss/gat-verbal-studio/actions/workflows/deploy.yml/badge.svg)](https://github.com/Anonyoumss/gat-verbal-studio/actions/workflows/deploy.yml)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev)

**[Live app](https://anonyoumss.github.io/gat-verbal-studio/)**

</div>

---

ScholarGAT Verbal Studio turns your 14-module GAT Verbal bank into a realistic exam simulator and spaced-repetition study system. Every module supports a full quiz plus 4 dedicated sub-quizzes (Analogies, Sentence Completion, Contextual Error, Reading Comprehension), alongside 24-question ETEC-proportioned Parts and 48-question Full Verbal Mock Tests.

| Mode | Structure | Timing |
|---|---|---|
| **Modules (14)** | Full module or by question type | 1 min/Q or Untimed |
| **24-Q Parts (14)** | Official ETEC Verbal proportions, grouped passages | 24 min or Untimed |
| **48-Q Mocks (17)** | Full Verbal mock exams, grouped passages | 48 min or Untimed |
| **Mistake Notebook** | All missed questions + Repeat Mistakes (2+ misses) | 1 min/Q or Untimed |

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Local setup](#local-setup)
- [Deploying](#deploying)
- [Honest limits](#honest-limits)
- [Credits & licenses](#credits--licenses)

---

## Features

- **Clean Question Bank**: 14 modules, 799 questions, and 54 reading passages with `[Generated]` tags stripped and Contextual Error target words cleanly underlined.
- **Grouped Reading Passages**: 24-question Parts and 48-question Mocks group reading comprehension questions by passage so you never read an entire passage for one isolated question.
- **Mistake Notebook**: Automatically logs every wrong answer, tracks miss counts, highlights repeat mistakes (2+ misses), and launches custom review quizzes.
- **Adaptive Study Plan & Streaks**: Generates a day-by-day schedule from your exam date and daily study hours covering all 14 modules (3 passes each), 14 parts, and 17 mock tests, with automatic task check-off.
- **Portable Persistence**: Name-only profile stored in `localStorage` with one-click JSON Export/Import backup.
- **Offline-ready installable app**: The complete quiz app is cached after the first visit and can be installed from a supported browser. Quiz data and progress remain available offline.
- **Bundled typography**: Roboto Flex and Plus Jakarta Sans ship with the app, so fonts don't need a network request.
- **Reconnect sync**: When configured with a GitHub token and private Gist, local progress is uploaded when the app detects a connection again.

## How it works

```mermaid
flowchart LR
    HTML["File_10_Redesigned_Fixed_v2.html"] -->|"scripts/parse_gat.py"| JSON["src/data/gatBank.json (799 Qs)"]
    JSON --> Engine["Quiz Engine (Modules / 24-Q Parts / 48-Q Mocks)"]
    Engine --> Store["localStorage (Profile, Attempts, Mistakes, Plan)"]
    Store --> Backup["One-click JSON Export / Import"]
```

## Tech stack

- **Frontend**: React 19, TypeScript 5, Vite 6
- **Animation**: `motion` (`motion/react`) for layout transitions, `animejs` for SVG progress rings
- **Design**: Material 3 Expressive typography & layout hierarchy

## Local setup

```bash
npm install
npm run dev
```

## Offline use

Open the deployed site once while online so the browser can cache the app, then use your browser's **Install app** or **Add to Home Screen** option. The app shell, question bank, quizzes, bundled fonts, and locally stored progress are available offline; AI hints/plans and GitHub sync still require internet. Linux users can instead build and run the standalone AppImage.

To sync progress across browsers, enter a GitHub token with Gist access in Settings and select **Sync Gist** once to create the private backup. Later, the app uploads local changes when connectivity returns (or when the app is opened online). Sync is a one-way upload from this device; it does not merge changes made on another device. Keep using Export JSON for an additional backup.

To build a Linux desktop AppImage, manually run the **Build Linux AppImage** workflow from the repository's Actions tab. Download the `GATVer-AppImage` artifact from that workflow run. The same package can be built locally with `npm ci` followed by `npm run package:appimage`.

To rebuild the question bank from the source HTML:

```bash
python3 scripts/parse_gat.py
```

## Deploying

Push to `main` and enable **Settings → Pages → Source: GitHub Actions**. The included `.github/workflows/deploy.yml` builds `dist/` and deploys to GitHub Pages automatically.

## Honest limits

- All user data is stored locally in `localStorage`; clearing browser data without a JSON backup will reset progress.
- Offline mode requires one initial online visit in a supported browser and a secure context (HTTPS or localhost). Background sync requires the app to be open when connectivity returns; opening it again while online also syncs.
- Gist sync uploads this device's data and does not download or merge remote edits. Review/export data before syncing if you use multiple devices.
- Questions without an explicit `review-box` key in the source HTML are marked with an auto-verified key indicator in post-quiz review.

## Credits & licenses

Built with React, TypeScript, Vite, `motion`, and `animejs`.
