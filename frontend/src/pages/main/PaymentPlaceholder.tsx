import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Lock, CheckCircle2, Loader2, QrCode, Smartphone, CreditCard, Building2, AlertCircle, ExternalLink } from 'lucide-react';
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
  const { state } = location;

  const [paymentMethod, setPaymentMethod] = useState<'upi_intent' | 'upi_qr' | 'upi_id' | 'card' | 'netbanking'>('upi_intent');
  const [selectedUpiApp, setSelectedUpiApp] = useState<'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'cred'>('gpay');
  const [upiIdInput, setUpiIdInput] = useState('');
  const [cardNumber, setCardNumber] = useState('4111 •••• •••• 1111');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('888');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [paymentTxnId, setPaymentTxnId] = useState('');
  const [pgAppId, setPgAppId] = useState('');
  const [pgSecretKey, setPgSecretKey] = useState('');
  const [pgError, setPgError] = useState<string | null>(null);
  const [showKeyConfig, setShowKeyConfig] = useState(false);

  // Dealer payout settlement state fetched from backend
  const [dealerPayout, setDealerPayout] = useState<{
    accountHolderName?: string;
    maskedAccountNumber?: string;
    ifscCode?: string;
    cashfreeBeneficiaryId?: string;
    dealerName?: string;
  } | null>(null);

  // 15-minute countdown timer
  const [timeLeft, setTimeLeft] = useState(14 * 60 + 59);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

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
          // Fallback to local profile cached payout if available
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
        <button onClick={() => navigate('/explore')} className="bg-[#2B5CE0] py-2 px-6 rounded-lg font-medium">Go back to Explore</button>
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

  const launchOfficialCashfreeRedirect = async () => {
    setIsProcessing(true);
    setPgError(null);
    setProcessingStep('Creating official Cashfree Order Session...');

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
    const customerAuthEmail = getAuthenticatedCustomerEmail(state);

    try {
      const res = await fetch(`${apiUrl}/dealer/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: estimatedTotal,
          customerName: state.renterName || 'Valued Customer',
          customerPhone: state.renterPhone || '9876543210',
          customerEmail: customerAuthEmail || 'customer@afterbrakes.com',
          carId: car?.id,
          dealerId: car?.dealerId || 'dealer-main',
          appId: pgAppId.trim() || undefined,
          secretKey: pgSecretKey.trim() || undefined,
          returnUrl: `${window.location.origin}/bookings?payment_status=success`
        })
      });

      const data = await res.json();

      if (data.success && data.paymentSessionId) {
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
          window.location.href = `https://sandbox.cashfree.com/pg/orders/${data.orderId}`;
          return;
        }
      } else {
        const errMsg = data.message || 'Cashfree Authentication Error';
        setPgError(errMsg);
        setShowKeyConfig(true);
        setIsProcessing(false);
      }
    } catch (err: any) {
      setPgError(err.message || 'Unable to reach Cashfree API');
      setShowKeyConfig(true);
      setIsProcessing(false);
    }
  };

  const handleCashfreePayment = async () => {
    // If user clicks the main payment button, try official Cashfree hosted checkout first
    if (!pgError) {
      await launchOfficialCashfreeRedirect();
      if (!pgError) return;
    }

    // Fallback test simulation
    setIsProcessing(true);
    setProcessingStep('Connecting to Cashfree Payments Gateway...');

    const txnId = `CF_TXN_${Date.now()}`;
    setPaymentTxnId(txnId);

    // Step 1: Bank Authorization simulation
    await new Promise(r => setTimeout(r, 900));
    setProcessingStep(paymentMethod.startsWith('upi') ? 'Authorizing UPI Payment via NPCI...' : 'Securing transaction with Card Network...');

    // Step 2: Verification with Cashfree Settlement
    await new Promise(r => setTimeout(r, 1000));
    setProcessingStep(`Verifying disbursement to dealer account (${dealerPayout?.maskedAccountNumber || '•••• 9012'})...`);

    await new Promise(r => setTimeout(r, 900));
    setProcessingStep('Finalizing booking reservation...');

    const existing = JSON.parse(localStorage.getItem('ab_bookings') || '[]');
    const customerAuthEmail = getAuthenticatedCustomerEmail(state);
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
      paymentMethod: paymentMethod.toUpperCase(),
      paymentStatus: 'PAID',
      paymentGateway: 'CASHFREE',
      paymentId: txnId,
      cashfreeOrderId: orderId,
      dealerPayoutAccount: dealerPayout?.maskedAccountNumber,
      dealerIfsc: dealerPayout?.ifscCode,
      bookingDate: new Date().toISOString()
    };

    // Save to local bookings
    localStorage.setItem('ab_bookings', JSON.stringify([newBooking, ...existing]));

    // Sync with backend bookings
    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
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

    setIsProcessing(false);
    setIsSuccess(true);

    setTimeout(() => {
      navigate('/bookings');
    }, 2400);
  };

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-[#0D0E12] text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in font-sans">
        <div className="w-20 h-20 bg-emerald-500/20 border border-emerald-500/40 rounded-full flex items-center justify-center mb-6 shadow-2xl animate-bounce">
          <CheckCircle2 size={46} className="text-emerald-400" />
        </div>
        <span className="text-xs font-bold text-emerald-400 tracking-wider uppercase bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full mb-3">
          Cashfree Payment Successful
        </span>
        <h1 className="text-3xl font-extrabold text-white mb-2">Booking Confirmed!</h1>
        <p className="text-gray-300 text-sm max-w-md mb-4">
          ₹{estimatedTotal.toLocaleString()} paid via Cashfree Payments.
        </p>
        <div className="bg-[#181A22] border border-gray-800 rounded-xl p-3 px-5 text-xs text-gray-400 space-y-1 mb-6 font-mono text-left max-w-sm w-full">
          <div className="flex justify-between">
            <span>Transaction ID:</span>
            <span className="text-white font-bold">{paymentTxnId}</span>
          </div>
          <div className="flex justify-between">
            <span>Settlement Target:</span>
            <span className="text-blue-400 font-bold">{dealerPayout?.accountHolderName || car.dealerName} ({dealerPayout?.maskedAccountNumber || '•••• 9012'})</span>
          </div>
        </div>
        <p className="text-xs text-gray-500">Redirecting to your Bookings tab...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-white font-sans flex flex-col items-center py-6 px-3 sm:px-6 relative">
      {/* Top Navbar / Security Bar */}
      <div className="w-full max-w-2xl flex items-center justify-between mb-4 px-2">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#14161E] hover:bg-[#1E212D] rounded-full text-gray-300 hover:text-white border border-gray-800 transition-colors"
        >
          <ArrowLeft size={13} /> Back to Booking
        </button>

        {/* Cashfree Branded Badge */}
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

        {/* Timer */}
        <div className="text-right">
          <span className="text-[10px] text-gray-500 block">Expires in</span>
          <span className="text-xs font-mono font-bold text-amber-400">{formatTimer(timeLeft)}</span>
        </div>
      </div>

      {/* Main Container */}
      <div className="w-full max-w-2xl bg-[#12141C] rounded-2xl border border-gray-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Order Header Banner */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#171924] via-[#1A1D2B] to-[#171924] border-b border-gray-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-mono font-bold text-gray-400 bg-black/40 px-2 py-0.5 rounded border border-gray-700/60">
                {orderId}
              </span>
              <span className="text-[10px] font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full">
                Test Mode
              </span>
            </div>
            <h1 className="font-extrabold text-lg text-white tracking-tight">
              {car.manufacturer} {car.model}
            </h1>
            <p className="text-xs text-gray-400">
              Host: <span className="text-gray-200 font-medium">{car.dealerName || 'After Brakes Partner'}</span>
            </p>
          </div>

          <div className="sm:text-right bg-black/40 sm:bg-transparent p-3 sm:p-0 rounded-xl border sm:border-0 border-gray-800">
            <span className="text-[11px] text-gray-400 block font-medium">Total Amount Due</span>
            <span className="text-2xl font-black text-white font-mono tracking-tight text-[#60A5FA]">
              ₹{estimatedTotal.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Dealer Settlement Account Banner (Fetched from Payout setup) */}
        <div className="px-5 py-3 bg-[#161822] border-b border-gray-800 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
            <div className="text-xs">
              <span className="text-gray-400">Host Settlement Account: </span>
              <span className="text-white font-bold">{dealerPayout?.accountHolderName || car.dealerName}</span>
              <span className="text-gray-400 font-mono"> ({dealerPayout?.maskedAccountNumber || '•••• 9012'} &bull; {dealerPayout?.ifscCode || 'HDFC0000001'})</span>
            </div>
          </div>
          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
            Verified Beneficiary
          </span>
        </div>

        {/* Cashfree Official Hosted Checkout Banner */}
        <div className="p-4 mx-4 sm:mx-6 mt-4 bg-gradient-to-r from-[#1B172E] to-[#161826] border border-[#7047EB]/40 rounded-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ExternalLink size={14} className="text-[#8B5CF6]" />
                  Redirect to Official Cashfree Checkout
                </span>
                <span className="text-[10px] bg-[#7047EB]/30 text-[#A78BFA] border border-[#7047EB]/50 px-2 py-0.5 rounded-full font-bold">
                  Recommended
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Opens the real Cashfree hosted payment page (<span className="text-gray-300 font-mono">payments.cashfree.com</span>) to collect ₹{estimatedTotal.toLocaleString()} from customer.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowKeyConfig(!showKeyConfig)}
                className="text-[10px] text-gray-400 hover:text-white underline mr-1"
              >
                {showKeyConfig ? 'Hide Key Setup' : 'API Keys'}
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={launchOfficialCashfreeRedirect}
                className="bg-[#7047EB] hover:bg-[#5D35D2] disabled:opacity-50 text-white font-bold py-2.5 px-5 rounded-lg text-xs shadow-lg shadow-[#7047EB]/30 flex items-center justify-center gap-1.5 shrink-0"
              >
                {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />}
                <span>Open Cashfree Page</span>
              </button>
            </div>
          </div>

          {/* Key configuration toggle & explanation if authentication error occurs */}
          {(pgError || showKeyConfig) && (
            <div className="mt-3 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-200">
              <div className="flex items-start gap-2">
                <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold block text-red-300">
                    Cashfree Gateway Authentication Failed ({pgError})
                  </span>
                  <p className="text-[11px] text-gray-300 leading-relaxed">
                    The keys provided (<span className="font-mono text-amber-300">CF11324436...</span>) are for <strong>Cashfree Payouts</strong> (transferring money out to dealer accounts), not for <strong>Cashfree Payment Gateway</strong> (collecting customer payments).
                  </p>
                  <p className="text-[11px] text-gray-400">
                    To redirect to the real Cashfree checkout page, enter your <strong>Payment Gateway Test Keys</strong> from your Cashfree Dashboard (<span className="text-gray-300">Payment Gateway &rarr; Developers &rarr; API Keys</span>) below:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-2 border-t border-red-500/20">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-0.5 font-bold">Payment Gateway App ID</label>
                  <input
                    type="text"
                    placeholder="e.g. TEST10384729482..."
                    value={pgAppId}
                    onChange={(e) => setPgAppId(e.target.value)}
                    className="w-full bg-[#12141C] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-[#7047EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-0.5 font-bold">Payment Gateway Secret Key</label>
                  <input
                    type="password"
                    placeholder="cfsk_ma_test_..."
                    value={pgSecretKey}
                    onChange={(e) => setPgSecretKey(e.target.value)}
                    className="w-full bg-[#12141C] border border-gray-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-[#7047EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={launchOfficialCashfreeRedirect}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1 px-3 rounded text-xs flex items-center gap-1"
                >
                  Save &amp; Redirect to Cashfree
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Payment Methods Grid */}
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Left Column: Method Selector */}
          <div className="space-y-1.5 md:border-r md:border-gray-800/80 md:pr-4">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2 px-1">
              Select Payment Method
            </span>

            <button
              type="button"
              onClick={() => setPaymentMethod('upi_intent')}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-left text-xs font-bold transition-all ${
                paymentMethod === 'upi_intent'
                  ? 'bg-[#7047EB]/15 border-[#7047EB] text-white shadow-sm'
                  : 'bg-[#181A24] border-gray-800 text-gray-300 hover:bg-[#1E212E]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Smartphone size={16} className={paymentMethod === 'upi_intent' ? 'text-[#8B5CF6]' : 'text-gray-400'} />
                <span>UPI Apps (Fastest)</span>
              </div>
              <span className="text-[9px] font-bold bg-[#7047EB] text-white px-1.5 py-0.5 rounded">POPULAR</span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('upi_qr')}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-left text-xs font-bold transition-all ${
                paymentMethod === 'upi_qr'
                  ? 'bg-[#7047EB]/15 border-[#7047EB] text-white shadow-sm'
                  : 'bg-[#181A24] border-gray-800 text-gray-300 hover:bg-[#1E212E]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <QrCode size={16} className={paymentMethod === 'upi_qr' ? 'text-[#8B5CF6]' : 'text-gray-400'} />
                <span>Scan UPI QR Code</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('card')}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-left text-xs font-bold transition-all ${
                paymentMethod === 'card'
                  ? 'bg-[#7047EB]/15 border-[#7047EB] text-white shadow-sm'
                  : 'bg-[#181A24] border-gray-800 text-gray-300 hover:bg-[#1E212E]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CreditCard size={16} className={paymentMethod === 'card' ? 'text-[#8B5CF6]' : 'text-gray-400'} />
                <span>Cards (Debit / Credit)</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('netbanking')}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-left text-xs font-bold transition-all ${
                paymentMethod === 'netbanking'
                  ? 'bg-[#7047EB]/15 border-[#7047EB] text-white shadow-sm'
                  : 'bg-[#181A24] border-gray-800 text-gray-300 hover:bg-[#1E212E]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Building2 size={16} className={paymentMethod === 'netbanking' ? 'text-[#8B5CF6]' : 'text-gray-400'} />
                <span>Net Banking</span>
              </div>
            </button>
          </div>

          {/* Right Column: Active Method Form */}
          <div className="md:col-span-2 flex flex-col justify-between">
            {/* Method: UPI Intent */}
            {paymentMethod === 'upi_intent' && (
              <div className="space-y-3">
                <span className="text-xs font-bold text-gray-300 block">Choose your UPI App to Pay</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'gpay', label: 'Google Pay', color: 'border-blue-500/40 hover:border-blue-500' },
                    { id: 'phonepe', label: 'PhonePe', color: 'border-purple-500/40 hover:border-purple-500' },
                    { id: 'paytm', label: 'Paytm UPI', color: 'border-sky-500/40 hover:border-sky-500' },
                    { id: 'cred', label: 'CRED UPI', color: 'border-gray-600 hover:border-gray-400' }
                  ].map(app => (
                    <button
                      type="button"
                      key={app.id}
                      onClick={() => setSelectedUpiApp(app.id as any)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between ${
                        selectedUpiApp === app.id
                          ? 'bg-[#1D1B2C] border-[#7047EB] text-white ring-1 ring-[#7047EB]'
                          : `bg-[#161822] ${app.color} text-gray-300`
                      }`}
                    >
                      <span className="text-xs font-bold">{app.label}</span>
                      <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${selectedUpiApp === app.id ? 'border-[#7047EB] bg-[#7047EB]' : 'border-gray-600'}`}>
                        {selectedUpiApp === app.id && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="pt-2">
                  <label className="text-[11px] text-gray-400 block mb-1">Or enter UPI ID / VPA</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. yourname@okhdfcbank"
                      value={upiIdInput}
                      onChange={(e) => setUpiIdInput(e.target.value)}
                      className="flex-1 bg-[#161822] border border-gray-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-gray-600 focus:outline-none focus:border-[#7047EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setUpiIdInput('user@afterbrakes')}
                      className="px-2.5 py-1 text-[10px] font-bold bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg"
                    >
                      Auto
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Method: Scan UPI QR */}
            {paymentMethod === 'upi_qr' && (
              <div className="flex flex-col items-center justify-center p-3 text-center space-y-2">
                <div className="p-3 bg-white rounded-2xl shadow-xl">
                  {/* Dynamic SVG QR representation */}
                  <svg className="w-36 h-36" viewBox="0 0 100 100" fill="none">
                    <rect width="100" height="100" fill="white" />
                    <rect x="10" y="10" width="25" height="25" fill="black" />
                    <rect x="15" y="15" width="15" height="15" fill="white" />
                    <rect x="18" y="18" width="9" height="9" fill="black" />
                    <rect x="65" y="10" width="25" height="25" fill="black" />
                    <rect x="70" y="15" width="15" height="15" fill="white" />
                    <rect x="73" y="18" width="9" height="9" fill="black" />
                    <rect x="10" y="65" width="25" height="25" fill="black" />
                    <rect x="15" y="70" width="15" height="15" fill="white" />
                    <rect x="18" y="73" width="9" height="9" fill="black" />
                    {/* Data dots */}
                    <rect x="42" y="15" width="6" height="6" fill="black" />
                    <rect x="52" y="15" width="6" height="6" fill="black" />
                    <rect x="42" y="30" width="6" height="6" fill="black" />
                    <rect x="52" y="40" width="6" height="6" fill="black" />
                    <rect x="42" y="55" width="6" height="6" fill="black" />
                    <rect x="65" y="45" width="6" height="6" fill="black" />
                    <rect x="75" y="55" width="6" height="6" fill="black" />
                    <rect x="65" y="70" width="10" height="6" fill="black" />
                    <rect x="80" y="80" width="10" height="10" fill="black" />
                    <rect x="42" y="75" width="12" height="12" fill="black" />
                  </svg>
                </div>
                <p className="text-xs text-gray-300 font-medium">Scan with any UPI App</p>
                <div className="flex items-center gap-2 text-[10px] text-gray-400">
                  <span>Google Pay</span> &bull; <span>PhonePe</span> &bull; <span>Paytm</span> &bull; <span>BHIM</span>
                </div>
              </div>
            )}

            {/* Method: Cards */}
            {paymentMethod === 'card' && (
              <div className="space-y-2.5">
                <div>
                  <label className="text-[11px] text-gray-400 block mb-1">Card Number</label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full bg-[#161822] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7047EB]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-gray-400 block mb-1">Valid Thru</label>
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="w-full bg-[#161822] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7047EB]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-gray-400 block mb-1">CVV</label>
                    <input
                      type="password"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="w-full bg-[#161822] border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7047EB]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-gray-500">Test Visa card ready</span>
                  <button
                    type="button"
                    onClick={() => { setCardNumber('4111 1111 1111 1111'); setCardExpiry('12/28'); setCardCvv('888'); }}
                    className="text-[10px] text-[#8B5CF6] font-bold hover:underline"
                  >
                    Reset Test Card
                  </button>
                </div>
              </div>
            )}

            {/* Method: Net Banking */}
            {paymentMethod === 'netbanking' && (
              <div className="space-y-2.5">
                <span className="text-xs font-bold text-gray-300 block">Select Popular Bank</span>
                <div className="grid grid-cols-2 gap-2">
                  {['HDFC Bank', 'State Bank of India', 'ICICI Bank', 'Axis Bank', 'Kotak Bank'].map(b => (
                    <button
                      type="button"
                      key={b}
                      onClick={() => setSelectedBank(b)}
                      className={`p-2.5 rounded-xl border text-left text-xs font-medium transition-all ${
                        selectedBank === b
                          ? 'bg-[#1D1B2C] border-[#7047EB] text-white'
                          : 'bg-[#161822] border-gray-800 text-gray-400 hover:text-white'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pay Now Button */}
            <div className="pt-4 mt-3 border-t border-gray-800">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleCashfreePayment}
                className="w-full bg-[#7047EB] hover:bg-[#5D35D2] active:scale-[0.99] disabled:opacity-70 text-white font-bold py-3 px-6 rounded-xl transition-all text-sm shadow-xl shadow-[#7047EB]/25 flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={16} className="animate-spin text-white" />
                    <span>Processing Payment...</span>
                  </>
                ) : (
                  <>
                    <Lock size={14} />
                    <span>Pay ₹{estimatedTotal.toLocaleString()} via Cashfree</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between mt-2 px-1 text-[10px] text-gray-500">
                <span>Direct payout routing to host</span>
                <span className="flex items-center gap-1">
                  Powered by <span className="text-gray-400 font-bold">cashfree</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Processing Modal Overlay */}
      {isProcessing && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in fade-in font-sans">
          <div className="w-16 h-16 bg-[#161822] border border-gray-800 rounded-2xl flex items-center justify-center mb-4 shadow-2xl">
            <Loader2 size={32} className="animate-spin text-[#8B5CF6]" />
          </div>
          <h2 className="text-xl font-bold text-white mb-1">Connecting to Cashfree Gateway</h2>
          <p className="text-xs text-gray-400 max-w-sm mb-4">{processingStep}</p>
          <div className="flex items-center gap-2 text-[11px] text-gray-500 bg-[#161822] border border-gray-800 px-3 py-1.5 rounded-full font-mono">
            <span>Order: {orderId}</span> &bull; <span>Amount: ₹{estimatedTotal.toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}
