import React, { useEffect, useRef } from 'react';
import { Tick, SHAPES } from './ui.jsx';

// The name in plain type, with one square doing the work: it is the dot on the i
// and a box you can tick. On the work screens the department's name takes the
// title and the square sits beside it.
export function Logo({ look }) {
  if (look === 'bau') return <span className="lb" role="img" aria-label="Life Tracker">L<span className="i">I<b /></span>FE TRACKER</span>;
  return <span className="lg" role="img" aria-label="Life Tracker">L<span className="i">ı<b><Tick /></b></span>fe Tracker</span>;
}
export const Dept = ({ name }) => <span className="dpt"><b aria-hidden="true"><Tick /></b>{name}</span>;

const NAMES = 'Beth and Sam', TITLE = 'Lıfe Tracker';
const $$ = (s, r) => [...r.querySelectorAll(s)];

// ---- the three animations, all with the browser's own animation engine
const tickIn = (el, at) => {
  const p = el.querySelector('b path'); if (!p) return;
  p.style.strokeDasharray = 24;
  p.animate([{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], { duration: 320, delay: at, easing: 'ease-out', fill: 'backwards' });
};
const drop = (b, at, fs, k = 1) => b.animate([
  { transform: `translateY(${-fs * 0.9}px)`, opacity: 0, easing: 'cubic-bezier(.55,0,1,.45)' }, { offset: 0.1, opacity: 1 },
  { offset: 0.5, transform: 'none', easing: 'cubic-bezier(0,.55,.45,1)' }, { offset: 0.7, transform: `translateY(${-fs * 0.1 * k}px)`, easing: 'cubic-bezier(.55,0,1,.45)' },
  { transform: 'none', opacity: 1 }], { duration: 620, delay: at, fill: 'backwards' });

// "Beth and Sam" turns over, letter by letter, into "Life Tracker".
function flip(el, fs) {
  const hold = 1300, step = 70, D = 300;
  $$('.c', el).forEach((c, i) => {
    const a = c.querySelector('.a'), z = c.querySelector('.z'), wa = a.offsetWidth, wz = z.offsetWidth, t = hold + i * step, end = t + D;
    c.animate([{ width: wa + 'px' }, { offset: t / (end + D), width: wa + 'px' }, { offset: end / (end + D), width: wz + 'px' }, { width: wz + 'px' }], { duration: end + D });
    a.animate([{ opacity: 1, transform: 'rotateX(0)' }, { offset: t / end, opacity: 1, transform: 'rotateX(0)', easing: 'ease-in' }, { opacity: 1, transform: 'rotateX(-90deg)' }], { duration: end });
    z.animate([{ opacity: 0, transform: 'rotateX(90deg)' }, { offset: 0.01, opacity: 1 }, { offset: 0.7, transform: 'rotateX(-14deg)' }, { transform: 'none', opacity: 1 }], { duration: D + 120, delay: end, easing: 'ease-out', fill: 'backwards' });
  });
  const end = hold + 12 * step + D + 150;
  drop(el.querySelector('b'), end, fs); tickIn(el, end + 520);
  return end + 1500;
}
// An empty box slides along the name, drops into place and gets ticked.
function tick(el, fs) {
  const b = el.querySelector('b'), dept = el.classList.contains('dept');
  const cs = $$('.c', el), x = dept ? el.offsetWidth - b.offsetWidth - b.offsetLeft : cs[11].offsetLeft - cs[1].offsetLeft, up = -fs * 0.12;
  $$('.z', el).forEach((z, i) => z.animate([{ opacity: 0, transform: 'translateY(.12em)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: i * 40, easing: 'ease-out', fill: 'backwards' }));
  const col = getComputedStyle(b).backgroundColor, ring = `inset 0 0 0 ${Math.max(1.5, fs * 0.03)}px ${col}`, lift = dept ? -fs * 0.95 : up;
  b.animate([
    { transform: `translate(${x}px,${lift}px)`, opacity: 0, background: 'transparent', boxShadow: ring },
    { offset: 0.08, opacity: 1, transform: `translate(${x}px,${lift}px)`, background: 'transparent', boxShadow: ring, easing: 'cubic-bezier(.5,0,.2,1)' },
    { offset: 0.72, transform: `translate(0,${lift}px)`, background: 'transparent', boxShadow: ring, easing: 'cubic-bezier(.55,0,1,.45)' },
    { offset: 0.86, transform: 'none', background: 'transparent', boxShadow: ring }, { transform: 'none', background: col, boxShadow: ring, opacity: 1 }],
  { duration: 1400, delay: 350, fill: 'backwards' });
  tickIn(el, 1730);
  return 2700;
}
// Bauhaus: shapes drop in, bounce, and turn over into the letters.
function shapes(el, fs) {
  const cs = $$('.c', el).filter((c) => c.querySelector('.z').textContent !== ' '), K = ['c', 's', 't', 'h', 'd', 'q'], s = fs * 0.46, need = s * 1.06;
  const c = cs.map((e) => e.offsetLeft + e.offsetWidth / 2), c0 = c.reduce((a, b) => a + b, 0);
  for (let k = 0; k < 80; k++) for (let i = 0; i < c.length - 1; i++) { const d = c[i + 1] - c[i]; if (d < need) { const p = (need - d) / 2; c[i] -= p; c[i + 1] += p; } }
  const sh = (c0 - c.reduce((a, b) => a + b, 0)) / c.length;
  cs.forEach((e, i) => {
    const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    v.setAttribute('viewBox', '0 0 34 34'); v.setAttribute('class', 'shape'); p.setAttribute('d', SHAPES[K[i % 6]][0]); p.setAttribute('fill', SHAPES[K[i % 6]][1]); v.append(p);
    Object.assign(v.style, { left: c[i] + sh - s / 2 + 'px', bottom: fs * 0.24 + 'px', width: s + 'px', height: s + 'px' }); el.append(v);
    v.animate([
      { transform: `translateY(${-fs * 2.6}px)`, opacity: 1, easing: 'cubic-bezier(.55,0,1,.45)' }, { offset: 0.42, transform: 'scale(1.22,.74)', opacity: 1, easing: 'cubic-bezier(0,.55,.45,1)' },
      { offset: 0.62, transform: `translateY(${-fs * 0.35}px)`, opacity: 1, easing: 'cubic-bezier(.55,0,1,.45)' }, { offset: 0.8, transform: 'scale(1.1,.88)', opacity: 1 }, { transform: 'none', opacity: 1 }],
    { duration: 950, delay: 100 + i * 75, fill: 'both' });
    v.animate([{ transform: 'rotateY(0)', opacity: 1 }, { transform: 'rotateY(90deg)', opacity: 1 }], { duration: 200, delay: 1800 + i * 60, easing: 'ease-in', fill: 'forwards' }).onfinish = () => v.remove();
    e.querySelector('.z').animate([{ transform: 'rotateY(-90deg)', opacity: 0 }, { offset: 0.01, opacity: 1 }, { offset: 0.6, transform: 'rotateY(14deg)' }, { transform: 'none', opacity: 1 }],
      { duration: 460, delay: 2000 + i * 60, easing: 'ease-out', fill: 'backwards' });
  });
  const b = el.querySelector('b'); if (b) drop(b, 2950, fs * 1.4, 1.6);
  return 4200;
}

// The opening: once a day, full screen, gone in a few seconds or at a tap.
export function Intro({ look, side, title, names, done }) {
  const ref = useRef(null);
  const work = side === 'rma' || side === 'rnd' || side === 'work';
  const kind = look === 'bau' ? 'shapes' : !work && names ? 'flip' : 'tick';
  const doneRef = useRef(done); doneRef.current = done;
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { doneRef.current(); return undefined; }
    let t, off = false;
    const key = () => doneRef.current();
    window.addEventListener('keydown', key);
    document.fonts.ready.then(() => {
      if (off) return;
      const el = ref.current, fs = parseFloat(getComputedStyle(el).fontSize);
      el.style.visibility = 'visible';
      const ms = kind === 'flip' ? flip(el, fs) : kind === 'shapes' ? shapes(el, fs) : tick(el, fs);
      t = setTimeout(() => {
        const a = el.parentElement.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
        a.onfinish = () => doneRef.current();
      }, ms);
    });
    return () => { off = true; clearTimeout(t); window.removeEventListener('keydown', key); };
  }, []);
  const word = work ? title : look === 'bau' ? 'LIFE TRACKER' : TITLE;
  return (
    <div className="intro" onClick={() => done()} role="presentation">
      <div ref={ref} className={'stage ' + (look === 'bau' ? 'k ' : '') + (work ? 'dept' : '')} style={{ visibility: 'hidden' }} aria-hidden="true">
        {work && <b>{look === 'bau' ? null : <Tick />}</b>}
        {[...word].map((z, i) => (
          <span className="c" key={i} style={kind === 'flip' && i === 6 ? { marginLeft: 'calc(-.05*var(--u))' } : undefined}>
            <span className="z">{z}</span>{kind === 'flip' && <span className="a">{NAMES[i]}</span>}{!work && i === 1 && <b>{look === 'bau' ? null : <Tick />}</b>}
          </span>
        ))}
      </div>
    </div>
  );
}
