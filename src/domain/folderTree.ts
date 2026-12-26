import type { FolderNode, NotebookAssignment } from '../types/models';

export interface FolderTreeNode extends FolderNode {
  children: FolderTreeNode[];
}

export function getChildren(folders: FolderNode[], parentId: string | null): FolderNode[] {
  return folders.filter((f) => f.parentId === parentId).sort((a, b) => a.order - b.order);
}

export function getDescendantIds(folders: FolderNode[], folderId: string): Set<string> {
  const result = new Set<string>();
  const stack = [folderId];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    for (const f of folders) {
      if (f.parentId === current && !result.has(f.id)) {
        result.add(f.id);
        stack.push(f.id);
      }
    }
  }
  return result;
}

/** Pure cycle check: true when moving `folderId` under `newParentId` would create a cycle. */
export function wouldCreateCycle(
  folders: FolderNode[],
  folderId: string,
  newParentId: string | null,
): boolean {
  if (newParentId === null) return false;
  if (newParentId === folderId) return true;
  return getDescendantIds(folders, folderId).has(newParentId);
}

/** Full move validation: both ids must exist and the move must not create a cycle. */
export function canMoveFolder(
  folders: FolderNode[],
  folderId: string,
  newParentId: string | null,
): boolean {
  if (!folders.some((f) => f.id === folderId)) return false;
  if (newParentId !== null && !folders.some((f) => f.id === newParentId)) return false;
  return !wouldCreateCycle(folders, folderId, newParentId);
}

/**
 * Returns a new folders array with the move applied, or null when the move is
 * invalid. The moved folder is appended at the end of its new siblings.
 * The input array is never mutated.
 */
export function moveFolder(
  folders: FolderNode[],
  folderId: string,
  newParentId: string | null,
): FolderNode[] | null {
  if (!canMoveFolder(folders, folderId, newParentId)) return null;
  const maxOrder = getChildren(folders, newParentId).reduce((m, f) => Math.max(m, f.order), -1);
  return folders.map((f) =>
    f.id === folderId ? { ...f, parentId: newParentId, order: maxOrder + 1 } : f,
  );
}

/**
 * Deletes a folder and safely reassigns its contents: child folders move to the
 * deleted folder's parent, and notebooks assigned to it move to the same parent
 * (or to Uncategorized when the deleted folder was at root).
 */
export function deleteFolderWithReassignment(
  folders: FolderNode[],
  assignments: Record<string, NotebookAssignment>,
  folderId: string,
): { folders: FolderNode[]; assignments: Record<string, NotebookAssignment> } {
  const target = folders.find((f) => f.id === folderId);
  if (!target) return { folders, assignments };
  const newParentId = target.parentId;
  const nextFolders = folders
    .filter((f) => f.id !== folderId)
    .map((f) => (f.parentId === folderId ? { ...f, parentId: newParentId } : f));
  const nextAssignments: Record<string, NotebookAssignment> = {};
  for (const [key, a] of Object.entries(assignments)) {
    nextAssignments[key] =
      a.folderId === folderId
        ? { ...a, folderId: newParentId, updatedAt: new Date().toISOString() }
        : a;
  }
  return { folders: nextFolders, assignments: nextAssignments };
}

/** Detaches folders whose parent no longer exists (orphan repair). */
export function repairOrphanFolders(folders: FolderNode[]): FolderNode[] {
  const ids = new Set(folders.map((f) => f.id));
  return folders.map((f) =>
    f.parentId !== null && !ids.has(f.parentId) ? { ...f, parentId: null } : f,
  );
}

/** Builds a nested tree from a flat folder list. Terminates even on cyclic data. */
export function buildTree(folders: FolderNode[]): FolderTreeNode[] {
  const visited = new Set<string>();
  const build = (parentId: string | null): FolderTreeNode[] =>
    getChildren(folders, parentId)
      .filter((f) => !visited.has(f.id))
      .map((f) => {
        visited.add(f.id);
        return { ...f, children: build(f.id) };
      });
  return build(null);
}

export function flattenTree(
  tree: FolderTreeNode[],
): Array<{ folder: FolderNode; depth: number }> {
  const out: Array<{ folder: FolderNode; depth: number }> = [];
  const walk = (nodes: FolderTreeNode[], depth: number): void => {
    for (const n of nodes) {
      out.push({ folder: n, depth });
      walk(n.children, depth + 1);
    }
  };
  walk(tree, 0);
  return out;
}

/** Counts notebooks assigned to a folder or any of its descendants. */
export function countNotebooksRecursive(
  folders: FolderNode[],
  assignments: Record<string, NotebookAssignment>,
  folderId: string,
): number {
  const ids = getDescendantIds(folders, folderId);
  ids.add(folderId);
  return Object.values(assignments).filter(
    (a) => a.folderId !== null && ids.has(a.folderId),
  ).length;
}

/**
 * Swaps a folder's order with its previous ('up') or next ('down') sibling.
 * Returns a new array, or null when the folder is unknown or already at the
 * boundary. The input array is never mutated.
 */
export function reorderFolder(
  folders: FolderNode[],
  folderId: string,
  direction: 'up' | 'down',
): FolderNode[] | null {
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) return null;
  const siblings = getChildren(folders, folder.parentId);
  const index = siblings.findIndex((f) => f.id === folderId);
  if (index === -1) return null;
  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= siblings.length) return null;
  const a = siblings[index];
  const b = siblings[swapIndex];
  return folders.map((f) => {
    if (f.id === a.id) return { ...f, order: b.order };
    if (f.id === b.id) return { ...f, order: a.order };
    return f;
  });
}
