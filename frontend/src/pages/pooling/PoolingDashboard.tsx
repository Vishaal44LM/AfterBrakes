import NotificationsRow from '../../components/common/NotificationsRow';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarCheck, Clock, FileText, Navigation, Plus, Share2, Trash2, User } from 'lucide-react';
import {
  deletePoolingRide,
  getHostPoolingBookings,
  getMyPoolingRides,
  getPoolingProfile,
  isPoolingRideExpired,
  isPoolingTripOver,
  knownMyPoolingRides,
  readCachedHostBookings,
  readCachedMyRides,
  setExploreMode,
  type PoolingBooking,
  type PoolingProfile,
  type PoolingRide,
} from '../../services/poolingService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { formatCompactPlace } from '../../utils/maps';
import PoolingBookingCard from '../../components/pooling/PoolingBookingCard';
import PoolingChatView, { refreshPoolingChat } from '../../components/pooling/PoolingChatView';
import RideShareModal from '../../components/pooling/RideShareModal';
import StarScore from '../../components/common/StarScore';
import { clearSessionStoragePreservingConsent } from '../../components/common/CookieBanner';
import PullToRefresh from '../../components/common/PullToRefresh';
import FloatingBottomNav from '../../components/common/FloatingBottomNav';
import poolCarImg from '../../assets/pool-car.jpg?inline';
import poolBikeImg from '../../assets/pool-bike.jpg?inline';
import poolScootyImg from '../../assets/pool-scooty.jpg?inline';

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
  const [loading, setLoading] = useState(() => !knownMyPoolingRides());
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [rideToDelete, setRideToDelete] = useState<PoolingRide | null>(null);
  const [shareRide, setShareRide] = useState<PoolingRide | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [rideSyncError, setRideSyncError] = useState('');
  const [chatTarget, setChatTarget] = useState<{ rideId?: string; participantId?: string }>(() => ({
    rideId: searchParams.get('rideId') || undefined,
    participantId: searchParams.get('participantId') || undefined,
  }));

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'listings' || t === 'bookings' || t === 'chat' || t === 'profile') {
      setActiveTab(t);
    }
    // A chat notification or email opens straight into that chat.
    const rideId = searchParams.get('rideId');
    if (t === 'chat' && rideId) setChatTarget({ rideId, participantId: searchParams.get('participantId') || undefined });
  }, [searchParams]);

  const loadData = async () => {
    if (!knownMyPoolingRides() && rides.length === 0) setLoading(true);
    try {
      const [profRes, myRides, hostBookings] = await Promise.all([
        getPoolingProfile().catch(() => null),
        getMyPoolingRides().catch(() => null),
        getHostPoolingBookings().catch(() => null),
      ]);
      if (profRes?.profile) setProfile(profRes.profile);
      if (myRides !== null) setRides(myRides);
      if (hostBookings !== null) setBookings(hostBookings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const pendingErr = sessionStorage.getItem('ab_pooling_ride_error');
      if (pendingErr) {
        sessionStorage.removeItem('ab_pooling_ride_error');
        setRideSyncError(pendingErr);
      }
    } catch {}
    void loadData();
    const handleLiveSync = () => {
      if (document.visibilityState === 'visible') {
        void loadData();
      }
    };
    const handlePoolingEvent = () => {
      setRides(readCachedMyRides());
      try {
        const pendingErr = sessionStorage.getItem('ab_pooling_ride_error');
        if (pendingErr) {
          sessionStorage.removeItem('ab_pooling_ride_error');
          setRideSyncError(pendingErr);
        }
      } catch {}
      void loadData();
    };
    window.addEventListener('focus', handlePoolingEvent);
    window.addEventListener('ab_pooling_updated', handlePoolingEvent);
    document.addEventListener('visibilitychange', handleLiveSync);
    return () => {
      window.removeEventListener('focus', handlePoolingEvent);
      window.removeEventListener('ab_pooling_updated', handlePoolingEvent);
      document.removeEventListener('visibilitychange', handleLiveSync);
    };
  }, []);

  const handleTabChange = (tab: PoolingTab, preserveChatTarget = false) => {
    if (!preserveChatTarget) {
      setChatTarget({});
    }
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleConfirmDeleteRide = () => {
    if (!rideToDelete) return;
    const targetRide = rideToDelete;
    const previousRides = rides;
    setDeleteError('');
    setRides(prev => prev.filter(r => r.id !== targetRide.id));
    setRideToDelete(null);
    void deletePoolingRide(targetRide.id)
      .then((ok) => {
        if (!ok) {
          setRides(previousRides);
          setRideSyncError('Failed to delete ride. Please try again.');
        }
      })
      .catch((err: any) => {
        setRides(previousRides);
        setRideSyncError(err?.response?.data?.message || 'Failed to delete ride. Please try again.');
      });
  };

  const activeRides = rides.filter(r => !isPoolingRideExpired(r.date, r.time));
  const filteredBookings = bookings.filter((b) => {
    const pastOrCancelled = isPoolingTripOver(b) || b.status === 'CANCELLED';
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
              {activeRides.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/pooling/onboard?mode=addRide')}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shrink-0 shadow-sm"
                >
                  <Plus size={14} />
                  <span>Post Ride</span>
                </button>
              )}
            </div>

            {rideSyncError && (
              <div role="alert" className="bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-red-300">
                <span>{rideSyncError}</span>
                <button type="button" onClick={() => setRideSyncError('')} className="text-red-200 font-semibold">Dismiss</button>
              </div>
            )}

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
                {activeRides.map((ride) => {
                  const bookedSeats = Math.max(0, ride.totalSeats - ride.availableSeats);
                  const hasBookedSeat =
                    bookedSeats > 0 ||
                    bookings.some((b) => b.rideId === ride.id && b.status !== 'CANCELLED');
                  const fromLabel = formatCompactPlace(ride.from) || ride.from;
                  const toLabel = formatCompactPlace(ride.to) || ride.to;
                  const vehicleImg =
                    ride.vehicleType === 'scooty'
                      ? poolScootyImg
                      : ride.vehicleType === 'bike'
                      ? poolBikeImg
                      : poolCarImg;
                  const vehicleAlt =
                    ride.vehicleType === 'scooty'
                      ? 'Scooty'
                      : ride.vehicleType === 'bike'
                      ? 'Bike'
                      : 'Car';

                  return (
                    <div
                      key={ride.id}
                      onClick={() => setShareRide(ride)}
                      className="bg-[#111111] border border-gray-800 hover:border-gray-700 rounded-2xl p-4 shadow-sm space-y-3 cursor-pointer transition-colors"
                    >
                      {/* Top strip: Compact vehicle artwork + date on left, time + fare on right */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={vehicleImg}
                            alt={vehicleAlt}
                            loading="eager"
                            decoding="sync"
                            className="h-6 w-10 object-contain mix-blend-screen shrink-0 pointer-events-none select-none"
                          />
                          {(ride.vehicleManufacturer || ride.vehicleModel) && (
                            <div className="flex flex-col justify-center leading-[1.18] min-w-0">
                              {ride.vehicleManufacturer && (
                                <span className="text-[10px] font-medium text-gray-300 truncate max-w-[92px]">
                                  {ride.vehicleManufacturer}
                                </span>
                              )}
                              {ride.vehicleModel && (
                                <span className="text-[9.5px] text-gray-400 truncate max-w-[92px]">
                                  {ride.vehicleModel}
                                </span>
                              )}
                            </div>
                          )}
                          <span className="text-gray-600 shrink-0">&bull;</span>
                          <span className="text-white font-semibold whitespace-nowrap">
                            {formatShortRideDate(ride.date)}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="flex items-center gap-1 text-gray-200 font-medium whitespace-nowrap">
                            <Clock size={13} className="text-gray-400 shrink-0" />
                            <span>{ride.time}</span>
                          </span>
                        </div>
                      </div>

                      {/* Continuous vertical rail Route Timeline (complete dotted line + no state names) */}
                      <div>
                        <div className="flex items-stretch gap-2.5">
                          <div className="flex flex-col items-center w-3.5 shrink-0 pt-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
                            <div className="flex-1 w-0 border-l-2 border-dashed border-gray-500 my-1 min-h-[14px]" />
                          </div>
                          <span className="text-[15px] font-bold text-white leading-snug break-words pb-3 min-w-0 flex-1">
                            {fromLabel}
                          </span>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <div className="flex items-center justify-center w-3.5 shrink-0 pt-1">
                            <Navigation size={13} className="text-white shrink-0" strokeWidth={2.2} />
                          </div>
                          <span className="text-[15px] font-bold text-white leading-snug break-words min-w-0 flex-1">
                            {toLabel}
                          </span>
                        </div>
                      </div>

                      {/* Bottom bar: seats status + Share icon (+ Delete icon ONLY when 0 seats booked) */}
                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-800/70">
                        {bookedSeats > 0 ? (
                          <span className="px-2.5 py-1 rounded-lg bg-[#1C1C22] border border-gray-800 text-white text-[10px] font-bold whitespace-nowrap">
                            {bookedSeats}/{ride.totalSeats} booked
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-[#1C1C22] border border-gray-800 text-white text-[10px] font-semibold whitespace-nowrap">
                            {ride.totalSeats} {ride.totalSeats === 1 ? 'seat' : 'seats'} open
                          </span>
                        )}

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShareRide(ride);
                            }}
                            className="p-2 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] text-white transition-colors shrink-0"
                            title="Share ride"
                            aria-label="Share ride"
                          >
                            <Share2 size={14} className="text-white" />
                          </button>
                          {!hasBookedSeat && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteError('');
                                setRideToDelete(ride);
                              }}
                              className="p-2 rounded-xl bg-[#1A1A1E] hover:bg-[#26262C] text-white border border-gray-800 transition-colors shrink-0"
                              title="Delete ride"
                              aria-label="Delete ride"
                            >
                              <Trash2 size={14} className="text-white" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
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
                {filteredBookings.map((b) => (
                  <PoolingBookingCard
                    key={b.id}
                    variant="host"
                    booking={b}
                  />
                ))}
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
            onCloseInitialTarget={() => {
              setChatTarget({});
              if (searchParams.has('rideId')) setSearchParams({ tab: 'chat' }, { replace: true });
            }}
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
              <div className="mt-3 h-6 px-3 rounded-full bg-black border border-gray-800 flex items-center">
                {profile?.hostRating
                  ? <StarScore rating={profile.hostRating} count={profile.hostRatingCount} />
                  : <span className="text-[11px] font-semibold text-gray-400">No ratings yet</span>}
              </div>
              <span className="mt-3 px-4 py-1 rounded-full bg-[#2B5CE0] text-white text-xs font-semibold shadow-sm">
                Student Pooler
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

              <NotificationsRow />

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
              {(formatCompactPlace(rideToDelete.from) || rideToDelete.from)} → {(formatCompactPlace(rideToDelete.to) || rideToDelete.to)} on {formatDateDDMMYYYY(rideToDelete.date)}
            </p>
            {deleteError && (
              <p className="text-xs text-red-400">{deleteError}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setRideToDelete(null);
                }}
                className="py-2.5 rounded-xl border border-gray-700 text-xs font-semibold text-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRide}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Navigation Bar: Listings, Bookings, Chat, Profile */}
      <FloatingBottomNav<PoolingTab>
        activeKey={activeTab}
        onSelect={(tab) => handleTabChange(tab)}
        items={[
          {
            key: 'listings',
            label: 'Listings',
            renderIcon: (isActive) => (
              <FileText size={20} className={`mb-1 transition-colors duration-150 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
            ),
          },
          {
            key: 'bookings',
            label: 'Bookings',
            renderIcon: (isActive) => (
              <CalendarCheck size={20} className={`mb-1 transition-colors duration-150 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
            ),
          },
          {
            key: 'chat',
            label: 'Chat',
            renderIcon: (isActive) => (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`mb-1 transition-colors duration-150 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`}
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            ),
          },
          {
            key: 'profile',
            label: 'Profile',
            renderIcon: (isActive) => (
              <User size={20} className={`mb-1 transition-colors duration-150 ${isActive ? 'text-[#2B5CE0]' : 'text-gray-400'}`} />
            ),
          },
        ]}
      />

      <RideShareModal ride={shareRide} onClose={() => setShareRide(null)} />
    </div>
    </PullToRefresh>
  );
}
