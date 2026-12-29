import logo from '../../../public/logo-cropped.webp?inline';

/** Opens the Pooling or Rentals card. The hills and road match the Explore page. */
export default function HostButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-label="Host with After Brakes"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="relative block w-full h-[92px] mb-5 rounded-3xl overflow-hidden bg-[#2B5CE0] select-none touch-manipulation cursor-pointer outline-none transition-transform duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-white/70"
    >
      <svg viewBox="0 0 350 44" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 top-[22px] h-11 w-full">
        <path fill="#234CC0" d="M0 44V26l24-11 20 8 26-19 22 14 17-7 26 16 16-6 24-20 21 17 16-7 27-17 24 16 19-7 28 13 23-12 17 9V44z" />
      </svg>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[31px] bg-[#121212]" />
      <svg aria-hidden="true" className="absolute inset-x-0 bottom-[7px] h-3 w-full">
        {/* Drawn outwards from the middle, so both sides match at any width */}
        {['0%', '100%'].map((end) => (
          <line key={end} x1="50%" y1="6" x2={end} y2="6" stroke="#C9C9CC" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="16 16" strokeDashoffset="8" />
        ))}
      </svg>
      <span className="absolute inset-x-0 top-0 bottom-[29px] flex items-center justify-center gap-[9px] text-[22px] font-extrabold tracking-[-0.03em] text-white whitespace-nowrap">
        Host with
        <img src={logo} alt="" draggable={false} decoding="sync" className="h-[42px] w-auto" />
      </span>
    </button>
  );
}
