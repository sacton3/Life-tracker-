// The rules of the two-way sync, kept apart from Google and the database so they can be tested.
//  - Something goes on a calendar only when it has a calendar entry (someone pressed the button, or it's a dinner).
//  - Moved or renamed in Google: the task or meal follows, unless it was also changed here. Then the app wins.
//  - Deleted in Google: the task stays, and is no longer on a calendar.
const nextDay = (iso) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
export const TZ = 'America/New_York';
export const eventId = (entry) => 'lt' + String(entry.id).padStart(8, '0');

// What an entry looks like right now, or null if it shouldn't be on a calendar.
export function current(e) {
  if (e.removed) return null;
  if (e.meal) return e.meal.name ? { t: e.meal.name, d: e.meal.date, h: '', x: e.meal.notes || '', k: false } : null;
  const t = e.task;
  if (!t || t.status === 'Archived' || !t.due_date) return null;
  return { t: t.title, d: t.due_date, h: (t.due_time || '').slice(0, 5), x: '', k: t.status === 'Done' };
}
const hash = (c, cal) => JSON.stringify([c.t, c.d, c.h, c.x, c.k, cal]);
const plus = (d, h, min) => { const x = new Date(`${d}T${h}:00Z`); x.setUTCMinutes(x.getUTCMinutes() + min); return x.toISOString().slice(0, 19); };

export function toEvent(c, entry, minutes = 60) {
  return {
    summary: (c.k ? '✓ ' : '') + c.t,
    description: [c.x, 'From Life Tracker'].filter(Boolean).join('\n\n'),
    start: c.h ? { dateTime: `${c.d}T${c.h}:00`, timeZone: TZ, date: null } : { date: c.d, dateTime: null },
    end: c.h ? { dateTime: plus(c.d, c.h, minutes), timeZone: TZ, date: null } : { date: nextDay(c.d), dateTime: null },
    extendedProperties: { private: { lt: String(entry.id) } },
    status: 'confirmed',
  };
}
export function fromEvent(ev) {
  const s = ev.start || {};
  let d = s.date || '', h = '';
  if (s.dateTime) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(s.dateTime)).map((x) => [x.type, x.value]));
    d = `${p.year}-${p.month}-${p.day}`; h = `${p.hour}:${p.minute}`;
  }
  return { t: (ev.summary || '').replace(/^✓\s*/, '').trim(), d, h };
}
const minutesOf = (ev) => (ev?.start?.dateTime && ev?.end?.dateTime ? Math.max(5, Math.round((new Date(ev.end.dateTime) - new Date(ev.start.dateTime)) / 6e4)) : 60);

export async function sync({ calendars, entries, google, repo }) {
  const linked = calendars.filter((c) => c.google_id);
  const errors = [];
  let changed = false;
  if (!linked.length) return { state: 'off', changed, errors };
  const byId = new Map(entries.map((e) => [String(e.id), e]));

  // ---- what changed in Google since last time
  const pulled = [];
  for (const c of linked.filter((x) => x.access === 'write')) {
    try {
      let r = await google.changes(c.google_id, c.sync_token);
      if (r.expired) r = await google.changes(c.google_id, null);
      pulled.push({ c, items: r.items });
      await repo.saveState(c.key, r.token, null);
    } catch (e) { errors.push(`${c.name || c.key}: ${e.message}`); await repo.saveState(c.key, c.sync_token || null, e.message); }
  }
  const mine = (ev) => { const e = byId.get(String(ev.extendedProperties?.private?.lt || '')) || entries.find((x) => x.google_event_id === ev.id); return e && e.google_event_id === ev.id ? e : null; };
  for (const { c, items } of pulled) {
    for (const ev of items.filter((x) => x.status !== 'cancelled')) {
      const e = mine(ev); if (!e || e.removed) continue;
      if (e.google_calendar_id !== c.google_id) { // dragged to another calendar in Google
        Object.assign(e, { google_calendar_id: c.google_id, calendar_key: c.key });
        await repo.saveEntry(e.id, { google_calendar_id: c.google_id, calendar_key: c.key }); changed = true;
      }
      const was = e.pushed_hash ? JSON.parse(e.pushed_hash) : null, now = current(e), g = fromEvent(ev);
      if (!was || !now || !g.t || !g.d) continue;
      const untouchedHere = now.t === was[0] && now.d === was[1] && now.h === was[2];
      const movedThere = g.t !== was[0] || g.d !== was[1] || (!e.meal && g.h !== was[2]);
      if (!movedThere || !untouchedHere) continue;
      if (e.meal) {
        if (g.d !== e.meal.date && await repo.mealAt(g.d, e.meal.meal, e.meal.id)) { e.pushed_hash = '["","","","",false,""]'; continue; } // that day is taken: put it back
        await repo.updateMeal(e.meal.id, { name: g.t, date: g.d }); Object.assign(e.meal, { name: g.t, date: g.d });
      } else {
        const f = { title: g.t, due_date: g.d, due_time: g.h || null };
        await repo.updateTask(e.account_id, e.task_id, f); Object.assign(e.task, f);
      }
      e.pushed_hash = hash(current(e), e.google_calendar_id);
      await repo.saveEntry(e.id, { pushed_hash: e.pushed_hash }); changed = true;
    }
  }
  for (const { c, items } of pulled) {
    for (const ev of items.filter((x) => x.status === 'cancelled')) {
      const e = entries.find((x) => x.google_event_id === ev.id);
      if (!e || e.gone || e.google_calendar_id !== c.google_id) continue;
      e.gone = true; await repo.dropEntry(e.id); changed = true;
    }
  }

  // ---- what changed here
  const ids = Object.fromEntries(linked.map((c) => [c.key, c.google_id]));
  const quiet = async (p) => { try { await p; } catch (e) { if (![404, 410].includes(e.status)) throw e; } };
  for (const e of entries.filter((x) => !x.gone)) {
    try {
      const now = current(e), cal = ids[e.calendar_key];
      if (!now) {
        if (e.google_event_id) await quiet(google.remove(e.google_calendar_id, e.google_event_id));
        await repo.dropEntry(e.id); changed = true; continue;
      }
      if (!cal) continue;
      const h = hash(now, cal);
      if (e.google_event_id && e.google_calendar_id === cal && e.pushed_hash === h) continue;
      let id = e.google_event_id;
      if (id && e.google_calendar_id !== cal) { await quiet(google.remove(e.google_calendar_id, id)); id = null; }
      if (id) {
        try { const old = await google.get(cal, id); await google.patch(cal, id, toEvent(now, e, minutesOf(old))); }
        catch (x) { if (![404, 410].includes(x.status)) throw x; id = null; }
      }
      if (!id) {
        id = eventId(e);
        try { await google.insert(cal, { id, ...toEvent(now, e) }); }
        catch (x) { if (x.status !== 409) throw x; await google.patch(cal, id, toEvent(now, e)); } // already there, from a sync running at the same moment
      }
      Object.assign(e, { google_event_id: id, google_calendar_id: cal, pushed_hash: h });
      await repo.saveEntry(e.id, { google_event_id: id, google_calendar_id: cal, pushed_hash: h, synced_at: new Date().toISOString() });
    } catch (x) { errors.push(x.message); }
  }
  return { state: 'on', changed, errors };
}

// The coming days, for the "On the calendar" panel. Leaves out what the app itself put there.
export async function agenda({ calendars, google, from, to }) {
  const out = [];
  for (const c of calendars.filter((x) => x.google_id)) {
    try {
      for (const ev of await google.list(c.google_id, from, to)) {
        if (ev.status === 'cancelled' || ev.extendedProperties?.private?.lt) continue;
        const e = fromEvent(ev); out.push({ key: c.key, title: e.t || 'Busy', date: e.d, time: e.h || null });
      }
    } catch { /* one calendar that can't be read doesn't hide the rest */ }
  }
  return out.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}
