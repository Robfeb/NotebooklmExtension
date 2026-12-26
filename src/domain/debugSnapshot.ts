import type { StorageData } from '../types/models';
import type { PresenceData } from '../storage/presenceService';
import { quotaStatus } from './quota';

export interface SnapshotInput {
  generatedAt: string;
  data: StorageData;
  presence: PresenceData;
  bytesUsed: number | null;
  redactTitles: boolean;
}

/**
 * Builds the JSON debug snapshot shown in the diagnostics drawer. When
 * redactTitles is set, notebook titles and URLs are replaced (ids are kept so
 * support can correlate them with storage).
 */
export function buildDebugSnapshot(input: SnapshotInput): string {
  const { data, presence } = input;
  const detectedIds = new Set(presence.notebooks.map((n) => n.id));
  const missingFromDom = Object.values(data.assignments).filter(
    (a) => !detectedIds.has(a.notebookId),
  ).length;
  const quota = input.bytesUsed === null ? null : quotaStatus(input.bytesUsed);
  const snapshot = {
    tool: 'notebooklm-folders',
    schemaVersion: data.schemaVersion,
    generatedAt: input.generatedAt,
    pageOrigin: presence.pageOrigin,
    counts: {
      folders: data.folders.length,
      assignments: Object.keys(data.assignments).length,
      rules: data.rules.length,
      detected: presence.detectedCount,
      missingFromDom,
    },
    adapter: {
      running: presence.adapterRunning,
      lastReconcileAt: presence.lastReconcileAt,
      lastError: presence.lastError,
      fallbackIdCount: presence.fallbackIdCount,
    },
    storage: quota
      ? {
          bytesUsed: quota.bytesUsed,
          quota: quota.quota,
          percent: Number(quota.percent.toFixed(2)),
          level: quota.level,
        }
      : null,
    notebooks: presence.notebooks.slice(0, 20).map((n) => ({
      id: n.id,
      title: input.redactTitles ? '[redacted]' : n.title,
      url: input.redactTitles ? '[redacted]' : n.url,
    })),
  };
  return JSON.stringify(snapshot, null, 2);
}
