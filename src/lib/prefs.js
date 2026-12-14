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
  // A sign-in link lands with #access_token=... (or #error=...) in the address;
  // the sign-in code reads that, so the screen just shows Today.
  const read = () => {
    const h = window.location.hash.replace(/^#\/?/, '');
    return !h || /(^|&)(access_token|error|error_code)=/.test(h) ? 'today' : h;
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('popstate', on); };
  }, []);
  return route;
}

export function go(path) { window.location.hash = '#/' + path; }
