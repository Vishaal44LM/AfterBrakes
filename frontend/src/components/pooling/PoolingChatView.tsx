import { useEffect, useRef, useState } from 'react';
import {
  getPoolingChats,
  openPoolingChatThread,
  readCachedAvailableRides,
  readCachedChats,
  searchPoolingRides,
  sendPoolingChatMessage,
  type PoolingChatThread,
  type PoolingRide,
} from '../../services/poolingService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';

interface PoolingChatViewProps {
  mode: 'customer' | 'host';
  initialRideId?: string;
  initialParticipantId?: string;
}

function compactPlace(place: string): string {
  const parts = String(place || '')
    .split(',')
    .map(p => p.trim())
    .filter(p => p && !/^\d{6}$/.test(p) && p.toLowerCase() !== 'india');
  return parts.length > 0 ? parts.slice(0, 2).join(', ') : place;
}

export default function PoolingChatView({
  mode,
  initialRideId,
  initialParticipantId,
}: PoolingChatViewProps) {
  const cachedThreads = readCachedChats();
  const cachedRides = mode === 'customer' ? readCachedAvailableRides() : [];

  const [threads, setThreads] = useState<PoolingChatThread[]>(cachedThreads);
  const [availableRides, setAvailableRides] = useState<PoolingRide[]>(cachedRides);
  const [activeThread, setActiveThread] = useState<PoolingChatThread | null>(() => {
    if (!initialRideId) return null;
    return (
      cachedThreads.find(
        t => t.rideId === initialRideId && (!initialParticipantId || t.passengerUserId === initialParticipantId)
      ) || null
    );
  });
  const [viewTab, setViewTab] = useState<'chats' | 'rides'>(() =>
    mode === 'customer' && cachedThreads.length === 0 ? 'rides' : 'chats'
  );
  const [rideSearch, setRideSearch] = useState('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [openingRideId, setOpeningRideId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const activeThreadRef = useRef<PoolingChatThread | null>(activeThread);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeThreadRef.current = activeThread;
  }, [activeThread]);

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  const syncData = async () => {
    try {
      const [loadedThreads, rides] = await Promise.all([
        getPoolingChats().catch(() => readCachedChats()),
        mode === 'customer' ? searchPoolingRides({}).catch(() => readCachedAvailableRides()) : Promise.resolve([]),
      ]);
      setThreads(loadedThreads);
      if (mode === 'customer') setAvailableRides(rides);

      const currentActive = activeThreadRef.current;
      if (currentActive) {
        const refreshed = loadedThreads.find(t => t.id === currentActive.id);
        if (refreshed) setActiveThread(refreshed);
      } else if (initialRideId) {
        const matched = loadedThreads.find(
          t => t.rideId === initialRideId && (!initialParticipantId || t.passengerUserId === initialParticipantId)
        );
        if (matched) {
          setActiveThread(matched);
        } else {
          const opened = await openPoolingChatThread(initialRideId, initialParticipantId).catch(() => null);
          if (opened) {
            setActiveThread(opened);
            setThreads(prev => [opened, ...prev.filter(t => t.id !== opened.id)]);
          }
        }
      }
    } catch {
      // Keep cached conversations rendered without blocking
    }
  };

  useEffect(() => {
    void syncData();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncData();
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [initialRideId, initialParticipantId, mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length]);

  const isOwnRide = (ride: PoolingRide) => {
    const uid = currentUser?.id ? String(currentUser.id) : '';
    const uemail = currentUser?.email ? String(currentUser.email).toLowerCase() : '';
    return Boolean(
      (uid && ride.hostUserId && ride.hostUserId === uid) ||
      (uemail && ride.hostEmail && ride.hostEmail.toLowerCase() === uemail)
    );
  };

  const handleSelectRide = async (ride: PoolingRide) => {
    setError('');
    const existing = threads.find(t => t.rideId === ride.id);
    if (existing) {
      setActiveThread(existing);
      return;
    }
    if (isOwnRide(ride)) {
      setViewTab('chats');
      setError('This is your own ride. Classmate chats appear in My Chats.');
      return;
    }

    const myId = currentUser?.id || currentUser?.email || 'me';
    const optimisticThread: PoolingChatThread = {
      id: `chat:${ride.id}:${myId}`,
      rideId: ride.id,
      rideFrom: ride.from,
      rideTo: ride.to,
      rideDate: ride.date,
      rideTime: ride.time,
      vehicleType: ride.vehicleType,
      pricePerSeat: ride.pricePerSeat,
      hostUserId: ride.hostUserId,
      hostName: ride.hostName,
      hostCollege: ride.collegeName,
      passengerUserId: myId,
      passengerEmail: currentUser?.email || '',
      passengerName: currentUser?.name || 'Student',
      messages: [],
      updatedAt: new Date().toISOString(),
    };

    setActiveThread(optimisticThread);
    setOpeningRideId(ride.id);
    try {
      const opened = await openPoolingChatThread(ride.id);
      if (opened) {
        setActiveThread(opened);
        setThreads(prev => [opened, ...prev.filter(t => t.id !== opened.id)]);
      }
    } catch {
      setError('Could not connect chat right now. You can still retry sending.');
    } finally {
      setOpeningRideId(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageText.trim() || sending) return;
    const text = messageText.trim();
    const optimisticMsgId = `temp-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticMsgId,
      senderUserId: currentUser?.id || currentUser?.email || 'me',
      senderEmail: currentUser?.email || '',
      senderName: currentUser?.name || 'You',
      senderRole: mode === 'host' ? ('host' as const) : ('passenger' as const),
      text,
      createdAt: new Date().toISOString(),
    };

    setMessageText('');
    setError('');
    setActiveThread(prev =>
      prev ? { ...prev, messages: [...prev.messages, optimisticMsg], updatedAt: optimisticMsg.createdAt } : prev
    );
    setSending(true);
    try {
      const updated = await sendPoolingChatMessage(activeThread.rideId, text, {
        threadId: activeThread.id,
        participantId: activeThread.passengerUserId,
      });
      setActiveThread(updated);
      setThreads(prev => [updated, ...prev.filter(t => t.id !== updated.id)]);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  if (activeThread) {
    const peerName = mode === 'host' ? activeThread.passengerName : activeThread.hostName;
    return (
      <div className="flex flex-col h-[calc(100dvh-11rem)] max-w-md mx-auto w-full">
        {/* Conversation Header */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-3.5 mb-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveThread(null)}
            className="w-8 h-8 rounded-full bg-[#1C1C1C] border border-gray-800 flex items-center justify-center text-white hover:bg-[#2A2A2A] shrink-0"
            aria-label="Back to chats"
          >
            ←
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-white truncate">{peerName}</h2>
            <p className="text-[11px] text-gray-400 truncate mt-0.5">
              {compactPlace(activeThread.rideFrom)} → {compactPlace(activeThread.rideTo)} • {formatDateDDMMYYYY(activeThread.rideDate)} • {activeThread.rideTime}
            </p>
          </div>
          <span className="text-xs font-bold text-white shrink-0">₹{activeThread.pricePerSeat}</span>
        </div>

        {/* Messages Area */}
        <div className="flex-1 bg-[#111111] border border-gray-800 rounded-2xl p-3.5 overflow-y-auto space-y-2.5">
          {activeThread.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <p className="text-xs font-semibold text-white">Start the conversation</p>
              <p className="text-[11px] text-gray-400 mt-1">
                Ask about pickup point &amp; timings for {compactPlace(activeThread.rideFrom)} → {compactPlace(activeThread.rideTo)}.
              </p>
            </div>
          ) : (
            activeThread.messages.map(msg => {
              const isMine =
                (currentUser?.id && msg.senderUserId === currentUser.id) ||
                (currentUser?.email && msg.senderEmail?.toLowerCase() === String(currentUser.email).toLowerCase()) ||
                (mode === 'host' ? msg.senderRole === 'host' : msg.senderRole === 'passenger');
              return (
                <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      isMine
                        ? 'bg-[#2B5CE0] text-white rounded-br-sm'
                        : 'bg-[#222226] text-white border border-gray-800 rounded-bl-sm'
                    }`}
                  >
                    <p>{msg.text}</p>
                  </div>
                  <span className="text-[10px] text-gray-500 mt-0.5 px-1">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {error && <p className="text-xs text-red-400 mt-2 text-center">{error}</p>}

        {/* Input Form */}
        <form onSubmit={handleSend} className="mt-3 flex gap-2">
          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Message about pickup or ride details..."
            className="flex-1 bg-[#111111] border border-gray-800 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
          />
          <button
            type="submit"
            disabled={!messageText.trim() || sending || Boolean(openingRideId)}
            className="px-5 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-2xl transition-colors disabled:opacity-40 shrink-0"
          >
            {sending ? '…' : 'Send'}
          </button>
        </form>
      </div>
    );
  }

  const normalizedQuery = rideSearch.trim().toLowerCase();
  const filteredRides = normalizedQuery
    ? availableRides.filter(r =>
        `${r.from} ${r.to} ${r.hostName} ${r.collegeName}`.toLowerCase().includes(normalizedQuery)
      )
    : availableRides;

  return (
    <div className="space-y-4">
      <div className="w-full flex items-center justify-between gap-2">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Pooling Chat</h1>
      </div>

      {mode === 'customer' && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#111111] border border-gray-800 rounded-2xl">
          <button
            type="button"
            onClick={() => setViewTab('chats')}
            className={`py-2 rounded-xl text-xs font-bold transition-colors ${
              viewTab === 'chats' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            My Chats ({threads.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('rides')}
            className={`py-2 rounded-xl text-xs font-bold transition-colors ${
              viewTab === 'rides' ? 'bg-[#2B5CE0] text-white' : 'text-gray-400 hover:text-white'
            }`}
          >
            Select Ride ({availableRides.length})
          </button>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      {mode === 'customer' && viewTab === 'rides' ? (
        <div className="space-y-3">
          <input
            type="text"
            value={rideSearch}
            onChange={(e) => setRideSearch(e.target.value)}
            placeholder="Search route, rider or college..."
            className="w-full bg-[#111111] border border-gray-800 focus:border-[#2B5CE0] rounded-2xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none"
          />

          {filteredRides.length === 0 ? (
            <div className="bg-[#111111] border border-gray-800 rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-bold text-white">No active rides to chat with</p>
              <p className="text-xs text-gray-400">Active pooled rides will appear here automatically.</p>
            </div>
          ) : (
            filteredRides.map(ride => {
              const own = isOwnRide(ride);
              return (
                <button
                  key={ride.id}
                  type="button"
                  onClick={() => void handleSelectRide(ride)}
                  className="w-full text-left bg-[#111111] hover:bg-[#17171B] border border-gray-800 rounded-2xl p-4 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-white truncate">
                      {compactPlace(ride.from)} → {compactPlace(ride.to)}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {ride.hostName} • {formatDateDDMMYYYY(ride.date)} • {ride.time}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                      own
                        ? 'bg-[#1C1C22] border border-gray-700 text-gray-300'
                        : 'bg-[#2B5CE0] text-white'
                    }`}
                  >
                    {own ? 'Your Ride' : 'Chat'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : threads.length === 0 ? (
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center space-y-3 mt-4">
          <div className="w-12 h-12 rounded-full bg-[#1C1C1C] border border-gray-800 flex items-center justify-center mx-auto text-[#2B5CE0]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <h3 className="text-base font-bold text-white">No conversations yet</h3>
          <p className="text-xs text-gray-400 max-w-xs mx-auto leading-relaxed">
            {mode === 'host'
              ? 'When students message you about your posted rides, their chats appear here.'
              : 'Tap Select Ride above to message any verified rider.'}
          </p>
          {mode === 'customer' && (
            <button
              type="button"
              onClick={() => setViewTab('rides')}
              className="px-5 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors"
            >
              Browse Rides
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {threads.map(thread => {
            const lastMsg = thread.messages[thread.messages.length - 1];
            const peerName = mode === 'host' ? thread.passengerName : thread.hostName;
            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => setActiveThread(thread)}
                className="w-full text-left bg-[#111111] hover:bg-[#17171B] border border-gray-800 rounded-2xl p-3.5 transition-colors space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white truncate">{peerName}</span>
                  <span className="text-[10px] text-gray-400 shrink-0">
                    {new Date(thread.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-gray-300 font-medium truncate">
                  {compactPlace(thread.rideFrom)} → {compactPlace(thread.rideTo)} • {formatDateDDMMYYYY(thread.rideDate)}
                </p>
                <p className="text-[11px] text-gray-500 truncate">
                  {lastMsg ? lastMsg.text : 'Tap to open chat'}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
