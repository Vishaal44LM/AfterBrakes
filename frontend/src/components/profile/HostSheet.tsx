import { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useSlideDownToClose } from '../../utils/useSlideDownToClose';
import { setPageDimmed } from '../../utils/themeColor';

/** Pooling or Rentals: the two ways to host, on a card that slides up and can be pulled down to close. */
export default function HostSheet({ onClose, onPick }: { onClose: () => void; onPick: (path: string) => void }) {
  const { sheetRef, backdropRef, close, pullHandlers } = useSlideDownToClose(true, onClose, null);
  const openedAt = useRef(0);
  const firstRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    openedAt.current = Date.now();
    setPageDimmed(true);
    const before = document.activeElement as HTMLElement | null;
    firstRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      setPageDimmed(false);
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  // The same board as the road sign on Explore
  const sign = 'flex w-full items-center justify-between rounded-2xl border-[2.5px] border-white px-[18px] py-[15px] text-left text-white cursor-pointer transition-transform active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-[#6E93FF]';
  const name = 'block text-[25px] font-extrabold tracking-[-0.035em] leading-tight';
  // Silver, lit from the left, like the poles of that sign
  const pole = 'h-5 w-[7px] bg-[linear-gradient(90deg,#8E9BC0_0_15%,#E6ECFF_15%_50%,#8E9BC0_50%_75%,#59617C_75%)]';
  const who = 'mt-0.5 block text-[13.5px] font-semibold leading-snug text-white/85';

  return (
    <div
      ref={backdropRef}
      className="sheet-backdrop fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 touch-manipulation"
      onClick={(e) => {
        // The second tap of a quick double tap on the Host button lands here
        if (e.target === e.currentTarget && Date.now() - openedAt.current > 350) close();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Host with After Brakes"
        className="sheet-up w-[calc(100%-1.5rem)] mb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:mb-0 sm:w-full sm:max-w-md bg-[#1E1E1E] rounded-[2rem] overflow-hidden border border-[#343438]"
        {...pullHandlers}
      >
        <div className="sm:hidden pt-2.5" aria-hidden="true">
          <div className="mx-auto h-[5px] w-10 rounded-full bg-[#4A4A4F]" />
        </div>
        <div className="p-3.5 pt-4">
          <button ref={firstRef} type="button" onClick={() => onPick('/pooling/onboard')} className={`${sign} bg-[#16307F] hover:bg-[#1A3894]`}>
            <span>
              <span className={name}>Pooling</span>
              <span className={who}>Students and staffs only</span>
            </span>
            <ArrowUpRight size={36} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />
          </button>
          <div className="flex justify-between px-11" aria-hidden="true">
            <span className={pole} />
            <span className={pole} />
          </div>
          <button type="button" onClick={() => onPick('/dealer/onboard')} className={`${sign} bg-[#2A2A2C] hover:bg-[#323235]`}>
            <span>
              <span className={name}>Rentals</span>
              <span className={who}>Commercial only</span>
            </span>
            <ArrowUpRight size={36} strokeWidth={2.6} className="shrink-0" aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={close} className="sr-only">Close</button>
      </div>
    </div>
  );
}
