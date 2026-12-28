// Admin-only user management for Life Tracker: list, add and remove accounts.
// The caller must be signed in and marked is_admin in public.members.
// The secret key comes from the function's built-in environment and never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://sacton3.github.io/Life-tracker-/';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try { const k = JSON.parse(keys).default; if (k) return k; } catch (_) { /* fall back */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

// Whatever goes wrong, the app gets an answer it can read.
Deno.serve((req) => handle(req).catch((x) => { console.error((x as Error).message); return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500); }));

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Who is calling?
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Sign in first.' }, 401);
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: 'Sign in again.' }, 401);
  const { data: me } = await admin.from('members').select('is_admin').eq('user_id', who.user.id).maybeSingle();
  if (!me?.is_admin) return json({ error: 'Only the admin can manage users.' }, 403);

  let body: { action?: string; email?: string; password?: string; user_id?: string } = {};
  try { body = await req.json(); } catch (_) { return json({ error: 'Bad request.' }, 400); }

  if (body.action === 'list') {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) return json({ error: error.message }, 500);
    const { data: members } = await admin.from('members').select('user_id, is_admin, label');
    const byId = new Map((members || []).map((m) => [m.user_id, m]));
    const users = data.users.map((u) => ({
      id: u.id,
      email: u.email,
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      confirmed: Boolean(u.email_confirmed_at),
      is_admin: byId.get(u.id)?.is_admin ?? false,
      is_me: u.id === who.user.id,
    }));
    return json({ users });
  }

  if (body.action === 'create') {
    const email = (body.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a valid email.' }, 400);
    const password = body.password || '';
    if (password) {
      if (password.length < 8) return json({ error: 'Use a starting password of at least 8 characters.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return json({ error: error.message }, 400);
      return json({ created: data.user?.email, invited: false });
    }
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: SITE });
    if (error) return json({ error: error.message }, 400);
    return json({ created: data.user?.email, invited: true });
  }

  if (body.action === 'delete') {
    if (!body.user_id) return json({ error: 'Pick a user.' }, 400);
    if (body.user_id === who.user.id) return json({ error: "You can't remove your own account." }, 400);
    const { error } = await admin.auth.admin.deleteUser(body.user_id);
    if (error) return json({ error: error.message }, 400);
    return json({ deleted: body.user_id });
  }

  return json({ error: 'Unknown action.' }, 400);
}
