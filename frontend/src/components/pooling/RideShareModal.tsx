import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Navigation } from 'lucide-react';
import AfterBrakesWordmark from '../common/AfterBrakesWordmark';
import type { PoolingRide } from '../../services/poolingService';
import { formatCompactPlace } from '../../utils/maps';

interface RideShareModalProps {
  ride: PoolingRide | null;
  onClose: () => void;
}

function formatTicketDateTime(isoDate: string, time: string): string {
  if (!isoDate) return time;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return `${isoDate} · ${time}`;
  const formatted = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return `${formatted} · ${time}`;
}

export default function RideShareModal({ ride, onClose }: RideShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = ride
    ? `${window.location.origin}/pooling/ride/${encodeURIComponent(ride.id)}`
    : '';

  useEffect(() => {
    if (!ride || !shareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 440,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [ride, shareUrl]);

  useEffect(() => {
    setCopied(false);
  }, [ride?.id]);

  if (!ride) return null;

  const handleShareLink = async () => {
    const shareTitle = `${ride.from} → ${ride.to} on After Brakes`;
    const shareText = `Join my student pool ride (${formatTicketDateTime(ride.date, ride.time)}, ₹${ride.pricePerSeat}/seat):`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback copy input
      window.prompt('Copy this ride link:', shareUrl);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share this ride"
      className="fixed inset-0 z-[100] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 shadow-2xl space-y-4"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto" />

        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-white tracking-tight">Share this ride</h2>
          <p className="text-xs text-gray-400">
            Scan the code or send the link to a classmate.
          </p>
        </div>

        {/* High-contrast Ticket QR Card */}
        <div className="bg-white text-[#111827] rounded-3xl overflow-hidden shadow-xl">
          <div className="pt-6 pb-4 px-6 flex flex-col items-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${ride.from} to ${ride.to}`}
                className="w-48 h-48 object-contain"
              />
            ) : (
              <div className="w-48 h-48 rounded-2xl bg-gray-100 flex items-center justify-center">
                <div className="w-6 h-6 border-2 border-[#2B5CE0] border-t-transparent rounded-full animate-spin" />
              </div>
            )}
            <AfterBrakesWordmark className="!text-[#111827] text-lg mt-2" />
          </div>

          {/* Perforated Ticket Divider */}
          <div className="relative flex items-center px-4">
            <div className="w-5 h-5 rounded-full bg-[#1E1E1E] ml-[-26px] shrink-0" />
            <div className="flex-1 border-t-2 border-dashed border-gray-300 mx-2" />
            <div className="w-5 h-5 rounded-full bg-[#1E1E1E] mr-[-26px] shrink-0" />
          </div>

          {/* Bottom Route & Departure Summary */}
          <div className="px-6 pt-4 pb-5 space-y-2.5">
            <div>
              <div className="flex items-stretch gap-2.5">
                <div className="flex flex-col items-center w-3.5 shrink-0 pt-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#111827] shrink-0" />
                  <div className="flex-1 w-0 border-l-2 border-dashed border-gray-400 my-1 min-h-[14px]" />
                </div>
                <p className="text-sm font-bold text-[#111827] leading-snug break-words pb-2.5 min-w-0 flex-1">
                  {formatCompactPlace(ride.from) || ride.from}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="flex items-center justify-center w-3.5 shrink-0 pt-1">
                  <Navigation size={13} className="text-[#111827] shrink-0" strokeWidth={2.2} />
                </div>
                <p className="text-sm font-bold text-[#111827] leading-snug break-words min-w-0 flex-1">
                  {formatCompactPlace(ride.to) || ride.to}
                </p>
              </div>
            </div>

            <p className="text-xs font-medium text-gray-600 pl-6">
              {formatTicketDateTime(ride.date, ride.time)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleShareLink()}
          className="w-full py-3.5 rounded-2xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.99] text-white text-sm font-bold transition-all shadow-md"
        >
          {copied ? 'Link copied!' : 'Share link'}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-1.5 text-center text-sm font-semibold text-gray-300 hover:text-white transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
}
