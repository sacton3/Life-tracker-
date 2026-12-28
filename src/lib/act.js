// Runs one change, shows the reason if it fails, and refreshes what it touched.
// names: what to load again. Leave it out for everything, or give null for nothing.
export async function runAct({ reload, say, sync, extras }, fn, names, msg) {
  try {
    const r = await fn();
    if (names !== null) reload(names);
    if (extras && names?.some((n) => ['tasks', 'meals', 'entries'].includes(n))) sync();
    if (msg) say(typeof msg === 'function' ? msg(r) : msg);
    return r === undefined || r === null ? true : r;
  } catch (e) { say(e.message, true); return false; }
}
