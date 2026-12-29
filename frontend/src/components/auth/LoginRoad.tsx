import { useEffect, useLayoutEffect, useRef } from 'react';
import { setPageThemeColor } from '../../utils/themeColor';

// A small driving scene, 640 x 844. Things on the ground sit at x (from the middle of the road) and d (distance ahead),
// and `seen` puts them on screen. Moving the camera along the road moves everything together.
const HORIZON = 196;
const SKY = '#1A3DAA';
// "LOG IN / SIGN UP" as painted on the road, in x and d.
const WORDS =
  'M-170.2 167.9L-175.5 168.3L-180.4 169.6L-184.7 171.9L-188.5 175L-191.8 179L-194.5 183.9L-196.8 189.8L-198.7 196.7L-200.1 204.6L-201.2 213.7L-201.8 223.8L-202 234.9L-202 257.9L-177.6 257.9L-177.6 228.5L-177.6 225.9L-177.5 223.4L-177.3 221.2L-177 219.2L-176.7 217.4L-176.3 215.7L-175.8 214.3L-175.2 213.2L-174.5 212.3L-173.7 211.6L-172.8 211.3L-171.8 211.1L-170.7 211.2L-169.8 211.5L-168.9 212.1L-168.2 212.8L-167.6 213.7L-167.1 214.9L-166.7 216.2L-166.4 217.9L-166.2 219.8L-166 222L-165.9 224.4L-165.8 227.1L-165.9 230.7L-166 234L-166.1 237.1L-166.3 240L-166.6 242.7L-167 245.2L-167.4 247.6L-167.9 250L-168.5 252.4L-169.2 254.6L-170 256.9L-170.8 259.1L-171.8 261.4L-172.9 263.8L-174.1 266.3L-175.5 268.9L-176.9 271.7L-178.5 274.5L-189.6 294.6L-193.4 302.2L-196.5 310.2L-198.9 318.5L-200.6 327.2L-201.7 336.2L-202 345.6L-201.8 355.2L-201.2 364L-200.2 372.1L-198.7 379.3L-196.9 385.7L-194.7 391.4L-192.1 396.2L-189.1 400.1L-185.7 403.2L-182 405.4L-177.9 406.7L-173.5 407.1L-168.1 406.7L-163.3 405.2L-159 402.8L-155.2 399.5L-152 395.2L-149.4 389.9L-147.2 383.7L-145.4 376.4L-144.1 368.2L-143.1 359L-142.5 348.8L-142.3 337.6L-167.4 337.6L-167.4 353.7L-167.4 355.3L-167.5 356.7L-167.7 358L-168 359.2L-168.4 360.3L-168.8 361.2L-169.3 362L-169.9 362.7L-170.5 363.2L-171.2 363.6L-171.9 363.8L-172.7 363.9L-173.6 363.8L-174.5 363.5L-175.3 363.1L-175.9 362.5L-176.5 361.7L-177 360.7L-177.4 359.6L-177.8 358.4L-178 357.1L-178.2 355.8L-178.3 354.3L-178.4 352.7L-178.3 351L-178.2 349.3L-178 347.5L-177.8 345.7L-177.4 343.9L-177 342L-176.4 340L-175.7 338L-174.9 335.8L-173.9 333.6L-172.7 331.2L-171.4 328.8L-157.2 302.7L-155.8 300.1L-154.4 297.5L-153.1 294.8L-151.8 292L-150.6 289.2L-149.4 286.4L-148.2 283.4L-147.1 280.3L-146.1 277.1L-145.2 273.6L-144.4 270.1L-143.6 266.3L-143 262.4L-142.4 258.2L-142 253.7L-141.7 248.9L-141.5 243.8L-141.4 238.5L-141.6 227.9L-142.2 218L-143 209L-144.3 200.7L-145.9 193.3L-147.9 186.6L-150.3 180.9L-153.2 176.2L-156.6 172.6L-160.6 169.9L-165.1 168.4L-170.2 167.9zM-134.4 170L-134.4 405L-110.5 405L-110.5 170zM-75.3 167.9L-83.4 169.9L-90 175.9L-95.1 185.9L-98.8 199.9L-101 217.9L-101.7 240L-101.7 341.3L-100.9 361.4L-98.3 377.9L-94.1 390.7L-88.2 399.8L-80.7 405.3L-71.4 407.1L-67.4 406.9L-63.8 406.1L-60.4 404.7L-57.4 402.9L-54.7 400.5L-52.3 397.6L-50.2 394.2L-48.3 390.3L-46.7 385.9L-45.2 381L-44.1 375.6L-43.1 369.8L-42.3 363.4L-41.7 356.7L-41.2 349.5L-40.9 341.8L-40.7 333.7L-40.6 325.2L-64.7 325.2L-64.7 346L-64.7 348.5L-64.8 350.8L-65 353L-65.2 355L-65.4 357L-65.8 358.7L-66.2 360.3L-66.8 361.6L-67.5 362.6L-68.3 363.3L-69.2 363.7L-70.3 363.9L-71.6 363.7L-72.8 363.3L-73.8 362.5L-74.7 361.4L-75.4 360.1L-75.9 358.4L-76.4 356.5L-76.7 354.6L-77 352.7L-77.2 350.6L-77.3 348.5L-77.3 346.4L-77.3 232.5L-77.3 229.4L-77.2 226.6L-77 223.9L-76.7 221.4L-76.4 219.1L-76 217.1L-75.5 215.3L-74.9 213.8L-74.1 212.6L-73.2 211.8L-72.1 211.3L-70.9 211.1L-69.7 211.3L-68.6 211.8L-67.7 212.6L-66.9 213.8L-66.2 215.3L-65.7 217.1L-65.3 219.2L-65 221.5L-64.7 224L-64.6 226.7L-64.4 229.6L-64.4 232.8L-64.4 266.3L-71 266.3L-71 306.9L-40.9 306.9L-40.9 170L-50.7 170L-55 189.8L-57.3 183.1L-60.1 177.6L-63.3 173.3L-66.9 170.3L-70.9 168.5L-75.3 167.9zM-31.1 170L-31.1 405L-5.7 405L5.6 292.4L5.6 405L29.4 405L29.4 170L5.3 170L-7 287.5L-7 170zM102.5 167.9L97.6 168.3L93.2 169.7L89.2 172L85.6 175.2L82.5 179.3L79.8 184.4L77.6 190.3L75.8 197.1L74.4 204.7L73.4 213.3L72.7 222.6L72.5 232.9L72.5 405L96.5 405L96.5 234.8L96.5 232.8L96.6 230.9L96.6 229L96.7 227.1L96.8 225.3L96.9 223.5L97 221.7L97.2 220.1L97.4 218.6L97.7 217.1L98.1 215.8L98.5 214.6L98.9 213.5L99.5 212.7L100.1 212L100.8 211.5L101.7 211.2L102.5 211.1L103.5 211.2L104.3 211.5L105 212L105.7 212.6L106.2 213.5L106.7 214.5L107.1 215.7L107.4 217L107.7 218.5L107.9 220L108.1 221.6L108.3 223.4L108.4 225.2L108.4 227.1L108.5 229L108.5 230.9L108.6 232.8L108.6 234.8L108.6 405L132.5 405L132.5 232.9L132.3 222.6L131.7 213.3L130.7 204.7L129.3 197.1L127.5 190.3L125.3 184.4L122.6 179.3L119.5 175.2L115.9 172L111.9 169.7L107.5 168.3L102.5 167.9zM142 170L142 405L174.6 405L177.9 404.8L180.9 404L183.8 402.8L186.4 401.1L188.7 399L190.8 396.3L192.7 393.2L194.4 389.7L196 385.8L197.3 381.5L198.4 376.8L199.4 371.6L200.2 366.1L200.8 360.3L201.4 354.1L201.7 347.5L201.9 340.6L202 333.4L201.9 326.5L201.8 319.8L201.5 313.5L201 307.4L200.5 301.7L199.8 296.2L199 291.2L198 286.5L196.8 282.2L195.4 278.3L193.8 274.8L192.1 271.7L190.1 269.1L187.8 266.9L185.3 265.2L182.6 264L179.6 263.3L176.3 263.1L166.3 263.1L166.3 170zM166.3 305.3L167.7 305.3L169.8 305.5L171.6 306.1L173.2 307.1L174.4 308.5L175.4 310.4L176.1 312.6L176.5 315.2L176.9 318.3L177.2 321.7L177.4 325.5L177.6 329.7L177.6 334.2L177.6 338.5L177.4 342.5L177.2 346.1L176.9 349.3L176.6 352.3L176.1 354.9L175.5 357.1L174.6 358.9L173.6 360.3L172.3 361.3L170.7 361.9L169 362.1L166.3 362.1zM-202 572L-202 872L-171.2 872L-171.2 623.1L-139.4 623.1L-139.4 572zM-93.9 569.3L-99.8 569.9L-105.2 571.7L-110.2 574.7L-114.7 578.9L-118.6 584.4L-122.1 591L-125.1 598.8L-127.6 607.6L-129.5 617.6L-130.8 628.6L-131.6 640.7L-131.9 653.8L-131.9 796.3L-131.6 808.6L-130.8 819.9L-129.5 830.2L-127.6 839.4L-125.2 847.6L-122.2 854.8L-118.7 860.9L-114.8 865.9L-110.3 869.7L-105.3 872.5L-99.9 874.2L-93.9 874.7L-87.9 874.2L-82.4 872.5L-77.5 869.7L-73 865.9L-69 860.9L-65.5 854.8L-62.6 847.6L-60.2 839.4L-58.3 830.2L-56.9 819.9L-56.1 808.6L-55.9 796.3L-55.9 653.8L-56.1 640.7L-56.9 628.6L-58.3 617.6L-60.2 607.6L-62.6 598.8L-65.6 591L-69.1 584.4L-73.1 578.9L-77.6 574.7L-82.5 571.7L-88 569.9L-93.9 569.3zM-93.6 624.5L-91.5 625.2L-89.7 627.4L-88.4 631.1L-87.4 636.2L-86.8 642.8L-86.6 650.9L-86.6 797.3L-86.8 804.1L-87.4 809.7L-88.3 814L-89.6 817L-91.4 818.9L-93.4 819.5L-95.8 818.9L-97.7 817L-99.2 813.8L-100.3 809.4L-100.9 803.8L-101.2 796.8L-101.2 650.6L-101.1 646.1L-101 642.1L-100.7 638.6L-100.4 635.5L-99.9 632.8L-99.4 630.6L-98.8 628.7L-98 627.2L-97.1 626L-96.1 625.2L-94.9 624.7L-93.6 624.5zM-11.6 569.3L-21.7 571.8L-30 579.5L-36.4 592.3L-41 610.2L-43.7 633.2L-44.6 661.3L-44.6 790.7L-43.6 816.4L-40.4 837.4L-35.2 853.7L-27.8 865.4L-18.4 872.4L-6.8 874.7L-1.8 874.4L2.8 873.4L7 871.7L10.8 869.3L14.2 866.3L17.1 862.5L19.8 858.2L22.1 853.2L24.2 847.6L25.9 841.3L27.4 834.5L28.6 827L29.6 818.9L30.4 810.3L31 801.1L31.4 791.3L31.7 781L31.8 770.1L1.6 770.1L1.6 796.7L1.6 799.8L1.5 802.8L1.3 805.6L1 808.2L0.7 810.7L0.3 812.9L-0.3 814.9L-1 816.6L-1.8 817.9L-2.9 818.8L-4 819.3L-5.4 819.5L-7.1 819.3L-8.5 818.7L-9.8 817.8L-10.9 816.4L-11.8 814.6L-12.4 812.5L-13 810.1L-13.4 807.7L-13.7 805.2L-14 802.6L-14.1 799.9L-14.2 797.2L-14.2 651.8L-14.1 647.9L-14 644.2L-13.7 640.8L-13.4 637.6L-13 634.7L-12.5 632.1L-11.9 629.8L-11.1 627.9L-10.1 626.4L-9 625.3L-7.7 624.7L-6.2 624.5L-4.6 624.7L-3.3 625.3L-2.1 626.4L-1.1 627.9L-0.3 629.8L0.4 632.1L0.8 634.7L1.3 637.7L1.6 640.9L1.8 644.4L1.9 648.1L2 652.1L2 694.9L-6.3 694.9L-6.3 746.7L31.4 746.7L31.4 572L19.1 572L13.8 597.2L10.9 588.7L7.4 581.7L3.4 576.3L-1.1 572.4L-6.1 570L-11.6 569.3zM84.2 572L84.2 872L114 872L114 572zM126.3 572L126.3 872L158 872L172.2 728.3L172.2 872L202 872L202 572L171.9 572L156.4 722L156.4 572zM-9 446L-9 530L9 530L9 446z';

const scaleAt = (d: number) => 620 / (620 + d * 0.788);
const groundAt = (d: number) => 680.4 - (40.4 + d * 0.6157) * scaleAt(d);
const seen = (x: number, d: number) => `${(320 + x * scaleAt(d)).toFixed(1)} ${groundAt(d).toFixed(1)}`;
const patch = (x1: number, x2: number, near: number, far: number) =>
  `M${seen(x1, near)}L${seen(x1, far)}L${seen(x2, far)}L${seen(x2, near)}z`;
const NEAREST = -330;

/** Repeats something along the road from the nearest point to the horizon. */
function along(camera: number, gap: number, count: number, draw: (d: number, id: number) => string) {
  const first = Math.floor((camera + NEAREST) / gap);
  let path = '';
  for (let i = 0; i < count; i++) path += draw((first + i) * gap - camera, first + i);
  return path;
}

const words = (camera: number) =>
  WORDS.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, d) => seen(Number(x), Math.max(NEAREST, Number(d) - camera)));
// The middle line stops for the words.
const middleLine = (camera: number) =>
  along(camera, 230, 26, (d, id) => {
    const at = id * 230 + 10;
    if (at > -700 && at < 890) return '';
    return patch(-9, 9, Math.max(NEAREST, d + 10), Math.max(NEAREST, d + 130));
  });
const fields = (camera: number) =>
  along(camera, 420, 16, (d) => patch(-6000, 6000, Math.max(NEAREST, d), Math.max(NEAREST, d + 210)));

const PINES = 15;
const LAMPS = 8;
const PINE_GAP = 250;
const LAMP_GAP = 640;
const random = (n: number) => {
  const r = Math.sin(n * 127.1) * 43758.5453;
  return r - Math.floor(r);
};
/** Far things take on the blue of the air. */
const air = (d: number, near: number[], far: number[]) => {
  const t = Math.min(1, Math.max(0, d / 3600));
  return `rgb(${near.map((c, i) => Math.round(c + (far[i] - c) * t)).join(' ')})`;
};

/** The night road behind the login card. It rolls back a little when the card grows for the code. */
export default function LoginRoad({ step }: { step: 'EMAIL' | 'OTP' }) {
  const scene = useRef<SVGSVGElement>(null);
  const camera = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.classList.add('ab-login');
    setPageThemeColor(SKY);
    // Opened from an iPhone's Home Screen, the page is first told it is one status bar shorter than the screen, until the first
    // touch. The card would sit too high and then drop, so the page takes the real screen height there.
    const fromHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const upright = window.matchMedia('(orientation: portrait)');
    const fill = () => {
      const missing = screen.height - window.innerHeight;
      if (fromHomeScreen && upright.matches && window.innerWidth === screen.width && missing >= 0 && missing < 120) {
        document.documentElement.style.setProperty('--ab-login-height', `${screen.height}px`);
        document.documentElement.style.setProperty('--ab-login-missing', `${missing}px`); // for the terms card, which hangs from the bottom
      } else if (!upright.matches) {
        document.documentElement.style.removeProperty('--ab-login-height');
        document.documentElement.style.removeProperty('--ab-login-missing');
      }
    };
    fill();
    window.addEventListener('resize', fill);
    // The login page fits the screen exactly, so a finger must never drag it. Two fingers can still zoom in, and move around then.
    // `touch-action` in the styles does this; here is a second guard. A finger that only wobbles is a tap: stopping that would lose it.
    let from: Touch | null = null;
    const down = (e: TouchEvent) => { from = e.touches[0]; };
    const hold = (e: TouchEvent) => {
      if (e.touches.length !== 1 || (window.visualViewport?.scale ?? 1) >= 1.05 || !e.cancelable) return;
      const now = e.touches[0];
      if (!from || Math.hypot(now.clientX - from.clientX, now.clientY - from.clientY) > 10) e.preventDefault();
    };
    // The phone slides the page up for its keyboard. Make sure it is back in place once that closes.
    const settle = () => {
      window.setTimeout(() => {
        if (!(document.activeElement instanceof HTMLInputElement)) window.scrollTo(0, 0);
      }, 120);
    };
    document.addEventListener('touchstart', down, { passive: true });
    document.addEventListener('touchmove', hold, { passive: false });
    document.addEventListener('focusout', settle);
    return () => {
      document.documentElement.classList.remove('ab-login');
      setPageThemeColor(null);
      window.removeEventListener('resize', fill);
      document.documentElement.style.removeProperty('--ab-login-height');
      document.documentElement.style.removeProperty('--ab-login-missing');
      document.removeEventListener('touchstart', down);
      document.removeEventListener('touchmove', hold);
      document.removeEventListener('focusout', settle);
    };
  }, []);

  useLayoutEffect(() => {
    const svg = scene.current;
    if (!svg) return;
    const part = (name: string) => svg.querySelector(`[data-part="${name}"]`)!;
    const parts = { words: part('words'), line: part('line'), fields: part('fields') };
    const pines = Array.from(svg.querySelectorAll<SVGGElement>('[data-pine]'));
    const lamps = Array.from(svg.querySelectorAll<SVGGElement>('[data-lamp]'));

    const place = (at: number) => {
      camera.current = at;
      parts.words.setAttribute('d', words(at));
      parts.line.setAttribute('d', middleLine(at));
      parts.fields.setAttribute('d', fields(at));
      const put = (el: SVGGElement, x: number, d: number, size: number, flip: boolean) => {
        if (d < NEAREST + 60) {
          el.setAttribute('visibility', 'hidden');
          return;
        }
        const s = scaleAt(d) * size;
        el.setAttribute('visibility', 'visible');
        el.setAttribute('transform', `translate(${(320 + x * scaleAt(d)).toFixed(1)} ${groundAt(d).toFixed(1)}) scale(${(flip ? -s : s).toFixed(4)} ${s.toFixed(4)})`);
      };
      // Drawn from far to near, so closer ones cover the ones behind.
      const firstPine = Math.floor((at + NEAREST) / PINE_GAP);
      pines.forEach((el, n) => {
        const side = n % 2 ? 1 : -1;
        const id = firstPine + PINES - 1 - (n >> 1);
        const r = random(id * 2 + (side > 0 ? 1 : 0));
        const d = id * PINE_GAP + r * 120 - at;
        put(el, side * (430 + random(id + 40 * side) * 620), d, 3 + r * 2.4, side > 0);
        el.style.color = air(d, [9, 18, 50], [38, 78, 190]);
      });
      const firstLamp = Math.floor((at + NEAREST) / LAMP_GAP);
      lamps.forEach((el, n) => {
        const side = n % 2 ? 1 : -1;
        const id = firstLamp + LAMPS - 1 - (n >> 1);
        const d = id * LAMP_GAP + (side > 0 ? 320 : 0) - at;
        put(el, side * 330, d, 5.2, side > 0);
        el.style.color = air(d, [10, 16, 40], [50, 90, 200]);
      });
    };

    const target = step === 'OTP' ? -120 : 0;
    const from = camera.current;
    // Standing still when the page opens. Only going between email and code moves the camera.
    if (from === null || from === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      place(target);
      return;
    }
    const started = performance.now();
    let frame = requestAnimationFrame(function drive(now) {
      const t = Math.min(1, Math.max(0, (now - started) / 750));
      place(from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(drive);
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <svg ref={scene} className="ab-login-road" viewBox="0 0 640 844">
        <defs>
          <linearGradient id="login-sky" x1="0" y1="72" x2="0" y2={HORIZON} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={SKY} />
            <stop offset="0.45" stopColor="#2B5CE0" />
            <stop offset="1" stopColor="#8FB0FF" />
          </linearGradient>
          <linearGradient id="login-land" x1="0" y1={HORIZON} x2="0" y2="844" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2A50C0" />
            <stop offset="0.16" stopColor="#14296F" />
            <stop offset="0.5" stopColor="#0C1638" />
            <stop offset="1" stopColor="#0A1026" />
          </linearGradient>
          <linearGradient id="login-tar" x1="0" y1={HORIZON} x2="0" y2="844" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#5C7FE0" />
            <stop offset="0.1" stopColor="#2A3766" />
            <stop offset="0.3" stopColor="#181B28" />
            <stop offset="1" stopColor="#111218" />
          </linearGradient>
          <linearGradient id="login-shine" x1="0" y1={HORIZON} x2="0" y2="560" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#DCE7FF" stopOpacity="0.5" />
            <stop offset="0.35" stopColor="#BFD2FF" stopOpacity="0.1" />
            <stop offset="1" stopColor="#BFD2FF" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="login-dusk">
            <stop offset="0" stopColor="#CFDDFF" stopOpacity="0.55" />
            <stop offset="1" stopColor="#CFDDFF" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="login-bulb">
            <stop offset="0" stopColor="#FFE3A3" stopOpacity="0.9" />
            <stop offset="0.28" stopColor="#FFC25A" stopOpacity="0.24" />
            <stop offset="1" stopColor="#FFB547" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Sky and stars, a little lighter where the road meets it */}
        <rect x="-3000" y="-3000" width="6640" height={3000 + HORIZON} fill="url(#login-sky)" />
        <path
          d="M176 34h2v2h-2zM214 78h2v2h-2zM262 22h2.500v2.500h-2.500zM401 30h2v2h-2zM446 66h2.500v2.500h-2.500zM478 18h2v2h-2zM150 96h2v2h-2zM506 92h2v2h-2zM90 40h2v2h-2zM560 44h2.500v2.500h-2.500z"
          fill="#fff"
          className="ab-login-stars"
        />
        <ellipse cx="320" cy={HORIZON} rx="330" ry="120" fill="url(#login-dusk)" />
        <g fill="#fff">
          <path className="ab-login-cloud" opacity="0.2" d="M108 92a9 9 0 0 1 9-9h22a14 14 0 0 1 26-3 11 11 0 0 1 17 3h34a9 9 0 0 1 0 18H117a9 9 0 0 1-9-9z" />
          <path className="ab-login-cloud ab-login-cloud-2" opacity="0.26" d="M404 118a8 8 0 0 1 8-8h30a13 13 0 0 1 24-3 9 9 0 0 1 14 3h42a8 8 0 0 1 0 16H412a8 8 0 0 1-8-8z" />
          <path className="ab-login-cloud" opacity="0.32" d="M262 146a5 5 0 0 1 5-5h64a5 5 0 0 1 0 10h-64a5 5 0 0 1-5-5zM300 156a4 4 0 0 1 4-4h70a4 4 0 0 1 0 8h-70a4 4 0 0 1-4-4z" />
        </g>

        {/* Mountains: far to near, each with a lighter side and a shaded side */}
        <g>
          <path d="M-1500 180L-1436 108L-1363 174L-1266 97L-1191 181L-1082 97L-1003 183L-916 104L-851 178L-762 98L-677 184L-617 103L-545 178L-476 109L-420 182L-331 106L-236 182L-194 110L-131 181L-77 110L-5 179L69 105L125 174L202 106L256 181L318 151L410 178L464 111L536 183L618 101L683 175L739 106L788 179L841 101L901 180L977 108L1067 177L1138 108L1232 180L1282 108L1339 178L1398 105L1446 179L1532 106L1599 177L1646 108L1709 181L1762 109L1829 177L1899 105L1978 176L2045 109L2115 175L2184 110L2267 178L2267 198L-1500 198z" fill="#4E79EE" />
          <path d="M-1436 108L-1363 174L-1363 198L-1407 198L-1427 164L-1413 142zM-1266 97L-1191 181L-1191 198L-1234 198L-1256 160L-1240 135zM-1082 97L-1003 183L-1003 198L-1050 198L-1072 160L-1056 135zM-916 104L-851 178L-851 198L-886 198L-907 162L-892 140zM-762 98L-677 184L-677 198L-730 198L-752 160L-736 136zM-617 103L-545 178L-545 198L-587 198L-607 162L-592 139zM-476 109L-420 182L-420 198L-448 198L-467 164L-453 143zM-331 106L-236 182L-236 198L-302 198L-322 163L-307 141zM-194 110L-131 181L-131 198L-166 198L-185 165L-171 143zM-77 110L-5 179L-5 198L-49 198L-68 165L-54 143zM69 105L125 174L125 198L99 198L78 163L93 140zM202 106L256 181L256 198L231 198L211 163L226 141zM318 151L410 178L410 198L333 198L323 180L330 169zM464 111L410 178L410 198L436 198L455 165L441 144zM618 101L536 183L536 198L587 198L608 161L593 138zM739 106L683 175L683 198L710 198L730 163L715 141zM841 101L788 179L788 198L810 198L831 161L816 138zM977 108L901 180L901 198L948 198L968 164L954 142zM1138 108L1067 177L1067 198L1109 198L1129 164L1115 142zM1282 108L1232 180L1232 198L1253 198L1273 164L1259 142zM1398 105L1339 178L1339 198L1368 198L1389 163L1374 140zM1532 106L1446 179L1446 198L1503 198L1523 163L1508 141zM1646 108L1599 177L1599 198L1617 198L1637 164L1623 142zM1762 109L1709 181L1709 198L1734 198L1753 164L1739 143zM1899 105L1829 177L1829 198L1869 198L1890 163L1875 140zM2045 109L1978 176L1978 198L2017 198L2036 164L2022 143zM2184 110L2115 175L2115 198L2156 198L2175 165L2161 143z" fill="#7299FF" />
          <path d="M-1500 191L-1410 146L-1345 187L-1265 141L-1204 191L-1151 145L-1097 184L-1045 134L-990 192L-937 141L-895 184L-842 142L-806 187L-765 142L-702 186L-665 133L-610 191L-568 145L-523 187L-475 141L-414 190L-336 133L-267 187L-196 139L-148 193L-85 138L-32 186L17 133L88 193L164 134L223 188L275 157L315 194L379 160L426 194L511 139L570 188L640 134L707 191L756 138L825 189L871 139L910 193L964 136L1011 194L1061 140L1102 192L1177 136L1257 191L1309 139L1357 193L1437 139L1491 194L1561 146L1609 185L1658 147L1731 192L1800 146L1865 185L1922 133L1961 191L2017 137L2101 185L2158 146L2227 193L2227 198L-1500 198z" fill="#2F57CE" />
          <path d="M-1410 146L-1345 187L-1345 198L-1393 198L-1405 178L-1396 166zM-1265 141L-1204 191L-1204 198L-1247 198L-1259 176L-1250 163zM-1151 145L-1097 184L-1097 198L-1134 198L-1146 178L-1137 165zM-1045 134L-990 192L-990 198L-1025 198L-1039 174L-1028 158zM-937 141L-895 184L-895 198L-919 198L-931 176L-922 163zM-842 142L-806 187L-806 198L-824 198L-836 177L-827 163zM-765 142L-702 186L-702 198L-747 198L-759 177L-750 163zM-665 133L-610 191L-610 198L-644 198L-659 173L-648 158zM-568 145L-523 187L-523 198L-551 198L-563 178L-554 165zM-475 141L-414 190L-414 198L-457 198L-469 176L-460 163zM-336 133L-267 187L-267 198L-315 198L-330 173L-319 158zM-196 139L-148 193L-148 198L-177 198L-190 176L-181 161zM-85 138L-32 186L-32 198L-66 198L-79 175L-69 161zM17 133L88 193L88 198L38 198L23 173L34 158zM164 134L223 188L223 198L184 198L170 174L181 158zM275 157L315 194L315 198L288 198L279 182L286 173zM379 160L315 194L315 198L367 198L375 184L369 174zM511 139L426 194L426 198L492 198L505 176L496 161zM640 134L570 188L570 198L620 198L634 174L623 158zM756 138L707 191L707 198L737 198L750 175L740 161zM871 139L825 189L825 198L852 198L865 176L856 161zM964 136L910 193L910 198L944 198L958 174L948 160zM1061 140L1011 194L1011 198L1042 198L1055 176L1046 162zM1177 136L1102 192L1102 198L1157 198L1171 174L1161 160zM1309 139L1257 191L1257 198L1290 198L1303 176L1294 161zM1437 139L1357 193L1357 198L1418 198L1431 176L1422 161zM1561 146L1491 194L1491 198L1544 198L1556 178L1547 166zM1658 147L1609 185L1609 198L1642 198L1653 179L1645 166zM1800 146L1731 192L1731 198L1783 198L1795 178L1786 166zM1922 133L1865 185L1865 198L1901 198L1916 173L1905 158zM2017 137L1961 191L1961 198L1997 198L2011 175L2001 160zM2158 146L2101 185L2101 198L2141 198L2153 178L2144 166z" fill="#4470EA" />
          <path d="M-1500 191L-1455 173L-1420 197L-1373 163L-1321 189L-1276 161L-1237 193L-1198 159L-1147 190L-1121 160L-1084 190L-1040 159L-996 191L-962 171L-912 197L-860 164L-813 188L-778 170L-738 192L-686 163L-640 192L-585 160L-542 195L-487 166L-435 190L-390 169L-330 195L-279 164L-234 189L-203 168L-160 196L-115 159L-71 188L-31 172L8 196L46 173L93 193L149 166L204 193L241 170L275 196L335 192L382 194L417 174L465 188L494 165L533 197L564 169L598 197L630 171L670 197L711 171L746 197L798 166L842 192L871 171L905 194L933 160L969 189L1012 171L1043 193L1074 160L1118 189L1173 161L1221 189L1272 162L1335 191L1363 173L1407 192L1457 173L1511 195L1567 170L1612 196L1673 172L1718 194L1764 163L1814 193L1870 172L1925 189L1954 172L1990 197L2037 161L2092 189L2144 172L2200 195L2200 198L-1500 198z" fill="#1C3B9E" />
          <path d="M-1455 173L-1420 197L-1420 198L-1447 198L-1453 188L-1449 182zM-1373 163L-1321 189L-1321 198L-1362 198L-1369 185L-1364 176zM-1276 161L-1237 193L-1237 198L-1264 198L-1272 184L-1266 175zM-1198 159L-1147 190L-1147 198L-1186 198L-1194 183L-1188 174zM-1121 160L-1084 190L-1084 198L-1109 198L-1117 184L-1111 174zM-1040 159L-996 191L-996 198L-1028 198L-1036 183L-1030 174zM-962 171L-912 197L-912 198L-953 198L-959 188L-955 181zM-860 164L-813 188L-813 198L-849 198L-857 185L-851 177zM-778 170L-738 192L-738 198L-769 198L-775 187L-771 181zM-686 163L-640 192L-640 198L-675 198L-682 185L-677 176zM-585 160L-542 195L-542 198L-573 198L-581 184L-575 174zM-487 166L-435 190L-435 198L-477 198L-484 186L-479 178zM-390 169L-330 195L-330 198L-381 198L-387 187L-382 180zM-279 164L-234 189L-234 198L-268 198L-276 185L-270 177zM-203 168L-160 196L-160 198L-193 198L-200 187L-195 179zM-115 159L-71 188L-71 198L-103 198L-111 183L-105 174zM-31 172L8 196L8 198L-23 198L-28 188L-24 182zM46 173L93 193L93 198L54 198L48 188L52 182zM149 166L204 193L204 198L159 198L152 186L157 178zM241 170L275 196L275 198L250 198L244 187L248 181zM335 192L275 196L275 198L333 198L334 196L333 194zM417 174L382 194L382 198L409 198L415 189L411 183zM494 165L465 188L465 198L483 198L491 185L485 178zM564 169L533 197L533 198L555 198L561 187L556 180zM630 171L598 197L598 198L621 198L627 188L623 181zM711 171L670 197L670 198L702 198L708 188L704 181zM798 166L746 197L746 198L788 198L795 186L790 178zM871 171L842 192L842 198L862 198L868 188L864 181zM933 160L905 194L905 198L921 198L929 184L923 174zM1012 171L969 189L969 198L1003 198L1009 188L1005 181zM1074 160L1043 193L1043 198L1062 198L1070 184L1064 174zM1173 161L1118 189L1118 198L1161 198L1169 184L1163 175zM1272 162L1221 189L1221 198L1260 198L1268 184L1263 176zM1363 173L1335 191L1335 198L1355 198L1361 188L1357 182zM1457 173L1407 192L1407 198L1449 198L1455 188L1451 182zM1567 170L1511 195L1511 198L1558 198L1564 187L1560 181zM1673 172L1612 196L1612 198L1665 198L1670 188L1666 182zM1764 163L1718 194L1718 198L1753 198L1760 185L1755 176zM1870 172L1814 193L1814 198L1862 198L1867 188L1863 182zM1954 172L1925 189L1925 198L1946 198L1951 188L1947 182zM2037 161L1990 197L1990 198L2025 198L2033 184L2027 175zM2144 172L2092 189L2092 198L2136 198L2141 188L2137 182z" fill="#2A50C4" />
        </g>

        {/* Land and road */}
        <rect x="-3000" y={HORIZON} width="6640" height="800" fill="url(#login-land)" />
        <path data-part="fields" fill="#fff" opacity="0.035" />
        {Array.from({ length: PINES * 2 }, (_, n) => (
          <g key={n} data-pine="" visibility="hidden">
            <path fill="currentColor" d="M-2-6h4V0h-4zM0-100 13-70H7l13 26h-8l15 38h-54l15-38h-8L-7-70h-6z" />
            <path fill="#9DB9FF" opacity="0.13" d="M0-100 13-70H7l13 26h-8l15 38H4z" />
          </g>
        ))}
        <path d={`M320 ${HORIZON}L${seen(-296, NEAREST)}L${seen(296, NEAREST)}z`} fill="#0A0E1E" opacity="0.55" />
        <path d={`M320 ${HORIZON}L${seen(-284, NEAREST)}L${seen(284, NEAREST)}z`} fill="url(#login-tar)" />
        <path d={`M320 ${HORIZON}L${seen(-120, NEAREST)}L${seen(120, NEAREST)}z`} fill="url(#login-shine)" />
        <path
          d={`M320 ${HORIZON}L${seen(-262, NEAREST)}L${seen(-250, NEAREST)}zM320 ${HORIZON}L${seen(262, NEAREST)}L${seen(250, NEAREST)}z`}
          fill="#fff"
        />
        <path data-part="line" fill="#fff" opacity="0.85" />
        <path data-part="words" fill="#fff" />

        {/* Street lamps, with their light on the road */}
        {Array.from({ length: LAMPS * 2 }, (_, n) => (
          <g key={n} data-lamp="" visibility="hidden">
            <ellipse cx="17" cy="1" rx="30" ry="5" fill="url(#login-bulb)" opacity="0.5" />
            <path fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" d="M0 0V-84Q0-96 12-96H15" />
            <path fill="currentColor" d="M-2 0h4l-.7-9h-2.600zM13-98.500h9q2 0 2 2.500H13z" />
            <circle cx="18.5" cy="-94" r="17" fill="url(#login-bulb)" />
            <path fill="#FFF3D6" d="M14.5-96h8.500q-.6 2.6-4.3 2.600t-4.2-2.600z" />
          </g>
        ))}
      </svg>
    </div>
  );
}
