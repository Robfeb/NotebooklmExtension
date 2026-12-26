import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  buildBackupPayload,
  findMergeConflicts,
  mergeStates,
  validateBackupPayload,
} from '../src/storage/backupService';
import { wouldCreateCycle } from '../src/domain/folderTree';
import { emptyStorageData } from '../src/types/models';
import type { AutoRule, FolderNode, NotebookAssignment, StorageData } from '../src/types/models';

function folder(id: string, parentId: string | null = null, order = 0): FolderNode {
  return { id, name: id, parentId, order };
}

function assignment(notebookId: string, folderId: string | null, updatedAt: string): NotebookAssignment {
  return {
    notebookId,
    lastKnownTitle: notebookId,
    lastKnownUrl: `https://notebook.google.com/notebook/${notebookId}`,
    folderId,
    tags: [],
    updatedAt,
  };
}

function rule(id: string, targetFolderId: string): AutoRule {
  return { id, pattern: 'x', mode: 'contains', targetFolderId, enabled: true };
}

function makeState(partial: Partial<StorageData>): StorageData {
  return { ...emptyStorageData(), ...partial };
}

const validPayload = {
  format: BACKUP_FORMAT,
  schemaVersion: 1,
  exportedAt: '2026-01-01T00:00:00.000Z',
  folders: [folder('a'), folder('b', 'a')],
  assignments: { n1: assignment('n1', 'b', '2026-01-01T00:00:00.000Z') },
  rules: [rule('r1', 'a')],
};

describe('buildBackupPayload', () => {
  it('wraps state in the backup envelope', () => {
    const payload = buildBackupPayload(makeState({ folders: [folder('a')] }), '2026-01-01T00:00:00.000Z');
    expect(payload.format).toBe(BACKUP_FORMAT);
    expect(payload.schemaVersion).toBe(1);
    expect(payload.exportedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(payload.folders).toHaveLength(1);
  });
});

describe('validateBackupPayload', () => {
  it('accepts a valid payload', () => {
    const result = validateBackupPayload(JSON.parse(JSON.stringify(validPayload)));
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.payload?.folders).toHaveLength(2);
    expect(result.payload?.assignments.n1.folderId).toBe('b');
  });

  it('rejects non-objects, wrong format and wrong schemaVersion', () => {
    expect(validateBackupPayload(null).ok).toBe(false);
    expect(validateBackupPayload('x').ok).toBe(false);
    expect(validateBackupPayload([1, 2]).ok).toBe(false);
    expect(validateBackupPayload({ ...validPayload, format: 'other' }).ok).toBe(false);
    expect(validateBackupPayload({ ...validPayload, schemaVersion: 2 }).ok).toBe(false);
  });

  it('rejects duplicate folder ids', () => {
    const result = validateBackupPayload({ ...validPayload, folders: [folder('a'), folder('a')] });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('duplicate');
  });

  it('rejects dangling parentId', () => {
    const result = validateBackupPayload({ ...validPayload, folders: [folder('a', 'ghost')] });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('dangling parentId');
  });

  it('rejects parentId cycles and self-parenting', () => {
    const cycle = validateBackupPayload({
      ...validPayload,
      folders: [folder('a', 'b'), folder('b', 'a')],
    });
    expect(cycle.ok).toBe(false);
    expect(cycle.errors.join(' ')).toContain('cycle');
    const selfParent = validateBackupPayload({ ...validPayload, folders: [folder('a', 'a')] });
    expect(selfParent.ok).toBe(false);
  });

  it('accepts deep valid chains without false cycle positives', () => {
    const result = validateBackupPayload({
      ...validPayload,
      folders: [folder('a'), folder('b', 'a'), folder('c', 'b')],
      assignments: {},
      rules: [],
    });
    expect(result.ok).toBe(true);
  });

  it('rejects dangling assignment folderId', () => {
    const result = validateBackupPayload({
      ...validPayload,
      assignments: { n1: assignment('n1', 'ghost', '2026-01-01T00:00:00.000Z') },
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('dangling folderId');
  });

  it('rejects dangling rule targets and invalid regexes', () => {
    const dangling = validateBackupPayload({ ...validPayload, rules: [rule('r1', 'ghost')] });
    expect(dangling.ok).toBe(false);
    const badRegex = validateBackupPayload({
      ...validPayload,
      rules: [{ ...rule('r1', 'a'), mode: 'regex', pattern: '([' }],
    });
    expect(badRegex.ok).toBe(false);
    expect(badRegex.errors.join(' ')).toContain('invalid regex');
  });

  it('rejects malformed entries', () => {
    expect(validateBackupPayload({ ...validPayload, folders: [{ id: 42 }] }).ok).toBe(false);
    expect(
      validateBackupPayload({ ...validPayload, assignments: { n1: { notebookId: 'n1' } } }).ok,
    ).toBe(false);
    expect(validateBackupPayload({ ...validPayload, rules: [{ id: 'r1' }] }).ok).toBe(false);
  });

  it('rejects unsafe or external lastKnownUrl values', () => {
    for (const url of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'http://notebooklm.google.com/notebook/n1',
      'https://example.com/notebook/n1',
      'https://user:pass@notebook.google.com/notebook/n1',
    ]) {
      const result = validateBackupPayload({
        ...validPayload,
        assignments: {
          n1: { ...assignment('n1', 'b', '2026-01-01T00:00:00.000Z'), lastKnownUrl: url },
        },
      });
      expect(result.ok).toBe(false);
      expect(result.errors.join(' ')).toContain('lastKnownUrl');
    }
  });
});

describe('mergeStates', () => {
  it('adds new folders, assignments and rules', () => {
    const current = makeState({ folders: [folder('a')] });
    const incoming = makeState({
      folders: [folder('b')],
      assignments: { n1: assignment('n1', 'b', '2026-01-02T00:00:00.000Z') },
      rules: [rule('r1', 'b')],
    });
    const merged = mergeStates(current, incoming);
    expect(merged.folders.map((f) => f.id).sort()).toEqual(['a', 'b']);
    expect(merged.assignments.n1.folderId).toBe('b');
    expect(merged.rules).toHaveLength(1);
  });

  it('keeps the newest updatedAt on assignment conflicts', () => {
    const current = makeState({
      folders: [folder('a'), folder('b')],
      assignments: { n1: assignment('n1', 'a', '2026-01-02T00:00:00.000Z') },
    });
    const older = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-01T00:00:00.000Z') },
    });
    expect(mergeStates(current, older).assignments.n1.folderId).toBe('a');
    const newer = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-03T00:00:00.000Z') },
    });
    expect(mergeStates(current, newer).assignments.n1.folderId).toBe('b');
  });

  it('does not introduce cycles when an incoming parentId conflicts', () => {
    // current: a (root) > b. incoming: a under b (would cycle).
    const current = makeState({ folders: [folder('a'), folder('b', 'a')] });
    const incoming = makeState({ folders: [folder('a', 'b')] });
    const merged = mergeStates(current, incoming);
    expect(merged.folders).toHaveLength(2);
    for (const f of merged.folders) {
      if (f.parentId !== null) {
        expect(wouldCreateCycle(merged.folders, f.id, f.parentId)).toBe(false);
      }
    }
  });

  it('detaches incoming folders with unknown parents', () => {
    const merged = mergeStates(makeState({}), makeState({ folders: [folder('a', 'ghost')] }));
    expect(merged.folders.find((f) => f.id === 'a')?.parentId).toBeNull();
  });

  it('repairs dangling references defensively', () => {
    const incoming = makeState({
      assignments: { n2: assignment('n2', 'ghost', '2026-01-01T00:00:00.000Z') },
      rules: [rule('r2', 'ghost')],
    });
    const merged = mergeStates(makeState({}), incoming);
    expect(merged.assignments.n2.folderId).toBeNull();
    expect(merged.rules).toHaveLength(0);
  });

  it('does not mutate its inputs', () => {
    const current = makeState({ folders: [folder('a')] });
    const incoming = makeState({ folders: [folder('a', 'ghost')] });
    mergeStates(current, incoming);
    expect(current.folders[0].parentId).toBeNull();
    expect(incoming.folders[0].parentId).toBe('ghost');
  });
});

describe('folder color validation', () => {
  it('accepts valid hex colors', () => {
    const result = validateBackupPayload({
      ...validPayload,
      folders: [{ ...folder('a'), color: '#0b57d0' }, folder('b', 'a')],
    });
    expect(result.ok).toBe(true);
    expect(result.payload?.folders[0].color).toBe('#0b57d0');
  });

  it('rejects invalid colors', () => {
    const result = validateBackupPayload({
      ...validPayload,
      folders: [{ ...folder('a'), color: 'red' }, folder('b', 'a')],
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('color');
  });
});

describe('findMergeConflicts', () => {
  it('detects assignments that differ between current and incoming', () => {
    const current = makeState({
      folders: [folder('a'), folder('b')],
      assignments: { n1: assignment('n1', 'a', '2026-01-02T00:00:00.000Z') },
    });
    const incoming = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-01T00:00:00.000Z') },
    });
    const conflicts = findMergeConflicts(current, incoming);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].notebookId).toBe('n1');
    expect(conflicts[0].currentFolderId).toBe('a');
    expect(conflicts[0].incomingFolderId).toBe('b');
  });

  it('ignores identical assignments and incoming-only notebooks', () => {
    const current = makeState({
      folders: [folder('a')],
      assignments: { n1: assignment('n1', 'a', '2026-01-01T00:00:00.000Z') },
    });
    const incoming = makeState({
      assignments: {
        n1: assignment('n1', 'a', '2026-01-01T00:00:00.000Z'),
        n2: assignment('n2', null, '2026-01-01T00:00:00.000Z'),
      },
    });
    expect(findMergeConflicts(current, incoming)).toEqual([]);
  });
});

describe('mergeStates with resolutions', () => {
  const current = () =>
    makeState({
      folders: [folder('a'), folder('b')],
      assignments: { n1: assignment('n1', 'a', '2026-01-01T00:00:00.000Z') },
    });

  it('keeps current when resolved as current, even if incoming is newer', () => {
    const incoming = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-03T00:00:00.000Z') },
    });
    const resolutions = new Map([['n1', 'current' as const]]);
    expect(mergeStates(current(), incoming, resolutions).assignments.n1.folderId).toBe('a');
  });

  it('applies incoming when resolved as incoming, even if older', () => {
    const newer = makeState({
      folders: [folder('a'), folder('b')],
      assignments: { n1: assignment('n1', 'a', '2026-01-03T00:00:00.000Z') },
    });
    const incoming = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-01T00:00:00.000Z') },
    });
    const resolutions = new Map([['n1', 'incoming' as const]]);
    expect(mergeStates(newer, incoming, resolutions).assignments.n1.folderId).toBe('b');
  });

  it('falls back to newest updatedAt for unresolved conflicts', () => {
    const newer = makeState({
      folders: [folder('a'), folder('b')],
      assignments: { n1: assignment('n1', 'a', '2026-01-03T00:00:00.000Z') },
    });
    const incoming = makeState({
      assignments: { n1: assignment('n1', 'b', '2026-01-01T00:00:00.000Z') },
    });
    expect(mergeStates(newer, incoming, new Map()).assignments.n1.folderId).toBe('a');
  });
});
