import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown } from 'lucide-react';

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
    content: `We collect information you provide directly to us when you register, book a vehicle, or interact with our platform. This includes your name, phone number, email address, location data (only when you grant permission), and payment method details. We also collect device and usage information automatically when you use the After Brakes app.`,
  },
  {
    title: 'How We Use Your Information',
    content: `Your information is used to facilitate vehicle bookings, match you with nearby dealers, provide real-time delivery and pickup coordination, send booking confirmations and reminders, improve our services through usage analytics, and comply with legal obligations. We do not sell your personal data to third parties.`,
  },
  {
    title: 'Location Data',
    content: `After Brakes uses your device location to show nearby vehicles, calculate delivery routes, and coordinate drop-off and return logistics. Location access is optional — you can set a manual delivery address instead. We only access location data while you are actively using the app unless you explicitly allow background access.`,
  },
  {
    title: 'Data Sharing',
    content: `We share your information only with registered After Brakes dealer partners for the purpose of fulfilling your booking. Dealers receive your name and contact number to coordinate delivery. We may share anonymised, aggregated data with analytics partners. We comply with all applicable Indian data protection regulations.`,
  },
  {
    title: 'Data Retention & Deletion',
    content: `We retain your account data for as long as your account is active, or as needed to provide our services. You may request deletion of your account and associated personal data at any time by contacting us. Booking records may be retained for a minimum period required by applicable law.`,
  },
  {
    title: 'Cookies & Tracking',
    content: `We use cookies and similar technologies to keep you logged in, remember your preferences, and analyse usage patterns. Essential cookies are required for the app to function. You accepted our cookie policy when you first opened the app. You can clear cookies via your device or browser settings.`,
  },
  {
    title: 'Security',
    content: `We implement industry-standard security measures including HTTPS encryption, JWT-based authentication, and secure server infrastructure to protect your data. However, no method of transmission over the internet is 100% secure, and we cannot guarantee absolute security.`,
  },
];

const TERMS_SECTIONS: Section[] = [
  {
    title: 'Acceptance of Terms',
    content: `By accessing or using the After Brakes platform ("Service"), you agree to be bound by these Terms and Conditions. If you do not agree with any part of these terms, you must not use our Service. These terms apply to all users including customers and dealer partners.`,
  },
  {
    title: 'Eligibility',
    content: `You must be at least 18 years of age and possess a valid Indian driving licence to rent a vehicle through After Brakes. By registering, you represent and warrant that you meet these requirements. We reserve the right to verify eligibility at any time.`,
  },
  {
    title: 'Bookings & Payments',
    content: `All vehicle bookings are subject to availability and confirmation by the dealer. Prices displayed are inclusive of applicable taxes unless otherwise stated. Payment must be completed as specified at checkout. After Brakes acts as a facilitator between customers and dealers; payment terms specific to each booking will be confirmed at the time of booking.`,
  },
  {
    title: 'No Cancellation Policy',
    content: `After Brakes maintains a strict no-cancellation policy. All bookings are final once confirmed and cannot be cancelled or modified under any circumstances. No refunds will be issued for confirmed bookings. We strongly recommend customers review all booking details carefully before confirming. By completing a booking, you acknowledge and accept this no-cancellation policy.`,
  },
  {
    title: 'Vehicle Use',
    content: `The rented vehicle must only be used for lawful purposes. You are responsible for all traffic violations, tolls, and fines incurred during your rental period. The vehicle must be returned in the same condition as received. Damage caused by negligence or misuse is the responsibility of the renter.`,
  },
  {
    title: 'Dealer Partner Terms',
    content: `Dealers listing vehicles on After Brakes must provide accurate vehicle information, maintain vehicles in road-worthy condition, and honour all confirmed bookings without exception. After Brakes maintains a strict no-cancellation policy that applies to dealers as well. Cancelling a confirmed booking without valid reason will result in immediate account suspension.`,
  },
  {
    title: 'Limitation of Liability',
    content: `After Brakes is a technology platform connecting customers with vehicle dealers. We are not the owner or operator of any listed vehicles. We are not liable for any loss, injury, or damage arising from vehicle use, dealer conduct, or circumstances beyond our control. Our maximum liability to you for any claim is limited to the amount you paid for the booking in question.`,
  },
  {
    title: 'Governing Law',
    content: `These Terms are governed by and construed in accordance with the laws of India. Any disputes arising out of or relating to these Terms shall be subject to the exclusive jurisdiction of the courts in Chennai, Tamil Nadu.`,
  },
  {
    title: 'Changes to Terms',
    content: `After Brakes reserves the right to modify these Terms at any time. Changes will be communicated via the app or email. Continued use of the Service after changes constitutes your acceptance of the revised Terms.`,
  },
];

const DEALER_TERMS_EXTRA: Section[] = [
  {
    title: 'Vehicle Listing Standards',
    content: `All vehicles listed on After Brakes must have valid registration (RC), insurance, and pollution under control (PUC) certificates. Vehicles must be roadworthy, clean, and match the description and photos provided in the listing. Misleading listings will result in immediate suspension.`,
  },
  {
    title: 'Commission & Payouts',
    content: `After Brakes charges a platform commission on each successful booking. Commission rates are communicated at onboarding and may be revised with 30 days' notice. Payouts are processed within the agreed settlement cycle to your registered bank account.`,
  },
  {
    title: 'Availability Management',
    content: `Dealers are responsible for keeping their vehicle availability updated on the platform. All confirmed bookings are non-cancellable per our strict no-cancellation policy. Cancelling a booking without valid reason will result in penalties or account suspension. Vehicles under maintenance must be marked accordingly before any bookings are accepted.`,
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
        <span
          className="shrink-0 text-gray-500 transition-transform duration-200"
          style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          <ChevronDown size={16} />
        </span>
      </button>
      {isOpen && (
        <div className="px-5 pb-5 pt-1 bg-[#0D0D0D]">
          <p className="text-[13px] text-gray-400 leading-relaxed">{content}</p>
        </div>
      )}
    </div>
  );
}

export default function LegalPage({ side = 'customer' }: LegalPageProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'privacy' | 'terms'>('privacy');
  const [openSection, setOpenSection] = useState<number | null>(0);

  const termsSections = side === 'dealer'
    ? [...TERMS_SECTIONS, ...DEALER_TERMS_EXTRA]
    : TERMS_SECTIONS;

  const tabs = [
    { id: 'privacy' as const, label: 'Privacy Policy' },
    { id: 'terms' as const, label: 'Terms & Conditions' },
  ];

  const sections = activeTab === 'privacy' ? PRIVACY_SECTIONS : termsSections;

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white flex flex-col max-w-md mx-auto w-full pb-24">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-[#1E1E1E]/95 backdrop-blur-sm pt-8 pb-4 px-5 border-b border-gray-800/60">
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-[#2A2A2A] hover:bg-[#333333] border border-gray-700 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeft size={16} className="text-white" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight leading-none">Legal</h1>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {side === 'dealer' ? 'Partner policies & agreements' : 'Your rights & our policies'}
            </p>
          </div>
        </div>

        {/* Tab switcher — no icons, no glow */}
        <div className="flex gap-2 bg-[#111111] p-1 rounded-2xl border border-gray-800">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setOpenSection(0);
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                  isActive
                    ? 'bg-[#2B5CE0] text-white'
                    : 'text-gray-400 hover:text-gray-300'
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
          <div className="w-1.5 h-1.5 rounded-full bg-gray-600 shrink-0" />
          <p className="text-[11px] text-gray-500">
            Last updated: <span className="text-gray-400 font-medium">October 2026</span>
          </p>
        </div>

        {/* Intro card — plain dark, no blue gradient */}
        <div className="bg-[#111111] border border-gray-800 rounded-2xl px-5 py-4">
          {activeTab === 'privacy' ? (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">Your Privacy Matters</span>
              <p className="text-[12px] text-gray-400 leading-relaxed">
                After Brakes is committed to protecting your personal information. This policy explains what data we collect, how we use it, and your rights as a user of our platform.
              </p>
            </>
          ) : (
            <>
              <span className="text-[13px] font-bold text-white block mb-2">
                {side === 'dealer' ? 'Partner Agreement Summary' : 'Terms of Service'}
              </span>
              <p className="text-[12px] text-gray-400 leading-relaxed">
                {side === 'dealer'
                  ? 'These terms govern your partnership with After Brakes as a vehicle listing dealer. Please read them carefully before listing vehicles on our platform.'
                  : 'By using After Brakes, you agree to these terms. Please read them carefully to understand your rights and responsibilities as a user.'}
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
