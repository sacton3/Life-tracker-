import React from 'react';
import { db } from '../lib/db.js';
import { DEPT } from '../lib/prefs.js';
import { DAYS, dayDate, dow, dueState, shortDate, timeLabel } from '../lib/dates.js';
import { repeatLabel } from '../lib/repeat.js';
import { Av, CalDot, Ck, Ic, Shape } from '../ui.jsx';

export const keyOf = (t) => t.account_id + t.id;
export const isMine = (t, member) => t.account_id === member.account_id;
export const accountName = (store, id) => store.accounts.find((a) => a.account_id === id)?.label || 'someone';
export function ruleOf(store, t) {
  const r = t.recurring_id && store.recurring.find((x) => x.id === t.recurring_id && x.active);
  if (!r) return null;
  const more = store.rules.find((x) => x.recurring_id === r.id);
  return { every: r.every, unit: r.unit, days: more?.days || [], until: more?.until || null };
}
export const calOf = (store, t) => {
  const e = store.entries.find((x) => x.task_id === t.id && x.account_id === t.account_id);
  return e && store.calendars.find((c) => c.key === e.calendar_key);
};
export const viewersOf = (store, t) => store.viewers.filter((v) => v.task_id === t.id && v.account_id === t.account_id).map((v) => v.viewer);
export const mealFor = (store, t) => store.meals.find((m) => m.prep_task_id === t.id && m.prep_account === t.account_id);

export function tickTask(store, t, done) {
  return store.act(() => db.tick(t, done), ['tasks', 'projects', 'shopping', 'viewers', 'entries'],
    done ? (r) => (r?.next_due ? `Done. The next one is ${dayDate(r.next_due)}.` : null) : null);
}

export function TaskRow({ task: t, store, member, edit, isOwner, person, side }) {
  const done = t.status === 'Done', late = dueState(t) === 'late';
  const rule = ruleOf(store, t), cal = calOf(store, t), meal = mealFor(store, t), mine = isMine(t, member);
  const project = mine && store.projects.find((p) => p.id === t.project_id && p.account_id === t.account_id);
  const seen = mine ? viewersOf(store, t).map((v) => accountName(store, v)) : [];
  return (
    <div className={'tk' + (done ? ' done' : '')}>
      <Ck on={done} disabled={!isOwner} label={(done ? 'Not done: ' : 'Done: ') + t.title} onClick={(v) => tickTask(store, t, v)} />
      <button type="button" className="tkb" onClick={() => edit(t)}>
        <span className="tt">{t.title}</span>
        <span className="mt">
          {t.space === 'work' && <span>{t.id}</span>}
          {side === 'all' && <span>{t.space === 'home' ? 'Home' : t.department || 'Work'}</span>}
          {side !== 'all' && t.space === 'work' && !t.department && DEPT[side] && <span>No department</span>}
          {t.due_date && !done && <span className={late ? 'late' : ''}>{late ? 'Late, ' : ''}{shortDate(t.due_date)}{t.due_time ? ' ' + timeLabel(t.due_time) : ''}</span>}
          {t.status === 'Blocked' && <span className="late">Blocked</span>}
          {t.status === 'In Progress' && <span>In progress</span>}
          {t.priority === 'high' && !done && <span className="late"><Ic n="flag" />High</span>}
          {rule && <span><Ic n="re" />{repeatLabel(rule)}</span>}
          {meal && <span><Ic n="fork" />{DAYS[dow(meal.date)]} {meal.meal}</span>}
          {project && <span>{project.name}</span>}
          {cal && <CalDot c={cal} />}
          {!mine && <span><Ic n="eye" />From {accountName(store, t.account_id)}</span>}
          {seen.length > 0 && <span><Ic n="eye" />{seen.join(', ')}</span>}
          {t.notes && <span title={t.notes}><Ic n="note" />Notes</span>}
        </span>
      </button>
      {t.owner && <Av p={person(t.owner)} name={t.owner} />}
    </div>
  );
}

const SHAPE = { Late: 'c', Today: 't', 'In progress': 'h', 'Next 7 days': 's', Later: 'd', Blocked: 'q' };
export function Section({ title, rows, ctx, extra }) {
  if (!rows.length) return null;
  return (
    <section className="sec">
      <h2>{ctx.look === 'bau' && SHAPE[title] && <Shape k={SHAPE[title]} />}{title} <em>{rows.length}</em>{extra}</h2>
      <div className="ls">{rows.map((t) => <TaskRow key={keyOf(t)} task={t} {...ctx} />)}</div>
    </section>
  );
}

// Buttons to show one person's tasks. People with something open come first.
export function PersonFilter({ ctx, rows }) {
  const { people, who, setWho } = ctx;
  const used = people.filter((p) => rows.some((t) => t.owner && t.owner.trim().toLowerCase() === p.name.toLowerCase()));
  const none = rows.some((t) => !t.owner);
  if (used.length < 1 || used.length + (none ? 1 : 0) < 2) return null;
  const Btn = ({ v, children }) => <button type="button" className="chip" aria-pressed={who === v} onClick={() => setWho(who === v ? '' : v)}>{children}</button>;
  return (
    <div className="flt no-print" role="group" aria-label="Person">
      <button type="button" className="chip" aria-pressed={!who} onClick={() => setWho('')}>Everyone</button>
      {used.map((p) => <Btn key={p.name} v={p.name}><Av p={p} />{p.name}</Btn>)}
      {none && <Btn v="-">No one yet</Btn>}
    </div>
  );
}
export const forWho = (rows, who) => (!who ? rows : rows.filter((t) => (who === '-' ? !t.owner : t.owner && t.owner.trim().toLowerCase() === who.toLowerCase())));
