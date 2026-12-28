import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { DAYS, dow, shortDate, today } from '../lib/dates.js';
import { Ck, Head, Ic } from '../ui.jsx';
import { accountName } from './TaskRow.jsx';
import { HideDone, useHideDone } from './Lists.jsx';

// One list: things added by hand, things from tasks, and whatever the coming meals still need.
export function shoppingRows({ store, side, inHouse, member }) {
  const t = today(), week = (d) => d <= new Date(new Date(t + 'T12:00:00Z').getTime() + 6 * 864e5).toISOString().slice(0, 10);
  const items = store.shopping.filter((s) => side === 'all' || (side === 'home' ? s.space === 'home' : s.space === 'work'))
    .map((s) => ({ k: 's' + s.id, s, item: s.item + (s.qty ? ` × ${s.qty}` : ''), got: s.bought, group: s.store || 'Anywhere',
      from: s.task_id ? `from ${s.space === 'work' ? s.task_id : 'a task'}` : s.account_id !== member.account_id ? `added by ${accountName(store, s.account_id)}` : '' }));
  const needs = side === 'home' || side === 'all' ? store.meals.filter((m) => inHouse && m.date >= t && m.name).flatMap((m) => store.needs.filter((n) => n.meal_id === m.id)
    .filter((n) => !n.have || (n.have_at && today(new Date(n.have_at)) === t))
    .map((n) => ({ k: 'n' + n.id, n, item: n.item, got: n.have, group: 'For meals', date: m.date, from: `${week(m.date) ? DAYS[dow(m.date)] : shortDate(m.date)} ${m.meal}` }))) : [];
  return [...items, ...needs.sort((a, b) => a.date.localeCompare(b.date))];
}

export default function Shopping(ctx) {
  const { store, side, isOwner, user } = ctx;
  const [item, setItem] = useState('');
  const [where, setWhere] = useState('');
  const [hide, toggle] = useHideDone(store);
  const all = shoppingRows(ctx), rows = hide ? all.filter((r) => !r.got) : all;
  const left = all.filter((r) => !r.got).length;
  const groups = {};
  for (const r of rows) (groups[r.group] ||= []).push(r);
  const order = Object.keys(groups).sort((a, b) => Number(a === 'For meals') - Number(b === 'For meals') || Number(b === 'Anywhere') - Number(a === 'Anywhere') || a.localeCompare(b));
  const stores = [...new Set(store.shopping.map((s) => s.store).filter(Boolean))];

  async function add() {
    if (!item.trim()) return;
    if (await store.act(() => db.addShopping(item.trim(), where.trim(), side === 'home' || side === 'all' ? 'home' : 'work', user.email), ['shopping'])) setItem('');
  }
  const tick = (r, v) => (r.n ? store.act(() => db.tickNeed(r.n, v), ['needs']) : store.act(() => db.tickShopping(r.s, v), ['shopping', 'tasks']));

  return (
    <>
      <Head title="Shopping" sub={left ? `${left} to buy` : 'Nothing to buy'}><HideDone on={hide} toggle={toggle} /></Head>
      {isOwner && (
        <form className="tools" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input type="text" aria-label="Item" placeholder="Add an item" value={item} onChange={(e) => setItem(e.target.value)} />
          <input type="text" aria-label="Store" className="nar" list="stores" placeholder="Store, if it matters" value={where} onChange={(e) => setWhere(e.target.value)} />
          <datalist id="stores">{stores.map((s) => <option key={s} value={s} />)}</datalist>
          <button className="bt p">Add</button>
        </form>
      )}
      {order.map((g) => (
        <section key={g} className="sec"><h2>{g} <em>{groups[g].filter((r) => !r.got).length}</em></h2>
          <div className="ls">{groups[g].map((r) => (
            <div key={r.k} className={'tk' + (r.got ? ' done' : '')}>
              <Ck on={r.got} disabled={!isOwner} label={`Bought ${r.item}`} onClick={(v) => tick(r, v)} />
              <div className="tkb"><span className="tt">{r.item}</span>{(r.from || side === 'all') && <span className="mt">{side === 'all' && r.s && <span>{r.s.space === 'work' ? 'Work' : 'Home'}</span>}{r.from && <span>{r.n && <Ic n="fork" />}{r.from}</span>}</span>}</div>
              {isOwner && r.s && !r.s.task_id && <button type="button" className="ib" aria-label={`Remove ${r.item}`} onClick={() => store.act(() => db.removeShopping(r.s), ['shopping'])}><Ic n="x" /></button>}
            </div>
          ))}</div>
        </section>
      ))}
      {!store.loading && !rows.length && <p className="empty">{all.length ? 'Everything is bought.' : 'The list is empty. Tasks that start with buy, get or order land here too.'}</p>}
    </>
  );
}
