import { Check, Plus, RotateCcw } from 'lucide-react';

interface DocumentCardProps {
  /** Short name printed on the card: Front, Back or Aadhaar. */
  label: string;
  /** Full name for screen readers, such as "Driving licence front". */
  name: string;
  accept: string;
  checking: boolean;
  done: boolean;
  error?: string;
  /** The form was submitted without this document. */
  missing?: boolean;
  onSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function shortError(error: string): string {
  if (error === 'Image is not clear') return 'Not clear, retake';
  if (error === 'Invalid document') return 'Not accepted, retake';
  if (/25\s?MB/i.test(error)) return 'Over 25 MB';
  if (/too long/i.test(error)) return 'Slow internet, retry';
  if (/upload/i.test(error)) return 'Upload failed, retry';
  return error;
}

/**
 * One side of an ID, drawn as a matte card. After Brakes blue fills it while the photo is checked
 * and stays once it is accepted. The document itself is never shown on screen.
 */
export default function DocumentCard({ label, name, accept, checking, done, error, missing, onSelect }: DocumentCardProps) {
  const failed = !checking && !done && Boolean(error);
  const status = checking ? 'Checking' : done ? 'Verified' : failed ? shortError(error!) : 'Add photo';
  const hidden = checking ? 14 : done ? 0 : 100;

  return (
    <label
      className={`relative block aspect-[1.586] w-full rounded-[13px] overflow-hidden isolate bg-[#F2F1ED] text-[#131313] transition-transform focus-within:ring-2 focus-within:ring-[#6E93FF] ${
        checking ? 'cursor-progress' : 'cursor-pointer active:scale-[0.98]'
      } ${missing || failed ? 'ring-2 ring-[#E5484D]' : ''}`}
    >
      <input
        type="file"
        accept={accept}
        disabled={checking}
        aria-label={`${name}: ${done ? 'verified, tap to change' : status}`}
        aria-invalid={missing || failed || undefined}
        onChange={onSelect}
        className="sr-only"
      />

      <span aria-hidden="true" className="absolute inset-0 px-3.5 py-3">
        <span className="block text-[17px] font-extrabold tracking-tight leading-tight">{label}</span>
        <span className={`absolute left-3.5 bottom-3 right-[50px] text-xs font-semibold leading-tight ${failed ? 'text-[#C4312B]' : 'text-[#5D5C58]'}`}>
          {status}
        </span>
        {!checking && !done && (
          <span className={`absolute right-2.5 bottom-2.5 w-8 h-8 rounded-full text-white flex items-center justify-center ${failed ? 'bg-[#C4312B]' : 'bg-[#131313]'}`}>
            {failed ? <RotateCcw size={16} strokeWidth={2.4} /> : <Plus size={18} strokeWidth={2.4} />}
          </span>
        )}
      </span>

      {/* The same card in blue. Uncovering it from the left makes the colour travel across, words
          included. It is 1px larger so no white shows at the edges. */}
      <span
        aria-hidden="true"
        className="absolute -inset-px px-[15px] py-[13px] bg-[#2B5CE0] text-white motion-reduce:!transition-none"
        style={{
          clipPath: `inset(0 ${hidden}% 0 0)`,
          transition: `clip-path ${checking ? '12s cubic-bezier(0.1, 0.7, 0.2, 1)' : '380ms cubic-bezier(0.3, 0, 0.2, 1)'}`,
        }}
      >
        <span className="block text-[17px] font-extrabold tracking-tight leading-tight">{label}</span>
        <span className="absolute left-[15px] bottom-[13px] right-[51px] text-xs font-semibold leading-tight">
          {done ? 'Verified' : 'Checking'}
          {done && <span className="block text-[11px] font-medium text-white/85 mt-0.5">Tap to change</span>}
        </span>
        {done && (
          <>
            <img src="/logo-cropped.webp" alt="" className="absolute right-[11px] top-[9px] w-9 h-9 object-contain" />
            <span className="absolute right-[11px] bottom-[11px] w-8 h-8 rounded-full bg-white text-[#2B5CE0] flex items-center justify-center">
              <Check size={17} strokeWidth={3.2} />
            </span>
          </>
        )}
      </span>

      <span aria-hidden="true" className="matte-grain absolute inset-0 pointer-events-none" />
      <span role="status" className="sr-only">{checking || done || failed ? `${name}: ${status}` : ''}</span>
    </label>
  );
}
