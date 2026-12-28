const TZ = 'America/New_York';
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const utc = (iso) => new Date(iso + 'T12:00:00Z');
const fmt = (d, o) => d.toLocaleDateString('en-US', { timeZone: 'UTC', ...o });

// Today as YYYY-MM-DD in the home time zone.
export function today(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function addDays(iso, n) {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const dow = (iso) => utc(iso).getUTCDay();
export const sunday = (iso) => addDays(iso, -dow(iso));
export const dayNum = (iso) => Number(iso.slice(8));
export const weekday = (iso) => fmt(utc(iso), { weekday: 'long' });
export const monthYear = (iso) => fmt(utc(iso), { month: 'long', year: 'numeric' });
export const monthDay = (iso) => fmt(utc(iso), { month: 'long', day: 'numeric' });
export const longDate = (iso) => fmt(utc(iso), { weekday: 'long', month: 'short', day: 'numeric' });
export const dayDate = (iso) => fmt(utc(iso), { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '');

export function shortDate(iso) {
  if (!iso) return '';
  const t = today();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso === addDays(t, -1)) return 'Yesterday';
  return dayDate(iso);
}
export function longToday() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ });
}
export function timeLabel(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''} ${h >= 12 ? 'PM' : 'AM'}`;
}
export function stamp(ts) {
  return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

// late, today, soon (next 7 days), later or none
export function dueState(task) {
  if (!task.due_date || task.status === 'Done' || task.status === 'Archived') return 'none';
  const t = today();
  if (task.due_date < t) return 'late';
  if (task.due_date === t) return 'today';
  return task.due_date <= addDays(t, 7) ? 'soon' : 'later';
}
