// Who a task can be for. A person is a name; some names also have an account.
// settings.people holds the ones added by hand: [{ name, group, account }].
export function peopleList(store, member) {
  const saved = store.settings.people || [];
  const map = new Map();
  const put = (name, more) => { const k = name.trim().toLowerCase(); if (k) map.set(k, { name: name.trim(), ...map.get(k), ...more }); };
  for (const p of saved) put(p.name, { group: p.group || null, account: p.account || null, saved: true });
  for (const a of store.accounts) {
    const linked = [...map.values()].find((p) => p.account === a.account_id);
    if (linked) put(linked.name, { me: a.is_me });
    else put(a.label, { account: a.account_id, me: a.is_me });
  }
  for (const t of store.tasks) if (t.owner) { const k = t.owner.trim().toLowerCase(); if (!map.has(k)) put(t.owner, {}); }
  const open = (p) => store.tasks.filter((t) => t.status !== 'Done' && t.owner && t.owner.trim().toLowerCase() === p.name.toLowerCase());
  return [...map.values()].map((p) => ({ ...p, open: open(p) }))
    .sort((a, b) => Number(b.me || 0) - Number(a.me || 0) || b.open.length - a.open.length || a.name.localeCompare(b.name));
}
export const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
export const initials = (n) => n.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
