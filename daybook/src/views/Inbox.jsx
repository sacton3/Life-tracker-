import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { stamp } from '../lib/dates.js';
import { Head } from '../ui.jsx';

export default function Inbox({ store, isOwner, depts }) {
  const [text, setText] = useState('');
  async function add() { if (text.trim() && await store.act(() => db.addInbox(text.trim()), ['inbox'])) setText(''); }
  const clear = (n) => store.act(() => db.clearInbox(n), ['inbox']);
  const sort = (n, space, department = null) => store.act(async () => { await db.saveTask({ title: n.body, space, department, status: 'To Do' }); await db.clearInbox(n); }, ['inbox', 'tasks', 'shopping'], `Added to ${department || (space === 'home' ? 'Home' : 'Work')}.`);
  return (
    <>
      <Head title="Inbox" sub={store.inbox.length ? `${store.inbox.length} to sort` : 'Nothing to sort'} />
      {isOwner && <form className="tools" onSubmit={(e) => { e.preventDefault(); add(); }}><input type="text" aria-label="Jot something down" placeholder="Jot something down" value={text} onChange={(e) => setText(e.target.value)} /><button className="bt p">Save</button></form>}
      <div className="ls">
        {store.inbox.map((n) => (
          <div key={n.id} className="opt ib-row"><span>{n.body}<small>{stamp(n.created_at)}</small></span>
            {isOwner && <span className="btns">{depts ? <><button className="bt" onClick={() => sort(n, 'work', 'RMA')}>RMA</button><button className="bt" onClick={() => sort(n, 'work', 'R&D')}>R&amp;D</button></> : <button className="bt" onClick={() => sort(n, 'work')}>Work</button>}<button className="bt" onClick={() => sort(n, 'home')}>Home</button><button className="tx" onClick={() => clear(n)}>Clear</button></span>}
          </div>
        ))}
      </div>
    </>
  );
}
