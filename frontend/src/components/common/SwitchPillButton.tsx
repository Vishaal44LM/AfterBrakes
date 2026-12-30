
export function SwitchIcon({ className = "w-4 h-4 text-white" }: { className?: string }) {
  return (
    <svg 
      className={className} 
      viewBox="0 0 32 32" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2.8" 
      strokeLinecap="round" 
      strokeLinejoin="round"
    >
      {/* Left downward arrow */}
      <path d="M5.5 15.5L9 19l3.5-3.5" />
      {/* S-curve path */}
      <path d="M9 19V12.5a3.5 3.5 0 0 1 7 0v7a3.5 3.5 0 0 0 7 0V11.5" />
      {/* Right upward arrow */}
      <path d="M19.5 15L23 11.5l3.5 3.5" />
    </svg>
  );
}

interface SwitchPillButtonProps {
  label: string;
  onClick: () => void;
}

export default function SwitchPillButton({ label, onClick }: SwitchPillButtonProps) {
  return (
    <div 
      className="fixed left-0 right-0 z-[60] flex justify-center px-4 pointer-events-none"
      style={{ bottom: 'calc(var(--nav-bottom) + 5.4rem - var(--ab-screen-missing, 0px))' }}
    >
      <button
        onClick={onClick}
        type="button"
        className="pointer-events-auto inline-flex items-center gap-2.5 px-5 py-2.5 bg-[#202020] hover:bg-[#282828] active:scale-95 text-white text-[13.5px] font-semibold rounded-full shadow-2xl shadow-black/90 border border-white/20 transition-all duration-200"
      >
        <SwitchIcon className="w-4 h-4 text-white shrink-0" />
        <span className="tracking-wide">{label}</span>
      </button>
    </div>
  );
}
