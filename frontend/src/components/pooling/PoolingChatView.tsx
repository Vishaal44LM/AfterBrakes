import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ChatSafetyDialog from './ChatSafetyDialog';
import {
  getCustomerPoolingBookings,
  getHostPoolingBookings,
  getPoolingChats,
  readCachedChats,
  readCachedCustomerPoolingBookings,
  readCachedHostBookings,
  sendPoolingChatMessage,
  unblockPoolingPeer,
  type PoolingBooking,
  type PoolingChatThread,
} from '../../services/poolingService';
import { formatDateDDMMYYYY, formatShortDay } from '../../utils/dateUtils';
import { formatCompactPlace } from '../../utils/maps';

interface PoolingChatViewProps {
  mode: 'customer' | 'host';
  initialRideId?: string;
  initialParticipantId?: string;
  onCloseInitialTarget?: () => void;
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

const COMMON_PRESET_CHAT_MESSAGES = [
  'Hi',
  'Yes',
  "I'm at the location.",
  'On my way.',
  'Running about 5 minutes late.',
  'Okay.',
] as const;

const HOST_ONLY_PRESET_CHAT_MESSAGES = [
  'Is the location accurate?',
] as const;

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

/** The time for a message from today, otherwise its date. */
function chatTime(iso: string): string {
  const sent = new Date(iso);
  if (Number.isNaN(sent.getTime())) return '';
  return sent.toDateString() === new Date().toDateString()
    ? sent.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : sent.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function threadStableKey(t: Pick<PoolingChatThread, 'rideId' | 'passengerUserId'>): string {
  return `${t.rideId}:${t.passengerUserId || ''}`;
}

export default function PoolingChatView({
  mode,
  initialRideId,
  initialParticipantId,
  onCloseInitialTarget,
}: PoolingChatViewProps) {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<PoolingBooking[]>(() =>
    mode === 'host' ? readCachedHostBookings() : readCachedCustomerPoolingBookings()
  );
  const [threads, setThreads] = useState<PoolingChatThread[]>(() => readCachedChats());
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [showSafety, setShowSafety] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const consumedInitialKeyRef = useRef<string>('');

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

  // Open only the explicitly clicked thread (matched by stable ride+participant key across syncs)
  const activeThread = useMemo(() => {
    if (bookedThreads.length === 0 || !selectedKey) return null;
    return bookedThreads.find(t => threadStableKey(t) === selectedKey) || null;
  }, [bookedThreads, selectedKey]);

  useEffect(() => {
    if (!initialRideId) {
      consumedInitialKeyRef.current = '';
      return;
    }
    const targetKey = `${initialRideId}:${initialParticipantId || ''}`;
    if (consumedInitialKeyRef.current === targetKey) return;
    const match = bookedThreads.find(
      t =>
        t.rideId === initialRideId &&
        (!initialParticipantId || t.passengerUserId === initialParticipantId)
    );
    if (match) {
      consumedInitialKeyRef.current = targetKey;
      setSelectedKey(threadStableKey(match));
    }
  }, [initialRideId, initialParticipantId, bookedThreads]);

  const handleCloseThread = () => {
    setSelectedKey('');
    setError('');
    setShowSafety(false);
    if (initialRideId) {
      consumedInitialKeyRef.current = `${initialRideId}:${initialParticipantId || ''}`;
      onCloseInitialTarget?.();
    }
  };

  const openThreadIdRef = useRef('');
  useEffect(() => {
    openThreadIdRef.current = activeThread?.id || '';
  }, [activeThread?.id]);

  const syncInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const syncData = async () => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    try {
      const [loadedBookings, loadedThreads] = await Promise.all([
        (mode === 'host' ? getHostPoolingBookings() : getCustomerPoolingBookings()).catch(() =>
          mode === 'host' ? readCachedHostBookings() : readCachedCustomerPoolingBookings()
        ),
        getPoolingChats(document.visibilityState === 'visible' ? openThreadIdRef.current : '').catch(() => readCachedChats()),
      ]);
      if (!mountedRef.current) return;
      setBookings(loadedBookings);
      setThreads(loadedThreads);
    } catch {
      // Preserve cached state silently
    } finally {
      syncInFlightRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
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
      mountedRef.current = false;
      clearInterval(interval);
      window.removeEventListener('ab_pooling_chat_refresh', handleRefreshEvent);
    };
  }, [mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.id, activeThread?.messages.length]);

  const sendDirectMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!activeThread || !text || sending) return;
    const optimisticMsg = {
      id: `temp-${Date.now()}`,
      senderUserId: currentUser?.id || currentUser?.email || 'me',
      senderEmail: currentUser?.email || '',
      senderName: currentUser?.name || 'You',
      senderRole: mode === 'host' ? ('host' as const) : ('passenger' as const),
      text,
      createdAt: new Date().toISOString(),
    };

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
    setSelectedKey(threadStableKey(activeThread));

    setSending(true);
    try {
      const updated = await sendPoolingChatMessage(activeThread.rideId, text, {
        threadId: activeThread.id,
        participantId: activeThread.passengerUserId,
      });
      setThreads(prev => [updated, ...prev.filter(t => t.id !== updated.id)]);
      setSelectedKey(threadStableKey(updated));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const applyThread = (updated: PoolingChatThread) => {
    setThreads(prev => [updated, ...prev.filter(t => t.id !== updated.id)]);
    setSelectedKey(threadStableKey(updated));
  };

  const handleUnblock = async () => {
    if (!activeThread || sending) return;
    setSending(true);
    setError('');
    try {
      applyThread(await unblockPoolingPeer(activeThread));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not unblock. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageText.trim() || sending) return;
    const text = messageText.trim();
    setMessageText('');
    await sendDirectMessage(text);
  };

  if (bookedThreads.length === 0) {
    return (
      <div className="max-w-md mx-auto w-full">
        <div className="w-full mb-5">
          <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Chat</h1>
        </div>
        <div className="flex flex-col items-center justify-center text-center mt-20">
          <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
            <MessageSquare className="text-gray-400" size={32} />
          </div>
          <h2 className="text-xl font-bold mb-2 text-white">No booked rides yet</h2>
          <p className="text-gray-400 text-sm">
            {mode === 'host' ? 'You can chat here once someone books your ride.' : 'Book a pool ride to chat with your host.'}
          </p>
          {mode === 'customer' && (
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="mt-6 bg-[#2B5CE0] hover:bg-[#2550C0] text-white font-bold py-3 px-6 rounded-full active:scale-95 transition-all cursor-pointer"
            >
              Find a ride
            </button>
          )}
        </div>
      </div>
    );
  }

  const peerName = activeThread ? (mode === 'host' ? activeThread.passengerName : activeThread.hostName) : '';

  return (
    <>
      <div className="space-y-4 max-w-md mx-auto w-full">
        <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Chat</h1>
        <div className="space-y-2.5">
          {bookedThreads.map((t) => {
            const labelPeer = mode === 'host' ? t.passengerName : t.hostName;
            const last = t.messages[t.messages.length - 1];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedKey(threadStableKey(t));
                  setError('');
                }}
                className="w-full bg-[#111111] hover:bg-[#17171B] border border-gray-800 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors active:scale-[0.99]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[15px] font-bold text-white truncate">{labelPeer}</p>
                    <span className="text-[11px] text-gray-500 shrink-0">{t.blockedByMe ? 'Blocked' : last ? chatTime(last.createdAt) : ''}</span>
                  </div>
                  <p className={`text-[13px] mt-1 truncate ${last ? 'text-gray-300' : 'text-gray-500'}`}>
                    {last ? `${last.senderRole === (mode === 'host' ? 'host' : 'passenger') ? 'You: ' : ''}${last.text}` : 'No messages yet'}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-1.5 truncate">
                    {formatCompactPlace(t.rideFrom) || t.rideFrom} to {formatCompactPlace(t.rideTo) || t.rideTo} &bull; {formatShortDay(t.rideDate)}, {t.rideTime}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact medium-sized bottom-up slide-up chat popup when a booked ride is clicked */}
      {activeThread && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chat with ${peerName}`}
          className="fixed inset-0 z-[80] bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={handleCloseThread}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[68dvh] max-h-[520px] min-h-[380px] bg-[#16161B] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-4 pt-3 flex flex-col shadow-2xl animate-in slide-in-from-bottom-8 duration-200"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
          >
            {/* Top Grab Handle */}
            <div className="w-10 h-1 rounded-full bg-gray-600 mx-auto mb-2.5 shrink-0" />

            {/* Compact Header — Name, Date & Time only */}
            <div className="bg-[#111111] border border-gray-800 rounded-2xl px-3.5 py-2.5 mb-2.5 flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleCloseThread}
                className="px-2.5 py-1 rounded-xl bg-[#1C1C22] hover:bg-[#26262E] text-xs font-bold text-white shrink-0"
                aria-label="Back to chats"
              >
                ←
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-white truncate">{peerName}</h2>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {formatDateDDMMYYYY(activeThread.rideDate)} &bull; {activeThread.rideTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSafety(true)}
                className="px-2.5 py-1 rounded-xl bg-[#1C1C22] hover:bg-[#26262E] text-xs font-bold text-white shrink-0"
                aria-label={`Report or block ${peerName}`}
              >
                Report
              </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 bg-[#111111] border border-gray-800 rounded-2xl p-3.5 overflow-y-auto overscroll-contain space-y-2.5">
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

            {activeThread.blockedByMe ? (
              <div className="mt-2.5 bg-[#111111] border border-gray-800 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                <p className="text-xs text-gray-300 min-w-0 truncate">You blocked {peerName}.</p>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleUnblock()}
                  className="px-3 py-1.5 rounded-xl bg-[#1C1C22] hover:bg-[#26262E] text-xs font-bold text-white shrink-0 disabled:opacity-50"
                >
                  Unblock
                </button>
              </div>
            ) : (
              <>
              {/* Compact 1-tap Preset Messages */}
              <div className="mt-2 flex flex-wrap gap-1.5 shrink-0">
                {(mode === 'host'
                  ? [...COMMON_PRESET_CHAT_MESSAGES, ...HOST_ONLY_PRESET_CHAT_MESSAGES]
                  : COMMON_PRESET_CHAT_MESSAGES
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendDirectMessage(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#111111] hover:bg-[#1E1E24] border border-gray-800 text-[11px] font-medium text-gray-200 hover:text-white active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {/* Message Input */}
              <form onSubmit={handleSend} className="mt-2.5 flex gap-2 shrink-0">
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
              </>
            )}
          </div>
        </div>
      )}

      {activeThread && showSafety && (
        <ChatSafetyDialog
          thread={activeThread}
          peerName={peerName}
          onThreadChange={applyThread}
          onClose={() => setShowSafety(false)}
        />
      )}
    </>
  );
}
