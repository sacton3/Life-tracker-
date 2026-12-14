import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { stamp } from '../lib/dates.js';

// Admin only: add, list and remove accounts. Each account gets its own empty Work and Home.
async function call(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (_) { /* keep msg */ }
    throw new Error(msg);
  }
  return data;
}

export default function Users() {
  const [users, setUsers] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try { setUsers((await call({ action: 'list' })).users); } catch (e) { setMsg({ bad: true, text: e.message }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await call({ action: 'create', email, password: password || undefined });
      setMsg({ text: r.invited ? `Invite sent to ${r.created}.` : `${r.created} can sign in now with the starting password.` });
      setEmail(''); setPassword('');
      load();
    } catch (err) { setMsg({ bad: true, text: err.message }); }
    setBusy(false);
  }

  async function remove(u) {
    setBusy(true); setMsg(null);
    try { await call({ action: 'delete', user_id: u.id }); setMsg({ text: `${u.email} was removed, with all of its tasks.` }); load(); }
    catch (err) { setMsg({ bad: true, text: err.message }); }
    setBusy(false); setConfirm(null);
  }

  return (
    <div className="block stack">
      <p style={{ margin: 0 }}>Each account gets its own private Work and Home lists. Nobody else can see them.</p>
      <form className="form" onSubmit={add}>
        <div className="field"><label>Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label>Starting password (optional)</label><input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave empty to email an invite" autoComplete="new-password" /></div>
        <div className="wide"><button className="btn primary" disabled={busy}>{password ? 'Add user' : 'Send invite'}</button></div>
      </form>
      {msg && <div className={'block' + (msg.bad ? ' error' : ' soon')} style={{ boxShadow: 'none' }}>{msg.text}</div>}
      {!users ? <p className="sub" style={{ margin: 0 }}>Loading users…</p> : (
        <div className="stack" style={{ gap: 8 }}>
          {users.map((u) => (
            <div key={u.id} className="row user-row">
              <div className="grow">
                <b>{u.email}</b> {u.is_admin && <span className="chip done">admin</span>} {!u.confirmed && <span className="chip soon">invited</span>}
                <div className="sub" style={{ margin: 0, fontSize: 13 }}>{u.last_sign_in_at ? 'Last signed in ' + stamp(u.last_sign_in_at) : 'Not signed in yet'}</div>
              </div>
              {!u.is_me && (confirm === u.id
                ? <><span className="sub" style={{ margin: 0 }}>Remove and delete its data?</span><button className="btn small danger" disabled={busy} onClick={() => remove(u)}>Remove</button><button className="btn small" onClick={() => setConfirm(null)}>Keep</button></>
                : <button className="btn small" onClick={() => setConfirm(u.id)}>Remove</button>)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
