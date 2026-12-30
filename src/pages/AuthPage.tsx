import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { BrandLogo } from '../components/ui/Primitives';
import { LocationSelector, type LocationValue } from '../components/ui/LocationSelector';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

function friendlyAuthError(rawMessage: string): string {
  const msg = rawMessage || 'Unable to complete request.';
  if (/invalid login credentials/i.test(msg)) {
    return 'Incorrect email or password. Please check your details or use "Forgot password?" to reset it.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Please confirm your email address before signing in. Check your inbox (and spam folder) or resend the confirmation link below.';
  }
  if (/already registered/i.test(msg)) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (/rate limit/i.test(msg)) {
    return 'Too many requests in a short time. Please wait a minute and try again.';
  }
  return msg;
}

export function AuthPage({
  initialMode = 'login',
  nextRoute = '/profile',
}: {
  initialMode?: AuthMode;
  nextRoute?: string;
}) {
  const {
    user,
    login,
    register,
    requestPasswordReset,
    updatePassword,
    resendConfirmation,
    navigate,
    toast,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>(initialMode);

  // Never show sign-in / sign-up forms to a user who is already logged in
  useEffect(() => {
    if (!user) return;
    if (mode === 'login' || mode === 'register') {
      if (user.role === 'admin') {
        navigate(nextRoute && nextRoute.startsWith('/admin') ? nextRoute : '/admin');
      } else {
        navigate(nextRoute && !nextRoute.startsWith('/admin') ? nextRoute : '/profile');
      }
    }
  }, [user, mode, nextRoute, navigate]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loc, setLoc] = useState<LocationValue>({ state: '', lga: '', city: '' });
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [showResendConfirmation, setShowResendConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetMessages = () => {
    setError('');
    setInfoMessage('');
    setShowResendConfirmation(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        toast(`Welcome back, ${loggedUser.fullName.split(' ')[0]}!`, 'success');
        if (loggedUser.role === 'admin') {
          navigate('/admin');
        } else {
          navigate(nextRoute && !nextRoute.startsWith('/admin') ? nextRoute : '/profile');
        }
        return;
      }

      if (mode === 'register') {
        if (!loc.state || !loc.lga || !loc.city) {
          setError('Please select your State, LGA, and City/Town so we can show tutors near you.');
          return;
        }
        const result = await register({
          fullName,
          email,
          password,
          phone,
          state: loc.state,
          lga: loc.lga,
          city: loc.city,
          location: `${loc.city}, ${loc.lga}, ${loc.state}`,
        });

        if (result.requiresEmailConfirmation) {
          setInfoMessage(
            `Account created! We sent a confirmation link to ${email.trim()}. Please open your inbox (or spam folder) and click the link to verify your account, then sign in.`
          );
          setPassword('');
          setMode('login');
          return;
        }

        if (result.user) {
          toast(`Account created! Welcome to Grobaax, ${result.user.fullName.split(' ')[0]}.`, 'success');
          navigate(nextRoute && !nextRoute.startsWith('/admin') ? nextRoute : '/profile');
        }
        return;
      }

      if (mode === 'forgot') {
        if (!email.trim()) {
          setError('Please enter your email address.');
          return;
        }
        await requestPasswordReset(email);
        setInfoMessage(
          `If an account exists for ${email.trim()}, we sent a password reset link to your inbox. Please check your email and spam folder.`
        );
        return;
      }

      if (mode === 'reset') {
        if (password.length < 6) {
          setError('Your new password must be at least 6 characters long.');
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match. Please re-enter them.');
          return;
        }
        await updatePassword(password);
        toast('Your password has been updated.', 'success');
        setPassword('');
        setConfirmPassword('');
        setInfoMessage('Password updated successfully! You can now continue using Grobaax.');
        navigate('/profile');
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to complete request.';
      if (/email not confirmed/i.test(msg)) {
        setShowResendConfirmation(true);
      }
      setError(friendlyAuthError(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      setError('Enter your email address first so we can resend the confirmation link.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await resendConfirmation(email);
      setShowResendConfirmation(false);
      setInfoMessage(`A new confirmation link has been sent to ${email.trim()}.`);
    } catch (err: any) {
      setError(friendlyAuthError(err?.message || 'Could not resend confirmation email.'));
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
              {mode === 'login' && 'Sign in to your account'}
              {mode === 'register' && 'Create your free account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Set a new password'}
            </h1>
            <p className="text-sm text-[#5A6B85] mt-1">
              {mode === 'login' &&
                'Access your learning records, exams, certificates, or tutor dashboard.'}
              {mode === 'register' &&
                'One free account lets you learn from tutors and apply to teach whenever you are ready.'}
              {mode === 'forgot' &&
                'Enter your account email and we will send you a secure link to reset your password.'}
              {mode === 'reset' && 'Choose a new password for your Grobaax account.'}
            </p>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F5F8] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  resetMessages();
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
                  resetMessages();
                }}
                className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#172B4D] shadow-sm' : 'text-[#5A6B85]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#F1F6FF] border border-[#BFDBFE] text-sm text-[#0B47A1] flex items-start gap-2.5">
              {mode === 'forgot' ? (
                <Mail className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{infoMessage}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
              <p>{error}</p>
              {showResendConfirmation && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResend}
                  className="mt-2 text-xs font-bold text-[#1769E8] hover:text-[#0B47A1] underline cursor-pointer disabled:opacity-60"
                >
                  Resend confirmation email
                </button>
              )}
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

            {mode !== 'reset' && (
              <div>
                <label className="block text-sm font-semibold text-[#172B4D] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-semibold text-[#172B4D]">
                    {mode === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        resetMessages();
                      }}
                      className="text-xs font-semibold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                />
              </div>
            )}

            {mode === 'register' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#172B4D] mb-1">
                    Phone Number (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 803 000 0000"
                    className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
                  />
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F5F8FF] border border-[#DCE6F5] space-y-2">
                  <p className="text-xs font-bold text-[#0B47A1]">
                    Your Location (for nearby tutor discovery)
                  </p>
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
                  : mode === 'register'
                    ? 'Create Free Account'
                    : mode === 'forgot'
                      ? 'Send Reset Link'
                      : 'Update Password'}
            </button>
          </form>

          {(mode === 'forgot' || mode === 'reset') && (
            <div className="mt-5 pt-4 border-t border-[#F1F5F9] text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  resetMessages();
                }}
                className="text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
              >
                ← Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
