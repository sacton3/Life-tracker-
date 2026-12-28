import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from './db.js';
import { runAct } from './act.js';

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
    // Coming back to the app, as after the Google sign-in in the browser.
    const onShow = () => { if (document.visibilityState === 'visible') onFocus(); };
    window.addEventListener('focus', onFocus); document.addEventListener('visibilitychange', onShow);
    // Refresh every 5 minutes so "today" and late stay right.
    const tick = setInterval(onFocus, 5 * 60 * 1000);
    return () => { alive = false; off(); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onShow); clearInterval(tick); };
  }, [enabled, load, reload, sync]);

  const act = useCallback((fn, names, msg) => runAct({ reload, say, sync, extras: db.extras }, fn, names, msg), [reload, say, sync]);

  return { ...data, loading, toast, setToast, say, reload, act, agenda, sync };
}
