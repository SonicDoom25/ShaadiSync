import React from 'react';

/**
 * Pastel Indian Wedding & Botanical Motifs inspired by the uploaded
 * Palace & Jharokha Motifs + Peacock & Blossom Scenery references.
 */

export const ShaadiLotusIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="#F7E5E8" stroke="#C7AE7B" strokeWidth="2" />
    <circle cx="32" cy="32" r="23" stroke="#B8CBB7" strokeWidth="1.2" strokeDasharray="3 3" />
    <path d="M32 14C27 22 27 31 32 41C37 31 37 22 32 14Z" fill="#EBC5CC" stroke="#51474A" strokeOpacity="0.6" strokeWidth="1.2" />
    <path d="M32 41C23 36 18 28 21 20C26 24 30 32 32 41Z" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.2" />
    <path d="M32 41C41 36 46 28 43 20C38 24 34 32 32 41Z" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.2" />
    <path d="M32 43C21 42 15 36 15 28C21 30 27 36 32 43Z" fill="#EBC5CC" fillOpacity="0.8" />
    <path d="M32 43C43 42 49 36 49 28C43 30 37 36 32 43Z" fill="#EBC5CC" fillOpacity="0.8" />
    <path d="M22 46H42" stroke="#C7AE7B" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const JharokhaArchMotif: React.FC<{ className?: string }> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 140 150" fill="none" className={className} aria-hidden="true">
    {/* Outer scalloped palace arch */}
    <path
      d="M22 136V66C22 46 42 36 70 18C98 36 118 46 118 66V136H22Z"
      fill="#FBF8F1"
      stroke="#C7AE7B"
      strokeWidth="2"
    />
    {/* Inner cusped arch */}
    <path
      d="M36 136V74C36 62 43 56 50 54C52 46 60 40 70 34C80 40 88 46 90 54C97 56 104 62 104 74V136"
      fill="#F7E5E8"
      fillOpacity="0.55"
      stroke="#EBC5CC"
      strokeWidth="1.5"
    />
    {/* Crown lotus */}
    <path d="M70 8C66 14 66 20 70 26C74 20 74 14 70 8Z" fill="#EBC5CC" stroke="#C7AE7B" strokeWidth="1" />
    <path d="M70 26C62 23 58 18 60 13C64 16 68 20 70 26Z" fill="#B8CBB7" />
    <path d="M70 26C78 23 82 18 80 13C76 16 72 20 70 26Z" fill="#B8CBB7" />
    {/* Hanging temple bells */}
    <line x1="70" y1="34" x2="70" y2="54" stroke="#C7AE7B" strokeWidth="1.2" />
    <path d="M64 58C64 54 76 54 76 58L78 65H62L64 58Z" fill="#C7AE7B" />
    <circle cx="70" cy="67" r="2" fill="#51474A" fillOpacity="0.6" />
    {/* Botanical side vines */}
    <path d="M22 104C14 96 14 82 22 72" stroke="#72977C" strokeWidth="1.3" />
    <path d="M118 104C126 96 126 82 118 72" stroke="#72977C" strokeWidth="1.3" />
    <circle cx="16" cy="88" r="3" fill="#EBC5CC" />
    <circle cx="124" cy="88" r="3" fill="#EBC5CC" />
  </svg>
);

export const ChhatriStageMotif: React.FC<{ className?: string }> = ({ className = 'w-20 h-16' }) => (
  <svg viewBox="0 0 120 90" fill="none" className={className} aria-hidden="true">
    <path d="M25 36C25 18 46 10 60 6C74 10 95 18 95 36H25Z" fill="#F7E5E8" stroke="#C7AE7B" strokeWidth="1.8" />
    <circle cx="60" cy="4" r="3" fill="#C7AE7B" />
    <rect x="20" y="36" width="80" height="7" rx="3" fill="#EBC5CC" stroke="#C7AE7B" strokeWidth="1.2" />
    <line x1="32" y1="43" x2="32" y2="76" stroke="#C7AE7B" strokeWidth="2.5" />
    <line x1="50" y1="43" x2="50" y2="76" stroke="#C7AE7B" strokeWidth="2.5" />
    <line x1="70" y1="43" x2="70" y2="76" stroke="#C7AE7B" strokeWidth="2.5" />
    <line x1="88" y1="43" x2="88" y2="76" stroke="#C7AE7B" strokeWidth="2.5" />
    <rect x="16" y="76" width="88" height="8" rx="4" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.2" />
  </svg>
);

/**
 * Subtle watercolor Peacock & Cherry Blossom Scenery Backdrop inspired by Reference Image 1/Scenery.
 * Kept soft and low-contrast so cards and text remain effortlessly readable.
 */
export const PeacockBlossomBackdrop: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 opacity-45" aria-hidden="true">
    {/* Top-right cherry blossom branch & sage wash */}
    <svg viewBox="0 0 600 420" className="absolute -top-8 -right-10 w-[460px] sm:w-[620px] h-auto">
      <defs>
        <radialGradient id="sageWash" cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#E5EEE3" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FBF8F1" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="blushWash" cx="65%" cy="35%" r="50%">
          <stop offset="0%" stopColor="#F7E5E8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FBF8F1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="380" cy="140" r="210" fill="url(#sageWash)" />
      <circle cx="480" cy="110" r="150" fill="url(#blushWash)" />
      {/* Blossom branch */}
      <path d="M590 35C480 65 405 110 315 170M460 80C435 55 405 42 375 38M380 128C350 105 320 102 292 108" stroke="#92868A" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" fill="none" />
      {[
        [490, 52, 11], [440, 74, 13], [405, 45, 9], [372, 38, 10], [360, 116, 12],
        [318, 104, 10], [312, 168, 11], [462, 105, 9], [532, 66, 12],
      ].map(([cx, cy, r], i) => (
        <g key={i} transform={`translate(${cx}, ${cy})`}>
          <circle r={r} fill="#EBC5CC" fillOpacity="0.65" />
          <circle r={r * 0.4} fill="#FBF8F1" />
        </g>
      ))}
    </svg>

    {/* Bottom-left pastel peacock tail feather & sage botanical foliage */}
    <svg viewBox="0 0 560 400" className="absolute -bottom-10 -left-10 w-[420px] sm:w-[560px] h-auto">
      <circle cx="140" cy="290" r="200" fill="#E5EEE3" fillOpacity="0.55" />
      {/* Stylized watercolor peacock crest & tail arcs */}
      <path d="M60 360C115 280 210 250 320 270C240 315 160 355 60 360Z" fill="#B8CBB7" fillOpacity="0.4" />
      <path d="M85 350C140 295 220 280 295 305" stroke="#72977C" strokeOpacity="0.35" strokeWidth="2" fill="none" />
      {[
        [170, 310], [225, 295], [275, 298], [195, 340], [250, 330],
      ].map(([cx, cy], idx) => (
        <g key={idx} transform={`translate(${cx}, ${cy})`}>
          <ellipse rx="14" ry="9" fill="#B8CBB7" fillOpacity="0.5" />
          <ellipse rx="7" ry="4.5" fill="#C7AE7B" fillOpacity="0.55" />
          <circle r="2.5" fill="#51474A" fillOpacity="0.4" />
        </g>
      ))}
      {/* Subtle cherry blossoms */}
      {[
        [75, 240, 10], [112, 215, 12], [148, 232, 9],
      ].map(([cx, cy, r], i) => (
        <circle key={i} cx={cx} cy={cy} r={r} fill="#EBC5CC" fillOpacity="0.55" />
      ))}
    </svg>
  </div>
);
