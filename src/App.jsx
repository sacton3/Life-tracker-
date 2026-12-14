import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabase.js';
import { useStore } from './lib/store.js';
import { usePrefs, useHashRoute } from './lib/prefs.js';
import { applyTheme, pickTheme } from './lib/themes.js';
import SignIn from './views/SignIn.jsx';
import Today from './views/Today.jsx';
import Lists from './views/Lists.jsx';
import Projects, { ProjectDetail } from './views/Projects.jsx';
import Shopping from './views/Shopping.jsx';
import Inbox from './views/Inbox.jsx';
import Settings from './views/Settings.jsx';
import Room from './views/Room.jsx';
import TaskEditor from './views/TaskEditor.jsx';
import QuickAdd from './views/QuickAdd.jsx';
import Reports from './views/Reports.jsx';
import Logo from './views/Logo.jsx';

const NAV = [
  ['today', 'Today', '☀'],
  ['lists', 'Lists', '☰'],
  ['projects', 'Projects', '▦'],
  ['shopping', 'Shopping', '🛒'],
  ['settings', 'More', '⋯'],
];

export default function App() {
  const [session, setSession] = useState(undefined);
  const [member, setMember] = useState(undefined);
  const [prefs, setPrefs] = usePrefs();
  const route = useHashRoute();
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);

  // Theme follows the device choice, with Night after sunset if turned on.
  useEffect(() => {
    const apply = () => applyTheme(route.startsWith('room') && prefs.roomTheme ? prefs.roomTheme : pickTheme(prefs));
    apply();
    const t = setInterval(apply, 60 * 1000);
    return () => clearInterval(t);
  }, [prefs, route]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const [accessCheck, setAccessCheck] = useState(0);
  useEffect(() => {
    if (!session) { setMember(session === null ? null : undefined); return; }
    supabase.from('members').select('*').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setMember(data || null));
  }, [session, accessCheck]);

  const store = useStore(Boolean(member));

  if (session === undefined) return <div className="main"><p className="sub">Loading…</p></div>;
  if (!session) return <SignIn />;
  if (member === undefined) return <div className="main"><p className="sub">Checking access…</p></div>;
  if (!member) return <NoAccess email={session.user.email} onRetry={() => { setMember(undefined); setAccessCheck((n) => n + 1); }} />;

  const isOwner = member.role === 'owner';
  const ctx = { store, prefs, setPrefs, isOwner, member, edit: setEditing, user: session.user };

  if (route.startsWith('room')) return <Room {...ctx} />;

  const [page, arg] = route.split('/');
  let view;
  if (page === 'lists') view = <Lists {...ctx} />;
  else if (page === 'projects' && arg) view = <ProjectDetail {...ctx} id={decodeURIComponent(arg)} />;
  else if (page === 'projects') view = <Projects {...ctx} />;
  else if (page === 'shopping') view = <Shopping {...ctx} />;
  else if (page === 'inbox') view = <Inbox {...ctx} />;
  else if (page === 'settings') view = <Settings {...ctx} />;
  else if (page === 'reports') view = <Reports {...ctx} />;
  else view = <Today {...ctx} />;

  return (
    <div className={'app' + (member.is_admin ? '' : ' no-dept')}>
      <nav className="rail">
        <div className="brand"><Logo size={34} /> Life Tracker</div>
        {[...NAV.slice(0, 4), ['inbox', 'Inbox', '✉'], ['reports', 'Reports', '▤'], ['settings', 'Settings', '⚙']].map(([key, label, ic]) => (
          <a key={key} href={'#/' + key} className={page === key || (page === '' && key === 'today') ? 'on' : ''}>{ic} {label}</a>
        ))}
        <a href="#/room">▣ Room screen</a>
        <div className="spacer" />
        <SpaceSwitch prefs={prefs} setPrefs={setPrefs} />
      </nav>
      <main className="main">
        {store.error && <div className="block error" style={{ marginBottom: 12 }}>{store.error} <button className="btn small" onClick={() => store.setError(null)}>OK</button></div>}
        <div className="page" key={route + '|' + prefs.space}>{view}</div>
      </main>
      <nav className="tabs">
        {NAV.map(([key, label, ic]) => (
          <a key={key} href={'#/' + key} className={page === key || (page === '' && key === 'today') || (key === 'settings' && ['inbox', 'reports'].includes(page)) ? 'on' : ''}>
            <span className="ic">{ic}</span>{label}
          </a>
        ))}
      </nav>
      {isOwner && <button className="fab" aria-label="Add" onClick={() => setAdding(true)}>+</button>}
      {adding && <QuickAdd {...ctx} close={() => setAdding(false)} />}
      {editing && <TaskEditor {...ctx} task={editing} close={() => setEditing(null)} />}
    </div>
  );
}

export function SpaceSwitch({ prefs, setPrefs }) {
  return (
    <div className="seg" role="group" aria-label="Show work, home or both">
      {[['all', 'All'], ['work', 'Work'], ['home', 'Home']].map(([k, l]) => (
        <button key={k} className={(prefs.space === k ? 'on ' : '') + k} onClick={() => setPrefs({ space: k })}>{l}</button>
      ))}
    </div>
  );
}

function NoAccess({ email, onRetry }) {
  return (
    <div className="main" style={{ maxWidth: 520 }}>
      <h1>Almost in</h1>
      <div className="block stack">
        <p>You're signed in as <b>{email}</b>, but this account hasn't been given access yet.</p>
        <p>Ask Claude (or the owner) to add it, then tap Check again. You stay signed in while you wait.</p>
        <div className="row">
          <button className="btn primary" onClick={onRetry}>Check again</button>
          <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Use another email</button>
        </div>
      </div>
    </div>
  );
}
