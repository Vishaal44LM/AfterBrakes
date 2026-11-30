import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { PoolingBooking } from '../../services/poolingService';

interface PoolingPayModalProps {
  booking: PoolingBooking | null;
  onClose: () => void;
}

export default function PoolingPayModal({ booking, onClose }: PoolingPayModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const upiId = (booking?.hostUpiId || '').trim();
  const fixedAmount = booking ? Math.max(1, Math.round(booking.totalAmount)).toFixed(2) : '0.00';

  const upiParams = booking && upiId
    ? new URLSearchParams({
        pa: upiId,
        pn: booking.hostName || 'After Brakes Pool',
        am: fixedAmount,
        cu: 'INR',
        tn: `After Brakes Pool ${booking.bookingReference}`,
        tr: booking.bookingReference,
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
  }, [booking?.id]);

  if (!booking) return null;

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
      aria-label="Pay pool fare"
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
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
            <h2 className="text-xl font-bold text-white tracking-tight">Pay {booking.hostName}</h2>
            <p className="text-xs text-gray-400 truncate mt-0.5">
              {booking.from} → {booking.to} &bull; {booking.seatsBooked} {booking.seatsBooked === 1 ? 'seat' : 'seats'}
            </p>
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
            <span className="text-xs text-gray-400">
              {booking.seatsBooked} × ₹{booking.pricePerSeat} &bull; Locked amount
            </span>
          </div>
          <span className="text-2xl font-extrabold text-white tracking-tight">
            ₹{booking.totalAmount.toLocaleString('en-IN')}
          </span>
        </div>

        {!upiId ? (
          <div className="bg-[#111111] border border-gray-800 rounded-2xl p-5 text-center space-y-2">
            <p className="text-sm font-bold text-white">UPI ID unavailable</p>
            <p className="text-xs text-gray-400">Message the rider in Chat for their UPI details.</p>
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

            {/* Direct UPI Apps Redirection */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={`tez://upi/pay?${upiParams}`}
                  className="py-3 rounded-xl bg-[#111111] hover:bg-[#19191E] border border-gray-700 text-center text-xs font-bold text-white transition-colors"
                >
                  Google Pay
                </a>
                <a
                  href={`phonepe://pay?${upiParams}`}
                  className="py-3 rounded-xl bg-[#111111] hover:bg-[#19191E] border border-gray-700 text-center text-xs font-bold text-white transition-colors"
                >
                  PhonePe
                </a>
                <a
                  href={`paytmmp://pay?${upiParams}`}
                  className="py-3 rounded-xl bg-[#111111] hover:bg-[#19191E] border border-gray-700 text-center text-xs font-bold text-white transition-colors"
                >
                  Paytm
                </a>
              </div>

              <a
                href={genericUpiUri}
                className="block w-full py-3.5 rounded-2xl bg-[#2B5CE0] hover:bg-[#2550C0] text-center text-sm font-bold text-white transition-colors shadow-md"
              >
                Pay ₹{booking.totalAmount.toLocaleString('en-IN')} via UPI App
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
