import { useEffect, useRef } from 'react';
import logo from '../../assets/logo-small.webp?inline'; // the real logo, cut to exactly this size so it stays sharp
import AfterBrakesWordmark from '../common/AfterBrakesWordmark';

const HOLD = 1500;

/** How far each letter of the name reaches, in pixels from its start. */
function letterEnds(name: HTMLElement) {
  const left = name.getBoundingClientRect().left;
  const ends: number[] = [];
  const walk = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    for (let i = 0; i < (node.textContent ?? '').length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      ends.push(range.getBoundingClientRect().right - left);
    }
  }
  return ends;
}

/**
 * Types "After Brakes" after "Welcome to", in turn with the logo. Both are always there and are only uncovered up to the
 * cursor, so nothing jumps, resizes or flickers. Rests on the full name while someone fills in the form.
 */
export default function TypedName() {
  const nameRef = useRef<HTMLSpanElement>(null);
  const logoRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const name = nameRef.current, mark = logoRef.current, cursor = cursorRef.current;
    if (!name || !mark || !cursor) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let timer = 0;

    const uncover = (el: HTMLElement, x: number, ms: number, ease: string) => {
      el.style.transition = ms ? `clip-path ${ms}ms ${ease}` : 'none';
      el.style.clipPath = `inset(-6px ${el.offsetWidth - x}px -6px -4px)`;
    };
    const moveCursor = (x: number, ms: number, ease: string) => {
      cursor.style.transition = ms ? `transform ${ms}ms ${ease}, opacity 200ms` : 'opacity 200ms';
      cursor.style.transform = `translate3d(${x + 3}px, 0, 0)`;
    };
    const both = (el: HTMLElement, x: number, ms: number, ease: string) => {
      uncover(el, x, ms, ease);
      moveCursor(x, ms, ease);
    };
    const wait = (ms: number, then: () => void) => {
      timer = window.setTimeout(then, ms);
    };
    const blink = (on: boolean) => cursor.classList.toggle('ab-caret', on);

    const typeName = () => {
      const ends = letterEnds(name);
      ends[ends.length - 1] = name.offsetWidth + 3; // the last letter leans out a little
      blink(false);
      const letter = (i: number) => {
        both(name, ends[i], 90, 'ease-out');
        if (i < ends.length - 1) wait(i === 4 ? 190 : 95 + ((i * 37) % 40), () => letter(i + 1));
        else wait(140, () => { blink(true); wait(HOLD, clearName); });
      };
      letter(0);
    };
    const clearName = () => {
      blink(false);
      both(name, -4, 420, 'cubic-bezier(0.5, 0, 0.2, 1)');
      wait(520, showLogo);
    };
    const showLogo = () => {
      both(mark, mark.offsetWidth, 420, 'cubic-bezier(0.3, 0, 0.2, 1)');
      wait(420, () => { blink(true); wait(HOLD, clearLogo); });
    };
    const clearLogo = () => {
      blink(false);
      both(mark, -4, 320, 'cubic-bezier(0.5, 0, 0.2, 1)');
      wait(460, typeName);
    };

    const start = () => {
      window.clearTimeout(timer);
      uncover(name, -4, 0, '');
      uncover(mark, -4, 0, '');
      moveCursor(-4, 0, '');
      cursor.style.opacity = '1';
      blink(true);
      wait(450, typeName);
    };
    const showName = () => {
      window.clearTimeout(timer);
      blink(false);
      cursor.style.transition = 'opacity 200ms';
      cursor.style.opacity = '0';
      uncover(mark, -4, 160, 'ease-out');
      uncover(name, name.offsetWidth + 3, 260, 'ease-out');
    };

    if (calm) {
      showName();
      return;
    }
    const rest = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement) showName();
    };
    // Back from the form: carry on from the name that is on show.
    const clearSoon = () => {
      moveCursor(name.offsetWidth + 3, 0, '');
      cursor.style.opacity = '1';
      blink(true);
      wait(HOLD, clearName);
    };
    const resume = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement) wait(500, clearSoon);
    };
    // Begin once the opening logo screen is gone, so the first letters are seen.
    if (document.documentElement.classList.contains('startup-active')) {
      window.addEventListener('ab_startup_finished', start, { once: true });
      timer = window.setTimeout(start, 4000); // in case that screen never reports back
    } else {
      start();
    }
    document.addEventListener('focusin', rest);
    document.addEventListener('focusout', resume);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('ab_startup_finished', start);
      document.removeEventListener('focusin', rest);
      document.removeEventListener('focusout', resume);
    };
  }, []);

  const covered = { clipPath: 'inset(0 100% 0 0)' };
  return (
    <span role="img" aria-label="After Brakes" className="relative h-[38px] flex-1 whitespace-nowrap" style={{ transform: 'translateZ(0)' }}>
      <span ref={nameRef} aria-hidden="true" className="absolute left-0 top-px h-[38px] leading-[38px]" style={covered}><AfterBrakesWordmark /></span>
      <span ref={logoRef} aria-hidden="true" className="absolute left-0 top-0 h-[38px] flex items-center" style={covered}>
        <img src={logo} alt="" width={38} height={39} decoding="sync" className="max-w-none" />
      </span>
      <span ref={cursorRef} aria-hidden="true" className="absolute left-0 top-[9px] w-[2px] h-5 rounded-full bg-[#6E93FF] will-change-transform" style={{ opacity: 0 }} />
    </span>
  );
}
