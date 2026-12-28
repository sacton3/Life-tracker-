import React, { useState } from 'react';
import { db } from '../lib/db.js';
import { told } from '../lib/google.js';
import { F } from '../ui.jsx';
import { Logo } from '../Logo.jsx';

export default function SignIn({ look }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [link, setLink] = useState(false);
  const [busy, setBusy] = useState(false);
  // An expired or used sign-in link comes back with #error_description=...
  const [msg, setMsg] = useState(() => { const m = window.location.hash.match(/error_description=([^&]+)/); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) + '. Send a new sign-in email.' : ''; });
  const [google] = useState(() => told(window.location.hash.split('/')[2]));
  const go = (fn) => async (e) => {
    e.preventDefault(); setMsg(''); setBusy(true);
    try { await fn(); } catch (x) {
      setMsg(x.message === 'Invalid login credentials' ? 'That email and password don’t match. If you’ve never set a password, use the email link.' : x.message);
    }
    setBusy(false);
  };
  const mail = <F label="Email" wide><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></F>;
  return (
    <div className="solo">
      <h1><Logo look={look} /></h1>
      {google && <p className="hint" role="status">{google} You can go back to the app now.</p>}
      {!link ? (
        <form className="fm" onSubmit={go(() => db.signIn(email, pw))}>
          {mail}<F label="Password" wide><input type="password" required autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></F>
          <div className="w btns"><button className="bt p" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" className="tx" onClick={() => { setLink(true); setMsg(''); }}>Email me a sign-in link instead</button></div>
        </form>
      ) : !sent ? (
        <form className="fm" onSubmit={go(async () => { await db.sendLink(email); setSent(true); })}>
          {mail}<div className="w btns"><button className="bt p" disabled={busy}>Send sign-in email</button><button type="button" className="tx" onClick={() => { setLink(false); setMsg(''); }}>Use a password instead</button></div>
        </form>
      ) : (
        <form className="fm" onSubmit={go(() => db.verify(email, code.trim()))}>
          <p className="w">Check <b>{email}</b> and tap the link on this device. If the email shows a code, you can type it here.</p>
          <F label="Code" wide><input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></F>
          <div className="w btns"><button className="bt p" disabled={busy}>Sign in</button><button type="button" className="tx" onClick={() => setSent(false)}>Use another email</button></div>
        </form>
      )}
      {msg && <p className="bad" role="alert">{msg}</p>}
    </div>
  );
}
