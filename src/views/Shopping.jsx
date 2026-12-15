import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { SpaceSwitch } from '../App.jsx';
import { bySpace } from './TaskRow.jsx';
import HideDone, { useHideDone } from './HideDone.jsx';

// Items come from tasks that start with buy/get/order… or are added here.
// Ticking an item marks its task done; bought items stay visible until midnight.
export default function Shopping(ctx) {
  const { store, prefs, setPrefs, isOwner } = ctx;
  const [item, setItem] = useState('');
  const [where, setWhere] = useState('');
  const [hideDone, toggleHideDone] = useHideDone(store);
  const all = bySpace(store.shopping, prefs.space);
  const rows = hideDone ? all.filter((s) => !s.bought) : all;

  async function add(e) {
    e.preventDefault();
    if (!item.trim()) return;
    const { error } = await supabase.from('shopping_items').insert({
      item: item.trim(), store: where.trim() || null, space: prefs.space === 'work' ? 'work' : 'home', added_by: ctx.user.email,
    });
    if (error) store.setError(error.message); else { setItem(''); }
  }

  async function toggle(s) {
    if (!isOwner) return;
    const { error } = await supabase.from('shopping_items').update({ bought: !s.bought }).eq('id', s.id);
    if (error) store.setError(error.message);
  }

  async function remove(s) {
    const { error } = await supabase.from('shopping_items').delete().eq('id', s.id);
    if (error) store.setError(error.message);
  }

  const groups = {};
  for (const s of rows) (groups[s.store || 'Anywhere'] ||= []).push(s);
  const left = all.filter((s) => !s.bought).length;

  return (
    <>
      <div className="row"><div className="grow"><h1>Shopping</h1></div><SpaceSwitch prefs={prefs} setPrefs={setPrefs} /></div>
      <div className="row" style={{ marginBottom: 14 }}><p className="sub grow" style={{ margin: 0 }}>{left} to buy</p><HideDone on={hideDone} toggle={toggleHideDone} /></div>
      {isOwner && (
        <form className="row" style={{ marginBottom: 14 }} onSubmit={add}>
          <input type="text" placeholder="Add an item" value={item} onChange={(e) => setItem(e.target.value)} style={{ flex: 2, minWidth: 160 }} />
          <input type="text" placeholder="Store (optional)" value={where} onChange={(e) => setWhere(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
          <button className="btn primary">Add</button>
        </form>
      )}
      <div className="stack">
        {Object.entries(groups).map(([g, items]) => (
          <div key={g} className="block">
            <h2 style={{ marginTop: 0 }}>{g}</h2>
            {items.map((s) => (
              <div key={s.id} className={'task' + (s.bought ? ' isdone' : '')} style={{ padding: '8px 0' }}>
                <button className={'check' + (s.bought ? ' on' : '')} onClick={() => toggle(s)} aria-label={s.bought ? 'Not bought' : 'Bought'}>{s.bought ? '✓' : ''}</button>
                <div className="grow">
                  <div className="title">{s.item}{s.qty ? ` × ${s.qty}` : ''}</div>
                  <div className="meta">
                    <span className={'chip ' + s.space}>{s.space === 'work' ? 'Work' : 'Home'}</span>
                    {s.task_id && <span>from {s.task_id}{s.task_title ? ': ' + s.task_title : ''}</span>}
                  </div>
                </div>
                {isOwner && !s.task_id && <button className="btn small ghost" onClick={() => remove(s)} aria-label="Remove">✕</button>}
              </div>
            ))}
          </div>
        ))}
      </div>
      {!store.loading && rows.length === 0 && <div className="block empty">{all.length ? 'Everything is bought.' : 'The list is empty.'}</div>}
    </>
  );
}
