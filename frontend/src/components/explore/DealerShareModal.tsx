import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { MapPin } from 'lucide-react';
import AfterBrakesWordmark from '../common/AfterBrakesWordmark';
import type { Dealer } from '../../services/exploreService';

interface DealerShareModalProps {
  dealer: Dealer | null;
  onClose: () => void;
}

export default function DealerShareModal({ dealer, onClose }: DealerShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareUrl = dealer
    ? `${window.location.origin}/shop/${encodeURIComponent(dealer.id)}`
    : '';

  useEffect(() => {
    if (!dealer || !shareUrl) {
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
  }, [dealer, shareUrl]);

  useEffect(() => {
    setCopied(false);
  }, [dealer?.id]);

  if (!dealer) return null;

  const hasCars = dealer.cars?.some(c => c.vehicleType !== 'bike');
  const hasBikes = dealer.cars?.some(c => c.vehicleType === 'bike');
  const totalCount = dealer.cars?.length || 0;
  const countLabel =
    hasCars && hasBikes
      ? `${totalCount} Vehicles Available`
      : hasBikes
      ? `${totalCount} ${totalCount === 1 ? 'Bike' : 'Bikes'} Available`
      : `${totalCount} ${totalCount === 1 ? 'Car' : 'Cars'} Available`;

  const handleShareLink = async () => {
    const shareTitle = `${dealer.name} on After Brakes`;
    const shareText = `Explore available vehicles from ${dealer.name}${dealer.location ? ` (${dealer.location})` : ''}:`;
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
      window.prompt('Copy this dealer shop link:', shareUrl);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share this dealer shop"
      className="fixed inset-0 z-[100] bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 shadow-2xl space-y-4"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto" />

        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-white tracking-tight">Share this dealer shop</h2>
          <p className="text-xs text-gray-400">
            Scan the code or send the link to view available vehicles.
          </p>
        </div>

        {/* High-contrast Ticket QR Card matching Pooling Ticket Share */}
        <div className="bg-white text-[#111827] rounded-3xl overflow-hidden shadow-xl">
          <div className="pt-6 pb-4 px-6 flex flex-col items-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${dealer.name}`}
                width={192}
                height={192}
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

          {/* Bottom Shop Details */}
          <div className="px-6 pt-4 pb-5 space-y-2">
            <h3 className="text-base font-bold text-[#111827] truncate">{dealer.name}</h3>
            {dealer.location && (
              <p className="text-xs font-medium text-gray-600 flex items-center gap-1.5 truncate">
                <MapPin size={12} className="text-[#111827] shrink-0" />
                <span className="truncate">{dealer.location}</span>
              </p>
            )}
            <div className="flex items-center justify-between pt-1 text-xs font-semibold text-gray-700">
              <span>{countLabel}</span>
              {dealer.startingPrice > 0 && (
                <span className="text-[#111827] font-bold">
                  From ₹{dealer.startingPrice.toLocaleString()}/day
                </span>
              )}
            </div>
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
