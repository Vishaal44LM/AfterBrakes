import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Lock, Loader2, ExternalLink, AlertCircle } from 'lucide-react';
import { getClosestLocalityName } from '../../services/deliveryService';
import { getAuthenticatedCustomerEmail } from '../../utils/authEmail';
import { formatDisplayPhoneNumber } from '../../utils/countryPhoneUtils';

const isCoordinateString = (str?: string) => {
  if (!str) return false;
  return /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(str.trim());
};

export default function PaymentPlaceholder() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state;

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('Connecting to Cashfree Gateway...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionCreated, setSessionCreated] = useState(false);
  const hasTriggeredRef = useRef(false);

  // Dealer payout settlement state fetched from backend
  const [dealerPayout, setDealerPayout] = useState<{
    accountHolderName?: string;
    maskedAccountNumber?: string;
    ifscCode?: string;
    cashfreeBeneficiaryId?: string;
    dealerName?: string;
  } | null>(null);

  // Fetch dealer's registered payout details
  useEffect(() => {
    if (!state?.car) return;
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    const dealerId = state.car.dealerId || 'dealer-main';

    fetch(`${apiUrl}/dealer/onboarding/payout?dealerId=${encodeURIComponent(dealerId)}`)
      .then(r => r.json())
      .then(data => {
        if (data.success && data.payoutDetails) {
          setDealerPayout({
            ...data.payoutDetails,
            dealerName: data.dealerName || state.car.dealerName || 'After Brakes Partner'
          });
        } else {
          try {
            const cached = JSON.parse(localStorage.getItem('ab_dealer_payout') || '{}');
            const acc = cached.accountNumber || '123456789012';
            setDealerPayout({
              accountHolderName: cached.accountHolderName || state.car.dealerName || 'Authorized Host',
              maskedAccountNumber: `•••• ${acc.slice(-4)}`,
              ifscCode: cached.ifscCode || 'HDFC0000001',
              cashfreeBeneficiaryId: cached.cashfreeBeneficiaryId || 'test_dealer_001',
              dealerName: state.car.dealerName || 'After Brakes Partner'
            });
          } catch {}
        }
      })
      .catch(() => {
        setDealerPayout({
          accountHolderName: state.car.dealerName || 'Authorized Host',
          maskedAccountNumber: '•••• 9012',
          ifscCode: 'HDFC0000001',
          cashfreeBeneficiaryId: 'test_dealer_001',
          dealerName: state.car.dealerName || 'After Brakes Partner'
        });
      });
  }, [state?.car]);

  if (!state) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center font-sans">
        <h1 className="text-2xl font-bold mb-4">No Booking Details Found</h1>
        <button onClick={() => navigate('/explore')} className="bg-[#2B5CE0] py-2 px-6 rounded-lg font-medium">
          Go back to Explore
        </button>
      </div>
    );
  }

  const {
    car,
    startDate,
    endDate,
    startTime,
    endTime,
    durationDays,
    isHourly,
    hoursCount,
    rentalPrice: passedRentalPrice,
    hasDelivery,
    deliveryFee: passedDeliveryFee,
    deliveryLocation,
    pickupLocation,
    sameAsDelivery,
    deliveryDistanceKm,
    pickupDistanceKm
  } = state;

  const isBike = car.vehicleType === 'bike';
  const effectiveHours = hoursCount || 1;
  const depositAmount = state.depositAmount !== undefined ? Number(state.depositAmount) : (car.depositAmount ? Number(car.depositAmount) : 0);
  const rentalPrice = passedRentalPrice ?? (isHourly ? (car.hourlyRates?.[effectiveHours] || Math.round(car.pricePerDay / (isBike ? 6 : 8)) * effectiveHours) : durationDays * car.pricePerDay);
  const deliveryFee = hasDelivery ? (passedDeliveryFee ?? 350) : 0;
  const estimatedTotal = rentalPrice + deliveryFee;

  const orderId = `CF_AB_${(state.car?.id || 'CAR').slice(0, 4).toUpperCase()}_${Date.now().toString().slice(-6)}`;

  // Clean exact place name for dropoff & return
  const cleanDropoffAddress = deliveryLocation?.address && !isCoordinateString(deliveryLocation.address)
    ? deliveryLocation.address
    : (deliveryLocation ? getClosestLocalityName(deliveryLocation.lat, deliveryLocation.lng) : 'Doorstep Dropoff');

  const cleanReturnAddress = sameAsDelivery
    ? cleanDropoffAddress
    : (pickupLocation?.address && !isCoordinateString(pickupLocation.address)
      ? pickupLocation.address
      : (pickupLocation ? getClosestLocalityName(pickupLocation.lat, pickupLocation.lng) : cleanDropoffAddress));

  const launchCashfreePayment = async () => {
    setIsProcessing(true);
    setErrorMessage(null);
    setProcessingStep('Creating Cashfree Payment Session...');

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    const customerAuthEmail = getAuthenticatedCustomerEmail(state);
    const txnId = `CF_TXN_${Date.now()}`;

    // 1. Prepare booking details in local storage and backend
    const existing = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const identity = JSON.parse(localStorage.getItem('ab_dealer_identity') || '{}');
    const dlDocUrl = state.dlDocUrl || localStorage.getItem('ab_user_dl_doc') || identity.dlFrontUrl || '';
    const aadhaarDocUrl = state.aadhaarDocUrl || localStorage.getItem('ab_user_aadhaar_doc') || identity.aadhaarFrontUrl || '';

    const isVishaal = (state.renterName || '').toLowerCase().includes('vishaal') || (customerAuthEmail || '').toLowerCase().includes('vishaal');
    const defaultDlNum = isVishaal ? 'TN99 20190000999' : 'TN-07-2019-0049182';
    const defaultAadhaarNum = isVishaal ? '5272 1362 8070' : 'XXXX-XXXX-9482';

    const dlNumber = state.dlNumber || identity.dlNumber || defaultDlNum;
    const aadhaarNumber = state.aadhaarNumber || identity.aadhaarNumber || defaultAadhaarNum;

    const newBooking = {
      id: Date.now().toString(),
      ...state,
      customerEmail: customerAuthEmail,
      rentalPrice,
      depositAmount,
      depositConsent: true,
      dlDocUrl,
      aadhaarDocUrl,
      dlNumber,
      aadhaarNumber,
      hasDelivery: Boolean(hasDelivery),
      deliveryFee,
      deliveryLocation: deliveryLocation ? { ...deliveryLocation, address: cleanDropoffAddress } : null,
      pickupLocation: pickupLocation ? { ...pickupLocation, address: cleanReturnAddress } : null,
      sameAsDelivery,
      deliveryDistanceKm,
      pickupDistanceKm,
      estimatedTotal,
      status: 'confirmed',
      paymentMethod: 'CASHFREE',
      paymentStatus: 'PAID',
      paymentGateway: 'CASHFREE',
      paymentId: txnId,
      cashfreeOrderId: orderId,
      dealerPayoutAccount: dealerPayout?.maskedAccountNumber,
      dealerIfsc: dealerPayout?.ifscCode,
      bookingDate: new Date().toISOString()
    };

    localStorage.setItem('ab_bookings', JSON.stringify([newBooking, ...existing]));

    try {
      await fetch(`${apiUrl}/dealer/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: car?.id,
          dealerId: car?.dealerId || 'dealer-main',
          customerName: state.renterName || 'Verified Customer',
          customerPhone: state.renterPhone ? formatDisplayPhoneNumber(state.renterPhone) : '+91 98401 92831',
          customerEmail: customerAuthEmail,
          startDate,
          endDate,
          startTime,
          endTime,
          durationDays,
          rentalPrice,
          depositAmount,
          hasDelivery: Boolean(hasDelivery),
          deliveryFee,
          deliveryAddress: cleanDropoffAddress,
          pickupAddress: cleanReturnAddress,
          deliveryLat: deliveryLocation?.lat,
          deliveryLng: deliveryLocation?.lng,
          pickupLat: sameAsDelivery ? deliveryLocation?.lat : (pickupLocation?.lat || deliveryLocation?.lat),
          pickupLng: sameAsDelivery ? deliveryLocation?.lng : (pickupLocation?.lng || deliveryLocation?.lng),
          sameAsDelivery: Boolean(sameAsDelivery),
          estimatedTotal,
          paymentMethod: 'CASHFREE',
          paymentStatus: 'PAID',
          paymentId: txnId,
          cashfreeBeneficiaryId: dealerPayout?.cashfreeBeneficiaryId,
          dlDocUrl,
          aadhaarDocUrl,
          dlNumber,
          aadhaarNumber
        })
      });
    } catch (e) {
      console.warn('Booking sync notice:', e);
    }

    // 2. Call backend to create Cashfree Order Session
    try {
      setProcessingStep('Connecting to Cashfree Payment Gateway...');

      const res = await fetch(`${apiUrl}/dealer/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: estimatedTotal,
          customerName: state.renterName || 'Customer',
          customerPhone: state.renterPhone || '9876543210',
          customerEmail: customerAuthEmail || 'customer@afterbrakes.com',
          carId: car?.id,
          dealerId: car?.dealerId || 'dealer-main',
          returnUrl: `${window.location.origin}/bookings?order_id={order_id}&status=success`
        })
      });

      const data = await res.json();

      if (data.success && data.paymentSessionId) {
        setSessionCreated(true);
        setProcessingStep('Redirecting to official Cashfree Checkout...');

        const CashfreeSDK = (window as any).Cashfree;
        if (CashfreeSDK) {
          const cashfree = CashfreeSDK({ mode: 'sandbox' });
          cashfree.checkout({
            paymentSessionId: data.paymentSessionId,
            redirectTarget: '_self'
          });
          return;
        } else {
          // Direct fallback redirect
          window.location.href = `https://sandbox.cashfree.com/pg/orders/${data.orderId}`;
          return;
        }
      } else {
        setErrorMessage(data.message || 'Failed to initialize Cashfree payment');
        setIsProcessing(false);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error reaching Cashfree server');
      setIsProcessing(false);
    }
  };

  // Automatically initiate Cashfree Hosted Checkout redirect on component mount
  useEffect(() => {
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;
    const timer = setTimeout(() => {
      launchCashfreePayment();
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-white font-sans flex flex-col items-center justify-center py-10 px-4 relative">
      {/* Top Navigation */}
      <div className="w-full max-w-lg flex items-center justify-between mb-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#14161E] hover:bg-[#1E212D] rounded-full text-gray-300 hover:text-white border border-gray-800 transition-colors"
        >
          <ArrowLeft size={13} /> Cancel
        </button>

        {/* Cashfree Branded Secure Badge */}
        <div className="flex items-center gap-2 bg-[#14161E] border border-gray-800 px-3 py-1.5 rounded-full">
          <div className="w-4 h-4 rounded bg-[#7047EB] flex items-center justify-center text-[9px] font-black text-white">
            CF
          </div>
          <span className="text-xs font-bold tracking-tight text-gray-200">
            cashfree <span className="text-[#8B5CF6] font-normal">payments</span>
          </span>
          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 border-l border-gray-700 pl-2">
            <Lock size={10} /> 256-Bit SSL
          </span>
        </div>
      </div>

      {/* Main Redirect Container */}
      <div className="w-full max-w-lg bg-[#12141C] rounded-2xl border border-gray-800 shadow-2xl overflow-hidden p-6 sm:p-8 text-center flex flex-col items-center">
        {/* Animated Gateway Indicator */}
        <div className="relative mb-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#7047EB]/20 to-[#8B5CF6]/30 border border-[#7047EB]/40 flex items-center justify-center shadow-xl shadow-[#7047EB]/20">
            <div className="w-12 h-12 rounded-xl bg-[#7047EB] flex items-center justify-center text-white font-black text-xl tracking-tighter">
              CF
            </div>
          </div>
          {isProcessing && (
            <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-1 border-2 border-[#12141C]">
              <Loader2 size={14} className="animate-spin text-white" />
            </div>
          )}
        </div>

        <h1 className="text-2xl font-black text-white mb-1 tracking-tight">
          Redirecting to Cashfree
        </h1>
        <p className="text-xs text-gray-400 max-w-sm mb-6 leading-relaxed">
          {processingStep}
        </p>

        {/* Order Breakdown Box */}
        <div className="w-full bg-[#171924] border border-gray-800 rounded-xl p-4 mb-5 text-left font-sans space-y-2.5">
          <div className="flex justify-between items-center pb-2 border-b border-gray-800/80">
            <span className="text-xs text-gray-400">Vehicle</span>
            <span className="text-xs font-bold text-white">
              {car.manufacturer} {car.model}
            </span>
          </div>

          <div className="flex justify-between items-center pb-2 border-b border-gray-800/80">
            <span className="text-xs text-gray-400">Host Settlement</span>
            <span className="text-xs font-medium text-emerald-400 flex items-center gap-1">
              <ShieldCheck size={13} />
              {dealerPayout?.accountHolderName || car.dealerName || 'Host'} ({dealerPayout?.maskedAccountNumber || '•••• 9012'})
            </span>
          </div>

          <div className="flex justify-between items-center pt-1">
            <span className="text-sm font-bold text-gray-200">Total Payable</span>
            <span className="text-xl font-black font-mono text-[#60A5FA]">
              ₹{estimatedTotal.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Error Alert if any */}
        {errorMessage && (
          <div className="w-full p-3.5 mb-5 bg-red-500/10 border border-red-500/30 rounded-xl text-left flex items-start gap-2.5 text-xs text-red-200">
            <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-red-300 block">Connection Issue</span>
              <p className="text-gray-300 text-[11px]">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Manual Redirect / Retry Button */}
        <button
          type="button"
          disabled={isProcessing && sessionCreated}
          onClick={launchCashfreePayment}
          className="w-full bg-[#7047EB] hover:bg-[#5D35D2] active:scale-[0.99] disabled:opacity-60 text-white font-bold py-3.5 px-6 rounded-xl transition-all text-sm shadow-xl shadow-[#7047EB]/30 flex items-center justify-center gap-2"
        >
          {isProcessing ? (
            <>
              <Loader2 size={16} className="animate-spin text-white" />
              <span>Connecting to Cashfree...</span>
            </>
          ) : (
            <>
              <ExternalLink size={16} />
              <span>{errorMessage ? 'Retry Cashfree Checkout' : 'Proceed to Cashfree Payment Page'}</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-gray-500 mt-3">
          You will be redirected to Cashfree's secure payment checkout to complete payment.
        </p>
      </div>
    </div>
  );
}
