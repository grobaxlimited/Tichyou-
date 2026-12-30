import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { signInWithEmail, signOutFromSupabase } from '../lib/supabaseAuth';
import type { UserPublic } from '../types';

export function AdminLoginPage() {
  const { setSession, navigate, toast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const authResult = await signInWithEmail(email, password);
      const accessToken = authResult.session?.access_token;
      if (!accessToken) {
        await signOutFromSupabase().catch(() => {});
        throw new Error('Unable to verify sign-in session.');
      }

      const res = await apiRequest<{ token: string; user: UserPublic }>(
        '/api/auth/admin/verify-session',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      setSession(res.token, res.user);
      toast('Signed in to Admin Dashboard.', 'success');
      navigate('/admin');
    } catch (err: any) {
      await signOutFromSupabase().catch(() => {});
      setError(err?.message || 'Access denied.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>

      <div className="bg-white rounded-3xl border border-[#E2E8F0] p-7 sm:p-8 shadow-sm">
        <span className="w-12 h-12 rounded-2xl bg-[#F1F6FF] text-[#1769E8] flex items-center justify-center mb-4">
          <ShieldCheck className="w-6 h-6" />
        </span>
        <h1 className="text-2xl font-extrabold text-[#172B4D]">Sign In</h1>
        <p className="text-sm text-[#5A6B85] mt-1">
          Restricted access.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Email Address</label>
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Password</label>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Verifying...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
