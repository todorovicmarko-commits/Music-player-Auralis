const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

function getActiveScope(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLElement>('[data-tv-scope="true"], [role="dialog"]');
  if (dialogs.length > 0) {
    return dialogs[dialogs.length - 1];
  }
  return document.body;
}

export function getFocusableElements(scope?: HTMLElement): HTMLElement[] {
  const root = scope ?? getActiveScope();
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisible);
}

/**
 * Spatial D-pad navigation for Google TV / Android TV remotes.
 * Moves focus to the nearest visible focusable element in the pressed direction.
 */
export function moveTvFocus(direction: 'up' | 'down' | 'left' | 'right'): boolean {
  const scope = getActiveScope();
  const candidates = getFocusableElements(scope);
  if (candidates.length === 0) return false;

  const current = document.activeElement as HTMLElement | null;
  if (!current || !scope.contains(current) || current === document.body) {
    candidates[0].focus();
    candidates[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;

    const dx = tx - cx;
    const dy = ty - cy;

    let isInDirection = false;
    let primary = 0;
    let orthogonal = 0;

    if (direction === 'right') {
      isInDirection = dx > 4;
      primary = dx;
      orthogonal = Math.abs(dy);
    } else if (direction === 'left') {
      isInDirection = dx < -4;
      primary = -dx;
      orthogonal = Math.abs(dy);
    } else if (direction === 'down') {
      isInDirection = dy > 4;
      primary = dy;
      orthogonal = Math.abs(dx);
    } else {
      isInDirection = dy < -4;
      primary = -dy;
      orthogonal = Math.abs(dx);
    }

    if (!isInDirection) continue;

    // Slightly favor aligned elements on the same row/column
    const score = primary + orthogonal * 2.2;
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  if (bestEl) {
    bestEl.focus();
    bestEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  return false;
}
