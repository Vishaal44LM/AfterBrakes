import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

type Side = 'customer' | 'dealer';

interface LegalPageProps {
  side?: Side;
}

interface Section {
  title: string;
  content: string | React.ReactNode;
}

const PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect',
    content: `We collect information you provide directly to us when you register, book a vehicle (Car, Motorcycle, or Scooter), or partner with us as a host. This includes your full legal name, phone number, email address, physical delivery and pickup addresses, and device identifiers. To ensure community safety and fulfill regulatory requirements for motor vehicle rentals, we also collect Government identification proofs (Driving Licence and Aadhaar documents) for KYC verification.`,
  },
  {
    title: 'KYC & Government ID Verification Data',
    content: `Under applicable Indian transport regulations, renting a motor vehicle requires mandatory verification of driver qualifications. We collect and verify your Driving Licence to ensure category compliance (LMV for cars; MCWG/MCWOG for motorcycles and scooters). Aadhaar card documents and numbers are securely processed strictly for identity confirmation and fraud prevention at vehicle handover, in full compliance with UIDAI guidelines. We do not use identity documents for marketing or profiling.`,
  },
  {
    title: 'Location Data & Doorstep Delivery Tracking',
    content: `After Brakes uses real-time device location to display nearby dealer hubs, filter vehicles by proximity, calculate accurate doorstep delivery and return pickup routes, and determine transparent distance-based delivery fees. Location sharing is requested when you search or request doorstep delivery. For host vehicles equipped with GPS telematics, location data is monitored solely for delivery coordination, state border geofencing, and theft/emergency recovery.`,
  },
  {
    title: 'How We Use Your Information',
    content: `Your information is utilized to: (a) facilitate vehicle discovery, reservation, and booking confirmation for cars and bikes; (b) coordinate doorstep vehicle handover and return inspections with dealer partners; (c) communicate booking status, digital invoices, and KYC approval updates via SMS, WhatsApp, and email; (d) manage security deposit verifications; (e) resolve traffic violations or toll charges incurred during rentals; and (f) comply with statutory legal and law enforcement obligations.`,
  },
  {
    title: 'Data Sharing with Dealers & Partners',
    content: `When your booking is confirmed, relevant trip details (your name, verified contact number, delivery location, and booking reference) are shared exclusively with the assigned dealer host to execute vehicle delivery and pre-trip handover. Hosts are legally bound not to misuse customer data or initiate off-platform solicitation. We never sell your personal information to third-party advertisers.`,
  },
  {
    title: 'Data Retention & Account Deletion',
    content: `We retain your profile and KYC data as long as your account remains active or as needed to provide platform services. You may request account closure and deletion of your personal records by contacting support, provided there are no active bookings, pending traffic challans, or unresolved damage claims. Financial invoices and tax receipts are archived for statutory periods mandated under Indian tax laws.`,
  },
  {
    title: 'Cookies & Platform Storage',
    content: `We use essential cookies and browser storage to maintain secure authentication sessions, remember your vehicle preferences (Cars/Bikes, hourly/daily filters), and retain cookie consent choices. You can manage cookies via your browser settings, though disabling essential cookies may impact app functionality.`,
  },
  {
    title: 'Data Security & Grievance Redressal',
    content: `We enforce industry-standard security safeguards including TLS/HTTPS data-in-transit encryption, JWT authentication, and restricted database access controls. For privacy inquiries or grievances under the Information Technology Act, 2000 and Digital Personal Data Protection rules, contact our Grievance Officer at afterbrakes@gmail.com (Chennai, Tamil Nadu, India).`,
  },
];

const TERMS_SECTIONS: Section[] = [
  {
    title: 'Acceptance of Terms & Platform Scope',
    content: `By accessing or using the After Brakes marketplace platform ("Service"), you agree to be bound by these Terms and Conditions. After Brakes is an online vehicle rental marketplace connecting customers with verified host dealers offering multi-category rentals including Cars, Motorcycles (Bikes), and Scooters/Scooties. These terms apply to all visitors, registered renters, and dealer partners.`,
  },
  {
    title: 'Eligibility & Driving Licence Requirements (Cars & Bikes)',
    content: `Renters must be at least 18 years of age (21 years for premium cars or high-capacity motorcycles) and hold a valid, active Indian Driving Licence appropriate for the booked category: Light Motor Vehicle (LMV) licence for cars; Motorcycle with Gear (MCWG) licence for geared motorcycles; and Motorcycle without Gear (MCWOG) or MCWG licence for scooters/scooties. Learner's Licences (LLR) and expired licences are strictly rejected. Original physical licences and Aadhaar proofs must be presented at vehicle handover.`,
  },
  {
    title: 'Mandatory Helmet & Two-Wheeler Safety Gear Policy',
    content: `In strict compliance with Section 129 of the Motor Vehicles Act, wearing an ISI or DOT-certified protective helmet is mandatory for BOTH the rider and pillion passenger at all times when operating any rented Motorcycle or Scooter. Failure to wear a helmet is a punishable offence under Indian law. Hosts provide compliant helmets upon request. Renters are strictly prohibited from operating two-wheelers without approved helmets. Pillion capacity is strictly limited to one person; tripling, overloading, stunt riding, and racing are strictly prohibited and result in immediate rental termination and deposit forfeiture.`,
  },
  {
    title: 'Bookings, Pricing & Strict No-Cancellation Policy',
    content: `All reservations are subject to host availability and confirmation. Displayed rental charges cover the vehicle package and any selected doorstep delivery and pickup fees. After Brakes enforces a strict no-cancellation and no-refund policy: all confirmed bookings are final, non-cancellable, and non-refundable under any circumstance once payment is processed. Because the host partner immediately locks their fleet and reserves the vehicle exclusively for your dates and time slot, voluntary cancellations, customer dropouts, or early returns are strictly not eligible for any refund. Renters must thoroughly review vehicle category, rental dates, time slots, and locations prior to payment.`,
  },
  {
    title: 'Refundable Security Deposit & Payment Terms',
    content: `A refundable security deposit is required for each rental and is payable either during checkout or directly to the dealer host at the time of vehicle delivery or pickup ("Pay Later"). Deposit amounts vary by vehicle category (standard for bikes/scooters; higher for cars and luxury models). The deposit is 100% refunded in full upon safe return of the vehicle, subject to a mutual post-trip inspection verifying absence of new damages, matching fuel/battery charge levels with handover records, and settlement of any traffic e-challans or late return charges.`,
  },
  {
    title: 'Host Non-Fulfillment & Replacement / Refund Guarantee',
    content: `In the rare event that a host dealer is unable to fulfill a confirmed reservation due to an unforeseen pre-trip mechanical breakdown or verified fleet unavailability, After Brakes will either arrange an equivalent or upgraded vehicle at zero additional cost or initiate a 100% full refund of the rental fee to the customer. Any approved administrative refund is credited back to the customer's original payment mode (Net Banking, UPI, Credit Card, or Debit Card) via Cashfree Payment Gateway within 5 to 7 business days, in accordance with standard Indian banking settlement cycles.`,
  },
  {
    title: 'Doorstep Delivery, Pickup & Pre-Trip Joint Inspection',
    content: `When doorstep delivery is opted, the host delivers the vehicle to your specified address at the scheduled time. Renter and host must conduct a mutual pre-trip inspection recording: (a) odometer reading; (b) fuel level or EV battery percentage; and (c) any existing exterior scratches, dents, or mechanical defects via walkaround photos or video. The vehicle must be returned in the same condition.`,
  },
  {
    title: 'Fuel Policy & Electric Vehicle (EV) Charging',
    content: `For Internal Combustion Engine (ICE) vehicles (petrol/diesel cars and bikes), a "same-to-same" fuel policy applies. The vehicle must be returned with the same fuel gauge level as documented at handover. Any fuel deficit is charged to the renter at prevailing fuel rates plus a refueling convenience fee. For Electric Vehicles (EV cars and scooties), vehicles must be returned with at least 20% battery charge (or matching handover percentage). Renters bear all public charging costs during the rental.`,
  },
  {
    title: 'Traffic Rules, e-Challans, Speed Limits & FASTag',
    content: `Renters must strictly obey Indian road rules, traffic signals, and statutory speed limits (maximum 80-100 km/h for cars; 60-70 km/h for two-wheelers, or lower as posted). The renter is 100% legally and financially liable for all traffic violations, speeding camera tickets, red-light jumps, no-helmet fines, and parking penalties incurred between delivery and return times. Highway FASTag toll charges are tracked and reconciled upon vehicle return.`,
  },
  {
    title: 'Late Return, Grace Period & Excess Hour Tariffs',
    content: `Vehicles must be returned on or before the scheduled return time. A grace period of 30 minutes is permitted. Extensions must be requested in advance through the app or host. Unauthorized late returns beyond the grace period incur standard hourly rental rates plus late return penalty surcharges to compensate for scheduling disruption.`,
  },
  {
    title: 'Vehicle Maintenance, Punctures & Breakdown Assistance',
    content: `Hosts ensure vehicles are roadworthy and serviced prior to delivery. Tire punctures occurring during the rental period are the operational responsibility of the renter. In the event of an unexpected mechanical breakdown or accident, the renter must immediately notify the host and After Brakes customer support and must not abandon the vehicle. Driving or riding under the influence of alcohol, drugs, or intoxicating substances is strictly prohibited and immediately voids all insurance coverages.`,
  },
  {
    title: 'Limitation of Liability & Insurance Disclaimer',
    content: `After Brakes operates solely as a technology platform connecting renters with independent dealer hosts and does not own the listed fleet. Vehicles are covered under the host's third-party / commercial insurance policies. To the maximum extent permitted by law, After Brakes is not liable for personal injuries, accidents, third-party liabilities, or loss of personal belongings. Renter liability is governed by applicable vehicle insurance terms and conditions.`,
  },
  {
    title: 'Customer Support, Helpline & Legal Inquiries',
    content: `For booking coordination, emergency roadside assistance, or general inquiries, contact After Brakes customer support at afterbrakes@gmail.com or call our official helpline at +91 7305260551 (Monday to Sunday, 9:00 AM – 9:00 PM IST). Registered Office: 512, A block SIS SAFAA, Guduvanchery, 603202, Tamil Nadu, India.`,
  },
  {
    title: 'Governing Law & Dispute Resolution',
    content: `These Terms are governed by and construed in accordance with the substantive laws of India. Any legal dispute, controversy, or claim arising out of or related to these Terms or vehicle rentals on After Brakes shall be subject to the exclusive jurisdiction of the competent courts in Chennai, Tamil Nadu.`,
  },
];

const DEALER_PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect from Dealers & Hosts',
    content: `We collect information necessary to onboard and verify your host profile, list and manage your fleet, and disburse vehicle rental earnings. This includes your business/dealership legal name, contact phone numbers, email address, physical hub/shop address, shop facade photos, and vehicle compliance documents (Registration Certificates [RC], commercial insurance, and PUC certificates). In addition, to process automated direct bank payouts for completed bookings, we collect financial details via our Payout Setup page (Account Holder Name, Bank Account Number, Bank Branch IFSC Code, and Permanent Account Number [PAN]).`,
  },
  {
    title: 'Payout Setup, Bank Account & PAN Information',
    content: `To ensure seamless, secure bank settlements and comply with Indian financial and tax regulations, we collect and store: (a) Bank Account Holder Name; (b) Bank Account Number; (c) Indian Financial System Code (IFSC); and (d) Permanent Account Number (PAN). This data is processed exclusively to remit your vehicle rental payouts via direct electronic bank transfers (NEFT, RTGS, or IMPS), verify account authenticity, deduct statutory Tax Deducted at Source (TDS) under Section 194-O of the Indian Income Tax Act, and issue annual Form 16A TDS certificates. We never access, request, or store net banking login passwords, UPI PINs, or debit card CVVs.`,
  },
  {
    title: 'KYC, Identity & Commercial Verification Data',
    content: `Under applicable Indian transport regulations, dealer partners must provide valid Government-issued identity proofs (PAN card and Aadhaar documentation of the registered proprietor or authorized corporate signatory) alongside commercial vehicle permits. This information is verified strictly to validate host legitimacy, prevent fraudulent vehicle listings, and safeguard platform transactions.`,
  },
  {
    title: 'Shop Location & Hub Geospatial Coordinates',
    content: `We collect and store your verified shop GPS coordinates to display your hub on the customer exploration map, calculate precise doorstep delivery and return pickup distances, compute automated delivery charges, and direct renters to your physical hub for in-person vehicle handovers.`,
  },
  {
    title: 'How We Use Dealer Information',
    content: `Dealer information is utilized to: (a) publish and manage your Car, Motorcycle, and Scooter listings; (b) route confirmed reservations and delivery itineraries to your Dealer Dashboard; (c) disburse scheduled rental payouts directly into your registered bank account; (d) calculate transparent platform commissions and statutory tax deductions; (e) send real-time SMS and email alerts for new bookings and return inspections; and (f) arbitrate damage claims, traffic challan reconciliations, or customer disputes.`,
  },
  {
    title: 'Financial Data Security & Banking Privacy',
    content: `Bank account numbers, IFSC codes, and PAN details are classified as confidential financial records. We employ TLS/HTTPS transport-layer encryption, restricted role-based administrative access, and secure database architecture to protect all payout data. Payout records are never shared with renters or unauthorized third parties, and we strictly never sell dealer information to marketing entities.`,
  },
  {
    title: 'Data Retention & Statutory Financial Archival',
    content: `Your profile, fleet listings, and Payout Setup configurations remain active as long as your dealership maintains an active host account. Financial payout histories, GST tax invoices, and TDS transaction records are archived for statutory periods mandated under Indian commercial, taxation, and accounting laws. Dealers may request account closure once all pending bookings and financial reconciliations are completed.`,
  },
  {
    title: 'Cookies, Session & Local Storage',
    content: `We use secure authentication tokens, essential cookies, and local browser storage to keep you logged in to your Dealer Dashboard, retain fleet filtering selections, and cache Payout Setup preferences for fast, responsive navigation.`,
  },
  {
    title: 'Grievance Redressal & Payout Inquiries',
    content: `For any inquiries regarding Payout Setup, updating registered bank accounts, TDS reconciliation certificates, or privacy rights, dealers can reach our Finance & Grievance Department at afterbrakes@gmail.com (Chennai, Tamil Nadu, India).`,
  },
];

const DEALER_TERMS_EXTRA: Section[] = [
  {
    title: 'Fleet Standards for Cars, Bikes & Scooters',
    content: `All vehicles listed on After Brakes must possess valid Registration Certificates (RC), active comprehensive insurance, valid Pollution Under Control (PUC) certificates, and road fitness. Two-wheelers must have fully operational headlamps, brake lights, turn indicators, dual rear-view mirrors, functional horns, and roadworthy tires with adequate tread depth. Dealers must provide clean, sanitized vehicles and supply at least one ISI-certified helmet with every bike/scooter booking upon customer request.`,
  },
  {
    title: 'Mandatory Customer Handover Verification Protocol',
    content: `Prior to releasing vehicle keys, dealers are legally required to verify the renter's original Driving Licence (confirming valid LMV for cars, MCWG for geared bikes, or MCWOG/MCWG for scooters) and match the customer's Aadhaar identification. Releasing a vehicle to an unverified individual or unlicensed driver is a severe violation that results in immediate, permanent platform expulsion and legal liability.`,
  },
  {
    title: 'Security Deposit Custody & Fair Refund Ethics',
    content: `Dealers collect and hold the refundable security deposit in fiduciary trust. Deductions are strictly limited to verifiable vehicle damage, documented traffic e-challans incurred during the rental, or fuel/battery deficits supported by timestamped pre-trip and post-trip photo/video evidence. Arbitrary or retaliatory deposit withholding is strictly prohibited and subject to dealer penalties and de-listing.`,
  },
  {
    title: 'Strict No-Cancellation Enforcement for Hosts',
    content: `Once a booking is confirmed, dealer hosts are strictly bound to honor the reservation. Cancelling a confirmed booking without an emergency, verified mechanical failure will result in financial penalty deductions, loss of platform visibility, or account suspension. All fleet availability must be kept up-to-date in real time.`,
  },
  {
    title: 'Payout Setup, Banking Details & Accurate Disbursements',
    content: `To receive rental earnings disbursements, dealer hosts are required to complete Payout Setup with accurate and verified banking credentials: Account Holder Name, Bank Account Number, and Bank Branch IFSC Code, alongside a valid Permanent Account Number (PAN) matching the legal proprietor or registered business entity. Net rental earnings (after deducting agreed platform commissions) are remitted electronically to the registered bank account on the platform's settlement cycle. Dealers are solely responsible for ensuring the accuracy of submitted banking credentials; After Brakes is not responsible for delayed, rejected, or misdirected payouts caused by incorrect account numbers or IFSC codes provided by the host. Any change to payout bank details is subject to security verification prior to subsequent disbursements. PAN submission is mandatory for statutory TDS deductions and compliance under Indian tax laws.`,
  },
  {
    title: 'Commission, Payout Settlements & Non-Circumvention',
    content: `After Brakes deducts an agreed platform commission from in-app rental totals, with net earnings settled to the dealer's verified bank account on the designated cycle. Dealers are strictly prohibited from soliciting After Brakes renters for direct, off-platform cash bookings (non-circumvention clause). Violating non-circumvention terms results in immediate account termination and forfeiture of unpaid balances.`,
  },
];

const CANCELLATION_SECTIONS: Section[] = [
  {
    title: 'Strict No-Cancellation & Non-Refundable Rental Policy',
    content: `After Brakes enforces a strict No-Cancellation and No-Refund policy on all vehicle rental reservations:
• Once a vehicle booking is confirmed and payment is successfully processed, the booking is final.
• Cancellations, customer dropouts, change of travel dates, or early vehicle returns are strictly non-refundable under any circumstance.
• Rental charges paid are non-refundable as the vehicle is immediately blocked, locked, and reserved exclusively for you, preventing other customers from renting it.`,
  },
  {
    title: 'Why After Brakes Enforces a No-Cancellation Policy',
    content: `When a reservation is made for a Car, Motorcycle, or Scooter on After Brakes, the assigned host dealer removes the vehicle from general marketplace availability and prepares it for your schedule. Late cancellations or change of mind directly result in vacant fleet time and business disruption for host partners. Customers are required to verify their itinerary, vehicle category, pickup location, and time slot prior to completing payment.`,
  },
  {
    title: '100% Refundable Security Deposit Terms',
    content: `While rental charges are non-refundable, your security deposit is 100% refundable:
• The security deposit is collected either during checkout or at vehicle handover ("Pay Later") and held in fiduciary trust.
• Upon vehicle return, a joint inspection is performed to verify absence of new damages, matching fuel/battery levels, and settlement of any traffic e-challans.
• The security deposit is refunded 100% in full within 24 to 48 hours following vehicle return inspection.`,
  },
  {
    title: 'Host Non-Fulfillment & Replacement / Refund Guarantee',
    content: `In the rare event that a verified host dealer is unable to deliver or fulfill your confirmed vehicle booking due to an unforeseen mechanical failure or verified emergency prior to trip start:
• After Brakes guarantees an immediate equivalent or upgraded category vehicle replacement at no extra charge, OR
• A 100% full refund of the rental fee paid.
• All administrative refunds are initiated immediately and credited back to the customer's original payment method via Cashfree Payment Gateway within 5 to 7 business days.`,
  },
  {
    title: 'Payment Gateway Processing & Settlement Terms',
    content: `Any platform-approved refund (such as host non-fulfillment or excess deposit reversals) is processed electronically via Cashfree Payments directly to the original payment source (UPI, Net Banking, Debit Card, or Credit Card). As per Reserve Bank of India (RBI) guidelines, bank processing times range between 5 and 7 business days.`,
  },
  {
    title: 'Helpline & Assistance',
    content: `For any questions regarding your booking, security deposit release status, or handover support:
• Official Email: afterbrakes@gmail.com
• Official Helpline / Phone: +91 7305260551 (Mon–Sun 9:00 AM – 9:00 PM IST)
• Merchant / Proprietor: THENNARASU VISHAAL (Chennai, Tamil Nadu, India)`,
  },
];

const CONTACT_SECTIONS: Section[] = [
  {
    title: 'Merchant & Legal Business Entity',
    content: `In compliance with RBI and Indian Payment Gateway regulations, the registered business and merchant details are:
• Legal Entity / Registered Proprietor: THENNARASU VISHAAL
• Brand & Trade Name: After Brakes
• Nature of Service: Self-Drive Car, Motorcycle & Scooter Rental Marketplace with Doorstep Delivery
• Registered Business Address: 512, A block SIS SAFAA, Guduvanchery, 603202, Tamil Nadu, India`,
  },
  {
    title: 'Customer Support & Helpline',
    content: `Our customer support and reservations desk is available 7 days a week:
• Official Email: afterbrakes@gmail.com
• Official Helpline / Phone: +91 7305260551 (Call & WhatsApp)
• Working Hours: Monday to Sunday: 9:00 AM – 9:00 PM IST
• Registered Office: 512, A block SIS SAFAA, Guduvanchery, 603202, Tamil Nadu, India`,
  },
  {
    title: 'Pricing & Rental Fleet Tariff Schedule',
    content: `In compliance with payment gateway disclosure requirements, our standard rental rates and security deposit tariffs are:
• Two-Wheelers (Bikes & Scooters): ₹499 to ₹899 / day (Security Deposit: ₹1,000, 100% Refundable)
• Economy & Hatchback Cars: ₹1,499 to ₹2,199 / day (Security Deposit: ₹2,000, 100% Refundable)
• Sedans & Compact SUVs: ₹2,499 to ₹3,499 / day (Security Deposit: ₹3,000, 100% Refundable)
• Luxury & Premium SUVs: ₹4,499 to ₹7,999 / day (Security Deposit: ₹5,000, 100% Refundable)
• Doorstep Delivery & Pickup: Distance-based calculation from host hub, shown transparently before checkout.`,
  },
  {
    title: 'Grievance Officer (IT Act & Consumer Protection)',
    content: `In accordance with the Information Technology Act, 2000 and consumer protection guidelines:
• Grievance Officer: THENNARASU VISHAAL
• Direct Grievance Email: afterbrakes@gmail.com
• Phone: +91 7305260551
• Resolution Timeframe: Formal acknowledgement within 24 hours, resolution within 48 business hours.`,
  },
  {
    title: 'Host & Dealer Partnerships',
    content: `For fleet listing, dealership onboarding, or payment gateway payout inquiries:
• Host Onboarding Email: afterbrakes@gmail.com
• Partner Support: +91 7305260551
• Payout Settlement: Automated direct bank transfer disbursements via Cashfree Payouts.`,
  },
];

function AccordionItem({ title, content, isOpen, onToggle }: {
  title: string;
  content: string | React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border border-gray-800 rounded-2xl overflow-hidden transition-all duration-200">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left bg-[#111111] hover:bg-[#161616] transition-colors"
      >
        <span className="text-sm font-semibold text-white">{title}</span>
        <span className="shrink-0 text-white text-xs font-mono">
          {isOpen ? '▲' : '▼'}
        </span>
      </button>
      {isOpen && (
        <div className="px-5 pb-5 pt-1 bg-[#0D0D0D]">
          <p className="text-[13px] text-white leading-relaxed whitespace-pre-line">{content}</p>
        </div>
      )}
    </div>
  );
}

export default function LegalPage({ side = 'customer' }: LegalPageProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms' | 'refund' | 'contact'>(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'terms') return 'terms';
    if (tabParam === 'refund' || tabParam === 'refunds' || tabParam === 'cancellation') return 'refund';
    if (tabParam === 'contact' || tabParam === 'contact-us' || tabParam === 'pricing') return 'contact';
    return 'privacy';
  });
  const [openSection, setOpenSection] = useState<number | null>(0);

  const privacySections = side === 'dealer'
    ? DEALER_PRIVACY_SECTIONS
    : PRIVACY_SECTIONS;

  const termsSections = side === 'dealer'
    ? [...TERMS_SECTIONS, ...DEALER_TERMS_EXTRA]
    : TERMS_SECTIONS.filter(s => s.title !== 'Fuel Policy & Electric Vehicle (EV) Charging');

  const tabs = [
    { id: 'privacy' as const, label: 'Privacy' },
    { id: 'terms' as const, label: 'Terms' },
    { id: 'refund' as const, label: 'Cancellation' },
    { id: 'contact' as const, label: 'Contact Us' },
  ];

  let sections = privacySections;
  if (activeTab === 'terms') sections = termsSections;
  else if (activeTab === 'refund') sections = CANCELLATION_SECTIONS;
  else if (activeTab === 'contact') sections = CONTACT_SECTIONS;

  return (
    <div 
      className="min-h-screen bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full pb-20 font-sans"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
    >
      {/* Header */}
      <div 
        className="sticky top-0 z-10 bg-[#1E1E1E]/95 backdrop-blur-md pb-4 px-5 border-b border-gray-800/60"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
      >
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={() => {
              if (side === 'dealer') {
                navigate('/dealer/dashboard?tab=profile');
              } else {
                navigate(-1);
              }
            }}
            className="w-9 h-9 rounded-full bg-[#2A2A2A] hover:bg-[#333333] border border-gray-700 flex items-center justify-center transition-colors shrink-0 text-white font-bold text-base"
          >
            ←
          </button>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight leading-none">Legal & Policies</h1>
          </div>
        </div>

        {/* Tab switcher — 4 tabs for full payment gateway compliance, white fonts */}
        <div className="grid grid-cols-4 gap-1.5 bg-[#111111] p-1.5 rounded-2xl border border-gray-800">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setOpenSection(0);
                  const newUrl = new URL(window.location.href);
                  newUrl.searchParams.set('tab', tab.id);
                  window.history.replaceState({}, '', newUrl.toString());
                }}
                className={`py-2 rounded-xl text-xs font-semibold text-center transition-all duration-200 text-white ${
                  isActive
                    ? 'bg-[#2A2A2A] border border-white font-bold'
                    : 'hover:bg-[#1A1A1A] font-normal'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 px-5 pt-5 space-y-3">
        {/* Last updated */}
        <div className="flex items-center gap-2 bg-[#111111] border border-gray-800 rounded-xl px-4 py-2.5">
          <div className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          <p className="text-[11px] text-white">
            Last updated: <span className="text-white font-medium">October 31, 2026</span>
          </p>
        </div>

        {/* Intro card — clean dark card with white font */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl px-5 py-4">
          {activeTab === 'privacy' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Privacy & Data Protection</span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? "After Brakes is committed to protecting our host and dealer partners' information. This policy explains what data we collect (including fleet documentation and Payout Setup banking details), how earnings are disbursed, our KYC verification standards, and your rights."
                  : 'After Brakes is committed to protecting your personal information. This policy explains what data we collect, how we use it, our KYC verification standards for car and bike rentals, and your rights as a platform user.'}
              </p>
            </>
          )}
          {activeTab === 'terms' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">
                {side === 'dealer' ? 'Host & Dealer Partner Agreement' : 'Rental Terms of Service'}
              </span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? 'These terms govern your partnership with After Brakes as a verified host listing Cars, Motorcycles, and Scooters. Please review fleet safety standards, KYC verification duties, Payout Setup terms, and deposit handling policies.'
                  : 'By booking or operating vehicles on After Brakes, you agree to these terms. Review licence requirements for cars and two-wheelers, mandatory helmet rules, deposit terms, and our strict no-cancellation policy.'}
              </p>
            </>
          )}
          {activeTab === 'refund' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Strict No-Cancellation & Deposit Refund Policy</span>
              <p className="text-[12px] text-white leading-relaxed">
                Confirmed bookings are strictly non-cancellable and non-refundable once payment is completed. Security deposits are 100% refundable upon vehicle return inspection. Review full terms, exceptions, and payment processing details.
              </p>
            </>
          )}
          {activeTab === 'contact' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Merchant Contact, Grievance & Pricing</span>
              <p className="text-[12px] text-white leading-relaxed">
                Reach our customer care team, operations desk, or Grievance Officer. Operated by THENNARASU VISHAAL under trade name After Brakes in Chennai, Tamil Nadu, India.
              </p>
            </>
          )}
        </div>

        {/* Accordion sections */}
        <div className="space-y-2.5 pb-4">
          {sections.map((section, idx) => (
            <AccordionItem
              key={idx}
              title={section.title}
              content={section.content}
              isOpen={openSection === idx}
              onToggle={() => setOpenSection(openSection === idx ? null : idx)}
            />
          ))}
        </div>

      </div>
    </div>
  );
}
