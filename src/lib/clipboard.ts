export async function copyToClipboard(
  text: string,
  fallbackNode?: Element | null,
): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to selecting visible text when Clipboard API is unavailable or blocked.
  }

  if (fallbackNode) {
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.selectAllChildren(fallbackNode);
    }
  }
  return false;
}

export function initEmailCopyButtons() {
  const buttons = document.querySelectorAll<HTMLButtonElement>('button[data-copy-email]');
  for (const button of buttons) {
    if (button.dataset.ready === 'true') continue;
    button.dataset.ready = 'true';

    const local = button.dataset.local ?? '';
    const domain = button.dataset.domain ?? '';
    const email = local && domain ? `${local}@${domain}` : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;

    const targetId = button.dataset.target;
    const target = targetId ? document.getElementById(targetId) : null;
    const status = button.nextElementSibling;

    // Restore href and visible text independently if an edge proxy rewrote either one.
    if (target) {
      if (
        target instanceof HTMLAnchorElement &&
        target.getAttribute('href') !== `mailto:${email}`
      ) {
        target.href = `mailto:${email}`;
      }
      const visible = target.textContent?.trim() ?? '';
      if (!visible.includes(email)) {
        const arrow = target.querySelector('svg');
        target.textContent = '';
        target.append(`${local}@`, document.createElement('wbr'), domain);
        if (arrow) {
          target.append(' ', arrow);
        }
      }
    }

    button.hidden = false;
    button.addEventListener('click', async () => {
      if (status) status.textContent = '';
      const copied = await copyToClipboard(email, target);
      if (copied) {
        if (status) status.textContent = button.dataset.success ?? '';
        document.dispatchEvent(
          new CustomEvent('site:email-copy', {
            detail: { position: button.dataset.position ?? 'footer' },
          }),
        );
      } else if (status) {
        status.textContent = button.dataset.manual ?? '';
      }
    });
  }
}
