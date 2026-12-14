import React, { useState } from 'react';
import { saveSetting } from '../lib/store.js';

// "Hide done" switch. Saved with the account, so it follows the person to every device.
export function useHideDone(store) {
  const [local, setLocal] = useState(null);
  const saved = store.settings.hide_done === true;
  const on = local === null ? saved : local;
  async function toggle() {
    const next = !on;
    setLocal(next);
    const { error } = await saveSetting('hide_done', next);
    if (error) store.setError(error.message); else store.reload(['settings']);
    setLocal(null);
  }
  return [on, toggle];
}

export default function HideDone({ on, toggle }) {
  return (
    <button type="button" className={'btn small' + (on ? ' primary' : '')} aria-pressed={on} onClick={toggle}>
      {on ? 'Done hidden' : 'Hide done'}
    </button>
  );
}
