import React, { useState } from 'react';
import { Accessibility, AlertTriangle, CheckCircle2, Flame } from 'lucide-react';
import type { DashboardData, Guest, SeatingPlan, VenueTable } from '../../types';

interface AccessibilitySectionProps {
  dashboard: DashboardData | null;
  tables: VenueTable[];
  guests: Guest[];
  activePlan: SeatingPlan | null;
}

export const AccessibilitySection: React.FC<AccessibilitySectionProps> = ({
  dashboard,
  tables,
  guests,
  activePlan,
}) => {
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);

  const accessibleTables = tables.filter((t) => t.is_accessible);
  const confirmedWc = guests.filter((g) => g.rsvp_status === 'confirmed' && g.wheelchair_required);
  const assignedIds = new Set((activePlan?.assignments || []).map((a) => a.guest_id));
  const unassignedWc = confirmedWc.filter((g) => !assignedIds.has(g.guest_id)).length;

  const wcCap = accessibleTables.reduce(
    (s, t) => s + Math.min(t.capacity, t.wheelchair_capacity),
    0
  );
  const wcUsed = confirmedWc.length - unassignedWc;
  const wcAvail = Math.max(0, wcCap - wcUsed);
  const insufficient = confirmedWc.length > wcCap;

  const guestsById = new Map(guests.map((g) => [g.guest_id, g]));
  const selectedTable = accessibleTables.find((t) => t.table_id === selectedTableId) || accessibleTables[0] || null;
  const selectedOccupants = selectedTable
    ? (activePlan?.assignments || [])
        .filter((a) => a.table_id === selectedTable.table_id)
        .map((a) => guestsById.get(a.guest_id))
        .filter(Boolean) as Guest[]
    : [];

  return (
    <section id="accessibility" className="scroll-mt-28 space-y-4">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
          Wheelchair &amp; Warm Seating
        </h2>
        <p className="text-xs text-[#92868A]">
          Tap any accessible table to inspect wheelchair guests and remaining spots
        </p>
      </div>

      {insufficient && (
        <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878] p-4 text-xs text-[#51474A] flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-[#C97878] shrink-0" />
          <span>
            <strong>Insufficient accessible capacity:</strong> {confirmedWc.length} confirmed wheelchair
            users need accessible seats, but only {wcCap} wheelchair spaces are configured. Enable
            more accessible tables in Venue Designer before optimizing.
          </span>
        </div>
      )}

      {/* 5 Clean Overview Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
        {[
          { label: 'Wheelchair Users', val: confirmedWc.length, bg: 'bg-[#E5EEE3]' },
          { label: 'Accessible Tables', val: accessibleTables.length, bg: 'bg-white' },
          { label: 'Wheelchair Capacity', val: wcCap, bg: 'bg-white' },
          { label: 'Available WC Spots', val: wcAvail, bg: 'bg-[#E5EEE3]' },
          { label: 'Unassigned WC', val: unassignedWc, bg: unassignedWc > 0 ? 'bg-[#FEF6E8]' : 'bg-white' },
        ].map((item) => (
          <div key={item.label} className={`pastel-card ${item.bg} p-4`}>
            <p className="font-serif text-2xl font-bold text-[#51474A]">{item.val}</p>
            <p className="text-[11px] text-[#92868A] mt-0.5">{item.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Clickable Accessible Tables */}
        <div className="lg:col-span-7 grid sm:grid-cols-2 gap-3">
          {accessibleTables.map((t) => {
            const occHere = (activePlan?.assignments || []).filter((a) => a.table_id === t.table_id);
            const wcHere = occHere.filter((a) => guestsById.get(a.guest_id)?.wheelchair_required).length;
            const isSel = selectedTable?.table_id === t.table_id;
            return (
              <button
                key={t.table_id}
                onClick={() => setSelectedTableId(t.table_id)}
                className={`pastel-card p-4 text-left transition ${
                  isSel ? 'ring-2 ring-[#72977C] bg-[#E5EEE3]/50' : 'bg-white/95'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif font-bold text-[#51474A] flex items-center gap-1.5">
                    <Accessibility className="w-4 h-4 text-[#72977C]" />
                    {t.table_name}
                  </span>
                  <span className="text-xs font-semibold text-[#72977C]">
                    {wcHere}/{t.wheelchair_capacity} WC
                  </span>
                </div>
                <p className="text-xs text-[#92868A] capitalize mt-1 flex items-center gap-2">
                  <span>{t.zone} zone</span> • <span>{occHere.length}/{t.capacity} total seats</span>
                  {t.zone === 'warm' && <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />}
                </p>
              </button>
            );
          })}
        </div>

        {/* Selected Table Accessibility Detail */}
        <div className="lg:col-span-5 pastel-card p-5 bg-white/95 space-y-3 text-xs">
          {selectedTable ? (
            <>
              <div className="flex items-center justify-between border-b border-[#C7AE7B]/25 pb-2.5">
                <h3 className="font-serif text-lg font-bold text-[#51474A]">
                  {selectedTable.table_name} Details
                </h3>
                <span className="inline-flex items-center gap-1 text-[#72977C] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Accessible
                </span>
              </div>
              <p className="text-[#92868A]">
                Warm seating capacity in venue: {dashboard?.warm_seating_required ?? 0} mandatory /{' '}
                {dashboard?.warm_seating_capacity ?? 0} warm seats.
              </p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {selectedOccupants.length === 0 ? (
                  <p className="text-[#92868A] italic">No guests assigned yet.</p>
                ) : (
                  selectedOccupants.map((g) => (
                    <div key={g.guest_id} className="p-2.5 rounded-xl bg-[#FBF8F1] flex justify-between">
                      <span className="font-medium">{g.full_name}</span>
                      <span className="text-[#92868A]">
                        {g.wheelchair_required ? '♿ Wheelchair' : g.family_name}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <p className="text-[#92868A]">No accessible tables configured yet.</p>
          )}
        </div>
      </div>
    </section>
  );
};
