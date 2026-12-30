import React, { useState } from 'react';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  sendSupabasePasswordReset,
  signInWithEmail,
  signOutFromSupabase,
} from '../lib/supabaseAuth';
import type { UserPublic } from '../types';

export function AdminLoginPage() {
  const { setSession, navigate, toast } = useApp();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);

    try {
      if (mode === 'forgot') {
        if (!email.trim()) {
          setError('Please enter your email address.');
          return;
        }
        const redirectTo = `${window.location.origin}/?route=/auth/reset`;
        await sendSupabasePasswordReset(email, redirectTo);
        setInfoMessage(
          `If an account exists for ${email.trim()}, a password reset link has been sent to your inbox.`
        );
        return;
      }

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
      const msg = err?.message || 'Access denied.';
      if (/invalid login credentials/i.test(msg)) {
        setError('Incorrect email or password. You can use "Forgot password?" to reset it.');
      } else if (/email not confirmed/i.test(msg)) {
        setError('Please confirm your email address first, then try signing in again.');
      } else {
        setError(msg);
      }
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
        <h1 className="text-2xl font-extrabold text-[#172B4D]">
          {mode === 'login' ? 'Sign In' : 'Reset Password'}
        </h1>
        <p className="text-sm text-[#5A6B85] mt-1">
          {mode === 'login'
            ? 'Restricted access.'
            : 'Enter your email address to receive a password reset link.'}
        </p>

        {infoMessage && (
          <div className="mt-4 p-3 rounded-xl bg-[#F1F6FF] border border-[#BFDBFE] text-sm text-[#0B47A1] flex items-start gap-2">
            <Mail className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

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

          {mode === 'login' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-semibold text-[#172B4D]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="text-xs font-semibold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Send Reset Link'}
          </button>
        </form>

        {mode === 'forgot' && (
          <div className="mt-5 pt-4 border-t border-[#F1F5F9] text-center">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfoMessage('');
              }}
              className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
            >
              ← Back to Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
