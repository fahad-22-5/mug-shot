// Google Analytics 4, switched on only when a Measurement ID is configured:
//   VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX   (in .env.local, or your host's environment variables)
// With no ID, nothing is loaded and every call below is a no-op.
// Only game numbers are sent. Face names and photos never leave the browser.

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

const MEASUREMENT_ID = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? '').trim();
let enabled = false;

export function initAnalytics(): void {
  if (enabled || !MEASUREMENT_ID) return;
  if (!/^G-[A-Z0-9]+$/i.test(MEASUREMENT_ID)) {
    console.warn(`Google Analytics disabled: "${MEASUREMENT_ID}" doesn't look like a GA4 Measurement ID (G-XXXXXXXXXX).`);
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(MEASUREMENT_ID)}`;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  // gtag must push the `arguments` object itself, which is why this isn't an arrow function.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag('js', new Date());
  // In `npm run dev`, events go to GA's DebugView instead of mixing with real players.
  window.gtag('config', MEASUREMENT_ID, import.meta.env.DEV ? { debug_mode: true } : {});
  enabled = true;
}

export function trackEvent(name: string, params: Record<string, string | number | boolean> = {}): void {
  if (!enabled || !window.gtag) return;
  try {
    window.gtag('event', name, params);
  } catch {
    /* analytics must never break the game */
  }
}
