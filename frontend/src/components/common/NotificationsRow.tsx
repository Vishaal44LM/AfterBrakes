import { useState } from 'react';
import { askForNotifications, isIphoneApp, notificationState } from '../../services/appNotifications';

/** A profile row that turns on phone notifications. It shows nothing where they cannot work, such as on a laptop. */
export default function NotificationsRow() {
  const [state, setState] = useState(notificationState);
  const [open, setOpen] = useState(false);
  if (!state) return null;

  const tap = () => {
    if (state === 'install' || state === 'blocked') setOpen(current => !current);
    else void askForNotifications().finally(() => setState(notificationState()));
  };

  return (
    <>
      <button
        type="button"
        onClick={tap}
        disabled={state === 'on'}
        aria-expanded={state === 'install' || state === 'blocked' ? open : undefined}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 hover:bg-[#181818] disabled:hover:bg-transparent transition-colors text-left cursor-pointer disabled:cursor-default"
      >
        <div>
          <span className="text-sm font-semibold text-white block">Notifications</span>
          <span className="text-[11px] text-gray-500">{state === 'blocked' ? 'Turned off in your phone\u2019s settings' : 'Rides, bookings and chats'}</span>
        </div>
        {state === 'on' ? (
          <span className="text-xs font-semibold text-gray-400 shrink-0">On</span>
        ) : (
          <span className="px-3 py-1.5 rounded-lg bg-[#2B5CE0] text-white text-xs font-bold shrink-0">
            {state === 'off' ? 'Turn on' : open ? 'Close' : 'How?'}
          </span>
        )}
      </button>
      {open && state === 'install' && (
        <ol className="px-5 pb-4 space-y-2 text-xs text-gray-300 list-decimal list-inside marker:text-[#6E93FF] marker:font-bold">
          <li>In Safari, tap Share, then <span className="font-semibold text-white">Add to Home Screen</span>.</li>
          <li>Open After Brakes from its new icon and log in.</li>
          <li>Come back to Profile and tap <span className="font-semibold text-white">Turn on</span>.</li>
        </ol>
      )}
      {open && state === 'blocked' && (
        <p className="px-5 pb-4 text-xs text-gray-300">
          Open {isIphoneApp() ? 'Settings, then Notifications' : 'your phone\u2019s Settings, then Apps'}, choose After Brakes and allow notifications. Until then, we&apos;ll email you.
        </p>
      )}
      <div className="h-px bg-gray-800 mx-5" />
    </>
  );
}
