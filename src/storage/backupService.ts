import type {
  AutoRule,
  BackupPayload,
  FolderNode,
  NotebookAssignment,
  StorageData,
} from '../types/models';
import { SCHEMA_VERSION } from '../types/models';
import { repairOrphanFolders, wouldCreateCycle } from '../domain/folderTree';
import { isValidFolderColor } from '../domain/folderColors';
import { isValidRegex } from '../rules/ruleEngine';
import { normalizeAppearance } from '../domain/appearance';
import { isSafeNotebookUrl } from '../adapter/notebookId';

export const BACKUP_FORMAT = 'notebooklm-folders-backup';

export function buildBackupPayload(
  state: StorageData,
  exportedAt: string = new Date().toISOString(),
): BackupPayload {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    folders: state.folders,
    assignments: state.assignments,
    rules: state.rules,
  };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  payload: BackupPayload | null;
}

/**
 * Validates an imported backup: envelope, entry shapes and referential
 * integrity (duplicate ids, dangling parentId/folderId/targetFolderId,
 * parentId cycles, invalid regexes). Strict: any error blocks the import.
 */
export function validateBackupPayload(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['payload must be an object'], payload: null };
  }
  const obj = raw as Record<string, unknown>;
  const errors: string[] = [];
  if (obj.format !== BACKUP_FORMAT) errors.push(`format must be "${BACKUP_FORMAT}"`);
  if (obj.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${SCHEMA_VERSION}`);
  }

  const folders = validateFolders(obj.folders, errors);
  const assignments = validateAssignments(obj.assignments, folders, errors);
  const rules = validateRules(obj.rules, folders, errors);

  if (errors.length > 0) return { ok: false, errors, payload: null };
  return {
    ok: true,
    errors: [],
    payload: {
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
      folders,
      assignments,
      rules,
    },
  };
}

function validateFolders(raw: unknown, errors: string[]): FolderNode[] {
  if (!Array.isArray(raw)) {
    errors.push('folders must be an array');
    return [];
  }
  const folders: FolderNode[] = [];
  const ids = new Set<string>();
  raw.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`folders[${index}] must be an object`);
      return;
    }
    const f = entry as Record<string, unknown>;
    if (typeof f.id !== 'string' || f.id.length === 0) {
      errors.push(`folders[${index}].id must be a non-empty string`);
      return;
    }
    if (typeof f.name !== 'string') {
      errors.push(`folders[${index}].name must be a string`);
      return;
    }
    if (f.parentId !== null && typeof f.parentId !== 'string') {
      errors.push(`folders[${index}].parentId must be a string or null`);
      return;
    }
    if (typeof f.order !== 'number' || !Number.isFinite(f.order)) {
      errors.push(`folders[${index}].order must be a finite number`);
      return;
    }
    if (
      f.color !== undefined &&
      (typeof f.color !== 'string' || !isValidFolderColor(f.color))
    ) {
      errors.push(`folders[${index}].color must be a hex color like "#0b57d0"`);
      return;
    }
    if (ids.has(f.id)) {
      errors.push(`duplicate folder id "${f.id}"`);
      return;
    }
    ids.add(f.id);
    folders.push({
      id: f.id,
      name: f.name,
      parentId: f.parentId as string | null,
      order: f.order,
      ...(typeof f.color === 'string' ? { color: f.color } : {}),
      ...(typeof f.collapsed === 'boolean' ? { collapsed: f.collapsed } : {}),
    });
  });
  for (const f of folders) {
    if (f.parentId !== null && !ids.has(f.parentId)) {
      errors.push(`folder "${f.id}" has dangling parentId "${f.parentId}"`);
    }
  }
  for (const f of folders) {
    if (f.parentId !== null && wouldCreateCycle(folders, f.id, f.parentId)) {
      errors.push(`folder "${f.id}" is part of a parentId cycle`);
    }
  }
  return folders;
}

function validateAssignments(
  raw: unknown,
  folders: FolderNode[],
  errors: string[],
): Record<string, NotebookAssignment> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    errors.push('assignments must be an object');
    return {};
  }
  const folderIds = new Set(folders.map((f) => f.id));
  const assignments: Record<string, NotebookAssignment> = {};
  for (const [key, entry] of Object.entries(raw)) {
    const label = `assignments["${key}"]`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${label} must be an object`);
      continue;
    }
    const a = entry as Record<string, unknown>;
    if (typeof a.notebookId !== 'string' || a.notebookId.length === 0) {
      errors.push(`${label}.notebookId must be a non-empty string`);
      continue;
    }
    if (typeof a.lastKnownTitle !== 'string' || typeof a.lastKnownUrl !== 'string') {
      errors.push(`${label}.lastKnownTitle/lastKnownUrl must be strings`);
      continue;
    }
    if (!isSafeNotebookUrl(a.lastKnownUrl)) {
      errors.push(
        `${label}.lastKnownUrl must be an https://notebooklm.google.com or https://notebook.google.com URL`,
      );
      continue;
    }
    if (a.folderId !== null && typeof a.folderId !== 'string') {
      errors.push(`${label}.folderId must be a string or null`);
      continue;
    }
    if (!Array.isArray(a.tags) || !a.tags.every((tag) => typeof tag === 'string')) {
      errors.push(`${label}.tags must be an array of strings`);
      continue;
    }
    if (typeof a.updatedAt !== 'string' || !Number.isFinite(Date.parse(a.updatedAt))) {
      errors.push(`${label}.updatedAt must be a valid date string`);
      continue;
    }
    if (a.folderId !== null && !folderIds.has(a.folderId as string)) {
      errors.push(`${label} has dangling folderId "${a.folderId}"`);
      continue;
    }
    assignments[key] = {
      notebookId: a.notebookId,
      lastKnownTitle: a.lastKnownTitle,
      lastKnownUrl: a.lastKnownUrl,
      folderId: a.folderId as string | null,
      tags: a.tags as string[],
      ...(typeof a.pinned === 'boolean' ? { pinned: a.pinned } : {}),
      updatedAt: a.updatedAt,
    };
  }
  return assignments;
}

function validateRules(raw: unknown, folders: FolderNode[], errors: string[]): AutoRule[] {
  if (!Array.isArray(raw)) {
    errors.push('rules must be an array');
    return [];
  }
  const folderIds = new Set(folders.map((f) => f.id));
  const rules: AutoRule[] = [];
  const ids = new Set<string>();
  raw.forEach((entry, index) => {
    const label = `rules[${index}]`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${label} must be an object`);
      return;
    }
    const r = entry as Record<string, unknown>;
    if (typeof r.id !== 'string' || r.id.length === 0) {
      errors.push(`${label}.id must be a non-empty string`);
      return;
    }
    if (ids.has(r.id)) {
      errors.push(`duplicate rule id "${r.id}"`);
      return;
    }
    if (typeof r.pattern !== 'string' || r.pattern.length === 0) {
      errors.push(`${label}.pattern must be a non-empty string`);
      return;
    }
    if (r.mode !== 'contains' && r.mode !== 'regex') {
      errors.push(`${label}.mode must be "contains" or "regex"`);
      return;
    }
    if (typeof r.targetFolderId !== 'string' || !folderIds.has(r.targetFolderId)) {
      errors.push(`${label} has dangling targetFolderId "${r.targetFolderId}"`);
      return;
    }
    if (typeof r.enabled !== 'boolean') {
      errors.push(`${label}.enabled must be a boolean`);
      return;
    }
    if (
      r.tagsToAdd !== undefined &&
      (!Array.isArray(r.tagsToAdd) || !r.tagsToAdd.every((tag) => typeof tag === 'string'))
    ) {
      errors.push(`${label}.tagsToAdd must be an array of strings`);
      return;
    }
    if (r.mode === 'regex' && !isValidRegex(r.pattern)) {
      errors.push(`${label} has an invalid regex pattern`);
      return;
    }
    ids.add(r.id);
    rules.push({
      id: r.id,
      pattern: r.pattern,
      mode: r.mode,
      targetFolderId: r.targetFolderId,
      ...(Array.isArray(r.tagsToAdd) ? { tagsToAdd: r.tagsToAdd as string[] } : {}),
      enabled: r.enabled,
    });
  });
  return rules;
}

/**
 * Merge mode: upsert by id.
 * - Folders: incoming scalars win; an incoming parentId is only applied when it
 *   exists in the merged set and creates no cycle, otherwise the current
 *   parentId is kept (or null).
 * - Assignments: on id conflict the newest updatedAt wins.
 * - Rules: upsert by id, incoming wins.
 * Defensive final pass: dangling assignment folderIds become null and rules
 * with dangling targets are dropped. Inputs are never mutated.
 */
export type MergeResolution = 'current' | 'incoming';

function compareUpdatedAt(a: string, b: string): number {
  const aTime = Date.parse(a);
  const bTime = Date.parse(b);
  if (Number.isFinite(aTime) && Number.isFinite(bTime)) return aTime - bTime;
  if (Number.isFinite(aTime)) return 1;
  if (Number.isFinite(bTime)) return -1;
  return a === b ? 0 : a > b ? 1 : -1;
}

export function mergeStates(
  current: StorageData,
  incoming: StorageData,
  resolutions?: ReadonlyMap<string, MergeResolution>,
): StorageData {
  const folders = new Map<string, FolderNode>();
  for (const f of current.folders) folders.set(f.id, { ...f });
  for (const f of incoming.folders) {
    const existing = folders.get(f.id);
    folders.set(f.id, existing ? { ...existing, ...f } : { ...f });
  }

  const list = [...folders.values()];
  for (const f of list) {
    if (f.parentId === null) continue;
    const parentExists = folders.has(f.parentId);
    const cyclic = parentExists && wouldCreateCycle(list, f.id, f.parentId);
    if (!parentExists || cyclic) {
      const fallback = current.folders.find((c) => c.id === f.id)?.parentId ?? null;
      const fallbackValid =
        fallback === null ||
        (folders.has(fallback) && !wouldCreateCycle(list, f.id, fallback));
      f.parentId = fallbackValid ? fallback : null;
    }
  }
  // Final safety: detach anything still caught in a cycle.
  for (const f of list) {
    if (f.parentId !== null && wouldCreateCycle(list, f.id, f.parentId)) {
      f.parentId = null;
    }
  }
  const mergedFolders = repairOrphanFolders(list);
  const folderIds = new Set(mergedFolders.map((f) => f.id));

  const assignments: Record<string, NotebookAssignment> = {};
  for (const [key, a] of Object.entries(current.assignments)) {
    assignments[key] = { ...a, tags: [...a.tags] };
  }
  for (const [key, a] of Object.entries(incoming.assignments)) {
    const existing = assignments[key];
    const resolution = resolutions?.get(key);
    if (resolution === 'current' && existing) continue;
    if (
      resolution === 'incoming' ||
      !existing ||
      compareUpdatedAt(a.updatedAt, existing.updatedAt) >= 0
    ) {
      assignments[key] = { ...a, tags: [...a.tags] };
    }
  }
  for (const a of Object.values(assignments)) {
    if (a.folderId !== null && !folderIds.has(a.folderId)) a.folderId = null;
  }

  const rulesById = new Map<string, AutoRule>();
  for (const r of current.rules) rulesById.set(r.id, { ...r });
  for (const r of incoming.rules) rulesById.set(r.id, { ...r });
  const rules = [...rulesById.values()].filter((r) => folderIds.has(r.targetFolderId));

  return {
    schemaVersion: SCHEMA_VERSION,
    folders: mergedFolders,
    assignments,
    rules,
    // Appearance is local to this Brave profile and is not merged from backups.
    appearance: normalizeAppearance(current.appearance),
  };
}

export interface MergeConflict {
  notebookId: string;
  title: string;
  currentFolderId: string | null;
  incomingFolderId: string | null;
  currentUpdatedAt: string;
  incomingUpdatedAt: string;
}

/**
 * Lists assignment conflicts between current and incoming state: notebooks
 * present in both whose folder, title, pin or tags differ. Used by the
 * optional "ask on conflicts" merge mode; unresolved conflicts fall back to
 * the newest updatedAt.
 */
export function findMergeConflicts(
  current: StorageData,
  incoming: StorageData,
): MergeConflict[] {
  const conflicts: MergeConflict[] = [];
  for (const [key, inc] of Object.entries(incoming.assignments)) {
    const cur = current.assignments[key];
    if (!cur) continue;
    const differs =
      cur.folderId !== inc.folderId ||
      cur.lastKnownTitle !== inc.lastKnownTitle ||
      (cur.pinned ?? false) !== (inc.pinned ?? false) ||
      cur.tags.join('\u0000') !== inc.tags.join('\u0000');
    if (differs) {
      conflicts.push({
        notebookId: key,
        title: inc.lastKnownTitle || cur.lastKnownTitle,
        currentFolderId: cur.folderId,
        incomingFolderId: inc.folderId,
        currentUpdatedAt: cur.updatedAt,
        incomingUpdatedAt: inc.updatedAt,
      });
    }
  }
  return conflicts;
}
