import React, { useCallback, useEffect, useState } from 'react';
import { db } from '../lib/db.js';
import { told } from '../lib/google.js';
import { sunTimes } from '../lib/sun.js';
import { stamp } from '../lib/dates.js';
import { Ck, F, Head, Ic, Seg, Shape } from '../ui.jsx';

const LOOKS = [['day', 'Daybook'], ['dark', 'Dark'], ['bau', 'Bauhaus']];

export default function Settings(ctx) {
  const { id: arg, store, prefs, setPrefs, isOwner, member, user, inHouse, playIntro, depts, setSide, side } = ctx;
  const { sunset } = sunTimes();
  const [words, setWords] = useState('');
  useEffect(() => { setWords((store.settings.shopping_words || []).join(', ')); }, [store.settings.shopping_words]);
  const me = store.accounts.find((a) => a.is_me);
  const [name, setName] = useState('');
  useEffect(() => { if (me) setName(me.label); }, [me?.label]);
  const room = store.settings.room?.spaces || ['home'];
  const roomKey = room.length > 1 ? 'both' : room[0];
  return (
    <>
      <Head title="Settings" sub={`Signed in as ${user.email}`} />
      <nav className="menu" aria-label="More pages">
        {[['people', 'People', 'ppl'], inHouse && ['meals', 'Meals', 'fork'], ['projects', 'Projects', 'proj'], ['inbox', 'Inbox', 'inbox'], ['reports', 'Reports', 'rep'], ['room', 'Room screen', 'room']].filter(Boolean)
          .map(([k, l, i]) => <a key={k} href={'#/' + k} onClick={() => { if (k === 'meals' && side !== 'home' && side !== 'all') setSide('home'); }}><Ic n={i} />{l}</a>)}
      </nav>

      <section className="sec"><h2>Look, on this device</h2>
        {[['work', depts ? 'Work screens' : 'Work screen'], ['home', 'Home screen']].map(([k, l]) => (
          <div key={k} className="lkr"><span>{l}</span><div className="looks" role="group" aria-label={l}>{LOOKS.map(([v, n]) => (
            <button type="button" key={v} className={'lk2 v-' + v + ' s-' + k} aria-pressed={prefs.looks[k] === v} onClick={() => setPrefs({ looks: { ...prefs.looks, [k]: v } })}>
              <span className="pv" aria-hidden="true">{v === 'bau' ? <><Shape k="c" /><Shape k="t" /><Shape k="s" /></> : <><b>28</b><i /><i /></>}</span>{n}</button>
          ))}</div></div>
        ))}
        <div className="ls">
          <div className="opt"><span>Daybook goes dark after sunset<small>Today about {sunset.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}</small></span><Ck on={prefs.dusk} label="Go dark after sunset" onClick={(v) => setPrefs({ dusk: v })} /></div>
          <div className="opt"><span>Play the opening once a day</span><button type="button" className="tx" onClick={playIntro}>Play it now</button><Ck on={prefs.intro} label="Play the opening once a day" onClick={(v) => setPrefs({ intro: v })} /></div>
        </div>
      </section>

      {store.calendars.length > 0 && <Google store={store} admin={member.is_admin} said={told(arg)} good={arg === 'google-ok'} />}

      <section className="sec"><h2>Room screen</h2>
        <div className="line"><Seg label="What the room screen shows" value={roomKey} onChange={(v) => store.act(() => db.saveSetting('room', { ...store.settings.room, spaces: v === 'both' ? ['home', 'work'] : [v] }), ['settings'])} options={[['home', 'Home'], ['work', 'Work'], ['both', 'Both']]} /><a className="bt" href="#/room">Open it</a></div>
      </section>

      {isOwner && (
        <section className="sec"><h2>Shopping words</h2>
          <p className="q">A task that starts with one of these also goes on the shopping list.</p>
          <form className="tools" onSubmit={(e) => { e.preventDefault(); store.act(() => db.saveSetting('shopping_words', words.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean)), ['settings'], 'Saved.'); }}>
            <input type="text" aria-label="Shopping words" value={words} onChange={(e) => setWords(e.target.value)} /><button className="bt">Save</button></form>
        </section>
      )}

      {member.is_admin && <Users store={store} />}

      <section className="sec"><h2>Your account</h2>
        {me && <form className="tools" onSubmit={(e) => { e.preventDefault(); store.act(() => db.setMyName(name), ['accounts'], 'Saved.'); }}><label className="inl">Name others see<input type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="bt">Save</button></form>}
        <Password store={store} />
        <div className="btns"><button className="bt" onClick={() => db.signOut()}>Sign out</button></div>
      </section>
    </>
  );
}

function Google({ store, admin, said, good }) {
  const [busy, setBusy] = useState(false);
  const { state, ready } = store.agenda;
  const [ids, setIds] = useState(null);
  const [edit, setEdit] = useState(false);
  useEffect(() => { if (admin) db.googleCalendars().then((r) => setIds(Object.fromEntries(r.map((x) => [x.key, x.google_id || ''])))).catch(() => {}); }, [admin]);
  const on = state === 'on';
  // Google's own page opens for the sign-in. In the phone app it opens in the browser.
  async function connect() {
    setBusy(true);
    const r = await store.act(() => db.connectGoogle(), null);
    setBusy(false);
    if (r?.url) window.location.assign(r.url);
  }
  async function save() {
    const ok = await store.act(async () => { for (const [k, v] of Object.entries(ids)) await db.setGoogleCalendar(k, v); }, null, 'Saved.');
    if (ok) { setEdit(false); store.sync(100); }
  }
  return (
    <section className="sec"><h2>Google calendars</h2>
      <div className="ls">{store.calendars.map((c) => (
        <div className="opt" key={c.key}><i className="dot big" style={{ background: c.color }} />
          {edit ? <label className="inl grow">{c.name}<input type="text" placeholder="Calendar ID from Google" value={ids[c.key] || ''} onChange={(e) => setIds({ ...ids, [c.key]: e.target.value })} /></label>
            : <span>{c.name}<small>{c.access === 'write' ? 'Read and write' : 'View only'}{ids && !ids[c.key] ? ', not linked yet' : ''}</small></span>}
        </div>
      ))}</div>
      {said && <p className={good ? 'hint' : 'bad'} role="status">{good && <Ic n="cal" />}{said}</p>}
      <p className="hint"><Ic n="cal" />{on ? 'In step with Google Calendar.' : state === 'lost' ? 'The Google sign-in has ended. Connect again, and everything kept here goes across.' : 'Not connected yet. Things you put on a calendar are kept here and go across once it is.'}</p>
      {admin && !on && ready === false && <p className="hint">First add the two codes from Google in Supabase.</p>}
      {store.agenda.error && admin && on && <p className="bad">{store.agenda.error}</p>}
      {admin && ids && <div className="btns">{!on && !edit && <button className="bt p" disabled={busy || !ready} onClick={connect}>{busy ? 'Opening Google…' : 'Connect Google'}</button>}{edit ? <><button className="bt p" onClick={save}>Save</button><button className="bt" onClick={() => setEdit(false)}>Cancel</button></> : <button className="bt" onClick={() => setEdit(true)}>Link the calendars</button>}{on && <><button className="bt" onClick={() => store.sync(0)}>Sync now</button><button className="bt" onClick={async () => { await store.act(() => db.disconnectGoogle(), null, 'Google is disconnected. What’s already on your calendars stays there.'); store.sync(0); }}>Disconnect</button></>}</div>}
    </section>
  );
}

// Admin only: add, list and remove accounts, and say who shares the meal plan.
function Users({ store }) {
  const [users, setUsers] = useState(null);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [sure, setSure] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => db.users({ action: 'list' }).then((r) => setUsers(r.users)).catch((e) => setMsg(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function run(body, text) { setMsg(''); try { const r = await db.users(body); setMsg(text(r)); setSure(null); load(); store.reload(['accounts']); return true; } catch (e) { setMsg(e.message); return false; } }
  async function add(e) {
    e.preventDefault();
    if (await run({ action: 'create', email, password: pw || undefined }, (r) => (r.invited ? `Invite sent to ${r.created}.` : `${r.created} can sign in now.`))) { setEmail(''); setPw(''); }
  }
  return (
    <section className="sec"><h2>Accounts</h2>
      <p className="q">Each account has its own private lists. Others see a task only when it’s shared with them.</p>
      <div className="ls">{(users || []).map((u) => {
        const a = store.accounts.find((x) => x.account_id === u.id);
        return (
          <div key={u.id} className="opt us"><span>{a?.label || u.email}<small>{u.email}{u.is_admin ? ', admin' : ''}. {u.last_sign_in_at ? 'Last signed in ' + stamp(u.last_sign_in_at) : 'Hasn’t signed in yet'}</small></span>
            {a && <label className="cb"><input type="checkbox" checked={a.in_house} onChange={(e) => store.act(() => db.setInHouse(u.id, e.target.checked), ['accounts'])} />Shares meals and home shopping</label>}
            {!u.is_me && (sure === u.id ? <span className="btns"><span className="late">Delete the account and all its tasks?</span><button className="bt" onClick={() => run({ action: 'delete', user_id: u.id }, () => `${u.email} was removed.`)}>Delete</button><button className="bt p" onClick={() => setSure(null)}>Keep</button></span> : <button className="tx" onClick={() => setSure(u.id)}>Remove</button>)}
          </div>
        );
      })}</div>
      <form className="fm" onSubmit={add} style={{ marginTop: 14 }}>
        <F label="Email for a new account"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></F>
        <F label="Starting password, or leave empty to email an invite"><input type="password" minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></F>
        <div className="w btns"><button className="bt">{pw ? 'Add account' : 'Send invite'}</button></div>
      </form>
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  );
}

function Password({ store }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  async function save(e) {
    e.preventDefault();
    if (pw.length < 8) { store.say('Use at least 8 characters.', true); return; }
    if (pw !== again) { store.say('The two passwords don’t match.', true); return; }
    if (await store.act(() => db.setPassword(pw), null, 'Password saved.')) { setOpen(false); setPw(''); setAgain(''); }
  }
  if (!open) return <div className="btns"><button className="bt" onClick={() => setOpen(true)}>Set a new password</button></div>;
  return (
    <form className="fm" onSubmit={save}>
      <F label="New password"><input type="password" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></F>
      <F label="Type it again"><input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></F>
      <div className="w btns"><button className="bt p">Save password</button><button type="button" className="bt" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}
