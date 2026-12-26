export interface NotebookRef {
  id: string;
  title: string;
  url: string;
}

const ALLOWED_NOTEBOOK_ORIGINS = new Set([
  'https://notebooklm.google.com',
  'https://notebook.google.com',
]);

// NotebookLM notebook URLs look like https://notebooklm.google.com/notebook/<id>
// where <id> is an opaque slug/UUID-like token (letters, digits, '-' and '_').
const NOTEBOOK_PATH_PATTERN = /\/notebook\/([A-Za-z0-9_-]{3,})/;

/** Returns true only for HTTPS URLs on supported NotebookLM hosts without embedded credentials. */
export function isSafeNotebookUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_NOTEBOOK_ORIGINS.has(parsed.origin) &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

/** Extracts the notebook id from a URL, or null when the URL is not a notebook URL. */
export function extractNotebookIdFromHref(href: string): string | null {
  if (!href) return null;
  const match = href.match(NOTEBOOK_PATH_PATTERN);
  return match ? match[1] : null;
}

export function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** FNV-1a 32-bit hash, returned as base-36. Deterministic across runs. */
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Fallback id derived from the normalized title when no URL slug is available. */
export function titleBasedId(title: string): string {
  return `t-${hashString(normalizeTitle(title))}`;
}

/**
 * Resolves a notebook reference from an anchor's href and text.
 * Rejects URLs outside the supported NotebookLM HTTPS origins.
 * Prefers the id embedded in the URL; falls back to a normalized title hash.
 * Returns null when neither is available.
 */
export function resolveNotebookRef(href: string, rawTitle: string): NotebookRef | null {
  if (!isSafeNotebookUrl(href)) return null;
  const title = rawTitle.replace(/\s+/g, ' ').trim();
  const idFromHref = extractNotebookIdFromHref(href);
  if (idFromHref) return { id: idFromHref, title, url: href };
  if (title) return { id: titleBasedId(title), title, url: href };
  return null;
}
