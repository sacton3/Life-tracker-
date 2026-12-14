import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import Logo from './Logo.jsx';

// Sign-in: email + password, or an emailed sign-in link (and code, if the email template includes one).
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState(() => localStorage.getItem('lt-signin-mode') || 'password');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (m) => { setMode(m); setMsg(''); localStorage.setItem('lt-signin-mode', m); };
  // An expired or already-used sign-in link comes back with #error_description=...
  const [msg, setMsg] = useState(() => {
    const m = window.location.hash.match(/error_description=([^&]+)/);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) + '. Send a new sign-in email.' : '';
  });

  async function send(e) {
    e.preventDefault();
    setMsg('');
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    if (error) setMsg(error.message); else setSent(true);
  }

  async function withPassword(e) {
    e.preventDefault();
    setMsg(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) setMsg(error.message === 'Invalid login credentials'
      ? "That email and password don't match. If you haven't set a password yet, use the email link once, then set one in Settings."
      : error.message);
  }

  async function verify(e) {
    e.preventDefault();
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    if (error) setMsg(error.message);
  }

  return (
    <div className="main" style={{ maxWidth: 460, paddingTop: '12vh' }}>
      <h1 className="row" style={{ gap: 12 }}><Logo size={44} /> Life Tracker</h1>
      <p className="sub">Work and home in one place.</p>
      <div className="block stack">
        {mode === 'password' ? (
          <form key="pw" className="stack" onSubmit={withPassword}>
            <div className="field"><label htmlFor="em">Email</label>
              <input id="em" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <div className="field"><label htmlFor="pw">Password</label>
              <input id="pw" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
            <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <button type="button" className="btn ghost" onClick={() => pick('link')}>Email me a sign-in link instead</button>
          </form>
        ) : !sent ? (
          <form key="link" className="stack" onSubmit={send}>
            <div className="field"><label htmlFor="em">Email</label>
              <input id="em" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <button className="btn primary">Send sign-in email</button>
            <button type="button" className="btn ghost" onClick={() => pick('password')}>Sign in with a password instead</button>
          </form>
        ) : (
          <form key="code" className="stack" onSubmit={verify}>
            <p>Check <b>{email}</b> and tap the link in the email on this device. If the email shows a 6-digit code, you can type it here instead.</p>
            <div className="field"><label htmlFor="code">Code</label>
              <input id="code" type="text" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></div>
            <div className="row"><button className="btn primary">Sign in</button><button type="button" className="btn ghost" onClick={() => setSent(false)}>Use another email</button></div>
          </form>
        )}
        {msg && <p className="chip late">{msg}</p>}
      </div>
    </div>
  );
}
