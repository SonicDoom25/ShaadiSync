import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  CheckCircle2,
  Download,
  ExternalLink,
  Flame,
  Printer,
  Search,
} from 'lucide-react';
import { api } from '../../services/api';
import { RulesComplianceCard } from './RulesComplianceCard';
import type {
  Guest,
  SeatingConstraint,
  SeatingPlan,
  VenueTable,
  WeddingPreferences,
} from '../../types';

interface FinalPlanSectionProps {
  weddingId: string;
  weddingPreferences?: WeddingPreferences;
  tables: VenueTable[];
  decor?: Record<string, any>;
  guests: Guest[];
  constraints: SeatingConstraint[];
  publishedPlan: SeatingPlan | null;
  proposedPlan: SeatingPlan | null;
  onRefresh: () => Promise<void>;
  onOpenRules?: () => void;
}

export const FinalPlanSection: React.FC<FinalPlanSectionProps> = ({
  weddingId,
  weddingPreferences,
  tables,
  decor = {},
  guests,
  constraints,
  publishedPlan,
  proposedPlan,
  onRefresh,
  onOpenRules,
}) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'tables' | 'families'>('tables');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const activePlan = publishedPlan || proposedPlan;
  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);

  const occupantsByTable = useMemo(() => {
    const map: Record<string, Guest[]> = {};
    if (!activePlan) return map;
    activePlan.assignments.forEach((a) => {
      const g = guestsById.get(a.guest_id);
      if (!g) return;
      if (!map[a.table_id]) map[a.table_id] = [];
      map[a.table_id].push(g);
    });
    return map;
  }, [activePlan, guestsById]);

  const q = search.trim().toLowerCase();

  const filteredTables = useMemo(() => {
    if (!q) return tables;
    return tables.filter((t) => {
      if (t.table_name.toLowerCase().includes(q)) return true;
      const occ = occupantsByTable[t.table_id] || [];
      return occ.some(
        (g) => g.full_name.toLowerCase().includes(q) || g.family_name.toLowerCase().includes(q)
      );
    });
  }, [tables, occupantsByTable, q]);

  const familyGroupings = useMemo(() => {
    const map = new Map<string, { family_name: string; tables: Set<string>; count: number }>();
    const tablesById = new Map(tables.map((t) => [t.table_id, t.table_name]));
    const assignMap = new Map((activePlan?.assignments || []).map((a) => [a.guest_id, a.table_id]));
    guests
      .filter((g) => g.rsvp_status === 'confirmed')
      .forEach((g) => {
        const entry = map.get(g.family_id) || {
          family_name: g.family_name,
          tables: new Set<string>(),
          count: 0,
        };
        entry.count += 1;
        const tid = assignMap.get(g.guest_id);
        if (tid) entry.tables.add(tablesById.get(tid) || tid);
        map.set(g.family_id, entry);
      });
    const list = Array.from(map.values());
    return q ? list.filter((f) => f.family_name.toLowerCase().includes(q)) : list;
  }, [guests, tables, activePlan, q]);

  const handlePublish = async () => {
    if (!activePlan) return;
    setErr('');
    setMsg('');
    try {
      await api.publishPlan(weddingId, activePlan.plan_id);
      setMsg(`Published Plan v${activePlan.plan_version}. Guests can now view their table on /guest.`);
      await onRefresh();
    } catch (e: any) {
      setErr(e.message || 'Cannot publish plan.');
    }
  };

  const handleExportCsv = async () => {
    const csv = await api.downloadReportsCsv(weddingId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${weddingId}-final-seating.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
            Final Plan &amp; Export
          </h2>
          <p className="text-xs text-[#92868A]">
            {publishedPlan
              ? `Published Plan v${publishedPlan.plan_version} • Live for Guests`
              : activePlan
              ? `Draft Plan v${activePlan.plan_version} — Publish when ready`
              : 'Run Auto-Seat in Venue & Seating to generate a plan'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/guest?wedding=${encodeURIComponent(weddingId)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-ivory text-xs py-2 px-3"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Guest View
          </a>
          <button onClick={() => window.print()} className="btn-ivory text-xs py-2 px-3">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button onClick={handleExportCsv} className="btn-ivory text-xs py-2 px-3">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          {activePlan && activePlan.publication_status !== 'published' && (
            <button onClick={handlePublish} className="btn-sage text-xs py-2 px-4">
              <CheckCircle2 className="w-4 h-4" /> Publish Plan
            </button>
          )}
        </div>
      </div>

      {err && <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878] px-4 py-2.5 text-xs">{err}</div>}
      {msg && <div className="rounded-2xl bg-[#E5EEE3] border border-[#72977C] px-4 py-2.5 text-xs">{msg}</div>}

      <div className="pastel-card p-3 flex flex-wrap items-center justify-between gap-3 bg-white/95 no-print">
        <div className="flex gap-1.5 text-xs">
          <button
            onClick={() => setTab('tables')}
            className={`px-3.5 py-1.5 rounded-xl font-semibold ${
              tab === 'tables' ? 'bg-[#EBC5CC] text-[#51474A]' : 'bg-[#FBF8F1] text-[#92868A]'
            }`}
          >
            Table Directory ({filteredTables.length})
          </button>
          <button
            onClick={() => setTab('families')}
            className={`px-3.5 py-1.5 rounded-xl font-semibold ${
              tab === 'families' ? 'bg-[#EBC5CC] text-[#51474A]' : 'bg-[#FBF8F1] text-[#92868A]'
            }`}
          >
            Family Groupings ({familyGroupings.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#92868A] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter table, guest, or family..."
            className="w-full rounded-2xl border border-[#C7AE7B]/40 bg-[#FBF8F1] pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {tab === 'tables' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {filteredTables.map((t) => {
            const occ = occupantsByTable[t.table_id] || [];
            return (
              <div key={t.table_id} className="pastel-card p-4 bg-white/95 space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#C7AE7B]/20 pb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-serif text-base font-bold text-[#51474A] truncate">
                      {t.table_name}
                    </span>
                    {t.is_accessible && <Accessibility className="w-3.5 h-3.5 text-[#72977C] shrink-0" />}
                    {t.zone === 'warm' && <Flame className="w-3.5 h-3.5 text-[#D6A65C] shrink-0" />}
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#FBF8F1] border border-[#C7AE7B]/30 font-semibold">
                    {occ.length}/{t.capacity}
                  </span>
                </div>
                {occ.length === 0 ? (
                  <p className="text-[#92868A] italic">No guests assigned.</p>
                ) : (
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                    {occ.map((g) => (
                      <div key={g.guest_id} className="flex justify-between gap-2 text-[11px]">
                        <span className="font-medium text-[#51474A] truncate">{g.full_name}</span>
                        <span className="text-[#92868A] truncate shrink-0">{g.family_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {familyGroupings.map((f, idx) => (
            <div key={idx} className="pastel-card p-4 bg-white/95 flex items-center justify-between">
              <div>
                <p className="font-semibold text-[#51474A]">{f.family_name}</p>
                <p className="text-[#92868A]">{Array.from(f.tables).join(', ') || 'Unassigned'}</p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-semibold ${
                  f.tables.size <= 1 ? 'bg-[#E5EEE3] text-[#51474A]' : 'bg-[#FEF6E8] text-[#D6A65C]'
                }`}
              >
                {f.count} • {f.tables.size <= 1 ? 'Together' : `${f.tables.size} tables`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Rules Obeyed & Verification Venue Seating Map at the end of Final Plan */}
      <RulesComplianceCard
        weddingPreferences={weddingPreferences}
        constraints={constraints}
        guests={guests}
        tables={tables}
        decor={decor}
        activePlan={activePlan}
        onOpenRules={onOpenRules}
      />
    </section>
  );
};
