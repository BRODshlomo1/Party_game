// משחק "הכי נדיר" - שרת בלי תלויות. הרצה: node server.js
const http = require('http');
const crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const HOST_PIN = process.env.HOST_PIN || '5050';
const MAX_POINTS = 100; // ניקוד לתשובה ייחודית. קבוצה של c אנשים מקבלת MAX_POINTS/c

const fs = require('fs'), path = require('path');
function loadQuestions() {
  try { return fs.readFileSync(path.join(__dirname, 'questions.txt'), 'utf8').split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#')); } catch (e) { return []; }
}
const S = {
  phase: 'lobby', // lobby | question | results | final
  qi: -1,
  questions: loadQuestions(),
  players: {},     // id -> {name}
  answers: {},     // qi -> {pid: raw}
  closed: [],      // indexes of closed questions
  manual: {},      // qi -> [[rawA, rawB], ...]
  fuzzy: true,
};

// ---------- נירמול עברית ----------
const FINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const FOLD = { 'ע': 'א', 'ט': 'ת', 'ק': 'כ' };
function normWord(w) {
  w = w.toLowerCase().replace(/[\u0591-\u05C7]/g, '').replace(/[^\u05D0-\u05EAa-z0-9]/g, '');
  w = [...w].map(c => FINAL[c] || c).map(c => FOLD[c] || c).join('');
  if (/[\u05D0-\u05EA]/.test(w)) {
    let out = w[0] || '';
    for (let i = 1; i < w.length; i++) if (w[i] !== 'ו' && w[i] !== 'י') out += w[i];
    if (out.length > 2 && /[הא]$/.test(out)) out = out.slice(0, -1);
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

// ---------- קיבוץ תשובות ----------
function groupAnswers(qi) {
  const ans = S.answers[qi] || {};
  const entries = Object.entries(ans).map(([pid, raw]) => ({ pid, raw: raw.trim() })).filter(e => normKey(e.raw));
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
    // שם פרטי מול שם מלא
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
    return { label, variants, count: members.length, points: Math.round(MAX_POINTS / members.length), pids: members.map(m => m.pid) };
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

// ---------- תצוגות ----------
function baseView() {
  const q = S.qi >= 0 ? S.questions[S.qi] : null;
  return {
    phase: S.phase, qi: S.qi, total: S.questions.length, question: S.phase !== 'lobby' ? q : null,
    playerCount: Object.keys(S.players).length,
    answeredCount: Object.keys(S.answers[S.qi] || {}).length,
    fuzzy: S.fuzzy,
  };
}
function resultsView() {
  const groups = groupAnswers(S.qi);
  const names = id => (S.players[id] || {}).name || '?';
  return groups.map(g => ({ label: g.label, variants: g.variants, count: g.count, points: g.points, who: g.pids.map(names) }));
}
function playerView(id) {
  const v = baseView();
  v.joined = !!S.players[id];
  v.name = (S.players[id] || {}).name;
  v.myAnswer = (S.answers[S.qi] || {})[id] || null;
  if (S.phase === 'results') { v.results = resultsView(); v.myPoints = pointsFor(S.qi)[id] || 0; }
  if (S.phase === 'results' || S.phase === 'final') {
    const lb = leaderboard(); v.leaderboard = lb.map(x => ({ name: x.name, score: x.score, me: x.id === id }));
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
  if (S.phase === 'results') v.results = resultsView();
  if (S.phase === 'results' || S.phase === 'final') v.leaderboard = leaderboard().map(x => ({ name: x.name, score: x.score }));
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
    case 'start': { // פותח שאלה (הבאה או לפי אינדקס)
      const i = Number.isInteger(b.i) ? b.i : S.qi + 1;
      if (i >= 0 && i < S.questions.length) { S.qi = i; S.phase = 'question'; S.answers[i] = {}; S.closed = S.closed.filter(x => x !== i); S.manual[i] = []; }
      break;
    }
    case 'close': if (S.phase === 'question') { S.phase = 'results'; if (!S.closed.includes(S.qi)) S.closed.push(S.qi); } break;
    case 'final': S.phase = 'final'; break;
    case 'merge': if (S.phase === 'results') (S.manual[S.qi] = S.manual[S.qi] || []).push([b.a, b.b]); break;
    case 'resetMerges': S.manual[S.qi] = []; break;
    case 'fuzzy': S.fuzzy = !!b.on; break;
    case 'kick': for (const id in S.players) if (S.players[id].name === b.name) { delete S.players[id]; } break;
    case 'reset': S.phase = 'lobby'; S.qi = -1; S.answers = {}; S.closed = []; S.manual = {}; break;
    case 'resetAll': S.phase = 'lobby'; S.qi = -1; S.answers = {}; S.closed = []; S.manual = {}; S.players = {}; S.questions = []; break;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PLAYER_HTML); }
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
    if (!id) { // אותו שם = אותו שחקן (חזרה אחרי ניתוק)
      id = Object.keys(S.players).find(k => S.players[k].name === name) || crypto.randomBytes(6).toString('hex');
    }
    S.players[id] = { name }; pushAll(); return json(res, { id });
  }
  if (req.method === 'POST' && url.pathname === '/api/answer') {
    const b = await body(req);
    if (S.phase !== 'question' || !S.players[b.id]) return json(res, { error: 'closed' }, 400);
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

// ---------- דפים ----------
const CSS = `*{box-sizing:border-box}body{margin:0;min-height:100vh;font-family:system-ui,Arial,sans-serif;color:#3b2a08;direction:rtl;text-align:center;background:radial-gradient(circle at 50% 0,#fff6d6,#f3dc9a 55%,#e6c46a)}
.w{max-width:640px;margin:0 auto;padding:18px}h1{margin:.3em 0;color:#8a5a00;text-shadow:0 2px 0 #fff8}h2{color:#8a5a00;margin:.4em 0}
.logo{font-size:3.4rem;font-weight:800;color:#b07a10;letter-spacing:1px;text-shadow:0 2px 0 #fff,0 0 18px #fff9}.logo small{display:block;font-size:1.1rem;color:#6b4a0a}
input,button,textarea,select{font:inherit;font-size:1.2rem;border-radius:14px;border:2px solid #d9b24a;padding:14px;margin:6px 0;width:100%}
input,textarea,select{background:#fffdf5;color:#2b1d03;text-align:right}button{background:linear-gradient(#f7d46a,#d9a62a);color:#3b2a08;font-weight:800;cursor:pointer;box-shadow:0 3px 0 #a9791a}
button.s{background:#fff3c8;color:#6b4a0a;font-size:1rem;padding:8px;width:auto;display:inline-block;margin:2px;box-shadow:none}
.card{background:#fffbea;border:2px solid #e6c46a;border-radius:16px;padding:12px;margin:10px 0;box-shadow:0 4px 14px #a9791a33}.q{font-size:1.8rem;font-weight:800;margin:20px 0}
.row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid #ecd9a0;text-align:right}
.big{font-size:2.6rem}.dim{color:#7d6428}.gold{color:#b07a10}.me{background:#ffe9a3;border-radius:8px}
.balloons{font-size:2rem;letter-spacing:6px}`;
const SSE_JS = `function connect(url,cb){const es=new EventSource(url);es.onmessage=e=>cb(JSON.parse(e.data));}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function post(u,b){return fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());}`;

const PLAYER_HTML = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>הכי נדיר</title><style>${CSS}</style></head><body><div class="w" id="app"></div><script>${SSE_JS}
let id=localStorage.getItem('pid')||'',name=localStorage.getItem('pname')||'',v=null,typed='';
const app=document.getElementById('app');
async function join(n){const r=await post('/api/join',{id,name:n});id=r.id;name=n;localStorage.setItem('pid',id);localStorage.setItem('pname',n);start();}
function start(){connect('/events?role=player&id='+encodeURIComponent(id),d=>{v=d;draw();});}
function lb(){return '<div class="card"><h2>טבלה</h2>'+v.leaderboard.map((p,i)=>'<div class="row'+(p.me?' me':'')+'"><span>'+(i+1)+'. '+esc(p.name)+'</span><b>'+p.score+'</b></div>').join('')+'</div>';}
function draw(){
 if(!v.joined){ if(name){join(name);return;} 
  if(!document.getElementById('nm')) app.innerHTML='<div class="balloons">🎈🎈🎈</div><div class="logo">הכי נדיר<small>50 לאמא 🎉</small></div><p>איך קוראים לך?</p><input id="nm" placeholder="השם שלך" maxlength="30"><button id="go">כניסה</button>';
  document.getElementById('go').onclick=()=>{const n=document.getElementById('nm').value.trim();if(n)join(n);};return;}
 if(v.phase==='lobby'){app.innerHTML='<h1>היי '+esc(v.name)+'!</h1><p class="big">⏳</p><p>ממתינים שהמשחק יתחיל…</p><p class="dim">'+v.playerCount+' משתתפים</p>';return;}
 if(v.phase==='question'){
  if(v.myAnswer){app.innerHTML='<h2>שאלה '+(v.qi+1)+'</h2><div class="q">'+esc(v.question)+'</div><div class="card"><p>התשובה שלך:</p><b class="big gold">'+esc(v.myAnswer)+'</b></div><p>✅ נקלטה. ממתינים לאחרים ('+v.answeredCount+'/'+v.playerCount+')</p><button class="s" id="chg">שינוי תשובה</button>';document.getElementById('chg').onclick=()=>{v.myAnswer=null;draw();};return;}
  if(!document.getElementById('ans')||document.getElementById('ans').dataset.q!=v.qi){app.innerHTML='<h2>שאלה '+(v.qi+1)+'</h2><div class="q">'+esc(v.question)+'</div><input id="ans" data-q="'+v.qi+'" placeholder="התשובה שלך" maxlength="80" autocomplete="off"><button id="send">שליחה</button><p class="dim">ככל שהתשובה נדירה יותר, מקבלים יותר נקודות</p>';
   const a=document.getElementById('ans');a.value=typed;a.oninput=()=>typed=a.value;
   document.getElementById('send').onclick=async()=>{const t=a.value.trim();if(!t)return;const r=await post('/api/answer',{id,text:t});if(r.ok){typed='';}};}
  return;}
 if(v.phase==='results'){typed='';
  app.innerHTML='<h2>תוצאות שאלה '+(v.qi+1)+'</h2><div class="q">'+esc(v.question)+'</div><div class="card"><p>הניקוד שלך בשאלה:</p><b class="big gold">+'+v.myPoints+'</b></div>'+
   '<div class="card">'+v.results.map(g=>'<div class="row"><span>'+esc(g.label)+' <span class="dim">('+g.count+')</span></span><b>+'+g.points+'</b></div>').join('')+'</div>'+lb();return;}
 if(v.phase==='final'){app.innerHTML='<h1>🏆 סיום 🏆</h1>'+lb();}
}
if(name&&id)start();else if(name)join(name);else{v={joined:false};draw();start();}
</script></body></html>`;

const HOST_HTML = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>הכי נדיר - מנחה</title><style>${CSS}.w{max-width:900px}</style></head><body><div class="w" id="app"></div><script>${SSE_JS}
let pin=sessionStorage.getItem('pin')||prompt('קוד מנחה:')||'';sessionStorage.setItem('pin',pin);
let v=null;const app=document.getElementById('app');
const H=(action,x)=>post('/api/host',Object.assign({pin,action},x||{}));
connect('/events?role=host&pin='+encodeURIComponent(pin),d=>{v=d;draw();});
window.act=H;setInterval(()=>fetch('/ping'),240000);
function lb(){return '<div class="card"><h2>טבלה</h2>'+v.leaderboard.map((p,i)=>'<div class="row"><span>'+(i+1)+'. '+esc(p.name)+'</span><b>'+p.score+'</b></div>').join('')+'</div>';}
let keepText='';
function draw(){
 const link=location.origin+'/';
 let h='<div class="logo">הכי נדיר<small>מסך מנחה</small></div><div class="card dim">שחקנים נכנסים לכתובת: <b class="gold" style="font-size:1.6rem">'+esc(link)+'</b><br>'+v.playerCount+' משתתפים: '+v.players.map(p=>esc(p.name)).join(', ')+'</div>';
 if(v.phase==='lobby'){
  h+='<div class="card"><h2>שאלות ('+v.questions.length+')</h2>'+v.questions.map((q,i)=>'<div class="row"><span>'+(i+1)+'. '+esc(q)+'</span><button class="s" onclick="act(\\'delQuestion\\',{i:'+i+'})">מחיקה</button></div>').join('')+
   '<textarea id="nq" rows="3" placeholder="שאלה חדשה (אפשר כמה, שורה לכל שאלה)">'+esc(keepText)+'</textarea><button onclick="addQ()">הוספת שאלות</button></div>';
  if(v.questions.length) h+='<button onclick="act(\\'start\\')">▶ התחלת המשחק (שאלה 1)</button>';
 } else if(v.phase==='question'){
  h+='<h2>שאלה '+(v.qi+1)+' מתוך '+v.total+'</h2><div class="q big">'+esc(v.question)+'</div><p class="big gold">'+v.answeredCount+' / '+v.playerCount+' ענו</p><p class="dim">עדיין לא ענו: '+v.waitingNames.map(esc).join(', ')+'</p><button onclick="act(\\'close\\')">⏹ סגירה והצגת תוצאות</button>';
 } else if(v.phase==='results'){
  h+='<h2>תוצאות שאלה '+(v.qi+1)+': '+esc(v.question)+'</h2><div class="card">'+v.results.map((g,gi)=>'<div class="row"><span><b>'+esc(g.label)+'</b> ('+g.count+') +'+g.points+' נק\\'<br><span class="dim">'+g.who.map(esc).join(', ')+(g.variants.length>1?' | נכתב: '+g.variants.map(esc).join(' / '):'')+'</span></span><select onchange="mergeG('+gi+',this.value)"><option value="">מיזוג עם…</option>'+v.results.map((o,oi)=>oi===gi?'':'<option value="'+oi+'">'+esc(o.label)+'</option>').join('')+'</select></div>').join('')+'</div>'+
   '<button class="s" onclick="act(\\'resetMerges\\')">ביטול מיזוגים ידניים</button> <button class="s" onclick="act(\\'fuzzy\\',{on:'+(!v.fuzzy)+'})">מיזוג חכם: '+(v.fuzzy?'פועל':'כבוי')+' (לחץ להחלפה)</button>'+lb()+
   (v.qi+1<v.total?'<button onclick="act(\\'start\\')">▶ שאלה הבאה</button>':'')+'<button onclick="act(\\'final\\')">🏆 סיום והכרזת מנצח</button>';
 } else {h+='<h1 class="big">🏆 הטבלה הסופית 🏆</h1>'+lb()+'<button class="s" onclick="if(confirm(\\'לאפס את המשחק?\\'))act(\\'reset\\')">איפוס משחק (שומר שחקנים ושאלות)</button>';}
 const ta=document.getElementById('nq');if(ta)keepText=ta.value;
 if(ta&&document.activeElement===ta)return;
 app.innerHTML=h;
}
function addQ(){const t=document.getElementById('nq').value;keepText='';H('addQuestions',{text:t});}
function mergeG(gi,oi){if(oi==='')return;H('merge',{a:v.results[gi].variants[0],b:v.results[+oi].variants[0]});}
</script></body></html>`;

if (require.main === module) {
  server.listen(PORT, () => console.log('המשחק רץ. שחקנים: http://localhost:' + PORT + '/   מנחה: http://localhost:' + PORT + '/host   קוד מנחה: ' + HOST_PIN));
}
module.exports = { normKey, S, groupAnswers };
