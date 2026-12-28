// How much bigger letters are drawn than the em lengths beside them. It is 1 almost everywhere.
// Android apps with larger text switched on scale the letters alone, so the logo needs to know.
export function measureText() {
  const m = document.createElement('i');
  m.className = 'tzp'; m.textContent = 'x'; document.body.append(m);
  const k = m.offsetHeight / m.offsetWidth; m.remove();
  if (k > 0.3 && k < 5) document.documentElement.style.setProperty('--tz', k.toFixed(3));
}
