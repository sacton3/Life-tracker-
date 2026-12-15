import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { saveProject } from '../lib/store.js';
import { SpaceSwitch } from '../App.jsx';
import { TaskRow, bySpace } from './TaskRow.jsx';
import { shortDate, stamp } from '../lib/dates.js';
import { go } from '../lib/prefs.js';
import HideDone, { useHideDone } from './HideDone.jsx';

const STATUS_COLOR = { 'Off Task': 'late', 'On Task': 'work', Complete: 'done', 'Not Started': '' };

function StatusChip({ s }) {
  return <span className={'chip ' + (STATUS_COLOR[s] ?? 'soon')}>{s}</span>;
}

export default function Projects(ctx) {
  const { store, prefs, setPrefs, isOwner } = ctx;
  const [adding, setAdding] = useState(false);
  const [hideDone, toggleHideDone] = useHideDone(store);
  const all = bySpace(store.projects, prefs.space);
  const rows = hideDone ? all.filter((p) => p.computed_status !== 'Complete') : all;
  return (
    <>
      <div className="row"><div className="grow"><h1>Projects</h1></div><SpaceSwitch prefs={prefs} setPrefs={setPrefs} /></div>
      <p className="sub">{rows.length} shown{all.length > rows.length ? ` · ${all.length - rows.length} complete hidden` : ''}</p>
      <div className="row" style={{ marginBottom: 14 }}>{isOwner && <button className="btn" onClick={() => setAdding(true)}>New project</button>}<HideDone on={hideDone} toggle={toggleHideDone} /></div>
      <div className="grid2">
        {rows.map((p) => (
          <a key={p.id} href={'#/projects/' + encodeURIComponent(p.id)} className={'block stack'} style={{ textDecoration: 'none', borderTop: `12px solid var(--${p.space})` }}>
            <div className="row"><b className="grow">{p.name}</b><StatusChip s={p.computed_status} /></div>
            <div className="progress"><div style={{ width: `${p.total ? (100 * p.done) / p.total : 0}%` }} /></div>
            <div className="sub" style={{ margin: 0 }}>{p.done}/{p.total} done{p.overdue ? ` · ${p.overdue} late` : ''}{p.target_end ? ` · target ${shortDate(p.target_end)}` : ''} · {p.id}</div>
          </a>
        ))}
      </div>
      {!store.loading && rows.length === 0 && <div className="block empty">No projects yet.</div>}
      {adding && <ProjectForm {...ctx} project={{ space: prefs.space === 'work' ? 'work' : 'home' }} close={() => setAdding(false)} />}
    </>
  );
}

export function ProjectDetail(ctx) {
  const { store, id, isOwner } = ctx;
  const [updates, setUpdates] = useState([]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [hideDone, toggleHideDone] = useHideDone(store);
  const p = store.projects.find((x) => x.id === id);

  const loadUpdates = () => supabase.from('project_updates').select('*').eq('project_id', id)
    .order('created_at', { ascending: false }).then(({ data }) => setUpdates(data || []));
  useEffect(() => { loadUpdates(); }, [id, store.projects]);

  if (!p) return <><a href="#/projects">← Projects</a><div className="block empty">{store.loading ? 'Loading…' : 'Project not found.'}</div></>;
  const tasks = store.tasks.filter((t) => t.project_id === id && t.account_id === p.account_id && !(hideDone && t.status === 'Done'));

  async function addUpdate(e) {
    e.preventDefault();
    if (!note.trim()) return;
    const { error } = await supabase.from('project_updates').insert({ project_id: id, space: p.space, body: note.trim(), status: p.computed_status, author: ctx.user.email });
    if (error) store.setError(error.message); else { setNote(''); loadUpdates(); }
  }

  return (
    <>
      <a href="#/projects">← Projects</a>
      <div className="row" style={{ marginTop: 8 }}><h1 className="grow">{p.name}</h1><StatusChip s={p.computed_status} /></div>
      <p className="sub">{p.id} · {p.space === 'work' ? <>Work{p.department && <span className="dept"> · {p.department}</span>}</> : 'Home'}{p.owner ? ' · ' + p.owner : ''}{p.target_end ? ' · target ' + shortDate(p.target_end) : ''}</p>
      <div className="block stack">
        <div className="progress"><div style={{ width: `${p.total ? (100 * p.done) / p.total : 0}%` }} /></div>
        <div>{p.done} of {p.total} tasks done{p.blocked ? ` · ${p.blocked} blocked` : ''}{p.overdue ? ` · ${p.overdue} late` : ''}</div>
        {p.summary && <div>{p.summary}</div>}
        {p.link && <a href={p.link} target="_blank" rel="noreferrer">Open link</a>}
        {isOwner && <div><button className="btn small" onClick={() => setEditing(true)}>Edit project</button></div>}
      </div>
      <div className="row"><h2 className="grow">Tasks</h2><HideDone on={hideDone} toggle={toggleHideDone} />{isOwner && <button className="btn small" onClick={() => ctx.edit({ space: p.space, project_id: p.id, department: p.department })}>Add task</button>}</div>
      {tasks.map((task) => <TaskRow key={task.account_id + task.id} task={task} projects={store.projects} {...ctx} />)}
      {tasks.length === 0 && <div className="block empty">{hideDone && p.done ? 'All tasks are done.' : 'No tasks yet.'}</div>}
      <h2>Updates</h2>
      {isOwner && (
        <form className="row" onSubmit={addUpdate} style={{ marginBottom: 12 }}>
          <input type="text" placeholder="What changed?" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1 }} />
          <button className="btn">Post</button>
        </form>
      )}
      <div className="stack">
        {updates.map((u) => <div key={u.id} className="block"><div className="sub" style={{ margin: 0 }}>{stamp(u.created_at)}{u.status ? ' · ' + u.status : ''}</div>{u.body}</div>)}
      </div>
      {editing && <ProjectForm {...ctx} project={p} close={() => setEditing(false)} />}
    </>
  );
}

function ProjectForm({ project, close, store }) {
  const [p, setP] = useState(project);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  async function save(e) {
    e.preventDefault();
    const clean = { ...p };
    for (const k of ['start_date', 'target_end', 'status_override', 'department', 'owner', 'summary', 'link', 'approval']) if (clean[k] === '') clean[k] = null;
    if (clean.space === 'home') clean.department = null;
    const { data, error } = await saveProject(clean);
    if (error) { store.setError(error.message); return; }
    close();
    if (!project.id && data) go('projects/' + encodeURIComponent(data.id));
  }
  async function archive() {
    const { error } = await saveProject({ id: p.id, archived: true });
    if (error) store.setError(error.message); else { close(); go('projects'); }
  }
  return (
    <div className="sheet-bg" onClick={close}>
      <form className="block sheet stack" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2 style={{ margin: 0 }}>{p.id ? 'Edit project' : 'New project'}</h2>
        <div className="form">
          <div className="field wide"><label>Name</label><input type="text" required value={p.name || ''} onChange={(e) => set({ name: e.target.value })} /></div>
          <div className="field"><label>Work or home</label>
            <div className="seg">{['work', 'home'].map((s) => <button type="button" key={s} disabled={Boolean(p.id)} className={(p.space === s ? 'on ' : '') + s} onClick={() => set({ space: s })}>{s === 'work' ? 'Work' : 'Home'}</button>)}</div></div>
          {p.space === 'work' && <div className="field dept"><label>Department</label><select value={p.department || ''} onChange={(e) => set({ department: e.target.value })}><option value="">None</option><option>RMA</option><option>R&amp;D</option></select></div>}
          <div className="field"><label>Owner</label><input type="text" value={p.owner || ''} onChange={(e) => set({ owner: e.target.value })} /></div>
          <div className="field"><label>Start</label><input type="date" value={p.start_date || ''} onChange={(e) => set({ start_date: e.target.value })} /></div>
          <div className="field"><label>Target end</label><input type="date" value={p.target_end || ''} onChange={(e) => set({ target_end: e.target.value })} /></div>
          <div className="field"><label>Status (leave on Automatic)</label>
            <select value={p.status_override || ''} onChange={(e) => set({ status_override: e.target.value })}><option value="">Automatic</option>{['On Task', 'Off Task', 'On Hold', 'Not Started', 'Complete'].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field wide"><label>Summary</label><textarea value={p.summary || ''} onChange={(e) => set({ summary: e.target.value })} /></div>
          <div className="field wide"><label>Link</label><input type="text" value={p.link || ''} onChange={(e) => set({ link: e.target.value })} /></div>
          <label className="row"><input type="checkbox" checked={Boolean(p.show_on_screen)} onChange={(e) => set({ show_on_screen: e.target.checked })} /> Show on the room screen</label>
        </div>
        <div className="row"><button className="btn primary">Save</button><button type="button" className="btn ghost" onClick={close}>Cancel</button>{p.id && <button type="button" className="btn danger" onClick={archive}>Archive</button>}</div>
      </form>
    </div>
  );
}
