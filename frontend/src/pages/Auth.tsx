import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import LoginRoad from '../components/auth/LoginRoad';
import Slide from '../components/auth/Slide';
import logo from '../assets/logo-small.webp?inline'; // the real logo, cut to exactly this size so it stays sharp
import { checkAuthBackend, loadGoogleOAuth, waitForAuthBackend } from '../utils/googleSignIn';
import type { GoogleOAuthClient } from '../utils/googleSignIn';

// The base API URL. In production, this should be an environment variable.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '155126022511-vc064lgujul63fvrrivim3c5rmh407ju.apps.googleusercontent.com';

const CODE_LASTS_MS = 10 * 60 * 1000; // as long as the server keeps a code
const SENT_KEY = 'ab_login_code_sent';
const NO_ANSWER = 'Could not connect. Check your internet and try again.';

/** The email a code was just sent to, so the code step is still there after a trip to the mail app, even if the phone closed ours. */
function readSentCode(): { email: string; resendAt: number } | null {
  try {
    const sent = JSON.parse(localStorage.getItem(SENT_KEY) || 'null');
    return sent && typeof sent.email === 'string' && Date.now() - sent.at < CODE_LASTS_MS && sent.at <= Date.now() ? sent : null;
  } catch {
    return null;
  }
}

function forgetSentCode() {
  try { localStorage.removeItem(SENT_KEY); } catch {}
}

export default function Auth() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'EMAIL' | 'OTP'>('EMAIL');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasEmailError, setHasEmailError] = useState(false);
  const [hasOtpError, setHasOtpError] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const resendCooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const [resendLoading, setResendLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const google = useRef<GoogleOAuthClient | null>(null);
  const googleAttempt = useRef<AbortController | null>(null);
  const submittingOtpRef = useRef(false);
  const lastAutoSubmittedOtpRef = useRef('');
  const [googleLoading, setGoogleLoading] = useState(true);
  const [googleProgress, setGoogleProgress] = useState<'' | 'choosing' | 'connecting'>('');

  useEffect(() => {
    let active = true;
    loadGoogleOAuth().then((client) => {
      if (active) google.current = client;
    }).catch(() => {
      // Email login remains available if Google is blocked or unavailable.
    }).finally(() => {
      if (active) setGoogleLoading(false);
    });
    return () => {
      active = false;
      googleAttempt.current?.abort();
      googleAttempt.current = null;
    };
  }, []);

  // Counted against the clock: a phone stops timers while the person is in the mail app.
  useEffect(() => {
    if (step !== 'OTP') return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [step, resendAt]);

  // Straight from the email box to the code box, while the email box is still there: that way the phone keeps its keyboard open.
  useLayoutEffect(() => {
    if (step !== 'OTP') return;
    lastAutoSubmittedOtpRef.current = '';
    document.getElementById('otp')?.focus({ preventScroll: true });
  }, [step]);

  const showCodeStep = (address: string, waitSeconds: number) => {
    const next = Date.now() + waitSeconds * 1000;
    setEmail(address);
    setOtp('');
    setError('');
    setHasEmailError(false);
    setHasOtpError(false);
    setSuccessMessage('');
    setNow(Date.now());
    setResendAt(next);
    setStep('OTP');
    try { localStorage.setItem(SENT_KEY, JSON.stringify({ email: address, resendAt: next, at: Date.now() })); } catch {}
  };

  const backToEmail = () => {
    forgetSentCode();
    setStep('EMAIL');
    setOtp('');
    setError('');
    setSuccessMessage('');
    setHasOtpError(false);
  };

  useEffect(() => {
    if (step !== 'OTP') return;
    if (email.trim().toLowerCase() === 'afterbrakes@gmail.com') {
      void import('./admin/AdminPortal').catch(() => {});
    }
  }, [step, email]);

  useEffect(() => {
    const existingToken = localStorage.getItem('token');
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const urlError = params.get('error');
    const googleOtp = params.get('google_otp');
    const paramEmail = params.get('email');

    // If user is already authenticated and not in an OAuth callback, go straight to explore
    if (existingToken && !token && !urlError && !googleOtp) {
      navigate('/explore', { replace: true });
      return;
    }

    // Clean URL immediately regardless of outcome
    if (token || urlError || googleOtp) {
      window.history.replaceState(window.history.state, document.title, window.location.pathname);
    }

    if (googleOtp === 'true' && paramEmail) {
      sessionStorage.setItem('pending_auth_email', paramEmail);
      const paramName = params.get('name');
      if (paramName) {
        sessionStorage.setItem('pending_auth_name', paramName);
      }
      showCodeStep(paramEmail, 30);
      return;
    }

    const sent = !token && !urlError ? readSentCode() : null;
    if (sent) {
      setEmail(sent.email);
      setResendAt(sent.resendAt);
      setStep('OTP');
      return;
    }

    const storedPendingEmail = sessionStorage.getItem('pending_auth_email');
    if (storedPendingEmail && !paramEmail) {
      setEmail(storedPendingEmail);
    }

    if (token) {
      // Store the token
      localStorage.setItem('token', token);

      // Decode email and name from JWT payload if possible
      let oauthUserEmail = '';
      try {
        if (token.includes('.')) {
          const payload = JSON.parse(atob(token.split('.')[1]));
          const paramName = params.get('name');
          const resolvedName = payload?.name || paramName || sessionStorage.getItem('pending_auth_name');
          if (payload?.email) {
            oauthUserEmail = payload.email.trim().toLowerCase();
            localStorage.setItem('auth_email', payload.email);
            localStorage.setItem('user', JSON.stringify({ id: payload.id, email: payload.email, name: resolvedName }));
            try {
              const profileRaw = localStorage.getItem('ab_user_profile');
              const existingProfile = profileRaw ? JSON.parse(profileRaw) : {};
              localStorage.setItem(
                'ab_user_profile',
                JSON.stringify({ ...existingProfile, name: resolvedName || existingProfile.name, email: payload.email })
              );
            } catch {}
          }
        }
      } catch {}

      if (oauthUserEmail === 'afterbrakes@gmail.com') {
        navigate('/admin', { replace: true });
        return;
      }

      // Resolve dealer status before redirect so new browser session knows role immediately
      axios.get(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 2500
      }).then((res) => {
        if (res.data?.email?.trim().toLowerCase() === 'afterbrakes@gmail.com') {
          navigate('/admin', { replace: true });
          return;
        }
        if (res.data?.isDealer && res.data?.applicationStatus === 'APPROVED') {
          const uStr = localStorage.getItem('user');
          const u = uStr ? JSON.parse(uStr) : {};
          localStorage.setItem('user', JSON.stringify({ ...u, role: 'DEALER', isDealer: true, applicationStatus: 'APPROVED' }));
          if (res.data.dealer) {
            localStorage.setItem('ab_dealer_profile', JSON.stringify(res.data.dealer));
            if (res.data.dealer.shopPhoto) {
              localStorage.setItem('ab_dealer_shop_photo', res.data.dealer.shopPhoto);
            }
            if (res.data.dealer.id) {
              localStorage.setItem('ab_active_branch_id', res.data.dealer.id);
            }
          }
        } else if (res.data?.isPendingReview || res.data?.applicationStatus === 'PENDING_REVIEW') {
          const uStr = localStorage.getItem('user');
          const u = uStr ? JSON.parse(uStr) : {};
          localStorage.setItem('user', JSON.stringify({ ...u, role: 'CUSTOMER', isDealer: false, isPendingReview: true, applicationStatus: 'PENDING_REVIEW' }));
          if (res.data.dealer) {
            localStorage.setItem('ab_dealer_profile', JSON.stringify(res.data.dealer));
            if (res.data.dealer.shopPhoto) {
              localStorage.setItem('ab_dealer_shop_photo', res.data.dealer.shopPhoto);
            }
            if (res.data.dealer.id) {
              localStorage.setItem('ab_active_branch_id', res.data.dealer.id);
            }
          }
        } else {
          localStorage.removeItem('ab_dealer_profile');
          localStorage.removeItem('ab_dealer_identity');
          localStorage.removeItem('ab_dealer_shop_photo');
          localStorage.removeItem('ab_active_branch_id');
          localStorage.removeItem('ab_dealer_branches');
          localStorage.removeItem('ab_has_completed_onboarding');
          localStorage.removeItem('ab_dealer_vehicles');
          localStorage.removeItem('ab_dealer_bookings');
          localStorage.removeItem('ab_dealer_payout');
          const uStr = localStorage.getItem('user');
          const u = uStr ? JSON.parse(uStr) : {};
          localStorage.setItem('user', JSON.stringify({ ...u, role: 'CUSTOMER', isDealer: false, isPendingReview: false, applicationStatus: null }));
        }
        const isOnboarded = Boolean(
          (res.data?.isDealer && res.data?.applicationStatus === 'APPROVED') ||
          res.data?.isPendingReview ||
          res.data?.applicationStatus === 'PENDING_REVIEW'
        );
        const postAuthRedirect = sessionStorage.getItem('ab_post_auth_redirect');
        if (postAuthRedirect && !isOnboarded) {
          sessionStorage.removeItem('ab_post_auth_redirect');
          navigate(postAuthRedirect, { replace: true });
          return;
        }
        navigate(isOnboarded ? '/dealer/dashboard?tab=listings' : '/explore', { replace: true });
      }).catch(() => {
        navigate('/explore', { replace: true });
      });
      return;
    }

    if (urlError) {
      let errorMsg = 'Google Login Failed. Please try again.';
      if (urlError === 'UserNotFound') errorMsg = 'Could not find your account. Please try again.';
      if (urlError === 'TokenGenerationFailed') errorMsg = 'Authentication error. Please try again.';
      if (urlError === 'AccountTerminated') errorMsg = 'This account has been terminated by After Brakes Admin.';
      setError(errorMsg);
    }
  }, []);

  
  const submitVerification = async (codeToVerify: string) => {
    const cleanCode = codeToVerify.replace(/\D/g, '').slice(0, 6);
    if (!cleanCode || cleanCode.length < 6) {
      setHasOtpError(true);
      setError('Please enter all 6 digits of your code.');
      return;
    }
    if (submittingOtpRef.current) return;
    submittingOtpRef.current = true;
    lastAutoSubmittedOtpRef.current = cleanCode;
    setHasOtpError(false);
    setError('');
    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/verify-otp`, { email: email.trim(), otp: cleanCode }, { timeout: 25_000 });
      forgetSentCode();
      const token = res.data.token;
      const verifiedEmail = res.data.user?.email || email.trim();
      const verifiedName = res.data.user?.name || sessionStorage.getItem('pending_auth_name');
      const isDealer = Boolean(res.data.isDealer && (res.data.applicationStatus === 'APPROVED' || res.data.dealer?.applicationStatus === 'APPROVED'));
      const isPendingReview = Boolean(res.data.isPendingReview || res.data.applicationStatus === 'PENDING_REVIEW' || res.data.dealer?.applicationStatus === 'PENDING_REVIEW');
      const dealerData = res.data.dealer;

      if (!isDealer && !isPendingReview) {
        // Clear prior dealer state for customer accounts
        localStorage.removeItem('ab_dealer_profile');
        localStorage.removeItem('ab_dealer_identity');
        localStorage.removeItem('ab_dealer_shop_photo');
        localStorage.removeItem('ab_active_branch_id');
        localStorage.removeItem('ab_dealer_branches');
        localStorage.removeItem('ab_has_completed_onboarding');
        localStorage.removeItem('ab_dealer_vehicles');
        localStorage.removeItem('ab_dealer_bookings');
        localStorage.removeItem('ab_dealer_payout');
      } else if (dealerData) {
        // Persist dealer profile
        localStorage.setItem('ab_dealer_profile', JSON.stringify(dealerData));
        if (dealerData.shopPhoto) {
          localStorage.setItem('ab_dealer_shop_photo', dealerData.shopPhoto);
        }
        if (dealerData.id) {
          localStorage.setItem('ab_active_branch_id', dealerData.id);
        }
      }

      localStorage.setItem('token', token);
      localStorage.setItem('auth_email', verifiedEmail);
      localStorage.setItem(
        'user',
        JSON.stringify({
          id: res.data.user?.id,
          email: verifiedEmail,
          name: verifiedName,
          role: isDealer ? 'DEALER' : 'CUSTOMER',
          isDealer,
          isPendingReview,
          applicationStatus: isDealer ? 'APPROVED' : (isPendingReview ? 'PENDING_REVIEW' : null)
        })
      );
      try {
        const profileRaw = localStorage.getItem('ab_user_profile');
        const existingProfile = profileRaw ? JSON.parse(profileRaw) : {};
        localStorage.setItem('ab_user_profile', JSON.stringify({ ...existingProfile, name: verifiedName || existingProfile.name, email: verifiedEmail }));
      } catch {}
      if (verifiedEmail.toLowerCase() === 'afterbrakes@gmail.com') {
        navigate('/admin', { replace: true });
        return;
      }
      const postAuthRedirect = sessionStorage.getItem('ab_post_auth_redirect');
      if (postAuthRedirect) {
        sessionStorage.removeItem('ab_post_auth_redirect');
        navigate(postAuthRedirect, { replace: true });
        return;
      }
      navigate(isDealer || isPendingReview ? '/dealer/dashboard?tab=listings' : '/explore', { replace: true });
    } catch (err: any) {
      // Without an answer nothing is known about the code, so it isn't marked as wrong.
      setError(err.response ? err.response.data?.message || 'Invalid or expired OTP.' : NO_ANSWER);
      setHasOtpError(Boolean(err.response) && err.response.status < 500);
    } finally {
      submittingOtpRef.current = false;
      setLoading(false);
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setHasEmailError(true);
      setError('Please enter all of the required fields.');
      return;
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanEmail)) {
      setHasEmailError(true);
      setError('Please enter a valid email address.');
      return;
    }

    // Using email instead: stop waiting for a Google window that was left open.
    googleAttempt.current?.abort();
    googleAttempt.current = null;
    setGoogleProgress('');
    setHasEmailError(false);
    setError('');
    setLoading(true);

    try {
      await axios.post(`${API_URL}/auth/send-otp`, { email: cleanEmail }, { timeout: 40_000 });
      showCodeStep(cleanEmail, 60);
    } catch (err: any) {
      if (err.response?.data?.code === 'OTP_COOLDOWN') {
        // A code was sent less than a minute ago and still works, so go on to enter it.
        showCodeStep(cleanEmail, Number(err.response.data.retryAfter) || 60);
        return;
      }
      setError(err.response ? err.response.data?.message || 'Failed to send verification code. Please try again.' : NO_ANSWER);
    } finally {
      submittingOtpRef.current = false;
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    submitVerification(otp);
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resendLoading) return;
    const targetEmail = (email || sessionStorage.getItem('pending_auth_email') || '').trim();
    if (!targetEmail) {
      setError('Email address not found. Please go back and enter your email.');
      return;
    }

    setError('');
    setSuccessMessage('');
    setResendLoading(true);

    try {
      await axios.post(`${API_URL}/auth/send-otp`, { email: targetEmail }, { timeout: 40_000 });
      lastAutoSubmittedOtpRef.current = '';
      showCodeStep(targetEmail, 60);
      setSuccessMessage('A new 6-digit code has been sent to your email.');
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setResendAt(Date.now() + (Number(err.response?.data?.retryAfter) || 0) * 1000);
      setError(err.response ? err.response.data?.message || 'Failed to resend OTP. Please try again.' : NO_ANSWER);
    } finally {
      setResendLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    if (googleAttempt.current || loading) return;
    if (!google.current) {
      setError('Google sign-in could not load. Refresh the page or continue with email.');
      return;
    }

    const attempt = new AbortController();
    googleAttempt.current = attempt;
    setError('');
    setGoogleProgress('choosing');
    const backendReady = checkAuthBackend(API_URL, attempt.signal);

    const finish = (message = '') => {
      if (googleAttempt.current !== attempt) return;
      googleAttempt.current = null;
      attempt.abort();
      setGoogleProgress('');
      if (message) setError(message);
    };

    try {
      google.current.initCodeClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        ux_mode: 'popup',
        select_account: true,
        error_callback: ({ type }) => {
          if (type === 'popup_closed') finish();
          else if (type === 'popup_failed_to_open') finish('Allow popups to continue with Google, or use email.');
          else finish('Google sign-in failed. Please try again.');
        },
        callback: async ({ code }) => {
          if (attempt.signal.aborted) return;
          if (!code) {
            finish('Google sign-in was not completed. Please try again.');
            return;
          }

          setGoogleProgress('connecting');
          try {
            const ready = await backendReady || await waitForAuthBackend(API_URL, attempt.signal);
            if (!ready) {
              finish('After Brakes is taking longer than expected to connect. Please try again.');
              return;
            }
            const { data } = await axios.post<{ email: string; name?: string }>(
              `${API_URL}/auth/google/exchange`,
              { code },
              {
                headers: { 'X-Requested-With': 'XmlHttpRequest' },
                signal: attempt.signal,
                timeout: 20_000,
              },
            );
            if (attempt.signal.aborted) return;
            if (!data.email) {
              finish('Google sign-in could not be completed. Please try again.');
              return;
            }
            sessionStorage.setItem('pending_auth_email', data.email);
            if (data.name) sessionStorage.setItem('pending_auth_name', data.name);
            else sessionStorage.removeItem('pending_auth_name');
            finish();
            showCodeStep(data.email, 30);
          } catch {
            finish('Google sign-in could not be completed. Please try again or continue with email.');
          }
        },
      }).requestCode();
    } catch {
      finish('Google sign-in could not start. Please try again or continue with email.');
    }
  };

  const handleOtpChange = (value: string) => {
    // A whole message can be pasted, or filled in by the phone: take the 6-digit code out of it.
    const code = (value.match(/(?:^|\D)(\d{6})(?!\d)/)?.[1] ?? value.replace(/\D/g, '')).slice(0, 6);
    if (submittingOtpRef.current) return;
    setOtp(code);
    setHasOtpError(false);
    if (error) setError('');
    if (code.length < 6) lastAutoSubmittedOtpRef.current = '';
    else if (code !== lastAutoSubmittedOtpRef.current) void submitVerification(code);
  };

  // Pressing a button must not close the keyboard.
  const keepKeyboard = (e: React.MouseEvent) => e.preventDefault();

  // What the top of the card is showing, if anything.
  const note = error || successMessage || (step === 'OTP' ? `sent-${email}` : googleProgress === 'choosing' ? 'google' : 'welcome');
  const spinner = <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />;

  return (
    <div className="ab-login-page w-full flex flex-col justify-end items-center bg-[#111218] px-4 font-sans relative">
      <LoginRoad step={step} />

      {step === 'OTP' && (
        <button
          type="button"
          onClick={backToEmail}
          className="absolute left-3 z-20 text-white hover:text-gray-300 p-2.5 rounded-full hover:bg-white/5 active:scale-95 transition-all cursor-pointer"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
          aria-label="Back"
        >
          <ArrowLeft size={24} />
        </button>
      )}

      <div
        className="relative z-10 w-full max-w-md pt-20"
        style={{ paddingBottom: 'max(2.75rem, calc(env(safe-area-inset-bottom, 0px) + 1.75rem))' }}
      >
        {/* The words are painted on the road, so screen readers get them here. */}
        <h1 className="sr-only">{step === 'EMAIL' ? 'Log in or sign up' : 'Enter code'}</h1>

        {/* One card and one box for both steps: the email box widens into the code box. */}
        <form
          onSubmit={step === 'EMAIL' ? handleContinue : handleVerify}
          className="bg-[#2A2A2A] rounded-2xl p-4 border border-[#343438]"
        >
          <Slide id={note}>
            <div className="pb-3.5 text-[15px] leading-snug">
              {error ? (
                <p role="alert" className="min-h-[46px] flex items-center font-medium text-red-300">{error}</p>
              ) : successMessage ? (
                <p role="status" className="font-medium text-emerald-300">{successMessage}</p>
              ) : step === 'OTP' ? (
                <p className="text-gray-300">
                  We sent a code to<br />
                  <span className="text-white font-semibold break-all">{email}</span>
                </p>
              ) : note === 'google' ? (
                <p role="status" className="min-h-[46px] flex items-center font-medium text-gray-200">Choose your Google account</p>
              ) : (
                <p className="h-[46px] flex [@media(max-height:430px)]:hidden items-center gap-2 text-lg font-bold tracking-[-0.02em] text-white">
                  Welcome to
                  <span role="img" aria-label="After Brakes" className="flex items-center gap-1.5">
                    <img src={logo} alt="" width={44} height={44} decoding="sync" />
                    <span aria-hidden="true" className="ab-brand font-tillana">
                      <span>After</span>
                      <span>Brakes</span>
                    </span>
                  </span>
                </p>
              )}
            </div>
          </Slide>

          <div className="flex">
            <div
              // The whole box takes a tap, right up to its edges. A tap on the input itself is left to the phone: iPhones often don't
              // open the keyboard for a focus made by code right after the app is opened.
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button, input')) return;
                document.getElementById(step === 'EMAIL' ? 'email' : 'otp')?.focus();
              }}
              className={`relative z-10 flex-1 min-w-0 h-14 pr-1.5 flex items-center cursor-text bg-[#1A1A1A] border rounded-2xl transition-colors ${
                hasEmailError || hasOtpError ? 'ab-code-error border-red-400' : 'border-gray-700 focus-within:border-[#2B5CE0] focus-within:ring-1 focus-within:ring-[#2B5CE0]'
              }`}>
              <input
                type="email"
                id="email"
                placeholder="Email address"
                aria-label="Email address"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                // On the code step it stays in place, unseen, until the code box has taken over the keyboard.
                className={step === 'EMAIL'
                  ? 'flex-1 min-w-0 h-full pl-4 bg-transparent rounded-l-2xl text-white text-[16px] font-medium outline-none placeholder-gray-400'
                  : 'absolute inset-0 w-full h-full opacity-0 pointer-events-none'}
                aria-hidden={step === 'OTP'}
                tabIndex={step === 'OTP' ? -1 : undefined}
                value={email}
                onChange={(e) => {
                  // Not switched off while sending: that would close the keyboard.
                  if (loading || step === 'OTP') return;
                  setEmail(e.target.value);
                  if (hasEmailError) setHasEmailError(false);
                  if (error) setError('');
                }}
                disabled={googleProgress === 'connecting'}
              />
              {step === 'OTP' && (
                <div className="relative flex-1 min-w-0 h-full pl-2">
                  <div aria-hidden="true" className="h-full flex">
                    {[0, 1, 2, 3, 4, 5].map((index) => (
                      <div
                        key={index}
                        className={`ab-digit relative flex-1 min-w-0 h-full grid place-items-center pb-1.5 text-2xl font-bold text-white ${index === Math.min(otp.length, 5) ? 'ab-digit-next' : ''}`}
                        style={{ animationDelay: `${60 + index * 40}ms` }}
                      >
                        {otp[index] || ''}
                      </div>
                    ))}
                  </div>
                  {/* One real field over the six places, so typing, deleting, pasting and the phone's own code fill-in all just work. */}
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    aria-label="6-digit code"
                    value={otp}
                    onChange={(e) => handleOtpChange(e.target.value)}
                    onSelect={(e) => {
                      const field = e.currentTarget;
                      if (field.selectionStart === field.selectionEnd && field.selectionEnd !== field.value.length) field.setSelectionRange(field.value.length, field.value.length);
                    }}
                    className="ab-code-field absolute inset-0 w-full h-full bg-transparent text-transparent caret-transparent outline-none rounded-l-2xl"
                  />
                </div>
              )}
              <button
                type="submit"
                onMouseDown={keepKeyboard}
                disabled={loading || googleProgress === 'connecting' || (step === 'OTP' && otp.length !== 6)}
                aria-label={step === 'EMAIL' ? 'Continue' : 'Verify code'}
                className="ml-1.5 w-11 h-11 shrink-0 rounded-xl bg-[#2B5CE0] hover:bg-[#234ec0] text-white grid place-items-center active:scale-95 transition duration-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? spinner : <ArrowRight size={22} strokeWidth={2.4} />}
              </button>
            </div>

            <div className={`ab-google shrink-0 ${step === 'OTP' ? 'ab-google-away' : ''}`} inert={step === 'OTP'}>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading || googleLoading || Boolean(googleProgress)}
                aria-label="Continue with Google"
                title="Continue with Google"
                className="w-14 h-14 shrink-0 rounded-2xl bg-[#1A1A1A] border border-gray-700 hover:border-gray-500 grid place-items-center transition active:scale-95 disabled:cursor-not-allowed [&:disabled>svg]:opacity-40"
              >
                {googleProgress === 'connecting' ? spinner : (
                <svg className="w-6 h-6" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                )}
              </button>
            </div>
          </div>

          <Slide id={step === 'OTP' ? 'resend' : ''}>
            <div className="h-9 pt-3 flex items-center text-sm">
              {resendLoading ? (
                <div className="flex items-center space-x-2 text-gray-300">
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Sending new code...</span>
                </div>
              ) : resendCooldown > 0 ? (
                <p className="text-gray-400 font-medium">
                  Resend code in <span className="text-gray-200">{resendCooldown}s</span>
                </p>
              ) : (
                <button
                  type="button"
                  onMouseDown={keepKeyboard}
                  onClick={handleResendOtp}
                  className="py-2 -my-2 pr-4 text-white font-bold hover:underline cursor-pointer"
                >
                  Resend Code
                </button>
              )}
              {/* The arrow at the top is out of sight while the keyboard is open. */}
              <button type="button" onClick={backToEmail} className="ml-auto py-2 -my-2 pl-4 text-gray-400 font-medium hover:text-white cursor-pointer">Change email</button>
            </div>
          </Slide>
        </form>
      </div>
    </div>
  );
}
