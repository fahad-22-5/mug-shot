# Mug Shot!

A silly 60-second arcade game: faces fly around the screen and you punch them.
React + Vite + TypeScript, no backend. Uploaded photos stay in the browser (object URLs) and are never sent anywhere.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

To try it on a phone on the same Wi-Fi: `npm run dev -- --host`, then open the "Network" URL it prints.

## Google Analytics (optional)

Off by default. To turn it on, copy `.env.example` to `.env.local` and set your GA4 Measurement ID:

```bash
VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
```

Restart `npm run dev` (or rebuild) after changing it. When deploying, set the same variable in your host's
environment settings, since `.env.local` is not committed. In `npm run dev`, events show up in GA's DebugView.

Besides page views it sends `round_start`, `round_end` (score, punches, hits, accuracy, best combo, golden hits,
new high score) and `faces_added` (how many). Face names and photos are never sent.

## How to play

- You start with two cartoon faces. Add as many photos as you like (tap "+" or drag several in at once),
  rename them, or remove them. The faces on screen are balanced so every face keeps showing up.
- Click or tap a face: 10 points.
- Hits less than 1 second apart build a combo multiplier (x2 … x5). A miss resets it.
- Small golden faces are worth 50 (times your multiplier).
- P or Esc pauses. The game also pauses itself when the tab is hidden.
- The end screen has a scorecard: punches and points for each face, most-punched first.

## Layout

```
src/
  main.tsx                React entry
  analytics.ts            Optional Google Analytics (GA4): loader + game events
  App.tsx                 Screen switching, face list (add / rename / remove), best score, mute
  styles.css              Comic look: Bangers font, sunburst + halftone background
  components/
    StartScreen.tsx       Title, face roster with multi-photo upload (file input + drag-and-drop), best score
    GameScreen.tsx        Canvas host: loads every face, boots the engine, pause overlay, auto-pause on tab hide
    Hud.tsx               Score, countdown (red pulse in last 10s), combo badge, buttons
    EndScreen.tsx         Final score, per-face scorecard, stats, new-high-score badge, replay / change faces
    MuteButton.tsx
  game/
    engine.ts             Game loop (requestAnimationFrame), physics, hit-testing, per-face scoring, effects, drawing
    ring.ts               Boxing ring: crowd, apron, mat (pre-rendered), wobbling ropes, corner posts, camera flashes
    faces.ts              Face type, the default pair, names from filenames
    audio.ts              Web Audio synth: punch, whiff, golden ding, round bell
    assets.ts             Inline SVGs: two default cartoon faces, boxing-glove cursors
    storage.ts            localStorage helpers wrapped in try/catch
```

All per-frame state lives in the `PunchEngine` class, outside React. React state only holds
UI values (score, timer, combo, which screen is showing), updated through engine callbacks when they change.
