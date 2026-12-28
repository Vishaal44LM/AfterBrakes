import React from 'react';
import { getAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { AFTER_BRAKES_LOGO_DATA_URI } from '../../constants/logoBase64';
import { formatDateDDMMYYYY, formatBookingId } from '../../utils/dateUtils';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';

export interface PrintableInvoiceProps {
  booking: any;
  userType?: 'customer' | 'dealer';
}

function formatPlateNumber(plate?: string): string {
  if (!plate) return '—';
  return plate.trim().toUpperCase() || '—';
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
    const rawPlate = carObj.rcNumber || carObj.plateNumber || (booking as any).plateNumber;
    const plateNumber = formatPlateNumber(rawPlate);
    const category = detectVehicleCategory(vehicleName, carObj.vehicleType || (booking as any).vehicleType);

    const fuelType = carObj.fuelType || 'Electric';
    const transmission = carObj.transmission || 'Automatic';
    const seats = carObj.seats ? `${carObj.seats} Seater` : (category === 'Car' ? '5 Seater' : '2 Seater');
    const year = carObj.year || 2024;

    const rawDealerName = carObj.dealerName || booking.dealerName || 'After Brakes';
    const dealerName = rawDealerName.replace(/\bHub\b/gi, '').trim() || 'After Brakes';
    const rawDealerAddr = carObj.dealerAddress || booking.dealerAddress || '';
    const dealerAddress = formatCleanAddress(rawDealerAddr);

    const dealerPhone = formatDisplayPhoneNumber(booking.dealerPhone || carObj.dealerPhone || '') || '—';
    const dealerEmail = booking.dealerEmail || carObj.dealerEmail || '—';
    const customerName = booking.customerName || booking.renterName || 'Customer';
    const customerPhone = formatDisplayPhoneNumber(booking.customerPhone || booking.renterPhone || '') || '—';
    const customerEmail = getAuthenticatedCustomerEmail(booking) || booking.customerEmail || '—';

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

    const grandTotal = Number(booking.estimatedTotal || (booking.rentalPrice ? booking.rentalPrice + (hasDelivery ? Number(booking.deliveryFee ?? 350) : 0) : 56350));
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
        className="bg-white text-gray-900 px-11 py-10 min-h-[1123px] flex flex-col justify-between leading-normal selection:bg-gray-100"
      >
        <div className="space-y-0">

          {/* 1. BRAND HEADER & OFFICIAL RECEIPT */}
          <div className="flex justify-between items-start pb-6 border-b border-gray-300">
            <div className="flex items-center gap-3.5 pt-1">
              <img
                src={AFTER_BRAKES_LOGO_DATA_URI}
                alt="After Brakes Logo"
                className="w-[58px] h-[58px] object-contain shrink-0"
              />
              <div
                style={{ fontFamily: "'Tillana', cursive, sans-serif", fontWeight: 500 }}
                className="text-[28px] text-gray-900 tracking-normal leading-[1.04] flex flex-col"
              >
                <span>After</span>
                <span>Brakes</span>
              </div>
            </div>

            <div className="text-right">
              <h1 className="text-[31px] font-bold text-gray-900 tracking-tight leading-none mb-2.5">
                {paymentPending ? 'Booking summary' : 'Official receipt'}
              </h1>
              <div className="inline-grid grid-cols-[auto_auto] gap-x-5 gap-y-1 text-[13px] items-baseline">
                <span className="text-gray-500 font-normal">Booking ID</span>
                <span className="font-bold text-gray-900 tracking-tight text-right">
                  {bookingIdCode}
                </span>
                <span className="text-gray-600 font-normal">{formatDisplayDate(startDate)}</span>
                <span className="font-bold text-gray-900 uppercase tracking-wide text-right">
                  {paymentPending ? 'PENDING' : 'PAID'}
                </span>
              </div>
            </div>
          </div>

          {/* 2. PARTIES OVERVIEW (ISSUED BY / BILLED TO) */}
          <div className="grid grid-cols-2 gap-10 py-6 border-b border-gray-200">
            {/* Dealer Column */}
            <div>
              <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em] block mb-3">
                ISSUED BY (HOST / DEALER)
              </span>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <h4 className="text-[16px] font-bold text-gray-900 leading-tight">{dealerName}</h4>
                <span className="text-[12px] font-medium text-gray-800 shrink-0">
                  KYC Verified
                </span>
              </div>
              <p className="text-[12.5px] text-gray-600 leading-snug">
                {dealerEmail}
              </p>
              <p className="text-[12.5px] text-gray-600 leading-snug mt-0.5">
                {dealerPhone}
              </p>
              {dealerAddress && (
                <p className="text-[12px] text-gray-500 mt-3 leading-relaxed">
                  {dealerAddress}
                </p>
              )}
            </div>

            {/* Customer Column */}
            <div>
              <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em] block mb-3">
                BILLED TO (RENTER / CUSTOMER)
              </span>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <h4 className="text-[16px] font-bold text-gray-900 leading-tight">{customerName}</h4>
                <span className="text-[12px] font-medium text-gray-800 shrink-0">
                  KYC Verified
                </span>
              </div>
              <p className="text-[12.5px] text-gray-600 leading-snug">
                {customerEmail}
              </p>
              <p className="text-[12.5px] text-gray-600 leading-snug mt-0.5">
                {customerPhone}
              </p>
            </div>
          </div>

          {/* 3. VEHICLE DETAILS & TRIP SCHEDULE */}
          <div className="grid grid-cols-2 gap-10 py-6 border-b border-gray-200 items-start">
            {/* Vehicle Specifications */}
            <div>
              <div className="flex items-center justify-between mb-3.5">
                <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em]">
                  VEHICLE DETAILS
                </span>
                <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em]">
                  {category}
                </span>
              </div>

              <div className="divide-y divide-gray-200">
                <div className="py-2.5 flex justify-between items-center text-[13px] gap-3">
                  <span className="text-gray-500">Model</span>
                  <span className="font-bold text-gray-900 text-right">{vehicleName}</span>
                </div>
                <div className="py-2.5 flex justify-between items-center text-[13px] gap-3">
                  <span className="text-gray-500">Registration</span>
                  <span className="font-bold text-gray-900 text-right tabular-nums">{plateNumber}</span>
                </div>
                <div className="py-2.5 flex justify-between items-center text-[13px] gap-3">
                  <span className="text-gray-500">Drivetrain</span>
                  <span className="font-bold text-gray-900 text-right">{transmission} &bull; {fuelType}</span>
                </div>
                <div className="py-2.5 flex justify-between items-center text-[13px] gap-3">
                  <span className="text-gray-500">Capacity &amp; Year</span>
                  <span className="font-bold text-gray-900 text-right">{seats} &bull; {year}</span>
                </div>
              </div>
            </div>

            {/* Trip Schedule */}
            <div>
              <div className="flex items-center justify-between mb-3.5">
                <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em]">
                  TRIP SCHEDULE
                </span>
                <span className="text-[12.5px] font-medium text-gray-700">
                  Duration: <strong className="font-bold text-gray-900">{durationDays} {durationDays === 1 ? 'Day' : 'Days'}</strong>
                </span>
              </div>

              <div className="divide-y divide-gray-200">
                <div className="py-2.5">
                  <div className="flex justify-between items-center text-[13px] gap-3">
                    <span className="text-gray-500">From (Pickup)</span>
                    <span className="font-bold text-gray-900 text-right">
                      {formatDisplayDate(startDate)} &bull; {startTime}
                    </span>
                  </div>
                  <p className="text-[12px] text-gray-600 mt-1 leading-snug break-words" title={dropoffAddr}>
                    {dropoffAddr}
                  </p>
                </div>

                <div className="py-2.5">
                  <div className="flex justify-between items-center text-[13px] gap-3">
                    <span className="text-gray-500">To (Return)</span>
                    <span className="font-bold text-gray-900 text-right">
                      {formatDisplayDate(endDate)} &bull; {endTime}
                    </span>
                  </div>
                  <p className="text-[12px] text-gray-600 mt-1 leading-snug break-words" title={returnAddr}>
                    {returnAddr}
                  </p>
                </div>

                <div className="py-2.5 flex justify-between items-center text-[13px] gap-3">
                  <span className="text-gray-500">Handover</span>
                  <span className="font-bold text-gray-900 text-right">
                    {hasDelivery ? 'Doorstep Delivery & Return Pickup' : 'Self-Pickup & Return'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4. FINANCIAL BREAKDOWN TABLE */}
          <div className="pt-6">
            <span className="text-[11px] font-bold text-gray-900 uppercase tracking-[0.06em] block mb-3">
              TARIFF BREAKDOWN &amp; BILLING SUMMARY
            </span>

            <div className="bg-white">
              {/* Table Header */}
              <div className="px-4 py-3 bg-[#F3F4F6] grid grid-cols-12 text-[12.5px] font-bold text-gray-900">
                <span className="col-span-7">Tariff description</span>
                <span className="col-span-3 text-center">Rate &amp; duration</span>
                <span className="col-span-2 text-right">Amount (INR)</span>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-gray-200 text-[13px]">
                {/* Vehicle Rental Row */}
                <div className="px-4 py-4 grid grid-cols-12 items-center">
                  <div className="col-span-7 pr-2">
                    <span className="font-bold text-gray-900 block">{vehicleName} Rental Charges</span>
                    <span className="text-[11px] text-gray-500 block mt-0.5">Comprehensive rental package</span>
                  </div>
                  <div className="col-span-3 text-center text-gray-700 font-normal">
                    ₹{baseRatePerDay.toLocaleString('en-IN')} &times; {durationDays}d
                  </div>
                  <div className="col-span-2 text-right font-bold text-gray-900 text-[14px]">
                    ₹{baseTotal.toLocaleString('en-IN')}
                  </div>
                </div>

                {/* Doorstep Delivery Fee Row (if applicable) */}
                {hasDelivery && (
                  <div className="px-4 py-4 grid grid-cols-12 items-center">
                    <div className="col-span-7 pr-2">
                      <span className="font-bold text-gray-900 block">Doorstep Delivery &amp; Pickup</span>
                      <span className="text-[11px] text-gray-500 block mt-0.5">Direct vehicle delivery to doorstep and return pickup</span>
                    </div>
                    <div className="col-span-3 text-center text-gray-700 font-normal">
                      Two-Way Flat Fee
                    </div>
                    <div className="col-span-2 text-right font-bold text-gray-900 text-[14px]">
                      ₹{deliveryFee.toLocaleString('en-IN')}
                    </div>
                  </div>
                )}

                {/* Refundable Security Deposit */}
                <div className="px-4 py-4 grid grid-cols-12 items-center">
                  <div className="col-span-7 pr-2">
                    <span className="font-bold text-gray-900 block">Refundable Security Deposit</span>
                    <span className="text-[11px] text-gray-500 block mt-0.5 whitespace-nowrap">
                      Must be paid directly to host at delivery &bull; Refundable upon return
                    </span>
                  </div>
                  <div className="col-span-3 text-center text-gray-700 font-normal">
                    Due at Handover
                  </div>
                  <div className="col-span-2 text-right font-bold text-gray-900 text-[14px]">
                    ₹{depositAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5. SUMMARY BILLING BOX */}
          <div className="bg-[#F3F4F6] px-6 py-5 mt-5 flex justify-between items-center">
            <div>
              <span className="text-[12px] font-bold text-gray-900 uppercase tracking-wide block">
                {paymentPending ? 'TOTAL AMOUNT DUE' : 'TOTAL AMOUNT PAID (IN-APP)'}
              </span>
              <span className="text-[12.5px] text-gray-700 block mt-1.5">
                {numberToWordsINR(grandTotal)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[30px] font-bold text-gray-900 tracking-tight leading-none block">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
              <span className="text-[11.5px] font-bold text-gray-900 uppercase tracking-wide block mt-1.5">
                {paymentPending ? 'PAY BY UPI OR AT HANDOVER' : 'PAID ONLINE'}
              </span>
            </div>
          </div>

        </div>

        {/* 6. MINIMALIST FOOTER */}
        <div className="border-t border-gray-300 pt-4 text-center">
          <span className="text-[10.5px] text-gray-500 tracking-wider uppercase font-normal">
            AFTER BRAKES CAR &amp; BIKE RENTALS AND STUDENT POOLING MARKETPLACE APP
          </span>
        </div>
      </div>
    );
  }
);
PrintableInvoiceCard.displayName = 'PrintableInvoiceCard';
