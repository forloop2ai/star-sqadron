/* Submarine Captain, Jungle Commando, trivia picker and the break screen.
   Uses the question engine, stars and parent export already in index.html. */
'use strict';
(function () {
  const params = new URLSearchParams(location.search);
  const FAST = params.get('fast') === '1';
  if (FAST) document.documentElement.classList.add('fast');
  const delay = ms => new Promise(r => setTimeout(r, FAST ? 30 : ms));
  const ROUND_N = (typeof GAME_TUNING !== 'undefined' && GAME_TUNING.roundQuestions) || 10;
  const BOSS_N = (typeof GAME_TUNING !== 'undefined' && GAME_TUNING.bossQuestions) || 5;

  if (window.AudioFX) {
    AudioFX.sonar = function () { this.tone(740, 0.09, 'sine', 0.1, 420); this.tone(520, 0.12, 'sine', 0.05, 280, 0.1); };
    AudioFX.torpedo = function () { this.noise(0.16, 0.05, 700); this.tone(360, 0.2, 'sine', 0.07, 150); };
    AudioFX.glug = function () {
      this.tone(320, 0.1, 'sine', 0.16, 180);
      this.tone(220, 0.12, 'sine', 0.12, 110, 0.12);
      this.tone(160, 0.14, 'sine', 0.1, 90, 0.24);
    };
    AudioFX.splash = function () { this.noise(0.16, 0.06, 1400); this.tone(520, 0.08, 'sine', 0.05, 220); };
  }

  /* ---------- trivia: loader does not care how many facts are in the file ---------- */
  let bankPromise = null;
  function loadBank() {
    if (!bankPromise) {
      bankPromise = fetch('trivia.js').then(r => {
        if (!r.ok) throw new Error('trivia');
        return r.text();
      }).then(code => {
        const facts = (new Function(code + '\nreturn TRIVIA;'))();
        if (!Array.isArray(facts) || !facts.length) throw new Error('trivia');
        return facts;
      }).catch(err => { console.warn(err); bankPromise = null; return []; });
    }
    return bankPromise;
  }
  const seenKey = id => 'starSquadron.trivia.' + id;
  function readSeen(id) {
    try { const a = JSON.parse(localStorage.getItem(seenKey(id))); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function pickFact(id, facts) {
    let seen = readSeen(id);
    let pool = facts.filter(f => seen.indexOf(f.id) < 0);
    if (!pool.length) { seen = []; pool = facts.slice(); }
    const india = pool.filter(f => f.region === 'india');
    const world = pool.filter(f => f.region === 'world');
    let bag = pool;
    if (india.length && world.length) bag = Math.random() < 0.7 ? india : world;
    else if (india.length) bag = india;
    else if (world.length) bag = world;
    const fact = bag[Math.floor(Math.random() * bag.length)];
    seen.push(fact.id);
    try { localStorage.setItem(seenKey(id), JSON.stringify(seen)); } catch (e) {}
    return fact;
  }
  window.__trivia = { loadBank: loadBank, pickFact: pickFact };

  const theme = {
    token: 0, my: 0, game: null, panel: null, queue: [], q: null,
    cleared: 0, boss: false, bossDone: 0, bossCleared: false,
    mode: 'math', tier: 'cadet', startedAt: 0, logged: false,
    stats: null, waiting: false, resolving: false, resume: null,
    scopeUp: false, scopeWait: null, triviaResolve: null,
    built: [], clock: null, sonar: null, animal: null, qIndex: 0,
  };

  const PRAISE = {
    submarine: ['Great shot, Captain!', 'Super sailing, Captain!', 'Yes, Captain!'],
    commando: ['Well done, Commando!', 'Great helping, Commando!', 'The animals are happy!'],
  };
  let praiseN = 0;

  const ANIMALS = [
    { emoji: '🐅', name: 'Tiger', fact: 'No two tigers have the same stripes.', help: 'A log bridge for the tiger!', prop: '🪵' },
    { emoji: '🐘', name: 'Elephant', fact: 'An elephant\'s trunk can smell, drink and pick things up.', help: 'Bananas for the elephant!', prop: '🍌' },
    { emoji: '🦚', name: 'Peacock', fact: 'The peacock is the national bird of India.', help: 'A rain puddle so the peacock can dance!', prop: '🌧️' },
    { emoji: '🦏', name: 'Rhino', fact: 'A rhino\'s horn is made of the same stuff as hair and nails.', help: 'A cool mud bath for the rhino!', prop: '💧' },
    { emoji: '🐍', name: 'King cobra', fact: 'The king cobra is the only snake that builds a nest for its eggs.', help: 'The cobra slides back to its rock.', prop: '🪨' },
    { emoji: '🐒', name: 'Langur', fact: 'Grey langurs have black faces and very long tails.', help: 'Fruit for the langur!', prop: '🥭' },
    { emoji: '🐻', name: 'Sloth bear', fact: 'A sloth bear slurps up ants with its long, bendy lips.', help: 'A little honey for the sloth bear!', prop: '🍯' },
    { emoji: '🐂', name: 'Gaur', fact: 'The gaur is the biggest wild cow, and it lives in India\'s forests.', help: 'Fresh grass for the gaur!', prop: '🌿' },
  ];
  const STOPS = [[14, 68], [24, 52], [34, 70], [44, 48], [54, 66], [63, 46], [72, 68], [81, 50], [89, 66], [95, 52]];

  function dead() { return UI.onBreak || theme.token !== theme.my; }
  function starsLine() { return kidData(UI.kid).stars; }

  const PARKED_THEMES = { submarine: 1, commando: 1, sub: 1, jungle: 1, trail: 1 };
  function isParkedTheme(name) { return !!PARKED_THEMES[String(name || '').toLowerCase()]; }
  function savedLastTheme(id) {
    const d = id && typeof kidData === 'function' ? kidData(id) : null;
    const s = typeof SAVE !== 'undefined' ? SAVE : {};
    return (d && (d.lastTheme || d.theme || d.lastGame)) || (s.settings && s.settings.lastTheme) || s.lastTheme || null;
  }
  function openThemes(id) {
    if (!id) return goStart();
    UI.kid = id;
    $('#app').dataset.kid = id;
    UI.onBreak = false;
    const hi = $('#themes-hi');
    if (hi) hi.textContent = playerName(id) + ', tap a big picture';
    show('scr-themes');
    // Submarine Captain and Jungle Commando are off the picker. A saved last theme for either of them (or Trail) stays here.
    const last = savedLastTheme(id);
    if (last && isParkedTheme(last)) return;
  }
  window.openThemes = openThemes;

  function stopClock() { if (theme.clock) { clearInterval(theme.clock); theme.clock = null; } }
  function startClock() {
    stopClock();
    theme.clock = setInterval(() => {
      if (UI.onBreak || !UI.kid) return;
      const u = usage(UI.kid);
      u.ms += 250;
      if (u.ms >= playLimitMs()) showBreak();
    }, 250);
  }
  function stopSonar() { if (theme.sonar) { clearInterval(theme.sonar); theme.sonar = null; } }
  function ping() {
    if (AudioFX.sonar) AudioFX.sonar();
    const ring = $('#sonar-ring');
    if (!ring) return;
    ring.classList.remove('ping');
    void ring.offsetWidth;
    ring.classList.add('ping');
  }
  function startSonar() { stopSonar(); ping(); theme.sonar = setInterval(ping, 4500); }

  function saveThemeSession() {
    if (theme.logged || !theme.startedAt || !UI.kid || !theme.stats) return;
    theme.logged = true;
    const d = kidData(UI.kid);
    d.lastMissed = { date: todayStr(), math: theme.stats.missed_math.slice(), spelling: theme.stats.missed_spelling.slice() };
    d.missions = (d.missions || 0) + 1;
    save();
    recordSession({
      child: UI.kid,
      duration_min: Math.round((Date.now() - theme.startedAt) / 6000) / 10,
      questions: theme.stats.questions,
      correct_first_try: theme.stats.correct_first_try,
      stars: theme.stats.stars,
      missed_math: theme.stats.missed_math.slice(),
      missed_spelling: theme.stats.missed_spelling.slice(),
      mode: theme.mode,
      tier: theme.tier,
      boss_cleared: theme.bossCleared ? 'Y' : 'N',
      game: theme.game,
    });
  }
  function endThemePlay(why) {
    theme.token++;
    theme.waiting = false;
    if (theme.resume) { const r = theme.resume; theme.resume = null; r(); }
    if (theme.scopeWait) { const r = theme.scopeWait; theme.scopeWait = null; r(); }
    if (theme.triviaResolve) { const r = theme.triviaResolve; theme.triviaResolve = null; r(); }
    stopClock();
    stopSonar();
    if (why === 'quit' || why === 'break') saveThemeSession();
    ['ov-round', 'ov-fact', 'ov-trivia', 'ov-ready'].forEach(id => { const n = document.getElementById(id); if (n) n.classList.remove('on'); });
    const g = $('#gadget'); if (g) g.hidden = true;
    const c = $('#cheer'); if (c) c.hidden = true;
  }
  window.endThemePlay = endThemePlay;

  function showTrivia() {
    return new Promise(resolve => {
      theme.triviaResolve = resolve;
      const finish = () => {
        if (theme.triviaResolve !== resolve) return;
        theme.triviaResolve = null;
        $('#ov-trivia').classList.remove('on');
        resolve();
      };
      $('#trivia-ok').onclick = () => { AudioFX.tap(); Voice.stop(); finish(); };
      loadBank().then(facts => {
        if (theme.triviaResolve !== resolve) return;
        const fact = facts.length ? pickFact(UI.kid, facts) : {
          id: 'play', region: 'world', emoji: '🌊',
          fact: 'Fish live in the sea, and a periscope lets a submarine look up at the waves.',
        };
        $('#trivia-emoji').textContent = fact.emoji || '🌟';
        $('#trivia-fact').textContent = fact.fact;
        $('#ov-trivia').dataset.id = fact.id || '';
        $('#ov-trivia').classList.add('on');
        Voice.say(fact.fact);
      });
    });
  }

  function renderReady() {
    const s = SAVE.settings;
    const modes = [['math', 'Math'], ['spelling', 'Spelling'], ['mixed', 'Mixed']];
    const tiers = [['cadet', 'Cadet'], ['wingman', 'Wingman'], ['ace', 'Ace']];
    $('#ready-mode').innerHTML = modes.map(([v, l]) => {
      const locked = s.lockMode && s.lockMode !== v;
      return `<button type="button" class="btn ${effectiveMode() === v ? 'is-on' : ''} ${locked ? 'locked' : ''}" data-v="${v}">${l}</button>`;
    }).join('');
    $('#ready-tier').innerHTML = tiers.map(([v, l]) => {
      const locked = s.lockTier && s.lockTier !== v;
      return `<button type="button" class="btn ${effectiveTier() === v ? 'is-on' : ''} ${locked ? 'locked' : ''}" data-v="${v}">${l}</button>`;
    }).join('');
    const left = timeLeftMs(UI.kid);
    $('#ready-go').disabled = left <= 0;
    $('#ready-note').textContent = left <= 0 ? 'Time for a break today.' : (Math.ceil(left / 60000) + ' min left today');
  }
  function openReady(game) {
    UI.mode = kidData(UI.kid).mode || 'math';
    UI.tier = kidData(UI.kid).tier || 'cadet';
    const sub = game === 'submarine';
    $('#ready-kicker').textContent = sub ? 'Submarine Captain' : 'Jungle Commando';
    $('#ready-title').textContent = sub ? 'Ready to dive' : 'Ready to march';
    $('#ready-go').textContent = sub ? 'Dive!' : 'March!';
    renderReady();
    $('#ov-ready').classList.add('on');
  }

  function makeQueue(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const q = makeQuestion(effectiveMode(), effectiveTier());
      q.tries = 0; q.requeued = false;
      out.push(q);
    }
    return out;
  }
  function progressText() {
    if (theme.boss) return 'Boss ' + Math.min(BOSS_N, theme.bossDone + 1) + ' of ' + BOSS_N;
    if (theme.cleared >= ROUND_N) return 'One more try!';
    return 'Question ' + (theme.cleared + 1) + ' of ' + ROUND_N;
  }
  function paintHud() {
    const prog = theme.game === 'submarine' ? $('#sub-progress') : $('#jung-progress');
    const stars = theme.game === 'submarine' ? $('#sub-stars') : $('#jung-stars');
    if (prog) prog.textContent = progressText();
    if (stars) stars.textContent = String(starsLine());
  }

  function picturesHTML(p) {
    if (!p || !p.groups) return '';
    if (p.take != null && p.groups[0]) {
      const g = p.groups[0];
      const icons = Array.from({ length: g.n }, (_, i) => '<span class="' + (i >= g.n - p.take ? 'gone' : '') + '">' + g.emoji + '</span>').join('');
      return '<div class="pic-row"><span class="pic-group">' + icons + '</span></div>';
    }
    const html = p.groups.map((g, i) => {
      const icons = Array.from({ length: g.n }, () => g.emoji).join('');
      const op = i === 0 || !p.op ? '' : '<span class="pic-op">' + p.op + '</span>';
      return op + '<span class="pic-group">' + icons + '</span>';
    }).join('');
    return '<div class="pic-row">' + html + '</div>';
  }
  function paint(q) {
    theme.built = [];
    const hint = '<p class="hint-line" id="hint-line"></p>';
    let html;
    if (q.subject === 'spelling') {
      const slots = q.word.split('').map(() => '<span class="slot"></span>').join('');
      const tiles = q.letters.map((ch, i) => '<button type="button" class="letter-tile" data-i="' + i + '" data-letter="' + ch + '">' + ch + '</button>').join('');
      html = '<div class="spell-board"><div class="spell-emoji">' + q.emoji + '</div><div class="spell-slots" id="spell-slots">' + slots + '</div><div class="spell-tiles">' + tiles + '</div><button type="button" class="tile-undo">Undo</button>' + hint + '</div>';
      $('#dolphin-btn').hidden = false;
    } else {
      const choices = q.options.map(o => '<button type="button" class="choice-btn" data-choice="' + esc(o) + '">' + esc(o) + '</button>').join('');
      html = '<div class="math-board">' + picturesHTML(q.pictures) + '<div class="eq-row"><div class="eq-prompt">' + esc(q.prompt || '') + '</div><div class="big-eq" aria-hidden="true">=</div><div class="eq-unknown">?</div></div><div class="choice-grid">' + choices + '</div>' + hint + '</div>';
      if ($('#dolphin-btn')) $('#dolphin-btn').hidden = true;
    }
    theme.panel.innerHTML = html;
  }
  function fillSlots() {
    const slots = theme.panel.querySelectorAll('.slot');
    slots.forEach((s, i) => { s.textContent = theme.built[i] || ''; });
  }

  function cheer(text) {
    const el = $('#cheer');
    el.hidden = false;
    el.textContent = text;
    Voice.say(text);
  }
  function hint(q) {
    const line = theme.panel.querySelector('.hint-line');
    if (q.subject === 'spelling') {
      if (line) line.textContent = 'Listen: ' + q.hint;
      Voice.say(q.hint);
    } else {
      if (line) line.textContent = 'Have another look, then try once more.';
      Voice.say('Have another look. ' + (q.speak || ''));
    }
  }
  function settle() {
    theme.stats.questions++;
    if (theme.boss) theme.bossDone++;
    else theme.cleared++;
  }
  function noteMiss(q) {
    if (q.countedMiss) return;
    q.countedMiss = true;
    const item = q.subject === 'math' ? q.log : q.word;
    const list = q.subject === 'math' ? theme.stats.missed_math : theme.stats.missed_spelling;
    if (list.indexOf(item) < 0) list.push(item);
  }

  function grade(correct, given) {
    if (!theme.waiting || theme.resolving || !theme.q) return;
    const q = theme.q;
    theme.resolving = true;
    theme.panel.dataset.ready = '0';
    appendLog(UI.kid, [stamp(), q.subject, theme.tier, q.log, given, correct ? 1 : 0, theme.game]);
    const done = () => {
      theme.resolving = false;
      theme.waiting = false;
      paintHud();
      if (theme.resume) { const r = theme.resume; theme.resume = null; r(); }
    };
    if (correct) {
      const first = !q.tries && !q.requeued;
      if (first) {
        theme.stats.correct_first_try++;
        theme.stats.stars++;
        kidData(UI.kid).stars += 1;
        save();
      }
      settle();
      const say = PRAISE[theme.game][praiseN % PRAISE[theme.game].length];
      praiseN++;
      if (!(theme.game === 'commando' && !theme.boss)) cheer(say);
      theme.after(true, q, say).then(() => { if (!dead()) done(); });
    } else {
      q.tries = (q.tries || 0) + 1;
      noteMiss(q);
      AudioFX.wrong();
      theme.after(false, q).then(() => {
        if (dead()) return;
        if (q.tries < 2) {
          hint(q);
          theme.built = [];
          theme.panel.querySelectorAll('.letter-tile').forEach(t => t.classList.remove('used'));
          fillSlots();
          theme.panel.dataset.retry = '1';
          theme.panel.dataset.ready = '1';
          theme.resolving = false;
        } else {
          const again = !theme.boss && !q.requeued;
          if (again) { q.requeued = true; q.tries = 0; theme.queue.push(q); }
          else settle();
          done();
        }
      });
    }
  }

  function onPanelClick(e) {
    if (!theme.panel || !theme.panel.contains(e.target)) return;
    if (theme.panel.dataset.ready !== '1' || theme.resolving) return;
    if (e.target.closest('.tile-undo')) {
      if (!theme.built.length) return;
      const letter = theme.built.pop();
      const tiles = theme.panel.querySelectorAll('.letter-tile.used[data-letter="' + letter + '"]');
      if (tiles.length) tiles[tiles.length - 1].classList.remove('used');
      fillSlots();
      AudioFX.tap();
      return;
    }
    const tile = e.target.closest('.letter-tile');
    if (tile && !tile.classList.contains('used')) {
      tile.classList.add('used');
      theme.built.push(tile.dataset.letter);
      fillSlots();
      AudioFX.tap();
      if (theme.built.length === theme.q.word.length) grade(theme.built.join('') === theme.q.word, theme.built.join(''));
      return;
    }
    const choice = e.target.closest('[data-choice]');
    if (choice && !choice.disabled) {
      AudioFX.tap();
      if (choice.dataset.choice !== String(theme.q.answer)) { choice.classList.add('wrong'); choice.disabled = true; }
      grade(choice.dataset.choice === String(theme.q.answer), choice.dataset.choice);
    }
  }

  /* ---------- submarine ---------- */
  const HULLS = ['#FF8A3D', '#FFD029', '#5CFFB0', '#7EB6FF'];
  let hullN = 0;
  function mountShip(boss) {
    const color = boss ? '#C9A0FF' : HULLS[hullN++ % HULLS.length];
    $('#lens-view').innerHTML =
      '<div class="sea-surface"><div class="sun"></div><div class="wave"></div>' +
      '<div class="ship' + (boss ? ' boss-ship' : '') + '" id="ship">' +
      (boss ? '<div class="parrot" aria-hidden="true">🦜</div>' : '') +
      '<div class="ship-flag" id="ship-flag"></div>' +
      '<svg viewBox="0 0 280 130" class="hull"><path d="M16 58 H250 L214 112 H48 Z" fill="' + color + '" stroke="#1A1040" stroke-width="6"/>' +
      '<rect x="46" y="28" width="40" height="32" rx="3" fill="#FFF8E7" stroke="#1A1040" stroke-width="3"/>' +
      '<rect x="96" y="16" width="40" height="44" rx="3" fill="#FF7AB6" stroke="#1A1040" stroke-width="3"/>' +
      '<rect x="146" y="30" width="40" height="30" rx="3" fill="#3DFFF3" stroke="#1A1040" stroke-width="3"/>' +
      '<rect x="198" y="6" width="10" height="54" fill="#1A1040"/>' +
      (boss ? '<rect x="208" y="8" width="58" height="36" fill="#24185C" stroke="#FFD029" stroke-width="3"/>' : '') +
      '</svg></div></div>';
  }
  async function subEnter(q, index, boss) {
    if (!theme.scopeUp) {
      theme.panel.innerHTML = '<p class="dock-wait">Tap PERISCOPE. A ship will sail past.</p>';
      await new Promise(res => { theme.scopeWait = res; });
      theme.scopeWait = null;
      if (dead()) return;
      $('#periscope').classList.add('raised');
      theme.scopeUp = true;
      await delay(520);
      if (dead()) return;
    }
    setDepth(index, boss);
    mountShip(boss);
    const flag = $('#ship-flag');
    if (flag) flag.textContent = q.subject === 'spelling' ? (q.emoji + ' ' + q.word.length + ' letters') : (q.prompt + ' = ?');
    await delay(40);
    const ship = $('#ship');
    if (ship) ship.classList.add('in');
    await delay(480);
  }
  function setDepth(index, boss) {
    const base = theme.tier === 'ace' ? 120 : theme.tier === 'wingman' ? 70 : 30;
    const m = base + (boss ? 50 : 0) + index * 8;
    $('#depth-read').textContent = m + ' m';
    $('#depth-fill').style.height = Math.min(96, m / 2) + '%';
  }
  async function subAfter(correct) {
    const torp = $('#torpedo');
    if (torp) { torp.className = 'torpedo ' + (correct ? 'go-hit' : 'go-miss'); }
    if (AudioFX.torpedo) AudioFX.torpedo();
    await delay(460);
    if (correct) {
      const ship = $('#ship');
      if (ship) ship.classList.add('sink');
      const glug = $('#glug');
      if (glug) glug.classList.add('show');
      if (AudioFX.glug) AudioFX.glug();
      await delay(520);
      if (glug) glug.classList.remove('show');
    } else if (AudioFX.splash) AudioFX.splash();
    if (torp) torp.className = 'torpedo';
  }

  /* ---------- jungle ---------- */
  function commandoSVG() {
    return '<svg viewBox="0 0 80 110"><circle cx="40" cy="24" r="14" fill="#F4C9A3" stroke="#1A1040" stroke-width="3"/>' +
      '<path d="M26 16 h28 v10 h-28 z" fill="#2E8B45" stroke="#1A1040" stroke-width="3"/>' +
      '<circle cx="34" cy="24" r="2" fill="#1A1040"/><circle cx="46" cy="24" r="2" fill="#1A1040"/>' +
      '<path d="M34 30 q6 5 12 0" fill="none" stroke="#1A1040" stroke-width="2" stroke-linecap="round"/>' +
      '<rect x="28" y="40" width="24" height="30" rx="8" fill="#3FA34D" stroke="#1A1040" stroke-width="3"/>' +
      '<rect x="48" y="44" width="12" height="16" rx="3" fill="#C47A00" stroke="#1A1040" stroke-width="3"/>' +
      '<rect x="30" y="70" width="8" height="20" rx="3" fill="#1A1040"/><rect x="42" y="70" width="8" height="20" rx="3" fill="#1A1040"/></svg>';
  }
  function buildMap() {
    $('#jung-map').hidden = false;
    $('#croc-scene').hidden = true;
    $('#jung-map').innerHTML =
      '<svg class="map-svg" viewBox="0 0 1100 520">' +
      '<rect width="1100" height="520" fill="#8FE388"/>' +
      '<ellipse cx="160" cy="430" rx="150" ry="70" fill="#1C7A9A"/>' +
      '<path d="M40 250 C80 120 120 120 150 250" fill="none" stroke="#14632C" stroke-width="14"/>' +
      '<path d="M70 250 C110 80 160 80 190 250" fill="none" stroke="#1F7A38" stroke-width="16"/>' +
      '<path d="M100 250 C140 100 190 100 220 250" fill="none" stroke="#14632C" stroke-width="12"/>' +
      '<rect x="470" y="150" width="150" height="90" fill="#C4B08A" stroke="#1A1040" stroke-width="6"/>' +
      '<path d="M450 160 H640 L545 90 Z" fill="#8D6A45" stroke="#1A1040" stroke-width="6"/>' +
      '<rect x="520" y="180" width="28" height="40" fill="#6B5344"/>' +
      '<path d="M860 20 H940 L910 300 H890 Z" fill="#D8F6FF" stroke="#1A1040" stroke-width="4"/>' +
      '<path d="M888 40 V280 M900 20 V290 M912 50 V270" stroke="#7ED0F2" stroke-width="6" stroke-linecap="round"/>' +
      '<ellipse cx="900" cy="330" rx="80" ry="28" fill="#1C7A9A" stroke="#1A1040" stroke-width="4"/>' +
      '<path d="M80 400 C200 340 320 430 460 360 C600 290 740 420 900 340 C980 310 1040 360 1080 340" fill="none" stroke="#E6C48A" stroke-width="28" stroke-linecap="round"/>' +
      '</svg>' +
      '<div class="actor commando" id="actor-hero">' + commandoSVG() + '</div>' +
      '<div class="actor animal" id="actor-animal"></div>' +
      '<div class="actor prop" id="actor-prop"></div>';
  }
  function place(el, stop, dy) {
    if (!el || !stop) return;
    el.style.left = stop[0] + '%';
    el.style.top = (stop[1] + (dy || 0)) + '%';
  }
  function placeJungle(index) {
    const stop = STOPS[Math.min(index, STOPS.length - 1)];
    const prev = STOPS[Math.max(0, Math.min(index, STOPS.length - 1) - (index === 0 ? 0 : 1))];
    theme.animal = ANIMALS[index % ANIMALS.length];
    place($('#actor-hero'), index === 0 ? [6, 72] : prev, 0);
    place($('#actor-animal'), stop, -6);
    const animal = $('#actor-animal');
    if (animal) animal.textContent = theme.animal.emoji;
    const prop = $('#actor-prop');
    if (prop) { prop.textContent = ''; place(prop, stop, -18); }
  }
  function renderCroc(index) {
    $('#jung-map').hidden = true;
    $('#croc-scene').hidden = false;
    const stones = Array.from({ length: BOSS_N }, (_, i) =>
      '<div class="stone ' + (i < index ? 'done' : '') + (i === index ? ' now' : '') + '">' + (i + 1) + '</div>').join('');
    $('#croc-scene').innerHTML =
      '<div class="croc-bank"><svg viewBox="0 0 180 100" class="croc-svg">' +
      '<ellipse cx="78" cy="64" rx="60" ry="24" fill="#5CFFB0" stroke="#1A1040" stroke-width="4"/>' +
      '<ellipse cx="138" cy="56" rx="28" ry="16" fill="#5CFFB0" stroke="#1A1040" stroke-width="4"/>' +
      '<circle cx="150" cy="52" r="3.5" fill="#1A1040"/>' +
      '<path d="M126 62 Q146 72 158 60" fill="none" stroke="#1A1040" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M36 48 Q16 24 40 32" fill="#5CFFB0" stroke="#1A1040" stroke-width="3"/>' +
      '</svg><div class="croc-hi">Hello! I am a happy crocodile.</div></div>' +
      '<div class="river-band">' + stones + '</div>' +
      '<div class="boss-hero" style="left:' + (6 + index * 17) + '%">' + commandoSVG() + '</div>';
  }
  async function jungEnter(q, index, boss) {
    if (boss) renderCroc(index);
    else {
      if (!$('#actor-hero')) buildMap();
      $('#jung-map').hidden = false;
      $('#croc-scene').hidden = true;
      placeJungle(index);
    }
    await delay(240);
  }
  async function jungAfter(correct, q, say) {
    if (theme.boss) {
      if (correct) renderCroc(Math.min(BOSS_N, theme.bossDone));
      await delay(200);
      return;
    }
    if (!correct) { await delay(120); return; }
    const prop = $('#actor-prop');
    if (prop && theme.animal) prop.textContent = theme.animal.prop;
    await delay(420);
    if (dead()) return;
    await showFact(theme.animal, say);
  }
  function showFact(animal, say) {
    return new Promise(resolve => {
      if (!animal) { resolve(); return; }
      $('#fact-emoji').textContent = animal.emoji;
      $('#fact-text').textContent = animal.fact;
      $('#ov-fact').classList.add('on');
      Voice.say((say ? say + ' ' : '') + animal.fact);
      let settled = false;
      const close = () => { if (settled) return; settled = true; $('#ov-fact').classList.remove('on'); resolve(); };
      $('#fact-ok').onclick = () => { AudioFX.tap(); close(); };
      delay(1400).then(close);
    });
  }

  const GADGETS = {
    bins: '<div class="bins"><i></i><i></i></div><p>Look closely!</p>',
    rope: '<div class="rope"><span class="swinger">🥾</span></div><p>Swing across!</p>',
    compass: '<div class="compass"><b></b></div><p>This way!</p>',
  };
  async function showGadget(kind) {
    const g = $('#gadget');
    g.innerHTML = GADGETS[kind] || '';
    g.hidden = false;
    AudioFX.tap();
    await delay(800);
    g.hidden = true;
  }

  async function showQuestion(q, index, boss) {
    theme.q = q;
    theme.qIndex = index;
    await theme.enter(q, index, boss);
    if (dead()) return;
    paint(q);
    window.__q = q;
    window.__qToken = (window.__qToken || 0) + 1;
    theme.panel.dataset.ready = '1';
    theme.panel.dataset.retry = '0';
    paintHud();
    Voice.say(q.speak);
    theme.waiting = true;
    await new Promise(res => { theme.resume = res; });
  }
  async function runQueue(boss) {
    const my = theme.my;
    while (theme.queue.length && theme.token === my && !UI.onBreak) {
      const index = boss ? theme.bossDone : theme.cleared;
      if (!boss && (index === 2 || index === 5 || index === 8)) {
        await showGadget(index === 2 ? 'bins' : index === 5 ? 'rope' : 'compass');
        if (theme.token !== my || UI.onBreak) return;
      }
      const q = theme.queue.shift();
      await showQuestion(q, index, boss);
      if (theme.token !== my || UI.onBreak) return;
    }
    if (theme.token !== my || UI.onBreak) return;
    if (!boss) showRoundEnd();
    else {
      theme.bossCleared = true;
      saveThemeSession();
      showDone(true);
    }
  }
  function showDone(bossDone) {
    $('#ov-round').classList.add('on');
    $('#btn-boss').hidden = !!bossDone;
    $('#play-clear').hidden = !bossDone;
    if (bossDone) {
      $('#round-title').textContent = theme.game === 'submarine' ? 'Great shot, Captain!' : 'Well done, Commando!';
      $('#round-detail').textContent = theme.stats.stars + ' stars. Boss cleared!';
      Voice.say($('#round-title').textContent);
    } else {
      $('#round-title').textContent = theme.game === 'submarine' ? 'Nice sailing, Captain!' : 'Path clear, Commando!';
      $('#round-detail').textContent = theme.stats.stars + ' stars. Want the boss?';
      $('#btn-boss').textContent = theme.game === 'submarine' ? 'Pirate ship!' : 'Crocodile river!';
      Voice.say($('#round-title').textContent);
    }
  }
  function showRoundEnd() { showDone(false); }

  function beginRound() {
    if (timeLeftMs(UI.kid) <= 0) return;
    $('#ov-ready').classList.remove('on');
    theme.my = ++theme.token;
    theme.startedAt = Date.now();
    theme.logged = false;
    theme.boss = false;
    theme.bossCleared = false;
    theme.bossDone = 0;
    theme.cleared = 0;
    theme.mode = effectiveMode();
    theme.tier = effectiveTier();
    theme.stats = { questions: 0, correct_first_try: 0, stars: 0, missed_math: [], missed_spelling: [] };
    theme.scopeUp = false;
    $('#periscope').classList.remove('raised');
    theme.panel = theme.game === 'submarine' ? $('#sub-panel') : $('#jung-panel');
    theme.enter = theme.game === 'submarine' ? subEnter : jungEnter;
    theme.after = theme.game === 'submarine' ? subAfter : jungAfter;
    theme.queue = makeQueue(ROUND_N);
    if (theme.game === 'commando') buildMap();
    else theme.panel.innerHTML = '<p class="dock-wait">Tap PERISCOPE. A ship will sail past.</p>';
    paintHud();
    startClock();
    if (theme.game === 'submarine') startSonar();
    else stopSonar();
    runQueue(false);
  }
  function startBoss() {
    $('#ov-round').classList.remove('on');
    $('#play-clear').hidden = true;
    theme.boss = true;
    theme.bossDone = 0;
    theme.queue = makeQueue(BOSS_N);
    runQueue(true);
  }

  async function enterTheme(game) {
    endThemePlay('switch');
    const my = theme.token;
    theme.game = game;
    UI.game = game;
    theme.startedAt = 0;
    theme.logged = true;
    show(game === 'submarine' ? 'scr-sub' : 'scr-jungle');
    if (game === 'commando') { buildMap(); $('#dolphin-btn').hidden = true; }
    else { $('#periscope').classList.remove('raised'); $('#dolphin-btn').hidden = true; }
    await showTrivia();
    if (theme.token !== my || UI.onBreak) return;
    openReady(game);
  }

  function quitToThemes() {
    endThemePlay('quit');
    if (UI.kid) openThemes(UI.kid);
  }

  $('#themes-back').addEventListener('click', () => { AudioFX.tap(); Voice.stop(); goStart(); });
  $('#theme-squadron').addEventListener('click', () => { AudioFX.tap(); startCheckin(UI.kid); });
  $('#theme-sub').addEventListener('click', () => { AudioFX.tap(); enterTheme('submarine'); });
  $('#theme-jungle').addEventListener('click', () => { AudioFX.tap(); enterTheme('commando'); });
  $('#sub-back').addEventListener('click', () => { AudioFX.tap(); quitToThemes(); });
  $('#jung-back').addEventListener('click', () => { AudioFX.tap(); quitToThemes(); });
  $('#btn-periscope').addEventListener('click', () => {
    AudioFX.tap();
    if (theme.scopeWait) { const r = theme.scopeWait; theme.scopeWait = null; r(); }
    else { $('#periscope').classList.toggle('raised'); theme.scopeUp = $('#periscope').classList.contains('raised'); }
  });
  $('#btn-sonar').addEventListener('click', ping);
  $('#dolphin-btn').addEventListener('click', () => {
    const q = theme.q;
    if (!q) return;
    AudioFX.tap();
    if (theme.panel && theme.panel.dataset.retry === '1' && q.hint) Voice.say(q.hint);
    else Voice.say(q.speak || '');
  });
  $('#sub-panel').addEventListener('click', onPanelClick);
  $('#jung-panel').addEventListener('click', onPanelClick);
  $('#ready-mode').addEventListener('click', e => {
    const b = e.target.closest('.btn'); if (!b || b.classList.contains('locked')) return;
    AudioFX.tap(); UI.mode = b.dataset.v; kidData(UI.kid).mode = UI.mode; save(); renderReady();
  });
  $('#ready-tier').addEventListener('click', e => {
    const b = e.target.closest('.btn'); if (!b || b.classList.contains('locked')) return;
    AudioFX.tap(); UI.tier = b.dataset.v; kidData(UI.kid).tier = UI.tier; save(); renderReady();
  });
  $('#ready-go').addEventListener('click', () => { if ($('#ready-go').disabled) return; AudioFX.tap(); beginRound(); });
  $('#ready-back').addEventListener('click', () => { AudioFX.tap(); quitToThemes(); });
  $('#btn-boss').addEventListener('click', () => { AudioFX.tap(); startBoss(); });
  $('#btn-done').addEventListener('click', () => {
    AudioFX.tap();
    if (!theme.logged) saveThemeSession();
    endThemePlay('done');
    if (UI.kid) openThemes(UI.kid);
  });
  $('#break-ok').addEventListener('click', () => {
    AudioFX.tap(); Voice.stop(); UI.onBreak = false;
    if (UI.kid) openThemes(UI.kid); else goStart();
  });
  document.querySelectorAll('.gadget-btn').forEach(b => b.addEventListener('click', () => showGadget(b.dataset.gadget)));
  $('#fact-ok').addEventListener('click', () => AudioFX.tap());
})();
