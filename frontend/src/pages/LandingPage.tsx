import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Accessibility,
  ArrowRight,
  Heart,
  LayoutGrid,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  JharokhaArchMotif,
  PeacockBlossomBackdrop,
  ShaadiLotusIcon,
} from '../components/PastelMotifs';
import { useApp } from '../hooks/useAuthWedding';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, signInDemo, loadingDemo } = useApp();

  const handleExploreDemo = async () => {
    await signInDemo();
    navigate('/planner');
  };

  return (
    <div className="min-h-screen bg-[#FBF8F1] text-[#51474A] relative flex flex-col">
      <PeacockBlossomBackdrop />

      {/* Minimal Header */}
      <header className="relative z-10 bg-white/80 backdrop-blur border-b border-[#C7AE7B]/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShaadiLotusIcon className="w-9 h-9" />
            <div>
              <span className="font-serif text-xl font-bold text-[#51474A]">ShaadiSync</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-[#92868A]">
                Every guest. The right seat.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button onClick={() => navigate('/guest')} className="btn-ivory text-xs sm:text-sm py-2 px-3.5">
              <Heart className="w-4 h-4 text-[#D49CA7]" /> Guest Portal
            </button>
            <button
              onClick={() => navigate(user ? '/planner' : '/login')}
              className="btn-blush text-xs sm:text-sm py-2 px-4"
            >
              Planner Studio
            </button>
          </div>
        </div>
      </header>

      {/* Hero Gateway for Two Websites */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-10 sm:py-16 space-y-14">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E5EEE3] border border-[#B8CBB7] px-3.5 py-1 text-xs font-semibold text-[#51474A]">
              <Sparkles className="w-3.5 h-3.5 text-[#72977C]" />
              Visual Seating Studio + OR-Tools CP-SAT Optimization
            </div>

            <h1 className="font-serif text-4xl sm:text-6xl font-bold text-[#51474A] leading-tight">
              Every guest. The right seat. A beautiful celebration.
            </h1>

            <p className="text-base text-[#92868A] leading-relaxed max-w-xl">
              Design architectural floor plans, drag and drop guests with live constraint
              validation, protect accessibility &amp; elder warmth, and give invited guests their
              own digital invitation &amp; seat finder.
            </p>

            {/* Clear Two-Website Entry Buttons */}
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={handleExploreDemo}
                disabled={loadingDemo}
                className="btn-blush px-6 py-3.5 text-sm sm:text-base"
              >
                <Sparkles className="w-4 h-4" />
                {loadingDemo ? 'Opening Demo Studio...' : 'Explore Planner Demo (400 Guests)'}
              </button>
              <button
                onClick={() => navigate('/guest')}
                className="btn-sage px-6 py-3.5 text-sm sm:text-base"
              >
                <Heart className="w-4 h-4" />
                Open Guest Invitation Website
              </button>
              <button
                onClick={() => navigate(user ? '/weddings/new' : '/login?next=/weddings/new')}
                className="btn-ivory px-5 py-3.5 text-sm"
              >
                Create Your Wedding <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>

          {/* Visual Two-Experience Preview Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="lg:col-span-5 pastel-card p-6 sm:p-8 bg-white/95 space-y-5 text-center"
          >
            <div className="flex justify-center">
              <JharokhaArchMotif className="w-24 h-24" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#C7AE7B] font-semibold">
                Two Purpose-Built Experiences
              </p>
              <h2 className="font-serif text-2xl font-bold text-[#51474A] mt-1">
                Designed for Phones &amp; Studios
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left text-xs">
              <button
                onClick={() => navigate('/guest')}
                className="p-4 rounded-2xl bg-[#F7E5E8]/60 border border-[#EBC5CC] hover:bg-[#F7E5E8] transition space-y-1.5"
              >
                <Heart className="w-5 h-5 text-[#51474A]" />
                <p className="font-serif font-bold text-sm">Guest Site</p>
                <p className="text-[#92868A]">Digital invite, RSVP, and Find My Seat map.</p>
              </button>
              <button
                onClick={handleExploreDemo}
                className="p-4 rounded-2xl bg-[#E5EEE3]/70 border border-[#B8CBB7] hover:bg-[#E5EEE3] transition space-y-1.5"
              >
                <LayoutGrid className="w-5 h-5 text-[#72977C]" />
                <p className="font-serif font-bold text-sm">Planner Studio</p>
                <p className="text-[#92868A]">6 venue templates, drag-drop canvas &amp; CP-SAT.</p>
              </button>
            </div>
          </motion.div>
        </div>

        {/* 4 Highlight Icons */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: LayoutGrid, title: '6 Venue Templates', text: 'Round, wave, serpentine, imperial, horseshoe & mixed.' },
            { icon: Users, title: 'Touch Drag & Drop', text: 'Move guests or entire families with live validation.' },
            { icon: Accessibility, title: 'Accessible First', text: 'Wheelchair spots, aisles & warm winter elder zones.' },
            { icon: RefreshCw, title: 'Minimum-Change RSVP', text: 'OR-Tools adapts late RSVPs without shuffling everyone.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="pastel-card p-5 bg-white/90 space-y-2">
              <div className="w-9 h-9 rounded-2xl bg-[#F7E5E8] flex items-center justify-center">
                <Icon className="w-4 h-4 text-[#51474A]" />
              </div>
              <h3 className="font-serif text-base font-bold text-[#51474A]">{title}</h3>
              <p className="text-xs text-[#92868A]">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
