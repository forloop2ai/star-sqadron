# Mission Explorers

A bright quiz game for two players, played in Safari on an iPad. It is a static site (plain HTML, CSS and JavaScript) hosted on GitHub Pages. There is no build step.

## Players

Display names live in one line at the top of the first script in `index.html`:

```js
const PLAYER_NAMES = { p1: 'A', p2: 'B' };
```

Every screen reads that line. Saved progress, logs and CSV files use the ids `p1` and `p2`.

## Games

After you tap a player, pick a game:

- **Star Squadron** — the jet quiz.
- **Submarine Captain** — periscope, cargo ships and a friendly dolphin.
- **Jungle Commando** — help Indian animals across the island. Nothing is hurt.

Submarine and Jungle start with a short trivia card. The facts are in `trivia.js`.

## Parents

The gear icon opens parent controls (press and hold, or answer the grown-up sum). From there you can lock the mission and the level, set the break timer, and export:

- Question log: `star-squadron-{p1|p2}-{date}.csv`
- Session summary: `star-sessions-{p1|p2}-{date}.csv`

## Automatic score backup

When a round ends, its one-line summary (player id p1/p2, date, minutes, questions, first-try correct, stars, missed items, mode, level, boss, game) is queued on the iPad and sent to a small private score store. No names are sent. If the iPad is offline, rows wait on the iPad and are sent later; play is never blocked. Parent controls show how many rounds are waiting. The Export buttons still work as a manual backup.

Word lists and number ranges are at the top of `index.html`.
