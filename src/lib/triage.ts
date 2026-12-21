import { copyToClipboard } from './clipboard';

const CREDENTIAL =
  /(?<![\w-])(?:(?:api|access|auth|refresh|session|secret|private|client|app)[\s_-]+(?:key|token|secret)|(?:access|auth|refresh|session|api|secret|private)[_-](?:key|token|secret)|api[_-]?key|senha|password|passphrase|secret|chave|pin|token)\s*[:=]\s*\S+|(?<![\w-])bearer\s+[A-Za-z0-9._-]{8,}/i;
const CPF_CANDIDATE = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const DIGIT_RUN = /(?<!\d)\d(?:[ -]?\d){12,}(?!\d)/g;
const CARD_NETWORK =
  /^(?:4\d{12}(?:\d{3}|\d{6})?|(?:5[1-5]|2[2-7])\d{14}|3[47]\d{13}|6(?:011|5\d{2})\d{12}|3(?:0[0-5]|[68]\d)\d{11,13})$/;

export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(digits[i]) * (size + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(digits[size])) return false;
  }
  return true;
}

export function isValidLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19 || /^(\d)\1+$/.test(digits)) return false;
  if (!CARD_NETWORK.test(digits)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let value = Number(digits[i]);
    if (alternate) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function containsValidCard(raw: string): boolean {
  const groups = raw.split(/[ -]+/).filter(Boolean);
  for (let start = 0; start < groups.length; start++) {
    let combined = '';
    for (let end = start; end < groups.length; end++) {
      combined += groups[end];
      if (combined.length > 19) break;
      if (combined.length >= 13 && isValidLuhn(combined)) return true;
    }
  }
  return false;
}

export function hasSensitivePattern(text: string): boolean {
  if (CREDENTIAL.test(text)) return true;
  for (const match of text.matchAll(CPF_CANDIDATE)) {
    if (isValidCpf(match[0])) return true;
  }
  for (const match of text.matchAll(DIGIT_RUN)) {
    if (containsValidCard(match[0])) return true;
  }
  return false;
}

export function buildSafeMailto(
  email: string,
  subject: string,
  text: string,
  maxLength = 1900,
): string {
  const prefix = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=`;
  const full = `${prefix}${encodeURIComponent(text)}`;
  if (full.length <= maxLength) return full;

  const ellipsis = '...';
  const budget = Math.max(0, maxLength - prefix.length);
  const points = Array.from(text);
  let low = 0;
  let high = points.length;

  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = points.slice(0, mid).join('').trimEnd() + ellipsis;
    if (encodeURIComponent(candidate).length <= budget) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  const trimmed = low > 0 ? points.slice(0, low).join('').trimEnd() + ellipsis : '';
  return `${prefix}${encodeURIComponent(trimmed)}`;
}

export function initContactTriage() {
  const root = document.querySelector<HTMLElement>('#contact-triage');
  if (!root || root.dataset.ready === 'true') return;
  root.dataset.ready = 'true';

  const form = root.querySelector<HTMLFormElement>('form');
  const contextInput = root.querySelector<HTMLTextAreaElement>('#triage-context');
  const referenceInput = root.querySelector<HTMLInputElement>('#triage-reference');
  const alertEl = root.querySelector<HTMLElement>('[role="alert"]');
  const preview = root.querySelector<HTMLElement>('#triage-preview');
  const copyBtn = root.querySelector<HTMLButtonElement>('[data-triage-copy]');
  const mailtoLink = root.querySelector<HTMLAnchorElement>('[data-triage-mailto]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-triage-reset]');
  const statusEl = root.querySelector<HTMLElement>('[role="status"]');
  const consultingHint = root.querySelector<HTMLElement>('[data-consulting-hint]');

  if (
    !form ||
    !contextInput ||
    !referenceInput ||
    !alertEl ||
    !preview ||
    !copyBtn ||
    !mailtoLink ||
    !resetBtn ||
    !statusEl
  ) {
    return;
  }

  const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="triage-topic"]'));
  const email = `${root.dataset.local!}@${root.dataset.domain!}`;
  const subjectPrefix = root.dataset.subjectPrefix!;
  const emptyNote = root.dataset.emptyNote!;
  const warningText = alertEl.dataset.warning!;
  const labels = {
    topic: root.dataset.labelTopic!,
    context: root.dataset.labelContext!,
    reference: root.dataset.labelReference!,
  };

  let trackedUse = false;

  function selectedTopic() {
    const chosen = radios.find((radio) => radio.checked);
    return {
      id: chosen?.dataset.topicId ?? 'engineering',
      label: chosen?.value ?? '',
    };
  }

  function currentSummary() {
    const topic = selectedTopic();
    const context = contextInput!.value.trim();
    const reference = referenceInput!.value.trim();
    if (!context && !reference) {
      return { text: '', empty: true, sensitive: false, topic };
    }
    const lines = [`${labels.topic}: ${topic.label}`];
    if (context) lines.push(`${labels.context}: ${context}`);
    if (reference) lines.push(`${labels.reference}: ${reference}`);
    const text = lines.join('\n');
    return { text, empty: false, sensitive: hasSensitivePattern(text), topic };
  }

  function disableMailto() {
    mailtoLink!.removeAttribute('href');
    mailtoLink!.setAttribute('role', 'link');
    mailtoLink!.setAttribute('aria-disabled', 'true');
  }

  function update() {
    const { text, empty, sensitive, topic } = currentSummary();
    statusEl!.textContent = '';
    alertEl!.textContent = sensitive ? warningText : '';
    preview!.textContent = empty ? emptyNote : text;
    if (consultingHint) consultingHint.hidden = topic.id !== 'consulting';

    // Always clear previous href before computing the next one so stale drafts can never linger.
    disableMailto();

    const blocked = empty || sensitive;
    copyBtn!.disabled = blocked;
    if (!blocked) {
      const subject = `${subjectPrefix}: ${topic.label}`;
      mailtoLink!.href = buildSafeMailto(email, subject, text);
      mailtoLink!.removeAttribute('role');
      mailtoLink!.removeAttribute('aria-disabled');
    }
  }

  function notifyAction(action: 'copy' | 'mailto', topicId: string) {
    if (trackedUse && action === 'copy') return;
    if (action === 'copy') trackedUse = true;
    document.dispatchEvent(
      new CustomEvent('site:triage-action', { detail: { action, topic: topicId } }),
    );
  }

  async function copyDraft() {
    const { text, empty, sensitive, topic } = currentSummary();
    if (empty || sensitive) return;
    statusEl!.textContent = '';
    const copied = await copyToClipboard(text, preview);
    if (copied) {
      statusEl!.textContent = copyBtn!.dataset.success!;
      notifyAction('copy', topic.id);
    } else {
      statusEl!.textContent = copyBtn!.dataset.manual!;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void copyDraft();
  });
  form.addEventListener('input', update);
  form.addEventListener('change', update);

  mailtoLink.addEventListener('click', (event) => {
    const { empty, sensitive, topic } = currentSummary();
    if (empty || sensitive) {
      event.preventDefault();
      disableMailto();
      return;
    }
    notifyAction('mailto', topic.id);
  });

  resetBtn.addEventListener('click', () => {
    form.reset();
    update();
    contextInput.focus();
  });

  update();
  root.hidden = false;
}
