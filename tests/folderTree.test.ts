import { describe, expect, it } from 'vitest';
import {
  buildTree,
  canMoveFolder,
  countNotebooksRecursive,
  deleteFolderWithReassignment,
  flattenTree,
  getDescendantIds,
  moveFolder,
  reorderFolder,
  repairOrphanFolders,
  wouldCreateCycle,
} from '../src/domain/folderTree';
import type { FolderNode, NotebookAssignment } from '../src/types/models';

function folder(partial: Partial<FolderNode> & { id: string }): FolderNode {
  return { name: partial.id, parentId: null, order: 0, ...partial };
}

function assignment(notebookId: string, folderId: string | null): NotebookAssignment {
  return {
    notebookId,
    lastKnownTitle: notebookId,
    lastKnownUrl: `https://notebooklm.google.com/notebook/${notebookId}`,
    folderId,
    tags: [],
    updatedAt: '2024-01-01T00:00:00.000Z',
  };
}

/** a > b > c chain plus an unrelated root d. */
function chainFolders(): FolderNode[] {
  return [
    folder({ id: 'a', order: 0 }),
    folder({ id: 'b', parentId: 'a', order: 0 }),
    folder({ id: 'c', parentId: 'b', order: 0 }),
    folder({ id: 'd', order: 1 }),
  ];
}

describe('wouldCreateCycle', () => {
  it('rejects moving a folder under itself', () => {
    expect(wouldCreateCycle(chainFolders(), 'a', 'a')).toBe(true);
  });

  it('rejects moving a folder under any descendant', () => {
    const folders = chainFolders();
    expect(wouldCreateCycle(folders, 'a', 'b')).toBe(true);
    expect(wouldCreateCycle(folders, 'a', 'c')).toBe(true);
    expect(wouldCreateCycle(folders, 'b', 'c')).toBe(true);
  });

  it('allows moving to root or to an unrelated folder', () => {
    const folders = chainFolders();
    expect(wouldCreateCycle(folders, 'c', null)).toBe(false);
    expect(wouldCreateCycle(folders, 'c', 'd')).toBe(false);
    expect(wouldCreateCycle(folders, 'a', 'd')).toBe(false);
    expect(wouldCreateCycle(folders, 'd', 'a')).toBe(false);
  });
});

describe('canMoveFolder', () => {
  it('rejects unknown source or target ids', () => {
    const folders = chainFolders();
    expect(canMoveFolder(folders, 'nope', null)).toBe(false);
    expect(canMoveFolder(folders, 'a', 'nope')).toBe(false);
  });

  it('accepts valid moves', () => {
    const folders = chainFolders();
    expect(canMoveFolder(folders, 'c', 'd')).toBe(true);
    expect(canMoveFolder(folders, 'b', null)).toBe(true);
  });
});

describe('moveFolder', () => {
  it('returns null on cycle and leaves the input untouched', () => {
    const folders = chainFolders();
    expect(moveFolder(folders, 'a', 'c')).toBeNull();
    expect(folders.find((f) => f.id === 'a')?.parentId).toBeNull();
  });

  it('applies the move on a new array and appends order at destination', () => {
    const folders = chainFolders();
    const moved = moveFolder(folders, 'c', 'd');
    expect(moved).not.toBeNull();
    const c = moved?.find((f) => f.id === 'c');
    expect(c?.parentId).toBe('d');
    expect(c?.order).toBe(0); // first child of d
    // input array untouched
    expect(folders.find((f) => f.id === 'c')?.parentId).toBe('b');
  });

  it('moves to root when newParentId is null', () => {
    const moved = moveFolder(chainFolders(), 'b', null);
    expect(moved?.find((f) => f.id === 'b')?.parentId).toBeNull();
  });
});

describe('getDescendantIds', () => {
  it('collects the whole subtree', () => {
    expect([...getDescendantIds(chainFolders(), 'a')].sort()).toEqual(['b', 'c']);
    expect(getDescendantIds(chainFolders(), 'c').size).toBe(0);
  });
});

describe('deleteFolderWithReassignment', () => {
  it('moves child folders and notebooks to the deleted folder parent', () => {
    const folders = chainFolders();
    const assignments = {
      n1: assignment('n1', 'c'),
      n2: assignment('n2', 'b'),
      n3: assignment('n3', 'd'),
    };
    const result = deleteFolderWithReassignment(folders, assignments, 'b');
    expect(result.folders.some((f) => f.id === 'b')).toBe(false);
    expect(result.folders.find((f) => f.id === 'c')?.parentId).toBe('a');
    // n1 lives in 'c', which survives (re-parented to 'a'): assignment unchanged.
    expect(result.assignments.n1.folderId).toBe('c');
    // n2 lived in the deleted folder 'b': reassigned to its parent 'a'.
    expect(result.assignments.n2.folderId).toBe('a');
    expect(result.assignments.n3.folderId).toBe('d');
  });

  it('reassigns to null (root/uncategorized) when deleting a root folder', () => {
    const folders = chainFolders();
    const assignments = { n1: assignment('n1', 'a') };
    const result = deleteFolderWithReassignment(folders, assignments, 'a');
    expect(result.folders.find((f) => f.id === 'b')?.parentId).toBeNull();
    expect(result.assignments.n1.folderId).toBeNull();
  });

  it('is a safe no-op for an unknown folder id', () => {
    const folders = chainFolders();
    const assignments = { n1: assignment('n1', 'a') };
    const result = deleteFolderWithReassignment(folders, assignments, 'nope');
    expect(result.folders).toBe(folders);
    expect(result.assignments).toBe(assignments);
  });
});

describe('buildTree / flattenTree', () => {
  it('nests children and respects order', () => {
    const folders = [
      folder({ id: 'b', order: 1 }),
      folder({ id: 'a', order: 0 }),
      folder({ id: 'a1', parentId: 'a', order: 0 }),
    ];
    const tree = buildTree(folders);
    expect(tree.map((n) => n.id)).toEqual(['a', 'b']);
    expect(tree[0].children.map((n) => n.id)).toEqual(['a1']);
    expect(flattenTree(tree).map((x) => `${x.depth}:${x.folder.id}`)).toEqual([
      '0:a',
      '1:a1',
      '0:b',
    ]);
  });

  it('terminates on cyclic data instead of recursing forever', () => {
    const cyclic = [folder({ id: 'a', parentId: 'b' }), folder({ id: 'b', parentId: 'a' })];
    expect(() => buildTree(cyclic)).not.toThrow();
    expect(buildTree(cyclic)).toEqual([]);
  });
});

describe('countNotebooksRecursive', () => {
  it('counts direct and nested assignments', () => {
    const folders = chainFolders();
    const assignments = {
      n1: assignment('n1', 'a'),
      n2: assignment('n2', 'b'),
      n3: assignment('n3', 'c'),
      n4: assignment('n4', 'd'),
      n5: assignment('n5', null),
    };
    expect(countNotebooksRecursive(folders, assignments, 'a')).toBe(3);
    expect(countNotebooksRecursive(folders, assignments, 'b')).toBe(2);
    expect(countNotebooksRecursive(folders, assignments, 'c')).toBe(1);
    expect(countNotebooksRecursive(folders, assignments, 'd')).toBe(1);
  });
});

describe('repairOrphanFolders', () => {
  it('detaches folders whose parent is missing', () => {
    const folders = [folder({ id: 'a' }), folder({ id: 'b', parentId: 'ghost' })];
    const repaired = repairOrphanFolders(folders);
    expect(repaired.find((f) => f.id === 'b')?.parentId).toBeNull();
    expect(repaired.find((f) => f.id === 'a')?.parentId).toBeNull();
  });

  it('keeps valid parent links', () => {
    const folders = [folder({ id: 'a' }), folder({ id: 'b', parentId: 'a' })];
    expect(repairOrphanFolders(folders).find((f) => f.id === 'b')?.parentId).toBe('a');
  });
});

describe('reorderFolder', () => {
  const folders = [
    folder({ id: 'a', order: 0 }),
    folder({ id: 'b', order: 1 }),
    folder({ id: 'c', order: 2 }),
    folder({ id: 'a1', parentId: 'a', order: 0 }),
  ];

  it('swaps order with the next sibling when moving down', () => {
    const result = reorderFolder(folders, 'a', 'down');
    expect(result).not.toBeNull();
    expect(result?.find((f) => f.id === 'a')?.order).toBe(1);
    expect(result?.find((f) => f.id === 'b')?.order).toBe(0);
    // input untouched
    expect(folders.find((f) => f.id === 'a')?.order).toBe(0);
  });

  it('swaps order with the previous sibling when moving up', () => {
    const result = reorderFolder(folders, 'c', 'up');
    expect(result?.find((f) => f.id === 'c')?.order).toBe(1);
    expect(result?.find((f) => f.id === 'b')?.order).toBe(2);
  });

  it('returns null at boundaries and for unknown ids', () => {
    expect(reorderFolder(folders, 'a', 'up')).toBeNull();
    expect(reorderFolder(folders, 'c', 'down')).toBeNull();
    expect(reorderFolder(folders, 'nope', 'up')).toBeNull();
  });

  it('only reorders within the same parent', () => {
    // a1 is the only child of a: both directions are boundaries
    expect(reorderFolder(folders, 'a1', 'up')).toBeNull();
    expect(reorderFolder(folders, 'a1', 'down')).toBeNull();
  });
});
