import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { getDealerProfile } from '../../services/dealerService';
import SwitchPillButton from '../../components/common/SwitchPillButton';
import { AFTER_BRAKES_LOGO_DATA_URI } from '../../constants/logoBase64';

export default function Profile() {
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const [isDealer, setIsDealer] = useState<boolean>(() => {
    try {
      const userStr = localStorage.getItem('user');
      const currentUserId = userStr ? JSON.parse(userStr)?.id : null;
      const currentUserEmail = localStorage.getItem('auth_email');
      const cachedDealer = localStorage.getItem('ab_dealer_profile');
      if (cachedDealer) {
        const parsed = JSON.parse(cachedDealer);
        const matchesUser = (currentUserId && parsed.userId === currentUserId) ||
                            (currentUserEmail && parsed.email === currentUserEmail);
        if (matchesUser) {
          return (
            parsed.applicationStatus === 'APPROVED' ||
            parsed.applicationStatus === 'PENDING_REVIEW' ||
            parsed.applicationStatus === 'SUBMITTED' ||
            Boolean(parsed.businessName)
          );
        }
      }
    } catch {}
    return false;
  });

  const [hasCheckedDealer, setHasCheckedDealer] = useState<boolean>(true);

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

    // Always fetch latest authenticated user details from backend in background
    const token = localStorage.getItem('token');
    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    if (token) {
      axios.get(`${apiBase}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 3000
      }).then((res) => {
        if (res.data?.name) {
          setUserName(res.data.name);
          try {
            const raw = localStorage.getItem('ab_user_profile');
            const prev = raw ? JSON.parse(raw) : {};
            localStorage.setItem('ab_user_profile', JSON.stringify({ ...prev, name: res.data.name, email: res.data.email || prev.email }));
            const userRaw = localStorage.getItem('user');
            const prevUser = userRaw ? JSON.parse(userRaw) : {};
            localStorage.setItem('user', JSON.stringify({ ...prevUser, name: res.data.name, email: res.data.email || prevUser.email }));
          } catch {}
        }
      }).catch((e) => {
        console.warn('Profile fetch notice:', e?.message || e);
      });
    }

    getDealerProfile().then((res) => {
      setHasCheckedDealer(true);
      if (res.isDealer && res.dealer) {
        setIsDealer(true);
      } else {
        setIsDealer(false);
      }
    }).catch(() => {
      setHasCheckedDealer(true);
      setIsDealer(false);
    });
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('auth_email');
    localStorage.removeItem('user');
    localStorage.removeItem('ab_user_profile');
    localStorage.removeItem('ab_dealer_profile');
    localStorage.removeItem('ab_dealer_shop_photo');
    localStorage.removeItem('ab_active_branch_id');
    localStorage.removeItem('ab_dealer_branches');
    sessionStorage.clear();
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
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = '/auth';
  };

  return (
    <div 
      className="px-5 pt-6 min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative pb-20 animate-in fade-in duration-150 font-sans"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
    >
      {/* Page heading */}
      <div className="w-full mb-5">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Profile</h1>
      </div>

      {/* Name card — clean typographic focus, instant zero-latency render */}
      <div className="w-full bg-[#111111] rounded-[2rem] py-8 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg mb-5">
        <h2 className="text-2xl font-bold text-white tracking-tight">{userName || 'Your Profile'}</h2>
        <span className="text-xs text-gray-500 mt-1.5">Verified Member</span>
      </div>

      {/* Unified action list — single card, column rows with dividers */}
      <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md mb-5">

        {/* Partner with After Brakes — only if confirmed non-dealer */}
        {!isDealer && hasCheckedDealer && (
          <>
            <button
              onClick={() => navigate('/dealer/onboard')}
              className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
            >
              <span className="text-sm font-semibold text-white flex items-center gap-1.5 flex-wrap">
                Partner with
                <img
                  src={AFTER_BRAKES_LOGO_DATA_URI}
                  alt="After Brakes"
                  loading="eager"
                  className="h-6 w-auto object-contain inline-block align-middle"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/logo-icon.png';
                  }}
                />
                <span className="font-['Tillana',cursive] text-blue-500 font-bold text-base tracking-tight align-middle">
                  After Brakes
                </span>
                ?
              </span>
              <span className="text-xs text-gray-500">→</span>
            </button>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Legal & Policies */}
        <button
          onClick={() => navigate('/legal')}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <div>
            <span className="text-sm font-semibold text-white block">Legal &amp; Policies</span>
            <span className="text-[11px] text-gray-500">Terms, Privacy, Cancellation &amp; Pricing</span>
          </div>
          <span className="text-xs text-gray-500">→</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Contact Us */}
        <button
          onClick={() => navigate('/legal?tab=contact')}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <div>
            <span className="text-sm font-semibold text-white block">Contact Us</span>
            <span className="text-[11px] text-gray-500">+91 7305260551 • afterbrakes@gmail.com</span>
          </div>
          <span className="text-xs text-gray-500">→</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Log out */}
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <span className="text-sm font-semibold text-red-400">Log out</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Delete account */}
        <button
          onClick={() => setShowDeleteModal(true)}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-red-500/10 active:bg-red-500/15 transition-colors text-left"
        >
          <span className="text-sm font-semibold text-red-500">Delete account</span>
        </button>
      </div>

      {/* Mandatory Merchant Entity & Compliance Information */}
      <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-5 mb-5 space-y-2.5 text-left">
        <span className="text-xs font-bold text-white uppercase tracking-wider block">Merchant Entity Details</span>
        <div className="space-y-1.5 text-xs text-gray-400">
          <p><span className="font-semibold text-white">Legal Entity:</span> THENNARASU VISHAAL</p>
          <p><span className="font-semibold text-white">Trade Name:</span> After Brakes</p>
          <p><span className="font-semibold text-white">Helpline / Phone:</span> +91 7305260551 (Mon–Sun 9:00 AM – 9:00 PM IST)</p>
          <p><span className="font-semibold text-white">Official Email:</span> afterbrakes@gmail.com</p>
          <p><span className="font-semibold text-white">Registered Address:</span> 512, A block SIS SAFAA, Guduvanchery, 603202</p>
          <p><span className="font-semibold text-white">Rental Policy:</span> Strict No-Cancellation for rental bookings; 100% Refundable Security Deposit upon return inspection</p>
        </div>
      </div>

      {/* Floating Switch to Dealer Button */}
      {isDealer && (
        <SwitchPillButton
          label="Switch to dealer"
          onClick={() => navigate('/dealer/dashboard?tab=profile')}
        />
      )}

      {/* Delete Account Confirmation Modal — no Lucide icons */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full space-y-3.5 text-center shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-white">Delete account?</h3>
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
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-md shadow-red-900/30"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
