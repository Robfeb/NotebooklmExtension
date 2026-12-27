import { findNotebookListContainer } from '../adapter/cardLocator';
import { RESET_CSS } from './styles';

const BAR_HOST_ID = 'nlf-page-filter-bar';
const BAR_MOUNT_ID = 'nlf-page-filter-mount';

export type FilterBarPlacement = 'inline' | 'floating';

const BAR_CSS = `
:host {
  all: initial;
  display: block;
}
:host([data-placement="inline"]) {
  width: 100%;
  box-sizing: border-box;
  margin: 0 0 12px 0;
}
:host([data-placement="floating"]) {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483640;
  max-width: min(92vw, 960px);
}
.nlf-bar-root {
  font-family: Roboto, Arial, sans-serif;
  font-size: var(--nlf-font-size, 13px);
  color: var(--nlf-fg, #1f1f1f);
  background: var(--nlf-bg, #ffffff);
  border: 1px solid var(--nlf-border, #dadce0);
  border-radius: 12px;
  padding: 6px 10px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-sizing: border-box;
}
:host([data-placement="floating"]) .nlf-bar-root {
  box-shadow: var(--nlf-shadow, 0 6px 24px rgba(0, 0, 0, 0.18));
}
.nlf-bar-root[data-density="compact"] {
  font-size: 12px;
  padding: 4px 8px;
  gap: 4px;
}
.nlf-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.nlf-bar-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1 1 auto;
  min-width: 0;
}
.nlf-bar-subrow {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-top: 4px;
  border-top: 1px solid var(--nlf-border, #dadce0);
}
.nlf-bar-btn,
.nlf-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--nlf-border, #dadce0);
  background: transparent;
  color: var(--nlf-fg, #1f1f1f);
  border-radius: 999px;
  padding: 4px 10px;
  font: inherit;
  font-size: 12px;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  max-width: 220px;
}
.nlf-bar-root[data-density="compact"] .nlf-chip,
.nlf-bar-root[data-density="compact"] .nlf-bar-btn {
  padding: 2px 8px;
  font-size: 11px;
}
.nlf-chip:hover,
.nlf-bar-btn:hover {
  background: var(--nlf-hover, #f1f3f4);
}
.nlf-chip.active,
.nlf-bar-btn.active {
  background: var(--nlf-accent, #0b57d0);
  border-color: var(--nlf-accent, #0b57d0);
  color: var(--nlf-accent-fg, #ffffff);
}
.nlf-chip:focus-visible,
.nlf-bar-btn:focus-visible,
.nlf-bar-search:focus-visible {
  outline: 2px solid var(--nlf-accent, #0b57d0);
  outline-offset: 2px;
}
.nlf-chip-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.nlf-chip-count {
  font-size: 11px;
  opacity: 0.78;
}
.nlf-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: 0 0 auto;
}
.nlf-bar-iconbtn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--nlf-muted, #5f6368);
  cursor: pointer;
  flex: 0 0 auto;
}
.nlf-bar-iconbtn:hover {
  background: var(--nlf-hover, #f1f3f4);
  color: var(--nlf-fg, #1f1f1f);
}
.nlf-bar-iconbtn.active {
  color: var(--nlf-accent-text, #0b57d0);
  border-color: var(--nlf-border, #dadce0);
}
.nlf-bar-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex: 0 0 auto;
}
.nlf-bar-search {
  width: 145px;
  max-width: 36vw;
  border: 1px solid var(--nlf-border, #dadce0);
  background: transparent;
  color: var(--nlf-fg, #1f1f1f);
  border-radius: 999px;
  padding: 4px 10px;
  font: inherit;
  font-size: 12px;
}
.nlf-bar-search::placeholder {
  color: var(--nlf-muted, #5f6368);
}
.nlf-bar-meta {
  font-size: 11px;
  color: var(--nlf-muted, #5f6368);
  white-space: nowrap;
}
.nlf-bar-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--nlf-hover, #f1f3f4);
  font-size: 12px;
}
.nlf-bar-crumb-sep {
  color: var(--nlf-muted, #5f6368);
  font-size: 11px;
}
`;

/**
 * Owns the Shadow DOM host for the in-page folder filter bar.
 * Places it immediately before the notebook list container when safely
 * identifiable; otherwise falls back to a floating top bar.
 */
export class PageFilterBarHost {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private mountPoint: HTMLElement | null = null;

  ensure(cards: HTMLElement[]): {
    shadow: ShadowRoot;
    mountPoint: HTMLElement;
    placement: FilterBarPlacement;
  } {
    if (!this.host || !this.shadow || !this.mountPoint) {
      const host = document.createElement('div');
      host.id = BAR_HOST_ID;
      const shadow = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = RESET_CSS + BAR_CSS;
      shadow.appendChild(style);
      const mountPoint = document.createElement('div');
      mountPoint.id = BAR_MOUNT_ID;
      shadow.appendChild(mountPoint);
      this.host = host;
      this.shadow = shadow;
      this.mountPoint = mountPoint;
    }

    const listContainer = findNotebookListContainer(cards);
    let placement: FilterBarPlacement;
    if (listContainer?.parentElement && listContainer.parentElement !== this.host) {
      placement = 'inline';
      if (this.host.nextElementSibling !== listContainer) {
        listContainer.parentElement.insertBefore(this.host, listContainer);
      }
    } else {
      placement = 'floating';
      const fallbackParent = document.body ?? document.documentElement;
      if (!this.host.isConnected || this.host.parentElement !== fallbackParent) {
        fallbackParent.appendChild(this.host);
      }
    }

    this.host.setAttribute('data-placement', placement);
    return { shadow: this.shadow, mountPoint: this.mountPoint, placement };
  }

  remove(): void {
    this.host?.remove();
  }
}
