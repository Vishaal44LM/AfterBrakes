import { useEffect } from 'react';
import { keepRoom, returnRoom } from '../../utils/typingRoom';

const NOT_TYPED = new Set(['file', 'checkbox', 'radio', 'range', 'date', 'time', 'month', 'button', 'submit', 'reset', 'image', 'color', 'hidden']);

/** A field that opens the keyboard. The login page looks after its own. */
function typedField(target: EventTarget | null): HTMLInputElement | HTMLTextAreaElement | null {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return null;
  if (target instanceof HTMLInputElement && NOT_TYPED.has(target.type)) return null;
  if (target.readOnly || target.disabled || target.closest('.ab-login-page')) return null;
  return target;
}

/** The field straight after this one, unless a photo or a dropdown comes first. */
function nextField(field: HTMLElement) {
  const group = field.closest('[role="dialog"], form, .fixed') ?? document.getElementById('root');
  const all = Array.from(group?.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea') ?? []);
  const next = all.slice(all.indexOf(field) + 1).find((item) => !(item as HTMLInputElement).disabled);
  return next && next.getClientRects().length > 0 ? typedField(next) : null;
}

/** A chat box or a single search box sends with the return key. */
const sendsItself = (field: HTMLInputElement | HTMLTextAreaElement) =>
  Boolean(field.form) && field.form!.querySelectorAll('input:not([type="hidden"]), select, textarea').length === 1;

/**
 * Makes every field in the app behave the same: the keyboard's own key says Next or Done and does it, the bar at the bottom of a
 * form steps aside while the keyboard is up (`ab-typing` in index.css), and a filled field opens with the cursor after its text.
 */
export default function FieldComfort() {
  useEffect(() => {
    const root = document.documentElement;
    const view = window.visualViewport;
    const byTouch = window.matchMedia('(pointer: coarse)');
    let field: HTMLInputElement | HTMLTextAreaElement | null = null;
    let keyboardSeen = false;
    let tallest = window.innerHeight;
    let width = window.innerWidth;
    let timer = 0;

    const keyboardUp = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        tallest = window.innerHeight;
      }
      tallest = Math.max(tallest, window.innerHeight);
      return Boolean(view) && view!.scale < 1.05 && tallest - view!.height > 140;
    };
    const show = (typing: boolean) => {
      root.classList.toggle('ab-typing', typing);
      if (typing) keepRoom();
      else returnRoom();
    };

    const nameKey = (target: HTMLInputElement | HTMLTextAreaElement) => {
      if (target instanceof HTMLTextAreaElement || (target.enterKeyHint && !target.dataset.key)) return;
      target.dataset.key = 'auto';
      target.enterKeyHint = sendsItself(target) ? 'send' : nextField(target) ? 'next' : 'done';
    };

    const onPress = (e: PointerEvent) => {
      const target = typedField(e.target);
      if (target) nameKey(target);
    };

    const onFocus = (e: FocusEvent) => {
      const target = typedField(e.target);
      if (!target) return;
      field = target;
      nameKey(target);
      // iPhones put the cursor before the text when the tap lands left of it
      window.setTimeout(() => {
        if (document.activeElement !== target || !target.value) return;
        try {
          if (target.selectionStart === 0 && target.selectionEnd === 0) target.setSelectionRange(target.value.length, target.value.length);
        } catch { /* number and email fields have no cursor to read */ }
      }, 60);
      window.clearTimeout(timer);
      if (!byTouch.matches) return;
      keyboardSeen = keyboardUp();
      show(true);
      // No keyboard on screen, such as a tablet with its own keys: give the bar back
      timer = window.setTimeout(() => { if (!keyboardUp()) show(false); }, 1200);
    };

    const onBlur = () => {
      field = null;
      window.clearTimeout(timer);
      // Moving straight to another field keeps the bar away
      timer = window.setTimeout(() => { if (!field) show(false); }, 120);
    };

    // Android's back button closes the keyboard but leaves the field chosen
    const onResize = () => {
      const up = keyboardUp();
      if (!field || !byTouch.matches) return;
      if (up) {
        keyboardSeen = true;
        show(true);
      } else if (keyboardSeen) {
        keyboardSeen = false;
        show(false);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing) return;
      const target = typedField(e.target);
      if (!target || target instanceof HTMLTextAreaElement || sendsItself(target)) return;
      e.preventDefault();
      const next = nextField(target);
      if (next) next.focus();
      else target.blur();
    };

    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('keydown', onKey);
    view?.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('keydown', onKey);
      view?.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
      show(false);
    };
  }, []);

  return null;
}
