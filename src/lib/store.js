import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from './db.js';

const EMPTY = { tasks: [], projects: [], shopping: [], inbox: [], settings: {}, recurring: [], rules: [], accounts: [], viewers: [], meals: [], needs: [], calendars: [], entries: [] };

// Loads the app's data and keeps it live.
export function useStore(enabled) {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [agenda, setAgenda] = useState({ events: [], state: 'off' });
  const timers = useRef({});

  const say = useCallback((text, bad = false) => setToast({ text, bad, at: Date.now() }), []);
  const load = useCallback(async (name) => {
    try { const rows = await db.load[name](); setData((d) => ({ ...d, [name]: rows })); }
    catch (e) { say(e.message, true); }
  }, [say]);
  const reload = useCallback((names = Object.keys(EMPTY)) => {
    for (const n of names) { clearTimeout(timers.current[n]); timers.current[n] = setTimeout(() => load(n), 120); }
  }, [load]);

  // Google Calendar: push what changed here, pull what changed there.
  const syncing = useRef(null);
  const sync = useCallback((wait = 1500) => {
    clearTimeout(syncing.current);
    syncing.current = setTimeout(async () => {
      try {
        const r = await db.sync();
        setAgenda({ events: r.events || [], state: r.state || 'on', ready: r.ready, error: r.error });
        if (r.changed) reload(['tasks', 'meals', 'entries']);
      } catch (e) { setAgenda((a) => ({ ...a, state: 'off', error: e.message })); }
    }, wait);
  }, [reload]);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true, off = () => {};
    Promise.all(Object.keys(EMPTY).map(load)).then(() => {
      if (!alive) return;
      setLoading(false);
      off = db.onChange(reload);
      if (db.extras) sync(300);
    });
    const onFocus = () => { reload(); if (db.extras) sync(300); };
    window.addEventListener('focus', onFocus);
    // Refresh every 5 minutes so "today" and late stay right.
    const tick = setInterval(onFocus, 5 * 60 * 1000);
    return () => { alive = false; off(); window.removeEventListener('focus', onFocus); clearInterval(tick); };
  }, [enabled, load, reload, sync]);

  // Runs one change, shows the reason if it fails, and refreshes what it touched.
  const act = useCallback(async (fn, names, msg) => {
    try {
      const r = await fn();
      reload(names);
      if (db.extras && names?.some((n) => ['tasks', 'meals', 'entries'].includes(n))) sync();
      if (msg) say(typeof msg === 'function' ? msg(r) : msg);
      return r === undefined || r === null ? true : r;
    } catch (e) { say(e.message, true); return false; }
  }, [reload, say, sync]);

  return { ...data, loading, toast, setToast, say, reload, act, agenda, sync };
}
