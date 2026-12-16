import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Building2, Car, Users, MapPin, FileText, Image as ImageIcon, Phone } from 'lucide-react';
import { PrintableInvoiceCard } from '../../components/common/PrintableInvoiceCard';
import { downloadInvoicePdf } from '../../utils/invoicePdf';
import { clearSessionStoragePreservingConsent } from '../../components/common/CookieBanner';
import PullToRefresh from '../../components/common/PullToRefresh';
import logoCroppedInline from '../../../public/logo-cropped.webp?inline';

interface IdentityDoc {
  legalName?: string;
  phone?: string;
  upiId?: string;
  dlNumber?: string;
  dlFrontUrl?: string;
  dlBackUrl?: string;
  aadhaarNumber?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  consentGiven?: boolean;
  ocrStatus?: string;
}

interface AdminDealer {
  id: string;
  userId?: string;
  email?: string;
  ownerName?: string;
  businessName: string;
  phone?: string;
  fullAddress?: string;
  latitude?: number;
  longitude?: number;
  googleMapsUrl?: string;
  shopTimings?: string;
  shopPhoto?: string;
  applicationStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  identityStatus?: string;
  locationStatus?: string;
  rejectionReason?: string;
  createdAt: string;
  identityDoc?: IdentityDoc | null;
  vehicles?: any[];
  vehicleCount?: number;
}

interface AdminCustomer {
  id: string;
  email: string;
  name: string;
  provider: string;
  bookingCount: number;
  createdAt: string;
}

interface AdminInvoice {
  id: string;
  bookingReference: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  dealerName: string;
  dealerPhone?: string;
  dealerEmail?: string;
  vehicleName: string;
  rcNumber?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  durationDays: number;
  rentalPrice: number;
  deliveryFee: number;
  estimatedTotal: number;
  depositAmount?: number;
  hasDelivery: boolean;
  deliveryAddress?: string;
  status: string;
  paymentStatus?: 'PAID' | 'PENDING' | 'FAILED';
  createdAt: string;
}

interface AdminVehicle {
  id: string;
  dealerId: string;
  dealerName: string;
  dealerEmail: string;
  dealerStatus?: string;
  vehicleName: string;
  vehicleType: string;
  rcNumber?: string;
  year: number;
  pricePerDay: number;
  listingStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'UNLISTED';
  availabilityStatus: string;
  createdAt: string;
  photos: string[];
}

interface AdminStats {
  totalDealers: number;
  pendingDealers: number;
  approvedDealers: number;
  rejectedDealers: number;
  totalCustomers: number;
  totalInvoices: number;
  totalRevenue: number;
}

interface AdminPoolingMember {
  id: string;
  userId: string;
  email?: string;
  name?: string;
  phone: string;
  collegeName: string;
  collegeIdFrontUrl: string;
  collegeIdBackUrl: string;
  dlUrl: string;
  dlBackUrl?: string;
  upiId: string;
  ridesCount?: number;
  createdAt?: string;
}

const ADMIN_EMAIL = 'afterbrakes@gmail.com';

export default function AdminPortal() {
  const navigate = useNavigate();

  // Authentication & Access Control check
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');
  let userEmail = (localStorage.getItem('auth_email') || '').trim().toLowerCase();
  if (!userEmail && userStr) {
    try {
      userEmail = (JSON.parse(userStr)?.email || '').trim().toLowerCase();
    } catch {}
  }

  const isAuthorized = userEmail === ADMIN_EMAIL;

  const [activeTab, setActiveTab] = useState<'dealers' | 'invoices' | 'customers' | 'vehicles' | 'pooling'>('dealers');
  const [dealerFilter, setDealerFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'>('ALL');
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'>('ALL');
  const [rejectModal, setRejectModal] = useState<{ kind: 'dealer' | 'vehicle'; id: string; title: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('Documents did not meet criteria.');
  const [actionError, setActionError] = useState('');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [dealers, setDealers] = useState<AdminDealer[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [poolingMembers, setPoolingMembers] = useState<AdminPoolingMember[]>([]);
  const [terminateTarget, setTerminateTarget] = useState<AdminPoolingMember | null>(null);
  const [terminating, setTerminating] = useState(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Document modal viewer state
  const [previewDoc, setPreviewDoc] = useState<{ url: string; title: string; isPdf: boolean } | null>(null);

  // Invoice modal viewer state
  const [selectedInvoice, setSelectedInvoice] = useState<AdminInvoice | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const printableInvoiceRef = useRef<HTMLDivElement>(null);
  const invoiceContainerRef = useRef<HTMLDivElement>(null);
  const [invoiceScale, setInvoiceScale] = useState<number>(1);

  useEffect(() => {
    if (!selectedInvoice) return;
    const updateScale = () => {
      const el = invoiceContainerRef.current;
      if (!el) return;
      const avail = Math.max(240, el.clientWidth - 24);
      setInvoiceScale(Math.min(1, avail / 794));
    };
    updateScale();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    if (ro && invoiceContainerRef.current) ro.observe(invoiceContainerRef.current);
    window.addEventListener('resize', updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [selectedInvoice]);

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

  const getHeaders = () => ({
    headers: { Authorization: `Bearer ${token}` }
  });

  const loadData = async (isManualRefresh = false) => {
    if (!token || !isAuthorized) return;
    if (!isManualRefresh) {
      setLoading(true);
    }

    try {
      const config = {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 3500
      };

      const [statsRes, dealersRes, customersRes, invoicesRes, vehiclesRes, poolingRes] = await Promise.all([
        axios.get(`${apiBase}/admin/stats`, config).catch(() => ({ data: { stats: null } })),
        axios.get(`${apiBase}/admin/dealers`, config).catch(() => ({ data: { dealers: [] } })),
        axios.get(`${apiBase}/admin/customers`, config).catch(() => ({ data: { customers: [] } })),
        axios.get(`${apiBase}/admin/invoices`, config).catch(() => ({ data: { invoices: [] } })),
        axios.get(`${apiBase}/admin/vehicles`, config).catch(() => ({ data: { vehicles: [] } })),
        axios.get(`${apiBase}/admin/pooling`, config).catch(() => ({ data: { members: [] } }))
      ]);

      if (statsRes.data?.stats) setStats(statsRes.data.stats);
      if (dealersRes.data?.dealers) {
        setDealers(dealersRes.data.dealers);
        // Preload all document images immediately into browser cache for 0ms instant preview
        dealersRes.data.dealers.forEach((d: AdminDealer) => {
          const urls = [
            d.shopPhoto,
            d.identityDoc?.aadhaarFrontUrl,
            d.identityDoc?.aadhaarBackUrl,
            d.identityDoc?.dlFrontUrl,
            d.identityDoc?.dlBackUrl
          ].filter(Boolean) as string[];
          urls.forEach((u) => {
            if (!u.toLowerCase().endsWith('.pdf') && !u.includes('application/pdf')) {
              const img = new Image();
              img.src = u;
            }
          });
        });
      }
      if (customersRes.data?.customers) setCustomers(customersRes.data.customers);
      if (invoicesRes.data?.invoices) setInvoices(invoicesRes.data.invoices);
      if (vehiclesRes.data?.vehicles) setVehicles(vehiclesRes.data.vehicles);
      if (poolingRes.data?.members) {
        const members: AdminPoolingMember[] = poolingRes.data.members || [];
        setPoolingMembers(members);
        members.forEach((m) => {
          [m.collegeIdFrontUrl, m.collegeIdBackUrl, m.dlUrl, m.dlBackUrl].filter((u): u is string => Boolean(u)).forEach((u) => {
            if (!u.toLowerCase().endsWith('.pdf') && !u.includes('application/pdf')) {
              const img = new Image();
              img.src = u;
            }
          });
        });
      }
    } catch (err) {
      console.warn('Admin portal data load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      loadData();
    }
  }, [isAuthorized]);

  const handleLogout = () => {
    clearSessionStoragePreservingConsent();
    navigate('/auth', { replace: true });
  };

  const handleApproveDealer = async (dealerId: string) => {
    setActionError('');
    setActionLoadingId(dealerId);
    try {
      const res = await axios.post(`${apiBase}/admin/dealers/${dealerId}/approve`, {}, { ...getHeaders(), timeout: 4000 });
      if (res.data?.success) {
        setDealers(prev => prev.map(d => d.id === dealerId ? { ...d, applicationStatus: 'APPROVED' } : d));
        setVehicles(prev => prev.map(v => v.dealerId === dealerId && v.listingStatus === 'PENDING_REVIEW'
          ? { ...v, listingStatus: 'APPROVED', dealerStatus: 'APPROVED' }
          : (v.dealerId === dealerId ? { ...v, dealerStatus: 'APPROVED' } : v)
        ));
        if (stats) {
          setStats({
            ...stats,
            pendingDealers: Math.max(0, stats.pendingDealers - 1),
            approvedDealers: stats.approvedDealers + 1
          });
        }
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || 'Failed to approve dealer.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectDealer = (dealer: AdminDealer) => {
    setActionError('');
    setRejectReason('Documents did not meet criteria.');
    setRejectModal({ kind: 'dealer', id: dealer.id, title: dealer.businessName || 'Dealer Application' });
  };

  const handleApproveVehicle = async (vehicleId: string) => {
    setActionError('');
    setActionLoadingId(vehicleId);
    try {
      const res = await axios.post(`${apiBase}/admin/vehicles/${vehicleId}/approve`, {}, { ...getHeaders(), timeout: 4000 });
      if (res.data?.success) {
        setVehicles(prev => prev.map(v => v.id === vehicleId ? { ...v, listingStatus: 'APPROVED' } : v));
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || 'Failed to approve vehicle.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectVehicle = (veh: AdminVehicle) => {
    setActionError('');
    setRejectReason('Vehicle did not meet listing criteria.');
    setRejectModal({ kind: 'vehicle', id: veh.id, title: veh.vehicleName });
  };

  const handleConfirmReject = async () => {
    if (!rejectModal || actionLoadingId) return;
    const { kind, id } = rejectModal;
    const reason = rejectReason.trim() || (kind === 'dealer' ? 'Documents did not meet criteria.' : 'Vehicle did not meet listing criteria.');
    setActionError('');
    setActionLoadingId(id);
    try {
      if (kind === 'dealer') {
        const res = await axios.post(`${apiBase}/admin/dealers/${id}/reject`, { reason }, { ...getHeaders(), timeout: 4000 });
        if (res.data?.success) {
          setDealers(prev => prev.map(d => d.id === id ? { ...d, applicationStatus: 'REJECTED', rejectionReason: reason } : d));
          if (stats) {
            setStats({
              ...stats,
              pendingDealers: Math.max(0, stats.pendingDealers - 1),
              rejectedDealers: stats.rejectedDealers + 1
            });
          }
          setRejectModal(null);
        }
      } else {
        const res = await axios.post(`${apiBase}/admin/vehicles/${id}/reject`, { reason }, { ...getHeaders(), timeout: 4000 });
        if (res.data?.success) {
          setVehicles(prev => prev.map(v => v.id === id ? { ...v, listingStatus: 'REJECTED' } : v));
          setRejectModal(null);
        }
      }
    } catch (err: any) {
      setActionError(err.response?.data?.message || `Failed to reject ${kind}.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmTerminatePooling = async () => {
    if (!terminateTarget?.email || terminating) return;
    setActionError('');
    setTerminating(true);
    try {
      const targetEmail = terminateTarget.email.trim().toLowerCase();
      const res = await axios.post(
        `${apiBase}/admin/pooling/terminate`,
        {
          email: targetEmail,
          userId: terminateTarget.userId,
          profileId: terminateTarget.id,
        },
        { ...getHeaders(), timeout: 8000 }
      );
      if (res.data?.success) {
        setPoolingMembers(prev =>
          prev.filter(m => m.id !== terminateTarget.id && m.email?.trim().toLowerCase() !== targetEmail)
        );
        setCustomers(prev => prev.filter(c => c.email.trim().toLowerCase() !== targetEmail));
        setTerminateTarget(null);
      }
    } catch (err: any) {
      setActionError(err?.response?.data?.message || 'Failed to terminate account.');
    } finally {
      setTerminating(false);
    }
  };

  const openDocument = (url?: string, title = 'Document') => {
    if (!url) return;
    const isPdf = url.toLowerCase().endsWith('.pdf') || url.includes('application/pdf') || url.startsWith('data:application/pdf');
    setPreviewDoc({ url, title, isPdf });
  };

  const handleDownloadInvoice = async () => {
    if (!printableInvoiceRef.current || !selectedInvoice) return;
    setDownloadingPdf(true);
    try {
      await downloadInvoicePdf(printableInvoiceRef.current, `AfterBrakes_Invoice_${selectedInvoice.bookingReference}.pdf`);
    } catch (err) {
      console.error('Invoice download failed:', err);
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Convert AdminInvoice to PrintableInvoiceCard booking prop format
  const buildInvoiceBookingProp = (inv: AdminInvoice) => {
    const parts = (inv.vehicleName || 'Vehicle').split(' ');
    const manufacturer = parts[0] || 'Vehicle';
    const model = parts.slice(1).join(' ') || parts[0];

    return {
      id: inv.bookingReference,
      bookingReference: inv.bookingReference,
      customerName: inv.customerName,
      customerPhone: inv.customerPhone,
      customerEmail: inv.customerEmail,
      car: {
        manufacturer,
        model,
        rcNumber: inv.rcNumber,
        vehicleType: 'Car',
        dealerName: inv.dealerName,
        dealerPhone: inv.dealerPhone,
        dealerEmail: inv.dealerEmail,
        dealerAddress: '',
        depositAmount: inv.depositAmount || 0,
      },
      startDate: inv.startDate,
      endDate: inv.endDate,
      startTime: inv.startTime || '10:00 AM',
      endTime: inv.endTime || '08:00 PM',
      durationDays: inv.durationDays || 1,
      rentalPrice: inv.rentalPrice,
      deliveryFee: inv.deliveryFee,
      estimatedTotal: inv.estimatedTotal,
      depositAmount: inv.depositAmount || 0,
      hasDelivery: inv.hasDelivery,
      deliveryLocation: { address: inv.deliveryAddress || '' },
      pickupLocation: { address: '' },
      status: inv.status,
      paymentStatus: inv.paymentStatus
    };
  };

  // Unauthorized view
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-sm w-full bg-[#111111] border border-gray-800 rounded-3xl p-8 shadow-2xl space-y-4">
          <div className="inline-block px-3 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-xs font-semibold text-white uppercase tracking-wider">
            Access Restricted
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Admin Portal Required</h2>
          <p className="text-xs text-white leading-relaxed">
            The Admin Portal is strictly reserved for <span className="text-white font-medium">{ADMIN_EMAIL}</span>. Please sign in with the designated administrator account.
          </p>
          <div className="pt-2">
            <button
              onClick={handleLogout}
              className="w-full py-3 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shadow-md"
            >
              Sign In as Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredDealers = dealers.filter(d => {
    if (dealerFilter === 'ALL') return true;
    return d.applicationStatus === dealerFilter;
  });

  const filteredVehicles = vehicles.filter(v => {
    if (vehicleFilter === 'ALL') return true;
    return v.listingStatus === vehicleFilter;
  });

  return (
    <PullToRefresh
      onRefresh={() => loadData(true)}
      disabled={Boolean(previewDoc || selectedInvoice || terminateTarget)}
    >
    <div
      className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative animate-in fade-in duration-150 font-sans px-5 pt-6 pb-24"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6rem)'
      }}
    >
      {/* Top Header */}
      <div className="w-full flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <img
            src={logoCroppedInline}
            decoding="sync"
            alt="After Brakes"
            className="h-7 w-auto object-contain shrink-0"
          />
          <h1 className="text-xl font-bold text-white tracking-tight">
            Admin Portal
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleLogout}
            className="text-xs px-3 py-1.5 bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-white rounded-xl transition-colors font-semibold"
          >
            Log Out
          </button>
        </div>
      </div>

      {actionError && (
        <div className="w-full mb-4 bg-red-500/15 border border-red-500/40 rounded-xl px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            className="text-white font-bold px-1.5 shrink-0"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="w-full grid grid-cols-2 gap-2.5 mb-5">
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-white uppercase tracking-wider font-semibold block">Pending Reviews</span>
          <span className="text-2xl font-bold mt-1 block text-white">
            {stats?.pendingDealers ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-white uppercase tracking-wider font-semibold block">Active Dealers</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.approvedDealers ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-white uppercase tracking-wider font-semibold block">Total Invoices</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.totalInvoices ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-white uppercase tracking-wider font-semibold block">Customers</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.totalCustomers ?? 0}
          </span>
        </div>
      </div>

      {/* Main Tabs Navigation — spacious 2-row grid without horizontal crowding */}
      <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-2 mb-5 shadow-sm space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'dealers' as const, label: 'Dealers', count: dealers.length, icon: Building2 },
            { id: 'vehicles' as const, label: 'Vehicles', count: vehicles.length, icon: Car },
            { id: 'pooling' as const, label: 'Pooling', count: poolingMembers.length, icon: Users },
          ].map(({ id, label, count, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#2B5CE0] text-white shadow-sm'
                    : 'bg-[#18181D] text-gray-300 hover:text-white border border-gray-800/70'
                }`}
              >
                <Icon size={13} className="shrink-0" />
                <span>{label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none ${active ? 'bg-white/20 text-white' : 'bg-[#25252B] text-gray-300'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { id: 'invoices' as const, label: 'Invoices', count: invoices.length, icon: FileText },
            { id: 'customers' as const, label: 'Customers', count: customers.length, icon: Users },
          ].map(({ id, label, count, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#2B5CE0] text-white shadow-sm'
                    : 'bg-[#18181D] text-gray-300 hover:text-white border border-gray-800/70'
                }`}
              >
                <Icon size={13} className="shrink-0" />
                <span>{label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none ${active ? 'bg-white/20 text-white' : 'bg-[#25252B] text-gray-300'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="w-full py-16 flex flex-col items-center justify-center text-center">
          <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin mb-3" />
          <span className="text-xs text-white">Loading admin records...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: DEALERS MANAGEMENT */}
          {activeTab === 'dealers' && (
            <div className="w-full space-y-3.5">
              {/* Sub-filters */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full">
                {(['ALL', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setDealerFilter(f)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors shrink-0 ${
                      dealerFilter === f
                        ? 'bg-white text-black'
                        : 'bg-[#111111] text-white/70 border border-gray-800 hover:text-white'
                    }`}
                  >
                    {f.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {filteredDealers.length === 0 ? (
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-white text-xs">
                  No dealers found matching this status filter.
                </div>
              ) : (
                filteredDealers.map(dealer => {
                  const isPending = dealer.applicationStatus === 'PENDING_REVIEW';
                  const isApproved = dealer.applicationStatus === 'APPROVED';
                  const isRejected = dealer.applicationStatus === 'REJECTED';
                  const doc = dealer.identityDoc;

                  // Accurate Google Maps link pointing directly to the exact pointer location
                  const hasCoords = typeof dealer.latitude === 'number' && typeof dealer.longitude === 'number' && !isNaN(dealer.latitude) && !isNaN(dealer.longitude) && dealer.latitude !== 0;
                  const gmapsUrl = hasCoords
                    ? `https://www.google.com/maps?q=${dealer.latitude},${dealer.longitude}`
                    : (dealer.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dealer.fullAddress || 'Nandhivaram, Guduvancheri, Chennai')}`);

                  return (
                    <div
                      key={dealer.id}
                      className={`w-full bg-[#111111] border rounded-2xl p-3.5 shadow-sm space-y-2.5 transition-all ${
                        isPending ? 'border-[#2B5CE0]' : 'border-gray-800'
                      }`}
                    >
                      {/* Compact Dealer Header: Shop Name & Dealer Name */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-white/50 uppercase tracking-wider">Shop:</span>
                            <h3 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                              {dealer.businessName || 'After Brakes Partner'}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-xs">
                            <span className="text-[11px] font-bold text-white/50 uppercase tracking-wider">Dealer:</span>
                            <span className="font-semibold text-white truncate">
                              {dealer.ownerName || doc?.legalName || 'Partner Host'}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 pt-0.5">
                          {isPending && (
                            <span className="px-2.5 py-1 rounded-full bg-[#2B5CE0] text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                              Under Review
                            </span>
                          )}
                          {isApproved && (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-white border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider">
                              Active Host
                            </span>
                          )}
                          {isRejected && (
                            <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-white border border-red-500/40 text-[10px] font-bold uppercase tracking-wider">
                              Rejected
                            </span>
                          )}
                          {dealer.applicationStatus === 'DRAFT' && (
                            <span className="px-2.5 py-1 rounded-full bg-gray-800 text-white text-[10px] font-bold uppercase tracking-wider">
                              Draft
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Compact Info Row */}
                      <div className="bg-[#161619] rounded-xl px-3 py-2 text-xs space-y-1 border border-gray-800/60">
                        <div className="flex justify-between items-center text-white">
                          <span className="text-white/60 text-[11px] font-medium">Contact</span>
                          <div className="flex items-center gap-1.5">
                            {dealer.phone && (
                              <a
                                href={`tel:${dealer.phone.replace(/\s+/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                className="sm:hidden w-6 h-6 rounded-lg bg-[#222226] hover:bg-[#2B5CE0] border border-gray-700/80 inline-flex items-center justify-center text-white transition-colors"
                                title={`Call Dealer (${dealer.phone})`}
                                aria-label="Call Dealer"
                              >
                                <Phone size={11} className="text-white" />
                              </a>
                            )}
                            <span className="font-semibold text-white text-[11px] sm:text-xs">
                              {dealer.phone ? (
                                <span className="hidden sm:inline font-mono mr-1">{dealer.phone} •</span>
                              ) : null}
                              {dealer.email || 'N/A'}
                            </span>
                          </div>
                        </div>
                        <div className="flex justify-between items-center text-white text-[11px] sm:text-xs">
                          <span className="text-white/60 font-medium">Fleet &amp; Timings</span>
                          <span className="font-semibold text-white">
                            {dealer.vehicleCount || 0} vehicle(s){dealer.shopTimings ? ` • ${dealer.shopTimings}` : ''}
                          </span>
                        </div>
                        {doc?.upiId && (
                          <div className="flex justify-between items-center text-white text-[11px] sm:text-xs">
                            <span className="text-white/60 font-medium">UPI ID</span>
                            <span className="font-mono font-semibold text-white truncate max-w-[65%]">{doc.upiId}</span>
                          </div>
                        )}
                        {dealer.rejectionReason && (
                          <div className="pt-0.5 text-red-300 text-[11px] font-medium">
                            Rejection Reason: {dealer.rejectionReason}
                          </div>
                        )}
                      </div>

                      {/* Compact Documents & Location Section */}
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-white/70 uppercase tracking-wider">
                            Documents &amp; Location
                          </span>
                          {(doc?.aadhaarNumber || doc?.dlNumber) && (
                            <span className="text-[10px] text-white/70 font-mono">
                              {doc.aadhaarNumber && `Aadhaar: ••••${doc.aadhaarNumber.slice(-4)}`}
                              {doc.aadhaarNumber && doc.dlNumber && ' • '}
                              {doc.dlNumber && `DL: ${doc.dlNumber}`}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          <a
                            href={gmapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2 px-2.5 bg-[#18181C] hover:bg-[#25252A] text-white text-xs font-semibold rounded-xl border border-gray-800 transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <MapPin className="w-3.5 h-3.5 text-white shrink-0" />
                            <span>Google Maps</span>
                          </a>

                          {dealer.shopPhoto && (
                            <button
                              type="button"
                              onClick={() => openDocument(dealer.shopPhoto, `${dealer.businessName} - Shop Photo`)}
                              className="py-2 px-2.5 rounded-xl bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>Shop Photo</span>
                            </button>
                          )}

                          {doc?.aadhaarFrontUrl && (
                            <button
                              type="button"
                              onClick={() => openDocument(doc.aadhaarFrontUrl, `${dealer.ownerName || dealer.businessName} - Aadhaar Front`)}
                              className="py-2 px-2.5 rounded-xl bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <FileText className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>Aadhaar Front</span>
                            </button>
                          )}

                          {doc?.aadhaarBackUrl && (
                            <button
                              type="button"
                              onClick={() => openDocument(doc.aadhaarBackUrl, `${dealer.ownerName || dealer.businessName} - Aadhaar Back`)}
                              className="py-2 px-2.5 rounded-xl bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <FileText className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>Aadhaar Back</span>
                            </button>
                          )}

                          {doc?.dlFrontUrl && (
                            <button
                              type="button"
                              onClick={() => openDocument(doc.dlFrontUrl, `${dealer.ownerName || dealer.businessName} - DL Front`)}
                              className="py-2 px-2.5 rounded-xl bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <FileText className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>DL Front</span>
                            </button>
                          )}

                          {doc?.dlBackUrl && (
                            <button
                              type="button"
                              onClick={() => openDocument(doc.dlBackUrl, `${dealer.ownerName || dealer.businessName} - DL Back`)}
                              className="py-2 px-2.5 rounded-xl bg-[#18181C] hover:bg-[#222226] border border-gray-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <FileText className="w-3.5 h-3.5 text-white shrink-0" />
                              <span>DL Back</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Accessible Review Actions */}
                      <div className="pt-0.5 flex gap-2">
                        {dealer.applicationStatus !== 'APPROVED' ? (
                          <>
                            <button
                              disabled={actionLoadingId === dealer.id}
                              onClick={() => handleApproveDealer(dealer.id)}
                              className="flex-1 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] active:bg-[#1f44a8] text-white text-xs font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
                            >
                              {actionLoadingId === dealer.id ? 'Approving...' : 'Approve Dealer'}
                            </button>
                            <button
                              disabled={actionLoadingId === dealer.id}
                              onClick={() => handleRejectDealer(dealer)}
                              className="px-4 py-2 bg-[#18181C] hover:bg-red-500/20 text-white text-xs font-bold rounded-xl border border-gray-800 transition-colors disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <div className="w-full py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-xs font-semibold text-white">
                            Verified &amp; Active Host
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 4: VEHICLES APPROVAL */}
          {activeTab === 'vehicles' && (
            <div className="w-full space-y-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full">
                {(['ALL', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'] as const).map(f => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setVehicleFilter(f)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors shrink-0 ${
                      vehicleFilter === f
                        ? 'bg-white text-black'
                        : 'bg-[#111111] text-white/70 border border-gray-800 hover:text-white'
                    }`}
                  >
                    {f.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {filteredVehicles.length === 0 ? (
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-white text-xs">
                  No vehicles found matching this status filter.
                </div>
              ) : (
                filteredVehicles.map(veh => {
                  const isPending = veh.listingStatus === 'PENDING_REVIEW';
                  const isApproved = veh.listingStatus === 'APPROVED';
                  const isRejected = veh.listingStatus === 'REJECTED';
                  return (
                    <div
                      key={veh.id}
                      className={`w-full bg-[#111111] border rounded-2xl p-3.5 shadow-sm space-y-2.5 ${
                        isPending ? 'border-[#2B5CE0]' : 'border-gray-800'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {veh.photos?.[0] && (
                          <img
                            src={veh.photos[0]}
                            alt={veh.vehicleName}
                            className="w-20 h-14 rounded-xl object-cover border border-gray-800 shrink-0 bg-gray-900"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-bold text-sm text-white truncate">{veh.vehicleName}</h4>
                              <p className="text-[11px] text-white/70 truncate">
                                Shop: <span className="text-white font-semibold">{veh.dealerName}</span>
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                isPending
                                  ? 'bg-[#2B5CE0] text-white'
                                  : isApproved
                                  ? 'bg-emerald-500/20 text-white border border-emerald-500/40'
                                  : isRejected
                                  ? 'bg-red-500/20 text-white border border-red-500/40'
                                  : 'bg-gray-800 text-white'
                              }`}
                            >
                              {isPending ? 'Pending' : isApproved ? 'Live' : veh.listingStatus}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-white/80 font-mono">
                            <span>{veh.year}</span>
                            <span>•</span>
                            <span className="capitalize">{veh.vehicleType}</span>
                            {veh.rcNumber && (
                              <>
                                <span>•</span>
                                <span>{veh.rcNumber}</span>
                              </>
                            )}
                            <span>•</span>
                            <span className="font-bold text-white">₹{Number(veh.pricePerDay || 0).toLocaleString('en-IN')}/day</span>
                          </div>
                          {veh.dealerStatus && veh.dealerStatus !== 'APPROVED' && (
                            <p className="text-[10px] text-amber-300 mt-1">
                              Dealer shop still pending verification — approve dealer in Dealers tab too so shop appears to customers.
                            </p>
                          )}
                        </div>
                      </div>

                      {!isApproved && (
                        <div className="flex gap-2 pt-0.5">
                          <button
                            disabled={actionLoadingId === veh.id}
                            onClick={() => handleApproveVehicle(veh.id)}
                            className="flex-1 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
                          >
                            {actionLoadingId === veh.id ? 'Approving...' : 'Approve Vehicle'}
                          </button>
                          <button
                            disabled={actionLoadingId === veh.id}
                            onClick={() => handleRejectVehicle(veh)}
                            className="px-4 py-2 bg-[#18181C] hover:bg-red-500/20 text-white text-xs font-bold rounded-xl border border-gray-800 transition-colors disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: INVOICES & BOOKINGS */}
          {activeTab === 'invoices' && (
            <div className="w-full space-y-3">
              {invoices.length === 0 ? (
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-white text-xs">
                  No platform invoices recorded yet.
                </div>
              ) : (
                invoices.map(inv => (
                  <div
                    key={inv.id}
                    className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white tracking-wide">{inv.bookingReference}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#1C1C22] text-gray-200 border border-gray-700 text-[10px] font-bold uppercase">
                        {inv.status}
                      </span>
                    </div>

                    <div className="text-white space-y-1">
                      <div className="font-semibold text-white">{inv.vehicleName} {inv.rcNumber ? `(${inv.rcNumber})` : ''}</div>
                      <div className="text-white text-[11px] flex items-center justify-between">
                        <div>
                          Customer: <span className="font-semibold">{inv.customerName}</span>
                          {inv.customerPhone && (
                            <span className="hidden sm:inline font-mono ml-1.5 text-white/90">• {inv.customerPhone}</span>
                          )}
                        </div>
                        {inv.customerPhone && (
                          <a
                            href={`tel:${inv.customerPhone.replace(/\s+/g, '')}`}
                            onClick={(e) => e.stopPropagation()}
                            className="sm:hidden w-6 h-6 rounded-lg bg-[#222226] hover:bg-[#2B5CE0] border border-gray-700/80 inline-flex items-center justify-center text-white transition-colors"
                            title={`Call Customer (${inv.customerPhone})`}
                            aria-label="Call Customer"
                          >
                            <Phone size={11} className="text-white" />
                          </a>
                        )}
                      </div>
                      <div className="text-white text-[11px] flex items-center justify-between">
                        <div>
                          Host: <span className="font-semibold">{inv.dealerName}</span>
                          {inv.dealerPhone && (
                            <span className="hidden sm:inline font-mono ml-1.5 text-white/90">• {inv.dealerPhone}</span>
                          )}
                        </div>
                        {inv.dealerPhone && (
                          <a
                            href={`tel:${inv.dealerPhone.replace(/\s+/g, '')}`}
                            onClick={(e) => e.stopPropagation()}
                            className="sm:hidden w-6 h-6 rounded-lg bg-[#222226] hover:bg-[#2B5CE0] border border-gray-700/80 inline-flex items-center justify-center text-white transition-colors"
                            title={`Call Host (${inv.dealerPhone})`}
                            aria-label="Call Host"
                          >
                            <Phone size={11} className="text-white" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="bg-[#18181C] rounded-xl p-2.5 flex items-center justify-between text-[11px] text-white">
                      <div>
                        <span className="text-white/80 block">Dates:</span>
                        <span className="text-white font-medium">{inv.startDate} - {inv.endDate}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-white/80 block">Total:</span>
                        <span className="text-white font-bold text-xs">₹{Number(inv.estimatedTotal).toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="w-full py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shadow-sm text-center"
                    >
                      View Invoice
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: POOLING (ID Proofs inspection + email termination only, no approval workflow) */}
          {activeTab === 'pooling' && (
            <div className="w-full space-y-3.5">
              {poolingMembers.length === 0 ? (
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-white text-xs">
                  No student pooling accounts found.
                </div>
              ) : (
                poolingMembers.map((member) => (
                  <div
                    key={member.id}
                    className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-white tracking-tight truncate">
                          {member.name || 'Student Pooler'}
                        </h3>
                        <p className="text-xs text-gray-300 mt-0.5 truncate">{member.collegeName}</p>
                        {member.email && (
                          <p className="text-[11px] text-white/90 font-mono mt-1 break-all">{member.email}</p>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#1C1C22] text-white border border-gray-700 text-[10px] font-bold shrink-0">
                        {member.ridesCount ?? 0} {member.ridesCount === 1 ? 'ride' : 'rides'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300">
                      <span>Phone: <span className="text-white font-semibold">{member.phone || '—'}</span></span>
                      <span>UPI: <span className="text-white font-mono">{member.upiId || '—'}</span></span>
                    </div>

                    <div className="bg-[#16161B] rounded-xl p-3 border border-gray-800/80 space-y-2">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block">
                        Submitted ID Proofs
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {member.collegeIdFrontUrl && (
                          <button
                            type="button"
                            onClick={() => openDocument(member.collegeIdFrontUrl, `${member.name || member.email} - College ID Front`)}
                            className="flex-1 min-w-[92px] py-2 px-2 rounded-xl bg-[#111111] hover:bg-[#1E1E24] border border-gray-800 text-[11px] font-semibold text-white transition-colors flex items-center justify-center gap-1"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>ID Front</span>
                          </button>
                        )}
                        {member.collegeIdBackUrl && (
                          <button
                            type="button"
                            onClick={() => openDocument(member.collegeIdBackUrl, `${member.name || member.email} - College ID Back`)}
                            className="flex-1 min-w-[92px] py-2 px-2 rounded-xl bg-[#111111] hover:bg-[#1E1E24] border border-gray-800 text-[11px] font-semibold text-white transition-colors flex items-center justify-center gap-1"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>ID Back</span>
                          </button>
                        )}
                        {member.dlUrl && (
                          <button
                            type="button"
                            onClick={() => openDocument(member.dlUrl, `${member.name || member.email} - Driving Licence Front`)}
                            className="flex-1 min-w-[92px] py-2 px-2 rounded-xl bg-[#111111] hover:bg-[#1E1E24] border border-gray-800 text-[11px] font-semibold text-white transition-colors flex items-center justify-center gap-1"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>{member.dlBackUrl ? 'DL Front' : 'Licence'}</span>
                          </button>
                        )}
                        {member.dlBackUrl && (
                          <button
                            type="button"
                            onClick={() => openDocument(member.dlBackUrl!, `${member.name || member.email} - Driving Licence Back`)}
                            className="flex-1 min-w-[92px] py-2 px-2 rounded-xl bg-[#111111] hover:bg-[#1E1E24] border border-gray-800 text-[11px] font-semibold text-white transition-colors flex items-center justify-center gap-1"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span>DL Back</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {member.email && (
                      <button
                        type="button"
                        onClick={() => setTerminateTarget(member)}
                        className="w-full py-2.5 rounded-xl bg-red-600/15 hover:bg-red-600 border border-red-500/40 text-red-200 hover:text-white text-xs font-bold transition-colors"
                      >
                        Terminate Account ({member.email})
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: CUSTOMERS */}
          {activeTab === 'customers' && (
            <div className="w-full space-y-3">
              {customers.length === 0 ? (
                <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-white text-xs">
                  No registered customers found.
                </div>
              ) : (
                customers.map(cust => (
                  <div
                    key={cust.id}
                    className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm flex items-center justify-between text-xs"
                  >
                    <div>
                      <h4 className="font-bold text-white">{cust.name}</h4>
                      <p className="text-[11px] text-white mt-0.5">{cust.email}</p>
                      <span className="text-[10px] text-white/80 uppercase tracking-wider block mt-1">
                        Joined: {new Date(cust.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="px-2.5 py-1 rounded-full bg-[#18181C] text-white border border-gray-800 text-[11px] font-bold">
                        {cust.bookingCount} booking(s)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* High-Resolution Document / Photo Inspection Modal with 0ms Instant Preview */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 animate-in fade-in duration-75">
          <div className="bg-[#111111] border border-gray-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl space-y-3">
            <div className="px-4 pt-4 flex items-center justify-between border-b border-gray-800 pb-3">
              <span className="text-xs font-bold text-white truncate max-w-[220px]">{previewDoc.title}</span>
              <a
                href={previewDoc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs px-2.5 py-1 bg-[#18181C] hover:bg-[#222226] text-white rounded-lg border border-gray-800 transition-colors font-medium"
              >
                Open Original
              </a>
            </div>

            <div className="p-3 sm:p-4 flex items-center justify-center max-h-[72vh] overflow-y-auto">
              {previewDoc.isPdf ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-[60vh] rounded-xl border border-gray-800 bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="max-h-[62vh] max-w-full w-auto object-contain rounded-xl border border-gray-800"
                />
              )}
            </div>

            <div className="px-4 pb-4">
              <button
                onClick={() => setPreviewDoc(null)}
                className="w-full py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Printable Invoice Inspection Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 animate-in fade-in duration-200">
          <div className="bg-[#111111] border border-gray-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-gray-800 flex items-center justify-between shrink-0 bg-[#141416]">
              <div>
                <span className="text-xs font-bold text-white block">
                  Invoice {selectedInvoice.bookingReference}
                </span>
                <span className="text-[11px] text-white block">
                  {selectedInvoice.customerName} • {selectedInvoice.vehicleName}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadInvoice}
                  disabled={downloadingPdf}
                  className="px-3 py-1.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  {downloadingPdf ? 'Exporting...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="text-white hover:text-white/80 text-xs px-2.5 py-1.5 rounded-lg bg-[#18181C] border border-gray-800"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* Scrollable Full-Width Scaled Printable Invoice Content */}
            <div ref={invoiceContainerRef} className="p-3 overflow-y-auto flex-1 bg-[#1E1E1E]">
              <div
                className="mx-auto bg-white rounded-xl shadow-lg overflow-hidden"
                style={{
                  width: `${Math.round(794 * invoiceScale)}px`,
                  height: `${Math.round(1123 * invoiceScale)}px`,
                }}
              >
                <div
                  style={{
                    width: '794px',
                    transform: `scale(${invoiceScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  <PrintableInvoiceCard
                    booking={buildInvoiceBookingProp(selectedInvoice)}
                    userType="customer"
                  />
                </div>
              </div>
              {/* Offscreen unscaled card for crisp full-resolution PDF export */}
              <div
                aria-hidden="true"
                className="fixed -left-[9999px] -top-[9999px] pointer-events-none opacity-0"
              >
                <PrintableInvoiceCard
                  ref={printableInvoiceRef}
                  booking={buildInvoiceBookingProp(selectedInvoice)}
                  userType="customer"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-gray-800 bg-[#141416] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 bg-[#18181C] hover:bg-[#222226] text-white text-xs font-semibold rounded-lg border border-gray-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* In-app Rejection Reason Modal (replaces native window.prompt) */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <div className="bg-[#141418] border border-gray-800 rounded-2xl p-5 max-w-xs w-full space-y-3.5 shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-white">
                Reject {rejectModal.kind === 'dealer' ? 'Dealer' : 'Vehicle'}?
              </h3>
              <p className="text-xs text-gray-400 mt-0.5 truncate">{rejectModal.title}</p>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block mb-1">
                Rejection Reason (Optional)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter reason for rejection..."
                className="w-full bg-[#1C1C22] border border-gray-700 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(actionLoadingId)}
                onClick={() => setRejectModal(null)}
                className="py-2.5 rounded-xl border border-gray-700 text-xs font-semibold text-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(actionLoadingId)}
                onClick={() => void handleConfirmReject()}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white disabled:opacity-50"
              >
                {actionLoadingId ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terminate Account Confirmation Modal */}
      {terminateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <div className="bg-[#141418] border border-gray-800 rounded-2xl p-5 max-w-xs w-full space-y-3.5 text-center shadow-2xl">
            <h3 className="text-base font-bold text-white">Terminate Account?</h3>
            <p className="text-xs text-gray-300 leading-relaxed">
              This will permanently terminate{' '}
              <span className="font-mono font-bold text-white break-all">{terminateTarget.email}</span>{' '}
              and remove all of its pooled rides and access.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={terminating}
                onClick={() => setTerminateTarget(null)}
                className="py-2.5 rounded-xl border border-gray-700 text-xs font-semibold text-gray-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={terminating}
                onClick={() => void handleConfirmTerminatePooling()}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white disabled:opacity-50"
              >
                {terminating ? 'Terminating...' : 'Terminate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </PullToRefresh>
  );
}
