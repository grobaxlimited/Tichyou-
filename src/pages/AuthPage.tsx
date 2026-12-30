import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { BrandLogo } from '../components/ui/Primitives';
import { LocationSelector, type LocationValue } from '../components/ui/LocationSelector';

export function AuthPage({
  initialMode = 'login',
  nextRoute = '/profile',
}: {
  initialMode?: 'login' | 'register';
  nextRoute?: string;
}) {
  const { login, register, navigate, toast } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loc, setLoc] = useState<LocationValue>({ state: '', lga: '', city: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        toast(`Welcome back, ${loggedUser.fullName.split(' ')[0]}!`, 'success');
        navigate(nextRoute && !nextRoute.startsWith('/admin') ? nextRoute : '/profile');
      } else {
        if (!loc.state || !loc.lga || !loc.city) {
          setError('Please select your State, LGA, and City/Town so we can show tutors near you.');
          setSubmitting(false);
          return;
        }
        const created = await register({
          fullName,
          email,
          password,
          phone,
          state: loc.state,
          lga: loc.lga,
          city: loc.city,
          location: `${loc.city}, ${loc.lga}, ${loc.state}`,
        });
        toast(`Account created! Welcome to Grobaax, ${created.fullName.split(' ')[0]}.`, 'success');
        navigate(nextRoute && !nextRoute.startsWith('/admin') ? nextRoute : '/profile');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to complete request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>

      <div className="max-w-md mx-auto">
        <div className="bg-white rounded-3xl border border-[#E2E8F0] p-7 sm:p-8 shadow-sm">
          <div className="mb-6">
            <BrandLogo size="sm" />
            <h1 className="text-2xl font-extrabold text-[#172B4D] mt-4">
              {mode === 'login' ? 'Sign in to your account' : 'Create your free account'}
            </h1>
            <p className="text-sm text-[#5A6B85] mt-1">
              {mode === 'login'
                ? 'Access your learning records, exams, certificates, or tutor dashboard.'
                : 'One free account lets you learn from tutors and apply to teach whenever you are ready.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F5F8] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#172B4D] shadow-sm' : 'text-[#5A6B85]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#172B4D] shadow-sm' : 'text-[#5A6B85]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-sm font-semibold text-[#172B4D] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Adaobi Nwankwo"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-[#172B4D] mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#172B4D] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
              />
            </div>

            {mode === 'register' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">Phone Number (optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 803 000 0000"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                  <p className="text-xs font-bold text-[#0B47A1]">Your Location (for nearby tutor discovery)</p>
                  <LocationSelector value={loc} onChange={setLoc} required compact />
                  <p className="text-[11px] text-[#64748B]">
                    Only your City, LGA, and State are used—never a private home address.
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Free Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
