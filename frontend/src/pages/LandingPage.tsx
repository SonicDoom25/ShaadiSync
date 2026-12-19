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
} from 'lucide-react';
import {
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
      <header className="relative z-10 bg-white/85 backdrop-blur border-b border-[#C7AE7B]/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShaadiLotusIcon className="w-8 h-8" />
            <span className="font-serif text-xl font-bold text-[#51474A]">ShaadiSync</span>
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

      {/* Clean Centered Hero */}
      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-12 sm:py-20 flex flex-col justify-center space-y-14">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-2xl mx-auto text-center space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E5EEE3] border border-[#B8CBB7] px-3.5 py-1 text-xs font-semibold text-[#51474A]">
            <Sparkles className="w-3.5 h-3.5 text-[#72977C]" />
            Wedding Seating &amp; Guest Studio
          </div>

          <h1 className="font-serif text-4xl sm:text-6xl font-bold text-[#51474A] leading-tight">
            Every guest. The right seat.
          </h1>

          <p className="text-base text-[#92868A] leading-relaxed max-w-xl mx-auto">
            Design your venue floor plan, configure wheelchair accessibility and elder warmth, and
            seat guests on one interactive canvas—paired with a dedicated digital invite &amp; seat
            finder for guests.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={handleExploreDemo}
              disabled={loadingDemo}
              className="btn-blush px-6 py-3.5 text-sm sm:text-base"
            >
              <Sparkles className="w-4 h-4" />
              {loadingDemo ? 'Opening Demo...' : 'Explore 400-Guest Demo'}
            </button>
            <button
              onClick={() => navigate('/guest')}
              className="btn-sage px-6 py-3.5 text-sm sm:text-base"
            >
              <Heart className="w-4 h-4" />
              Guest Invitation Portal
            </button>
          </div>

          <div>
            <button
              onClick={() => navigate(user ? '/weddings/new' : '/login?next=/weddings/new')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92868A] hover:text-[#51474A] transition"
            >
              Create your own wedding <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>

        {/* 3 Focused Feature Highlights */}
        <section className="grid sm:grid-cols-3 gap-4">
          {[
            {
              icon: LayoutGrid,
              title: 'Unified Venue & Seating',
              text: 'Switch between layout templates, drag tables, and seat guests or families on one live canvas.',
            },
            {
              icon: Accessibility,
              title: 'Accessibility Built-In',
              text: 'Highlight wheelchair spots, aisle clearance, and warm elder zones right inside the floor plan.',
            },
            {
              icon: RefreshCw,
              title: 'Effortless RSVPs',
              text: 'Let guests RSVP online and reoptimize late changes without shuffling settled tables.',
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="pastel-card p-5 bg-white/95 space-y-2">
              <div className="w-9 h-9 rounded-2xl bg-[#F7E5E8] flex items-center justify-center">
                <Icon className="w-4 h-4 text-[#51474A]" />
              </div>
              <h2 className="font-serif text-base font-bold text-[#51474A]">{title}</h2>
              <p className="text-xs text-[#92868A] leading-relaxed">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
