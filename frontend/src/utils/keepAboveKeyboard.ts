/** Room kept between the card and the keyboard: the same as the phone leaves, and enough for its bar of arrows above the keys. */
const ROOM = 72;
const HEIGHT_KEY = 'ab_keyboard_height';

/** How much of the screen this phone's keyboard took last time, so the first slide after opening stops in exactly the right place. */
function lastShare() {
  try {
    const share = Number(localStorage.getItem(HEIGHT_KEY));
    return share > 0.25 && share < 0.6 ? share : 0.45;
  } catch {
    return 0.45;
  }
}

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
  let goal = 0;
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
    window.scrollTo({ top: 0, behavior: lifted ? 'smooth' : 'instant' });
    if (!lifted) return;
    lifted = false;
    guessed = false;
    page.classList.remove('ab-lifted');
    later(() => { if (!lifted) page.style.removeProperty('--ab-keyboard-room'); }, 400);
  };

  const slideTo = (top: number) => {
    if (lifted && Math.abs(top - goal) < 2) return; // already on its way there
    lifted = true;
    goal = top;
    page.classList.add('ab-lifted');
    page.style.setProperty('--ab-keyboard-room', `${Math.ceil(top)}px`); // gives the page something to slide into
    window.scrollTo({ top, behavior: 'smooth' });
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
      if (lifted || (!first && age < 480)) return; // later on the phone slides by itself, so give it time to
      guessed = true;
      edge = full * (1 - lastShare());
    } else {
      reports = true;
      if (window.innerWidth < window.innerHeight * 1.2 && document.activeElement?.id === 'email') {
        try { localStorage.setItem(HEIGHT_KEY, ((full - view.height) / full).toFixed(3)); } catch {}
      }
      if (guessed && lifted) {
        // Now the real place is known: settle there if the guess was off.
        guessed = false;
        if (box.getBoundingClientRect().bottom + window.scrollY + 8 <= edge) return goDown(); // the phone slid by itself after all
        const { top, bottom } = whole.getBoundingClientRect();
        const left = window.scrollY - goal; // how much of the slide is still to come
        const off = Math.min(bottom + left + ROOM - edge, top + left - view.offsetTop - 60);
        if (Math.abs(off) > 12) slideTo(Math.max(0, goal + off));
        return;
      }
    }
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
    [40, 300, 500, 900].forEach((ms) => later(look, ms));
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
    page.classList.remove('ab-lifted');
    page.style.removeProperty('--ab-keyboard-room');
    document.removeEventListener('touchend', onTouch);
    document.removeEventListener('focusin', onFocus);
    document.removeEventListener('focusout', onBlur);
    view.removeEventListener('resize', onView);
  };
}
