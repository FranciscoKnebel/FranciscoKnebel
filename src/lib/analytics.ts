import { createAnalytics, validMeasurementId } from './ga4';

type Choice = 'granted' | 'denied';
interface Preference {
  choice: Choice;
  expires: number;
}

type StorageRead =
  { status: 'ok'; preference: Preference } | { status: 'missing' } | { status: 'unavailable' };

const PREFERENCE_LIFETIME_MS = 180 * 86400 * 1000;
const MAX_TIMEOUT_MS = 2_147_483_647;

export function initAnalytics() {
  const banner = document.querySelector<HTMLElement>('#analytics-banner');
  if (!banner || banner.dataset.ready === 'true') return;
  const measurementId = validMeasurementId(banner.dataset.analytics);
  if (!measurementId) return;

  const noindex = document.querySelector('meta[name="robots"][content="noindex"]');
  const canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (noindex || !canonicalEl) return;

  const canonical = new URL(canonicalEl.href);
  if (location.origin !== canonical.origin) return;

  banner.dataset.ready = 'true';
  const contentGroup = banner.dataset.contentGroup || 'home';
  const storageKey = `fk:analytics:v1:${measurementId}`;

  const acceptBtn = banner.querySelector<HTMLButtonElement>('[data-accept]')!;
  const declineBtn = banner.querySelector<HTMLButtonElement>('[data-decline]')!;
  const settingsBtn = document.querySelector<HTMLButtonElement>(
    'button[aria-controls="analytics-banner"]',
  );
  const privacyToggle = document.querySelector<HTMLButtonElement>('#analytics');
  const temporaryNote = document.querySelector<HTMLElement>('#temporary-choice');

  const acceptDefault = acceptBtn.textContent!;
  const declineDefault = declineBtn.textContent!;
  const analytics = createAnalytics(measurementId, canonical, contentGroup);

  let current: Preference | null = null;
  let temporaryInMemory = false;
  let reopenedFromSettings = false;
  let expiryTimer: number | null = null;

  function clearExpiryTimer() {
    if (expiryTimer !== null) {
      window.clearTimeout(expiryTimer);
      expiryTimer = null;
    }
  }

  function clearChoice() {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // A blocked store cannot be cleared. Keep the decision on this page.
    }
  }

  function readStorage(): StorageRead {
    let raw: string | null;
    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      return { status: 'unavailable' };
    }
    if (raw === null) return { status: 'missing' };

    try {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      if (
        Number.isSafeInteger(parsed?.expires) &&
        parsed.expires > now &&
        parsed.expires <= now + PREFERENCE_LIFETIME_MS &&
        (parsed.choice === 'granted' || parsed.choice === 'denied')
      ) {
        return { status: 'ok', preference: parsed as Preference };
      }
    } catch {
      // Corrupt data is never treated as consent.
    }
    clearChoice();
    return { status: 'missing' };
  }

  function saveChoice(choice: Choice, expires: number): boolean {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ choice, expires }));
      return true;
    } catch {
      if (choice === 'denied') {
        // Erase any previous granted entry so revocation cannot vanish after reload.
        clearChoice();
      }
      return false;
    }
  }

  function scheduleExpiry() {
    clearExpiryTimer();
    if (!current) return;
    // A suspended tab may wake up after another tab renewed or revoked consent.
    const remaining = current.expires - Date.now();
    expiryTimer = window.setTimeout(
      () => {
        expiryTimer = null;
        if (current && current.expires > Date.now()) scheduleExpiry();
        else syncFromStorage();
      },
      Math.min(remaining, MAX_TIMEOUT_MS),
    );
  }

  function syncUi(choice: Choice | null, openBanner: boolean) {
    const granted = choice === 'granted';
    const wasInsideBanner = banner!.contains(document.activeElement);
    banner!.hidden = !openBanner;
    if (settingsBtn) {
      settingsBtn.hidden = false;
      settingsBtn.setAttribute('aria-expanded', String(openBanner));
    }
    if (privacyToggle) {
      privacyToggle.hidden = false;
      privacyToggle.setAttribute('aria-pressed', String(granted));
    }
    acceptBtn.textContent = granted ? (acceptBtn.dataset.keep ?? acceptDefault) : acceptDefault;
    declineBtn.textContent = granted
      ? (declineBtn.dataset.revoke ?? declineDefault)
      : declineDefault;

    if (!openBanner && wasInsideBanner) {
      if (reopenedFromSettings && settingsBtn) {
        settingsBtn.focus();
      } else {
        document.getElementById('main')?.focus({ preventScroll: true });
      }
      reopenedFromSettings = false;
    }
  }

  function applyChoice(preference: Preference | null, temporary = false) {
    current = preference;
    temporaryInMemory = temporary;
    if (temporaryNote) temporaryNote.hidden = !temporary;
    if (current?.choice === 'granted') analytics.enable();
    else analytics.disable();
    scheduleExpiry();
    syncUi(current?.choice ?? null, current === null);
  }

  function choose(choice: Choice) {
    const expires = Date.now() + PREFERENCE_LIFETIME_MS;
    const saved = saveChoice(choice, expires);
    applyChoice({ choice, expires }, !saved);
  }

  function syncFromStorage(storageChanged = false) {
    const stored = readStorage();
    const preference = stored.status === 'ok' ? stored.preference : null;
    if (current && current.expires > Date.now()) {
      if (stored.status === 'unavailable') return;
      // All choices have the same lifetime. An older saved choice must not
      // replace a newer page-only decision when a write failed.
      if (
        temporaryInMemory &&
        !storageChanged &&
        (!preference || preference.expires <= current.expires)
      ) {
        return;
      }
      if (preference?.choice === current.choice && preference.expires === current.expires) return;
    }
    applyChoice(preference);
  }

  function trackEvent(name: string, params: Record<string, string> = {}) {
    if (current?.choice !== 'granted') return;
    syncFromStorage();
    if (current?.choice === 'granted') analytics.track(name, params);
  }

  acceptBtn.addEventListener('click', () => choose('granted'));
  declineBtn.addEventListener('click', () => choose('denied'));

  settingsBtn?.addEventListener('click', () => {
    const nextOpen = Boolean(banner.hidden);
    syncFromStorage();
    reopenedFromSettings = nextOpen;
    syncUi(current?.choice ?? null, nextOpen);
    if (nextOpen) acceptBtn.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !banner.hidden && reopenedFromSettings) {
      event.preventDefault();
      syncUi(current?.choice ?? null, false);
    }
  });

  privacyToggle?.addEventListener('click', () => {
    const next: Choice =
      privacyToggle.getAttribute('aria-pressed') === 'true' ? 'denied' : 'granted';
    choose(next);
  });

  // Sync consent changes across open tabs, bfcache restores and visibility changes.
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) syncFromStorage(true);
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) syncFromStorage();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncFromStorage();
  });

  // Fixed-identifier event tracking without PII or typed content.
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('a') : null;
    if (!target) return;

    const emailPos = target.getAttribute('data-email-link');
    if (emailPos) {
      trackEvent('email_click', { link_position: emailPos });
      return;
    }

    const contactCta = target.getAttribute('data-contact-cta');
    if (contactCta) {
      trackEvent('contact_cta_click', { link_position: contactCta });
      return;
    }

    const projectSlug = target.getAttribute('data-project-slug');
    if (projectSlug) {
      trackEvent('project_click', {
        selected_project: projectSlug,
        link_position: target.getAttribute('data-link-position') ?? 'projects',
      });
      return;
    }

    if (target.hasAttribute('data-cv-download')) {
      trackEvent('cv_download', { link_position: 'cv' });
      return;
    }

    if (target.hasAttribute('data-bib-download')) {
      trackEvent('bib_download', { link_position: 'publications' });
    }
  });

  document.addEventListener('site:email-copy', (event) => {
    const detail = (event as CustomEvent<{ position?: string }>).detail;
    trackEvent('email_copy', { link_position: detail?.position ?? 'footer' });
  });

  document.addEventListener('site:triage-action', (event) => {
    const detail = (event as CustomEvent<{ action?: string; topic?: string }>).detail;
    if (detail?.action === 'copy') {
      trackEvent('contact_draft_copy', {
        selected_topic: detail.topic ?? 'engineering',
        link_position: 'triage',
      });
    } else if (detail?.action === 'mailto') {
      trackEvent('email_click', {
        selected_topic: detail.topic ?? 'engineering',
        link_position: 'triage',
      });
    }
  });

  document.addEventListener('site:citation-copy', (event) => {
    const detail = (event as CustomEvent<{ format?: string }>).detail;
    trackEvent('citation_copy', {
      citation_format: detail?.format ?? 'bibtex',
      link_position: 'publications',
    });
  });

  syncFromStorage();
}
