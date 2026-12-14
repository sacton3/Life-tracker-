import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { THEMES, THEME_ORDER, sunTimes } from '../lib/themes.js';
import SetPassword from './SetPassword.jsx';
import Users from './Users.jsx';

export default function Settings({ prefs, setPrefs, store, isOwner, user, member }) {
  const [note, setNote] = useState('');
  const [words, setWords] = useState('');
  useEffect(() => { setNote(store.settings.daily_note || ''); }, [store.settings.daily_note]);
  useEffect(() => { setWords((store.settings.shopping_words || []).join(', ')); }, [store.settings.shopping_words]);
  const { sunset } = sunTimes();

  async function saveSetting(key, value) {
    const { error } = await supabase.from('settings').upsert({ key, value }, { onConflict: 'account_id,key' });
    if (error) store.setError(error.message);
  }

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Signed in as {user.email} · {member.is_admin ? 'admin' : member.role === 'owner' ? 'owner' : 'view only'}</p>

      <h2>Theme on this device</h2>
      <div className="swatches">
        {THEME_ORDER.map((k) => {
          const t = THEMES[k];
          return (
            <button key={k} className={'block swatch' + (prefs.theme === k ? ' on' : '')} onClick={() => setPrefs({ theme: k })}>
              <div className="top" style={{ background: t.bg, color: t.line }}>
                <i style={{ background: t.work }} /><i style={{ background: t.home }} /><i style={{ background: t.late }} /><i style={{ background: t.soon }} />
              </div>
              <div className="name">{t.name}<div className="sub" style={{ margin: 0, fontSize: 12 }}>{t.kind}</div></div>
            </button>
          );
        })}
      </div>
      <label className="row" style={{ marginTop: 14 }}>
        <input type="checkbox" checked={prefs.nightAfterSunset} onChange={(e) => setPrefs({ nightAfterSunset: e.target.checked })} />
        Switch to Night after sunset (today about {sunset.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })})
      </label>

      <h2>Room screen</h2>
      <div className="block stack">
        <p style={{ margin: 0 }}>Open <a href="#/room">the room screen</a> on the wall display. It shows the clock, today's home tasks and the shopping list, and updates by itself.</p>
        <div className="row">
          <span>Room screen theme:</span>
          <select value={prefs.roomTheme || ''} onChange={(e) => setPrefs({ roomTheme: e.target.value || undefined })} style={{ width: 'auto' }}>
            <option value="">Same as this device</option>
            {THEME_ORDER.map((k) => <option key={k} value={k}>{THEMES[k].name}</option>)}
          </select>
        </div>
      </div>

      {isOwner && (
        <>
          <h2>Note for today</h2>
          <div className="block stack">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Shows on Today and on the room screen" />
            <div><button className="btn" onClick={() => saveSetting('daily_note', note)}>Save note</button></div>
          </div>
          <h2>Shopping words</h2>
          <div className="block stack">
            <p style={{ margin: 0 }}>A task that starts with one of these goes on the shopping list.</p>
            <input type="text" value={words} onChange={(e) => setWords(e.target.value)} />
            <div><button className="btn" onClick={() => saveSetting('shopping_words', words.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean))}>Save words</button></div>
          </div>
        </>
      )}

      {member.is_admin && (
        <>
          <h2>Users</h2>
          <Users />
        </>
      )}

      <h2>Reports</h2>
      <div className="block row">
        <span className="grow">Morning report, task status and L10 synopsis, ready to print or save as PDF.</span>
        <a className="btn" href="#/reports" style={{ textDecoration: 'none' }}>Open reports</a>
      </div>

      <h2>Account</h2>
      <h3 style={{ margin: '0 0 8px' }}>Password</h3>
      <SetPassword />
      <div className="row" style={{ marginTop: 14 }}>
        <a className="btn" href="#/inbox" style={{ textDecoration: 'none' }}>Inbox</a>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </>
  );
}
