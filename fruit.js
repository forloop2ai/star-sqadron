/* Jungle Fruit Drop: the map, the play scenes and the score row.
   The rules and scenes are in fruit-logic.js. Uses the same stars, daily timer, voice,
   Parent Controls and automatic score backup as the other missions. */
'use strict';
(function () {
  const F = FruitLogic;
  const FAST = new URLSearchParams(location.search).get('fast') === '1';
  const tr = {
    kid: null, stage: 1, idx: 0, scenes: [], ss: [], sc: null, tok: 0, busy: false, paused: false, resume: [],
    active: false, stats: null, startedAt: 0, logged: true, clock: null, demo: 0, demoOn: false,
    popped: [], total: 0, slots: [], padShown: false, cheers: 0, finishing: false,
  };
  const gate = () => (tr.paused ? new Promise(r => tr.resume.push(r)) : undefined);
  const wait = ms => new Promise(r => setTimeout(r, FAST ? 20 : ms)).then(gate);
  const INK = '#1A1040';

  /* ---------- per-player progress (same save as the other missions, this iPad only) ---------- */
  function fd(id) {
    const d = kidData(id);
    if (!d.fruit) d.fruit = {};
    const f = d.fruit;
    f.cleared = f.cleared || {}; f.best = f.best || {}; f.seen = f.seen || {};
    if (typeof f.cur !== 'number') f.cur = 0;
    return f;
  }
  const unlocked = (id, s) => s === 1 || !!fd(id).cleared[s - 1];

  /* ---------- shared look: sky, clouds, rolling hills, wavy orange banners ---------- */
  const HILLS = `<svg viewBox="0 0 1180 820" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 470 C200 380 380 440 560 470 S900 400 1180 450 V820 H0Z" fill="#BDEBA6"/>
    <path d="M0 560 C220 480 430 545 650 520 S980 480 1180 540 V820 H0Z" fill="#9DDD80"/>
    <path d="M0 650 C260 590 520 660 760 622 S1050 600 1180 650 V820 H0Z" fill="#7FCB63"/></svg>`;
  const CLOUDS = [[90, 190], [430, 70], [780, 240], [1080, 100]].map(([x, y]) => `<i class="fd-cloud" style="left:0;top:${y}px;animation-delay:${-Math.round((x + 400) * 90 / 1900)}s"></i>`).join('');
  function ribbon(w, h) { // an orange banner with a wavy top and bottom edge
    const n = Math.max(2, Math.round(w / 40)), W = 40 * n + 12, top = 'q 10 -9 20 0 t 20 0 '.repeat(n), bot = 'q -10 9 -20 0 t -20 0 '.repeat(n);
    return `<svg viewBox="0 0 ${W} ${h + 22}" preserveAspectRatio="none" aria-hidden="true"><path d="M6 12 ${top} L${W - 6} ${h + 8} ${bot} Z" fill="#FF8A1F" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></svg>`;
  }
  function paintLook() {
    document.querySelectorAll('.fd-bg').forEach(b => { b.innerHTML = HILLS + CLOUDS; });
    document.querySelectorAll('.fd-ribbon-art').forEach(b => { b.innerHTML = ribbon(Number(b.dataset.w), Number(b.dataset.h)); });
  }

  /* ================= MAP ================= */
  const MAP = { d: 'M 170 400 C 300 400 330 200 490 210 S 660 410 810 400 S 930 260 1010 270', fr: [0.08, 0.36, 0.64, 0.93],
    len: [], pts: [], pick: [], cur: 0, at: 0, walking: false, skip: false, path: null, total: 0 };
  const STARS3 = n => [0, 1, 2].map(i => `<svg viewBox="0 0 64 64" class="star-svg ${i < n ? '' : 'off'}"><use href="#i-star"/></svg>`).join('');

  function buildMap() {
    const f = fd(tr.kid), board = $('#fd-mapboard');
    board.innerHTML = `<svg class="fd-pathsvg" viewBox="0 0 1180 640" aria-hidden="true">
      <path id="fd-path" d="${MAP.d}" fill="none" stroke="${INK}" stroke-width="96" stroke-linecap="round"/>
      <path d="${MAP.d}" fill="none" stroke="#9FA3B3" stroke-width="82" stroke-linecap="round"/>
      <path d="${MAP.d}" fill="none" stroke="#D5D8E2" stroke-width="72" stroke-dasharray="30 8"/>
      <path d="${MAP.d}" fill="none" stroke="#EEF0F6" stroke-width="10" stroke-dasharray="30 8" transform="translate(0 -22)" opacity=".0"/></svg>`;
    MAP.path = $('#fd-path'); MAP.total = MAP.path.getTotalLength();
    MAP.len = MAP.fr.map(x => x * MAP.total);
    MAP.pts = MAP.len.map(l => MAP.path.getPointAtLength(l));
    let h = '';
    MAP.pick = [];
    for (let s = 0; s < 3; s++) for (let k = 1; k <= 2; k++) { // scrolls and stars along the path between two stages
      const l = MAP.len[s] + (MAP.len[s + 1] - MAP.len[s]) * (k / 3), p = MAP.path.getPointAtLength(l);
      const got = !!f.cleared[s + 1];
      MAP.pick.push({ l, seg: s, el: null });
      h += `<i class="fd-pick ${got ? 'got' : ''}" data-p="${MAP.pick.length - 1}" style="left:${p.x}px;top:${p.y - 6}px">${(s + k) % 2 ? '⭐' : '📜'}</i>`;
    }
    for (let i = 0; i < 4; i++) {
      const open = unlocked(tr.kid, i + 1), done = !!f.cleared[i + 1], p = MAP.pts[i];
      h += `<button type="button" class="fd-node ${done ? 'done' : open ? 'open' : 'locked'}" data-n="${i}" style="left:${p.x}px;top:${p.y + 84}px" aria-label="Stage ${i + 1}${open ? '' : ', locked'}">
        <b>${i + 1}</b>${open ? `<span class="fd-nstars">${STARS3(f.best[i + 1] || 0)}</span>` : '<svg viewBox="0 0 64 64" class="fd-lock"><use href="#i-lock"/></svg>'}</button>`;
    }
    h += '<div class="fd-rider" id="fd-mrider"><div class="fd-rider-in"><span class="fd-r-ranger">🤠</span><span class="fd-r-ele">🐘</span></div></div>';
    board.insertAdjacentHTML('beforeend', h);
    MAP.pick.forEach((p, i) => { p.el = board.querySelector(`.fd-pick[data-p="${i}"]`); });
  }
  function placeRider() {
    const p = MAP.path.getPointAtLength(MAP.at), r = $('#fd-mrider');
    r.style.left = p.x + 'px'; r.style.top = (p.y + 10) + 'px';
  }
  function mapState() {
    document.querySelectorAll('#fd-mapboard .fd-node').forEach(n => n.classList.toggle('cur', Number(n.dataset.n) === MAP.cur));
    const l = $('#fd-left'), r = $('#fd-right'), canNext = MAP.cur < 3 && unlocked(tr.kid, MAP.cur + 2);
    l.classList.toggle('off', MAP.cur <= 0);
    r.classList.toggle('lockd', MAP.cur < 3 && !canNext);
    r.classList.toggle('off', MAP.cur >= 3);
    $('#fd-play').innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 5 L35 20 L10 35 Z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/></svg><span>Play ${MAP.cur + 1}</span>`;
  }
  function sweepPickups(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    MAP.pick.forEach(p => { if (p.l >= lo && p.l <= hi && !p.el.classList.contains('got')) { p.el.classList.add('got'); if (!FAST) AudioFX.star(); } });
  }
  function walkTo(j, ms) {
    return new Promise(res => {
      if (MAP.walking || j === MAP.cur && MAP.at === MAP.len[j]) { res(); return; }
      const from = MAP.at, to = MAP.len[j], dur = FAST ? 60 : (ms || 2000), t0 = performance.now(), r = $('#fd-mrider');
      MAP.walking = true; MAP.skip = false; r.classList.add('walking');
      const frame = now => {
        let p = Math.min(1, (now - t0) / dur); if (MAP.skip) p = 1;
        const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        MAP.at = from + (to - from) * e; placeRider(); sweepPickups(from, MAP.at);
        if (p < 1) { requestAnimationFrame(frame); return; }
        MAP.walking = false; MAP.cur = j; fd(tr.kid).cur = j; save(); r.classList.remove('walking'); mapState(); res();
      };
      requestAnimationFrame(frame);
    });
  }
  async function openMap(id, opt) {
    stopPlay('quit');
    tr.kid = id || UI.kid;
    if (!tr.kid) return goStart();
    UI.kid = tr.kid; $('#app').dataset.kid = tr.kid; UI.onBreak = false;
    $('#fd-hi').textContent = playerName(tr.kid) + ', pick a stage';
    show('scr-fd-map');
    const f = fd(tr.kid);
    let cur = Math.max(0, Math.min(3, f.cur)); while (cur > 0 && !unlocked(tr.kid, cur + 1)) cur--;
    buildMap();
    const from = opt && opt.walk ? opt.from : cur;
    MAP.walking = false; MAP.cur = from; MAP.at = MAP.len[from]; placeRider(); mapState();
    if (opt && opt.walk) { await wait(350); await walkTo(opt.to); }
    else { f.cur = cur; }
  }
  $('#scr-fd-map').addEventListener('pointerdown', e => { if (MAP.walking) { MAP.skip = true; e.stopPropagation(); e.preventDefault(); } }, true); // a tap skips the ride
  $('#fd-mapboard').addEventListener('click', e => {
    const n = e.target.closest('.fd-node'); if (!n || MAP.walking) return;
    const i = Number(n.dataset.n);
    if (!unlocked(tr.kid, i + 1)) { n.classList.remove('fd-wob'); void n.offsetWidth; n.classList.add('fd-wob'); AudioFX.wrong(); return; }
    AudioFX.tap();
    if (i === MAP.cur) startStage(i + 1); else walkTo(i);
  });
  function arrow(dir) {
    if (MAP.walking) return;
    const j = MAP.cur + dir, b = dir < 0 ? $('#fd-left') : $('#fd-right');
    if (j < 0 || j > 3) return;
    if (!unlocked(tr.kid, j + 1)) { b.classList.remove('fd-wob'); void b.offsetWidth; b.classList.add('fd-wob'); AudioFX.wrong(); return; }
    AudioFX.tap(); walkTo(j);
  }
  $('#fd-left').addEventListener('click', () => arrow(-1));
  $('#fd-right').addEventListener('click', () => arrow(1));
  $('#fd-play').addEventListener('click', () => { if (MAP.walking) return; AudioFX.tap(); startStage(MAP.cur + 1); });
  $('#fd-games').addEventListener('click', () => { AudioFX.tap(); Voice.stop(); stopPlay('quit'); openThemes(UI.kid); });
  $('#theme-fruit').addEventListener('click', () => { AudioFX.tap(); openMap(UI.kid); });

  /* ================= PLAY ================= */
  const rel = el => { // an element's box inside the 1180x820 stage
    const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(), s = a.width / 1180 || 1;
    return { x: (r.left - a.left) / s, y: (r.top - a.top) / s, w: r.width / s, h: r.height / s };
  };
  const centre = el => { const r = rel(el); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

  function startStage(stage) {
    if (timeLeftMs(tr.kid) <= 0) { showBreak(); return; }
    stopPlay('switch');
    tr.stage = stage; tr.scenes = F.makeStage(stage); tr.ss = tr.scenes.map(() => ({ tried: false, bad: false, solved: false, firstPick: null }));
    tr.stats = { questions: 0, first: 0, stars: 0, last: false, missed: [] };
    tr.startedAt = Date.now(); tr.logged = false; tr.active = true; tr.finishing = false; tr.paused = false;
    $('#ov-fd-done').classList.remove('on'); $('#ov-fd-pause').classList.remove('on');
    $('#fd-stars').textContent = kidData(tr.kid).stars;
    startClock();
    show('scr-fd');
    loadScene(0, {});
    const f = fd(tr.kid);
    if (!f.seen[stage]) { f.seen[stage] = true; save(); runDemo(); }
  }
  function startClock() {
    stopClock();
    tr.clock = setInterval(() => {
      if (UI.onBreak || !UI.kid || tr.paused) return;
      if ($('#ov-parent').classList.contains('on') || $('#ov-gate').classList.contains('on')) return; // paused while Parent Controls is open
      const u = usage(UI.kid); u.ms += 250;
      if (u.ms >= playLimitMs()) showBreak();
    }, 250);
  }
  function stopClock() { if (tr.clock) { clearInterval(tr.clock); tr.clock = null; } }

  function logSession() {
    if (tr.logged) return;
    tr.logged = true;
    const s = tr.stats;
    if (!s || !s.questions) return; // nothing was tried, nothing to record
    const d = kidData(tr.kid); d.missions = (d.missions || 0) + 1; save();
    recordSession({
      child: tr.kid, duration_min: Math.round((Date.now() - tr.startedAt) / 6000) / 10,
      questions: s.questions, correct_first_try: s.first, stars: s.stars,
      missed_math: s.missed.slice(), missed_spelling: [], mode: 'math', tier: 'stage' + tr.stage,
      boss_cleared: s.last ? 'Y' : 'N', game: 'fruitdrop',
    });
  }
  function stopPlay() {
    if (tr.active) logSession();
    tr.active = false; tr.tok++; tr.busy = false; tr.demo++; tr.demoOn = false;
    tr.paused = false; tr.resume.splice(0).forEach(r => r());
    stopClock();
    ['#ov-fd-done', '#ov-fd-pause'].forEach(s => { const o = $(s); if (o) o.classList.remove('on'); });
    const h = $('#fd-hand'); if (h) h.style.opacity = 0;
  }
  // the break timer (and anything else that ends a mission) calls endThemePlay
  const prevEnd = window.endThemePlay;
  window.endThemePlay = function () { stopPlay(); if (prevEnd) return prevEnd.apply(this, arguments); };

  /* ---------- drawing a scene ---------- */
  const tenIcon = (fruit, cls) => `<span class="tenicon ${cls || ''}"><span class="tg">${`<i>${fruit}</i>`.repeat(10)}</span><span class="rb"></span><b>10</b></span>`;
  function bubbleInner(b, sc) {
    if (b.ten) return tenIcon(sc.fruit, 'sm');
    const k = b.v, cls = k === 1 ? 'fd-n1' : k <= 4 ? 'fd-n4' : 'fd-n10';
    return `<span class="bf ${cls}">${`<i>${sc.fruit}</i>`.repeat(k)}</span>${k > 1 && sc.stage > 1 ? `<em class="bn">${k}</em>` : ''}`;
  }
  function layoutBubbles(sc) {
    const n = sc.bubbles.length, L = Math.ceil(n / 2), BS = n > 6 ? 112 : sc.kind === 'sum' ? 150 : 132;
    const plats = [{ x: 20, w: 520, th: 4, ids: [] }, { x: 640, w: 520, th: -4, ids: [] }];
    sc.bubbles.forEach((b, i) => plats[i < L ? 0 : 1].ids.push(i));
    let hang = '', pl = '';
    plats.forEach(p => {
      pl += `<div class="fd-plat" style="left:${p.x}px;width:${p.w}px;transform:rotate(${p.th}deg)"></div>`;
      const cx = p.x + p.w / 2, tan = Math.tan(p.th * Math.PI / 180);
      p.ids.forEach((id, k) => {
        const bx = p.x + (k + 0.5) * (p.w / p.ids.length), ay = 221 + (bx - cx) * tan + 25;
        hang += `<div class="fd-hang" style="left:${bx}px;top:${ay}px;animation-delay:${-(id * 0.7)}s"><i class="fd-chain" style="height:34px"></i>
          <button type="button" class="fd-bub" data-i="${id}" style="width:${BS}px;height:${BS}px;margin-left:${-BS / 2}px" aria-label="Fruit bubble ${sc.bubbles[id].v}">${bubbleInner(sc.bubbles[id], sc)}</button></div>`;
      });
    });
    return pl + hang;
  }
  const slotHTML = n => '<i class="fd-slot"></i>'.repeat(n);
  function padHTML(sc) {
    let inner;
    if (sc.stage === 3) inner = `<div class="fd-bundle" id="fd-bundle"><span class="gh">10</span></div><div class="fd-frame" data-f="0">${slotHTML(10)}</div>`;
    else if (sc.stage === 4) inner = `<div class="fd-frame sm" data-f="0">${slotHTML(10)}</div><div class="fd-frame sm" data-f="1">${slotHTML(10)}</div>`;
    else inner = `<div class="fd-frame" data-f="0">${slotHTML(10)}</div>`;
    return `<div class="fd-tray">${inner}</div>`;
  }
  function renderDots() {
    $('#fd-dots').innerHTML = [0, 1, 2, 3, 4].map(i => `<i class="${tr.ss[i] && tr.ss[i].solved ? 'done' : i === tr.idx ? 'now' : ''}"></i>`).join('');
  }
  function loadScene(i, o) {
    o = o || {};
    tr.tok++; tr.idx = i; tr.sc = tr.scenes[i]; tr.popped = []; tr.total = 0; tr.busy = false; tr.padShown = false; tr.slots = [];
    const sc = tr.sc;
    $('#fd-hangs').innerHTML = layoutBubbles(sc);
    $('#fd-pad').innerHTML = padHTML(sc); $('#fd-pad').dataset.stage = sc.stage;
    const tot = $('#fd-total'); if (tot) { tot.textContent = '0'; tot.classList.remove('bump'); }
    $('#fd-prompt').textContent = sc.text;
    const ans = $('#fd-answers');
    ans.hidden = sc.kind !== 'sum';
    ans.innerHTML = sc.kind === 'sum' ? sc.choices.map((c, k) => `<button type="button" class="fd-ans" data-k="${k}" aria-label="${c}">${c}</button>`).join('') : '';
    ['#fd-rider', '.fd-an'].forEach(s => document.querySelectorAll(s).forEach(n => n.classList.remove('fd-hop')));
    renderDots();
    $('#fd-stars').textContent = kidData(tr.kid).stars;
    if (!o.silent && !FAST) Voice.say(sc.say);
  }
  const setTotal = n => {
    tr.total = n; const t = $('#fd-total'); if (!t) return;
    t.textContent = n; t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump');
  };
  const slotEls = () => Array.from(document.querySelectorAll('#fd-pad .fd-slot'));

  /* ---------- fruit falling onto the pad ---------- */
  async function fly(from, toEl, html, big) {
    const a = centre(from), b = centre(toEl), el = document.createElement('div');
    el.className = 'fd-fly' + (big ? ' big' : ''); el.innerHTML = html;
    el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
    $('#fd-fx').appendChild(el);
    void el.offsetWidth;
    const dur = FAST ? 20 : 620;
    el.style.transition = `transform ${dur}ms cubic-bezier(.45,.05,.85,.55)`;
    el.style.transform = `translate(${b.x - a.x}px,${b.y - a.y}px)`;
    await wait(620);
    el.remove();
  }
  function allocSlots(owner, n) {
    const els = slotEls(), out = [];
    for (let i = 0; i < els.length && out.length < n; i++) if (tr.slots[i] == null) { tr.slots[i] = owner; out.push(els[i]); }
    return out;
  }
  /* The extra fruit of a bubble that would go over (or leave a dead end) flies toward the pad, then bounces off
     to the left. It is never placed in a slot and never added to the counter, which stays readable at the real total. */
  async function bounceAway(i) {
    const sc = tr.sc, b = sc.bubbles[i], src = document.querySelector(`.fd-bub[data-i="${i}"]`), my = tr.tok;
    if (!src) return;
    const a = centre(src), pad = rel($('#fd-pad'));
    // aim at the left half of the pad, in the air above the tray — well clear of the total badge on the right
    const midX = pad.x + pad.w * 0.28, midY = pad.y - 70;
    const n = b.ten ? 1 : b.v, els = [];
    for (let k = 0; k < n; k++) {
      const el = document.createElement('div');
      el.className = 'fd-fly bounce' + (b.ten ? ' big' : '');
      el.innerHTML = b.ten ? tenIcon(sc.fruit, 'sm') : `<i>${sc.fruit}</i>`;
      el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
      $('#fd-fx').appendChild(el); els.push(el);
    }
    void $('#fd-fx').offsetWidth;
    const go = FAST ? 20 : 280, off = FAST ? 20 : 520;
    els.forEach((el, k) => {
      const spr = (k - (n - 1) / 2) * 42, lift = ((k % 3) - 1) * 28;
      el.style.transition = `transform ${go}ms cubic-bezier(.25,.8,.4,1)`;
      el.style.transform = `translate(${midX + spr - a.x}px,${midY + lift - a.y}px) rotate(${k * 8 - 12}deg)`;
    });
    await wait(go);
    if (my !== tr.tok) { els.forEach(e => e.remove()); return; }
    els.forEach((el, k) => {
      const spr = (k - (n - 1) / 2) * 50, lift = ((k % 3) - 1) * 20;
      el.style.transition = `transform ${off}ms cubic-bezier(.4,.05,.85,.4), opacity ${off}ms linear`;
      // off to the left and down onto the grass, away from the total badge
      el.style.transform = `translate(${midX + spr - a.x - 280}px,${midY + lift - a.y + 280}px) rotate(${-50 - k * 10}deg)`;
      el.style.opacity = 0;
    });
    await wait(off);
    els.forEach(e => e.remove());
  }
  // drop all the fruit of bubble i onto the pad (one by one)
  async function land(i, startTotal) {
    const sc = tr.sc, b = sc.bubbles[i], src = document.querySelector(`.fd-bub[data-i="${i}"]`), my = tr.tok;
    if (b.ten) {
      const z = $('#fd-bundle');
      await fly(src, z, tenIcon(sc.fruit, 'sm'), true);
      if (my !== tr.tok) return;
      z.innerHTML = tenIcon(sc.fruit, 'lg'); z.classList.add('full', 'in'); tr.slots['ten'] = i;
      setTotal(startTotal + 10); AudioFX.star(); return;
    }
    const els = allocSlots(i, b.v), gap = b.v > 6 ? 55 : 110, jobs = [];
    els.forEach((slot, m) => jobs.push((async () => {
      await new Promise(r => setTimeout(r, FAST ? 5 : m * gap));
      if (my !== tr.tok) return;
      await fly(src, slot, `<i>${sc.fruit}</i>`);
      if (my !== tr.tok) return;
      slot.textContent = sc.fruit; slot.classList.add('in'); AudioFX.tap();
      setTotal(tr.total + 1);
    })()));
    await Promise.all(jobs);
  }
  function unland(i) {
    const els = slotEls();
    tr.slots.forEach((o, k) => { if (o === i && els[k]) { els[k].textContent = ''; els[k].classList.remove('in', 'off'); tr.slots[k] = null; } });
    if (tr.slots.ten === i) { const z = $('#fd-bundle'); z.innerHTML = '<span class="gh">10</span>'; z.classList.remove('full', 'in', 'off'); delete tr.slots.ten; }
  }

  /* ---------- tapping a bubble (stages 1 to 3) ---------- */
  async function pop(i) {
    const sc = tr.sc, ss = tr.ss[tr.idx];
    if (!tr.active || tr.busy || ss.solved || sc.kind !== 'pop' || tr.popped.includes(i)) return;
    tr.busy = true; const my = tr.tok;
    if (!tr.demoOn && !ss.tried) { ss.tried = true; tr.stats.questions++; }
    const r = F.step(sc, tr.popped, i), before = tr.total;
    document.querySelector(`.fd-bub[data-i="${i}"]`).classList.add('popped');
    AudioFX.pop();
    if (r.kind === 'ok' || r.kind === 'win') {
      tr.popped.push(i);
      await land(i, before);
      if (my !== tr.tok) return;
      if (r.kind === 'ok') { tr.busy = false; return; }
      if (tr.demoOn) { tr.busy = false; return; }
      await solved(); return;
    }
    // too many, or it can no longer be made: only the extra fruit bounces off. It is never added to the pad or the counter.
    noteBad();
    AudioFX.tone(300, 0.16, 'sine', 0.14, 190);
    if (!FAST) Voice.say(r.kind === 'over' ? 'Too many! Try another.' : 'Try another one.');
    await bounceAway(i);
    if (my !== tr.tok) return;
    const bub = document.querySelector(`.fd-bub[data-i="${i}"]`); bub.classList.remove('popped'); bub.classList.add('rehang');
    tr.busy = false;
  }
  function noteBad() {
    if (tr.demoOn) return;
    const ss = tr.ss[tr.idx];
    if (!ss.bad) { ss.bad = true; if (tr.stats.missed.indexOf(tr.sc.log) < 0) tr.stats.missed.push(tr.sc.log); }
  }

  /* ---------- picking an answer (stage 4) ---------- */
  async function pick(k) {
    const sc = tr.sc, ss = tr.ss[tr.idx];
    if (!tr.active || tr.busy || ss.solved || sc.kind !== 'sum') return;
    const choice = sc.choices[k], ok = choice === sc.answer, my = tr.tok, btn = document.querySelector(`.fd-ans[data-k="${k}"]`);
    tr.busy = true;
    if (!tr.demoOn && !ss.tried) { ss.tried = true; ss.firstPick = choice; tr.stats.questions++; }
    if (!ok) {
      noteBad();
      btn.classList.remove('fd-wob'); void btn.offsetWidth; btn.classList.add('fd-wob', 'tried'); AudioFX.wrong();
      if (!FAST && !tr.padShown) Voice.say('Let us count!');
      await wait(550);
      if (my !== tr.tok) return;
    }
    if (!tr.padShown) {
      tr.padShown = true;
      document.querySelectorAll('.fd-bub').forEach(b => b.classList.add('popped')); AudioFX.pop();
      let total = 0;
      for (let i = 0; i < 2; i++) { await land(i, total); if (my !== tr.tok) return; total = tr.total; }
      if (!FAST && !ok) Voice.say(String(sc.answer));
    }
    if (ok) { btn.classList.add('good'); if (tr.demoOn) { tr.busy = false; return; } await solved(choice); return; }
    tr.busy = false;
  }
  $('#fd-hangs').addEventListener('click', e => { const b = e.target.closest('.fd-bub'); if (b) pop(Number(b.dataset.i)); });
  $('#fd-answers').addEventListener('click', e => { const b = e.target.closest('.fd-ans'); if (b) pick(Number(b.dataset.k)); });

  /* ---------- solved: cheer, then the next scene or the end of the stage ---------- */
  function confetti() {
    const box = $('#fd-fx'), cols = ['#FF4D6A', '#FFD029', '#5CFFB0', '#4DA3FF', '#FF8A3D', '#C9A0FF'];
    for (let i = 0; i < 44; i++) {
      const c = document.createElement('i');
      c.className = 'fd-conf';
      c.style.left = (40 + Math.random() * 1100) + 'px'; c.style.background = cols[i % cols.length];
      c.style.setProperty('--x', (Math.random() * 160 - 80) + 'px'); c.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      c.style.animationDelay = (Math.random() * 0.5) + 's';
      box.appendChild(c); setTimeout(() => c.remove(), 2600);
    }
  }
  function cheer() {
    ['#fd-rider', '.fd-an'].forEach(s => document.querySelectorAll(s).forEach(n => { n.classList.remove('fd-hop'); void n.offsetWidth; n.classList.add('fd-hop'); }));
    confetti(); AudioFX.correct(); Voice.say('Yay!');
  }
  async function solved(given) {
    const my = tr.tok, sc = tr.sc, ss = tr.ss[tr.idx], d = kidData(tr.kid), first = !ss.bad;
    ss.solved = true; tr.busy = true;
    if (first) { tr.stats.first++; tr.stats.stars++; d.stars++; }
    if (tr.idx === F.SCENES - 1) tr.stats.last = true;
    appendLog(tr.kid, [stamp(), 'math', 'stage' + tr.stage, sc.log, sc.kind === 'sum' ? ss.firstPick : tr.total, first ? 1 : 0, 'fruitdrop']);
    save();
    $('#fd-stars').textContent = d.stars; renderDots();
    cheer();
    if (first) floatText('+1 ★');
    await wait(1900);
    if (my !== tr.tok) return;
    if (tr.idx < F.SCENES - 1) { loadScene(tr.idx + 1, {}); return; }
    finishStage();
  }
  function floatText(t) {
    const el = $('#fd-float'); el.textContent = t; el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    setTimeout(() => { el.hidden = true; }, FAST ? 50 : 1600);
  }
  function finishStage() {
    const s = tr.stats, f = fd(tr.kid);
    const acc = s.questions ? s.first / s.questions : 0, rating = acc >= 0.9 ? 3 : acc >= 0.6 ? 2 : 1;
    f.cleared[tr.stage] = true; f.best[tr.stage] = Math.max(f.best[tr.stage] || 0, rating); f.cur = tr.stage - 1; save();
    logSession();
    tr.finishing = true; tr.busy = true;
    $('#fd-d-stars').innerHTML = STARS3(rating);
    $('#fd-d-detail').textContent = s.first + ' of ' + s.questions + ' first try';
    $('#fd-d-next').hidden = tr.stage >= 4;
    $('#ov-fd-done').classList.add('on');
    AudioFX.fanfare(); Voice.say('Stage cleared! Great job!');
  }
  $('#fd-d-map').addEventListener('click', () => { AudioFX.tap(); Voice.stop(); openMap(tr.kid); });
  $('#fd-d-again').addEventListener('click', () => { AudioFX.tap(); startStage(tr.stage); });
  $('#fd-d-next').addEventListener('click', () => { AudioFX.tap(); const s = tr.stage; openMap(tr.kid, { walk: true, from: s - 1, to: s }); });
  $('#fd-mapbtn').addEventListener('click', () => { AudioFX.tap(); Voice.stop(); openMap(tr.kid); });

  /* ---------- reset (start this scene again, no penalty) and pause ---------- */
  $('#fd-reset').addEventListener('click', () => {
    if (!tr.active || tr.paused) return;
    if (tr.demoOn) { stopDemo(); return; }
    if (tr.ss[tr.idx].solved || tr.finishing) return;
    AudioFX.tap(); loadScene(tr.idx, {}); // same scene, same first-try status, no new "sum tried"
  });
  $('#fd-pause').addEventListener('click', () => {
    if (!tr.active || tr.finishing) return;
    AudioFX.tap(); Voice.stop(); tr.paused = true; $('#ov-fd-pause').classList.add('on');
  });
  $('#fd-resume').addEventListener('click', () => {
    AudioFX.tap(); tr.paused = false; $('#ov-fd-pause').classList.remove('on'); tr.resume.splice(0).forEach(r => r());
  });
  $('#fd-banner').addEventListener('click', () => { if (tr.sc) { AudioFX.tap(); Voice.say(tr.sc.say); } });

  /* ---------- ghost-hand demo (about 3 seconds, no words) ---------- */
  function stopDemo() {
    const was = tr.demoOn;
    tr.demo++; tr.demoOn = false;
    const h = $('#fd-hand'); h.style.opacity = 0; h.classList.remove('press');
    if (was && tr.active) loadScene(tr.idx, { silent: true });
  }
  async function moveHand(el, dx, dy) {
    const h = $('#fd-hand'), c = centre(el);
    h.style.transform = `translate(${c.x + (dx || 24)}px,${c.y + (dy || 20)}px)`; h.style.opacity = 1;
    await wait(620);
  }
  async function runDemo() {
    if (!tr.active || tr.finishing) return;
    if (tr.demoOn) stopDemo();
    if (tr.popped.length || tr.padShown) loadScene(tr.idx, { silent: true });
    const my = ++tr.demo; tr.demoOn = true;
    const sc = tr.sc, sol = F.solve(sc), h = $('#fd-hand');
    h.style.transition = 'none'; const c0 = centre($('#fd-banner')); h.style.transform = `translate(${c0.x}px,${c0.y + 150}px)`; h.style.opacity = 0; void h.offsetWidth; h.style.transition = '';
    await wait(250);
    const targets = sc.kind === 'sum' ? [() => document.querySelector(`.fd-ans[data-k="${sol.pick}"]`)] : sol.bubbles.map(j => () => document.querySelector(`.fd-bub[data-i="${j}"]`));
    for (const get of targets) {
      if (tr.demo !== my) return;
      const el = get(); if (!el) break;
      await moveHand(el);
      if (tr.demo !== my) return;
      h.classList.add('press'); await wait(160); h.classList.remove('press');
      if (sc.kind === 'sum') await pick(Number(el.dataset.k)); else await pop(Number(el.dataset.i));
    }
    if (tr.demo !== my) return;
    await wait(450);
    if (tr.demo !== my) return;
    stopDemo();
  }
  $('#fd-replay').addEventListener('click', () => { AudioFX.tap(); if (!tr.finishing && !tr.paused) runDemo(); });
  $('#scr-fd').addEventListener('pointerdown', e => {
    if (tr.demoOn && !e.target.closest('#fd-pause')) { stopDemo(); e.stopPropagation(); e.preventDefault(); }
  }, true);

  paintLook();
  window.__fd = { tr, F, MAP, fd, openMap, startStage, loadScene, pop, pick, runDemo, stopPlay, walkTo };
})();
