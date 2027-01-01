import { useEffect, useState, type ComponentType } from 'react';

type Preload = () => Promise<void>;
const preloads = new Map<string, Preload>();

/**
 * A page whose code is downloaded separately. Once the code is there it opens straight away. Until then a loading line shows at
 * the tap; React's own `lazy` would leave the old page standing there as if the button had done nothing.
 */
export function page<P extends object>(name: string, load: () => Promise<{ default: ComponentType<P> }>, fullScreen = true) {
  let ready: ComponentType<P> | undefined;
  let loading: Promise<void> | undefined;
  const preload: Preload = () => {
    loading ??= load().then(
      (module) => { ready = module.default; },
      (error) => { loading = undefined; throw error; }, // so the next try asks again
    );
    return loading;
  };
  preloads.set(name, preload);

  return function Page(props: P) {
    const [Content, setContent] = useState(() => ready);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    useEffect(() => {
      if (Content) return;
      let here = true;
      preload().then(
        () => { if (here) setContent(() => ready); },
        (error) => { if (here) setFailure({ error }); },
      );
      return () => { here = false; };
    }, [Content]);

    if (failure) throw failure.error; // shown by the ErrorBoundary
    if (Content) return <Content {...props} />;
    return fullScreen
      ? <div data-app-loading role="status" className="flex min-h-[100dvh] items-center justify-center text-sm text-gray-300">Loading…</div>
      : <div role="status" className="mx-auto max-w-md px-5 py-6 text-sm text-gray-400">Loading…</div>;
  };
}

/** Downloads pages one after another while the phone is idle, so they are there before their buttons are tapped. */
export function warmPages(names: string[]) {
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saving) return () => {};
  let stopped = false;
  let timer = 0;
  const next = (index: number) => {
    if (stopped || index >= names.length) return;
    timer = window.setTimeout(() => {
      void preloads.get(names[index])?.().catch(() => {}).then(() => next(index + 1));
    }, index ? 60 : 900); // the page on screen comes first
  };
  next(0);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}
