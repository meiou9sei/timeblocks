# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install
npm run dev        # Vite dev server (served under /timeblocks/ — see vite.config.js `base`)
npm run build      # outputs to dist/
npm run deploy     # gh-pages -d dist (run `npm run build` first)
```

There is no test runner or linter configured.

## Architecture

Timeblocks is a React 18 + Vite single-page app with plain CSS (no component libraries) and Firebase (Auth + Firestore). `README.md` has the per-tab feature descriptions; this file covers how the pieces fit together.

### All state lives in `src/App.jsx`

`App.jsx` (~1200 lines) owns every piece of app state (`blocks`, `ideal`, `actual`, `templates`, `trees`, `gearFields`, `gearLog`, `distractions`, `mvp`, `rules`, `settings`, ...) and every handler (`handleDrop`, `handleTreeNode*`, `handleMvp*`, etc.). Components in `src/components/` are mostly presentational and receive state and callbacks as props. New features generally mean a new `useState` + handler in `App.jsx`, wired into the persistence below.

### Persistence: two layers that must be kept in sync

Adding or renaming a piece of synced state means touching all of these places in `App.jsx`:

1. **localStorage** — initial value via `load('tb-<key>', fallback)` in the `useState` initializer, plus a one-line `useEffect` that writes it back (keys are prefixed `tb-`).
2. **Firestore** (signed-in users, one document at `users/{uid}`):
   - the `onSnapshot` handler, which appears **twice** (first snapshot and subsequent snapshots), each with its own list of `if (d.x) setX(d.x)` lines
   - the debounced (800ms) `setDoc` call, plus its dependency array

Sync guards to be aware of:
- `initialSnapshotRef`: nothing is saved until the first snapshot has landed.
- `skipNextSaveRef`: set when applying a remote snapshot so the resulting state change isn't written straight back.
- `snap.metadata.hasPendingWrites`: skips echoes of the app's own writes.
- `settings.noDragMode` is deliberately device-local: it is stripped before saving and preserved when a remote snapshot is applied.
- `mvp` is only restored from Firestore if `d.mvp.date === todayStr()`.

### Schedule model

The grid has 48 half-hour slots (`SLOT_COUNT` in `TimeGrid.jsx`). Placed blocks reference a library block by `blockId` and are stored in two parallel arrays, `ideal` and `actual`. Durations and positions are in slots, not minutes. Deleted library blocks are soft-deleted (`deleted: true`) and only removed by an effect once no placement references them.

Undo/redo covers only `ideal` + `actual` (history capped at 50). It is implemented by diffing in an effect plus refs (`historyRef`, `redoRef`, `undoRedoRef`). Resizing is bracketed by `handleResizeBegin`/`handleResizeCommit` so one drag is a single history entry. Mutations that should be undoable need to go through `setIdeal`/`setActual`.

### Goal trees

`src/utils/tree.js` holds the pure tree operations. Trees are nested in memory (`root` with `children`) but **flattened to `{nodes: [{id, parentId, ...}]}` for Firestore** via `treeToStorage`/`treeFromStorage`, because Firestore rejects deeply nested data. `treeFromStorage` still accepts the legacy nested format. Any new node field has to be added to both conversion functions.

### Dates

`src/utils/date.js` builds local-time `YYYY-MM-DD` strings. Gear days use `gearDayStr()`, which rolls over at 4am rather than midnight, so use it, not `todayStr()`, for anything in the Gears tab.

### Pomodoro

`usePomodoro` is called once in `App.jsx` and the single `pomo` instance is passed to both the Schedule sidebar and `FocusView`, so the timer is shared between them. Page-fill, theme and tab-title effects driven by it also live in `App.jsx`.

### Styles

One CSS file per area in `src/styles/`, all imported in `App.jsx`. Theme and density are set as `data-theme` / `data-density` attributes on `<html>`, so styles should key off those.

## Firebase

`src/firebase.js` contains the project config (a web client config, as is normal for Firebase). Auth supports Google popup and email/password (`AuthModal.jsx`).
