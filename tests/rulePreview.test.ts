import { describe, expect, it } from 'vitest';
import { previewUncategorizedRules } from '../src/rules/rulePreview';
import { emptyStorageData } from '../src/types/models';
import type { StorageData } from '../src/types/models';

function makeData(): StorageData {
  return {
    ...emptyStorageData(),
    folders: [{ id: 'f1', name: 'Folder', parentId: null, order: 0 }],
    assignments: {
      n1: {
        notebookId: 'n1',
        lastKnownTitle: 'Alpha',
        lastKnownUrl: 'u1',
        folderId: null,
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      n2: {
        notebookId: 'n2',
        lastKnownTitle: 'Alpha categorized',
        lastKnownUrl: 'u2',
        folderId: 'f1',
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      n3: {
        notebookId: 'n3',
        lastKnownTitle: 'Beta',
        lastKnownUrl: 'u3',
        folderId: null,
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    },
    rules: [
      {
        id: 'r1',
        pattern: 'alpha',
        mode: 'contains',
        targetFolderId: 'f1',
        tagsToAdd: ['matched'],
        enabled: true,
      },
      {
        id: 'r2',
        pattern: 'beta',
        mode: 'contains',
        targetFolderId: 'ghost',
        enabled: true,
      },
    ],
  };
}

describe('previewUncategorizedRules', () => {
  it('previews titles, rule ids, folders and tags without mutating state', () => {
    const data = makeData();
    const before = JSON.stringify(data);
    expect(previewUncategorizedRules(data)).toEqual([
      {
        notebookId: 'n1',
        title: 'Alpha',
        ruleId: 'r1',
        folderId: 'f1',
        folderName: 'Folder',
        tagsToAdd: ['matched'],
      },
    ]);
    expect(JSON.stringify(data)).toBe(before);
  });

  it('skips categorized notebooks, disabled rules and dangling targets', () => {
    const data = makeData();
    data.rules[0].enabled = false;
    expect(previewUncategorizedRules(data)).toEqual([]);
  });
});
