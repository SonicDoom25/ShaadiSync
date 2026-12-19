import React from 'react';
import {
  Armchair,
  Calendar,
  CheckCircle2,
  Clock,
  LayoutGrid,
  MapPin,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { RulesComplianceCard } from './RulesComplianceCard';
import type {
  DashboardData,
  Guest,
  SeatingConstraint,
  SeatingPlan,
  VenueTable,
  Wedding,
} from '../../types';

interface OverviewSectionProps {
  wedding: Wedding;
  dashboard: DashboardData | null;
  guests: Guest[];
  tables: VenueTable[];
  decor?: Record<string, any>;
  constraints: SeatingConstraint[];
  activePlan: SeatingPlan | null;
  onNavigateTab: (tab: 'overview' | 'guests' | 'studio' | 'final-plan', studioOpts?: { mode?: 'seat' | 'venue'; filter?: 'all' | 'accessible' | 'warm' }) => void;
  onOpenAddGuest: () => void;
  onTriggerCsvImport: () => void;
  onOpenRules: () => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  wedding,
  dashboard,
  guests,
  tables,
  decor = {},
  constraints,
  activePlan,
  onNavigateTab,
  onOpenAddGuest,
  onTriggerCsvImport,
  onOpenRules,
}) => {
  const indicators = [
    {
      label: 'Confirmed',
      value: dashboard?.confirmed_rsvps ?? 0,
      icon: CheckCircle2,
      bg: 'bg-[#E5EEE3]',
      accent: 'text-[#72977C]',
    },
    {
      label: 'Assigned',
      value: dashboard?.assigned_guests ?? 0,
      icon: Armchair,
      bg: 'bg-[#F7E5E8]',
      accent: 'text-[#51474A]',
    },
    {
      label: 'Available',
      value: dashboard?.available_seats ?? 0,
      icon: Users,
      bg: 'bg-[#FBF8F1]',
      accent: 'text-[#C7AE7B]',
    },
    {
      label: 'Pending',
      value: dashboard?.pending_rsvps ?? 0,
      icon: Clock,
      bg: 'bg-[#FEF6E8]',
      accent: 'text-[#D6A65C]',
    },
  ];

  const recentRsvpLogs = (dashboard?.recent_activity || []).slice(0, 3);

  return (
    <section className="space-y-5">
      {/* Clean Wedding Summary Card */}
      <div className="pastel-card p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-white/95">
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C7AE7B] font-semibold">
            Wedding Seating Studio
          </p>
          <h1 className="font-serif text-2xl sm:text-4xl font-bold text-[#51474A]">
            {wedding.wedding_name}
          </h1>
          <p className="text-sm text-[#92868A]">
            {wedding.bride_name} &amp; {wedding.groom_name}
          </p>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#92868A] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#C7AE7B]" />
              {wedding.event_date}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#72977C]" />
              {wedding.venue_name}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          {indicators.map(({ label, value, icon: Icon, bg, accent }) => (
            <div
              key={label}
              className={`${bg} rounded-2xl border border-[#C7AE7B]/25 px-4 py-3 text-center min-w-[92px]`}
            >
              <Icon className={`w-4 h-4 mx-auto mb-1 ${accent}`} />
              <p className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A] leading-none">
                {value}
              </p>
              <p className="text-[11px] font-medium text-[#92868A] mt-1">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Primary Workflow Shortcuts + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 pastel-card p-4 flex flex-wrap items-center gap-2.5 bg-white/95">
          <button onClick={onOpenAddGuest} className="btn-blush text-xs py-2.5 px-4">
            <UserPlus className="w-4 h-4" /> Add Guest
          </button>
          <button onClick={onTriggerCsvImport} className="btn-ivory text-xs py-2.5 px-4">
            <Upload className="w-4 h-4" /> Import CSV
          </button>
          <button
            onClick={() => onNavigateTab('studio', { mode: 'seat', filter: 'all' })}
            className="btn-sage text-xs py-2.5 px-4"
          >
            <LayoutGrid className="w-4 h-4" /> Open Venue &amp; Seating
          </button>
          <button
            onClick={onOpenRules}
            className="btn-ivory text-xs py-2.5 px-3.5"
            title="Conflicts & optimization weights"
          >
            <Sparkles className="w-4 h-4 text-[#C7AE7B]" /> Rules
          </button>
        </div>

        <div className="lg:col-span-5 pastel-card p-4 bg-white/95 flex flex-col justify-center">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[#92868A] mb-1.5">
            Recent Updates
          </p>
          {recentRsvpLogs.length === 0 ? (
            <p className="text-xs text-[#92868A]">No recent updates yet.</p>
          ) : (
            <div className="space-y-1">
              {recentRsvpLogs.map((act) => (
                <p key={act.activity_id} className="text-xs text-[#51474A] truncate">
                  • {act.description}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Rules Verification Venue Seating Map */}
      <RulesComplianceCard
        weddingPreferences={wedding.preferences}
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
