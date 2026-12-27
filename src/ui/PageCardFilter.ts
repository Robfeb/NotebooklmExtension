import type { DetectedNotebook } from '../adapter/notebookDomAdapter';
import { findNotebookCard } from '../adapter/cardLocator';

const STYLE_ID = 'nlf-card-filter-style';
const HIDDEN_ATTR = 'data-nlf-hidden';

export interface CardFilterStats {
  total: number;
  matched: number;
  hidden: number;
  unresolved: number;
}

/**
 * Reversible CSS-attribute filter for native NotebookLM cards.
 * Only hides cards whose single-notebook container can be resolved safely
 * (fail-safe: ambiguous elements are never hidden).
 */
export class PageCardFilter {
  private readonly hiddenCards = new Set<HTMLElement>();

  private ensureStyle(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `[${HIDDEN_ATTR}="true"] { display: none !important; }`;
    (document.head ?? document.documentElement).appendChild(style);
  }

  apply(
    notebooks: DetectedNotebook[],
    allowedIds: ReadonlySet<string> | null,
  ): CardFilterStats {
    if (allowedIds === null) {
      this.clear();
      return {
        total: notebooks.length,
        matched: notebooks.length,
        hidden: 0,
        unresolved: 0,
      };
    }

    this.ensureStyle();
    const visibleCards = new Set<HTMLElement>();
    const candidateHidden = new Set<HTMLElement>();
    let matched = 0;
    let unresolved = 0;

    for (const notebook of notebooks) {
      const card = findNotebookCard(notebook.element);
      if (!card) {
        unresolved += 1;
        if (allowedIds.has(notebook.id)) matched += 1;
        continue;
      }
      if (allowedIds.has(notebook.id)) {
        visibleCards.add(card);
        matched += 1;
      } else {
        candidateHidden.add(card);
      }
    }

    // Never hide a container that still holds at least one allowed notebook.
    for (const visible of visibleCards) {
      candidateHidden.delete(visible);
    }

    for (const prev of [...this.hiddenCards]) {
      if (!candidateHidden.has(prev)) {
        prev.removeAttribute(HIDDEN_ATTR);
        this.hiddenCards.delete(prev);
      }
    }

    for (const card of candidateHidden) {
      if (!this.hiddenCards.has(card)) {
        card.setAttribute(HIDDEN_ATTR, 'true');
        this.hiddenCards.add(card);
      }
    }

    return {
      total: notebooks.length,
      matched,
      hidden: this.hiddenCards.size,
      unresolved,
    };
  }

  clear(): void {
    for (const card of this.hiddenCards) {
      card.removeAttribute(HIDDEN_ATTR);
    }
    this.hiddenCards.clear();
  }

  destroy(): void {
    this.clear();
    document.getElementById(STYLE_ID)?.remove();
  }
}
