import { useState } from 'react';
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
        <h3 id="chat-safety-title" className="text-base font-bold text-white break-words">{title}</h3>

        {step === 'menu' && (
          <div className="space-y-2">
            <button type="button" onClick={() => setStep('report')} className={blueButton}>Report</button>
            {!thread.blockedByMe && (
              <button type="button" onClick={() => setStep('block')} className={redButton}>Block</button>
            )}
            <button type="button" onClick={onClose} className={quietButton}>Cancel</button>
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
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              aria-label="Add details"
              placeholder="Add details (optional)"
              className="w-full resize-none bg-[#111111] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0]"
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
