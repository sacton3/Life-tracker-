import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Lets the signed-in person set or change their own password.
// The password goes straight to Supabase Auth; the app never stores it.
export default function SetPassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setMsg(''); setOk(false);
    if (pw.length < 8) { setMsg('Use at least 8 characters.'); return; }
    if (pw !== pw2) { setMsg("The two passwords don't match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setPw(''); setPw2(''); setOk(true);
    setMsg('Password saved. Next time, sign in with your email and this password.');
  }

  return (
    <form className="block stack" onSubmit={save}>
      <p style={{ margin: 0 }}>Set a password so you can sign in without waiting for an email.</p>
      <div className="field"><label htmlFor="npw">New password</label>
        <input id="npw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <div className="field"><label htmlFor="npw2">Type it again</label>
        <input id="npw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
      <div><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button></div>
      {msg && <p className={'chip' + (ok ? '' : ' late')} style={{ whiteSpace: 'normal' }}>{msg}</p>}
    </form>
  );
}
