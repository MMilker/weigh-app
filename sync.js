// Automatic days from MyFitnessPal, with no steps from her (README "Automatic").
// MyFitnessPal -> Apple Health -> her iPhone Shortcut (runs by itself when she closes MyFitnessPal
// and at 11:30 PM) -> one file per day of the month, day-1.json ... day-31.json, in a secret GitHub gist:
//   {"date":"2026-12-28","kcal":1850,"protein":112,"carbs":201,"fat":61,"weight":154.2,"unit":"lb"}
// The app reads the gist (no key needed to read a secret gist by its id) and fills in those days.

const LB = 0.45359237;
const FOOD = ['kcal', 'protein', 'carbs', 'fat'];
const n = (v) => (v === '' || v == null || isNaN(+v) || +v <= 0 ? null : +v);

// The gist's files -> clean days [{date, weightKg, kcal, protein, carbs, fat}].
export function daysFromGist(gist) {
  const out = [];
  for (const [name, f] of Object.entries(gist?.files || {})) {
    if (!/^day-\d{1,2}\.json$/.test(name)) continue;
    let d;
    try { d = JSON.parse(f.content); } catch { continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d?.date || '')) continue;
    const w = n(d.weight);
    const day = { date: d.date, weightKg: w == null ? null : String(d.unit).toLowerCase().startsWith('k') ? w : w * LB };
    for (const k of FOOD) day[k] = n(d[k]);
    out.push(day);
  }
  return out;
}

// Puts synced days into her log. What she typed herself wins; what came from the sync is
// refreshed by newer syncs (entry.auto lists the fields that came from the sync).
export function mergeDays(logs, days) {
  let changed = 0;
  for (const day of days) {
    let e = logs.find((l) => l.date === day.date);
    if (!e) { e = { date: day.date, weightKg: null, kcal: null, protein: null, carbs: null, fat: null, auto: [] }; logs.push(e); }
    e.auto = e.auto || [];
    for (const k of ['weightKg', ...FOOD]) {
      if (day[k] == null) continue;
      const mine = e[k] != null && !e.auto.includes(k);
      if (mine || e[k] === day[k]) continue;
      e[k] = day[k];
      if (!e.auto.includes(k)) e.auto.push(k);
      changed++;
    }
  }
  return changed;
}

export async function fetchGist(id, fetchFn = fetch) {
  const r = await fetchFn(`https://api.github.com/gists/${encodeURIComponent(id)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('GitHub said ' + r.status);
  return r.json();
}
