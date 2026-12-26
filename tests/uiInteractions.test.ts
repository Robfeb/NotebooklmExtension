// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { FolderTree } from '../src/ui/FolderTree';
import { useDialogA11y } from '../src/ui/useDialogA11y';
import type { StorageService } from '../src/storage/storageService';
import { emptyStorageData } from '../src/types/models';
import { setLocale } from '../src/i18n';

const noop = (): void => undefined;
const originalGetClientRects = HTMLElement.prototype.getClientRects;
let container: HTMLDivElement;

function Dialog() {
  const ref = useDialogA11y(noop);
  return h(
    'div',
    { ref, tabIndex: -1, 'aria-label': 'Test dialog' },
    h('button', { id: 'first', type: 'button' }, 'First'),
    h('button', { id: 'last', type: 'button' }, 'Last'),
  );
}

beforeEach(() => {
  setLocale('en');
  container = document.createElement('div');
  document.body.appendChild(container);
  Object.defineProperty(HTMLElement.prototype, 'getClientRects', {
    configurable: true,
    value: () => ({ length: 1 }),
  });
});

afterEach(async () => {
  await act(async () => render(null, container));
  container.remove();
  Object.defineProperty(HTMLElement.prototype, 'getClientRects', {
    configurable: true,
    value: originalGetClientRects,
  });
});

describe('DOM interaction regressions', () => {
  it('keeps Tab inside a dialog even when the container has focus', async () => {
    await act(async () => render(h(Dialog, {}), container));
    const dialog = container.querySelector<HTMLElement>('[aria-label="Test dialog"]')!;
    const first = container.querySelector<HTMLButtonElement>('#first')!;
    const last = container.querySelector<HTMLButtonElement>('#last')!;
    expect(document.activeElement).toBe(first);

    await act(async () => {
      dialog.focus();
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(first);

    await act(async () => {
      last.focus();
      last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(first);

    await act(async () => {
      first.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(last);
  });

  it('does not yank context-menu focus back on an unrelated rerender', async () => {
    const data = emptyStorageData();
    data.folders = [{ id: 'f1', name: 'Folder', parentId: null, order: 0 }];
    const storage = {
      toggleFolderCollapsed: vi.fn(),
      createFolder: vi.fn(),
      moveFolder: vi.fn(),
      reorderFolder: vi.fn(),
      setFolderColor: vi.fn(),
      renameFolder: vi.fn(),
      deleteFolder: vi.fn(),
    } as unknown as StorageService;
    const props = { storage, data, onOpenFolder: noop };
    await act(async () => render(h(FolderTree, props), container));
    const kebab = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Actions for Folder"]',
    )!;
    await act(async () => kebab.click());
    const menu = container.querySelector<HTMLElement>('[role="menu"]')!;
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button')];
    expect(document.activeElement).toBe(buttons[0]);

    buttons[1].focus();
    await act(async () => render(h(FolderTree, props), container));
    expect(document.activeElement).toBe(buttons[1]);
  });

  it('does not reselect a folder name on an unrelated rerender', async () => {
    const data = emptyStorageData();
    data.folders = [{ id: 'f1', name: 'Folder', parentId: null, order: 0 }];
    const storage = {
      toggleFolderCollapsed: vi.fn(),
      createFolder: vi.fn(),
      moveFolder: vi.fn(),
      reorderFolder: vi.fn(),
      setFolderColor: vi.fn(),
      renameFolder: vi.fn(),
      deleteFolder: vi.fn(),
    } as unknown as StorageService;
    const props = { storage, data, onOpenFolder: noop };
    await act(async () => render(h(FolderTree, props), container));
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Actions for Folder"]')!.click();
    });
    const rename = [...container.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].find(
      (button) => button.textContent === 'Rename',
    )!;
    await act(async () => rename.click());
    const input = container.querySelector<HTMLInputElement>('.nlf-rename-input')!;
    expect(document.activeElement).toBe(input);
    input.setSelectionRange(2, 2);

    await act(async () => render(h(FolderTree, props), container));
    expect(input.selectionStart).toBe(2);
    expect(input.selectionEnd).toBe(2);
    expect(input.value).toBe('Folder');
  });
});
