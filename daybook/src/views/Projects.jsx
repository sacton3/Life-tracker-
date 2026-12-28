import React, { useEffect, useState } from 'react';
import { db } from '../lib/db.js';
import { DEPT, SIDES, go, onSide } from '../lib/prefs.js';
import { shortDate, stamp } from '../lib/dates.js';
import { F, Fs, Head, Ic, Seg, Sel, Sheet } from '../ui.jsx';
import { TaskRow, keyOf } from './TaskRow.jsx';
import { HideDone, useHideDone } from './Lists.jsx';

const Bar = ({ p }) => <span className="bar" aria-hidden="true"><i style={{ width: `${p.total ? (100 * p.done) / p.total : 0}%` }} /></span>;
const Status = ({ s }) => <span className={'st ' + s.toLowerCase().replace(/[^a-z]+/g, '-')}>{s}</span>;

export default function Projects(ctx) {
  const { store, side, isOwner } = ctx;
  const [adding, setAdding] = useState(false);
  const [hide, toggle] = useHideDone(store);
  const all = store.projects.filter((p) => onSide(p, side));
  const rows = hide ? all.filter((p) => p.computed_status !== 'Complete') : all;
  return (
    <>
      <Head title="Projects" sub={`${rows.length} ${rows.length === 1 ? 'project' : 'projects'}${side === 'all' ? '' : ' in ' + SIDES[side]}${all.length > rows.length ? `, ${all.length - rows.length} finished and hidden` : ''}`}>
        <HideDone on={hide} toggle={toggle} />
        {isOwner && <button className="bt p" onClick={() => setAdding(true)}><Ic n="plus" />New project</button>}
      </Head>
      <div className="ls">
        {rows.map((p) => (
          <a key={p.id} className="opt pj" href={'#/projects/' + encodeURIComponent(p.id)}>
            <span><b>{p.name}</b><small>{[p.id, side === 'all' && (p.space === 'home' ? 'Home' : p.department), `${p.done} of ${p.total} done`, p.target_end && `target ${shortDate(p.target_end)}`].filter(Boolean).join(', ')}{p.overdue > 0 && <>, <span className="late">{p.overdue} late</span></>}</small></span>
            <Bar p={p} /><Status s={p.computed_status} />
          </a>
        ))}
      </div>
      {!store.loading && !rows.length && <p className="empty">No projects here yet.</p>}
      {adding && <ProjectSheet {...ctx} project={{ space: side === 'home' ? 'home' : 'work', department: DEPT[side] || null }} close={() => setAdding(false)} />}
    </>
  );
}

export function ProjectDetail(ctx) {
  const { store, id, isOwner, add, user } = ctx;
  const [updates, setUpdates] = useState([]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [hide, toggle] = useHideDone(store);
  const p = store.projects.find((x) => x.id === id);
  useEffect(() => { db.updates(id).then(setUpdates).catch(() => {}); }, [id, store.projects]);
  if (!p) return <><a className="bk" href="#/projects"><Ic n="l" />Projects</a><p className="empty">{store.loading ? 'Loading…' : 'That project isn’t here.'}</p></>;
  const tasks = store.tasks.filter((t) => t.project_id === id && t.account_id === p.account_id && !(hide && t.status === 'Done'))
    .sort((a, b) => Number(a.status === 'Done') - Number(b.status === 'Done'));
  async function post() {
    if (note.trim() && await store.act(() => db.addUpdate(p, note.trim(), user.email), ['projects'])) { setNote(''); db.updates(id).then(setUpdates); }
  }
  return (
    <>
      <a className="bk" href="#/projects"><Ic n="l" />Projects</a>
      <Head title={p.name} sub={[p.id, p.space === 'work' ? p.department || 'Work' : 'Home', p.owner, p.target_end && 'target ' + shortDate(p.target_end)].filter(Boolean).join(', ')}>
        <Status s={p.computed_status} />{isOwner && <button className="bt" onClick={() => setEditing(true)}>Edit</button>}
      </Head>
      <div className="pjb"><Bar p={p} /><span>{p.done} of {p.total} done{p.blocked ? `, ${p.blocked} blocked` : ''}{p.overdue ? `, ${p.overdue} late` : ''}</span></div>
      {p.summary && <p className="pjs">{p.summary}</p>}
      {p.link && /^https?:\/\//.test(p.link) && <a className="lk" href={p.link} target="_blank" rel="noreferrer"><Ic n="link" />Open the link</a>}
      <section className="sec">
        <h2>Tasks <em>{tasks.length}</em><span className="end"><HideDone on={hide} toggle={toggle} />{isOwner && <button className="bt" onClick={() => add({ space: p.space, project_id: p.id, department: p.department })}><Ic n="plus" />Add task</button>}</span></h2>
        <div className="ls">{tasks.map((t) => <TaskRow key={keyOf(t)} task={t} {...ctx} />)}</div>
        {!tasks.length && <p className="empty">{hide && p.done ? 'Every task is done.' : 'No tasks yet.'}</p>}
      </section>
      <section className="sec">
        <h2>Updates</h2>
        {isOwner && <form className="tools" onSubmit={(e) => { e.preventDefault(); post(); }}><input type="text" aria-label="What changed?" placeholder="What changed?" value={note} onChange={(e) => setNote(e.target.value)} /><button className="bt">Post</button></form>}
        <div className="ls">{updates.map((u) => <div key={u.id} className="opt"><span>{u.body}<small>{stamp(u.created_at)}{u.status ? ', ' + u.status : ''}</small></span></div>)}</div>
      </section>
      {editing && <ProjectSheet {...ctx} project={p} close={() => setEditing(false)} />}
    </>
  );
}

function ProjectSheet({ project, close, store, depts }) {
  const [p, setP] = useState(project);
  const set = (x) => setP((o) => ({ ...o, ...x }));
  async function save(more = {}) {
    const row = { ...p, ...more };
    for (const k of ['start_date', 'target_end', 'status_override', 'department', 'owner', 'summary', 'link', 'approval']) if (row[k] === '') row[k] = null;
    if (row.space === 'home') row.department = null;
    const r = await store.act(() => db.saveProject(row), ['projects']);
    if (!r) return;
    close();
    if (row.archived) go('projects'); else if (!project.id && r.id) setTimeout(() => go('projects/' + encodeURIComponent(r.id)), 60);
  }
  return (
    <Sheet title={p.id ? 'Edit project' : 'New project'} close={close} onSubmit={() => save()} action={<button className="bt p">Save</button>}>
      <div className="fm">
        <F label="Name" wide><input type="text" required autoFocus={!p.id} value={p.name || ''} onChange={(e) => set({ name: e.target.value })} /></F>
        {!p.id && <Fs label="For" wide><Seg label="Work or home" value={p.space === 'home' ? 'home' : p.department || 'work'} onChange={(v) => set(v === 'home' ? { space: 'home', department: null } : { space: 'work', department: v === 'work' ? null : v })} options={depts ? [['RMA', 'RMA'], ['R&D', 'R&D'], ['home', 'Home']] : [['work', 'Work'], ['home', 'Home']]} /></Fs>}
        {p.id && p.space === 'work' && depts && <F label="Department"><Sel value={p.department} onChange={(v) => set({ department: v })}><option value="">None</option><option>RMA</option><option value="R&D">R&amp;D</option></Sel></F>}
        <F label="Status"><Sel value={p.status_override} onChange={(v) => set({ status_override: v })}><option value="">Worked out from its tasks</option><option>On Task</option><option>Off Task</option><option>Not Started</option><option>On Hold</option><option>Complete</option></Sel></F>
        <F label="Approval"><Sel value={p.approval} onChange={(v) => set({ approval: v })}><option value="">Not needed</option><option>Pending</option><option>Approved</option></Sel></F>
        <F label="Start"><input type="date" value={p.start_date || ''} onChange={(e) => set({ start_date: e.target.value })} /></F>
        <F label="Target"><input type="date" value={p.target_end || ''} onChange={(e) => set({ target_end: e.target.value })} /></F>
        <F label="Who leads it"><input type="text" value={p.owner || ''} onChange={(e) => set({ owner: e.target.value })} /></F>
        <F label="Link"><input type="text" inputMode="url" value={p.link || ''} onChange={(e) => set({ link: e.target.value })} /></F>
        <F label="Summary" wide><textarea rows={3} value={p.summary || ''} onChange={(e) => set({ summary: e.target.value })} /></F>
        <label className="w cb"><input type="checkbox" checked={Boolean(p.show_on_screen)} onChange={(e) => set({ show_on_screen: e.target.checked })} />Show on the room screen</label>
        {p.id && <div className="w btns"><button type="button" className="bt" onClick={() => save({ archived: true })}>Archive this project</button></div>}
      </div>
    </Sheet>
  );
}
