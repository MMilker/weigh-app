// Weigh's numbers. All weights in kg, heights in cm, energy in kcal.
// Sources: Mifflin-St Jeor (1990) for resting energy; standard activity factors;
// ~7700 kcal per kg of body weight change; ISSN position stand: 1.4-2.0 g protein per kg
// (1.6 here, 2.0 while losing to keep muscle); trend weight smoothed like The Hacker's Diet (10%).

export const ACTIVITY = { low: 1.2, light: 1.375, moderate: 1.55, high: 1.725 };
export const KCAL_PER_KG = 7700;
const DAY = 86400000;

export function bmr({ sex, age, heightCm, weightKg }) {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

export function formulaMaintenance(profile, weightKg) {
  return bmr({ ...profile, weightKg }) * ACTIVITY[profile.activity];
}

const t = (date) => Date.parse(date + 'T12:00:00Z');

// Smoothed weight for each day that has a weight: [{date, kg}] sorted by date.
export function trend(logs) {
  const out = [];
  let tr = null;
  for (const l of sorted(logs)) {
    if (l.weightKg == null) continue;
    tr = tr == null ? l.weightKg : tr + 0.1 * (l.weightKg - tr);
    out.push({ date: l.date, kg: tr });
  }
  return out;
}

function sorted(logs) {
  return [...logs].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// Maintenance from her real data: average eaten minus the energy that went into (or came out of)
// her weight, over the last 28 days. Needs 14+ days between first and last weight and 10+ food days.
export function adaptiveMaintenance(logs, today) {
  const from = t(today) - 28 * DAY;
  const recent = sorted(logs).filter((l) => t(l.date) > from && t(l.date) <= t(today));
  const tr = trend(logs).filter((p) => t(p.date) > from && t(p.date) <= t(today));
  const food = recent.filter((l) => l.kcal != null);
  if (tr.length < 2 || food.length < 10) return null;
  const days = (t(tr[tr.length - 1].date) - t(tr[0].date)) / DAY;
  if (days < 14) return null;
  const avgKcal = food.reduce((s, l) => s + l.kcal, 0) / food.length;
  const kgPerDay = (tr[tr.length - 1].kg - tr[0].kg) / days;
  return avgKcal - kgPerDay * KCAL_PER_KG;
}

// Weekly trend change in kg over the last 14 days (null without enough data).
export function weeklyRate(logs, today) {
  const tr = trend(logs).filter((p) => t(p.date) > t(today) - 14 * DAY && t(p.date) <= t(today));
  if (tr.length < 2) return null;
  const days = (t(tr[tr.length - 1].date) - t(tr[0].date)) / DAY;
  if (days < 7) return null;
  return ((tr[tr.length - 1].kg - tr[0].kg) / days) * 7;
}

const round = (n, step) => Math.round(n / step) * step;

export function targets(profile, logs, today) {
  const tr = trend(logs);
  const kg = tr.length ? tr[tr.length - 1].kg : profile.startKg;
  const adaptive = adaptiveMaintenance(logs, today);
  const maintenance = adaptive ?? formulaMaintenance(profile, kg);
  let kcal = maintenance;
  if (profile.goal === 'lose') kcal = maintenance - Math.min(500, maintenance * 0.2);
  if (profile.goal === 'gain') kcal = maintenance + Math.min(300, maintenance * 0.1);
  const floor = profile.sex === 'male' ? 1500 : 1200;
  kcal = Math.max(kcal, floor);
  const protein = kg * (profile.goal === 'lose' ? 2.0 : 1.6);
  return {
    maintenance: round(maintenance, 10),
    fromRealData: adaptive != null,
    kcal: round(kcal, 10),
    protein: Math.round(protein),
    trendKg: kg,
  };
}

// Plain tips, from her last 7 days of food and her weight trend.
export function tips(profile, logs, today, tg = targets(profile, logs, today)) {
  const out = [];
  const week = logs.filter((l) => l.kcal != null && t(l.date) > t(today) - 7 * DAY && t(l.date) <= t(today));
  if (week.length >= 3) {
    const avg = week.reduce((s, l) => s + l.kcal, 0) / week.length;
    const diff = round(avg - tg.kcal, 50);
    if (diff >= 100) out.push(`Eat about ${diff} calories less a day to stay on track.`);
    else if (diff <= -100) out.push(`You can eat about ${-diff} calories more a day and stay on track.`);
    else out.push('Your calories this week are right on target.');
    const prot = week.filter((l) => l.protein != null);
    if (prot.length) {
      const avgP = prot.reduce((s, l) => s + l.protein, 0) / prot.length;
      if (avgP < tg.protein - 15) out.push(`Aim for about ${Math.round(tg.protein - avgP)} g more protein a day.`);
    }
  } else {
    out.push('Log at least 3 days of food to get tips.');
  }
  const rate = weeklyRate(logs, today);
  if (rate != null && profile.goal === 'lose' && -rate > tg.trendKg * 0.01) {
    out.push('You are losing more than 1% of your weight a week. Eat a bit more so you keep your muscle.');
  }
  if (!tg.fromRealData) out.push('Targets use a formula for now. After 2–3 weeks of logging they adjust to your real results.');
  return out;
}
