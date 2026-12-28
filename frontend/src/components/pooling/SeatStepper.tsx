interface SeatStepperProps {
  value: number;
  min?: number;
  max: number;
  disabled?: boolean;
  onChange: (seats: number) => void;
}

const button = 'w-9 h-9 rounded-full bg-[#2B5CE0] hover:bg-[#2550C0] text-white text-lg font-bold leading-none flex items-center justify-center transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default';

/** Minus, number, plus. Used wherever pooling seats are chosen. */
export default function SeatStepper({ value, min = 1, max, disabled, onChange }: SeatStepperProps) {
  return (
    <div role="group" aria-label="Seats" className="flex items-center gap-3 shrink-0">
      <button type="button" aria-label="One seat fewer" disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={button}>
        −
      </button>
      <span aria-live="polite" className="text-lg font-extrabold text-white w-5 text-center">{value}</span>
      <button type="button" aria-label="One seat more" disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={button}>
        +
      </button>
    </div>
  );
}
