import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Accessibility,
  AlertTriangle,
  Armchair,
  CheckCircle2,
  Clock,
  Cpu,
  Flame,
  LayoutGrid,
  MapPin,
  Scale,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import type { DashboardData } from '../types';

export const DashboardPage: React.FC = () => {
  const { activeWedding, loadDemoWedding, loadingDemo } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeWedding) {
      setData(null);
      return;
    }
    setLoading(true);
    setError('');
    api
      .getDashboard(activeWedding.wedding_id)
      .then(setData)
      .catch((err) => setError(err.message || 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, [activeWedding]);

  if (!activeWedding) {
    return (
      <div className="shaadi-card p-10 text-center max-w-2xl mx-auto mt-8 space-y-4">
        <h2 className="font-serif text-2xl font-bold text-[#681E32]">
          Welcome to ShaadiSync
        </h2>
        <p className="text-sm text-[#78716C]">
          Create your own wedding event or load our 400-guest winter wedding demonstration to
          explore the OR-Tools CP-SAT seating solver.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button onClick={() => navigate('/weddings/new')} className="btn-primary">
            Create Your Wedding
          </button>
          <button onClick={loadDemoWedding} disabled={loadingDemo} className="btn-secondary">
            <Sparkles className="w-4 h-4 text-[#C6A15B]" />
            {loadingDemo ? 'Loading 400-Guest Demo...' : 'Load Demo Wedding (400 Guests)'}
          </button>
        </div>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Loading live wedding metrics...</div>;
  }

  if (error) {
    return <div className="rounded-2xl bg-red-50 border border-red-200 p-6 text-sm text-red-700">{error}</div>;
  }

  if (!data) return null;

  const occupancyData = [
    { name: 'Assigned Seats', value: data.assigned_guests, color: '#681E32' },
    { name: 'Available Seats', value: data.available_seats, color: '#C6A15B' },
  ];

  const rsvpData = [
    { name: 'Confirmed', count: data.confirmed_rsvps, color: '#548D85' },
    { name: 'Pending', count: data.pending_rsvps, color: '#D97706' },
    { name: 'Declined', count: data.declined_rsvps, color: '#DC2626' },
  ];

  const kpis = [
    { label: 'Total Invited Guests', value: data.total_invited_guests, icon: Users, accent: 'text-[#681E32]' },
    { label: 'Confirmed RSVPs', value: data.confirmed_rsvps, icon: CheckCircle2, accent: 'text-[#548D85]' },
    { label: 'Pending RSVPs', value: data.pending_rsvps, icon: Clock, accent: 'text-amber-600' },
    { label: 'Declined RSVPs', value: data.declined_rsvps, icon: AlertTriangle, accent: 'text-red-600' },
    { label: 'Assigned Guests', value: data.assigned_guests, icon: Armchair, accent: 'text-[#681E32]' },
    { label: 'Unassigned Confirmed', value: data.unassigned_confirmed_guests, icon: Users, accent: data.unassigned_confirmed_guests > 0 ? 'text-amber-600' : 'text-[#548D85]' },
    { label: 'Total Tables', value: data.total_tables, icon: LayoutGrid, accent: 'text-[#681E32]' },
    { label: 'Total Seating Capacity', value: data.total_seating_capacity, icon: Armchair, accent: 'text-[#292524]' },
    { label: 'Available Seats', value: data.available_seats, icon: Armchair, accent: 'text-[#548D85]' },
    { label: 'Senior Guests', value: data.elderly_guests, icon: Flame, accent: 'text-amber-700' },
    { label: 'Wheelchair Users', value: data.wheelchair_requirements, icon: Accessibility, accent: 'text-[#548D85]' },
    { label: 'Active Conflicts', value: data.active_conflicts, icon: Scale, accent: 'text-[#681E32]' },
  ];

  const cs = data.constraint_summary;

  return (
    <div className="space-y-6">
      {/* Quick Action Bar */}
      <div className="shaadi-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#681E32]">Quick Actions</h2>
          <p className="text-xs text-[#78716C]">
            Follow the guided workflow or jump straight to optimization.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => navigate('/guests?action=add')} className="btn-secondary text-xs py-2 px-3">
            <UserPlus className="w-3.5 h-3.5" /> Add Guest
          </button>
          <button onClick={() => navigate('/guests?action=import')} className="btn-secondary text-xs py-2 px-3">
            <Upload className="w-3.5 h-3.5" /> Import Guest List
          </button>
          <button onClick={() => navigate('/venue')} className="btn-secondary text-xs py-2 px-3">
            <MapPin className="w-3.5 h-3.5" /> Configure Venue
          </button>
          <button onClick={() => navigate('/rules')} className="btn-secondary text-xs py-2 px-3">
            <Scale className="w-3.5 h-3.5" /> Manage Rules
          </button>
          <button onClick={() => navigate('/planner?auto=generate')} className="btn-primary text-xs py-2 px-3">
            <Cpu className="w-3.5 h-3.5" /> Generate Seating
          </button>
          <button onClick={() => navigate('/planner')} className="btn-sage text-xs py-2 px-3">
            <LayoutGrid className="w-3.5 h-3.5" /> View Seating Plan
          </button>
        </div>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {kpis.map(({ label, value, icon: Icon, accent }) => (
          <div key={label} className="shaadi-card p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-[#78716C] leading-tight">{label}</span>
              <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
            </div>
            <p className={`font-serif text-2xl font-bold ${accent}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Charts + Constraint Satisfaction */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Seating Occupancy Donut */}
        <div className="shaadi-card p-5">
          <h3 className="font-serif text-lg font-semibold text-[#681E32] mb-1">
            Seating Occupancy
          </h3>
          <p className="text-xs text-[#78716C] mb-3">
            {data.assigned_guests} of {data.total_seating_capacity} seats occupied
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={occupancyData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {occupancyData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 text-xs mt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#681E32]" /> Assigned ({data.assigned_guests})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C6A15B]" /> Available ({data.available_seats})
            </span>
          </div>
        </div>

        {/* RSVP Status Chart */}
        <div className="shaadi-card p-5">
          <h3 className="font-serif text-lg font-semibold text-[#681E32] mb-1">
            RSVP Status Breakdown
          </h3>
          <p className="text-xs text-[#78716C] mb-3">
            Only confirmed guests receive final table seats
          </p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rsvpData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {rsvpData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Requirements & Constraint Summary */}
        <div className="shaadi-card p-5 space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#681E32]">
              Special Requirements &amp; Constraints
            </h3>
            <p className="text-xs text-[#78716C]">Capacity vs. mandatory demand</p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30">
              <div className="flex justify-between font-medium mb-1">
                <span>Wheelchair Accessibility</span>
                <span className={data.wheelchair_requirements <= data.accessible_wheelchair_capacity ? 'text-[#548D85]' : 'text-red-600'}>
                  {data.wheelchair_requirements} needed / {data.accessible_wheelchair_capacity} spots
                </span>
              </div>
              <p className="text-[#78716C]">
                Across {data.accessible_tables_count} accessible banquet tables
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30">
              <div className="flex justify-between font-medium mb-1">
                <span>Mandatory Warm Seating</span>
                <span className={data.warm_seating_required <= data.warm_seating_capacity ? 'text-[#548D85]' : 'text-red-600'}>
                  {data.warm_seating_required} needed / {data.warm_seating_capacity} warm seats
                </span>
              </div>
              <p className="text-[#78716C]">
                Across {data.warm_tables_count} heated tables away from doors
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30">
              {cs?.has_plan ? (
                <div className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span>Latest Plan v{cs.plan_version} ({cs.publication_status})</span>
                    <span className="text-[#548D85] font-semibold">{cs.solver_status}</span>
                  </div>
                  <p className="text-[#78716C]">
                    Mandatory violations: <strong>{cs.mandatory_violations}</strong> • Families kept together:{' '}
                    <strong>{cs.families_kept_together}/{cs.families_total}</strong>
                  </p>
                  {cs.is_stale && (
                    <p className="text-amber-700 font-medium mt-1">
                      Wedding data changed since this plan was solved — reoptimize recommended.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[#78716C]">
                  No seating plan generated yet. Click <strong>Generate Seating</strong> to run the solver.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Checklist & Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="shaadi-card p-5">
          <h3 className="font-serif text-lg font-semibold text-[#681E32] mb-3">
            Seating Readiness Checklist
          </h3>
          <div className="space-y-2.5">
            {data.readiness_checklist.map((item) => (
              <div
                key={item.key}
                className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF6ED]/70 border border-[#C6A15B]/25"
              >
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    item.completed ? 'text-[#548D85]' : 'text-stone-300'
                  }`}
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#292524]">{item.label}</p>
                  <p className="text-[#78716C] mt-0.5">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="shaadi-card p-5">
          <h3 className="font-serif text-lg font-semibold text-[#681E32] mb-3">
            Recent Activity Feed
          </h3>
          {data.recent_activity.length === 0 ? (
            <p className="text-xs text-[#78716C]">No activity recorded yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {data.recent_activity.map((act) => (
                <div
                  key={act.activity_id}
                  className="p-3 rounded-xl border border-[#C6A15B]/25 bg-white text-xs"
                >
                  <p className="text-[#292524] font-medium">{act.description}</p>
                  <p className="text-[11px] text-[#78716C] mt-1">
                    {new Date(act.timestamp).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
