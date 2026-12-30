import { keepAboveKeyboard } from '../../utils/keepAboveKeyboard';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { setPageThemeColor } from '../../utils/themeColor';

// A small driving scene, 640 x 844. Things on the ground sit at x (from the middle of the road) and d (distance ahead),
// and `seen` puts them on screen. Moving the camera along the road moves everything together.
const HORIZON = 196;
const SKY = '#1A3DAA';
// "START HERE" as painted on the road, in x and d.
const WORDS =
  'M-161 557.3L-171.1 558.6L-179.7 562.4L-186.8 568.8L-192.4 577.7L-196.6 589.5L-199.6 604.2L-201.4 622L-202 642.8L-202 672.2L-170.6 672.2L-170.6 634.7L-170.5 629.7L-170.2 625.4L-169.6 621.6L-168.9 618.4L-167.9 615.8L-166.6 614L-165 612.9L-163.1 612.5L-161.1 612.8L-159.4 613.7L-158.1 615.2L-157.1 617.3L-156.3 620L-155.8 623.6L-155.5 627.9L-155.4 633L-155.5 639.6L-155.8 645.6L-156.2 651.1L-156.8 656.1L-157.7 660.6L-158.8 665.1L-160.2 669.5L-161.9 673.8L-163.8 678.2L-166.1 682.9L-168.8 688L-171.7 693.5L-186 719L-193 733.8L-198 749.5L-201 766.3L-202 784.1L-201.4 802.2L-199.6 817.9L-196.7 831.4L-192.6 842.6L-187.3 851.4L-181 857.7L-173.7 861.5L-165.2 862.7L-155.1 861.4L-146.6 857.2L-139.6 850.4L-134.2 840.7L-130.2 828.3L-127.3 813L-125.6 794.9L-125 773.9L-157.4 773.9L-157.4 794.5L-157.5 797.4L-157.8 800L-158.4 802.2L-159.2 804.1L-160.2 805.6L-161.4 806.6L-162.7 807.3L-164.2 807.5L-166 807.2L-167.5 806.5L-168.8 805.2L-169.8 803.5L-170.6 801.3L-171.1 798.9L-171.5 796.2L-171.6 793.2L-171.4 790L-171.1 786.6L-170.5 783.1L-169.8 779.5L-168.6 775.7L-167.1 771.7L-165.1 767.3L-162.6 762.7L-144.3 729.4L-141.6 724.4L-139 719.3L-136.5 714L-134.2 708.6L-132 702.8L-130 696.7L-128.3 690L-126.8 683L-125.5 675.3L-124.7 666.8L-124.1 657.5L-124 647.4L-124.5 627.5L-126 609.8L-128.6 594.3L-132.2 581.2L-137.1 570.7L-143.6 563.3L-151.5 558.8L-161 557.3zM-99.8 560L-99.8 802.4L-118.6 802.4L-118.6 860L-49.1 860L-49.1 802.4L-68 802.4L-68 560zM-44.6 560L-29.2 860L24.7 860L39.8 560L9.7 560L7.5 608.4L-11.7 608.4L-13.7 560zM-9.4 656.3L5 656.3L-1.9 808.9L-3.4 808.9zM49.5 560L49.5 860L98.3 860L104 859.3L109 857.4L113.2 854.1L116.7 849.5L119.6 843.8L121.9 836.9L123.8 829.1L125.1 820.2L126 810.4L126.7 799.7L127.1 788.3L127.2 776L127 764.3L126.4 753.9L125.4 744.7L123.9 736.8L121.9 730L119.2 724.4L115.7 719.9L111.5 716.5L115 714.5L117.9 711.5L120.2 707.5L122 702.4L123.3 696.4L124.3 689.6L124.9 682L125 673.5L125 560L93.7 560L93.7 677.4L93.5 683.4L93 688.1L92.1 691.5L90.9 693.7L89.2 695.1L87.1 696.1L84.6 696.7L81.7 696.9L81.7 560zM81.9 748.9L89.6 748.9L92.4 750.6L94.5 755.6L95.7 764.1L96.1 776L96.1 784L95.8 790.5L95.3 795.5L94.7 799L93.8 801.4L92.6 803.1L91.1 804.1L89.3 804.4L81.9 804.4zM151.3 560L151.3 802.4L132.5 802.4L132.5 860L202 860L202 802.4L183.1 802.4L183.1 560zM-202 170L-202 470L-162.4 470L-162.4 362.8L-143.6 362.8L-143.6 470L-103.9 470L-103.9 170L-143.6 170L-143.6 306L-162.4 306L-162.4 170zM-86.3 170L-86.3 470L-6.6 470L-6.6 412L-45.7 412L-45.7 353.6L-8.2 353.6L-8.2 297.2L-45.7 297.2L-45.7 228.5L-4 228.5L-4 170zM9.2 170L9.2 470L70.3 470L77.5 469.3L83.7 467.4L89 464.1L93.4 459.5L97 453.8L99.9 446.9L102.2 439.1L103.9 430.2L105.1 420.4L105.9 409.7L106.4 398.3L106.5 386L106.3 374.3L105.5 363.9L104.2 354.7L102.4 346.8L99.9 340L96.5 334.4L92.1 329.9L86.8 326.5L91.2 324.5L94.8 321.5L97.8 317.5L100 312.4L101.7 306.4L102.9 299.6L103.6 292L103.8 283.5L103.8 170L64.5 170L64.5 287.4L64.3 293.4L63.6 298.1L62.5 301.5L61 303.7L58.9 305.1L56.3 306.1L53.2 306.7L49.5 306.9L49.5 170zM49.7 358.9L59.3 358.9L62.9 360.6L65.5 365.6L67.1 374.1L67.6 386L67.5 394L67.1 400.5L66.6 405.5L65.8 409L64.7 411.4L63.2 413.1L61.3 414.1L59 414.4L49.7 414.4zM119.7 170L119.7 470L199.4 470L199.4 412L160.2 412L160.2 353.6L197.8 353.6L197.8 297.2L160.2 297.2L160.2 228.5L202 228.5L202 170z';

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
  const painted = useRef<SVGSVGElement>(null);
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
    const stopKeeping = keepAboveKeyboard(() => document.querySelector('.ab-login-page form'));
    document.addEventListener('touchstart', down, { passive: true });
    document.addEventListener('touchmove', hold, { passive: false });
    return () => {
      document.documentElement.classList.remove('ab-login');
      setPageThemeColor(null);
      window.removeEventListener('resize', fill);
      document.documentElement.style.removeProperty('--ab-login-height');
      document.documentElement.style.removeProperty('--ab-login-missing');
      document.removeEventListener('touchstart', down);
      document.removeEventListener('touchmove', hold);
      stopKeeping();
    };
  }, []);

  useLayoutEffect(() => {
    const svg = scene.current;
    const paint = painted.current?.querySelector('path');
    if (!svg || !paint) return;
    const part = (name: string) => svg.querySelector(`[data-part="${name}"]`)!;
    const parts = { words: paint, line: part('line'), fields: part('fields') };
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
    <div aria-hidden="true" className="startup-scene pointer-events-none absolute inset-0 select-none overflow-hidden">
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
      {/* The words are their own layer, so they can fade without the whole scene being drawn again */}
      <svg ref={painted} className="ab-login-road ab-login-words" viewBox="0 0 640 844">
        <path data-part="words" fill="#fff" />
      </svg>
    </div>
  );
}
