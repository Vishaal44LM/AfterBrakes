import { useId } from 'react';
import { Check, Loader2, Plus, RotateCcw } from 'lucide-react';

interface DocumentCardProps {
  /** Shown on the pocket: Front, Back or Aadhaar. */
  label: string;
  /** Full name for screen readers, such as "Driving licence front". */
  name: string;
  /** Which side is drawn on the card. */
  side?: 'front' | 'back';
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

const PAPER = { card: '#F2F1ED', tile: '#DAD8D1', ink: '#A8A59B' };
const BLUE = { card: '#2B5CE0', tile: '#4A76EA', ink: '#C9D7FF' };
const BARCODE = [[14, 3], [19.5, 4.5], [27, 1.5], [31, 1.5], [36.5, 3], [42.5, 1.5], [46, 3], [52, 4.5], [59, 1.5], [64, 3], [70.5, 1.5]];

/** A plain ID card, not a copy of any real one: a portrait on the front, a stripe and barcode on the back. */
function CardArt({ side, colours }: { side: 'front' | 'back'; colours: typeof PAPER }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 160 101" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" style={{ background: colours.card }}>
      {side === 'front' ? (
        <>
          <clipPath id={clip}><rect x="13" y="15" width="44" height="54" rx="6" /></clipPath>
          <g clipPath={`url(#${clip})`} fill={colours.ink}>
            <rect x="13" y="15" width="44" height="54" fill={colours.tile} />
            <circle cx="35" cy="36" r="9.5" />
            <path d="M16 72c0-13 8-21 19-21s19 8 19 21z" />
          </g>
        </>
      ) : (
        <g fill={colours.ink}>
          <rect y="16" width="160" height="19" />
          {BARCODE.map(([x, width]) => <rect key={x} x={x} y="50" width={width} height="30" />)}
        </g>
      )}
    </svg>
  );
}

const SLIDE = 'cubic-bezier(0.25, 1.2, 0.4, 1)';

/**
 * One side of an ID, drawn as a pocket in a wallet. The card slides up while its photo is checked and settles in place
 * once it is accepted. The document itself is never shown on screen.
 */
export default function DocumentCard({ label, name, side = 'front', accept, checking, done, error, missing, onSelect }: DocumentCardProps) {
  const failed = !checking && !done && Boolean(error);
  const wanted = failed || Boolean(missing && !done && !checking);
  const status = checking ? 'Checking' : done ? 'Verified' : failed ? shortError(error!) : 'Add photo';
  const empty = !checking && !done && !failed;

  return (
    <label className={`group block w-full ${checking ? 'cursor-progress' : 'cursor-pointer'}`}>
      <input
        type="file"
        accept={accept}
        disabled={checking}
        aria-label={`${name}: ${done ? 'verified, tap to change' : status}`}
        aria-invalid={wanted || undefined}
        onChange={onSelect}
        className="sr-only"
      />

      <span
        aria-hidden="true"
        className={`relative block h-[136px] w-full rounded-[14px] overflow-hidden isolate bg-[#0A0A0B] transition-transform group-focus-within:ring-2 group-focus-within:ring-[#6E93FF] ${
          checking ? '' : 'group-active:scale-[0.98]'
        } ${wanted ? 'ring-2 ring-[#E5484D]' : ''}`}
      >
        {/* Rises slowly while the photo is checked, so waiting always looks like progress. */}
        <span
          data-card
          className="absolute inset-x-[9px] top-2.5 aspect-[1.586] rounded-[11px] overflow-hidden motion-reduce:!transition-none"
          style={{
            transform: `translateY(${empty ? 66 : checking ? 14 : 0}px)`,
            transition: `transform ${checking ? '9s cubic-bezier(0.08, 0.75, 0.2, 1)' : `480ms ${SLIDE}`}`,
          }}
        >
          <CardArt side={side} colours={failed ? PAPER : BLUE} />
          <span className="matte-grain absolute inset-0" />
        </span>

        <span
          className="absolute inset-x-0 bottom-0 rounded-t-[14px] bg-[#2A2A2D] border-t border-[#434348] px-3 max-[359px]:px-2.5 flex items-center justify-between gap-1.5 motion-reduce:!transition-none"
          style={{ height: empty ? 110 : 64, transition: `height 420ms ${SLIDE}` }}
        >
          <span className="min-w-0 leading-tight">
            <span className="block text-[15px] font-extrabold tracking-tight text-white">{label}</span>
            <span className={`block mt-0.5 text-xs font-semibold ${wanted ? 'text-[#FF8A8A]' : empty ? 'text-gray-400' : 'text-[#8FB0FF]'}`}>{status}</span>
          </span>
          <span
            className={`w-8 h-8 max-[359px]:w-7 max-[359px]:h-7 shrink-0 rounded-full flex items-center justify-center ${
              failed ? 'bg-[#C4312B] text-white' : done ? 'bg-[#2B5CE0] text-white' : checking ? 'text-[#8FB0FF]' : 'bg-white text-[#131313]'
            }`}
          >
            {checking ? <Loader2 size={20} strokeWidth={2.4} className="animate-spin" />
              : done ? <Check size={17} strokeWidth={3.2} />
              : failed ? <RotateCcw size={15} strokeWidth={2.6} />
              : <Plus size={18} strokeWidth={2.6} />}
          </span>
        </span>
      </span>
      <span role="status" className="sr-only">{empty ? '' : `${name}: ${status}`}</span>
    </label>
  );
}
