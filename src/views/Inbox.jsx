import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { saveTask } from '../lib/store.js';
import { stamp } from '../lib/dates.js';

// Quick notes waiting to be sorted into tasks.
export default function Inbox({ store, isOwner }) {
  const [text, setText] = useState('');

  async function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const { error } = await supabase.from('inbox').insert({ body: text.trim() });
    if (error) store.setError(error.message); else setText('');
  }
  async function done(n) {
    const { error } = await supabase.from('inbox').update({ done: true }).eq('id', n.id);
    if (error) store.setError(error.message);
  }
  async function toTask(n, space) {
    const { error } = await saveTask({ title: n.body, space });
    if (error) { store.setError(error.message); return; }
    done(n);
  }

  return (
    <>
      <h1>Inbox</h1>
      <p className="sub">{store.inbox.length} to sort</p>
      {isOwner && (
        <form className="row" style={{ marginBottom: 14 }} onSubmit={add}>
          <input type="text" placeholder="Jot something down" value={text} onChange={(e) => setText(e.target.value)} style={{ flex: 1 }} />
          <button className="btn primary">Save</button>
        </form>
      )}
      <div className="stack">
        {store.inbox.map((n) => (
          <div key={n.id} className="block stack">
            <div>{n.body}</div>
            <div className="row">
              <span className="sub" style={{ margin: 0 }}>{stamp(n.created_at)}</span>
              <div className="grow" />
              {isOwner && <>
                <button className="btn small" onClick={() => toTask(n, 'work')}>Work task</button>
                <button className="btn small" onClick={() => toTask(n, 'home')}>Home task</button>
                <button className="btn small ghost" onClick={() => done(n)}>Clear</button>
              </>}
            </div>
          </div>
        ))}
      </div>
      {!store.loading && store.inbox.length === 0 && <div className="block empty">Inbox is clear.</div>}
    </>
  );
}
