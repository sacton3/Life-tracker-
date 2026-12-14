import { useEffect, useState } from 'react';

// Per-device choices: theme, night-after-sunset and the Work/Home switch.
const KEY = 'lt-prefs';
const DEFAULTS = { theme: 'mint', nightAfterSunset: false, space: 'all', listView: 'list' };

export function usePrefs() {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
  });
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(prefs)); }, [prefs]);
  const set = (patch) => setPrefs((p) => ({ ...p, ...patch }));
  return [prefs, set];
}

export function useHashRoute() {
  const read = () => (window.location.hash.replace(/^#\/?/, '') || 'today');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(path) { window.location.hash = '#/' + path; }
