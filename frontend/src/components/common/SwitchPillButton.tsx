
export function SwitchIcon({ className = "w-3.5 h-3.5 text-white" }: { className?: string }) {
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
      className="fixed left-0 right-0 z-50 flex justify-center px-4 pointer-events-none"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.25rem)' }}
    >
      <button
        onClick={onClick}
        type="button"
        className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#222222]/95 hover:bg-[#2A2A2A] active:scale-95 text-gray-200 hover:text-white text-xs font-semibold rounded-full shadow-lg shadow-black/70 border border-white/15 backdrop-blur-md transition-all duration-200"
      >
        <SwitchIcon className="w-3.5 h-3.5 text-white shrink-0" />
        <span className="tracking-wide">{label}</span>
      </button>
    </div>
  );
}
