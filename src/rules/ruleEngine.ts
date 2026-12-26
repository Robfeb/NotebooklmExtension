import type { AutoRule, NotebookAssignment } from '../types/models';

export function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

/** Case-insensitive matching. Invalid regexes never match. Disabled rules never match. */
export function matchRule(rule: AutoRule, title: string): boolean {
  if (!rule.enabled) return false;
  if (rule.mode === 'contains') {
    return title.toLowerCase().includes(rule.pattern.toLowerCase());
  }
  if (!isValidRegex(rule.pattern)) return false;
  try {
    return new RegExp(rule.pattern, 'i').test(title);
  } catch {
    return false;
  }
}

export interface RuleMatch {
  notebookId: string;
  ruleId: string;
  folderId: string;
  tagsToAdd: string[];
}

/**
 * Evaluates enabled rules against notebooks. Only notebooks whose assignment
 * is missing or has folderId unset are eligible. The first matching rule wins.
 */
export function evaluateRules(
  rules: AutoRule[],
  notebooks: Array<{ id: string; title: string }>,
  assignments: Record<string, NotebookAssignment>,
): RuleMatch[] {
  const matches: RuleMatch[] = [];
  for (const notebook of notebooks) {
    const assignment = assignments[notebook.id];
    if (assignment && assignment.folderId !== null) continue;
    const rule = rules.find((r) => matchRule(r, notebook.title));
    if (rule) {
      matches.push({
        notebookId: notebook.id,
        ruleId: rule.id,
        folderId: rule.targetFolderId,
        tagsToAdd: rule.tagsToAdd ?? [],
      });
    }
  }
  return matches;
}
