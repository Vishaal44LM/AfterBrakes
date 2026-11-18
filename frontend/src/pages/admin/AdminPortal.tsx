import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AFTER_BRAKES_LOGO_DATA_URI } from '../../constants/logoBase64';

interface IdentityDoc {
  legalName?: string;
  phone?: string;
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
  shopTimings?: string;
  shopPhoto?: string;
  applicationStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  identityStatus?: string;
  locationStatus?: string;
  rejectionReason?: string;
  createdAt: string;
  identityDoc?: IdentityDoc | null;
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
  createdAt: string;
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

  const [activeTab, setActiveTab] = useState<'dealers' | 'invoices' | 'customers'>('dealers');
  const [dealerFilter, setDealerFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'>('ALL');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [dealers, setDealers] = useState<AdminDealer[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [invoices, setInvoices] = useState<AdminInvoice[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [previewDocUrl, setPreviewDocUrl] = useState<string | null>(null);
  const [previewDocTitle, setPreviewDocTitle] = useState<string>('');

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

  const getHeaders = () => ({
    headers: { Authorization: `Bearer ${token}` }
  });

  const loadData = async () => {
    if (!token || !isAuthorized) return;
    setLoading(true);
    try {
      const [statsRes, dealersRes, customersRes, invoicesRes] = await Promise.all([
        axios.get(`${apiBase}/admin/stats`, getHeaders()).catch(() => ({ data: { stats: null } })),
        axios.get(`${apiBase}/admin/dealers`, getHeaders()).catch(() => ({ data: { dealers: [] } })),
        axios.get(`${apiBase}/admin/customers`, getHeaders()).catch(() => ({ data: { customers: [] } })),
        axios.get(`${apiBase}/admin/invoices`, getHeaders()).catch(() => ({ data: { invoices: [] } }))
      ]);

      if (statsRes.data?.stats) setStats(statsRes.data.stats);
      if (dealersRes.data?.dealers) setDealers(dealersRes.data.dealers);
      if (customersRes.data?.customers) setCustomers(customersRes.data.customers);
      if (invoicesRes.data?.invoices) setInvoices(invoicesRes.data.invoices);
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

  const handleApproveDealer = async (dealerId: string) => {
    setActionLoadingId(dealerId);
    try {
      const res = await axios.post(`${apiBase}/admin/dealers/${dealerId}/approve`, {}, getHeaders());
      if (res.data?.success) {
        setDealers(prev => prev.map(d => d.id === dealerId ? { ...d, applicationStatus: 'APPROVED' } : d));
        if (stats) {
          setStats({
            ...stats,
            pendingDealers: Math.max(0, stats.pendingDealers - 1),
            approvedDealers: stats.approvedDealers + 1
          });
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to approve dealer.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectDealer = async (dealerId: string) => {
    const reason = window.prompt('Enter reason for rejection (optional):', 'Documents did not meet criteria.');
    if (reason === null) return; // cancelled

    setActionLoadingId(dealerId);
    try {
      const res = await axios.post(`${apiBase}/admin/dealers/${dealerId}/reject`, { reason }, getHeaders());
      if (res.data?.success) {
        setDealers(prev => prev.map(d => d.id === dealerId ? { ...d, applicationStatus: 'REJECTED', rejectionReason: reason } : d));
        if (stats) {
          setStats({
            ...stats,
            pendingDealers: Math.max(0, stats.pendingDealers - 1),
            rejectedDealers: stats.rejectedDealers + 1
          });
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject dealer.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Unauthorized view
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-sm w-full bg-[#111111] border border-gray-800 rounded-3xl p-8 shadow-2xl space-y-4">
          <div className="inline-block px-3 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-400 uppercase tracking-wider">
            Access Restricted
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Admin Authorization Required</h2>
          <p className="text-xs text-gray-400 leading-relaxed">
            The Admin Portal is strictly reserved for <span className="text-white font-medium">{ADMIN_EMAIL}</span>. Your current account does not have administrator privileges.
          </p>
          <div className="pt-2 flex flex-col gap-2.5">
            <button
              onClick={() => navigate('/explore')}
              className="w-full py-3 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shadow-md"
            >
              Return to Explore
            </button>
            <button
              onClick={() => {
                localStorage.clear();
                window.location.href = '/auth';
              }}
              className="w-full py-2.5 bg-[#18181C] hover:bg-[#222226] text-gray-300 text-xs font-semibold rounded-xl transition-colors border border-gray-800"
            >
              Switch Account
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

  return (
    <div
      className="min-h-screen bg-[#1E1E1E] text-white flex flex-col items-center max-w-md mx-auto w-full relative animate-in fade-in duration-150 font-sans px-5 pt-6 pb-24"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6rem)'
      }}
    >
      {/* Top Header */}
      <div className="w-full flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <img
            src={AFTER_BRAKES_LOGO_DATA_URI}
            alt="After Brakes"
            className="h-7 w-auto object-contain inline-block"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = '/logo-icon.png';
            }}
          />
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              Admin Portal
            </h1>
            <span className="text-[11px] text-gray-400 block">{ADMIN_EMAIL}</span>
          </div>
        </div>
        <button
          onClick={() => navigate('/profile')}
          className="text-xs px-3 py-1.5 bg-[#111111] hover:bg-[#181818] border border-gray-800 text-gray-300 rounded-xl transition-colors font-semibold"
        >
          Exit Admin
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="w-full grid grid-cols-2 gap-2.5 mb-5">
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold block">Pending Reviews</span>
          <span className={`text-2xl font-bold mt-1 block ${(stats?.pendingDealers || 0) > 0 ? 'text-[#608afa]' : 'text-white'}`}>
            {stats?.pendingDealers ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold block">Active Dealers</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.approvedDealers ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold block">Total Invoices</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.totalInvoices ?? 0}
          </span>
        </div>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold block">Customers</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {stats?.totalCustomers ?? 0}
          </span>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="w-full flex bg-[#111111] border border-gray-800 rounded-2xl p-1 mb-5 shadow-sm">
        <button
          onClick={() => setActiveTab('dealers')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-colors ${
            activeTab === 'dealers' ? 'bg-[#2B5CE0] text-white shadow-sm' : 'text-gray-400 hover:text-white'
          }`}
        >
          Dealers ({dealers.length})
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-colors ${
            activeTab === 'invoices' ? 'bg-[#2B5CE0] text-white shadow-sm' : 'text-gray-400 hover:text-white'
          }`}
        >
          Invoices ({invoices.length})
        </button>
        <button
          onClick={() => setActiveTab('customers')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition-colors ${
            activeTab === 'customers' ? 'bg-[#2B5CE0] text-white shadow-sm' : 'text-gray-400 hover:text-white'
          }`}
        >
          Customers ({customers.length})
        </button>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="w-full py-16 flex flex-col items-center justify-center text-center">
          <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin mb-3" />
          <span className="text-xs text-gray-400">Loading admin records...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: DEALERS MANAGEMENT */}
      {activeTab === 'dealers' && (
        <div className="w-full space-y-4">
          {/* Sub-filters */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full">
            {(['ALL', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'] as const).map(f => (
              <button
                key={f}
                onClick={() => setDealerFilter(f)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors shrink-0 ${
                  dealerFilter === f
                    ? 'bg-white text-black'
                    : 'bg-[#111111] text-gray-400 border border-gray-800 hover:text-white'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>

          {filteredDealers.length === 0 ? (
            <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-gray-400 text-xs">
              No dealers found matching this status filter.
            </div>
          ) : (
            filteredDealers.map(dealer => {
              const isPending = dealer.applicationStatus === 'PENDING_REVIEW';
              const isApproved = dealer.applicationStatus === 'APPROVED';
              const isRejected = dealer.applicationStatus === 'REJECTED';
              const doc = dealer.identityDoc;

              return (
                <div
                  key={dealer.id}
                  className={`w-full bg-[#111111] border rounded-2xl p-5 shadow-md space-y-4 transition-all ${
                    isPending ? 'border-[#2B5CE0]/60 ring-1 ring-[#2B5CE0]/30' : 'border-gray-800'
                  }`}
                >
                  {/* Dealer Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-white tracking-tight">{dealer.businessName}</h3>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {dealer.ownerName ? `Owner: ${dealer.ownerName}` : 'Dealer Host'}
                      </p>
                    </div>
                    <div>
                      {isPending && (
                        <span className="px-2.5 py-1 rounded-full bg-[#2B5CE0]/20 text-[#608afa] border border-[#2B5CE0]/40 text-[10px] font-bold uppercase tracking-wider">
                          Under Review
                        </span>
                      )}
                      {isApproved && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider">
                          Active Host
                        </span>
                      )}
                      {isRejected && (
                        <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-bold uppercase tracking-wider">
                          Rejected
                        </span>
                      )}
                      {dealer.applicationStatus === 'DRAFT' && (
                        <span className="px-2.5 py-1 rounded-full bg-gray-800 text-gray-400 text-[10px] font-bold uppercase tracking-wider">
                          Draft
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dealer Info Block */}
                  <div className="bg-[#18181C] rounded-xl p-3 text-xs space-y-1.5 text-gray-300">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Contact:</span>
                      <span className="font-medium text-white">{dealer.phone || 'N/A'} • {dealer.email || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Address:</span>
                      <span className="font-medium text-white text-right max-w-[200px] truncate">{dealer.fullAddress || 'N/A'}</span>
                    </div>
                    {dealer.shopTimings && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Timings:</span>
                        <span className="font-medium text-white">{dealer.shopTimings}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-gray-500">Fleet:</span>
                      <span className="font-medium text-white">{dealer.vehicleCount || 0} vehicle(s)</span>
                    </div>
                    {dealer.rejectionReason && (
                      <div className="pt-1 text-red-400 text-[11px]">
                        Reason: {dealer.rejectionReason}
                      </div>
                    )}
                  </div>

                  {/* Documents & Photos Review Section */}
                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                      Verification Documents &amp; Shop Photo
                    </span>

                    <div className="grid grid-cols-3 gap-2">
                      {/* Shop Photo */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-gray-500 truncate">Shop Photo</span>
                        {dealer.shopPhoto ? (
                          <div
                            onClick={() => {
                              setPreviewDocUrl(dealer.shopPhoto || null);
                              setPreviewDocTitle(`${dealer.businessName} - Shop Photo`);
                            }}
                            className="h-16 w-full rounded-lg bg-[#222222] border border-gray-800 overflow-hidden cursor-pointer relative group"
                          >
                            <img src={dealer.shopPhoto} alt="Shop" className="h-full w-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold text-white">
                              View
                            </div>
                          </div>
                        ) : (
                          <div className="h-16 w-full rounded-lg bg-[#18181C] border border-gray-800/60 flex items-center justify-center text-[10px] text-gray-600">
                            Not uploaded
                          </div>
                        )}
                      </div>

                      {/* Aadhaar Card */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-gray-500 truncate">Aadhaar Card</span>
                        {doc?.aadhaarFrontUrl ? (
                          <div
                            onClick={() => {
                              setPreviewDocUrl(doc.aadhaarFrontUrl || null);
                              setPreviewDocTitle(`${dealer.ownerName || dealer.businessName} - Aadhaar Card`);
                            }}
                            className="h-16 w-full rounded-lg bg-[#222222] border border-gray-800 overflow-hidden cursor-pointer relative group"
                          >
                            <img src={doc.aadhaarFrontUrl} alt="Aadhaar" className="h-full w-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold text-white">
                              View
                            </div>
                          </div>
                        ) : (
                          <div className="h-16 w-full rounded-lg bg-[#18181C] border border-gray-800/60 flex items-center justify-center text-[10px] text-gray-600">
                            Not uploaded
                          </div>
                        )}
                      </div>

                      {/* Driving Licence */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-gray-500 truncate">Driving Licence</span>
                        {doc?.dlFrontUrl ? (
                          <div
                            onClick={() => {
                              setPreviewDocUrl(doc.dlFrontUrl || null);
                              setPreviewDocTitle(`${dealer.ownerName || dealer.businessName} - Driving Licence`);
                            }}
                            className="h-16 w-full rounded-lg bg-[#222222] border border-gray-800 overflow-hidden cursor-pointer relative group"
                          >
                            <img src={doc.dlFrontUrl} alt="DL" className="h-full w-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold text-white">
                              View
                            </div>
                          </div>
                        ) : (
                          <div className="h-16 w-full rounded-lg bg-[#18181C] border border-gray-800/60 flex items-center justify-center text-[10px] text-gray-600">
                            Not uploaded
                          </div>
                        )}
                      </div>
                    </div>

                    {(doc?.aadhaarNumber || doc?.dlNumber) && (
                      <div className="text-[10px] text-gray-400 flex gap-3 pt-1">
                        {doc.aadhaarNumber && <span>Aadhaar: •••• {doc.aadhaarNumber.slice(-4)}</span>}
                        {doc.dlNumber && <span>DL: {doc.dlNumber}</span>}
                      </div>
                    )}
                  </div>

                  {/* Review Actions */}
                  <div className="pt-2 flex gap-2">
                    {dealer.applicationStatus !== 'APPROVED' ? (
                      <>
                        <button
                          disabled={actionLoadingId === dealer.id}
                          onClick={() => handleApproveDealer(dealer.id)}
                          className="flex-1 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] active:bg-[#1f44a8] text-white text-xs font-bold rounded-xl transition-colors shadow-md disabled:opacity-50"
                        >
                          {actionLoadingId === dealer.id ? 'Approving...' : 'Approve Dealer'}
                        </button>
                        <button
                          disabled={actionLoadingId === dealer.id}
                          onClick={() => handleRejectDealer(dealer.id)}
                          className="px-4 py-2.5 bg-[#18181C] hover:bg-red-500/20 text-red-400 text-xs font-bold rounded-xl border border-gray-800 transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <div className="w-full py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-center text-xs font-semibold text-emerald-400">
                        Dealer is Verified &amp; Active
                      </div>
                    )}
                  </div>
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
            <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-gray-400 text-xs">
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
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-[#608afa] border border-blue-500/30 text-[10px] font-bold uppercase">
                    {inv.status}
                  </span>
                </div>

                <div className="text-gray-300">
                  <div className="font-semibold text-white">{inv.vehicleName} {inv.rcNumber ? `(${inv.rcNumber})` : ''}</div>
                  <div className="text-gray-400 text-[11px] mt-0.5">
                    Customer: <span className="text-white">{inv.customerName}</span> {inv.customerPhone ? `• ${inv.customerPhone}` : ''}
                  </div>
                  <div className="text-gray-400 text-[11px]">
                    Host: <span className="text-white">{inv.dealerName}</span>
                  </div>
                </div>

                <div className="bg-[#18181C] rounded-xl p-2.5 flex items-center justify-between text-[11px] text-gray-300">
                  <div>
                    <span className="text-gray-500 block">Dates:</span>
                    <span>{inv.startDate} - {inv.endDate}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-gray-500 block">Total:</span>
                    <span className="text-white font-bold text-xs">₹{Number(inv.estimatedTotal).toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <button
                  onClick={() => navigate(`/invoice-preview?ref=${inv.bookingReference}`)}
                  className="w-full py-2 bg-[#18181C] hover:bg-[#202024] text-white text-[11px] font-semibold rounded-xl border border-gray-800 transition-colors text-center"
                >
                  View Invoice Preview →
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: CUSTOMERS */}
      {activeTab === 'customers' && (
        <div className="w-full space-y-3">
          {customers.length === 0 ? (
            <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center text-gray-400 text-xs">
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
                  <p className="text-[11px] text-gray-400 mt-0.5">{cust.email}</p>
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider block mt-1">
                    Joined: {new Date(cust.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-right">
                  <span className="px-2.5 py-1 rounded-full bg-[#18181C] text-gray-300 border border-gray-800 text-[11px] font-bold">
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

      {/* High-Resolution Document / Photo Inspection Modal */}
      {previewDocUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[#111111] border border-gray-800 rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl space-y-3">
            <div className="px-4 pt-4 flex items-center justify-between border-b border-gray-800 pb-3">
              <span className="text-xs font-bold text-white truncate max-w-[240px]">{previewDocTitle}</span>
              <button
                onClick={() => setPreviewDocUrl(null)}
                className="text-gray-400 hover:text-white text-xs px-2 py-1 rounded bg-[#18181C]"
              >
                ✕ Close
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[70vh] overflow-y-auto">
              <img
                src={previewDocUrl}
                alt="Document Preview"
                className="max-h-[60vh] w-auto object-contain rounded-xl border border-gray-800"
              />
            </div>
            <div className="px-4 pb-4">
              <button
                onClick={() => setPreviewDocUrl(null)}
                className="w-full py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
