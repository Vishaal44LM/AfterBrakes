import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { reverseGeocodeDetails } from '../../services/deliveryService';
import { Heart, Share2 } from 'lucide-react';
import CatalogPhoto from '../common/CatalogPhoto';
import StarScore from '../common/StarScore';
import DealerShareModal from './DealerShareModal';
import type { Dealer } from '../../services/exploreService';
import { useWishlist } from '../../context/WishlistContext';
import DiscountTagBadge from '../common/DiscountTagBadge';
import { DEALERSHIP_COVER_WIDTH } from '../../utils/imagePreload';

type CardAddress = Pick<Dealer, 'locality' | 'state' | 'pincode'>;

function compactAddress(address: CardAddress) {
  const pincode = address.pincode?.match(/^[1-9]\d{5}$/)?.[0];
  const parts = [address.locality, pincode, address.state];
  const seen = new Set<string>();
  return parts.map(part => part?.trim()).filter(part => {
    if (!part || seen.has(part.toLowerCase())) return false;
    seen.add(part.toLowerCase());
    return true;
  }).join(', ');
}

const addressRequests = new Map<string, Promise<string>>();

// Older listings can contain an entire administrative hierarchy and a PIN guessed from a nearby city.
function DealerCardAddress({ dealer }: { dealer: Dealer }) {
  const label = useRef<HTMLSpanElement>(null);
  const { lat, lng } = dealer.coordinates ?? {};
  const legacy = !dealer.addressConfirmed && (dealer.fullAddress || dealer.address || '').split(',').length > 5;
  const key = legacy && Number.isFinite(lat) && Number.isFinite(lng) ? `ab_card_address_v1:${lat},${lng}` : '';
  const [resolved, setResolved] = useState({ key: '', value: '' });
  useEffect(() => {
    if (!key || !label.current) return;
    let active = true;
    const load = () => {
      try {
        const cached = sessionStorage.getItem(key);
        if (cached) { setResolved({ key, value: cached }); return; }
      } catch {}
      let request = addressRequests.get(key);
      if (!request) {
        request = reverseGeocodeDetails(lat!, lng!).then(details => {
          if (!details.state || !(details.locality || details.city)) return '';
          const value = compactAddress(details);
          try { sessionStorage.setItem(key, value); } catch {}
          return value;
        }).finally(() => addressRequests.delete(key));
        addressRequests.set(key, request);
      }
      void request.then(value => { if (active && value) setResolved({ key, value }); });
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); load(); }
    });
    observer.observe(label.current);
    return () => { active = false; observer.disconnect(); };
  }, [key, lat, lng]);
  return <span ref={label}>{(resolved.key === key && resolved.value) || compactAddress(dealer) || dealer.location}</span>;
}

interface DealerCardProps {
  dealer: Dealer;
  onClick: () => void;
  isHourly?: boolean;
  prioritizePhoto?: boolean;
}

export default function DealerCard(props: DealerCardProps) {
  const { isDealerInWishlist, toggleWishlistDealer } = useWishlist();
  return (
    <DealershipCard
      {...props}
      isWishlisted={isDealerInWishlist(props.dealer.id)}
      toggleWishlist={() => toggleWishlistDealer(props.dealer)}
    />
  );
}

export function DealershipCard({
  dealer,
  onClick,
  isHourly,
  prioritizePhoto = false,
  isWishlisted,
  toggleWishlist,
}: DealerCardProps & { isWishlisted?: boolean; toggleWishlist?: () => void }) {
  const [shareOpen, setShareOpen] = useState(false);
  const hourlyActive = isHourly ?? (sessionStorage.getItem('explore_is_hourly') === 'true');
  const computedHourlyRate = dealer.cars && dealer.cars.length > 0
    ? Math.min(...dealer.cars.map(c => c.hourlyRates?.[1] || Math.round(c.pricePerDay / (c.vehicleType === 'bike' ? 6 : 8))))
    : dealer.startingPrice;
  const startingRate = hourlyActive && isFinite(computedHourlyRate) ? computedHourlyRate : dealer.startingPrice;

  // Check if any vehicle in this dealer has a discount
  const hasAnyDiscount = dealer.cars.some(c => c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay);

  // Use discounted price as the effective starting price when daily mode
  const effectiveStartingRate = !hourlyActive && dealer.cars.length > 0
    ? Math.min(...dealer.cars.map(c => (c.discountedPrice && c.discountedPrice > 0 && c.discountedPrice < c.pricePerDay) ? c.discountedPrice : c.pricePerDay))
    : startingRate;

  return (
    <div
      onClick={onClick}
      role={toggleWishlist ? undefined : 'button'}
      tabIndex={toggleWishlist ? undefined : 0}
      aria-label={toggleWishlist ? undefined : `View listings from ${dealer.name}`}
      onKeyDown={toggleWishlist ? undefined : event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-2.5 cursor-pointer group flex flex-col gap-2.5 transition-all duration-200 hover:bg-[#161616] hover:border-gray-700 shadow-sm"
    >
      <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-gray-900">
        <CatalogPhoto
          src={dealer.image}
          alt={`${dealer.name} rentals in ${dealer.location || 'India'}`}
          imageWidth={DEALERSHIP_COVER_WIDTH}
          loading={prioritizePhoto ? 'eager' : 'lazy'}
          fetchPriority={prioritizePhoto ? 'high' : undefined}
          className="w-full h-full object-cover transition-opacity duration-150"
        />
        {(() => {
          const hasCars = dealer.cars.some(c => c.vehicleType !== 'bike');
          const hasBikes = dealer.cars.some(c => c.vehicleType === 'bike');
          const countLabel = hasCars && hasBikes
            ? `${dealer.cars.length} Vehicles`
            : hasBikes
            ? `${dealer.cars.length} ${dealer.cars.length === 1 ? 'Bike' : 'Bikes'}`
            : `${dealer.cars.length} ${dealer.cars.length === 1 ? 'Car' : 'Cars'}`;
          return (
            <div className="absolute top-2.5 left-2.5 bg-white px-2.5 py-0.5 rounded-md text-[10px] font-bold text-black shadow-sm uppercase tracking-wider">
              {countLabel}
            </div>
          );
        })()}
        <button
          type="button"
          aria-label={`Share ${dealer.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setShareOpen(true);
          }}
          className={`absolute top-2.5 ${toggleWishlist ? 'right-14' : 'right-2.5'} p-2.5 bg-black/65 hover:bg-black/80 rounded-full transition-colors`}
        >
          <Share2
            size={15}
            stroke="white"
            strokeWidth={2.3}
            className="text-white stroke-white drop-shadow-sm transition-transform active:scale-90"
          />
        </button>
        {toggleWishlist && <button
          type="button"
          aria-label={isWishlisted ? `Remove ${dealer.name} from wishlist` : `Save ${dealer.name} to wishlist`}
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist();
          }}
          className="absolute top-2.5 right-2.5 p-2.5 bg-black/65 hover:bg-black/80 rounded-full transition-colors"
        >
          <Heart 
            size={16} 
            stroke="white" 
            strokeWidth={2.5} 
            className={`stroke-white drop-shadow-sm transition-transform active:scale-90 ${isWishlisted ? 'fill-[#2B5CE0]' : 'fill-transparent'}`} 
          />
        </button>}
      </div>
      
      <div className="flex justify-between items-start px-1 pb-0.5">
        <div className="min-w-0">
          <h3 className="font-bold text-[15px] sm:text-base text-white leading-tight">{dealer.name}</h3>
          <p className="text-gray-400 text-[11px] mt-0.5">
            <DealerCardAddress dealer={dealer} />
            {dealer.distanceKm !== undefined && (
              <span className="text-gray-400 font-medium">
                {' '}• {dealer.distanceKm < 0.5 ? '< 0.5 km away' : `${dealer.distanceKm} km away`}
              </span>
            )}
          </p>
          {dealer.cars.length > 0 && <div className="mt-1">
            <p className="text-gray-400 text-[11px] font-sans">
              Starting at <span className={`font-bold text-xs ${hasAnyDiscount && !hourlyActive ? 'text-[#60A5FA]' : 'text-white'}`}>₹{effectiveStartingRate.toLocaleString()}</span> {hourlyActive ? '/ hr' : '/ day'}
            </p>
          </div>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 self-stretch pl-2">
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black border border-gray-800 text-white">
            {dealer.rating ? <StarScore rating={dealer.rating} count={dealer.ratingCount} /> : <span className="text-[11px] font-bold">New</span>}
          </div>
          {hasAnyDiscount && <DiscountTagBadge className="mt-auto" />}
        </div>
      </div>

      {shareOpen &&
        createPortal(
          <DealerShareModal dealer={dealer} onClose={() => setShareOpen(false)} />,
          document.body
        )}
    </div>
  );
}
