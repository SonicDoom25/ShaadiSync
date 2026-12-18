import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Unlock,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import { FloorPlanSVG, type FloorPlanMode } from '../components/FloorPlanSVG';
import type { Guest, SeatingPlan, VenueTable } from '../types';

export const SeatingPlannerPage: React.FC = () => {
  const { activeWedding, refreshWeddings } = useApp();
  const [tables, setTables] = useState<VenueTable[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [publishedPlan, setPublishedPlan] = useState<SeatingPlan | null>(null);
  const [proposedPlan, setProposedPlan] = useState<SeatingPlan | null>(null);
  const [planHistory, setPlanHistory] = useState<SeatingPlan[]>([]);
  const [viewingPlan, setViewingPlan] = useState<'proposed' | 'published'>('proposed');

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [mode, setMode] = useState<FloorPlanMode>('occupancy');
  const [guestSearch, setGuestSearch] = useState('');

  const [solving, setSolving] = useState(false);
  const [solverError, setSolverError] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  // Manual reassignment state
  const [reassignGuestId, setReassignGuestId] = useState('');
  const [reassignTableId, setReassignTableId] = useState('');

  const loadAll = async () => {
    if (!activeWedding) return;
    const [tList, gList, cur, plans] = await Promise.all([
      api.listTables(activeWedding.wedding_id),
      api.listGuests(activeWedding.wedding_id),
      api.getCurrentSeating(activeWedding.wedding_id),
      api.listPlans(activeWedding.wedding_id),
    ]);
    setTables(tList);
    setGuests(gList);
    setPublishedPlan(cur.published_plan);
    setProposedPlan(cur.proposed_plan);
    setPlanHistory(plans);
    if (cur.proposed_plan) {
      setViewingPlan('proposed');
    } else if (cur.published_plan) {
      setViewingPlan('published');
    }
    if (tList.length > 0 && !selectedTableId) {
      setSelectedTableId(tList[0].table_id);
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeWedding?.wedding_id]);

  const activePlan =
    viewingPlan === 'proposed' && proposedPlan ? proposedPlan : publishedPlan || proposedPlan;

  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);

  const occupantsByTable = useMemo(() => {
    const map: Record<string, Guest[]> = {};
    if (!activePlan) return map;
    for (const a of activePlan.assignments) {
      const g = guestsById.get(a.guest_id);
      if (!g) continue;
      if (!map[a.table_id]) map[a.table_id] = [];
      map[a.table_id].push({ ...g, is_locked: a.is_locked });
    }
    return map;
  }, [activePlan, guestsById]);

  const highlightedTableIds = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    const set = new Set<string>();
    if (!q || !activePlan) return set;
    for (const a of activePlan.assignments) {
      const g = guestsById.get(a.guest_id);
      if (
        g &&
        (g.full_name.toLowerCase().includes(q) || g.family_name.toLowerCase().includes(q))
      ) {
        set.add(a.table_id);
      }
    }
    return set;
  }, [guestSearch, activePlan, guestsById]);

  const movedTableIds = useMemo(() => {
    const set = new Set<string>();
    if (!activePlan) return set;
    const moved = new Set(activePlan.statistics?.moved_guest_ids || []);
    const newly = new Set(activePlan.statistics?.newly_assigned_guest_ids || []);
    for (const a of activePlan.assignments) {
      if (moved.has(a.guest_id) || newly.has(a.guest_id)) {
        set.add(a.table_id);
      }
    }
    return set;
  }, [activePlan]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const runSolver = async (reoptimize: boolean) => {
    setSolving(true);
    setSolverError([]);
    setMessage('');
    try {
      const job = reoptimize
        ? await api.reoptimizeSeating(activeWedding.wedding_id)
        : await api.generateSeating(activeWedding.wedding_id);
      const done = await api.pollJobUntilDone(activeWedding.wedding_id, job.job_id);
      if (done.status === 'failed') {
        setSolverError(
          done.diagnostics.length > 0
            ? done.diagnostics
            : [done.error_message || 'Optimization failed.']
        );
      } else {
        setMessage(
          `Proposed seating plan generated (${done.solver_status}). Review the floor plan and click Publish Plan to finalize.`
        );
        await loadAll();
        await refreshWeddings(activeWedding.wedding_id);
        setViewingPlan('proposed');
      }
    } catch (err: any) {
      setSolverError([err.message || 'Solver request failed.']);
    } finally {
      setSolving(false);
    }
  };

  const handlePublish = async () => {
    if (!activePlan) return;
    setSolverError([]);
    setMessage('');
    try {
      await api.publishPlan(activeWedding.wedding_id, activePlan.plan_id);
      setMessage(`Published Plan v${activePlan.plan_version}!`);
      await loadAll();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setSolverError([err.message || 'Failed to publish plan.']);
    }
  };

  const handleRestore = async (planId: string) => {
    setSolverError([]);
    try {
      const res = await api.restorePlan(activeWedding.wedding_id, planId);
      setMessage(`Restored Plan v${res.plan_version}.`);
      await loadAll();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setSolverError([err.message || 'Could not restore historical plan.']);
    }
  };

  const handleManualMove = async (guestId: string, targetTableId: string, isLocked: boolean) => {
    if (!activePlan) return;
    setSolverError([]);
    setMessage('');
    try {
      await api.updateManualAssignments(
        activeWedding.wedding_id,
        [{ guest_id: guestId, table_id: targetTableId, is_locked: isLocked }],
        activePlan.plan_id
      );
      setMessage(`Updated assignment for ${guestsById.get(guestId)?.full_name}.`);
      await loadAll();
    } catch (err: any) {
      const details = err.detail?.errors || [err.message || 'Invalid reassignment'];
      setSolverError(details);
    }
  };

  const handleExportCsv = async () => {
    const csv = await api.downloadReportsCsv(activeWedding.wedding_id);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWedding.wedding_id}-seating-plan.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedTable = tables.find((t) => t.table_id === selectedTableId) || null;
  const selectedOccupants = selectedTable ? occupantsByTable[selectedTable.table_id] || [] : [];
  const stats = activePlan?.statistics;

  return (
    <div className="space-y-5">
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#681E32]">Smart Seating Planner</h2>
          <p className="text-xs text-[#78716C]">
            Google OR-Tools CP-SAT constraint solver with verified table inspection
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runSolver(false)}
            disabled={solving}
            className="btn-primary text-xs py-2 px-3.5"
          >
            <Cpu className="w-4 h-4" />
            {solving ? 'Optimizing...' : 'Generate Seating'}
          </button>
          <button
            onClick={() => runSolver(true)}
            disabled={solving || !publishedPlan}
            className="btn-secondary text-xs py-2 px-3.5"
          >
            <RefreshCw className="w-4 h-4" /> Reoptimize
          </button>
          {activePlan && activePlan.publication_status !== 'published' && (
            <button onClick={handlePublish} className="btn-sage text-xs py-2 px-4">
              <CheckCircle2 className="w-4 h-4" /> Publish Plan v{activePlan.plan_version}
            </button>
          )}
          <button onClick={handleExportCsv} className="btn-secondary text-xs py-2 px-3">
            <Download className="w-4 h-4" /> Export
          </button>
        </div>
      </div>

      {/* Plan Toggle Banner */}
      {proposedPlan && publishedPlan && proposedPlan.plan_id !== publishedPlan.plan_id && (
        <div className="shaadi-card p-3 bg-[#FBF5E6] flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>
            Viewing{' '}
            <strong>
              {viewingPlan === 'proposed'
                ? `Proposed Plan v${proposedPlan.plan_version}`
                : `Published Plan v${publishedPlan.plan_version}`}
            </strong>
            . Compare before publishing!
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setViewingPlan('proposed')}
              className={`px-3 py-1 rounded-lg font-medium ${
                viewingPlan === 'proposed' ? 'bg-[#681E32] text-white' : 'bg-white border'
              }`}
            >
              Proposed v{proposedPlan.plan_version}
            </button>
            <button
              onClick={() => setViewingPlan('published')}
              className={`px-3 py-1 rounded-lg font-medium ${
                viewingPlan === 'published' ? 'bg-[#681E32] text-white' : 'bg-white border'
              }`}
            >
              Published v{publishedPlan.plan_version}
            </button>
          </div>
        </div>
      )}

      {/* Diagnostics / Error Banner */}
      {solverError.length > 0 && (
        <div className="rounded-2xl bg-red-50 border border-red-300 p-4 text-xs text-red-800 space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            Solver / Validation Notice (Previous valid plan preserved)
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {solverError.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">
          {message}
        </div>
      )}

      {/* Satisfaction Summary Strip */}
      {activePlan && stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Solver Status</p>
            <p className="font-bold text-[#548D85] text-sm mt-0.5">
              {activePlan.solver_status} ({activePlan.computation_time.toFixed(2)}s)
            </p>
          </div>
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Assigned / Confirmed</p>
            <p className="font-bold text-[#681E32] text-sm mt-0.5">
              {stats.assigned_guests} / {stats.total_guests_considered}
            </p>
          </div>
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Available Seats</p>
            <p className="font-bold text-[#292524] text-sm mt-0.5">{stats.available_seats}</p>
          </div>
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Families Together</p>
            <p className="font-bold text-[#681E32] text-sm mt-0.5">
              {stats.families_kept_together} / {stats.families_total}
            </p>
          </div>
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Warm Pref Satisfied</p>
            <p className="font-bold text-amber-700 text-sm mt-0.5">
              {stats.warm_preferred_satisfied} / {stats.warm_preferred_total}
            </p>
          </div>
          <div className="shaadi-card p-3">
            <p className="text-[#78716C]">Mandatory Violations</p>
            <p className={`font-bold text-sm mt-0.5 ${stats.mandatory_violations === 0 ? 'text-[#548D85]' : 'text-red-600'}`}>
              {stats.mandatory_violations} ({stats.wheelchair_satisfied}/{stats.wheelchair_total} WC)
            </p>
          </div>
        </div>
      )}

      {/* Visualization Mode & Search Bar */}
      <div className="shaadi-card p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['occupancy', 'Table Occupancy'],
              ['warm', 'Warm Zones'],
              ['accessibility', 'Accessibility'],
              ['families', 'Family Groups'],
              ['changes', 'Seating Changes'],
              ['conflicts', 'Validation Status'],
            ] as [FloorPlanMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={`px-3 py-1.5 rounded-lg font-medium transition ${
                mode === key
                  ? 'bg-[#681E32] text-[#F4E2B8]'
                  : 'bg-[#FAF6ED] text-[#292524] hover:bg-[#F4E2B8]/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-2.5" />
          <input
            type="text"
            value={guestSearch}
            onChange={(e) => setGuestSearch(e.target.value)}
            placeholder="Locate guest or family..."
            className="w-full rounded-xl border border-[#C6A15B]/45 pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Main Split: Floor Plan + Selected Table Details */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 shaadi-card p-4">
          <FloorPlanSVG
            tables={tables}
            selectedTableId={selectedTableId}
            onSelectTable={setSelectedTableId}
            occupantsByTable={occupantsByTable}
            highlightedTableIds={highlightedTableIds}
            movedTableIds={movedTableIds}
            mode={mode}
          />
        </div>

        <div className="xl:col-span-4 space-y-5">
          {/* Table Details Panel */}
          <div className="shaadi-card p-5 space-y-4">
            {selectedTable ? (
              <>
                <div className="flex items-start justify-between border-b border-[#C6A15B]/25 pb-3">
                  <div>
                    <h3 className="font-serif text-xl font-bold text-[#681E32]">
                      {selectedTable.table_name} ({selectedTable.table_id})
                    </h3>
                    <p className="text-xs text-[#78716C] capitalize mt-0.5">
                      {selectedTable.zone} zone •{' '}
                      {selectedTable.is_accessible
                        ? `Accessible (${selectedTable.wheelchair_capacity} WC spots)`
                        : 'Standard access'}
                      {selectedTable.is_vip ? ' • VIP' : ''}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <span className="font-bold text-[#681E32] text-base">
                      {selectedOccupants.length}/{selectedTable.capacity}
                    </span>
                    <p className="text-[11px] text-[#78716C]">
                      {Math.max(0, selectedTable.capacity - selectedOccupants.length)} free
                    </p>
                  </div>
                </div>

                {selectedOccupants.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    No guests assigned to this table yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {selectedOccupants.map((g) => (
                      <div
                        key={g.guest_id}
                        className="p-2.5 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/25 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#292524] truncate">{g.full_name}</p>
                          <p className="text-[11px] text-[#78716C]">
                            {g.family_name} • {g.age_category}
                            {g.wheelchair_required ? ' • Wheelchair' : ''}
                            {g.warm_seating_required ? ' • Warm Req' : ''}
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            handleManualMove(g.guest_id, selectedTable.table_id, !g.is_locked)
                          }
                          title={g.is_locked ? 'Unlock seat' : 'Lock seat'}
                          className={`p-1.5 rounded-lg border ${
                            g.is_locked
                              ? 'bg-[#681E32] text-[#F4E2B8] border-[#681E32]'
                              : 'bg-white text-[#78716C] border-stone-200'
                          }`}
                        >
                          {g.is_locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Validated Manual Reassignment */}
                {activePlan && guests.length > 0 && (
                  <div className="pt-3 border-t border-[#C6A15B]/25 space-y-2 text-xs">
                    <p className="font-semibold text-[#681E32]">Validated Manual Move</p>
                    <select
                      value={reassignGuestId}
                      onChange={(e) => setReassignGuestId(e.target.value)}
                      className="w-full rounded-xl border border-[#C6A15B]/45 px-2.5 py-1.5 bg-white"
                    >
                      <option value="">Select guest to move...</option>
                      {guests
                        .filter((g) => g.rsvp_status === 'confirmed')
                        .map((g) => (
                          <option key={g.guest_id} value={g.guest_id}>
                            {g.full_name} ({g.family_name})
                          </option>
                        ))}
                    </select>
                    <div className="flex gap-2">
                      <select
                        value={reassignTableId || selectedTable.table_id}
                        onChange={(e) => setReassignTableId(e.target.value)}
                        className="flex-1 rounded-xl border border-[#C6A15B]/45 px-2.5 py-1.5 bg-white"
                      >
                        {tables.map((t) => (
                          <option key={t.table_id} value={t.table_id}>
                            {t.table_name} ({t.zone})
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={!reassignGuestId}
                        onClick={() =>
                          handleManualMove(
                            reassignGuestId,
                            reassignTableId || selectedTable.table_id,
                            true
                          )
                        }
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        Move &amp; Lock
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[#78716C]">Select a table to inspect its guests.</p>
            )}
          </div>

          {/* Plan Version History */}
          {planHistory.length > 0 && (
            <div className="shaadi-card p-5 space-y-2.5">
              <h3 className="font-serif text-base font-bold text-[#681E32]">Plan History</h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {planHistory.map((p) => (
                  <div
                    key={p.plan_id}
                    className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/25"
                  >
                    <div>
                      <p className="font-semibold">
                        v{p.plan_version} • {p.solver_status}
                      </p>
                      <p className="text-[11px] text-[#78716C] capitalize">
                        {p.publication_status} • {p.computation_time.toFixed(2)}s
                      </p>
                    </div>
                    {p.publication_status !== 'published' && (
                      <button
                        onClick={() => handleRestore(p.plan_id)}
                        className="btn-secondary text-[11px] py-1 px-2.5"
                      >
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
