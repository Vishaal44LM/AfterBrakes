/** Remembers where a guest was heading so sign-in can bring them straight back. */
export function rememberPostAuthPath(path: string) {
  try {
    sessionStorage.setItem('ab_post_auth_redirect', path);
  } catch {}
}

export function isSignedIn(): boolean {
  try {
    return Boolean(localStorage.getItem('token'));
  } catch {
    return false;
  }
}
