import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Accessibility,
  CheckCircle2,
  Compass,
  ExternalLink,
  Heart,
  LayoutGrid,
  LogOut,
  MapPin,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import { PeacockBlossomBackdrop, ShaadiLotusIcon } from '../components/PastelMotifs';
import { OverviewSection } from '../components/planner/OverviewSection';
import { GuestCardsSection } from '../components/planner/GuestCardsSection';
import { VenueDesignerSection } from '../components/planner/VenueDesignerSection';
import { SeatingCanvasSection } from '../components/planner/SeatingCanvasSection';
import { AccessibilitySection } from '../components/planner/AccessibilitySection';
import { RsvpSection } from '../components/planner/RsvpSection';
import { FinalPlanSection } from '../components/planner/FinalPlanSection';
import { RulesModal } from '../components/planner/RulesModal';
import type {
  DashboardData,
  Guest,
  SeatingConstraint,
  SeatingPlan,
  VenueTable,
} from '../types';

const SECTIONS = [
  { id: 'overview', path: '/planner', label: 'Overview', icon: Heart },
  { id: 'guests', path: '/planner/guests', label: 'Guests', icon: Users },
  { id: 'venue', path: '/planner/venue', label: 'Venue', icon: MapPin },
  { id: 'seating', path: '/planner/seating', label: 'Seating Canvas', icon: LayoutGrid },
  { id: 'accessibility', path: '/planner/accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'rsvp', path: '/planner/rsvp', label: 'RSVPs', icon: RefreshCw },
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

  const [activeSection, setActiveSection] = useState('overview');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [tables, setTables] = useState<VenueTable[]>([]);
  const [decor, setDecor] = useState<Record<string, any>>({});
  const [constraints, setConstraints] = useState<SeatingConstraint[]>([]);
  const [publishedPlan, setPublishedPlan] = useState<SeatingPlan | null>(null);
  const [proposedPlan, setProposedPlan] = useState<SeatingPlan | null>(null);
  const [planHistory, setPlanHistory] = useState<SeatingPlan[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [addGuestOpen, setAddGuestOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const loadAllWeddingData = async () => {
    if (!activeWedding) return;
    setLoadingData(true);
    try {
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
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadAllWeddingData();
  }, [activeWedding?.wedding_id]);

  // Smooth scroll when navigating to /planner/guests, /planner/seating, etc.
  useEffect(() => {
    const match = SECTIONS.find((s) => location.pathname === s.path);
    if (match) {
      setActiveSection(match.id);
      setTimeout(() => {
        document.getElementById(match.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [location.pathname]);

  // Track active section while scrolling
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: 0.05 }
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [activeWedding?.wedding_id, loadingData]);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRefreshAll = async () => {
    if (!activeWedding) return;
    await refreshWeddings(activeWedding.wedding_id);
    await loadAllWeddingData();
  };

  const handleReoptimizeFromRsvp = async () => {
    if (!activeWedding) return;
    const job = await api.reoptimizeSeating(activeWedding.wedding_id, {
      minimize_changes_weight: 95,
    });
    await api.pollJobUntilDone(activeWedding.wedding_id, job.job_id);
    await handleRefreshAll();
    scrollToSection('seating');
  };

  const activePlan = proposedPlan || publishedPlan;

  return (
    <div className="min-h-screen bg-[#FBF8F1] text-[#51474A] relative flex flex-col">
      <PeacockBlossomBackdrop />

      {/* Compact Sticky Top Studio Bar + Horizontal Icon Section Strip */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#C7AE7B]/35 no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-2.5 pb-1.5 space-y-2">
          {/* Top Row: Brand, Wedding Switcher, Demo & Guest Link */}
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

          {/* Horizontal Scrolling Icon Section Strip (NO Sidebar!) */}
          <nav
            aria-label="Planner sections"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          >
            {SECTIONS.map(({ id, label, icon: Icon }) => {
              const isAct = activeSection === id;
              return (
                <button
                  key={id}
                  onClick={() => scrollToSection(id)}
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
        </div>
      </header>

      {/* Main Vertically Connected Sections */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-12">
        {!activeWedding ? (
          <div className="pastel-card p-10 text-center max-w-xl mx-auto space-y-4 bg-white/95">
            <Compass className="w-10 h-10 text-[#C7AE7B] mx-auto" />
            <h2 className="font-serif text-2xl font-bold text-[#51474A]">
              Begin Your Wedding Seating Studio
            </h2>
            <p className="text-sm text-[#92868A]">
              Create a new wedding or load our 400-guest winter reception showcase to explore the
              interactive floor plan and OR-Tools CP-SAT seating canvas.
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
            <OverviewSection
              wedding={activeWedding}
              dashboard={dashboard}
              onScrollTo={scrollToSection}
              onOpenAddGuest={() => {
                scrollToSection('guests');
                setAddGuestOpen(true);
              }}
              onTriggerCsvImport={() => {
                scrollToSection('guests');
                csvInputRef.current?.click();
              }}
              onOpenRules={() => setRulesOpen(true)}
            />

            <GuestCardsSection
              weddingId={activeWedding.wedding_id}
              guests={guests}
              onRefresh={handleRefreshAll}
              externalAddOpen={addGuestOpen}
              onCloseExternalAdd={() => setAddGuestOpen(false)}
              csvInputRef={csvInputRef}
            />

            <VenueDesignerSection
              weddingId={activeWedding.wedding_id}
              tables={tables}
              decor={decor}
              onSaved={handleRefreshAll}
            />

            <SeatingCanvasSection
              weddingId={activeWedding.wedding_id}
              tables={tables}
              decor={decor}
              guests={guests}
              publishedPlan={publishedPlan}
              proposedPlan={proposedPlan}
              planHistory={planHistory}
              onRefresh={handleRefreshAll}
            />

            <AccessibilitySection
              dashboard={dashboard}
              tables={tables}
              guests={guests}
              activePlan={activePlan}
            />

            <RsvpSection
              weddingId={activeWedding.wedding_id}
              guests={guests}
              activities={dashboard?.recent_activity || []}
              onRefresh={handleRefreshAll}
              onRunReoptimize={handleReoptimizeFromRsvp}
            />

            <FinalPlanSection
              weddingId={activeWedding.wedding_id}
              tables={tables}
              decor={decor}
              guests={guests}
              publishedPlan={publishedPlan}
              proposedPlan={proposedPlan}
              onRefresh={handleRefreshAll}
            />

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
