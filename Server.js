'use strict';
/*
 * "הכי נדיר" - משחק חברתי בזמן אמת
 * שרת Node.js אחד, בלי שום תלויות. כל הממשק (שחקן + מנחה) נמצא בתוך הקובץ הזה.
 *
 * הרצה מקומית:   node server.js     ואז לפתוח  http://localhost:3000   (מנחה: /host)
 *
 * הגדרות (אפשר לשנות כמשתני סביבה בשרת, או כאן למטה):
 *   HOST_CODE        קוד הכניסה של המנחה (ברירת מחדל: 5050)
 *   ANSWER_SECONDS   זמן לכל שאלה בשניות (ברירת מחדל: 30)
 */

const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST_CODE = String(process.env.HOST_CODE || '5050');
const ANSWER_SECONDS = Math.max(5, Number(process.env.ANSWER_SECONDS) || 30);
const MAX_PLAYERS = 10;
const GRACE_MS = 800; // מרווח קטן לעיכוב רשת: תשובה שנשלחה ב-0 עדיין נקלטת, אחרי זה לא
const MAX_ANSWER_LEN = 60;
const MAX_NAME_LEN = 18;

// ---------------------------------------------------------------------------
// שאלות ברירת מחדל. אפשר להחליף כאן, או ישירות בדף המנחה (עריכת שאלות).
// ---------------------------------------------------------------------------
const DEFAULT_QUESTIONS = [
  'שם של חברת ילדות של אמא',
  'מורה בצוות של אמא',
  'אוכל שאמא אוהבת',
  'מקום בעולם שאמא חולמת לטייל בו',
  'שיר שאמא אוהבת לשמוע',
  'מילה או ביטוי שאמא אומרת הרבה',
  'מתנה שאמא הייתה שמחה לקבל',
  'מקום בארץ שאמא אוהבת לבקר בו',
];

// ---------------------------------------------------------------------------
// נירמול כתיב ומיזוג תשובות
// ---------------------------------------------------------------------------
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

// מפתח "קשיח": בלי רווחים, פיסוק, ניקוד, ובלי הבדל אותיות לועזיות גדולות/קטנות
function strictKey(s) {
  return String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
// אותיות סופיות + א/ע, ת/ט, כ/ק
function lightKey(s) {
  return strictKey(s)
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/ע/g, 'א')
    .replace(/ט/g, 'ת')
    .replace(/ק/g, 'כ');
}
// בנוסף: כתיב מלא/חסר. מוחקים ו' וי' (חוץ מהאות הראשונה במילה)
function fullKey(s) {
  const l = lightKey(s);
  if (!l) return l;
  return l[0] + l.slice(1).replace(/[וי]/g, '');
}
// מילים נפרדות (לצורך שם פרטי מול שם מלא)
function tokensOf(s) {
  return String(s == null ? '' : s)
    .normalize('NFC')
    .replace(/[\u05F3\u05F4'"\u2019\u201D\u201C`\u00B4]/g, '')
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .map(fullKey)
    .filter(Boolean);
}
// האם מרחק העריכה בין שתי מחרוזות הוא לכל היותר אות אחת
function lev1(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
  if (la > lb) return a.slice(i + 1) === b.slice(i);
  return b.slice(i + 1) === a.slice(i);
}

function topText(textCounts) {
  return [...textCounts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
}

/*
 * entries: [{pkey, text}]
 * opt: { smart: boolean, manual: [[sk,sk],...], splits: [sk,...] }
 * מחזיר קבוצות תשובות (כל קבוצה = "אותה תשובה") וניקוד לכל שחקן.
 */
function groupAnswers(entries, opt) {
  opt = opt || {};
  const manual = opt.manual || [];
  const splits = new Set(opt.splits || []);

  const variants = new Map(); // strictKey -> variant
  for (const e of entries) {
    const sk = strictKey(e.text);
    if (!sk) continue;
    let v = variants.get(sk);
    if (!v) {
      v = { sk, texts: new Map(), pkeys: [], full: fullKey(e.text), light: lightKey(e.text), toks: tokensOf(e.text) };
      variants.set(sk, v);
    }
    v.texts.set(e.text, (v.texts.get(e.text) || 0) + 1);
    v.pkeys.push(e.pkey);
  }

  const arr = [...variants.values()];
  const idx = new Map(arr.map((v, i) => [v.sk, i]));
  const parent = arr.map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };

  if (opt.smart) {
    const free = arr.filter((v) => !splits.has(v.sk));
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const a = free[i], b = free[j];
        if (a.full === b.full) union(idx.get(a.sk), idx.get(b.sk));
        else if (a.light.length >= 4 && b.light.length >= 4 && lev1(a.light, b.light)) union(idx.get(a.sk), idx.get(b.sk));
      }
    }
    // שם פרטי מול שם מלא: רק אם יש שם מלא אחד בלבד שמתאים (אחרת זה לא חד-משמעי)
    const singles = free.filter((v) => v.toks.length === 1);
    const multis = free.filter((v) => v.toks.length >= 2);
    for (const s of singles) {
      const cands = multis.filter((m) => m.toks[0] === s.toks[0]);
      if (!cands.length) continue;
      const roots = new Set(cands.map((m) => find(idx.get(m.sk))));
      if (roots.size === 1) union(idx.get(s.sk), idx.get(cands[0].sk));
    }
  }
  for (const pair of manual) {
    if (idx.has(pair[0]) && idx.has(pair[1])) union(idx.get(pair[0]), idx.get(pair[1]));
  }

  const buckets = new Map();
  arr.forEach((v, i) => {
    const r = find(i);
    if (!buckets.has(r)) buckets.set(r, []);
    buckets.get(r).push(v);
  });

  const groups = [];
  const pointsBy = new Map();
  for (const members of buckets.values()) {
    const pkeys = members.flatMap((m) => m.pkeys);
    const count = pkeys.length;
    const points = Math.round(100 / count);
    const all = new Map();
    members.forEach((m) => m.texts.forEach((n, t) => all.set(t, (all.get(t) || 0) + n)));
    pkeys.forEach((pk) => pointsBy.set(pk, points));
    groups.push({
      id: members.map((m) => m.sk).sort()[0],
      display: topText(all),
      count,
      points,
      pkeys,
      variants: members.map((m) => ({ sk: m.sk, text: topText(m.texts), n: m.pkeys.length })),
    });
  }
  groups.sort((a, b) => b.points - a.points || a.display.localeCompare(b.display, 'he'));
  return { groups, pointsBy };
}

// ---------------------------------------------------------------------------
// מצב המשחק (בזיכרון השרת)
// ---------------------------------------------------------------------------
const state = {
  phase: 'lobby', // lobby | question | results | final
  endsAt: 0,
  timer: null,
  settings: { smartMerge: true },
  questions: DEFAULT_QUESTIONS.map((t, i) => ({ id: i + 1, text: t, played: false })),
  nextQid: DEFAULT_QUESTIONS.length + 1,
  questionsTouched: false,
  players: new Map(), // nameKey -> {name}
};
const rounds = []; // {qid,text,answers:Map,manual:[],splits:[],smart,closed}
const clients = new Set(); // {res, host, nameKey}

function currentRound() { return rounds.length ? rounds[rounds.length - 1] : null; }

function computeRound(round) {
  const entries = [];
  for (const [pkey, text] of round.answers) if (state.players.has(pkey)) entries.push({ pkey, text });
  return groupAnswers(entries, { smart: round.smart, manual: round.manual, splits: round.splits });
}

function startNext() {
  const q = state.questions.find((x) => !x.played);
  if (!q) return { error: 'אין עוד שאלות. אפשר להוסיף בעורך השאלות.' };
  if (!state.players.size) return { error: 'עדיין אין שחקנים במשחק' };
  q.played = true;
  rounds.push({ qid: q.id, text: q.text, answers: new Map(), manual: [], splits: [], smart: state.settings.smartMerge, closed: false });
  state.phase = 'question';
  state.endsAt = Date.now() + ANSWER_SECONDS * 1000;
  clearTimeout(state.timer);
  state.timer = setTimeout(closeRound, ANSWER_SECONDS * 1000 + GRACE_MS);
  return { ok: true };
}

function closeRound() {
  if (state.phase !== 'question') return;
  clearTimeout(state.timer);
  const r = currentRound();
  if (r) r.closed = true;
  state.phase = 'results';
  scheduleBroadcast();
}

function resetGame() {
  clearTimeout(state.timer);
  rounds.length = 0;
  state.questions.forEach((q) => { q.played = false; });
  state.phase = 'lobby';
  state.endsAt = 0;
}

// ---------------------------------------------------------------------------
// בניית המצב ששולחים ללקוחות
// ---------------------------------------------------------------------------
function isOnline(nameKey) {
  for (const c of clients) if (!c.host && c.nameKey === nameKey) return true;
  return false;
}

function buildShared() {
  const cur = currentRound();
  const totals = new Map();
  for (const k of state.players.keys()) totals.set(k, 0);
  let curRes = null;
  for (const r of rounds) {
    if (!r.closed) continue;
    const res = computeRound(r);
    if (r === cur) curRes = res;
    res.pointsBy.forEach((pts, pk) => totals.set(pk, (totals.get(pk) || 0) + pts));
  }
  const showRound = state.phase === 'results' && curRes;
  const rows = [...state.players.entries()].map(([pkey, p]) => ({
    pkey,
    name: p.name,
    total: totals.get(pkey) || 0,
    delta: showRound ? curRes.pointsBy.get(pkey) || 0 : 0,
  }));
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'he'));
  let rank = 0;
  rows.forEach((r, i) => { if (i === 0 || r.total !== rows[i - 1].total) rank = i + 1; r.rank = rank; });

  const nameOf = (k) => (state.players.has(k) ? state.players.get(k).name : '');
  const groups = showRound ? curRes.groups : [];
  const noAnswer = showRound ? rows.filter((r) => !curRes.pointsBy.has(r.pkey)).map((r) => r.name) : [];

  const pub = {
    serverNow: Date.now(),
    phase: state.phase,
    answerSeconds: ANSWER_SECONDS,
    maxPlayers: MAX_PLAYERS,
    round: cur ? { n: rounds.length, total: state.questions.length, text: cur.text } : null,
    endsAt: state.phase === 'question' ? state.endsAt : 0,
    players: [...state.players.entries()].map(([k, p]) => ({
      name: p.name,
      online: isOnline(k),
      answered: cur ? cur.answers.has(k) && !!strictKey(cur.answers.get(k)) : false,
    })),
    leaderboard: rows.map((r) => ({ rank: r.rank, name: r.name, total: r.total, delta: r.delta })),
    noAnswer,
  };
  return { pub, rows, groups, curRes, cur, nameOf };
}

function personalize(sh, c) {
  const out = Object.assign({}, sh.pub);
  if (c.host) {
    out.host = true;
    out.groups = sh.groups.map((g) => ({
      id: g.id, display: g.display, count: g.count, points: g.points,
      players: g.pkeys.map(sh.nameOf), variants: g.variants,
    }));
    out.questions = state.questions.map((q) => ({ id: q.id, text: q.text, played: q.played }));
    out.questionsTouched = state.questionsTouched;
    out.unplayed = state.questions.filter((q) => !q.played).length;
    out.smart = sh.cur && (state.phase === 'question' || state.phase === 'results') ? sh.cur.smart : state.settings.smartMerge;
    out.me = null;
    return out;
  }
  out.groups = sh.groups.map((g) => ({
    id: g.id, display: g.display, count: g.count, points: g.points,
    players: g.pkeys.map(sh.nameOf), mine: g.pkeys.includes(c.nameKey),
  }));
  const p = state.players.get(c.nameKey);
  if (!p) { out.me = null; return out; }
  const row = sh.rows.find((r) => r.pkey === c.nameKey);
  const cur = sh.cur;
  out.me = {
    name: p.name,
    answered: !!(cur && cur.answers.has(c.nameKey)),
    myAnswer: (cur && cur.answers.get(c.nameKey)) || '',
    total: row ? row.total : 0,
    rank: row ? row.rank : 0,
    points: state.phase === 'results' && sh.curRes ? sh.curRes.pointsBy.get(c.nameKey) || 0 : 0,
  };
  return out;
}

function writeClient(c, obj) {
  try { c.res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { clients.delete(c); }
}
function broadcastNow() {
  if (!clients.size) return;
  const sh = buildShared();
  for (const c of [...clients]) writeClient(c, personalize(sh, c));
}
let bTimer = null;
function scheduleBroadcast() {
  if (bTimer) return;
  bTimer = setTimeout(() => { bTimer = null; broadcastNow(); }, 40);
}
setInterval(() => {
  for (const c of [...clients]) { try { c.res.write(': ping\n\n'); } catch (e) { clients.delete(c); } }
}, 20000);

// ---------------------------------------------------------------------------
// פעולות מנחה
// ---------------------------------------------------------------------------
function cleanLine(s, max) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
}

function hostAction(action, body) {
  const cur = currentRound();
  switch (action) {
    case 'verify':
      return { ok: true };
    case 'start':
      if (state.phase !== 'lobby') return { error: 'המשחק כבר התחיל' };
      return startNext();
    case 'close':
      if (state.phase !== 'question') return { error: 'אין שאלה פתוחה כרגע' };
      closeRound();
      return { ok: true };
    case 'next':
      if (state.phase !== 'results') return { error: 'אפשר להמשיך רק אחרי שהשאלה נסגרה' };
      if (state.questions.some((q) => !q.played)) return startNext();
      state.phase = 'final';
      return { ok: true };
    case 'finish':
      if (state.phase !== 'results') return { error: 'אפשר לסיים רק מתוך מסך התוצאות' };
      state.phase = 'final';
      return { ok: true };
    case 'reset':
      resetGame();
      return { ok: true };
    case 'smart': {
      const v = !!body.value;
      state.settings.smartMerge = v;
      if (cur && (state.phase === 'question' || state.phase === 'results')) cur.smart = v;
      return { ok: true };
    }
    case 'merge': {
      const sks = (Array.isArray(body.sks) ? body.sks : []).filter((s) => typeof s === 'string');
      if (!cur || state.phase !== 'results') return { error: 'אפשר למזג רק במסך התוצאות' };
      if (sks.length < 2) return { error: 'צריך לסמן לפחות שתי תשובות' };
      for (let i = 1; i < sks.length; i++) cur.manual.push([sks[0], sks[i]]);
      return { ok: true };
    }
    case 'split': {
      const sks = (Array.isArray(body.sks) ? body.sks : []).filter((s) => typeof s === 'string');
      if (!cur || state.phase !== 'results') return { error: 'אפשר לפצל רק במסך התוצאות' };
      const set = new Set(sks);
      cur.manual = cur.manual.filter((p) => !set.has(p[0]) && !set.has(p[1]));
      sks.forEach((s) => { if (!cur.splits.includes(s)) cur.splits.push(s); });
      return { ok: true };
    }
    case 'unmerge-all':
      if (!cur || state.phase !== 'results') return { error: 'אפשר לבטל מיזוגים רק במסך התוצאות' };
      cur.manual = [];
      cur.splits = [];
      return { ok: true };
    case 'q-add': {
      const lines = (Array.isArray(body.lines) ? body.lines : []).map((l) => cleanLine(l, 120)).filter(Boolean);
      if (!lines.length) return { error: 'לא נכתבה שאלה' };
      if (state.questions.length + lines.length > 60) return { error: 'יותר מדי שאלות' };
      lines.forEach((t) => state.questions.push({ id: state.nextQid++, text: t, played: false }));
      state.questionsTouched = true;
      return { ok: true };
    }
    case 'q-edit': {
      const q = state.questions.find((x) => x.id === body.id);
      const t = cleanLine(body.text, 120);
      if (!q || !t) return { error: 'לא ניתן לערוך' };
      q.text = t;
      state.questionsTouched = true;
      return { ok: true };
    }
    case 'q-delete': {
      const i = state.questions.findIndex((x) => x.id === body.id);
      if (i < 0) return { error: 'השאלה לא נמצאה' };
      state.questions.splice(i, 1);
      state.questionsTouched = true;
      return { ok: true };
    }
    case 'q-move': {
      const i = state.questions.findIndex((x) => x.id === body.id);
      const j = i + (body.dir < 0 ? -1 : 1);
      if (i < 0 || j < 0 || j >= state.questions.length) return { ok: true };
      const tmp = state.questions[i]; state.questions[i] = state.questions[j]; state.questions[j] = tmp;
      state.questionsTouched = true;
      return { ok: true };
    }
    case 'q-set': {
      // שחזור גיבוי מהדפדפן של המנחה אחרי שהשרת התאפס
      if (state.questionsTouched || state.phase !== 'lobby') return { ok: true };
      const lines = (Array.isArray(body.list) ? body.list : []).map((l) => cleanLine(l, 120)).filter(Boolean).slice(0, 60);
      if (!lines.length) return { ok: true };
      state.questions = lines.map((t) => ({ id: state.nextQid++, text: t, played: false }));
      state.questionsTouched = true;
      return { ok: true };
    }
    case 'kick': {
      const k = strictKey(body.name);
      if (state.players.has(k)) state.players.delete(k);
      return { ok: true };
    }
    default:
      return { error: 'פעולה לא מוכרת' };
  }
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
function sendJson(res, code, obj) {
  const s = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(s);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (ch) => { data += ch; if (data.length > 65536) { req.destroy(); resolve(null); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
function codeOk(code) {
  const a = Buffer.from(String(code || ''));
  const b = Buffer.from(HOST_CODE);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'GET' && (p === '/' || p === '/host')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(HTML);
  }
  if (req.method === 'GET' && p === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    return res.end('ok');
  }
  if (req.method === 'GET' && p === '/favicon.ico') { res.writeHead(204); return res.end(); }

  if (req.method === 'GET' && p === '/api/stream') {
    const host = url.searchParams.get('host') === '1';
    if (host && !codeOk(url.searchParams.get('code'))) return sendJson(res, 403, { error: 'קוד שגוי' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    const c = { res, host, nameKey: host ? null : strictKey(url.searchParams.get('name') || '') };
    clients.add(c);
    writeClient(c, personalize(buildShared(), c));
    scheduleBroadcast();
    req.on('close', () => { clients.delete(c); scheduleBroadcast(); });
    return;
  }

  if (req.method === 'POST' && p.startsWith('/api/')) {
    const body = await readBody(req);
    if (body === null) return sendJson(res, 400, { error: 'בקשה לא תקינה' });

    if (p === '/api/join') {
      const name = cleanLine(body.name, MAX_NAME_LEN);
      const key = strictKey(name);
      if (!key) return sendJson(res, 200, { error: 'נא להקליד שם' });
      if (state.players.has(key)) {
        scheduleBroadcast();
        return sendJson(res, 200, { ok: true, name: state.players.get(key).name });
      }
      if (state.players.size >= MAX_PLAYERS) return sendJson(res, 200, { error: 'המשחק מלא (עד ' + MAX_PLAYERS + ' משתתפים)' });
      state.players.set(key, { name });
      scheduleBroadcast();
      return sendJson(res, 200, { ok: true, name });
    }

    if (p === '/api/answer') {
      const key = strictKey(body.name);
      const cur = currentRound();
      if (!state.players.has(key)) return sendJson(res, 200, { error: 'לא מחוברים למשחק', rejoin: true });
      if (state.phase !== 'question' || !cur || Date.now() > state.endsAt + GRACE_MS) {
        return sendJson(res, 200, { error: 'הזמן נגמר, התשובה לא נקלטה', late: true });
      }
      const text = cleanLine(body.text, MAX_ANSWER_LEN);
      if (!strictKey(text)) return sendJson(res, 200, { error: 'נא להקליד תשובה' });
      cur.answers.set(key, text);
      scheduleBroadcast();
      return sendJson(res, 200, { ok: true });
    }

    if (p.startsWith('/api/host/')) {
      if (!codeOk(req.headers[
