import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Users, Car, Sparkles, MapPin, IndianRupee } from 'lucide-react';
import poolCarImg from '../assets/pool-car.jpg?inline';
import poolBikeImg from '../assets/pool-bike.jpg?inline';
import poolScootyImg from '../assets/pool-scooty.jpg?inline';

export type PublicLandingMode = 'home' | 'pooling' | 'rentals';

interface PublicLandingProps {
  mode: PublicLandingMode;
}

const MODE_COPY: Record<
  PublicLandingMode,
  {
    badge: string;
    heading: string;
    subheading: string;
    primaryLabel: string;
  }
> = {
  home: {
    badge: 'Student Pool & Self-Drive Rentals • 0% Platform Fee',
    heading: 'After Brakes — Student Pool and Car & Bike Rentals',
    subheading:
      'Split daily commute fuel costs with college-verified student pooling or book KYC-verified self-drive cars, bikes, and scooties directly with zero platform commission.',
    primaryLabel: 'Continue to Search & Book',
  },
  pooling: {
    badge: 'Campus Student Pooling • Car, Bike & Scooty',
    heading: 'Student Commute Pooling on After Brakes',
    subheading:
      'Travel with verified students along the same campus route. Fuel costs are calculated transparently from trip distance, vehicle mileage, and live city fuel rates.',
    primaryLabel: 'Find or Post a Pool Ride',
  },
  rentals: {
    badge: 'Verified Dealership Fleet • Doorstep or Pickup',
    heading: 'Self-Drive Car & Bike Rentals Across India',
    subheading:
      'Compare real vehicles from verified local rental dealers with transparent pricing, instant booking confirmation, and flexible doorstep delivery or shop pickup.',
    primaryLabel: 'Browse Rental Vehicles',
  },
};

export default function PublicLanding({ mode }: PublicLandingProps) {
  const isSignedIn = Boolean(localStorage.getItem('token'));
  const ctaTarget = isSignedIn ? '/explore' : '/auth';
  const copy = MODE_COPY[mode];

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-white">
      <header className="border-b border-gray-800/80 bg-[#181818]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/android-chrome-192x192.png"
              alt="After Brakes logo"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="text-lg font-extrabold tracking-tight text-white">After Brakes</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/student-pooling"
              className={`hidden text-xs font-semibold sm:inline ${
                mode === 'pooling' ? 'text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Student Pool
            </Link>
            <Link
              to="/car-bike-rentals"
              className={`hidden text-xs font-semibold sm:inline ${
                mode === 'rentals' ? 'text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Rentals
            </Link>
            <Link
              to={ctaTarget}
              className="rounded-xl bg-[#2B5CE0] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#234DC2]"
            >
              {isSignedIn ? 'Open App' : 'Sign In / Join'}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-10 px-5 py-10">
        {/* Hero */}
        <section className="space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B5CE0]/40 bg-[#2B5CE0]/15 px-3 py-1 text-xs font-semibold text-blue-300">
            <Sparkles size={13} />
            {copy.badge}
          </span>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
            {copy.heading}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-gray-300 sm:text-base">
            {copy.subheading}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={ctaTarget}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2B5CE0] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#234DC2]"
            >
              {copy.primaryLabel}
              <ArrowRight size={16} />
            </Link>
            <Link
              to="/dealer/onboard"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-700 bg-[#2A2A2A] px-5 py-3 text-sm font-semibold text-gray-200 transition-colors hover:bg-[#333333]"
            >
              Partner Your Fleet
            </Link>
          </div>
        </section>

        {/* Primary Services: Student Pooling First, Self-Drive Rentals Second */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2" aria-label="Services">
          <article className="rounded-2xl border border-gray-800 bg-[#141414] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2B5CE0]/20 text-blue-400">
                  <Users size={20} />
                </span>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Primary</span>
                  <h2 className="text-lg font-bold text-white">Student Commute Pooling</h2>
                </div>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-gray-300">
              Match with verified campus riders within route radius for daily college commutes across cars, bikes, and
              scooties. Direct UPI seat sharing with transparent distance and mileage-based fuel splitting.
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl border border-gray-800 bg-black p-2 text-center">
                <img src={poolCarImg} alt="Car pooling" width={120} height={80} className="mx-auto h-12 w-full object-contain" />
                <span className="mt-1 block text-[11px] font-semibold text-gray-300">Car Pool</span>
              </div>
              <div className="rounded-xl border border-gray-800 bg-black p-2 text-center">
                <img src={poolBikeImg} alt="Bike pooling" width={120} height={80} className="mx-auto h-12 w-full object-contain" />
                <span className="mt-1 block text-[11px] font-semibold text-gray-300">Bike Pool</span>
              </div>
              <div className="rounded-xl border border-gray-800 bg-black p-2 text-center">
                <img src={poolScootyImg} alt="Scooty pooling" width={120} height={80} className="mx-auto h-12 w-full object-contain" />
                <span className="mt-1 block text-[11px] font-semibold text-gray-300">Scooty Pool</span>
              </div>
            </div>
            <Link
              to="/student-pooling"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:underline"
            >
              Explore Student Pooling <ArrowRight size={14} />
            </Link>
          </article>

          <article className="rounded-2xl border border-gray-800 bg-[#141414] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-800 text-gray-200">
                <Car size={20} />
              </span>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Marketplace</span>
                <h2 className="text-lg font-bold text-white">Self-Drive Car &amp; Bike Rentals</h2>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-gray-300">
              Book verified hatchbacks, sedans, SUVs, motorcycles, and scooters directly from local rental dealerships
              with hourly or daily availability, instant PDF invoices, and doorstep delivery or shop pickup.
            </p>
            <ul className="space-y-2 text-xs text-gray-300">
              <li className="flex items-center gap-2">
                <ShieldCheck size={15} className="shrink-0 text-blue-400" />
                KYC-verified dealerships &amp; front/back Driving Licence checks
              </li>
              <li className="flex items-center gap-2">
                <MapPin size={15} className="shrink-0 text-blue-400" />
                Live distance sorting &amp; direct dealer shop QR links
              </li>
              <li className="flex items-center gap-2">
                <IndianRupee size={15} className="shrink-0 text-blue-400" />
                0% platform fee for customers and partner dealers
              </li>
            </ul>
            <Link
              to="/car-bike-rentals"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:underline"
            >
              Explore Self-Drive Rentals <ArrowRight size={14} />
            </Link>
          </article>
        </section>

        {/* Key Highlights & FAQ for Search Snippets */}
        <section className="rounded-2xl border border-gray-800 bg-[#141414] p-6 space-y-5">
          <h2 className="text-xl font-bold text-white">How After Brakes Works</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <h3 className="text-sm font-bold text-white">1. Search Your Route or Location</h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-400">
                Enter your campus commute pickup &amp; drop locations for student pooling, or choose pickup dates for
                nearby self-drive cars and bikes.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">2. Verified Riders &amp; Dealerships</h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-400">
                Student hosts verify College ID and Driving Licence (front &amp; back), while rental partners pass full
                KYC and RC inspection before going live.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">3. Connect &amp; Ride Directly</h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-400">
                Chat or call directly inside bookings with zero middleman fee, clear pickup pins, and instant digital
                booking records.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-800/80 bg-[#181818] py-6">
        <div className="mx-auto flex max-w-4xl flex-col items-start justify-between gap-4 px-5 text-xs text-gray-400 sm:flex-row sm:items-center">
          <p>After Brakes — Self Drive Rentals and Student Pooling</p>
          <nav className="flex flex-wrap gap-4" aria-label="Footer">
            <Link to="/student-pooling" className="hover:text-white">
              Student Pooling
            </Link>
            <Link to="/car-bike-rentals" className="hover:text-white">
              Car &amp; Bike Rentals
            </Link>
            <Link to="/auth" className="hover:text-white">
              Sign In
            </Link>
            <Link to="/legal" className="hover:text-white">
              Customer Terms &amp; Privacy
            </Link>
            <Link to="/pooling/legal" className="hover:text-white">
              Pooling Policy
            </Link>
            <Link to="/dealer/legal" className="hover:text-white">
              Dealer Terms
            </Link>
            <a
              href="https://www.linkedin.com/company/after-brakes/"
              target="_blank"
              rel="me noopener noreferrer"
              className="hover:text-white"
            >
              LinkedIn
            </a>
            <a
              href="https://www.instagram.com/afterbrakes/"
              target="_blank"
              rel="me noopener noreferrer"
              className="hover:text-white"
            >
              Instagram
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
