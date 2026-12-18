import React from 'react';

export const LotusLogo: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="#681E32" stroke="#C6A15B" strokeWidth="2.5" />
    <circle cx="32" cy="32" r="24" stroke="#C6A15B" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="3 3" />
    {/* Center lotus petal */}
    <path
      d="M32 14C27 22 26 31 32 41C38 31 37 22 32 14Z"
      fill="#F4E2B8"
      stroke="#C6A15B"
      strokeWidth="1.5"
    />
    {/* Left & right inner petals */}
    <path
      d="M32 41C23 36 18 27 21 19C26 23 30 31 32 41Z"
      fill="#C6A15B"
      fillOpacity="0.85"
    />
    <path
      d="M32 41C41 36 46 27 43 19C38 23 34 31 32 41Z"
      fill="#C6A15B"
      fillOpacity="0.85"
    />
    {/* Outer petals */}
    <path
      d="M32 43C21 42 14 35 14 27C20 29 27 35 32 43Z"
      fill="#F4E2B8"
      fillOpacity="0.7"
    />
    <path
      d="M32 43C43 42 50 35 50 27C44 29 37 35 32 43Z"
      fill="#F4E2B8"
      fillOpacity="0.7"
    />
    {/* Base */}
    <path d="M22 46H42" stroke="#F4E2B8" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const FloralCorner: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <path
      d="M6 6C38 6 66 20 82 44M6 6C6 38 20 66 44 82"
      stroke="#C6A15B"
      strokeOpacity="0.45"
      strokeWidth="1.5"
    />
    <path
      d="M14 14C28 14 40 22 46 34C34 34 22 28 14 14Z"
      fill="#C6A15B"
      fillOpacity="0.22"
    />
    <path
      d="M14 14C14 28 22 40 34 46C34 34 28 22 14 14Z"
      fill="#681E32"
      fillOpacity="0.14"
    />
    <circle cx="14" cy="14" r="3.5" fill="#C6A15B" fillOpacity="0.6" />
  </svg>
);
