import { resolveNotebookRef } from './notebookId';
import type { NotebookRef } from './notebookId';

export interface DetectedNotebook extends NotebookRef {
  element: HTMLAnchorElement;
}

export type NotebooksListener = (notebooks: DetectedNotebook[]) => void;

export interface AdapterStatus {
  running: boolean;
  lastReconcileAt: string | null;
  lastError: string | null;
  fallbackIdCount: number;
  detectedCount: number;
}

const ANCHOR_SELECTOR = 'a[href*="/notebook/"]';
const URL_POLL_MS = 1000;

/**
 * Watches the NotebookLM DOM for notebook anchors and emits a deduplicated
 * list whenever the detected set changes. Reconciliation is debounced and
 * defensive: a mutated or empty DOM must never produce an uncaught error.
 *
 * Business logic never sees obfuscated class names: identification relies only
 * on anchor hrefs (see notebookId.ts) plus MutationObserver-based reconciliation
 * to survive SPA navigation, virtualization and infinite scroll.
 *
 * SPA route changes: popstate/hashchange are observed directly; pushState /
 * replaceState emit no event a content script can hook (the page's history
 * lives in another JS world), so the URL is polled as a fallback. The Shadow
 * host re-attach is handled by the entrypoint.
 */
export class NotebookDomAdapter {
  private observer: MutationObserver | null = null;
  private debounceHandle: ReturnType<typeof setTimeout> | null = null;
  private urlPoll: ReturnType<typeof setInterval> | null = null;
  private lastHref = '';
  private known = new Map<string, DetectedNotebook>();
  private status: AdapterStatus = {
    running: false,
    lastReconcileAt: null,
    lastError: null,
    fallbackIdCount: 0,
    detectedCount: 0,
  };

  constructor(
    private readonly listener: NotebooksListener,
    private readonly debounceMs = 250,
  ) {}

  getStatus(): AdapterStatus {
    return { ...this.status };
  }

  start(): void {
    if (this.status.running) return;
    this.status.running = true;
    this.lastHref = location.href;
    this.reconcile();
    const target = document.body ?? document.documentElement;
    if (target && typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(target, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    window.addEventListener('popstate', this.schedule);
    window.addEventListener('hashchange', this.schedule);
    this.urlPoll = setInterval(() => {
      if (location.href !== this.lastHref) {
        this.lastHref = location.href;
        this.schedule();
      }
    }, URL_POLL_MS);
  }

  stop(): void {
    this.status.running = false;
    this.observer?.disconnect();
    this.observer = null;
    if (this.urlPoll !== null) {
      clearInterval(this.urlPoll);
      this.urlPoll = null;
    }
    if (this.debounceHandle !== null) {
      clearTimeout(this.debounceHandle);
      this.debounceHandle = null;
    }
    window.removeEventListener('popstate', this.schedule);
    window.removeEventListener('hashchange', this.schedule);
  }

  private schedule = (): void => {
    if (this.debounceHandle !== null) clearTimeout(this.debounceHandle);
    this.debounceHandle = setTimeout(() => {
      this.debounceHandle = null;
      this.reconcile();
    }, this.debounceMs);
  };

  reconcile(): void {
    this.status.lastReconcileAt = new Date().toISOString();
    try {
      const found = new Map<string, DetectedNotebook>();
      const anchors = document.querySelectorAll<HTMLAnchorElement>(ANCHOR_SELECTOR);
      anchors.forEach((anchor) => {
        try {
          const title =
            (anchor.textContent ?? '').trim() ||
            anchor.getAttribute('aria-label')?.trim() ||
            '';
          const ref = resolveNotebookRef(anchor.href, title);
          if (ref && !found.has(ref.id)) {
            found.set(ref.id, { ...ref, element: anchor });
          }
        } catch {
          // Ignore a single malformed anchor; keep reconciling the rest.
        }
      });
      this.status.lastError = null;
      this.status.detectedCount = found.size;
      this.status.fallbackIdCount = [...found.keys()].filter((id) =>
        id.startsWith('t-'),
      ).length;
      if (this.hasChanged(found)) {
        this.known = found;
        this.listener([...found.values()]);
      }
    } catch (err) {
      // The DOM mutated mid-read. Never throw into the page's console.
      this.status.lastError = err instanceof Error ? err.message : String(err);
      console.warn('[NotebookLM Folders] reconcile failed', err);
    }
  }

  private hasChanged(found: Map<string, DetectedNotebook>): boolean {
    if (found.size !== this.known.size) return true;
    for (const [id, notebook] of found) {
      const prev = this.known.get(id);
      if (
        !prev ||
        prev.element !== notebook.element ||
        prev.title !== notebook.title ||
        prev.url !== notebook.url
      ) {
        return true;
      }
    }
    return false;
  }
}
