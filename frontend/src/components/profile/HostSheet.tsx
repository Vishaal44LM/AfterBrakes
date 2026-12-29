import { useEffect, useRef } from 'react';
import { ArrowRight } from 'lucide-react';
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

  const tile = 'flex h-44 flex-col justify-between rounded-[1.4rem] p-[18px] text-left cursor-pointer transition-transform active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-white/70';
  const arrow = 'flex h-11 w-11 items-center justify-center self-end rounded-[14px] bg-white';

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
        <div className="grid grid-cols-2 gap-2.5 p-3 pt-3.5 sm:pt-3">
          <button ref={firstRef} type="button" onClick={() => onPick('/pooling/onboard')} className={`${tile} bg-[#2B5CE0] hover:bg-[#2550C0] text-white`}>
            <span>
              <span className="block text-[25px] max-[359px]:text-[22px] font-extrabold tracking-[-0.04em] leading-tight">Pooling</span>
              <span className="mt-1 block text-[13px] font-medium leading-snug text-balance text-white/85">Students and staffs only</span>
            </span>
            <span className={`${arrow} text-[#2B5CE0]`}><ArrowRight size={20} strokeWidth={2.6} /></span>
          </button>
          <button type="button" onClick={() => onPick('/dealer/onboard')} className={`${tile} bg-[#2A2A2A] hover:bg-[#303030] text-white`}>
            <span>
              <span className="block text-[25px] max-[359px]:text-[22px] font-extrabold tracking-[-0.04em] leading-tight">Rentals</span>
              <span className="mt-1 block text-[13px] font-medium leading-snug text-balance text-gray-400">Commercial only</span>
            </span>
            <span className={`${arrow} text-[#111111]`}><ArrowRight size={20} strokeWidth={2.6} /></span>
          </button>
        </div>
        <button type="button" onClick={close} className="sr-only">Close</button>
      </div>
    </div>
  );
}
