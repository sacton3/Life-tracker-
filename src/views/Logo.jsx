import React from 'react';

// Logo B: one bold block with a check. Colors follow the current theme.
export default function Logo({ size = 32, tile = false }) {
  return (
    <svg className="logo" width={size} height={size} viewBox={tile ? '0 0 64 64' : '8 8 48 48'} aria-hidden="true">
      {tile && <rect width="64" height="64" rx="14" fill="var(--bg)" />}
      <rect x="13" y="13" width="41" height="41" rx="10" fill="var(--line)" />
      <rect x="10" y="10" width="41" height="41" rx="10" fill="var(--soon)" stroke="var(--line)" strokeWidth="4" />
      <path className="logo-check" d="M20 31 l8 8 l14 -16" fill="none" stroke="var(--soon-t, var(--line))" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
