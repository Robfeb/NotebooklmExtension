import type { StorageData } from '../types/models';
import { evaluateRules } from './ruleEngine';

export interface RulePreviewItem {
  notebookId: string;
  title: string;
  ruleId: string;
  folderId: string;
  folderName: string;
  tagsToAdd: string[];
}

/** Read-only dry-run for the same first-match-wins engine used by applyRulesTo. */
export function previewUncategorizedRules(data: StorageData): RulePreviewItem[] {
  const candidates = Object.values(data.assignments)
    .filter((assignment) => assignment.folderId === null)
    .map((assignment) => ({
      id: assignment.notebookId,
      title: assignment.lastKnownTitle,
    }));
  const matches = evaluateRules(data.rules, candidates, data.assignments);
  return matches
    .flatMap((match) => {
      const folder = data.folders.find((candidate) => candidate.id === match.folderId);
      const assignment = data.assignments[match.notebookId];
      if (!folder || !assignment) return [];
      return [
        {
          notebookId: match.notebookId,
          title: assignment.lastKnownTitle,
          ruleId: match.ruleId,
          folderId: folder.id,
          folderName: folder.name,
          tagsToAdd: [...match.tagsToAdd],
        },
      ];
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
