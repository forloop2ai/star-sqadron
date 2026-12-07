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
- **Jungle Fruit Drop** — a number game with almost no reading. A ranger rides an elephant along a jungle path to four stages. In each scene the voice says "Make 7!" (or "8 plus 5. How many?"), fruit bubbles hang on chains, and a tap pops one so its fruit falls into a ten-frame on the pad. Stage 1 counts 1 to 5; stage 2 makes up to 10 from two bubbles; stage 3 uses a ten-bundle plus ones (11 to 20); stage 4 is addition up to 20 with three big answer buttons. Five scenes per stage; a stage opens when the one before it is cleared, and cleared stages can be replayed. No lives or per-question timers: going over just bounces the last fruit back. The round-arrow button (top right) starts the scene again for free; the pause button (top left) stops the daily timer.

Submarine Captain and Jungle Commando are parked in this version and are not on the game picker. Their screens and score code stay in the app so older score rows still export, and the score store still accepts them. Anyone whose saved last theme was one of those is taken to the picker.

Jungle Fruit Drop files: `fruit-logic.js` (the scenes and the rules, no screen code), `fruit.js` (map, play, score row) and `fruit.css`. To change a stage's numbers, edit `makeStage` in `fruit-logic.js` and run `node tests/fruit-solve.mjs`: it checks every scene can be solved and every answer choice is valid. (Jungle Trail Tracker was tried and parked; it is not in this version.)

## Parents

The gear icon opens parent controls (press and hold, or answer the grown-up sum). From there you can lock the mission and the level, set the break timer, and export:

- Question log: `star-squadron-{p1|p2}-{date}.csv`
- Session summary: `star-sessions-{p1|p2}-{date}.csv`

## Automatic score backup

When a round ends, its one-line summary (player id p1/p2, date, minutes, questions, first-try correct, stars, missed items, mode, level, boss, game) is queued on the iPad and sent to a small private score store. No names are sent. If the iPad is offline, rows wait on the iPad and are sent later; play is never blocked. Parent controls show how many rounds are waiting. The Export buttons still work as a manual backup.

Jungle Fruit Drop sends one row per stage played: game `fruitdrop`, mode `math`, level `stage1` to `stage4`, questions = scenes tried, first-try correct = scenes solved with no wrong pick or bounce (a reset does not count as a new try), missed math = the scenes missed ("Make 7" or "8 + 5 = ?"), boss = the last scene of the stage was solved. Time spent in Fruit Drop counts toward the daily timer and pauses while Parent Controls is open. The score store must accept those values before this version goes live.

Word lists and number ranges are at the top of `index.html`.

## Tests

With a static server running in this folder (`python3 -m http.server 8765`):

- `node tests/fruit-solve.mjs` — builds thousands of Jungle Fruit Drop scenes and checks each is solvable and the choices are valid (needs only Node).
- `node tests/fruit-ui-check.mjs http://127.0.0.1:8765` — plays all four stages in a headless iPad-sized browser (needs `playwright`; set `CHROME_PATH` if it cannot find a browser).
- `node tests/ipad-check.mjs http://127.0.0.1:8765` — the quiz-mission and game-picker check.
