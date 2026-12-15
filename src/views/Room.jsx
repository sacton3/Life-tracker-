import React, { useEffect, useState } from 'react';
import { today, shortDate, timeLabel } from '../lib/dates.js';

// Wall display. Read-only, big type, updates live. A view-only account sees
// home items only; the owner's account sees whatever the room setting allows.
export default function Room({ store }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);

  // Keep the screen awake where the browser allows it.
  useEffect(() => {
    let lock;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => lock?.release?.();
  }, []);

  const spaces = store.settings.room?.spaces || ['home'];
  const t = today(now);
  const tasks = store.tasks
    .filter((x) => spaces.includes(x.space) && x.status !== 'Done')
    .filter((x) => x.show_on_screen || (x.due_date && x.due_date <= t))
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.due_time || '').localeCompare(b.due_time || ''));
  const shopping = store.shopping.filter((s) => spaces.includes(s.space) && !s.bought);
  const projects = store.projects.filter((p) => p.show_on_screen && spaces.includes(p.space));

  return (
    <div className="room">
      <a className="room-exit no-print" href="#/today" aria-label="Leave the room screen">✕</a>
      <div className="row">
        <div className="grow">
          <div className="clock">{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}</div>
          <div className="date">{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/New_York' })}</div>
        </div>
        {store.settings.daily_note && <div className="block soon" style={{ maxWidth: '45vw', fontSize: '3vh', fontWeight: 700 }}>{store.settings.daily_note}</div>}
      </div>
      <div className="cols">
        <div className="block home">
          <h2>Today</h2>
          {tasks.length === 0 && <div className="item">All clear</div>}
          {tasks.slice(0, 12).map((x) => (
            <div key={x.account_id + x.id} className="item">
              <b>{x.title}</b>
              <span>{x.due_date && x.due_date < t ? 'Late' : x.due_time ? timeLabel(x.due_time) : x.due_date ? shortDate(x.due_date) : ''}</span>
            </div>
          ))}
        </div>
        <div className="stack" style={{ alignContent: 'start' }}>
          <div className="block">
            <h2>Shopping <span className="chip">{shopping.length}</span></h2>
            {shopping.length === 0 && <div className="item">Nothing to buy</div>}
            {shopping.slice(0, 10).map((s) => <div key={s.id} className="item"><span>{s.item}</span><span>{s.store || ''}</span></div>)}
          </div>
          {projects.map((p) => (
            <div key={p.id} className="block work">
              <h2>{p.name}</h2>
              <div className="progress"><div style={{ width: `${p.total ? (100 * p.done) / p.total : 0}%` }} /></div>
              <div style={{ marginTop: '1vh' }}>{p.done}/{p.total} done</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
