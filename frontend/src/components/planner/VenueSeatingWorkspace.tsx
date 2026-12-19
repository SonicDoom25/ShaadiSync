import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Accessibility,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Cpu,
  Flame,
  GripVertical,
  LayoutTemplate,
  Lock,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Unlock,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { ArchitecturalFloorPlan } from '../ArchitecturalFloorPlan';
import { TemplateThumbnailSVG, VENUE_TEMPLATES } from '../VenueTemplateThumbnails';
import type {
  DashboardData,
  Guest,
  SeatingPlan,
  TableZone,
  VenueTable,
  VenueTemplateId,
} from '../../types';

interface VenueSeatingWorkspaceProps {
  weddingId: string;
  dashboard: DashboardData | null;
  tables: VenueTable[];
  decor: Record<string, any>;
  guests: Guest[];
  publishedPlan: SeatingPlan | null;
  proposedPlan: SeatingPlan | null;
  planHistory: SeatingPlan[];
  initialMode?: 'seat' | 'venue';
  initialFilter?: 'all' | 'accessible' | 'warm';
  onRefresh: () => Promise<void>;
}

interface DragPayload {
  guestIds: string[];
  label: string;
}

export const VenueSeatingWorkspace: React.FC<VenueSeatingWorkspaceProps> = ({
  weddingId,
  dashboard,
  tables: initialTables,
  decor: initialDecor,
  guests,
  publishedPlan,
  proposedPlan,
  planHistory,
  initialMode = 'seat',
  initialFilter = 'all',
  onRefresh,
}) => {
  // Unified mode: Seat Guests (Seating + Accessibility) vs Edit Venue (Layout + Templates + Table Accessibility)
  const [mode, setMode] = useState<'seat' | 'venue'>(initialMode);
  const [tableFilter, setTableFilter] = useState<'all' | 'accessible' | 'warm'>(initialFilter);
  const [mapSearch, setMapSearch] = useState('');

  // Venue editing state
  const [tables, setTables] = useState<VenueTable[]>(initialTables);
  const [decor, setDecor] = useState<Record<string, any>>(initialDecor || {});
  const [venueHistory, setVenueHistory] = useState<VenueTable[][]>([]);
  const [venueRedo, setVenueRedo] = useState<VenueTable[][]>([]);
  const [venueDirty, setVenueDirty] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [savingVenue, setSavingVenue] = useState(false);

  // Seating canvas state
  const [viewTarget, setViewTarget] = useState<'proposed' | 'published'>('proposed');
  const [trayTab, setTrayTab] = useState<'unassigned' | 'needs' | 'families' | 'updates'>('unassigned');
  const [traySearch, setTraySearch] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(initialTables[0]?.table_id || null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Drag & drop (desktop HTML5 + touch pointer)
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [touchPos, setTouchPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredDropTableId, setHoveredDropTableId] = useState<string | null>(null);
  const [assigningGuest, setAssigningGuest] = useState<Guest | null>(null);

  // Solver & undo state
  const [solving, setSolving] = useState(false);
  const [toast, setToast] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null);
  const [undoStack, setUndoStack] = useState<
    { planId: string; updates: { guest_id: string; table_id: string; is_locked: boolean }[] }[]
  >([]);

  useEffect(() => {
    setTables(initialTables);
    setDecor(initialDecor || {});
    setVenueDirty(false);
    if (initialTables.length > 0 && !selectedTableId) {
      setSelectedTableId(initialTables[0].table_id);
    }
  }, [initialTables, initialDecor]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setTableFilter(initialFilter);
  }, [initialFilter]);

  const showToast = (type: 'error' | 'success' | 'info', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4500);
  };

  const activePlan =
    viewTarget === 'proposed' && proposedPlan
      ? proposedPlan
      : publishedPlan || proposedPlan;

  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);
  const tablesById = useMemo(() => new Map(tables.map((t) => [t.table_id, t])), [tables]);

  const assignmentByGuest = useMemo(() => {
    const map = new Map<string, { table_id: string; is_locked: boolean }>();
    if (!activePlan) return map;
    activePlan.assignments.forEach((a) =>
      map.set(a.guest_id, { table_id: a.table_id, is_locked: a.is_locked })
    );
    return map;
  }, [activePlan]);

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

  // Accessibility & Warm Zone live metrics (computed from live tables + plan)
  const accessibleTables = useMemo(() => tables.filter((t) => t.is_accessible), [tables]);
  const warmTables = useMemo(() => tables.filter((t) => t.zone === 'warm'), [tables]);
  const confirmedWc = useMemo(
    () => guests.filter((g) => g.rsvp_status === 'confirmed' && g.wheelchair_required),
    [guests]
  );
  const unassignedWc = useMemo(
    () => confirmedWc.filter((g) => !assignmentByGuest.has(g.guest_id)).length,
    [confirmedWc, assignmentByGuest]
  );
  const wcCap = useMemo(
    () => accessibleTables.reduce((s, t) => s + Math.min(t.capacity, t.wheelchair_capacity), 0),
    [accessibleTables]
  );
  const wcUsed = confirmedWc.length - unassignedWc;
  const wcInsufficient = confirmedWc.length > wcCap;

  const warmCap = useMemo(() => warmTables.reduce((s, t) => s + t.capacity, 0), [warmTables]);
  const warmReq = dashboard?.warm_seating_required ?? guests.filter((g) => g.rsvp_status === 'confirmed' && g.warm_seating_required).length;

  // Map highlighting for Accessibility / Warm filters & Search
  const highlightedTableIds = useMemo(() => {
    const set = new Set<string>();
    const sq = mapSearch.trim().toLowerCase();

    if (tableFilter === 'accessible') {
      accessibleTables.forEach((t) => set.add(t.table_id));
    } else if (tableFilter === 'warm') {
      warmTables.forEach((t) => set.add(t.table_id));
    }

    if (sq) {
      const matched = new Set<string>();
      tables.forEach((t) => {
        if (t.table_name.toLowerCase().includes(sq) || t.table_id.toLowerCase().includes(sq)) {
          matched.add(t.table_id);
        }
      });
      if (activePlan) {
        activePlan.assignments.forEach((a) => {
          const g = guestsById.get(a.guest_id);
          if (g && (g.full_name.toLowerCase().includes(sq) || g.family_name.toLowerCase().includes(sq))) {
            matched.add(a.table_id);
          }
        });
      }
      if (tableFilter === 'all') {
        return matched;
      }
      // Intersect with active filter
      return new Set(Array.from(matched).filter((id) => set.has(id)));
    }
    return set;
  }, [tableFilter, mapSearch, accessibleTables, warmTables, tables, activePlan, guestsById]);

  // Guest tray lists
  const unassignedConfirmed = useMemo(
    () => guests.filter((g) => g.rsvp_status === 'confirmed' && !assignmentByGuest.has(g.guest_id)),
    [guests, assignmentByGuest]
  );

  const needsGuests = useMemo(
    () =>
      guests.filter(
        (g) =>
          g.rsvp_status === 'confirmed' &&
          (g.wheelchair_required || g.warm_seating_required)
      ),
    [guests]
  );

  const newlyConfirmedGuests = useMemo(() => {
    if (!publishedPlan) return unassignedConfirmed;
    const pubSet = new Set(publishedPlan.assignments.map((a) => a.guest_id));
    return guests.filter((g) => g.rsvp_status === 'confirmed' && !pubSet.has(g.guest_id));
  }, [guests, publishedPlan, unassignedConfirmed]);

  const recentlyCancelled = useMemo(() => {
    if (!publishedPlan) return guests.filter((g) => g.rsvp_status === 'declined');
    const pubSet = new Set(publishedPlan.assignments.map((a) => a.guest_id));
    return guests.filter((g) => g.rsvp_status === 'declined' && pubSet.has(g.guest_id));
  }, [guests, publishedPlan]);

  const familyGroups = useMemo(() => {
    const map = new Map<string, { family_id: string; family_name: string; members: Guest[] }>();
    guests
      .filter((g) => g.rsvp_status === 'confirmed')
      .forEach((g) => {
        const entry = map.get(g.family_id) || {
          family_id: g.family_id,
          family_name: g.family_name,
          members: [],
        };
        entry.members.push(g);
        map.set(g.family_id, entry);
      });
    return Array.from(map.values());
  }, [guests]);

  const changedTableIds = useMemo(() => {
    const set = new Set<string>();
    if (!proposedPlan || !publishedPlan || proposedPlan.plan_id === publishedPlan.plan_id) return set;
    const prev = new Map(publishedPlan.assignments.map((a) => [a.guest_id, a.table_id]));
    proposedPlan.assignments.forEach((a) => {
      if (!prev.has(a.guest_id) || prev.get(a.guest_id) !== a.table_id) {
        set.add(a.table_id);
        const oldT = prev.get(a.guest_id);
        if (oldT) set.add(oldT);
      }
    });
    return set;
  }, [proposedPlan, publishedPlan]);

  // --- Venue layout actions ---
  const commitVenueHistory = (nextTables: VenueTable[]) => {
    setVenueHistory((h) => [...h.slice(-14), tables]);
    setVenueRedo([]);
    setTables(nextTables);
    setVenueDirty(true);
  };

  const handleVenueUndo = () => {
    if (venueHistory.length === 0) return;
    const prev = venueHistory[venueHistory.length - 1];
    setVenueRedo((r) => [...r, tables]);
    setVenueHistory((h) => h.slice(0, -1));
    setTables(prev);
    setVenueDirty(true);
  };

  const handleVenueRedo = () => {
    if (venueRedo.length === 0) return;
    const next = venueRedo[venueRedo.length - 1];
    setVenueHistory((h) => [...h, tables]);
    setVenueRedo((r) => r.slice(0, -1));
    setTables(next);
    setVenueDirty(true);
  };

  const handleApplyTemplate = async (templateId: VenueTemplateId) => {
    setSavingVenue(true);
    try {
      const count = Math.max(12, tables.length || 42);
      const res = await api.applyVenueTemplate(weddingId, templateId, count, 10);
      commitVenueHistory(res.tables);
      setDecor(res.decor);
      setSelectedTableId(res.tables[0]?.table_id || null);
      setVenueDirty(false);
      setTemplatesOpen(false);
      showToast('success', `Applied "${VENUE_TEMPLATES.find((t) => t.id === templateId)?.name}" layout.`);
      await onRefresh();
    } finally {
      setSavingVenue(false);
    }
  };

  const updateTable = (tid: string, patch: Partial<VenueTable>, recordHistory = true) => {
    const next = tables.map((t) => {
      if (t.table_id !== tid) return t;
      const merged = { ...t, ...patch };
      if (patch.is_accessible === false) {
        merged.wheelchair_capacity = 0;
        merged.companion_capacity = 0;
      } else if (patch.is_accessible === true && merged.wheelchair_capacity === 0) {
        merged.wheelchair_capacity = 2;
        merged.companion_capacity = 2;
      }
      return merged;
    });
    if (recordHistory) commitVenueHistory(next);
    else {
      setTables(next);
      setVenueDirty(true);
    }
  };

  const addTable = () => {
    const n = tables.length + 1;
    const tid = tables.some((t) => t.table_id === `T${String(n).padStart(2, '0')}`)
      ? `T${Date.now().toString().slice(-4)}`
      : `T${String(n).padStart(2, '0')}`;
    const newTb: VenueTable = {
      wedding_id: weddingId,
      table_id: tid,
      table_name: `Table ${n}`,
      capacity: 10,
      wheelchair_capacity: 0,
      companion_capacity: 0,
      zone: 'regular',
      is_accessible: false,
      position_x: 590,
      position_y: 430,
      shape: 'round',
      rotation: 0,
      width: 88,
      height: 44,
      is_vip: false,
    };
    commitVenueHistory([...tables, newTb]);
    setSelectedTableId(tid);
  };

  const removeTable = (tid: string) => {
    commitVenueHistory(tables.filter((t) => t.table_id !== tid));
    if (selectedTableId === tid) setSelectedTableId(null);
  };

  const handleSaveVenue = async () => {
    setSavingVenue(true);
    try {
      await api.saveVenue(weddingId, tables, decor);
      setVenueDirty(false);
      showToast('success', `Saved venue layout (${tables.length} tables).`);
      await onRefresh();
    } catch (err: any) {
      showToast('error', err.message || 'Could not save venue layout.');
    } finally {
      setSavingVenue(false);
    }
  };

  // --- Seating actions ---
  const executeValidatedMove = async (guestIds: string[], targetTableId: string, lockOnMove = true) => {
    if (!activePlan) {
      showToast('error', 'Click Auto-Seat All first to create an initial seating plan.');
      return;
    }
    const updates = guestIds.map((gid) => ({
      guest_id: gid,
      table_id: targetTableId,
      is_locked: lockOnMove,
    }));
    try {
      const check = await api.validateMove(weddingId, updates, activePlan.plan_id);
      if (!check.valid) {
        showToast('error', check.errors[0] || 'Invalid table assignment.');
        return;
      }
      const undoUpdates = guestIds
        .map((gid) => {
          const prev = assignmentByGuest.get(gid);
          return prev ? { guest_id: gid, table_id: prev.table_id, is_locked: prev.is_locked } : null;
        })
        .filter(Boolean) as { guest_id: string; table_id: string; is_locked: boolean }[];

      await api.updateManualAssignments(weddingId, updates, activePlan.plan_id);
      if (undoUpdates.length > 0) {
        setUndoStack((s) => [...s.slice(-9), { planId: activePlan.plan_id, updates: undoUpdates }]);
      }
      const tName = tablesById.get(targetTableId)?.table_name || targetTableId;
      showToast(
        'success',
        guestIds.length === 1
          ? `Seated ${guestsById.get(guestIds[0])?.full_name} at ${tName}.`
          : `Seated ${guestIds.length} guests at ${tName}.`
      );
      await onRefresh();
    } catch (err: any) {
      const errs = err.detail?.errors;
      showToast('error', (errs && errs[0]) || err.message || 'Move rejected by solver validator.');
    }
  };

  const handleUndoMove = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    await api.updateManualAssignments(weddingId, last.updates, last.planId);
    setUndoStack((s) => s.slice(0, -1));
    showToast('info', 'Undid last manual seating change.');
    await onRefresh();
  };

  const handleToggleLock = async (g: Guest, tableId: string) => {
    if (!activePlan) return;
    await api.updateManualAssignments(
      weddingId,
      [{ guest_id: g.guest_id, table_id: tableId, is_locked: !g.is_locked }],
      activePlan.plan_id
    );
    await onRefresh();
  };

  const runSolver = async (reoptimize: boolean) => {
    setSolving(true);
    try {
      const job = reoptimize
        ? await api.reoptimizeSeating(weddingId, { minimize_changes_weight: 95 })
        : await api.generateSeating(weddingId);
      const done = await api.pollJobUntilDone(weddingId, job.job_id);
      if (done.status === 'failed') {
        showToast('error', done.diagnostics[0] || done.error_message || 'No feasible seating plan found.');
      } else {
        setViewTarget('proposed');
        showToast('success', `Proposed Plan ready (${done.solver_status}). Review or accept changes.`);
        await onRefresh();
      }
    } catch (err: any) {
      showToast('error', err.message || 'Optimization error.');
    } finally {
      setSolving(false);
    }
  };

  const handleAcceptProposed = async () => {
    if (!proposedPlan) return;
    try {
      await api.publishPlan(weddingId, proposedPlan.plan_id);
      showToast('success', `Published Plan v${proposedPlan.plan_version}!`);
      await onRefresh();
    } catch (err: any) {
      showToast('error', err.message || 'Cannot publish stale plan.');
    }
  };

  const handleRestorePrevious = async () => {
    const prev = planHistory.find((p) => p.plan_id !== activePlan?.plan_id);
    if (!prev) return;
    try {
      await api.restorePlan(weddingId, prev.plan_id);
      showToast('info', `Restored Plan v${prev.plan_version}.`);
      await onRefresh();
    } catch (err: any) {
      showToast('error', err.message || 'Could not restore previous plan.');
    }
  };

  // Touch drag helpers
  const detectTableUnderPoint = (clientX: number, clientY: number): string | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const g = (el as Element).closest?.('[data-table-id]');
      if (g) return g.getAttribute('data-table-id');
    }
    return null;
  };

  const startTouchDrag = (payload: DragPayload, e: React.TouchEvent) => {
    const t = e.touches[0];
    setDragPayload(payload);
    setTouchPos({ x: t.clientX, y: t.clientY });
  };

  const moveTouchDrag = (e: React.TouchEvent) => {
    if (!dragPayload) return;
    const t = e.touches[0];
    setTouchPos({ x: t.clientX, y: t.clientY });
    setHoveredDropTableId(detectTableUnderPoint(t.clientX, t.clientY));
  };

  const endTouchDrag = async (e: React.TouchEvent) => {
    if (!dragPayload) return;
    const t = e.changedTouches[0];
    const targetTid = detectTableUnderPoint(t.clientX, t.clientY);
    const payload = dragPayload;
    setDragPayload(null);
    setTouchPos(null);
    setHoveredDropTableId(null);
    if (targetTid) {
      await executeValidatedMove(payload.guestIds, targetTid);
    }
  };

  const q = traySearch.trim().toLowerCase();
  const filterGuestList = (list: Guest[]) =>
    list.filter(
      (g) => !q || g.full_name.toLowerCase().includes(q) || g.family_name.toLowerCase().includes(q)
    );

  const selectedTable = tables.find((t) => t.table_id === selectedTableId) || null;
  const selectedOccupants = selectedTable ? occupantsByTable[selectedTable.table_id] || [] : [];
  const selectedWcCount = selectedOccupants.filter((g) => g.wheelchair_required).length;

  const hasPendingProposal =
    proposedPlan && (!publishedPlan || proposedPlan.plan_id !== publishedPlan.plan_id);
  const prevMap = new Map((publishedPlan?.assignments || []).map((a) => [a.guest_id, a.table_id]));
  const newlySeatedCount = proposedPlan
    ? proposedPlan.assignments.filter((a) => !prevMap.has(a.guest_id)).length
    : 0;
  const movedCount = proposedPlan
    ? proposedPlan.assignments.filter((a) => prevMap.has(a.guest_id) && prevMap.get(a.guest_id) !== a.table_id).length
    : 0;

  const activeTemplate = decor?.template_id || 'classic_rounds';
  const minAisleCm = Number(decor?.min_aisle_width_cm ?? 150);
  const aisleValid = minAisleCm >= 120;

  return (
    <section className="space-y-4">
      {/* Unified Header + Mode Toggle + Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-2xl bg-white border border-[#C7AE7B]/40 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setMode('seat')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                mode === 'seat'
                  ? 'bg-[#EBC5CC] text-[#51474A]'
                  : 'text-[#92868A] hover:text-[#51474A]'
              }`}
            >
              Seat Guests
            </button>
            <button
              type="button"
              onClick={() => setMode('venue')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                mode === 'venue'
                  ? 'bg-[#E5EEE3] text-[#51474A]'
                  : 'text-[#92868A] hover:text-[#51474A]'
              }`}
            >
              Edit Venue &amp; Access
            </button>
          </div>
          <p className="text-xs text-[#92868A] hidden md:block">
            {mode === 'seat'
              ? 'Drag guests onto tables or auto-seat with live accessibility validation'
              : 'Drag tables, apply templates, and configure wheelchair spots & zones'}
          </p>
        </div>

        {mode === 'seat' ? (
          <div className="flex flex-wrap items-center gap-2">
            {undoStack.length > 0 && (
              <button onClick={handleUndoMove} className="btn-ivory text-xs py-2 px-3">
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
            )}
            {planHistory.length > 1 && (
              <button onClick={handleRestorePrevious} className="btn-ivory text-xs py-2 px-3">
                <RotateCcw className="w-3.5 h-3.5" /> Restore Prev
              </button>
            )}
            <button
              onClick={() => runSolver(false)}
              disabled={solving}
              className="btn-blush text-xs py-2 px-3.5"
            >
              <Cpu className={`w-4 h-4 ${solving ? 'animate-spin' : ''}`} />
              {solving ? 'Solving...' : 'Auto-Seat All'}
            </button>
            <button
              onClick={() => runSolver(true)}
              disabled={solving || !publishedPlan}
              className="btn-sage text-xs py-2 px-3.5"
            >
              <RefreshCw className={`w-4 h-4 ${solving ? 'animate-spin' : ''}`} />
              Reoptimize
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTemplatesOpen((o) => !o)}
              className={`btn-ivory text-xs py-2 px-3 ${templatesOpen ? 'bg-[#F7E5E8]/60' : ''}`}
            >
              <LayoutTemplate className="w-4 h-4" /> Templates
            </button>
            <button
              onClick={handleVenueUndo}
              disabled={venueHistory.length === 0}
              className="btn-ivory text-xs py-2 px-2.5"
              title="Undo layout change"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleVenueRedo}
              disabled={venueRedo.length === 0}
              className="btn-ivory text-xs py-2 px-2.5"
              title="Redo layout change"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button onClick={addTable} className="btn-ivory text-xs py-2 px-3">
              <Plus className="w-4 h-4" /> Table
            </button>
            <button
              onClick={handleSaveVenue}
              disabled={savingVenue}
              className={`btn-sage text-xs py-2 px-4 ${venueDirty ? 'ring-2 ring-[#72977C]' : ''}`}
            >
              <Save className="w-4 h-4" /> {savingVenue ? 'Saving...' : venueDirty ? 'Save Changes' : 'Save Venue'}
            </button>
          </div>
        )}
      </div>

      {/* Collapsible Template Drawer (only shown when user clicks Templates in Edit Venue mode) */}
      <AnimatePresence>
        {mode === 'venue' && templatesOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="pastel-card p-3 bg-white/95 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {VENUE_TEMPLATES.map((tpl) => {
                const isCurrent = activeTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.id)}
                    disabled={savingVenue}
                    className={`rounded-2xl border p-2 text-left transition hover:-translate-y-0.5 ${
                      isCurrent
                        ? 'border-[#72977C] ring-2 ring-[#72977C]/40 bg-[#E5EEE3]/35'
                        : 'border-[#C7AE7B]/30 bg-white'
                    }`}
                  >
                    <TemplateThumbnailSVG id={tpl.id} />
                    <p className="text-xs font-semibold text-[#51474A] truncate mt-1.5">{tpl.name}</p>
                    <p className="text-[10px] text-[#92868A] truncate">{tpl.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Validation / Feedback Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`rounded-2xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border ${
              toast.type === 'error'
                ? 'bg-[#FCEAEA] border-[#C97878] text-[#51474A]'
                : toast.type === 'success'
                ? 'bg-[#E5EEE3] border-[#72977C] text-[#51474A]'
                : 'bg-[#FBF8F1] border-[#C7AE7B] text-[#51474A]'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-[#C97878] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#72977C] shrink-0" />
              )}
              {toast.text}
            </span>
            <button onClick={() => setToast(null)}>
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Accessibility, Zone Filter & Canvas Search Strip */}
      <div className="pastel-card p-3 bg-white/95 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All Tables (${tables.length})`],
              ['accessible', `Accessible (${accessibleTables.length})`],
              ['warm', `Warm Zone (${warmTables.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTableFilter(key)}
              className={`px-3 py-1.5 rounded-xl font-semibold transition inline-flex items-center gap-1.5 ${
                tableFilter === key
                  ? key === 'accessible'
                    ? 'bg-[#E5EEE3] text-[#51474A] ring-1 ring-[#72977C]'
                    : key === 'warm'
                    ? 'bg-[#F7E5E8] text-[#51474A] ring-1 ring-[#C7AE7B]'
                    : 'bg-[#51474A] text-white'
                  : 'bg-[#FBF8F1] text-[#92868A] hover:text-[#51474A]'
              }`}
            >
              {key === 'accessible' && <Accessibility className="w-3.5 h-3.5 text-[#72977C]" />}
              {key === 'warm' && <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />}
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Live Wheelchair & Warm Readiness Pills */}
          <button
            type="button"
            onClick={() => {
              setTableFilter('accessible');
              if (wcInsufficient) setMode('venue');
            }}
            title="Filter accessible tables (click to fix if insufficient)"
            className={`px-2.5 py-1 rounded-full font-semibold inline-flex items-center gap-1.5 ${
              wcInsufficient || unassignedWc > 0
                ? 'bg-[#FCEAEA] text-[#C97878] border border-[#C97878]/50'
                : 'bg-[#E5EEE3] text-[#51474A]'
            }`}
          >
            <Accessibility className="w-3.5 h-3.5 text-[#72977C]" />
            WC: {wcUsed}/{wcCap} spots
            {unassignedWc > 0 && ` (${unassignedWc} unseated)`}
          </button>

          <span className="px-2.5 py-1 rounded-full bg-[#FBF8F1] border border-[#C7AE7B]/35 font-medium text-[#51474A] inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />
            Warm: {warmReq}/{warmCap}
          </span>

          <div className="relative w-44 sm:w-52">
            <Search className="w-3.5 h-3.5 text-[#92868A] absolute left-2.5 top-2" />
            <input
              type="text"
              value={mapSearch}
              onChange={(e) => setMapSearch(e.target.value)}
              placeholder="Highlight guest or table..."
              className="w-full rounded-xl border border-[#C7AE7B]/40 bg-[#FBF8F1] pl-8 pr-6 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#EBC5CC]"
            />
            {mapSearch && (
              <button
                type="button"
                onClick={() => setMapSearch('')}
                className="absolute right-2 top-2 text-[#92868A] hover:text-[#51474A]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Warning if wheelchair spots are short */}
      {wcInsufficient && (
        <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878] px-4 py-2.5 text-xs text-[#51474A] flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C97878] shrink-0" />
            <span>
              <strong>Accessible capacity short:</strong> {confirmedWc.length} wheelchair guests need
              seats, but only {wcCap} wheelchair spots are enabled.
            </span>
          </span>
          {mode !== 'venue' && (
            <button
              type="button"
              onClick={() => setMode('venue')}
              className="btn-ivory text-[11px] py-1 px-2.5"
            >
              Enable Accessible Tables
            </button>
          )}
        </div>
      )}

      {/* Pending Proposal Diff Banner */}
      {mode === 'seat' && hasPendingProposal && proposedPlan && (
        <div className="pastel-card p-3.5 bg-[#F7E5E8]/55 border-[#EBC5CC] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-semibold text-[#51474A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#C7AE7B]" />
              Proposed Plan v{proposedPlan.plan_version} ({proposedPlan.solver_status} in{' '}
              {proposedPlan.computation_time.toFixed(2)}s)
            </p>
            <p className="text-[#51474A]">
              <strong>+{newlySeatedCount}</strong> newly seated • <strong>{movedCount}</strong>{' '}
              moved • <strong>{changedTableIds.size}</strong> tables updated •{' '}
              <strong>{proposedPlan.statistics.mandatory_violations}</strong> violations
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setViewTarget('published')}
              className={`px-3 py-1.5 rounded-xl border ${
                viewTarget === 'published' ? 'bg-[#51474A] text-white' : 'bg-white'
              }`}
            >
              Previous
            </button>
            <button
              onClick={() => setViewTarget('proposed')}
              className={`px-3 py-1.5 rounded-xl border ${
                viewTarget === 'proposed' ? 'bg-[#51474A] text-white' : 'bg-white'
              }`}
            >
              Proposed
            </button>
            <button onClick={handleAcceptProposed} className="btn-sage text-xs py-1.5 px-3">
              <CheckCircle2 className="w-3.5 h-3.5" /> Accept &amp; Publish
            </button>
            <button onClick={() => setViewTarget('published')} className="btn-ivory text-xs py-1.5 px-2.5">
              <XCircle className="w-3.5 h-3.5 text-[#C97878]" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Left Column (Selected Table Info + Guest Tray / Venue Editor) + Right Column (Venue Map) */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL */}
        <div className="lg:col-span-4 space-y-4">
          {mode === 'seat' ? (
            <>
              {/* Desktop Selected Table Info (Side-by-Side to the left of the Venue Map) */}
              <div className="hidden lg:block pastel-card p-4 bg-white/95 space-y-3">
                {selectedTable ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C7AE7B]/25 pb-2.5">
                      <div className="min-w-0">
                        <h3 className="font-serif text-lg font-bold text-[#51474A] truncate">
                          {selectedTable.table_name} ({selectedOccupants.length}/{selectedTable.capacity})
                        </h3>
                        <p className="text-xs text-[#92868A] capitalize">
                          {selectedTable.zone} zone •{' '}
                          {selectedTable.is_accessible
                            ? `Accessible (${selectedWcCount}/${selectedTable.wheelchair_capacity} WC)`
                            : 'Standard'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMode('venue')}
                        className="btn-ivory text-[11px] py-1.5 px-2.5 shrink-0"
                        title="Edit table shape, capacity & accessibility"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                    </div>

                    {selectedOccupants.length === 0 ? (
                      <p className="text-xs text-[#92868A]">
                        No guests seated here yet. Drag a guest or family from the tray onto this table.
                      </p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                        {selectedOccupants.map((g) => (
                          <div
                            key={g.guest_id}
                            draggable
                            onDragStart={() =>
                              setDragPayload({ guestIds: [g.guest_id], label: g.full_name })
                            }
                            onDragEnd={() => {
                              setDragPayload(null);
                              setHoveredDropTableId(null);
                            }}
                            className="p-2 rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/30 flex items-center justify-between gap-2 text-xs cursor-grab active:cursor-grabbing"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate flex items-center gap-1">
                                {g.wheelchair_required && (
                                  <Accessibility className="w-3 h-3 text-[#72977C] shrink-0" />
                                )}
                                {g.warm_seating_required && (
                                  <Flame className="w-3 h-3 text-[#D6A65C] shrink-0" />
                                )}
                                <span className="truncate">{g.full_name}</span>
                              </p>
                              <p className="text-[11px] text-[#92868A] truncate">{g.family_name}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleToggleLock(g, selectedTable.table_id)}
                                title={g.is_locked ? 'Unlock seat' : 'Lock seat'}
                                className={`p-1 rounded-lg ${
                                  g.is_locked ? 'bg-[#EBC5CC] text-[#51474A]' : 'text-[#92868A]'
                                }`}
                              >
                                {g.is_locked ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                onClick={() => setAssigningGuest(g)}
                                title="Move to another table"
                                className="p-1 text-[#72977C]"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#92868A]">
                    Click any table on the venue map to view and manage its seated guests.
                  </p>
                )}
              </div>

              <div className="pastel-card p-4 space-y-3 bg-white/95">
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif text-lg font-bold text-[#51474A]">Guest Tray</span>
                {newlyConfirmedGuests.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F7E5E8] text-[11px] font-semibold text-[#51474A]">
                    {newlyConfirmedGuests.length} Unseated
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1 bg-[#FBF8F1] p-1 rounded-2xl text-[11px] font-semibold">
                {(
                  [
                    ['unassigned', `Unseated (${unassignedConfirmed.length})`],
                    ['needs', `Needs (${needsGuests.length})`],
                    ['families', 'Families'],
                    ['updates', `RSVP (${newlyConfirmedGuests.length + recentlyCancelled.length})`],
                  ] as [typeof trayTab, string][]
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setTrayTab(k)}
                    className={`py-1.5 px-1 rounded-xl truncate transition ${
                      trayTab === k ? 'bg-[#EBC5CC] text-[#51474A]' : 'text-[#92868A]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#92868A] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={traySearch}
                  onChange={(e) => setTraySearch(e.target.value)}
                  placeholder="Search guest or family..."
                  className="w-full rounded-2xl border border-[#C7AE7B]/40 bg-[#FBF8F1] pl-8 pr-3 py-1.5 text-xs"
                />
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {trayTab === 'families' ? (
                  familyGroups
                    .filter((f) => !q || f.family_name.toLowerCase().includes(q))
                    .map((fam) => (
                      <div
                        key={fam.family_id}
                        draggable
                        onDragStart={() =>
                          setDragPayload({
                            guestIds: fam.members.map((m) => m.guest_id),
                            label: `${fam.family_name} (${fam.members.length})`,
                          })
                        }
                        onDragEnd={() => {
                          setDragPayload(null);
                          setHoveredDropTableId(null);
                        }}
                        onTouchStart={(e) =>
                          startTouchDrag(
                            {
                              guestIds: fam.members.map((m) => m.guest_id),
                              label: `${fam.family_name} (${fam.members.length})`,
                            },
                            e
                          )
                        }
                        onTouchMove={moveTouchDrag}
                        onTouchEnd={endTouchDrag}
                        className="p-2.5 rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 flex items-center justify-between gap-2 text-xs cursor-grab active:cursor-grabbing touch-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-[#92868A] shrink-0" />
                          <Users className="w-3.5 h-3.5 text-[#72977C] shrink-0" />
                          <span className="font-semibold truncate">{fam.family_name}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white border text-[11px] shrink-0">
                          {fam.members.length}
                        </span>
                      </div>
                    ))
                ) : (
                  filterGuestList(
                    trayTab === 'unassigned'
                      ? unassignedConfirmed
                      : trayTab === 'needs'
                      ? needsGuests
                      : [...newlyConfirmedGuests, ...recentlyCancelled]
                  ).map((g) => {
                    const assignedTid = assignmentByGuest.get(g.guest_id)?.table_id;
                    const assignedName = assignedTid ? tablesById.get(assignedTid)?.table_name : null;
                    return (
                      <div
                        key={g.guest_id}
                        draggable={g.rsvp_status === 'confirmed'}
                        onDragStart={() =>
                          setDragPayload({ guestIds: [g.guest_id], label: g.full_name })
                        }
                        onDragEnd={() => {
                          setDragPayload(null);
                          setHoveredDropTableId(null);
                        }}
                        onTouchStart={(e) => {
                          if (g.rsvp_status === 'confirmed') {
                            startTouchDrag({ guestIds: [g.guest_id], label: g.full_name }, e);
                          }
                        }}
                        onTouchMove={moveTouchDrag}
                        onTouchEnd={endTouchDrag}
                        className="p-2.5 rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 flex items-center justify-between gap-2 text-xs cursor-grab active:cursor-grabbing touch-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-[#92868A] shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#51474A] truncate">{g.full_name}</p>
                            <p className="text-[11px] text-[#92868A] truncate">
                              {g.family_name}
                              {assignedName ? ` • ${assignedName}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {g.wheelchair_required && (
                            <span title="Wheelchair required">
                              <Accessibility className="w-3.5 h-3.5 text-[#72977C]" />
                            </span>
                          )}
                          {g.warm_seating_required && (
                            <span title="Warm seating required">
                              <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />
                            </span>
                          )}
                          {g.rsvp_status === 'confirmed' ? (
                            <button
                              type="button"
                              onClick={() => setAssigningGuest(g)}
                              className="ml-1 px-2 py-1 rounded-xl bg-white border border-[#C7AE7B]/45 text-[11px] font-semibold hover:bg-[#E5EEE3]"
                            >
                              {assignedTid ? 'Move' : 'Seat'}
                            </button>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#FCEAEA] text-[10px] text-[#C97878]">
                              Declined
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                {trayTab === 'unassigned' && unassignedConfirmed.length === 0 && (
                  <p className="text-xs text-center text-[#72977C] py-6 font-medium">
                    All confirmed guests are seated!
                  </p>
                )}
              </div>
            </div>
            </>
          ) : (
            /* EDIT VENUE & ACCESSIBILITY PANEL */
            <div className="space-y-4 text-xs">
              <div className="pastel-card p-4 space-y-3.5 bg-white/95">
                <div className="flex items-center justify-between border-b border-[#C7AE7B]/25 pb-2">
                  <h3 className="font-serif text-lg font-bold text-[#51474A]">
                    {selectedTable ? selectedTable.table_name : 'Select a Table'}
                  </h3>
                  {selectedTable && (
                    <button
                      onClick={() => removeTable(selectedTable.table_id)}
                      className="text-[#C97878] hover:bg-[#FCEAEA] p-1.5 rounded-xl"
                      title="Remove table"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {selectedTable ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold mb-1">Table Name</label>
                        <input
                          type="text"
                          value={selectedTable.table_name}
                          onChange={(e) =>
                            updateTable(selectedTable.table_id, { table_name: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Capacity</label>
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={selectedTable.capacity}
                          onChange={(e) =>
                            updateTable(selectedTable.table_id, { capacity: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold mb-1">Shape</label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateTable(selectedTable.table_id, { shape: 'round' })}
                            className={`py-2 rounded-xl border flex items-center justify-center gap-1 ${
                              (selectedTable.shape || 'round') === 'round'
                                ? 'bg-[#F7E5E8] border-[#C7AE7B] font-semibold'
                                : 'bg-white border-stone-200'
                            }`}
                          >
                            <Circle className="w-3.5 h-3.5" /> Round
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTable(selectedTable.table_id, { shape: 'rect' })}
                            className={`py-2 rounded-xl border flex items-center justify-center gap-1 ${
                              selectedTable.shape === 'rect'
                                ? 'bg-[#F7E5E8] border-[#C7AE7B] font-semibold'
                                : 'bg-white border-stone-200'
                            }`}
                          >
                            <Square className="w-3.5 h-3.5" /> Rect
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold mb-1">Thermal Zone</label>
                        <select
                          value={selectedTable.zone}
                          onChange={(e) =>
                            updateTable(selectedTable.table_id, { zone: e.target.value as TableZone })
                          }
                          className="w-full rounded-xl border border-[#C7AE7B]/45 px-2.5 py-2 bg-white"
                        >
                          <option value="warm">Warm Zone</option>
                          <option value="regular">Regular</option>
                          <option value="cold">Cold Zone</option>
                        </select>
                      </div>
                    </div>

                    {selectedTable.shape === 'rect' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold mb-1 flex items-center gap-1">
                            <RotateCw className="w-3 h-3" /> Rotate ({selectedTable.rotation || 0}°)
                          </label>
                          <input
                            type="range"
                            min={-90}
                            max={90}
                            step={15}
                            value={selectedTable.rotation || 0}
                            onChange={(e) =>
                              updateTable(
                                selectedTable.table_id,
                                { rotation: Number(e.target.value) },
                                false
                              )
                            }
                            className="w-full accent-[#C7AE7B]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">
                            Width ({selectedTable.width || 88}px)
                          </label>
                          <input
                            type="range"
                            min={64}
                            max={140}
                            value={selectedTable.width || 88}
                            onChange={(e) =>
                              updateTable(
                                selectedTable.table_id,
                                { width: Number(e.target.value) },
                                false
                              )
                            }
                            className="w-full accent-[#C7AE7B]"
                          />
                        </div>
                      </div>
                    )}

                    {/* Accessibility Configuration */}
                    <div className="rounded-2xl bg-[#E5EEE3]/70 border border-[#B8CBB7] p-3 space-y-2.5">
                      <label className="flex items-center gap-2 font-semibold text-[#51474A] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedTable.is_accessible}
                          onChange={(e) =>
                            updateTable(selectedTable.table_id, { is_accessible: e.target.checked })
                          }
                          className="accent-[#72977C] w-4 h-4"
                        />
                        <Accessibility className="w-4 h-4 text-[#72977C]" />
                        Wheelchair Accessible Table
                      </label>
                      {selectedTable.is_accessible && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Wheelchair Spots
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={selectedTable.capacity}
                              value={selectedTable.wheelchair_capacity}
                              onChange={(e) =>
                                updateTable(selectedTable.table_id, {
                                  wheelchair_capacity: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-xl border border-[#72977C]/40 px-2.5 py-1.5 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">
                              Companion Seats
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={selectedTable.capacity}
                              value={selectedTable.companion_capacity ?? 2}
                              onChange={(e) =>
                                updateTable(selectedTable.table_id, {
                                  companion_capacity: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-xl border border-[#72977C]/40 px-2.5 py-1.5 bg-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-[#92868A]">Tap any table on the canvas to customize it.</p>
                )}
              </div>

              {/* Aisle & Accessible Route Clearance Card */}
              <div className="pastel-card p-4 space-y-2.5 bg-white/95">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#51474A]">Min Accessible Aisle (cm)</span>
                  <input
                    type="number"
                    min={60}
                    max={300}
                    value={minAisleCm}
                    onChange={(e) => {
                      setDecor({ ...decor, min_aisle_width_cm: Number(e.target.value) });
                      setVenueDirty(true);
                    }}
                    className="w-20 rounded-xl border border-[#C7AE7B]/45 px-2 py-1 text-right"
                  />
                </div>
                <p
                  className={`text-[11px] flex items-center gap-1 ${
                    aisleValid ? 'text-[#72977C]' : 'text-[#C97878]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {aisleValid
                    ? `Aisle (${minAisleCm} cm) meets >= 120 cm wheelchair clearance.`
                    : `Aisle (${minAisleCm} cm) is below 120 cm minimum wheelchair clearance!`}
                </p>
                <label className="flex items-start gap-2 text-[11px] text-[#92868A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!decor?.accessibility_verified_by_planner}
                    onChange={(e) => {
                      setDecor({ ...decor, accessibility_verified_by_planner: e.target.checked });
                      setVenueDirty(true);
                    }}
                    className="mt-0.5 accent-[#72977C]"
                  />
                  <span>Venue measurements match configured accessible routes.</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: Single Architectural Floor Plan */}
        <div className="lg:col-span-8 space-y-4">
          <div className="pastel-card p-3 sm:p-4 bg-white/95">
            <ArchitecturalFloorPlan
              tables={tables}
              decor={decor}
              selectedTableId={selectedTableId}
              onSelectTable={(tid) => {
                setSelectedTableId(tid);
                if (mode === 'seat') setMobileSheetOpen(true);
              }}
              occupantsByTable={occupantsByTable}
              highlightedTableIds={highlightedTableIds}
              dimNonHighlighted={tableFilter !== 'all' || mapSearch.trim().length > 0}
              changedTableIds={mode === 'seat' ? changedTableIds : new Set()}
              mode={mode === 'venue' ? 'venue' : 'seating'}
              editableTables={mode === 'venue'}
              onMoveTablePosition={(tid, x, y) =>
                updateTable(tid, { position_x: x, position_y: y }, false)
              }
              activeDragGuestLabel={mode === 'seat' ? dragPayload?.label || null : null}
              hoveredDropTableId={mode === 'seat' ? hoveredDropTableId : null}
              onHoverDropTable={mode === 'seat' ? setHoveredDropTableId : undefined}
              onDropGuestOnTable={
                mode === 'seat'
                  ? (tid) => {
                      if (dragPayload) {
                        executeValidatedMove(dragPayload.guestIds, tid);
                        setDragPayload(null);
                      }
                    }
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      {/* Floating Touch Drag Ghost */}
      {dragPayload && touchPos && (
        <div
          style={{ left: touchPos.x - 60, top: touchPos.y - 36 }}
          className="fixed z-50 pointer-events-none rounded-full bg-[#EBC5CC] border border-[#51474A]/30 px-3.5 py-1.5 text-xs font-semibold text-[#51474A] shadow-lg"
        >
          {dragPayload.label}
        </div>
      )}

      {/* Mobile Bottom Sheet for Selected Table Details */}
      {mobileSheetOpen && selectedTable && mode === 'seat' && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/30 flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white p-5 shadow-sheet max-h-[75vh] overflow-y-auto space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#C7AE7B]/50 rounded-full mx-auto mb-1" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#51474A]">
                  {selectedTable.table_name} • {selectedOccupants.length}/{selectedTable.capacity}
                </h3>
                <p className="text-xs text-[#92868A] capitalize">
                  {selectedTable.zone} zone{' '}
                  {selectedTable.is_accessible
                    ? `• Accessible (${selectedWcCount}/${selectedTable.wheelchair_capacity} WC)`
                    : ''}
                </p>
              </div>
              <button onClick={() => setMobileSheetOpen(false)} className="p-1.5 text-[#92868A]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {selectedOccupants.length === 0 ? (
                <p className="text-xs text-[#92868A]">No guests at this table yet.</p>
              ) : (
                selectedOccupants.map((g) => (
                  <div
                    key={g.guest_id}
                    className="p-3 rounded-2xl bg-[#FBF8F1] flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold">{g.full_name}</p>
                      <p className="text-[#92868A]">{g.family_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleLock(g, selectedTable.table_id)}
                        className="p-1.5 rounded-xl bg-white border"
                      >
                        {g.is_locked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setMobileSheetOpen(false);
                          setAssigningGuest(g);
                        }}
                        className="btn-blush text-[11px] py-1.5 px-2.5"
                      >
                        Move
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search-Based Tap-to-Assign Modal */}
      {assigningGuest && (
        <div
          className="fixed inset-0 z-50 bg-black/35 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAssigningGuest(null)}
        >
          <div
            className="pastel-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[78vh] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#51474A]">
                  Seat {assigningGuest.full_name}
                </h3>
                <p className="text-xs text-[#92868A]">
                  {assigningGuest.wheelchair_required ? 'Needs wheelchair accessible table • ' : ''}
                  {assigningGuest.warm_seating_required ? 'Needs warm zone' : 'Choose destination table'}
                </p>
              </div>
              <button onClick={() => setAssigningGuest(null)}>
                <X className="w-5 h-5 text-[#92868A]" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-1.5 pr-1">
              {tables.map((t) => {
                const occ = (occupantsByTable[t.table_id] || []).length;
                return (
                  <button
                    key={t.table_id}
                    onClick={async () => {
                      const gid = assigningGuest.guest_id;
                      setAssigningGuest(null);
                      await executeValidatedMove([gid], t.table_id, true);
                    }}
                    className="w-full p-3 rounded-2xl bg-[#FBF8F1] hover:bg-[#E5EEE3] flex items-center justify-between text-xs text-left transition"
                  >
                    <div>
                      <p className="font-semibold text-[#51474A]">{t.table_name}</p>
                      <p className="text-[#92868A] capitalize">
                        {t.zone} • {t.is_accessible ? 'Accessible' : 'Standard'}
                      </p>
                    </div>
                    <span className="font-semibold text-[#51474A]">
                      {occ}/{t.capacity}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
