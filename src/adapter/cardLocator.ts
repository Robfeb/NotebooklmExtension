import { extractNotebookIdFromHref } from './notebookId';

const MAX_ANCESTOR_LEVELS = 8;

const STRUCTURAL_TAGS = new Set([
  'BODY',
  'HTML',
  'MAIN',
  'SECTION',
  'NAV',
  'HEADER',
  'FOOTER',
  'UL',
  'OL',
  'TABLE',
  'TBODY',
]);

const STRUCTURAL_ROLES = new Set(['main', 'grid', 'list', 'listbox', 'table']);
const CARD_TAGS = new Set(['ARTICLE', 'LI', 'TR']);
const CARD_ROLES = new Set(['listitem', 'row']);

function distinctNotebookIds(container: HTMLElement): Set<string> {
  const ids = new Set<string>();
  container.querySelectorAll('a[href*="/notebook/"]').forEach((node) => {
    const id = extractNotebookIdFromHref((node as HTMLAnchorElement).href);
    if (id) ids.add(id);
  });
  return ids;
}

function isStructuralContainer(el: HTMLElement): boolean {
  if (STRUCTURAL_TAGS.has(el.tagName)) return true;
  const role = el.getAttribute('role')?.toLowerCase();
  return role !== undefined && STRUCTURAL_ROLES.has(role);
}

function isSemanticCard(el: HTMLElement): boolean {
  if (CARD_TAGS.has(el.tagName)) return true;
  const role = el.getAttribute('role')?.toLowerCase();
  return role !== undefined && CARD_ROLES.has(role);
}

/**
 * Finds the safest single-notebook card element wrapping `anchor`.
 * Walks up ancestors without ever crossing into a structural container or a
 * container that holds more than one distinct notebook id (a list/grid).
 * Relies only on hrefs and semantic HTML/ARIA, never obfuscated class names.
 */
export function findNotebookCard(anchor: HTMLAnchorElement): HTMLElement | null {
  if (!anchor.isConnected) return null;
  if (distinctNotebookIds(anchor).size > 1) return null;

  let best: HTMLElement = anchor;
  let current: HTMLElement = anchor;

  for (let level = 0; level < MAX_ANCESTOR_LEVELS; level += 1) {
    const parent = current.parentElement;
    if (!parent || isStructuralContainer(parent)) break;
    if (distinctNotebookIds(parent).size > 1) break;
    best = parent;
    if (isSemanticCard(parent)) return parent;
    current = parent;
  }

  return best;
}

/**
 * Returns the lowest common ancestor holding all connected cards, stopping
 * before document.body / document.documentElement so callers never inject an
 * inline filter bar as a stray top-level body element.
 */
export function findNotebookListContainer(cards: HTMLElement[]): HTMLElement | null {
  const connected = cards.filter((card) => card.isConnected);
  if (connected.length === 0) return null;

  if (connected.length === 1) {
    const parent = connected[0].parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) {
      return null;
    }
    return parent;
  }

  const firstChain: HTMLElement[] = [];
  let cursor: HTMLElement | null = connected[0];
  while (cursor && cursor !== document.body && cursor !== document.documentElement) {
    firstChain.push(cursor);
    cursor = cursor.parentElement;
  }
  const ancestorSet = new Set(firstChain);
  let lca: HTMLElement | null = null;

  for (const candidate of firstChain) {
    if (connected.every((card) => candidate.contains(card))) {
      lca = candidate;
      break;
    }
  }

  if (!lca || !ancestorSet.has(lca)) return null;
  if (lca === document.body || lca === document.documentElement) return null;
  return lca;
}
