import { describe, expect, it } from 'vitest';
import { buildNotebookList, selectItems } from '../src/ui/notebookListModel';
import type { NotebookListItem } from '../src/ui/notebookListModel';
import type { NotebookRef } from '../src/adapter/notebookId';
import type { FolderNode, NotebookAssignment } from '../src/types/models';

function assignment(
  partial: Partial<NotebookAssignment> & { notebookId: string },
): NotebookAssignment {
  return {
    lastKnownTitle: partial.notebookId,
    lastKnownUrl: `https://notebook.google.com/notebook/${partial.notebookId}`,
    folderId: null,
    tags: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

function detected(id: string, title: string): NotebookRef {
  return {
    id,
    title,
    url: `https://notebook.google.com/notebook/${id}`,
  };
}

function item(partial: Partial<NotebookListItem> & { id: string }): NotebookListItem {
  return {
    title: partial.id,
    url: 'u',
    folderId: null,
    folderName: null,
    pinned: false,
    tags: [],
    inDom: true,
    ...partial,
  };
}

const folders: FolderNode[] = [
  { id: 'a', name: 'A', parentId: null, order: 0 },
  { id: 'b', name: 'B', parentId: 'a', order: 0 },
  { id: 'c', name: 'C', parentId: null, order: 1 },
];

describe('buildNotebookList', () => {
  it('joins assignments with detected notebooks and sorts by title', () => {
    const items = buildNotebookList(
      {
        n1: assignment({ notebookId: 'n1', lastKnownTitle: 'Beta', folderId: 'a' }),
        n2: assignment({ notebookId: 'n2', lastKnownTitle: 'Alpha' }),
      },
      folders,
      [detected('n1', 'Beta')],
    );
    expect(items.map((i) => i.id)).toEqual(['n2', 'n1']);
    expect(items[0].inDom).toBe(false);
    expect(items[1].inDom).toBe(true);
    expect(items[1].folderName).toBe('A');
  });

  it('treats a dangling folderId as uncategorized', () => {
    const items = buildNotebookList(
      { n1: assignment({ notebookId: 'n1', folderId: 'ghost' }) },
      folders,
      [],
    );
    expect(items[0].folderId).toBeNull();
    expect(items[0].folderName).toBeNull();
  });

  it('prefers the fresher detected title and url', () => {
    const items = buildNotebookList(
      { n1: assignment({ notebookId: 'n1', lastKnownTitle: 'Old' }) },
      folders,
      [detected('n1', 'New')],
    );
    expect(items[0].title).toBe('New');
  });
});

describe('selectItems', () => {
  const items = [
    item({ id: 'n1', title: 'Alfa', folderId: 'a', folderName: 'A' }),
    item({ id: 'n2', title: 'Beta', folderId: 'b', folderName: 'B', pinned: true }),
    item({ id: 'n3', title: 'Gamma', folderId: null, inDom: false }),
    item({ id: 'n4', title: 'Delta', folderId: 'c', folderName: 'C', tags: ['demo'] }),
  ];

  it('filters by view', () => {
    expect(selectItems(items, { kind: 'all' }, '', folders).map((i) => i.id)).toEqual([
      'n1',
      'n2',
      'n3',
      'n4',
    ]);
    expect(selectItems(items, { kind: 'pinned' }, '', folders).map((i) => i.id)).toEqual(['n2']);
    expect(selectItems(items, { kind: 'uncategorized' }, '', folders).map((i) => i.id)).toEqual([
      'n3',
    ]);
    expect(selectItems(items, { kind: 'missing' }, '', folders).map((i) => i.id)).toEqual(['n3']);
  });

  it('folder view includes notebooks in descendant folders', () => {
    expect(
      selectItems(items, { kind: 'folder', folderId: 'a' }, '', folders)
        .map((i) => i.id)
        .sort(),
    ).toEqual(['n1', 'n2']);
    expect(selectItems(items, { kind: 'folder', folderId: 'c' }, '', folders).map((i) => i.id)).toEqual([
      'n4',
    ]);
  });

  it('search matches title, folder name and tags case-insensitively', () => {
    expect(selectItems(items, { kind: 'all' }, 'alfa', folders).map((i) => i.id)).toEqual(['n1']);
    expect(selectItems(items, { kind: 'all' }, 'DEMO', folders).map((i) => i.id)).toEqual(['n4']);
    expect(selectItems(items, { kind: 'all' }, 'b', folders).map((i) => i.id)).toContain('n2');
  });

  it('search overrides the current view', () => {
    const results = selectItems(items, { kind: 'pinned' }, 'delta', folders);
    expect(results.map((i) => i.id)).toEqual(['n4']);
  });

  it('returns no items for the folders view (the tree is shown instead)', () => {
    expect(selectItems(items, { kind: 'folders' }, '', folders)).toEqual([]);
  });
});
