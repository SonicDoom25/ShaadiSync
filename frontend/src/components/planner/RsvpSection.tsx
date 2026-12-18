import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Sparkles, UserCheck, UserX, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import type { ActivityLog, Guest } from '../../types';

interface RsvpSectionProps {
  weddingId: string;
  guests: Guest[];
  activities: ActivityLog[];
  onRefresh: () => Promise<void>;
  onRunReoptimize: () => Promise<void>;
}

export const RsvpSection: React.FC<RsvpSectionProps> = ({
  weddingId,
  guests,
  activities,
  onRefresh,
  onRunReoptimize,
}) => {
  const [busy, setBusy] = useState(false);

  const confirmed = guests.filter((g) => g.rsvp_status === 'confirmed');
  const pending = guests.filter((g) => g.rsvp_status === 'pending');
  const declined = guests.filter((g) => g.rsvp_status === 'declined');

  const pendingFamilies = useMemo(() => {
    const map = new Map<string, { family_id: string; family_name: string; ids: string[] }>();
    pending.forEach((g) => {
      const entry = map.get(g.family_id) || {
        family_id: g.family_id,
        family_name: g.family_name,
        ids: [],
      };
      entry.ids.push(g.guest_id);
      map.set(g.family_id, entry);
    });
    return Array.from(map.values());
  }, [pending]);

  const confirmFamily = async (ids: string[]) => {
    setBusy(true);
    try {
      await api.bulkUpdateGuests(weddingId, { guest_ids: ids, rsvp_status: 'confirmed' });
      await onRefresh();
      await onRunReoptimize();
    } finally {
      setBusy(false);
    }
  };

  const quickStatus = async (gid: string, status: 'confirmed' | 'declined') => {
    setBusy(true);
    try {
      await api.updateGuest(weddingId, gid, { rsvp_status: status });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const rsvpLogs = activities.filter((a) =>
    a.activity_type.includes('rsvp') || a.activity_type.includes('guest')
  );

  return (
    <section id="rsvp" className="scroll-mt-28 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
            RSVP Updates
          </h2>
          <p className="text-xs text-[#92868A]">
            Confirm late families or release cancelled seats, then reoptimize with minimal disruption
          </p>
        </div>
        <button onClick={onRunReoptimize} disabled={busy} className="btn-sage text-xs py-2 px-4">
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Reoptimize Plan
        </button>
      </div>

      {/* Live RSVP Activity Strip */}
      {rsvpLogs.length > 0 && (
        <div className="pastel-card p-3.5 bg-[#F7E5E8]/50 flex items-center gap-3 overflow-x-auto no-scrollbar text-xs">
          <Sparkles className="w-4 h-4 text-[#C7AE7B] shrink-0" />
          <div className="flex gap-4 whitespace-nowrap">
            {rsvpLogs.slice(0, 4).map((l) => (
              <span key={l.activity_id} className="text-[#51474A]">
                {l.description}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3 Compact RSVP Categories */}
      <div className="grid md:grid-cols-3 gap-4">
        {/* Confirmed */}
        <div className="pastel-card p-4 bg-white/95 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-serif text-lg font-bold text-[#51474A] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#72977C]" /> Confirmed
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E5EEE3] text-xs font-bold">
              {confirmed.length}
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1.5 text-xs">
            {confirmed.slice(0, 20).map((g) => (
              <div key={g.guest_id} className="p-2 rounded-xl bg-[#FBF8F1] flex items-center justify-between gap-2">
                <span className="truncate font-medium">{g.full_name}</span>
                <button
                  onClick={() => quickStatus(g.guest_id, 'declined')}
                  disabled={busy}
                  title="Mark cancelled"
                  className="text-[#C97878] hover:bg-[#FCEAEA] p-1 rounded-lg shrink-0"
                >
                  <UserX className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Pending */}
        <div className="pastel-card p-4 bg-white/95 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-serif text-lg font-bold text-[#51474A] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#D6A65C]" /> Pending
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FEF6E8] text-xs font-bold">
              {pending.length}
            </span>
          </div>
          {pendingFamilies.length > 0 && (
            <div className="space-y-1.5">
              {pendingFamilies.map((pf) => (
                <button
                  key={pf.family_id}
                  onClick={() => confirmFamily(pf.ids)}
                  disabled={busy}
                  className="w-full p-2.5 rounded-xl bg-[#E5EEE3]/75 hover:bg-[#E5EEE3] text-xs font-semibold text-[#51474A] flex items-center justify-between transition"
                >
                  <span>Confirm {pf.family_name} ({pf.ids.length})</span>
                  <UserCheck className="w-4 h-4 text-[#72977C]" />
                </button>
              ))}
            </div>
          )}
          <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
            {pending.map((g) => (
              <div key={g.guest_id} className="p-2 rounded-xl bg-[#FBF8F1] flex items-center justify-between">
                <span className="truncate">{g.full_name}</span>
                <button
                  onClick={() => quickStatus(g.guest_id, 'confirmed')}
                  disabled={busy}
                  className="text-[#72977C] font-semibold px-2"
                >
                  Confirm
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Declined */}
        <div className="pastel-card p-4 bg-white/95 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-serif text-lg font-bold text-[#51474A] flex items-center gap-1.5">
              <XCircle className="w-4 h-4 text-[#C97878]" /> Declined
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FCEAEA] text-xs font-bold">
              {declined.length}
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1.5 text-xs">
            {declined.map((g) => (
              <div key={g.guest_id} className="p-2 rounded-xl bg-[#FBF8F1] flex items-center justify-between">
                <span className="truncate text-[#92868A]">{g.full_name}</span>
                <button
                  onClick={() => quickStatus(g.guest_id, 'confirmed')}
                  disabled={busy}
                  className="text-[#72977C] font-semibold px-2"
                >
                  Reinstate
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
