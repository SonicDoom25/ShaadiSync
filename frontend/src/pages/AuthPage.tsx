import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Lock, Mail, Sparkles, User } from 'lucide-react';
import { JharokhaArchMotif, PeacockBlossomBackdrop, ShaadiLotusIcon } from '../components/PastelMotifs';
import { useApp } from '../hooks/useAuthWedding';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { signInEmail, registerAccount, signInDemo, loadingDemo } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/planner';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInEmail(email, password);
      } else {
        await registerAccount(fullName, email, password, organization);
      }
      navigate(nextPath);
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    try {
      await signInDemo();
      navigate('/planner');
    } catch (err: any) {
      setError(err.message || 'Could not start demo session.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF8F1] relative flex items-center justify-center p-4">
      <PeacockBlossomBackdrop />
      <div className="pastel-card relative z-10 max-w-md w-full p-7 sm:p-8 bg-white/95 space-y-5">
        <div className="text-center space-y-1">
          <button onClick={() => navigate('/')} className="inline-flex flex-col items-center">
            <JharokhaArchMotif className="w-16 h-16 mb-1" />
            <div className="flex items-center gap-2">
              <ShaadiLotusIcon className="w-7 h-7" />
              <span className="font-serif text-2xl font-bold text-[#51474A]">ShaadiSync</span>
            </div>
          </button>
          <h1 className="font-serif text-xl font-bold text-[#51474A] pt-1">
            Planner Login
          </h1>
          <p className="text-xs text-[#92868A]">
            Sign in to manage weddings, guests, venues &amp; seating plans
          </p>
        </div>

        {/* One-Click Demo Banner */}
        <div className="rounded-2xl bg-[#E5EEE3]/75 border border-[#B8CBB7] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#51474A]">400-Guest Demo Studio</p>
            <p className="text-[11px] text-[#92868A]">Instant access with sample winter reception</p>
          </div>
          <button type="button" onClick={handleDemo} disabled={loadingDemo} className="btn-sage text-xs py-2 px-3.5 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            {loadingDemo ? 'Loading...' : 'Explore Demo'}
          </button>
        </div>

        <div className="flex rounded-2xl bg-[#FBF8F1] p-1 border border-[#C7AE7B]/35">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
              mode === 'login' ? 'bg-[#EBC5CC] text-[#51474A]' : 'text-[#92868A]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
              mode === 'register' ? 'bg-[#EBC5CC] text-[#51474A]' : 'text-[#92868A]'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FCEAEA] border border-[#C97878]/50 px-3.5 py-2.5 text-xs text-[#51474A]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          {mode === 'register' && (
            <>
              <div className="relative">
                <User className="w-4 h-4 text-[#92868A] absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your Full Name"
                  className="w-full rounded-2xl border border-[#C7AE7B]/45 bg-[#FBF8F1] pl-10 pr-3 py-2.5 text-sm"
                />
              </div>
              <div className="relative">
                <Building2 className="w-4 h-4 text-[#92868A] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Studio or Family Name (optional)"
                  className="w-full rounded-2xl border border-[#C7AE7B]/45 bg-[#FBF8F1] pl-10 pr-3 py-2.5 text-sm"
                />
              </div>
            </>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-[#92868A] absolute left-3.5 top-3" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="planner@shaadisync.in"
              className="w-full rounded-2xl border border-[#C7AE7B]/45 bg-[#FBF8F1] pl-10 pr-3 py-2.5 text-sm"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-[#92868A] absolute left-3.5 top-3" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full rounded-2xl border border-[#C7AE7B]/45 bg-[#FBF8F1] pl-10 pr-3 py-2.5 text-sm"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-blush w-full py-3">
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In as Planner' : 'Create Planner Account'}
          </button>
        </form>

        <p className="text-center text-xs text-[#92868A] pt-2 border-t border-[#C7AE7B]/25">
          Invited to a wedding?{' '}
          <Link
            to="/"
            className="font-semibold text-[#51474A] underline decoration-[#C7AE7B] underline-offset-4 hover:text-[#72977C]"
          >
            Back to Guest Login
          </Link>
        </p>
      </div>
    </div>
  );
};
