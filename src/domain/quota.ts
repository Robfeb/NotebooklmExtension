export const STORAGE_QUOTA_BYTES = 10 * 1024 * 1024; // chrome.storage.local QUOTA_BYTES

export type QuotaLevel = 'ok' | 'warn' | 'critical';

export interface QuotaStatus {
  bytesUsed: number;
  quota: number;
  percent: number;
  level: QuotaLevel;
}

export function quotaStatus(
  bytesUsed: number,
  quota: number = STORAGE_QUOTA_BYTES,
): QuotaStatus {
  const percent = quota > 0 ? (bytesUsed / quota) * 100 : 0;
  const level: QuotaLevel = percent >= 95 ? 'critical' : percent >= 80 ? 'warn' : 'ok';
  return { bytesUsed, quota, percent, level };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
