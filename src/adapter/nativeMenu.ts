import { extractNotebookIdFromHref } from './notebookId';

/** Abstract view of a button, so the plausibility heuristic stays unit-testable. */
export interface MenuButtonInfo {
  ariaLabel: string | null;
  ariaHaspopup: string | null;
  disabled: boolean;
  ariaHidden: string | null;
  visible: boolean;
}

const MENU_LABEL_PATTERN = /(more|más|mas|actions|opciones|menu|menú)/i;

/**
 * Heuristic: does this button look like a card's "more actions" menu trigger?
 * Based on ARIA semantics only — never on obfuscated class names.
 */
export function isPlausibleMenuButton(info: MenuButtonInfo): boolean {
  if (info.disabled || info.ariaHidden === 'true' || !info.visible) return false;
  if (info.ariaHaspopup === 'menu') return true;
  const label = info.ariaLabel ?? '';
  return label !== '' && MENU_LABEL_PATTERN.test(label);
}

const MAX_ANCESTOR_LEVELS = 6;

function toInfo(button: HTMLButtonElement): MenuButtonInfo {
  return {
    ariaLabel: button.getAttribute('aria-label'),
    ariaHaspopup: button.getAttribute('aria-haspopup'),
    disabled: button.disabled,
    ariaHidden: button.getAttribute('aria-hidden'),
    visible: button.getClientRects().length > 0,
  };
}

/**
 * Distinct notebook ids linked inside a container. More than one means the
 * container is a list, not a single card — clicking a menu button found there
 * could open another notebook's menu, so we refuse to act.
 */
function distinctNotebookIds(container: HTMLElement): Set<string> {
  const ids = new Set<string>();
  container.querySelectorAll('a[href*="/notebook/"]').forEach((a) => {
    const id = extractNotebookIdFromHref((a as HTMLAnchorElement).href);
    if (id) ids.add(id);
  });
  return ids;
}

/**
 * Finds the native "more actions" button of the card containing `anchor`,
 * walking up from the anchor and stopping at the first (deepest) ancestor that
 * holds a plausible menu button. Returns null when no safe match exists.
 */
export function findNativeMenuButton(
  anchor: HTMLAnchorElement,
): HTMLButtonElement | null {
  let node: HTMLElement | null = anchor;
  for (let level = 0; level < MAX_ANCESTOR_LEVELS && node; level++) {
    const container: HTMLElement | null = node.parentElement;
    if (!container || container === document.body || container === document.documentElement) {
      return null;
    }
    if (distinctNotebookIds(container).size > 1) return null; // list, not a card
    const buttons = container.querySelectorAll<HTMLButtonElement>('button');
    for (const button of Array.from(buttons)) {
      if (button.contains(anchor)) continue; // never click a button wrapping the link
      if (isPlausibleMenuButton(toInfo(button))) return button;
    }
    node = container;
  }
  return null;
}

/**
 * Clicks the card's native menu button so the user can choose Delete (or any
 * other native action) with NotebookLM's own confirmation dialog. The
 * extension never automates the deletion itself. Returns false when no safe
 * button was found.
 */
export function openNativeMenuForAnchor(anchor: HTMLAnchorElement): boolean {
  const button = findNativeMenuButton(anchor);
  if (!button) return false;
  button.click();
  return true;
}
