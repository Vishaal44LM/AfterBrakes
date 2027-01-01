import { useEffect, useState } from 'react';
import { createRideAlert, deleteRideAlert, getRideAlerts } from '../../services/poolingService';
import { notificationsOn } from '../../services/appNotifications';

interface RideAlertButtonProps {
  from: string;
  to: string;
  date: string;
  fromCoords?: { lat: number; lng: number };
  toCoords?: { lat: number; lng: number };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Shown when a search finds no rides. Give it a key per trip so each trip has its own state. */
export default function RideAlertButton({ from, to, date, fromCoords, toCoords }: RideAlertButtonProps) {
  const [alertId, setAlertId] = useState('');
  /** What was just tapped, shown while it is being saved. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const on = choice ?? Boolean(alertId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    getRideAlerts(request.signal)
      .then(alerts => {
        const match = alerts.find(a => a.date === date && same(a.from, from) && same(a.to, to));
        if (match) setAlertId(current => current || match.id);
      })
      .catch(() => {});
    return () => request.abort();
  }, [from, to, date]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setChoice(!alertId);
    setError('');
    try {
      if (alertId) {
        await deleteRideAlert(alertId);
        setAlertId('');
      } else {
        const alert = await createRideAlert({
          from,
          to,
          date,
          fromLat: fromCoords?.lat,
          fromLng: fromCoords?.lng,
          toLat: toCoords?.lat,
          toLng: toCoords?.lng,
        });
        setAlertId(alert.id);
      }
    } catch (err: any) {
      if (alertId && err?.response?.status === 404) setAlertId('');
      else setError(err?.response?.data?.message || 'Could not save. Please try again.');
    } finally {
      setChoice(null);
      setBusy(false);
    }
  };

  return (
    <div className="mt-4">
      {on && (
        <p role="status" className="text-xs text-gray-300 mb-2.5">We&apos;ll {notificationsOn() ? 'notify' : 'email'} you when a ride is posted.</p>
      )}
      <button
        type="button"
        onClick={() => void toggle()}
        aria-busy={busy}
        className={`px-5 py-2 rounded-xl text-xs font-bold text-white transition-colors active:scale-[0.98] cursor-pointer ${
          on ? 'bg-[#1E1E1E] hover:bg-[#242424] border border-gray-700' : 'bg-[#2B5CE0] hover:bg-[#2550C0]'
        }`}
      >
        {on ? 'Turn off' : 'Notify me'}
      </button>
      {error && <p role="alert" className="text-xs text-red-400 mt-2">{error}</p>}
    </div>
  );
}
