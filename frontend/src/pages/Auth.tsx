import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { checkAuthBackend, loadGoogleOAuth, waitForAuthBackend } from '../utils/googleSignIn';
import type { GoogleOAuthClient } from '../utils/googleSignIn';

// The base API URL. In production, this should be an environment variable.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '155126022511-vc064lgujul63fvrrivim3c5rmh407ju.apps.googleusercontent.com';

export default function Auth() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'EMAIL' | 'OTP'>('EMAIL');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasEmailError, setHasEmailError] = useState(false);
  const [hasOtpError, setHasOtpError] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(60);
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

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    if (step === 'OTP' && resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, resendCooldown]);

  // Instantly focus the first OTP digit on step transition for frictionless input
  useEffect(() => {
    if (step === 'OTP') {
      lastAutoSubmittedOtpRef.current = '';
      const focusTimer = setTimeout(() => {
        document.getElementById('otp-0')?.focus();
      }, 50);
      return () => clearTimeout(focusTimer);
    }
  }, [step]);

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
      setEmail(paramEmail);
      sessionStorage.setItem('pending_auth_email', paramEmail);
      const paramName = params.get('name');
      if (paramName) {
        sessionStorage.setItem('pending_auth_name', paramName);
      }
      setStep('OTP');
      setResendCooldown(30);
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
      const res = await axios.post(`${API_URL}/auth/verify-otp`, { email: email.trim(), otp: cleanCode });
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
      setError(err.response?.data?.message || 'Invalid or expired OTP.');
      setHasOtpError(true);
    } finally {
      submittingOtpRef.current = false;
      setLoading(false);
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setHasEmailError(false);
    setError('');
    setLoading(true);

    try {
      await axios.post(`${API_URL}/auth/send-otp`, { email: cleanEmail });
      setOtp('');
      setStep('OTP');
      setResendCooldown(60);
    } catch (err: any) {
      if (err.response?.data?.code === 'OTP_COOLDOWN') {
        // A code was sent less than a minute ago and still works, so go on to enter it.
        setOtp('');
        setStep('OTP');
        setResendCooldown(Number(err.response.data.retryAfter) || 60);
        return;
      }
      setError(err.response?.data?.message || 'Failed to send verification code. Please try again.');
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
      await axios.post(`${API_URL}/auth/send-otp`, { email: targetEmail });
      lastAutoSubmittedOtpRef.current = '';
      setOtp('');
      setHasOtpError(false);
      setResendCooldown(60);
      setSuccessMessage('A new 6-digit code has been sent to your email.');
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setResendCooldown(Number(err.response?.data?.retryAfter) || 0);
      setError(err.response?.data?.message || 'Failed to resend OTP. Please try again.');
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
            setEmail(data.email);
            setOtp('');
            setHasEmailError(false);
            setHasOtpError(false);
            setResendCooldown(30);
            setStep('OTP');
            finish();
          } catch {
            finish('Google sign-in could not be completed. Please try again or continue with email.');
          }
        },
      }).requestCode();
    } catch {
      finish('Google sign-in could not start. Please try again or continue with email.');
    }
  };

  const triggerAutoVerify = (code: string) => {
    if (code.length !== 6) return;
    if (submittingOtpRef.current || loading) return;
    if (lastAutoSubmittedOtpRef.current === code) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    void submitVerification(code);
  };

  const extractOtpCode = (text: string): string => {
    const exactMatch = text.match(/\b(\d{6})\b/);
    if (exactMatch) return exactMatch[1];
    return text.replace(/\D/g, '').slice(0, 6);
  };

  const handleOtpChange = (index: number, value: string) => {
    const rawDigits = value.replace(/\D/g, '');
    if (!rawDigits && value !== '') return;

    if (rawDigits.length > 1) {
      // Full OTP pasted or entered via OS / keyboard one-time-code autofill
      const pasted = extractOtpCode(value);
      setOtp(pasted);
      if (hasOtpError) setHasOtpError(false);
      if (error) setError('');
      if (pasted.length === 6) {
        triggerAutoVerify(pasted);
        return;
      }
      const targetIndex = Math.min(Math.max(pasted.length - 1, 0), 5);
      setTimeout(() => {
        document.getElementById(`otp-${targetIndex}`)?.focus();
      }, 10);
      return;
    }

    // Single digit input
    const digit = rawDigits.slice(-1);
    const newOtp = Array.from({ length: 6 }, (_, i) => otp[i] || '');
    newOtp[index] = digit;
    const finalOtp = newOtp.join('').slice(0, 6);
    setOtp(finalOtp);
    if (finalOtp.length < 6) {
      lastAutoSubmittedOtpRef.current = '';
    }

    // Auto-verify once all 6 digits are filled
    if (digit && finalOtp.length === 6 && !newOtp.includes('')) {
      triggerAutoVerify(finalOtp);
      return;
    }

    // Auto-advance focus to next digit
    if (digit && index < 5) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = extractOtpCode(e.clipboardData.getData('text'));
    if (!pastedData) return;

    setOtp(pastedData);
    if (hasOtpError) setHasOtpError(false);
    if (error) setError('');

    if (pastedData.length === 6) {
      triggerAutoVerify(pastedData);
      return;
    }

    const targetIndex = Math.min(pastedData.length - 1, 5);
    setTimeout(() => {
      document.getElementById(`otp-${targetIndex}`)?.focus();
    }, 10);
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      const prevInput = document.getElementById(`otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] w-full flex flex-col justify-center items-center bg-[#1E1E1E] px-5 py-6 font-sans relative">
      {/* Top back button for OTP step — cleanly lifted up to top navigation region */}
      {step === 'OTP' && (
        <button
          onClick={() => {
            setStep('EMAIL');
            setError('');
          }}
          className="fixed sm:absolute left-4 sm:left-6 z-20 text-white hover:text-gray-300 p-2.5 rounded-full hover:bg-white/5 active:scale-95 transition-all cursor-pointer"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
          aria-label="Back"
        >
          <ArrowLeft size={24} />
        </button>
      )}

      <div className="w-full max-w-sm my-auto animate-in fade-in zoom-in-95 duration-300">
        <div className="px-2">
          
          {step === 'EMAIL' && (
            <div className="flex flex-col items-center justify-center text-center mb-5">
              <img 
                src="/logo-cropped.webp"
                alt="After Brakes logo" 
                width={96}
                height={96}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-24 w-24 object-contain mx-auto mb-2" 
              />
              <h1 className="text-2xl font-semibold text-white">
                Log in or sign up
              </h1>
            </div>
          )}

          {step === 'OTP' && (
            <div className="mb-6 flex flex-col items-center justify-center text-center">
              <h1 className="text-[30px] sm:text-[32px] leading-tight font-bold text-center text-white mb-3">
                Confirm it's you
              </h1>
              <p className="text-[16px] sm:text-[17px] text-gray-400 text-center leading-relaxed mb-2 max-w-xs mx-auto">
                We sent a code to <br />
                <span className="text-gray-300 font-medium">{email}</span>.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-6 p-3 bg-red-900/30 border border-red-700/60 rounded-xl text-xs text-red-200 text-center animate-in fade-in slide-in-from-top-1">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-6 p-3 bg-emerald-950/50 border border-emerald-500/60 rounded-xl text-xs text-emerald-200 text-center animate-in fade-in slide-in-from-top-1">
              {successMessage}
            </div>
          )}

          {step === 'EMAIL' ? (
            <form onSubmit={handleContinue} className="space-y-4">
              <div>
                <div className="relative">
                  <input
                    type="email"
                    id="email"
                    className={`block w-full px-4 py-3 bg-transparent text-white rounded-lg focus:ring-2 focus:ring-[#2B5CE0] focus:border-[#2B5CE0] outline-none transition-colors placeholder-gray-500 ${
                      hasEmailError
                        ? 'border border-red-500/80 ring-1 ring-red-500/30'
                        : 'border border-gray-600'
                    }`}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (hasEmailError) setHasEmailError(false);
                      if (error) setError('');
                    }}
                    disabled={loading || Boolean(googleProgress)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || Boolean(googleProgress)}
                className="w-full bg-[#2B5CE0] hover:bg-blue-600 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Continue'
                )}
              </button>
              
              <div className="mt-4 flex items-center justify-center space-x-4">

                <div className="h-px bg-gray-700 w-full" />
                <span className="text-sm text-gray-400 font-medium bg-[#1E1E1E] px-2">or</span>
                <div className="h-px bg-gray-700 w-full" />
              </div>

              <div className="mt-4 flex flex-col items-center justify-center gap-2">

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading || googleLoading || Boolean(googleProgress)}
                  aria-label="Continue with Google"
                  className="w-14 h-14 flex items-center justify-center border border-gray-600 rounded-xl hover:bg-gray-800 transition-colors relative shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Continue with Google"
                >
                  <svg className="w-6 h-6" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                </button>
                {googleProgress === 'choosing' && (
                  <p role="status" className="text-sm text-gray-300">Choose your Google account</p>
                )}
              </div>            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-8 mt-4">
              <div className="flex justify-center py-2">
                <div className="flex justify-center items-center gap-2 sm:gap-3 w-full max-w-sm">
                  {[0, 1, 2, 3, 4, 5].map((index) => (
                    <input
                      key={index}
                      id={`otp-${index}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp[index] || ''}
                      onChange={(e) => {
                        handleOtpChange(index, e.target.value);
                        if (hasOtpError) setHasOtpError(false);
                        if (error) setError('');
                      }}
                      onPaste={handleOtpPaste}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      onFocus={(e) => e.target.select()}
                      className={`w-11 h-14 sm:w-12 sm:h-16 text-center text-2xl font-bold bg-[#141414] text-white rounded-xl border transition-all focus:outline-none caret-transparent ${
                        otp[index]
                          ? 'border-white bg-[#141414]'
                          : hasOtpError
                          ? 'border-red-500/80'
                          : 'border-gray-700 hover:border-gray-500 focus:border-white'
                      }`}
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full bg-[#2B5CE0] hover:bg-blue-600 text-white font-medium py-4 px-4 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center text-lg"
              >
                {loading ? (
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  'Verify Code'
                )}
              </button>

              <div className="text-center pt-2">
                {resendLoading ? (
                  <div className="flex items-center justify-center space-x-2 text-sm text-gray-300">
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    <span>Sending new code...</span>
                  </div>
                ) : resendCooldown > 0 ? (
                  <p className="text-sm text-gray-500 font-medium">
                    Resend code in <span className="text-gray-300">{resendCooldown}s</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    className="text-sm text-white font-bold hover:underline cursor-pointer"
                  >
                    Resend Code
                  </button>
                )}
              </div>
            </form>
          )}

        </div>
      </div>

      {step === 'EMAIL' && (
        <p className="login-terms shrink-0 pt-6 text-xs text-gray-400 text-center leading-relaxed">
          By continuing, you agree to our
          <br />
          <Link to="/legal?tab=terms" className="font-semibold text-gray-200 hover:text-white transition-colors">Terms</Link>
          {' '}and{' '}
          <Link to="/legal" className="font-semibold text-gray-200 hover:text-white transition-colors">Privacy Policy</Link>
        </p>
      )}
    </div>
  );
}
