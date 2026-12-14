import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Email sign-in: Supabase sends a link and a 6-digit code. Either works.
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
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

  async function verify(e) {
    e.preventDefault();
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    if (error) setMsg(error.message);
  }

  return (
    <div className="main" style={{ maxWidth: 460, paddingTop: '12vh' }}>
      <h1>Life Tracker</h1>
      <p className="sub">Work and home in one place.</p>
      <div className="block stack">
        {!sent ? (
          <form className="stack" onSubmit={send}>
            <div className="field"><label htmlFor="em">Email</label>
              <input id="em" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
            <button className="btn primary">Send sign-in email</button>
          </form>
        ) : (
          <form className="stack" onSubmit={verify}>
            <p>Check <b>{email}</b>. Tap the link in the email, or type the code here.</p>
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
