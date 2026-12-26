import type { NotebookRef } from '../adapter/notebookId';
import type { KeyValueStorage } from './storageService';

export const PRESENCE_KEY = 'notebooklm-folders:presence';
export const PRESENCE_TTL_MS = 30_000;

export interface PresenceData {
  notebooks: NotebookRef[];
  detectedCount: number;
  fallbackIdCount: number;
  lastReconcileAt: string | null;
  lastError: string | null;
  adapterRunning: boolean;
  pageOrigin: string;
  updatedAt: string;
}

export const EMPTY_PRESENCE: PresenceData = {
  notebooks: [],
  detectedCount: 0,
  fallbackIdCount: 0,
  lastReconcileAt: null,
  lastError: null,
  adapterRunning: false,
  pageOrigin: '',
  updatedAt: '',
};

export function presenceKeyForTab(tabId: number): string {
  return `${PRESENCE_KEY}:tab:${tabId}`;
}

function keyFor(tabId?: number | null): string | null {
  if (tabId === null) return null;
  return tabId === undefined ? PRESENCE_KEY : presenceKeyForTab(tabId);
}

function normalizePresence(stored: Partial<PresenceData>): PresenceData {
  return {
    notebooks: Array.isArray(stored.notebooks) ? stored.notebooks : [],
    detectedCount: typeof stored.detectedCount === 'number' ? stored.detectedCount : 0,
    fallbackIdCount:
      typeof stored.fallbackIdCount === 'number' ? stored.fallbackIdCount : 0,
    lastReconcileAt:
      typeof stored.lastReconcileAt === 'string' ? stored.lastReconcileAt : null,
    lastError: typeof stored.lastError === 'string' ? stored.lastError : null,
    adapterRunning: stored.adapterRunning === true,
    pageOrigin: typeof stored.pageOrigin === 'string' ? stored.pageOrigin : '',
    updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : '',
  };
}

/**
 * Ephemeral cross-context state written by content scripts and read by the
 * side panel. Passing a tabId isolates tabs; omitting it retains the legacy
 * single-key API for backwards compatibility. Never included in backups.
 */
export async function writePresence(
  data: PresenceData,
  backend: KeyValueStorage,
  tabId?: number | null,
): Promise<void> {
  const key = keyFor(tabId);
  if (key) await backend.set(key, data);
}

export async function readPresence(
  backend: KeyValueStorage,
  tabId?: number | null,
  maxAgeMs?: number,
): Promise<PresenceData> {
  try {
    const key = keyFor(tabId);
    if (!key) return EMPTY_PRESENCE;
    const raw = await backend.get(key);
    const stored = raw?.[key] as Partial<PresenceData> | undefined;
    if (!stored || typeof stored !== 'object') return EMPTY_PRESENCE;
    const presence = normalizePresence(stored);
    if (maxAgeMs !== undefined && tabId !== undefined && tabId !== null) {
      const updatedAt = Date.parse(presence.updatedAt);
      if (!Number.isFinite(updatedAt) || Date.now() - updatedAt > maxAgeMs) {
        return EMPTY_PRESENCE;
      }
    }
    return presence;
  } catch {
    return EMPTY_PRESENCE;
  }
}

export async function removePresence(
  backend: KeyValueStorage,
  tabId?: number | null,
): Promise<void> {
  const key = keyFor(tabId);
  if (key) await backend.remove(key);
}
