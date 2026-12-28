import { useSyncExternalStore } from 'react';
import { getPageThemeColor, subscribeToThemeColor } from '../../utils/themeColor';

/**
 * The strip behind the phone's clock and battery. iPhones colour that area from this strip, and only look at it again
 * when it is a new element, so it is replaced whenever the page's colour changes.
 */
export default function StatusBarStrip() {
  const color = useSyncExternalStore(subscribeToThemeColor, getPageThemeColor);
  return (
    <div
      key={color}
      aria-hidden="true"
      className="status-bar-strip fixed inset-x-0 top-0 z-[70] pointer-events-none"
      style={{
        backgroundColor: color || '#1E1E1E',
        // In a browser tab the page starts below the clock. A coloured page still needs a strip there for Safari to read.
        height: color ? 'max(12px, env(safe-area-inset-top, 0px))' : 'env(safe-area-inset-top, 0px)',
      }}
    />
  );
}
