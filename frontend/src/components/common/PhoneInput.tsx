import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import {
  COUNTRIES,
  type CountryInfo,
  detectUserCountrySync,
  detectUserCountry,
  splitPhoneNumber,
  formatFullPhoneNumber
} from '../../utils/countryPhoneUtils';

interface PhoneInputProps {
  value?: string;
  onChange: (fullPhoneNumber: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  inputClassName?: string;
  buttonClassName?: string;
  hasError?: boolean;
}

export default function PhoneInput({
  value = '',
  onChange,
  placeholder,
  required = false,
  disabled = false,
  id,
  name,
  className = '',
  inputClassName = '',
  buttonClassName = '',
  hasError = false
}: PhoneInputProps) {
  // Initialize with detected country
  const [selectedCountry, setSelectedCountry] = useState<CountryInfo>(() => {
    const { country } = splitPhoneNumber(value, detectUserCountrySync());
    return country;
  });

  const [nationalNumber, setNationalNumber] = useState<string>(() => {
    const { nationalNumber } = splitPhoneNumber(value, selectedCountry);
    return nationalNumber;
  });

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync external value changes and ensure country code presence
  useEffect(() => {
    if (value !== undefined) {
      const parsed = splitPhoneNumber(value, selectedCountry);
      if (parsed.nationalNumber !== nationalNumber) {
        setNationalNumber(parsed.nationalNumber);
      }
      if (parsed.country.code !== selectedCountry.code && value.trim().startsWith('+')) {
        setSelectedCountry(parsed.country);
      } else if (value.trim() && !value.trim().startsWith('+') && parsed.nationalNumber) {
        // Emit full phone number with country code if raw number without country was provided
        onChange(formatFullPhoneNumber(selectedCountry.dialCode, parsed.nationalNumber));
      }
    }
  }, [value]);

  // Fetch location-based country if not already set by explicit value
  useEffect(() => {
    let active = true;
    if (!value || !value.trim().startsWith('+')) {
      detectUserCountry().then((detected) => {
        if (active && detected) {
          setSelectedCountry((prev) => {
            if (detected.code !== prev.code) {
              if (nationalNumber) {
                onChange(formatFullPhoneNumber(detected.dialCode, nationalNumber));
              }
              return detected;
            }
            return prev;
          });
        }
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleCountrySelect = (country: CountryInfo) => {
    setSelectedCountry(country);
    setIsOpen(false);
    setSearchQuery('');
    localStorage.setItem('ab_user_country_code', country.code);

    if (nationalNumber) {
      onChange(formatFullPhoneNumber(country.dialCode, nationalNumber));
    }
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    // Keep only digits
    const cleanDigits = rawVal.replace(/\D/g, '');
    setNationalNumber(cleanDigits);

    if (cleanDigits) {
      onChange(formatFullPhoneNumber(selectedCountry.dialCode, cleanDigits));
    } else {
      onChange('');
    }
  };

  const filteredCountries = COUNTRIES.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.dialCode.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q)
    );
  });

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <div className="flex items-center gap-2">
        {/* Country Code Selector Button */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={`flex items-center gap-1.5 px-3 py-2.5 bg-[#2A2A2A] hover:bg-[#333333] rounded-xl text-white text-sm font-semibold transition-colors shrink-0 ${buttonClassName} ${
            hasError
              ? 'border border-red-500/80 ring-1 ring-red-500/30'
              : 'border border-gray-700'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          title={`${selectedCountry.name} (${selectedCountry.dialCode})`}
        >
          <span className="text-base leading-none select-none">{selectedCountry.flag}</span>
          <span className="text-xs font-mono font-bold tracking-tight text-gray-200">
            {selectedCountry.dialCode}
          </span>
          <ChevronDown size={14} className="text-gray-400 shrink-0" />
        </button>

        {/* National Number Input */}
        <div className="relative flex-1">
          <input
            type="tel"
            id={id}
            name={name}
            required={required}
            disabled={disabled}
            value={nationalNumber}
            onChange={handleNumberChange}
            placeholder={placeholder || selectedCountry.placeholder}
            className={`w-full px-3.5 py-2.5 bg-[#2A2A2A] rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-[#2B5CE0] text-sm font-medium transition-colors font-mono tracking-wide ${inputClassName} ${
              hasError
                ? 'border border-red-500/80 ring-1 ring-red-500/30'
                : 'border border-gray-700'
            }`}
          />
        </div>
      </div>

      {/* Country Dropdown Popover */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-72 max-w-[90vw] bg-[#161616] border border-gray-800 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col max-h-72 animate-in fade-in duration-100">
          {/* Search bar inside dropdown */}
          <div className="p-2.5 border-b border-gray-800 bg-[#121212]">
            <div className="flex items-center gap-2 bg-[#1E1E1E] border border-gray-700/80 rounded-xl px-3 py-1.5">
              <Search size={14} className="text-gray-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search country or code..."
                className="bg-transparent border-none text-xs text-white placeholder-gray-500 focus:outline-none w-full"
              />
            </div>
          </div>

          {/* List of Countries */}
          <div className="overflow-y-auto flex-1 p-1 divide-y divide-gray-800/40">
            {filteredCountries.length === 0 ? (
              <div className="p-4 text-center text-xs text-gray-500">No countries found</div>
            ) : (
              filteredCountries.map((c) => {
                const isSelected = c.code === selectedCountry.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => handleCountrySelect(c)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors text-xs ${
                      isSelected
                        ? 'bg-[#2B5CE0]/20 text-white font-bold'
                        : 'text-gray-300 hover:bg-[#222222]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span className="text-base select-none shrink-0">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </div>
                    <span className="font-mono text-gray-400 font-semibold shrink-0">
                      {c.dialCode}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
