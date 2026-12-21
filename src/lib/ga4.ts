import { campaignFields } from './campaigns';

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,16}$/;

export function validMeasurementId(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  return MEASUREMENT_ID_PATTERN.test(value) ? value : '';
}

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

function safeReferrer(): string {
  if (!document.referrer) return '';
  try {
    return new URL(document.referrer).origin;
  } catch {
    return '';
  }
}

function siteLanguage(): string {
  return document.documentElement.lang === 'pt' ? 'pt-BR' : 'en';
}

export function createAnalytics(measurementId: string, canonical: URL, contentGroup: string) {
  let started = false;
  let enabled = false;
  const disabledKey = `ga-disable-${measurementId}` as const;

  function gtag(..._args: unknown[]) {
    window.dataLayer ??= [];
    window.dataLayer.push(arguments);
  }

  function track(name: string, params: Record<string, string> = {}): boolean {
    if (!enabled) return false;
    gtag('event', name, {
      send_to: measurementId,
      site_language: siteLanguage(),
      content_group: contentGroup,
      ...params,
    });
    return true;
  }

  function clearCookies() {
    try {
      const names = document.cookie
        .split(';')
        .map((entry) => entry.trim().split('=')[0])
        .filter(Boolean);
      const targets = new Set(['_ga', `_ga_${measurementId.slice(2)}`]);
      for (const name of names) {
        if (!targets.has(name) && !name.startsWith('_ga_')) continue;
        const base = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = base + secure;
        document.cookie = `${base}${secure}; Domain=${location.hostname}`;
        const parts = location.hostname.split('.');
        if (parts.length >= 2) {
          document.cookie = `${base}${secure}; Domain=.${parts.slice(-2).join('.')}`;
        }
      }
    } catch {
      // Cookie access can be restricted independently of localStorage.
    }
  }

  function enable() {
    if (enabled || location.origin !== canonical.origin) return;
    enabled = true;
    window[disabledKey] = false;

    if (started) {
      gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }

    started = true;
    window.dataLayer ??= [];
    window.gtag = gtag;
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    gtag('consent', 'update', { analytics_storage: 'granted' });

    const config = {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: location.hostname,
      cookie_expires: 90 * 86400,
      cookie_update: false,
      cookie_flags: location.protocol === 'https:' ? 'SameSite=Lax;Secure' : 'SameSite=Lax',
      page_location: canonical.href,
      page_referrer: safeReferrer(),
      ...campaignFields(new URLSearchParams(location.search)),
    };

    // Configure defaults before gtag('js') so Google Tag honors send_page_view and page_location.
    gtag('set', config);
    gtag('js', new Date());
    gtag('config', measurementId, config);
    track('page_view');

    const script = document.createElement('script');
    script.id = 'ga-script';
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
    document.head.append(script);
  }

  function disable() {
    window[disabledKey] = true;
    if (enabled) {
      enabled = false;
      gtag('consent', 'update', { analytics_storage: 'denied' });
    }
    clearCookies();
  }

  return { enable, disable, track, isEnabled: () => enabled };
}
