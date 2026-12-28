import React, { useEffect, useMemo, useState } from 'react';
import { db } from './lib/db.js';
import { useStore } from './lib/store.js';
import { usePrefs, useHashRoute, go as goTo, lookFor, SIDES, DEPT } from './lib/prefs.js';
import { peopleList, same } from './lib/people.js';
import { today } from './lib/dates.js';
import { Ic, Seg, Shape } from './ui.jsx';
import { Dept, Intro, Logo } from './Logo.jsx';
import SignIn from './views/SignIn.jsx';
import Today from './views/Today.jsx';
import Lists from './views/Lists.jsx';
import Projects, { ProjectDetail } from './views/Projects.jsx';
import Meals, { MealSheet } from './views/Meals.jsx';
import People from './views/People.jsx';
import Shopping, { shoppingRows } from './views/Shopping.jsx';
import Inbox from './views/Inbox.jsx';
import Reports from './views/Reports.jsx';
import Room from './views/Room.jsx';
import Settings from './views/Settings.jsx';
import TaskSheet from './views/TaskSheet.jsx';

const PAGES = {
  today: ['Today', 'sun', 'c'], lists: ['Lists', 'list', 's'], projects: ['Projects', 'proj', 't'], people: ['People', 'ppl', 'h'], meals: ['Meals', 'fork', 'h'],
  shopping: ['Shopping', 'cart', 'd'], inbox: ['Inbox', 'inbox', 'q'], reports: ['Reports', 'rep', 's'], room: ['Room screen', 'room', 'c'], settings: ['Settings', 'gear', 't'],
};
const RAIL = {
  work: ['today', 'lists', 'projects', 'people', 'shopping', 'inbox', 'reports', 'room', 'settings'],
  home: ['today', 'lists', 'meals', 'shopping', 'projects', 'people', 'inbox', 'reports', 'room', 'settings'],
};

export default function App() {
  const [session, setSession] = useState(undefined);
  const [member, setMember] = useState(undefined);
  const [check, setCheck] = useState(0);
  const [prefs, setPrefs] = usePrefs();
  const [sheet, setSheet] = useState(null); // { task } or { meal }
  const [who, setWho] = useState(''); // the person filter, shared by Today and Lists
  const [intro, setIntro] = useState(false);
  const [, beat] = useState(0);
  const route = useHashRoute();

  useEffect(() => {
    db.session().then(setSession).catch(() => setSession(null));
    return db.onAuth(setSession);
  }, []);
  const uid = session?.user?.id;
  useEffect(() => {
    if (!uid) { setMember(session === null ? null : undefined); return; }
    db.member(session.user).then((m) => setMember(m || null)).catch(() => setMember(null));
  }, [uid, session === null, check]);
  useEffect(() => { const t = setInterval(() => beat((n) => n + 1), 60000); return () => clearInterval(t); }, []);

  const store = useStore(Boolean(member));

  // Someone with departments has an RMA screen and an R&D screen. Anyone else has one Work screen.
  const depts = Boolean(member?.is_admin);
  const sides = depts ? ['rma', 'rnd', 'home', 'all'] : ['work', 'home', 'all'];
  const side = sides.includes(prefs.side) ? prefs.side : (depts && prefs.side === 'work' ? 'rma' : !depts && DEPT[prefs.side] ? 'work' : 'home');
  const work = side === 'rma' || side === 'rnd' || side === 'work';
  const look = lookFor(prefs, side);
  const [page, arg] = route.split('/');

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.look = look; r.dataset.side = side;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(r).getPropertyValue('--top').trim() || '#fff');
    document.title = work ? `${SIDES[side]} · Life Tracker` : 'Life Tracker';
  }, [look, side]);

  // The opening animation: the first time the app is opened each day.
  useEffect(() => {
    if (member && prefs.intro && prefs.introDay !== today() && page !== 'room') { setIntro(true); setPrefs({ introDay: today() }); }
  }, [member]);

  const people = useMemo(() => (member ? peopleList(store, member) : []), [store.tasks, store.accounts, store.settings.people, member]);

  if (session === undefined) return <div className="wait">Loading…</div>;
  if (!session) return <SignIn look={look} />;
  if (member === undefined) return <div className="wait">Checking access…</div>;
  if (!member) return <NoAccess email={session.user.email} retry={() => { setMember(undefined); setCheck((n) => n + 1); }} />;

  const me = store.accounts.find((a) => a.is_me);
  const inHouse = me ? me.in_house : true;
  const go = (s) => { setPrefs({ side: s }); setWho(''); if (page === 'meals' && (s === 'rma' || s === 'rnd' || s === 'work')) goTo('today'); };
  const ctx = {
    store, prefs, setPrefs, member, user: session.user, side, work, look, depts, people, inHouse, who, setWho, setSide: go,
    isOwner: member.role === 'owner', person: (n) => people.find((p) => same(p.name, n)),
    edit: (task) => setSheet({ task }), add: (more = {}) => setSheet({ task: { space: work ? 'work' : 'home', department: DEPT[side] || null, ...more } }),
    editMeal: (meal) => setSheet({ meal }), playIntro: () => setIntro(true),
  };

  if (page === 'room') return <Room {...ctx} />;

  const views = { lists: Lists, meals: Meals, people: People, shopping: Shopping, inbox: Inbox, reports: Reports, settings: Settings, projects: Projects };
  const View = page === 'projects' && arg ? ProjectDetail : (page === 'meals' && !inHouse ? Today : views[page]) || Today;
  const rail = RAIL[work ? 'work' : 'home'].filter((k) => k !== 'meals' || inHouse);
  const tabs = ['today', 'lists', work || !inHouse ? 'projects' : 'meals', 'shopping'];
  const here = views[page] ? page : 'today';
  const counts = { shopping: shoppingRows(ctx).filter((r) => !r.got).length, inbox: store.inbox.length };
  const title = work ? <Dept name={SIDES[side]} /> : <Logo look={look} />;
  const switcher = (cls) => <Seg className={cls} label="Which screen" value={side} onChange={go} options={sides.map((k) => [k, SIDES[k]])} />;

  return (
    <div className="app">
      <nav className="rail no-print" aria-label="Pages">
        <div className="brand">{title}</div>
        {switcher('')}
        {rail.map((k) => (
          <a key={k} href={'#/' + k} className={'nv' + (here === k ? ' on' : '')} aria-current={here === k ? 'page' : undefined}>
            {look === 'bau' && here !== k ? <Shape k={PAGES[k][2]} /> : <Ic n={PAGES[k][1]} />}{PAGES[k][0]}{counts[k] ? <em>{counts[k]}</em> : null}
          </a>
        ))}
      </nav>
      <main className="mn">
        {look === 'bau' ? <div className="crn no-print" aria-hidden="true"><i /><i /></div> : <div className="rbn no-print" aria-hidden="true" />}
        <header className="phh no-print">{title}{switcher('')}</header>
        {db.demo && <p className="demo no-print">This is a sample with made-up tasks and people. Press anything. Nothing is saved.</p>}
        {!db.demo && !db.extras && <p className="demo no-print">Meals, check marks and calendars need the new tables, which aren't in the database yet.</p>}
        <div className="page" key={route + side}><View {...ctx} id={arg && decodeURIComponent(arg)} /></div>
      </main>
      <nav className="tb no-print" aria-label="Pages">
        {tabs.map((k) => <a key={k} href={'#/' + k} className={here === k ? 'on' : ''} aria-current={here === k ? 'page' : undefined}><Ic n={PAGES[k][1]} />{PAGES[k][0]}</a>)}
        <a href="#/settings" className={tabs.includes(here) ? '' : 'on'}><Ic n="more" />More</a>
      </nav>
      {ctx.isOwner && ['today', 'lists', 'projects'].includes(here) && <button className="fab no-print" aria-label="Add a task" onClick={() => ctx.add()}><Ic n="plus" /></button>}
      {sheet?.task && <TaskSheet key={sheet.task.id || 'new'} {...ctx} task={sheet.task} close={() => setSheet(null)} />}
      {sheet?.meal && <MealSheet {...ctx} meal={sheet.meal} close={() => setSheet(null)} />}
      {store.toast && <Toast {...store.toast} close={() => store.setToast(null)} />}
      {intro && <Intro look={look} side={side} title={SIDES[side]} names={inHouse} done={() => setIntro(false)} />}
    </div>
  );
}

function Toast({ text, bad, at, undo, close }) {
  useEffect(() => { if (bad) return undefined; const t = setTimeout(close, 5000); return () => clearTimeout(t); }, [at]);
  return <div className={'toast no-print' + (bad ? ' bad' : '')} role={bad ? 'alert' : 'status'}><span>{text}</span><button type="button" onClick={close}>{bad ? 'OK' : 'Close'}</button></div>;
}

function NoAccess({ email, retry }) {
  return (
    <div className="solo">
      <h1>Almost in</h1>
      <p>You're signed in as <b>{email}</b>, but this account hasn't been given access yet. Ask Sam to add it, then check again.</p>
      <div className="btns"><button className="bt p" onClick={retry}>Check again</button><button className="bt" onClick={() => db.signOut()}>Use another email</button></div>
    </div>
  );
}
