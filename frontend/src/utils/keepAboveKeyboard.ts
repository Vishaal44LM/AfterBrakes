/** How far down the screen an open keyboard starts, with the bar of arrows above its keys, before the phone has told us. */
const IPHONE_APP = 0.55;
const IPHONE_TAB = 0.43; // Safari also keeps its address above the keyboard, and its page starts below the clock
const OTHER = 0.52;
/** Room left between the card and that edge. */
const GAP = 56;
/** The card never goes higher than this, clear of the clock. */
const TOP = 64;
/** An iPhone's keyboard comes up like a soft spring. The first time, the card moves on the same curve. */
const SPRING = 0.0224;
/** After that the keyboard comes without its pause, so the card can leave right away and take longer: as gentle as it can be without
    the keyboard catching up with it. */
const SOFT_SPRING = 0.0162;
const SOFT_UP_MS = 640;
/** The keyboard sets off this long after the box gets its cursor. */
const WAIT_MS = 30;
const UP_MS = 420;
/** Nothing is in a hurry on the way down: it eases off, and settles like the pop-ups in the app. */
const DOWN_MS = 680;
const DOWN_EASE = 'cubic-bezier(0.33, 0, 0.12, 1)';

const spring = (ms: number, w: number) => 1 - (1 + w * ms) * Math.exp(-w * ms);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lifts the login card clear of the keyboard. The page itself never scrolls: only the card moves, on the graphics chip, while the
 * scene behind it stands still.
 *
 * Phones scroll the page themselves when the keyboard would cover the box being typed in. They look where the box is right after it
 * gets the cursor, so by then it already is where it will end up, and there is nothing left for them to do. The glide from the old
 * place starts just before the next picture is drawn, so nobody sees that.
 */
export function keepAboveKeyboard(card: () => HTMLElement | null) {
  const view = window.visualViewport;
  if (!view || !window.matchMedia('(pointer: coarse)').matches) return () => {};
  const page = document.documentElement;
  const fromHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const iPhone = 'standalone' in navigator;
  let lift = 0;
  let first = true; // the keyboard hasn't been up yet since the page opened
  let glide: Animation | null = null;
  let frame = 0;
  let since = 0;
  let touchedAt = -1e9;
  let tapped = false; // opened by a finger, and only then does an iPhone bring up its keyboard
  let seen = false; // this phone has told us about its keyboard
  let timers: number[] = [];

  const typingIn = () => (document.activeElement instanceof HTMLInputElement && card()?.contains(document.activeElement) ? document.activeElement : null);
  const later = (run: () => void, ms: number) => timers.push(window.setTimeout(run, ms));
  const forget = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  };
  const upright = () => window.matchMedia('(orientation: portrait)').matches;
  const fullHeight = () => Math.max(window.innerHeight, page.clientHeight, fromHomeScreen && upright() ? screen.height : 0);
  /** How far the card is from its lifted place right now, also halfway through a glide. */
  const offset = (el: HTMLElement) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;

  const moveTo = (next: number) => {
    const el = card()?.parentElement;
    if (!el || next === lift) return;
    const from = offset(el);
    glide?.cancel();
    glide = null;
    cancelAnimationFrame(frame);
    lift = next;
    const place = (y: number) => { el.style.transform = y ? `translate3d(0, ${-y}px, 0)` : ''; };
    const soft = !first;
    if (next) first = false;
    if (calm()) {
      place(next);
      page.classList.toggle('ab-lifted', next > 0);
      return;
    }
    place(next || -from); // only on the way up does the phone look where the card will be
    // An iPhone draws the cursor itself, at the place the box is going to. It waits until the box is there.
    page.classList.add('ab-gliding');
    const ms = !next ? DOWN_MS : soft ? SOFT_UP_MS : UP_MS;
    const wait = next && !soft ? WAIT_MS : 0;
    let asked = 0;
    let last = 0;
    const go = (now: number) => {
      if (!asked) {
        asked = last = now;
        place(-from); // the phone has had its look, so the card stands where it was until it sets off
      }
      const gap = now - last;
      last = now;
      // The first time, an iPhone stands still for a moment to load its keyboard. The card sets off after that, with the keyboard,
      // instead of leaping to catch up.
      if (now - asked < wait || gap > 40) {
        frame = requestAnimationFrame(go);
        return;
      }
      place(next);
      page.classList.toggle('ab-lifted', next > 0); // the painted words leave together with the card
      const at = (y: number) => ({ transform: `translate3d(0, ${y}px, 0)` });
      const steps = 20;
      const run = next
        ? el.animate(
            Array.from({ length: steps + 1 }, (_, i) => at(from + (-next - from) * (i === steps ? 1 : spring((i / steps) * ms, soft ? SOFT_SPRING : SPRING)))),
            { duration: ms },
          )
        : el.animate([at(from), at(0)], { duration: ms, easing: DOWN_EASE });
      glide = run;
      run.onfinish = () => {
        if (glide !== run) return;
        glide = null;
        page.classList.remove('ab-gliding');
      };
    };
    frame = requestAnimationFrame(go);
  };

  /** The lift that puts the card just above a keyboard starting at `edge`. */
  const liftFor = (edge: number) => {
    const el = card();
    if (!el) return 0;
    const box = el.getBoundingClientRect();
    const moved = offset(el.parentElement!);
    const top = box.top - moved;
    const bottom = box.bottom - moved;
    return Math.max(0, Math.round(Math.min(bottom + GAP - edge, top - TOP)));
  };

  const guess = () => {
    if (!iPhone) return fullHeight() * OTHER;
    return Math.max(window.innerHeight, screen.height) * (fromHomeScreen ? IPHONE_APP : IPHONE_TAB);
  };

  /** After the first glide this only steps in when the keyboard has closed, or really covers the box. Small corrections look like a wobble. */
  const look = () => {
    const box = typingIn();
    if (!box || view.scale > 1.05) return;
    const open = fullHeight() - view.height >= 120;
    if (!open) {
      const age = performance.now() - since;
      // An iPhone doesn't always report the keyboard of an app that was just opened, so there the card stays up until the box is left.
      if (lift && age > 850 && (seen || !fromHomeScreen || !tapped)) moveTo(0);
      return;
    }
    seen = true;
    const el = card()!.parentElement!;
    const bottom = box.getBoundingClientRect().bottom - offset(el) - lift;
    if (!lift || bottom + 8 > view.height) moveTo(Math.max(lift, liftFor(view.height)));
  };

  const onFocus = (e?: FocusEvent) => {
    if (!typingIn()) return;
    since = performance.now();
    // Going straight from the email box to the code box, the keyboard stays as it was.
    tapped = since - touchedAt < 1000 || (tapped && e?.relatedTarget instanceof HTMLInputElement);
    forget();
    if (!lift && tapped && view.scale <= 1.05) moveTo(liftFor(guess()));
    [450, 900, 1400].forEach((ms) => later(look, ms));
  };
  const onTouch = (e: TouchEvent) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    touchedAt = performance.now();
    // A box that already has the cursor gets no new focus when it is tapped, but the keyboard opens all the same. Not at once:
    // the tap is still on its way, and would miss a card that has already moved.
    if (e.target === document.activeElement) later(() => { if (!lift) onFocus(); }, 350);
  };
  const onClick = (e: MouseEvent) => {
    if (e.target === document.activeElement && !lift && performance.now() - touchedAt < 1000) onFocus();
  };
  const onView = () => {
    if (typingIn()) later(look, 60);
  };
  // Back to where it was once the keyboard closes. Going from the email to the code keeps it open.
  const onBlur = () => {
    later(() => {
      if (typingIn()) return;
      forget();
      tapped = false;
      moveTo(0);
    }, 60);
  };
  // There is nothing to scroll to here. Should a phone do it anyway, the page goes straight back.
  const onScroll = () => {
    if (window.scrollY && view.scale <= 1.05) window.scrollTo({ top: 0, behavior: 'instant' });
  };

  document.addEventListener('touchend', onTouch, { passive: true });
  document.addEventListener('click', onClick);
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', onBlur);
  window.addEventListener('scroll', onScroll, { passive: true });
  view.addEventListener('resize', onView);
  return () => {
    forget();
    cancelAnimationFrame(frame);
    glide?.cancel();
    page.classList.remove('ab-lifted', 'ab-gliding');
    document.removeEventListener('touchend', onTouch);
    document.removeEventListener('click', onClick);
    document.removeEventListener('focusin', onFocus);
    document.removeEventListener('focusout', onBlur);
    window.removeEventListener('scroll', onScroll);
    view.removeEventListener('resize', onView);
  };
}
