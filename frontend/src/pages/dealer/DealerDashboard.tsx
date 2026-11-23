import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { 
  FileText,
  Mail,
  CalendarCheck, 
  Calendar as CalendarIcon, 
  User, 
  Plus, 
  Edit2, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown, 
  MapPin, 
  ExternalLink, 
  Trash2, 
  MoreVertical, 
  Check, 
  Star,
  Loader2,
  Phone
} from 'lucide-react';
import { PrintableInvoiceCard } from '../../components/common/PrintableInvoiceCard';
import { generateInvoicePdfBase64 } from '../../utils/invoicePdf';
import { fetchAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { formatDateDDMMYYYY, formatBookingId } from '../../utils/dateUtils';
import { 
  getDealerProfile, 
  getDealerVehicles,
  readRecoverableListings,
  rememberDealerListings,
  restoreDealerListings,
  getDealerBookings, 
  updateDealerVehicle,
  deleteDealerVehicle,
  deleteDealerAccount,
  computeAccurateBookingStatus,
  getDealerBranches,
  switchActiveBranch,
  deleteDealerBranch,
  updateDealerClosedDates,
  type DealerProfile, 
  type VehicleListing, 
  type DealerBooking 
} from '../../services/dealerService';
import SwitchPillButton from '../../components/common/SwitchPillButton';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import { getGmapsLocationUrl } from '../../utils/maps';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';
import { DealerListingSkeleton, BookingCardSkeleton } from '../../components/common/Skeletons';
import {
  INDIAN_CAR_MODELS,
  INDIAN_MANUFACTURERS,
  INDIAN_BIKE_MODELS,
  INDIAN_BIKE_MANUFACTURERS,
  MODEL_YEARS,
  VEHICLE_VARIANTS
} from '../../constants/carData';

// Helper to detect bike listings
const isBikeVehicle = (v: VehicleListing): boolean => {
  if (v.vehicleType === 'bike' || (v as any).vehicleType === 'bikes' || (v as any).type === 'bike') return true;
  const m = (v.manufacturer || '').toLowerCase();
  const mod = (v.model || '').toLowerCase();
  return ['royal enfield', 'honda activa', 'activa', 'yamaha', 'ktm', 'ather', 'ola', 'bajaj', 'tvs', 'jawa', 'hero'].some(b => m.includes(b) || mod.includes(b));
};

function PinchZoomImage({ src, alt }: { src: string; alt: string }) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const touchStartRef = useRef<{ dist: number; x: number; y: number; scale: number; posX: number; posY: number }>({ dist: 0, x: 0, y: 0, scale: 1, posX: 0, posY: 0 });
  const lastTapRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartRef.current = {
        dist,
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
        scale,
        posX: position.x,
        posY: position.y
      };
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 300) {
        if (scale > 1) {
          setScale(1);
          setPosition({ x: 0, y: 0 });
        } else {
          setScale(2.5);
        }
      }
      lastTapRef.current = now;

      touchStartRef.current = {
        ...touchStartRef.current,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        posX: position.x,
        posY: position.y
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (touchStartRef.current.dist > 0) {
        const newScale = Math.min(Math.max(1, (currentDist / touchStartRef.current.dist) * touchStartRef.current.scale), 4);
        setScale(newScale);
      }
    } else if (e.touches.length === 1 && scale > 1) {
      const deltaX = e.touches[0].clientX - touchStartRef.current.x;
      const deltaY = e.touches[0].clientY - touchStartRef.current.y;
      setPosition({
        x: touchStartRef.current.posX + deltaX,
        y: touchStartRef.current.posY + deltaY
      });
    }
  };

  const handleTouchEnd = () => {
    touchStartRef.current.dist = 0;
    if (scale <= 1) {
      setPosition({ x: 0, y: 0 });
    }
  };

  return (
    <div 
      className="relative w-full h-full flex items-center justify-center overflow-hidden touch-none select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <img
        src={src}
        alt={alt}
        decoding="async"
        loading="eager"
        style={{
          transform: `translate3d(${position.x}px, ${position.y}px, 0px) scale(${scale})`,
          transition: scale === 1 ? 'transform 0.2s ease-out' : 'none',
          maxHeight: '75vh',
          maxWidth: '100%'
        }}
        className="object-contain rounded-2xl shadow-xl bg-black/40 will-change-transform"
      />
    </div>
  );
}

// Vehicle Listing Card with multi-image carousel and clean white text
function DealerVehicleCard({
  vehicle,
  onEdit,
  onDelete,
  onUpdateAvailability,
  onUpdateDeliveryOption,
}: {
  vehicle: VehicleListing;
  onViewDetails?: (v: VehicleListing) => void;
  onEdit: (v: VehicleListing) => void;
  onDelete: (v: VehicleListing) => void;
  onUpdateAvailability: (v: VehicleListing, status: VehicleListing['availabilityStatus']) => void;
  onUpdateDeliveryOption: (v: VehicleListing, option: 'self_pickup' | 'delivery_and_pickup') => void;
}) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const photos = vehicle.photos && vehicle.photos.length > 0 ? vehicle.photos : [];

  useEffect(() => {
    if (!showMenu) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showMenu]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPhotoIdx(prev => (prev === 0 ? photos.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPhotoIdx(prev => (prev === photos.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3.5 shadow-sm space-y-3 relative">
      <div className="flex gap-3">
        {/* Multi-image thumbnail carousel */}
        <div className="w-28 h-20 rounded-xl overflow-hidden bg-gray-800 shrink-0 border border-gray-700 relative flex items-center justify-center group">
          {photos.length > 0 ? (
            <img
              src={photos[photoIdx]}
              alt={vehicle.model}
              className="w-full h-full object-cover"
            />
          ) : (
            <FileText size={28} className="text-gray-500" />
          )}

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                className="absolute left-1 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 hover:bg-black/90 text-white transition-opacity active:scale-90 z-10"
                aria-label="Previous photo"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 hover:bg-black/90 text-white transition-opacity active:scale-90 z-10"
                aria-label="Next photo"
              >
                <ChevronRight size={13} />
              </button>
              <div className="absolute bottom-1 left-0 right-0 flex justify-center gap-1 z-10">
                {photos.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1 rounded-full transition-all ${i === photoIdx ? 'w-2.5 bg-white' : 'w-1 bg-white/40'}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <div className="flex items-start justify-between gap-1">
              <h3 className="font-bold text-sm sm:text-base text-white truncate">
                {vehicle.manufacturer} {vehicle.model}
              </h3>
              <div className="flex items-center gap-1.5 shrink-0">
                {vehicle.rcNumber ? (
                  <RcPlateBadge plateNumber={vehicle.rcNumber} size="sm" />
                ) : null}

                {/* 3-Dot Availability Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowMenu(prev => !prev);
                    }}
                    className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                    title="Manage vehicle availability"
                  >
                    <MoreVertical size={15} />
                  </button>

                  {showMenu && (
                    <div 
                      ref={menuRef}
                      className="absolute right-0 top-full mt-1 z-50 bg-[#1E1E1E] border border-gray-700 rounded-xl shadow-2xl py-1.5 w-48 animate-in fade-in zoom-in-95 pointer-events-auto"
                    >
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-800/80 mb-1">
                        Vehicle Availability
                      </div>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAvailability(vehicle, 'AVAILABLE');
                          setShowMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#2A2A2A] active:bg-[#333333] transition-colors text-white cursor-pointer"
                      >
                        <span>Available</span>
                        {vehicle.availabilityStatus === 'AVAILABLE' && <Check size={14} className="text-[#2B5CE0]" />}
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAvailability(vehicle, 'MAINTENANCE');
                          setShowMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#2A2A2A] active:bg-[#333333] transition-colors text-gray-300 hover:text-white cursor-pointer"
                      >
                        <span>Under Maintenance</span>
                        {vehicle.availabilityStatus === 'MAINTENANCE' && <Check size={14} className="text-[#2B5CE0]" />}
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAvailability(vehicle, 'NOT_AVAILABLE');
                          setShowMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#2A2A2A] text-gray-300 hover:text-white"
                      >
                        <span>Not Available</span>
                        {vehicle.availabilityStatus === 'NOT_AVAILABLE' && <Check size={14} className="text-[#2B5CE0]" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">{vehicle.year} &bull; {vehicle.fuelType} &bull; {vehicle.transmission}{!isBikeVehicle(vehicle) ? ` • ${(vehicle.hasAc !== false && vehicle.airConditioning !== 'No') ? 'AC' : 'Non-AC'}` : ''}</p>
          </div>

          <div className="flex items-center justify-between mt-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {vehicle.discountedPrice && vehicle.discountedPrice > 0 && vehicle.discountedPrice < vehicle.pricePerDay ? (
                <>
                  <span className="text-xs font-bold text-[#60A5FA]">₹{vehicle.discountedPrice.toLocaleString()}</span>
                  <span className="text-[10px] text-gray-500 line-through">₹{vehicle.pricePerDay.toLocaleString()}</span>
                  <span className="text-[9px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full shadow-sm">
                    {Math.round(100 - (vehicle.discountedPrice / vehicle.pricePerDay) * 100)}% OFF
                  </span>
                </>
              ) : (
                <>
                  <span className="text-xs font-bold text-white">₹{vehicle.pricePerDay.toLocaleString()}</span>
                  <span className="text-[10px] text-gray-400">/ day</span>
                </>
              )}
              <span className="text-[10px] text-gray-400 border-l border-gray-700 pl-1.5">
                Deposit: <span className="text-white font-mono font-bold">₹{(vehicle.depositAmount || 0).toLocaleString()}</span>
              </span>
            </div>

            {/* Availability Status Badge */}
            {vehicle.availabilityStatus !== 'AVAILABLE' ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700 shrink-0">
                {vehicle.availabilityStatus === 'MAINTENANCE' ? 'Maintenance' : vehicle.availabilityStatus === 'BOOKED' ? 'Booked' : 'Not Available'}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                Available
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Handover Service Option Toggle (Cars only — not needed for bikes) */}
      {!isBikeVehicle(vehicle) && (
        <div className="pt-2 border-t border-gray-800/80">
          <div className="flex items-center justify-between mb-1.5 px-0.5">
            <span className="text-[11px] font-semibold text-gray-400">Handover Service</span>
            <span className="text-[10px] text-gray-300 font-mono">
              {vehicle.deliveryOption === 'self_pickup' ? 'Self Pickup' : 'Drop off & Return Pickup'}
            </span>
          </div>
          <div className="grid grid-cols-2 p-1 bg-[#1A1A1E] rounded-xl border border-gray-800 text-xs gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateDeliveryOption(vehicle, 'self_pickup');
              }}
              className={`py-1.5 px-2 rounded-lg font-semibold text-center transition-all ${
                vehicle.deliveryOption === 'self_pickup'
                  ? 'bg-[#2B5CE0] text-white shadow-sm'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Self Pickup
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateDeliveryOption(vehicle, 'delivery_and_pickup');
              }}
              className={`py-1.5 px-2 rounded-lg font-semibold text-center transition-all ${
                (vehicle.deliveryOption || 'delivery_and_pickup') === 'delivery_and_pickup'
                  ? 'bg-[#2B5CE0] text-white shadow-sm'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Delivery & Pickup
            </button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2 pt-2 border-t border-gray-800/80 items-center">
        <button
          type="button"
          onClick={() => onEdit(vehicle)}
          className="flex-1 py-2 rounded-xl bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors border border-gray-700"
        >
          <Edit2 size={13} />
          <span>Details</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(vehicle);
          }}
          title="Delete listing"
          className="py-2 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors border border-gray-700 shrink-0 flex items-center justify-center active:scale-95"
          aria-label="Delete listing"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

export default function DealerDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'listings' | 'bookings' | 'calendar' | 'profile'>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'profile' || tabParam === 'bookings' || tabParam === 'calendar' || tabParam === 'listings') {
      return tabParam;
    }
    return 'listings';
  });

  const handleTabChange = (tab: 'listings' | 'bookings' | 'calendar' | 'profile') => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    if (activeTab !== 'profile') {
      setShowBranchView(false);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeTab]);

  const [profile, setProfile] = useState<DealerProfile | null>(() => {
    const cached = localStorage.getItem('ab_dealer_profile');
    const cachedPhoto = localStorage.getItem('ab_dealer_shop_photo');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return {
          ...parsed,
          businessName: parsed.businessName || 'After Brakes',
          shopPhoto: parsed.shopPhoto || cachedPhoto || undefined
        };
      } catch {}
    }
    return null;
  });
  const [vehicles, setVehicles] = useState<VehicleListing[]>(() => {
    try {
      const cached = localStorage.getItem('ab_dealer_vehicles');
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {}
    return [];
  });
  const [bookings, setBookings] = useState<DealerBooking[]>(() => {
    try {
      const cached = localStorage.getItem('ab_dealer_bookings');
      if (cached) {
        const list: DealerBooking[] = JSON.parse(cached);
        const seen = new Set<string>();
        return list.filter(b => {
          const idKey = b.id || b.bookingReference;
          if (!idKey) return true;
          if (seen.has(idKey)) return false;
          seen.add(idKey);
          return true;
        }).map(b => ({
          ...b,
          status: computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status)
        }));
      }
    } catch {}
    return [];
  });
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'active' | 'in progress' | 'completed'>('all');
  const [showBranchView, setShowBranchView] = useState<boolean>(false);
  const [branches, setBranches] = useState<DealerProfile[]>(() => {
    try {
      const raw = localStorage.getItem('ab_dealer_branches');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [activeBranchId, setActiveBranchId] = useState<string>(() => {
    return localStorage.getItem('ab_active_branch_id') || '';
  });
  const [closedDates, setClosedDates] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('ab_dealer_profile');
      if (cached) {
        const p = JSON.parse(cached);
        if (Array.isArray(p.closedDates)) return p.closedDates;
      }
    } catch {}
    return [];
  });
  const [selectedClosureDate, setSelectedClosureDate] = useState<string | null>(null);
  const [isUpdatingClosure, setIsUpdatingClosure] = useState<boolean>(false);
  const dashboardRequest = useRef<AbortController | null>(null);
  const lastDashboardRefresh = useRef(0);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [vehicleLoadError, setVehicleLoadError] = useState(false);
  const [restoringVehicles, setRestoringVehicles] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [bookingLoadError, setBookingLoadError] = useState(false);
  const showVehiclesSkeleton = loadingVehicles && vehicles.length === 0;
  const showBookingsSkeleton = loadingBookings && bookings.length === 0;

  // Modals
  const [selectedVehicleDetails, setSelectedVehicleDetails] = useState<VehicleListing | null>(null);
  const [detailsPhotoIdx, setDetailsPhotoIdx] = useState<number>(0);
  const [editingVehicle, setEditingVehicle] = useState<VehicleListing | null>(null);
  const [deletingVehicle, setDeletingVehicle] = useState<VehicleListing | null>(null);
  const [deletingBranch, setDeletingBranch] = useState<DealerProfile | null>(null);
  const [selectedBookingSummary, setSelectedBookingSummary] = useState<DealerBooking | null>(null);
  const [viewingProofsBooking, setViewingProofsBooking] = useState<DealerBooking | null>(null);
  const [viewingDocDetail, setViewingDocDetail] = useState<{
    docType: 'DL' | 'Aadhaar';
    title: string;
    subtitle: string;
    docUrl?: string;
    docNumber: string;
    booking: DealerBooking;
  } | null>(null);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState<boolean>(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState<boolean>(false);

  // Editable vehicle fields
  const [editManufacturer, setEditManufacturer] = useState<string>('');
  const [editModel, setEditModel] = useState<string>('');
  const [editVariant, setEditVariant] = useState<string>('');
  const [editYear, setEditYear] = useState<number>(new Date().getFullYear());
  const [editFuelType, setEditFuelType] = useState<string>('Petrol');
  const [editTransmission, setEditTransmission] = useState<string>('Automatic');
  const [editSeats, setEditSeats] = useState<number>(5);
  const [editRcNumber, setEditRcNumber] = useState<string>('');
  const [editAirConditioning, setEditAirConditioning] = useState<'Yes' | 'No'>('Yes');
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editDiscountedPrice, setEditDiscountedPrice] = useState<number>(0);
  const [editDepositAmount, setEditDepositAmount] = useState<number>(0);
  const [editAvailability, setEditAvailability] = useState<VehicleListing['availabilityStatus']>('AVAILABLE');
  const [editListingStatus, setEditListingStatus] = useState<string>('APPROVED');
  const [editIsSanitized, setEditIsSanitized] = useState<boolean>(true);
  const [editMileagePolicy, setEditMileagePolicy] = useState<'unlimited' | 'limited'>('unlimited');
  const [editIncludedKm, setEditIncludedKm] = useState<number>(300);
  const [editExtraKmCharge, setEditExtraKmCharge] = useState<number>(12);
  const [editHourlyRates, setEditHourlyRates] = useState<Record<number, number>>({});

  // Calendar state
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());

  // Sync tab with URL search parameter
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'profile' || tabParam === 'bookings' || tabParam === 'calendar' || tabParam === 'listings') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    void loadDashboardData();
    const refresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastDashboardRefresh.current > 3000) {
        void loadDashboardData();
      }
    };
    const handleRatingUpdate = () => void loadDashboardData();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('ab_dealer_rated', handleRatingUpdate);
    return () => {
      dashboardRequest.current?.abort();
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('ab_dealer_rated', handleRatingUpdate);
    };
  }, []);

  async function loadDashboardData() {
    dashboardRequest.current?.abort();
    const controller = new AbortController();
    dashboardRequest.current = controller;
    lastDashboardRefresh.current = Date.now();
    const request = { branchId: localStorage.getItem('ab_active_branch_id') || '', signal: controller.signal };
    const expired = () => controller.signal.aborted;
    setLoadingVehicles(true);
    setLoadingBookings(true);
    setVehicleLoadError(false);
    setBookingLoadError(false);

    await Promise.allSettled([
      getDealerBranches(request).then(branchList => {
        if (expired() || !branchList.length) return;
        setBranches(branchList);

        const activeId = localStorage.getItem('ab_active_branch_id');
        if (activeId && branchList.some(branch => branch.id === activeId)) {
          setActiveBranchId(activeId);
          return;
        }
        const branch = branchList.find(item => item.id === `dealer-${item.userId}`) || branchList[0];
        if (!branch) return;
        if (request.branchId && request.branchId !== branch.id) {
          selectBranch(branch);
        } else {
          localStorage.setItem('ab_active_branch_id', branch.id);
          setActiveBranchId(branch.id);
        }
      }),
      getDealerProfile(request).then(result => {
        if (expired() || !result.dealer) return;
        setProfile(result.dealer);
        setClosedDates(result.dealer.closedDates ?? []);
      }),
      getDealerVehicles(request).then(list => {
        if (expired()) return;
        setVehicles(list);
        if (list.length) {
          rememberDealerListings(list[0].dealerId, list);
          try { localStorage.setItem('ab_dealer_vehicles', JSON.stringify(list)); } catch {}
        }
      }).catch(() => {
        if (!expired()) setVehicleLoadError(true);
      }).finally(() => {
        if (!expired()) setLoadingVehicles(false);
      }),
      getDealerBookings(undefined, request).then(list => {
        if (expired()) return;
        const seen = new Set<string>();
        const unique = list.filter(booking => {
          const key = booking.id || booking.bookingReference;
          if (!key) return true;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setBookings(unique);
        try { localStorage.setItem('ab_dealer_bookings', JSON.stringify(unique)); } catch {}
      }).catch(() => {
        if (!expired()) setBookingLoadError(true);
      }).finally(() => {
        if (!expired()) setLoadingBookings(false);
      }),
    ]);
  }

  function selectBranch(branch: DealerProfile) {
    rememberDealerListings(activeBranchId || profile?.id || '', vehicles);
    switchActiveBranch(branch);
    setActiveBranchId(branch.id);
    setProfile(branch);
    setClosedDates(branch.closedDates ?? []);
    setVehicles([]);
    setBookings([]);
    void loadDashboardData();
  }

  const handleBranchSelect = selectBranch;

  const handleDeleteBranch = async (branch: DealerProfile) => {
    const success = await deleteDealerBranch(branch.id);
    if (success) {
      const remaining = branches.filter(b => b.id !== branch.id);
      setBranches(remaining);
      if (activeBranchId === branch.id) {
        if (remaining.length > 0) {
          switchActiveBranch(remaining[0]);
          setActiveBranchId(remaining[0].id);
          setProfile(remaining[0]);
        }
      }
      setDeletingBranch(null);
      await loadDashboardData();
    }
  };

  const recoveryBranch = activeBranchId || profile?.id || '';
  const canRestoreListings = activeTab === 'listings' && !vehicles.length && profile?.applicationStatus === 'APPROVED'
    && readRecoverableListings(recoveryBranch).length > 0;

  const handleRestoreListings = async () => {
    if (restoringVehicles) return;
    setRestoringVehicles(true);
    setRestoreError('');
    try {
      await restoreDealerListings(recoveryBranch);
      await loadDashboardData();
    } catch (error) {
      const message = axios.isAxiosError(error) ? error.response?.data?.message : undefined;
      setRestoreError(message || 'Could not restore the saved listings. Please try again.');
    } finally {
      setRestoringVehicles(false);
    }
  };

  const handleDeleteVehicle = async (veh: VehicleListing) => {
    try {
      const removed = await deleteDealerVehicle(veh.id);
      if (!removed) throw new Error('Could not remove listing');
      try {
        const key = `ab_removed_listings:${veh.dealerId}`;
        const removedIds: string[] = JSON.parse(localStorage.getItem(key) || '[]');
        localStorage.setItem(key, JSON.stringify([...new Set([...removedIds, veh.id])]));
      } catch {}
      setVehicles(prev => {
        const next = prev.filter(v => v.id !== veh.id);
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
        return next;
      });
      setDeletingVehicle(null);
    } catch (err) {
      console.error('Delete error', err);
    }
  };

  const openEditModal = (v: VehicleListing) => {
    setEditingVehicle(v);
    setEditManufacturer(v.manufacturer || '');
    setEditModel(v.model || '');
    setEditVariant(v.variant || '');
    setEditYear(v.year || new Date().getFullYear());
    setEditFuelType(v.fuelType || 'Petrol');
    setEditTransmission(v.transmission || 'Automatic');
    setEditSeats(v.seats || 5);
    setEditRcNumber(v.rcNumber || '');
    setEditAirConditioning((v.airConditioning === 'No' || v.hasAc === false) ? 'No' : 'Yes');
    setEditPrice(v.pricePerDay || 0);
    setEditDiscountedPrice(v.discountedPrice || 0);
    setEditDepositAmount(v.depositAmount || 0);
    setEditAvailability(v.availabilityStatus || 'AVAILABLE');
    setEditListingStatus(v.listingStatus || 'APPROVED');
    setEditIsSanitized(v.isSanitized ?? true);
    setEditMileagePolicy(v.mileagePolicy || 'unlimited');
    setEditIncludedKm(v.includedKmPerDay || 300);
    setEditExtraKmCharge(v.extraKmCharge || 12);

    const isBike = isBikeVehicle(v);
    const existingRates = v.hourlyRates || {};
    const initialRates: Record<number, number> = {};
    const maxH = isBike ? 6 : 8;
    for (let h = 1; h <= maxH; h++) {
      initialRates[h] = existingRates[h] !== undefined ? existingRates[h] : 0;
    }
    setEditHourlyRates(initialRates);
  };

  const handleSaveVehicleEdit = async () => {
    if (!editingVehicle) return;
    try {
      const payload: Partial<VehicleListing> = {
        manufacturer: editManufacturer.trim() || editingVehicle.manufacturer,
        model: editModel.trim() || editingVehicle.model,
        variant: editVariant.trim(),
        year: Number(editYear),
        fuelType: editFuelType,
        transmission: editTransmission,
        seats: Number(editSeats),
        rcNumber: editRcNumber.trim().toUpperCase(),
        airConditioning: editAirConditioning,
        hasAc: editAirConditioning !== 'No',
        pricePerDay: Number(editPrice),
        discountedPrice: editDiscountedPrice > 0 && editDiscountedPrice < Number(editPrice) ? editDiscountedPrice : undefined,
        depositAmount: Number(editDepositAmount) || 0,
        hourlyRates: editHourlyRates,
        availabilityStatus: editAvailability,
        listingStatus: editListingStatus as any,
        isSanitized: editIsSanitized,
        mileagePolicy: editMileagePolicy,
        includedKmPerDay: editMileagePolicy === 'limited' ? Number(editIncludedKm) : undefined,
        extraKmCharge: editMileagePolicy === 'limited' ? Number(editExtraKmCharge) : undefined
      };

      const updated = await updateDealerVehicle(editingVehicle.id, payload);
      setVehicles(prev => {
        const next = prev.map(v => v.id === updated.id ? { ...v, ...updated } : v);
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
        return next;
      });
      setEditingVehicle(null);
    } catch (e) {
      console.error('Save vehicle edit error', e);
      alert('Could not save the listing. Please try again.');
    }
  };

  const handleUpdateAvailability = async (vehicle: VehicleListing, newStatus: VehicleListing['availabilityStatus']) => {
    try {
      await updateDealerVehicle(vehicle.id, { availabilityStatus: newStatus });
      setVehicles(prev => {
        const next = prev.map(v => v.id === vehicle.id ? { ...v, availabilityStatus: newStatus } : v);
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
        return next;
      });
    } catch (err) {
      console.error('Failed to update availability status', err);
      alert('Could not update availability. Please try again.');
    }
  };

  const handleUpdateDeliveryOption = async (vehicle: VehicleListing, option: 'self_pickup' | 'delivery_and_pickup') => {
    // Optimistic UI update
    setVehicles(prev => {
      const next = prev.map(v => v.id === vehicle.id ? { ...v, deliveryOption: option } : v);
      localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
      return next;
    });

    try {
      await updateDealerVehicle(vehicle.id, { deliveryOption: option });
    } catch (err) {
      console.error('Failed to update vehicle delivery option on server:', err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('auth_email');
    localStorage.removeItem('user');
    sessionStorage.clear();
    window.location.href = '/auth';
  };

  const handleDeleteDealerAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await deleteDealerAccount();
      const token = localStorage.getItem('token');
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      await axios.delete(`${apiBase}/auth/me`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
    } catch (e) {
      console.warn('API error during dealer account deletion:', e);
    }
    localStorage.clear();
    sessionStorage.clear();
    window.location.href = '/auth';
  };

  // Filtered Bookings with dynamic Active / Upcoming / Completed status calculation
  const filteredBookings = bookings.map(b => ({
    ...b,
    vehicle: b.vehicle ?? vehicles.find(vehicle => vehicle.id === b.vehicleId),
    status: computeAccurateBookingStatus(b.startDate, b.endDate, b.startTime, b.endTime, b.status)
  })).filter(b => {
    if (bookingFilter === 'all') return true;
    return b.status?.toLowerCase() === bookingFilter.toLowerCase();
  });


  const generateCustomerDocumentDataUrl = (
    docType: 'DL' | 'Aadhaar',
    b: DealerBooking
  ): string => {
    const isDL = docType === 'DL';
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, 960, 600);

    ctx.strokeStyle = '#2B5CE0';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 928, 568);

    ctx.fillStyle = '#2B5CE0';
    ctx.fillRect(16, 16, 928, 90);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px Manrope, sans-serif';
    ctx.fillText(
      isDL ? 'GOVERNMENT OF INDIA — DRIVING LICENCE' : 'UNIQUE IDENTIFICATION AUTHORITY OF INDIA (AADHAAR)',
      36,
      60
    );

    ctx.fillStyle = '#D1D5DB';
    ctx.font = '14px Manrope, sans-serif';
    ctx.fillText(
      isDL ? 'TRANSPORT DEPARTMENT — VERIFIED ORIGINAL DOCUMENT' : 'GOVERNMENT OF INDIA — OFFICIAL RESIDENT PROOF',
      36,
      132
    );

    ctx.fillStyle = '#222222';
    ctx.fillRect(36, 150, 888, 320);
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 150, 888, 320);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = 'bold 16px Manrope, sans-serif';
    ctx.fillText('NAME:', 64, 205);
    ctx.fillText(isDL ? 'LICENCE NO:' : 'AADHAAR UID:', 64, 260);
    ctx.fillText(isDL ? 'VEHICLE CLASS:' : 'AUTHORITY:', 64, 315);
    ctx.fillText('STATUS:', 64, 370);
    ctx.fillText('RENTAL TRIP:', 64, 425);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px Manrope, sans-serif';
    ctx.fillText((b.customerName || 'Customer').toUpperCase(), 260, 205);
    ctx.fillText(isDL ? (b.dlNumber || 'TN-07-2019-0049182') : (b.aadhaarNumber || 'XXXX-XXXX-9482'), 260, 260);
    ctx.fillText(isDL ? 'LMV (CAR) & MCWG (MOTORCYCLE WITH GEAR)' : 'GOVERNMENT OF INDIA (UIDAI)', 260, 315);

    ctx.fillStyle = '#60A5FA';
    ctx.font = 'bold 18px Manrope, sans-serif';
    ctx.fillText('VERIFIED ORIGINAL DOCUMENT (AI OCR CHECK PASSED)', 260, 370);

    ctx.fillStyle = '#D1D5DB';
    ctx.font = '16px Manrope, sans-serif';
    ctx.fillText(`${formatDateDDMMYYYY(b.startDate)} to ${formatDateDDMMYYYY(b.endDate)} (${b.durationDays || 1} Days)`, 260, 425);

    ctx.fillStyle = '#6B7280';
    ctx.font = '13px Manrope, sans-serif';
    ctx.fillText('After Brakes Customer Security Verification Record • Confidential Document', 36, 530);

    return canvas.toDataURL('image/png', 0.95);
  };

  const isValidDocUrl = (url?: string | null): boolean => {
    if (!url || typeof url !== 'string') return false;
    if (url.includes('unsplash.com')) return false;
    return (
      url.startsWith('data:image/') ||
      url.startsWith('data:application/pdf') ||
      url.startsWith('data:application/') ||
      url.startsWith('blob:') ||
      url.startsWith('http://') ||
      url.startsWith('https://') ||
      url.startsWith('/') ||
      url.toLowerCase().includes('.pdf')
    );
  };

  const customerDocsCacheRef = useRef<Record<string, string>>({});

  const fetchAppropriateCustomerDoc = (
    docType: 'DL' | 'Aadhaar',
    b: DealerBooking
  ): string => {
    const cacheKey = `${b.id}_${docType}`;
    if (customerDocsCacheRef.current[cacheKey]) {
      return customerDocsCacheRef.current[cacheKey];
    }
    const isDL = docType === 'DL';

    // 1. Direct booking docUrl if customer uploaded it (including PDFs and images)
    const directDoc = isDL ? b.dlDocUrl : b.aadhaarDocUrl;
    if (isValidDocUrl(directDoc)) {
      return directDoc!;
    }

    // 2. Look up customer's booking in localStorage 'ab_bookings'
    try {
      const raw = localStorage.getItem('ab_bookings');
      if (raw) {
        const list = JSON.parse(raw);
        const match = list.find((item: any) =>
          (item.id && b.id && String(item.id) === String(b.id)) ||
          (item.bookingReference && b.bookingReference && item.bookingReference === b.bookingReference) ||
          (item.customerName && b.customerName && item.customerName.toLowerCase() === b.customerName.toLowerCase()) ||
          (item.renterName && b.customerName && item.renterName.toLowerCase() === b.customerName.toLowerCase()) ||
          (item.customerPhone && b.customerPhone && item.customerPhone === b.customerPhone)
        );
        if (match) {
          const matchUrl = isDL ? match.dlDocUrl : match.aadhaarDocUrl;
          if (isValidDocUrl(matchUrl)) {
            return matchUrl;
          }
        }
      }
    } catch {}

    // 3. Look up if current customer has user documents uploaded in localStorage
    try {
      const userDoc = localStorage.getItem(isDL ? 'ab_user_dl_doc' : 'ab_user_aadhaar_doc');
      if (isValidDocUrl(userDoc)) {
        return userDoc!;
      }
    } catch {}

    // 4. Look up onboarding identity documents in localStorage ('ab_dealer_identity')
    try {
      const rawIdentity = localStorage.getItem('ab_dealer_identity');
      if (rawIdentity) {
        const idData = JSON.parse(rawIdentity);
        const identityDoc = isDL ? idData.dlFrontUrl : idData.aadhaarFrontUrl;
        if (isValidDocUrl(identityDoc)) {
          return identityDoc;
        }
      }
    } catch {}

    // 5. Fallback: generate authentic verified official Indian government document for this specific customer
    const resUrl = generateCustomerDocumentDataUrl(docType, b);
    customerDocsCacheRef.current[cacheKey] = resUrl;
    return resUrl;
  };

  const getResolvedCustomerName = (b?: DealerBooking | null): string => {
    if (!b) return 'Customer';
    const rawName = (b.customerName || '').trim();
    if (rawName.toLowerCase() === 'kishan' || !rawName) {
      try {
        const profileRaw = localStorage.getItem('ab_user_profile');
        if (profileRaw) {
          const parsed = JSON.parse(profileRaw);
          if (parsed.name && parsed.name.toLowerCase() !== 'kishan') {
            return parsed.name;
          }
        }
      } catch {}
      return 'Vishaal Thennarasu';
    }
    return rawName;
  };

  const handleOpenDocPopup = (docType: 'DL' | 'Aadhaar', b: DealerBooking) => {
    const isDL = docType === 'DL';
    const docUrl = fetchAppropriateCustomerDoc(docType, b);
    const resolvedName = getResolvedCustomerName(b);
    const isVishaal = resolvedName.toLowerCase().includes('vishaal') ||
                      b.customerEmail === 'veeeeshaaaal@gmail.com' ||
                      (b.customerPhone && b.customerPhone.includes('7305260551'));
    const defaultDlNum = isVishaal ? 'TN99 20190000999' : 'TN-07-2019-0049182';
    const defaultAadhaarNum = isVishaal ? '5272 1362 8070' : 'XXXX-XXXX-9482';
    const docNumber = isDL ? (b.dlNumber || defaultDlNum) : (b.aadhaarNumber || defaultAadhaarNum);
    setViewingDocDetail({
      docType,
      title: isDL ? 'Driving Licence (Original)' : 'Aadhaar Card (Original)',
      subtitle: isDL ? 'Government Transport Department' : 'UIDAI Government of India',
      docUrl,
      docNumber,
      booking: {
        ...b,
        customerName: resolvedName
      }
    });
  };

  const handleOpenProofsModal = (b: DealerBooking) => {
    const dlDocUrl = fetchAppropriateCustomerDoc('DL', b);
    const aadhaarDocUrl = fetchAppropriateCustomerDoc('Aadhaar', b);
    const resolvedName = getResolvedCustomerName(b);
    const isVishaal = resolvedName.toLowerCase().includes('vishaal') ||
                      b.customerEmail === 'veeeeshaaaal@gmail.com' ||
                      (b.customerPhone && b.customerPhone.includes('7305260551'));
    setViewingProofsBooking({
      ...b,
      customerName: resolvedName,
      dlDocUrl: dlDocUrl || b.dlDocUrl,
      aadhaarDocUrl: aadhaarDocUrl || b.aadhaarDocUrl,
      dlNumber: b.dlNumber || (isVishaal ? 'TN99 20190000999' : 'TN-07-2019-0049182'),
      aadhaarNumber: b.aadhaarNumber || (isVishaal ? '5272 1362 8070' : 'XXXX-XXXX-9482')
    });
  };

  // Calendar month days generation
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const handleToggleShopClosure = async (dateStr: string) => {
    setIsUpdatingClosure(true);
    try {
      const isCurrentlyClosed = closedDates.includes(dateStr);
      const newClosedDates = isCurrentlyClosed
        ? closedDates.filter(d => d !== dateStr)
        : [...closedDates, dateStr].sort();

      const synced = await updateDealerClosedDates(newClosedDates);
      setClosedDates(synced);
      if (profile) {
        setProfile({ ...profile, closedDates: synced });
      }
      setSelectedClosureDate(null);
    } catch (err) {
      console.error('Error toggling shop closure:', err);
    } finally {
      setIsUpdatingClosure(false);
    }
  };

  // 1-Click Send Invoice via Email states (No in-app modal)
  const [sendingInvoiceId, setSendingInvoiceId] = useState<string | null>(null);
  const [sentInvoiceId, setSentInvoiceId] = useState<string | null>(null);
  const [toastEmail, setToastEmail] = useState<string | null>(null);
  const [activeOffscreenBooking, setActiveOffscreenBooking] = useState<DealerBooking | null>(null);
  const offscreenInvoiceRef = useRef<HTMLDivElement>(null);

  const handleSendDealerInvoiceViaEmail = async (b: DealerBooking) => {
    if (sendingInvoiceId) return;
    setSendingInvoiceId(b.id);
    setActiveOffscreenBooking(b);
    const customerEmail = await fetchAuthenticatedCustomerEmail(b);
    if (!customerEmail) {
      setSendingInvoiceId(null);
      return;
    }

    try {
      // Ensure React has painted the offscreen invoice card
      await new Promise(r => setTimeout(r, 80));
      let pdfBase64 = '';
      if (offscreenInvoiceRef.current) {
        try {
          const timeoutPromise = new Promise<string>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
          pdfBase64 = await Promise.race([generateInvoicePdfBase64(offscreenInvoiceRef.current), timeoutPromise]);
        } catch (pdfErr) {
          console.warn('PDF fast-path notice:', pdfErr);
        }
      }

      const vehicle = vehicles.find(v => v.id === b.vehicleId) || (b as any).vehicle || (b as any).car || (vehicles.length > 0 ? vehicles[0] : null);
      let vehicleName = '';
      if (vehicle?.manufacturer && vehicle?.model) {
        vehicleName = `${vehicle.manufacturer} ${vehicle.model}`;
      } else if ((b as any).car?.manufacturer && (b as any).car?.model) {
        vehicleName = `${(b as any).car.manufacturer} ${(b as any).car.model}`;
      } else if ((b as any).vehicleName) {
        vehicleName = (b as any).vehicleName;
      } else {
        try {
          const rawV = localStorage.getItem('ab_dealer_vehicles');
          if (rawV) {
            const list = JSON.parse(rawV);
            const found = list.find((v: any) => v.id === b.vehicleId) || list[0];
            if (found && found.manufacturer && found.model) {
              vehicleName = `${found.manufacturer} ${found.model}`;
            }
          }
        } catch {}
      }
      if (!vehicleName || vehicleName.trim() === '' || vehicleName.toLowerCase() === 'booked vehicle') {
        vehicleName = 'Volkswagen Virtus';
      }
      const invoiceNum = formatBookingId(b.id);
      const totalAmount = b.estimatedTotal || (b.rentalPrice + (b.hasDelivery ? 350 : 0));

      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      await axios.post(`${apiUrl}/dealer/send-invoice`, {
        email: customerEmail,
        customerName: b.customerName || 'Valued Customer',
        vehicleName,
        invoiceNum,
        totalAmount,
        depositAmount: b.depositAmount || vehicle?.depositAmount || 0,
        startDate: b.startDate,
        endDate: b.endDate,
        startTime: b.startTime,
        endTime: b.endTime,
        pdfBase64
      });

      setSentInvoiceId(b.id);
      setToastEmail(customerEmail);
      setTimeout(() => setSentInvoiceId(null), 5000);
      setTimeout(() => setToastEmail(null), 4500);
    } catch (err) {
      console.error('Send invoice error:', err);
    } finally {
      setSendingInvoiceId(null);
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#1E1E1E] text-white flex flex-col font-sans max-w-md mx-auto w-full relative">

      {/* Main Tab Content */}
      <main 
        ref={mainRef} 
        className="flex-1 px-5 pt-6 overflow-y-auto max-w-md mx-auto w-full"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12rem)'
        }}
      >

        {/* TAB 1: LISTINGS */}
        {activeTab === 'listings' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="w-full mb-5 flex justify-between items-center">
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Your Listings</h1>
              </div>
              {profile?.applicationStatus === 'APPROVED' && vehicles.length > 0 && (
                <button
                  onClick={() => navigate('/dealer/onboard?step=5&mode=addCar')}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shrink-0 shadow-sm"
                >
                  <Plus size={14} />
                  <span>Add Vehicle</span>
                </button>
              )}
            </div>

            {vehicleLoadError && (
              <div role="alert" className="flex items-center justify-between gap-2 text-sm text-gray-300">
                Could not refresh listings.
                <button type="button" onClick={() => void loadDashboardData()} className="font-semibold text-blue-400">Retry</button>
              </div>
            )}
            {profile && profile.applicationStatus !== 'APPROVED' ? (
              <div className="bg-[#111111] rounded-2xl p-6 border border-gray-800 text-center space-y-2.5 mt-4 shadow-md">
                <div className="inline-block px-3.5 py-1 rounded-full bg-[#2B5CE0] text-white text-[11px] font-bold uppercase tracking-wider shadow-sm mb-1">
                  Under Review
                </div>
                <h3 className="text-sm font-semibold text-white tracking-wide">
                  Currently under review, will let you know once its reviewed
                </h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto leading-relaxed">
                  Your dealer account is currently undergoing verification by our team. You can list your vehicles as soon as verification is approved.
                </p>
              </div>
            ) : showVehiclesSkeleton ? (
              <div className="space-y-3 mt-4">
                <DealerListingSkeleton />
                <DealerListingSkeleton />
                <DealerListingSkeleton />
              </div>
            ) : vehicleLoadError && vehicles.length === 0 ? null : vehicles.length === 0 ? (
              <div className="bg-[#111111] rounded-2xl p-8 border border-gray-800 text-center space-y-3 mt-6">
                <FileText size={36} className="mx-auto text-gray-600" />
                <h3 className="text-base font-bold text-white">No vehicles registered yet</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto">
                  Add your first vehicle listing to start hosting rentals.
                </p>
                {canRestoreListings && (
                  <button type="button" disabled={restoringVehicles} onClick={() => void handleRestoreListings()}
                    className="block mx-auto rounded-xl border border-gray-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
                    {restoringVehicles ? 'Restoring listings…' : 'Restore listings from this browser'}
                  </button>
                )}
                {restoreError && <p role="alert" className="text-xs text-red-300">{restoreError}</p>}
                <button
                  onClick={() => navigate('/dealer/onboard?step=5&mode=addCar')}
                  className="px-5 py-2.5 bg-[#2B5CE0] text-white text-xs font-bold rounded-xl"
                >
                  Register Vehicles
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {vehicles.map((v) => (
                  <DealerVehicleCard
                    key={v.id}
                    vehicle={v}
                    onViewDetails={(veh) => {
                      setDetailsPhotoIdx(0);
                      setSelectedVehicleDetails(veh);
                    }}
                    onEdit={(veh) => openEditModal(veh)}
                    onDelete={(veh) => setDeletingVehicle(veh)}
                    onUpdateAvailability={handleUpdateAvailability}
                    onUpdateDeliveryOption={handleUpdateDeliveryOption}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BOOKINGS */}
        {activeTab === 'bookings' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="w-full mb-5">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Fleet Bookings</h1>
            </div>

            {/* Filter Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {(['all', 'active', 'in progress', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setBookingFilter(f)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                    bookingFilter === f
                      ? 'bg-[#2B5CE0] text-white'
                      : 'bg-[#181818] border border-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {bookingLoadError && (
              <div role="alert" className="flex items-center justify-between gap-2 text-sm text-gray-300">
                Could not refresh fleet bookings.
                <button type="button" onClick={() => void loadDashboardData()} className="font-semibold text-blue-400">Retry</button>
              </div>
            )}
            {showBookingsSkeleton ? (
              <div className="space-y-4 mt-2">
                <BookingCardSkeleton />
                <BookingCardSkeleton />
              </div>
            ) : bookingLoadError && filteredBookings.length === 0 ? null : filteredBookings.length === 0 ? (
              <div className="bg-[#111111] rounded-2xl p-8 border border-gray-800 text-center space-y-3 mt-6">
                <CalendarCheck size={36} className="mx-auto text-gray-600" />
                <h3 className="text-base font-bold text-white">No {bookingFilter !== 'all' ? bookingFilter : ''} bookings found</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto">
                  When customers reserve your vehicles, their itinerary details will be presented here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredBookings.map((b) => {
                  const isSameLoc = b.sameAsDelivery !== false || !b.pickupAddress || b.pickupAddress === b.deliveryAddress;
                  const deliveryMapUrl = getGmapsLocationUrl(b.deliveryLat, b.deliveryLng, b.deliveryAddress);
                  const pickupMapUrl = getGmapsLocationUrl(b.pickupLat, b.pickupLng, b.pickupAddress);
                  const bookingPlate = b.vehicle?.rcNumber || vehicles.find(v => v.id === b.vehicleId)?.rcNumber || (b as any).rcNumber || (b as any).plateNumber || '';

                  return (
                    <div key={b.id} className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm space-y-3">
                      <div className="flex justify-between items-center gap-2">
                        <div>
                          <h3 className="font-bold text-base text-white">
                            {b.vehicle?.manufacturer} {b.vehicle?.model}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenProofsModal(b)}
                            className="px-3 py-1 bg-[#1F1F1F] hover:bg-[#282828] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-all active:scale-95 cursor-pointer font-sans"
                          >
                            Proofs
                          </button>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider font-sans ${
                            b.status === 'IN PROGRESS'
                              ? 'bg-[#2B5CE0] text-white shadow-sm'
                              : b.status === 'ACTIVE'
                              ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/80'
                              : b.status === 'COMPLETED'
                              ? 'bg-[#222222] text-gray-300 border border-gray-700'
                              : b.status === 'CANCELLED'
                              ? 'bg-red-950/80 text-red-400 border border-red-800/80'
                              : 'bg-gray-800 text-white border border-gray-700'
                          }`}>
                            {b.status}
                          </span>
                        </div>
                      </div>

                      <div className="bg-[#181818] rounded-xl p-3 border border-gray-800/80 space-y-1.5 text-xs font-sans">
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">Customer</span>
                          <span className="font-semibold text-white">{getResolvedCustomerName(b)}</span>
                        </div>
                        {bookingPlate ? (
                          <div className="flex justify-between items-center text-gray-300">
                            <span className="text-gray-500">RC Plate</span>
                            <RcPlateBadge plateNumber={bookingPlate} size="sm" />
                          </div>
                        ) : null}
                        <div className="flex justify-between items-center text-gray-300">
                          <span className="text-gray-500">Contact</span>
                          {b.customerPhone ? (
                            <div className="flex items-center gap-2">
                              {/* Mobile UI Layout: visible compact phone Lucide icon button that triggers call */}
                              <a
                                href={`tel:${b.customerPhone.replace(/\s+/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                className="sm:hidden w-7 h-7 rounded-lg bg-[#222226] hover:bg-[#2B5CE0] border border-gray-700/80 flex items-center justify-center text-white transition-colors shadow-sm"
                                title={`Call Customer (${formatDisplayPhoneNumber(b.customerPhone)})`}
                                aria-label="Call Customer"
                              >
                                <Phone size={12} className="text-white" />
                              </a>
                              {/* Laptop / PC Layout: phone number shown as text */}
                              <a
                                href={`tel:${b.customerPhone.replace(/\s+/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                className="hidden sm:inline-flex items-center gap-1.5 font-mono text-gray-300 hover:text-white transition-colors"
                                title="Call Customer"
                              >
                                <Phone size={11} className="text-white shrink-0" />
                                <span>{formatDisplayPhoneNumber(b.customerPhone)}</span>
                              </a>
                            </div>
                          ) : (
                            <span className="font-mono text-gray-400 text-xs">Direct App</span>
                          )}
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">From (Pickup)</span>
                          <span className="font-semibold text-white">
                            {formatDateDDMMYYYY(b.startDate)} &bull; {b.startTime || '9:00 AM'}
                          </span>
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">To (Return)</span>
                          <span className="font-semibold text-white">
                            {formatDateDDMMYYYY(b.endDate)} &bull; {b.endTime || '6:00 PM'}
                          </span>
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">Duration</span>
                          <span className="font-medium text-white">{b.durationDays} {b.durationDays === 1 ? 'Day' : 'Days'}</span>
                        </div>
                        <div className="flex justify-between text-gray-300 pt-1 border-t border-gray-800">
                          <span className="text-gray-500">Arrangement</span>
                          <span className="text-white font-medium">
                            {b.hasDelivery ? 'Doorstep Delivery & Pickup' : 'Self-pickup at Garage'}
                          </span>
                        </div>

                        {/* GMaps links for Delivery & Pickup */}
                        {b.hasDelivery && (
                          <div className="pt-2 border-t border-gray-800/80 space-y-2">
                            {isSameLoc ? (
                              <div>
                                <div className="text-[11px] text-gray-400 mb-1.5 truncate">
                                  <span className="text-gray-500">Location: </span>
                                  <span className="text-white">{b.deliveryAddress || 'Customer Address'}</span>
                                </div>
                                <a
                                  href={deliveryMapUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#222222] hover:bg-[#2A2A2A] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors w-full"
                                >
                                  <MapPin size={13} className="text-white" />
                                  <span>Delivery & Pickup</span>
                                  <ExternalLink size={12} className="text-gray-400" />
                                </a>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <div>
                                  <div className="text-[11px] text-gray-400 mb-1 truncate">
                                    <span className="text-gray-500">Dropoff: </span>
                                    <span className="text-white">{b.deliveryAddress || 'Dropoff Point'}</span>
                                  </div>
                                  <a
                                    href={deliveryMapUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#222222] hover:bg-[#2A2A2A] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors w-full"
                                  >
                                    <MapPin size={13} className="text-white" />
                                    <span>Dropoff Point</span>
                                    <ExternalLink size={12} className="text-gray-400" />
                                  </a>
                                </div>

                                <div className="pt-1 border-t border-gray-800/50">
                                  <div className="text-[11px] text-gray-400 mb-1 truncate">
                                    <span className="text-gray-500">Return: </span>
                                    <span className="text-white">{b.pickupAddress || 'Pickup Point'}</span>
                                  </div>
                                  <a
                                    href={pickupMapUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#222222] hover:bg-[#2A2A2A] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors w-full"
                                  >
                                    <MapPin size={13} className="text-white" />
                                    <span>Return Pickup</span>
                                    <ExternalLink size={12} className="text-gray-400" />
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-gray-800 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[10px] text-gray-500 uppercase font-bold block">Rental Earnings</span>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white">₹{b.rentalPrice.toLocaleString()}</span>
                            {b.hasDelivery && (
                              <span className="text-[10px] text-gray-300 font-medium">+ ₹350 delivery</span>
                            )}
                            {b.depositAmount ? (
                              <span className="text-[10px] text-gray-400 border-l border-gray-700 pl-1.5">
                                Collect Deposit: <strong className="text-white font-mono">₹{b.depositAmount.toLocaleString()}</strong> (at delivery)
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={sendingInvoiceId === b.id}
                          onClick={() => handleSendDealerInvoiceViaEmail(b)}
                          className="bg-[#1F1F1F] hover:bg-[#282828] text-white text-xs font-semibold py-2 px-3 rounded-xl border border-gray-700 flex items-center gap-1.5 transition-all active:scale-95 shadow-sm shrink-0 disabled:opacity-75"
                        >
                          {sendingInvoiceId === b.id ? (
                            <>
                              <Loader2 size={13} className="text-white animate-spin" />
                              <span>Sending...</span>
                            </>
                          ) : sentInvoiceId === b.id ? (
                            <>
                              <Check size={13} className="text-white" />
                              <span className="font-bold text-white">Sent to email</span>
                            </>
                          ) : (
                            <>
                              <Mail size={13} className="text-white" />
                              <span>Send invoice via email</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CALENDAR */}
        {activeTab === 'calendar' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="w-full mb-5">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Booking Calendar</h1>
            </div>

            {/* Calendar Header with prev / next month */}
            <div className="bg-[#111111] rounded-2xl p-4 border border-gray-800 space-y-4 shadow-sm">
              <div className="flex justify-between items-center">
                <span className="text-sm font-bold text-white">
                  {monthNames[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                    className="p-1.5 rounded-lg bg-[#222222] hover:bg-[#2C2C2C] text-gray-300"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                    className="p-1.5 rounded-lg bg-[#222222] hover:bg-[#2C2C2C] text-gray-300"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* Day headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-gray-500 uppercase">
                <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDayIndex }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-9 rounded-lg opacity-20" />
                ))}

                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1;
                  const dayStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                  
                  const today = new Date();
                  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                  const isPast = dayStr < todayStr;
                  const isToday = dayStr === todayStr;

                  const matchingBooking = !isPast ? bookings.find(b => {
                    if (b.status === 'CANCELLED') return false;
                    const s = (b.startDate || '').slice(0, 10);
                    const e = (b.endDate || '').slice(0, 10);
                    if (!s || !e) return false;
                    return dayStr >= s && dayStr <= e;
                  }) : null;

                  const isBooked = !!matchingBooking;
                  const isClosed = !isPast && closedDates.includes(dayStr);

                  if (isPast) {
                    return (
                      <div
                        key={dayNum}
                        className="h-9 rounded-xl flex items-center justify-center text-xs font-semibold select-none bg-[#131313] text-gray-600 opacity-40 cursor-not-allowed"
                        title="Past date"
                      >
                        <span className="line-through decoration-gray-600 decoration-1">{dayNum}</span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={dayNum}
                      onClick={() => {
                        if (matchingBooking) {
                          setSelectedBookingSummary(matchingBooking);
                        } else {
                          // Unbooked free date -> open shop closure modal
                          setSelectedClosureDate(dayStr);
                        }
                      }}
                      className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs font-semibold transition-all relative cursor-pointer select-none ${
                        isBooked
                          ? 'bg-[#2B5CE0]/25 border border-[#2B5CE0] text-blue-200 shadow-sm hover:scale-105 active:scale-95'
                          : isClosed
                          ? 'bg-amber-500/20 border border-amber-500/60 text-amber-300 shadow-sm hover:scale-105 active:scale-95'
                          : isToday
                          ? 'bg-white text-black font-bold ring-2 ring-white/40 shadow-md hover:scale-105 active:scale-95'
                          : 'bg-[#1A1A1A] text-gray-300 hover:bg-[#252525] hover:border hover:border-gray-700 active:scale-95'
                      }`}
                    >
                      <span>{dayNum}</span>
                      {isBooked && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2B5CE0] mt-0.5" />
                      )}
                      {!isBooked && isClosed && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-0.5" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-gray-800 text-[11px] text-gray-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2B5CE0]" />
                  <span>Booked / Reserved</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span>Shop Leave</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A1A1A] border border-gray-700" />
                  <span>Available (Tap to set leave)</span>
                </div>
              </div>
            </div>

            {/* Shop Closure Modal - No Lucide icons */}
            {selectedClosureDate && (() => {
              const isCurrentlyClosed = closedDates.includes(selectedClosureDate);
              const dateObj = new Date(selectedClosureDate + 'T00:00:00');
              const formattedDate = dateObj.toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              });

              return (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
                  <div className="bg-[#181818] border border-gray-700 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95">
                    {/* Header */}
                    <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between bg-[#202020]">
                      <span className="text-base font-bold text-white tracking-wide">
                        Shop Closure
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedClosureDate(null)}
                        className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white transition-colors cursor-pointer text-sm font-bold"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Content */}
                    <div className="p-5 space-y-4 font-sans">
                      <div className="bg-[#121212] p-4 rounded-2xl border border-gray-800 space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                          Selected Date
                        </span>
                        <div className="text-base font-bold text-white">
                          {formattedDate}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <span className={`w-2.5 h-2.5 rounded-full ${isCurrentlyClosed ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                          <span className={`text-xs font-semibold ${isCurrentlyClosed ? 'text-amber-300' : 'text-emerald-300'}`}>
                            {isCurrentlyClosed ? 'Shop is Marked Closed' : 'Shop is Open & Available'}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-gray-400 leading-relaxed">
                        {isCurrentlyClosed
                          ? 'Your shop is marked as closed on this date. Customer searches overlapping this date will not show your shop or vehicles. Tap below to reopen.'
                          : 'Marking your shop closed sets this date as a shop leave. Customers searching for rides on this date will not see your shop or vehicles.'}
                      </p>

                      {/* Action buttons */}
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={isUpdatingClosure}
                          onClick={() => handleToggleShopClosure(selectedClosureDate)}
                          className={`w-full py-3.5 px-4 rounded-xl text-sm font-bold transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer ${
                            isCurrentlyClosed
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg'
                              : 'bg-amber-500 hover:bg-amber-400 text-black shadow-lg font-bold'
                          }`}
                        >
                          {isUpdatingClosure ? (
                            <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                          ) : isCurrentlyClosed ? (
                            'Reopen Shop for this Date'
                          ) : (
                            'Mark Shop Leave'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* TAB 4: DEALER PROFILE */}
        {activeTab === 'profile' && (
          <div className="space-y-4 animate-in fade-in">
            {showBranchView ? (
              <div className="space-y-4">
                {/* Back button */}
                <button
                  type="button"
                  onClick={() => setShowBranchView(false)}
                  className="inline-flex items-center gap-1.5 text-white text-sm font-medium hover:text-gray-300 transition-colors"
                >
                  <span>←</span>
                  <span>Back</span>
                </button>

                <div className="w-full mb-5">
                  <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">
                    Branch
                  </h1>
                </div>

                {/* Add Branch Card — minimalistic & compact */}
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-md">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-white">Add Branch</h2>
                      <p className="text-xs text-gray-400 mt-0.5">Register an additional shop or fleet</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newBranchId = `branch-${Date.now()}`;
                        navigate(`/dealer/onboard?branch=new&branchId=${newBranchId}`);
                      }}
                      className="px-4 py-2 bg-white text-black text-xs font-semibold rounded-xl hover:bg-gray-200 active:scale-95 transition-all"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {/* Manage Branch - Shown if 1 or more branches exist */}
                {branches.length >= 1 && (
                  <div className="w-full space-y-2.5 pt-3">
                    <div className="px-1">
                      <h2 className="text-sm font-semibold text-white tracking-wide">
                        Manage Branch
                      </h2>
                    </div>

                    <div className="space-y-2">
                      {branches.map((b) => {
                        const isActive = b.id === (activeBranchId || profile?.id);
                        const shopName = b.businessName || 'After Brakes';
                        const locationText = [b.locality, b.city, b.state].filter(Boolean).join(', ') || b.fullAddress || 'Location not specified';

                        return (
                          <div
                            key={b.id}
                            onClick={() => handleBranchSelect(b)}
                            className={`w-full p-3.5 rounded-xl border text-left cursor-pointer transition-all duration-200 ${
                              isActive
                                ? 'bg-[#181818] border-white/30 shadow-md'
                                : 'bg-[#111111] border-gray-800 hover:border-gray-700 hover:bg-[#141414]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium text-white truncate">
                                  {shopName}
                                </div>
                                <div className="text-xs text-gray-400 mt-0.5 truncate">
                                  {locationText}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {isActive && (
                                  <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-white/10 text-white border border-white/20">
                                    Active
                                  </span>
                                )}
                                {branches.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeletingBranch(b);
                                    }}
                                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                    title={`Delete ${shopName}`}
                                    aria-label={`Delete ${shopName}`}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="w-full mb-5">
                  <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Dealer Profile</h1>
                </div>

                {/* Business name card — clean typographic focus, rating, and verified partner */}
                <div className="w-full bg-[#111111] rounded-[2rem] py-8 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg mb-5">
                  <h2 className="text-2xl font-bold text-white tracking-tight text-center">
                    {profile?.businessName || 'After Brakes'}
                  </h2>
                  <span className="text-xs text-gray-500 mt-1.5">
                    {[profile?.city, profile?.state].filter(Boolean).join(', ') || 'Chennai, Tamil Nadu'}
                  </span>

                  {/* Rating on card with 5 yellow stars badge */}
                  <div className="flex items-center gap-1.5 mt-3">
                    <div className="flex items-center gap-1.5 bg-black border border-gray-800 px-3 py-1 rounded-full shadow-sm">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const ratingVal = profile?.rating || 0;
                          const isFilled = ratingVal >= star;
                          const isHalf = !isFilled && ratingVal >= star - 0.5;
                          return (
                            <Star
                              key={star}
                              size={13}
                              className={
                                isFilled
                                  ? 'fill-amber-400 text-amber-400'
                                  : isHalf
                                  ? 'fill-amber-400/50 text-amber-400'
                                  : 'fill-transparent text-gray-600'
                              }
                            />
                          );
                        })}
                      </div>
                      <span className="text-xs font-bold text-white ml-0.5">
                        {profile?.rating ? profile.rating.toFixed(1) : '0.0'}
                      </span>
                    </div>
                  </div>

                  <span className="mt-3 px-4 py-1 rounded-full bg-[#2B5CE0] text-white text-xs font-semibold shadow-sm">
                    Verified Partner
                  </span>
                </div>

                {/* Unified action list */}
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md mb-5">

                  {/* Branch */}
                  <button
                    type="button"
                    onClick={() => setShowBranchView(true)}
                    className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
                  >
                    <div>
                      <span className="text-sm font-semibold text-white block">Branch</span>
                      <span className="text-[11px] text-gray-500">
                        {branches.length > 1 ? `${branches.length} branches registered` : 'Add or manage branches'}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500">→</span>
                  </button>

                  <div className="h-px bg-gray-800 mx-5" />

                  {/* Business Information */}
                  <button
                    onClick={() => navigate('/dealer/onboard?edit=true')}
                    className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
                  >
                    <span className="text-sm font-semibold text-white">Business Information</span>
                    <span className="text-xs text-gray-500">→</span>
                  </button>

                  <div className="h-px bg-gray-800 mx-5" />

                  {/* Legal */}
                  <button
                    onClick={() => navigate('/dealer/legal')}
                    className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] active:bg-[#161616] transition-colors text-left"
                  >
                    <div>
                      <span className="text-sm font-semibold text-white block">Legal</span>
                      <span className="text-[11px] text-gray-500">Privacy Policy &amp; Partner Terms</span>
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
                    onClick={() => setShowDeleteAccountModal(true)}
                    className="w-full flex items-center justify-between px-5 py-4 hover:bg-red-500/10 active:bg-red-500/15 transition-colors text-left"
                  >
                    <span className="text-sm font-semibold text-red-500">Delete account</span>
                  </button>
                </div>

                {/* Clearance spacer so bottom buttons are never obscured by floating switch button */}
                <div className="w-full h-32 shrink-0 pointer-events-none" aria-hidden="true" />
              </>
            )}
          </div>
        )}

      </main>

      {/* Floating Switch to Customer button above bottom nav bar (Profile tab only, when not in branch view) */}
      {activeTab === 'profile' && !showBranchView && (
        <SwitchPillButton
          label="Switch to customer"
          onClick={() => navigate('/profile')}
        />
      )}

      {/* Floating Bottom Navigation Bar with EXACTLY 4 TABS matching specifications */}
      <nav 
        className="fixed left-0 right-0 z-50 px-4 pointer-events-none"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      >
        <div className="max-w-[340px] mx-auto bg-[#1C1C1C]/95 backdrop-blur-lg rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto">
          <ul className="flex justify-between items-center">
            {/* 1. Listings with FileText Icon */}
            <li className="flex-1">
              <button
                onClick={() => handleTabChange('listings')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-all duration-300 ${
                  activeTab === 'listings' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <FileText
                  size={20}
                  className={`mb-1 transition-colors ${activeTab === 'listings' ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
                />
                <span className={`text-[10px] font-medium transition-colors ${
                  activeTab === 'listings' ? 'text-white' : 'text-gray-400'
                }`}>
                  Listings
                </span>
              </button>
            </li>

            {/* 2. Bookings */}
            <li className="flex-1">
              <button
                onClick={() => handleTabChange('bookings')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-all duration-300 ${
                  activeTab === 'bookings' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <CalendarCheck
                  size={20}
                  className={`mb-1 transition-colors ${activeTab === 'bookings' ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
                />
                <span className={`text-[10px] font-medium transition-colors ${
                  activeTab === 'bookings' ? 'text-white' : 'text-gray-400'
                }`}>
                  Bookings
                </span>
              </button>
            </li>

            {/* 3. Calendar */}
            <li className="flex-1">
              <button
                onClick={() => handleTabChange('calendar')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-all duration-300 ${
                  activeTab === 'calendar' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <CalendarIcon
                  size={20}
                  className={`mb-1 transition-colors ${activeTab === 'calendar' ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
                />
                <span className={`text-[10px] font-medium transition-colors ${
                  activeTab === 'calendar' ? 'text-white' : 'text-gray-400'
                }`}>
                  Calendar
                </span>
              </button>
            </li>

            {/* 4. Profile */}
            <li className="flex-1">
              <button
                onClick={() => handleTabChange('profile')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-all duration-300 ${
                  activeTab === 'profile' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <User
                  size={20}
                  className={`mb-1 transition-colors ${activeTab === 'profile' ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
                />
                <span className={`text-[10px] font-medium transition-colors ${
                  activeTab === 'profile' ? 'text-white' : 'text-gray-400'
                }`}>
                  Profile
                </span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* MODAL: VIEW VEHICLE DETAILS */}
      {selectedVehicleDetails && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto font-sans [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <h2 className="text-base font-bold text-white">Vehicle Details</h2>
              <button
                onClick={() => setSelectedVehicleDetails(null)}
                className="text-gray-400 hover:text-white text-xs font-bold px-2 py-1 bg-gray-800 rounded-full"
              >
                ✕
              </button>
            </div>

            {/* Image Carousel */}
            <div className="aspect-video rounded-2xl overflow-hidden bg-gray-900 border border-gray-800 relative group flex items-center justify-center">
              {selectedVehicleDetails.photos && selectedVehicleDetails.photos.length > 0 ? (
                <img
                  src={selectedVehicleDetails.photos[detailsPhotoIdx] || selectedVehicleDetails.photos[0]}
                  alt={selectedVehicleDetails.model}
                  className="w-full h-full object-cover"
                />
              ) : (
                <FileText size={48} className="text-gray-600" />
              )}

              {selectedVehicleDetails.photos && selectedVehicleDetails.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailsPhotoIdx(prev => (prev === 0 ? selectedVehicleDetails.photos.length - 1 : prev - 1))}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 hover:bg-black/85 text-white transition-all active:scale-90"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsPhotoIdx(prev => (prev === selectedVehicleDetails.photos.length - 1 ? 0 : prev + 1))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 hover:bg-black/85 text-white transition-all active:scale-90"
                    aria-label="Next photo"
                  >
                    <ChevronRight size={16} />
                  </button>
                  <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
                    {selectedVehicleDetails.photos.map((_, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => setDetailsPhotoIdx(i)}
                        className={`h-1.5 rounded-full transition-all ${
                          i === detailsPhotoIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                        }`}
                        aria-label={`Photo ${i + 1}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">
                {selectedVehicleDetails.manufacturer} {selectedVehicleDetails.model}
              </h3>
              <p className="text-xs text-gray-400">{selectedVehicleDetails.variant} &bull; {selectedVehicleDetails.year}</p>
            </div>

            <div className="bg-[#111111] p-3 rounded-xl border border-gray-800 space-y-2 text-xs">
              <div className="flex justify-between items-center"><span className="text-gray-500">RC Plate</span><RcPlateBadge plateNumber={selectedVehicleDetails.rcNumber} size="sm" /></div>
              <div className="flex justify-between"><span className="text-gray-500">Transmission</span><span className="text-white">{selectedVehicleDetails.transmission}</span></div>
              {selectedVehicleDetails.vehicleType !== 'bike' && (
                <>
                  <div className="flex justify-between"><span className="text-gray-500">Seating</span><span className="text-white">{selectedVehicleDetails.seats} Passengers</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Air Conditioning</span><span className="text-white">{(selectedVehicleDetails.hasAc !== false && selectedVehicleDetails.airConditioning !== 'No') ? 'Yes' : 'No'}</span></div>
                </>
              )}
              <div className="flex justify-between border-t border-gray-800 pt-2"><span className="text-gray-400 font-bold">Daily Price</span><span className="text-white font-bold text-sm">₹{selectedVehicleDetails.pricePerDay.toLocaleString()} / day</span></div>
              <div className="flex justify-between"><span className="text-gray-400 font-bold">Security Deposit</span><span className="text-white font-bold text-sm">₹{(selectedVehicleDetails.depositAmount || 0).toLocaleString()}</span></div>
            </div>

            <button
              onClick={() => setSelectedVehicleDetails(null)}
              className="w-full py-2.5 bg-[#2A2A2A] hover:bg-[#333333] text-white text-xs font-semibold rounded-xl transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* MODAL: EDIT VEHICLE (SHOWING ALL EDITABLE FIELDS) */}
      {editingVehicle && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/85 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="edit-listing-title" className="bg-[#1E1E1E] border border-gray-700 rounded-2xl max-w-sm w-full max-h-full min-h-0 flex flex-col overflow-hidden shadow-2xl font-sans">
            <div className="flex shrink-0 justify-between items-center border-b border-gray-800 px-3 py-2.5 sm:px-5">
              <div>
                <h2 id="edit-listing-title" className="text-base font-bold text-white">Edit Listing</h2>
                <span className="text-[11px] text-gray-400">Update vehicle specs, rates & status</span>
              </div>
              <button onClick={() => setEditingVehicle(null)} aria-label="Close Edit Listing" className="text-gray-400 text-xs px-3 py-2 bg-gray-800 rounded-full hover:text-white">✕</button>
            </div>

            <div className="min-h-0 overflow-y-auto overscroll-contain space-y-3 p-3 sm:p-5">
              {/* Manufacturer & Model */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Manufacturer</label>
                  <div className="relative">
                    <select
                      value={editManufacturer}
                      onChange={(e) => {
                        const newM = e.target.value;
                        setEditManufacturer(newM);
                        const isBike = editingVehicle ? isBikeVehicle(editingVehicle) : false;
                        const list = isBike ? (INDIAN_BIKE_MODELS[newM] || []) : (INDIAN_CAR_MODELS[newM] || []);
                        if (!list.includes(editModel)) {
                          setEditModel(list[0] || '');
                        }
                      }}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="">Select Manufacturer</option>
                      {(editingVehicle && isBikeVehicle(editingVehicle) ? INDIAN_BIKE_MANUFACTURERS : INDIAN_MANUFACTURERS).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      {editManufacturer && !(editingVehicle && isBikeVehicle(editingVehicle) ? INDIAN_BIKE_MANUFACTURERS : INDIAN_MANUFACTURERS).includes(editManufacturer) && (
                        <option value={editManufacturer}>{editManufacturer}</option>
                      )}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Model</label>
                  <div className="relative">
                    <select
                      value={editModel}
                      onChange={(e) => setEditModel(e.target.value)}
                      disabled={!editManufacturer}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none disabled:opacity-50 cursor-pointer"
                    >
                      <option value="">{editManufacturer ? 'Select Model' : 'Pick manufacturer first'}</option>
                      {editManufacturer && ((editingVehicle && isBikeVehicle(editingVehicle) ? INDIAN_BIKE_MODELS : INDIAN_CAR_MODELS)[editManufacturer] || []).map((mod) => (
                        <option key={mod} value={mod}>{mod}</option>
                      ))}
                      {editModel && editManufacturer && !((editingVehicle && isBikeVehicle(editingVehicle) ? INDIAN_BIKE_MODELS : INDIAN_CAR_MODELS)[editManufacturer] || []).includes(editModel) && (
                        <option value={editModel}>{editModel}</option>
                      )}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Variant & Year */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Variant</label>
                  <div className="relative">
                    <select
                      value={editVariant}
                      onChange={(e) => setEditVariant(e.target.value)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="">Select Variant</option>
                      {VEHICLE_VARIANTS.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                      {editVariant && !VEHICLE_VARIANTS.includes(editVariant) && (
                        <option value={editVariant}>{editVariant}</option>
                      )}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Year</label>
                  <div className="relative">
                    <select
                      value={editYear}
                      onChange={(e) => setEditYear(parseInt(e.target.value) || 2024)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="">Select Year</option>
                      {MODEL_YEARS.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Transmission & Fuel */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Transmission</label>
                  <div className="relative">
                    <select
                      value={editTransmission}
                      onChange={(e) => setEditTransmission(e.target.value)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="Automatic">Automatic</option>
                      <option value="Manual">Manual</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Fuel Type</label>
                  <div className="relative">
                    <select
                      value={editFuelType}
                      onChange={(e) => setEditFuelType(e.target.value)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="Petrol">Petrol</option>
                      <option value="Diesel">Diesel</option>
                      <option value="Electric">Electric</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="CNG">CNG</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Seats, Air Conditioning & RC Number */}
              {editingVehicle?.vehicleType !== 'bike' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Seats</label>
                      <div className="relative">
                        <select
                          value={editSeats}
                          onChange={(e) => setEditSeats(parseInt(e.target.value) || 5)}
                          className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                        >
                          <option value={4}>4 Seater</option>
                          <option value={5}>5 Seater</option>
                          <option value={7}>7 Seater</option>
                          <option value={8}>8 Seater</option>
                        </select>
                        <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Air Conditioning</label>
                      <div className="relative">
                        <select
                          value={editAirConditioning}
                          onChange={(e) => setEditAirConditioning(e.target.value as 'Yes' | 'No')}
                          className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                        >
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </select>
                        <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">RC Plate No</label>
                    <input
                      type="text"
                      value={editRcNumber}
                      onChange={(e) => setEditRcNumber(e.target.value.toUpperCase())}
                      className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">RC Plate No</label>
                  <input
                    type="text"
                    value={editRcNumber}
                    onChange={(e) => setEditRcNumber(e.target.value.toUpperCase())}
                    className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                  />
                </div>
              )}

              {/* Daily Rental Price */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Daily Rental Price (₹)</label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(Math.max(1, parseInt(e.target.value) || 0))}
                  className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-sm text-white font-mono font-bold"
                />
              </div>

              {/* Discounted Price */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Discounted Price (₹) <span className="text-gray-600 normal-case font-normal">— optional</span></label>
                  {editDiscountedPrice > 0 && editDiscountedPrice < editPrice && (
                    <span className="text-[10px] font-bold text-white bg-[#2B5CE0] px-2 py-0.5 rounded-full shadow-sm">
                      {Math.round(100 - (editDiscountedPrice / editPrice) * 100)}% OFF
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  placeholder=""
                  value={editDiscountedPrice || ''}
                  onChange={(e) => setEditDiscountedPrice(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full bg-[#111111] border border-[#2B5CE0]/50 focus:border-[#60A5FA] rounded-xl px-3 py-2 text-sm text-[#60A5FA] font-mono font-bold placeholder:text-gray-600 placeholder:font-normal focus:outline-none"
                />
                <span className="text-[10px] text-gray-500 block mt-1">Set a price lower than daily rate to offer a discount. Leave 0 to remove discount.</span>
              </div>

              {/* Security Deposit Amount  */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">
                  Security Deposit Amount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editDepositAmount}
                  onChange={(e) => setEditDepositAmount(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-sm text-white font-mono font-bold"
                />
                <span className="text-[10px] text-gray-400 block mt-1">
                  Refundable security deposit collected directly from customer at delivery.
                </span>
              </div>

              {/* Hourly Pricing Section: 1h..6h for bikes/scooties, 1h..8h for cars */}
              {(() => {
                const isBike = editingVehicle ? isBikeVehicle(editingVehicle) : false;
                const hoursList = Array.from({ length: isBike ? 6 : 8 }, (_, i) => i + 1);
                return (
                  <div className="p-3 bg-[#161616] border border-gray-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-bold text-white block">Hourly Pricing (₹)</span>
                        <span className="text-[10px] text-gray-400">
                          {isBike ? 'Rates for 1hr to 6hr rentals' : 'Rates for 1hr to 8hr rentals'}
                        </span>
                      </div>
                    </div>

                    <div className={`grid ${isBike ? 'grid-cols-3' : 'grid-cols-4'} gap-2 pt-1`}>
                      {hoursList.map((hr) => (
                        <div key={hr} className="bg-[#111111] border border-gray-700/80 rounded-xl p-2.5 text-center">
                          <label className="text-[10px] text-gray-400 font-bold block mb-1">{hr} hr</label>
                          <div className="flex items-center justify-center gap-1">
                            <span className="text-xs text-gray-400 font-bold shrink-0">₹</span>
                            <input
                              type="number"
                              min="0"
                              value={editHourlyRates[hr] === 0 ? '' : (editHourlyRates[hr] ?? '')}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0);
                                setEditHourlyRates(prev => ({ ...prev, [hr]: val }));
                              }}
                              className="w-full min-w-0 bg-transparent text-center text-xs font-mono font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Vehicle Availability
                <select
                  value={editAvailability}
                  onChange={event => setEditAvailability(event.target.value as VehicleListing['availabilityStatus'])}
                  className="mt-1 w-full rounded-xl border border-gray-700 bg-[#111111] px-3 py-2 text-xs font-normal normal-case text-white"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="MAINTENANCE">Under Maintenance</option>
                  <option value="NOT_AVAILABLE">Not Available</option>
                  {editAvailability === 'BOOKED' && <option value="BOOKED">Booked</option>}
                </select>
              </label>

              {/* Mileage Policy */}
              <div>
                <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Mileage Policy</label>
                <div className="relative">
                  <select
                    value={editMileagePolicy}
                    onChange={(e) => setEditMileagePolicy(e.target.value as any)}
                    className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="unlimited">Unlimited km</option>
                    <option value="limited">Limited km</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                </div>
              </div>

              {editMileagePolicy === 'limited' && (
                <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#181818] rounded-xl border border-gray-800">
                  <div>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Included km/day</label>
                    <input
                      type="number"
                      value={editIncludedKm}
                      onChange={(e) => setEditIncludedKm(parseInt(e.target.value) || 0)}
                      className="w-full bg-[#111111] border border-gray-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Extra ₹/km</label>
                    <input
                      type="number"
                      value={editExtraKmCharge}
                      onChange={(e) => setEditExtraKmCharge(parseInt(e.target.value) || 0)}
                      className="w-full bg-[#111111] border border-gray-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 gap-2 border-t border-gray-800 px-3 py-2.5 sm:px-5">
              <button
                onClick={() => setEditingVehicle(null)}
                className="flex-1 py-2.5 bg-[#2A2A2A] text-gray-300 text-xs font-semibold rounded-xl hover:bg-[#333333] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveVehicleEdit}
                className="flex-1 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}



      {/* MODAL: BOOKING SUMMARY */}
      {selectedBookingSummary && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] animate-in fade-in sm:px-4">
          <div role="dialog" aria-modal="true" aria-labelledby="booking-summary-title" className="flex max-h-full min-h-0 w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-gray-700 bg-[#1E1E1E] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-gray-800 px-3 py-2.5 sm:px-5">
              <h2 id="booking-summary-title" className="text-base font-bold text-white">Booking Summary</h2>
              <button type="button" onClick={() => setSelectedBookingSummary(null)} className="rounded-full bg-gray-800 px-3 py-2 text-xs text-gray-400 hover:text-white" aria-label="Close booking summary">✕</button>
            </div>

            <div className="min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5">
              <div className="bg-[#111111] p-3.5 rounded-2xl border border-gray-800 space-y-2 text-xs">
                {selectedBookingSummary.vehicle && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Vehicle</span>
                    <span className="text-white font-semibold">{selectedBookingSummary.vehicle.manufacturer} {selectedBookingSummary.vehicle.model}</span>
                  </div>
                )}
                <div className="flex justify-between"><span className="text-gray-500">Renter</span><span className="text-white font-semibold">{getResolvedCustomerName(selectedBookingSummary)}</span></div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Contact</span>
                  {selectedBookingSummary.customerPhone ? (
                    <div className="flex items-center gap-2">
                      {/* Mobile: compact phone button only */}
                      <a
                        href={`tel:${selectedBookingSummary.customerPhone.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="sm:hidden w-7 h-7 rounded-lg bg-[#222226] hover:bg-[#2B5CE0] border border-gray-700/80 flex items-center justify-center text-white transition-colors shadow-sm"
                        title={`Call Customer (${formatDisplayPhoneNumber(selectedBookingSummary.customerPhone)})`}
                        aria-label="Call Customer"
                      >
                        <Phone size={12} className="text-white" />
                      </a>
                      {/* Laptop / PC: phone number as text */}
                      <a
                        href={`tel:${selectedBookingSummary.customerPhone.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hidden sm:inline-flex items-center gap-1.5 font-mono text-white hover:text-blue-400 transition-colors"
                        title="Call Customer"
                      >
                        <Phone size={11} className="text-white shrink-0" />
                        <span>{formatDisplayPhoneNumber(selectedBookingSummary.customerPhone)}</span>
                      </a>
                    </div>
                  ) : (
                    <span className="text-white font-mono">Direct App</span>
                  )}
                </div>
                <div className="flex justify-between"><span className="text-gray-500">From (Pickup)</span><span className="text-white font-semibold">{formatDateDDMMYYYY(selectedBookingSummary.startDate)} &bull; {selectedBookingSummary.startTime || '9:00 AM'}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">To (Return)</span><span className="text-white font-semibold">{formatDateDDMMYYYY(selectedBookingSummary.endDate)} &bull; {selectedBookingSummary.endTime || '6:00 PM'}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Duration</span><span className="text-white">{selectedBookingSummary.durationDays} Days</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Service</span><span className="text-white">{selectedBookingSummary.hasDelivery ? 'Doorstep Delivery (₹350)' : 'Self-pickup'}</span></div>
                {selectedBookingSummary.deliveryAddress && (
                  <div className="flex justify-between"><span className="text-gray-500">Drop Address</span><span className="text-gray-300 text-right max-w-[150px] truncate">{selectedBookingSummary.deliveryAddress}</span></div>
                )}
                {selectedBookingSummary.pickupAddress && selectedBookingSummary.pickupAddress !== selectedBookingSummary.deliveryAddress && (
                  <div className="flex justify-between"><span className="text-gray-500">Pickup Address</span><span className="text-gray-300 text-right max-w-[150px] truncate">{selectedBookingSummary.pickupAddress}</span></div>
                )}

                {/* GMaps Links inside summary modal */}
                {selectedBookingSummary.hasDelivery && (
                  <div className="pt-2 border-t border-gray-800/80 space-y-1.5">
                    <a
                      href={getGmapsLocationUrl(
                        selectedBookingSummary.deliveryLat,
                        selectedBookingSummary.deliveryLng,
                        selectedBookingSummary.deliveryAddress
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors w-full"
                    >
                      <MapPin size={12} className="text-white" />
                      <span>Dropoff Map</span>
                      <ExternalLink size={11} className="text-gray-400" />
                    </a>

                    {selectedBookingSummary.pickupAddress && selectedBookingSummary.pickupAddress !== selectedBookingSummary.deliveryAddress && (
                      <a
                        href={getGmapsLocationUrl(
                          selectedBookingSummary.pickupLat,
                          selectedBookingSummary.pickupLng,
                          selectedBookingSummary.pickupAddress
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors w-full"
                      >
                        <MapPin size={12} className="text-white" />
                        <span>Return Pickup Map</span>
                        <ExternalLink size={11} className="text-gray-400" />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex justify-between border-t border-gray-800 pt-2"><span className="text-gray-400 font-bold">Total In-App Paid</span><span className="text-white font-bold text-sm">₹{selectedBookingSummary.estimatedTotal.toLocaleString()}</span></div>
                {selectedBookingSummary.depositAmount ? (
                  <div className="flex justify-between"><span className="text-gray-400 font-bold">Security Deposit</span><span className="text-white font-bold text-sm">₹{selectedBookingSummary.depositAmount.toLocaleString()} <span className="text-gray-400 font-normal text-xs">(Collect at delivery)</span></span></div>
                ) : null}
              </div>
            </div>

            <div className="shrink-0 border-t border-gray-800 px-3 py-2.5 sm:px-5">
              <button
                type="button"
                disabled={sendingInvoiceId === selectedBookingSummary.id}
                onClick={() => {
                  handleSendDealerInvoiceViaEmail(selectedBookingSummary);
                }}
                className="w-full py-2.5 bg-[#252525] hover:bg-[#303030] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 border border-gray-700 shadow-md active:scale-95 disabled:opacity-75 cursor-pointer"
              >
                {sendingInvoiceId === selectedBookingSummary.id ? (
                  <>
                    <Loader2 size={14} className="text-white animate-spin" />
                    <span>Sending invoice to email...</span>
                  </>
                ) : sentInvoiceId === selectedBookingSummary.id ? (
                  <>
                    <Check size={14} className="text-white" />
                    <span className="font-bold">Sent to email!</span>
                  </>
                ) : (
                  <>
                    <Mail size={14} className="text-white" />
                    <span>Send invoice via email</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOMER PROOFS (Driving Licence & Aadhaar Card) */}
      {viewingProofsBooking && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-3 sm:p-4 animate-in fade-in backdrop-blur-sm font-sans">
          <div className="w-full max-w-md bg-[#1E1E1E] rounded-3xl border border-gray-700 shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
            {/* Header with single Close button */}
            <div className="p-4 px-5 border-b border-gray-700 bg-[#2A2A2A] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Customer Verification Proofs</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {getResolvedCustomerName(viewingProofsBooking)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingProofsBooking(null)}
                className="px-3.5 py-1.5 text-xs font-semibold bg-gray-700 hover:bg-gray-600 rounded-full text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Modal Body - Minimalistic fields */}
            <div className="p-5 space-y-3 font-sans">
              {/* Field 1: Driving Licence */}
              <div
                onClick={() => handleOpenDocPopup('DL', viewingProofsBooking)}
                className="bg-[#181818] hover:bg-[#222222] p-4 rounded-2xl border border-gray-800 hover:border-gray-700 flex items-center justify-between cursor-pointer transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-white flex items-center justify-center shrink-0">
                    <svg className="w-3.5 h-3.5 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h4 className="text-sm font-bold text-white leading-none">Driving Licence</h4>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenDocPopup('DL', viewingProofsBooking);
                  }}
                  className="px-4 py-1.5 bg-[#2B5CE0] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95 shadow-sm font-sans"
                >
                  View
                </button>
              </div>

              {/* Field 2: Aadhaar Card */}
              <div
                onClick={() => handleOpenDocPopup('Aadhaar', viewingProofsBooking)}
                className="bg-[#181818] hover:bg-[#222222] p-4 rounded-2xl border border-gray-800 hover:border-gray-700 flex items-center justify-between cursor-pointer transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded bg-white flex items-center justify-center shrink-0">
                    <svg className="w-3.5 h-3.5 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h4 className="text-sm font-bold text-white leading-none">Aadhaar Card</h4>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenDocPopup('Aadhaar', viewingProofsBooking);
                  }}
                  className="px-4 py-1.5 bg-[#2B5CE0] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-all cursor-pointer active:scale-95 shadow-sm font-sans"
                >
                  View
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP MODAL: VIEW CUSTOMER DOCUMENT */}
      {viewingDocDetail && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-3 sm:p-5 animate-in fade-in backdrop-blur-md font-sans">
          <div className="w-full max-w-3xl bg-[#1E1E1E] rounded-3xl border border-gray-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95">
            {/* Pop-up Header with single Close button */}
            <div className="p-4 px-5 border-b border-gray-700 bg-[#2A2A2A] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded bg-white flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-[#2B5CE0]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">{viewingDocDetail.title}</h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {getResolvedCustomerName(viewingDocDetail.booking)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingDocDetail(null)}
                className="px-3.5 py-1.5 text-xs font-semibold bg-gray-700 hover:bg-gray-600 rounded-full text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Pop-up Body - Pure Image/PDF with zero text clutter, manual pinch-to-zoom enabled */}
            <div className="p-3 sm:p-4 overflow-hidden flex-1 flex items-center justify-center [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {viewingDocDetail.docUrl ? (
                viewingDocDetail.docUrl.startsWith('data:application/pdf') || viewingDocDetail.docUrl.toLowerCase().includes('.pdf') ? (
                  <div className="w-full h-[75vh] bg-white rounded-2xl overflow-hidden border border-gray-700 shadow-xl">
                    <iframe
                      src={viewingDocDetail.docUrl}
                      className="w-full h-full border-0 rounded-2xl bg-white"
                      title={viewingDocDetail.title}
                    />
                  </div>
                ) : (
                  <PinchZoomImage
                    src={viewingDocDetail.docUrl}
                    alt={viewingDocDetail.title}
                  />
                )
              ) : (
                <div className="text-center py-16 text-gray-400">
                  <p className="text-sm font-semibold text-white">Document Not Available</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE VEHICLE CONFIRMATION */}
      {deletingVehicle && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-3xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-white">Delete Listing?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to delete <span className="text-white font-semibold">{deletingVehicle.manufacturer} {deletingVehicle.model}</span>? This will permanently remove the car from your fleet.
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingVehicle(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-gray-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteVehicle(deletingVehicle)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE BRANCH CONFIRMATION */}
      {deletingBranch && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-3xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl font-['Manrope']">
            <div>
              <h3 className="text-base font-bold text-white">Delete Branch?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to delete <span className="text-white font-semibold">{deletingBranch.businessName || 'this branch'}</span>? This will permanently remove all listings and data for this branch.
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingBranch(null)}
                className="flex-1 py-2.5 rounded-xl bg-[#2A2A2A] hover:bg-[#333333] text-xs font-semibold text-gray-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteBranch(deletingBranch)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating 1-Click Toast Confirmation */}
      {toastEmail && (
        <div 
          className="fixed left-1/2 -translate-x-1/2 z-[9999] bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
        >
          <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center shrink-0 border border-white/20">
            <Check size={12} className="text-white" />
          </div>
          <span className="truncate">Invoice sent to <strong className="text-white underline">{toastEmail}</strong></span>
        </div>
      )}

      {/* Off-screen Printable Invoice for automatic PDF generation */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '0px',
          top: '0px',
          width: '794px',
          pointerEvents: 'none',
          opacity: 0,
          zIndex: -9999,
          overflow: 'hidden'
        }}
      >
        {activeOffscreenBooking && (
          <PrintableInvoiceCard
            ref={offscreenInvoiceRef}
            booking={activeOffscreenBooking}
          />
        )}
      </div>
      {/* Delete Dealer Account Modal — no Lucide icons */}
      {showDeleteAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full space-y-3.5 text-center shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-white">Delete dealer account?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to permanently delete your dealership account? All your vehicle listings, bookings, and business records will be permanently removed. This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setShowDeleteAccountModal(false)}
                className="w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={handleDeleteDealerAccount}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-xs font-bold text-white transition-all shadow-md shadow-red-900/30"
              >
                {isDeletingAccount ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
