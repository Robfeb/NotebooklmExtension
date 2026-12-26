import { useState } from 'preact/hooks';
import type { StorageData } from '../types/models';
import type { StorageService } from '../storage/storageService';
import { collectTags } from '../domain/tags';
import { t } from '../i18n';
import { useDialogA11y } from './useDialogA11y';

interface TagsModalProps {
  data: StorageData;
  storage: StorageService;
  onNotify: (message: string) => void;
  onClose: () => void;
}

export function TagsModal({ data, storage, onNotify, onClose }: TagsModalProps) {
  const dialogRef = useDialogA11y(onClose);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const tags = collectTags(data);

  const startRename = (tag: string): void => {
    setRenaming(tag);
    setName(tag);
    setConfirmDelete(null);
  };

  const finishRename = (): void => {
    if (!renaming || !name.trim() || name.trim() === renaming) {
      setRenaming(null);
      return;
    }
    const previous = renaming;
    void storage.renameTag(previous, name).then((count) => {
      onNotify(t('tagRenamed', { count }));
      setRenaming(null);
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
        aria-label={t('tagsTitle')}
        tabIndex={-1}
      >
        <h2>{t('tagsTitle')}</h2>
        {tags.length === 0 && <p class="nlf-muted">{t('noTags')}</p>}
        {tags.map((tag) => (
          <div key={tag.name} class="nlf-rule">
            {renaming === tag.name ? (
              <input
                class="nlf-input"
                value={name}
                aria-label={t('tagNamePlaceholder')}
                onInput={(e) => setName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') finishRename();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setRenaming(null);
                  }
                }}
              />
            ) : (
              <div class="nlf-tag-name">{tag.name}</div>
            )}
            <div class="nlf-muted">
              {t('tagUsage', {
                notebooks: tag.notebookCount,
                rules: tag.ruleCount,
              })}
            </div>
            {confirmDelete === tag.name ? (
              <div class="nlf-confirm">
                <p>{t('confirmDeleteTag', { tag: tag.name })}</p>
                <div class="nlf-confirm-actions">
                  <button
                    type="button"
                    class="nlf-danger"
                    onClick={() => {
                      void storage.deleteTag(tag.name).then((count) => {
                        onNotify(t('tagDeleted', { count }));
                        setConfirmDelete(null);
                      });
                    }}
                  >
                    {t('confirm')}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(null)}>
                    {t('cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div class="nlf-modal-actions">
                {renaming === tag.name ? (
                  <>
                    <button type="button" onClick={() => setRenaming(null)}>
                      {t('cancel')}
                    </button>
                    <button
                      type="button"
                      class="nlf-primary"
                      disabled={!name.trim()}
                      onClick={finishRename}
                    >
                      {t('save')}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => startRename(tag.name)}>
                      {t('renameTag')}
                    </button>
                    <button
                      type="button"
                      class="nlf-danger-text"
                      onClick={() => {
                        setConfirmDelete(tag.name);
                        setRenaming(null);
                      }}
                    >
                      {t('deleteTag')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
        <div class="nlf-modal-actions">
          <button type="button" class="nlf-primary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </>
  );
}
