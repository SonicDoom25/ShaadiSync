import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import type { Guest, SeatingPlan, VenueTable } from '../types';

export const RsvpChangesPage: React.FC = () => {
  const { activeWedding, refreshWeddings } = useApp();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [tables, setTables] = useState<VenueTable[]>([]);
  const [publishedPlan, setPublishedPlan] = useState<SeatingPlan | null>(null);
  const [proposedPlan, setProposedPlan] = useState<SeatingPlan | null>(null);

  const [search, setSearch] = useState('');
  const [conflictA, setConflictA] = useState('');
  const [conflictB, setConflictB] = useState('');

  const [running, setRunning] = useState(false);
  const [errorList, setErrorList] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  const loadData = async () => {
    if (!activeWedding) return;
    const [gList, tList, cur] = await Promise.all([
      api.listGuests(activeWedding.wedding_id),
      api.listTables(activeWedding.wedding_id),
      api.getCurrentSeating(activeWedding.wedding_id),
    ]);
    setGuests(gList);
    setTables(tList);
    setPublishedPlan(cur.published_plan);
    setProposedPlan(cur.proposed_plan);
    if (gList.length >= 2 && !conflictA) {
      setConflictA(gList[0].guest_id);
      setConflictB(gList[1].guest_id);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeWedding?.wedding_id]);

  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);
  const tablesById = useMemo(() => new Map(tables.map((t) => [t.table_id, t])), [tables]);

  const pendingFamilies = useMemo(() => {
    const map = new Map<string, { family_id: string; family_name: string; guests: Guest[] }>();
    for (const g of guests) {
      if (g.rsvp_status === 'pending') {
        const entry = map.get(g.family_id) || {
          family_id: g.family_id,
          family_name: g.family_name,
          guests: [],
        };
        entry.guests.push(g);
        map.set(g.family_id, entry);
      }
    }
    return Array.from(map.values());
  }, [guests]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const runMinimumDisruptionReopt = async () => {
    setRunning(true);
    setErrorList([]);
    setMessage('');
    try {
      const job = await api.reoptimizeSeating(activeWedding.wedding_id, {
        minimize_changes_weight: 95,
      });
      const done = await api.pollJobUntilDone(activeWedding.wedding_id, job.job_id);
      if (done.status === 'failed') {
        setErrorList(
          done.diagnostics.length > 0
            ? done.diagnostics
            : [done.error_message || 'Reoptimization failed.']
        );
      } else {
        setMessage('Generated proposed update with minimum disruption. Review changes below before publishing.');
        await loadData();
        await refreshWeddings(activeWedding.wedding_id);
      }
    } catch (err: any) {
      setErrorList([err.message || 'Reoptimization error.']);
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmPendingFamily = async (famId: string, famName: string) => {
    const ids = guests.filter((g) => g.family_id === famId && g.rsvp_status === 'pending').map((g) => g.guest_id);
    if (ids.length === 0) return;
    await api.bulkUpdateGuests(activeWedding.wedding_id, { guest_ids: ids, rsvp_status: 'confirmed' });
    setMessage(`Confirmed ${ids.length} guest(s) in ${famName}. Running minimum-disruption solver...`);
    await loadData();
    await runMinimumDisruptionReopt();
  };

  const handleGuestRsvpChange = async (g: Guest, status: 'confirmed' | 'declined' | 'pending') => {
    await api.updateGuest(activeWedding.wedding_id, g.guest_id, { rsvp_status: status });
    setMessage(`Updated ${g.full_name} RSVP to ${status}.`);
    await loadData();
    await refreshWeddings(activeWedding.wedding_id);
  };

  const handleToggleTrait = async (
    g: Guest,
    field: 'wheelchair_required' | 'warm_seating_required'
  ) => {
    await api.updateGuest(activeWedding.wedding_id, g.guest_id, {
      [field]: !g[field],
    });
    setMessage(`Updated ${g.full_name} requirement.`);
    await loadData();
    await refreshWeddings(activeWedding.wedding_id);
  };

  const handleQuickConflict = async () => {
    if (!conflictA || !conflictB || conflictA === conflictB) return;
    await api.createConstraint(activeWedding.wedding_id, {
      rule_type: 'keep_apart',
      guest_ids: [conflictA, conflictB],
      is_mandatory: true,
      description: `Last-minute conflict: keep ${guestsById.get(conflictA)?.full_name} and ${guestsById.get(conflictB)?.full_name} apart`,
    });
    setMessage('Added last-minute conflict rule. Click Reoptimize to update seating.');
    await refreshWeddings(activeWedding.wedding_id);
  };

  const handleAcceptProposed = async () => {
    if (!proposedPlan) return;
    setErrorList([]);
    try {
      await api.publishPlan(activeWedding.wedding_id, proposedPlan.plan_id);
      setMessage(`Published updated Plan v${proposedPlan.plan_version}!`);
      await loadData();
      await refreshWeddings(activeWedding.wedding_id);
    } catch (err: any) {
      setErrorList([err.message || 'Cannot publish stale or invalid plan.']);
    }
  };

  const handleRejectProposed = () => {
    setProposedPlan(null);
    setMessage('Kept existing published seating plan unchanged.');
  };

  const filteredGuests = guests.filter((g) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return g.full_name.toLowerCase().includes(q) || g.family_name.toLowerCase().includes(q);
  });

  // Diff calculation between publishedPlan and proposedPlan
  const prevMap = new Map(
    (publishedPlan?.assignments || []).map((a) => [a.guest_id, a.table_id])
  );
  const nextMap = new Map(
    (proposedPlan?.assignments || []).map((a) => [a.guest_id, a.table_id])
  );

  const movedGuests = (proposedPlan?.assignments || []).filter(
    (a) => prevMap.has(a.guest_id) && prevMap.get(a.guest_id) !== a.table_id
  );
  const newlySeated = (proposedPlan?.assignments || []).filter(
    (a) => !prevMap.has(a.guest_id)
  );
  const cancelledRemoved = (publishedPlan?.assignments || []).filter(
    (a) => proposedPlan && !nextMap.has(a.guest_id)
  );

  const hasNewProposed =
    proposedPlan && (!publishedPlan || proposedPlan.plan_id !== publishedPlan.plan_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#681E32]">
            Last-Minute RSVP &amp; Change Manager
          </h2>
          <p className="text-xs text-[#78716C]">
            Accommodate late confirmations, cancellations, or new requirements while preserving existing seats.
          </p>
        </div>

        <button
          onClick={runMinimumDisruptionReopt}
          disabled={running}
          className="btn-primary text-xs py-2.5 px-4"
        >
          <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Reoptimizing...' : 'Reoptimize (Minimize Changes)'}
        </button>
      </div>

      {errorList.length > 0 && (
        <div className="rounded-2xl bg-red-50 border border-red-300 p-4 text-xs text-red-800 space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            Infeasible Change — Existing Published Plan Preserved
          </div>
          <ul className="list-disc pl-5">
            {errorList.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">
          {message}
        </div>
      )}

      {/* Scenario D Quick Action: Pending Families */}
      {pendingFamilies.length > 0 && (
        <div className="shaadi-card p-5 space-y-3 bg-[#FBF5E6]/70">
          <div className="flex items-center gap-2 text-[#681E32]">
            <Sparkles className="w-4 h-4 text-[#C6A15B]" />
            <h3 className="font-serif text-lg font-bold">
              Pending Family Confirmations ({pendingFamilies.length} families)
            </h3>
          </div>
          <p className="text-xs text-[#78716C]">
            One-click confirm a pending family and immediately compute a minimal-disruption seating update:
          </p>
          <div className="flex flex-wrap gap-2.5">
            {pendingFamilies.map((pf) => (
              <button
                key={pf.family_id}
                onClick={() => handleConfirmPendingFamily(pf.family_id, pf.family_name)}
                disabled={running}
                className="btn-secondary text-xs py-2 px-3 bg-white"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#548D85]" />
                Confirm {pf.family_name} ({pf.guests.length} guests)
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Before vs After Comparison */}
      {hasNewProposed && proposedPlan && (
        <div className="shaadi-card p-5 border-2 border-[#C6A15B] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-[#681E32]">
                Proposed Plan v{proposedPlan.plan_version} vs. Current Published Plan
              </h3>
              <p className="text-xs text-[#78716C]">
                Solved in {proposedPlan.computation_time.toFixed(2)}s ({proposedPlan.solver_status})
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleRejectProposed} className="btn-secondary text-xs py-2 px-3">
                <XCircle className="w-4 h-4" /> Reject &amp; Keep Current
              </button>
              <button onClick={handleAcceptProposed} className="btn-sage text-xs py-2 px-4">
                <CheckCircle2 className="w-4 h-4" /> Accept &amp; Publish Plan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#FAF6ED]">
              <p className="text-[#78716C]">Confirmed</p>
              <p className="font-bold text-sm text-[#292524]">
                {publishedPlan?.statistics.total_guests_considered ?? 0} →{' '}
                {proposedPlan.statistics.total_guests_considered}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF6ED]">
              <p className="text-[#78716C]">Assigned</p>
              <p className="font-bold text-sm text-[#548D85]">
                {publishedPlan?.statistics.assigned_guests ?? 0} →{' '}
                {proposedPlan.statistics.assigned_guests}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF6ED]">
              <p className="text-[#78716C]">Available Seats</p>
              <p className="font-bold text-sm text-[#292524]">
                {publishedPlan?.statistics.available_seats ?? '-'} →{' '}
                {proposedPlan.statistics.available_seats}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-amber-800">Existing Moved</p>
              <p className="font-bold text-sm text-amber-900">
                {proposedPlan.statistics.guests_moved}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF6ED]">
              <p className="text-[#78716C]">Tables Affected</p>
              <p className="font-bold text-sm text-[#681E32]">
                {proposedPlan.statistics.tables_affected}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FAF6ED]">
              <p className="text-[#78716C]">Families Split</p>
              <p className="font-bold text-sm text-[#292524]">
                {publishedPlan?.statistics.families_split ?? '-'} →{' '}
                {proposedPlan.statistics.families_split}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#EAF3F1]">
              <p className="text-[#548D85]">Mandatory Violations</p>
              <p className="font-bold text-sm text-[#548D85]">
                {proposedPlan.statistics.mandatory_violations}
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl border border-[#C6A15B]/30 p-3 max-h-48 overflow-y-auto">
              <p className="font-semibold text-[#548D85] mb-2">
                Newly Seated ({newlySeated.length})
              </p>
              {newlySeated.length === 0 ? (
                <p className="text-[#78716C]">None</p>
              ) : (
                newlySeated.map((a) => (
                  <div key={a.guest_id} className="py-1 border-b border-stone-100 last:border-0">
                    <strong>{guestsById.get(a.guest_id)?.full_name}</strong> →{' '}
                    {tablesById.get(a.table_id)?.table_name || a.table_id}
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 max-h-48 overflow-y-auto">
              <p className="font-semibold text-amber-800 mb-2">
                Existing Guests Moved ({movedGuests.length})
              </p>
              {movedGuests.length === 0 ? (
                <p className="text-[#78716C]">Zero existing guests moved!</p>
              ) : (
                movedGuests.map((a) => (
                  <div key={a.guest_id} className="py-1 border-b border-amber-100 last:border-0 flex items-center gap-1 flex-wrap">
                    <strong>{guestsById.get(a.guest_id)?.full_name}</strong>:
                    <span>{tablesById.get(prevMap.get(a.guest_id) || '')?.table_name}</span>
                    <ArrowRight className="w-3 h-3" />
                    <span className="font-semibold text-[#681E32]">
                      {tablesById.get(a.table_id)?.table_name}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/30 p-3 max-h-48 overflow-y-auto">
              <p className="font-semibold text-red-700 mb-2">
                Cancelled / Removed ({cancelledRemoved.length})
              </p>
              {cancelledRemoved.length === 0 ? (
                <p className="text-[#78716C]">None</p>
              ) : (
                cancelledRemoved.map((a) => (
                  <div key={a.guest_id} className="py-1 border-b border-red-100 last:border-0">
                    <strong>{guestsById.get(a.guest_id)?.full_name}</strong> freed seat at{' '}
                    {tablesById.get(a.table_id)?.table_name}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Guest Status Editor + Quick Conflict Adder */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 shaadi-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-bold text-[#681E32]">
              Update Guest RSVPs &amp; Requirements
            </h3>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guest or family..."
              className="rounded-xl border border-[#C6A15B]/45 px-3 py-1.5 text-xs w-56"
            />
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-stone-100 text-xs">
            {filteredGuests.slice(0, 60).map((g) => (
              <div key={g.guest_id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#292524]">
                    {g.full_name}{' '}
                    <span className="font-normal text-[#78716C]">({g.family_name})</span>
                  </p>
                  <p className="text-[11px] text-[#78716C]">
                    Current seat: {g.assigned_table_name || 'Unassigned'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => handleToggleTrait(g, 'wheelchair_required')}
                    className={`px-2 py-1 rounded-lg border text-[11px] ${
                      g.wheelchair_required
                        ? 'bg-[#548D85] text-white border-[#548D85]'
                        : 'bg-white text-[#78716C]'
                    }`}
                  >
                    Wheelchair
                  </button>
                  <button
                    onClick={() => handleToggleTrait(g, 'warm_seating_required')}
                    className={`px-2 py-1 rounded-lg border text-[11px] ${
                      g.warm_seating_required
                        ? 'bg-[#C6A15B] text-[#292524] border-[#C6A15B] font-semibold'
                        : 'bg-white text-[#78716C]'
                    }`}
                  >
                    Warm Req
                  </button>

                  {g.rsvp_status !== 'confirmed' && (
                    <button
                      onClick={() => handleGuestRsvpChange(g, 'confirmed')}
                      className="px-2.5 py-1 rounded-lg bg-[#EAF3F1] text-[#548D85] font-semibold inline-flex items-center gap-1"
                    >
                      <UserCheck className="w-3 h-3" /> Confirm
                    </button>
                  )}
                  {g.rsvp_status !== 'declined' && (
                    <button
                      onClick={() => handleGuestRsvpChange(g, 'declined')}
                      className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold inline-flex items-center gap-1"
                    >
                      <UserX className="w-3 h-3" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 shaadi-card p-5 space-y-3 text-xs h-fit">
          <div className="flex items-center gap-2 text-[#681E32]">
            <ShieldAlert className="w-4 h-4" />
            <h3 className="font-serif text-lg font-bold">Add Last-Minute Conflict</h3>
          </div>
          <p className="text-[#78716C]">
            Add a mandatory keep-apart rule and reoptimize with minimum disruption.
          </p>
          <select
            value={conflictA}
            onChange={(e) => setConflictA(e.target.value)}
            className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
          >
            {guests.map((g) => (
              <option key={g.guest_id} value={g.guest_id}>
                {g.full_name} ({g.family_name})
              </option>
            ))}
          </select>
          <select
            value={conflictB}
            onChange={(e) => setConflictB(e.target.value)}
            className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2 bg-white"
          >
            {guests.map((g) => (
              <option key={g.guest_id} value={g.guest_id}>
                {g.full_name} ({g.family_name})
              </option>
            ))}
          </select>
          <button onClick={handleQuickConflict} className="btn-secondary w-full text-xs">
            Add Mandatory Keep-Apart Rule
          </button>
        </div>
      </div>
    </div>
  );
};
