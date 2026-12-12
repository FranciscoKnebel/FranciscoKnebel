import { preference, remember } from './preferences';

const measurement = 'G-80D0XB0GGG';
const key = 'analytics-consent';
const disabled = `ga-disable-${measurement}` as const;

declare global {
  interface Window {
    'ga-disable-G-80D0XB0GGG'?: boolean;
    dataLayer?: IArguments[];
  }
}

function gtag(..._args: unknown[]) {
  // The tag consumes queued Arguments objects, including commands issued before it loads.
  window.dataLayer ??= [];
  window.dataLayer.push(arguments);
}

// Keep the search form private even when analytics is enabled elsewhere.
const noindex = document.querySelector('meta[name="robots"][content="noindex"]');
function apply(enabled: boolean) {
  if (noindex) return;
  window[disabled] = !enabled;
  const control = document.querySelector<HTMLButtonElement>('#analytics');
  control?.setAttribute('aria-pressed', String(enabled));
  if (document.getElementById('ga-script')) {
    gtag('consent', 'update', { analytics_storage: enabled ? 'granted' : 'denied' });
    return;
  }
  if (!enabled) return;
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  gtag('js', new Date());
  gtag('config', measurement);
  const tag = document.createElement('script');
  tag.id = 'ga-script';
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurement;
  document.head.appendChild(tag);
}

apply(preference(key) === 'granted');
const control = document.querySelector<HTMLButtonElement>('#analytics');
if (control) {
  control.hidden = false;
  control.addEventListener('click', () => {
    const enabled = control.getAttribute('aria-pressed') !== 'true';
    const saved = remember(key, enabled ? 'granted' : 'denied');
    apply(enabled);
    document.getElementById('temporary-choice')!.hidden = saved;
  });
}

window.addEventListener('storage', (event) => {
  if (event.key === key || event.key === null) apply(preference(key) === 'granted');
});
// Recheck revocations if a page is restored from the browser's back-forward cache.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) apply(preference(key) === 'granted');
});
