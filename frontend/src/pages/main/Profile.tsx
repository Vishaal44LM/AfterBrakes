import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { getDealerProfile } from '../../services/dealerService';
import SwitchPillButton from '../../components/common/SwitchPillButton';

export default function Profile() {
  const navigate = useNavigate();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [userName, setUserName] = useState<string>(() => {
    try {
      const savedProfile = localStorage.getItem('ab_user_profile');
      if (savedProfile) {
        const profile = JSON.parse(savedProfile);
        return profile.name || '';
      }
    } catch {}
    return '';
  });

  const [isDealer, setIsDealer] = useState<boolean>(() => {
    try {
      const cachedDealer = localStorage.getItem('ab_dealer_profile');
      if (cachedDealer) {
        const parsed = JSON.parse(cachedDealer);
        return (
          parsed.applicationStatus === 'APPROVED' ||
          parsed.applicationStatus === 'PENDING_REVIEW' ||
          parsed.applicationStatus === 'SUBMITTED' ||
          Boolean(parsed.businessName)
        );
      }
    } catch {}
    return false;
  });

  const [hasCheckedDealer, setHasCheckedDealer] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('ab_dealer_profile'));
  });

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

    const cachedDealer = localStorage.getItem('ab_dealer_profile');
    if (cachedDealer) {
      try {
        const parsed = JSON.parse(cachedDealer);
        if (
          parsed.applicationStatus === 'APPROVED' ||
          parsed.applicationStatus === 'PENDING_REVIEW' ||
          parsed.applicationStatus === 'SUBMITTED' ||
          Boolean(parsed.businessName)
        ) {
          setIsDealer(true);
        } else if (parsed.applicationStatus === 'DRAFT') {
          setIsDealer(false);
        }
      } catch {
        localStorage.removeItem('ab_dealer_profile');
      }
    }

    getDealerProfile().then((res) => {
      setHasCheckedDealer(true);
      if (res.isDealer && res.dealer) setIsDealer(true);
    }).catch(() => {
      setHasCheckedDealer(true);
    });
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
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
    <div className="px-5 pt-8 min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative pb-32 animate-in fade-in duration-150">
      {/* Page heading */}
      <div className="w-full mb-6">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Profile</h1>
      </div>

          {/* Name card — no avatar, clean typographic focus */}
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
              <span className="text-sm font-semibold text-white flex items-center gap-2">
                Partner with
                <img
                  src="/logo-icon.png"
                  alt="After Brakes"
                  className="h-8 w-auto object-contain inline-block"
                />
                ?
              </span>
              <span className="text-xs text-gray-500">→</span>
            </button>
            <div className="h-px bg-gray-800 mx-5" />
          </>
        )}

        {/* Legal */}
        <button
          onClick={() => navigate('/legal')}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
        >
          <div>
            <span className="text-sm font-semibold text-white block">Legal</span>
            <span className="text-[11px] text-gray-500">Privacy Policy &amp; Terms</span>
          </div>
          <span className="text-xs text-gray-500">→</span>
        </button>

        <div className="h-px bg-gray-800 mx-5" />

        {/* Contact Us */}
        <a
          href="mailto:afterbrakes@gmail.com"
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors"
        >
          <span className="text-sm font-semibold text-white">Contact Us</span>
          <span className="text-xs text-gray-500">→</span>
        </a>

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
          <div className="bg-[#18181C] border border-gray-800 rounded-3xl p-6 max-w-sm w-full space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/30 text-red-500 mx-auto flex items-center justify-center text-xl font-bold">
              !
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Delete account?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to permanently delete your account? All your personal information, bookings, and saved items will be erased. This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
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
