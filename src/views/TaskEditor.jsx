import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { saveTask, setShare, sharedIn } from '../lib/store.js';
import { stamp } from '../lib/dates.js';

const FIELD_NAMES = {
  title: 'Title', status: 'Status', due_date: 'Due', due_time: 'Time', priority: 'Priority', owner: 'Owner',
  project_id: 'Project', notes: 'Notes', department: 'Department', space: 'Work/Home', show_on_screen: 'Room screen',
  shopping: 'Shopping', link: 'Link',
};

export default function TaskEditor({ task, close, store, isOwner, member }) {
  const [t, setT] = useState({ space: 'home', status: 'To Do', ...task });
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setT((x) => ({ ...x, ...patch }));
  const ro = !isOwner;
  const fromOther = sharedIn(t, member);
  const [targets, setTargets] = useState([]);
  const shares = store.shares.filter((s) => s.account_id === t.account_id && s.task_id === t.id);

  // People this task can be shared with (the other accounts in the app).
  useEffect(() => {
    if (!task.id || !isOwner || sharedIn(task, member)) return;
    supabase.rpc('share_targets').then(({ data }) => setTargets(data || []));
  }, [task.id, isOwner]);

  async function toggleShare(accountId, on) {
    const { error } = await setShare(t, accountId, on);
    if (error) store.setError(error.message); else store.reload(['shares', 'tasks']);
  }

  useEffect(() => {
    if (!task.id || !isOwner || sharedIn(task, member)) return;
    supabase.from('history').select('*').eq('table_name', 'tasks').eq('record_id', task.id)
      .order('at', { ascending: false }).limit(50).then(({ data }) => setHistory(data || []));
  }, [task.id, isOwner]);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const clean = { ...t };
    for (const k of ['due_date', 'due_time', 'project_id', 'priority', 'department', 'owner', 'link', 'notes']) if (clean[k] === '') clean[k] = null;
    if (clean.space === 'home') clean.department = null;
    const { error } = await saveTask(clean);
    setBusy(false);
    if (error) store.setError(error.message); else close();
  }

  async function archive() {
    const { error } = await supabase.from('tasks').update({ status: 'Archived' }).eq('account_id', t.account_id).eq('id', t.id);
    if (error) store.setError(error.message); else close();
  }

  const projects = store.projects.filter((p) => p.space === t.space);

  return (
    <div className="sheet-bg" onClick={close}>
      <form className="block sheet stack" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="row"><h2 className="grow" style={{ margin: 0 }}>{t.id || 'New task'}{fromOther && <span className="chip soon" style={{ marginLeft: 8, fontSize: 13 }}>Shared with you</span>}</h2><button type="button" className="btn small" onClick={close}>Close</button></div>
        <div className="form">
          <div className="field wide"><label>Title</label><input type="text" required value={t.title || ''} onChange={(e) => set({ title: e.target.value })} readOnly={ro} /></div>
          <div className="field"><label>Work or home</label>
            <div className="seg">{['work', 'home'].map((s) => <button type="button" key={s} disabled={ro || Boolean(t.id)} className={(t.space === s ? 'on ' : '') + s} onClick={() => set({ space: s, project_id: null })}>{s === 'work' ? 'Work' : 'Home'}</button>)}</div>
          </div>
          <div className="field"><label>Status</label>
            <select value={t.status} onChange={(e) => set({ status: e.target.value })} disabled={ro}>{['To Do', 'In Progress', 'Blocked', 'Done'].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label>Due</label><input type="date" value={t.due_date || ''} onChange={(e) => set({ due_date: e.target.value })} readOnly={ro} /></div>
          <div className="field"><label>Time</label><input type="time" value={(t.due_time || '').slice(0, 5)} onChange={(e) => set({ due_time: e.target.value })} readOnly={ro} /></div>
          <div className="field"><label>Priority</label>
            <select value={t.priority || ''} onChange={(e) => set({ priority: e.target.value })} disabled={ro}><option value="">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          {t.space === 'work' && !fromOther && <div className="field dept"><label>Department</label>
            <select value={t.department || ''} onChange={(e) => set({ department: e.target.value })} disabled={ro}><option value="">None</option><option>RMA</option><option>R&amp;D</option></select></div>}
          {!fromOther && <div className="field"><label>Project</label>
            <select value={t.project_id || ''} onChange={(e) => set({ project_id: e.target.value })} disabled={ro}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <div className="field"><label>Owner</label><input type="text" value={t.owner || ''} onChange={(e) => set({ owner: e.target.value })} readOnly={ro} /></div>
          <div className="field wide"><label>Notes</label><textarea value={t.notes || ''} onChange={(e) => set({ notes: e.target.value })} readOnly={ro} /></div>
          <div className="field wide"><label>Link</label><input type="text" value={t.link || ''} onChange={(e) => set({ link: e.target.value })} readOnly={ro} /></div>
          <label className="row"><input type="checkbox" checked={Boolean(t.show_on_screen)} onChange={(e) => set({ show_on_screen: e.target.checked })} disabled={ro} /> Show on the room screen</label>
          <label className="row"><input type="checkbox" checked={t.shopping !== false} onChange={(e) => set({ shopping: e.target.checked ? null : false })} disabled={ro} /> Add to shopping list when it says buy, get, order…</label>
        </div>
        {isOwner && (
          <div className="row">
            <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            {t.id && !fromOther && <button type="button" className="btn danger" onClick={archive}>Archive</button>}
          </div>
        )}
        {t.id && isOwner && !fromOther && targets.length > 0 && (
          <>
            <h2>Share</h2>
            <p className="sub" style={{ margin: 0 }}>They'll see this one task in their lists and can update it. Nothing else of yours is shared.</p>
            {targets.map((p) => {
              const on = shares.some((s) => s.shared_with === p.account_id);
              return (
                <label key={p.account_id} className="row">
                  <input type="checkbox" checked={on} onChange={(e) => toggleShare(p.account_id, e.target.checked)} /> Share with {p.email}
                </label>
              );
            })}
          </>
        )}
        {history.length > 0 && (
          <>
            <h2>History</h2>
            <div className="hist">
              {history.map((h) => (
                <div key={h.id}><b>{stamp(h.at)}</b> · {h.actor} · {h.action === 'insert' ? 'created' : h.action === 'delete' ? 'deleted' : `${FIELD_NAMES[h.field] || h.field}: ${h.old_value ?? '—'} → ${h.new_value ?? '—'}`}</div>
              ))}
            </div>
          </>
        )}
      </form>
    </div>
  );
}
