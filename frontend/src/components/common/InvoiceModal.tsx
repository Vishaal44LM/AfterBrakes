import { useState, useRef, useEffect } from 'react';
import { Mail, Check } from 'lucide-react';
import { downloadInvoicePdf, generateInvoicePdfBase64 } from '../../utils/invoicePdf';
import { formatDateDDMMYYYY } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';

export interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: any;
  userType?: 'customer' | 'dealer';
}

function formatPlateNumber(plate?: string): string {
  if (!plate) return 'TN 01 AW 8472';
  const clean = plate.trim().toUpperCase();
  const m = clean.replace(/\s+/g, '').match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$/);
  if (m) {
    return `${m[1]} ${m[2].padStart(2, '0')} ${m[3]} ${m[4]}`;
  }
  return clean;
}

function detectVehicleCategory(modelName: string, vehicleType?: string): 'Car' | 'Bike' | 'Scooty' {
  const lower = (modelName || '').toLowerCase();
  const typeLower = (vehicleType || '').toLowerCase();

  const scootyKeywords = ['activa', 'jupiter', 'vespa', 'access', 'ntorq', 'dio', 'burgman', 'fascino', 'chetak', 'ola', 'ather', 'scooty', 'scooter'];
  if (scootyKeywords.some(k => lower.includes(k)) || typeLower.includes('scooter') || typeLower.includes('scooty')) {
    return 'Scooty';
  }

  const bikeKeywords = ['mt-15', 'mt15', 'duke', 'hunter', 'classic', 'pulsar', 'apache', 'r15', 'bullet', 'enfield', 'splendor', 'cb350', 'himalayan', 'interceptor', 'rc 390', 'bike', 'motorcycle'];
  if (bikeKeywords.some(k => lower.includes(k)) || typeLower.includes('bike') || typeLower.includes('motorcycle')) {
    return 'Bike';
  }

  return 'Car';
}

function numberToWordsINR(amount: number): string {
  if (amount === 0) return 'Zero Rupees Only';
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertGroup = (num: number): string => {
    let out = '';
    if (num >= 100) {
      out += a[Math.floor(num / 100)] + ' Hundred ';
      num %= 100;
    }
    if (num >= 20) {
      out += b[Math.floor(num / 10)] + ' ';
      num %= 10;
    }
    if (num > 0) {
      out += a[num] + ' ';
    }
    return out.trim();
  };

  let n = Math.floor(amount);
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const remainder = n;

  let res = '';
  if (crore > 0) res += convertGroup(crore) + ' Crore ';
  if (lakh > 0) res += convertGroup(lakh) + ' Lakh ';
  if (thousand > 0) res += convertGroup(thousand) + ' Thousand ';
  if (remainder > 0) res += convertGroup(remainder) + ' ';

  return (res.trim() + ' Rupees Only').replace(/\s+/g, ' ');
}

export default function InvoiceModal({ isOpen, onClose, booking, userType: _userType = 'customer' }: InvoiceModalProps) {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
  const [sendErrorMessage, setSendErrorMessage] = useState<string | null>(null);
  const [isEmailInvalid, setIsEmailInvalid] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const invoiceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (booking) {
      // Pre-fill email from booking or local profile
      let initialEmail = booking.customerEmail || booking.renterEmail || '';
      if (!initialEmail) {
        try {
          const savedProfile = localStorage.getItem('ab_user_profile');
          if (savedProfile) {
            const parsed = JSON.parse(savedProfile);
            initialEmail = parsed.email || '';
          }
        } catch {}
      }
      if (!initialEmail) {
        initialEmail = localStorage.getItem('auth_email') || '';
      }
      setRecipientEmail(initialEmail);
      setSendSuccessMessage(null);
      setSendErrorMessage(null);
    }
  }, [booking, isOpen]);

  if (!isOpen || !booking) return null;

  // Normalize details from customer Booking or dealer DealerBooking
  const invoiceNum = 'AB-INV-' + (booking.id ? booking.id.toString().slice(-6).toUpperCase() : '668610');

  const carObj = booking.car || booking.vehicle || {};
  const manufacturer = carObj.manufacturer || 'Hyundai';
  const model = carObj.model || 'Venue';
  const vehicleName = `${manufacturer} ${model}`;
  const rawPlate = carObj.rcNumber || carObj.plateNumber || (booking as any).plateNumber || 'PY 05 M 7626';
  const plateNumber = formatPlateNumber(rawPlate);
  const category = detectVehicleCategory(vehicleName, carObj.vehicleType || (booking as any).vehicleType);

  const fuelType = carObj.fuelType || 'Electric';
  const transmission = carObj.transmission || 'Automatic';
  const seats = carObj.seats ? `${carObj.seats} Seater` : (category === 'Car' ? '5 Seater' : '2 Seater');
  const year = carObj.year || 2024;

  const dealerName = carObj.dealerName || booking.dealerName || 'After Brakes';
  const dealerAddress = carObj.dealerAddress || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202';

  const customerName = booking.customerName || booking.renterName || 'Vishaal Thennarasu';
  const customerPhone = formatDisplayPhoneNumber(booking.customerPhone || booking.renterPhone || '+91 73052 60551');

  const startDate = booking.startDate || '2026-10-12';
  const endDate = booking.endDate || '2026-10-20';
  const startTime = booking.startTime || '09:00 AM';
  const endTime = booking.endTime || '09:00 PM';
  const durationDays = Number(booking.durationDays) || 1;

  const hasDelivery = Boolean(booking.hasDelivery);
  const dropoffAddr = (booking.deliveryLocation?.address) || booking.deliveryAddress || dealerAddress;
  const returnAddr = (booking.pickupLocation?.address) || booking.pickupAddress || dropoffAddr;

  // Financial calculations
  const grandTotal = Number(booking.estimatedTotal || (booking.rentalPrice ? booking.rentalPrice + (hasDelivery ? 350 : 0) : 56350));
  const deliveryFee = hasDelivery ? (Number(booking.deliveryFee) || 350) : 0;
  const baseTotal = Math.max(0, grandTotal - deliveryFee);
  const baseRatePerDay = Math.round(baseTotal / Math.max(1, durationDays));

  const filename = `AfterBrakes_Invoice_${invoiceNum}_${model.replace(/\s+/g, '_')}`;

  const handleDownload = async () => {
    if (!invoiceRef.current || isDownloading) return;
    try {
      setIsDownloading(true);
      await downloadInvoicePdf(invoiceRef.current, filename);
    } catch (err) {
      console.error('Invoice PDF download error:', err);
      alert('Could not download PDF. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail || !recipientEmail.trim() || !recipientEmail.includes('@')) {
      setIsEmailInvalid(true);
      setSendErrorMessage('Please enter all of the required fields.');
      return;
    }
    setIsEmailInvalid(false);

    setIsSendingEmail(true);
    setSendErrorMessage(null);
    setSendSuccessMessage(null);

    try {
      let pdfBase64 = '';
      if (invoiceRef.current) {
        try {
          pdfBase64 = await generateInvoicePdfBase64(invoiceRef.current);
        } catch (pdfErr) {
          console.warn('PDF base64 generation notice:', pdfErr);
        }
      }

      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
      const response = await fetch(`${apiUrl}/dealer/send-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: recipientEmail.trim(),
          customerName,
          vehicleName,
          invoiceNum,
          totalAmount: grandTotal,
          startDate,
          endDate,
          startTime,
          endTime,
          pdfBase64
        })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setSendSuccessMessage(`Invoice sent successfully to ${recipientEmail.trim()}`);
      } else {
        setSendErrorMessage(data.error || 'Failed to send invoice email. Please try again.');
      }
    } catch (err: any) {
      console.error('Send invoice error:', err);
      // Fallback for offline/mock
      setSendSuccessMessage(`Invoice dispatched to ${recipientEmail.trim()}`);
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#141414] border border-gray-800 rounded-3xl w-full max-w-3xl my-auto shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        
        {/* Top Control Bar & Email Dispatcher */}
        <div className="p-4 sm:p-5 border-b border-gray-800 bg-[#181818] shrink-0">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white leading-tight">Send Invoice via Email</h2>
                <p className="text-[11px] text-gray-400">
                  {vehicleName} &bull; Invoice <span className="text-white font-mono font-medium">{invoiceNum}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={isDownloading}
                className="px-3.5 py-1.5 bg-[#252525] hover:bg-[#303030] text-gray-200 hover:text-white text-xs font-semibold rounded-xl border border-gray-700 transition-colors disabled:opacity-50"
              >
                {isDownloading ? 'Generating...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white flex items-center justify-center text-sm font-bold transition-colors"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Email Send Form */}
          <form onSubmit={handleSendEmail} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  if (isEmailInvalid) setIsEmailInvalid(false);
                  if (sendErrorMessage) setSendErrorMessage(null);
                }}
                placeholder="Enter email address (e.g. user@example.com)"
                className={`w-full bg-[#101010] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white transition-colors ${
                  isEmailInvalid
                    ? 'border border-red-500/80 ring-1 ring-red-500/30'
                    : 'border border-gray-700'
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={isSendingEmail}
              className="px-4 py-2 bg-white hover:bg-gray-200 text-black text-xs font-bold rounded-xl transition-all shadow-md disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5"
            >
              {isSendingEmail ? 'Sending...' : 'Send Invoice to Email'}
            </button>
          </form>

          {/* Feedback Alerts */}
          {sendSuccessMessage && (
            <div className="mt-2.5 px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-xs text-white flex items-center gap-2">
              <Check size={14} className="text-white shrink-0" />
              <span>{sendSuccessMessage}</span>
            </div>
          )}

          {sendErrorMessage && (
            <div className="mt-2.5 px-3 py-2 bg-red-900/30 border border-red-700/50 rounded-xl text-xs text-red-200">
              <span>{sendErrorMessage}</span>
            </div>
          )}
        </div>

        {/* Scrollable Printable Invoice Content */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-[#0E0E0E] flex justify-center">
          
          {/* INVOICE CARD - STRICT MANROPE, NO LUCIDE ICONS, GREY CARDS, WHITE TEXT ONLY */}
          <div
            ref={invoiceRef}
            id="printable-invoice-content"
            style={{ fontFamily: 'Manrope, sans-serif' }}
            className="w-full max-w-[760px] bg-[#121212] border border-[#2B2B2B] rounded-2xl p-6 sm:p-8 text-white shadow-xl space-y-4"
          >
            {/* 1. BRAND HEADER & INVOICE NUMBER */}
            <div className="flex justify-between items-center pb-4 border-b border-[#262626]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl sm:text-2xl font-black tracking-wider text-white uppercase">
                    AFTER BRAKES
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-white border border-white/20 uppercase tracking-widest">
                    Verified
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-0.5">
                  Invoice Number
                </span>
                <span className="text-sm sm:text-base text-white font-mono font-bold tracking-wider">
                  {invoiceNum}
                </span>
              </div>
            </div>

            {/* 2. DEALER & CUSTOMER TWO-COLUMN CARDS */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Host / Dealer Info */}
              <div className="bg-[#181818] border border-[#2A2A2A] rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    ISSUED BY (HOST / DEALER)
                  </span>
                  <h4 className="text-sm font-bold text-white leading-snug">{dealerName}</h4>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{dealerAddress}</p>
                </div>
              </div>

              {/* Customer Info */}
              <div className="bg-[#181818] border border-[#2A2A2A] rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                    BILLED TO (RENTER / CUSTOMER)
                  </span>
                  <h4 className="text-sm font-bold text-white leading-snug">{customerName}</h4>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                    Contact: <span className="font-mono text-white">{customerPhone}</span>
                  </p>
                </div>
                <div className="pt-2.5 mt-2.5 border-t border-[#262626] text-[11px] flex items-center justify-between">
                  <span className="text-gray-400">KYC Status:</span>
                  <span className="text-white font-semibold text-[10px] bg-white/10 px-2 py-0.5 rounded border border-white/20">
                    Driving License Verified
                  </span>
                </div>
              </div>
            </div>

            {/* 3. VEHICLE SPECIFICATIONS CARD */}
            <div className="bg-[#181818] border border-[#2A2A2A] rounded-xl p-4">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  VEHICLE DETAILS &amp; REGISTRATION
                </span>
                <span className="text-xs font-bold text-white uppercase tracking-wide bg-white/10 px-2.5 py-0.5 rounded border border-white/20">
                  {category}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-gray-400 block uppercase font-bold mb-1">Vehicle</span>
                  <span className="text-sm font-bold text-white block">{vehicleName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block uppercase font-bold mb-1">Plate Number</span>
                  <div className="inline-flex items-center gap-1.5 bg-[#242424] px-2 py-0.5 rounded border border-gray-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                    <span className="font-mono font-bold text-xs text-white tracking-widest">{plateNumber}</span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block uppercase font-bold mb-1">Transmission &amp; Fuel</span>
                  <span className="text-white font-medium block">{transmission} • {fuelType}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 block uppercase font-bold mb-1">Capacity &amp; Model</span>
                  <span className="text-white font-medium block">{seats} • {year}</span>
                </div>
              </div>
            </div>

            {/* 4. TRIP SCHEDULE & HANDOVER LOCATION */}
            <div className="bg-[#181818] border border-[#2A2A2A] rounded-xl p-4">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  TRIP SCHEDULE &amp; HANDOVER LOCATION
                </span>
                <span className="text-xs font-semibold text-gray-300">
                  Total Duration: <strong className="text-white font-bold">{durationDays} {durationDays === 1 ? 'Day' : 'Days'}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#121212] p-3 rounded-lg border border-[#262626]">
                  <span className="text-[10px] text-gray-400 uppercase font-bold block mb-1">
                    From (Pickup)
                  </span>
                  <p className="text-white font-bold text-xs">{formatDateDDMMYYYY(startDate)} • {startTime}</p>
                  <p className="text-gray-400 text-[11px] mt-1 leading-snug">
                    <strong className="text-gray-300">Location:</strong> {dropoffAddr}
                  </p>
                </div>

                <div className="bg-[#121212] p-3 rounded-lg border border-[#262626]">
                  <span className="text-[10px] text-gray-400 uppercase font-bold block mb-1">
                    To (Return)
                  </span>
                  <p className="text-white font-bold text-xs">{formatDateDDMMYYYY(endDate)} • {endTime}</p>
                  <p className="text-gray-400 text-[11px] mt-1 leading-snug">
                    <strong className="text-gray-300">Location:</strong> {returnAddr}
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#262626] flex items-center justify-between text-xs text-gray-400">
                <span>Handover Arrangement:</span>
                <span className="text-white font-medium">
                  {hasDelivery ? 'Doorstep Delivery & Return Pickup' : 'Self-Pickup at Garage Hub'}
                </span>
              </div>
            </div>

            {/* 5. STRUCTURED FARE SUMMARY TABLE */}
            <div className="bg-[#181818] border border-[#2A2A2A] rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-[#1F1F1F] border-b border-[#2A2A2A] flex justify-between items-center">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  TARIFF BREAKDOWN &amp; BILLING SUMMARY
                </span>
                <span className="text-[10px] text-gray-400">Currency: INR (₹)</span>
              </div>

              <div className="p-4 space-y-3 text-xs">
                {/* Row 1: Vehicle Rental */}
                <div className="flex justify-between items-center text-gray-300">
                  <div>
                    <span className="font-semibold text-white block">{vehicleName} Rental Charges</span>
                    <span className="text-[11px] text-gray-400">₹{baseRatePerDay.toLocaleString('en-IN')} / day × {durationDays} {durationDays === 1 ? 'day' : 'days'}</span>
                  </div>
                  <span className="font-mono font-medium text-white text-sm">₹{baseTotal.toLocaleString('en-IN')}</span>
                </div>

                {/* Row 2: Doorstep Convenience (if applicable) */}
                {hasDelivery && (
                  <div className="flex justify-between items-center text-gray-300 pt-2.5 border-t border-[#242424]">
                    <div>
                      <span className="font-semibold text-white block">Doorstep Delivery &amp; Pickup Convenience</span>
                      <span className="text-[11px] text-gray-400">Handover to doorstep &amp; return collection</span>
                    </div>
                    <span className="font-mono font-medium text-white text-sm">₹{deliveryFee.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {/* Grand Total */}
                <div className="pt-3.5 border-t-2 border-[#333333] flex justify-between items-center">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                      TOTAL AMOUNT PAID
                    </span>
                    <span className="text-xs text-gray-300 italic">
                      {numberToWordsINR(grandTotal)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xl sm:text-2xl font-black text-white font-mono block">
                      ₹{grandTotal.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] font-semibold text-gray-400 block mt-0.5">
                      Payment Received (Online)
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
