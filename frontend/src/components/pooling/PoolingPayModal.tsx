import { useEffect, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { ChevronDown } from 'lucide-react';
import type { PoolingBooking } from '../../services/poolingService';
import type { Booking } from '../../services/customerBookings';

interface PoolingPayModalProps {
  booking?: PoolingBooking | null;
  rentalBooking?: Booking | null;
  onClose: () => void;
}

interface UpiAppOption {
  id: string;
  name: string;
  href: string;
  logo: ReactNode;
}

function GooglePayLogo() {
  return (
    <span className="w-6 h-6 rounded-md bg-white flex items-center justify-center shrink-0 shadow-xs" aria-hidden="true">
      <svg className="w-4 h-4" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
      </svg>
    </span>
  );
}

function PhonePeLogo() {
  return (
    <span className="w-6 h-6 rounded-md bg-[#5F259F] flex items-center justify-center shrink-0 shadow-xs" aria-hidden="true">
      <svg className="w-3.5 h-3.5 text-white" viewBox="0 0 24 24" fill="currentColor">
        <path d="M17.5 7.2V5.4H6.2v2.1h2.4v2.9c0 2.5 1.5 4.2 3.8 4.2 1.1 0 2-.4 2.7-1.1v5h2.4V9.3h1.9V7.2h-1.9Zm-2.4 3.4c0 1.2-.8 2.1-2 2.1-1.3 0-2.1-.9-2.1-2.2V7.5h4.1v3.1Z" />
      </svg>
    </span>
  );
}

function PaytmLogo() {
  return (
    <span className="w-6 h-6 rounded-md bg-white flex items-center justify-center shrink-0 shadow-xs" aria-hidden="true">
      <svg className="w-4 h-4" viewBox="0 0 24 24">
        <path fill="#002970" d="M4.5 5.5h5.2c2.5 0 4.1 1.4 4.1 3.7 0 2.4-1.6 3.8-4.1 3.8H7.3v5.5H4.5V5.5Zm2.8 5.2h2.2c1 0 1.6-.5 1.6-1.5 0-.9-.6-1.4-1.6-1.4H7.3v2.9Z" />
        <path fill="#00BAF2" d="M15.2 9.5h2.2v1c.5-.8 1.3-1.2 2.3-1.2.4 0 .8.1 1.1.2v2.3c-.3-.1-.7-.2-1-.2-1.3 0-2 .8-2 2.2v4.7h-2.6v-9Z" />
      </svg>
    </span>
  );
}

function BhimUpiLogo() {
  return (
    <span className="w-6 h-6 rounded-md bg-[#181B22] border border-white/10 flex items-center justify-center shrink-0 shadow-xs" aria-hidden="true">
      <svg className="w-4 h-4" viewBox="0 0 24 24">
        <polygon fill="#FF7900" points="7,4 13.5,12 7,20 10.2,20 16.7,12 10.2,4" />
        <polygon fill="#098E46" points="11.5,4 18,12 11.5,20 14.5,20 21,12 14.5,4" />
      </svg>
    </span>
  );
}

export default function PoolingPayModal({ booking, rentalBooking, onClose }: PoolingPayModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);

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

  const subtitle = booking
    ? `${booking.from} → ${booking.to} • ${booking.seatsBooked} ${booking.seatsBooked === 1 ? 'seat' : 'seats'}`
    : rentalBooking
    ? `${rentalBooking.car?.manufacturer || ''} ${rentalBooking.car?.model || ''} • ${rentalBooking.durationDays} ${rentalBooking.durationDays === 1 ? 'Day' : 'Days'}`.trim()
    : '';

  const fareDetailText = booking
    ? `${booking.seatsBooked} × ₹${booking.pricePerSeat} • Locked amount`
    : 'Total rental • Locked amount';

  const upiParams = (booking || rentalBooking) && upiId
    ? new URLSearchParams({
        pa: upiId,
        pn: payeeName || 'After Brakes',
        am: fixedAmount,
        cu: 'INR',
        tn: `After Brakes ${isRental ? 'Rental' : 'Pool'} ${reference}`,
        tr: reference,
      }).toString()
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

  if (!booking && !rentalBooking) return null;

  const upiApps: UpiAppOption[] = upiParams
    ? [
        { id: 'gpay', name: 'Google Pay', href: `tez://upi/pay?${upiParams}`, logo: <GooglePayLogo /> },
        { id: 'phonepe', name: 'PhonePe', href: `phonepe://pay?${upiParams}`, logo: <PhonePeLogo /> },
        { id: 'paytm', name: 'Paytm', href: `paytmmp://pay?${upiParams}`, logo: <PaytmLogo /> },
        { id: 'upi', name: 'Other UPI', href: genericUpiUri, logo: <BhimUpiLogo /> },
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
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 space-y-4 shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto" />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-white tracking-tight">Pay {payeeName}</h2>
            <p className="text-xs text-gray-400 truncate mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-full bg-[#2A2A2A] text-xs font-semibold text-gray-300 shrink-0"
          >
            Close
          </button>
        </div>

        {/* Fixed Locked Amount */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
              Fixed Fare
            </span>
            <span className="text-xs text-gray-400">{fareDetailText}</span>
          </div>
          <span className="text-2xl font-extrabold text-white tracking-tight">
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
            <div className="pt-0.5">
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
                className={`grid transition-[grid-template-rows,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  optionsOpen ? 'opacity-100 translate-y-0 mt-3' : 'opacity-0 -translate-y-1 pointer-events-none'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="grid grid-cols-2 gap-2.5 px-0.5 pb-1">
                    {upiApps.map((app) => (
                      <a
                        key={app.id}
                        href={app.href}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#16161B] hover:bg-[#1E1E26] border border-white/[0.09] border-b-[3px] border-b-[#08080C] shadow-[0_6px_14px_-4px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)] active:translate-y-[1.5px] active:border-b transition-all"
                      >
                        {app.logo}
                        <span className="text-xs font-bold text-white whitespace-nowrap truncate">
                          {app.name}
                        </span>
                      </a>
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
