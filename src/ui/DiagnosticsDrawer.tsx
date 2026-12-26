import { useEffect, useState } from 'preact/hooks';
import type { StorageData } from '../types/models';
import type { PresenceData } from '../storage/presenceService';
import { buildDebugSnapshot } from '../domain/debugSnapshot';
import { formatBytes, quotaStatus } from '../domain/quota';
import { copyText } from './clipboard';
import { t } from '../i18n';
import { useDialogA11y } from './useDialogA11y';

interface DiagnosticsDrawerProps {
  data: StorageData;
  presence: PresenceData;
  onNotify: (message: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div class="nlf-kv-row">
      <span class="nlf-kv-label">{label}</span>
      <span class="nlf-kv-value">{value}</span>
    </div>
  );
}

/** Diagnostics drawer: adapter status, counts, storage quota guard and the
 *  copyable debug snapshot (with optional title/URL redaction). */
export function DiagnosticsDrawer({
  data,
  presence,
  onNotify,
  onRefresh,
  onClose,
}: DiagnosticsDrawerProps) {
  const dialogRef = useDialogA11y(onClose);
  const [bytesUsed, setBytesUsed] = useState<number | null>(null);
  const [redact, setRedact] = useState(true);

  const loadQuota = async (): Promise<void> => {
    try {
      setBytesUsed(await chrome.storage.local.getBytesInUse(null));
    } catch {
      setBytesUsed(null);
    }
  };

  useEffect(() => {
    void loadQuota();
  }, []);

  const detectedIds = new Set(presence.notebooks.map((n) => n.id));
  const missingCount = Object.values(data.assignments).filter(
    (a) => !detectedIds.has(a.notebookId),
  ).length;
  const quota = bytesUsed === null ? null : quotaStatus(bytesUsed);

  const copySnapshot = async (): Promise<void> => {
    const text = buildDebugSnapshot({
      generatedAt: new Date().toISOString(),
      data,
      presence,
      bytesUsed,
      redactTitles: redact,
    });
    onNotify((await copyText(text)) ? t('snapshotCopied') : t('copyFailed'));
  };

  return (
    <>
      <div class="nlf-backdrop" onClick={onClose} />
      <div
        ref={dialogRef}
        class="nlf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('diagnostics')}
        tabIndex={-1}
      >
        <h2>{t('diagnostics')}</h2>
        <Row label={t('runningLabel')} value={presence.adapterRunning ? t('yes') : t('no')} />
        <Row
          label={t('lastReconcile')}
          value={
            presence.lastReconcileAt
              ? new Date(presence.lastReconcileAt).toLocaleString()
              : t('never')
          }
        />
        <Row label={t('detectedNotebooks')} value={String(presence.detectedCount)} />
        <Row label={t('fallbackIds')} value={String(presence.fallbackIdCount)} />
        <Row label={t('lastError')} value={presence.lastError ?? t('none')} />
        <Row label={t('tabFolders')} value={String(data.folders.length)} />
        <Row label={t('tabAll')} value={String(Object.keys(data.assignments).length)} />
        <Row label={t('rules')} value={String(data.rules.length)} />
        <Row label={t('missingFromDom')} value={String(missingCount)} />
        <div class="nlf-kv-row">
          <span class="nlf-kv-label">{t('storageUsage')}</span>
          <span class="nlf-kv-value">
            {quota
              ? `${formatBytes(quota.bytesUsed)} / ${formatBytes(quota.quota)} (${quota.percent.toFixed(1)}%)`
              : '—'}
          </span>
        </div>
        {quota && (
          <div class="nlf-quota-bar">
            <div
              class={`nlf-quota-fill ${quota.level}`}
              style={{ width: `${Math.min(100, quota.percent)}%` }}
            />
          </div>
        )}
        {quota && quota.level !== 'ok' && <p class="nlf-quota-warn">{t('quotaWarn')}</p>}
        <label class="nlf-radio">
          <input
            type="checkbox"
            checked={redact}
            onChange={(e) => setRedact(e.currentTarget.checked)}
          />
          <span>{t('redactTitles')}</span>
        </label>
        <div class="nlf-modal-actions">
          <button
            type="button"
            onClick={() => {
              void loadQuota();
              onRefresh();
            }}
          >
            {t('refresh')}
          </button>
          <button type="button" class="nlf-primary" onClick={() => void copySnapshot()}>
            {t('copySnapshot')}
          </button>
        </div>
        <div class="nlf-modal-actions">
          <button type="button" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </>
  );
}
