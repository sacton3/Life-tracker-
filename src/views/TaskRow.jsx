import React from 'react';
import { setTaskStatus, sharedIn } from '../lib/store.js';
import { dueState, shortDate, timeLabel } from '../lib/dates.js';

export function TaskRow({ task, projects, edit, isOwner, store, member }) {
  const done = task.status === 'Done';
  const due = dueState(task);
  const fromOther = sharedIn(task, member);
  const project = fromOther ? null : projects?.find((p) => p.id === task.project_id && (!p.account_id || p.account_id === task.account_id));
  const sharedOut = !fromOther && store?.shares?.some((s) => s.account_id === task.account_id && s.task_id === task.id);
  async function toggle() {
    if (!isOwner) return;
    const { error } = await setTaskStatus(task, done ? 'To Do' : 'Done');
    if (error) store.setError(error.message);
  }
  return (
    <div className={`block task ${task.space} ${done ? 'isdone' : ''}`}>
      <button className={'check' + (done ? ' on' : '')} onClick={toggle} aria-label={done ? 'Mark not done' : 'Mark done'} disabled={!isOwner}>{done ? '✓' : ''}</button>
      <div className="grow">
        <div className="title" onClick={() => edit(task)}>{task.title}</div>
        <div className="meta">
          <span className={'chip ' + task.space}>{task.id}</span>
          {fromOther && <span className="chip soon">Shared with you</span>}
          {sharedOut && <span className="chip">Shared</span>}
          {task.department && <span className="chip dept">{task.department}</span>}
          {task.due_date && <span className={'chip ' + (due === 'none' ? '' : due)}>{due === 'late' ? 'Late · ' : ''}{shortDate(task.due_date)}{task.due_time ? ' ' + timeLabel(task.due_time) : ''}</span>}
          {task.status !== 'To Do' && !done && <span className="chip">{task.status}</span>}
          {task.priority === 'high' && <span className="chip late">High</span>}
          {project && <a href={'#/projects/' + encodeURIComponent(project.id)}>{project.name}</a>}
          {task.owner && <span>· {task.owner}</span>}
        </div>
      </div>
    </div>
  );
}

export function bySpace(rows, space) {
  return space === 'all' ? rows : rows.filter((r) => r.space === space);
}
