import { useEffect, useMemo, useRef, useState } from 'react';
import SuggestionList from './SuggestionList';

interface UpiHandleOption {
  handle: string;
  /** The bank, shown beside the ending */
  label: string;
  /** Not shown. Typing the app's name still finds its endings */
  app?: string;
}

const INDIAN_UPI_HANDLES: UpiHandleOption[] = [
  { handle: 'okaxis', label: 'Axis Bank', app: 'Google Pay' },
  { handle: 'okhdfcbank', label: 'HDFC Bank', app: 'Google Pay' },
  { handle: 'okicici', label: 'ICICI Bank', app: 'Google Pay' },
  { handle: 'oksbi', label: 'SBI', app: 'Google Pay' },
  { handle: 'ybl', label: 'Yes Bank', app: 'PhonePe' },
  { handle: 'ibl', label: 'ICICI Bank', app: 'PhonePe' },
  { handle: 'axl', label: 'Axis Bank', app: 'PhonePe' },
  { handle: 'paytm', label: 'Paytm' },
  { handle: 'ptyes', label: 'Yes Bank', app: 'Paytm' },
  { handle: 'ptsbi', label: 'SBI', app: 'Paytm' },
  { handle: 'pthdfc', label: 'HDFC Bank', app: 'Paytm' },
  { handle: 'ptaxis', label: 'Axis Bank', app: 'Paytm' },
  { handle: 'upi', label: 'BHIM' },
  { handle: 'apl', label: 'Axis Bank', app: 'Amazon Pay' },
  { handle: 'yapl', label: 'Yes Bank', app: 'Amazon Pay' },
  { handle: 'rapl', label: 'RBL Bank', app: 'Amazon Pay' },
  { handle: 'waaxis', label: 'Axis Bank', app: 'WhatsApp' },
  { handle: 'wahdfcbank', label: 'HDFC Bank', app: 'WhatsApp' },
  { handle: 'waicici', label: 'ICICI Bank', app: 'WhatsApp' },
  { handle: 'wasbi', label: 'SBI', app: 'WhatsApp' },
  { handle: 'superyes', label: 'Yes Bank', app: 'super.money' },
  { handle: 'naviaxis', label: 'Axis Bank', app: 'Navi' },
  { handle: 'jupiteraxis', label: 'Axis Bank', app: 'Jupiter' },
  { handle: 'fam', label: 'FamApp' },
  { handle: 'icici', label: 'ICICI Bank' },
  { handle: 'hdfc', label: 'HDFC Bank' },
  { handle: 'sbi', label: 'SBI' },
  { handle: 'axisbank', label: 'Axis Bank' },
  { handle: 'kotak', label: 'Kotak Bank' },
  { handle: 'indus', label: 'IndusInd Bank' },
  { handle: 'federal', label: 'Federal Bank' },
  { handle: 'barodampay', label: 'Bank of Baroda' },
  { handle: 'pnb', label: 'PNB' },
  { handle: 'cnrb', label: 'Canara Bank' },
  { handle: 'unionbank', label: 'Union Bank' },
  { handle: 'idbi', label: 'IDBI Bank' },
  { handle: 'boi', label: 'Bank of India' },
  { handle: 'yesbank', label: 'Yes Bank' },
  { handle: 'rbl', label: 'RBL Bank' },
  { handle: 'dbs', label: 'DBS Bank' },
  { handle: 'hsbc', label: 'HSBC' },
  { handle: 'citi', label: 'Citibank' },
  { handle: 'fbl', label: 'Federal Bank' },
  { handle: 'postbank', label: 'India Post' },
  { handle: 'airtel', label: 'Airtel Payments Bank' },
  { handle: 'jio', label: 'JioPay' },
  { handle: 'freecharge', label: 'Freecharge' },
  { handle: 'ikwik', label: 'MobiKwik' },
];

interface UpiIdInputProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  hasError?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
}

export default function UpiIdInput({
  value,
  onChange,
  className = '',
  hasError = false,
  disabled = false,
  id,
  name,
}: UpiIdInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // Only the arrow keys mark a choice. Return never picks one by itself: a wrong UPI ID sends the money elsewhere.
  const [activeIndex, setActiveIndex] = useState(-1);
  const closing = useRef(0);
  useEffect(() => () => window.clearTimeout(closing.current), []);
  const inputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => {
    const trimmed = value.trim();
    const atIndex = trimmed.indexOf('@');
    if (atIndex <= 0) return null;
    if (trimmed.indexOf('@', atIndex + 1) !== -1) return null;
    const prefix = trimmed.slice(0, atIndex);
    const query = trimmed.slice(atIndex + 1).toLowerCase();
    return { prefix, query };
  }, [value]);

  const suggestions = useMemo(() => {
    if (!parsed) return [];
    const { query } = parsed;
    if (!query) return INDIAN_UPI_HANDLES;

    const startsWith: UpiHandleOption[] = [];
    const contains: UpiHandleOption[] = [];
    for (const option of INDIAN_UPI_HANDLES) {
      if (option.handle.startsWith(query)) {
        startsWith.push(option);
      } else if (
        option.handle.includes(query) ||
        option.label.toLowerCase().includes(query) ||
        option.app?.toLowerCase().includes(query)
      ) {
        contains.push(option);
      }
    }
    return [...startsWith, ...contains];
  }, [parsed]);

  // Nothing left to suggest once the whole ID is typed
  const finished = suggestions.length === 1 && suggestions[0].handle === parsed?.query;
  const showDropdown = isFocused && !dismissed && Boolean(parsed) && suggestions.length > 0 && !finished;
  const safeActiveIndex = activeIndex >= suggestions.length ? -1 : activeIndex;

  const handleSelect = (handle: string) => {
    if (!parsed) return;
    onChange(`${parsed.prefix}@${handle}`);
    setDismissed(true);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        disabled={disabled}
        aria-invalid={hasError}
        aria-expanded={showDropdown}
        aria-autocomplete="list"
        value={value}
        onFocus={() => {
          window.clearTimeout(closing.current);
          setIsFocused(true);
          setDismissed(false);
        }}
        onBlur={() => {
          // A moment later, so the page doesn't move under the tap that closed it
          closing.current = window.setTimeout(() => setIsFocused(false), 160);
        }}
        onChange={(e) => {
          setDismissed(false);
          setActiveIndex(-1);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (!showDropdown) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % suggestions.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev <= 0 ? suggestions.length : prev) - 1);
          } else if (e.key === 'Enter' && suggestions[safeActiveIndex]) {
            e.preventDefault();
            handleSelect(suggestions[safeActiveIndex].handle);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDismissed(true);
          }
        }}
        className={className}
      />

      {showDropdown && parsed && (
        <SuggestionList label="UPI ID endings">
          {suggestions.map((option, idx) => {
            const isActive = idx === safeActiveIndex;
            return (
              <button
                key={option.handle}
                type="button"
                role="option"
                aria-selected={isActive}
                tabIndex={-1}
                ref={isActive ? (row) => row?.scrollIntoView({ block: 'nearest' }) : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(option.handle)}
                className={`suggest-row flex items-center justify-between gap-3 ${isActive ? 'bg-[#2B5CE0]/25' : ''}`}
              >
                <span className="truncate text-sm font-semibold">
                  <span className="text-gray-300">{parsed.prefix}</span>
                  <span className="text-[#8FB0FF]">@{option.handle}</span>
                </span>
                <span className="shrink-0 text-[11px] font-medium text-gray-400">{option.label}</span>
              </button>
            );
          })}
        </SuggestionList>
      )}
    </div>
  );
}
