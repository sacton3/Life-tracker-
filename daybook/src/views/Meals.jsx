import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { DAYS, addDays, dayNum, dow, longDate, monthDay, sunday, timeLabel, today } from '../lib/dates.js';
import { Ck, F, Fs, Head, Ic, Seg, Sel, Sheet } from '../ui.jsx';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const when = (m) => `${m.prep_days_before === 0 ? 'Same day' : m.prep_days_before === 1 ? 'Night before' : `${m.prep_days_before} days before`}${m.prep_time ? ', ' + timeLabel(m.prep_time) : ''}`;

// Breakfast and dinner, Sunday to Saturday. One plan for the house.
export default function Meals(ctx) {
  const { store, editMeal } = ctx;
  const [start, setStart] = useState(sunday(today()));
  const t = today(), days = DAYS.map((_, i) => addDays(start, i));
  const get = (d, meal) => store.meals.find((m) => m.date === d && m.meal === meal);
  const needs = (m) => (m ? store.needs.filter((n) => n.meal_id === m.id) : []);
  const week = days.flatMap((d) => ['breakfast', 'dinner'].flatMap((k) => { const m = get(d, k); return m ? needs(m).map((n) => ({ n, m })) : []; }));
  const left = week.filter((x) => !x.n.have).length;
  const tick = (n, v) => store.act(() => db.tickNeed(n, v), ['needs']);
  const open = (d, meal) => editMeal(get(d, meal) || { date: d, meal });

  const Cell = ({ d, meal }) => {
    const m = get(d, meal), list = needs(m);
    return (
      <div className={'dy ' + (meal === 'breakfast' ? 'b ' : '') + (d === t ? 'now' : '')}>
        {meal === 'breakfast' && <div className="dn">{DAYS[dow(d)]} {dayNum(d)}</div>}
        <button type="button" className="nm" aria-label={`${DAYS[dow(d)]} ${meal}: ${m?.name || 'not planned'}`} onClick={() => open(d, meal)}>{m?.name || <span className="q"><Ic n="plus" />Plan it</span>}</button>
        {m?.notes && <p className="nt">{m.notes}</p>}
        {list.length > 0 && <div className="nd"><small>Need</small>{list.map((n) => <div key={n.id}><Ck on={n.have} label={`Have ${n.item}`} onClick={(v) => tick(n, v)} /><span className={n.have ? 'got' : ''}>{n.item}</span></div>)}</div>}
        {m?.prep_title && <div className="pp"><small>Prep</small><b>{m.prep_title}</b><small>{when(m)}</small></div>}
      </div>
    );
  };
  const Line = ({ d, meal, label }) => {
    const m = get(d, meal), miss = needs(m).filter((n) => !n.have);
    return (
      <button type="button" className="ml" onClick={() => open(d, meal)}>
        <small>{label}</small><b>{m?.name || <span className="q">Plan it</span>}</b>
        {m?.notes && <small className="s nt">{m.notes}</small>}
        {miss.length > 0 && <small className="s">Need {miss.map((n) => n.item).join(', ').toLowerCase()}</small>}
        {m?.prep_title && <small className="s">Prep: {lower(m.prep_title)}, {lower(when(m))}</small>}
      </button>
    );
  };

  return (
    <>
      <Head title="Meals" sub={`${monthDay(start)} to ${monthDay(days[6])}${left ? `, ${left} to buy` : ''}`}>
        <div className="wkn"><button className="bt" aria-label="Week before" onClick={() => setStart(addDays(start, -7))}><Ic n="l" /></button><button className="bt" onClick={() => setStart(sunday(t))}>This week</button><button className="bt" aria-label="Week after" onClick={() => setStart(addDays(start, 7))}><Ic n="r" /></button></div>
      </Head>
      <div className="only-wide">
        <div className="wkh"><h2>Breakfast</h2><small>Stays in the app unless you add one to a calendar</small></div>
        <div className="wk w1">{days.map((d) => <Cell key={d} d={d} meal="breakfast" />)}</div>
        <div className="wkh"><h2>Dinner</h2><small>Goes on the Dinners calendar</small></div>
        <div className="wk">{days.map((d) => <Cell key={d} d={d} meal="dinner" />)}</div>
      </div>
      <div className="only-slim ls">{days.map((d) => (
        <div key={d} className={'dl' + (d === t ? ' now' : '')}><div className="dd">{DAYS[dow(d)]}<b>{dayNum(d)}</b></div><div><Line d={d} meal="breakfast" label="Breakfast" /><Line d={d} meal="dinner" label="Dinner" /></div></div>
      ))}</div>
      <div className="pan shopw"><h2>Shopping for the week {week.length > 0 && <em>{left} left of {week.length}</em>}</h2>
        {week.length ? <div className="sp">{week.map(({ n, m }) => <div key={n.id} className="it"><Ck on={n.have} label={`Have ${n.item}`} onClick={(v) => tick(n, v)} /><span className={n.have ? 'got' : ''}>{n.item}</span><small>{DAYS[dow(m.date)]} {m.meal}</small></div>)}</div> : <p className="q">Nothing missing for this week.</p>}
        <a className="morel" href="#/shopping">Open the shopping list</a>
      </div>
    </>
  );
}

export function MealSheet({ meal, close, store }) {
  const fresh = (date, kind) => {
    const m = store.meals.find((x) => x.date === date && x.meal === kind);
    return { m: { name: '', notes: '', prep_title: '', prep_days_before: 1, prep_time: '20:00', prep_calendar: false, calendar_key: null, ...(m || {}), date, meal: kind }, needs: m ? store.needs.filter((n) => n.meal_id === m.id).map((n) => ({ ...n })) : [] };
  };
  const [{ m, needs }, setAll] = useState(() => fresh(meal.date, meal.meal));
  const [item, setItem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (x) => setAll((o) => ({ ...o, m: { ...o.m, ...x } }));
  const setNeeds = (f) => setAll((o) => ({ ...o, needs: f(o.needs) }));
  const dinner = m.meal === 'dinner';
  const prep = Boolean(m.prep_title) || m.showPrep;
  const taken = store.meals.find((x) => x.date === m.date && x.meal === m.meal && x.id !== m.id && x.name);
  const before = [...new Set(store.meals.filter((x) => x.meal === m.meal && x.name).map((x) => x.name))].sort();
  const addItem = () => { const v = item.trim(); if (v) { setNeeds((n) => [...n, { item: v, have: false, k: Math.random() }]); setItem(''); } };
  const extra = item.trim() ? [{ item: item.trim(), have: false }] : [];

  async function save() {
    if (busy) return;
    if (taken) { store.say(`${longDate(m.date)} already has a ${m.meal}. Pick another day, or open that one to change it.`, true); return; }
    setBusy(true);
    const { showPrep, ...row } = m;
    const clean = { ...row, name: row.name.trim(), notes: row.notes?.trim() || null, prep_title: row.prep_title?.trim() || null, prep_time: row.prep_time || null };
    const ok = await store.act(() => db.saveMeal(clean, [...needs, ...extra]), ['meals', 'needs', 'tasks', 'entries', 'viewers']);
    setBusy(false);
    if (ok) close();
  }
  async function clear() { if (await store.act(() => db.deleteMeal(m), ['meals', 'needs', 'tasks', 'entries'], `${dinner ? 'Dinner' : 'Breakfast'} cleared.`)) close(); }
  const cal = store.calendars.find((c) => c.key === (dinner ? 'dinners' : m.calendar_key));
  const prepDay = addDays(m.date, -m.prep_days_before);

  return (
    <Sheet title={longDate(m.date)} close={close} onSubmit={save} action={<button className="bt p" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}>
      <Seg label="Which meal" className="full" value={m.meal} options={[['breakfast', 'Breakfast'], ['dinner', 'Dinner']]} onChange={(k) => setAll(fresh(m.date, k))} />
      <div className="fm">
        <F label={dinner ? 'Dinner' : 'Breakfast'} wide><input type="text" list="meal-names" autoFocus={!m.id} value={m.name} placeholder={dinner ? 'What’s for dinner?' : 'What’s for breakfast?'} onChange={(e) => set({ name: e.target.value })} /></F>
        <datalist id="meal-names">{before.map((n) => <option key={n} value={n} />)}</datalist>
        <F label="Notes" wide><textarea rows={3} value={m.notes || ''} placeholder={dinner ? 'Who’s coming, which recipe, how long it takes' : ''} onChange={(e) => set({ notes: e.target.value })} /></F>
        <Fs label="What we’re missing" wide>
          <div className="ls">
            {needs.map((n, i) => (
              <div className="opt" key={n.id || n.k}><Ck on={n.have} label={`Have ${n.item}`} onClick={(v) => setNeeds((l) => l.map((x, j) => (j === i ? { ...x, have: v } : x)))} /><span className={n.have ? 'got' : ''}>{n.item}</span><button type="button" className="ib" aria-label={`Remove ${n.item}`} onClick={() => setNeeds((l) => l.filter((_, j) => j !== i))}><Ic n="x" /></button></div>
            ))}
            <div className="opt addi"><Ic n="plus" /><input type="text" aria-label="Add an item" placeholder="Add an item" value={item} onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }} />{item.trim() && <button type="button" className="tx" onClick={addItem}>Add</button>}</div>
          </div>
          <p className="hint"><Ic n="cart" />These go on the one shopping list until they’re ticked.</p>
        </Fs>
        {prep ? (
          <Fs label="Prep step" wide boxed>
            <input type="text" aria-label="Prep step" placeholder="Thaw chicken" value={m.prep_title || ''} onChange={(e) => set({ prep_title: e.target.value, showPrep: true })} />
            <div className="two" style={{ marginTop: 8 }}>
              <Sel aria-label="Which day" value={m.prep_days_before} onChange={(v) => set({ prep_days_before: Number(v) })}><option value={0}>Same day</option><option value={1}>Night before</option><option value={2}>2 days before</option><option value={3}>3 days before</option></Sel>
              <input type="time" aria-label="What time" value={(m.prep_time || '').slice(0, 5)} onChange={(e) => set({ prep_time: e.target.value })} />
            </div>
            <p className="hint"><Ic n="sun" />Shows up as a home task on {longDate(prepDay)}.</p>
            <label className="cb"><input type="checkbox" checked={m.prep_calendar} onChange={(e) => set({ prep_calendar: e.target.checked })} />Also put it on the Home tasks calendar</label>
            <button type="button" className="tx" onClick={() => set({ prep_title: '', prep_calendar: false, showPrep: false })}>Remove the prep step</button>
          </Fs>
        ) : <div className="w btns"><button type="button" className="bt" onClick={() => set({ showPrep: true, prep_time: m.prep_time || '20:00' })}><Ic n="plus" />Add a prep step</button></div>}
        <Fs label="Calendar" wide>
          <div className="line">
            {cal ? <><i className="dot big" style={{ background: cal.color }} /><span>{cal.name}</span>{!dinner && <button type="button" className="tx" onClick={() => set({ calendar_key: null })}>Take off</button>}</>
              : <><span className="q">Not on a calendar</span><button type="button" className="bt" onClick={() => set({ calendar_key: 'dinners' })}><Ic n="cal" />Add to calendar</button></>}
          </div>
        </Fs>
        {m.id && <><F label="Move to another day" wide><input type="date" value={m.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></F><div className="w btns"><button type="button" className="bt" onClick={clear}>Clear this {m.meal}</button></div></>}
      </div>
    </Sheet>
  );
}
