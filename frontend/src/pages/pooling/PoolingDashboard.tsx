import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarCheck, FileText, Phone, Plus, Trash2, User } from 'lucide-react';
import {
  deletePoolingRide,
  getHostPoolingBookings,
  getMyPoolingRides,
  getPoolingProfile,
  isPoolingRideExpired,
  readCachedHostBookings,
  readCachedMyRides,
  setExploreMode,
  type PoolingBooking,
  type PoolingProfile,
  type PoolingRide,
} from '../../services/poolingService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { getGmapsLocationUrl } from '../../utils/maps';
import PoolingChatView, { refreshPoolingChat } from '../../components/pooling/PoolingChatView';
import RideShareModal from '../../components/pooling/RideShareModal';
import RcPlateBadge from '../../components/common/RcPlateBadge';
import { clearSessionStoragePreservingConsent } from '../../components/common/CookieBanner';
import PullToRefresh from '../../components/common/PullToRefresh';

type PoolingTab = 'listings' | 'bookings' | 'chat' | 'profile';

function formatShortRideDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function PoolingDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<PoolingTab>(() => {
    const t = searchParams.get('tab');
    return t === 'bookings' || t === 'chat' || t === 'profile' ? t : 'listings';
  });

  const [profile, setProfile] = useState<PoolingProfile | null>(() => {
    try {
      const raw = localStorage.getItem('ab_pooling_profile');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [rides, setRides] = useState<PoolingRide[]>(() => readCachedMyRides());
  const [bookings, setBookings] = useState<PoolingBooking[]>(() => readCachedHostBookings());
  const [loading, setLoading] = useState(() => readCachedMyRides().length === 0);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [rideToDelete, setRideToDelete] = useState<PoolingRide | null>(null);
  const [shareRide, setShareRide] = useState<PoolingRide | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [chatTarget, setChatTarget] = useState<{ rideId?: string; participantId?: string }>({});

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'listings' || t === 'bookings' || t === 'chat' || t === 'profile') {
      setActiveTab(t);
    }
  }, [searchParams]);

  const loadData = async () => {
    if (rides.length === 0) setLoading(true);
    try {
      const [profRes, myRides, hostBookings] = await Promise.all([
        getPoolingProfile(),
        getMyPoolingRides().catch(() => []),
        getHostPoolingBookings().catch(() => []),
      ]);
      if (profRes.profile) setProfile(profRes.profile);
      setRides(myRides);
      setBookings(hostBookings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleTabChange = (tab: PoolingTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleConfirmDeleteRide = async () => {
    if (!rideToDelete || deleting) return;
    setDeleting(true);
    try {
      const ok = await deletePoolingRide(rideToDelete.id);
      if (ok) {
        setRides(prev => prev.filter(r => r.id !== rideToDelete.id));
      }
      setRideToDelete(null);
    } catch {
      alert('Failed to delete ride. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const activeRides = rides.filter(r => !isPoolingRideExpired(r.date, r.time));
  const filteredBookings = bookings.filter((b) => {
    const pastOrCancelled = isPoolingRideExpired(b.date, b.time) || b.status === 'CANCELLED';
    if (bookingFilter === 'all') return true;
    if (bookingFilter === 'upcoming') return !pastOrCancelled;
    return pastOrCancelled;
  });

  const handlePullRefresh = async () => {
    await Promise.all([
      loadData(),
      activeTab === 'chat' ? refreshPoolingChat() : Promise.resolve(),
    ]);
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh} disabled={Boolean(rideToDelete || shareRide)}>
    <div className="min-h-screen min-h-[100dvh] bg-[#1E1E1E] text-white flex flex-col font-sans max-w-md mx-auto w-full relative">
      <main
        className="flex-1 px-5 pt-6 max-w-md mx-auto w-full"
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
          paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8rem)',
        }}
      >
        {/* TAB 1: LISTINGS (Posted Rides) */}
        {activeTab === 'listings' && (
          <div className="space-y-4">
            <div className="w-full mb-5 flex justify-between items-center gap-2">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Your Rides</h1>
              <button
                type="button"
                onClick={() => navigate('/pooling/onboard?mode=addRide')}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shrink-0 shadow-sm"
              >
                <Plus size={14} />
                <span>Post Ride</span>
              </button>
            </div>

            {loading && activeRides.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">Loading your rides…</div>
            ) : activeRides.length === 0 ? (
              <div className="bg-[#111111] rounded-2xl p-8 border border-gray-800 text-center space-y-3 mt-6">
                <FileText size={36} className="mx-auto text-gray-600" />
                <h3 className="text-base font-bold text-white">No rides posted yet</h3>
                <p className="text-xs text-gray-400 max-w-xs mx-auto">
                  Post a ride for fellow college students to split travel costs on your route.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/pooling/onboard?mode=addRide')}
                  className="px-5 py-2.5 bg-[#2B5CE0] text-white text-xs font-bold rounded-xl"
                >
                  Create a Ride
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {activeRides.map((ride) => (
                  <div
                    key={ride.id}
                    onClick={() => setShareRide(ride)}
                    className="bg-[#111111] border border-gray-800 hover:border-gray-700 rounded-2xl p-4 shadow-sm flex items-stretch justify-between gap-4 cursor-pointer transition-colors"
                  >
                    {/* Left: Route timeline + short date */}
                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
                          <span className="text-[15px] font-bold text-white truncate">
                            {ride.from}
                          </span>
                        </div>

                        <div className="ml-[4px] my-1 h-4 border-l-2 border-dashed border-gray-600" />

                        <div className="flex items-center gap-2.5 min-w-0">
                          <svg
                            className="w-3.5 h-3.5 text-gray-200 shrink-0 -ml-0.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polygon points="3 11 22 2 13 21 11 13 3 11" />
                          </svg>
                          <span className="text-[15px] font-bold text-white truncate">
                            {ride.to}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300 font-medium pt-0.5">
                        <svg
                          className="w-3.5 h-3.5 text-gray-400 shrink-0"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                          <line x1="16" y1="2" x2="16" y2="6" />
                          <line x1="8" y1="2" x2="8" y2="6" />
                          <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        <span>{formatShortRideDate(ride.date)}</span>
                        <span className="text-gray-600">&bull;</span>
                        <span className="text-gray-400 capitalize">{ride.vehicleType}</span>
                        {ride.rcNumber && <RcPlateBadge plateNumber={ride.rcNumber} size="sm" />}
                      </div>
                    </div>

                    {/* Right: Time, fare pp, seats + delete */}
                    <div className="flex flex-col items-end justify-between shrink-0 text-right">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-end gap-1.5 text-xs text-gray-200 font-medium whitespace-nowrap">
                          <svg
                            className="w-3.5 h-3.5 text-gray-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          <span>{ride.time}</span>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 text-xs text-white font-bold whitespace-nowrap">
                          <svg
                            className="w-3.5 h-3.5 text-gray-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                            <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                            <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
                          </svg>
                          <span>₹{ride.pricePerSeat} pp</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        {(() => {
                          const bookedSeats = Math.max(0, ride.totalSeats - ride.availableSeats);
                          if (bookedSeats > 0) {
                            return (
                              <span className="px-2.5 py-1 rounded-lg bg-[#1C1C22] border border-gray-800 text-white text-[10px] font-bold whitespace-nowrap">
                                {bookedSeats}/{ride.totalSeats} booked
                              </span>
                            );
                          }
                          return (
                            <span className="px-2.5 py-1 rounded-lg bg-[#1C1C22] border border-gray-800 text-white text-[10px] font-semibold whitespace-nowrap">
                              {ride.totalSeats} {ride.totalSeats === 1 ? 'seat' : 'seats'} open
                            </span>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShareRide(ride);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-[11px] font-bold transition-colors shrink-0"
                        >
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRideToDelete(ride);
                          }}
                          className="p-2 rounded-xl bg-[#1A1A1E] hover:bg-[#26262C] text-white border border-gray-800 transition-colors shrink-0"
                          title="Delete ride"
                          aria-label="Delete ride"
                        >
                          <Trash2 size={14} className="text-white" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BOOKINGS */}
        {activeTab === 'bookings' && (
          <div className="space-y-4">
            <div className="w-full mb-5">
              <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Ride Bookings</h1>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {(['all', 'upcoming', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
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
              <div className="bg-[#111111] rounded-2xl p-8 border border-gray-800 text-center space-y-2 mt-6">
                <CalendarCheck size={34} className="mx-auto text-gray-600" />
                <h3 className="text-base font-bold text-white">No seat bookings yet</h3>
                <p className="text-xs text-gray-400">Fellow student seat bookings will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookings.map((b) => {
                  const pLat = b.pickupLat ?? b.fromLat;
                  const pLng = b.pickupLng ?? b.fromLng;
                  const dLat = b.dropLat ?? b.toLat;
                  const dLng = b.dropLng ?? b.toLng;
                  const pickupUrl = getGmapsLocationUrl(pLat, pLng, b.pickupLocation || b.from);
                  const dropUrl = getGmapsLocationUrl(dLat, dLng, b.dropLocation || b.to);
                  const hasBothCoords = Number.isFinite(pLat) && Number.isFinite(pLng) && Number.isFinite(dLat) && Number.isFinite(dLng);
                  const routeDirectionsUrl = hasBothCoords
                    ? `https://www.google.com/maps/dir/?api=1&origin=${pLat},${pLng}&destination=${dLat},${dLng}`
                    : `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(b.pickupLocation || b.from)}&destination=${encodeURIComponent(b.dropLocation || b.to)}`;
                  return (
                  <div key={b.id} className="bg-[#111111] border border-gray-800 rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-white shrink-0">{b.bookingReference}</span>
                        {b.rcNumber && <RcPlateBadge plateNumber={b.rcNumber} size="sm" />}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#1C1C22] text-gray-200 border border-gray-700 text-[10px] font-bold uppercase shrink-0">
                        {b.seatsBooked} {b.seatsBooked === 1 ? 'Seat' : 'Seats'}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">{b.from} → {b.to}</p>
                      <p className="text-gray-400 mt-0.5">{formatDateDDMMYYYY(b.date)} &bull; {b.time}</p>
                    </div>

                    <div className="bg-[#16161B] border border-gray-800 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gray-300 truncate">
                          <span className="text-gray-500">Pickup: </span>
                          <span className="text-white font-semibold">{b.pickupLocation || b.from}</span>
                        </span>
                        <a
                          href={pickupUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-[10px] font-bold shrink-0"
                        >
                          Maps ↗
                        </a>
                      </div>
                      <div className="h-px bg-gray-800/80" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gray-300 truncate">
                          <span className="text-gray-500">Drop: </span>
                          <span className="text-white font-semibold">{b.dropLocation || b.to}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={dropUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#22222A] hover:bg-[#2E2E38] border border-gray-700 text-white text-[10px] font-bold"
                          >
                            Maps ↗
                          </a>
                          <a
                            href={routeDirectionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-[10px] font-bold transition-colors"
                          >
                            Route ↗
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <span className="text-gray-400">Passenger: </span>
                        <span className="text-white font-semibold">{b.passengerName}</span>
                      </div>
                      <span className="text-white font-bold">₹{b.totalAmount}</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      {b.passengerPhone && (
                        <a
                          href={`tel:${b.passengerPhone.replace(/\s+/g, '')}`}
                          className="flex-1 py-2 rounded-xl bg-[#1A1A1E] border border-gray-800 text-white font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Phone size={12} /> Call
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setChatTarget({ rideId: b.rideId, participantId: b.passengerUserId });
                          handleTabChange('chat');
                        }}
                        className="flex-1 py-2 rounded-xl bg-[#2B5CE0] text-white font-bold text-center"
                      >
                        Chat
                      </button>
                    </div>
                  </div>
                );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CHAT (Replaces Calendar) */}
        {activeTab === 'chat' && (
          <PoolingChatView
            mode="host"
            initialRideId={chatTarget.rideId}
            initialParticipantId={chatTarget.participantId}
          />
        )}

        {/* TAB 4: PROFILE */}
        {activeTab === 'profile' && (
          <div className="space-y-5">
            <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Pooling Profile</h1>

            <div className="w-full bg-[#111111] rounded-[2rem] py-7 px-6 flex flex-col items-center justify-center border border-gray-800 shadow-lg">
              <h2 className="text-xl font-bold text-white tracking-tight text-center">
                {profile?.name || 'Student Partner'}
              </h2>
              <span className="text-xs text-gray-400 mt-1 text-center">
                {profile?.collegeName || 'University / College Student'}
              </span>
              {profile?.upiId && (
                <span className="text-[11px] font-mono text-gray-400 mt-1">
                  UPI: {profile.upiId}
                </span>
              )}
              <span className="mt-3 px-4 py-1 rounded-full bg-[#2B5CE0] text-white text-xs font-semibold shadow-sm">
                Verified Student Pooler
              </span>
            </div>

            <div className="w-full bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden shadow-md">
              <button
                type="button"
                onClick={() => {
                  setExploreMode('pooling');
                  navigate('/explore');
                }}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] transition-colors text-left"
              >
                <span className="text-sm font-semibold text-white">Find Pool</span>
                <span className="text-xs text-gray-400">→</span>
              </button>

              <div className="h-px bg-gray-800 mx-5" />

              <button
                type="button"
                onClick={() => navigate('/pooling/onboard?mode=account')}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] transition-colors text-left"
              >
                <span className="text-sm font-semibold text-white">Account Details</span>
                <span className="text-xs text-gray-500">→</span>
              </button>

              <div className="h-px bg-gray-800 mx-5" />

              <button
                type="button"
                onClick={() => navigate('/pooling/legal')}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] transition-colors text-left"
              >
                <div>
                  <span className="text-sm font-semibold text-white block">Legal</span>
                  <span className="text-[11px] text-gray-500">Terms &amp; Privacy Policy</span>
                </div>
                <span className="text-xs text-gray-500">→</span>
              </button>

              <div className="h-px bg-gray-800 mx-5" />

              <button
                type="button"
                onClick={() => {
                  clearSessionStoragePreservingConsent();
                  navigate('/auth', { replace: true });
                }}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-[#181818] transition-colors text-left"
              >
                <span className="text-sm font-semibold text-red-400">Log out</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Delete Ride Confirmation Modal */}
      {rideToDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80">
          <div className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[330px] w-full space-y-3.5 text-center shadow-2xl">
            <h3 className="text-base font-bold text-white">Delete this ride?</h3>
            <p className="text-xs text-gray-400">
              {rideToDelete.from} → {rideToDelete.to} on {formatDateDDMMYYYY(rideToDelete.date)}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setRideToDelete(null)}
                className="py-2.5 rounded-xl border border-gray-700 text-xs font-semibold text-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteRide()}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Navigation Bar: Listings, Bookings, Chat, Profile */}
      <nav
        className="fixed left-0 right-0 z-50 px-4 pointer-events-none"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
      >
        <div className="max-w-[340px] mx-auto bg-[#1C1C1C] rounded-[2rem] p-1.5 border border-gray-800 shadow-2xl pointer-events-auto">
          <ul className="flex justify-between items-center">
            <li className="flex-1">
              <button
                type="button"
                onClick={() => handleTabChange('listings')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-colors duration-75 active:scale-95 touch-manipulation ${
                  activeTab === 'listings' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <FileText size={20} className={`mb-1 ${activeTab === 'listings' ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
                <span className={`text-[10px] font-medium ${activeTab === 'listings' ? 'text-white' : 'text-gray-400'}`}>
                  Listings
                </span>
              </button>
            </li>

            <li className="flex-1">
              <button
                type="button"
                onClick={() => handleTabChange('bookings')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-colors duration-75 active:scale-95 touch-manipulation ${
                  activeTab === 'bookings' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <CalendarCheck size={20} className={`mb-1 ${activeTab === 'bookings' ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
                <span className={`text-[10px] font-medium ${activeTab === 'bookings' ? 'text-white' : 'text-gray-400'}`}>
                  Bookings
                </span>
              </button>
            </li>

            <li className="flex-1">
              <button
                type="button"
                onClick={() => handleTabChange('chat')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-colors duration-75 active:scale-95 touch-manipulation ${
                  activeTab === 'chat' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`mb-1 ${activeTab === 'chat' ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className={`text-[10px] font-medium ${activeTab === 'chat' ? 'text-white' : 'text-gray-400'}`}>
                  Chat
                </span>
              </button>
            </li>

            <li className="flex-1">
              <button
                type="button"
                onClick={() => handleTabChange('profile')}
                className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-[1.5rem] transition-colors duration-75 active:scale-95 touch-manipulation ${
                  activeTab === 'profile' ? 'bg-[#2A2A2A]' : 'hover:bg-[#252525]'
                }`}
              >
                <User size={20} className={`mb-1 ${activeTab === 'profile' ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
                <span className={`text-[10px] font-medium ${activeTab === 'profile' ? 'text-white' : 'text-gray-400'}`}>
                  Profile
                </span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      <RideShareModal ride={shareRide} onClose={() => setShareRide(null)} />
    </div>
    </PullToRefresh>
  );
}
