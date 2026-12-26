import { useEffect, useRef } from 'preact/hooks';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableElements(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (element) => element.getClientRects().length > 0,
  );
}

/** Focuses a modal, traps Tab inside it, closes on Escape and restores focus. */
export function useDialogA11y(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const root = node.getRootNode() as Document | ShadowRoot;
    const previousFocus = root.activeElement as HTMLElement | null;
    const focusables = focusableElements(node);
    (focusables[0] ?? node).focus();

    const handleKeyDown = (event: Event): void => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (keyboardEvent.key !== 'Tab') return;
      const currentFocusables = focusableElements(node);
      if (currentFocusables.length === 0) {
        keyboardEvent.preventDefault();
        node.focus();
        return;
      }
      const first = currentFocusables[0];
      const last = currentFocusables[currentFocusables.length - 1];
      const active = root.activeElement;
      const activeIndex = currentFocusables.indexOf(active as HTMLElement);
      if (activeIndex === -1) {
        keyboardEvent.preventDefault();
        (keyboardEvent.shiftKey ? last : first).focus();
      } else if (keyboardEvent.shiftKey && active === first) {
        keyboardEvent.preventDefault();
        last.focus();
      } else if (!keyboardEvent.shiftKey && active === last) {
        keyboardEvent.preventDefault();
        first.focus();
      }
    };

    root.addEventListener('keydown', handleKeyDown);
    return () => {
      root.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, []);

  return ref;
}

export function focusFirstMenuItem(container: HTMLElement): void {
  container.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
}

/** Arrow/Home/End navigation and Escape for context menus. */
export function handleMenuKeyDown(
  event: KeyboardEvent,
  container: HTMLElement,
  onClose: () => void,
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    onClose();
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const items = [
    ...container.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
  ];
  if (items.length === 0) return;
  event.preventDefault();
  const root = container.getRootNode() as Document | ShadowRoot;
  const current = items.indexOf(root.activeElement as HTMLButtonElement);
  let next = 0;
  if (event.key === 'End') next = items.length - 1;
  else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1;
  else if (event.key === 'ArrowDown' && current >= 0) next = (current + 1) % items.length;
  items[next].focus();
}
