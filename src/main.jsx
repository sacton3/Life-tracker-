import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { measureText } from './lib/textsize.js';
import './styles.css';

measureText();
document.addEventListener('visibilitychange', measureText);

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD && !import.meta.env.VITE_DEMO) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
