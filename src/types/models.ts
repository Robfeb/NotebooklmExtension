import { DEFAULT_APPEARANCE } from '../domain/appearance';
import type { AppearanceSettings } from '../domain/appearance';

export interface FolderNode {
  id: string; // uuid / nanoid
  name: string;
  parentId: string | null; // null => root folder
  color?: string; // optional hex/token
  order: number;
  collapsed?: boolean;
}

export interface NotebookAssignment {
  notebookId: string;
  lastKnownTitle: string;
  lastKnownUrl: string;
  folderId: string | null; // null => Uncategorized / Root
  tags: string[]; // complementary local tags
  pinned?: boolean;
  updatedAt: string; // ISO-8601
}

export interface AutoRule {
  id: string;
  pattern: string; // case-insensitive substring or regex string
  mode: 'contains' | 'regex';
  targetFolderId: string;
  tagsToAdd?: string[];
  enabled: boolean;
}

export interface BackupPayload {
  format: 'notebooklm-folders-backup';
  schemaVersion: 1;
  exportedAt: string;
  folders: FolderNode[];
  assignments: Record<string, NotebookAssignment>;
  rules: AutoRule[];
}

export const SCHEMA_VERSION = 1;

export interface StorageData {
  schemaVersion: number;
  folders: FolderNode[];
  assignments: Record<string, NotebookAssignment>;
  rules: AutoRule[];
  /** Local look-and-feel preferences; deliberately excluded from backups. */
  appearance: AppearanceSettings;
  /** Idempotency marker for retries after a storage-lock disconnect. */
  lastMutationId?: string;
}

export function emptyStorageData(): StorageData {
  return {
    schemaVersion: SCHEMA_VERSION,
    folders: [],
    assignments: {},
    rules: [],
    appearance: { ...DEFAULT_APPEARANCE },
  };
}
