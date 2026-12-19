import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  Heart,
  MapPin,
  Search,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { ArchitecturalFloorPlan } from '../components/ArchitecturalFloorPlan';
import {
  JharokhaArchMotif,
  PeacockBlossomBackdrop,
  ShaadiLotusIcon,
} from '../components/PastelMotifs';
import type { GuestPortalProfile, GuestPortalSeating } from '../types';

export const GuestWebsitePage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const activeTab: 'seat' | 'rsvp' = location.pathname.includes('/rsvp') ? 'rsvp' : 'seat';

  const [preview, setPreview] = useState<any>(null);
  const [weddingIdInput, setWeddingIdInput] = useState(searchParams.get('wedding') || '');
  const [guestNameInput, setGuestNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(searchParams.get('phone') || '');

  const [guestToken, setGuestToken] = useState<string | null>(() =>
    localStorage.getItem('shaadisync_guest_token')
  );
  const [profile, setProfile] = useState<GuestPortalProfile | null>(null);
  const [seating, setSeating] = useState<GuestPortalSeating | null>(null);

  const [selectedFamilyIds, setSelectedFamilyIds] = useState<Set<string>>(new Set());
  const [verifying, setVerifying] = useState(false);
  const [savingRsvp, setSavingRsvp] = useState(false);
  const [error, setError] = useState('');
  const [rsvpSuccessMsg, setRsvpSuccessMsg] = useState('');

  useEffect(() => {
    api
      .guestInvitationPreview(searchParams.get('wedding') || undefined)
      .then((data) => {
        setPreview(data);
        if (data?.wedding_id && !weddingIdInput) {
          setWeddingIdInput(data.wedding_id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!guestToken) return;
    Promise.all([api.guestMe(guestToken), api.guestSeating(guestToken)])
      .then(([prof, seat]) => {
        setProfile(prof);
        setSeating(seat);
        const confirmedIds = prof.family_members
          .filter((m) => m.rsvp_status === 'confirmed')
          .map((m) => m.guest_id);
        setSelectedFamilyIds(
          new Set(confirmedIds.length > 0 ? confirmedIds : [prof.guest_id])
        );
      })
      .catch(() => {
        localStorage.removeItem('shaadisync_guest_token');
        setGuestToken(null);
      });
  }, [guestToken]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifying(true);
    try {
      const res = await api.guestVerify({
        wedding_id: weddingIdInput.trim(),
        guest_name: guestNameInput.trim() || undefined,
        phone_number: phoneInput.trim(),
      });
      localStorage.setItem('shaadisync_guest_token', res.access_token);
      setGuestToken(res.access_token);
      setProfile(res.profile);
      const seat = await api.guestSeating(res.access_token);
      setSeating(seat);
      const confirmedIds = res.profile.family_members
        .filter((m) => m.rsvp_status === 'confirmed')
        .map((m) => m.guest_id);
      setSelectedFamilyIds(
        new Set(confirmedIds.length > 0 ? confirmedIds : [res.profile.guest_id])
      );
    } catch (err: any) {
      setError(err.message || 'Could not verify your invitation.');
    } finally {
      setVerifying(false);
    }
  };

  const handleFillDemoGuest = () => {
    if (!preview?.demo_sample_hint) return;
    setWeddingIdInput(preview.wedding_id);
    setGuestNameInput(preview.demo_sample_hint.guest_name);
    setPhoneInput(preview.demo_sample_hint.phone_number || '9800000001');
  };

  const handleSubmitRsvp = async (statusChoice: 'confirmed' | 'declined') => {
    if (!guestToken || !profile) return;
    setSavingRsvp(true);
    setError('');
    setRsvpSuccessMsg('');
    try {
      const attendingIds =
        statusChoice === 'declined'
          ? []
          : profile.allow_family_view && profile.family_members.length > 0
          ? Array.from(selectedFamilyIds)
          : [profile.guest_id];

      const updated = await api.guestSubmitRsvp(guestToken, statusChoice, attendingIds);
      setProfile(updated);
      const seat = await api.guestSeating(guestToken);
      setSeating(seat);
      setRsvpSuccessMsg(
        statusChoice === 'confirmed'
          ? 'Thank you! Your RSVP confirmation has been received.'
          : 'Your RSVP update has been recorded. We will miss you!'
      );
    } catch (err: any) {
      setError(err.message || 'Could not save RSVP.');
    } finally {
      setSavingRsvp(false);
    }
  };

  const handleSignOutGuest = () => {
    localStorage.removeItem('shaadisync_guest_token');
    setGuestToken(null);
    setProfile(null);
    setSeating(null);
    setRsvpSuccessMsg('');
  };

  const coupleTitle = profile
    ? `${profile.bride_name} & ${profile.groom_name}`
    : preview
    ? `${preview.bride_name} & ${preview.groom_name}`
    : 'Meera & Aarav';

  return (
    <div className="min-h-screen bg-[#FBF8F1] text-[#51474A] relative flex flex-col">
      <PeacockBlossomBackdrop />

      {/* Minimal Invitation Header */}
      <header className="relative z-10 bg-white/85 backdrop-blur border-b border-[#C7AE7B]/30 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <ShaadiLotusIcon className="w-8 h-8" />
            <div>
              <span className="font-serif text-lg font-bold text-[#51474A] block leading-none">
                ShaadiSync
              </span>
              <span className="text-[11px] text-[#92868A]">Guest Invitation</span>
            </div>
          </button>

          <div className="flex items-center gap-3 text-xs">
            {profile && (
              <button onClick={handleSignOutGuest} className="btn-ivory text-xs py-1.5 px-3">
                Switch Guest
              </button>
            )}
            <Link
              to="/login"
              className="font-medium text-[#51474A] underline decoration-[#C7AE7B] underline-offset-4 hover:text-[#72977C] px-1 py-1"
            >
              Log in as a planner
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-8 space-y-5">
        {profile ? (
          /* Digital Wedding Invitation Hero Card (after guest sign-in) */
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="pastel-card p-6 sm:p-8 text-center space-y-3 bg-white/95"
          >
            <div className="flex justify-center">
              <JharokhaArchMotif className="w-20 h-20" />
            </div>

            <p className="text-[11px] uppercase tracking-[0.25em] text-[#C7AE7B] font-semibold">
              You Are Cordially Invited
            </p>

            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#51474A]">
              {coupleTitle}
            </h1>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm text-[#92868A] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#C7AE7B]" />
                {profile.event_date || preview?.event_date || '2026-12-20'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#72977C]" />
                {profile.venue_name || preview?.venue_name || 'The Imperial Durbar Hall'}
              </span>
            </div>

            <p className="text-sm text-[#51474A]/85 max-w-lg mx-auto leading-relaxed">
              {profile.welcome_message ||
                preview?.welcome_message ||
                'Celebrate love, warmth, and togetherness at our winter wedding reception.'}
            </p>

            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                onClick={() => navigate('/guest/find-seat')}
                className={activeTab === 'seat' ? 'btn-sage ring-2 ring-[#C7AE7B]' : 'btn-sage'}
              >
                <Search className="w-4 h-4" /> My Seat &amp; Map
              </button>
              <button
                onClick={() => navigate('/guest/rsvp')}
                className={activeTab === 'rsvp' ? 'btn-blush ring-2 ring-[#C7AE7B]' : 'btn-blush'}
              >
                <Heart className="w-4 h-4" /> RSVP
              </button>
            </div>
          </motion.section>
        ) : (
          /* Compact Invitation Banner above Guest Login */
          <div className="text-center space-y-1.5 pt-1">
            <div className="flex justify-center">
              <JharokhaArchMotif className="w-16 h-16" />
            </div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-[#C7AE7B] font-semibold">
              Wedding Guest Portal
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#51474A]">
              {coupleTitle}
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#92868A]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#C7AE7B]" />
                {preview?.event_date || '2026-12-20'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#72977C]" />
                {preview?.venue_name || 'The Imperial Durbar Hall'}
              </span>
            </div>
          </div>
        )}

        {/* Guest Login / Verification Card (Main landing view) */}
        {!profile ? (
          <section className="pastel-card p-6 sm:p-8 space-y-5 bg-white/95">
            <div className="text-center space-y-1">
              <h2 className="font-serif text-2xl font-bold text-[#51474A]">
                Guest Login
              </h2>
              <p className="text-xs text-[#92868A]">
                Enter your phone number to find your assigned table or update your RSVP.
              </p>
            </div>

            {preview?.demo_sample_hint && (
              <div className="rounded-2xl bg-[#E5EEE3]/70 border border-[#B8CBB7] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#51474A]">Demo Showcase Invitation Ready</p>
                  <p className="text-[#92868A]">
                    Guest: <strong>{preview.demo_sample_hint.guest_name}</strong> • Phone:{' '}
                    <strong>{preview.demo_sample_hint.phone_number || '9800000001'}</strong>
                  </p>
                </div>
                <button type="button" onClick={handleFillDemoGuest} className="btn-sage text-xs py-2 px-3.5">
                  <Sparkles className="w-3.5 h-3.5" /> Use Sample Pass
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878]/50 px-4 py-3 text-xs text-[#51474A]">
                {error}
              </div>
            )}

            <form onSubmit={handleVerify} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#51474A] mb-1">
                  Wedding Invitation ID
                </label>
                <input
                  type="text"
                  required
                  value={weddingIdInput}
                  onChange={(e) => setWeddingIdInput(e.target.value)}
                  placeholder="e.g., wed-demo-..."
                  className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#EBC5CC]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#51474A] mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="9800000001"
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#EBC5CC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#51474A] mb-1">
                    Your Full Name (optional)
                  </label>
                  <input
                    type="text"
                    value={guestNameInput}
                    onChange={(e) => setGuestNameInput(e.target.value)}
                    placeholder="Kamla Sharma"
                    className="w-full rounded-2xl border border-[#C7AE7B]/50 bg-[#FBF8F1] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#EBC5CC]"
                  />
                </div>
              </div>

              <button type="submit" disabled={verifying} className="btn-blush w-full py-3.5 text-sm">
                {verifying ? 'Verifying Invitation...' : 'Open My Invitation'}
              </button>
            </form>

            <p className="text-center text-xs text-[#92868A] pt-1 border-t border-[#C7AE7B]/25">
              Not a guest?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#51474A] underline decoration-[#C7AE7B] underline-offset-4 hover:text-[#72977C]"
              >
                Log in as a planner
              </Link>
            </p>
          </section>
        ) : (
          <>
            {error && (
              <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878]/50 px-4 py-3 text-xs text-[#51474A]">
                {error}
              </div>
            )}

            {/* Seat Assignment Highlight */}
            {activeTab === 'seat' && (
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="pastel-card p-6 sm:p-8 space-y-5 bg-white/95"
              >
                <div className="text-center space-y-2">
                  <p className="text-xs uppercase tracking-widest text-[#92868A]">
                    Welcome, {profile.full_name} ({profile.family_name})
                  </p>
                  {seating?.assigned_table_name ? (
                    <>
                      <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#51474A]">
                        You&apos;re seated at {seating.assigned_table_name}.
                      </h2>
                      <p className="text-xs text-[#72977C] font-semibold uppercase tracking-wider">
                        {seating.venue_name}
                      </p>
                    </>
                  ) : (
                    <>
                      <h2 className="font-serif text-2xl font-bold text-[#51474A]">
                        {profile.rsvp_status === 'confirmed'
                          ? 'Your seat assignment is being finalized.'
                          : 'Please confirm your RSVP to receive a seat assignment.'}
                      </h2>
                    </>
                  )}
                </div>

                {/* Permitted Family Assignments */}
                {profile.allow_family_view && (seating?.family_assignments || []).length > 1 && (
                  <div className="rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#51474A] inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#72977C]" />
                      Your Family Seating ({profile.family_name})
                    </p>
                    <div className="grid sm:grid-cols-2 gap-2 text-xs">
                      {seating?.family_assignments.map((m) => (
                        <div
                          key={m.guest_id}
                          className="flex items-center justify-between bg-white rounded-xl px-3 py-2 border border-[#C7AE7B]/25"
                        >
                          <span className="font-medium truncate">{m.full_name}</span>
                          <span className="font-semibold text-[#72977C] shrink-0 ml-2">
                            {m.assigned_table_name || m.rsvp_status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Simplified Read-Only Venue Map */}
                {seating && seating.tables.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-center text-[#92868A]">
                      Highlighted in blush pink: <strong>{seating.assigned_table_name || 'Venue Overview'}</strong>
                    </p>
                    <ArchitecturalFloorPlan
                      tables={seating.tables}
                      decor={seating.venue_decor}
                      selectedTableId={seating.assigned_table_id}
                      guestAssignedTableId={seating.assigned_table_id}
                      onSelectTable={() => {}}
                      mode="guest_readonly"
                      showZones={false}
                    />
                  </div>
                )}
              </motion.section>
            )}

            {/* Guest Self-Service RSVP Panel */}
            {activeTab === 'rsvp' && (
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="pastel-card p-6 sm:p-8 space-y-5 bg-white/95"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#51474A]">
                      RSVP Confirmation
                    </h2>
                    <p className="text-xs text-[#92868A]">
                      Please respond before {profile.rsvp_deadline} • Party allocation: {profile.party_limit} guest(s)
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                      profile.rsvp_status === 'confirmed'
                        ? 'bg-[#E5EEE3] text-[#51474A]'
                        : profile.rsvp_status === 'pending'
                        ? 'bg-[#F7E5E8] text-[#51474A]'
                        : 'bg-[#FCEAEA] text-[#C97878]'
                    }`}
                  >
                    Current: {profile.rsvp_status}
                  </span>
                </div>

                {rsvpSuccessMsg && (
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="rounded-2xl bg-[#E5EEE3] border border-[#72977C]/50 p-4 text-xs font-medium text-[#51474A] flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-5 h-5 text-[#72977C] shrink-0" />
                    {rsvpSuccessMsg}
                  </motion.div>
                )}

                {profile.allow_family_view && profile.family_members.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#51474A]">
                      Select invited family members attending:
                    </p>
                    <div className="grid sm:grid-cols-2 gap-2 text-xs">
                      {profile.family_members.map((m) => (
                        <label
                          key={m.guest_id}
                          className="flex items-center justify-between p-3 rounded-2xl bg-[#FBF8F1] border border-[#C7AE7B]/35 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={selectedFamilyIds.has(m.guest_id)}
                              onChange={() => {
                                const next = new Set(selectedFamilyIds);
                                next.has(m.guest_id) ? next.delete(m.guest_id) : next.add(m.guest_id);
                                setSelectedFamilyIds(next);
                              }}
                              className="accent-[#72977C] w-4 h-4"
                            />
                            {m.full_name}
                          </span>
                          <span className="text-[11px] capitalize text-[#92868A]">{m.rsvp_status}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => handleSubmitRsvp('confirmed')}
                    disabled={savingRsvp}
                    className="btn-sage flex-1 min-w-[160px]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {savingRsvp ? 'Saving...' : 'Joyfully Accept'}
                  </button>
                  <button
                    onClick={() => handleSubmitRsvp('declined')}
                    disabled={savingRsvp}
                    className="btn-ivory flex-1 min-w-[160px]"
                  >
                    <XCircle className="w-4 h-4 text-[#C97878]" />
                    Regretfully Decline
                  </button>
                </div>
              </motion.section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
