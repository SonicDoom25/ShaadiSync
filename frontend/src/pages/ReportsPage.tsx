import React, { useEffect, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';

export const ReportsPage: React.FC = () => {
  const { activeWedding } = useApp();
  const [report, setReport] = useState<any>(null);
  const [tab, setTab] = useState<'tables' | 'guests' | 'families' | 'preferences' | 'history'>('tables');
  const [lookup, setLookup] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeWedding) return;
    setLoading(true);
    api
      .getReports(activeWedding.wedding_id)
      .then(setReport)
      .finally(() => setLoading(false));
  }, [activeWedding?.wedding_id, activeWedding?.data_version, activeWedding?.current_plan_id]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  if (loading || !report) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Generating seating reports...</div>;
  }

  const handleDownloadCsv = async () => {
    const csv = await api.downloadReportsCsv(activeWedding.wedding_id);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWedding.wedding_id}-seating-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const q = lookup.trim().toLowerCase();
  const lookupMatches = q
    ? report.guest_wise.filter(
        (g: any) =>
          g.full_name.toLowerCase().includes(q) ||
          g.family_name.toLowerCase().includes(q)
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#681E32]">Seating Reports &amp; Exports</h2>
          <p className="text-xs text-[#78716C]">
            Print-ready table charts, guest lookup, and preference audit (private conflict rules omitted)
          </p>
        </div>

        <div className="flex gap-2">
          <button onClick={() => window.print()} className="btn-secondary text-xs py-2 px-3">
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
          <button onClick={handleDownloadCsv} className="btn-primary text-xs py-2 px-3.5">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Guest Lookup Box */}
      <div className="shaadi-card p-5 space-y-3 no-print">
        <h3 className="font-serif text-lg font-bold text-[#681E32]">Quick Guest Seat Lookup</h3>
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-2.5" />
          <input
            type="text"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            placeholder="Enter guest name or family (e.g., Kamla Sharma)..."
            className="w-full rounded-xl border border-[#C6A15B]/45 pl-9 pr-3 py-2 text-xs"
          />
        </div>
        {q && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {lookupMatches.slice(0, 9).map((g: any) => (
              <div key={g.guest_id} className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/35 text-xs">
                <p className="font-semibold text-[#292524]">{g.full_name}</p>
                <p className="text-[#78716C]">{g.family_name}</p>
                <p className="mt-1 font-bold text-[#681E32]">
                  {g.assigned_table_name ? `${g.assigned_table_name} (${g.assigned_zone})` : 'Not assigned'}
                </p>
              </div>
            ))}
            {lookupMatches.length === 0 && (
              <p className="text-xs text-[#78716C]">No matching guests found.</p>
            )}
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Confirmed</p>
          <p className="font-bold text-base text-[#681E32]">{report.summary.confirmed_guests}</p>
        </div>
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Assigned</p>
          <p className="font-bold text-base text-[#548D85]">{report.summary.assigned_guests}</p>
        </div>
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Total Capacity</p>
          <p className="font-bold text-base">{report.summary.total_capacity}</p>
        </div>
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Families Together</p>
          <p className="font-bold text-base text-[#681E32]">
            {report.summary.families_together} / {report.summary.families_total}
          </p>
        </div>
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Wheelchair Users</p>
          <p className="font-bold text-base text-[#548D85]">{report.summary.wheelchair_users}</p>
        </div>
        <div className="shaadi-card p-3">
          <p className="text-[#78716C]">Warm Required</p>
          <p className="font-bold text-base text-amber-700">{report.summary.warm_required_guests}</p>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        {(
          [
            ['tables', 'Table-Wise Chart'],
            ['guests', 'Guest-Wise Directory'],
            ['families', 'Family Summary'],
            ['preferences', `Unsatisfied Preferences (${report.unsatisfied_preferences.length})`],
            ['history', `Version History (${report.plan_history.length})`],
          ] as [typeof tab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              tab === k
                ? 'bg-[#681E32] text-[#F4E2B8]'
                : 'bg-white border border-[#C6A15B]/35 text-[#292524]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'tables' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {report.table_wise.map((t: any) => (
            <div key={t.table_id} className="shaadi-card p-4 text-xs space-y-2 break-inside-avoid">
              <div className="flex items-center justify-between border-b border-[#C6A15B]/25 pb-2">
                <div>
                  <h4 className="font-serif text-base font-bold text-[#681E32]">
                    {t.table_name} ({t.table_id})
                  </h4>
                  <p className="text-[11px] text-[#78716C] capitalize">
                    {t.zone} • {t.is_accessible ? `Accessible (${t.wheelchair_occupied}/${t.wheelchair_capacity} WC)` : 'Standard'}
                  </p>
                </div>
                <span className="font-bold text-[#292524]">
                  {t.occupied}/{t.capacity}
                </span>
              </div>
              {t.guests.length === 0 ? (
                <p className="text-[#78716C] italic">Empty table</p>
              ) : (
                <ul className="space-y-1">
                  {t.guests.map((g: any, idx: number) => (
                    <li key={g.guest_id} className="flex justify-between">
                      <span>
                        {idx + 1}. <strong>{g.full_name}</strong>
                      </span>
                      <span className="text-[#78716C]">{g.family_name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'guests' && (
        <div className="shaadi-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF6ED] border-b border-[#C6A15B]/30">
                <tr>
                  <th className="p-3">Guest</th>
                  <th className="p-3">Family</th>
                  <th className="p-3">RSVP</th>
                  <th className="p-3">Requirements</th>
                  <th className="p-3">Assigned Table</th>
                  <th className="p-3">Zone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.guest_wise.map((g: any) => (
                  <tr key={g.guest_id}>
                    <td className="p-2.5 font-medium">{g.full_name}</td>
                    <td className="p-2.5">{g.family_name}</td>
                    <td className="p-2.5 capitalize">{g.rsvp_status}</td>
                    <td className="p-2.5">
                      {g.wheelchair_required ? 'Wheelchair ' : ''}
                      {g.warm_seating_required ? 'Warm Req' : ''}
                    </td>
                    <td className="p-2.5 font-semibold text-[#681E32]">
                      {g.assigned_table_name || '—'}
                    </td>
                    <td className="p-2.5 capitalize">{g.assigned_zone || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'families' && (
        <div className="shaadi-card overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6ED] border-b border-[#C6A15B]/30">
              <tr>
                <th className="p-3">Family</th>
                <th className="p-3">Confirmed Members</th>
                <th className="p-3">Tables Assigned</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {report.family_summary.map((f: any) => (
                <tr key={f.family_id}>
                  <td className="p-2.5 font-semibold">{f.family_name} ({f.family_id})</td>
                  <td className="p-2.5">{f.confirmed_count}</td>
                  <td className="p-2.5">{f.tables_assigned.join(', ') || 'Unassigned'}</td>
                  <td className="p-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${f.is_together ? 'bg-[#EAF3F1] text-[#548D85]' : 'bg-amber-100 text-amber-800'}`}>
                      {f.is_together ? 'Together' : 'Split'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'preferences' && (
        <div className="shaadi-card p-5 space-y-2 text-xs">
          {report.unsatisfied_preferences.length === 0 ? (
            <p className="text-[#548D85] font-semibold">All optional preferences were satisfied!</p>
          ) : (
            report.unsatisfied_preferences.map((u: any, i: number) => (
              <div key={i} className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30">
                <strong className="text-[#681E32]">{u.guest_name}</strong>: {u.detail}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="shaadi-card p-5 space-y-2.5 text-xs">
          {report.plan_history.map((p: any) => (
            <div key={p.plan_id} className="p-3 rounded-xl bg-[#FAF6ED] border border-[#C6A15B]/30 flex justify-between">
              <div>
                <p className="font-bold text-[#681E32]">
                  Plan v{p.plan_version} ({p.publication_status})
                </p>
                <p className="text-[#78716C]">
                  {p.solver_status} • {p.computation_time.toFixed(2)}s • Data v{p.input_data_version}
                </p>
              </div>
              <span className="text-[#78716C]">{new Date(p.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
