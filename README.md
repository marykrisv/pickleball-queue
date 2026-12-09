# Pickleball Queue

A doubles queueing system with winners/losers brackets, winners-stay-and-split and round robin queues, live court timers, undo, session archiving, and exports.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:1420.

## Build for production

```bash
npm run build
```

The static site goes to `dist/` — you can host it anywhere or open `dist/index.html` directly in a browser.

## Deploy to GitHub Pages

Every push to `master` builds and publishes the site via `.github/workflows/deploy.yml`.

One-time setup: in the repo on GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**. The site is then served at https://marykrisv.github.io/pickleball-queue/.

## Features

- Add players individually or in bulk
- Fixed pairs: link two players so they are always picked together and always on the same team
- Configurable number of courts
- Three queue types, picked under Settings → Queue type and switchable mid-session:
  - **Winners stay & split** — one line; winners stay on and split, out after a 2-game streak
  - **Winners / losers brackets** — winners play winners and losers play losers, alternating
  - **Round robin** — all four rotate off after each game, and partners and opponents are mixed so people play with different players
- Live per-court timers; durations captured into history
- Score entry on each court: type both teams' scores and save; the higher score wins, and scores show in the game history and exports
- Undo (Cmd/Ctrl+Z) for every mutation
- Session name + date with live stats (players, played count, games, total play time)
- Leaderboard with W, L, GP, Win%, Best Streak — collapsible at the bottom
- End Session archives to `localStorage`; Past Sessions modal lets you view, re-export, or delete
- Auto-saves the live session to `localStorage` so a refresh doesn't lose state
- Export CSV, Markdown (clipboard), JSON, or print

## Tech

- React 19
- Vite
- Vanilla CSS (no UI library)
- React Context + useReducer for state
- `localStorage` for persistence
