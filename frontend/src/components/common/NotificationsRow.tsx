import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CLOSE_MS } from '../../utils/sheetMotion';
import { createPortal } from 'react-dom';
import {
  ArrowRight, Bookmark, Bell, BookOpen, Check, ChevronLeft, ChevronRight, Copy, Ellipsis, Lock, RotateCw, Search, Settings, Share, SquarePlus, X,
} from 'lucide-react';
import { isIphoneApp, notificationState, setNotifications } from '../../services/appNotifications';

const APP_ICON = '/android-chrome-192x192.png?v=9';

function Switch({ on, small = false }: { on: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative shrink-0 rounded-full transition-colors duration-200 ${small ? 'w-9 h-[22px]' : 'w-[46px] h-7'} ${on ? 'bg-[#2B5CE0]' : 'bg-[#34343A]'}`}
    >
      <span
        className={`absolute top-[3px] left-[3px] rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${
          small ? 'w-4 h-4' : 'w-[22px] h-[22px]'
        } ${on ? (small ? 'translate-x-[14px]' : 'translate-x-[18px]') : ''}`}
      />
    </span>
  );
}

function Step({ icon, children, last = false }: { icon: ReactNode; children: ReactNode; last?: boolean }) {
  return (
    <li className="relative flex items-center gap-4 pb-4 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute left-[21px] top-11 bottom-0 w-px bg-gray-800" />}
      <span className="w-11 h-11 rounded-xl bg-[#111111] border border-gray-800 flex items-center justify-center text-[#6E93FF] shrink-0 overflow-hidden">
        {icon}
      </span>
      <span className="text-sm text-gray-300 leading-snug">{children}</span>
    </li>
  );
}

const Strong = ({ children }: { children: ReactNode }) => <span className="font-semibold text-white">{children}</span>;

/** Instagram and similar apps open links in their own browser, which cannot add anything to the Home Screen. */
const insideAnotherApp = () => /Instagram|FBAN|FBAV|FB_IAB|Snapchat|LinkedInApp|Line\//.test(navigator.userAgent);
/**
 * Where Share lives: iOS 27 keeps it behind the three lines in Safari's address bar, iOS 26 behind the three dots
 * beside it, and older iPhones in the row of buttons under the address.
 */
function shareSpot(): 'app' | 'lines' | 'dots' | 'toolbar' | 'beside' {
  const agent = navigator.userAgent;
  if (insideAnotherApp()) return 'app';
  const safari = Number(/Version\/(\d+)/.exec(agent)?.[1] || 0);
  if (!/iPhone|iPod/.test(agent) || !safari) return 'beside';
  if (safari >= 27) return 'lines';
  return safari >= 26 ? 'dots' : 'toolbar';
}

/** The button to tap, in white, with a soft ring going out from it. */
function Target({ children, className = 'w-11 h-11' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`relative shrink-0 ${className}`}>
      <span className="absolute inset-0 rounded-full bg-white/30 motion-safe:animate-ping [animation-duration:2s]" />
      <span className="relative flex w-full h-full items-center justify-center rounded-full bg-white text-[#2B5CE0]">{children}</span>
    </span>
  );
}

function Address({ className = '' }: { className?: string }) {
  return (
    <span className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#2C2C2F] text-sm font-medium text-white ${className}`}>
      <Lock size={11} className="text-gray-400" />
      afterbrakes.in
    </span>
  );
}

/** Safari's own controls, drawn the way this phone shows them. */
function BrowserBar({ spot }: { spot: ReturnType<typeof shareSpot> }) {
  const round = 'w-11 h-11 shrink-0 rounded-full bg-[#2C2C2F] text-gray-300 flex items-center justify-center';
  if (spot === 'toolbar') {
    return (
      <span className="flex w-full flex-col gap-2.5">
        <Address className="flex-none" />
        <span className="flex items-center justify-between px-1.5 text-gray-500">
          <ChevronLeft size={24} />
          <ChevronRight size={24} />
          <Target><Share size={20} /></Target>
          <BookOpen size={21} />
          <Copy size={20} className="-scale-x-100" />
        </span>
      </span>
    );
  }
  if (spot === 'lines') {
    const glass = 'w-11 h-11 shrink-0 rounded-full bg-[#38383A] ring-1 ring-inset ring-white/10 text-white flex items-center justify-center';
    return (
      <span className="flex w-full items-center gap-2">
        <span className={glass}><ChevronLeft size={24} /></span>
        <span className="flex h-11 min-w-0 flex-1 items-center justify-between rounded-full bg-black ring-1 ring-inset ring-white/10 pl-1 pr-3.5 max-[359px]:pr-2.5 text-[15px] max-[359px]:text-[13px] font-medium text-white">
          <Target className="w-9 h-9 max-[359px]:w-8 max-[359px]:h-8">
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
              <path d="M2 4.5h16M2 10h16M2 15.5h10.5" />
            </svg>
          </Target>
          afterbrakes.in
          <RotateCw size={17} className="shrink-0 max-[359px]:hidden" />
        </span>
        <span className={glass}><Copy size={20} /></span>
      </span>
    );
  }
  return (
    <span className="flex w-full items-center gap-2">
      {spot === 'dots' && <span className={round}><ChevronLeft size={22} /></span>}
      {spot === 'app' && <span className={round}><X size={20} /></span>}
      <Address />
      <Target>{spot === 'beside' ? <Share size={20} /> : <Ellipsis size={22} />}</Target>
    </span>
  );
}

/** One row of the iPhone's share list. */
function ShareRow({ icon, children, on = false }: { icon: React.ReactNode; children: React.ReactNode; on?: boolean }) {
  return (
    <span className={`flex h-11 shrink-0 items-center justify-between px-4 text-[15px] ${on ? 'rounded-xl bg-white font-semibold text-[#111111]' : 'font-medium text-gray-500'}`}>
      {children}
      <span className={on ? 'text-[#2B5CE0]' : ''}>{icon}</span>
    </span>
  );
}

/** One row of the menu that opens from Safari's address bar. */
function MenuRow({ icon, children, on = false }: { icon: React.ReactNode; children: React.ReactNode; on?: boolean }) {
  return (
    <span className={`flex h-11 shrink-0 items-center gap-3.5 px-3.5 text-[15px] ${on ? 'rounded-xl bg-white font-semibold text-[#111111]' : 'font-medium text-gray-400'}`}>
      <span className={`flex w-6 justify-center ${on ? 'text-[#2B5CE0]' : ''}`}>{icon}</span>
      {children}
    </span>
  );
}

/** One step at a time, each showing the real thing to tap. Swipe or press Next. */
function InstallGuide({ buttonRef, onDone }: { buttonRef: React.Ref<HTMLButtonElement>; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [drag, setDrag] = useState<number | null>(null); // how far a finger has pulled the steps, while it is down
  const start = useRef<{ x: number; y: number } | null>(null);
  const spot = shareSpot();
  const inMenu = spot === 'lines' || spot === 'dots'; // Share waits inside a menu there, so it gets a step of its own

  const steps = [
    {
      picture: <BrowserBar spot={spot} />,
      text: {
        app: <>Tap the dots, then open in <Strong>Safari</Strong></>,
        lines: <>Tap the <Strong>three lines</Strong> in Safari</>,
        dots: <>Tap the <Strong>three dots</Strong> in Safari</>,
        toolbar: <>Tap <Strong>Share</Strong> in Safari</>,
        beside: <>Tap <Strong>Share</Strong> in your browser</>,
      }[spot],
    },
    ...(inMenu ? [{
      picture: (
        <span className="flex w-full flex-col rounded-2xl bg-[#2C2C2F] p-1">
          <MenuRow on icon={<Share size={20} />}>Share</MenuRow>
          <MenuRow icon={<Bookmark size={19} />}>Add to Bookmarks</MenuRow>
          <MenuRow icon={<BookOpen size={19} />}>Add Bookmark to…</MenuRow>
        </span>
      ),
      text: <>Tap <Strong>Share</Strong> in the menu</>,
    }] : []),
    {
      picture: (
        <span className="flex w-full flex-col">
          <ShareRow icon={<BookOpen size={19} />}>Add Bookmark</ShareRow>
          <ShareRow on icon={<SquarePlus size={20} />}>Add to Home Screen</ShareRow>
          <ShareRow icon={<Search size={19} />}>Find on Page</ShareRow>
        </span>
      ),
      text: spot === 'app'
        ? <>Tap Share, then <Strong>Add to Home Screen</Strong></>
        : <>Choose <Strong>Add to Home Screen</Strong></>,
    },
    {
      picture: (
        <span className="flex w-full flex-col items-center gap-3">
          <span className="flex flex-col items-center gap-1 text-[11px] font-medium text-white">
            <img src={APP_ICON} alt="" className="w-12 h-12 rounded-xl" />
            After Brakes
          </span>
          <span className="flex h-11 w-full items-center justify-between rounded-xl bg-[#2C2C2F] pl-4 pr-3 text-[15px] font-medium text-white">
            Notifications
            <Switch on={step === (inMenu ? 3 : 2)} small />
          </span>
        </span>
      ),
      text: <>Open the app, then <Strong>switch on</Strong> in Profile</>,
    },
  ];
  const last = step === steps.length - 1;

  const swipe = {
    onTouchStart: (event: React.TouchEvent) => {
      const { clientX: x, clientY: y } = event.touches[0];
      start.current = { x, y };
    },
    onTouchMove: (event: React.TouchEvent) => {
      if (!start.current) return;
      const x = event.touches[0].clientX - start.current.x;
      const y = event.touches[0].clientY - start.current.y;
      if (drag === null && Math.abs(x) < Math.abs(y) + 6) return;
      const pastTheEnd = (x > 0 && step === 0) || (x < 0 && last);
      setDrag(pastTheEnd ? x / 4 : x);
    },
    onTouchEnd: () => {
      if (drag !== null && Math.abs(drag) > 45) setStep(Math.min(steps.length - 1, Math.max(0, step + (drag < 0 ? 1 : -1))));
      start.current = null;
      setDrag(null);
    },
    onTouchCancel: () => { start.current = null; setDrag(null); },
  };

  return (
    <>
      <div className="mt-5 -mx-5 px-5 overflow-hidden touch-pan-y" {...swipe}>
        <ol
          className={`flex gap-5 ${drag === null ? 'transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none' : ''}`}
          style={{ transform: `translate3d(calc(${-step} * (100% + 1.25rem) + ${drag ?? 0}px), 0, 0)` }}
        >
          {steps.map(({ picture, text }, index) => (
            <li key={index} aria-hidden={step !== index} className={`w-full shrink-0 transition-[opacity,scale] duration-500 ease-out motion-reduce:transition-none ${step === index || drag !== null ? 'opacity-100 scale-100' : 'opacity-0 scale-95'}`}>
              <span aria-hidden="true" className="flex h-40 [@media(max-height:600px)]:h-36 items-center overflow-hidden rounded-2xl bg-[#111111] px-4">{picture}</span>
              <p className="mt-4 text-[15px] leading-5 text-gray-400">{text}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <span role="img" aria-label={`Step ${step + 1} of ${steps.length}`} className="flex items-center gap-1.5">
          {steps.map((_, index) => (
            <span key={index} className={`h-1.5 rounded-full transition-all duration-500 ${index === step ? 'w-6 bg-white' : 'w-1.5 bg-gray-600'}`} />
          ))}
        </span>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (last ? onDone() : setStep(step + 1))}
          className="flex h-12 min-w-32 items-center justify-center gap-2 rounded-full bg-white hover:bg-gray-100 active:scale-[0.97] px-6 text-sm font-bold text-[#111111] transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#6E93FF] cursor-pointer"
        >
          {last ? 'Done' : 'Next'}
          {last ? <Check size={17} strokeWidth={2.6} className="text-[#2B5CE0]" /> : <ArrowRight size={17} strokeWidth={2.6} className="text-[#2B5CE0]" />}
        </button>
      </div>
    </>
  );
}

/** Slides up with the steps the phone needs, under a small picture of what they will get. */
function HelpSheet({ kind, onClose }: { kind: 'install' | 'blocked'; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const doneRef = useRef<HTMLButtonElement>(null);
  const install = kind === 'install';
  const iphone = isIphoneApp();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => setShown(true));
    doneRef.current?.focus({ preventScroll: true });
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = scroll;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  const close = () => {
    setShown(false);
    window.setTimeout(onClose, CLOSE_MS);
  };

  return createPortal(
    <div
      data-own-motion
      className={`fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 transition-opacity duration-500 ${shown ? 'opacity-100' : 'opacity-0'}`}
      onClick={close}
      onKeyDown={event => {
        if (event.key === 'Escape') close();
        if (event.key === 'Tab') event.preventDefault(); // the sheet has only one button
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notifications-help-title"
        onClick={event => event.stopPropagation()}
        className={`float-card w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 sm:rounded-3xl px-5 pt-3 shadow-2xl transition-transform ${shown ? 'duration-[640ms] ease-[cubic-bezier(0.33,0,0.12,1)]' : 'duration-500 ease-[cubic-bezier(0.4,0,0.2,1)]'} ${shown ? 'translate-y-0' : 'translate-y-[calc(100%+3rem)] sm:translate-y-6'}`}
        style={{ paddingBottom: '1.25rem' }}
      >
        <span aria-hidden="true" className="block w-10 h-1 rounded-full bg-gray-700 mx-auto sm:hidden" />

        <div aria-hidden="true" className="mt-5 rounded-2xl bg-gradient-to-b from-[#2B5CE0] to-[#1B3FA8] px-4 pt-6 pb-7">
          <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-3 py-2.5 shadow-lg">
            <img src={APP_ICON} alt="" className="w-10 h-10 rounded-[10px] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] max-[359px]:text-[11px] font-bold text-[#131826] truncate">A ride for your trip is here</span>
                <span className="text-[11px] text-[#7B8496] shrink-0">now</span>
              </div>
              <span className="block text-xs text-[#3A4257] truncate">Tambaram to Potheri, 8:15 AM</span>
            </div>
          </div>
          <div className="mx-4 h-2 rounded-b-2xl bg-white/35" />
        </div>

        <h3 id="notifications-help-title" className="mt-5 text-lg font-bold text-white">
          {install ? 'Get notified on your iPhone' : 'Notifications are blocked'}
        </h3>
        <p className="mt-1 text-xs text-gray-400">
          {install ? 'It takes a few seconds, and you only do it once.' : 'Allow them in your phone\u2019s settings. Until then, we\u2019ll email you.'}
        </p>

        {install ? (
          <InstallGuide buttonRef={doneRef} onDone={close} />
        ) : (
          <>
            <ol className="mt-5">
              <Step icon={<Settings size={20} />}>Open your phone&apos;s <Strong>Settings</Strong></Step>
              <Step icon={<Bell size={20} />}>Go to <Strong>{iphone ? 'Notifications' : 'Apps'}</Strong>, then <Strong>After Brakes</Strong></Step>
              <Step icon={<Switch on small />} last>Turn on <Strong>{iphone ? 'Allow Notifications' : 'Notifications'}</Strong></Step>
            </ol>
            <button
              ref={doneRef}
              type="button"
              onClick={close}
              className="mt-6 w-full py-3 rounded-xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.99] text-sm font-bold text-white transition-all outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer"
            >
              Got it
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A profile row with a switch for phone notifications. It shows nothing where they cannot work, such as on a laptop. */
export default function NotificationsRow() {
  const [state, setState] = useState(notificationState);
  const [on, setOn] = useState(state === 'on');
  const [help, setHelp] = useState<'install' | 'blocked' | null>(null);

  // They may come back from the phone's settings, where they allowed or blocked us.
  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      const next = notificationState();
      setState(next);
      setOn(next === 'on');
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  if (!state) return null;

  const tap = async () => {
    if (state === 'install' || state === 'blocked') return setHelp(state);
    const next = !on;
    setOn(next);
    await setNotifications(next);
    const after = notificationState();
    setState(after);
    setOn(after === 'on');
    if (next && after === 'blocked') setHelp('blocked');
  };

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => void tap()}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 hover:bg-[#181818] transition-colors text-left cursor-pointer"
      >
        <div>
          <span className="text-sm font-semibold text-white block">Notifications</span>
          <span className="text-[11px] text-gray-500">Rides, bookings and chats</span>
        </div>
        <Switch on={on} />
      </button>
      <div className="h-px bg-gray-800 mx-5" />
      {help && <HelpSheet kind={help} onClose={() => setHelp(null)} />}
    </>
  );
}
