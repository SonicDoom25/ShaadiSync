import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarHeart, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../hooks/useAuthWedding';
import { PeacockBlossomBackdrop } from '../components/PastelMotifs';

export const CreateWeddingPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshWeddings, loadDemoWedding, loadingDemo } = useApp();

  const [form, setForm] = useState({
    wedding_name: '',
    bride_name: '',
    groom_name: '',
    event_date: '2026-12-20',
    venue_name: '',
    expected_guests: 400,
    table_count: 42,
    seats_per_table: 10,
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const created = await api.createWedding(form);
      await refreshWeddings(created.wedding_id);
      navigate('/planner');
    } catch (err: any) {
      setError(err.message || 'Could not create wedding.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF8F1] relative py-8 px-4">
      <PeacockBlossomBackdrop />
      <div className="relative z-10 max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => navigate('/planner')} className="btn-ivory text-xs py-2 px-3">
            <ArrowLeft className="w-4 h-4" /> Back to Studio
          </button>
          <button
            type="button"
            onClick={async () => {
              await loadDemoWedding();
              navigate('/planner');
            }}
            disabled={loadingDemo}
            className="btn-sage text-xs py-2 px-4"
          >
            <Sparkles className="w-4 h-4" />
            {loadingDemo ? 'Loading...' : 'Load 400-Guest Demo'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="pastel-card p-6 sm:p-8 bg-white/95 space-y-5">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#51474A]">
              Create Wedding Event
            </h1>
            <p className="text-xs text-[#92868A] mt-1">
              Set up your venue size and couple details before designing tables.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878] px-4 py-2.5 text-xs">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Wedding Name *</label>
              <input
                type="text"
                required
                value={form.wedding_name}
                onChange={(e) => setForm({ ...form, wedding_name: e.target.value })}
                placeholder="Meera & Aarav Reception"
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Bride&apos;s Name *</label>
              <input
                type="text"
                required
                value={form.bride_name}
                onChange={(e) => setForm({ ...form, bride_name: e.target.value })}
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Groom&apos;s Name *</label>
              <input
                type="text"
                required
                value={form.groom_name}
                onChange={(e) => setForm({ ...form, groom_name: e.target.value })}
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Wedding Date *</label>
              <input
                type="date"
                required
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Venue Name *</label>
              <input
                type="text"
                required
                value={form.venue_name}
                onChange={(e) => setForm({ ...form, venue_name: e.target.value })}
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Expected Guests</label>
              <input
                type="number"
                min={1}
                max={5000}
                value={form.expected_guests}
                onChange={(e) => setForm({ ...form, expected_guests: Number(e.target.value) })}
                className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Tables</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={form.table_count}
                  onChange={(e) => setForm({ ...form, table_count: Number(e.target.value) })}
                  className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Seats / Table</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={form.seats_per_table}
                  onChange={(e) => setForm({ ...form, seats_per_table: Number(e.target.value) })}
                  className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-blush w-full py-3">
            <CalendarHeart className="w-4 h-4" />
            {submitting ? 'Creating Studio...' : 'Create & Open Studio'}
          </button>
        </form>
      </div>
    </div>
  );
};
