import { useId } from 'react';
import { Check, Loader2, Plus, RotateCcw } from 'lucide-react';

interface DocumentCardProps {
  /** Shown on the pocket: Front or Back. */
  label: string;
  /** Full name for screen readers, such as "Driving licence front". */
  name: string;
  /** Which side is drawn on the card. */
  side?: 'front' | 'back';
  /** A long, lower pocket for a document that has a row to itself. */
  wide?: boolean;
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
  if (/too many/i.test(error)) return 'Try again tomorrow';
  if (/JPG, PNG/i.test(error)) return 'Use JPG, PNG or PDF';
  if (/upload|could not save/i.test(error)) return 'Upload failed, retry';
  return error;
}

const PAPER = { card: '#F2F1ED', tile: '#DAD8D1', ink: '#A8A59B' };
const BLUE = { card: '#2B5CE0', tile: '#4A76EA', ink: '#C9D7FF' };
const BARCODE = [[14, 3], [19.5, 4.5], [27, 1.5], [31, 1.5], [36.5, 3], [42.5, 1.5], [46, 3], [52, 4.5], [59, 1.5], [64, 3], [70.5, 1.5]];

function Portrait({ colours, className }: { colours: typeof PAPER; className?: string }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 44 54" className={className}>
      <clipPath id={clip}><rect width="44" height="54" rx="6" /></clipPath>
      <g clipPath={`url(#${clip})`} fill={colours.ink}>
        <rect width="44" height="54" fill={colours.tile} />
        <circle cx="22" cy="21" r="9.5" />
        <path d="M3 57c0-13 8-21 19-21s19 8 19 21z" />
      </g>
    </svg>
  );
}

function Barcode({ colours, className }: { colours: typeof PAPER; className?: string }) {
  return (
    <svg viewBox="14 0 58 30" preserveAspectRatio="none" className={className} fill={colours.ink}>
      {BARCODE.map(([x, width]) => <rect key={x} x={x} width={width} height="30" />)}
    </svg>
  );
}

/** A plain ID card, not a copy of any real one: a portrait on the front, a stripe and barcode on the back. */
function CardArt({ side, wide, colours }: { side: 'front' | 'back'; wide: boolean; colours: typeof PAPER }) {
  return (
    <span className="absolute inset-0" style={{ background: colours.card }}>
      {wide ? (
        <>
          <Portrait colours={colours} className="absolute left-3 top-2.5 w-[34px]" />
          <Barcode colours={colours} className="absolute right-3 top-2.5 w-[84px] h-12" />
        </>
      ) : side === 'front' ? (
        <Portrait colours={colours} className="absolute left-[8%] top-[15%] w-[27.5%]" />
      ) : (
        <>
          <span className="absolute inset-x-0 top-[16%] h-[19%]" style={{ background: colours.ink }} />
          <Barcode colours={colours} className="absolute left-[8.75%] top-[49.5%] w-[36%] h-[30%]" />
        </>
      )}
    </span>
  );
}

const SLIDE = 'cubic-bezier(0.25, 1.2, 0.4, 1)';

/**
 * One side of an ID, drawn as a pocket in a wallet. The card slides up while its photo is checked and settles in place
 * once it is accepted. The document itself is never shown on screen.
 */
export default function DocumentCard({ label, name, side = 'front', wide = false, accept, checking, done, error, missing, onSelect }: DocumentCardProps) {
  const failed = !checking && !done && Boolean(error);
  const wanted = failed || Boolean(missing && !done && !checking);
  const status = checking ? 'Checking' : done ? 'Verified' : failed ? shortError(error!) : 'Add photo';
  const empty = !checking && !done && !failed;
  const panel = wide ? { closed: 92, open: 58 } : { closed: 110, open: 64 };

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
        className={`relative block ${wide ? 'h-[116px]' : 'h-[136px]'} w-full rounded-[14px] overflow-hidden isolate bg-[#0A0A0B] transition-transform group-focus-within:ring-2 group-focus-within:ring-[#6E93FF] ${
          checking ? '' : 'group-active:scale-[0.98]'
        } ${wanted ? 'ring-2 ring-[#E5484D]' : ''}`}
      >
        {/* Rises slowly while the photo is checked, so waiting always looks like progress. */}
        <span
          data-card
          className={`absolute inset-x-[9px] top-2.5 ${wide ? 'h-[106px]' : 'aspect-[1.586]'} rounded-[11px] overflow-hidden motion-reduce:!transition-none`}
          style={{
            transform: `translateY(${empty ? (wide ? 50 : 66) : checking ? 14 : 0}px)`,
            transition: `transform ${checking ? '9s cubic-bezier(0.08, 0.75, 0.2, 1)' : `480ms ${SLIDE}`}`,
          }}
        >
          <CardArt side={side} wide={wide} colours={failed ? PAPER : BLUE} />
          <span className="matte-grain absolute inset-0" />
        </span>

        <span
          className="absolute inset-x-0 bottom-0 rounded-t-[14px] bg-[#2A2A2D] border-t border-[#434348] px-3 max-[359px]:px-2.5 flex items-center justify-between gap-1.5 motion-reduce:!transition-none"
          style={{ height: empty ? panel.closed : panel.open, transition: `height 420ms ${SLIDE}` }}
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
