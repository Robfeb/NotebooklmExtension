import type { NotebookRef } from '../adapter/notebookId';
import type { FolderNode, NotebookAssignment } from '../types/models';
import { getDescendantIds } from '../domain/folderTree';

export type ViewState =
  | { kind: 'folders' }
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'uncategorized' }
  | { kind: 'missing' }
  | { kind: 'folder'; folderId: string };

export interface NotebookListItem {
  id: string;
  title: string;
  url: string;
  folderId: string | null;
  folderName: string | null;
  pinned: boolean;
  tags: string[];
  inDom: boolean;
}

/**
 * Joins persisted assignments with currently detected notebooks. Detected
 * titles/URLs win (fresher); assignments provide folders, tags and pins.
 * Notebooks whose folderId dangles are treated as uncategorized.
 * Result is sorted by title.
 */
export function buildNotebookList(
  assignments: Record<string, NotebookAssignment>,
  folders: FolderNode[],
  detected: NotebookRef[],
): NotebookListItem[] {
  const detectedById = new Map(detected.map((n) => [n.id, n]));
  const folderById = new Map(folders.map((f) => [f.id, f]));
  return Object.values(assignments)
    .map((a) => {
      const det = detectedById.get(a.notebookId);
      const folder = a.folderId ? folderById.get(a.folderId) : undefined;
      return {
        id: a.notebookId,
        title: det?.title || a.lastKnownTitle,
        url: det?.url || a.lastKnownUrl,
        folderId: folder ? a.folderId : null,
        folderName: folder?.name ?? null,
        pinned: a.pinned ?? false,
        tags: a.tags,
        inDom: Boolean(det),
      };
    })
    .sort((x, y) => x.title.localeCompare(y.title));
}

/**
 * Selects the visible items for a view. A non-empty search query overrides the
 * view and matches across title, folder name and tags (case-insensitive).
 * Folder views include notebooks in descendant folders (matches count badges).
 */
export function selectItems(
  items: NotebookListItem[],
  view: ViewState,
  query: string,
  folders: FolderNode[],
): NotebookListItem[] {
  const trimmed = query.trim();
  if (trimmed) {
    const q = trimmed.toLowerCase();
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.folderName ?? '').toLowerCase().includes(q) ||
        item.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }
  switch (view.kind) {
    case 'all':
      return items;
    case 'pinned':
      return items.filter((item) => item.pinned);
    case 'uncategorized':
      return items.filter((item) => item.folderId === null);
    case 'missing':
      return items.filter((item) => !item.inDom);
    case 'folder': {
      const ids = getDescendantIds(folders, view.folderId);
      ids.add(view.folderId);
      return items.filter((item) => item.folderId !== null && ids.has(item.folderId));
    }
    case 'folders':
      return [];
  }
}
