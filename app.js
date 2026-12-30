import { targets, tips, trend } from './calc.js';
import { parseMfp } from './mfp.js';
import { fetchGist, daysFromGist, mergeDays } from './sync.js';

// One person for now; the list leaves room for a second later.
const KEY = 'weigh-v1';
const LB = 0.45359237;
let data = load();
const app = document.getElementById('app');

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { people: [] }; } catch { return { people: [] }; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(data)); }
const me = () => data.people[0];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function showW(kg, p) { return p.units === 'kg' ? kg.toFixed(1) + ' kg' : (kg / LB).toFixed(1) + ' lb'; }
function toKg(v, p) { return v == null ? null : p.units === 'kg' ? v : v * LB; }

// Automatic days from MyFitnessPal (sync.js). The code is the secret gist's id.
let syncMsg = '';
async function syncNow(show) {
  const m = location.hash.match(/^#sync=([0-9a-f]+)$/i);
  if (m) { data.syncId = m[1]; save(); history.replaceState(null, '', location.pathname); }
  if (!data.syncId || !me()) return;
  try {
    const changed = mergeDays(me().logs, daysFromGist(await fetchGist(data.syncId)));
    data.lastSync = new Date().toISOString(); save();
    syncMsg = changed ? `Brought in ${changed} new number${changed > 1 ? 's' : ''} from MyFitnessPal.` : show ? 'Up to date.' : '';
    if (changed || show) render();
  } catch (e) {
    syncMsg = 'Could not check MyFitnessPal just now (' + e.message + '). It tries again next time you open the app.';
    if (show) render();
  }
}

function render() {
  if (!me() || location.hash === '#setup') return setup();
  home();
}

function setup() {
  const p = me() || { name: '', units: 'lb', sex: 'female', activity: 'light', goal: 'lose', logs: [] };
  const ft = p.heightCm ? Math.floor(p.heightCm / 2.54 / 12) : '';
  const inch = p.heightCm ? Math.round(p.heightCm / 2.54 - ft * 12) : '';
  const startW = p.startKg ? (p.units === 'kg' ? p.startKg : p.startKg / LB).toFixed(1) : '';
  app.innerHTML = `
  <h1>${me() ? 'Your details' : 'Welcome'}</h1>
  <form class="card" id="f">
    <label>Units</label>
    <select name="units"><option value="lb">Pounds, feet and inches</option><option value="kg">Kilos and centimetres</option></select>
    <label>Sex (for the calorie formula)</label>
    <select name="sex"><option value="female">Female</option><option value="male">Male</option></select>
    <label>Age</label><input name="age" inputmode="numeric" value="${p.age ?? ''}" required>
    <div id="hImp"><label>Height</label><div class="row">
      <input name="ft" inputmode="numeric" placeholder="feet" value="${ft}"><input name="in" inputmode="numeric" placeholder="inches" value="${inch}"></div></div>
    <div id="hMet"><label>Height (cm)</label><input name="cm" inputmode="decimal" value="${p.heightCm ? Math.round(p.heightCm) : ''}"></div>
    <label>Weight now</label><input name="w" inputmode="decimal" value="${startW}" required>
    <label>How active is a normal week?</label>
    <select name="activity">
      <option value="low">Mostly sitting, little exercise</option>
      <option value="light">Light: exercise 1–3 days a week</option>
      <option value="moderate">Moderate: exercise 3–5 days a week</option>
      <option value="high">Very active: hard exercise 6–7 days a week</option>
    </select>
    <label>Goal</label>
    <select name="goal"><option value="lose">Lose weight</option><option value="keep">Keep my weight</option><option value="gain">Gain weight</option></select>
    <button>${me() ? 'Save' : 'Start'}</button>
    ${me() ? '<button type="button" class="plain" id="back">Back</button>' : ''}
  </form>`;
  const f = document.getElementById('f');
  for (const k of ['units', 'sex', 'activity', 'goal']) f[k].value = p[k];
  const units = () => { const imp = f.units.value === 'lb'; f.querySelector('#hImp').hidden = !imp; f.querySelector('#hMet').hidden = imp; };
  f.units.onchange = units; units();
  if (me()) document.getElementById('back').onclick = () => { location.hash = ''; };
  f.onsubmit = (e) => {
    e.preventDefault();
    const n = { ...p, units: f.units.value, sex: f.sex.value, activity: f.activity.value, goal: f.goal.value, age: num(f.age.value) };
    n.heightCm = n.units === 'lb' ? ((num(f.ft.value) || 0) * 12 + (num(f.in.value) || 0)) * 2.54 : num(f.cm.value);
    n.startKg = toKg(num(f.w.value), n);
    if (!n.age || !n.heightCm || !n.startKg) return alert('Please fill in age, height and weight.');
    if (!me()) n.logs = [{ date: today(), weightKg: n.startKg }];
    data.people[0] = n; save();
    location.hash = ''; render();
  };
}

function home() {
  const p = me();
  const d = today();
  const tg = targets(p, p.logs, d);
  const tp = tips(p, p.logs, d, tg);
  const todays = p.logs.find((l) => l.date === d) || {};
  const w = (kg) => (kg == null ? '' : (p.units === 'kg' ? kg : kg / LB).toFixed(1));
  app.innerHTML = `
  <h1>Today</h1>
  <div class="card">
    <h2>Your targets</h2>
    <div class="big">
      <div><div class="num">${tg.kcal}</div><div class="sub">calories a day</div></div>
      <div><div class="num">${tg.protein} g</div><div class="sub">protein a day</div></div>
    </div>
    <p class="sub">Maintenance: about ${tg.maintenance} calories (${tg.fromRealData ? 'from your real results' : 'from the formula for now'}).
    Trend weight: ${showW(tg.trendKg, p)}.</p>
  </div>
  <form class="card" id="log">
    <h2>Log a day</h2>
    <label>Date</label><input type="date" name="date" value="${d}" max="${d}">
    <label>Weight (${p.units})</label><input name="w" inputmode="decimal" value="${w(todays.weightKg)}">
    <label>From MyFitnessPal (the day's totals)</label>
    <textarea name="paste" rows="2" placeholder="Or paste a MyFitnessPal screenshot's text here"></textarea>
    <div class="sub" id="pasted">In Photos, open the screenshot, press and hold on its numbers, tap Select All, then Copy.</div>
    <div class="row">
      <input name="kcal" inputmode="numeric" placeholder="Calories" value="${todays.kcal ?? ''}">
      <input name="protein" inputmode="numeric" placeholder="Protein g" value="${todays.protein ?? ''}">
    </div>
    <div class="row" style="margin-top:8px">
      <input name="carbs" inputmode="numeric" placeholder="Carbs g" value="${todays.carbs ?? ''}">
      <input name="fat" inputmode="numeric" placeholder="Fat g" value="${todays.fat ?? ''}">
    </div>
    <button>Save day</button>
    <div class="msg" id="msg"></div>
  </form>
  <div class="card"><h2>Tips</h2><ul>${tp.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  <div class="card"><h2>Weight trend</h2>${chart(p)}<p class="sub" id="pt">Dots: each day's weight. Line: the smoothed trend. Tap the chart to see a day.</p></div>
  <div class="card"><h2>Last 14 days</h2>${table(p)}</div>
  <div class="card">
    <h2>Automatic from MyFitnessPal</h2>
    ${data.syncId
      ? `<p class="sub">On. Last checked ${data.lastSync ? new Date(data.lastSync).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'not yet'}.</p>
         <button class="plain" id="syncnow">Check now</button>`
      : `<p class="sub">Not set up yet. Paste the setup code here once:</p>
         <div class="row"><input id="code" placeholder="Setup code" autocapitalize="off" autocorrect="off"><button id="savecode" style="margin-top:0;flex:0 0 30%">Save</button></div>`}
    <div class="msg" id="syncmsg">${esc(syncMsg)}</div>
    <button class="plain" id="edit">Change my details or goal</button>
    <button class="plain" id="exp">Save a backup file</button>
    <button class="plain" id="imp">Load a backup file</button>
    <input type="file" id="file" accept=".json,application/json" hidden>
  </div>`;
  const f = document.getElementById('log');
  f.paste.oninput = () => {
    const got = parseMfp(f.paste.value);
    const names = { kcal: 'calories', protein: 'protein', carbs: 'carbs', fat: 'fat' };
    const found = Object.keys(names).filter((k) => got[k] != null);
    for (const k of found) f[k].value = Math.round(got[k]);
    document.getElementById('pasted').textContent = found.length
      ? `Filled in ${found.map((k) => names[k]).join(', ')}. Check the numbers, then Save day.`
      : 'No calories, protein, carbs or fat found in that text. Type them in below.';
  };
  f.date.onchange = () => {
    const l = p.logs.find((x) => x.date === f.date.value) || {};
    f.w.value = w(l.weightKg); for (const k of ['kcal', 'protein', 'carbs', 'fat']) f[k].value = l[k] ?? '';
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const entry = { date: f.date.value, weightKg: toKg(num(f.w.value), p), kcal: num(f.kcal.value),
      protein: num(f.protein.value), carbs: num(f.carbs.value), fat: num(f.fat.value) };
    p.logs = p.logs.filter((l) => l.date !== entry.date);
    if (Object.values(entry).some((v, i) => i > 0 && v != null)) p.logs.push(entry);
    save(); render();
    document.getElementById('msg').textContent = 'Saved ✓';
  };
  document.getElementById('edit').onclick = () => { location.hash = '#setup'; };
  const sn = document.getElementById('syncnow');
  if (sn) sn.onclick = () => syncNow(true);
  const sc = document.getElementById('savecode');
  if (sc) sc.onclick = () => {
    const v = document.getElementById('code').value.trim().replace(/^.*\//, '');
    if (!/^[0-9a-f]{20,}$/i.test(v)) { syncMsg = 'That is not a setup code.'; return render(); }
    data.syncId = v; save(); syncNow(true);
  };
  document.getElementById('exp').onclick = backup;
  const file = document.getElementById('file');
  document.getElementById('imp').onclick = () => file.click();
  file.onchange = async () => {
    try {
      const d2 = JSON.parse(await file.files[0].text());
      if (!d2.people?.[0]?.logs) throw new Error();
      if (!confirm('Replace everything in the app with this backup?')) return;
      data = d2; save(); render();
    } catch { alert('That file is not a Weigh backup.'); }
  };
  hookChart(p);
}

async function backup() {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const name = `weigh-backup-${today()}.json`;
  const fileObj = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [fileObj] })) return navigator.share({ files: [fileObj] }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
}

// Weight chart: last 60 days, one series (dots = daily weight, line = trend).
const W = 340, H = 180, PAD = { l: 40, r: 8, t: 10, b: 22 };
let pts = [];
function chart(p) {
  const from = Date.parse(today()) - 60 * 86400000;
  const raw = p.logs.filter((l) => l.weightKg != null && Date.parse(l.date) >= from).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tr = trend(p.logs).filter((x) => Date.parse(x.date) >= from);
  if (raw.length < 2) { pts = []; return '<p class="sub">The chart appears after 2 days with a weight.</p>'; }
  const cv = (kg) => (p.units === 'kg' ? kg : kg / LB);
  const ys = [...raw.map((l) => cv(l.weightKg)), ...tr.map((x) => cv(x.kg))];
  let lo = Math.floor(Math.min(...ys)) - 1, hi = Math.ceil(Math.max(...ys)) + 1;
  const t0 = Date.parse(raw[0].date), t1 = Math.max(Date.parse(raw[raw.length - 1].date), t0 + 86400000);
  const x = (date) => PAD.l + ((Date.parse(date) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const trMap = Object.fromEntries(tr.map((q) => [q.date, cv(q.kg)]));
  pts = raw.map((l) => ({ date: l.date, x: x(l.date), w: cv(l.weightKg), t: trMap[l.date], u: p.units }));
  const grid = [lo, (lo + hi) / 2, hi].map((v) =>
    `<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${PAD.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--soft)">${v.toFixed(0)}</text>`).join('');
  const line = tr.map((q, i) => `${i ? 'L' : 'M'}${x(q.date).toFixed(1)},${y(cv(q.kg)).toFixed(1)}`).join('');
  const dots = raw.map((l) => `<circle cx="${x(l.date).toFixed(1)}" cy="${y(cv(l.weightKg)).toFixed(1)}" r="3" fill="var(--accent)" opacity="0.35"/>`).join('');
  const lab = (date, anchor, xx) => `<text x="${xx}" y="${H - 6}" font-size="11" fill="var(--soft)" text-anchor="${anchor}">${date.slice(5).replace('-', '/')}</text>`;
  return `<svg id="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend chart">${grid}${dots}
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    ${lab(raw[0].date, 'start', PAD.l)}${lab(raw[raw.length - 1].date, 'end', W - PAD.r)}
    <line id="cross" y1="${PAD.t}" y2="${H - PAD.b}" stroke="var(--soft)" hidden/></svg>`;
}
function hookChart() {
  const svg = document.getElementById('ch');
  if (!svg) return;
  const show = (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const q = pts.reduce((a, b) => (Math.abs(b.x - sx) < Math.abs(a.x - sx) ? b : a));
    const c = svg.querySelector('#cross');
    c.setAttribute('x1', q.x); c.setAttribute('x2', q.x); c.removeAttribute('hidden');
    document.getElementById('pt').textContent = `${q.date}: weighed ${q.w.toFixed(1)} ${q.u}, trend ${q.t.toFixed(1)} ${q.u}`;
  };
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointermove', (e) => e.buttons && show(e));
}

function table(p) {
  const rows = [...p.logs].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14);
  if (!rows.length) return '<p class="sub">Nothing logged yet.</p>';
  const c = (v) => (v == null ? '–' : Math.round(v));
  return `<table><tr><th>Day</th><th>${p.units}</th><th>Cal</th><th>P</th><th>C</th><th>F</th></tr>${rows.map((l) =>
    `<tr><td>${l.date.slice(5).replace('-', '/')}</td><td>${l.weightKg == null ? '–' : (p.units === 'kg' ? l.weightKg : l.weightKg / LB).toFixed(1)}</td><td>${c(l.kcal)}</td><td>${c(l.protein)}</td><td>${c(l.carbs)}</td><td>${c(l.fat)}</td></tr>`).join('')}</table>`;
}

window.addEventListener('hashchange', () => (location.hash.startsWith('#sync=') ? syncNow(true) : render()));
render();
syncNow();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncNow());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
