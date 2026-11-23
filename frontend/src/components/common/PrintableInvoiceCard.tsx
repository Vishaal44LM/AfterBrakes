import React from 'react';
import { getAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { AFTER_BRAKES_LOGO_DATA_URI } from '../../constants/logoBase64';
import { formatDateDDMMYYYY, formatBookingId } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';
import RcPlateBadge from './RcPlateBadge';

export interface PrintableInvoiceProps {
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

function formatDisplayDate(dateStr?: string): string {
  return formatDateDDMMYYYY(dateStr);
}

function formatCleanAddress(addr?: string): string {
  if (!addr) return '';
  // Strip GPS coordinates if present
  if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(addr.trim())) {
    return 'Saved Location';
  }
  const parts = addr.split(',').map(p => p.trim()).filter(Boolean);
  const result: string[] = [];
  for (const part of parts) {
    const pLower = part.toLowerCase();
    const existingIdx = result.findIndex(u => {
      const uLower = u.toLowerCase();
      return uLower === pLower || uLower.includes(pLower) || pLower.includes(uLower);
    });
    if (existingIdx >= 0) {
      if (part.length > result[existingIdx].length) {
        result[existingIdx] = part;
      }
    } else {
      result.push(part);
    }
  }
  return result.join(', ');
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

export const PrintableInvoiceCard = React.forwardRef<HTMLDivElement, PrintableInvoiceProps>(
  ({ booking }, ref) => {
    if (!booking) return null;

    const bookingIdCode = booking.bookingReference || formatBookingId(booking.id);
    const paymentPending = booking.paymentStatus === 'PENDING';
    const carObj = booking.car || booking.vehicle || {};
    const manufacturer = carObj.manufacturer || 'Hyundai';
    const model = carObj.model || 'Venue';
    const vehicleName = `${manufacturer} ${model}`;
    const rawPlate = carObj.rcNumber || carObj.plateNumber || (booking as any).plateNumber || 'TN 01 AW 8472';
    const plateNumber = formatPlateNumber(rawPlate);
    const category = detectVehicleCategory(vehicleName, carObj.vehicleType || (booking as any).vehicleType);

    const fuelType = carObj.fuelType || 'Electric';
    const transmission = carObj.transmission || 'Automatic';
    const seats = carObj.seats ? `${carObj.seats} Seater` : (category === 'Car' ? '5 Seater' : '2 Seater');
    const year = carObj.year || 2024;

    const rawDealerName = carObj.dealerName || booking.dealerName || 'After Brakes';
    const dealerName = rawDealerName.replace(/\bHub\b/gi, '').trim() || 'After Brakes';
    const rawDealerAddr = carObj.dealerAddress || booking.dealerAddress || 'Nandhivaram, Guduvancheri, Chennai, Tamil Nadu 603202';
    const dealerAddress = formatCleanAddress(rawDealerAddr);

    // Resolve dealer genuine contact information
    let resolvedDealerPhone = booking.dealerPhone || carObj.dealerPhone || booking.vehicle?.dealerPhone;
    let resolvedDealerEmail = booking.dealerEmail || carObj.dealerEmail || booking.vehicle?.dealerEmail;

    if (!resolvedDealerPhone || !resolvedDealerEmail) {
      try {
        const dealerRaw = localStorage.getItem('ab_dealer_profile');
        if (dealerRaw) {
          const dp = JSON.parse(dealerRaw);
          if (!resolvedDealerPhone && dp?.phone) resolvedDealerPhone = dp.phone;
          if (!resolvedDealerEmail && dp?.email) resolvedDealerEmail = dp.email;
        }
      } catch {}
    }

    const dealerPhone = formatDisplayPhoneNumber(resolvedDealerPhone || '+91 7305260551');
    const dealerEmail = resolvedDealerEmail || 'veeeeshaaaal@gmail.com';

    const customerName = booking.customerName || booking.renterName || 'Vishaal';
    const customerPhone = formatDisplayPhoneNumber(booking.customerPhone || booking.renterPhone || '+91 7305260551');
    const customerEmail = getAuthenticatedCustomerEmail(booking) || booking.customerEmail || 'veeeeshaaaal@gmail.com';

    const startDate = booking.startDate || '2026-10-12';
    const endDate = booking.endDate || '2026-10-20';
    const startTime = booking.startTime || '10:30 AM';
    const endTime = booking.endTime || '05:00 PM';
    const durationDays = Number(booking.durationDays) || 8;

    const hasDelivery = Boolean(booking.hasDelivery);
    const dropoffRaw = (booking.deliveryLocation?.address) || booking.deliveryAddress || dealerAddress;
    const returnRaw = (booking.pickupLocation?.address) || booking.pickupAddress || dropoffRaw;
    const dropoffAddr = formatCleanAddress(dropoffRaw);
    const returnAddr = formatCleanAddress(returnRaw);

    const grandTotal = Number(booking.estimatedTotal || (booking.rentalPrice ? booking.rentalPrice + (hasDelivery ? 350 : 0) : 56350));
    const depositAmount = Number(
      booking.depositAmount ||
      booking.car?.depositAmount ||
      booking.vehicle?.depositAmount ||
      0
    );
    const deliveryFee = hasDelivery ? (Number(booking.deliveryFee) || 350) : 0;
    const baseTotal = Math.max(0, grandTotal - deliveryFee);
    const baseRatePerDay = Math.round(baseTotal / Math.max(1, durationDays));

    return (
      <div
        ref={ref}
        id="printable-invoice-content"
        style={{
          fontFamily: 'Manrope, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          width: '794px',
          minHeight: '1123px',
          boxSizing: 'border-box',
        }}
        className="bg-white text-gray-900 p-12 min-h-[1123px] flex flex-col justify-center border border-gray-200 rounded-xl shadow-none leading-normal selection:bg-gray-100"
      >
        {/* CENTERED CONTENT SECTION */}
        <div className="space-y-6 my-auto">

          {/* 1. BRAND HEADER & BOOKING ID */}
          <div className="flex justify-between items-center pb-5 border-b border-gray-200">
            <div className="flex items-center">
              {/* After Brakes Logo placed beside text - same visual size and centered */}
              <img
                src={AFTER_BRAKES_LOGO_DATA_URI}
                alt="After Brakes Logo"
                className="w-[38px] h-[38px] object-contain shrink-0"
              />
              <div
                style={{ fontFamily: "'Tillana', cursive, sans-serif", fontWeight: 600 }}
                className="text-[30px] font-semibold text-gray-900 tracking-normal leading-none ml-3 inline-flex items-center"
              >
                <span>After</span>
                <span className="ml-2">Brakes</span>
              </div>
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider ml-3.5">
                {paymentPending ? 'Booking Summary' : 'Official Receipt'}
              </span>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest block mb-0.5">
                Booking ID
              </span>
              <span className="text-base font-mono font-bold text-gray-900 tracking-wider block">
                {bookingIdCode}
              </span>
              <div className="flex items-center justify-end gap-2 mt-1">
                <span className="text-[11px] text-gray-500 font-medium">
                  {formatDisplayDate(startDate)}
                </span>
                <span className="w-1 h-1 rounded-full bg-gray-300" />
                <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
                  {paymentPending ? 'Payment Pending' : 'Paid'}
                </span>
              </div>
            </div>
          </div>

          {/* 2. PARTIES OVERVIEW (ISSUED BY / BILLED TO) */}
          <div className="grid grid-cols-2 gap-8 py-2">
            {/* Dealer Column */}
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.14em] block mb-1.5">
                ISSUED BY (HOST / DEALER)
              </span>
              <h4 className="text-sm font-bold text-gray-900 tracking-wide">{dealerName}</h4>
              <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                {dealerAddress}
              </p>
              <p className="text-xs text-gray-600 mt-1 font-mono">
                {dealerEmail}
              </p>
              <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500">
                <span className="font-mono text-gray-700">{dealerPhone}</span>
                <span className="w-1 h-1 rounded-full bg-gray-300" />
                <span className="text-[11px] font-semibold text-emerald-600">
                  KYC Verified
                </span>
              </div>
            </div>

            {/* Customer Column */}
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.14em] block mb-1.5">
                BILLED TO (RENTER / CUSTOMER)
              </span>
              <h4 className="text-sm font-bold text-gray-900 tracking-wide">{customerName}</h4>
              <p className="text-xs text-gray-600 mt-1 font-mono">
                {customerEmail}
              </p>
              <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500">
                <span className="font-mono text-gray-700">{customerPhone}</span>
                <span className="w-1 h-1 rounded-full bg-gray-300" />
                <span className="text-[11px] font-semibold text-emerald-600">
                  KYC Verified
                </span>
              </div>
            </div>
          </div>

          {/* 3. VEHICLE SPECIFICATIONS & TRIP SCHEDULE */}
          <div className="border-t border-gray-200 pt-5">
            <div className="grid grid-cols-2 gap-8 items-stretch">
              
              {/* Vehicle Specifications */}
              <div className="flex flex-col">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.14em]">
                    VEHICLE DETAILS
                  </span>
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    {category}
                  </span>
                </div>

                <div className="bg-[#F8F9FA] border border-gray-200 rounded-xl p-4 flex-1 flex flex-col justify-between space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-500">Model:</span>
                    <span className="font-bold text-gray-900">{vehicleName}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-500">Registration:</span>
                    <RcPlateBadge plateNumber={plateNumber} size="sm" />
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-500">Drivetrain:</span>
                    <span className="text-gray-800 font-medium">{transmission} • {fuelType}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-500">Capacity &amp; Year:</span>
                    <span className="text-gray-800 font-medium">{seats} • {year}</span>
                  </div>
                </div>
              </div>

              {/* Trip Schedule */}
              <div className="flex flex-col">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.14em]">
                    TRIP SCHEDULE
                  </span>
                  <span className="text-xs font-semibold text-gray-600">
                    Duration: <strong className="text-gray-900 font-bold">{durationDays} {durationDays === 1 ? 'Day' : 'Days'}</strong>
                  </span>
                </div>

                <div className="bg-[#F8F9FA] border border-gray-200 rounded-xl p-4 flex-1 flex flex-col justify-between text-xs space-y-3">
                  <div>
                    <div className="flex justify-between items-center leading-normal">
                      <span className="text-gray-500">From (Pickup):</span>
                      <span className="font-bold text-gray-900 font-mono">
                        {formatDisplayDate(startDate)} • {startTime}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 mt-1 leading-normal break-words" title={dropoffAddr}>
                      {dropoffAddr}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-gray-200">
                    <div className="flex justify-between items-center leading-normal">
                      <span className="text-gray-500">To (Return):</span>
                      <span className="font-bold text-gray-900 font-mono">
                        {formatDisplayDate(endDate)} • {endTime}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 mt-1 leading-normal break-words" title={returnAddr}>
                      {returnAddr}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-gray-200 flex justify-between items-center text-[11px] leading-normal">
                    <span className="text-gray-500">Handover:</span>
                    <span className="text-gray-800 font-medium">
                      {hasDelivery ? 'Doorstep Delivery & Return Pickup' : 'Self-Pickup & Return'}
                    </span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* 4. FINANCIAL BREAKDOWN TABLE */}
          <div className="border-t border-gray-200 pt-5">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.14em] block mb-2.5">
              TARIFF BREAKDOWN &amp; BILLING SUMMARY
            </span>

            <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
              {/* Table Header */}
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 grid grid-cols-12 text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                <span className="col-span-6">TARIFF DESCRIPTION</span>
                <span className="col-span-3 text-center">RATE &amp; DURATION</span>
                <span className="col-span-3 text-right">AMOUNT (INR)</span>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-gray-200 text-xs">
                {/* Vehicle Rental Row */}
                <div className="px-4 py-3 grid grid-cols-12 items-center">
                  <div className="col-span-6">
                    <span className="font-bold text-gray-900 block">{vehicleName} Rental Charges</span>
                    <span className="text-[11px] text-gray-500">Comprehensive rental package</span>
                  </div>
                  <div className="col-span-3 text-center text-gray-700 font-medium">
                    ₹{baseRatePerDay.toLocaleString('en-IN')} × {durationDays}d
                  </div>
                  <div className="col-span-3 text-right font-mono font-bold text-gray-900 text-sm">
                    ₹{baseTotal.toLocaleString('en-IN')}
                  </div>
                </div>

                {/* Doorstep Delivery Fee Row (if applicable) */}
                {hasDelivery && (
                  <div className="px-4 py-3 grid grid-cols-12 items-center">
                    <div className="col-span-6">
                      <span className="font-bold text-gray-900 block">Doorstep Delivery &amp; Pickup</span>
                      <span className="text-[11px] text-gray-500">Direct vehicle delivery to doorstep and return pickup</span>
                    </div>
                    <div className="col-span-3 text-center text-gray-700 font-medium">
                      Two-Way Flat Fee
                    </div>
                    <div className="col-span-3 text-right font-mono font-bold text-gray-900 text-sm">
                      ₹{deliveryFee.toLocaleString('en-IN')}
                    </div>
                  </div>
                )}

                {/* Refundable Security Deposit */}
                <div className="px-4 py-3 grid grid-cols-12 items-center bg-[#F9FAFB]">
                  <div className="col-span-6">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-gray-900">Refundable Security Deposit</span>
                      
                    </div>
                    <span className="text-[11px] text-gray-500">
                      Refundable upon return
                    </span>
                  </div>
                  <div className="col-span-3 text-center text-gray-600 font-medium">
                    Due at Handover
                  </div>
                  <div className="col-span-3 text-right font-mono font-bold text-gray-900 text-sm">
                    ₹{depositAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5. SUMMARY BILLING BOX */}
          <div className="bg-[#F8F9FA] border border-gray-200 rounded-xl p-5 space-y-3">
            <div className="flex justify-between items-center pb-3 border-b border-gray-200">
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                  {paymentPending ? 'TOTAL AMOUNT DUE' : 'TOTAL AMOUNT PAID (IN-APP)'}
                </span>
                <span className="text-xs text-gray-600 italic block mt-1">
                  {numberToWordsINR(grandTotal)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-gray-900 font-mono tracking-tight block">
                  ₹{grandTotal.toLocaleString('en-IN')}
                </span>
                <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider block mt-0.5">
                  {paymentPending ? 'Pay at Handover' : 'Paid Online'}
                </span>
              </div>
            </div>

            {depositAmount > 0 && (
              <div className="flex justify-between items-center text-xs pt-1">
                <div>
                  <span className="font-bold text-gray-900 block">
                    Security Deposit to be Paid at Delivery 
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Pay directly to host at vehicle handover ({numberToWordsINR(depositAmount)})
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-gray-900 text-base">
                    ₹{depositAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 6. MINIMALIST FOOTER */}
          <div className="text-center pt-2">
            <span className="text-[10px] text-gray-400 tracking-wider uppercase font-medium">
              AFTER BRAKES CAR &amp; BIKE RENTALS MARKETPLACE APP
            </span>
          </div>

        </div>
      </div>
    );
  }
);
PrintableInvoiceCard.displayName = 'PrintableInvoiceCard';
