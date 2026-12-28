import { addDays, dow, today, DAYS } from './dates.js';

// The next date after `base`. Same rules as private.next_repeat in the database.
export function nextRepeat(base, every, unit, days = [], now = today()) {
  let d = base, n = 0;
  do {
    if (unit === 'week' && days.length) {
      const w = dow(d), sun = addDays(d, -w), later = days.filter((x) => x > w);
      d = later.length ? addDays(sun, Math.min(...later)) : addDays(sun, 7 * every + Math.min(...days));
    } else {
      n += 1;
      if (unit === 'day') d = addDays(base, n * every);
      else if (unit === 'week') d = addDays(base, 7 * n * every);
      else {
        const [y, m, day] = base.split('-').map(Number);
        const months = m - 1 + n * every * (unit === 'year' ? 12 : 1);
        const yy = y + Math.floor(months / 12), mm = months % 12;
        const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
        d = `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
      }
    }
  } while (d < now);
  return d;
}

const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// "Every Monday", "Every 3 months", "Every 2 weeks, Mon and Thu"
export function repeatLabel(r) {
  if (!r) return '';
  const days = [...(r.days || [])].sort();
  if (r.unit === 'week' && days.length && r.every === 1) {
    if (days.length === 7) return 'Every day';
    if (days.join() === '1,2,3,4,5') return 'Every weekday';
    if (days.length === 1) return 'Every ' + LONG[days[0]];
    return 'Every ' + days.map((d) => DAYS[d]).join(', ');
  }
  const base = r.every === 1 ? `Every ${r.unit}` : `Every ${r.every} ${r.unit}s`;
  return r.unit === 'week' && days.length ? `${base}, ${days.map((d) => DAYS[d]).join(', ')}` : base;
}
