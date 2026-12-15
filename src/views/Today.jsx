import Logo from './Logo.jsx';
import React, { useState } from 'react';
import { saveSetting } from '../lib/store.js';
import { TaskRow, bySpace } from './TaskRow.jsx';
import { SpaceSwitch } from '../App.jsx';
import { longToday, today, addDays } from '../lib/dates.js';

export default function Today(ctx) {
  const { store, prefs, setPrefs, isOwner } = ctx;
  const [noteOpen, setNoteOpen] = useState(false);
  const t = today();
  const open = bySpace(store.tasks, prefs.space).filter((x) => x.status !== 'Done');
  const late = open.filter((x) => x.due_date && x.due_date < t);
  const due = open.filter((x) => x.due_date === t);
  const soon = open.filter((x) => x.due_date > t && x.due_date <= addDays(t, 7));
  const doing = open.filter((x) => x.status === 'In Progress' && !late.includes(x) && !due.includes(x) && !soon.includes(x));
  const doneToday = bySpace(store.tasks, prefs.space).filter((x) => x.status === 'Done' && x.done_at && today(new Date(x.done_at)) === t);
  const shopCount = bySpace(store.shopping, prefs.space).filter((s) => !s.bought).length;
  const note = store.settings.daily_note;

  const section = (title, rows) => rows.length > 0 && (
    <>
      <h2>{title} <span className="chip">{rows.length}</span></h2>
      {rows.map((task) => <TaskRow key={task.account_id + task.id} task={task} projects={store.projects} {...ctx} />)}
    </>
  );

  return (
    <>
      <div className="row"><Logo size={36} /><div className="grow"><h1>{longToday()}</h1></div><SpaceSwitch prefs={prefs} setPrefs={setPrefs} /></div>
      <p className="sub">{store.loading ? 'Loading…' : `${due.length + late.length} due today · ${doneToday.length} done today`}</p>
      <div className="stats">
        <div className="block late stat"><div className="n">{late.length}</div><div className="l">Late</div></div>
        <div className="block soon stat"><div className="n">{due.length}</div><div className="l">Due today</div></div>
        <a href="#/shopping" className="block home stat" style={{ textDecoration: 'none' }}><div className="n">{shopCount}</div><div className="l">To buy</div></a>
      </div>
      {note && <div className="block dark" style={{ marginBottom: 6 }}>{note}</div>}
      {isOwner && <div style={{ margin: '10px 0 4px' }}><button className="btn small" onClick={() => setNoteOpen(true)}>{note ? 'Edit note for today' : 'Add a note for today'}</button></div>}
      {noteOpen && <NoteSheet note={note || ''} store={store} close={() => setNoteOpen(false)} />}
      {section('Late', late)}
      {section('Today', due)}
      {section('In progress', doing)}
      {section('Next 7 days', soon)}
      {!store.loading && late.length + due.length + soon.length + doing.length === 0 && <div className="block empty">Nothing due. Nice.</div>}
    </>
  );
}

// Note for today: shows here and on the room screen.
function NoteSheet({ note, store, close }) {
  const [text, setText] = useState(note);
  const [busy, setBusy] = useState(false);
  async function save(value) {
    setBusy(true);
    const { error } = await saveSetting('daily_note', value);
    setBusy(false);
    if (error) store.setError(error.message); else { store.reload(['settings']); close(); }
  }
  return (
    <div className="sheet-bg" onClick={close}>
      <form className="block sheet stack" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(text.trim()); }}>
        <h2 style={{ margin: 0 }}>Note for today</h2>
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Shows on Today and on the room screen" />
        <div className="row">
          <button className="btn primary" disabled={busy}>Save note</button>
          {note && <button type="button" className="btn" disabled={busy} onClick={() => save('')}>Clear note</button>}
          <button type="button" className="btn ghost" onClick={close}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
