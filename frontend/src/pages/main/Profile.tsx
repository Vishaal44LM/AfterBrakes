import NotificationsRow from '../../components/common/NotificationsRow';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import axios from 'axios';
import { getDealerProfile } from '../../services/dealerService';
import { getExploreMode, getPoolingProfile, notifyPoolingUpdated } from '../../services/poolingService';
import SwitchPillButton from '../../components/common/SwitchPillButton';
import AfterBrakesWordmark from '../../components/common/AfterBrakesWordmark';
import PhoneInput from '../../components/common/PhoneInput';
import { normalizeIndianPhoneNumber } from '../../utils/countryPhoneUtils';
import { clearSessionStoragePreservingConsent } from '../../components/common/CookieBanner';
import PullToRefresh from '../../components/common/PullToRefresh';
import logoCroppedInline from '../../../public/logo-cropped.webp?inline';

export default function Profile() {
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPartnerOptions, setShowPartnerOptions] = useState(false);
  const [partnerSlideProgress, setPartnerSlideProgress] = useState(0);
  const [isDraggingPartner, setIsDraggingPartner] = useState(false);
  const partnerTrackRef = useRef<HTMLDivElement>(null);
  const partnerDragRef = useRef<{ pointerId: number; startX: number; progress: number } | null>(null);
  const partnerModalOpenedAtRef = useRef<number>(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [userPhone, setUserPhone] = useState<string>(() => {
    try {
      const savedProfile = JSON.parse(localStorage.getItem('ab_user_profile') || '{}');
      if (savedProfile.phone) return String(savedProfile.phone);
      const poolingProf = JSON.parse(localStorage.getItem('ab_pooling_profile') || '{}');
      if (poolingProf.phone) return String(poolingProf.phone);
      const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
      if (savedUser.phone) return String(savedUser.phone);
    } catch {}
    return '';
  });
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [accountError, setAccountError] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const openPartnerModal = () => {
    partnerModalOpenedAtRef.current = Date.now();
    setShowPartnerOptions(true);
  };

  const setAccountDeleteOpen = useOutletContext<(open: boolean) => void>();

  useLayoutEffect(() => {
    if (!showDeleteModal) return;
    setAccountDeleteOpen(true);
    return () => setAccountDeleteOpen(false);
  }, [showDeleteModal, setAccountDeleteOpen]);

  const [userName, setUserName] = useState<string>(() => {
    try {
      const savedProfile = localStorage.getItem('ab_user_profile');
      if (savedProfile) {
        const profile = JSON.parse(savedProfile);
        if (profile.name && profile.name.trim()) return profile.name.trim();
      }
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        const u = JSON.parse(savedUser);
        if (u.name && u.name.trim()) return u.name.trim();
      }
      const dealerProfile = localStorage.getItem('ab_dealer_profile');
      if (dealerProfile) {
        const dp = JSON.parse(dealerProfile);
        if (dp.ownerName && dp.ownerName.trim()) return dp.ownerName.trim();
      }
      const dealerIdentity = localStorage.getItem('ab_dealer_identity');
      if (dealerIdentity) {
        const id = JSON.parse(dealerIdentity);
        if (id.legalName && id.legalName.trim()) return id.legalName.trim();
      }
      const rawBookings = localStorage.getItem('ab_bookings');
      if (rawBookings) {
        const list = JSON.parse(rawBookings);
        if (Array.isArray(list) && list.length > 0) {
          const firstWithName = list.find((b: any) => b.customerName || b.renterName);
          if (firstWithName) return firstWithName.customerName || firstWithName.renterName;
        }
      }
      const authEmail = localStorage.getItem('auth_email');
      if (authEmail && authEmail.includes('@')) {
        const prefix = authEmail.split('@')[0].replace(/[0-9_.-]/g, ' ').trim();
        if (prefix) {
          return prefix.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }
      }
    } catch {}
    return 'Your Profile';
  });

  const checkIsDealerLocally = (): boolean => {
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        if ((u?.role === 'DEALER' || u?.isDealer) && u?.applicationStatus === 'APPROVED') return true;
      }

      const cachedDealer = localStorage.getItem('ab_dealer_profile');
      if (cachedDealer) {
        const parsed = JSON.parse(cachedDealer);
        if (parsed.applicationStatus === 'APPROVED') {
          return true;
        }
      }
      const rawBranches = localStorage.getItem('ab_dealer_branches');
      if (rawBranches) {
        const branches = JSON.parse(rawBranches);
        if (Array.isArray(branches) && branches.length > 0 && branches.some((b: any) => b.applicationStatus === 'APPROVED')) {
          return true;
        }
      }
    } catch {}
    return false;
  };

  const checkIsPendingLocally = (): boolean => {
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        if (u?.isPendingReview || u?.dealerStatus === 'PENDING_REVIEW' || u?.applicationStatus === 'PENDING_REVIEW') return true;
      }
      const cachedDealer = localStorage.getItem('ab_dealer_profile');
      if (cachedDealer) {
        const parsed = JSON.parse(cachedDealer);
        if (parsed.applicationStatus === 'PENDING_REVIEW') return true;
      }
    } catch {}
    return false;
  };

  const checkIsAdminLocally = (): boolean => {
    try {
      const userStr = localStorage.getItem('user');
      const email = (userStr ? JSON.parse(userStr)?.email : '') || localStorage.getItem('auth_email') || '';
      return email.trim().toLowerCase() === 'afterbrakes@gmail.com';
    } catch {
      return false;
    }
  };

  const [isDealer, setIsDealer] = useState<boolean>(() => checkIsDealerLocally());
  const [isPendingReview, setIsPendingReview] = useState<boolean>(() => checkIsPendingLocally());
  const [isAdmin, setIsAdmin] = useState<boolean>(() => checkIsAdminLocally());

  useEffect(() => {
    if (!isAdmin) return;
    const warm = setTimeout(() => {
      void import('../admin/AdminPortal').catch(() => {});
    }, 50);
    return () => clearTimeout(warm);
  }, [isAdmin]);
  const [hasPoolingProfile, setHasPoolingProfile] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('ab_pooling_profile');
      return Boolean(raw && JSON.parse(raw)?.verified);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if ((isDealer || isPendingReview || hasPoolingProfile) && showPartnerOptions) {
      setShowPartnerOptions(false);
    }
  }, [isDealer, isPendingReview, hasPoolingProfile, showPartnerOptions]);

  const syncProfile = async (force = false) => {
    const token = localStorage.getItem('token');
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    const lastAuthAt = Number(sessionStorage.getItem('ab_auth_me_at') || '0');
    const recentlySynced = !force && Number.isFinite(lastAuthAt) && Date.now() - lastAuthAt < 30_000;

    const tasks: Promise<unknown>[] = [];

    if (token && !recentlySynced) {
      tasks.push(
        axios.get(`${apiBase}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 4000
        }).then((res) => {
          try { sessionStorage.setItem('ab_auth_me_at', String(Date.now())); } catch {}
          if (res.data?.name || res.data?.phone) {
            if (res.data?.name) setUserName(res.data.name);
            if (res.data?.phone) setUserPhone(res.data.phone);
            try {
              const raw = localStorage.getItem('ab_user_profile');
              const prev = raw ? JSON.parse(raw) : {};
              localStorage.setItem('ab_user_profile', JSON.stringify({
                ...prev,
                ...(res.data.name ? { name: res.data.name } : {}),
                ...(res.data.phone ? { phone: res.data.phone } : {}),
                email: res.data.email || prev.email,
              }));
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({
                ...prevUser,
                ...(res.data.name ? { name: res.data.name } : {}),
                ...(res.data.phone ? { phone: res.data.phone } : {}),
                email: res.data.email || prevUser.email,
              }));
            } catch {}
          }
          if (res.data?.email?.trim().toLowerCase() === 'afterbrakes@gmail.com') {
            setIsAdmin(true);
          }
          if (typeof res.data?.hasPoolingProfile === 'boolean') {
            setHasPoolingProfile(res.data.hasPoolingProfile);
          }
          if (res.data?.isDealer && res.data?.applicationStatus === 'APPROVED') {
            setIsDealer(true);
            setIsPendingReview(false);
            if (res.data.dealer) {
              try {
                localStorage.setItem('ab_dealer_profile', JSON.stringify(res.data.dealer));
                if (res.data.dealer.shopPhoto) {
                  localStorage.setItem('ab_dealer_shop_photo', res.data.dealer.shopPhoto);
                }
                if (res.data.dealer.id) {
                  localStorage.setItem('ab_active_branch_id', res.data.dealer.id);
                }
              } catch {}
            }
            try {
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({ ...prevUser, role: 'DEALER', isDealer: true, applicationStatus: 'APPROVED' }));
            } catch {}
          } else if (res.data?.isPendingReview || res.data?.applicationStatus === 'PENDING_REVIEW') {
            setIsDealer(false);
            setIsPendingReview(true);
            try {
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({ ...prevUser, role: 'CUSTOMER', isDealer: false, isPendingReview: true, applicationStatus: 'PENDING_REVIEW' }));
            } catch {}
          } else {
            setIsDealer(false);
            setIsPendingReview(false);
            localStorage.removeItem('ab_dealer_profile');
            localStorage.removeItem('ab_dealer_identity');
            localStorage.removeItem('ab_dealer_shop_photo');
            localStorage.removeItem('ab_dealer_vehicles');
            localStorage.removeItem('ab_dealer_bookings');
            localStorage.removeItem('ab_dealer_payout');
            localStorage.removeItem('ab_active_branch_id');
            localStorage.removeItem('ab_dealer_branches');
            localStorage.removeItem('ab_has_completed_onboarding');
            try {
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({ ...prevUser, role: 'CUSTOMER', isDealer: false, isPendingReview: false, applicationStatus: null }));
            } catch {}
          }
        }).catch((e) => {
          console.warn('Profile fetch notice:', e?.message || e);
        })
      );
    }

    if (token) {
      tasks.push(
        getPoolingProfile().then(({ hasProfile }) => setHasPoolingProfile(hasProfile)).catch(() => {})
      );
    }

    if (!token) {
      tasks.push(
        getDealerProfile().then((res) => {
          if (res.isDealer && res.dealer && res.dealer.applicationStatus === 'APPROVED') {
            setIsDealer(true);
            setIsPendingReview(false);
            try {
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({ ...prevUser, role: 'DEALER', isDealer: true, applicationStatus: 'APPROVED' }));
            } catch {}
          } else if (res.isPendingReview) {
            setIsDealer(false);
            setIsPendingReview(true);
          } else if (!res.isDealer && !res.isPendingReview) {
            setIsDealer(false);
            setIsPendingReview(false);
            localStorage.removeItem('ab_dealer_profile');
            localStorage.removeItem('ab_dealer_identity');
            localStorage.removeItem('ab_dealer_shop_photo');
            localStorage.removeItem('ab_active_branch_id');
            localStorage.removeItem('ab_dealer_branches');
            localStorage.removeItem('ab_has_completed_onboarding');
            try {
              const userRaw = localStorage.getItem('user');
              const prevUser = userRaw ? JSON.parse(userRaw) : {};
              localStorage.setItem('user', JSON.stringify({ ...prevUser, role: 'CUSTOMER', isDealer: false, isPendingReview: false, applicationStatus: null }));
            } catch {}
          }
        }).catch(() => {
          if (!checkIsDealerLocally()) {
            setIsDealer(false);
          }
        })
      );
    }

    await Promise.allSettled(tasks);
  };

  useEffect(() => {
    const handleAuthSync = () => {
      setIsDealer(checkIsDealerLocally());
      setIsPendingReview(checkIsPendingLocally());
      setIsAdmin(checkIsAdminLocally());
      try {
        const u = localStorage.getItem('user');
        if (u) {
          const parsed = JSON.parse(u);
          if (parsed.name) setUserName(parsed.name);
        }
      } catch {}
    };

    window.addEventListener('ab_auth_sync', handleAuthSync);
    return () => {
      window.removeEventListener('ab_auth_sync', handleAuthSync);
    };
  }, []);

  useEffect(() => {
    const savedProfile = localStorage.getItem('ab_user_profile');
    if (savedProfile) {
      try {
        const profile = JSON.parse(savedProfile);
        if (profile.name) setUserName(profile.name);
      } catch (e) {
        console.error(e);
      }
    }
    void syncProfile(false);
  }, []);

  const handleLogout = () => {
    clearSessionStoragePreservingConsent();
    window.location.href = '/auth';
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      await axios.delete(`${apiBase}/auth/me`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
    } catch (e) {
      console.warn('API error during account deletion:', e);
    }
    clearSessionStoragePreservingConsent();
    setIsDealer(false);
    setIsPendingReview(false);
    window.location.href = '/auth';
  };

  const handleSaveAccountDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    const normalizedPhone = normalizeIndianPhoneNumber(draftPhone);
    if (!cleanName) {
      setAccountError('Enter your name.');
      return;
    }
    if (!normalizedPhone) {
      setAccountError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setAccountError('');
    setSavingAccount(true);
    try {
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      if (token) {
        await axios.put(
          `${apiBase}/auth/me`,
          { name: cleanName, phone: normalizedPhone },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }
      setUserName(cleanName);
      setUserPhone(normalizedPhone);
      try {
        const raw = localStorage.getItem('ab_user_profile');
        const prev = raw ? JSON.parse(raw) : {};
        localStorage.setItem('ab_user_profile', JSON.stringify({ ...prev, name: cleanName, phone: normalizedPhone }));
        const userRaw = localStorage.getItem('user');
        const prevUser = userRaw ? JSON.parse(userRaw) : {};
        localStorage.setItem('user', JSON.stringify({ ...prevUser, name: cleanName, phone: normalizedPhone }));
        const poolRaw = localStorage.getItem('ab_pooling_profile');
        if (poolRaw) {
          const prevPool = JSON.parse(poolRaw);
          localStorage.setItem('ab_pooling_profile', JSON.stringify({ ...prevPool, name: cleanName, phone: normalizedPhone }));
        }
      } catch {}
      notifyPoolingUpdated('account_phone_updated', { phone: normalizedPhone });
      setShowAccountModal(false);
    } catch {
      setAccountError('Could not save account details. Please try again.');
    } finally {
      setSavingAccount(false);
    }
  };

  return (
    <PullToRefresh onRefresh={() => syncProfile(true)} disabled={showDeleteModal || showPartnerOptions || showAccountModal}>
    <div 
      className="px-5 pt-6 min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative animate-in fade-in duration-150 font-sans"
      style={{ 
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12rem)'
      }}
    >
      {/* Page heading */}
      <div className="w-full mb-5">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Profile</h1>
      </div>

      {/* Name card — clean typographic focus, instant zero-latency render */}
      <div className="w-full bg-[#111111] rounded-[2rem] py-8 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg mb-5">
        <h2 className="text-2xl font-bold text-white tracking-tight">{userName || 'Your Profile'}</h2>
        <span className="text-xs text-gray-500 mt-1.5">After Brakes Member</span>
      </div>

      {/* Unified action list — single card, column rows with dividers */}
      <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md mb-5">

        {/* Host with After Brakes — hidden once the account opts into either rentals or pooling */}
        {!isDealer && !isPendingReview && !hasPoolingProfile && (
          <>
            <div
              ref={partnerTrackRef}
              role="slider"
              tabIndex={0}
              aria-label="Slide right to Host with After Brakes"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(partnerSlideProgress * 100)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  openPartnerModal();
                }
              }}
              onPointerDown={(e) => {
                try {
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                } catch {}
                setIsDraggingPartner(true);
                partnerDragRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  progress: 0,
                };
                setPartnerSlideProgress(0);
              }}
              onPointerMove={(e) => {
                const drag = partnerDragRef.current;
                const track = partnerTrackRef.current;
                if (!drag || drag.pointerId !== e.pointerId || !track) return;
                const maxTravel = Math.max(120, track.clientWidth - 56);
                const ratio = Math.max(0, Math.min(1, (e.clientX - drag.startX) / maxTravel));
                drag.progress = ratio;
                setPartnerSlideProgress(ratio);
              }}
              onPointerUp={(e) => {
                const drag = partnerDragRef.current;
                try {
                  (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
                } catch {}
                if (!drag || drag.pointerId !== e.pointerId) return;
                const reached = drag.progress >= 0.45;
                partnerDragRef.current = null;
                setIsDraggingPartner(false);
                setPartnerSlideProgress(0);
                if (reached) {
                  openPartnerModal();
                }
              }}
              onPointerCancel={() => {
                partnerDragRef.current = null;
                setIsDraggingPartner(false);
                setPartnerSlideProgress(0);
              }}
              className="w-full h-14 px-1.5 bg-[#2b5ce0] hover:bg-[#2550c0] relative flex items-center select-none touch-none overflow-hidden cursor-grab active:cursor-grabbing transition-colors focus:outline-none"
            >
              {/* Draggable White Thumb with Blue Arrow */}
              <div
                aria-hidden="true"
                className={`w-11 h-11 rounded-xl bg-white text-[#2b5ce0] flex items-center justify-center shadow-md shrink-0 pointer-events-none z-10 ${
                  isDraggingPartner ? 'transition-none' : 'transition-transform duration-200 ease-out'
                }`}
                style={{
                  transform: `translate3d(${Math.round(
                    partnerSlideProgress * Math.max(120, (partnerTrackRef.current?.clientWidth || 320) - 56)
                  )}px, 0, 0)`,
                }}
              >
                <span className="text-base font-extrabold leading-none">→</span>
              </div>

              {/* Fading Text & Logo */}
              <div
                className={`flex-1 flex items-center justify-center pr-11 pointer-events-none ${
                  isDraggingPartner ? 'transition-none' : 'transition-opacity duration-200'
                }`}
                style={{ opacity: Math.max(0, 1 - partnerSlideProgress * 1.45) }}
              >
                <span className="text-sm font-semibold text-white flex items-center gap-2">
                  Host with
                  <img
                    src={logoCroppedInline}
                    decoding="sync"
                    alt="After Brakes"
                    className="h-7 w-auto object-contain inline-block"
                  />
                </span>
              </div>
            </div>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Direct entry to Dealer Dashboard for onboarded dealers waiting on review */}
        {!isDealer && isPendingReview && (
          <>
            <button
              onClick={(e) => {
                (e.currentTarget as HTMLButtonElement).blur();
                navigate('/dealer/dashboard?tab=listings');
              }}
              className="w-full flex items-center justify-between px-5 py-4 bg-[#2b5ce0] hover:bg-[#2550c0] transition-colors text-left"
            >
              <div>
                <span className="text-sm font-semibold text-white block">Dealer Dashboard</span>
                <span className="text-[11px] text-white/80">Manage your listings &amp; fleet onboarding</span>
              </div>
              <span className="text-xs text-white">→</span>
            </button>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Direct entry to Pooling Dashboard when student is verified */}
        {hasPoolingProfile && (
          <>
            <button
              onClick={(e) => {
                (e.currentTarget as HTMLButtonElement).blur();
                navigate('/pooling/dashboard?tab=listings');
              }}
              className="w-full flex items-center justify-between px-5 py-4 bg-[#141414] hover:bg-[#1c1c1f] transition-colors text-left"
            >
              <div>
                <span className="text-sm font-semibold text-white block">
                  Offer Pool
                </span>
                <span className="text-[11px] text-gray-400">Post &amp; manage your pooled rides</span>
              </div>
              <span className="text-xs text-white">→</span>
            </button>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Admin Portal entry — strictly for afterbrakes@gmail.com */}
        {isAdmin && (
          <>
            <button
              onClick={(e) => {
                (e.currentTarget as HTMLButtonElement).blur();
                navigate('/admin');
              }}
              className="w-full flex items-center justify-between px-5 py-4 bg-[#141414] hover:bg-[#1c1c1f] transition-colors text-left"
            >
              <div>
                <span className="text-sm font-semibold text-white flex items-center gap-2">
                  Admin Portal
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#2b5ce0]/20 text-[#608afa] border border-[#2b5ce0]/40">
                    Host Admin
                  </span>
                </span>
                <span className="text-[11px] text-gray-400">Manage dealers, customers &amp; invoices</span>
              </div>
              <span className="text-xs text-white">→</span>
            </button>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Account Details */}
        <button
          type="button"
          onClick={() => {
            setDraftName(userName === 'Your Profile' ? '' : userName);
            setDraftPhone(userPhone);
            setAccountError('');
            setShowAccountModal(true);
          }}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors duration-75 text-left touch-manipulation cursor-pointer"
        >
          <span className="text-sm font-semibold text-white">Account Details</span>
          <span className="text-xs text-gray-500">→</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        <NotificationsRow />

        {/* Legal */}
        <button
          type="button"
          onClick={() => navigate(getExploreMode() === 'pooling' ? '/pooling/legal' : '/legal')}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors duration-75 text-left touch-manipulation cursor-pointer"
        >
          <div>
            <span className="text-sm font-semibold text-white block">Legal</span>
            <span className="text-[11px] text-gray-500">Terms &amp; Privacy Policy</span>
          </div>
          <span className="text-xs text-gray-500">→</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Contact Us */}
        <a
          href="mailto:contact@afterbrakes.in"
          onClick={(e) => {
            (e.currentTarget as HTMLAnchorElement).blur();
          }}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <span className="text-sm font-semibold text-white">Contact Us</span>
          <span className="text-xs text-gray-500">→</span>
        </a>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Log out */}
        <button
          onClick={(e) => {
            (e.currentTarget as HTMLButtonElement).blur();
            handleLogout();
          }}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <span className="text-sm font-semibold text-red-400">Log out</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Delete account */}
        <button
          onClick={(e) => {
            (e.currentTarget as HTMLButtonElement).blur();
            setShowDeleteModal(true);
          }}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-red-500/10 active:bg-red-500/15 transition-colors text-left"
        >
          <span className="text-sm font-semibold text-red-500">Delete account</span>
        </button>
      </div>

      {/* Clearance spacer to prevent floating switch button from obscuring buttons */}
      <div className="w-full h-32 shrink-0 pointer-events-none" aria-hidden="true" />

      {/* Floating Switch to Dealer Button */}
      {isDealer && !showDeleteModal && (
        <SwitchPillButton
          label="Dealer"
          onClick={() => navigate('/dealer/dashboard?tab=listings')}
        />
      )}

      {/* Partner With Options Modal: Rentals vs Pooling */}
      {showPartnerOptions && !isDealer && !isPendingReview && !hasPoolingProfile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 touch-manipulation"
          onClick={(e) => {
            if (e.target === e.currentTarget && Date.now() - partnerModalOpenedAtRef.current > 350) {
              setShowPartnerOptions(false);
            }
          }}
        >
          <div
            className="bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl p-5 max-w-md w-full space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white tracking-tight">
                Host with <AfterBrakesWordmark className="ml-1" />
              </h3>
              <button
                type="button"
                onClick={() => setShowPartnerOptions(false)}
                className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 hover:text-white touch-manipulation active:scale-95 transition-transform"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              {!hasPoolingProfile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/pooling/onboard');
                  }}
                  className="w-full p-4 rounded-2xl bg-[#111111] hover:bg-[#17171B] border border-gray-800 hover:border-[#2B5CE0] transition-transform active:scale-[0.985] flex items-center justify-between text-left touch-manipulation cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-white">Pooling</span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#2B5CE0] text-white shadow-sm">
                        Students Only
                      </span>
                    </div>
                    <span className="text-xs text-gray-400 mt-0.5 block">
                      Share cars, bikes &amp; scooties with fellow university/college students
                    </span>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-[#2B5CE0] text-white flex items-center justify-center text-sm font-bold shrink-0">
                    →
                  </span>
                </button>
              )}

              {!isDealer && !isPendingReview && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/dealer/onboard');
                  }}
                  className="w-full p-4 rounded-2xl bg-[#111111] hover:bg-[#17171B] border border-gray-800 hover:border-[#2B5CE0] transition-transform active:scale-[0.985] flex items-center justify-between text-left touch-manipulation cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-white">Rentals</span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#2B5CE0] text-white shadow-sm">
                        Commercial Only
                      </span>
                    </div>
                    <span className="text-xs text-gray-400 mt-0.5 block">
                      Only commercial vehicle rental operators can list their vehicles
                    </span>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-[#2B5CE0] text-white flex items-center justify-center text-sm font-bold shrink-0">
                    →
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Account Details Modal (Name & Phone) */}
      {showAccountModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-account-details-title"
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80"
          onClick={() => setShowAccountModal(false)}
        >
          <form
            onSubmit={handleSaveAccountDetails}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181C] border border-gray-800 rounded-t-3xl sm:rounded-2xl p-5 max-w-md w-full space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
          >
            <div className="flex items-center justify-between">
              <h3 id="customer-account-details-title" className="text-base font-bold text-white">Account Details</h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-400 block mb-1">Full Name</label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#111111] border border-gray-800 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-400 block mb-1">Phone Number</label>
                <PhoneInput
                  value={draftPhone}
                  onChange={setDraftPhone}
                />
              </div>
            </div>
            {accountError && <p className="text-xs text-red-400">{accountError}</p>}
            <button
              type="submit"
              disabled={savingAccount}
              className="w-full py-2.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-sm font-bold text-white transition-colors disabled:opacity-50"
            >
              {savingAccount ? 'Saving...' : 'Save Details'}
            </button>
          </form>
        </div>
      )}

      {/* Delete Account Confirmation Modal — no Lucide icons */}
      {showDeleteModal && (
        <div role="dialog" aria-modal="true" aria-labelledby="customer-delete-title" className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 animate-in fade-in duration-200">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full space-y-3.5 text-center shadow-2xl">
            <div>
              <h3 id="customer-delete-title" className="text-base font-bold text-white">Delete account?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to permanently delete your account? All your personal information, bookings, and saved items will be erased. This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteAccount}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-sm"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </PullToRefresh>
  );
}
