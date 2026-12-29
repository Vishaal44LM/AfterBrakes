/** Room kept between the card and the keyboard: the same as the phone leaves, and enough for its bar of arrows above the keys. */
const ROOM = 72;

/**
 * Phones slide the page up when the keyboard would cover the box being typed in. In an iPhone's Home Screen app that doesn't happen
 * the first time after opening, so the box is ready for typing but hidden behind the keyboard. This looks once the keyboard is
 * up, and slides the page only if the box really is covered. When the phone has done it, nothing happens here.
 */
export function keepAboveKeyboard(card: () => HTMLElement | null) {
  const view = window.visualViewport;
  if (!view || !window.matchMedia('(pointer: coarse)').matches) return () => {};
  const page = document.documentElement;
  const fromHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  let lifted = false;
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
    window.scrollTo({ top: 0, behavior: lifted ? 'smooth' : 'instant' });
    if (!lifted) return;
    lifted = false;
    page.classList.remove('ab-lifted');
    later(() => { if (!lifted) page.style.removeProperty('--ab-keyboard-room'); }, 400);
  };

  const look = () => {
    const box = typingIn();
    const whole = card();
    if (!box || !whole || view.scale > 1.05) return;
    let edge = view.offsetTop + view.height;
    // Some versions shrink `innerHeight` with the keyboard too, so it is measured against the whole screen.
    const full = Math.max(window.innerHeight, page.clientHeight, fromHomeScreen && window.matchMedia('(orientation: portrait)').matches ? screen.height : 0);
    if (full - view.height < 120) {
      // No keyboard. Right after opening, an iPhone may not report the one it has just brought up: only in the moment after a tap,
      // and only on a phone that has never reported one, it is taken to be there, covering a little under half the screen.
      // At any other time it has closed, even if the box still has the cursor, as after filling in or sending the code.
      const age = performance.now() - since;
      if (!fromHomeScreen || !tapped || reports || age > 1500) {
        if (lifted) goDown();
        return;
      }
      if (age < 480) return;
      edge = view.offsetTop + full * 0.55;
    } else {
      reports = true;
    }
    if (box.getBoundingClientRect().bottom + 8 <= edge) return;
    const up = Math.min(whole.getBoundingClientRect().bottom + ROOM - edge, whole.getBoundingClientRect().top - view.offsetTop - 60);
    if (up <= 0) return;
    lifted = true;
    page.classList.add('ab-lifted');
    page.style.setProperty('--ab-keyboard-room', `${Math.ceil(window.scrollY + up)}px`); // gives the page something to slide into
    window.scrollTo({ top: window.scrollY + up, behavior: 'smooth' });
  };

  const onFocus = (e?: FocusEvent) => {
    if (!typingIn()) return;
    since = performance.now();
    // Going straight from the email box to the code box, the keyboard stays as it was.
    tapped = since - touchedAt < 1000 || (tapped && e?.relatedTarget instanceof HTMLInputElement);
    forget();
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
      goDown();
    }, 120);
  };

  document.addEventListener('touchend', onTouch, { passive: true });
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', onBlur);
  view.addEventListener('resize', onView);
  return () => {
    forget();
    page.classList.remove('ab-lifted');
    page.style.removeProperty('--ab-keyboard-room');
    document.removeEventListener('touchend', onTouch);
    document.removeEventListener('focusin', onFocus);
    document.removeEventListener('focusout', onBlur);
    view.removeEventListener('resize', onView);
  };
}
