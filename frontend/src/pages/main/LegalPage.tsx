import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

type Side = 'customer' | 'dealer' | 'pooling';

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
    content: `Your information is utilized to: (a) facilitate vehicle discovery, reservation, and booking confirmation for cars and bikes; (b) coordinate doorstep vehicle handover and return inspections with dealer partners; (c) communicate booking status, digital invoices, and KYC approval updates via email and platform messaging; (d) manage security deposit verifications; (e) resolve traffic violations or toll charges incurred during rentals; and (f) comply with statutory legal and law enforcement obligations.`,
  },
  {
    title: 'Data Sharing with Dealers & Partners',
    content: `When your booking is confirmed, relevant trip details (your name, verified contact number, delivery location, and booking reference) are shared exclusively with the assigned dealer host to execute vehicle delivery and pre-trip handover. Hosts are legally bound not to misuse customer data or initiate off-platform solicitation. We never sell your personal information to third-party advertisers.`,
  },
  {
    title: 'Data Retention & Account Deletion',
    content: `We retain your profile and KYC data as long as your account remains active or as needed to provide platform services. You may request account closure and deletion of your personal records by contacting support at afterbrakes@gmail.com, provided there are no active bookings, pending traffic challans, or unresolved damage claims. Invoices and transaction receipts are archived for statutory periods mandated under Indian tax laws.`,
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
    content: `By accessing or using the After Brakes marketplace platform ("Service"), you agree to be bound by these Terms and Conditions. After Brakes is an online self-drive vehicle rental marketplace connecting customers directly with verified host dealers offering multi-category rentals including Cars, Motorcycles (Bikes), and Scooters/Scooties. These terms apply to all visitors, registered renters, and dealer partners.`,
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
    title: 'After Brakes Vehicle Booking Framework & Policy',
    content: `After Brakes connects renters with local verified dealer hosts with a streamlined direct booking process:
• Exclusive Fleet Reservation: Upon booking confirmation, the host dealer immediately locks and sets aside the vehicle exclusively for your itinerary, removing it from marketplace availability.
• Renter Commitment: Because fleet partners commit resources and hold vehicles exclusively for your dates and time slots, confirmed bookings are final, reserved with strict customer commitment, and not subject to cancellation, dropouts, or early return credits.
• Direct Payment at Handover: Rental charges and security deposit are settled directly with the host at vehicle handover / pickup.
• In-Person Inspection Protocol: At pickup or doorstep delivery, renters must present their original physical Driving Licence and Government ID (Aadhaar). Both parties conduct a mutual inspection recording odometer, fuel/battery level, and exterior condition before vehicle keys are handed over.`,
  },
  {
    title: 'Refundable Security Deposit & Payment Terms',
    content: `A refundable security deposit is maintained for every vehicle rental, displayed separately on its own field below the rental total and never bundled into the rental amount. 
• The security deposit is held in fiduciary trust during your rental period.
• The deposit is 100% refunded in full upon safe return of the vehicle, subject to a mutual post-trip inspection verifying absence of new damages, matching fuel/battery charge levels with handover records, and settlement of any traffic e-challans or late return charges.`,
  },
  {
    title: 'Host Non-Fulfillment & Replacement Guarantee',
    content: `In the rare event that a host dealer is unable to fulfill a confirmed reservation due to an unforeseen pre-trip mechanical breakdown or verified fleet unavailability, After Brakes will either coordinate an equivalent or upgraded vehicle at zero additional cost or release the booking reservation immediately so you can select another vehicle.`,
  },
  {
    title: 'Doorstep Delivery, Pickup & Pre-Trip Joint Inspection',
    content: `When doorstep delivery is selected, the host delivers the vehicle to your specified address at the scheduled time. Renter and host must conduct a mutual pre-trip inspection recording: (a) odometer reading; (b) fuel level or EV battery percentage; and (c) any existing exterior scratches, dents, or mechanical defects via walkaround photos or video. The vehicle must be returned in the same condition.`,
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
    title: 'Customer Support & Legal Inquiries',
    content: `For booking coordination, roadside assistance guidance, or general inquiries, contact After Brakes official support at afterbrakes@gmail.com. Registered Office: 512, A block SIS SAFAA, Guduvanchery, 603202, Tamil Nadu, India.`,
  },
  {
    title: 'Governing Law & Dispute Resolution',
    content: `These Terms are governed by and construed in accordance with the substantive laws of India. Any legal dispute, controversy, or claim arising out of or related to these Terms or vehicle rentals on After Brakes shall be subject to the exclusive jurisdiction of the competent courts in Chennai, Tamil Nadu.`,
  },
];

const DEALER_PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect from Dealers & Hosts',
    content: `We collect information necessary to onboard and verify your host profile and list and manage your fleet. This includes your business/dealership legal name, contact details, email address, physical hub/shop address, shop facade photos, and vehicle compliance documents (Registration Certificates [RC], commercial insurance, and PUC certificates).`,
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
    content: `Dealer information is utilized to: (a) publish and manage your Car, Motorcycle, and Scooter listings; (b) route confirmed reservations and delivery itineraries to your Dealer Dashboard; (c) send real-time alerts for new bookings and return inspections; and (d) arbitrate damage claims, traffic challan reconciliations, or customer disputes.`,
  },
  {
    title: 'Data Retention & Partner Security',
    content: `Your profile and fleet listings remain active as long as your dealership maintains an active host account. We employ TLS/HTTPS transport-layer encryption and restricted role-based administrative access to protect all host information. Host records are never shared with unauthorized third parties or sold to marketing entities.`,
  },
  {
    title: 'Cookies, Session & Local Storage',
    content: `We use secure authentication tokens, essential cookies, and local browser storage to keep you logged in to your Dealer Dashboard, retain fleet filtering selections, and cache preferences for fast, responsive navigation.`,
  },
  {
    title: 'Grievance Redressal & Host Inquiries',
    content: `For any inquiries regarding host onboarding, fleet verification, or privacy rights, dealers can reach our Grievance Department at afterbrakes@gmail.com (Chennai, Tamil Nadu, India).`,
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
    title: 'Strict Booking Fulfillment Enforcement for Hosts',
    content: `Once a booking is confirmed, dealer hosts are strictly bound to honor the reservation. Cancelling a confirmed booking without an emergency, verified mechanical failure will result in loss of platform visibility or account suspension. All fleet availability must be kept up-to-date in real time.`,
  },
  {
    title: '0% Platform Fee Policy & Direct Payment Model',
    content: `After Brakes charges 0% commission on dealer bookings. Host dealers receive 100% of their listed vehicle rental price settled directly by customers at vehicle handover, fostering direct, transparent partnerships without intermediate payment withholding.`,
  },
];

const POOLING_PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect from Poolers & Pool Hailers',
    content: `When you verify your pooling profile, offer a ride, or book a pool seat on After Brakes, we collect your name, university or college name, verified phone number, registered email address, UPI ID (for direct fuel-cost split settlement), and vehicle details including vehicle category (Car or Bike) and Registration Certificate (RC) plate number.`,
  },
  {
    title: 'Student ID, Driving Licence & Original Document Verification',
    content: `To keep Student Pooling restricted to genuine campus commuters, poolers upload their official College/Student ID card and active Indian Driving Licence (LMV for cars; MCWG/MCWOG for two-wheelers). Uploaded proofs must be clear, uncropped original photographs/images — photocopies (xerox), screen captures, or tampered scans are rejected. Proofs are stored strictly for identity verification and safety oversight and are never used for advertising or profiling.`,
  },
  {
    title: 'Admin Inspection & Account Termination Records',
    content: `Platform administrators may review submitted Student ID cards and Driving Licences solely to confirm authenticity and community safety. If an account is found submitting invalid, forged, or non-legitimate proofs or misusing Student Pooling, administrators may permanently terminate platform access for that specific email address.`,
  },
  {
    title: 'Route Coordinates & On-Route Pin Locations',
    content: `Poolers select and pin their exact From (pickup) and To (destination) coordinates using area search and map pinpoints. When a pool hailer books a seat, their selected on-route pickup and drop coordinates are attached to the booking and converted into direct Google Maps links for the pooler's trip navigation.`,
  },
  {
    title: 'UPI Fuel-Split Settlement, In-App Chat & Ride QR Sharing',
    content: `Your listed UPI ID is revealed only to passengers with a confirmed seat booking so they can pay their exact shared fuel-cost portion directly. In-app pooling chat is strictly limited to users who share a confirmed booking on that ride. When you share a ride via QR code or share link, publicly viewable ride details (route, date, time, seats left, host name, college, and RC plate number) are shown so fellow students can inspect and book seats.`,
  },
  {
    title: 'Data Retention & Grievance Redressal',
    content: `Your pooling profile, verification proofs, posted rides, and booking records remain active while you use the platform. You may request account deletion or contact our Grievance Officer at afterbrakes@gmail.com (Chennai, Tamil Nadu, India) under the Information Technology Act, 2000 and DPDP rules.`,
  },
];

const POOLING_TERMS_SECTIONS: Section[] = [
  {
    title: 'Peer-to-Peer Student Pooling Scope',
    content: `After Brakes Student Pooling connects verified college students offering empty seats on personal commute routes (Car Pooling: 1 to 6 seats; Bike Pooling: strictly 1 seat) with fellow students traveling along the same route. After Brakes acts strictly as a technology facilitator for non-commercial campus cost-sharing and does not operate taxis, commercial cabs, or stage-carriage transport.`,
  },
  {
    title: 'Student Verification, Original Proofs & RC Plate Accuracy',
    content: `Poolers must submit genuine, original photographs of their valid Student ID card and valid Indian Driving Licence before posting rides. Every ride listing must specify the accurate vehicle type (Car Pooling or Bike Pooling) and the exact RC plate number of the vehicle being driven. Submitting photocopies (xerox), false documents, or inaccurate vehicle plates is grounds for immediate removal and email-level account termination.`,
  },
  {
    title: 'Bike Pooling Limit & Mandatory Helmet Compliance',
    content: `Bike Pooling listings are strictly capped at 1 passenger (pillion) seat. In accordance with Section 129 of the Motor Vehicles Act, both the student rider and the pillion passenger must wear ISI/DOT-certified protective helmets throughout the journey. Tripling, overloading, or unsafe riding is strictly prohibited.`,
  },
  {
    title: 'White-Board Plate Non-Profit Fuel-Cost Splitting & Direct UPI Payment',
    content: `In strict compliance with Indian Motor Vehicles regulations for private non-transport (white-board registration plate) vehicles, poolers are strictly prohibited from earning any profit, commission, or commercial fare markup from Student Pooling. Poolers may enter ONLY the actual total Fuel Cost for the commute, which is automatically split equally across offered seats strictly for non-commercial fuel-cost sharing. Any attempt to overcharge beyond shared fuel expenses or operate white-board vehicles for profit will result in immediate ride removal and permanent account termination. Upon booking confirmation, the passenger settles their equal fuel-cost share directly to the pooler's verified UPI ID using the in-app UPI QR code or payment app redirect; After Brakes charges 0% commission and never holds payments.`,
  },
  {
    title: 'Route Pinpoints, On-Route Pickup & Ride Commitment',
    content: `Poolers must accurately pin departure and destination locations when creating a ride. Pool hailers must pin pickup and drop locations that lie reasonably along the pooler's route without forcing excessive detours. Once a seat booking is confirmed, both pooler and hailer are expected to coordinate pickup timing cleanly through confirmed-ride chat and honor the scheduled departure.`,
  },
  {
    title: 'Safe Driving, Vehicle Compliance & Community Conduct',
    content: `Vehicles used for student pooling must hold valid registration (RC), active motor insurance, and valid PUC certification. Drivers must comply with Indian traffic laws and speed limits and are strictly prohibited from driving under the influence of alcohol or intoxicating substances. Commercial taxi solicitation, profiteering, or hire-and-reward use on private white-board plate pooling listings is strictly forbidden.`,
  },
  {
    title: 'Limitation of Liability & Governing Law',
    content: `Participation in Student Pooling is voluntary and at each member's discretion between independent student peers. To the fullest extent permitted by law, After Brakes is not liable for trip delays, cancellations, traffic incidents, or personal disputes. These Terms are governed by the laws of India with jurisdiction in Chennai, Tamil Nadu (Support: afterbrakes@gmail.com, 512, A block SIS SAFAA, Guduvanchery, 603202).`,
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
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'terms') return 'terms';
    return 'privacy';
  });
  const [openSection, setOpenSection] = useState<number | null>(0);

  const privacySections =
    side === 'dealer'
      ? DEALER_PRIVACY_SECTIONS
      : side === 'pooling'
      ? POOLING_PRIVACY_SECTIONS
      : PRIVACY_SECTIONS;

  const termsSections =
    side === 'dealer'
      ? [...TERMS_SECTIONS, ...DEALER_TERMS_EXTRA]
      : side === 'pooling'
      ? POOLING_TERMS_SECTIONS
      : TERMS_SECTIONS.filter(s => s.title !== 'Fuel Policy & Electric Vehicle (EV) Charging');

  const tabs = [
    { id: 'privacy' as const, label: 'Privacy' },
    { id: 'terms' as const, label: 'Terms' },
  ];

  const sections = activeTab === 'terms' ? termsSections : privacySections;

  return (
    <div 
      className="min-h-screen bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full pb-20 font-sans"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}
    >
      {/* Header */}
      <div 
        className="sticky top-0 z-10 bg-[#1E1E1E] pb-4 px-5 border-b border-gray-800/60"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)' }}
      >
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={() => {
              if (side === 'dealer') {
                navigate('/dealer/dashboard?tab=profile');
              } else if (side === 'pooling' && window.history.length <= 1) {
                navigate('/pooling/dashboard?tab=profile');
              } else {
                navigate(-1);
              }
            }}
            className="w-9 h-9 rounded-full bg-[#2A2A2A] hover:bg-[#333333] border border-gray-700 flex items-center justify-center transition-colors shrink-0 text-white font-bold text-base"
          >
            ←
          </button>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight leading-none">Legal</h1>
          </div>
        </div>

        {/* Tab switcher — 2 tabs: Privacy and Terms */}
        <div className="grid grid-cols-2 gap-2 bg-[#111111] p-1.5 rounded-2xl border border-gray-800">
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
                    : 'hover:bg-[#1A1A1A] font-normal text-gray-400'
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
            Last updated: <span className="text-white font-medium">November 2026</span>
          </p>
        </div>

        {/* Intro card */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl px-5 py-4">
          {activeTab === 'privacy' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Privacy & Data Protection</span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? "After Brakes is committed to protecting our host and dealer partners' information. This policy explains what data we collect, our KYC verification standards, and your rights."
                  : side === 'pooling'
                  ? 'After Brakes Student Pooling protects verified campus commuters. This policy explains how student IDs, driving licences, route pins, UPI details, and ride chats are handled.'
                  : 'After Brakes is committed to protecting your personal information. This policy explains what data we collect, how we use it, our KYC verification standards for car and bike rentals, and your rights as a platform user.'}
              </p>
            </>
          )}
          {activeTab === 'terms' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">
                {side === 'dealer'
                  ? 'Host & Dealer Partner Agreement'
                  : side === 'pooling'
                  ? 'Student Pooling Terms of Service'
                  : 'Rental Terms of Service'}
              </span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? 'These terms govern your partnership with After Brakes as a verified host listing Cars, Motorcycles, and Scooters. Please review fleet safety standards, KYC verification duties, and deposit handling policies.'
                  : side === 'pooling'
                  ? 'These terms govern offering and booking shared student car and bike rides on After Brakes, including authentic ID verification, RC plate requirements, 1-seat bike cap, and direct UPI fare splitting.'
                  : 'By booking or operating vehicles on After Brakes, you agree to these terms. Review licence requirements for cars and two-wheelers, mandatory helmet rules, deposit terms, and our booking commitment policy.'}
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
