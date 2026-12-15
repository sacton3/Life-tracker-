import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { today, addDays, shortDate, longToday, stamp } from '../lib/dates.js';
import Logo from './Logo.jsx';
import { makeReportPdf, savePdf, nativeShareAvailable } from '../lib/pdf.js';

// Three printable reports built from live data for the signed-in account.
// Download PDF (or Save / share PDF in the Android app) builds the file in the page;
// Print uses the browser's print dialog. The layout is set for US Letter.
const OPEN = (t) => t.status !== 'Done' && t.status !== 'Archived';
const PAGE_W = 7.7 * 96; // letter width minus 0.4in margins, in CSS px
const PAGE_H = 10.2 * 96;
const isNativeApp = () => /\bwv\b/.test(navigator.userAgent) || Boolean(window.Capacitor?.isNativePlatform?.());

export default function Reports({ store, member }) {
  const [kind, setKind] = useState(() => localStorage.getItem('lt-report') || 'morning');
  const pick = (k) => { setKind(k); localStorage.setItem('lt-report', k); };
  const [busy, setBusy] = useState(false);
  async function exportPdf() {
    const sheet = document.querySelector('[data-report-sheet]');
    if (!sheet) return;
    setBusy(true);
    try {
      const pdf = await makeReportPdf(sheet, PAGE_H, { onePage: kind === 'morning' });
      const name = { morning: 'Morning report', status: 'Task status', l10: 'L10 synopsis' }[kind];
      await savePdf(pdf, `${name} ${new Date().toLocaleDateString('en-CA')}.pdf`);
    } catch (e) {
      store.setError('Could not make the PDF: ' + (e?.message || e));
    } finally {
      setBusy(false);
    }
  }
  const [updates, setUpdates] = useState([]);
  useEffect(() => {
    supabase.from('project_updates').select('id, project_id, status, body, author, created_at')
      .order('created_at', { ascending: false }).then(({ data }) => setUpdates(data || []));
  }, []);

  return (
    <>
      <div className="row no-print">
        <h1 className="grow">Reports</h1>
        <button className="btn primary" disabled={busy || store.loading} onClick={exportPdf}>
          {busy ? 'Making PDF…' : nativeShareAvailable() ? 'Save / share PDF' : 'Download PDF'}
        </button>
        {!isNativeApp() && <button className="btn" onClick={() => window.print()}>Print</button>}
      </div>
      <div className="row no-print" style={{ margin: '6px 0 14px' }}>
        <div className="seg" role="group" aria-label="Which report">
          {[['morning', 'Morning'], ['status', 'Task status'], ['l10', 'L10 synopsis']].map(([k, l]) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => pick(k)}>{l}</button>
          ))}
        </div>
      </div>
      {isNativeApp() && !nativeShareAvailable() && (
        <p className="sub no-print">This version of the Android app can't save files. Install the newest app from the Releases page, or open this page in Chrome.</p>
      )}
      {store.loading ? <p className="sub">Loading…</p> : (
        <Paper fit={kind === 'morning'} watch={kind + store.tasks.length + store.projects.length}>
          {kind === 'morning' && <Morning store={store} />}
          {kind === 'status' && <Status store={store} showDept={member.is_admin} />}
          {kind === 'l10' && <L10 store={store} updates={updates} />}
        </Paper>
      )}
    </>
  );
}

// A letter-sized sheet. On a narrow screen it is scaled down to fit; when `fit` is on,
// the text shrinks until the whole report fits on one printed page.
function Paper({ children, fit, watch }) {
  const outer = useRef(null);
  const paper = useRef(null);
  const [scale, setScale] = useState(1);
  const [font, setFont] = useState(11);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => { setFont(11); }, [watch, fit]);
  useLayoutEffect(() => {
    const el = paper.current;
    if (!el) return;
    if (fit && el.offsetHeight > PAGE_H && font > 6.5) { setFont((f) => Math.round((f - 0.5) * 10) / 10); return; }
    setHeight(el.offsetHeight);
  });
  useEffect(() => {
    const measure = () => setScale(Math.min(1, (outer.current?.clientWidth || PAGE_W) / PAGE_W));
    measure();
    // Watch the box itself: a scrollbar appearing changes its width without a resize.
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className="paper-outer" style={{ height: height * scale }}>
      <div ref={paper} data-report-sheet="" className={'paper' + (fit ? ' one-page' : '')}
        style={{ width: PAGE_W, fontSize: font, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

function Head({ title, line }) {
  return (
    <div className="r-head">
      <Logo size={30} />
      <div className="grow"><div className="r-title">{title}</div>{line && <div className="r-line">{line}</div>}</div>
      <div className="r-date">{longToday()}</div>
    </div>
  );
}

function TaskLine({ t, projects, showDue = true, showOwner = false, indent = 0 }) {
  const p = t.project_id && projects.get(t.project_id);
  return (
    <div className="r-task" style={indent ? { paddingLeft: indent * 14 } : undefined}>
      <span className="r-id">{t.id}</span>
      <span className="grow">{t.title}{p ? <span className="r-muted"> · {p.name}</span> : null}{showOwner && t.owner ? <span className="r-muted"> · {t.owner}</span> : null}</span>
      {t.status !== 'To Do' && <span className={'r-st ' + cls(t.status)}>{t.status}</span>}
      {showDue && t.due_date && <span className="r-due">{shortDate(t.due_date)}</span>}
    </div>
  );
}

const NO_PROJECTS = new Map();
const fullDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const cls = (s) => (s || '').toLowerCase().replace(/[^a-z]+/g, '-');

function Section({ title, items, projects, empty, showDue }) {
  if (!items.length && !empty) return null;
  return (
    <div className="r-sec">
      <div className="r-sec-h">{title} <span className="r-count">{items.length}</span></div>
      {items.length ? items.map((t) => <TaskLine key={t.account_id + t.id} t={t} projects={projects} showDue={showDue} />) : <div className="r-muted">{empty}</div>}
    </div>
  );
}

// Splits one space's open tasks into the morning report's groups.
function groups(tasks) {
  const t0 = today(), week = addDays(t0, 7);
  const open = tasks.filter(OPEN);
  const used = new Set();
  const take = (f) => { const r = open.filter((t) => !used.has(t.id) && f(t)); r.forEach((t) => used.add(t.id)); return r; };
  return {
    late: take((t) => t.due_date && t.due_date < t0),
    today: take((t) => t.due_date === t0),
    blocked: take((t) => t.status === 'Blocked'),
    week: take((t) => t.due_date && t.due_date <= week),
    doing: take((t) => t.status === 'In Progress'),
    later: open.filter((t) => !used.has(t.id)),
  };
}

export function Morning({ store }) {
  const projects = useMemo(() => new Map(store.projects.map((p) => [p.id, p])), [store.projects]);
  const work = groups(store.tasks.filter((t) => t.space === 'work'));
  const home = groups(store.tasks.filter((t) => t.space === 'home'));
  const shop = store.shopping.filter((s) => !s.bought);
  const note = store.settings.daily_note;
  const late = work.late.length + home.late.length;
  const due = work.today.length + home.today.length;
  const blocked = work.blocked.length + home.blocked.length;
  const col = (g, label, kind, extra = null) => (
    <div className={'r-col ' + kind}>
      <div className={'r-band ' + kind}>{label}</div>
      <Section title="Overdue" items={g.late} projects={projects} />
      <Section title="Due today" items={g.today} projects={projects} empty="Nothing due today." />
      <Section title="Blocked" items={g.blocked} projects={projects} />
      <Section title="Due this week" items={g.week} projects={projects} />
      <Section title="In progress" items={g.doing} projects={projects} />
      {g.later.length > 0 && <div className="r-muted r-later">Plus {g.later.length} open with a later date or none.</div>}
      {extra}
    </div>
  );
  return (
    <>
      <Head title="Morning report" line={`${late} overdue · ${due} due today · ${blocked} blocked`} />
      {note && <div className="r-note">{note}</div>}
      <div className="r-cols">
        {col(work, 'Work', 'work')}
        {col(home, 'Home: Life Tracker', 'home', shop.length > 0 && (
            <div className="r-sec">
              <div className="r-sec-h">Shopping <span className="r-count">{shop.length}</span></div>
              <div className="r-shop">{shop.map((s) => s.item).join(' · ')}</div>
            </div>
          ))}
      </div>
    </>
  );
}

// Groups work projects and their loose tasks by department; accounts without departments get one "Work" group.
function workGroups(projects, loose, showDept) {
  const g = new Map((showDept ? ['RMA', 'R&D'] : []).map((k) => [k, { projects: [], loose: [] }]));
  const key = (d) => (showDept && d ? d : 'Work');
  const at = (k) => { if (!g.has(k)) g.set(k, { projects: [], loose: [] }); return g.get(k); };
  for (const p of projects) if (p.space === 'work') at(key(p.department)).projects.push(p);
  for (const t of loose) if (t.space === 'work') at(key(t.department)).loose.push(t);
  return [...g.entries()].filter(([, v]) => v.projects.length || v.loose.some(OPEN));
}

function ProjectBlock({ p, tasks }) {
  const open = tasks.filter(OPEN);
  const kids = new Map();
  for (const t of open) if (t.parent_id) { if (!kids.has(t.parent_id)) kids.set(t.parent_id, []); kids.get(t.parent_id).push(t); }
  const ids = new Set(open.map((t) => t.id));
  const tops = open.filter((t) => !t.parent_id || !ids.has(t.parent_id));
  const pct = p.total ? Math.round((100 * p.done) / p.total) : 0;
  const rows = [];
  const walk = (t, d) => { rows.push(<TaskLine key={t.account_id + t.id} t={t} projects={NO_PROJECTS} showOwner indent={d} />); (kids.get(t.id) || []).forEach((k) => walk(k, d + 1)); };
  tops.forEach((t) => walk(t, 0));
  return (
    <div className="r-proj">
      <div className="r-proj-h">
        <span className="r-id">{p.id}</span>
        <b className="grow">{p.name}</b>
        {p.id && <span className={'r-st ' + cls(p.computed_status)}>{p.computed_status}</span>}
        {p.id && <span className="r-muted">{pct}% done{p.overdue ? ` · ${p.overdue} late` : ''}{p.blocked ? ` · ${p.blocked} blocked` : ''}</span>}
      </div>
      {rows.length ? rows : <div className="r-muted r-none">No open tasks.</div>}
    </div>
  );
}

export function Status({ store, showDept }) {
  const byProject = useMemo(() => {
    const m = new Map();
    for (const t of store.tasks) { const k = t.project_id || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    return m;
  }, [store.tasks]);
  const sortP = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });
  const section = (title, kind, projects, loose) => {
    const active = projects.filter((p) => p.computed_status !== 'Complete').sort(sortP);
    const done = projects.filter((p) => p.computed_status === 'Complete').sort(sortP);
    const general = loose.filter(OPEN);
    return (
      <div className="r-group" key={title}>
        <div className={'r-band ' + kind}>{title}</div>
        {active.map((p) => <ProjectBlock key={p.id} p={p} tasks={byProject.get(p.id) || []} />)}
        {general.length > 0 && <ProjectBlock p={{ id: '', name: 'General (no project)', computed_status: 'Open', total: 0, done: 0 }} tasks={general} />}
        {done.length > 0 && <div className="r-done-list"><b>Complete:</b> {done.map((p) => `${p.id} ${p.name}`).join(' · ')}</div>}
      </div>
    );
  };
  const loose = (byProject.get('') || []);
  const groupsW = workGroups(store.projects, loose, showDept);
  const homeP = store.projects.filter((p) => p.space === 'home');
  return (
    <>
      <Head title="Task status" line={`${store.projects.filter((p) => p.computed_status !== 'Complete').length} active projects · ${store.tasks.filter(OPEN).length} open tasks`} />
      {groupsW.map(([k, v]) => section(k, 'work', v.projects, v.loose))}
      {(homeP.length > 0 || loose.some((t) => t.space === 'home')) && section('Home: Life Tracker', 'home', homeP, loose.filter((t) => t.space === 'home'))}
    </>
  );
}

export function L10({ store, updates }) {
  const [from, setFrom] = useState(addDays(today(), -7));
  const [to, setTo] = useState(today());
  const work = store.projects.filter((p) => p.space === 'work').sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const tasks = store.tasks.filter((t) => t.space === 'work');
  const inRange = (ts) => { if (!ts) return false; const d = today(new Date(ts)); return d >= from && d <= to; };
  const done = tasks.filter((t) => t.status === 'Done' && inRange(t.done_at));
  const openP = work.filter((p) => !['Complete', 'Not Approved'].includes(p.computed_status));
  const late = tasks.filter((t) => OPEN(t) && t.due_date && t.due_date < today());
  const latest = new Map();
  for (const u of updates) if (!latest.has(u.project_id)) latest.set(u.project_id, u);
  const names = new Map(work.map((p) => [p.id, p.name]));
  const doneBy = new Map();
  for (const t of done) { const k = t.project_id || ''; if (!doneBy.has(k)) doneBy.set(k, []); doneBy.get(k).push(t); }

  return (
    <>
      <div className="row no-print" style={{ marginBottom: 10, fontSize: 14 }}>
        <span>From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 'auto' }} />
        <span>to</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 'auto' }} />
      </div>
      <Head title="Development L10 synopsis" line={`${fullDate(from)} to ${fullDate(to)}`} />
      <div className="r-stats">
        <div><b>{openP.length}</b> open projects</div>
        <div><b>{done.length}</b> tasks done</div>
        <div><b>{late.length}</b> late tasks</div>
      </div>

      <div className="r-band work">Open projects</div>
      {openP.map((p) => {
        const u = latest.get(p.id);
        const open = tasks.filter((t) => t.project_id === p.id && OPEN(t));
        return (
          <div className="r-proj" key={p.id}>
            <div className="r-proj-h"><span className="r-id">{p.id}</span><b className="grow">{p.name}</b><span className={'r-st ' + cls(p.computed_status)}>{p.computed_status}</span></div>
            {u && <div className="r-update"><span className="r-muted">{stamp(u.created_at)}:</span> {u.body}</div>}
            {open.map((t) => <TaskLine key={t.account_id + t.id} t={t} projects={NO_PROJECTS} showOwner />)}
            {!open.length && <div className="r-muted r-none">No open tasks.</div>}
          </div>
        );
      })}

      <div className="r-band work">Done in this range</div>
      {done.length === 0 && <div className="r-muted r-none">Nothing marked done in this range.</div>}
      {[...doneBy.entries()].map(([pid, ts]) => (
        <div className="r-proj" key={pid || 'none'}>
          <div className="r-proj-h">{pid && <span className="r-id">{pid}</span>}<b className="grow">{pid ? names.get(pid) || pid : 'General (no project)'}</b><span className="r-count">{ts.length}</span></div>
          {ts.map((t) => (
            <div className="r-task" key={t.account_id + t.id}><span className="r-id">{t.id}</span><span className="grow">{t.title}</span><span className="r-due">{shortDate(today(new Date(t.done_at)))}</span></div>
          ))}
        </div>
      ))}

      <div className="r-band work">All projects</div>
      <table className="r-table">
        <thead><tr><th>ID</th><th>Project</th><th>Status</th><th>Done</th><th>Late</th><th>Last activity</th></tr></thead>
        <tbody>
          {work.map((p) => (
            <tr key={p.id}>
              <td className="r-id">{p.id}</td><td>{p.name}</td>
              <td><span className={'r-st ' + cls(p.computed_status)}>{p.computed_status}</span></td>
              <td>{p.total ? `${p.done}/${p.total}` : '–'}</td><td>{p.overdue || ''}</td>
              <td>{p.last_activity ? shortDate(today(new Date(p.last_activity))) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
