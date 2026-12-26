import { useEffect, useRef, useState } from 'preact/hooks';
import type { StorageService } from '../storage/storageService';
import type { FolderNode, StorageData } from '../types/models';
import {
  buildTree,
  countNotebooksRecursive,
  flattenTree,
  getChildren,
  getDescendantIds,
} from '../domain/folderTree';
import type { FolderTreeNode } from '../domain/folderTree';
import { FOLDER_COLORS } from '../domain/folderColors';
import { t } from '../i18n';
import { focusFirstMenuItem, handleMenuKeyDown } from './useDialogA11y';

interface MenuState {
  folderId: string;
  x: number;
  y: number;
  view: 'main' | 'move' | 'color';
}

interface RowCtx {
  data: StorageData;
  storage: StorageService;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  openMenu: (folderId: string, x: number, y: number) => void;
  dragId: string | null;
  setDragId: (id: string | null) => void;
  dragOverId: string | null;
  setDragOverId: (id: string | null) => void;
  handleDrop: (targetId: string | null) => void;
  openFolder: (folderId: string) => void;
}

function FolderIcon({ color }: { color?: string }) {
  return (
    <svg
      class="nlf-folder-icon"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style={color ? { color } : undefined}
    >
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

function CaretIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style={{ transform: collapsed ? 'rotate(-90deg)' : 'none' }}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function KebabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function deleteMessage(node: FolderNode, folders: FolderNode[]): string {
  const parent = node.parentId ? folders.find((f) => f.id === node.parentId) : undefined;
  return parent
    ? t('confirmDelete', { name: node.name, parent: parent.name })
    : t('confirmDeleteRoot', { name: node.name });
}

/** Fresh instance per rename session, so the finish guard never leaks between renames. */
function RenameInput({
  initialValue,
  onFinish,
}: {
  initialValue: string;
  onFinish: (save: boolean, value: string) => void;
}) {
  const finishedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const finish = (save: boolean, value: string) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish(save, value);
  };
  return (
    <input
      class="nlf-rename-input"
      aria-label={t('rename')}
      defaultValue={initialValue}
      ref={inputRef}
      onKeyDown={(e) => {
        const input = e.currentTarget as HTMLInputElement;
        if (e.key === 'Enter') finish(true, input.value);
        else if (e.key === 'Escape') finish(false, input.value);
      }}
      onBlur={(e) => finish(true, (e.currentTarget as HTMLInputElement).value)}
    />
  );
}

function FolderRow({ node, depth, ctx }: { node: FolderTreeNode; depth: number; ctx: RowCtx }) {
  const { data, storage } = ctx;
  const hasChildren = node.children.length > 0;
  const collapsed = node.collapsed ?? false;
  const count = countNotebooksRecursive(data.folders, data.assignments, node.id);
  const isRenaming = ctx.renamingId === node.id;
  const isConfirming = ctx.confirmDeleteId === node.id;

  return (
    <div class="nlf-node">
      <div
        class={`nlf-row${ctx.dragOverId === node.id ? ' over' : ''}${
          ctx.dragId === node.id ? ' dragging' : ''
        }`}
        style={{ paddingLeft: `${6 + depth * 16}px` }}
        draggable={!isRenaming}
        onDragStart={(e) => {
          ctx.setDragId(node.id);
          e.dataTransfer?.setData('text/plain', node.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          ctx.setDragId(null);
          ctx.setDragOverId(null);
        }}
        onDragOver={(e) => {
          if (ctx.dragId && ctx.dragId !== node.id) {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            ctx.setDragOverId(node.id);
          }
        }}
        onDragLeave={() => {
          if (ctx.dragOverId === node.id) ctx.setDragOverId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          ctx.handleDrop(node.id);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          ctx.openMenu(node.id, e.clientX, e.clientY);
        }}
      >
        <button
          type="button"
          class="nlf-caret"
          style={{ visibility: hasChildren ? 'visible' : 'hidden' }}
          tabIndex={hasChildren ? 0 : -1}
          aria-label={t('toggleFolder', { name: node.name })}
          aria-expanded={hasChildren ? !collapsed : undefined}
          aria-hidden={!hasChildren}
          onClick={() => void storage.toggleFolderCollapsed(node.id)}
        >
          <CaretIcon collapsed={collapsed} />
        </button>
        <FolderIcon color={node.color} />
        {isRenaming ? (
          <RenameInput
            initialValue={node.name}
            onFinish={(save, value) => {
              if (save) void storage.renameFolder(node.id, value);
              ctx.setRenamingId(null);
            }}
          />
        ) : (
          <button
            type="button"
            class="nlf-name nlf-folder-open"
            title={node.name}
            onClick={() => ctx.openFolder(node.id)}
          >
            {node.name}
          </button>
        )}
        <span class="nlf-count">{count}</span>
        <button
          type="button"
          class="nlf-kebab"
          aria-label={t('folderActions', { name: node.name })}
          aria-haspopup="menu"
          onClick={(e) => {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            ctx.openMenu(node.id, rect.left - 190, rect.bottom + 4);
          }}
        >
          <KebabIcon />
        </button>
      </div>
      {isConfirming && (
        <div class="nlf-confirm" style={{ marginLeft: `${24 + depth * 16}px` }}>
          <p>{deleteMessage(node, data.folders)}</p>
          <div class="nlf-confirm-actions">
            <button
              type="button"
              class="nlf-danger"
              onClick={() => {
                void storage.deleteFolder(node.id);
                ctx.setConfirmDeleteId(null);
              }}
            >
              {t('confirm')}
            </button>
            <button type="button" onClick={() => ctx.setConfirmDeleteId(null)}>
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
      {!collapsed &&
        node.children.map((child) => (
          <FolderRow key={child.id} node={child} depth={depth + 1} ctx={ctx} />
        ))}
    </div>
  );
}

function ContextMenu({
  menu,
  data,
  storage,
  onChangeMenu,
  onClose,
  onStartRename,
  onConfirmDelete,
}: {
  menu: MenuState;
  data: StorageData;
  storage: StorageService;
  onChangeMenu: (menu: MenuState) => void;
  onClose: () => void;
  onStartRename: (id: string) => void;
  onConfirmDelete: (id: string) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (menuRef.current) focusFirstMenuItem(menuRef.current);
  }, [menu.view, menu.folderId]);
  const folder = data.folders.find((f) => f.id === menu.folderId);
  if (!folder) return null;
  const x = Math.max(8, Math.min(menu.x, window.innerWidth - 210));
  const y = Math.max(8, Math.min(menu.y, window.innerHeight - 240));

  if (menu.view === 'move') {
    const excluded = getDescendantIds(data.folders, folder.id);
    excluded.add(folder.id);
    const targets = flattenTree(buildTree(data.folders)).filter(
      ({ folder: target }) => !excluded.has(target.id),
    );
    return (
      <div
        class="nlf-menu"
        style={{ left: `${x}px`, top: `${y}px` }}
        role="menu"
        aria-label={t('folderActions', { name: folder.name })}
        ref={menuRef}
        onKeyDown={(e) => handleMenuKeyDown(e, e.currentTarget, onClose)}
      >
        <button type="button" onClick={() => onChangeMenu({ ...menu, view: 'main' })}>
          <BackIcon /> {t('back')}
        </button>
        <button
          type="button"
          onClick={() => {
            void storage.moveFolder(folder.id, null);
            onClose();
          }}
        >
          {t('moveToRoot')}
        </button>
        {targets.length === 0 && <p class="nlf-menu-empty">{t('noValidTargets')}</p>}
        {targets.map(({ folder: target, depth }) => (
          <button
            key={target.id}
            type="button"
            style={{ paddingLeft: `${10 + depth * 14}px` }}
            onClick={() => {
              void storage.moveFolder(folder.id, target.id);
              onClose();
            }}
          >
            {target.name}
          </button>
        ))}
      </div>
    );
  }

  if (menu.view === 'color') {
    return (
      <div
        class="nlf-menu"
        style={{ left: `${x}px`, top: `${y}px` }}
        role="menu"
        aria-label={t('folderActions', { name: folder.name })}
        ref={menuRef}
        onKeyDown={(e) => handleMenuKeyDown(e, e.currentTarget, onClose)}
      >
        <button type="button" onClick={() => onChangeMenu({ ...menu, view: 'main' })}>
          <BackIcon /> {t('back')}
        </button>
        <button
          type="button"
          onClick={() => {
            void storage.setFolderColor(folder.id, null);
            onClose();
          }}
        >
          {t('noColor')}
        </button>
        <div class="nlf-swatches">
          {FOLDER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              class={`nlf-swatch${folder.color === c ? ' current' : ''}`}
              style={{ background: c }}
              title={c}
              aria-label={c}
              aria-pressed={folder.color === c}
              onClick={() => {
                void storage.setFolderColor(folder.id, c);
                onClose();
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  const siblings = getChildren(data.folders, folder.parentId);
  const siblingIndex = siblings.findIndex((f) => f.id === folder.id);
  const canUp = siblingIndex > 0;
  const canDown = siblingIndex >= 0 && siblingIndex < siblings.length - 1;

  return (
    <div
      class="nlf-menu"
      style={{ left: `${x}px`, top: `${y}px` }}
      role="menu"
      aria-label={t('folderActions', { name: folder.name })}
      ref={menuRef}
      onKeyDown={(e) => handleMenuKeyDown(e, e.currentTarget, onClose)}
    >
      <button
        type="button"
        onClick={() => {
          onStartRename(folder.id);
          onClose();
        }}
      >
        {t('rename')}
      </button>
      <button
        type="button"
        onClick={() => {
          void storage.createFolder(t('untitledFolder'), folder.id).then((created) => {
            onStartRename(created.id);
          });
          onClose();
        }}
      >
        {t('newSubfolder')}
      </button>
      <button
        type="button"
        disabled={!canUp}
        onClick={() => {
          void storage.reorderFolder(folder.id, 'up');
          onClose();
        }}
      >
        {t('moveUp')}
      </button>
      <button
        type="button"
        disabled={!canDown}
        onClick={() => {
          void storage.reorderFolder(folder.id, 'down');
          onClose();
        }}
      >
        {t('moveDown')}
      </button>
      <button type="button" onClick={() => onChangeMenu({ ...menu, view: 'color' })}>
        {t('color')}
      </button>
      <button type="button" onClick={() => onChangeMenu({ ...menu, view: 'move' })}>
        {t('moveTo')}
      </button>
      <button
        type="button"
        class="nlf-danger"
        onClick={() => {
          onConfirmDelete(folder.id);
          onClose();
        }}
      >
        {t('delete')}
      </button>
    </div>
  );
}

export function FolderTree({
  storage,
  data,
  onOpenFolder,
}: {
  storage: StorageService;
  data: StorageData;
  onOpenFolder: (folderId: string) => void;
}) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const tree = buildTree(data.folders);

  const openMenu = (folderId: string, x: number, y: number) =>
    setMenu({ folderId, x, y, view: 'main' });
  const closeMenu = () => setMenu(null);

  const startCreate = (parentId: string | null) => {
    void storage.createFolder(t('untitledFolder'), parentId).then((created) => {
      setRenamingId(created.id);
    });
  };

  const handleDrop = (targetId: string | null) => {
    const sourceId = dragId;
    setDragId(null);
    setDragOverId(null);
    if (sourceId && sourceId !== targetId) {
      void storage.moveFolder(sourceId, targetId);
    }
  };

  const ctx: RowCtx = {
    data,
    storage,
    renamingId,
    setRenamingId,
    confirmDeleteId,
    setConfirmDeleteId,
    openMenu,
    dragId,
    setDragId,
    dragOverId,
    setDragOverId,
    handleDrop,
    openFolder: onOpenFolder,
  };

  return (
    <div class="nlf-tree">
      <button type="button" class="nlf-new-folder" onClick={() => startCreate(null)}>
        + {t('newFolder')}
      </button>
      {tree.length === 0 && <p class="nlf-empty">{t('emptyTree')}</p>}
      {tree.map((node) => (
        <FolderRow key={node.id} node={node} depth={0} ctx={ctx} />
      ))}
      {dragId && (
        <div
          class={`nlf-drop-root${dragOverId === 'root' ? ' over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverId('root');
          }}
          onDragLeave={() => setDragOverId(null)}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop(null);
          }}
        >
          {t('dropToRoot')}
        </div>
      )}
      {menu && (
        <div
          class="nlf-backdrop"
          onClick={closeMenu}
          onContextMenu={(e) => {
            e.preventDefault();
            closeMenu();
          }}
        />
      )}
      {menu && (
        <ContextMenu
          menu={menu}
          data={data}
          storage={storage}
          onChangeMenu={setMenu}
          onClose={closeMenu}
          onStartRename={setRenamingId}
          onConfirmDelete={setConfirmDeleteId}
        />
      )}
    </div>
  );
}
