/* Checks every Jungle Fruit Drop scene with a tiny solver, over many random seeds.
   Run from the repo root:  node tests/fruit-solve.mjs */
import { createRequire } from 'module';
import assert from 'node:assert/strict';
const F = createRequire(import.meta.url)('../fruit-logic.js');

const SEEDS = 600;
let scenes = 0, order = 0;
const posSeen = [0, 0, 0], tens = new Set();
for (const stage of [1, 2, 3, 4]) {
  const ranges = { 1: [1, 5], 2: [3, 10], 3: [11, 20], 4: [9, 20] }[stage];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const list = F.makeStage(stage, F.mulberry32(seed * 7919 + stage));
    assert.equal(list.length, 5, `stage ${stage} seed ${seed}: 5 scenes`);
    list.forEach((sc, i) => {
      const name = `stage ${stage} seed ${seed} scene ${i + 1}`;
      scenes++;
      const bad = F.validate(sc); assert.deepEqual(bad, [], name + ': ' + bad.join('; '));
      assert.equal(sc.idx, i, name + ' index');
      if (sc.kind === 'pop') {
        assert.ok(sc.target >= ranges[0] && sc.target <= ranges[1], name + ' target range');
        assert.equal(sc.text, 'Make ' + sc.target + '!');
        // solvable, the solution makes exactly the target, and it works in any pop order
        const sol = F.solve(sc); assert.ok(sol, name + ' not solvable');
        assert.equal(sol.bubbles.reduce((s, j) => s + sc.bubbles[j].v, 0), sc.target, name + ' solution total');
        const perm = sol.bubbles.slice().reverse(), popped = [];
        perm.forEach((j, n) => { const r = F.step(sc, popped, j); assert.equal(r.kind, n === perm.length - 1 ? 'win' : 'ok', name + ' solution in reverse order'); popped.push(j); });
        // wherever the child goes (over, dead ends bounce back) the scene can still be finished
        assert.ok(F.neverStuck(sc), name + ' can get stuck');
        // after any bounce the remaining bubbles (including the one that bounced) can still make the target
        const n = sc.bubbles.length;
        const walk = [[]], seen = new Set();
        while (walk.length) {
          const popped = walk.pop(), key = popped.slice().sort().join(',');
          if (seen.has(key)) continue; seen.add(key);
          const have = popped.reduce((t, j) => t + sc.bubbles[j].v, 0);
          for (let j = 0; j < n; j++) {
            if (popped.includes(j) || have === sc.target) continue;
            const r = F.step(sc, popped, j);
            if (r.kind === 'ok') walk.push(popped.concat(j));
            if (r.kind === 'over' || r.kind === 'dead') {
              const rest = sc.bubbles.map((b, k) => popped.includes(k) ? null : b.v).filter(v => v != null);
              assert.ok(F.canFinish(rest, sc.target - have), name + ' after bounce cannot make the target (popped ' + popped + ', bounced ' + j + ')');
            }
          }
        }
        if (stage === 1) { assert.ok(sc.bubbles.length >= sc.target, name + ' enough fruit to count'); }
        if (stage === 3) { assert.ok(sc.bubbles.some(b => b.ten) && sc.target > 10, name + ' uses the ten-bundle'); tens.add(sc.target); }
        // popping too many: the step says "over" and the total is above the target
        const over = (() => { for (let a = 0; a < sc.bubbles.length; a++) for (let b = 0; b < sc.bubbles.length; b++) if (a !== b && sc.bubbles[a].v + sc.bubbles[b].v > sc.target) return [a, b]; return null; })();
        if (over && sc.bubbles[over[0]].v < sc.target) { const r = F.step(sc, [over[0]], over[1]); assert.equal(r.kind, 'over', name + ' over'); }
      } else {
        // stage 4: 3 big answer buttons
        assert.equal(sc.a + sc.b, sc.answer); assert.ok(sc.answer <= 20 && sc.answer >= 9, name + ' sum range');
        assert.equal(sc.choices.length, 3); assert.equal(new Set(sc.choices).size, 3, name + ' unique choices');
        assert.ok(sc.choices.every(c => c >= 0 && c <= 20), name + ' choices in 0..20');
        const wrong = sc.choices.filter(c => c !== sc.answer).map(c => Math.abs(c - sc.answer)).sort();
        assert.deepEqual(wrong, [1, 2], name + ' wrong answers are off by 1 and 2');
        assert.equal(sc.text, `${sc.a} + ${sc.b} = ?`); assert.equal(sc.log, sc.text);
        posSeen[sc.choices.indexOf(sc.answer)]++;
      }
    });
    if (stage === 2 || stage === 3) { const t = list.map(s => s.target); assert.deepEqual(t, t.slice().sort((x, y) => x - y), 'targets rise through the stage'); assert.equal(new Set(t).size, 5, 'targets are different'); }
    if (stage === 1) assert.deepEqual(list.map(s => s.target), [2, 1, 3, 4, 5]);
    assert.equal(new Set(list.map(s => s.log)).size, 5, `stage ${stage} seed ${seed}: no scene twice in a stage`);
    if (stage === 4) { // the right answer is not always in the middle (nor always in one place)
      const ps = list.map(s => s.choices.indexOf(s.answer)); assert.ok(new Set(ps).size >= 3, 'right answer position varies within a stage: ' + ps); order++;
    }
  }
}
assert.ok(posSeen.every(n => n > SEEDS), 'right answer lands left, middle and right: ' + posSeen);
assert.ok(posSeen[1] < posSeen[0] + posSeen[2], 'middle is not the usual place: ' + posSeen);
assert.equal(tens.size, 10, 'stage 3 uses every target 11..20 across seeds');

// the choice maker alone, at the edges of 0..20
for (let ans = 0; ans <= 20; ans++) for (let s = 1; s < 30; s++) {
  const w = F.makeChoices(ans, F.mulberry32(s));
  assert.ok(w.every(v => v >= 0 && v <= 20 && v !== ans) && w[0] !== w[1], 'makeChoices ' + ans);
  assert.deepEqual(w.map(v => Math.abs(v - ans)).sort(), [1, 2]);
}
// "mix of +-1 and +-2": both signs occur
const signs = new Set(); for (let s = 1; s < 80; s++) F.makeChoices(10, F.mulberry32(s)).forEach(v => signs.add(v - 10));
assert.deepEqual([...signs].sort((a, b) => a - b), [-2, -1, 1, 2], 'wrong answers mix +-1 and +-2');
// the dead-end rule on a hand-made scene: 3 + 3 + 4 for target 7 (popping 4 first leaves 3 + 3 = 6, never 3)
const h = { kind: 'pop', target: 7, bubbles: [{ v: 3 }, { v: 3 }, { v: 4 }, { v: 9 }] };
assert.equal(F.step(h, [], 3).kind, 'over'); assert.equal(F.step(h, [0], 1).kind, 'dead'); assert.equal(F.step(h, [0], 2).kind, 'win');
assert.equal(F.neverStuck(h), true);
console.log(`fruit-solve ok: ${scenes} scenes over ${SEEDS} seeds x 4 stages, all solvable, choices valid (right answer position left/middle/right = ${posSeen.join('/')})`);
