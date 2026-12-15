import React, { useMemo, useState } from 'react';
import { TaskRow, bySpace } from './TaskRow.jsx';
import { SpaceSwitch } from '../App.jsx';
import { supabase } from '../lib/supabase.js';
import { dueState } from '../lib/dates.js';
import HideDone, { useHideDone } from './HideDone.jsx';

const STATUSES = ['To Do', 'In Progress', 'Blocked', 'Done'];

export default function Lists(ctx) {
  const { store, prefs, setPrefs } = ctx;
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('open');
  const [project, setProject] = useState('');
  const [dept, setDept] = useState('');
  const [owner, setOwner] = useState('');
  const [hits, setHits] = useState(null);
  const [hideDone, toggleHideDone] = useHideDone(store);

  const owners = useMemo(() => [...new Set(store.tasks.map((t) => t.owner).filter(Boolean))].sort(), [store.tasks]);

  let rows = bySpace(store.tasks, prefs.space);
  if (status === 'open') rows = rows.filter((t) => t.status !== 'Done');
  else if (status === 'late') rows = rows.filter((t) => dueState(t) === 'late');
  else if (status) rows = rows.filter((t) => t.status === status);
  if (project) rows = rows.filter((t) => t.project_id === project);
  if (dept) rows = rows.filter((t) => t.department === dept);
  if (owner) rows = rows.filter((t) => t.owner === owner);
  if (hits) rows = rows.filter((t) => hits.has(t.id));
  // Hide done applies unless the Done filter itself is picked.
  if (hideDone && status !== 'Done') rows = rows.filter((t) => t.status !== 'Done');
  // A search that the status filter emptied: say how many closed tasks match.
  const closedHits = hits && rows.length === 0 && status !== 'Done'
    ? bySpace(store.tasks, prefs.space).filter((t) => hits.has(t.id) && (t.status === 'Done' || t.status === 'Archived')).length
    : 0;

  // Full-text search runs in the database; it also matches task notes.
  async function search(e) {
    e.preventDefault();
    if (!q.trim()) { setHits(null); return; }
    const { data, error } = await supabase.rpc('search_everything', { q: q.trim() });
    if (error) { store.setError(error.message); return; }
    const ids = new Set(data.filter((d) => d.kind === 'task').map((d) => d.id));
    // Also match plain substrings for short words the text search skips.
    store.tasks.forEach((t) => { if (t.title.toLowerCase().includes(q.trim().toLowerCase())) ids.add(t.id); });
    setHits(ids);
  }

  const projects = bySpace(store.projects, prefs.space);

  return (
    <>
      <div className="row"><div className="grow"><h1>Lists</h1></div><SpaceSwitch prefs={prefs} setPrefs={setPrefs} /></div>
      <form className="row" style={{ margin: '12px 0' }} onSubmit={search}>
        <input type="search" className="grow" placeholder="Search tasks and notes" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setHits(null); }} style={{ flex: 1, minWidth: 180 }} />
        <button className="btn">Search</button>
      </form>
      <div className="row" style={{ marginBottom: 14 }}>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="open">Open</option><option value="late">Late</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}<option value="">Everything</option>
        </select>
        <select value={project} onChange={(e) => setProject(e.target.value)} style={{ width: 'auto', flex: '1 1 160px', minWidth: 0 }}>
          <option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {prefs.space !== 'home' && (
          <select className="dept" value={dept} onChange={(e) => setDept(e.target.value)} style={{ width: 'auto' }}>
            <option value="">Any department</option><option>RMA</option><option>R&amp;D</option>
          </select>
        )}
        {owners.length > 1 && (
          <select value={owner} onChange={(e) => setOwner(e.target.value)} style={{ width: 'auto' }}>
            <option value="">Anyone</option>{owners.map((o) => <option key={o}>{o}</option>)}
          </select>
        )}
        <HideDone on={hideDone} toggle={toggleHideDone} />
        <div className="seg">
          <button className={prefs.listView === 'list' ? 'on' : ''} onClick={() => setPrefs({ listView: 'list' })}>List</button>
          <button className={prefs.listView === 'board' ? 'on' : ''} onClick={() => setPrefs({ listView: 'board' })}>Board</button>
        </div>
      </div>
      {prefs.listView === 'board' ? (
        <div className="board">
          {STATUSES.filter((s) => !(hideDone && s === 'Done')).map((s) => {
            const col = rows.filter((t) => t.status === s);
            return (
              <div className="col" key={s}>
                <h3>{s} <span className="chip">{col.length}</span></h3>
                {col.map((task) => <TaskRow key={task.account_id + task.id} task={task} projects={store.projects} {...ctx} />)}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <p className="sub">{rows.length} task{rows.length === 1 ? '' : 's'}</p>
          {rows.map((task) => <TaskRow key={task.account_id + task.id} task={task} projects={store.projects} {...ctx} />)}
          {!store.loading && rows.length === 0 && (
            <div className="block empty">
              No tasks match.
              {closedHits > 0 && <> {closedHits} closed task{closedHits === 1 ? ' matches' : 's match'}. <button className="btn small" onClick={() => setStatus('Done')}>Show {closedHits === 1 ? 'it' : 'them'}</button></>}
            </div>
          )}
        </>
      )}
    </>
  );
}
