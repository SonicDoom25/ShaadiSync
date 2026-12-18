import React, { useEffect, useState } from 'react';
import { Save, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';

export const SettingsPage: React.FC = () => {
  const { activeWedding, refreshWeddings, loadDemoWedding, loadingDemo } = useApp();
  const [form, setForm] = useState({
    wedding_name: '',
    bride_name: '',
    groom_name: '',
    event_date: '',
    venue_name: '',
    expected_guests: 400,
    notes: '',
    solver_time_limit_seconds: 30,
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!activeWedding) return;
    setForm({
      wedding_name: activeWedding.wedding_name,
      bride_name: activeWedding.bride_name,
      groom_name: activeWedding.groom_name,
      event_date: activeWedding.event_date,
      venue_name: activeWedding.venue_name,
      expected_guests: activeWedding.expected_guests,
      notes: activeWedding.notes,
      solver_time_limit_seconds: activeWedding.preferences.solver_time_limit_seconds || 30,
    });
  }, [activeWedding]);

  if (!activeWedding) {
    return <div className="shaadi-card p-8 text-center text-sm text-[#78716C]">Select or create a wedding first.</div>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg('');
    await api.updateWedding(activeWedding.wedding_id, {
      wedding_name: form.wedding_name,
      bride_name: form.bride_name,
      groom_name: form.groom_name,
      event_date: form.event_date,
      venue_name: form.venue_name,
      expected_guests: form.expected_guests,
      notes: form.notes,
      preferences: {
        ...activeWedding.preferences,
        solver_time_limit_seconds: form.solver_time_limit_seconds,
      },
    });
    await refreshWeddings(activeWedding.wedding_id);
    setSavedMsg('Saved wedding & solver settings.');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#681E32]">Wedding &amp; Solver Settings</h2>
        <p className="text-xs text-[#78716C]">
          Update event details, CP-SAT timeout parameters, or load a fresh 400-guest demo wedding.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl bg-[#EAF3F1] border border-[#548D85]/40 px-4 py-2.5 text-xs text-[#292524]">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="shaadi-card p-6 space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Wedding Name</label>
            <input
              type="text"
              value={form.wedding_name}
              onChange={(e) => setForm({ ...form, wedding_name: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Bride&apos;s Name</label>
            <input
              type="text"
              value={form.bride_name}
              onChange={(e) => setForm({ ...form, bride_name: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Groom&apos;s Name</label>
            <input
              type="text"
              value={form.groom_name}
              onChange={(e) => setForm({ ...form, groom_name: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Event Date</label>
            <input
              type="date"
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Venue Name</label>
            <input
              type="text"
              value={form.venue_name}
              onChange={(e) => setForm({ ...form, venue_name: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Solver Time Limit (seconds)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={form.solver_time_limit_seconds}
              onChange={(e) =>
                setForm({ ...form, solver_time_limit_seconds: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-[#C6A15B]/45 px-3 py-2"
            />
          </div>
        </div>
        <button type="submit" className="btn-primary text-xs">
          <Save className="w-4 h-4" /> Save Settings
        </button>
      </form>

      <div className="shaadi-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-lg font-bold text-[#681E32]">Load Fresh 400-Guest Demo</h3>
          <p className="text-xs text-[#78716C]">
            Creates a clean demonstration wedding with 400 guests, 42 tables, and initial CP-SAT Plan v1.
          </p>
        </div>
        <button onClick={loadDemoWedding} disabled={loadingDemo} className="btn-secondary text-xs">
          <Sparkles className="w-4 h-4 text-[#C6A15B]" />
          {loadingDemo ? 'Loading Demo...' : 'Load Demo Wedding'}
        </button>
      </div>
    </div>
  );
};
