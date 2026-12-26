import type { StorageData } from '../types/models';

export interface TagSummary {
  name: string;
  notebookCount: number;
  ruleCount: number;
}

/** Collects tags from both assignments and rules, including rule-only tags. */
export function collectTags(data: StorageData): TagSummary[] {
  const tags = new Map<string, TagSummary>();
  const ensure = (name: string): TagSummary => {
    const existing = tags.get(name);
    if (existing) return existing;
    const created = { name, notebookCount: 0, ruleCount: 0 };
    tags.set(name, created);
    return created;
  };
  for (const assignment of Object.values(data.assignments)) {
    for (const name of new Set(assignment.tags)) ensure(name).notebookCount += 1;
  }
  for (const rule of data.rules) {
    for (const name of new Set(rule.tagsToAdd ?? [])) ensure(name).ruleCount += 1;
  }
  return [...tags.values()].sort((a, b) => a.name.localeCompare(b.name));
}
