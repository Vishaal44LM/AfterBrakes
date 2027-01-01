import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

type Side = 'customer' | 'dealer' | 'pooling';

interface LegalPageProps {
  side?: Side;
}

interface Section {
  /** Lets a link such as /legal#delete-account open this section. */
  id?: string;
  title: string;
  content: string | React.ReactNode;
}

const DELETE_ACCOUNT_SECTION: Section = {
  id: 'delete-account',
  title: 'How to Delete Your After Brakes Account',
  content: `You can delete your After Brakes account yourself at any time:
1. Sign in and open Profile.
2. Tap Delete account.
3. Tap Delete to confirm.

If you can't sign in, email contact@afterbrakes.in from the address you use for After Brakes and ask us to delete your account.

What is deleted: your profile, phone number, ID documents, posted rides, ride bookings, chats, ride alerts and saved items. This happens as soon as you confirm and can't be undone.

What we may keep: records the law requires, such as invoices, and a report made about someone's safety. If you made the report, your name and email are removed from it.`,
};

const OUTSIDE_SERVICES_SECTION: Section = {
  title: 'Outside Services We Use',
  content: `Some parts of After Brakes run on other companies' services. They receive only what they need to do their job:
• Maps, addresses and routes: Google Maps, OpenStreetMap, Photon (Komoot), ArcGIS, BigDataCloud and OSRM receive map points or the place you search for.
• Sign-in: Google, if you choose to continue with Google.
• Emails: Resend or Brevo receive your email address and the message we send you.
• Phone notifications: in the Android app, or on an iPhone with After Brakes on the Home Screen, if you allow them, Google's or Apple's notification service delivers alerts about your rides, bookings and chats. It cannot read what they say. You can turn them off in your phone's settings, and we will email you instead.
• Storage and hosting: Supabase and Render store photos and app data for us.

We don't sell your data, and After Brakes has no advertising or tracking tools.`,
};

const REPORTS_PRIVACY_SECTION: Section = {
  title: 'Chat Reports & Blocking',
  content: `When you report someone, our team can see your report, the ride details, and up to the last 30 messages in that chat. We use them only to keep people safe. The person you report isn't told. When you block someone, neither of you can message the other or book the other's rides.`,
};

const RATINGS_SECTION: Section = {
  title: 'Ratings',
  content: `After a rental or a pool ride ends, the customer or passenger can rate it from 1 to 5, once. We show each shop's and host's average and how many people rated them, so others can choose with confidence. We don't tell the shop or host who gave which rating.

If you delete your account, ratings you gave stay in the average without your name. Ratings a shop or host received are removed with their account. Don't offer or ask for anything in return for a rating.`,
};

const COMMUNITY_RULES_SECTION: Section = {
  title: 'Chat & Community Rules',
  content: `Treat everyone on After Brakes with respect. You must not post or send:
• Harassment, threats, bullying or hate
• Sexual content or unwanted advances
• Scams, spam, or requests for money beyond the fare shown in the app
• Fake profiles, false documents or wrong vehicle details
• Anything illegal, or someone else's private information

You can report or block a person from your chat with them. We review reports and may remove rides, messages or accounts that break these rules. In an emergency, call 112 first.`,
};

const PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect',
    content: `We collect information you provide directly to us when you register, book a self-drive rental (Car, Motorcycle, or Scooter), use Student Pooling (Car, Bike, or Scooty), or partner with us as a host. This includes your full legal name, phone number, email address, physical delivery and pickup addresses, route coordinates, and device/session identifiers. To maintain community safety and fulfill Indian motor vehicle regulations, we also collect Government identification proofs (Driving Licence front & back and Aadhaar documents) for KYC verification.`,
  },
  {
    title: 'KYC, Original Document & OCR Verification Data',
    content: `Under applicable Indian transport laws, renting or hosting a motor vehicle requires mandatory verification of valid driver qualifications. We collect and verify original colour photographs of your Driving Licence (both front and back sides where required) to confirm category compliance (LMV for cars; MCWG/MCWOG for motorcycles and scooters). Black-and-white photocopies (xerox), blurry captures, or tampered scans are automatically rejected by client-side document checks. Aadhaar documents are processed strictly for identity confirmation and fraud prevention at handover in accordance with UIDAI guidelines, and never used for advertising or profiling.`,
  },
  {
    title: 'Location Data, Explore Radius & Doorstep Tracking',
    content: `After Brakes uses device location and selected map pins to display nearby dealer hubs, match Student Pooling rides within pickup and drop radius limits, compute accurate doorstep delivery and return pickup routes, and calculate distance-based delivery or fuel-split estimates. Location permission is requested only when searching or pinning pickup/drop points. Where host vehicles are equipped with GPS telematics, location data is used strictly for delivery coordination, permit geofencing, and emergency/theft recovery.`,
  },
  {
    title: 'How We Use Your Information',
    content: `Your information is used to: (a) facilitate discovery, booking confirmation, and cancellation updates for self-drive rentals and student pool seats; (b) coordinate doorstep handovers, mutual inspections, and on-route pool pickups; (c) generate and email digital PDF booking invoices and transactional OTP/status alerts; (d) show the rental amount and refundable deposit due on a booking; (e) reconcile traffic e-challans or FASTag tolls incurred during rentals; and (f) satisfy statutory obligations under Indian law.`,
  },
  {
    title: 'Data Sharing with Dealers, Poolers & In-App Chat',
    content: `When a rental booking is confirmed, your trip details (name, phone number, delivery/pickup location, and booking reference) are shared exclusively with the assigned dealer host for handover coordination. For Student Pooling, in-app chat is restricted solely to users sharing a confirmed seat booking on that ride, and your contact details are never sold to third-party marketers or data brokers.`,
  },
  OUTSIDE_SERVICES_SECTION,
  REPORTS_PRIVACY_SECTION,
  RATINGS_SECTION,
  DELETE_ACCOUNT_SECTION,
  {
    title: 'Data Retention & Account Deletion',
    content: `We retain your profile, KYC proofs, and booking records while your account stays active or as required to operate platform services. You may delete your account in the app, or request account closure and erasure of personal data at any time by writing to afterbrakes@gmail.com, subject to clearing active bookings, pending traffic challans, or unresolved damage claims. Statutory tax invoices and payment logs are archived for periods mandated under Indian financial and tax laws.`,
  },
  {
    title: 'Cookies, Caching & App Storage',
    content: `We use essential cookies and browser local storage to maintain secure authentication sessions, keep explore mode preferences (Rentals vs. Student Pooling), cache active bookings for fast pull-to-refresh updates, and remember your cookie consent selection. Disabling essential browser storage may limit sign-in or booking functionality.`,
  },
  {
    title: 'Data Security & DPDP Grievance Redressal',
    content: `We enforce TLS/HTTPS transport encryption, signed JWT authentication, role-isolated API controls, and restricted administrative document access. In accordance with the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023 (DPDP Act) and applicable Rules, you may exercise access, correction, or deletion rights or submit privacy grievances to our Grievance Officer at afterbrakes@gmail.com (Chennai, Tamil Nadu, India).`,
  },
];

const TERMS_SECTIONS: Section[] = [
  {
    title: 'Acceptance of Terms & Platform Scope',
    content: `By accessing or using After Brakes ("Service"), you agree to these Terms and Conditions. After Brakes is a technology marketplace connecting users directly with verified rental dealers offering Cars, Motorcycles (Bikes), and Scooters/Scooties, alongside non-commercial peer-to-peer Student Pooling. These Terms apply to all visitors, customers, poolers, and dealer partners.`,
  },
  COMMUNITY_RULES_SECTION,
  {
    title: 'Eligibility & Original Driving Licence Requirements',
    content: `Renters must be at least 18 years of age (21 years for select cars or higher-capacity motorcycles) and hold a valid, active Indian Driving Licence covering the booked class: Light Motor Vehicle (LMV) for cars; Motorcycle with Gear (MCWG) for geared motorcycles; and MCWOG or MCWG for scooters/scooties. Learner's Licences (LLR), expired licences, and photocopies are strictly invalid. Original physical licences and Aadhaar proof must be presented at vehicle handover.`,
  },
  {
    title: 'Mandatory Helmet & Two-Wheeler Safety Gear Policy',
    content: `Under Section 129 of the Motor Vehicles Act, 1988 (as amended), wearing a BIS/ISI-certified protective helmet fastened securely is mandatory for BOTH rider and pillion passenger at all times on any Motorcycle or Scooter. Dealers provide compliant helmets upon request. Pillion capacity is strictly limited to 1 passenger; tripling, stunt riding, street racing, or operating without a helmet is illegal and results in immediate booking termination and full deposit forfeiture.`,
  },
  {
    title: 'Vehicle Booking Lifecycle, Cancellations & Handover',
    content: `After Brakes provides transparent booking management with real-time status tracking (Active, In Progress, Completed, and Cancelled):
• Reservation & Fleet Hold: Confirming a rental reserves the dealer's vehicle exclusively for your selected dates and timings.
• Cancellations: If plans change prior to handover, renters may cancel eligible bookings directly from the Bookings page; cancelled bookings are recorded visibly for both customer and dealer without phantom active holds.
• Pre-Trip Joint Inspection: At pickup or doorstep delivery, renter and dealer must verify original KYC proofs (DL & Aadhaar) and record odometer reading, fuel/battery percentage, and exterior condition before key release.`,
  },
  {
    title: 'Payments, Digital Invoices & Refundable Security Deposit',
    content: `Rental charges are displayed transparently alongside any applicable refundable security deposit listed separately from rental tariff:
• Payment: Renters pay the rental amount directly to the host dealer, by UPI from Bookings or at handover. After Brakes does not collect rental payments. Digital PDF invoices can be emailed directly from Bookings.
• Deposit Custody & Refund: Security deposits are held strictly in fiduciary trust and refunded 100% upon safe vehicle return, subject only to mutual post-trip verification covering physical damage, fuel/charge deficits, late-return excess hours, or documented traffic e-challans.`,
  },
  {
    title: 'Host Non-Fulfillment & Replacement Support',
    content: `If a dealer host cannot fulfill a confirmed reservation due to unforeseen mechanical failure or verified fleet unavailability prior to pickup, After Brakes will assist in arranging an equivalent/upgraded alternative vehicle or releasing the booking immediately so you can rebook cleanly.`,
  },
  {
    title: 'Doorstep Delivery, Pickup & Mutual Inspection',
    content: `Where doorstep delivery is offered and selected, the dealer delivers and collects the vehicle at your pinned delivery/return addresses at scheduled times. Both parties must document pre-trip and return condition via walkaround photos/video; vehicles must be returned in matching roadworthy condition.`,
  },
  {
    title: 'Fuel Policy & Electric Vehicle (EV) Charging',
    content: `Internal Combustion Engine (ICE) cars, bikes, and scooties follow a "same-to-same" fuel policy matching the handover fuel gauge. Any shortfall is settled at prevailing local fuel rates. Electric Vehicles (EVs) must be returned with at least 20% state of charge (or matching handover level), with public charging borne by the renter.`,
  },
  {
    title: 'Traffic Rules, e-Challans, Speed Limits & FASTag',
    content: `Renters must obey Indian road rules, traffic signals, and posted speed limits (typically 80-100 km/h for cars and 60-70 km/h for two-wheelers unless lower limits apply). The renter bears 100% legal and financial liability for all traffic violations, red-light/speed camera fines, no-helmet challans, parking penalties, and highway FASTag toll charges incurred during the rental window.`,
  },
  {
    title: 'Late Return, Grace Period & Breakdown Protocol',
    content: `A 30-minute grace period applies after scheduled return time. Unapproved extensions or late returns incur standard hourly excess tariffs plus scheduling-impact surcharges. Tire punctures occurring during the rental are managed by the renter. In case of breakdown or accident, immediately alert the dealer and After Brakes support without abandoning the vehicle. Driving under the influence of alcohol or intoxicants is zero-tolerance and voids all insurance coverage.`,
  },
  {
    title: 'Limitation of Liability & Insurance Disclaimer',
    content: `After Brakes operates solely as a technology facilitator connecting renters with independent dealer partners and does not own listed vehicles. Rental vehicles carry the host's valid third-party / commercial motor insurance. To the fullest extent permitted by law, After Brakes is not liable for indirect losses, personal injuries, accidents, or unattended personal belongings.`,
  },
  {
    title: 'Customer Support & Registered Office',
    content: `For booking support, invoice assistance, or legal notices, contact After Brakes at afterbrakes@gmail.com. Registered Office: 512, A block SIS SAFAA, Guduvanchery, Chennai - 603202, Tamil Nadu, India.`,
  },
  {
    title: 'Governing Law & Dispute Resolution',
    content: `These Terms are governed by the laws of India. Any dispute arising out of or relating to After Brakes rentals or platform services shall fall under the exclusive jurisdiction of competent courts in Chennai, Tamil Nadu, India.`,
  },
];

const DEALER_PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect from Dealers & Hosts',
    content: `We collect business and operator details required to verify your dealership and publish your fleet listings, including legal owner/host name, business name, phone number, email address, shop physical address and facade photo, dealer shop timings, UPI/settlement details, and fleet compliance documents (Vehicle Registration Certificates [RC], commercial insurance, and PUC certificates).`,
  },
  {
    title: 'Dealer KYC & Front/Back Driving Licence Verification',
    content: `To prevent fraudulent listings and comply with Indian transport regulations, host partners submit clear, original colour photographs of their Driving Licence (both Front and Back sides) and Government Aadhaar identification alongside valid vehicle RC and commercial documentation. Photocopies (xerox) are rejected during verification. Identity documents are inspected exclusively for onboarding approval and compliance oversight and are never sold or shared for marketing.`,
  },
  {
    title: 'Shop Coordinates, Share Links & Customer Discovery',
    content: `Your verified shop GPS coordinates power customer map search, proximity sorting, doorstep delivery distance calculations, and direct Google Maps directions. When you share your Dealer Shop link or QR code, prospective renters can view your dealership profile and currently available fleet listings directly.`,
  },
  {
    title: 'How We Use Dealer Information',
    content: `Dealer information is used to: (a) verify partner identity and approve vehicle listings; (b) display real-time Car, Motorcycle, and Scooter availability; (c) route Active, In Progress, Completed, and Cancelled bookings inside your Fleet Bookings dashboard; (d) send booking notifications and digital tax invoices; and (e) assist with damage, challan, or deposit dispute resolution.`,
  },
  {
    title: 'Data Retention & Partner Security',
    content: `Your dealership profile, compliance files, and booking logs remain stored while your host account is active and as needed for statutory audit or tax compliance. All data is protected with TLS encryption, JWT session verification, and role-gated administrative controls under the IT Act, 2000 and DPDP Act, 2023.`,
  },
  {
    title: 'Cookies & Dashboard Storage',
    content: `Essential cookies and browser storage maintain your authenticated Fleet Manager session, booking status filters (All / Active / In Progress / Completed / Cancelled), and local cache preferences for responsive performance.`,
  },
  {
    title: 'Grievance Redressal & Partner Support',
    content: `Dealers may contact our Partner Verification & Grievance Team at afterbrakes@gmail.com (512, A block SIS SAFAA, Guduvanchery, Chennai - 603202, Tamil Nadu, India).`,
  },
];

const DEALER_TERMS_EXTRA: Section[] = [
  {
    title: 'Fleet Roadworthiness & Legal Compliance',
    content: `All Cars, Motorcycles, and Scooters listed by a dealer must hold valid Registration Certificates (RC), active motor insurance covering rental use, valid PUC certificates, and safe mechanical condition. Two-wheelers must maintain functional headlamps, indicators, brake lights, dual mirrors, horn, sound tires, and BIS/ISI-certified helmets available for both rider and pillion.`,
  },
  {
    title: 'Mandatory Renter Verification Before Key Handover',
    content: `Before releasing keys for pickup or doorstep delivery, dealers are strictly required to inspect the renter's original Driving Licence (valid LMV, MCWG, or MCWOG matching the vehicle) and Aadhaar identity proof, and document pre-trip condition photos/video. Handing over keys to an unlicensed or unverified driver triggers immediate account termination and full legal responsibility.`,
  },
  {
    title: 'Fleet Bookings Status Accuracy & Cancellation Visibility',
    content: `Dealers must keep fleet availability accurate and honor confirmed reservations. Fleet Bookings accurately tracks Active, In Progress, Completed, and Cancelled bookings by scheduled date and time. Cancelling confirmed bookings without a documented emergency or mechanical failure impairs marketplace ranking and may lead to suspension.`,
  },
  {
    title: 'Security Deposit Custody & Transparent Settlement',
    content: `Refundable security deposits collected by dealers are held strictly in fiduciary trust. Deductions are permitted solely for verifiable new damage, unreturned fuel/charge deficits, excess late hours, or official traffic e-challans evidenced by timestamped handover/return records. Unjustified deposit withholding results in penalties and partner de-listing.`,
  },
  {
    title: '0% Commission Model & Direct Settlement',
    content: `After Brakes charges 0% commission on dealer fleet bookings. Dealers retain 100% of their listed rental tariff, paid directly to the dealer by UPI from Bookings or at handover, without hidden platform deductions. After Brakes is not told when a UPI payment is made, so check your UPI app before asking a renter to pay.`,
  },
];

const POOLING_PRIVACY_SECTIONS: Section[] = [
  {
    title: 'Information We Collect in Student Pooling',
    content: `When you verify a pooling profile, post a ride, or book a seat, we collect your name, college or university name, phone number, registered email address, UPI ID (strictly for fuel-cost split payout on confirmed rides), and vehicle details including category (Car, Bike, or Scooty), saved mileage (km/l), and RC plate number. Your UPI ID is never displayed publicly on your Pooling Profile card.`,
  },
  {
    title: 'Original Student ID & Driving Licence (Front & Back)',
    content: `To keep Student Pooling for campus commuters, hosts must upload clear, uncropped original colour photographs of BOTH the Front and Back of their College/Student ID card and BOTH the Front and Back of their valid Indian Driving Licence (LMV for cars; MCWG/MCWOG for bikes and scooties). B&W photocopies (xerox) or tampered images are rejected. Verification documents are used exclusively for identity vetting and community safety, never for advertising.`,
  },
  {
    title: 'Admin Review & Account Termination',
    content: `Platform administrators may review uploaded Student ID and Driving Licence images solely to verify authenticity. Accounts found submitting forged, mismatched, or xerox documents, or violating white-board cost-sharing rules, are subject to immediate ride removal and permanent account ban for that email address.`,
  },
  {
    title: 'Route Pins, Search Radius Matching & City Fuel Rates',
    content: `Poolers pin exact departure (From) and destination (To) coordinates when creating a ride; the platform resolves the departure city to apply accurate Indian city retail petrol rates automatically alongside route distance and vehicle mileage. When pool hailers search Explore, rides are matched accurately within route pickup and drop radius limits, and confirmed pickup/drop pins are converted into direct map navigation links for both rider and passenger.`,
  },
  {
    title: 'Direct UPI Payment Options, Compact Chat & Ride Sharing',
    content: `Confirmed passengers see clean UPI payment app options and QR checkout linked solely to the pooler's UPI ID to settle their fuel share. In-app chat opens strictly per booked ride/participant. Search results and shared ride links show the trip details needed to choose a ride: route, date, time, available seats, host name, college, average rating, vehicle type, and number plate.`,
  },
  OUTSIDE_SERVICES_SECTION,
  REPORTS_PRIVACY_SECTION,
  RATINGS_SECTION,
  DELETE_ACCOUNT_SECTION,
  {
    title: 'Data Retention & DPDP Grievance Redressal',
    content: `Verification files, posted rides, confirmed bookings, and chat threads remain stored while active; unbooked expired rides automatically leave active search after departure time passes, while booked rides move cleanly into completed booking history. You can request account deletion or raise privacy requests under the IT Act, 2000 and DPDP Act, 2023 by emailing afterbrakes@gmail.com (Chennai, Tamil Nadu, India).`,
  },
];

const POOLING_TERMS_SECTIONS: Section[] = [
  {
    title: 'Non-Commercial Student Pooling Scope',
    content: `After Brakes Student Pooling connects college students offering empty seats on personal commutes (Car Pooling: 1 to 6 seats; Bike Pooling: strictly 1 seat; Scooty Pooling: strictly 1 seat) with fellow students traveling along the same route. After Brakes acts strictly as a peer-to-peer campus commute facilitator and does not operate taxis, commercial cabs, or stage carriages.`,
  },
  COMMUNITY_RULES_SECTION,
  {
    title: 'Student Verification, Front & Back Proofs & RC Plate',
    content: `Hosts must submit authentic, original photographs of their College/Student ID (Front & Back) and valid Indian Driving Licence (Front & Back) prior to listing rides. Every listing must declare the correct vehicle category (Car, Bike, or Scooty) and accurate vehicle RC plate number (saved securely for convenience on repeat rides). Forged proofs or wrong plates result in immediate suspension.`,
  },
  {
    title: 'Two-Wheeler Seat Cap & Mandatory Helmet Law',
    content: `Bike Pooling and Scooty Pooling rides are strictly limited to 1 passenger seat (pillion). In mandatory compliance with Section 129 of the Motor Vehicles Act, BOTH the student host rider and pillion passenger must wear certified ISI/DOT helmets throughout the ride. Tripling, overloading, or helmetless riding is strictly prohibited.`,
  },
  {
    title: 'Automated White-Board Non-Profit Fuel-Cost Sharing',
    content: `In strict compliance with Indian Motor Vehicles Act rules governing private white-board (non-transport) vehicles and MoRTH carpooling cost-sharing guidelines, poolers are strictly prohibited from charging fares for profit, markup, or commercial hire. Total one-way fuel cost is calculated automatically by the platform using exact route distance, declared vehicle mileage (km/l), and local city petrol price (within capped fair limits), and split equally across seats—hosts cannot manually inflate or edit the calculated fuel cost. After Brakes charges 0% commission; passengers pay their exact shared fuel split directly via UPI apps or QR code.`,
  },
  {
    title: 'Route Radius, Expired Rides & Booking Commitments',
    content: `Poolers must pin accurate departure and return points. Hailers must choose pickup and drop pins lying reasonably along the route. Rides whose departure date and time have passed automatically expire from Explore search and Your Rides if unbooked; booked rides transition automatically into Bookings history. Both host and hailer must coordinate pickup timings respectfully through ride chat and honor confirmed bookings.`,
  },
  {
    title: 'Vehicle Compliance & Conduct Standards',
    content: `Vehicles used in Student Pooling must hold valid RC, active motor insurance, and valid PUC certification. Drivers must follow speed limits and traffic rules with zero tolerance for drunk/intoxicated driving, harassment, or commercial taxi solicitation on white-board plates.`,
  },
  {
    title: 'Limitation of Liability & Governing Law',
    content: `Student Pooling participation is voluntary between student peers. To the fullest extent permitted by law, After Brakes is not liable for trip cancellations, delays, road incidents, or personal disputes between peers. These Terms are governed by the laws of India under the exclusive jurisdiction of courts in Chennai, Tamil Nadu (Support: afterbrakes@gmail.com, 512, A block SIS SAFAA, Guduvanchery, Chennai - 603202).`,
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
      : TERMS_SECTIONS;

  const tabs = [
    { id: 'privacy' as const, label: 'Privacy' },
    { id: 'terms' as const, label: 'Terms' },
  ];

  const allSections = activeTab === 'terms' ? termsSections : privacySections;
  // A link to one section, such as /legal#delete-account, shows that section first and open.
  const isLinked = (s: Section) => Boolean(s.id) && `#${s.id}` === window.location.hash;
  const sections = [...allSections.filter(isLinked), ...allSections.filter(s => !isLinked(s))];
  const [openSection, setOpenSection] = useState<number | null>(0);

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
              } else if (window.history.length <= 1) {
                navigate('/'); // opened straight from a link, so there is nothing to go back to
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
                className={`py-2 rounded-xl text-xs text-center transition-all duration-200 ${
                  isActive
                    ? 'bg-[#2A2A2A] border border-white font-bold text-white'
                    : 'hover:bg-[#1A1A1A] font-medium text-gray-400 hover:text-white'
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
            Last updated: <span className="text-white font-medium">December 2026</span>
          </p>
        </div>

        {/* Intro card */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl px-5 py-4">
          {activeTab === 'privacy' && (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Privacy & Data Protection</span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? "After Brakes protects host and dealer partner information under Indian data protection standards. This policy covers fleet documents, front & back Driving Licence and Aadhaar KYC checks, shop coordinates, and partner rights."
                  : side === 'pooling'
                  ? 'After Brakes Student Pooling protects campus commuters. This policy explains how front & back Student IDs and Driving Licences, automated city fuel rates, route pins, direct UPI settlement, and ride chats are handled.'
                  : 'After Brakes is committed to protecting your personal data across self-drive rentals and student pooling. This policy explains what data we collect, front & back KYC checks, location matching, and your DPDP Act rights.'}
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
                  : 'Rental & Platform Terms of Service'}
              </span>
              <p className="text-[12px] text-white leading-relaxed">
                {side === 'dealer'
                  ? 'These terms govern your dealership partnership with After Brakes for Cars, Motorcycles, and Scooters, including fleet compliance, original KYC checks at handover, booking lifecycle tracking, and 0% commission deposit ethics.'
                  : side === 'pooling'
                  ? 'These terms govern offering and booking shared Student Pooling rides across Car, Bike, and Scooty categories, including front & back ID verification, 1-seat two-wheeler caps, automated non-profit fuel sharing, and direct UPI payments.'
                  : 'By booking or operating vehicles on After Brakes, you agree to these terms covering Car, Bike, and Scooter rentals, original licence requirements, mandatory helmet rules, deposit protection, cancellations, and Student Pooling compliance.'}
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

        {/* Footer */}
        <footer className="pt-2 pb-2 text-center text-[11px] font-medium text-gray-500">
          © 2026 After Brakes
        </footer>

      </div>
    </div>
  );
}
