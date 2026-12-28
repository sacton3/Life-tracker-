import React, { useEffect, useState } from 'react';
import { onSide } from '../lib/prefs.js';
import { shortDate, timeLabel, today } from '../lib/dates.js';
import { Ic } from '../ui.jsx';
import { shoppingRows } from './Shopping.jsx';

const NY = { timeZone: 'America/New_York' };
// Wall display: read-only, big type, updates by itself.
export default function Room(ctx) {
  const { store } = ctx;
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);
  // Keep the screen awake where the browser allows it.
  useEffect(() => { let lock; navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); return () => lock?.release?.(); }, []);
  const spaces = store.settings.room?.spaces || ['home'], t = today(now);
  const side = spaces.length > 1 ? 'all' : spaces[0] === 'work' ? 'work' : 'home';
  const tasks = store.tasks.filter((x) => onSide(x, side) && x.status !== 'Done' && (x.show_on_screen || (x.due_date && x.due_date <= t)))
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.due_time || '').localeCompare(b.due_time || ''));
  const shop = shoppingRows({ ...ctx, side }).filter((r) => !r.got);
  const projects = store.projects.filter((p) => p.show_on_screen && spaces.includes(p.space));
  const meal = (k) => ctx.inHouse && side !== 'work' && store.meals.find((m) => m.date === t && m.meal === k && m.name);
  const dinner = meal('dinner'), breakfast = now.getHours() < 11 && meal('breakfast');
  return (
    <div className="room">
      <a className="rx" href="#/today" aria-label="Leave the room screen"><Ic n="x" /></a>
      <div className="rh">
        <div className="num">{now.toLocaleDateString('en-US', { day: 'numeric', ...NY })}</div>
        <div><div className="rd">{now.toLocaleDateString('en-US', { weekday: 'long', ...NY })}</div><div className="rm">{now.toLocaleDateString('en-US', { month: 'long', year: 'numeric', ...NY })}</div></div>
        <div className="rc">{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...NY })}</div>
      </div>
      {store.settings.daily_note && <p className="rn">{store.settings.daily_note}</p>}
      <div className="rg">
        <section><h2>Today</h2>{!tasks.length && <p className="q">All clear</p>}
          {tasks.slice(0, 12).map((x) => <div key={x.account_id + x.id} className="ri"><span>{x.title}</span><span className={x.due_date && x.due_date < t ? 'late' : ''}>{x.due_date && x.due_date < t ? 'Late' : x.due_time ? timeLabel(x.due_time) : x.due_date ? shortDate(x.due_date) : ''}</span></div>)}</section>
        <div>
          {[[breakfast, 'Breakfast'], [dinner, 'Dinner']].map(([m, l]) => m && <section key={l}><h2>{l}</h2><div className="ri big">{m.name}</div>{m.notes && <p className="rno">{m.notes}</p>}</section>)}
          <section><h2>Shopping <em>{shop.length}</em></h2>{!shop.length && <p className="q">Nothing to buy</p>}{shop.slice(0, 9).map((r) => <div key={r.k} className="ri"><span>{r.item}</span><span>{r.s?.store || (r.n ? r.from : '')}</span></div>)}</section>
          {projects.map((p) => <section key={p.id}><h2>{p.name}</h2><span className="bar"><i style={{ width: `${p.total ? (100 * p.done) / p.total : 0}%` }} /></span><p className="q">{p.done} of {p.total} done</p></section>)}
        </div>
      </div>
    </div>
  );
}
