import axios from 'axios';

interface GoogleCodeClient {
  requestCode: () => void;
}

interface GoogleOAuth {
  initCodeClient: (options: {
    client_id: string;
    scope: string;
    ux_mode: 'popup';
    select_account: boolean;
    callback: (response: { code?: string; error?: string }) => void;
    error_callback: (error: { type: string }) => void;
  }) => GoogleCodeClient;
}

const getGoogleOAuth = () =>
  (window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2;

let scriptLoad: Promise<GoogleOAuth> | undefined;

export function loadGoogleOAuth() {
  const google = getGoogleOAuth();
  if (google) return Promise.resolve(google);

  scriptLoad ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('Google sign-in could not load.'));
    };
    const timeout = setTimeout(fail, 10_000);
    script.onload = () => {
      clearTimeout(timeout);
      const oauth = getGoogleOAuth();
      if (oauth) resolve(oauth);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch((error) => {
    scriptLoad = undefined;
    throw error;
  });

  return scriptLoad;
}

export type GoogleOAuthClient = Awaited<ReturnType<typeof loadGoogleOAuth>>;

export async function checkAuthBackend(apiUrl: string, signal: AbortSignal, timeout = 4000) {
  try {
    const response = await axios.get<{ status?: string }>(`${apiUrl}/health`, { signal, timeout });
    // Render can return a platform page while the app itself is still starting.
    return response.data?.status === 'ok';
  } catch {
    return false;
  }
}

export async function waitForAuthBackend(apiUrl: string, signal: AbortSignal) {
  const deadline = Date.now() + 75_000;
  while (!signal.aborted && Date.now() < deadline) {
    const timeout = Math.max(1, Math.min(4000, deadline - Date.now()));
    if (await checkAuthBackend(apiUrl, signal, timeout)) return true;
    if (!signal.aborted && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(1500, deadline - Date.now())));
    }
  }
  return false;
}
