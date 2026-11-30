import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getPoolingChats,
  openPoolingChatThread,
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

export default function PoolingChatView({
  mode,
  initialRideId,
  initialParticipantId,
}: PoolingChatViewProps) {
  const [threads, setThreads] = useState<PoolingChatThread[]>(() => readCachedChats());
  const [availableRides, setAvailableRides] = useState<PoolingRide[]>([]);
  const [activeThread, setActiveThread] = useState<PoolingChatThread | null>(null);
  const [loading, setLoading] = useState(() => readCachedChats().length === 0);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [showRidePicker, setShowRidePicker] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [loadedThreads, rides] = await Promise.all([
        getPoolingChats(),
        mode === 'customer' ? searchPoolingRides({}).catch(() => []) : Promise.resolve([]),
      ]);
      setThreads(loadedThreads);
      if (mode === 'customer') setAvailableRides(rides);

      if (initialRideId && !activeThread) {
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
      } else if (activeThread) {
        const refreshed = loadedThreads.find(t => t.id === activeThread.id);
        if (refreshed) setActiveThread(refreshed);
      }
    } catch {
      if (!silent) setError('Could not load conversations.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(false);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadData(true);
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [initialRideId, initialParticipantId, mode]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length]);

  const handleSelectRide = async (rideId: string) => {
    setError('');
    try {
      const opened = await openPoolingChatThread(rideId);
      if (opened) {
        setActiveThread(opened);
        setThreads(prev => [opened, ...prev.filter(t => t.id !== opened.id)]);
        setShowRidePicker(false);
      }
    } catch {
      setError('Could not open chat for this ride.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageText.trim() || sending) return;
    const text = messageText.trim();
    setMessageText('');
    setSending(true);
    setError('');
    try {
      const updated = await sendPoolingChatMessage(activeThread.rideId, text, {
        threadId: activeThread.id,
        participantId: activeThread.passengerUserId,
      });
      setActiveThread(updated);
      setThreads(prev => [updated, ...prev.filter(t => t.id !== updated.id)]);
    } catch (err: any) {
      setMessageText(text);
      setError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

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
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white truncate">{peerName}</h2>
              <span className="px-2 py-0.5 rounded-full bg-[#2B5CE0]/20 text-[#60A5FA] border border-[#2B5CE0]/40 text-[10px] font-bold truncate">
                {activeThread.hostCollege}
              </span>
            </div>
            <p className="text-[11px] text-gray-400 truncate mt-0.5">
              {activeThread.rideFrom} → {activeThread.rideTo} • {formatDateDDMMYYYY(activeThread.rideDate)} • {activeThread.rideTime}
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
                Coordinate pickup point &amp; timings for {activeThread.rideFrom} → {activeThread.rideTo}.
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
            disabled={!messageText.trim() || sending}
            className="px-5 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-2xl transition-colors disabled:opacity-40 shrink-0"
          >
            {sending ? '...' : 'Send'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="w-full mb-2 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">Pooling Chat</h1>
          <p className="text-xs text-gray-400 mt-0.5">
            {mode === 'host'
              ? 'Chat with fellow students requesting seats on your rides'
              : 'Select a ride to message the student rider'}
          </p>
        </div>
        {mode === 'customer' && availableRides.length > 0 && (
          <button
            type="button"
            onClick={() => setShowRidePicker(prev => !prev)}
            className="px-3.5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors shrink-0"
          >
            {showRidePicker ? 'My Chats' : 'Select Ride'}
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {showRidePicker && mode === 'customer' ? (
        <div className="space-y-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
            Active Student Rides
          </span>
          {availableRides.map(ride => (
            <button
              key={ride.id}
              type="button"
              onClick={() => void handleSelectRide(ride.id)}
              className="w-full text-left bg-[#111111] hover:bg-[#17171B] border border-gray-800 rounded-2xl p-3.5 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white truncate">
                  {ride.from} → {ride.to}
                </span>
                <span className="text-xs font-bold text-[#60A5FA] shrink-0">₹{ride.pricePerSeat}/seat</span>
              </div>
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span className="truncate">{ride.hostName} • {ride.collegeName}</span>
                <span className="shrink-0">{formatDateDDMMYYYY(ride.date)} • {ride.time}</span>
              </div>
            </button>
          ))}
        </div>
      ) : loading ? (
        <div className="py-12 text-center text-xs text-gray-400">Loading conversations…</div>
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
              : 'Pick a pooling ride from Explore or tap Select Ride above to message the rider.'}
          </p>
          {mode === 'customer' && availableRides.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRidePicker(true)}
              className="px-5 py-2.5 bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-xs font-bold rounded-xl transition-colors"
            >
              Select a Ride to Chat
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
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-white truncate">{peerName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#2B5CE0]/20 text-[#60A5FA] border border-[#2B5CE0]/40 text-[10px] font-semibold truncate">
                      {thread.hostCollege}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 shrink-0">
                    {new Date(thread.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-gray-300 font-medium truncate">
                  {thread.rideFrom} → {thread.rideTo} • {formatDateDDMMYYYY(thread.rideDate)}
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
