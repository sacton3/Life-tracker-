import React, { useEffect, useRef, useState } from 'react';
import { db } from '../lib/db.js';
import { addDays, dow, dayDate, stamp, timeLabel, today } from '../lib/dates.js';
import { nextRepeat, repeatLabel } from '../lib/repeat.js';
import { same } from '../lib/people.js';
import { Av, Ck, F, Fs, Ic, Seg, Sel, Sheet } from '../ui.jsx';
import { accountName, calOf, isMine, mealFor, ruleOf, viewersOf } from './TaskRow.jsx';

const FIELD = { title: 'Title', status: 'Status', due_date: 'Due', due_time: 'Time', priority: 'Priority', owner: 'Assigned to', project_id: 'Project', notes: 'Notes', department: 'Department', space: 'Work or home', show_on_screen: 'Room screen', shopping: 'Shopping', link: 'Link', recurring_id: 'Repeat' };
const blank = (v) => (v === '' || v === undefined ? null : v);

export default function TaskSheet({ task, close, store, member, isOwner, depts, people, person, edit }) {
  const isNew = !task.id;
  const mine = isNew || isMine(task, member);
  const [t, setT] = useState({ status: 'To Do', title: '', ...task });
  const [rule, setRule] = useState(() => (isNew ? null : ruleOf(store, task)));
  const [cal, setCal] = useState(() => (isNew ? null : calOf(store, task)?.key || null));
  const [seen, setSeen] = useState(() => new Set(isNew ? [] : viewersOf(store, task)));
  const [picking, setPicking] = useState(false);
  const [full, setFull] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState([]);
  const start = useRef({ rule: JSON.stringify(rule), cal, seen: [...seen] }).current;
  const set = (p) => setT((x) => ({ ...x, ...p }));
  const ro = !isOwner;
  const meal = !isNew && mealFor(store, task);
  const td = today();

  useEffect(() => { if (!isNew && mine) db.history(task).then(setHistory).catch(() => {}); }, []);

  async function save() {
    if (!t.title.trim() || busy) return;
    if ((rule || cal) && !t.due_date) { store.say(rule ? 'Pick a due date so it knows when to repeat.' : 'Pick a due date so it can go on the calendar.', true); return; }
    setBusy(true);
    const row = { ...t, title: t.title.trim() };
    for (const k of ['due_date', 'due_time', 'project_id', 'priority', 'department', 'owner', 'link', 'notes']) row[k] = blank(row[k]);
    if (row.owner) row.owner = row.owner.trim();
    if (row.space === 'home') row.department = null;
    if (!row.due_date) row.due_time = null;
    // Ticking goes through its own step, so a repeating task makes its next one.
    const flip = !isNew && (task.status === 'Done') !== (row.status === 'Done');
    const makeDone = row.status === 'Done';
    if (flip) row.status = task.status;
    const ok = await store.act(async () => {
      const saved = await db.saveTask(row);
      const me = { ...saved, account_id: saved.account_id || member.account_id };
      if (mine && JSON.stringify(rule) !== start.rule) await db.setRepeat(me, rule);
      if (mine) {
        for (const a of store.accounts) {
          if (a.account_id === me.account_id) continue;
          if (seen.has(a.account_id) !== start.seen.includes(a.account_id)) await db.setVisible(me, a.account_id, seen.has(a.account_id));
        }
      }
      if (cal !== start.cal) await db.setCalendar(me, cal);
      if (flip) return (await db.tick(me, makeDone)) || true;
      return true;
    }, ['tasks', 'projects', 'shopping', 'viewers', 'entries', 'recurring', 'rules', 'settings'], (r) => (r?.next_due ? `Done. The next one is ${dayDate(r.next_due)}.` : isNew ? 'Added.' : null));
    setBusy(false);
    if (ok) close();
  }
  async function toInbox() {
    if (!t.title.trim()) return;
    if (await store.act(() => db.addInbox(t.title.trim(), t.space), ['inbox'], 'Saved to the inbox.')) close();
  }
  async function hide() { if (await store.act(() => db.setVisible(task, member.account_id, false), ['viewers', 'tasks'], 'You no longer see that task.')) close(); }
  async function archive() { if (await store.act(() => db.archiveTask(task), ['tasks', 'projects', 'shopping'], 'Archived.')) close(); }

  const projects = store.projects.filter((p) => p.space === t.space && (t.space === 'home' || !depts || !t.department || !p.department || p.department === t.department));
  const calRow = store.calendars.find((c) => c.key === cal);
  const suggested = t.space === 'home' ? 'home' : 'work';

  return (
    <Sheet title={isNew ? 'New task' : t.space === 'work' ? t.id : 'Home task'} close={close} onSubmit={save} action={isOwner && <button className="bt p" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}>
      {!mine && <p className="hint"><Ic n="eye" />{accountName(store, task.account_id)} made this one and shared it with you.</p>}
      {meal && <p className="hint"><Ic n="fork" />This is the prep step for {meal.name}. Change its day in Meals.</p>}
      <div className="fm">
        <F label="Title" wide><input type="text" required autoFocus={isNew} readOnly={ro} value={t.title} placeholder={isNew ? 'What needs doing?' : ''} onChange={(e) => set({ title: e.target.value })} /></F>
        {isNew && (
          <Fs label="For" wide>
            <Seg label="Work or home" value={t.space === 'home' ? 'home' : t.department || 'work'} onChange={(v) => set(v === 'home' ? { space: 'home', department: null, project_id: null } : { space: 'work', department: v === 'work' ? null : v, project_id: null })}
              options={depts ? [['RMA', 'RMA'], ['R&D', 'R&D'], ['home', 'Home']] : [['work', 'Work'], ['home', 'Home']]} />
          </Fs>
        )}
        {!isNew && <F label="Status"><Sel value={t.status} disabled={ro} onChange={(v) => set({ status: v })}>{['To Do', 'In Progress', 'Blocked', 'Done'].map((s) => <option key={s}>{s}</option>)}</Sel></F>}
        {full && <F label="Priority"><Sel value={t.priority} disabled={ro} onChange={(v) => set({ priority: v })}><option value="">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></Sel></F>}
        <F label="Due"><input type="date" readOnly={ro} value={t.due_date || ''} onChange={(e) => set({ due_date: e.target.value })} /></F>
        <F label="Time"><input type="time" readOnly={ro} disabled={!t.due_date} value={(t.due_time || '').slice(0, 5)} onChange={(e) => set({ due_time: e.target.value })} /></F>
        {isNew && <div className="f w quick">{[[td, 'Today'], [addDays(td, 1), 'Tomorrow'], [addDays(td, 7), 'In a week'], ['', 'No date']].map(([v, l]) => <button type="button" key={l} className="chip" aria-pressed={(t.due_date || '') === v} onClick={() => set({ due_date: v })}>{l}</button>)}</div>}
        {full && !isNew && t.space === 'work' && mine && depts && <F label="Department"><Sel value={t.department} disabled={ro} onChange={(v) => set({ department: v })}><option value="">None</option><option>RMA</option><option value="R&D">R&amp;D</option></Sel></F>}
        {full && mine && <F label="Project" wide={isNew || t.space === 'home' || !depts}><Sel value={t.project_id} disabled={ro} onChange={(v) => set({ project_id: v })}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Sel></F>}
        <Assign t={t} set={set} people={people} person={person} ro={ro} store={store} />

        {full ? (
          <>
            {mine && !meal && <Repeat t={t} rule={rule} setRule={setRule} ro={ro} />}
            {store.calendars.length > 0 && (
              <Fs label="Calendar" wide boxed>
                {calRow ? (
                  <div className="line"><i className="dot big" style={{ background: calRow.color }} /><span>{calRow.name}{t.due_time ? `, ${timeLabel(t.due_time)}` : ', all day'}</span>{!ro && <button type="button" className="tx" onClick={() => setCal(null)}>Take off</button>}</div>
                ) : picking ? (
                  <div className="ls">{store.calendars.map((c) => (
                    <button type="button" key={c.key} className="opt" disabled={c.access === 'read'} onClick={() => { setCal(c.key); setPicking(false); }}>
                      <i className="dot big" style={{ background: c.color }} /><span>{c.name}{c.access === 'read' ? <small>View only</small> : c.key === suggested && <small>Suggested for {t.space === 'home' ? 'home' : 'work'}</small>}</span></button>
                  ))}</div>
                ) : (
                  <div className="line"><span className="q">Not on a calendar</span>{!ro && <button type="button" className="bt p" onClick={() => setPicking(true)}><Ic n="cal" />Add to calendar</button>}</div>
                )}
                {calRow && <p className="hint"><Ic n="cal" />{store.agenda.state === 'on' ? 'In step with Google Calendar.' : 'Google Calendar isn’t connected yet, so this shows only in the app for now.'}</p>}
              </Fs>
            )}
            {store.accounts.length > 1 && (
              <Fs label="Can see this task" wide boxed>
                <div className="ls">{store.accounts.map((a) => {
                  const maker = isNew ? a.is_me : a.account_id === task.account_id;
                  const on = maker || seen.has(a.account_id);
                  const name = person(a.label) || { name: a.label, account: a.account_id };
                  const flipIt = () => setSeen((s) => { const n = new Set(s); if (on) n.delete(a.account_id); else n.add(a.account_id); return n; });
                  return (
                    <div key={a.account_id} className="opt"><Av p={{ ...name, account: a.account_id }} /><span>{a.label}{a.is_me ? ' (you)' : ''}<small>{maker ? 'Made this task' : on ? 'Can see and update it' : 'Can’t see it'}</small></span>
                      {mine && !maker && !ro ? <Ck on={on} label={`${a.label} can see this task`} onClick={flipIt} /> : <Ck on={on} />}</div>
                  );
                })}</div>
                <p className="hint"><Ic n="eye" />{mine ? 'Tick a person to share it. Sharing never puts it on a calendar.' : 'Only the person who made it can change this.'}</p>
              </Fs>
            )}
            <F label="Notes" wide><textarea rows={3} readOnly={ro} value={t.notes || ''} onChange={(e) => set({ notes: e.target.value })} /></F>
            <F label="Link" wide><input type="text" inputMode="url" readOnly={ro} value={t.link || ''} onChange={(e) => set({ link: e.target.value })} /></F>
            {t.link && /^https?:\/\//.test(t.link) && <a className="w lk" href={t.link} target="_blank" rel="noreferrer"><Ic n="link" />Open the link</a>}
            <label className="w cb"><input type="checkbox" checked={Boolean(t.show_on_screen)} disabled={ro} onChange={(e) => set({ show_on_screen: e.target.checked })} />Show on the room screen</label>
            <label className="w cb"><input type="checkbox" checked={t.shopping !== false} disabled={ro} onChange={(e) => set({ shopping: e.target.checked ? null : false })} />Put it on the shopping list when it starts with buy, get or order</label>
          </>
        ) : (
          <div className="w btns"><button type="button" className="bt" onClick={() => setFull(true)}>Repeat, calendar, sharing and more</button><button type="button" className="bt" onClick={toInbox}>Save to the inbox</button></div>
        )}
        {!isNew && isOwner && (mine ? <div className="w btns"><button type="button" className="bt" onClick={archive}>Archive this task</button></div>
          : <div className="w btns"><button type="button" className="bt" onClick={hide}>Stop seeing this task</button></div>)}
        {history.length > 0 && (
          <details className="w hist"><summary>History</summary>
            {history.map((h) => <div key={h.id}><b>{stamp(h.at)}</b> {h.actor.split('@')[0]} {h.action === 'insert' ? 'made it' : h.action === 'delete' ? 'deleted it' : `changed ${(FIELD[h.field] || h.field).toLowerCase()} from ${h.old_value || 'nothing'} to ${h.new_value || 'nothing'}`}</div>)}
          </details>
        )}
      </div>
    </Sheet>
  );
}

// Type any name. Someone new can be added on the spot, with no account.
function Assign({ t, set, people, person, ro, store }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const cur = t.owner && (person(t.owner) || { name: t.owner });
  const list = people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const exact = people.some((p) => same(p.name, q));
  const pick = (name) => { set({ owner: name }); setOpen(false); setQ(''); };
  async function addNew() {
    const name = q.trim();
    const saved = store.settings.people || [];
    await store.act(() => db.saveSetting('people', [...saved, { name, group: t.space === 'home' ? 'Home' : t.department || null }]), ['settings']);
    pick(name);
  }
  if (!open) {
    return <Fs label="Assigned to" wide><button type="button" className="in1" disabled={ro} onClick={() => setOpen(true)}>{cur ? <><Av p={cur} />{cur.name}</> : <span className="q">No one yet</span>}<Ic n="dn" /></button></Fs>;
  }
  return (
    <Fs label="Assigned to" wide>
      <input type="text" autoFocus aria-label="Type a name" placeholder="Type a name" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (list[0] && q) pick(list[0].name); else if (q.trim()) addNew(); } if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }} />
      <div className="ls pick">
        {q.trim() && !exact && <button type="button" className="opt on" onClick={addNew}><Av name={q} /><span><b>Add {q.trim()}</b><small>Name only, no login needed</small></span><Ic n="plus" /></button>}
        {!q && t.owner && <button type="button" className="opt" onClick={() => pick(null)}><span className="q">No one</span></button>}
        {list.map((p) => <button type="button" key={p.name} className="opt" onClick={() => pick(p.name)}><Av p={p} /><span>{p.name}<small>{p.me ? 'You' : p.account ? 'Has an account' : 'Name only'}, {p.open.length} open</small></span></button>)}
      </div>
    </Fs>
  );
}

function Repeat({ t, rule, setRule, ro }) {
  const base = t.due_date || today();
  const value = !rule ? '' : rule.every === 1 && ['day', 'week', 'month', 'year'].includes(rule.unit) ? rule.unit : 'custom';
  const [custom, setCustom] = useState(value === 'custom');
  const pick = (v) => {
    setCustom(v === 'custom');
    if (!v) setRule(null);
    else if (v === 'custom') setRule({ days: [], until: null, ...rule, every: rule?.every > 1 ? rule.every : 2, unit: rule?.unit || 'week' });
    else setRule({ until: rule?.until || null, every: 1, unit: v, days: v === 'week' ? (rule?.days?.length ? rule.days : [dow(base)]) : [] });
  };
  const days = rule?.days || [];
  const next = rule && t.due_date ? nextRepeat(t.due_date, rule.every, rule.unit, days) : null;
  return (
    <Fs label="Repeat" wide boxed>
      <div className="two">
        <Sel aria-label="How often" value={custom ? 'custom' : value} disabled={ro} onChange={pick}><option value="">Doesn’t repeat</option><option value="day">Every day</option><option value="week">Every week</option><option value="month">Every month</option><option value="year">Every year</option><option value="custom">Something else</option></Sel>
        {rule && <label className="until"><span>Ends</span><input type="date" aria-label="End date" readOnly={ro} min={base} value={rule.until || ''} onChange={(e) => setRule({ ...rule, until: e.target.value || null })} /></label>}
      </div>
      {rule && custom && (
        <div className="two" style={{ marginTop: 8 }}>
          <input type="number" min="1" max="99" aria-label="Every how many" value={rule.every} onChange={(e) => setRule({ ...rule, every: Math.max(1, Number(e.target.value) || 1) })} />
          <Sel aria-label="Unit" value={rule.unit} onChange={(v) => setRule({ ...rule, unit: v, days: v === 'week' ? days : [] })}><option value="day">days</option><option value="week">weeks</option><option value="month">months</option><option value="year">years</option></Sel>
        </div>
      )}
      {rule?.unit === 'week' && (
        <div className="days">{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => (
          <button type="button" key={d} aria-label={d} aria-pressed={days.includes(i)} disabled={ro} onClick={() => setRule({ ...rule, days: days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort() })}>{d[0]}</button>
        ))}</div>
      )}
      {rule && <p className="hint"><Ic n="re" />{!next ? 'Pick a due date to start from.' : rule.until && next > rule.until ? 'This is the last one.' : `${repeatLabel(rule)}. Tick this one and ${dayDate(next)} shows up by itself.`}</p>}
    </Fs>
  );
}
