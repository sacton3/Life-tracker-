import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { SIDES, onSide } from '../lib/prefs.js';
import { dueState } from '../lib/dates.js';
import { Head, Ic, Seg, Sel } from '../ui.jsx';
import { PersonFilter, Section, TaskRow, forWho, keyOf } from './TaskRow.jsx';

const STATUSES = ['To Do', 'In Progress', 'Blocked', 'Done'];

export function useHideDone(store) {
  const on = store.settings.hide_done === true;
  return [on, () => store.act(() => db.saveSetting('hide_done', !on), ['settings'])];
}
export const HideDone = ({ on, toggle }) => <button type="button" className="chip" aria-pressed={on} onClick={toggle}>{on ? 'Done hidden' : 'Hide done'}</button>;

export default function Lists(ctx) {
  const { store, side, prefs, setPrefs, who, isOwner, add } = ctx;
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);
  const [status, setStatus] = useState('open');
  const [project, setProject] = useState('');
  const [hide, toggleHide] = useHideDone(store);

  const all = store.tasks.filter((t) => onSide(t, side));
  let base = all;
  if (status === 'open') base = base.filter((t) => t.status !== 'Done');
  else if (status === 'late') base = base.filter((t) => dueState(t) === 'late');
  else if (status) base = base.filter((t) => t.status === status);
  if (project) base = base.filter((t) => t.project_id === project);
  if (hits) base = base.filter((t) => hits.has(t.id));
  if (hide && status !== 'Done') base = base.filter((t) => t.status !== 'Done');
  const rows = forWho(base, who);
  const closed = hits && !rows.length && status !== 'Done' ? all.filter((t) => hits.has(t.id) && t.status === 'Done').length : 0;

  // The search runs in the database, so it also reads notes.
  async function search(v) {
    const s = v.trim();
    if (!s) { setHits(null); return; }
    const ids = await store.act(() => db.search(s));
    if (!ids) return;
    const set = new Set(Array.isArray(ids) ? ids : []);
    store.tasks.forEach((t) => { if (t.title.toLowerCase().includes(s.toLowerCase())) set.add(t.id); });
    setHits(set);
  }
  const when = (s) => rows.filter((t) => dueState(t) === s);

  return (
    <>
      <Head title="Lists" sub={`${rows.length} ${rows.length === 1 ? 'task' : 'tasks'}${side === 'all' ? '' : ' in ' + SIDES[side]}`}>
        <Seg label="How to show them" value={prefs.listView} onChange={(v) => setPrefs({ listView: v })} options={[['list', 'List'], ['board', 'Board']]} />
        {isOwner && <button className="bt p addb" onClick={() => add(who && who !== '-' ? { owner: who } : {})}><Ic n="plus" />Add task</button>}
      </Head>
      <form className="tools" onSubmit={(e) => { e.preventDefault(); search(q); }}>
        <input type="search" aria-label="Search tasks and notes" placeholder="Search tasks and notes" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setHits(null); }} />
        <Sel aria-label="Status" value={status} onChange={setStatus}><option value="open">Open</option><option value="late">Late</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}<option value="">Everything</option></Sel>
        <Sel aria-label="Project" value={project} onChange={setProject}><option value="">All projects</option>{store.projects.filter((p) => onSide(p, side)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Sel>
        <HideDone on={hide} toggle={toggleHide} />
      </form>
      <PersonFilter ctx={ctx} rows={base} />
      {prefs.listView === 'board' ? (
        <div className="board">
          {STATUSES.filter((s) => !(hide && s === 'Done') && !(status === 'open' && s === 'Done')).map((s) => {
            const col = rows.filter((t) => t.status === s);
            return <section key={s} className="sec"><h2>{s} <em>{col.length}</em></h2><div className="ls">{col.map((t) => <TaskRow key={keyOf(t)} task={t} {...ctx} />)}</div></section>;
          })}
        </div>
      ) : (
        <>
          <Section title="Late" rows={when('late')} ctx={ctx} />
          <Section title="Today" rows={when('today')} ctx={ctx} />
          <Section title="Next 7 days" rows={when('soon')} ctx={ctx} />
          <Section title="Later" rows={when('later')} ctx={ctx} />
          <Section title="No date" rows={rows.filter((t) => t.status !== 'Done' && !t.due_date)} ctx={ctx} />
          <Section title="Done" rows={rows.filter((t) => t.status === 'Done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''))} ctx={ctx} />
          {!store.loading && !rows.length && <p className="empty">No tasks match.{closed > 0 && <> {closed} finished {closed === 1 ? 'task does' : 'tasks do'}. <button className="bt" onClick={() => setStatus('Done')}>Show {closed === 1 ? 'it' : 'them'}</button></>}</p>}
        </>
      )}
    </>
  );
}
