import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { ArchitecturalFloorPlan } from '../ArchitecturalFloorPlan';
import type {
  Guest,
  SeatingConstraint,
  SeatingPlan,
  VenueTable,
  WeddingPreferences,
} from '../../types';

interface RulesComplianceCardProps {
  weddingPreferences?: WeddingPreferences;
  constraints: SeatingConstraint[];
  guests: Guest[];
  tables: VenueTable[];
  decor?: Record<string, any>;
  activePlan: SeatingPlan | null;
  onOpenRules?: () => void;
  defaultExpanded?: boolean;
}

type RuleFocus = 'all' | 'wheelchair' | 'warm' | 'families' | 'conflicts';

export const RulesComplianceCard: React.FC<RulesComplianceCardProps> = ({
  constraints,
  guests,
  tables,
  decor = {},
  activePlan,
  onOpenRules,
}) => {
  const [focus, setFocus] = useState<RuleFocus>('all');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(
    tables[0]?.table_id || null
  );

  const guestsById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);
  const tablesById = useMemo(() => new Map(tables.map((t) => [t.table_id, t])), [tables]);

  const assignmentMap = useMemo(() => {
    const map = new Map<string, string>();
    (activePlan?.assignments || []).forEach((a) => map.set(a.guest_id, a.table_id));
    return map;
  }, [activePlan]);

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

  const metrics = useMemo(() => {
    const confirmed = guests.filter((g) => g.rsvp_status === 'confirmed');
    const wcGuests = confirmed.filter((g) => g.wheelchair_required);
    const wcTableIds = new Set<string>();
    const wcObeyed = wcGuests.filter((g) => {
      const tid = assignmentMap.get(g.guest_id);
      if (tid && tablesById.get(tid)?.is_accessible) {
        wcTableIds.add(tid);
        return true;
      }
      return false;
    }).length;

    const warmGuests = confirmed.filter((g) => g.warm_seating_required);
    const warmTableIds = new Set<string>();
    const warmObeyed = warmGuests.filter((g) => {
      const tid = assignmentMap.get(g.guest_id);
      if (tid && tablesById.get(tid)?.zone === 'warm') {
        warmTableIds.add(tid);
        return true;
      }
      return false;
    }).length;

    const familyTables = new Map<string, Set<string>>();
    confirmed.forEach((g) => {
      const tid = assignmentMap.get(g.guest_id);
      if (!tid) return;
      const set = familyTables.get(g.family_id) || new Set<string>();
      set.add(tid);
      familyTables.set(g.family_id, set);
    });
    const totalFamilies = new Set(confirmed.map((g) => g.family_id)).size;
    const togetherTableIds = new Set<string>();
    let familiesTogether = 0;
    familyTables.forEach((tids) => {
      if (tids.size === 1) {
        familiesTogether += 1;
        togetherTableIds.add(Array.from(tids)[0]);
      }
    });

    return {
      wcTotal: wcGuests.length,
      wcObeyed,
      wcTableIds,
      warmTotal: warmGuests.length,
      warmObeyed,
      warmTableIds,
      totalFamilies,
      familiesTogether,
      togetherTableIds,
    };
  }, [guests, assignmentMap, tablesById]);

  const evaluatedConstraints = useMemo(() => {
    return constraints.map((rule) => {
      const seatedPairs = rule.guest_ids
        .map((gid) => {
          const g = guestsById.get(gid);
          const tid = assignmentMap.get(gid) || null;
          return {
            guest: g,
            tableId: tid,
            tableName: tid ? tablesById.get(tid)?.table_name || tid : '—',
          };
        })
        .filter((p) => p.guest);

      const tableIds = seatedPairs.map((p) => p.tableId).filter(Boolean) as string[];
      let status: 'obeyed' | 'violated' | 'pending' = 'pending';

      if (activePlan) {
        if (rule.rule_type === 'keep_apart') {
          const seated = tableIds.length;
          status = seated < 2 || new Set(tableIds).size === seated ? 'obeyed' : 'violated';
        } else if (rule.rule_type === 'keep_together') {
          status = tableIds.length > 0 && new Set(tableIds).size === 1 ? 'obeyed' : 'violated';
        } else {
          const targetZone = rule.target_zone || 'warm';
          status =
            tableIds.length > 0 &&
            tableIds.every((tid) => tablesById.get(tid)?.zone === targetZone)
              ? 'obeyed'
              : 'violated';
        }
      }

      return {
        rule,
        status,
        seatedPairs,
        tableIds: new Set(tableIds),
      };
    });
  }, [constraints, guestsById, tablesById, assignmentMap, activePlan]);

  const obeyedConstraints = evaluatedConstraints.filter((c) => c.status === 'obeyed').length;
  const violatedConstraints = evaluatedConstraints.filter((c) => c.status === 'violated').length;

  const highlightedTableIds = useMemo(() => {
    if (selectedRuleId) {
      const found = evaluatedConstraints.find((c) => c.rule.rule_id === selectedRuleId);
      if (found) return found.tableIds;
    }
    if (focus === 'wheelchair') {
      return metrics.wcTableIds.size > 0
        ? metrics.wcTableIds
        : new Set(tables.filter((t) => t.is_accessible).map((t) => t.table_id));
    }
    if (focus === 'warm') {
      return metrics.warmTableIds.size > 0
        ? metrics.warmTableIds
        : new Set(tables.filter((t) => t.zone === 'warm').map((t) => t.table_id));
    }
    if (focus === 'families') {
      return metrics.togetherTableIds;
    }
    if (focus === 'conflicts') {
      const set = new Set<string>();
      evaluatedConstraints.forEach((c) => c.tableIds.forEach((id) => set.add(id)));
      return set;
    }
    return new Set<string>();
  }, [selectedRuleId, focus, evaluatedConstraints, metrics, tables]);

  const selectedTable = tables.find((t) => t.table_id === selectedTableId) || null;
  const selectedOccupants = selectedTable ? occupantsByTable[selectedTable.table_id] || [] : [];

  const handleChipClick = (nextFocus: RuleFocus) => {
    setSelectedRuleId(null);
    setFocus(nextFocus);
  };

  return (
    <div className="pastel-card p-4 sm:p-5 bg-white/95 space-y-4">
      {/* Header + Compact Visual Rule Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#C7AE7B]/25 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#72977C] shrink-0" />
          <h3 className="font-serif text-lg sm:text-xl font-bold text-[#51474A]">
            Rules Verification Map
          </h3>
          {activePlan && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#E5EEE3] text-[11px] font-semibold text-[#51474A]">
              Plan v{activePlan.plan_version}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => handleChipClick('all')}
            className={`px-3 py-1.5 rounded-xl font-semibold transition ${
              focus === 'all' && !selectedRuleId
                ? 'bg-[#51474A] text-white'
                : 'bg-[#FBF8F1] text-[#92868A] hover:text-[#51474A]'
            }`}
          >
            All ({tables.length})
          </button>

          <button
            type="button"
            onClick={() => handleChipClick('wheelchair')}
            className={`px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 transition ${
              focus === 'wheelchair' && !selectedRuleId
                ? 'bg-[#E5EEE3] text-[#51474A] ring-1 ring-[#72977C]'
                : 'bg-[#FBF8F1] text-[#51474A]'
            }`}
          >
            <Accessibility className="w-3.5 h-3.5 text-[#72977C]" />
            {metrics.wcObeyed}/{metrics.wcTotal}
          </button>

          <button
            type="button"
            onClick={() => handleChipClick('warm')}
            className={`px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 transition ${
              focus === 'warm' && !selectedRuleId
                ? 'bg-[#F7E5E8] text-[#51474A] ring-1 ring-[#C7AE7B]'
                : 'bg-[#FBF8F1] text-[#51474A]'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-[#D6A65C]" />
            {metrics.warmObeyed}/{metrics.warmTotal}
          </button>

          <button
            type="button"
            onClick={() => handleChipClick('families')}
            className={`px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 transition ${
              focus === 'families' && !selectedRuleId
                ? 'bg-[#E5EEE3] text-[#51474A] ring-1 ring-[#72977C]'
                : 'bg-[#FBF8F1] text-[#51474A]'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#72977C]" />
            {metrics.familiesTogether}/{metrics.totalFamilies}
          </button>

          <button
            type="button"
            onClick={() => handleChipClick('conflicts')}
            className={`px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 transition ${
              focus === 'conflicts' && !selectedRuleId
                ? 'bg-[#EBC5CC] text-[#51474A] ring-1 ring-[#C7AE7B]'
                : 'bg-[#FBF8F1] text-[#51474A]'
            }`}
          >
            {violatedConstraints === 0 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#72977C]" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-[#C97878]" />
            )}
            {obeyedConstraints}/{evaluatedConstraints.length}
          </button>

          {onOpenRules && (
            <button onClick={onOpenRules} className="btn-ivory text-xs py-1.5 px-2.5 no-print">
              <Sliders className="w-3.5 h-3.5 text-[#C7AE7B]" /> Rules
            </button>
          )}
        </div>
      </div>

      {/* Side-by-Side: Left Rule Chips & Table Info | Right Venue Seating Map */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 space-y-3 text-xs">
          {/* Selected Table Occupants & Rules */}
          <div className="rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 p-3.5 space-y-2.5">
            {selectedTable ? (
              <>
                <div className="flex items-center justify-between border-b border-[#C7AE7B]/25 pb-2">
                  <span className="font-serif text-base font-bold text-[#51474A]">
                    {selectedTable.table_name} ({selectedOccupants.length}/{selectedTable.capacity})
                  </span>
                  <span className="text-[11px] capitalize text-[#92868A]">
                    {selectedTable.zone}
                    {selectedTable.is_accessible ? ' • ♿' : ''}
                  </span>
                </div>
                {selectedOccupants.length === 0 ? (
                  <p className="text-[#92868A]">No guests seated</p>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                    {selectedOccupants.map((g) => (
                      <div
                        key={g.guest_id}
                        className="flex items-center justify-between gap-2 bg-white rounded-xl px-2.5 py-1.5 border border-[#C7AE7B]/20"
                      >
                        <span className="font-medium text-[#51474A] truncate flex items-center gap-1">
                          {g.wheelchair_required && (
                            <Accessibility className="w-3 h-3 text-[#72977C] shrink-0" />
                          )}
                          {g.warm_seating_required && (
                            <Flame className="w-3 h-3 text-[#D6A65C] shrink-0" />
                          )}
                          <span className="truncate">{g.full_name}</span>
                        </span>
                        <span className="text-[11px] text-[#92868A] shrink-0">{g.family_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[#92868A]">Tap a table on the map</p>
            )}
          </div>

          {/* Clickable Custom Rule Map Spotlights */}
          {evaluatedConstraints.length > 0 && (
            <div className="rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 p-3.5 space-y-2">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#92868A]">
                Custom Rules ({obeyedConstraints}/{evaluatedConstraints.length})
              </p>
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {evaluatedConstraints.map(({ rule, status, seatedPairs, tableIds }) => {
                  const active = selectedRuleId === rule.rule_id;
                  return (
                    <button
                      key={rule.rule_id}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setSelectedRuleId(null);
                        } else {
                          setSelectedRuleId(rule.rule_id);
                          const firstTid = Array.from(tableIds)[0];
                          if (firstTid) setSelectedTableId(firstTid);
                        }
                      }}
                      className={`w-full text-left rounded-xl px-2.5 py-2 border transition flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[#EBC5CC]/60 border-[#C7AE7B]'
                          : 'bg-white border-[#C7AE7B]/25 hover:bg-[#F7E5E8]/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#51474A] truncate">
                          {seatedPairs
                            .map((p) => p.guest?.full_name.split(' ')[0])
                            .join(' ↔ ') || rule.description}
                        </p>
                        <p className="text-[11px] text-[#92868A] truncate">
                          {seatedPairs.map((p) => p.tableName).join(' • ')}
                        </p>
                      </div>
                      {status === 'obeyed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#72977C] shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[#C97878] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Venue Seating Map */}
        <div className="lg:col-span-8">
          <ArchitecturalFloorPlan
            tables={tables}
            decor={decor}
            selectedTableId={selectedTableId}
            onSelectTable={setSelectedTableId}
            occupantsByTable={occupantsByTable}
            highlightedTableIds={highlightedTableIds}
            dimNonHighlighted={focus !== 'all' || selectedRuleId !== null}
            mode="seating"
          />
        </div>
      </div>
    </div>
  );
};
