import { useEffect, useState } from 'react';
import { sunTimes } from './sun.js';

// Choices kept on this device: which screen, how each side looks, the opening animation.
const KEY = 'lt-daybook-prefs';
const DEFAULTS = { side: 'home', looks: { work: 'day', home: 'day' }, dusk: false, intro: true, introDay: '', listView: 'list' };

export function usePrefs() {
  const [prefs, setPrefs] = useState(() => {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
  });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private window */ } }, [prefs]);
  return [prefs, (patch) => setPrefs((p) => ({ ...p, ...patch }))];
}

// 'day' (Daybook), 'dark' (Daybook at night) or 'bau' (Bauhaus)
export function lookFor(prefs, side, now = new Date()) {
  const look = prefs.looks[side === 'rma' || side === 'rnd' || side === 'work' ? 'work' : 'home'] || 'day';
  if (look !== 'day' || !prefs.dusk) return look;
  const { sunrise, sunset } = sunTimes(now);
  return now >= sunset || now < sunrise ? 'dark' : 'day';
}

// Pages live in the address after #/. Inside another page's frame (the sample copy)
// the address isn't ours to use, so the page is kept in memory instead.
const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
let inFrame = 'today';
export const isFramed = framed;
export function useHashRoute() {
  // A sign-in link lands with #access_token=... in the address; the sign-in code reads that.
  const read = () => {
    if (framed) return inFrame;
    const h = window.location.hash.replace(/^#\/?/, '');
    return !h || /(^|&)(access_token|error|error_code)=/.test(h) ? 'today' : h;
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    const click = (e) => {
      const a = e.target.closest?.('a[href^="#/"]');
      if (a && framed) { e.preventDefault(); go(a.getAttribute('href').slice(2)); }
    };
    window.addEventListener('hashchange', on); window.addEventListener('lt-route', on); document.addEventListener('click', click);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('lt-route', on); document.removeEventListener('click', click); };
  }, []);
  return route;
}
export function go(path) {
  if (framed) { inFrame = path; window.dispatchEvent(new Event('lt-route')); } else window.location.hash = '#/' + path;
}

// The four screens. RMA and R&D are the two work screens; an account without
// departments gets one Work screen instead.
export const SIDES = { rma: 'RMA', rnd: 'R&D', work: 'Work', home: 'Home', all: 'All' };
export const DEPT = { rma: 'RMA', rnd: 'R&D' };
export const spaceOf = (side) => (side === 'home' ? 'home' : 'work');
export function onSide(row, side) {
  if (side === 'all') return true;
  if (side === 'home') return row.space === 'home';
  if (row.space !== 'work') return false;
  // A work task with no department shows on both work screens so it can't get lost.
  return side === 'work' || !row.department || row.department === DEPT[side];
}
