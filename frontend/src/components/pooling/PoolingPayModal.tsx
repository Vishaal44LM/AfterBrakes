import { useEffect, useRef, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { ChevronDown, Navigation } from 'lucide-react';
import type { PoolingBooking } from '../../services/poolingService';
import type { Booking } from '../../services/customerBookings';
import { formatCompactPlace } from '../../utils/maps';
import googlePayLogo from '../../assets/upi/googlepay.svg?inline';
import phonePeLogo from '../../assets/upi/phonepe.svg?inline';
import paytmLogo from '../../assets/upi/paytm.svg?inline';
import bhimLogo from '../../assets/upi/bhim.svg?inline';
import upiLogo from '../../assets/upi/upi.svg?inline';

interface PoolingPayModalProps {
  booking?: PoolingBooking | null;
  rentalBooking?: Booking | null;
  onClose: () => void;
}

interface UpiAppOption {
  id: string;
  name: string;
  href: string;
  playStoreUrl: string;
  appStoreUrl: string;
  logo: ReactNode;
}

function getMobilePlatform(): 'android' | 'ios' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  return 'other';
}

function launchUpiAppWithStoreFallback(app: UpiAppOption) {
  const platform = getMobilePlatform();
  const storeUrl =
    platform === 'android'
      ? app.playStoreUrl
      : platform === 'ios'
      ? app.appStoreUrl
      : '';

  // Android intent:// URLs carry S.browser_fallback_url natively so Chrome redirects
  // straight to the Play Store with zero error dialog if the UPI app isn't installed.
  if (platform === 'android' && app.href.startsWith('intent://')) {
    window.location.href = app.href;
    return;
  }

  let leftPage = false;
  let timerId = 0;

  const cancelFallback = () => {
    leftPage = true;
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', cancelFallback);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      cancelFallback();
    }
  };

  if (storeUrl) {
    // Do NOT listen to `blur`: iOS Safari's native alert fires `blur` when an app is missing,
    // which would cancel the App Store redirect timer prematurely.
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', cancelFallback);
    timerId = window.setTimeout(() => {
      const stillHere = !leftPage && document.visibilityState === 'visible';
      cancelFallback();
      if (stillHere) {
        window.location.href = storeUrl;
      }
    }, 1800);
  }

  window.location.href = app.href;
}

function GooglePayLogo() {
  return (
    <span className="w-10 h-6 rounded-md bg-white px-1 py-0.5 flex items-center justify-center shrink-0" aria-hidden="true">
      <img src={googlePayLogo} alt="" className="w-full h-full object-contain" />
    </span>
  );
}

function PhonePeLogo() {
  return (
    <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0" aria-hidden="true">
      <img src={phonePeLogo} alt="" className="w-6 h-6 object-contain" />
    </span>
  );
}

function PaytmLogo() {
  return (
    <span className="w-10 h-6 rounded-md bg-white px-1 py-0.5 flex items-center justify-center shrink-0" aria-hidden="true">
      <img src={paytmLogo} alt="" className="w-full h-full object-contain" />
    </span>
  );
}

function BhimLogo() {
  return (
    <span className="w-10 h-6 rounded-md bg-white px-1 py-0.5 flex items-center justify-center shrink-0" aria-hidden="true">
      <img src={bhimLogo} alt="" className="w-full h-full object-contain" />
    </span>
  );
}

function OtherUpiLogo() {
  return (
    <span className="w-10 h-6 rounded-md bg-white px-1 py-0.5 flex items-center justify-center shrink-0" aria-hidden="true">
      <img src={upiLogo} alt="" className="w-full h-full object-contain" />
    </span>
  );
}

export default function PoolingPayModal({ booking, rentalBooking, onClose }: PoolingPayModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const optionsSectionRef = useRef<HTMLDivElement>(null);

  const isRental = !booking && Boolean(rentalBooking);
  const payeeName = booking
    ? booking.hostName
    : rentalBooking?.dealerName || rentalBooking?.car?.dealerName || 'After Brakes Partner';
  const upiId = (
    booking?.hostUpiId ||
    rentalBooking?.dealerUpiId ||
    rentalBooking?.car?.dealerUpiId ||
    ''
  ).trim();
  const rawAmount = booking ? booking.totalAmount : (rentalBooking?.estimatedTotal ?? 0);
  const fixedAmountNum = Math.max(1, Math.round(rawAmount || 0));
  const fixedAmount = fixedAmountNum.toFixed(2);
  const reference = booking
    ? booking.bookingReference
    : (rentalBooking?.bookingReference || rentalBooking?.id || 'AB-RENTAL');

  const fromLabel = booking
    ? formatCompactPlace(booking.pickupLocation || booking.from) || booking.from
    : '';
  const toLabel = booking
    ? formatCompactPlace(booking.dropLocation || booking.to) || booking.to
    : '';
  const rentalSubtitle = rentalBooking
    ? `${rentalBooking.car?.manufacturer || ''} ${rentalBooking.car?.model || ''} • ${rentalBooking.durationDays} ${rentalBooking.durationDays === 1 ? 'Day' : 'Days'}`.trim()
    : '';

  const fareDetailText = booking
    ? `${booking.seatsBooked} ${booking.seatsBooked === 1 ? 'seat' : 'seats'} × ₹${booking.pricePerSeat}`
    : rentalBooking
    ? `${rentalBooking.durationDays} ${rentalBooking.durationDays === 1 ? 'day' : 'days'}`
    : 'Total rental';

  // Encode spaces as %20 (never '+' via URLSearchParams) and set description strictly to "After Brakes"
  const upiParams = (booking || rentalBooking) && upiId
    ? [
        `pa=${encodeURIComponent(upiId)}`,
        `pn=${encodeURIComponent(payeeName || 'After Brakes')}`,
        `am=${encodeURIComponent(fixedAmount)}`,
        'cu=INR',
        `tn=${encodeURIComponent('After Brakes')}`,
        `tr=${encodeURIComponent(reference)}`,
      ].join('&')
    : '';

  const genericUpiUri = upiParams ? `upi://pay?${upiParams}` : '';

  useEffect(() => {
    if (!genericUpiUri) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(genericUpiUri, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [genericUpiUri]);

  useEffect(() => {
    setCopied(false);
    setOptionsOpen(false);
  }, [booking?.id, rentalBooking?.id]);

  useEffect(() => {
    if (!optionsOpen) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollToBottomFast = () => {
      const target = container.scrollHeight - container.clientHeight;
      if (target > container.scrollTop) {
        container.scrollTo({ top: target, behavior: 'smooth' });
      }
    };
    const raf = window.requestAnimationFrame(scrollToBottomFast);
    const t1 = window.setTimeout(scrollToBottomFast, 110);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
    };
  }, [optionsOpen]);

  if (!booking && !rentalBooking) return null;

  const platform = getMobilePlatform();
  const makeAndroidIntent = (scheme: string, hostPath: string, pkg: string, playStoreUrl: string) =>
    `intent://${hostPath}?${upiParams}#Intent;scheme=${scheme};package=${pkg};S.browser_fallback_url=${encodeURIComponent(playStoreUrl)};end`;

  const gpayPlay = 'https://play.google.com/store/apps/details?id=com.google.android.apps.nbu.paisa.user';
  const phonepePlay = 'https://play.google.com/store/apps/details?id=com.phonepe.app';
  const paytmPlay = 'https://play.google.com/store/apps/details?id=net.one97.paytm';
  const bhimPlay = 'https://play.google.com/store/apps/details?id=in.org.npci.upiapp';

  const upiApps: UpiAppOption[] = upiParams
    ? [
        {
          id: 'gpay',
          name: 'Google Pay',
          href:
            platform === 'android'
              ? makeAndroidIntent('tez', 'upi/pay', 'com.google.android.apps.nbu.paisa.user', gpayPlay)
              : `tez://upi/pay?${upiParams}`,
          playStoreUrl: gpayPlay,
          appStoreUrl: 'https://apps.apple.com/in/app/google-pay-save-pay-manage/id1193357041',
          logo: <GooglePayLogo />,
        },
        {
          id: 'phonepe',
          name: 'PhonePe',
          href:
            platform === 'android'
              ? makeAndroidIntent('phonepe', 'pay', 'com.phonepe.app', phonepePlay)
              : `phonepe://pay?${upiParams}`,
          playStoreUrl: phonepePlay,
          appStoreUrl: 'https://apps.apple.com/in/app/phonepe-secure-payments-app/id1170055821',
          logo: <PhonePeLogo />,
        },
        {
          id: 'paytm',
          name: 'Paytm',
          href:
            platform === 'android'
              ? makeAndroidIntent('paytmmp', 'pay', 'net.one97.paytm', paytmPlay)
              : `paytmmp://pay?${upiParams}`,
          playStoreUrl: paytmPlay,
          appStoreUrl: 'https://apps.apple.com/in/app/paytm-secure-upi-payments/id473941634',
          logo: <PaytmLogo />,
        },
        {
          id: 'bhim',
          name: 'BHIM UPI',
          href:
            platform === 'android'
              ? makeAndroidIntent('upi', 'pay', 'in.org.npci.upiapp', bhimPlay)
              : `bhim://pay?${upiParams}`,
          playStoreUrl: bhimPlay,
          appStoreUrl: 'https://apps.apple.com/in/app/bhim-making-india-cashless/id1200315258',
          logo: <BhimLogo />,
        },
        {
          id: 'upi',
          name: 'Other UPI',
          href: genericUpiUri,
          playStoreUrl: bhimPlay,
          appStoreUrl: 'https://apps.apple.com/in/app/bhim-making-india-cashless/id1200315258',
          logo: <OtherUpiLogo />,
        },
      ]
    : [];

  const handleCopyUpi = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy UPI ID:', upiId);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pay fare via UPI"
      className="fixed inset-0 z-[100] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={scrollContainerRef}
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto scroll-smooth bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 space-y-4 shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto" />

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-white tracking-tight min-w-0">Pay {payeeName}</h2>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 shrink-0 cursor-pointer"
            >
              Close
            </button>
          </div>

          {booking ? (
            <div className="bg-[#151518] border border-gray-800/80 rounded-xl px-3 py-2.5 space-y-1">
              <div className="flex items-start gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-white shrink-0 mt-1.5" />
                <span className="text-xs font-semibold text-white leading-snug break-words min-w-0 flex-1">
                  {fromLabel}
                </span>
              </div>
              <div className="ml-[3.5px] h-2 border-l border-dashed border-gray-600" />
              <div className="flex items-start gap-2 min-w-0">
                <Navigation size={11} className="text-white shrink-0 -ml-[1.5px] mt-0.5" strokeWidth={2.2} />
                <span className="text-xs font-semibold text-white leading-snug break-words min-w-0 flex-1">
                  {toLabel}
                </span>
              </div>
            </div>
          ) : rentalSubtitle ? (
            <p className="text-xs text-gray-300 leading-snug break-words">{rentalSubtitle}</p>
          ) : null}
        </div>

        {/* Fare Summary */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
              FARE
            </span>
            <span className="text-sm font-medium text-gray-200 mt-0.5 block">
              {fareDetailText}
            </span>
          </div>
          <span className="text-2xl font-extrabold text-white tracking-tight shrink-0">
            ₹{fixedAmountNum.toLocaleString('en-IN')}
          </span>
        </div>

        {!upiId ? (
          <div className="bg-[#111111] border border-gray-800 rounded-2xl p-5 text-center space-y-2">
            <p className="text-sm font-bold text-white">UPI ID unavailable</p>
            <p className="text-xs text-gray-400">
              {isRental
                ? 'Contact the dealer host directly to pay via UPI at handover.'
                : 'Message the rider in Chat for their UPI details.'}
            </p>
          </div>
        ) : (
          <>
            {/* Scannable UPI QR Code */}
            <div className="bg-white rounded-3xl p-5 flex flex-col items-center gap-3 shadow-lg">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code for ${upiId}`}
                  className="w-48 h-48 object-contain"
                />
              ) : (
                <div className="w-48 h-48 rounded-2xl bg-gray-100 flex items-center justify-center">
                  <div className="w-6 h-6 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
                </div>
              )}

              <div className="w-full flex items-center justify-between gap-2 bg-gray-100 rounded-xl px-3 py-2 text-[#111827]">
                <span className="text-xs font-mono font-bold truncate">{upiId}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="px-2.5 py-1 rounded-lg bg-[#2B5CE0] text-white text-[11px] font-bold shrink-0"
                >
                  {copied ? 'Copied!' : 'Copy UPI'}
                </button>
              </div>
            </div>

            {/* Minimalistic Payment Options Drawer */}
            <div ref={optionsSectionRef} className="pt-0.5">
              <button
                type="button"
                aria-expanded={optionsOpen}
                onClick={() => setOptionsOpen((prev) => !prev)}
                className="w-full py-3 px-4 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-md active:scale-[0.99]"
              >
                <span>Payment Options</span>
                <ChevronDown
                  size={16}
                  className={`transition-transform duration-300 ${optionsOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <div
                aria-hidden={!optionsOpen}
                style={{ gridTemplateRows: optionsOpen ? '1fr' : '0fr' }}
                className={`grid transition-[grid-template-rows,opacity,transform] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  optionsOpen ? 'opacity-100 translate-y-0 mt-3' : 'opacity-0 -translate-y-1 pointer-events-none'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="grid grid-cols-2 gap-2.5 px-0.5 pb-1">
                    {upiApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => launchUpiAppWithStoreFallback(app)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#2A2A2E] hover:bg-[#333338] border border-white/[0.08] active:scale-[0.99] transition-colors cursor-pointer text-left ${
                          app.id === 'upi' ? 'col-span-2 justify-center' : ''
                        }`}
                      >
                        {app.logo}
                        <span className="text-xs font-bold text-white whitespace-nowrap truncate">
                          {app.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
