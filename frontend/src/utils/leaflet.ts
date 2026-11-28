import { useEffect, useState } from 'react';

const LEAFLET_CDN = 'https://unpkg.com/leaflet@1.9.4/dist';
let stylesheet: Promise<void> | undefined;
let scripts: Promise<void> | undefined;

function loadAsset(element: HTMLLinkElement | HTMLScriptElement) {
  return new Promise<void>((resolve, reject) => {
    const fail = () => {
      clearTimeout(timeout);
      element.remove();
      reject(new Error('Map resources could not load'));
    };
    const timeout = setTimeout(fail, 12_000);
    element.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    element.onerror = fail;
    document.head.appendChild(element);
  });
}

function loadLeaflet() {
  if (!stylesheet) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${LEAFLET_CDN}/leaflet.css`;
    link.crossOrigin = 'anonymous';
    link.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
    stylesheet = loadAsset(link).catch(error => {
      stylesheet = undefined;
      throw error;
    });
  }
  if (!scripts) {
    const script = document.createElement('script');
    script.src = `${LEAFLET_CDN}/leaflet.js`;
    script.crossOrigin = 'anonymous';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    scripts = loadAsset(script).catch(error => {
      scripts = undefined;
      throw error;
    });
  }
  return Promise.all([stylesheet, scripts]);
}

export function useLeaflet() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let mounted = true;
    loadLeaflet().then(
      () => { if (mounted) setStatus('ready'); },
      () => { if (mounted) setStatus('error'); },
    );
    return () => { mounted = false; };
  }, []);
  return status;
}
