// Reads the day's totals from text copied out of a MyFitnessPal screenshot (iPhone Live Text:
// press and hold on the screenshot's text, Select All, Copy). Works with the Nutrients list
// ("Protein 110 120 10": the first number after a name is the day's total) and the diary's
// Totals row (names in one row, numbers in the next: matched in order).
// Returns { kcal, protein, carbs, fat } with null for anything not found.

const WANT = { calories: 'kcal', kcal: 'kcal', energy: 'kcal', protein: 'protein',
  carbohydrates: 'carbs', carbohydrate: 'carbs', carbs: 'carbs', carb: 'carbs', fat: 'fat', fats: 'fat' };
// Other nutrient names: they take their own number so it never lands on a wanted one.
const OTHER = /^(saturated|polyunsaturated|monounsaturated|trans|unsaturated|sodium|sugars?|fib(er|re)|cholesterol|potassium|calcium|iron|vitamin)$/;
const MODIFIER = /^(saturated|polyunsaturated|monounsaturated|trans|unsaturated)$/; // "Saturated Fat" is one name
// "Calories Remaining / Goal / Left" headers say nothing about what was eaten.
const SKIPWORD = /^(remaining|goal|goals|left|exercise|net)$/;

export function parseMfp(text) {
  const out = { kcal: null, protein: null, carbs: null, fat: null };
  const tokens = String(text).toLowerCase().match(/[a-z]+|\d[\d,]*(?:\.\d+)?\s*(?:%|:\d+)?/g) || [];
  const queue = [];
  let prevMod = false;
  for (const tk of tokens) {
    if (/^\d/.test(tk)) {
      if (/[%:]/.test(tk)) continue; // percentages, clock times
      const n = parseFloat(tk.replace(/,/g, ''));
      const label = queue.shift();
      if (label && label !== 'other' && out[label] == null) out[label] = n;
      continue;
    }
    if (SKIPWORD.test(tk)) continue;
    if (OTHER.test(tk)) { queue.push('other'); prevMod = MODIFIER.test(tk); continue; }
    const want = WANT[tk];
    if (want && !(want === 'fat' && prevMod)) queue.push(want);
    prevMod = false;
  }
  return out;
}
