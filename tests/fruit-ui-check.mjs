/**
 * Headless check of Jungle Fruit Drop in the real page (iPad size).
 * Run from the repo root while a static server is serving the folder:
 *   node tests/fruit-ui-check.mjs http://127.0.0.1:8765
 * Optional: CHROME_PATH=/usr/bin/google-chrome  FRUIT_ROWS_OUT=/tmp/fruit-rows.json (saves the queued backup rows)
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:8765';
const ctxOpts = { viewport: { width: 1024, height: 768 }, acceptDownloads: true, serviceWorkers: 'block' };
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const errors = [];
async function fresh(query = '?fast=1', seen = true) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/mission-scores|Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  await page.route('**/mission-scores.*/**', r => r.abort()); // never talk to the real score store from a test
  await page.goto(base + '/index.html' + query);
  if (seen) await page.evaluate(() => { for (const k of ['p1', 'p2']) { __fd.fd(k).seen = { 1: true, 2: true, 3: true, 4: true }; } save(); });
  return page;
}
const sessions = (page, id) => page.evaluate(i => JSON.parse(localStorage.getItem('starSquadron.sessions.' + i) || '[]'), id);
const queue = page => page.evaluate(() => JSON.parse(localStorage.getItem('missionExplorers.backupQueue') || '[]'));
const T = page => page.evaluate(() => ({ idx: __fd.tr.idx, total: __fd.tr.total, q: __fd.tr.stats && __fd.tr.stats.questions, first: __fd.tr.stats && __fd.tr.stats.first, missed: __fd.tr.stats && __fd.tr.stats.missed.slice(), bad: __fd.tr.ss[__fd.tr.idx].bad, tried: __fd.tr.ss[__fd.tr.idx].tried, popped: __fd.tr.popped.length, busy: __fd.tr.busy }));
const idle = page => page.waitForFunction(() => !__fd.tr.busy, null, { timeout: 8000 });
async function openFruit(page, kid = 'p1') { await page.click(`#pilot-row .pilot-card.${kid}`); await page.click('#theme-fruit'); await page.waitForSelector('#scr-fd-map.on'); }
async function play(page, stage) { await page.evaluate(s => __fd.startStage(s), stage); await page.waitForSelector('#scr-fd.on'); await idle(page); }
const bub = (page, i) => page.locator(`.fd-bub[data-i="${i}"]`);
async function popAll(page, ids) { for (const j of ids) { await bub(page, j).click(); await idle(page); } }
// solve the scene on screen with real taps. wrong: for a sum scene, tap one wrong answer first
async function solveScene(page, o = {}) {
  const { kind, sol, choices, answer } = await page.evaluate(() => { // what is still hanging must make what is still needed
    const tr = __fd.tr, sc = tr.sc, left = sc.bubbles.map((b, i) => ({ b, i })).filter(x => !tr.popped.includes(x.i));
    const r = sc.kind === 'sum' ? __fd.F.solve(sc) : __fd.F.solve({ kind: 'pop', target: sc.target - tr.total, bubbles: left.map(x => x.b) });
    return { kind: sc.kind, sol: r && r.bubbles ? { bubbles: r.bubbles.map(j => left[j].i) } : r, choices: sc.choices, answer: sc.answer };
  });
  if (kind === 'pop') { await popAll(page, sol.bubbles.slice(0, -1)); await bub(page, sol.bubbles[sol.bubbles.length - 1]).click(); return; }
  if (o.wrong) { const k = choices.findIndex(c => c !== answer); await page.locator(`.fd-ans[data-k="${k}"]`).click(); await idle(page); }
  await page.locator(`.fd-ans[data-k="${sol.pick}"]`).click();
}
async function finishStage(page, o = {}) {
  for (let i = 0; i < 5; i++) {
    await page.waitForFunction(n => __fd.tr.idx === n && !__fd.tr.busy && __fd.tr.active, i, { timeout: 8000 });
    await solveScene(page, o.wrongAt === i ? { wrong: true } : {});
  }
  await page.waitForSelector('#ov-fd-done.on', { timeout: 8000 });
}

/* ---- 1. picker, map, locks ---- */
let page = await fresh();
await page.click('#pilot-row .pilot-card.p1');
assert.deepEqual(await page.locator('.theme-card:visible .theme-name').allTextContents(), ['Star Squadron', 'Jungle Fruit Drop'], 'two cards on the picker');
assert.equal(await page.locator('#theme-sub:visible, #theme-jungle:visible, #theme-trail:visible').count(), 0, 'Submarine, Commando and Trail are not on the picker');
assert.equal(await page.locator('#scr-sub, #scr-jungle').count(), 2, 'the parked missions stay in the page');
assert.equal(await page.locator('#pp-trail').count(), 0, 'no Trail hint toggles in Parent Controls');
assert.equal(await page.evaluate(() => typeof window.__trail), 'undefined', 'no Trail code is loaded');
await page.click('#theme-fruit'); await page.waitForSelector('#scr-fd-map.on');
assert.equal(await page.textContent('#fd-hi'), 'A, pick a stage', 'player shown as A');
assert.equal(await page.locator('.fd-node').count(), 4, 'four stage nodes');
assert.deepEqual(await page.locator('.fd-node').evaluateAll(n => n.map(x => x.classList.contains('locked'))), [false, true, true, true], 'stages unlock in order');
assert.equal(await page.locator('#fd-mrider').count(), 1); assert.ok((await page.locator('#fd-mrider').textContent()).includes('🐘'), 'ranger rides an elephant');
await page.locator('.fd-node[data-n="2"]').click(); await page.waitForTimeout(100);
assert.equal(await page.locator('#scr-fd-map.on').count(), 1, 'a locked stage does not open');
await page.click('#fd-right');
assert.equal(await page.evaluate(() => __fd.MAP.cur), 0, 'the right arrow does not skip a locked stage');
assert.ok(await page.locator('#fd-right.lockd').count() === 1, 'the locked arrow shows a lock');
assert.equal(await page.locator('#fd-left.off').count(), 1, 'no stage before 1');
assert.ok((await page.locator('#fd-play').textContent()).includes('Play 1'));
console.log('picker and map ok');

/* ---- 2. stage 1: counting; a reset in the middle costs nothing ---- */
await page.click('#fd-play'); await page.waitForSelector('#scr-fd.on'); await idle(page);
assert.equal(await page.textContent('#fd-prompt'), 'Make 2!');
assert.equal(await page.locator('.fd-bub').count() >= 3, true, 'bubbles hang above');
assert.equal(await page.locator('#fd-pad .fd-slot').count(), 10, 'ten-frame: 10 slots');
await page.click('#fd-reset'); await idle(page);
let t = await T(page); assert.equal(t.q, 0, 'a reset before any tap does not add a sum tried');
await bub(page, 0).click(); await idle(page);
t = await T(page); assert.deepEqual([t.total, t.popped, t.q], [1, 1, 1]);
assert.equal(await page.locator('#fd-pad .fd-slot.in').count(), 1, 'the fruit sits in the ten-frame');
await page.click('#fd-reset'); await idle(page);
t = await T(page);
assert.deepEqual([t.total, t.popped, t.q, t.bad], [0, 0, 1, false], 'reset re-hangs the bubbles and clears the pad; questions stays 1; still first try');
assert.equal(await page.locator('.fd-bub.popped').count(), 0); assert.equal(await page.locator('#fd-pad .fd-slot.in').count(), 0);
assert.equal(await page.textContent('#fd-total'), '0');
await page.click('#fd-reset'); await page.click('#fd-reset');
assert.equal((await T(page)).q, 1, 'reset twice: still one sum tried');
// solve it: cheer, confetti, then the next scene
await solveScene(page);
await page.waitForFunction(() => document.querySelectorAll('.fd-conf').length > 0 && document.querySelector('.fd-hop'), null, { timeout: 4000 });
console.log('cheer and confetti ok');
await page.waitForFunction(() => __fd.tr.idx === 1 && !__fd.tr.busy);
t = await T(page); assert.deepEqual([t.q, t.first], [1, 1], 'first-try kept across the reset');
assert.equal(await page.textContent('#fd-prompt'), 'Make 1!');
for (let i = 1; i < 5; i++) { await page.waitForFunction(n => __fd.tr.idx === n && !__fd.tr.busy, i); await solveScene(page); }
await page.waitForSelector('#ov-fd-done.on');
assert.equal((await page.textContent('#fd-d-detail')).trim(), '5 of 5 first try');
assert.equal(await page.locator('#fd-d-stars .off').count(), 0, 'all three stars');
let s = await sessions(page, 'p1');
assert.equal(s.length, 1);
assert.deepEqual({ ...s[0], date: 'x', duration_min: 0 }, { date: 'x', child: 'p1', duration_min: 0, questions: 5, correct_first_try: 5, stars: 5, missed_math: '', missed_spelling: '', source: 'export', mode: 'math', tier: 'stage1', boss_cleared: 'Y', game: 'fruitdrop' });
assert.equal(await page.evaluate(() => kidData('p1').stars), 5, 'stars added to the player total');
console.log('stage 1 ok', JSON.stringify(s[0]));

/* ---- 3. stage cleared -> next stage unlocks, and the ranger rides to it ---- */
await page.click('#fd-d-next');
await page.waitForSelector('#scr-fd-map.on');
await page.waitForFunction(() => !__fd.MAP.walking && __fd.MAP.cur === 1, null, { timeout: 5000 });
assert.deepEqual(await page.locator('.fd-node').evaluateAll(n => n.map(x => x.classList.contains('locked'))), [false, false, true, true], 'stage 2 unlocked');
assert.equal(await page.locator('.fd-pick.got').count() >= 2, true, 'pickups along the walked path are collected');
await page.click('#fd-left'); await page.waitForFunction(() => !__fd.MAP.walking && __fd.MAP.cur === 0);
assert.equal(await page.evaluate(() => __fd.fd('p1').cleared[1]), true, 'a cleared stage can be replayed');
await page.click('#fd-right'); await page.waitForFunction(() => !__fd.MAP.walking && __fd.MAP.cur === 1);
await page.click('#fd-play'); await page.waitForSelector('#scr-fd.on'); await idle(page);
assert.equal(await page.evaluate(() => __fd.tr.stage), 2);

/* ---- 4. stage 2: two bubbles; going over bounces only the last fruit back, gently ---- */
assert.equal(await page.evaluate(() => __fd.tr.scenes.every(c => __fd.F.solve(c).bubbles.length === 2)), true, 'every stage 2 scene is made with two bubbles');
await idle(page);
/* ---- 4b. going over never adds the extra fruit to the pad or the counter ---- */
await page.evaluate(() => { window.__orig = __fd.tr.scenes[0]; __fd.tr.scenes[0] = { stage: 2, idx: 0, kind: 'pop', target: 10, fruit: '🍊', bubbles: [9, 8, 1, 2, 3].map(v => ({ v })), text: 'Make 10!', say: 'Make 10!', log: 'Make 10' }; __fd.loadScene(0, {}); });
await bub(page, 0).click(); await idle(page);
const filled = () => page.evaluate(() => Array.from(document.querySelectorAll('#fd-pad .fd-slot')).filter(e => e.textContent.trim()).length);
assert.equal(await filled(), 9);
assert.equal(await page.textContent('#fd-total'), '9');
const midOver = await page.evaluate(async () => {
  const shown = () => Array.from(document.querySelectorAll('#fd-pad .fd-slot')).filter(e => e.textContent.trim()).length;
  const shots = [];
  const p = __fd.pop(1);
  while (__fd.tr.busy) { shots.push({ total: __fd.tr.total, pad: shown(), badge: document.querySelector('#fd-total').textContent, fly: !!document.querySelector('#fd-fx .fd-fly.bounce') }); await new Promise(r => setTimeout(r, 5)); }
  await p;
  shots.push({ total: __fd.tr.total, pad: shown(), badge: document.querySelector('#fd-total').textContent, fly: !!document.querySelector('#fd-fx .fd-fly.bounce') });
  return shots;
});
assert.ok(midOver.length, 'watched the bounce');
assert.ok(midOver.every(s => s.total === 9 && s.pad === 9 && s.badge === '9'), 'extra fruit was never added to the pad or the counter: ' + JSON.stringify(midOver.slice(0, 8)));
assert.ok(midOver.some(s => s.fly), 'the extra fruit was shown bouncing off');
assert.equal(await filled(), 9);
assert.equal(await page.textContent('#fd-total'), '9');
assert.ok(await page.evaluate(() => {
  const sc = __fd.tr.sc, have = __fd.tr.total;
  const rest = sc.bubbles.filter((_, j) => !__fd.tr.popped.includes(j)).map(b => b.v);
  return __fd.F.canFinish(rest, sc.target - have);
}), 'after the bounce, the remaining bubbles can still make the target');
await page.evaluate(() => { __fd.tr.scenes[0] = window.__orig; __fd.loadScene(0, {}); }); await idle(page);
console.log('overflow ok');

const bad = await page.evaluate(() => { // a pair of bubbles that adds up to more than the target
  const sc = __fd.tr.sc; for (let a = 0; a < sc.bubbles.length; a++) for (let b = 0; b < sc.bubbles.length; b++) if (a !== b && sc.bubbles[a].v < sc.target && sc.bubbles[a].v + sc.bubbles[b].v > sc.target) return [a, b];
});
assert.ok(bad, 'found an over pair');
await bub(page, bad[0]).click(); await idle(page);
const before = await T(page);
const mid2 = await page.evaluate(async i => {
  const shown = () => Array.from(document.querySelectorAll('#fd-pad .fd-slot')).filter(e => e.textContent.trim()).length;
  const shots = [];
  const p = __fd.pop(i);
  while (__fd.tr.busy) { shots.push({ total: __fd.tr.total, pad: shown(), badge: document.querySelector('#fd-total').textContent, fly: !!document.querySelector('#fd-fx .fd-fly.bounce') }); await new Promise(r => setTimeout(r, 5)); }
  await p;
  shots.push({ total: __fd.tr.total, pad: shown(), badge: document.querySelector('#fd-total').textContent, fly: !!document.querySelector('#fd-fx .fd-fly.bounce') });
  return shots;
}, bad[1]);
assert.ok(mid2.every(s => s.total === before.total && s.badge === String(before.total) && s.pad === before.total), 'during the bounce the pad and counter stay at the real total: ' + JSON.stringify(mid2.slice(0, 6)));
assert.ok(mid2.some(s => s.fly), 'the extra fruit was shown bouncing off');
t = await T(page);
assert.equal(t.total, before.total, 'only the last fruit bounced off: the first bubble still on the pad');
assert.ok(await page.evaluate(() => {
  const sc = __fd.tr.sc, have = __fd.tr.total;
  return __fd.F.canFinish(sc.bubbles.filter((_, j) => !__fd.tr.popped.includes(j)).map(b => b.v), sc.target - have);
}), 'after any bounce the remaining bubbles can still make the target');
assert.deepEqual([t.popped, t.q, t.bad], [1, 1, true], 'one bubble stays popped, one sum tried, marked not-first-try');
assert.equal(await page.locator(`.fd-bub[data-i="${bad[1]}"].rehang`).count(), 1, 'the bubble hangs again');
assert.equal(await page.locator('#ov-fd-done.on, .fd-lives, .fd-timer').count(), 0, 'no lives or per-question timers');
await solveScene(page); // solve with the remaining bubbles (they can always still make it)
await page.waitForFunction(() => __fd.tr.idx === 1 && !__fd.tr.busy);
t = await T(page); assert.deepEqual([t.q, t.first, t.missed.length], [1, 0, 1], 'not first try; the scene is in missed');
console.log('over-total bounce ok');
for (let i = 1; i < 5; i++) { await page.waitForFunction(n => __fd.tr.idx === n && !__fd.tr.busy, i); await solveScene(page); }
await page.waitForSelector('#ov-fd-done.on');
s = await sessions(page, 'p1');
assert.deepEqual([s[1].tier, s[1].questions, s[1].correct_first_try, s[1].boss_cleared, s[1].mode, s[1].game], ['stage2', 5, 4, 'Y', 'math', 'fruitdrop']);
assert.ok(/^Make \d+$/.test(s[1].missed_math), 'missed scene recorded: ' + s[1].missed_math);
assert.equal(s[1].missed_spelling, '');

/* ---- 5. stage 3: the ten-bundle ---- */
await page.click('#fd-d-next'); await page.waitForFunction(() => !__fd.MAP.walking && __fd.MAP.cur === 2);
await page.click('#fd-play'); await page.waitForSelector('#scr-fd.on'); await idle(page);
assert.ok(await page.locator('.tenicon').count() >= 1, 'a ten-bundle bubble');
assert.equal(await page.locator('#fd-bundle').count(), 1, 'the pad has a ten-bundle place');
const tenIdx = await page.evaluate(() => __fd.tr.sc.bubbles.findIndex(b => b.ten));
await bub(page, tenIdx).click(); await idle(page);
assert.equal(await page.evaluate(() => __fd.tr.total), 10); assert.equal(await page.locator('#fd-bundle.full').count(), 1, 'ten-bundle on the pad');
await solveScene(page);
await page.waitForFunction(() => __fd.tr.idx === 1 && !__fd.tr.busy);
for (let i = 1; i < 5; i++) { await page.waitForFunction(n => __fd.tr.idx === n && !__fd.tr.busy, i); await solveScene(page); }
await page.waitForSelector('#ov-fd-done.on');
s = await sessions(page, 'p1'); assert.deepEqual([s[2].tier, s[2].questions, s[2].correct_first_try], ['stage3', 5, 5]);
console.log('stage 2 and 3 ok');

/* ---- 6. stage 4: three big answers; wrong then right ---- */
await page.click('#fd-d-next'); await page.waitForFunction(() => !__fd.MAP.walking && __fd.MAP.cur === 3);
await page.click('#fd-play'); await page.waitForSelector('#scr-fd.on'); await idle(page);
assert.equal(await page.locator('.fd-ans').count(), 3);
const sizes = await page.locator('.fd-ans').evaluateAll(n => n.map(x => { const r = x.getBoundingClientRect(), a = document.querySelector('#app').getBoundingClientRect().width / 1180; return [r.width / a, r.height / a]; }));
assert.ok(sizes.every(([w, h]) => w >= 150 && h >= 90), 'big answer buttons: ' + JSON.stringify(sizes));
const sc4 = await page.evaluate(() => ({ a: __fd.tr.sc.a, b: __fd.tr.sc.b, ans: __fd.tr.sc.answer, ch: __fd.tr.sc.choices }));
assert.equal(await page.textContent('#fd-prompt'), `${sc4.a} + ${sc4.b} = ?`);
const wk = sc4.ch.findIndex(c => c !== sc4.ans);
await page.locator(`.fd-ans[data-k="${wk}"]`).click(); await idle(page);
assert.equal(await page.evaluate(() => __fd.tr.total), sc4.ans, 'wrong pick: the fruit falls in and shows the right total');
assert.equal(await page.locator(`.fd-ans[data-k="${wk}"].tried`).count(), 1);
assert.equal(await page.locator('#ov-fd-done.on').count(), 0, 'then they pick again');
t = await T(page); assert.deepEqual([t.q, t.bad], [1, true]);
await page.locator(`.fd-ans[data-k="${sc4.ch.indexOf(sc4.ans)}"]`).click();
await page.waitForFunction(() => __fd.tr.idx === 1 && !__fd.tr.busy);
t = await T(page); assert.deepEqual([t.q, t.first, t.missed], [1, 0, [`${sc4.a} + ${sc4.b} = ?`]], 'a first pick that was wrong is not first try; missed in the Star Squadron format');
for (let i = 1; i < 5; i++) { await page.waitForFunction(n => __fd.tr.idx === n && !__fd.tr.busy, i); await solveScene(page); }
await page.waitForSelector('#ov-fd-done.on');
assert.equal(await page.locator('#fd-d-next').isHidden(), true, 'no Next after the last stage');
s = await sessions(page, 'p1');
assert.deepEqual([s[3].tier, s[3].questions, s[3].correct_first_try, s[3].boss_cleared, s[3].missed_math, s[3].game], ['stage4', 5, 4, 'Y', `${sc4.a} + ${sc4.b} = ?`, 'fruitdrop']);
const q = await queue(page);
assert.deepEqual(q.map(x => x.row.tier), ['stage1', 'stage2', 'stage3', 'stage4'], 'one queued backup row per stage');
assert.ok(q.every(x => x.row.source === 'auto' && x.row.game === 'fruitdrop' && x.row.mode === 'math' && x.row.missed_spelling === ''));
fs.writeFileSync(process.env.FRUIT_ROWS_OUT || '/tmp/fruit-rows.json', JSON.stringify(q)); // real rows, so the Worker tests can check them
console.log('stage 4 ok; 4 queued rows');

/* ---- 7. reset in a sum scene is free; in-scene reset after a wrong answer keeps "not first try" ---- */
await page.click('#fd-d-again'); await page.waitForSelector('#scr-fd.on'); await idle(page);
const k0 = await page.evaluate(() => __fd.tr.sc.choices.findIndex(c => c !== __fd.tr.sc.answer));
await page.locator(`.fd-ans[data-k="${k0}"]`).click(); await idle(page);
await page.click('#fd-reset'); await idle(page);
t = await T(page); assert.deepEqual([t.q, t.bad, t.total], [1, true, 0], 'reset: no new sum tried, still marked not-first-try, pad cleared');
assert.equal(await page.locator('.fd-ans.tried').count(), 0);

/* ---- 8. pause: big play button, the daily timer stops ---- */
await page.click('#fd-pause');
assert.equal(await page.locator('#ov-fd-pause.on').count(), 1, 'pause overlay shows');
const pb = await page.locator('#fd-resume').boundingBox(); assert.ok(pb.width >= 120 && pb.height >= 120, 'a big play button');
const p0 = await page.evaluate(() => usage('p1').ms); await page.waitForTimeout(900);
assert.equal(await page.evaluate(() => usage('p1').ms), p0, 'daily timer stops while paused');
await page.click('#fd-resume');
assert.equal(await page.locator('#ov-fd-pause.on').count(), 0);
await page.waitForTimeout(700);
assert.ok(await page.evaluate(() => usage('p1').ms) - p0 >= 400, 'timer runs again after play');
console.log('reset and pause ok');

/* ---- 9. the daily timer counts Fruit Drop time, pauses while Parent Controls is open; lock mode does not block ---- */
await page.evaluate(() => { SAVE.settings.lockMode = 'math'; SAVE.settings.lockTier = 'cadet'; save(); });
await page.evaluate(() => __fd.openMap('p1')); await page.click('#fd-play');
await page.waitForSelector('#scr-fd.on'); assert.equal(await page.locator('#ov-ready.on').count(), 0, 'no Math/Spelling ready screen');
assert.equal(await page.locator('#scr-fd.on').count(), 1, 'Fruit Drop opens when Math is locked');
const u0 = await page.evaluate(() => usage('p1').ms); await page.waitForTimeout(800);
assert.ok(await page.evaluate(() => usage('p1').ms) - u0 >= 500, 'play time is added to the daily timer');
await page.evaluate(() => openParent());
const pa = await page.evaluate(() => usage('p1').ms); await page.waitForTimeout(800);
assert.equal(await page.evaluate(() => usage('p1').ms), pa, 'timer pauses while Parent Controls is open');
await page.click('#pp-done'); await page.waitForTimeout(800);
assert.ok(await page.evaluate(() => usage('p1').ms) - pa >= 500, 'and resumes afterwards');
console.log('timer, parent and lock ok');

/* ---- 10. exports ---- */
await page.evaluate(() => {
  openParent();
  HTMLAnchorElement.prototype.click = function () { fetch(this.href).then(r => r.text()).then(t => { window.__dl = { name: this.download, text: t }; }); };
});
const grab = async sel => { await page.evaluate(() => { window.__dl = null; }); await page.click(sel); await page.waitForFunction(() => window.__dl); return page.evaluate(() => window.__dl); };
const csv = (await grab('#pp-export-sessions')).text;
assert.ok(/^date,child,duration_min,questions,correct_first_try,stars,missed_math,missed_spelling,source,mode,tier,boss_cleared,game/.test(csv), 'session csv header');
assert.ok(/,math,stage1,Y,fruitdrop\r?\n/.test(csv) && /,math,stage4,Y,fruitdrop/.test(csv), 'fruit rows in the sessions csv');
const csv2 = (await grab('#pp-export')).text; if (process.env.FRUIT_DEBUG) console.log(csv2.split('\n').slice(0, 4).join('\n'));
assert.ok(/,math,stage1,Make 2,2,TRUE,fruitdrop\r?\n/.test(csv2), 'question log csv has fruit rows');
assert.ok(new RegExp(`,math,stage4,${sc4.a} \\+ ${sc4.b} = \\?,\\d+,FALSE,fruitdrop`).test(csv2), 'a missed sum is logged as not first try');
console.log('exports ok');
await page.context().close();

/* ---- 11. quit part way: one row for what was tried; nothing tried: no row ---- */
page = await fresh();
await openFruit(page);
await play(page, 1); await page.click('#fd-mapbtn'); await page.waitForSelector('#scr-fd-map.on');
assert.equal((await sessions(page, 'p1')).length, 0, 'leaving without tapping records nothing');
await play(page, 1); await solveScene(page); await page.waitForFunction(() => __fd.tr.idx === 1 && !__fd.tr.busy);
await bub(page, 0).click(); await idle(page);
await page.click('#fd-mapbtn'); await page.waitForSelector('#scr-fd-map.on');
s = await sessions(page, 'p1'); assert.equal(s.length, 1);
assert.deepEqual([s[0].questions, s[0].correct_first_try, s[0].boss_cleared, s[0].tier], [2, 2, 'N', 'stage1']);
assert.equal(await page.evaluate(() => __fd.fd('p1').cleared[1]), undefined, 'a part-played stage is not cleared');
await page.context().close();

/* ---- 12. break timer ends a round and still records it ---- */
page = await fresh('?fast=1&break=2');
await openFruit(page); await play(page, 1); await solveScene(page);
await page.waitForSelector('#scr-break.on', { timeout: 8000 });
s = await sessions(page, 'p1'); assert.equal(s.length, 1, 'break records the round'); assert.equal(s[0].game, 'fruitdrop');
await page.context().close();

/* ---- 13. player B is separate; a saved last theme of a parked game lands on the picker ---- */
page = await fresh();
await openFruit(page, 'p2');
assert.equal(await page.textContent('#fd-hi'), 'B, pick a stage');
assert.equal(await page.locator('.fd-node.locked').count(), 3, "B's stages are separate");
await page.evaluate(() => { kidData('p2').lastTheme = 'commando'; kidData('p1').lastTheme = 'submarine'; save(); });
await page.evaluate(() => openThemes('p2'));
await page.waitForSelector('#scr-themes.on');
assert.equal(await page.locator('#scr-jungle.on, #scr-sub.on').count(), 0, 'a saved Commando last theme does not auto-open it');
assert.deepEqual(await page.locator('.theme-card:visible .theme-name').allTextContents(), ['Star Squadron', 'Jungle Fruit Drop']);
await page.click('#theme-squadron');
await page.waitForSelector('#scr-checkin.on');
assert.ok((await page.textContent('#ci-hi')).includes('B'), 'Star Squadron still opens for B');
console.log('picker parks and last-theme fallback ok');
await page.context().close();

/* ---- 14. slow page: the elephant ride takes about 2 s and a tap skips it; the first-time demo plays, with replay ---- */
page = await fresh('?', false);
await page.evaluate(() => { __fd.fd('p1').cleared = { 1: true }; save(); });
await openFruit(page);
await page.click('#fd-right', { force: true });
await page.waitForFunction(() => __fd.MAP.walking, null, { timeout: 2000 });
const t0 = Date.now();
await page.waitForFunction(() => !__fd.MAP.walking, null, { timeout: 5000 });
const ride = Date.now() - t0; assert.ok(ride >= 1400 && ride <= 2400, 'the ride takes about 2 seconds: ' + ride);
await page.click('#fd-left', { force: true }); await page.waitForFunction(() => __fd.MAP.walking);
await page.waitForTimeout(250); const mid = await page.evaluate(() => __fd.MAP.at / __fd.MAP.total);
assert.ok(mid > 0.02 && mid < 0.36, 'rider is part way along the path: ' + mid);
await page.mouse.click(512, 130);
await page.waitForFunction(() => !__fd.MAP.walking, null, { timeout: 700 });
assert.equal(await page.evaluate(() => __fd.MAP.cur), 0, 'a tap skips the ride');
await page.click('#fd-play', { force: true }); await page.waitForSelector('#scr-fd.on');
await page.waitForFunction(() => __fd.tr.demoOn, null, { timeout: 3000 });
await page.waitForFunction(() => !__fd.tr.demoOn, null, { timeout: 12000 });
t = await T(page); assert.deepEqual([t.total, t.popped, t.q], [0, 0, 0], 'the demo leaves the scene clean and counts nothing');
assert.equal(await page.evaluate(() => __fd.fd('p1').seen[1]), true);
await page.click('#fd-replay', { force: true }); await page.waitForFunction(() => __fd.tr.demoOn);
await page.mouse.click(512, 700); // a tap stops it
await page.waitForFunction(() => !__fd.tr.demoOn, null, { timeout: 1500 });
t = await T(page); assert.deepEqual([t.total, t.popped, t.q], [0, 0, 0]);
await page.evaluate(() => __fd.stopPlay()); await page.evaluate(() => __fd.startStage(1));
await page.waitForTimeout(300); assert.equal(await page.evaluate(() => __fd.tr.demoOn), false, 'the demo plays on the first scene of a stage only the first time');
console.log('map ride, tap-skip and demo ok');
await page.context().close();

/* ---- 15. random tapping: the pad always shows exactly the fruit counted, every stage always finishes, stats add up ---- */
page = await fresh();
const fz = await page.evaluate(async REPS => {
  await __fd.openMap('p1'); const out = [], sleep = ms => new Promise(r => setTimeout(r, ms));
  const shown = () => Array.from(document.querySelectorAll('#fd-pad .fd-slot')).filter(e => e.textContent.trim()).length + (document.querySelector('#fd-bundle.full') ? 10 : 0);
  for (const stage of [1, 2, 3, 4]) for (let rep = 0; rep < REPS; rep++) {
    __fd.startStage(stage);
    for (let sc = 0; sc < 5; sc++) {
      for (let g = 0; g < 80; g++) {
        while (__fd.tr.busy && !document.querySelector('#ov-fd-done.on')) await sleep(4);
        if (__fd.tr.idx !== sc || document.querySelector('#ov-fd-done.on')) break;
        const s = __fd.tr.sc;
        if (s.kind === 'sum') await __fd.pick(Math.floor(Math.random() * 3));
        else { const left = s.bubbles.map((_, i) => i).filter(i => !__fd.tr.popped.includes(i)); const i = left[Math.floor(Math.random() * left.length)]; const r = __fd.pop(i); await sleep(1); await r; if (__fd.tr.idx === sc && !__fd.tr.busy && shown() !== __fd.tr.total) out.push(['pad mismatch', stage, sc, shown(), __fd.tr.total]); }
        await sleep(3);
      }
    }
    let w = 0; while (!document.querySelector('#ov-fd-done.on') && w++ < 400) await sleep(10);
    const st = __fd.tr.stats; out.push([stage, document.querySelector('#ov-fd-done.on') ? 'done' : 'STUCK', st.questions, st.first + st.missed.length]);
  }
  return out;
}, Number(process.env.FRUIT_FUZZ_REPS || 3));
assert.ok(fz.every(r => r[0] !== 'pad mismatch'), 'pad mismatch: ' + JSON.stringify(fz.filter(r => r[0] === 'pad mismatch')));
assert.ok(fz.every(r => r[1] === 'done' && r[2] === 5 && r[3] === 5), 'every random round finishes with 5 scenes tried and first + missed = 5: ' + JSON.stringify(fz));
console.log('random tapping ok (' + fz.length + ' rounds)');
await page.context().close();

await browser.close();
assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
console.log('fruit ui check passed');
