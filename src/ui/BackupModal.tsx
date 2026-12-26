import { useRef, useState } from 'preact/hooks';
import type { BackupPayload, StorageData } from '../types/models';
import { emptyStorageData } from '../types/models';
import {
  buildBackupPayload,
  findMergeConflicts,
  validateBackupPayload,
} from '../storage/backupService';
import type { MergeConflict, MergeResolution } from '../storage/backupService';
import type { StorageService } from '../storage/storageService';
import { t } from '../i18n';
import { useDialogA11y } from './useDialogA11y';

interface BackupModalProps {
  data: StorageData;
  storage: StorageService;
  onNotify: (message: string) => void;
  onClose: () => void;
}

function toStorageData(payload: BackupPayload): StorageData {
  return {
    ...emptyStorageData(),
    folders: payload.folders,
    assignments: payload.assignments,
    rules: payload.rules,
  };
}

function downloadPayload(payload: BackupPayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `notebooklm-folders-v1-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Export (timestamped JSON download) and import with Merge/Replace modes.
 *  Imports are validated before anything is applied; Replace requires an
 *  explicit confirmation checkbox; Merge can optionally ask per conflict. */
export function BackupModal({ data, storage, onNotify, onClose }: BackupModalProps) {
  const dialogRef = useDialogA11y(onClose);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, setPending] = useState<BackupPayload | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [askOnConflict, setAskOnConflict] = useState(false);
  const [conflicts, setConflicts] = useState<MergeConflict[] | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, MergeResolution>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = (): void => {
    downloadPayload(buildBackupPayload(data));
    onNotify(t('exportSuccess'));
  };

  const handleFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setFileName(file.name);
    setPending(null);
    setConflicts(null);
    setConfirmReplace(false);
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      setErrors([t('invalidJson')]);
      return;
    }
    const result = validateBackupPayload(raw);
    if (!result.ok || !result.payload) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    setPending(result.payload);
  };

  const folderLabel = (folderId: string | null): string => {
    if (folderId === null) return t('uncategorized');
    const name =
      data.folders.find((f) => f.id === folderId)?.name ??
      pending?.folders.find((f) => f.id === folderId)?.name;
    return name ?? folderId;
  };

  const finishImport = (operation: Promise<void>): void => {
    void operation.then(() => {
      onNotify(t('importSuccess'));
      onClose();
    });
  };

  const apply = (): void => {
    if (!pending) return;
    const incoming = toStorageData(pending);
    if (mode === 'merge' && askOnConflict) {
      const found = findMergeConflicts(data, incoming);
      if (found.length > 0) {
        setConflicts(found);
        setResolutions({});
        return;
      }
    }
    finishImport(
      mode === 'merge' ? storage.mergeFrom(incoming) : storage.replaceAll(incoming),
    );
  };

  const applyWithResolutions = (): void => {
    if (!pending || !conflicts) return;
    const incoming = toStorageData(pending);
    const map = new Map<string, MergeResolution>(Object.entries(resolutions));
    finishImport(storage.mergeFrom(incoming, map));
  };

  return (
    <>
      <div class="nlf-backdrop" onClick={onClose} />
      <div
        ref={dialogRef}
        class="nlf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('backup')}
        tabIndex={-1}
      >
        <h2>{t('backup')}</h2>
        <div class="nlf-modal-actions">
          <button type="button" onClick={handleExport}>
            {t('exportJson')}
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            {t('importJson')}
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => void handleFile(e.currentTarget.files?.[0])}
        />
        {errors.length > 0 && (
          <div class="nlf-errors">
            <p>{t('importErrorsTitle')}</p>
            <ul>
              {errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}
        {pending && conflicts && (
          <div>
            <p>
              <strong>{t('conflictsTitle')}</strong>
            </p>
            <p class="nlf-muted">{t('unresolvedHint')}</p>
            {conflicts.map((c) => (
              <div key={c.notebookId} class="nlf-rule">
                <div class="nlf-rule-main">{c.title || t('untitled')}</div>
                <div class="nlf-muted">
                  {t('conflictFolders', {
                    current: folderLabel(c.currentFolderId),
                    imported: folderLabel(c.incomingFolderId),
                  })}
                </div>
                <div class="nlf-modal-actions">
                  <button
                    type="button"
                    class={resolutions[c.notebookId] === 'current' ? 'nlf-primary' : ''}
                    onClick={() =>
                      setResolutions((r) => ({ ...r, [c.notebookId]: 'current' }))
                    }
                  >
                    {t('keepCurrent')}
                  </button>
                  <button
                    type="button"
                    class={resolutions[c.notebookId] === 'incoming' ? 'nlf-primary' : ''}
                    onClick={() =>
                      setResolutions((r) => ({ ...r, [c.notebookId]: 'incoming' }))
                    }
                  >
                    {t('keepIncoming')}
                  </button>
                </div>
              </div>
            ))}
            <div class="nlf-modal-actions">
              <button type="button" onClick={() => setConflicts(null)}>
                {t('back')}
              </button>
              <button type="button" class="nlf-primary" onClick={applyWithResolutions}>
                {t('applyImport')}
              </button>
            </div>
          </div>
        )}
        {pending && !conflicts && (
          <div>
            <p class="nlf-muted">{fileName}</p>
            <p>
              {t('importSummary', {
                folders: pending.folders.length,
                notebooks: Object.keys(pending.assignments).length,
                rules: pending.rules.length,
              })}
            </p>
            <label class="nlf-radio">
              <input
                type="radio"
                name="nlf-import-mode"
                checked={mode === 'merge'}
                onChange={() => setMode('merge')}
              />
              <span>
                <strong>{t('merge')}</strong> — {t('mergeDesc')}
              </span>
            </label>
            <label class="nlf-radio">
              <input
                type="radio"
                name="nlf-import-mode"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              <span>
                <strong>{t('replace')}</strong> — {t('replaceDesc')}
              </span>
            </label>
            {mode === 'merge' && (
              <label class="nlf-radio">
                <input
                  type="checkbox"
                  checked={askOnConflict}
                  onChange={(e) => setAskOnConflict(e.currentTarget.checked)}
                />
                <span>{t('askOnConflict')}</span>
              </label>
            )}
            {mode === 'replace' && (
              <label class="nlf-radio">
                <input
                  type="checkbox"
                  checked={confirmReplace}
                  onChange={(e) => setConfirmReplace(e.currentTarget.checked)}
                />
                <span>{t('confirmReplaceLabel')}</span>
              </label>
            )}
            <div class="nlf-modal-actions">
              <button type="button" onClick={() => setPending(null)}>
                {t('cancel')}
              </button>
              <button
                type="button"
                class="nlf-primary"
                disabled={mode === 'replace' && !confirmReplace}
                onClick={apply}
              >
                {t('applyImport')}
              </button>
            </div>
          </div>
        )}
        <div class="nlf-modal-actions">
          <button type="button" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </>
  );
}
