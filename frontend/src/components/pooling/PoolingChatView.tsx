import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCustomerPoolingBookings,
  getHostPoolingBookings,
  getPoolingChats,
  readCachedChats,
  readCachedCustomerPoolingBookings,
  readCachedHostBookings,
  sendPoolingChatMessage,
  type PoolingBooking,
  type PoolingChatThread,
} from '../../services/poolingService';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import RcPlateBadge from '../common/RcPlateBadge';

interface PoolingChatViewProps {
  mode: 'customer' | 'host';
  initialRideId?: string;
  initialParticipantId?: string;
}

export function refreshPoolingChat(): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    window.dispatchEvent(new CustomEvent('ab_pooling_chat_refresh', { detail: { resolve: finish } }));
    setTimeout(finish, 3000);
  });
}

function compactPlace(place: string): string {
  const parts = String(place || '')
    .split(',')
    .map(p => p.trim())
    .filter(p => p && !/^\d{6}$/.test(p) && p.toLowerCase() !== 'india');
  return parts.length > 0 ? parts.slice(0, 2).join(', ') : place;
}

function mergeBookedThreads(
  bookings: PoolingBooking[],
  threads: PoolingChatThread[],
  mode: 'customer' | 'host'
): PoolingChatThread[] {
  const confirmed = bookings.filter(b => b.status === 'CONFIRMED');
  const byKey = new Map<string, PoolingChatThread>();

  for (const b of confirmed) {
    const passengerKey = b.passengerUserId || b.passengerEmail || 'passenger';
    const key = mode === 'host' ? `${b.rideId}:${passengerKey}` : b.rideId;
    if (byKey.has(key)) continue;

    const matchedThread = threads.find(t => {
      if (t.rideId !== b.rideId) return false;
      if (mode === 'customer') return true;
      return (
        t.passengerUserId === b.passengerUserId ||
        (Boolean(b.passengerEmail) &&
          Boolean(t.passengerEmail) &&
          t.passengerEmail!.toLowerCase() === b.passengerEmail!.toLowerCase())
      );
    });

    if (matchedThread) {
      byKey.set(key, {
        ...matchedThread,
        rcNumber: matchedThread.rcNumber || b.rcNumber,
      });
    } else {
      byKey.set(key, {
        id: `chat:${b.rideId}:${passengerKey}`,
        rideId: b.rideId,
        rideFrom: b.from,
        rideTo: b.to,
        rideDate: b.date,
        rideTime: b.time,
        vehicleType: b.vehicleType,
        ...(b.rcNumber ? { rcNumber: b.rcNumber } : {}),
        pricePerSeat: b.pricePerSeat,
        hostUserId: b.hostUserId,
        hostName: b.hostName,
        hostCollege: b.collegeName,
        passengerUserId: b.passengerUserId,
        passengerEmail: b.passengerEmail,
        passengerName: b.passengerName,
        messages: [],
        updatedAt: b.createdAt,
      });
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export default function PoolingChatView({
  mode,
  initialRideId,
  initialParticipantId,
}: PoolingChatViewProps) {
  const [bookings, setBookings] = useState<PoolingBooking[]>(() =>
    mode === 'host' ? readCachedHostBookings() : readCachedCustomerPoolingBookings()
  );
  const [threads, setThreads] = useState<PoolingChatThread[]>(() => readCachedChats());
  const [selectedId, setSelectedId] = useState<string>('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  const bookedThreads = useMemo(
    () => mergeBookedThreads(bookings, threads, mode),
    [bookings, threads, mode]
  );

  // Pick initial or active booked conversation directly without inner pages
  const activeThread = useMemo(() => {
    if (bookedThreads.length === 0) return null;
    if (selectedId) {
      const bySelected = bookedThreads.find(t => t.id === selectedId);
      if (bySelected) return bySelected;
    }
    if (initialRideId) {
      const byParam = bookedThreads.find(
        t =>
          t.rideId === initialRideId &&
          (!initialParticipantId || t.passengerUserId === initialParticipantId)
      );
      if (byParam) return byParam;
    }
    return bookedThreads[0];
  }, [bookedThreads, selectedId, initialRideId, initialParticipantId]);

  useEffect(() => {
    if (!initialRideId) return;
    const match = bookedThreads.find(
      t =>
        t.rideId === initialRideId &&
        (!initialParticipantId || t.passengerUserId === initialParticipantId)
    );
    if (match) setSelectedId(match.id);
  }, [initialRideId, initialParticipantId, bookedThreads]);

  const syncData = async () => {
    try {
      const [loadedBookings, loadedThreads] = await Promise.all([
        (mode === 'host' ? getHostPoolingBookings() : getCustomerPoolingBookings()).catch(() =>
          mode === 'host' ? readCachedHostBookings() : readCachedCustomerPoolingBookings()
        ),
        getPoolingChats().catch(() => readCachedChats()),
      ]);
      setBookings(loadedBookings);
      setThreads(loadedThreads);
    } catch {
      // Preserve cached state silently
    }
  };

  useEffect(() => {
    void syncData();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncData();
      }
    }, 3500);
    const handleRefreshEvent = (event: Event) => {
      const done = (event as CustomEvent<{ resolve?: () => void }>).detail?.resolve;
      void syncData().finally(() => done?.());
    };
    window.addEventListener('ab_pooling_chat_refresh', handleRefreshEvent);
    return () => {
      clearInterval(interval);
      window.removeEventListener('ab_pooling_chat_refresh', handleRefreshEvent);
    };
  }, [mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.id, activeThread?.messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageText.trim() || sending) return;
    const text = messageText.trim();
    const optimisticMsg = {
      id: `temp-${Date.now()}`,
      senderUserId: currentUser?.id || currentUser?.email || 'me',
      senderEmail: currentUser?.email || '',
      senderName: currentUser?.name || 'You',
      senderRole: mode === 'host' ? ('host' as const) : ('passenger' as const),
      text,
      createdAt: new Date().toISOString(),
    };

    setMessageText('');
    setError('');
    setThreads(prev => {
      const exists = prev.some(t => t.id === activeThread.id);
      const nextThread: PoolingChatThread = {
        ...activeThread,
        messages: [...activeThread.messages, optimisticMsg],
        updatedAt: optimisticMsg.createdAt,
      };
      return exists ? prev.map(t => (t.id === activeThread.id ? nextThread : t)) : [nextThread, ...prev];
    });
    setSelectedId(activeThread.id);

    setSending(true);
    try {
      const updated = await sendPoolingChatMessage(activeThread.rideId, text, {
        threadId: activeThread.id,
        participantId: activeThread.passengerUserId,
      });
      setThreads(prev => [updated, ...prev.filter(t => t.id !== updated.id)]);
      setSelectedId(updated.id);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  if (!activeThread) {
    return (
      <div className="space-y-4 max-w-md mx-auto w-full">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Chat</h1>
        <div className="bg-[#111111] border border-gray-800 rounded-2xl p-8 text-center space-y-2 mt-4">
          <h2 className="text-base font-bold text-white">No booked rides yet</h2>
          <p className="text-xs text-gray-400">
            {mode === 'host'
              ? 'Booked passengers will appear here to chat.'
              : 'Your booked pool ride will appear here to chat.'}
          </p>
        </div>
      </div>
    );
  }

  const peerName = mode === 'host' ? activeThread.passengerName : activeThread.hostName;

  return (
    <div className="flex flex-col h-[calc(100dvh-10rem)] max-w-md mx-auto w-full">
      {/* Compact horizontal selector only when multiple booked rides exist — zero inner pages */}
      {bookedThreads.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2.5 shrink-0 scrollbar-none">
          {bookedThreads.map(t => {
            const isActive = t.id === activeThread.id;
            const labelPeer = mode === 'host' ? t.passengerName : t.hostName;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedId(t.id);
                  setError('');
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#2B5CE0] border-[#2B5CE0] text-white'
                    : 'bg-[#111111] border-gray-800 text-gray-300 hover:text-white'
                }`}
              >
                {labelPeer} &bull; {compactPlace(t.rideFrom)} → {compactPlace(t.rideTo)}
              </button>
            );
          })}
        </div>
      )}

      {/* Booked Ride Header */}
      <div className="bg-[#111111] border border-gray-800 rounded-2xl px-4 py-3 mb-3 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-bold text-white truncate">{peerName}</h1>
          <p className="text-[11px] text-gray-400 truncate mt-0.5">
            {compactPlace(activeThread.rideFrom)} → {compactPlace(activeThread.rideTo)} &bull; {formatDateDDMMYYYY(activeThread.rideDate)} &bull; {activeThread.rideTime}
          </p>
        </div>
        {activeThread.rcNumber ? (
          <RcPlateBadge plateNumber={activeThread.rcNumber} size="sm" />
        ) : (
          <span className="text-xs font-bold text-white shrink-0">₹{activeThread.pricePerSeat}</span>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 bg-[#111111] border border-gray-800 rounded-2xl p-3.5 overflow-y-auto space-y-2.5">
        {activeThread.messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-4">
            <p className="text-xs text-gray-400">
              Message {peerName} about pickup &amp; ride timings.
            </p>
          </div>
        ) : (
          activeThread.messages.map(msg => {
            const isMine =
              (currentUser?.id && msg.senderUserId === currentUser.id) ||
              (currentUser?.email &&
                msg.senderEmail?.toLowerCase() === String(currentUser.email).toLowerCase()) ||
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

      {error && <p className="text-xs text-red-400 mt-2 text-center shrink-0">{error}</p>}

      {/* Message Input */}
      <form onSubmit={handleSend} className="mt-3 flex gap-2 shrink-0">
        <input
          type="text"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder="Message..."
          className="flex-1 bg-[#111111] border border-gray-800 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
        />
        <button
          type="submit"
          disabled={!messageText.trim() || sending}
          className="px-5 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-2xl transition-colors disabled:opacity-40 shrink-0"
        >
          {sending ? '…' : 'Send'}
        </button>
      </form>
    </div>
  );
}
