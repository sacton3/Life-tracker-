import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { go } from '../lib/prefs.js';
import { dueState } from '../lib/dates.js';
import { same } from '../lib/people.js';
import { Av, F, Head, Ic, Sel, Sheet } from '../ui.jsx';

export default function People(ctx) {
  const { store, people, depts, setWho, setSide, side, member, isOwner } = ctx;
  const [open, setOpen] = useState(null); // a person, or {} for a new one
  const groups = depts ? ['RMA', 'R&D', 'Home'] : ['Work', 'Home'];
  const saved = store.settings.people || [];
  const withAcct = people.filter((p) => p.account).length;

  const see = (p) => {
    const tasks = p.open, home = tasks.filter((t) => t.space === 'home').length;
    const want = p.group === 'R&D' ? 'rnd' : p.group === 'RMA' ? 'rma' : p.group === 'Home' ? 'home' : side;
    const mixed = tasks.length && ((want === 'home' && home < tasks.length) || (want !== 'home' && home > 0) || (depts && tasks.some((t) => t.department && t.department !== p.group)));
    setSide(mixed || !tasks.length ? 'all' : want); setWho(p.name); go('lists');
  };

  return (
    <>
      <Head title="People" sub={`${people.length} ${people.length === 1 ? 'person' : 'people'}, ${withAcct} with an account`}>
        {isOwner && <button className="bt p" onClick={() => setOpen({ name: '', group: side === 'rnd' ? 'R&D' : side === 'home' ? 'Home' : depts ? 'RMA' : 'Work' })}><Ic n="plus" />Add a person</button>}
      </Head>
      <div className="ls">
        {people.map((p) => {
          const late = p.open.filter((t) => dueState(t) === 'late').length;
          return (
            <button type="button" key={p.name} className="opt pe" onClick={() => setOpen(p)}>
              <Av p={p} /><span><b>{p.name}</b><small>{[p.me ? 'You' : p.group, p.account ? 'has an account' : 'name only'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())}</small></span>
              <span className="r"><b>{p.open.length}</b> open{late > 0 && <small className="late">{late} late</small>}</span>
            </button>
          );
        })}
      </div>
      <p className="hint"><Ic n="ppl" />A solid circle has an account. A dashed one is only a name, and can’t sign in or see anything.</p>
      {open && <PersonSheet p={open} close={() => setOpen(null)} {...{ store, saved, groups, member, people, see, isOwner }} />}
    </>
  );
}

function PersonSheet({ p, close, store, saved, groups, member, people, see, isOwner }) {
  const isNew = !p.name;
  const [name, setName] = useState(p.name);
  const [group, setGroup] = useState(p.group || '');
  const [account, setAccount] = useState(p.account || '');
  async function save() {
    const n = name.trim();
    if (!n) return;
    if (!same(n, p.name) && people.some((x) => same(x.name, n))) { store.say(`${n} is already in the list.`, true); return; }
    const rest = saved.filter((x) => !same(x.name, p.name));
    const ok = await store.act(async () => {
      if (!isNew && n !== p.name) await db.renameOwner(member.account_id, p.name, n);
      await db.saveSetting('people', [...rest, { name: n, group: group || null, account: account || null }]);
    }, ['settings', 'tasks']);
    if (ok) close();
  }
  async function remove() { if (await store.act(() => db.saveSetting('people', saved.filter((x) => !same(x.name, p.name))), ['settings'])) close(); }
  return (
    <Sheet title={isNew ? 'Add a person' : p.name} close={close} onSubmit={save} action={isOwner && <button className="bt p">Save</button>}>
      <div className="fm">
        <F label="Name" wide><input type="text" required autoFocus={isNew} value={name} onChange={(e) => setName(e.target.value)} /></F>
        <F label="Group"><Sel value={group} onChange={setGroup}><option value="">None</option>{groups.map((g) => <option key={g}>{g}</option>)}</Sel></F>
        <F label="Account"><Sel value={account} onChange={setAccount}><option value="">Name only</option>{store.accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.label}</option>)}</Sel></F>
        {!isNew && <p className="w hint">{p.account ? `${p.name} can sign in, and sees the tasks that are shared with them.` : `${p.name} is only a name here, with no way to sign in or see anything.`}</p>}
        {!isNew && <div className="w btns"><button type="button" className="bt" onClick={() => { close(); see(p); }}>See the list</button>
          {!p.account && member.is_admin && <button type="button" className="bt" onClick={() => { close(); go('settings'); }}>Invite to the app</button>}
          {p.saved && !p.open.length && <button type="button" className="bt" onClick={remove}>Remove from the list</button>}</div>}
      </div>
    </Sheet>
  );
}
