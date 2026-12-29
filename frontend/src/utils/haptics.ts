/**
 * A tiny tap you can feel, like native apps give when a tab is pressed. Android vibrates for a moment. iPhones have no
 * vibration for websites, but iOS 18 and later give the same tap when a switch is flipped, so an unseen one is.
 * Does nothing where neither exists. Must be called from the tap itself.
 */
export function tapFeedback() {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
      return;
    }
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    label.addEventListener('click', (e) => e.stopPropagation());
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('switch', '');
    label.appendChild(toggle);
    document.head.appendChild(label);
    label.click();
    label.remove();
  } catch {
    // Only a nicety: never get in the way of the tap.
  }
}
