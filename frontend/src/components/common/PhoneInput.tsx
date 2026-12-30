import { useId } from 'react';
import { INDIAN_DIAL_CODE, formatFullPhoneNumber, getIndianPhoneDigits } from '../../utils/countryPhoneUtils';

interface PhoneInputProps {
  value?: string;
  onChange: (fullPhoneNumber: string) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  inputClassName?: string;
  hasError?: boolean;
}

export default function PhoneInput({
  value = '',
  onChange,
  required = false,
  disabled = false,
  id,
  name,
  className = '',
  inputClassName = '',
  hasError = false
}: PhoneInputProps) {
  const dialCodeId = useId();

  return (
    <div className={`flex items-stretch gap-2 ${className}`}>
      <span
        id={dialCodeId}
        className="flex shrink-0 items-center rounded-xl border border-gray-700 bg-[#2A2A2A] px-3 py-2.5 font-mono text-sm font-semibold text-gray-200"
      >
        {INDIAN_DIAL_CODE}
      </span>
      <input
        type="tel"
        id={id}
        name={name}
        required={required}
        disabled={disabled}
        inputMode="tel"
        autoComplete="tel-national"
        aria-describedby={dialCodeId}
        aria-invalid={hasError}
        value={getIndianPhoneDigits(value) ?? ''}
        onChange={event => {
          const digits = getIndianPhoneDigits(event.currentTarget.value);
          if (digits !== null && digits.length <= 10) {
            onChange(formatFullPhoneNumber(INDIAN_DIAL_CODE, digits));
          }
        }}
        className={`min-w-0 flex-1 rounded-xl bg-[#2A2A2A] px-3.5 py-2.5 font-mono text-sm font-medium tracking-wide text-white placeholder-gray-500 transition-colors focus:border-[#6E6E78] focus:outline-none ${inputClassName} ${
          hasError ? 'border border-red-500/80 ring-1 ring-red-500/30' : 'border border-gray-700'
        }`}
      />
    </div>
  );
}
