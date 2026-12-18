import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Printer,
  Search,
} from 'lucide-react';
import { api } from '../../services/api';
import { ArchitecturalFloorPlan } from '../ArchitecturalFloorPlan';
import type { Guest, SeatingPlan, VenueTable } from '../../types';

interface FinalPlanSectionProps {
  weddingId: string;
  tables: VenueTable[];
  decor: Record<string, any>;
  guests: Guest[];
  publishedPlan: SeatingPlan | null;
  proposedPlan: SeatingPlan | null;
  onRefresh: () => Promise<void>;
}

export const FinalPlanSection: React.FC<FinalPlanSectionProps> = ({
  weddingId,
  tables,
  decor,
  guests,
  publishedPlan,
  proposedPlan,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(tables[0]?.table_id || null);
  const [tab, setTab] = useState<'map' | 'families'>('map');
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

  const highlightedTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    const set = new Set<string>();
    if (!q || !activePlan) return set;
    activePlan.assignments.forEach((a) => {
      const g = guestsById.get(a.guest_id);
      if (g && (g.full_name.toLowerCase().includes(q) || g.family_name.toLowerCase().includes(q))) {
        set.add(a.table_id);
      }
    });
    return set;
  }, [search, activePlan, guestsById]);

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
    return Array.from(map.values());
  }, [guests, tables, activePlan]);

  const handlePublish = async () => {
    if (!activePlan) return;
    setErr('');
    setMsg('');
    try {
      await api.publishPlan(weddingId, activePlan.plan_id);
      setMsg(`Published Plan v${activePlan.plan_version}. Guests can now see their table on /guest!`);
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

  const selectedTable = tables.find((t) => t.table_id === selectedTableId) || null;
  const selectedOccupants = selectedTable ? occupantsByTable[selectedTable.table_id] || [] : [];

  return (
    <section id="final-plan" className="scroll-mt-28 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
            Final Seating Plan
          </h2>
          <p className="text-xs text-[#92868A]">
            {publishedPlan
              ? `Published Plan v${publishedPlan.plan_version} • Live for Guests`
              : activePlan
              ? `Draft Plan v${activePlan.plan_version} — Publish when ready`
              : 'Generate a seating plan to preview and publish'}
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
            <Download className="w-3.5 h-3.5" /> Export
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
            onClick={() => setTab('map')}
            className={`px-3.5 py-1.5 rounded-xl font-semibold ${
              tab === 'map' ? 'bg-[#EBC5CC] text-[#51474A]' : 'bg-[#FBF8F1] text-[#92868A]'
            }`}
          >
            Venue Map &amp; Table List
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
            placeholder="Highlight guest or family..."
            className="w-full rounded-2xl border border-[#C7AE7B]/40 bg-[#FBF8F1] pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {tab === 'map' ? (
        <div className="grid xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 pastel-card p-3 sm:p-4 bg-white/95">
            <ArchitecturalFloorPlan
              tables={tables}
              decor={decor}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              occupantsByTable={occupantsByTable}
              highlightedTableIds={highlightedTables}
              mode="seating"
            />
          </div>

          <div className="xl:col-span-4 pastel-card p-5 bg-white/95 space-y-3 text-xs">
            {selectedTable ? (
              <>
                <div className="flex justify-between items-center border-b border-[#C7AE7B]/25 pb-2.5">
                  <h3 className="font-serif text-lg font-bold text-[#51474A]">
                    {selectedTable.table_name}
                  </h3>
                  <span className="font-semibold">
                    {selectedOccupants.length}/{selectedTable.capacity}
                  </span>
                </div>
                <p className="text-[#92868A] capitalize">
                  {selectedTable.zone} zone •{' '}
                  {selectedTable.is_accessible ? 'Wheelchair Accessible' : 'Standard'}
                </p>
                <div className="space-y-1.5 max-h-80 overflow-y-auto">
                  {selectedOccupants.map((g) => (
                    <div key={g.guest_id} className="p-2.5 rounded-xl bg-[#FBF8F1] flex justify-between">
                      <span className="font-medium">{g.full_name}</span>
                      <span className="text-[#92868A]">{g.family_name}</span>
                    </div>
                  ))}
                  {selectedOccupants.length === 0 && (
                    <p className="text-[#92868A] italic">No guests assigned.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-[#92868A]">Tap any table to view its guest list.</p>
            )}
          </div>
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
    </section>
  );
};
