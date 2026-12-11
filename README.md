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

This type-checks the project and then builds it. The static site goes to `dist/` — you can host it anywhere or open `dist/index.html` directly in a browser.

To type-check without building:

```bash
npm run typecheck
```

## Deploy to GitHub Pages

Every push to `master` builds and publishes the site via `.github/workflows/deploy.yml`.

One-time setup: in the repo on GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**. The site is then served at https://marykrisv.github.io/pickleball-queue/.

## Features

- Add players individually or in bulk
- Fixed pairs: link two players so they are always picked together and always on the same team. Pair or unpair at any time, including mid-game — two paired while apart finish the game they are in, then join up. If one of a pair rests, the pair is unpaired so the other keeps playing. Pairs never split, so unpaired players team up with each other; if only one player is left unpaired, the queue marks them as having no one to team with
- Configurable number of courts
- Pick players by hand: edit who is on a court mid-game, or choose four yourself to start a game on an empty court
- Three queue types, picked under Settings → Queue type and switchable mid-session:
  - **Winners stay & split** — one line; winners stay on and split, out after a 2-game streak
  - **Winners / losers brackets** — winners play winners and losers play losers, alternating
  - **Round robin** — all four come off after each game and wait for the other courts to finish; the next games then start together, with partners and opponents mixed so people play with different players. Sitting out is shared around: whoever sat out the last round plays the next, the people who have sat out least are the next to sit, and each player's sit-out count is shown under **Sat out** in the Players card and in the leaderboard
- Live per-court timers; durations captured into history
- Score entry on each court: type both teams' scores and save; the higher score wins, and scores show in the game history and exports
- Undo (Cmd/Ctrl+Z) for every mutation
- Session name + date with live stats (players, played count, games, total play time)
- Leaderboard with W, L, GP, Win%, Best Streak — collapsible at the bottom
- End Session archives to `localStorage`; Past Sessions modal lets you view, re-export, or delete
- Auto-saves the live session to `localStorage` so a refresh doesn't lose state
- Export CSV, Markdown (clipboard), JSON, or PDF

## Tech

- React 19 + TypeScript (strict)
- Vite
- Vanilla CSS (no UI library)
- React Context + useReducer for state
- `localStorage` for persistence

## Project layout

```
src/
  types.ts        Shared types: players, courts, queue types, app state
  util.ts         Small general helpers (shuffle, formatting, ...)
  game/           The rules, as plain functions with no React
    fillCourts.ts   Seating the next four on an empty court
    winnersStay.ts  Winners stay & split
    roundRobin.ts   Round robin picking and team mixing
    fixedPairs.ts   Keeping fixed pairs together
    lines.ts        The waiting line and the winners/losers queues
    courts.ts, teams.ts, players.ts, results.ts, scores.ts, leaderboard.ts, queueTypes.ts
  state/          App state
    actions.ts      Every action the UI can dispatch
    reducer.ts      Routes each action to its handler
    handlers/       One function per action (players, games, session)
    storage.ts      Saving and restoring sessions in localStorage
    store.tsx       React context provider and the useStore hook
  exports/        CSV, Markdown, JSON and PDF exports
  components/     React components (courts/ holds the court cards)
```
