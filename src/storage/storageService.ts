import { SCHEMA_VERSION, emptyStorageData } from '../types/models';
import type { AutoRule, FolderNode, StorageData } from '../types/models';
import { generateId } from '../domain/id';
import {
  deleteFolderWithReassignment,
  moveFolder as moveFolderInTree,
  reorderFolder as reorderFolderInTree,
  repairOrphanFolders,
} from '../domain/folderTree';
import { mergeStates } from './backupService';
import type { MergeResolution } from './backupService';
import { evaluateRules, isValidRegex } from '../rules/ruleEngine';
import { normalizeAppearance } from '../domain/appearance';
import type { AppearanceSettings } from '../domain/appearance';

export const STORAGE_KEY = 'notebooklm-folders:state';

/**
 * Minimal key/value backend abstraction so the service can run on
 * chrome.storage.local in the extension and on an in-memory map in tests.
 */
export interface KeyValueStorage {
  get(key: string): Promise<Record<string, unknown> | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  runExclusive<T>(operation: () => Promise<T>): Promise<T>;
}

interface LockMessage {
  type?: string;
  acquired?: boolean;
  requestId?: number;
  ok?: boolean;
  error?: string;
  lockLost?: boolean;
}

function storageLockError(): Error {
  const error = new Error('Storage lock disconnected');
  error.name = 'StorageLockError';
  return error;
}

function isStorageLockError(error: unknown): boolean {
  return error instanceof Error && error.name === 'StorageLockError';
}

function disconnectPort(port: chrome.runtime.Port): void {
  try {
    port.disconnect();
  } catch {
    // Already disconnected.
  }
}

export class ChromeStorageBackend implements KeyValueStorage {
  private exclusiveQueue: Promise<void> = Promise.resolve();
  private activeLockPort: chrome.runtime.Port | null = null;
  private requestCounter = 0;

  async get(key: string): Promise<Record<string, unknown> | undefined> {
    const result = await chrome.storage.local.get(key);
    return result as Record<string, unknown>;
  }

  async set(key: string, value: unknown): Promise<void> {
    const port = this.activeLockPort;
    if (!port) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
    await this.setThroughLock(port, key, value);
  }

  async remove(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  }

  runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.exclusiveQueue.then(() => this.runWithRetry(operation));
    this.exclusiveQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async runWithRetry<T>(operation: () => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let port: chrome.runtime.Port | null = null;
      try {
        port = await this.acquireLock();
        this.activeLockPort = port;
        return await operation();
      } catch (error) {
        if (!isStorageLockError(error) || attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
      } finally {
        if (this.activeLockPort === port) this.activeLockPort = null;
        if (port) {
          try {
            port.postMessage({ type: 'release' });
          } catch {
            // Disconnect below also releases the lock.
          }
          disconnectPort(port);
        }
      }
    }
    throw storageLockError();
  }

  private async acquireLock(): Promise<chrome.runtime.Port> {
    const port = chrome.runtime.connect({ name: 'rob-notebooklm:storage-lock' });
    try {
      await new Promise<void>((resolve, reject) => {
        const cleanup = (): void => {
          port.onMessage.removeListener(onMessage);
          port.onDisconnect.removeListener(onDisconnect);
        };
        const onMessage = (message: LockMessage): void => {
          if (!message.acquired) return;
          cleanup();
          resolve();
        };
        const onDisconnect = (): void => {
          cleanup();
          reject(storageLockError());
        };
        port.onMessage.addListener(onMessage);
        port.onDisconnect.addListener(onDisconnect);
        try {
          port.postMessage({ type: 'acquire' });
        } catch {
          cleanup();
          reject(storageLockError());
        }
      });
      return port;
    } catch (error) {
      disconnectPort(port);
      throw error;
    }
  }

  private async setThroughLock(
    port: chrome.runtime.Port,
    key: string,
    value: unknown,
  ): Promise<void> {
    const requestId = ++this.requestCounter;
    await new Promise<void>((resolve, reject) => {
      const cleanup = (): void => {
        port.onMessage.removeListener(onMessage);
        port.onDisconnect.removeListener(onDisconnect);
      };
      const onMessage = (message: LockMessage): void => {
        if (message.type !== 'setResult' || message.requestId !== requestId) return;
        cleanup();
        if (message.ok) resolve();
        else if (message.lockLost) reject(storageLockError());
        else reject(new Error(message.error || 'Storage write failed'));
      };
      const onDisconnect = (): void => {
        cleanup();
        reject(storageLockError());
      };
      port.onMessage.addListener(onMessage);
      port.onDisconnect.addListener(onDisconnect);
      try {
        port.postMessage({ type: 'set', requestId, key, value });
      } catch {
        cleanup();
        reject(storageLockError());
      }
    });
  }
}

export class InMemoryStorageBackend implements KeyValueStorage {
  private readonly map = new Map<string, unknown>();
  private exclusiveQueue: Promise<void> = Promise.resolve();

  async get(key: string): Promise<Record<string, unknown> | undefined> {
    return this.map.has(key) ? { [key]: this.map.get(key) } : undefined;
  }

  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.map.delete(key);
  }

  runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.exclusiveQueue.then(operation);
    this.exclusiveQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

export type StorageListener = (state: StorageData) => void;

export class StorageService {
  private state: StorageData = emptyStorageData();
  private readonly listeners = new Set<StorageListener>();
  private commitQueue: Promise<void> = Promise.resolve();

  constructor(private readonly backend: KeyValueStorage) {}

  async init(): Promise<void> {
    await this.backend.runExclusive(async () => {
      const raw = await this.backend.get(STORAGE_KEY);
      const stored = raw?.[STORAGE_KEY] as Partial<StorageData> | undefined;
      if (!stored || typeof stored !== 'object') {
        this.state = emptyStorageData();
        await this.persist();
      } else {
        // Loading an old state must never overwrite a newer writer on startup.
        this.state = this.migrate(stored);
      }
    });
  }

  /** Re-reads from the backend and notifies. Used when another context
   *  (side panel / content script) changed the stored state. */
  async reload(): Promise<void> {
    await this.enqueue(() =>
      this.backend.runExclusive(async () => {
        const raw = await this.backend.get(STORAGE_KEY);
        const stored = raw?.[STORAGE_KEY] as Partial<StorageData> | undefined;
        this.state =
          stored && typeof stored === 'object' ? this.migrate(stored) : emptyStorageData();
        this.emit();
      }),
    );
  }

  /**
   * Schema migrations land here. Only v1 exists today; future versions
   * (v1 -> v2 -> ...) chain transformations before validation/repair.
   */
  private migrate(stored: Partial<StorageData>): StorageData {
    const data: StorageData = {
      schemaVersion: SCHEMA_VERSION,
      folders: Array.isArray(stored.folders) ? stored.folders : [],
      assignments:
        stored.assignments && typeof stored.assignments === 'object'
          ? stored.assignments
          : {},
      rules: Array.isArray(stored.rules) ? stored.rules : [],
      appearance: normalizeAppearance(stored.appearance),
      ...(typeof stored.lastMutationId === 'string'
        ? { lastMutationId: stored.lastMutationId }
        : {}),
    };
    data.folders = repairOrphanFolders(data.folders);
    return data;
  }

  getState(): StorageData {
    return this.state;
  }

  subscribe(listener: StorageListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.state);
  }

  private async persist(): Promise<void> {
    await this.backend.set(STORAGE_KEY, this.state);
  }

  /** Serializes local writers; a rejected operation never blocks the queue. */
  private enqueue(operation: () => Promise<void>): Promise<void> {
    const result = this.commitQueue.then(operation);
    this.commitQueue = result.catch(() => undefined);
    return result;
  }

  /** Re-reads the latest stored base, clones, mutates, persists and notifies.
   *  Returning false from the mutator aborts without a write or notification. */
  private commit(mutator: (draft: StorageData) => boolean | void): Promise<void> {
    const mutationId = generateId();
    return this.enqueue(() =>
      this.backend.runExclusive(async () => {
        const raw = await this.backend.get(STORAGE_KEY);
        const stored = raw?.[STORAGE_KEY] as Partial<StorageData> | undefined;
        if (stored && typeof stored === 'object' && stored.lastMutationId === mutationId) {
          // A previous attempt persisted but its confirmation was lost.
          this.state = this.migrate(stored);
          this.emit();
          return;
        }
        const base =
          stored && typeof stored === 'object' ? this.migrate(stored) : emptyStorageData();
        const draft = JSON.parse(JSON.stringify(base)) as StorageData;
        if (mutator(draft) === false) {
          this.state = base;
          return;
        }
        draft.schemaVersion = SCHEMA_VERSION;
        draft.lastMutationId = mutationId;
        await this.backend.set(STORAGE_KEY, draft);
        this.state = draft;
        this.emit();
      }),
    );
  }

  async createFolder(name: string, parentId: string | null = null): Promise<FolderNode> {
    let folder!: FolderNode;
    await this.commit((draft) => {
      folder = {
        id: generateId(),
        name: name.trim(),
        parentId,
        order: nextOrder(draft.folders, parentId),
      };
      draft.folders.push(folder);
    });
    return folder;
  }

  async renameFolder(id: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) return;
    await this.commit((draft) => {
      const folder = draft.folders.find((f) => f.id === id);
      if (folder) folder.name = trimmed;
    });
  }

  /** Returns false (and changes nothing) when the move would create a cycle
   *  or reference unknown folders. */
  async moveFolder(id: string, newParentId: string | null): Promise<boolean> {
    let moved = false;
    await this.commit((draft) => {
      moved = false;
      const folders = moveFolderInTree(draft.folders, id, newParentId);
      if (!folders) return false;
      draft.folders = folders;
      moved = true;
    });
    return moved;
  }

  /** Deletes a folder; child folders and notebooks are reassigned to its parent. */
  async deleteFolder(id: string): Promise<void> {
    await this.commit((draft) => {
      const result = deleteFolderWithReassignment(draft.folders, draft.assignments, id);
      draft.folders = result.folders;
      draft.assignments = result.assignments;
    });
  }

  async toggleFolderCollapsed(id: string): Promise<void> {
    await this.commit((draft) => {
      const folder = draft.folders.find((f) => f.id === id);
      if (folder) folder.collapsed = !folder.collapsed;
    });
  }

  async assignNotebook(input: {
    notebookId: string;
    title: string;
    url: string;
    folderId: string | null;
  }): Promise<void> {
    await this.commit((draft) => {
      const existing = draft.assignments[input.notebookId];
      draft.assignments[input.notebookId] = {
        notebookId: input.notebookId,
        lastKnownTitle: input.title,
        lastKnownUrl: input.url,
        folderId: input.folderId,
        tags: existing?.tags ?? [],
        pinned: existing?.pinned ?? false,
        updatedAt: new Date().toISOString(),
      };
    });
  }

  async setPinned(notebookId: string, pinned: boolean): Promise<void> {
    await this.commit((draft) => {
      const assignment = draft.assignments[notebookId];
      if (assignment) {
        assignment.pinned = pinned;
        assignment.updatedAt = new Date().toISOString();
      }
    });
  }

  /**
   * Creates Uncategorized assignments for newly discovered notebooks and
   * refreshes title/URL metadata for known ones. No-op when nothing changed.
   * Returns the ids of newly created assignments (not mere metadata refreshes).
   */
  async ensureAssignments(
    notebooks: Array<{ id: string; title: string; url: string }>,
  ): Promise<string[]> {
    const newIds: string[] = [];
    await this.commit((draft) => {
      newIds.length = 0;
      const changed = notebooks.filter((n) => {
        const existing = draft.assignments[n.id];
        return (
          !existing || existing.lastKnownTitle !== n.title || existing.lastKnownUrl !== n.url
        );
      });
      if (changed.length === 0) return false;
      for (const n of changed) {
        const existing = draft.assignments[n.id];
        if (!existing) newIds.push(n.id);
        draft.assignments[n.id] = {
          notebookId: n.id,
          lastKnownTitle: n.title,
          lastKnownUrl: n.url,
          folderId: existing?.folderId ?? null,
          tags: existing?.tags ?? [],
          pinned: existing?.pinned ?? false,
          updatedAt: new Date().toISOString(),
        };
      }
    });
    return newIds;
  }

  /** Atomic overwrite with an already-validated import (Replace mode). */
  async replaceAll(data: StorageData): Promise<void> {
    await this.commit((draft) => {
      draft.folders = data.folders;
      draft.assignments = data.assignments;
      draft.rules = data.rules;
    });
  }

  /** Merge an already-validated import into the current state (Merge mode).
   *  Optional per-notebook resolutions override the newest-updatedAt rule. */
  async mergeFrom(
    incoming: StorageData,
    resolutions?: ReadonlyMap<string, MergeResolution>,
  ): Promise<void> {
    await this.commit((draft) => {
      const merged = mergeStates(draft, incoming, resolutions);
      draft.folders = merged.folders;
      draft.assignments = merged.assignments;
      draft.rules = merged.rules;
    });
  }

  /** Returns null (and changes nothing) for invalid patterns or unknown targets. */
  async addRule(input: {
    pattern: string;
    mode: 'contains' | 'regex';
    targetFolderId: string;
    tagsToAdd?: string[];
  }): Promise<AutoRule | null> {
    const pattern = input.pattern.trim();
    if (!pattern) return null;
    if (input.mode === 'regex' && !isValidRegex(pattern)) return null;
    let rule: AutoRule | null = null;
    await this.commit((draft) => {
      rule = null;
      if (!draft.folders.some((folder) => folder.id === input.targetFolderId)) return false;
      rule = {
        id: generateId(),
        pattern,
        mode: input.mode,
        targetFolderId: input.targetFolderId,
        ...(input.tagsToAdd && input.tagsToAdd.length > 0
          ? { tagsToAdd: input.tagsToAdd }
          : {}),
        enabled: true,
      };
      draft.rules.push(rule);
    });
    return rule;
  }

  async deleteRule(id: string): Promise<void> {
    await this.commit((draft) => {
      draft.rules = draft.rules.filter((r) => r.id !== id);
    });
  }

  async setRuleEnabled(id: string, enabled: boolean): Promise<void> {
    await this.commit((draft) => {
      const rule = draft.rules.find((r) => r.id === id);
      if (rule) rule.enabled = enabled;
    });
  }

  /**
   * Applies enabled rules to the given notebooks, but only to those whose
   * folderId is still unset. Returns how many notebooks were categorized.
   */
  async applyRulesTo(notebookIds: string[] | null): Promise<number> {
    let applied = 0;
    await this.commit((draft) => {
      applied = 0;
      const ids = notebookIds === null ? null : new Set(notebookIds);
      const candidates = Object.values(draft.assignments)
        .filter(
          (assignment) =>
            assignment.folderId === null &&
            (ids === null || ids.has(assignment.notebookId)),
        )
        .map((assignment) => ({
          id: assignment.notebookId,
          title: assignment.lastKnownTitle,
        }));
      const matches = evaluateRules(draft.rules, candidates, draft.assignments).filter(
        (match) => draft.folders.some((folder) => folder.id === match.folderId),
      );
      for (const match of matches) {
        const assignment = draft.assignments[match.notebookId];
        if (!assignment || assignment.folderId !== null) continue;
        assignment.folderId = match.folderId;
        assignment.tags = [...new Set([...assignment.tags, ...match.tagsToAdd])];
        assignment.updatedAt = new Date().toISOString();
        applied += 1;
      }
      if (applied === 0) return false;
    });
    return applied;
  }

  async applyRulesToUncategorized(): Promise<number> {
    return this.applyRulesTo(null);
  }

  async bulkAssign(notebookIds: string[], folderId: string | null): Promise<void> {
    await this.commit((draft) => {
      for (const id of notebookIds) {
        const assignment = draft.assignments[id];
        if (assignment) {
          assignment.folderId = folderId;
          assignment.updatedAt = new Date().toISOString();
        }
      }
    });
  }

  async bulkSetPinned(notebookIds: string[], pinned: boolean): Promise<void> {
    await this.commit((draft) => {
      for (const id of notebookIds) {
        const assignment = draft.assignments[id];
        if (assignment) {
          assignment.pinned = pinned;
          assignment.updatedAt = new Date().toISOString();
        }
      }
    });
  }

  async bulkAddTag(notebookIds: string[], tag: string): Promise<void> {
    const trimmed = tag.trim();
    if (!trimmed) return;
    await this.commit((draft) => {
      for (const id of notebookIds) {
        const assignment = draft.assignments[id];
        if (assignment && !assignment.tags.includes(trimmed)) {
          assignment.tags.push(trimmed);
          assignment.updatedAt = new Date().toISOString();
        }
      }
    });
  }

  /** Swaps order with the previous/next sibling. False at boundaries or
   *  for unknown folders. */
  async reorderFolder(id: string, direction: 'up' | 'down'): Promise<boolean> {
    let reordered = false;
    await this.commit((draft) => {
      reordered = false;
      const folders = reorderFolderInTree(draft.folders, id, direction);
      if (!folders) return false;
      draft.folders = folders;
      reordered = true;
    });
    return reordered;
  }

  async setFolderColor(id: string, color: string | null): Promise<void> {
    await this.commit((draft) => {
      const folder = draft.folders.find((f) => f.id === id);
      if (!folder) return;
      if (color === null) delete folder.color;
      else folder.color = color;
    });
  }

  async setAppearance(patch: Partial<AppearanceSettings>): Promise<void> {
    await this.commit((draft) => {
      draft.appearance = normalizeAppearance({ ...draft.appearance, ...patch });
    });
  }

  /** Renames a tag everywhere, including rules, and deduplicates collisions. */
  async renameTag(oldTag: string, newTag: string): Promise<number> {
    const previous = oldTag.trim();
    const next = newTag.trim();
    if (!previous || !next || previous === next) return 0;
    let changed = 0;
    let mutated = false;
    await this.commit((draft) => {
      changed = 0;
      mutated = false;
      for (const assignment of Object.values(draft.assignments)) {
        if (!assignment.tags.includes(previous)) continue;
        assignment.tags = [
          ...new Set(assignment.tags.map((tag) => (tag === previous ? next : tag))),
        ];
        assignment.updatedAt = new Date().toISOString();
        changed += 1;
        mutated = true;
      }
      for (const rule of draft.rules) {
        if (!rule.tagsToAdd?.includes(previous)) continue;
        rule.tagsToAdd = [
          ...new Set(rule.tagsToAdd.map((tag) => (tag === previous ? next : tag))),
        ];
        mutated = true;
      }
      if (!mutated) return false;
    });
    return changed;
  }

  /** Removes a tag from assignments and rules. Returns affected notebooks. */
  async deleteTag(tag: string): Promise<number> {
    const target = tag.trim();
    if (!target) return 0;
    let changed = 0;
    let mutated = false;
    await this.commit((draft) => {
      changed = 0;
      mutated = false;
      for (const assignment of Object.values(draft.assignments)) {
        if (!assignment.tags.includes(target)) continue;
        assignment.tags = assignment.tags.filter((candidate) => candidate !== target);
        assignment.updatedAt = new Date().toISOString();
        changed += 1;
        mutated = true;
      }
      for (const rule of draft.rules) {
        if (!rule.tagsToAdd?.includes(target)) continue;
        rule.tagsToAdd = rule.tagsToAdd.filter((candidate) => candidate !== target);
        mutated = true;
      }
      if (!mutated) return false;
    });
    return changed;
  }

  /** Deletes assignments (e.g. notebooks no longer present in the DOM).
   *  Returns how many were removed. */
  async removeAssignments(notebookIds: string[]): Promise<number> {
    let removed = 0;
    await this.commit((draft) => {
      removed = 0;
      const existing = [...new Set(notebookIds)].filter((id) => draft.assignments[id]);
      if (existing.length === 0) return false;
      for (const id of existing) {
        delete draft.assignments[id];
        removed += 1;
      }
    });
    return removed;
  }
}

function nextOrder(folders: FolderNode[], parentId: string | null): number {
  return (
    folders.filter((f) => f.parentId === parentId).reduce((m, f) => Math.max(m, f.order), -1) + 1
  );
}
