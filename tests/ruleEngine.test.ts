import { describe, expect, it } from 'vitest';
import { evaluateRules, isValidRegex, matchRule } from '../src/rules/ruleEngine';
import type { AutoRule, NotebookAssignment } from '../src/types/models';

function rule(partial: Partial<AutoRule> = {}): AutoRule {
  return {
    id: 'r1',
    pattern: 'x',
    mode: 'contains',
    targetFolderId: 'f1',
    enabled: true,
    ...partial,
  };
}

function assignment(folderId: string | null): NotebookAssignment {
  return {
    notebookId: 'n1',
    lastKnownTitle: 't',
    lastKnownUrl: 'u',
    folderId,
    tags: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('isValidRegex', () => {
  it('accepts valid patterns and rejects invalid ones', () => {
    expect(isValidRegex('^abc')).toBe(true);
    expect(isValidRegex('([')).toBe(false);
  });
});

describe('matchRule', () => {
  it('matches "contains" case-insensitively', () => {
    expect(matchRule(rule({ pattern: 'Diseño' }), 'guía de diseño web')).toBe(true);
    expect(matchRule(rule({ pattern: 'notas' }), 'Notas de arquitectura')).toBe(true);
    expect(matchRule(rule({ pattern: 'zzz' }), 'alpha')).toBe(false);
  });

  it('matches regex case-insensitively', () => {
    expect(matchRule(rule({ mode: 'regex', pattern: '^notas de' }), 'Notas de arquitectura')).toBe(true);
    expect(matchRule(rule({ mode: 'regex', pattern: '\\d{4}' }), 'Informe 2026')).toBe(true);
    expect(matchRule(rule({ mode: 'regex', pattern: '^archivo' }), 'Notas de arquitectura')).toBe(false);
  });

  it('returns false for invalid regex patterns', () => {
    expect(matchRule(rule({ mode: 'regex', pattern: '([' }), 'anything')).toBe(false);
  });

  it('returns false for disabled rules', () => {
    expect(matchRule(rule({ enabled: false, pattern: 'a' }), 'alpha')).toBe(false);
  });
});

describe('evaluateRules', () => {
  it('applies the first matching enabled rule and propagates tags', () => {
    const rules = [
      rule({ id: 'r1', pattern: 'proyecto', targetFolderId: 'f-projects', tagsToAdd: ['active'] }),
      rule({ id: 'r2', pattern: 'a', targetFolderId: 'f-other' }),
    ];
    const matches = evaluateRules(
      rules,
      [{ id: 'n1', title: 'Resumen del Proyecto Alpha' }],
      {},
    );
    expect(matches).toEqual([
      {
        notebookId: 'n1',
        ruleId: 'r1',
        folderId: 'f-projects',
        tagsToAdd: ['active'],
      },
    ]);
  });

  it('skips notebooks that already have a folder', () => {
    const rules = [rule({ id: 'r1', pattern: 'a' })];
    const assignments = { n1: assignment('f1') };
    expect(evaluateRules(rules, [{ id: 'n1', title: 'alpha' }], assignments)).toEqual([]);
  });

  it('skips notebooks with no matching rule', () => {
    const rules = [rule({ id: 'r1', pattern: 'zzz' })];
    expect(evaluateRules(rules, [{ id: 'n1', title: 'alpha' }], {})).toEqual([]);
  });

  it('ignores disabled rules even when they would match', () => {
    const rules = [rule({ id: 'r1', pattern: 'alpha', enabled: false })];
    expect(evaluateRules(rules, [{ id: 'n1', title: 'alpha' }], {})).toEqual([]);
  });
});
