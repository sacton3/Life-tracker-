import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { SIDES, onSide } from '../lib/prefs.js';
import { DAYS, addDays, dayNum, dow, dueState, monthYear, sunday, timeLabel, today, weekday } from '../lib/dates.js';
import { Av, Ic, Sheet } from '../ui.jsx';
import { PersonFilter, Section, calOf, forWho } from './TaskRow.jsx';
import { shoppingRows } from './Shopping.jsx';

export default function Today(ctx) {
  const { store, side, work, isOwner, who, add, people, setWho } = ctx;
  const [note, setNote] = useState(false);
  const t = today();
  const all = store.tasks.filter((x) => onSide(x, side));
  const open = all.filter((x) => x.status !== 'Done');
  const rows = forWho(open, who);
  const is = (s) => rows.filter((x) => dueState(x) === s);
  const late = is('late'), due = is('today'), soon = is('soon');
  const left = rows.filter((x) => !['late', 'today', 'soon'].includes(dueState(x)));
  const doing = left.filter((x) => x.status === 'In Progress'), blocked = left.filter((x) => x.status === 'Blocked');
  const rest = left.filter((x) => x.status === 'To Do');
  const doneToday = forWho(all, who).filter((x) => x.status === 'Done' && x.done_at && today(new Date(x.done_at)) === t).length;
  const buy = shoppingRows(ctx).filter((r) => !r.got).length;
  const daily = store.settings.daily_note;
  const say = [late.length && <i key="l">{late.length} late</i>, `${due.length} due today`, buy && <a key="b" href="#/shopping">{buy} to buy</a>, doneToday && `${doneToday} done`].filter(Boolean);

  return (
    <>
      <div className="dbk">
        <div className="num" aria-hidden="true">{dayNum(t)}</div>
        <div>
          <h1 className="wd">{who && who !== '-' ? `${who}’s list` : weekday(t)}</h1>
          <div className="mo">{who && who !== '-' ? `${weekday(t)}, ` : ''}{monthYear(t)}</div>
          <div className="say">{store.loading ? 'Loading…' : say.map((x, i) => <React.Fragment key={i}>{i > 0 && ', '}{x}</React.Fragment>)}</div>
        </div>
        {isOwner && <button className="bt p addb no-print" onClick={() => add(who && who !== '-' ? { owner: who } : {})}><Ic n="plus" />Add task</button>}
      </div>
      {(daily || isOwner) && (
        <button type="button" className={'daily' + (daily ? '' : ' none')} disabled={!isOwner} onClick={() => setNote(true)}><Ic n="note" />{daily || 'Add a note for today'}</button>
      )}
      <PersonFilter ctx={ctx} rows={open} />
      {!work && ctx.inHouse && <div className="m-top"><MealsToday ctx={ctx} /></div>}
      <div className="cols">
        <div>
          <Section title="Late" rows={late} ctx={ctx} />
          <Section title="Today" rows={due} ctx={ctx} />
          <Section title="In progress" rows={doing} ctx={ctx} />
          <Section title="Blocked" rows={blocked} ctx={ctx} />
          <Section title="Next 7 days" rows={soon} ctx={ctx} />
          {!store.loading && !(late.length + due.length + doing.length + blocked.length + soon.length) && <p className="empty">Nothing due this week{who ? ' with this filter' : ''}.</p>}
          {rest.length > 0 && <a className="morel" href="#/lists">{rest.length} more {rest.length === 1 ? 'task' : 'tasks'} later on or with no date</a>}
        </div>
        <aside>
          {work || side === 'all' ? <WhoHas ctx={ctx} open={open} /> : null}
          {!work && ctx.inHouse && <div className="m-side"><MealsToday ctx={ctx} /></div>}
          <OnCalendar ctx={ctx} />
          {side === 'home' && ctx.inHouse && <DinnersThisWeek ctx={ctx} />}
        </aside>
      </div>
      {note && <NoteSheet store={store} note={daily || ''} close={() => setNote(false)} />}
    </>
  );
}

function WhoHas({ ctx, open }) {
  const list = ctx.people.map((p) => ({ p, rows: open.filter((t) => t.owner && t.owner.trim().toLowerCase() === p.name.toLowerCase()) })).filter((x) => x.rows.length).sort((a, b) => b.rows.length - a.rows.length);
  if (!list.length) return null;
  return (
    <div className="pan"><h2>Who has what</h2>
      {list.map(({ p, rows }) => {
        const l = rows.filter((t) => dueState(t) === 'late').length;
        return <button type="button" key={p.name} className="pr" aria-pressed={ctx.who === p.name} onClick={() => ctx.setWho(ctx.who === p.name ? '' : p.name)}><Av p={p} /><span>{p.name}{l > 0 && <small className="late">{l} late</small>}</span><b>{rows.length}</b></button>;
      })}
    </div>
  );
}

// Today's calendar: tasks and dinners put on it here, plus what is only in Google.
function OnCalendar({ ctx }) {
  const { store, side, work } = ctx, t = today();
  const cal = (k) => store.calendars.find((c) => c.key === k);
  const mine = store.tasks.filter((x) => x.due_date === t && x.status !== 'Done' && onSide(x, side)).map((x) => ({ x, c: calOf(store, x) })).filter((e) => e.c)
    .map(({ x, c }) => ({ title: x.title, time: x.due_time, c }));
  const google = store.agenda.events.filter((e) => e.date === t && (side === 'all' || (work ? e.key === 'work' : e.key !== 'work'))).map((e) => ({ title: e.title, time: e.time, c: cal(e.key) }));
  const rows = [...mine, ...google].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  if (!rows.length) return null;
  return (
    <div className="pan"><h2>On the calendar</h2>
      {rows.map((e, i) => <div key={i} className="pr b"><small className="w">{e.time ? timeLabel(e.time) : 'All day'}</small><span>{e.title}</span>{e.c && <i className="dot" title={e.c.name} style={{ background: e.c.color }} />}</div>)}
    </div>
  );
}

function MealsToday({ ctx }) {
  const { store, editMeal } = ctx, t = today();
  const line = (meal, label) => {
    const m = store.meals.find((x) => x.date === t && x.meal === meal && x.name);
    const need = m ? store.needs.filter((n) => n.meal_id === m.id && !n.have).map((n) => n.item) : [];
    return (
      <button type="button" className="ml" onClick={() => editMeal(m || { date: t, meal })}>
        <small>{label}</small><b>{m ? m.name : <span className="q">Not planned</span>}</b>
        {need.length > 0 && <small className="s">Still need {need.join(', ').toLowerCase()}</small>}
        {m?.notes && <small className="s nt">{m.notes}</small>}
      </button>
    );
  };
  return <div className="pan"><h2>Today’s meals</h2>{line('breakfast', 'Breakfast')}{line('dinner', 'Dinner')}</div>;
}

function DinnersThisWeek({ ctx }) {
  const { store, editMeal } = ctx, t = today(), end = addDays(sunday(t), 6);
  const days = []; for (let d = addDays(t, 1); d <= end; d = addDays(d, 1)) days.push(d);
  if (!days.length) return null;
  return (
    <div className="pan"><h2>Dinners this week</h2>
      {days.map((d) => {
        const m = store.meals.find((x) => x.date === d && x.meal === 'dinner' && x.name);
        return <button type="button" key={d} className="pr b" onClick={() => editMeal(m || { date: d, meal: 'dinner' })}><small className="w">{DAYS[dow(d)]}</small><span>{m ? m.name : <span className="q">Not planned</span>}</span></button>;
      })}
      <a className="morel" href="#/meals">Plan the week</a>
    </div>
  );
}

function NoteSheet({ store, note, close }) {
  const [text, setText] = useState(note);
  const save = async (v) => { if (await store.act(() => db.saveSetting('daily_note', v), ['settings'])) close(); };
  return (
    <Sheet title="Note for today" close={close} onSubmit={() => save(text.trim())} action={<button className="bt p">Save</button>}>
      <textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Shows here and on the room screen" />
      {note && <button type="button" className="bt" onClick={() => save('')}>Clear the note</button>}
    </Sheet>
  );
}
