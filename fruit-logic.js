/* Jungle Fruit Drop: the scenes and the rules. No screen code here, so a test can check every scene.
   A "pop" scene (stages 1 to 3): fruit bubbles hang above; tapping one drops its fruit on the pad.
   The child must make exactly the target. A "sum" scene (stage 4): a + b with three answer buttons. */
(function (root) {
  'use strict';
  const FRUITS = ['🍎', '🍌', '🍊', '🍇', '🍓', '🥭', '🍉', '🍐', '🍒', '🍍'];
  const SCENES = 5, MAX_SUM = 20;

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const ri = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  function shuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const sample = (arr, n, rnd) => shuffle(arr, rnd).slice(0, n);
  const sum = a => a.reduce((s, x) => s + x, 0);

  /* can the bubbles in `values` be added up to exactly `need`? (need > 0) */
  function canFinish(values, need) {
    if (need === 0) return true;
    if (need < 0) return false;
    const ok = new Array(need + 1).fill(false); ok[0] = true;
    for (const v of values) for (let t = need; t >= v; t--) if (ok[t - v]) ok[t] = true;
    return ok[need];
  }

  /* What happens when the child pops bubble i after the bubbles in `popped`?
     win: exactly the target. ok: still room and the target can still be made.
     over: too many (the bubble bounces back). dead: it fits, but the target could no longer be made (also bounces back). */
  function step(scene, popped, i) {
    const b = scene.bubbles, total = sum(popped.map(j => b[j].v)), nt = total + b[i].v;
    if (nt > scene.target) return { kind: 'over', total: nt };
    if (nt === scene.target) return { kind: 'win', total: nt };
    const rest = b.map((x, j) => (j === i || popped.includes(j)) ? null : x.v).filter(v => v != null);
    return { kind: canFinish(rest, scene.target - nt) ? 'ok' : 'dead', total: nt };
  }

  /* smallest set of bubbles that makes the target (indexes), or null */
  function solve(scene) {
    if (scene.kind === 'sum') return { pick: scene.choices.indexOf(scene.answer) };
    const b = scene.bubbles, n = b.length; let best = null;
    for (let m = 1; m < (1 << n); m++) {
      let t = 0, c = 0; const idx = [];
      for (let j = 0; j < n; j++) if (m & (1 << j)) { t += b[j].v; c++; idx.push(j); }
      if (t === scene.target && (!best || c < best.length)) best = idx;
    }
    return best ? { bubbles: best } : null;
  }

  function makeChoices(ans, rnd) {
    const near = [ans - 1, ans + 1].filter(v => v >= 0 && v <= MAX_SUM);
    const far = [ans - 2, ans + 2].filter(v => v >= 0 && v <= MAX_SUM);
    return [near[Math.floor(rnd() * near.length)], far[Math.floor(rnd() * far.length)]];
  }

  function popScene(stage, idx, target, rnd) {
    let values, kinds;
    if (stage === 1) { values = new Array(target + 2).fill(1); }
    else if (stage === 2) {
      const a = ri(rnd, Math.max(1, target - 9), Math.min(9, target - 1)), b = target - a;
      values = [a, b];
      while (values.length < 5) { const v = ri(rnd, 1, 9); if (v !== target) values.push(v); }
    } else {
      const ones = target - 10; let sol;
      if (ones >= 6) { const a = ri(rnd, ones - 5, 5); sol = [a, ones - a]; }
      else if (ones >= 2 && rnd() < 0.5) { const a = ri(rnd, 1, ones - 1); sol = [a, ones - a]; }
      else sol = [ones];
      const ow = sol.slice();
      for (let g = 0; g < 30 && ow.length < 4; g++) { const v = ri(rnd, 1, 5); if (sum(ow) + v <= 10) ow.push(v); } // the ones alone can never reach the target
      values = [10].concat(ow);
    }
    const shuffled = shuffle(values, rnd);
    return { stage, idx, kind: 'pop', target, fruit: FRUITS[(idx * 3 + stage) % FRUITS.length],
      bubbles: shuffled.map(v => ({ v, ten: v === 10 && stage === 3 })), text: 'Make ' + target + '!', say: 'Make ' + target + '!', log: 'Make ' + target };
  }

  function sumScene(idx, s, pos, rnd) {
    const a = ri(rnd, Math.max(2, s - 10), Math.min(10, s - 2)), b = s - a;
    const wrong = makeChoices(s, rnd), choices = [null, null, null];
    choices[pos] = s;
    const rest = shuffle(wrong, rnd); let k = 0;
    for (let i = 0; i < 3; i++) if (choices[i] == null) choices[i] = rest[k++];
    return { stage: 4, idx, kind: 'sum', a, b, answer: s, choices, fruit: FRUITS[(idx * 3 + 4) % FRUITS.length],
      bubbles: [{ v: a }, { v: b }], text: a + ' + ' + b + ' = ?', say: a + ' plus ' + b + '. How many?', log: a + ' + ' + b + ' = ?' };
  }

  function makeStage(stage, rnd) {
    rnd = rnd || Math.random;
    const out = [];
    if (stage === 1) { [2, 1, 3, 4, 5].forEach((t, i) => out.push(popScene(1, i, t, rnd))); }
    else if (stage === 2) { sample([3, 4, 5, 6, 7, 8, 9, 10], 5, rnd).sort((x, y) => x - y).forEach((t, i) => out.push(popScene(2, i, t, rnd))); }
    else if (stage === 3) { sample([11, 12, 13, 14, 15, 16, 17, 18, 19, 20], 5, rnd).sort((x, y) => x - y).forEach((t, i) => out.push(popScene(3, i, t, rnd))); }
    else {
      const R = [[9, 12], [11, 14], [13, 16], [15, 18], [17, 20]];
      const pos = shuffle([0, 1, 2, ri(rnd, 0, 2), ri(rnd, 0, 2)], rnd); // the right answer is not always in the middle
      R.forEach(([lo, hi], i) => { // never the same sum twice in a stage
      let sc = sumScene(i, ri(rnd, lo, hi), pos[i], rnd);
      for (let g = 0; g < 30 && out.some(o => o.log === sc.log); g++) sc = sumScene(i, ri(rnd, lo, hi), pos[i], rnd);
      out.push(sc);
    });
    }
    return out;
  }

  /* every problem found in a scene (empty list = fine) */
  function validate(scene) {
    const bad = [];
    if (scene.kind === 'sum') {
      const c = scene.choices, s = scene.a + scene.b;
      if (s !== scene.answer) bad.push('answer is not a + b');
      if (s > MAX_SUM || scene.a < 1 || scene.b < 1) bad.push('sum out of range');
      if (c.length !== 3 || new Set(c).size !== 3) bad.push('choices are not 3 different numbers');
      if (c.filter(v => v === s).length !== 1) bad.push('right answer must appear once');
      if (c.some(v => !Number.isInteger(v) || v < 0 || v > MAX_SUM)) bad.push('choice outside 0..20');
      const d = c.filter(v => v !== s).map(v => Math.abs(v - s)).sort();
      if (!(d.length === 2 && d[0] === 1 && d[1] === 2)) bad.push('wrong answers must be one off by 1 and one off by 2: ' + d.join(','));
      return bad;
    }
    const b = scene.bubbles;
    if (b.some(x => !Number.isInteger(x.v) || x.v < 1)) bad.push('bad bubble value');
    const sol = solve(scene);
    if (!sol) { bad.push('not solvable'); return bad; }
    if (scene.stage === 1) { if (scene.target < 1 || scene.target > 5 || b.some(x => x.v !== 1)) bad.push('stage 1 is counting 1..5 with single fruit'); }
    if (scene.stage === 2) {
      if (scene.target > 10 || b.length !== 5) bad.push('stage 2 is up to 10 with 5 bubbles');
      if (b.some(x => x.v > 9 || x.v === scene.target)) bad.push('no bubble may make the target alone');
      if (sol.bubbles.length !== 2) bad.push('stage 2 must be makeable with exactly two bubbles');
    }
    if (scene.stage === 3) {
      if (scene.target < 11 || scene.target > 20) bad.push('stage 3 is 11..20');
      if (b.filter(x => x.ten).length !== 1) bad.push('stage 3 has one ten-bundle');
      const ones = b.filter(x => !x.ten).map(x => x.v);
      if (sum(ones) > 10 || sum(ones) >= scene.target) bad.push('ones alone must not reach the target');
      if (!sol.bubbles.some(j => b[j].ten)) bad.push('the solution must use the ten-bundle');
    }
    if (b.length > 7) bad.push('too many bubbles for the platforms');
    return bad;
  }

  /* walk every state a child can reach: the target must always still be makeable */
  function neverStuck(scene) {
    const n = scene.bubbles.length, seen = new Set(), todo = [[]]; let winnable = true;
    while (todo.length) {
      const popped = todo.pop(), key = popped.slice().sort().join(',');
      if (seen.has(key)) continue; seen.add(key);
      const total = sum(popped.map(j => scene.bubbles[j].v));
      if (total !== scene.target && !canFinish(scene.bubbles.filter((x, j) => !popped.includes(j)).map(x => x.v), scene.target - total)) winnable = false;
      for (let i = 0; i < n; i++) {
        if (popped.includes(i) || total === scene.target) continue;
        const r = step(scene, popped, i);
        if (r.kind === 'ok') todo.push(popped.concat(i));
      }
    }
    return winnable;
  }

  const api = { FRUITS, SCENES, MAX_SUM, mulberry32, canFinish, step, solve, makeChoices, makeStage, validate, neverStuck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FruitLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
