import { useState } from 'react';
import { X } from 'lucide-react';
import {
  blockPoolingPeer,
  reportPoolingPeer,
  type PoolingChatThread,
  type PoolingReportReason,
} from '../../services/poolingService';

interface ChatSafetyDialogProps {
  thread: PoolingChatThread;
  peerName: string;
  onThreadChange: (thread: PoolingChatThread) => void;
  onClose: () => void;
}

const REASONS: Array<{ id: PoolingReportReason; label: string }> = [
  { id: 'harassment', label: 'Harassment or rude messages' },
  { id: 'unsafe', label: 'Unsafe behaviour' },
  { id: 'fake', label: 'Fake profile or wrong details' },
  { id: 'money', label: 'Asking for extra money' },
  { id: 'other', label: 'Something else' },
];

const menuRow =
  'w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#18181C] active:bg-[#1E1E24] transition-colors';
const quietButton =
  'w-full py-2.5 rounded-xl border border-gray-700 bg-transparent hover:bg-gray-800 text-xs font-semibold text-gray-300 transition-colors disabled:opacity-50';
const blueButton =
  'w-full py-2.5 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.98] text-xs font-bold text-white transition-all disabled:opacity-40';
const redButton =
  'w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-xs font-bold text-white transition-all disabled:opacity-50';

export default function ChatSafetyDialog({ thread, peerName, onThreadChange, onClose }: ChatSafetyDialogProps) {
  const [step, setStep] = useState<'menu' | 'report' | 'block' | 'done'>('menu');
  const [reason, setReason] = useState<PoolingReportReason | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<PoolingChatThread>, then: () => void) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onThreadChange(await action());
      then();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not save this. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const block = () => void run(() => blockPoolingPeer(thread), onClose);
  const title = {
    menu: peerName,
    report: `Report ${peerName}`,
    block: `Block ${peerName}?`,
    done: 'Thanks for telling us',
  }[step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-safety-title"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 animate-in fade-in duration-200"
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className="bg-[#18181C] border border-gray-800 rounded-2xl p-5 max-w-[340px] w-full max-h-[85dvh] overflow-y-auto space-y-3.5 text-center shadow-2xl"
      >
        {step === 'menu' ? (
          <div className="flex items-center justify-between gap-3">
            <h3 id="chat-safety-title" className="text-base font-bold text-white text-left truncate">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 -mr-1 rounded-full bg-[#26262C] hover:bg-[#303038] flex items-center justify-center text-gray-300 hover:text-white shrink-0 transition-colors"
            >
              <X size={15} strokeWidth={2.5} />
            </button>
          </div>
        ) : (
          <h3 id="chat-safety-title" className="text-base font-bold text-white break-words">{title}</h3>
        )}

        {step === 'menu' && (
          <div className="bg-[#111111] border border-gray-800 rounded-2xl divide-y divide-gray-800 overflow-hidden text-left">
            <button type="button" onClick={() => setStep('report')} className={menuRow}>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">Report</span>
                <span className="block text-xs text-gray-400 mt-0.5">Tell us what went wrong</span>
              </span>
              <span aria-hidden="true" className="text-gray-500 shrink-0">→</span>
            </button>
            {!thread.blockedByMe && (
              <button type="button" onClick={() => setStep('block')} className={menuRow}>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-red-400">Block</span>
                  <span className="block text-xs text-gray-400 mt-0.5">Stop messages and bookings</span>
                </span>
                <span aria-hidden="true" className="text-gray-500 shrink-0">→</span>
              </button>
            )}
          </div>
        )}

        {step === 'report' && (
          <>
            <div role="radiogroup" aria-label="What went wrong?" className="space-y-1.5">
              {REASONS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={reason === id}
                  onClick={() => setReason(id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition-colors ${
                    reason === id
                      ? 'bg-[#2B5CE0] border-[#2B5CE0] text-white'
                      : 'bg-[#111111] border-gray-800 text-gray-200 hover:bg-[#1E1E24]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label htmlFor="chat-report-details" className="block text-xs font-bold text-white">
              Details <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              id="chat-report-details"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              className="w-full resize-none bg-[#111111] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#6E6E78]"
            />
            <p className="text-[11px] text-gray-400 leading-relaxed">
              We&apos;ll see your recent messages in this chat. {peerName} won&apos;t be told.
            </p>
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={onClose} className={quietButton}>Cancel</button>
              <button
                type="button"
                disabled={!reason || busy}
                onClick={() => reason && void run(() => reportPoolingPeer(thread, reason, note), () => setStep('done'))}
                className={blueButton}
              >
                {busy ? 'Sending...' : 'Send report'}
              </button>
            </div>
          </>
        )}

        {step === 'block' && (
          <>
            <p className="text-xs text-gray-400 leading-relaxed">
              You won&apos;t be able to message each other or book each other&apos;s rides. {peerName} won&apos;t be told.
              A ride you already booked stays booked.
            </p>
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={onClose} className={quietButton}>Cancel</button>
              <button type="button" disabled={busy} onClick={block} className={redButton}>
                {busy ? 'Blocking...' : 'Block'}
              </button>
            </div>
          </>
        )}

        {step === 'done' && (
          <>
            <p className="text-xs text-gray-400 leading-relaxed">
              Our team will review it.{!thread.blockedByMe && ` Do you want to block ${peerName} too?`}
            </p>
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
            {thread.blockedByMe ? (
              <button type="button" onClick={onClose} className={blueButton}>Done</button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={busy} onClick={onClose} className={quietButton}>Not now</button>
                <button type="button" disabled={busy} onClick={block} className={redButton}>
                  {busy ? 'Blocking...' : 'Block'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
