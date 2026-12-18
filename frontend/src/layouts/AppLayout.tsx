import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Calendar,
  FileSpreadsheet,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  RefreshCw,
  Scale,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../hooks/useAuthWedding';
import { LotusLogo } from '../components/ShaadiMotifs';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/guests', label: 'Guests', icon: Users },
  { to: '/venue', label: 'Venue Designer', icon: MapPin },
  { to: '/rules', label: 'Rules & Preferences', icon: Scale },
  { to: '/planner', label: 'Seating Planner', icon: LayoutGrid },
  { to: '/rsvp', label: 'RSVP Changes', icon: RefreshCw },
  { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const AppLayout: React.FC = () => {
  const {
    user,
    weddings,
    activeWedding,
    selectWedding,
    loadDemoWedding,
    loadingDemo,
    signOut,
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLoadDemo = async () => {
    await loadDemoWedding();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex bg-[#FAF6ED] text-[#292524]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#4A1222] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5 border-b border-[#C6A15B]/25">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-3 text-left group"
          >
            <LotusLogo className="w-9 h-9 shrink-0" />
            <div>
              <span className="font-serif text-lg font-semibold tracking-wide text-[#F4E2B8] block leading-tight">
                ShaadiSync
              </span>
              <span className="text-[11px] text-white/65 tracking-wider uppercase">
                Seating Solver
              </span>
            </div>
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-white/70 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Wedding Selector */}
        <div className="px-4 py-4 border-b border-[#C6A15B]/20">
          <label className="block text-[11px] uppercase tracking-wider text-[#F4E2B8]/75 mb-1.5">
            Active Wedding
          </label>
          {weddings.length > 0 ? (
            <select
              value={activeWedding?.wedding_id || ''}
              onChange={(e) => selectWedding(e.target.value)}
              className="w-full rounded-xl bg-[#681E32] border border-[#C6A15B]/40 px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
            >
              {weddings.map((w) => (
                <option key={w.wedding_id} value={w.wedding_id}>
                  {w.wedding_name}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-white/70 italic">No wedding selected</p>
          )}
          <div className="mt-2.5 flex gap-2">
            <button
              onClick={() => {
                setSidebarOpen(false);
                navigate('/weddings/new');
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-medium text-[#F4E2B8] transition"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New Wedding
            </button>
            <button
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#C6A15B] hover:bg-[#b59049] px-2.5 py-1.5 text-xs font-semibold text-[#292524] transition disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loadingDemo ? 'Loading...' : 'Demo 400'}
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-[#681E32] text-[#F4E2B8] border border-[#C6A15B]/45 shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer / Profile */}
        <div className="px-4 py-4 border-t border-[#C6A15B]/20 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium text-white truncate">{user?.full_name || 'Planner'}</p>
              <p className="text-white/60 truncate">{user?.email}</p>
            </div>
            <button
              onClick={() => {
                signOut();
                navigate('/login');
              }}
              title="Sign out"
              className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#C6A15B]/30 px-4 sm:px-8 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-[#C6A15B]/40 text-[#681E32]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-serif text-lg sm:text-xl font-semibold text-[#681E32] truncate">
                    {activeWedding ? activeWedding.wedding_name : 'Create or Load a Wedding'}
                  </h1>
                  {user?.is_demo && (
                    <span className="inline-flex items-center rounded-full bg-[#F4E2B8] border border-[#C6A15B] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A1222]">
                      Demo Mode
                    </span>
                  )}
                </div>
                {activeWedding && (
                  <div className="flex items-center gap-4 text-xs text-[#78716C] mt-0.5 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#C6A15B]" />
                      {activeWedding.event_date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#C6A15B]" />
                      {activeWedding.venue_name}
                    </span>
                    <span>Data v{activeWedding.data_version}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-[#C6A15B]/30">
                <div className="w-8 h-8 rounded-full bg-[#681E32] text-[#F4E2B8] flex items-center justify-center font-serif font-semibold text-sm">
                  {(user?.full_name || 'P').charAt(0).toUpperCase()}
                </div>
                <div className="text-xs leading-tight">
                  <p className="font-medium text-[#292524]">{user?.full_name}</p>
                  <p className="text-[#78716C]">{user?.organization || 'Wedding Planner'}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
