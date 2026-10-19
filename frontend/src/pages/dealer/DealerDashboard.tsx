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
  Loader2
} from 'lucide-react';
import { PrintableInvoiceCard } from '../../components/common/PrintableInvoiceCard';
import { generateInvoicePdfBase64 } from '../../utils/invoicePdf';
import { fetchAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { 
  getDealerProfile, 
  getDealerVehicles, 
  getDealerBookings, 
  updateDealerVehicle,
  deleteDealerVehicle,
  deleteDealerAccount,
  type DealerProfile, 
  type VehicleListing, 
  type DealerBooking 
} from '../../services/dealerService';
import SwitchPillButton from '../../components/common/SwitchPillButton';
import { getGmapsLocationUrl } from '../../utils/maps';

// Helper to detect bike listings
const isBikeVehicle = (v: VehicleListing): boolean => {
  if (v.vehicleType === 'bike' || (v as any).vehicleType === 'bikes' || (v as any).type === 'bike') return true;
  const m = (v.manufacturer || '').toLowerCase();
  const mod = (v.model || '').toLowerCase();
  return ['royal enfield', 'honda activa', 'activa', 'yamaha', 'ktm', 'ather', 'ola', 'bajaj', 'tvs', 'jawa', 'hero'].some(b => m.includes(b) || mod.includes(b));
};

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
  onUpdateAvailability: (v: VehicleListing, status: 'AVAILABLE' | 'MAINTENANCE') => void;
  onUpdateDeliveryOption: (v: VehicleListing, option: 'self_pickup' | 'delivery_and_pickup') => void;
}) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [showMenu, setShowMenu] = useState(false);
  const photos = vehicle.photos && vehicle.photos.length > 0 ? vehicle.photos : [];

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
                <span className="text-[10px] text-gray-400 font-mono tracking-wider">
                  {vehicle.rcNumber}
                </span>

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
                    <>
                      <div 
                        className="fixed inset-0 z-30" 
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowMenu(false);
                        }} 
                      />
                      <div className="absolute right-0 top-full mt-1 z-40 bg-[#1E1E1E] border border-gray-700 rounded-xl shadow-2xl py-1.5 w-48 animate-in fade-in zoom-in-95">
                        <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-800/80 mb-1">
                          Vehicle Availability
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateAvailability(vehicle, 'AVAILABLE');
                            setShowMenu(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#2A2A2A] transition-colors ${
                            vehicle.availabilityStatus !== 'MAINTENANCE' ? 'text-emerald-400' : 'text-gray-300'
                          }`}
                        >
                          <span>Available</span>
                          {vehicle.availabilityStatus !== 'MAINTENANCE' && <Check size={14} className="text-emerald-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateAvailability(vehicle, 'MAINTENANCE');
                            setShowMenu(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between hover:bg-[#2A2A2A] transition-colors ${
                            vehicle.availabilityStatus === 'MAINTENANCE' ? 'text-amber-400' : 'text-gray-300'
                          }`}
                        >
                          <span>Under Maintenance</span>
                          {vehicle.availabilityStatus === 'MAINTENANCE' && <Check size={14} className="text-amber-400" />}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">{vehicle.year} &bull; {vehicle.fuelType} &bull; {vehicle.transmission}</p>
          </div>

          <div className="flex items-center justify-between mt-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white">₹{vehicle.pricePerDay.toLocaleString()}</span>
              <span className="text-[10px] text-gray-400">/ day</span>
            </div>

            {/* Availability Status Badge */}
            {vehicle.availabilityStatus === 'MAINTENANCE' ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Maintenance
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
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
              Drop off and Return Pickup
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
          className="py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-colors border border-red-500/20 shrink-0 flex items-center justify-center active:scale-95"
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
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'listings' | 'bookings' | 'calendar' | 'profile'>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'profile' || tabParam === 'bookings' || tabParam === 'calendar' || tabParam === 'listings') {
      return tabParam;
    }
    return 'listings';
  });

  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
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
          const custKey = (b.customerName || '').toLowerCase().trim();
          const vehKey = b.vehicleId || b.vehicle?.id || '';
          const k = `${vehKey}_${custKey}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
    } catch {}
    return [];
  });
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'active' | 'completed'>('all');
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return !localStorage.getItem('ab_dealer_vehicles');
  });

  // Modals
  const [selectedVehicleDetails, setSelectedVehicleDetails] = useState<VehicleListing | null>(null);
  const [detailsPhotoIdx, setDetailsPhotoIdx] = useState<number>(0);
  const [editingVehicle, setEditingVehicle] = useState<VehicleListing | null>(null);
  const [deletingVehicle, setDeletingVehicle] = useState<VehicleListing | null>(null);
  const [selectedBookingSummary, setSelectedBookingSummary] = useState<DealerBooking | null>(null);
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
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editAvailability, setEditAvailability] = useState<'AVAILABLE' | 'BOOKED' | 'MAINTENANCE'>('AVAILABLE');
  const [editListingStatus, setEditListingStatus] = useState<string>('APPROVED');
  const [editIsSanitized, setEditIsSanitized] = useState<boolean>(true);
  const [editMileagePolicy, setEditMileagePolicy] = useState<'unlimited' | 'limited'>('unlimited');
  const [editIncludedKm, setEditIncludedKm] = useState<number>(300);
  const [editExtraKmCharge, setEditExtraKmCharge] = useState<number>(12);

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
    loadDashboardData();
  }, [activeTab]);

  useEffect(() => {
    const handleRatingUpdate = () => {
      loadDashboardData();
    };
    window.addEventListener('ab_dealer_rated', handleRatingUpdate);
    return () => window.removeEventListener('ab_dealer_rated', handleRatingUpdate);
  }, []);

  const loadDashboardData = async () => {
    try {
      const pRes = await getDealerProfile();
      if (pRes.dealer) {
        setProfile(pRes.dealer);
      } else {
        const cached = localStorage.getItem('ab_dealer_profile');
        const cachedPhoto = localStorage.getItem('ab_dealer_shop_photo');
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            setProfile({
              ...parsed,
              businessName: parsed.businessName || 'After Brakes',
              shopPhoto: parsed.shopPhoto || cachedPhoto || undefined
            });
          } catch {}
        }
      }
      const vList = await getDealerVehicles();
      setVehicles(vList);
      localStorage.setItem('ab_dealer_vehicles', JSON.stringify(vList));

      const bList = await getDealerBookings();
      // Deduplicate bookings by vehicle & customer so duplicates never appear
      const seenBookings = new Set<string>();
      const deduplicatedBookings = bList.filter(b => {
        const custKey = (b.customerName || '').toLowerCase().trim();
        const vehKey = b.vehicleId || b.vehicle?.id || '';
        const k = `${vehKey}_${custKey}`;
        if (seenBookings.has(k)) return false;
        seenBookings.add(k);
        return true;
      }).map(b => {
        if (!b.vehicle) {
          const match = vList.find(v => v.id === b.vehicleId) || vList[0];
          if (match) return { ...b, vehicle: match };
        }
        return b;
      });

      setBookings(deduplicatedBookings);
      localStorage.setItem('ab_dealer_bookings', JSON.stringify(deduplicatedBookings));
    } catch (e) {
      console.warn('Dashboard load error', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteVehicle = async (veh: VehicleListing) => {
    try {
      await deleteDealerVehicle(veh.id);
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
    setEditPrice(v.pricePerDay || 0);
    setEditAvailability(v.availabilityStatus || 'AVAILABLE');
    setEditListingStatus(v.listingStatus || 'APPROVED');
    setEditIsSanitized(v.isSanitized ?? true);
    setEditMileagePolicy(v.mileagePolicy || 'unlimited');
    setEditIncludedKm(v.includedKmPerDay || 300);
    setEditExtraKmCharge(v.extraKmCharge || 12);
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
        pricePerDay: Number(editPrice),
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
    }
  };

  const handleUpdateAvailability = async (vehicle: VehicleListing, newStatus: 'AVAILABLE' | 'MAINTENANCE') => {
    try {
      await updateDealerVehicle(vehicle.id, { availabilityStatus: newStatus });
      setVehicles(prev => {
        const next = prev.map(v => v.id === vehicle.id ? { ...v, availabilityStatus: newStatus } : v);
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
        return next;
      });
    } catch (err) {
      console.error('Failed to update availability status', err);
      setVehicles(prev => {
        const next = prev.map(v => v.id === vehicle.id ? { ...v, availabilityStatus: newStatus } : v);
        localStorage.setItem('ab_dealer_vehicles', JSON.stringify(next));
        return next;
      });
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

  // Filtered Bookings
  const filteredBookings = bookings.filter(b => {
    if (bookingFilter === 'all') return true;
    return b.status?.toLowerCase() === bookingFilter.toLowerCase();
  });

  // Calendar month days generation
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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

      const vehicle = vehicles.find(v => v.id === b.vehicleId);
      const vehicleName = vehicle ? `${vehicle.manufacturer} ${vehicle.model}` : 'Booked Vehicle';
      const invoiceNum = 'AB-INV-' + (b.id ? b.id.toString().slice(-6).toUpperCase() : '668610');
      const totalAmount = b.estimatedTotal || (b.rentalPrice + (b.hasDelivery ? 350 : 0));

      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      await axios.post(`${apiUrl}/dealer/send-invoice`, {
        email: customerEmail,
        customerName: b.customerName || 'Valued Customer',
        vehicleName,
        invoiceNum,
        totalAmount,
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
    <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col font-sans max-w-md mx-auto w-full relative pb-28">

      {/* Main Tab Content */}
      <main ref={mainRef} className="flex-1 px-5 pt-8 pb-4 overflow-y-auto">

        {/* TAB 1: LISTINGS */}
        {activeTab === 'listings' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="w-full mb-6 flex justify-between items-center">
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Your Listings</h1>
              </div>
              <button
                onClick={() => navigate('/dealer/onboard?step=5&mode=addCar')}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shrink-0 shadow-sm"
              >
                <Plus size={14} />
                <span>Add Vehicle</span>
              </button>
            </div>

            {isLoading && vehicles.length === 0 ? (
              <div className="space-y-3 mt-4">
                <div className="h-28 bg-[#111111] rounded-2xl animate-pulse border border-gray-800" />
                <div className="h-28 bg-[#111111] rounded-2xl animate-pulse border border-gray-800" />
              </div>
            ) : vehicles.length === 0 ? (
              <div className="bg-[#111111] rounded-2xl p-8 border border-gray-800 text-center space-y-3 mt-6">
                <FileText size={36} className="mx-auto text-gray-600" />
                <h3 className="text-base font-bold text-white">No vehicles registered yet</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto">
                  Add your first vehicle listing to start hosting rentals.
                </p>
                <button
                  onClick={() => navigate('/dealer/onboard?step=5&mode=addCar')}
                  className="px-5 py-2.5 bg-[#2B5CE0] text-white text-xs font-bold rounded-xl"
                >
                  Register a Vehicle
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
            <div className="w-full mb-6">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Fleet Bookings</h1>
            </div>

            {/* Filter Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {(['all', 'upcoming', 'active', 'completed'] as const).map((f) => (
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

            {filteredBookings.length === 0 ? (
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

                  return (
                    <div key={b.id} className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-bold text-base text-white">
                            {b.vehicle?.manufacturer} {b.vehicle?.model}
                          </h3>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-950/70 text-blue-300 border border-blue-800/60">
                          {b.status}
                        </span>
                      </div>

                      <div className="bg-[#181818] rounded-xl p-3 border border-gray-800/80 space-y-1.5 text-xs">
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">Customer</span>
                          <span className="font-semibold text-white">{b.customerName}</span>
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">Contact</span>
                          <span className="font-mono text-gray-300">{b.customerPhone || 'Direct App'}</span>
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">From (Pickup)</span>
                          <span className="font-semibold text-white">
                            {b.startDate} &bull; {b.startTime || '9:00 AM'}
                          </span>
                        </div>
                        <div className="flex justify-between text-gray-300">
                          <span className="text-gray-500">To (Return)</span>
                          <span className="font-semibold text-white">
                            {b.endDate} &bull; {b.endTime || '6:00 PM'}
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
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-sm font-bold text-white">₹{b.rentalPrice.toLocaleString()}</span>
                            {b.hasDelivery && (
                              <span className="text-[10px] text-gray-300 font-medium">+ ₹350 delivery</span>
                            )}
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
            <div className="w-full mb-6">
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

                  const matchingBooking = bookings.find(b => {
                    if (b.status === 'CANCELLED') return false;
                    const s = (b.startDate || '').slice(0, 10);
                    const e = (b.endDate || '').slice(0, 10);
                    if (!s || !e) return false;
                    return dayStr >= s && dayStr <= e;
                  });

                  const isBooked = !!matchingBooking;
                  const isToday = dayNum === new Date().getDate() && month === new Date().getMonth() && year === new Date().getFullYear();

                  return (
                    <div
                      key={dayNum}
                      onClick={() => {
                        if (matchingBooking) {
                          setSelectedBookingSummary(matchingBooking);
                        }
                      }}
                      className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs font-semibold transition-all relative ${
                        isBooked
                          ? 'bg-[#2B5CE0]/25 border border-[#2B5CE0] text-blue-200 cursor-pointer shadow-sm hover:scale-105 active:scale-95'
                          : isToday
                          ? 'bg-white text-black font-bold'
                          : 'bg-[#1A1A1A] text-gray-300'
                      }`}
                    >
                      <span>{dayNum}</span>
                      {isBooked && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2B5CE0] mt-0.5" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="flex items-center gap-4 pt-3 border-t border-gray-800 text-[11px] text-gray-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2B5CE0]" />
                  <span>Booked / Reserved</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A1A1A] border border-gray-700" />
                  <span>Available</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DEALER PROFILE */}
        {activeTab === 'profile' && (
          <div className="space-y-4 animate-in fade-in">
            <div className="w-full mb-6">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Dealer Profile</h1>
            </div>

            {/* Business name card — clean typographic focus, rating, and verified partner */}
            <div className="w-full bg-[#111111] rounded-[2rem] py-8 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg">
              <h2 className="text-2xl sm:text-[26px] font-extrabold text-white tracking-tight text-center">
                {profile?.businessName || 'After Brakes'}
              </h2>
              <span className="text-sm text-gray-500 mt-1.5 font-medium">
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
            <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md">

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
          </div>
        )}

      </main>

      {/* Floating Switch to Customer button above bottom nav bar (Profile tab only) */}
      {activeTab === 'profile' && (
        <SwitchPillButton
          label="Switch to customer"
          onClick={() => navigate('/profile')}
        />
      )}

      {/* Floating Bottom Navigation Bar with EXACTLY 4 TABS matching specifications */}
      <nav className="fixed bottom-6 left-0 right-0 z-50 px-4 pointer-events-none">
        <div className="max-w-[340px] mx-auto bg-[#1C1C1C] rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto">
          <ul className="flex justify-between items-center">
            {/* 1. Listings with FileText Icon */}
            <li className="flex-1">
              <button
                onClick={() => setActiveTab('listings')}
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
                onClick={() => setActiveTab('bookings')}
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
                onClick={() => setActiveTab('calendar')}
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
                onClick={() => setActiveTab('profile')}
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
              <div className="flex justify-between"><span className="text-gray-500">RC Plate</span><span className="font-mono text-white font-bold">{selectedVehicleDetails.rcNumber}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Transmission</span><span className="text-white">{selectedVehicleDetails.transmission}</span></div>
              {selectedVehicleDetails.vehicleType !== 'bike' && (
                <div className="flex justify-between"><span className="text-gray-500">Seating</span><span className="text-white">{selectedVehicleDetails.seats} Passengers</span></div>
              )}
              <div className="flex justify-between"><span className="text-gray-500">Sanitisation</span><span className="text-white font-semibold">{selectedVehicleDetails.isSanitized ? 'Fully Sanitised' : 'Standard'}</span></div>
              <div className="flex justify-between border-t border-gray-800 pt-2"><span className="text-gray-400 font-bold">Daily Price</span><span className="text-white font-bold text-sm">₹{selectedVehicleDetails.pricePerDay.toLocaleString()} / day</span></div>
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
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto font-sans [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">Edit Listing</h2>
                <span className="text-[11px] text-gray-400">Update vehicle specs, rates & status</span>
              </div>
              <button onClick={() => setEditingVehicle(null)} className="text-gray-400 text-xs px-2 py-1 bg-gray-800 rounded-full hover:text-white">✕</button>
            </div>

            <div className="space-y-3">
              {/* Manufacturer & Model */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Manufacturer</label>
                  <input
                    type="text"
                    value={editManufacturer}
                    onChange={(e) => setEditManufacturer(e.target.value)}
                    className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Model</label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Variant & Year */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Variant</label>
                  <input
                    type="text"
                    value={editVariant}
                    onChange={(e) => setEditVariant(e.target.value)}
                    className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Year</label>
                  <input
                    type="number"
                    value={editYear}
                    onChange={(e) => setEditYear(parseInt(e.target.value) || 2024)}
                    className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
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

              {/* Seats & RC Number */}
              {editingVehicle?.vehicleType !== 'bike' ? (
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
                    <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">RC Plate No</label>
                    <input
                      type="text"
                      value={editRcNumber}
                      onChange={(e) => setEditRcNumber(e.target.value.toUpperCase())}
                      className="w-full bg-[#111111] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                    />
                  </div>
                </div>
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

              {/* Availability & Listing Status */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Availability</label>
                  <div className="relative">
                    <select
                      value={editAvailability}
                      onChange={(e) => setEditAvailability(e.target.value as any)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="BOOKED">Booked</option>
                      <option value="MAINTENANCE">Maintenance</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Listing Status</label>
                  <div className="relative">
                    <select
                      value={editListingStatus}
                      onChange={(e) => setEditListingStatus(e.target.value)}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="APPROVED">Listed (Approved)</option>
                      <option value="UNLISTED">Unlisted</option>
                      <option value="DRAFT">Draft</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Sanitisation & Mileage Policy */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-1">Sanitisation</label>
                  <div className="relative">
                    <select
                      value={editIsSanitized ? 'true' : 'false'}
                      onChange={(e) => setEditIsSanitized(e.target.value === 'true')}
                      className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl px-3 pr-8 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="true">Fully Sanitised</option>
                      <option value="false">Standard Cleaning</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400" />
                  </div>
                </div>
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

            <div className="flex gap-2 pt-2 border-t border-gray-800">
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
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 animate-in fade-in">
          <div className="bg-[#1E1E1E] border border-gray-700 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-800 pb-3">
              <h2 className="text-base font-bold text-white">Booking Summary</h2>
              <button onClick={() => setSelectedBookingSummary(null)} className="text-gray-400 text-xs px-2 py-1 bg-gray-800 rounded-full hover:text-white">✕</button>
            </div>

            <div className="bg-[#111111] p-3.5 rounded-2xl border border-gray-800 space-y-2 text-xs">
              {selectedBookingSummary.vehicle && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Vehicle</span>
                  <span className="text-white font-semibold">{selectedBookingSummary.vehicle.manufacturer} {selectedBookingSummary.vehicle.model}</span>
                </div>
              )}
              <div className="flex justify-between"><span className="text-gray-500">Renter</span><span className="text-white font-semibold">{selectedBookingSummary.customerName}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Contact</span><span className="text-white font-mono">{selectedBookingSummary.customerPhone || 'Direct App'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">From (Pickup)</span><span className="text-white font-semibold">{selectedBookingSummary.startDate} &bull; {selectedBookingSummary.startTime || '9:00 AM'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">To (Return)</span><span className="text-white font-semibold">{selectedBookingSummary.endDate} &bull; {selectedBookingSummary.endTime || '6:00 PM'}</span></div>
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

              <div className="flex justify-between border-t border-gray-800 pt-2"><span className="text-gray-400 font-bold">Total Amount</span><span className="text-white font-bold text-sm">₹{selectedBookingSummary.estimatedTotal.toLocaleString()}</span></div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={sendingInvoiceId === selectedBookingSummary.id}
                onClick={() => {
                  handleSendDealerInvoiceViaEmail(selectedBookingSummary);
                }}
                className="w-full py-2.5 bg-[#252525] hover:bg-[#303030] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 border border-gray-700 shadow-md active:scale-95 disabled:opacity-75"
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

              <button
                onClick={() => setSelectedBookingSummary(null)}
                className="w-full py-2 bg-[#2A2A2A] hover:bg-[#333333] text-gray-300 hover:text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION */}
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

      {/* Floating 1-Click Toast Confirmation */}
      {toastEmail && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#161616] text-white border border-gray-700 shadow-2xl px-4 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-3 max-w-[90vw]">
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
          <div className="bg-[#18181C] border border-gray-800 rounded-3xl p-6 max-w-sm w-full space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/30 text-red-500 mx-auto flex items-center justify-center text-xl font-bold">
              !
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Delete dealer account?</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                Are you sure you want to permanently delete your dealership account? All your vehicle listings, bookings, and business records will be permanently removed. This action cannot be undone.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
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
