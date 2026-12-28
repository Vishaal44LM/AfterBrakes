import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Compass, Ellipsis, Settings, Share, SquarePlus } from 'lucide-react';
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
/** From iOS 26, Safari keeps Share behind its three dots. */
const shareBehindDots = () => Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] || 0) >= 26;

const lit = 'border-[#2B5CE0] shadow-[0_0_0_4px_rgba(43,92,224,0.18)]';

/** Three small pictures of what to tap, side by side. The light moves along them in order; tapping one stops on it. */
function InstallGuide({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [held, setHeld] = useState(false);
  const elsewhere = insideAnotherApp();
  const dots = !elsewhere && shareBehindDots();

  useEffect(() => {
    if (held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setStep(current => (current + 1) % 3), 2200);
    return () => window.clearInterval(timer);
  }, [held]);

  const first = elsewhere
    ? { label: 'Open in Safari', icon: <Compass size={20} />, more: <>Tap the menu in the corner and open this page in <Strong>Safari</Strong>.</> }
    : dots
      ? { label: 'Tap Share', icon: <Ellipsis size={22} />, more: <>Tap the <Strong>three dots</Strong> in Safari, then <Strong>Share</Strong>.</> }
      : { label: 'Tap Share', icon: <Share size={19} />, more: <>Tap the <Strong>Share</Strong> button in Safari.</> };

  const steps = [
    {
      ...first,
      picture: (on: boolean) => (
        <span className="flex w-full items-center gap-1.5 px-2.5">
          <span className="h-9 min-w-0 flex-1 rounded-full bg-[#2A2A2E] flex items-center justify-center text-[10px] font-semibold text-gray-500">
            <span className="h-1.5 w-7 rounded-full bg-gray-600" />
          </span>
          <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors duration-300 ${on ? 'bg-[#2B5CE0] text-white' : 'bg-[#2A2A2E] text-gray-300'}`}>{first.icon}</span>
        </span>
      ),
    },
    {
      label: 'Add to Home',
      more: elsewhere
        ? <>Tap <Strong>Share</Strong>, then choose <Strong>Add to Home Screen</Strong>.</>
        : <>Scroll down and choose <Strong>Add to Home Screen</Strong>.</>,
      picture: (on: boolean) => (
        <span className="flex w-full flex-col gap-1.5 px-2.5">
          <span className="h-1.5 w-8 rounded-full bg-gray-700 ml-1" />
          <span className={`flex h-9 items-center justify-between rounded-lg px-2 transition-colors duration-300 ${on ? 'bg-[#2B5CE0] text-white' : 'bg-[#2A2A2E] text-gray-300'}`}>
            <span className={`h-1.5 w-8 rounded-full ${on ? 'bg-white/80' : 'bg-gray-600'}`} />
            <SquarePlus size={17} />
          </span>
          <span className="h-1.5 w-10 rounded-full bg-gray-700 ml-1" />
        </span>
      ),
    },
    {
      label: 'Switch it on',
      more: <>Open <Strong>After Brakes</Strong> from its new icon, log in and switch this on in Profile.</>,
      picture: (on: boolean) => (
        <span className="flex w-full items-center justify-center gap-2.5 max-[359px]:gap-1.5">
          <img src={APP_ICON} alt="" className={`w-9 h-9 max-[359px]:w-7 max-[359px]:h-7 rounded-[10px] transition-transform duration-300 ${on ? 'scale-110' : ''}`} />
          <Switch on={on} small />
        </span>
      ),
    },
  ];

  return (
    <>
      <div role="group" aria-label="Steps" className="mt-5 grid grid-cols-3 gap-2.5">
        {steps.map(({ label, picture }, index) => {
          const on = step === index;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => { setHeld(true); setStep(index); }}
              className="text-center outline-none cursor-pointer group"
            >
              <span
                aria-hidden="true"
                className={`relative flex h-[92px] items-center rounded-2xl border bg-[#111111] transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-white/60 ${on ? lit : 'border-gray-800'}`}
              >
                {picture(on)}
              </span>
              <span className={`mt-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors duration-300 ${on ? 'text-white' : 'text-gray-500'}`}>
                <span className={on ? 'text-[#6E93FF]' : ''}>{index + 1}</span>
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* All three captions share one space, so the sheet never changes height. */}
      <div className="mt-4 grid text-center text-[13px] leading-5 text-gray-400">
        {steps.map(({ label, more }, index) => (
          <p key={label} className={`[grid-area:1/1] transition-opacity duration-300 ${step === index ? 'opacity-100' : 'opacity-0'}`} aria-hidden={step !== index}>
            {more}
          </p>
        ))}
      </div>

      <button
        type="button"
        data-main
        onClick={onDone}
        className="relative mt-5 flex h-14 w-full items-center justify-center rounded-2xl bg-[#2B5CE0] hover:bg-[#2550C0] active:scale-[0.99] transition-all outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer"
      >
        <span aria-hidden="true" className="absolute left-1.5 top-1.5 w-11 h-11 rounded-xl bg-white text-[#2B5CE0] flex items-center justify-center shadow-md">{first.icon}</span>
        <span className="text-sm font-bold text-white">{elsewhere ? 'Got it, now open Safari' : dots ? 'Got it, now tap the dots' : 'Got it, now tap Share'}</span>
      </button>
    </>
  );
}

/** Slides up with the steps the phone needs, under a small picture of what they will get. */
function HelpSheet({ kind, onClose }: { kind: 'install' | 'blocked'; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const install = kind === 'install';
  const iphone = isIphoneApp();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => setShown(true));
    sheetRef.current?.querySelector<HTMLElement>('[data-main]')?.focus({ preventScroll: true });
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
    window.setTimeout(onClose, 260);
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 transition-opacity duration-300 ${shown ? 'opacity-100' : 'opacity-0'}`}
      onClick={close}
      onKeyDown={event => {
        if (event.key === 'Escape') close();
        if (event.key !== 'Tab') return;
        const buttons = [...(sheetRef.current?.querySelectorAll('button') || [])];
        const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
        if (document.activeElement !== edge) return;
        event.preventDefault();
        (event.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notifications-help-title"
        onClick={event => event.stopPropagation()}
        className={`w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#1E1E1E] border border-gray-800 rounded-t-3xl sm:rounded-3xl px-5 pt-3 shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${shown ? 'translate-y-0' : 'translate-y-full sm:translate-y-6'}`}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}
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
          <InstallGuide onDone={close} />
        ) : (
          <>
            <ol className="mt-5">
              <Step icon={<Settings size={20} />}>Open your phone&apos;s <Strong>Settings</Strong></Step>
              <Step icon={<Bell size={20} />}>Go to <Strong>{iphone ? 'Notifications' : 'Apps'}</Strong>, then <Strong>After Brakes</Strong></Step>
              <Step icon={<Switch on small />} last>Turn on <Strong>{iphone ? 'Allow Notifications' : 'Notifications'}</Strong></Step>
            </ol>
            <button
              type="button"
              data-main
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
