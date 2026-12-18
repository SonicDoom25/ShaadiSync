import React from 'react';
import type { VenueTemplateId } from '../types';

export interface TemplateMeta {
  id: VenueTemplateId;
  number: string;
  name: string;
  subtitle: string;
}

export const VENUE_TEMPLATES: TemplateMeta[] = [
  { id: 'classic_rounds', number: '1', name: 'Classic Round Tables', subtitle: 'Balanced grid with wide aisles' },
  { id: 'offset_wave', number: '2', name: 'Offset Wave Rounds', subtitle: 'Staggered sightlines to stage' },
  { id: 'serpentine', number: '3', name: 'Serpentine Banquet', subtitle: 'Flowing S-curve feast' },
  { id: 'double_imperial', number: '4', name: 'Double Imperial Rows', subtitle: 'Grand symmetrical columns' },
  { id: 'horseshoe', number: '5', name: 'Horseshoe Layout', subtitle: 'Intimate U-shaped courtyard' },
  { id: 'mixed_rect_round', number: '6', name: 'Mixed Rectangles + Rounds', subtitle: 'Royal blend of table shapes' },
];

export const TemplateThumbnailSVG: React.FC<{ id: VenueTemplateId }> = ({ id }) => {
  return (
    <svg viewBox="0 0 120 84" className="w-full h-20 rounded-xl bg-[#FBF8F1] border border-[#C7AE7B]/35">
      {/* Sweetheart / Stage bar */}
      <rect x="42" y="6" width="36" height="8" rx="3" fill="#EBC5CC" stroke="#C7AE7B" strokeWidth="1" />
      {id === 'classic_rounds' &&
        [24, 60, 96].flatMap((cx) =>
          [28, 50, 70].map((cy) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7.5" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          ))
        )}
      {id === 'offset_wave' &&
        [
          [24, 28], [60, 26], [96, 30],
          [38, 49], [76, 48], [104, 52],
          [24, 68], [60, 70], [92, 68],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="7" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
        ))}
      {id === 'serpentine' && (
        <path
          d="M28 24 C85 18, 95 42, 42 46 C15 49, 25 72, 92 72"
          fill="none"
          stroke="#C7AE7B"
          strokeWidth="9"
          strokeLinecap="round"
        />
      )}
      {id === 'double_imperial' && (
        <>
          <rect x="26" y="22" width="16" height="52" rx="3" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="78" y="22" width="16" height="52" rx="3" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
        </>
      )}
      {id === 'horseshoe' && (
        <>
          <rect x="26" y="22" width="68" height="11" rx="3" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="26" y="33" width="12" height="40" rx="3" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="82" y="33" width="12" height="40" rx="3" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
        </>
      )}
      {id === 'mixed_rect_round' && (
        <>
          <circle cx="26" cy="28" r="7" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="46" y="22" width="28" height="11" rx="3" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.1" />
          <circle cx="94" cy="28" r="7" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="20" y="42" width="12" height="22" rx="3" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.1" />
          <circle cx="60" cy="52" r="7.5" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.2" />
          <rect x="88" y="42" width="12" height="22" rx="3" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.1" />
          <circle cx="26" cy="72" r="6" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.1" />
          <rect x="46" y="67" width="28" height="10" rx="3" fill="#E5EEE3" stroke="#72977C" strokeWidth="1.1" />
          <circle cx="94" cy="72" r="6" fill="#FFFFFF" stroke="#C7AE7B" strokeWidth="1.1" />
        </>
      )}
    </svg>
  );
};
