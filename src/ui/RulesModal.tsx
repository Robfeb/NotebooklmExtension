import { useState } from 'preact/hooks';
import type { StorageData } from '../types/models';
import type { StorageService } from '../storage/storageService';
import { buildTree, flattenTree } from '../domain/folderTree';
import { isValidRegex } from '../rules/ruleEngine';
import { previewUncategorizedRules } from '../rules/rulePreview';
import { useDialogA11y } from './useDialogA11y';
import { t } from '../i18n';

interface RulesModalProps {
  data: StorageData;
  storage: StorageService;
  onNotify: (message: string) => void;
  onClose: () => void;
}

/** Auto-categorization rules: list, enable/disable, delete, add, and a manual
 *  "apply to uncategorized" run. Rules only ever touch notebooks whose
 *  folderId is unset. */
export function RulesModal({ data, storage, onNotify, onClose }: RulesModalProps) {
  const dialogRef = useDialogA11y(onClose);
  const [pattern, setPattern] = useState('');
  const [mode, setMode] = useState<'contains' | 'regex'>('contains');
  const [targetFolderId, setTargetFolderId] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const folders = flattenTree(buildTree(data.folders));
  const preview = previewUncategorizedRules(data);
  const folderName = (id: string): string =>
    data.folders.find((f) => f.id === id)?.name ?? id;

  const addRule = (): void => {
    if (!pattern.trim() || !targetFolderId) return;
    if (mode === 'regex' && !isValidRegex(pattern.trim())) {
      setError(t('invalidRegex'));
      return;
    }
    const tags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    void storage
      .addRule({ pattern: pattern.trim(), mode, targetFolderId, tagsToAdd: tags })
      .then((rule) => {
        if (rule) {
          setPattern('');
          setTagsInput('');
          setError(null);
        }
      });
  };

  const applyAll = (): void => {
    void storage.applyRulesToUncategorized().then((count) => {
      onNotify(t('rulesApplied', { count }));
    });
  };

  return (
    <>
      <div class="nlf-backdrop" onClick={onClose} />
      <div
        ref={dialogRef}
        class="nlf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('rulesTitle')}
        tabIndex={-1}
      >
        <h2>{t('rulesTitle')}</h2>
        {data.rules.length === 0 && <p class="nlf-muted">{t('noRules')}</p>}
        {data.rules.map((rule) => (
          <div key={rule.id} class="nlf-rule">
            <div class="nlf-rule-main">
              <code>{rule.pattern}</code>
              <span class="nlf-muted">
                {' '}
                ({rule.mode === 'contains' ? t('modeContains') : t('modeRegex')}) →{' '}
                {folderName(rule.targetFolderId)}
              </span>
              {rule.tagsToAdd && rule.tagsToAdd.length > 0 && (
                <span class="nlf-muted"> · {rule.tagsToAdd.join(', ')}</span>
              )}
            </div>
            <div class="nlf-rule-actions">
              <label>
                <input
                  type="checkbox"
                  aria-label={`${t('enabled')} ${rule.pattern}`}
                  checked={rule.enabled}
                  onChange={(e) => void storage.setRuleEnabled(rule.id, e.currentTarget.checked)}
                />
                {t('enabled')}
              </label>
              <button
                type="button"
                aria-label={`${t('delete')} ${rule.pattern}`}
                onClick={() => void storage.deleteRule(rule.id)}
              >
                {t('delete')}
              </button>
            </div>
          </div>
        ))}
        <div class="nlf-modal-actions">
          <button
            type="button"
            aria-expanded={previewOpen}
            aria-controls="nlf-rule-preview"
            onClick={() => setPreviewOpen((open) => !open)}
          >
            {t('previewRules')}
          </button>
        </div>
        {previewOpen && (
          <section id="nlf-rule-preview" class="nlf-rule-preview" aria-live="polite">
            <strong>{t('previewTitle', { count: preview.length })}</strong>
            {preview.length === 0 ? (
              <p class="nlf-muted">{t('previewEmpty')}</p>
            ) : (
              <ul>
                {preview.map((item) => (
                  <li key={item.notebookId}>
                    {item.title || t('untitled')} → {item.folderName}
                    {item.tagsToAdd.length > 0 ? ` · ${item.tagsToAdd.join(', ')}` : ''}
                  </li>
                ))}
              </ul>
            )}
            <p class="nlf-muted">{t('previewHint')}</p>
          </section>
        )}
        <div class="nlf-rule-form">
          <input
            class="nlf-input"
            aria-label={t('patternPlaceholder')}
            placeholder={t('patternPlaceholder')}
            value={pattern}
            onInput={(e) => setPattern(e.currentTarget.value)}
          />
          <div class="nlf-row-gap">
            <select
              class="nlf-select"
              value={mode}
              onChange={(e) => setMode(e.currentTarget.value as 'contains' | 'regex')}
            >
              <option value="contains">{t('modeContains')}</option>
              <option value="regex">{t('modeRegex')}</option>
            </select>
            <select
              class="nlf-select"
              value={targetFolderId}
              onChange={(e) => setTargetFolderId(e.currentTarget.value)}
            >
              <option value="">{t('targetFolder')}...</option>
              {folders.map(({ folder, depth }) => (
                <option key={folder.id} value={folder.id}>
                  {'\u00A0'.repeat(depth * 2)}
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
          <input
            class="nlf-input"
            aria-label={t('tagsPlaceholder')}
            placeholder={t('tagsPlaceholder')}
            value={tagsInput}
            onInput={(e) => setTagsInput(e.currentTarget.value)}
          />
          {error && <p class="nlf-errors">{error}</p>}
          <div class="nlf-modal-actions">
            <button type="button" onClick={applyAll}>
              {t('applyRules')}
            </button>
            <button
              type="button"
              class="nlf-primary"
              disabled={!pattern.trim() || !targetFolderId}
              onClick={addRule}
            >
              {t('addRule')}
            </button>
          </div>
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
