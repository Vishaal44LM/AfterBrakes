/** Room kept between the card and the keyboard: the same as the phone leaves, and enough for its bar of arrows above the keys. */
const ROOM = 72;
/** On the first tap: an iPhone's keyboard with its bar of arrows takes this much of the screen, and its own slide leaves this gap. */
const KEYBOARD_SHARE = 0.45;
const GAP = 56;
/** The keyboard comes up in this time, fast at first and then slowing down. The page moves the same way, so it is never overtaken. */
const SLIDE_MS = 280;

/**
 * Phones slide the page up when the keyboard would cover the box being typed in. In an iPhone's Home Screen app that doesn't happen
 * the first time after opening, so the box is ready for typing but hidden behind the keyboard. For that first tap the page slides
 * along with the keyboard, as the phone itself does later. After that this only looks, and slides if the box really is covered.
 */
export function keepAboveKeyboard(card: () => HTMLElement | null) {
  const view = window.visualViewport;
  if (!view || !window.matchMedia('(pointer: coarse)').matches) return () => {};
  const page = document.documentElement;
  const fromHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let lifted = false;
  let guessed = false; // lifted before the phone said where its keyboard is
  let wanted = 0; // where the bottom of the card should end up after a guess
  let frame = 0;
  let first = true; // the keyboard hasn't been open yet: the one time the phone leaves the slide to us
  let since = 0;
  let touchedAt = -1e9;
  let reports = false; // this phone has told us about its keyboard before, so there is no need to guess
  let tapped = false; // the box was opened by a finger, and only then does an iPhone bring up its keyboard
  let timers: number[] = [];

  const typingIn = () => (document.activeElement instanceof HTMLInputElement && card()?.contains(document.activeElement) ? document.activeElement : null);
  const later = (run: () => void, ms: number) => timers.push(window.setTimeout(run, ms));
  const forget = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  };

  const goDown = () => {
    cancelAnimationFrame(frame);
    window.scrollTo({ top: 0, behavior: lifted ? 'smooth' : 'instant' });
    if (!lifted) return;
    lifted = false;
    guessed = false;
    page.classList.remove('ab-lifted');
    later(() => { if (!lifted) page.style.removeProperty('--ab-keyboard-room'); }, 400);
  };

  const slideTo = (top: number) => {
    cancelAnimationFrame(frame);
    lifted = true;
    page.classList.add('ab-lifted');
    page.style.setProperty('--ab-keyboard-room', `${Math.ceil(top) + 120}px`); // gives the page something to slide into
    const from = window.scrollY;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo({ top, behavior: 'instant' });
      return;
    }
    const started = performance.now();
    const move = () => {
      const t = Math.min(1, (performance.now() - started) / SLIDE_MS);
      window.scrollTo({ top: from + (top - from) * (1 - (1 - t) ** 3), behavior: 'instant' });
      if (t < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
  };

  const look = () => {
    const box = typingIn();
    const whole = card();
    if (!box || !whole || view.scale > 1.05) return;
    const age = performance.now() - since;
    if (guessed && lifted) {
      // While the keyboard is moving, an iPhone reports sizes that aren't true yet, so the slide is never changed halfway.
      if (age < 450) return;
      guessed = false;
      // Only a clear miss is put right, such as when the phone slid the page as well.
      const miss = whole.getBoundingClientRect().bottom - view.offsetTop - wanted;
      if (Math.abs(miss) > 40) {
        const top = window.scrollY + miss;
        if (top < 24) goDown();
        else slideTo(top);
        return;
      }
    }
    const edge = view.offsetTop + view.height;
    // Some versions shrink `innerHeight` with the keyboard too, so it is measured against the whole screen.
    const full = Math.max(window.innerHeight, page.clientHeight, fromHomeScreen && window.matchMedia('(orientation: portrait)').matches ? screen.height : 0);
    if (full - view.height < 120) {
      // No keyboard. Right after opening, an iPhone may not report the one it has just brought up: only in the moment after a tap,
      // and only on a phone that has never reported one, it is taken to be there, covering a little under half the screen.
      // At any other time it has closed, even if the box still has the cursor, as after filling in or sending the code.
      if (!fromHomeScreen || !tapped || reports || age > 1500) {
        if (lifted) goDown();
        return;
      }
      if (lifted || (!first && age < 480)) return; // later on the phone slides by itself, so give it time to
      const keys = full * (1 - KEYBOARD_SHARE);
      if (box.getBoundingClientRect().bottom + 8 <= keys) return;
      const { top, bottom } = whole.getBoundingClientRect();
      const lift = Math.min(bottom + GAP - keys, top - 60);
      if (lift <= 0) return;
      guessed = true;
      wanted = bottom - lift;
      slideTo(window.scrollY + lift);
      return;
    }
    reports = true;
    if (box.getBoundingClientRect().bottom + 8 <= edge) return;
    const up = Math.min(whole.getBoundingClientRect().bottom + ROOM - edge, whole.getBoundingClientRect().top - view.offsetTop - 60);
    if (up <= 0) return;
    slideTo(window.scrollY + up);
  };

  const onFocus = (e?: FocusEvent) => {
    if (!typingIn()) return;
    since = performance.now();
    // Going straight from the email box to the code box, the keyboard stays as it was.
    tapped = since - touchedAt < 1000 || (tapped && e?.relatedTarget instanceof HTMLInputElement);
    forget();
    if (first && !lifted) look(); // at once, so the page leaves together with the keyboard
    [300, 500, 900].forEach((ms) => later(look, ms));
  };
  // A box that already has the cursor gets no new focus when it is tapped, but the keyboard opens all the same.
  const onTouch = (e: TouchEvent) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    touchedAt = performance.now();
    if (e.target === document.activeElement) onFocus();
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
      first = false;
      goDown();
    }, 120);
  };

  document.addEventListener('touchend', onTouch, { passive: true });
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', onBlur);
  view.addEventListener('resize', onView);
  return () => {
    forget();
    cancelAnimationFrame(frame);
    page.classList.remove('ab-lifted');
    page.style.removeProperty('--ab-keyboard-room');
    document.removeEventListener('touchend', onTouch);
    document.removeEventListener('focusin', onFocus);
    document.removeEventListener('focusout', onBlur);
    view.removeEventListener('resize', onView);
  };
}
