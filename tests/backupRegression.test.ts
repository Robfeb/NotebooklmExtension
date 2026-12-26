import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  findMergeConflicts,
  mergeStates,
  validateBackupPayload,
} from '../src/storage/backupService';
import { emptyStorageData } from '../src/types/models';
import type { NotebookAssignment } from '../src/types/models';

function assignment(folderId: string | null, updatedAt: string, tags: string[] = []): NotebookAssignment {
  return {
    notebookId: 'n1',
    lastKnownTitle: 'Notebook',
    lastKnownUrl: 'https://notebook.google.com/notebook/n1',
    folderId,
    tags,
    updatedAt,
  };
}

describe('backup regression cases', () => {
  it('does not report a conflict for identical multi-tag assignments', () => {
    const current = emptyStorageData();
    const incoming = emptyStorageData();
    current.assignments.n1 = assignment(null, '2026-01-01T00:00:00.000Z', ['work', 'research']);
    incoming.assignments.n1 = assignment(null, '2026-01-01T00:00:00.000Z', ['work', 'research']);
    expect(findMergeConflicts(current, incoming)).toEqual([]);
  });

  it('rejects malformed updatedAt values during import validation', () => {
    const result = validateBackupPayload({
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      folders: [],
      assignments: { n1: assignment(null, 'zzz') },
      rules: [],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('valid date');
  });

  it('compares valid timestamps chronologically rather than lexicographically', () => {
    const current = {
      ...emptyStorageData(),
      folders: [
        { id: 'a', name: 'A', parentId: null, order: 0 },
        { id: 'b', name: 'B', parentId: null, order: 1 },
      ],
      assignments: { n1: assignment('a', '2026-01-01T00:00:00.000Z') },
    };
    const incoming = {
      ...emptyStorageData(),
      assignments: { n1: assignment('b', '2025-12-31T19:00:00-05:00') },
    };
    // Both timestamps represent the same instant; the incoming value wins ties.
    expect(mergeStates(current, incoming).assignments.n1.folderId).toBe('b');
  });
});
