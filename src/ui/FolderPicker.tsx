import { buildTree, flattenTree } from '../domain/folderTree';
import type { StorageData } from '../types/models';
import { t } from '../i18n';
import type { PickerRequest } from './uiBus';
import { useDialogA11y } from './useDialogA11y';

interface FolderPickerProps {
  request: PickerRequest;
  data: StorageData;
  onAssign: (folderId: string | null) => void;
  onTogglePin: () => void;
  onClose: () => void;
}

/** Assignment popover opened from a notebook badge. Lists every folder plus
 *  the Uncategorized virtual entry; the current assignment is highlighted. */
export function FolderPicker({
  request,
  data,
  onAssign,
  onTogglePin,
  onClose,
}: FolderPickerProps) {
  const dialogRef = useDialogA11y(onClose);
  const assignment = data.assignments[request.notebook.id];
  const currentFolderId = assignment?.folderId ?? null;
  const items = flattenTree(buildTree(data.folders));
  const x = Math.max(8, Math.min(request.x, window.innerWidth - 276));
  const y = Math.max(8, Math.min(request.y, window.innerHeight - 360));

  return (
    <>
      <div
        class="nlf-backdrop"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />
      <div
        ref={dialogRef}
        class="nlf-picker"
        style={{ left: `${x}px`, top: `${y}px` }}
        role="dialog"
        aria-modal="true"
        aria-label={t('assignTitle')}
        tabIndex={-1}
      >
        <p class="nlf-picker-title" title={request.notebook.title}>
          {request.notebook.title || t('untitled')}
        </p>
        <button
          type="button"
          class={`nlf-picker-item${currentFolderId === null ? ' current' : ''}`}
          aria-pressed={currentFolderId === null}
          onClick={() => onAssign(null)}
        >
          {t('uncategorized')}
        </button>
        {items.map(({ folder, depth }) => (
          <button
            key={folder.id}
            type="button"
            class={`nlf-picker-item${currentFolderId === folder.id ? ' current' : ''}`}
            aria-pressed={currentFolderId === folder.id}
            style={{ paddingLeft: `${10 + depth * 14}px` }}
            onClick={() => onAssign(folder.id)}
          >
            {folder.name}
          </button>
        ))}
        <div class="nlf-picker-footer">
          <button type="button" onClick={onTogglePin}>
            {assignment?.pinned ? t('unpin') : t('pin')}
          </button>
        </div>
      </div>
    </>
  );
}
