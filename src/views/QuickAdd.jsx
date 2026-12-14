import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { saveTask } from '../lib/store.js';
import { today, addDays } from '../lib/dates.js';

// Fast capture: type it, pick Work or Home, optionally a day. Or drop it in the
// inbox to sort later.
export default function QuickAdd({ close, store, prefs }) {
  const [title, setTitle] = useState('');
  const [space, setSpace] = useState(prefs.space === 'work' ? 'work' : 'home');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(toInbox) {
    if (!title.trim()) return;
    setBusy(true);
    const { error } = toInbox
      ? await supabase.from('inbox').insert({ body: title.trim(), space })
      : await saveTask({ title: title.trim(), space, due_date: due || null });
    setBusy(false);
    if (error) store.setError(error.message); else close();
  }

  const t = today();
  return (
    <div className="sheet-bg" onClick={close}>
      <form className="block sheet stack" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); add(false); }}>
        <h2 style={{ margin: 0 }}>Add</h2>
        <input type="text" autoFocus placeholder="Buy zip ties, call the vendor, RMA follow-up…" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="row">
          <div className="seg">{['work', 'home'].map((s) => <button type="button" key={s} className={(space === s ? 'on ' : '') + s} onClick={() => setSpace(s)}>{s === 'work' ? 'Work' : 'Home'}</button>)}</div>
          <div className="seg">
            {[['', 'No date'], [t, 'Today'], [addDays(t, 1), 'Tomorrow']].map(([v, l]) => <button type="button" key={l} className={due === v ? 'on' : ''} onClick={() => setDue(v)}>{l}</button>)}
          </div>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} style={{ width: 'auto' }} />
        </div>
        <p className="sub" style={{ margin: 0 }}>Starting with buy, get, pick up, order or grab also puts it on the shopping list.</p>
        <div className="row">
          <button className="btn primary" disabled={busy}>Add task</button>
          <button type="button" className="btn" disabled={busy} onClick={() => add(true)}>Save to inbox</button>
          <button type="button" className="btn ghost" onClick={close}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
