import React, { useEffect, useRef } from 'react';
import { initials } from './lib/people.js';

const P = {
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01', proj: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  cart: 'M3 4h2.5l2.3 11h10l2-7.5H6.4M9 20h.01M17 20h.01', inbox: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2.5h4l1-2.5h5', rep: 'M5 20V10M12 20V4M19 20v-7',
  room: 'M3 5h18v12H3zM8 21h8', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  ppl: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.5 2.7 3.5 5.5',
  fork: 'M7 3v7M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 10v11M17 21v-7M17 14c-2.5 0-3-3-3-5.5S15 3 17 3z', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14',
  re: 'M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', dn: 'M6 9l6 6 6-6', flag: 'M5 21V4h13l-3 4.5 3 4.5H5',
  x: 'M6 6l12 12M18 6L6 18', eye: 'M2 12c2.5-4.5 6-6.5 10-6.5s7.5 2 10 6.5c-2.5 4.5-6 6.5-10 6.5S4.5 16.5 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', note: 'M5 4h14v11l-5 5H5zM19 15h-5v5M8 9h8M8 13h4', link: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1',
};
export const Ic = ({ n }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={P[n]} /></svg>;
export const Tick = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l5 5L19.5 7" /></svg>;

// Bauhaus shapes: circle, triangle, square, half circle, diamond, quarter circle.
export const SHAPES = {
  c: ['M17 3a14 14 0 1 0 0.01 0Z', '#E8483F'], t: ['M17 3L31 30H3Z', '#F7C326'], s: ['M4 4H30V30H4Z', '#4A78E0'],
  h: ['M3 27A14 14 0 0 1 31 27Z', '#E8483F'], d: ['M17 2L32 17L17 32L2 17Z', '#4A78E0'], q: ['M4 30V4A26 26 0 0 1 30 30Z', '#F7C326'],
};
export const Shape = ({ k, className = 'sh' }) => <svg className={className} viewBox="0 0 34 34" aria-hidden="true"><path d={SHAPES[k][0]} fill={SHAPES[k][1]} /></svg>;

// A person: a solid circle has an account, a dashed one is only a name.
export const Av = ({ p, name }) => { const n = p?.name || name; return n ? <span className={'av' + (p?.account ? '' : ' n')} title={n}>{initials(n)}</span> : null; };

export const Ck = ({ on, onClick, label, disabled }) => (onClick
  ? <button type="button" className={'ck' + (on ? ' on' : '')} role="checkbox" aria-checked={on} aria-label={label} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick(!on); }}>{on && <Tick />}</button>
  : <span className={'ck' + (on ? ' on' : '')} aria-hidden="true">{on && <Tick />}</span>);

export const Seg = ({ value, options, onChange, label, className = '' }) => (
  <div className={'sw ' + className} role="group" aria-label={label}>
    {options.map(([k, l]) => <button type="button" key={k} className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);
export const Chip = ({ on, onClick, children }) => <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>;
export const F = ({ label, wide, children }) => <label className={'f' + (wide ? ' w' : '')}><span className="lb1">{label}</span>{children}</label>;
export const Fs = ({ label, wide, children, boxed }) => <div className={'f' + (wide ? ' w' : '') + (boxed ? ' new' : '')} role="group" aria-label={label}><span className="lb1">{label}</span>{children}</div>;
export const Sel = ({ value, onChange, children, ...p }) => <span className="sel"><select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>{children}</select><Ic n="dn" /></span>;
export const Head = ({ title, sub, children }) => <div className="hd"><div><h1>{title}</h1>{sub && <div className="su">{sub}</div>}</div>{children && <div className="ha">{children}</div>}</div>;
export const CalDot = ({ c }) => <span><i className="dot" style={{ background: c.color }} />{c.name}</span>;

// A panel over the page. Closes with Escape, the backdrop or the phone's back button.
export function Sheet({ title, action, close, children, onSubmit, wide }) {
  const box = useRef(null);
  const closeRef = useRef(close); closeRef.current = close;
  useEffect(() => {
    const back = document.activeElement;
    const key = (e) => { if (e.key === 'Escape') closeRef.current(); };
    const pop = () => closeRef.current();
    window.history.pushState({ sheet: true }, '');
    window.addEventListener('keydown', key); window.addEventListener('popstate', pop);
    document.body.classList.add('lock');
    if (!box.current.contains(document.activeElement)) box.current.focus();
    return () => {
      window.removeEventListener('keydown', key); window.removeEventListener('popstate', pop);
      document.body.classList.remove('lock');
      if (window.history.state?.sheet) window.history.back();
      back?.focus?.();
    };
  }, []);
  const Tag = onSubmit ? 'form' : 'div';
  return (
    <div className="shb" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <Tag className={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} onSubmit={onSubmit && ((e) => { e.preventDefault(); onSubmit(); })}>
        <div className="shh"><h2>{title}</h2><button type="button" className="bt q" onClick={close}>Close</button>{action}</div>
        {children}
      </Tag>
    </div>
  );
}
