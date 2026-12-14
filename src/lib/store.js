import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from './supabase.js';

// Loads the app's data and keeps it live. Any change in the database (from this
// device, another device or Claude) triggers a quick reload of that table.
const SOURCES = {
  tasks: () => supabase.from('tasks').select('*').neq('status', 'Archived').order('due_date', { ascending: true, nullsFirst: false }).order('id'),
  projects: () => supabase.from('project_summary').select('*').eq('archived', false).order('sort', { nullsFirst: false }).order('id'),
  shopping: () => supabase.from('shopping_list').select('*').order('bought').order('created_at'),
  inbox: () => supabase.from('inbox').select('*').eq('done', false).order('created_at', { ascending: false }),
  settings: () => supabase.from('settings').select('*'),
};

// Which loads to rerun when a table changes.
const TABLE_TO_SOURCES = {
  tasks: ['tasks', 'projects', 'shopping'],
  projects: ['projects'],
  project_updates: ['projects'],
  shopping_items: ['shopping'],
  inbox: ['inbox'],
  settings: ['settings'],
};

export function useStore(enabled) {
  const [data, setData] = useState({ tasks: [], projects: [], shopping: [], inbox: [], settings: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const timers = useRef({});

  const load = useCallback(async (name) => {
    const { data: rows, error: err } = await SOURCES[name]();
    if (err) { setError(err.message); return; }
    setData((d) => ({
      ...d,
      [name]: name === 'settings' ? Object.fromEntries(rows.map((r) => [r.key, r.value])) : rows,
    }));
  }, []);

  const reload = useCallback((names) => {
    for (const n of names) {
      clearTimeout(timers.current[n]);
      timers.current[n] = setTimeout(() => load(n), 150);
    }
  }, [load]);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    Promise.all(Object.keys(SOURCES).map(load)).then(() => alive && setLoading(false));
    const channel = supabase.channel('live');
    for (const table of Object.keys(TABLE_TO_SOURCES)) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => reload(TABLE_TO_SOURCES[table]));
    }
    channel.subscribe();
    const onFocus = () => reload(Object.keys(SOURCES));
    window.addEventListener('focus', onFocus);
    // Refresh at least every 5 minutes so "today" and overdue stay right.
    const tick = setInterval(onFocus, 5 * 60 * 1000);
    return () => {
      alive = false;
      supabase.removeChannel(channel);
      window.removeEventListener('focus', onFocus);
      clearInterval(tick);
    };
  }, [enabled, load, reload]);

  return { ...data, loading, error, reload, setError };
}

// Small write helpers. Errors come back so the screen can show them.
export async function saveTask(task) {
  const { id, fts, created_at, updated_at, updated_by, done_at, ...fields } = task;
  if (id) return supabase.from('tasks').update(fields).eq('id', id).select().single();
  return supabase.from('tasks').insert(fields).select().single();
}

export async function setTaskStatus(id, status) {
  return supabase.from('tasks').update({ status }).eq('id', id);
}

export async function saveProject(project) {
  const allowed = ['space', 'department', 'name', 'status_override', 'approval', 'owner', 'start_date',
    'target_end', 'summary', 'link', 'show_on_screen', 'archived', 'sort'];
  const fields = Object.fromEntries(Object.entries(project).filter(([k]) => allowed.includes(k)));
  if (project.id) return supabase.from('projects').update(fields).eq('id', project.id).select().single();
  return supabase.from('projects').insert(fields).select().single();
}

// Saves one setting for the signed-in account (each account has its own settings).
export async function saveSetting(key, value) {
  return supabase.from('settings').upsert({ key, value }, { onConflict: 'account_id,key' });
}
