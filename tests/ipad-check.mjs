/**
 * Headless iPad-sized check for Star Squadron themes.
 * Run from the repo root while a static server is serving the folder:
 *   node tests/ipad-check.mjs http://127.0.0.1:8765
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const base = process.argv[2] || 'http://127.0.0.1:8765';
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length && r.some(x => x !== ''));
}

async function shot(page, name) {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file });
  console.log('screenshot', file);
  return file;
}

async function answerQuestion(page, panel, { miss = false } = {}) {
  await page.waitForFunction(({ panel, token }) => {
    const el = document.querySelector(panel);
    return !!(el && el.dataset.ready === '1' && (window.__qToken || 0) > token);
  }, { panel, token: answerQuestion.last }, { timeout: 20000 });
  const snap = await page.evaluate(() => ({ token: window.__qToken, q: window.__q }));
  answerQuestion.last = snap.token;
  const q = snap.q;
  assert(q && (q.subject === 'math' || q.subject === 'spelling'), 'question missing');
  if (q.subject === 'math') {
    assert(String(q.text).includes('='), 'math question has no = : ' + q.text);
    const eq = page.locator(panel + ' .big-eq');
    assert(await eq.count() === 1, 'big = sign missing');
  }
  if (miss) {
    if (q.subject === 'math') {
      const wrong = q.options.find(o => String(o) !== String(q.answer));
      assert(wrong != null, 'no wrong choice');
      await page.locator(panel + ' [data-choice="' + wrong + '"]').click();
    } else {
      const rev = q.word.split('').reverse().join('');
      const attempt = rev === q.word ? (q.word.slice(1) + q.word[0]) : rev;
      assert(attempt !== q.word, 'could not build a wrong spelling');
      for (const ch of attempt) {
        await page.locator(panel + ' .letter-tile[data-letter="' + ch + '"]:not(.used)').first().click();
      }
    }
    await page.waitForSelector(panel + '[data-retry="1"]', { timeout: 8000 });
  }
  if (q.subject === 'spelling') {
    for (const ch of q.word) {
      await page.locator(panel + ' .letter-tile[data-letter="' + ch + '"]:not(.used)').first().click();
    }
  } else {
    await page.locator(panel + ' [data-choice="' + q.answer + '"]').click();
  }
}
answerQuestion.last = 0;

async function playBlock(page, panel, n, missFirst) {
  for (let i = 0; i < n; i++) await answerQuestion(page, panel, { miss: missFirst && i === 0 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve();
  });
  const page = await context.newPage();
  page.on('pageerror', err => console.log('PAGEERROR', err.message));
  page.on('console', msg => { if (msg.type() === 'error') console.log('CONSOLE', msg.text()); });

  await page.goto(base + '/index.html?fast=1', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#scr-start.on');

  const names = await page.evaluate(() => ({ cfg: PLAYER_NAMES, shown: [...document.querySelectorAll('#pilot-row h2')].map(n => n.textContent) }));
  assert(names.cfg.p1 === 'A' && names.cfg.p2 === 'B', 'display names ' + JSON.stringify(names));
  assert(names.shown.join(',') === 'A,B', 'player cards ' + names.shown.join(','));

  const bankCheck = await page.evaluate(async () => {
    const facts = await window.__trivia.loadBank();
    const regions = { india: 0, world: 0 };
    for (let i = 0; i < 300; i++) {
      localStorage.removeItem('starSquadron.trivia.sample');
      const f = window.__trivia.pickFact('sample', facts);
      regions[f.region] = (regions[f.region] || 0) + 1;
    }
    localStorage.removeItem('starSquadron.trivia.sample');
    const seen = [];
    for (let i = 0; i < facts.length; i++) seen.push(window.__trivia.pickFact('sample2', facts).id);
    const unique = new Set(seen).size;
    const again = window.__trivia.pickFact('sample2', facts).id;
    localStorage.removeItem('starSquadron.trivia.sample2');
    const wings = SPELLING_CURRICULUM.wingman.map(w => w[0]);
    const mathOk = ['cadet', 'wingman', 'ace'].every(tier => {
      for (let i = 0; i < 12; i++) if (!String(mathQuestion(tier).text).includes('=')) return false;
      return true;
    });
    const keys = Object.keys(buildSessionSummary({
      child: 'p1', duration_min: 1.2, questions: 3, correct_first_try: 2, stars: 2,
      missed_math: ['2 + 2 = ?', '4 - 1 = ?'], missed_spelling: [], mode: 'mixed', tier: 'wingman',
      boss_cleared: 'N', game: 'commando',
    }));
    return {
      count: facts.length,
      india: facts.filter(f => f.region === 'india').length,
      world: facts.filter(f => f.region === 'world').length,
      regions, unique, againKnown: facts.some(f => f.id === again),
      wingsOk: wings.every(w => /SH|CH|TH|ST|FL/.test(w)),
      mathOk,
      keys,
      joined: buildSessionSummary({ child: 'p1', duration_min: 1, questions: 1, correct_first_try: 0, stars: 0, missed_math: ['a', 'b'], missed_spelling: ['CAT'], mode: 'math', tier: 'cadet', boss_cleared: false, game: 'submarine' }).missed_math,
    };
  });
  assert(bankCheck.count === 60 && bankCheck.india === 42 && bankCheck.world === 18, 'bank size ' + JSON.stringify(bankCheck));
  assert(bankCheck.regions.india > 170 && bankCheck.regions.india < 250, 'india ratio ' + JSON.stringify(bankCheck.regions));
  assert(bankCheck.unique === 60 && bankCheck.againKnown, 'repeat cycle ' + bankCheck.unique);
  assert(bankCheck.wingsOk && bankCheck.mathOk, 'curriculum');
  assert(bankCheck.keys.join(',') === 'date,child,duration_min,questions,correct_first_try,stars,missed_math,missed_spelling,source,mode,tier,boss_cleared,game', 'summary keys ' + bankCheck.keys.join(','));
  assert(bankCheck.joined === 'a | b', 'miss join ' + bankCheck.joined);

  await page.click('[data-kid="p1"]');
  await page.waitForSelector('#scr-themes.on');
  await shot(page, 'theme-picker.png');
  const visibleCards = await page.locator('.theme-card:visible .theme-name').allTextContents();
  assert(visibleCards.join('|') === 'Star Squadron|Jungle Fruit Drop', 'cards ' + visibleCards.join('|'));
  assert(await page.locator('#theme-sub:visible, #theme-jungle:visible').count() === 0, 'parked games are not on the picker');
  assert(await page.locator('#scr-sub, #scr-jungle').count() === 2, 'parked game screens stay in the page');

  await page.click('#theme-squadron');
  await page.waitForSelector('#scr-checkin.on');
  const checkin = await page.textContent('#ci-hi');
  const cq = await page.textContent('#ci-q');
  assert(checkin.includes('A'), 'check-in greeting ' + checkin);
  assert(cq.includes('='), 'check-in question ' + cq);
  await page.click('#ci-back');
  await page.waitForSelector('#scr-themes.on');

  // a saved last theme of a parked game must land on the picker, not in that game
  await page.evaluate(() => { kidData('p1').lastTheme = 'submarine'; kidData('p1').theme = 'commando'; save(); });
  await page.click('#themes-back');
  await page.click('[data-kid="p1"]');
  await page.waitForSelector('#scr-themes.on');
  assert(await page.locator('#scr-sub.on, #scr-jungle.on').count() === 0, 'parked last theme opened a hidden game');
  assert((await page.locator('.theme-card:visible .theme-name').allTextContents()).join('|') === 'Star Squadron|Jungle Fruit Drop', 'last-theme fallback cards');

  // past Submarine / Commando rows must still export (those games are only off the picker)
  await page.evaluate(() => {
    const today = new Date().toISOString().slice(0, 10);
    const sess = [
      { date: today, child: 'p1', duration_min: 6.4, questions: 15, correct_first_try: 14, stars: 14, missed_math: '3 + 4 = ? | 2 + 2 = ?', missed_spelling: '', source: 'export', mode: 'math', tier: 'cadet', boss_cleared: 'Y', game: 'submarine' },
      { date: today, child: 'p1', duration_min: 5.1, questions: 15, correct_first_try: 15, stars: 15, missed_math: '', missed_spelling: '', source: 'export', mode: 'spelling', tier: 'cadet', boss_cleared: 'Y', game: 'commando' },
    ];
    localStorage.setItem('starSquadron.sessions.p1', JSON.stringify(sess));
    localStorage.setItem('starSquadron.log.p1', JSON.stringify([
      [today + ' 10:00:00', 'math', 'cadet', '3 + 4 = ?', '7', 1, 'submarine'],
      [today + ' 10:00:20', 'spelling', 'cadet', 'CAT', 'CAT', 1, 'commando'],
    ]));
  });
  const sessions = await page.evaluate(() => JSON.parse(localStorage.getItem('starSquadron.sessions.p1')));
  assert(Array.isArray(sessions) && sessions.length === 2, 'sessions ' + JSON.stringify(sessions));
  assert(sessions[0].game === 'submarine' && sessions[0].boss_cleared === 'Y', 'sub session ' + JSON.stringify(sessions[0]));
  assert(sessions[0].questions === 15 && sessions[0].correct_first_try === 14 && sessions[0].stars === 14, 'sub counts ' + JSON.stringify(sessions[0]));
  assert(sessions[0].mode === 'math' && sessions[0].child === 'p1' && sessions[0].source === 'export', 'sub meta');
  assert(sessions[0].missed_math.includes(' | ') || sessions[0].missed_math.length > 0, 'missed math empty');
  assert(sessions[1].game === 'commando' && sessions[1].boss_cleared === 'Y' && sessions[1].mode === 'spelling', 'jungle session ' + JSON.stringify(sessions[1]));
  assert(sessions[1].questions === 15 && sessions[1].correct_first_try === 15, 'jungle counts');

  await page.click('#scr-themes [data-gear]');
  await page.waitForSelector('#ov-gate.on');
  await page.click('#gt-pad [data-n="8"]');
  await page.click('#gt-pad [data-n="4"]');
  await page.waitForSelector('#ov-parent.on');

  async function grab(selector) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click(selector),
    ]);
    const file = path.join('/tmp', download.suggestedFilename());
    await download.saveAs(file);
    return { name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8') };
  }
  const log = await grab('#pp-export');
  const sess = await grab('#pp-export-sessions');
  assert(/^star-squadron-p1-\d{4}-\d{2}-\d{2}\.csv$/.test(log.name), 'log name ' + log.name);
  assert(/^star-sessions-p1-\d{4}-\d{2}-\d{2}\.csv$/.test(sess.name), 'session name ' + sess.name);
  const logRows = parseCSV(log.text);
  assert(logRows[0].join(',') === 'date,child,mode,tier,question,given_answer,correct,game', 'log header ' + logRows[0].join(','));
  const games = new Set(logRows.slice(1).map(r => r[7]));
  assert(games.has('submarine') && games.has('commando'), 'log games ' + [...games].join(','));
  assert(logRows.slice(1).every(r => r[1] === 'p1' && (r[6] === 'TRUE' || r[6] === 'FALSE')), 'log child/correct');
  const sessRows = parseCSV(sess.text);
  assert(sessRows[0].join(',') === 'date,child,duration_min,questions,correct_first_try,stars,missed_math,missed_spelling,source,mode,tier,boss_cleared,game', 'sess header ' + sessRows[0].join(','));
  assert(sessRows.length === 3, 'sess rows ' + sessRows.length);
  assert(sess.text.includes(',"') && sessRows[1][1] === 'p1' && sessRows[2][1] === 'p1', 'quoted sessions');
  assert(sessRows[1][12] === 'submarine' && sessRows[2][12] === 'commando', 'sess games');
  assert(sessRows[1][11] === 'Y' && sessRows[2][11] === 'Y', 'boss flags');
  console.log('main flow ok', log.name, sess.name);

  await context.close();

  const context2 = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  });
  const page2 = await context2.newPage();
  page2.on('pageerror', err => console.log('PAGEERROR2', err.message));
  await page2.goto(base + '/index.html?break=2&fast=1', { waitUntil: 'domcontentloaded' });
  await page2.click('[data-kid="p1"]');
  await page2.evaluate(() => { const f = __fd.fd('p1'); f.seen = { 1: true, 2: true, 3: true, 4: true }; save(); });
  await page2.click('#theme-fruit');
  await page2.waitForSelector('#scr-fd-map.on');
  await page2.click('#fd-play');
  await page2.waitForSelector('#scr-break.on', { timeout: 10000 });
  const breakText = (await page2.textContent('#break-line')).trim();
  assert(breakText === 'Great job, take a break!', 'break text ' + breakText);
  await shot(page2, 'break-screen.png');
  console.log('break screen ok');

  await browser.close();
  console.log('ALL CHECKS PASSED');
}

main().catch(err => { console.error(err); process.exit(1); });
