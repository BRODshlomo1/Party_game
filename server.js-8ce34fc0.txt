// \u05de\u05e9\u05d7\u05e7 "\u05d0\u05de\u05d0 \u05de\u05d9 \u05d9\u05d5\u05d3\u05e2" - \u05e9\u05e8\u05ea \u05d1\u05dc\u05d9 \u05ea\u05dc\u05d5\u05d9\u05d5\u05ea. \u05d4\u05e8\u05e6\u05d4: node server.js
const http = require('http');
const crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const HOST_PIN = process.env.HOST_PIN || '5050';
const QUESTION_SECONDS = +process.env.QUESTION_SECONDS || 30; // \u05d6\u05de\u05df \u05dc\u05db\u05dc \u05e9\u05d0\u05dc\u05d4
let qTimer = null;
const MAX_POINTS = 100; // \u05e0\u05d9\u05e7\u05d5\u05d3 \u05dc\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d9\u05d9\u05d7\u05d5\u05d3\u05d9\u05ea. \u05e7\u05d1\u05d5\u05e6\u05d4 \u05e9\u05dc c \u05d0\u05e0\u05e9\u05d9\u05dd \u05de\u05e7\u05d1\u05dc\u05ea MAX_POINTS/c

// ===== \u05d4\u05e9\u05d0\u05dc\u05d5\u05ea \u05e9\u05dc \u05d4\u05de\u05e9\u05d7\u05e7. \u05db\u05dc \u05e9\u05d5\u05e8\u05d4 \u05d4\u05d9\u05d0 \u05e9\u05d0\u05dc\u05d4. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e2\u05e8\u05d5\u05da \u05db\u05d0\u05df \u05d9\u05e9\u05d9\u05e8\u05d5\u05ea. =====
const WARM_Q = '\u05d1\u05ea \u05db\u05de\u05d4 \u05d0\u05de\u05d0? (\u05e9\u05d0\u05dc\u05ea \u05d7\u05d9\u05de\u05d5\u05dd)'; // \u05e9\u05d0\u05dc\u05ea \u05d7\u05d9\u05de\u05d5\u05dd \u05e8\u05d0\u05e9\u05d5\u05e0\u05d4, \u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8\u05ea \u05d1\u05e0\u05d9\u05e7\u05d5\u05d3
const WARM_ANSWER = '50';
const DEFAULT_QUESTIONS = [
  WARM_Q,
  '\u05d7\u05d1\u05e8\u05ea \u05d9\u05dc\u05d3\u05d5\u05ea \u05e9\u05dc \u05d0\u05de\u05d0',
  '\u05d7\u05d1\u05e8\u05d4 \u05dc\u05e2\u05d1\u05d5\u05d3\u05d4 \u05e9\u05dc \u05d0\u05de\u05d0',
  '\u05ea\u05dc\u05de\u05d9\u05d3\u05d4 \u05d8\u05d5\u05d1\u05d4 \u05e9\u05dc \u05d0\u05de\u05d0',
  '\u05de\u05d4\u05e0\u05e9\u05d9\u05dd \u05d4\u05e8\u05d0\u05e9\u05d5\u05e0\u05d5\u05ea \u05d1\u05e7\u05d4\u05d9\u05dc\u05ea \u05d2\u05e0\u05d9 \u05d0\u05d1\u05d9\u05d1',
  '\u05d7\u05d5\u05de\u05e8 \u05e0\u05d9\u05e7\u05d9\u05d5\u05df \u05ea\u05d3\u05d9\u05e8 \u05d0\u05e6\u05dc \u05d0\u05de\u05d0',
  '\u05de\u05d0\u05db\u05dc \u05de\u05d0\u05d5\u05d3 \u05d0\u05d4\u05d5\u05d1 \u05e2\u05dc \u05d0\u05de\u05d0',
  '\u05de\u05d3\u05d9\u05e0\u05d4 \u05e9\u05d0\u05de\u05d0 \u05d4\u05d9\u05d9\u05ea\u05d4 \u05d1\u05d4',
  '\u05de\u05e7\u05d5\u05dd \u05d1\u05d9\u05dc\u05d5\u05d9 \u05de\u05d5\u05e2\u05d3\u05e3 \u05e2\u05dc \u05d0\u05de\u05d0',
  '\u05de\u05dc\u05d5\u05df \u05e9\u05de\u05e9\u05e4\u05d7\u05ea \u05d1\u05e8\u05d5\u05d3 \u05e0\u05e4\u05e9\u05d4 \u05d1\u05d5',
  '\u05d8\u05d9\u05d5\u05dc \u05e9\u05d0\u05de\u05d0 \u05d4\u05e1\u05db\u05d9\u05de\u05d4 \u05dc\u05d4\u05e9\u05ea\u05ea\u05e3 \u05d1\u05d5',
];
// (\u05d0\u05d5\u05e4\u05e6\u05d9\u05d5\u05e0\u05dc\u05d9) \u05d0\u05dd \u05d9\u05e9 \u05e7\u05d5\u05d1\u05e5 questions.txt \u05dc\u05e6\u05d3 \u05d4\u05e9\u05e8\u05ea, \u05d4\u05d5\u05d0 \u05de\u05d7\u05dc\u05d9\u05e3 \u05d0\u05ea \u05d4\u05e8\u05e9\u05d9\u05de\u05d4 \u05dc\u05de\u05e2\u05dc\u05d4
const fs = require('fs'), path = require('path');
function loadQuestions() {
  try {
    const q = fs.readFileSync(path.join(__dirname, 'questions.txt'), 'utf8').split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#'));
    if (q.length) return q;
  } catch (e) {}
  return DEFAULT_QUESTIONS.slice();
}
let GID = crypto.randomBytes(4).toString('hex');
const S = {
  phase: 'lobby', // lobby | question | results | final
  qi: -1,
  questions: loadQuestions(),
  players: {},     // id -> {name}
  answers: {},     // qi -> {pid: raw}
  closed: [],      // indexes of closed questions
  manual: {},      // qi -> [[rawA, rawB], ...]
  fuzzy: true,
  deadline: 0,
  wrong: {},       // qi -> [pid] \u05ea\u05e9\u05d5\u05d1\u05d5\u05ea \u05e9\u05d4\u05de\u05e0\u05d7\u05d4 \u05e4\u05e1\u05dc
};
const warmOn = () => S.questions[0] === WARM_Q;
function closeQ() { clearTimeout(qTimer); if (S.phase === 'question') { S.phase = 'review'; S.deadline = 0; if (!S.closed.includes(S.qi)) S.closed.push(S.qi); } }

// ---------- \u05e0\u05d9\u05e8\u05de\u05d5\u05dc \u05e2\u05d1\u05e8\u05d9\u05ea ----------
const FINAL = { '\u05da': '\u05db', '\u05dd': '\u05de', '\u05df': '\u05e0', '\u05e3': '\u05e4', '\u05e5': '\u05e6' };
const FOLD = { '\u05e2': '\u05d0', '\u05d8': '\u05ea', '\u05e7': '\u05db' };
function normWord(w) {
  w = w.toLowerCase().replace(/[\u0591-\u05C7]/g, '').replace(/[^\u05D0-\u05EAa-z0-9]/g, '');
  w = [...w].map(c => FINAL[c] || c).map(c => FOLD[c] || c).join('');
  if (/[\u05D0-\u05EA]/.test(w)) {
    let out = w[0] || '';
    for (let i = 1; i < w.length; i++) if (w[i] !== '\u05d5' && w[i] !== '\u05d9') out += w[i];
    if (out.length > 2 && /[\u05d4\u05d0]$/.test(out)) out = out.slice(0, -1);
    w = out;
  }
  return w;
}
function tokens(raw) { return String(raw).split(/\s+/).map(normWord).filter(Boolean); }
function normKey(raw) { return tokens(raw).join(' '); }
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// ---------- \u05e7\u05d9\u05d1\u05d5\u05e5 \u05ea\u05e9\u05d5\u05d1\u05d5\u05ea ----------
function groupAnswers(qi) {
  const ans = S.answers[qi] || {};
  const bad = S.wrong[qi] || [];
  const entries = Object.entries(ans).filter(([pid]) => !bad.includes(pid)).map(([pid, raw]) => ({ pid, raw: raw.trim() })).filter(e => normKey(e.raw));
  entries.forEach(e => { e.key = normKey(e.raw); e.tok = tokens(e.raw); });
  const parent = entries.map((_, i) => i);
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const union = (a, b) => { parent[find(a)] = find(b); };
  for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
    const a = entries[i], b = entries[j];
    if (a.key === b.key) { union(i, j); continue; }
    if (!S.fuzzy) continue;
    const ak = a.key.replace(/ /g, ''), bk = b.key.replace(/ /g, '');
    if (ak.length >= 4 && bk.length >= 4 && lev(ak, bk) <= 1) { union(i, j); continue; }
    // \u05e9\u05dd \u05e4\u05e8\u05d8\u05d9 \u05de\u05d5\u05dc \u05e9\u05dd \u05de\u05dc\u05d0
    const [s, l] = a.tok.length <= b.tok.length ? [a, b] : [b, a];
    if (s.tok.length === 1 && l.tok.length > 1 && s.tok[0].length >= 2 && l.tok.includes(s.tok[0])) union(i, j);
  }
  for (const [x, y] of (S.manual[qi] || [])) {
    const kx = normKey(x), ky = normKey(y);
    const ix = entries.findIndex(e => e.key === kx), iy = entries.findIndex(e => e.key === ky);
    if (ix >= 0 && iy >= 0) union(ix, iy);
  }
  const map = {};
  entries.forEach((e, i) => (map[find(i)] = map[find(i)] || []).push(e));
  const groups = Object.values(map).map(members => {
    const freq = {};
    members.forEach(m => freq[m.raw] = (freq[m.raw] || 0) + 1);
    const label = Object.entries(freq).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
    const variants = [...new Set(members.map(m => m.raw))];
    return { label, variants, count: members.length, points: (warmOn() && qi === 0) ? 0 : Math.round(MAX_POINTS / members.length), pids: members.map(m => m.pid) };
  }).sort((a, b) => a.count - b.count || a.label.localeCompare(b.label));
  return groups;
}
function pointsFor(qi) { // pid -> points
  const res = {};
  for (const g of groupAnswers(qi)) for (const pid of g.pids) res[pid] = g.points;
  return res;
}
function totals() {
  const t = {};
  for (const id in S.players) t[id] = 0;
  for (const qi of S.closed) { const p = pointsFor(qi); for (const id in p) if (id in t) t[id] += p[id]; }
  return t;
}
function leaderboard() {
  const t = totals();
  return Object.entries(S.players).map(([id, p]) => ({ id, name: p.name, score: t[id] })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// ---------- \u05ea\u05e6\u05d5\u05d2\u05d5\u05ea ----------
function baseView() {
  const q = S.qi >= 0 ? S.questions[S.qi] : null;
  return {
    gid: GID, phase: S.phase, qi: S.qi, total: S.questions.length, question: S.phase !== 'lobby' ? q : null,
    playerCount: Object.keys(S.players).length,
    answeredCount: Object.keys(S.answers[S.qi] || {}).length,
    warmOn: warmOn(), warmAnswer: (warmOn() && S.qi === 0 && S.phase !== 'question') ? WARM_ANSWER : null,
    deadline: S.phase === 'question' ? S.deadline : 0, now: Date.now(), seconds: QUESTION_SECONDS,
    fuzzy: S.fuzzy,
  };
}
function wrongView(qi) { const ans = S.answers[qi] || {}; return (S.wrong[qi] || []).filter(p => ans[p] && S.players[p]).map(p => ({ pid: p, name: S.players[p].name, raw: ans[p] })); }
function resultsView(withIds) {
  const groups = groupAnswers(S.qi);
  const names = id => (S.players[id] || {}).name || '?';
  return groups.map(g => ({ label: g.label, variants: g.variants, count: g.count, points: g.points, who: g.pids.map(names), pids: withIds ? g.pids : undefined }));
}
function warmOn_now() { return warmOn() && S.qi === 0; }
function playerView(id) {
  const v = baseView();
  v.joined = !!S.players[id];
  v.name = (S.players[id] || {}).name;
  v.myAnswer = (S.answers[S.qi] || {})[id] || null;
  v.myWrong = (S.wrong[S.qi] || []).includes(id);
  if (S.phase === 'results') { v.results = resultsView(); v.myPoints = pointsFor(S.qi)[id] || 0; }
  if (S.phase === 'results' || S.phase === 'final') {
    const lb = leaderboard(); const rp = S.phase === 'results' && !warmOn_now() ? pointsFor(S.qi) : {}; v.leaderboard = lb.map(x => ({ name: x.name, score: x.score, me: x.id === id, round: S.phase === 'results' ? (rp[x.id] || 0) : undefined }));
  }
  return v;
}
function hostView() {
  const v = baseView();
  v.questions = S.questions;
  v.players = leaderboard().map(x => ({ name: x.name, score: x.score }));
  v.closed = S.closed;
  const ans = S.answers[S.qi] || {};
  v.answeredNames = Object.keys(ans).map(id => (S.players[id] || {}).name);
  v.waitingNames = Object.keys(S.players).filter(id => !(id in ans)).map(id => S.players[id].name);
  if (S.phase === 'results' || S.phase === 'review') { v.results = resultsView(true); v.wrongList = wrongView(S.qi); }
  if (S.phase === 'results' || S.phase === 'review' || S.phase === 'final') { const rp = S.phase === 'results' && !warmOn_now() ? pointsFor(S.qi) : {}; v.leaderboard = leaderboard().map(x => ({ name: x.name, score: x.score, round: S.phase === 'results' ? (rp[x.id] || 0) : undefined })); }
  return v;
}

// ---------- SSE ----------
const clients = new Set();
function pushAll() {
  for (const c of clients) {
    try { c.res.write('data: ' + JSON.stringify(c.host ? hostView() : playerView(c.id)) + '\n\n'); } catch (e) { clients.delete(c); }
  }
}
setInterval(() => { for (const c of clients) try { c.res.write(': ping\n\n'); } catch (e) { clients.delete(c); } }, 15000).unref();

// ---------- HTTP ----------
function body(req) {
  return new Promise(r => { let d = ''; req.on('data', c => { d += c; if (d.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch (e) { r({}); } }); });
}
function json(res, o, code = 200) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); }

function hostAction(b) {
  switch (b.action) {
    case 'addQuestions': {
      const lines = String(b.text || '').split('\n').map(s => s.trim()).filter(Boolean);
      S.questions.push(...lines); break;
    }
    case 'delQuestion': if (S.phase === 'lobby') S.questions.splice(b.i, 1); break;
    case 'start': { if (S.phase === 'question' || S.phase === 'review') break; // \u05e4\u05d5\u05ea\u05d7 \u05e9\u05d0\u05dc\u05d4 (\u05d4\u05d1\u05d0\u05d4 \u05d0\u05d5 \u05dc\u05e4\u05d9 \u05d0\u05d9\u05e0\u05d3\u05e7\u05e1)
      const i = Number.isInteger(b.i) ? b.i : S.qi + 1;
      if (i >= 0 && i < S.questions.length) { S.qi = i; S.phase = 'question'; S.answers[i] = {}; S.closed = S.closed.filter(x => x !== i); S.manual[i] = []; S.wrong[i] = [];
        S.deadline = Date.now() + QUESTION_SECONDS * 1000; clearTimeout(qTimer);
        qTimer = setTimeout(() => { if (S.phase === 'question' && S.qi === i) { closeQ(); pushAll(); } }, QUESTION_SECONDS * 1000 + 100); }
      break;
    }
    case 'close': closeQ(); break;
    case 'approve': if (S.phase === 'review') S.phase = 'results'; break;
    case 'wrong': if (S.phase === 'review' || S.phase === 'results') {
      const cur = new Set(S.wrong[S.qi] || []);
      for (const p of [].concat(b.pids || [])) { if (b.on) cur.add(p); else cur.delete(p); }
      S.wrong[S.qi] = [...cur];
    } break;
    case 'final': S.phase = 'final'; break;
    case 'merge': if (S.phase === 'results') (S.manual[S.qi] = S.manual[S.qi] || []).push([b.a, b.b]); break;
    case 'resetMerges': S.manual[S.qi] = []; break;
    case 'fuzzy': S.fuzzy = !!b.on; break;
    case 'kick': for (const id in S.players) if (S.players[id].name === b.name) { delete S.players[id]; } break;
    case 'reset': clearTimeout(qTimer); S.deadline = 0; S.phase = 'lobby'; S.qi = -1; S.answers = {}; S.closed = []; S.manual = {}; S.wrong = {}; S.players = {}; GID = crypto.randomBytes(4).toString('hex'); break;
    case 'resetAll': clearTimeout(qTimer); S.deadline = 0; S.phase = 'lobby'; S.qi = -1; S.answers = {}; S.closed = []; S.manual = {}; S.wrong = {}; S.players = {}; S.questions = []; break;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PLAYER_HTML); }
  if (req.method === 'GET' && url.pathname.startsWith('/a/') && getAsset(url.pathname.slice(3))) { res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' }); return res.end(getAsset(url.pathname.slice(3))); }
  if (url.pathname === '/ping') { res.writeHead(200); return res.end('ok'); }
  if (req.method === 'GET' && url.pathname === '/host') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(HOST_HTML); }
  if (req.method === 'GET' && url.pathname === '/events') {
    const host = url.searchParams.get('pin') === HOST_PIN;
    const id = url.searchParams.get('id');
    if (url.searchParams.get('role') === 'host' && !host) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const c = { res, host: url.searchParams.get('role') === 'host', id };
    clients.add(c); req.on('close', () => clients.delete(c));
    res.write('retry: 1500\n\ndata: ' + JSON.stringify(c.host ? hostView() : playerView(id)) + '\n\n');
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/join') {
    const b = await body(req); const name = String(b.name || '').trim().slice(0, 30);
    if (!name) return json(res, { error: 'name' }, 400);
    let id = b.id && S.players[b.id] ? b.id : null;
    if (!id) { // \u05d0\u05d5\u05ea\u05d5 \u05e9\u05dd = \u05d0\u05d5\u05ea\u05d5 \u05e9\u05d7\u05e7\u05df (\u05d7\u05d6\u05e8\u05d4 \u05d0\u05d7\u05e8\u05d9 \u05e0\u05d9\u05ea\u05d5\u05e7)
      id = Object.keys(S.players).find(k => S.players[k].name === name) || crypto.randomBytes(6).toString('hex');
    }
    S.players[id] = { name }; pushAll(); return json(res, { id });
  }
  if (req.method === 'POST' && url.pathname === '/api/answer') {
    const b = await body(req);
    if (S.phase !== 'question' || Date.now() > S.deadline + 1500 || !S.players[b.id]) return json(res, { error: 'closed' }, 400);
    const text = String(b.text || '').trim().slice(0, 80);
    if (!text) return json(res, { error: 'empty' }, 400);
    S.answers[S.qi][b.id] = text; pushAll(); return json(res, { ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/api/host') {
    const b = await body(req);
    if (b.pin !== HOST_PIN) return json(res, { error: 'pin' }, 403);
    hostAction(b); pushAll(); return json(res, { ok: true });
  }
  res.writeHead(404); res.end('not found');
});

// ---------- \u05d3\u05e4\u05d9\u05dd ----------
const ASSET_NAMES = ['left', 'right', 'fifty'];
let assetMap = null;
function imgSize(b) { // width, height of a jpg or png buffer
  try {
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let p = 2;
      while (p < b.length - 9) {
        if (b[p] !== 0xff) { p++; continue; }
        const m = b[p + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(p + 5), w: b.readUInt16BE(p + 7) };
        p += 2 + b.readUInt16BE(p + 2);
      }
    }
  } catch (e) {}
  return null;
}
function buildAssets() { // find the 3 images next to server.js, whatever WhatsApp named them
  const found = {}, rest = [];
  for (const d of [__dirname, path.join(__dirname, 'assets')]) {
    let files = [];
    try { files = fs.readdirSync(d); } catch (e) { continue; }
    for (const f of files.sort()) {
      if (!/\.(jpe?g|png)$/i.test(f)) continue;
      let buf; try { buf = fs.readFileSync(path.join(d, f)); } catch (e) { continue; }
      if (buf.length > 3000000) continue;
      const low = f.toLowerCase(), base = ASSET_NAMES.find(n => low.startsWith(n));
      if (base) { if (!found[base]) found[base] = buf; continue; }
      const sz = imgSize(buf);
      if (sz) rest.push({ buf, ratio: sz.w / sz.h });
    }
  }
  // by shape: wide = fifty, the narrower tall one = right, the wider tall one = left
  const wide = rest.filter(x => x.ratio > 1).sort((a, b) => b.ratio - a.ratio)[0];
  const tall = rest.filter(x => x.ratio <= 1).sort((a, b) => b.ratio - a.ratio);
  if (!found.fifty && wide) found.fifty = wide.buf;
  if (!found.left && tall.length) found.left = tall[0].buf;
  if (!found.right && tall.length > 1) found.right = tall[tall.length - 1].buf;
  return found;
}
function getAsset(name) {
  const base = String(name).replace(/\.(jpg|jpeg|png)$/i, '');
  if (!ASSET_NAMES.includes(base)) return null;
  if (!assetMap) assetMap = buildAssets();
  return assetMap[base] || null;
}
const CSS = `*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html{background:#f7ebcf}
body{margin:0;min-height:100vh;font-family:'Heebo',system-ui,Arial,sans-serif;color:#4a3208;direction:rtl;text-align:center;position:relative;overflow-x:hidden;
background:radial-gradient(ellipse at 50% 0%,#fffaf0 0%,#fbefd2 45%,#f1dca3 100%)}
body:before,body:after{content:'';position:fixed;top:0;bottom:0;width:1px;background:linear-gradient(#0000,#d8b45a 15%,#d8b45a 85%,#0000);z-index:0}
body:before{right:12px}body:after{left:12px}
.deco{position:fixed;top:0;z-index:0;pointer-events:none;mix-blend-mode:multiply;opacity:.95;
-webkit-mask-image:radial-gradient(ellipse 62% 62% at 50% 42%,#000 55%,#0000 100%);mask-image:radial-gradient(ellipse 62% 62% at 50% 42%,#000 55%,#0000 100%)}
.deco img{display:block;width:100%}
.deco.l{left:0;width:min(21vw,150px);transform-origin:50% 0}
.deco.r{right:0;width:min(18vw,130px);transform-origin:50% 0}
@keyframes sway{0%,100%{transform:rotate(-2deg) translateY(0)}50%{transform:rotate(2deg) translateY(8px)}}
.w{position:relative;z-index:1;max-width:560px;margin:0 auto;padding:16px 64px 40px}
.host .w{max-width:1000px;padding:16px 190px 40px}
.fifty{display:block;margin:6px auto 0;width:min(230px,62%);mix-blend-mode:multiply;-webkit-mask-image:radial-gradient(ellipse 60% 60% at 50% 50%,#000 60%,#0000 100%);mask-image:radial-gradient(ellipse 60% 60% at 50% 50%,#000 60%,#0000 100%);animation:pop .9s both}
.gt{font-family:'Suez One','Frank Ruhl Libre',serif;background:linear-gradient(180deg,#fbe48f 0%,#d9a227 48%,#8d5b05 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 2px 0 #fff9) drop-shadow(0 4px 6px #8d5b0555)}
.title{font-size:2.7rem;line-height:1.05;margin:2px 0}.sub{color:#8a6410;font-weight:700;font-size:1.15rem;line-height:1.35;margin:4px auto 10px;max-width:420px}
.hd{font-family:'Suez One',serif;font-size:1.9rem;margin:14px 0 4px}
.rule{height:2px;margin:10px auto;width:60%;background:linear-gradient(90deg,#0000,#cfa43a,#0000)}
input,textarea,select{font:inherit;font-size:1.25rem;width:100%;padding:16px;border-radius:16px;border:2px solid #d9b24a;background:#fffdf6;color:#2b1d03;text-align:right;margin:8px 0;box-shadow:inset 0 2px 4px #a9791a22}
input:focus,textarea:focus{outline:3px solid #f3d36b}
button{font:inherit;font-size:1.35rem;font-weight:800;width:100%;min-height:64px;margin:10px 0;border:0;border-radius:18px;cursor:pointer;color:#4a2f00;
background:linear-gradient(180deg,#fdeaa0,#e2ae33 55%,#c98f1c);box-shadow:0 5px 0 #9a6a10,0 10px 18px #8d5b0544;transition:transform .08s}
button:active{transform:translateY(4px);box-shadow:0 1px 0 #9a6a10}
button.s{width:auto;min-height:0;font-size:1rem;padding:8px 14px;margin:3px;border-radius:12px;background:#fff3c8;box-shadow:0 2px 0 #d8b45a;color:#6b4a0a;font-weight:700}
.card{background:#fffcf2d9;border:1.5px solid #e3c36e;border-radius:20px;padding:14px;margin:12px 0;box-shadow:0 6px 18px #a9791a26;animation:rise .5s both}
.q{font-family:'Suez One',serif;font-size:2.1rem;line-height:1.25;margin:14px 0 18px;color:#5b3d05}
.host .q{font-size:3.2rem}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;border-bottom:1px solid #ecd9a0;text-align:right;animation:rise .5s both}
.rh{margin:34px 0 10px;text-align:center;padding:0 50px}.rh1{font-size:2rem;font-weight:800;color:#4a2f00;line-height:1.1}.rh2{font-size:1.1rem;font-weight:700;color:#7a5200;margin-top:4px}.still,.still *{animation:none!important}
.row.r4{display:grid;grid-template-columns:1.8em 1fr 3.6em 3.6em;font-size:1rem}.row.r4 .rd{color:#2e7d32;font-weight:700;text-align:center}.row.r4 b{text-align:center}.row.hdr{font-size:.8rem;color:#8a6410;font-weight:700;padding-bottom:4px}.row.hdr span{text-align:center}.row.hdr span:nth-child(2){text-align:right}.row.r3{display:grid;grid-template-columns:2.2em 1fr auto}.row.r3 .rk{font-weight:700;color:#b8860b}.row:last-child{border-bottom:0}.row b{font-size:1.2rem}
.big{font-size:3.4rem;font-weight:800;line-height:1.1}.dim{color:#8a7440}.me{background:#ffe9a3;border-radius:12px}
.pts{font-family:'Suez One',serif;font-size:4.6rem;line-height:1;animation:pop .7s both}
.badge{display:inline-block;background:#e9b93a;color:#4a2f00;border-radius:20px;padding:1px 9px;font-size:.8rem;font-weight:800;margin-inline-start:6px}
.bar{height:14px;background:#f1dfa8;border-radius:10px;overflow:hidden;margin:10px 0}.bar i{display:block;height:100%;background:linear-gradient(90deg,#f6d46c,#c98f1c);transition:width .4s}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:8px;margin:18px 0 8px;direction:ltr;height:260px}
.pcol{direction:rtl;flex:1;max-width:150px;display:flex;flex-direction:column;justify-content:flex-end;height:100%}
.pname{font-weight:800;font-size:1.05rem;margin-bottom:4px;word-break:break-word}.pcol .ps{font-size:.95rem;color:#8a6410;font-weight:700;margin-bottom:4px}
.pbar{border-radius:14px 14px 0 0;display:flex;align-items:flex-start;justify-content:center;font-size:2.4rem;padding-top:6px;transform-origin:bottom;animation:grow .9s both;box-shadow:0 6px 14px #8d5b0540}
.p1 .pbar{height:150px;background:linear-gradient(#fde58f,#d9a227);animation-delay:.6s}
.p2 .pbar{height:105px;background:linear-gradient(#f4f0e6,#b9b3a4);animation-delay:.3s}
.p3 .pbar{height:75px;background:linear-gradient(#e8b97c,#a8691f);animation-delay:0s}
.timer{font-family:'Suez One',serif;font-size:3rem;width:84px;height:84px;line-height:78px;margin:6px auto 0;border-radius:50%;border:4px solid #d9a227;background:#fffcf2;color:#8d5b05;box-shadow:0 4px 12px #8d5b0540}.timer.red{border-color:#c0392b;color:#c0392b;}
.crown{font-size:2rem;animation:pop 1s .9s both}
canvas#cf{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50}
.balloons{font-size:2rem;letter-spacing:6px}
.shimmer{position:relative;overflow:hidden}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes pop{0%{opacity:0;transform:scale(.4)}70%{transform:scale(1.12)}100%{opacity:1;transform:scale(1)}}
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
.wait{}
@media(max-width:700px){.host .w{padding:12px 46px 40px}.host .q{font-size:1.8rem}.host .title{font-size:2.3rem}}
@media(max-width:420px){.w{padding:12px 46px 40px}.title{font-size:2.3rem}.q{font-size:1.8rem}}`;
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;700;800&family=Suez+One&display=swap" rel="stylesheet">';
const DECO = '<div class="deco l"><img src="/a/left.jpg" alt=""></div><div class="deco r"><img src="/a/right.jpg" alt=""></div>';
const SSE_JS = `let OFF=0;let ES=null,LASTJ='';function connect(url,cb){if(ES)ES.close();LASTJ='';ES=new EventSource(url);ES.onmessage=e=>{const d=JSON.parse(e.data);if(d.now)OFF=d.now-Date.now();const k=JSON.stringify(Object.assign({},d,{now:0}));if(k===LASTJ){tick();return;}LASTJ=k;cb(d);tick();};}
function tick(){const el=document.getElementById('tm');if(!el)return;const dl=+el.dataset.d;const left=Math.max(0,Math.ceil((dl-(Date.now()+OFF))/1000));el.textContent=left;el.className='timer'+(left<=5?' red':'');const f=document.getElementById('tf');if(f){const tot=+el.dataset.t;f.style.width=Math.max(0,Math.min(100,100*(dl-(Date.now()+OFF))/(tot*1000)))+'%';}}
setInterval(tick,200);
function timer(v){return '<div class="timer" id="tm" data-d="'+v.deadline+'" data-t="'+v.seconds+'">'+v.seconds+'</div><div class="bar"><i id="tf" style="width:100%;transition:none"></i></div>';}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function post(u,b){return fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());}
function confetti(n){n=n||160;let c=document.getElementById('cf');if(!c){c=document.createElement('canvas');c.id='cf';document.body.appendChild(c);}
const x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;const col=['#f6d46c','#d9a227','#ffffff','#2b2b2b','#f3e2b0','#c98f1c'];
const ps=Array.from({length:n},()=>({x:Math.random()*c.width,y:-20-Math.random()*c.height*.5,w:6+Math.random()*7,h:10+Math.random()*10,vx:(Math.random()-.5)*3,vy:2+Math.random()*4,r:Math.random()*6,vr:(Math.random()-.5)*.3,c:col[Math.floor(Math.random()*col.length)]}));
let t=0;(function f(){x.clearRect(0,0,c.width,c.height);t++;ps.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.w/2,-p.h/2,p.w,p.h);x.restore();});
if(t<260)requestAnimationFrame(f);else c.remove();})();}
function ql(v){if(v.warmOn)return v.qi===0?'\u05e9\u05d0\u05dc\u05ea \u05d7\u05d9\u05de\u05d5\u05dd':'\u05e9\u05d0\u05dc\u05d4 '+v.qi+' \u05de\u05ea\u05d5\u05da '+(v.total-1);return '\u05e9\u05d0\u05dc\u05d4 '+(v.qi+1)+' \u05de\u05ea\u05d5\u05da '+v.total;}
function podium(lb,me){const t=lb.slice(0,3);const order=[1,0,2];const med=['\ud83e\udd47','\ud83e\udd48','\ud83e\udd49'];
return '<div class="podium">'+order.filter(i=>t[i]).map(i=>'<div class="pcol p'+(i+1)+'">'+(i===0?'<div class="crown">\ud83d\udc51</div>':'')+'<div class="pname">'+esc(t[i].name)+'</div><div class="ps">'+t[i].score+' \u05e0\u05e7\\u0027</div><div class="pbar">'+med[i]+'</div></div>').join('')+'</div>';}
function board2(lb){return '<div class="row r4 hdr"><span></span><span>\u05e9\u05dd</span><span>\u05d1\u05e9\u05d0\u05dc\u05d4</span><span>\u05e1\u05d4\u05f4\u05db</span></div>'+lb.map((p,i)=>'<div class="row r4'+(p.me?' me':'')+'" style="animation-delay:'+(i*60)+'ms"><span class="rk">'+(i+1)+'</span><span>'+esc(p.name)+'</span><span class="rd">'+(p.round?'+'+p.round:'0')+'</span><b>'+p.score+'</b></div>').join('');}
function lbx(lb){return lb&&lb.length&&lb[0].round!==undefined?board2(lb):board(lb);}
function board(lb,from){return lb.slice(from||0).map((p,i)=>'<div class="row r3'+(p.me?' me':'')+'" style="animation-delay:'+(i*60)+'ms"><span class="rk">'+((from||0)+i+1)+'</span><span>'+esc(p.name)+'</span><b>'+p.score+'</b></div>').join('');}`;
const HEAD = (t) => '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>' + t + '</title>' + FONTS + '<style>' + CSS + '</style><script>if(/still/.test(location.search))document.write("<style>*{animation:none!important}</style>")</script></head>';

const PLAYER_HTML = HEAD('\u05d0\u05de\u05d0 \u05de\u05d9 \u05d9\u05d5\u05d3\u05e2') + `<body>${DECO}<div class="w" id="app"></div><script>${SSE_JS}
let id=localStorage.getItem('pid')||'',name=localStorage.getItem('pname')||new URLSearchParams(location.search).get('name')||'',v=null,typed='',lastKey='';
const app=document.getElementById('app');
const HERO='<img class="fifty" src="/a/fifty.jpg" alt="50"><div class="title gt">\u05d0\u05de\u05d0 \u05de\u05d9 \u05d9\u05d5\u05d3\u05e2</div><div class="sub">\u05de\u05e9\u05d7\u05e7 \u05d8\u05e8\u05d9\u05d5\u05d5\u05d9\u05d4, \u05d1\u05d5\u05d0\u05d5 \u05e0\u05e8\u05d0\u05d4 \u05de\u05d9 \u05e2\u05d5\u05e0\u05d4 \u05d0\u05ea \u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05db\u05d9 \u05de\u05e4\u05ea\u05d9\u05e2\u05d4</div>';
async function join(n){const r=await post('/api/join',{id,name:n});id=r.id;name=n;localStorage.setItem('pid',id);localStorage.setItem('pname',n);if(v&&v.gid)localStorage.setItem('pgid',v.gid);start();}
function start(){connect('/events?role=player&id='+encodeURIComponent(id),d=>{v=d;draw();});}
function lb(){return '<div class="card"><div class="hd gt">\u05d4\u05d3\u05d9\u05e8\u05d5\u05d2</div>'+lbx(v.leaderboard)+'</div>';}
function draw(){
 if(v.gid&&localStorage.getItem('pgid')!==v.gid){
  if(v.joined&&id){localStorage.setItem('pgid',v.gid);}
  else{localStorage.removeItem('pid');localStorage.removeItem('pname');id='';name=new URLSearchParams(location.search).get('name')||'';typed='';}
 }
 const k=v.phase+':'+v.qi,ae=document.activeElement;
 if(ae&&k===lastKey&&app.firstChild&&((ae.id==='nm'&&!v.joined)||(ae.id==='ans'&&!v.myAnswer)))return;
 const pw=document.getElementById('pw');
 if(v.phase==='question'&&v.myAnswer&&k===lastKey&&pw){const t=pw.textContent;pw.textContent=t.slice(0,t.lastIndexOf('('))+'('+v.answeredCount+'/'+v.playerCount+')';return;}
 app.className='w'+(k===lastKey?' still':'');
 draw0();
}
function draw0(){
 const key=v.phase+':'+v.qi;const fresh=key!==lastKey;lastKey=key;
 if(!v.joined){ if(name){join(name);return;}
  if(!document.getElementById('nm')){app.innerHTML=HERO+'<div class="rule"></div><p>\u05d0\u05d9\u05da \u05e7\u05d5\u05e8\u05d0\u05d9\u05dd \u05dc\u05da?</p><input id="nm" placeholder="\u05d4\u05e9\u05dd \u05e9\u05dc\u05da" maxlength="30"><button id="go">\u05d9\u05d0\u05dc\u05dc\u05d4, \u05de\u05ea\u05d7\u05d9\u05dc\u05d9\u05dd</button>';
  document.getElementById('go').onclick=()=>{const n=document.getElementById('nm').value.trim();if(n)join(n);};}return;}
 if(v.phase==='lobby'){app.innerHTML=HERO+'<div class="rule"></div><div class="hd">\u05d4\u05d9\u05d9 '+esc(v.name)+'!</div><div class="balloons">\ud83c\udf88\ud83c\udf88\ud83c\udf88</div><p class="wait">\u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05e9\u05d4\u05de\u05e9\u05d7\u05e7 \u05d9\u05ea\u05d7\u05d9\u05dc\u2026</p><p class="dim">'+v.playerCount+' \u05de\u05e9\u05ea\u05ea\u05e4\u05d9\u05dd \u05d1\u05e4\u05e0\u05d9\u05dd</p>';return;}
 if(v.phase==='question'){
  if(v.myAnswer){app.innerHTML='<div class="hd gt">'+ql(v)+'</div>'+timer(v)+'<div class="q">'+esc(v.question)+'</div><div class="card"><div class="dim">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e9\u05dc\u05da</div><div class="big gt">'+esc(v.myAnswer)+'</div></div><p class="wait" id="pw">\u2705 \u05e0\u05e7\u05dc\u05d8\u05d4. \u05de\u05de\u05ea\u05d9\u05e0\u05d9\u05dd \u05dc\u05d0\u05d7\u05e8\u05d9\u05dd ('+v.answeredCount+'/'+v.playerCount+')</p><button class="s" id="chg">\u05e9\u05d9\u05e0\u05d5\u05d9 \u05ea\u05e9\u05d5\u05d1\u05d4</button>';document.getElementById('chg').onclick=()=>{v.myAnswer=null;lastKey='';draw();};return;}
  if(!document.getElementById('ans')||document.getElementById('ans').dataset.q!=v.qi){app.innerHTML='<div class="hd gt">'+ql(v)+'</div>'+timer(v)+'<div class="q">'+esc(v.question)+'</div><input id="ans" data-q="'+v.qi+'" placeholder="\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e9\u05dc\u05da" maxlength="80" autocomplete="off"><button id="send">\u05e9\u05dc\u05d9\u05d7\u05d4</button><p class="dim">\u05db\u05db\u05dc \u05e9\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e0\u05d3\u05d9\u05e8\u05d4 \u05d9\u05d5\u05ea\u05e8, \u05de\u05e7\u05d1\u05dc\u05d9\u05dd \u05d9\u05d5\u05ea\u05e8 \u05e0\u05e7\u05d5\u05d3\u05d5\u05ea</p>';
   const a=document.getElementById('ans');a.value=typed;a.oninput=()=>typed=a.value;
   document.getElementById('send').onclick=async()=>{const t=a.value.trim();if(!t)return;const r=await post('/api/answer',{id,text:t});if(r.ok){typed='';}};}
  return;}
 if(v.phase==='review'){app.innerHTML='<div class="hd gt">\u05d4\u05d6\u05de\u05df \u05e0\u05d2\u05de\u05e8</div><div class="q">'+esc(v.question)+'</div><div class="card"><div class="dim">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e9\u05dc\u05da</div><div class="big gt">'+(v.myAnswer?esc(v.myAnswer):'\u2014')+'</div></div><p class="wait">\u05d4\u05de\u05e0\u05d7\u05d4 \u05d1\u05d5\u05d3\u05e7 \u05d0\u05ea \u05d4\u05ea\u05e9\u05d5\u05d1\u05d5\u05ea\u2026</p>';return;}
 if(v.phase==='results'){typed='';
  app.innerHTML='<div class="rh"><div class="rh1">\u05ea\u05d5\u05e6\u05d0\u05d5\u05ea</div><div class="rh2">'+ql(v)+'</div></div><div class="dim">'+esc(v.question)+'</div>'+(v.warmAnswer?'<div class="card"><div class="dim">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4</div><div class="pts gt">'+esc(v.warmAnswer)+'</div><div class="dim">\u05e9\u05d0\u05dc\u05ea \u05d7\u05d9\u05de\u05d5\u05dd, \u05dc\u05d0 \u05e0\u05e1\u05e4\u05e8\u05ea \u05d1\u05e0\u05d9\u05e7\u05d5\u05d3</div></div>':'')+(v.warmAnswer?'':'<div class="card"><div class="dim">\u05d4\u05e0\u05d9\u05e7\u05d5\u05d3 \u05e9\u05dc\u05da \u05d1\u05e9\u05d0\u05dc\u05d4</div><div class="pts gt">+'+v.myPoints+'</div>'+(v.myWrong?'<div class="dim">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05e0\u05e4\u05e1\u05dc\u05d4 \u05e2\u05dc \u05d9\u05d3\u05d9 \u05d4\u05de\u05e0\u05d7\u05d4</div>':'')+'</div>')+
   lb();
  if(fresh&&v.myPoints>=50)confetti(v.myPoints>=100?220:120);return;}
 if(v.phase==='final'){app.innerHTML='<div class="title gt">\u05d4\u05e1\u05d9\u05d5\u05dd!</div><div class="sub">\u05d5\u05d4\u05de\u05e0\u05e6\u05d7 \u05d4\u05d5\u05d0\u2026</div>'+podium(v.leaderboard,name)+'<div class="card">'+board(v.leaderboard,3)+'</div>';if(fresh)confetti(300);}
}
if(name&&id)start();else if(name)join(name);else{v={joined:false};draw();start();}
</script></body></html>`;

const HOST_HTML = HEAD('\u05d0\u05de\u05d0 \u05de\u05d9 \u05d9\u05d5\u05d3\u05e2 - \u05de\u05e0\u05d7\u05d4') + `<body class="host">${DECO}<div class="w" id="app"></div><script>${SSE_JS}
let pin=new URLSearchParams(location.search).get('pin')||sessionStorage.getItem('pin')||prompt('\u05e7\u05d5\u05d3 \u05de\u05e0\u05d7\u05d4:')||'';sessionStorage.setItem('pin',pin);
let v=null,lastKey='',keepText='';const app=document.getElementById('app');
const H=(action,x)=>post('/api/host',Object.assign({pin,action},x||{}));
connect('/events?role=host&pin='+encodeURIComponent(pin),d=>{v=d;draw();});
setInterval(()=>fetch('/ping'),240000);
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
 if(a==='addQ'){const t=document.getElementById('nq').value;keepText='';H('addQuestions',{text:t});}
 else if(a==='wrong')H('wrong',{pids:b.dataset.pids.split(','),on:b.dataset.on==='1'});
 else if(a==='del')H('delQuestion',{i:+b.dataset.i});
 else if(a==='fuzzy')H('fuzzy',{on:b.dataset.on==='1'});
 else if(a==='reset'){if(confirm('\u05dc\u05d4\u05ea\u05d7\u05d9\u05dc \u05de\u05e9\u05d7\u05e7 \u05d7\u05d3\u05e9? \u05db\u05dc \u05d4\u05de\u05e9\u05ea\u05ea\u05e4\u05d9\u05dd \u05d5\u05d4\u05e0\u05d9\u05e7\u05d5\u05d3 \u05d9\u05d9\u05de\u05d7\u05e7\u05d5.'))H('reset');}
 else H(a);});
document.addEventListener('change',e=>{const s=e.target.closest('select[data-gi]');if(!s||s.value==='')return;H('merge',{a:v.results[+s.dataset.gi].variants[0],b:v.results[+s.value].variants[0]});});
function lb(){return '<div class="card"><div class="hd gt">\u05d4\u05d3\u05d9\u05e8\u05d5\u05d2</div>'+lbx(v.leaderboard)+'</div>';}
function draw(){
 const k=v.phase+':'+v.qi,ae=document.activeElement;
 if(ae&&ae.tagName==='TEXTAREA'&&k===lastKey&&app.firstChild){keepText=ae.value;return;}
 if(v.phase==='question'&&k===lastKey&&document.getElementById('cnt')){document.getElementById('cnt').textContent=v.answeredCount+' / '+v.playerCount+' \u05e2\u05e0\u05d5';document.getElementById('wt').textContent='\u05e2\u05d3\u05d9\u05d9\u05df \u05dc\u05d0 \u05e2\u05e0\u05d5: '+v.waitingNames.join(', ');return;}
 app.className='w'+(k===lastKey?' still':'');
 draw0();
}
function draw0(){
 const key=v.phase+':'+v.qi;const fresh=key!==lastKey;lastKey=key;
 let h='<div class="title gt">\u05d0\u05de\u05d0 \u05de\u05d9 \u05d9\u05d5\u05d3\u05e2</div><div class="sub">\u05de\u05e1\u05da \u05de\u05e0\u05d7\u05d4</div><div class="card dim">\u05e9\u05d7\u05e7\u05e0\u05d9\u05dd \u05e0\u05db\u05e0\u05e1\u05d9\u05dd \u05dc\u05db\u05ea\u05d5\u05d1\u05ea:<br><b class="gt" style="font-size:clamp(.85rem,4vw,2rem);direction:ltr;display:inline-block;overflow-wrap:anywhere">'+esc(location.origin)+'/</b><br>'+v.playerCount+' \u05de\u05e9\u05ea\u05ea\u05e4\u05d9\u05dd: '+v.players.map(p=>esc(p.name)).join(', ')+'</div>';
 if(v.phase==='lobby'){
  h+='<div class="card"><div class="hd gt">\u05d4\u05e9\u05d0\u05dc\u05d5\u05ea ('+v.questions.length+')</div>'+v.questions.map((q,i)=>'<div class="row"><span>'+(i+1)+'. '+esc(q)+'</span><button class="s" data-a="del" data-i="'+i+'">\u05de\u05d7\u05d9\u05e7\u05d4</button></div>').join('')+
   '<textarea id="nq" rows="3" placeholder="\u05e9\u05d0\u05dc\u05d4 \u05d7\u05d3\u05e9\u05d4 (\u05d0\u05e4\u05e9\u05e8 \u05db\u05de\u05d4, \u05e9\u05d5\u05e8\u05d4 \u05dc\u05db\u05dc \u05e9\u05d0\u05dc\u05d4)">'+esc(keepText)+'</textarea><button data-a="addQ">\u05d4\u05d5\u05e1\u05e4\u05ea \u05e9\u05d0\u05dc\u05d5\u05ea</button></div>';
  if(v.playerCount) h+='<button class="s" data-a="reset">'+'\u05de\u05e9\u05d7\u05e7 \u05d7\u05d3\u05e9 (\u05de\u05d5\u05d7\u05e7 \u05de\u05e9\u05ea\u05ea\u05e4\u05d9\u05dd \u05d5\u05e0\u05d9\u05e7\u05d5\u05d3)'+'</button>';
  if(v.questions.length) h+='<button data-a="start">\u25b6 \u05d4\u05ea\u05d7\u05dc\u05ea \u05d4\u05de\u05e9\u05d7\u05e7</button>';
 } else if(v.phase==='question'){
  h+='<div class="hd gt">'+ql(v)+'</div>'+timer(v)+'<div class="q">'+esc(v.question)+'</div><div class="big gt" id="cnt">'+v.answeredCount+' / '+v.playerCount+' \u05e2\u05e0\u05d5</div><p class="dim" id="wt">\u05e2\u05d3\u05d9\u05d9\u05df \u05dc\u05d0 \u05e2\u05e0\u05d5: '+v.waitingNames.map(esc).join(', ')+'</p><button data-a="close">\u23f9 \u05e1\u05d2\u05d9\u05e8\u05d4 \u05d5\u05d4\u05e6\u05d2\u05ea \u05ea\u05d5\u05e6\u05d0\u05d5\u05ea</button>';
 } else if(v.phase==='results'||v.phase==='review'){
  const rv=v.phase==='review';
  h+='<div class="rh"><div class="rh1">'+(rv?'\u05d1\u05d3\u05d9\u05e7\u05ea \u05ea\u05e9\u05d5\u05d1\u05d5\u05ea':'\u05ea\u05d5\u05e6\u05d0\u05d5\u05ea')+'</div><div class="rh2">'+ql(v)+'</div></div><div class="q">'+esc(v.question)+'</div>'+(v.warmAnswer?'<div class="card">\u05d4\u05ea\u05e9\u05d5\u05d1\u05d4 \u05d4\u05e0\u05db\u05d5\u05e0\u05d4: <b>'+esc(v.warmAnswer)+'</b> (\u05e9\u05d0\u05dc\u05ea \u05d7\u05d9\u05de\u05d5\u05dd, \u05dc\u05dc\u05d0 \u05e0\u05d9\u05e7\u05d5\u05d3)</div>':'')+(rv?'<div class="card dim">\u05d4\u05e9\u05d7\u05e7\u05e0\u05d9\u05dd \u05de\u05d7\u05db\u05d9\u05dd. \u05d0\u05e4\u05e9\u05e8 \u05dc\u05e4\u05e1\u05d5\u05dc \u05ea\u05e9\u05d5\u05d1\u05d5\u05ea (\u2717) \u05d0\u05d5 \u05dc\u05de\u05d6\u05d2, \u05d5\u05d0\u05d6 \u05dc\u05dc\u05d7\u05d5\u05e5 \u05d0\u05d9\u05e9\u05d5\u05e8.</div>':'')+
   '<div class="card">'+v.results.map((g,gi)=>'<div class="row" style="animation-delay:'+(gi*90)+'ms"><span><b>'+esc(g.label)+'</b> ('+g.count+') +'+g.points+' \u05e0\u05e7\\u0027'+(g.count===1?'<span class="badge">\u05d9\u05d9\u05d7\u05d5\u05d3\u05d9</span>':'')+'<br><span class="dim">'+g.who.map((n,ni)=>esc(n)+' <button class="s" data-a="wrong" data-on="1" data-pids="'+g.pids[ni]+'">\u2717</button>').join(' ')+(g.variants.length>1?'<br>\u05e0\u05db\u05ea\u05d1: '+g.variants.map(esc).join(' / '):'')+'</span><br><button class="s" data-a="wrong" data-on="1" data-pids="'+g.pids.join(',')+'">\u2717 \u05e4\u05e1\u05d5\u05dc \u05d0\u05ea \u05db\u05dc \u05d4\u05e7\u05d1\u05d5\u05e6\u05d4</button></span><select data-gi="'+gi+'" style="width:150px;font-size:1rem;padding:8px"><option value="">\u05de\u05d9\u05d6\u05d5\u05d2 \u05e2\u05dd\u2026</option>'+v.results.map((o,oi)=>oi===gi?'':'<option value="'+oi+'">'+esc(o.label)+'</option>').join('')+'</select></div>').join('')+'</div>'+
   (v.wrongList&&v.wrongList.length?'<div class="card"><div class="hd gt">\u05ea\u05e9\u05d5\u05d1\u05d5\u05ea \u05e9\u05e0\u05e4\u05e1\u05dc\u05d5 (0 \u05e0\u05e7\u05d5\u05d3\u05d5\u05ea)</div>'+v.wrongList.map(w=>'<div class="row"><span>'+esc(w.name)+': <s>'+esc(w.raw)+'</s></span><button class="s" data-a="wrong" data-on="0" data-pids="'+w.pid+'">\u21a9 \u05d4\u05d7\u05d6\u05e8</button></div>').join('')+'</div>':'')+
   '<button class="s" data-a="resetMerges">\u05d1\u05d9\u05d8\u05d5\u05dc \u05de\u05d9\u05d6\u05d5\u05d2\u05d9\u05dd \u05d9\u05d3\u05e0\u05d9\u05d9\u05dd</button><button class="s" data-a="fuzzy" data-on="'+(v.fuzzy?0:1)+'">\u05de\u05d9\u05d6\u05d5\u05d2 \u05d7\u05db\u05dd: '+(v.fuzzy?'\u05e4\u05d5\u05e2\u05dc':'\u05db\u05d1\u05d5\u05d9')+'</button>'+lb()+
   (rv?'<button data-a="approve">\u2705 \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d5\u05d4\u05e6\u05d2\u05ea \u05d4\u05ea\u05d5\u05e6\u05d0\u05d5\u05ea \u05dc\u05db\u05d5\u05dc\u05dd</button>':((v.qi+1<v.total?'<button data-a="start">\u25b6 \u05e9\u05d0\u05dc\u05d4 \u05d4\u05d1\u05d0\u05d4</button>':'')+'<button data-a="final">\ud83c\udfc6 \u05e1\u05d9\u05d5\u05dd \u05d5\u05d4\u05db\u05e8\u05d6\u05ea \u05de\u05e0\u05e6\u05d7</button>'));
  if(fresh&&!rv)confetti(140);
 } else {h+='<div class="hd gt">\u05d5\u05d4\u05de\u05e0\u05e6\u05d7 \u05d4\u05d5\u05d0\u2026</div>'+podium(v.leaderboard)+'<div class="card">'+board(v.leaderboard,3)+'</div><button class="s" data-a="reset">\u05d0\u05d9\u05e4\u05d5\u05e1 \u05de\u05e9\u05d7\u05e7</button>';if(fresh)confetti(320);}
 const ta=document.getElementById('nq');if(ta)keepText=ta.value;
 if(ta&&document.activeElement===ta)return;
 app.innerHTML=h;
}
</script></body></html>`;

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => console.log('\u05d4\u05de\u05e9\u05d7\u05e7 \u05e8\u05e5. \u05e9\u05d7\u05e7\u05e0\u05d9\u05dd: http://localhost:' + PORT + '/   \u05de\u05e0\u05d7\u05d4: http://localhost:' + PORT + '/host   \u05e7\u05d5\u05d3 \u05de\u05e0\u05d7\u05d4: ' + HOST_PIN));
}
module.exports = { normKey, S, groupAnswers, PLAYER_HTML, HOST_HTML };
