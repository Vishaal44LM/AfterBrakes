/** How every pop-up moves: a gentle start, a long glide and a soft landing. The opening is in index.css, with the same feel. */
export const CLOSE_MS = 500;
export const CLOSE_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
/** After a pull the card is already moving, so it carries on instead of starting again from a standstill. */
export const RELEASE_MS = 420;
export const RELEASE_EASE = 'cubic-bezier(0.22, 0.8, 0.3, 1)';
/** Pop-ups in the middle of the screen fade. */
export const FADE_MS = 260;
