import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Heart,
  LayoutGrid,
  LogOut,
  PlusCircle,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import { ShaadiLotusIcon } from '../components/PastelMotifs';
import { OverviewSection } from '../components/planner/OverviewSection';
import { GuestCardsSection } from '../components/planner/GuestCardsSection';
import { VenueSeatingWorkspace } from '../components/planner/VenueSeatingWorkspace';
import { FinalPlanSection } from '../components/planner/FinalPlanSection';
import { RulesModal } from '../components/planner/RulesModal';
import type {
  DashboardData,
  Guest,
  SeatingConstraint,
  SeatingPlan,
  VenueTable,
} from '../types';

type StudioTab = 'overview' | 'guests' | 'studio' | 'final-plan';

const TABS: { id: StudioTab; path: string; label: string; icon: React.ComponentType<any> }[] = [
  { id: 'overview', path: '/planner', label: 'Overview', icon: Heart },
  { id: 'guests', path: '/planner/guests', label: 'Guests & RSVPs', icon: Users },
  { id: 'studio', path: '/planner/seating', label: 'Venue & Seating', icon: LayoutGrid },
  { id: 'final-plan', path: '/planner/final-plan', label: 'Final Plan', icon: CheckCircle2 },
];

export const PlannerStudioPage: React.FC = () => {
  const {
    user,
    weddings,
    activeWedding,
    selectWedding,
    loadDemoWedding,
    loadingDemo,
    refreshWeddings,
    signOut,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<StudioTab>('overview');
  const [studioMode, setStudioMode] = useState<'seat' | 'venue'>('seat');
  const [studioFilter, setStudioFilter] = useState<'all' | 'accessible' | 'warm'>('all');

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [tables, setTables] = useState<VenueTable[]>([]);
  const [decor, setDecor] = useState<Record<string, any>>({});
  const [constraints, setConstraints] = useState<SeatingConstraint[]>([]);
  const [publishedPlan, setPublishedPlan] = useState<SeatingPlan | null>(null);
  const [proposedPlan, setProposedPlan] = useState<SeatingPlan | null>(null);
  const [planHistory, setPlanHistory] = useState<SeatingPlan[]>([]);

  const [addGuestOpen, setAddGuestOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const loadAllWeddingData = async () => {
    if (!activeWedding) return;
    const [dash, gList, venueData, cList, cur, plans] = await Promise.all([
      api.getDashboard(activeWedding.wedding_id),
      api.listGuests(activeWedding.wedding_id),
      api.getVenue(activeWedding.wedding_id),
      api.listConstraints(activeWedding.wedding_id),
      api.getCurrentSeating(activeWedding.wedding_id),
      api.listPlans(activeWedding.wedding_id),
    ]);
    setDashboard(dash);
    setGuests(gList);
    setTables(venueData.tables);
    setDecor(venueData.decor || {});
    setConstraints(cList);
    setPublishedPlan(cur.published_plan);
    setProposedPlan(cur.proposed_plan);
    setPlanHistory(plans);
  };

  useEffect(() => {
    loadAllWeddingData();
  }, [activeWedding?.wedding_id]);

  // Sync URL path -> clean studio tab (supports legacy paths /venue, /seating, /accessibility, /rsvp)
  useEffect(() => {
    const p = location.pathname;
    if (p.startsWith('/planner/guests') || p.startsWith('/planner/rsvp')) {
      setActiveTab('guests');
    } else if (p.startsWith('/planner/venue')) {
      setActiveTab('studio');
      setStudioMode('venue');
      setStudioFilter('all');
    } else if (p.startsWith('/planner/accessibility')) {
      setActiveTab('studio');
      setStudioMode('seat');
      setStudioFilter('accessible');
    } else if (p.startsWith('/planner/seating')) {
      setActiveTab('studio');
      setStudioMode('seat');
      setStudioFilter('all');
    } else if (p.startsWith('/planner/final-plan')) {
      setActiveTab('final-plan');
    } else {
      setActiveTab('overview');
    }
  }, [location.pathname]);

  const switchTab = (
    tab: StudioTab,
    studioOpts?: { mode?: 'seat' | 'venue'; filter?: 'all' | 'accessible' | 'warm' }
  ) => {
    if (studioOpts?.mode) setStudioMode(studioOpts.mode);
    if (studioOpts?.filter) setStudioFilter(studioOpts.filter);
    setActiveTab(tab);
    const targetPath = TABS.find((t) => t.id === tab)?.path || '/planner';
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const handleRefreshAll = async () => {
    if (!activeWedding) return;
    await refreshWeddings(activeWedding.wedding_id);
    await loadAllWeddingData();
  };

  const handleReoptimizeFromGuests = async () => {
    if (!activeWedding) return;
    const job = await api.reoptimizeSeating(activeWedding.wedding_id, {
      minimize_changes_weight: 95,
    });
    await api.pollJobUntilDone(activeWedding.wedding_id, job.job_id);
    await handleRefreshAll();
    switchTab('studio', { mode: 'seat', filter: 'all' });
  };

  const activePlan = publishedPlan || proposedPlan;

  return (
    <div className="min-h-screen bg-[#FBF8F1] text-[#51474A] flex flex-col">
      {/* Clean Sticky Header + 4 Focused Studio Tabs */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#C7AE7B]/35 no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-2.5 pb-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button onClick={() => navigate('/')} className="flex items-center gap-2 shrink-0">
                <ShaadiLotusIcon className="w-8 h-8" />
                <span className="font-serif text-lg font-bold text-[#51474A] hidden sm:inline">
                  ShaadiSync
                </span>
              </button>

              {weddings.length > 0 && (
                <select
                  value={activeWedding?.wedding_id || ''}
                  onChange={(e) => selectWedding(e.target.value)}
                  className="max-w-[180px] sm:max-w-xs rounded-2xl border border-[#C7AE7B]/45 bg-[#FBF8F1] px-3 py-1.5 text-xs font-semibold text-[#51474A] truncate"
                >
                  {weddings.map((w) => (
                    <option key={w.wedding_id} value={w.wedding_id}>
                      {w.wedding_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 text-xs">
              {activeWedding && (
                <button
                  onClick={() => setRulesOpen(true)}
                  className="btn-ivory py-1.5 px-2.5 text-xs"
                  title="Seating rules & solver weights"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#C7AE7B]" />
                  <span className="hidden sm:inline">Rules</span>
                </button>
              )}
              <button
                onClick={() => navigate('/weddings/new')}
                className="btn-ivory py-1.5 px-2.5 text-xs"
                title="Create new wedding"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
              <button
                onClick={loadDemoWedding}
                disabled={loadingDemo}
                className="btn-blush py-1.5 px-3 text-xs"
                title="Load 400-guest winter showcase"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {loadingDemo ? 'Loading...' : 'Demo 400'}
              </button>
              {activeWedding && (
                <a
                  href={`/guest?wedding=${encodeURIComponent(activeWedding.wedding_id)}`}
                  className="btn-ivory py-1.5 px-2.5 text-xs"
                  title="Open Guest Invitation website"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Guest Site</span>
                </a>
              )}
              <button
                onClick={() => {
                  signOut();
                  navigate('/login');
                }}
                title={`Sign out (${user?.full_name || 'Planner'})`}
                className="p-2 rounded-xl text-[#92868A] hover:text-[#51474A] hover:bg-[#F7E5E8]/40"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4 Clean Workspace Tabs */}
          {activeWedding && (
            <nav
              aria-label="Planner sections"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              {TABS.map(({ id, label, icon: Icon }) => {
                const isAct = activeTab === id;
                return (
                  <button
                    key={id}
                    onClick={() => switchTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold whitespace-nowrap transition shrink-0 ${
                      isAct
                        ? 'bg-[#EBC5CC] text-[#51474A] shadow-sm'
                        : 'text-[#92868A] hover:bg-[#F7E5E8]/45 hover:text-[#51474A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Focused Single-Tab Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4">
        {!activeWedding ? (
          <div className="pastel-card p-10 text-center max-w-xl mx-auto space-y-4 bg-white/95 mt-8">
            <Compass className="w-10 h-10 text-[#C7AE7B] mx-auto" />
            <h2 className="font-serif text-2xl font-bold text-[#51474A]">
              Begin Your Wedding Seating Studio
            </h2>
            <p className="text-sm text-[#92868A]">
              Create a new wedding or load our 400-guest winter showcase to design your venue,
              configure accessibility, and seat guests.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button onClick={() => navigate('/weddings/new')} className="btn-blush">
                Create Wedding
              </button>
              <button onClick={loadDemoWedding} disabled={loadingDemo} className="btn-sage">
                <Sparkles className="w-4 h-4" />
                {loadingDemo ? 'Loading 400 Guests...' : 'Load Demo 400'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewSection
                wedding={activeWedding}
                dashboard={dashboard}
                guests={guests}
                tables={tables}
                decor={decor}
                constraints={constraints}
                activePlan={activePlan}
                onNavigateTab={switchTab}
                onOpenAddGuest={() => {
                  switchTab('guests');
                  setAddGuestOpen(true);
                }}
                onTriggerCsvImport={() => {
                  switchTab('guests');
                  setTimeout(() => csvInputRef.current?.click(), 50);
                }}
                onOpenRules={() => setRulesOpen(true)}
              />
            )}

            {activeTab === 'guests' && (
              <GuestCardsSection
                weddingId={activeWedding.wedding_id}
                guests={guests}
                onRefresh={handleRefreshAll}
                onRunReoptimize={handleReoptimizeFromGuests}
                externalAddOpen={addGuestOpen}
                onCloseExternalAdd={() => setAddGuestOpen(false)}
                csvInputRef={csvInputRef}
              />
            )}

            {activeTab === 'studio' && (
              <VenueSeatingWorkspace
                weddingId={activeWedding.wedding_id}
                dashboard={dashboard}
                tables={tables}
                decor={decor}
                guests={guests}
                publishedPlan={publishedPlan}
                proposedPlan={proposedPlan}
                planHistory={planHistory}
                initialMode={studioMode}
                initialFilter={studioFilter}
                onRefresh={handleRefreshAll}
              />
            )}

            {activeTab === 'final-plan' && (
              <FinalPlanSection
                weddingId={activeWedding.wedding_id}
                weddingPreferences={activeWedding.preferences}
                tables={tables}
                decor={decor}
                guests={guests}
                constraints={constraints}
                publishedPlan={publishedPlan}
                proposedPlan={proposedPlan}
                onRefresh={handleRefreshAll}
                onOpenRules={() => setRulesOpen(true)}
              />
            )}

            <RulesModal
              open={rulesOpen}
              onClose={() => setRulesOpen(false)}
              wedding={activeWedding}
              guests={guests}
              constraints={constraints}
              onRefresh={handleRefreshAll}
            />
          </>
        )}
      </main>
    </div>
  );
};
