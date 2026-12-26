/**
 * All extension UI lives inside Shadow DOM roots. These styles are injected as
 * strings so the bundle stays a single classic script (no CSS file to load).
 * The reset on :host stops NotebookLM styles from leaking in (inherited
 * properties) and our styles from leaking out.
 */
export const RESET_CSS = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
`;

export const APP_CSS = `
.nlf-app {
  --nlf-bg: #ffffff;
  --nlf-fg: #1f1f1f;
  --nlf-muted: #5f6368;
  --nlf-border: #dadce0;
  --nlf-hover: #f1f3f4;
  --nlf-accent: #0b57d0;
  --nlf-accent-text: #0b57d0;
  --nlf-accent-fg: #ffffff;
  --nlf-danger: #b3261e;
  --nlf-radius: 10px;
  --nlf-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  font-family: Roboto, Arial, sans-serif;
  font-size: 13px;
  color: var(--nlf-fg);
}
button { font-family: inherit; font-size: inherit; }
.nlf-fab {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483646;
  width: 44px; height: 44px; border-radius: 50%;
  background: var(--nlf-accent); color: var(--nlf-accent-fg);
  border: none; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  box-shadow: var(--nlf-shadow);
}
.nlf-fab:hover { filter: brightness(1.1); }
.nlf-panel {
  position: fixed; top: 72px; right: 16px; bottom: 80px; width: 300px;
  background: var(--nlf-bg); color: var(--nlf-fg);
  border: 1px solid var(--nlf-border); border-radius: var(--nlf-radius);
  box-shadow: var(--nlf-shadow); z-index: 2147483646;
  display: flex; flex-direction: column; overflow: hidden;
}
.nlf-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; border-bottom: 1px solid var(--nlf-border); font-weight: 600;
}
.nlf-header button {
  background: none; border: none; cursor: pointer; color: var(--nlf-muted);
  padding: 4px; display: flex; border-radius: 4px;
}
.nlf-header button:hover { background: var(--nlf-hover); }
.nlf-tree { padding: 8px; overflow-y: auto; flex: 1; }
.nlf-new-folder {
  width: 100%; padding: 7px 10px; margin-bottom: 8px;
  background: var(--nlf-bg); color: var(--nlf-accent-text);
  border: 1px dashed var(--nlf-accent); border-radius: 8px; cursor: pointer;
}
.nlf-new-folder:hover { background: var(--nlf-hover); }
.nlf-empty { color: var(--nlf-muted); font-size: 12px; padding: 8px 4px; margin: 0; }
.nlf-row {
  display: flex; align-items: center; gap: 4px;
  padding: 4px 6px; border-radius: 6px; user-select: none;
}
.nlf-row:hover { background: var(--nlf-hover); }
.nlf-row.over { outline: 2px solid var(--nlf-accent); outline-offset: -2px; }
.nlf-row.dragging { opacity: 0.5; }
.nlf-caret {
  background: none; border: none; padding: 0; width: 16px; height: 16px;
  cursor: pointer; color: var(--nlf-muted);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.nlf-folder-icon { color: var(--nlf-muted); flex-shrink: 0; }
.nlf-name {
  flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  cursor: pointer;
}
.nlf-count {
  min-width: 20px; text-align: center; font-size: 11px; color: var(--nlf-muted);
  background: var(--nlf-hover); border-radius: 10px; padding: 1px 6px; flex-shrink: 0;
}
.nlf-kebab {
  background: none; border: none; cursor: pointer; color: var(--nlf-muted);
  padding: 2px; display: flex; opacity: 0; flex-shrink: 0; border-radius: 4px;
}
.nlf-row:hover .nlf-kebab { opacity: 1; }
.nlf-kebab:hover { background: var(--nlf-border); }
.nlf-rename-input {
  flex: 1; min-width: 0; font: inherit; padding: 2px 6px;
  border: 1px solid var(--nlf-accent); border-radius: 4px; color: var(--nlf-fg);
  background: var(--nlf-bg);
}
.nlf-confirm {
  padding: 6px 8px; margin: 2px 0 4px; background: var(--nlf-hover);
  border-radius: 8px; font-size: 12px;
}
.nlf-confirm p { margin: 0 0 6px; }
.nlf-confirm .nlf-confirm-actions { display: flex; gap: 6px; }
.nlf-confirm button {
  padding: 3px 10px; border-radius: 6px; border: 1px solid var(--nlf-border);
  background: var(--nlf-bg); color: var(--nlf-fg); cursor: pointer;
}
.nlf-confirm button.nlf-danger {
  background: var(--nlf-danger); border-color: var(--nlf-danger); color: #ffffff;
}
.nlf-drop-root {
  margin-top: 6px; padding: 10px; text-align: center; font-size: 12px;
  color: var(--nlf-muted); border: 1px dashed var(--nlf-border); border-radius: 8px;
}
.nlf-drop-root.over { border-color: var(--nlf-accent); color: var(--nlf-accent-text); }
.nlf-backdrop { position: fixed; inset: 0; z-index: 2147483646; background: transparent; }
.nlf-menu {
  position: fixed; z-index: 2147483647; min-width: 190px; max-height: 320px;
  overflow-y: auto; background: var(--nlf-bg); color: var(--nlf-fg);
  border: 1px solid var(--nlf-border); border-radius: 8px;
  box-shadow: var(--nlf-shadow); padding: 4px;
  display: flex; flex-direction: column;
}
.nlf-menu button {
  text-align: left; background: none; border: none; cursor: pointer;
  padding: 6px 10px; border-radius: 6px; color: var(--nlf-fg);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  display: flex; align-items: center; gap: 6px;
}
.nlf-menu button:hover { background: var(--nlf-hover); }
.nlf-menu button.nlf-danger { color: var(--nlf-danger); }
.nlf-menu-empty { color: var(--nlf-muted); font-size: 12px; padding: 6px 10px; margin: 0; }
.nlf-picker {
  position: fixed; z-index: 2147483647; width: 260px; max-height: 340px;
  overflow-y: auto; background: var(--nlf-bg); color: var(--nlf-fg);
  border: 1px solid var(--nlf-border); border-radius: var(--nlf-radius);
  box-shadow: var(--nlf-shadow); padding: 8px;
  display: flex; flex-direction: column; gap: 2px;
}
.nlf-picker-title {
  margin: 0 0 6px; font-weight: 600; font-size: 12px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.nlf-picker-item {
  text-align: left; background: none; border: none; cursor: pointer;
  padding: 6px 10px; border-radius: 6px; color: var(--nlf-fg);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.nlf-picker-item:hover { background: var(--nlf-hover); }
.nlf-picker-item.current { background: var(--nlf-accent); color: var(--nlf-accent-fg); }
.nlf-picker-footer { border-top: 1px solid var(--nlf-border); margin-top: 6px; padding-top: 6px; }
.nlf-picker-footer button {
  background: none; border: none; color: var(--nlf-accent-text); cursor: pointer;
  padding: 4px 10px; border-radius: 6px;
}
.nlf-picker-footer button:hover { background: var(--nlf-hover); }
.nlf-searchwrap { padding: 8px 8px 0; }
.nlf-search {
  width: 100%; padding: 6px 10px; font: inherit;
  border: 1px solid var(--nlf-border); border-radius: 8px;
  background: var(--nlf-bg); color: var(--nlf-fg); outline: none;
}
.nlf-search:focus { border-color: var(--nlf-accent); }
.nlf-tabs { display: flex; gap: 2px; padding: 8px; border-bottom: 1px solid var(--nlf-border); }
.nlf-tab {
  flex: 1; padding: 4px 2px; font-size: 11px; text-align: center;
  background: none; border: none; border-radius: 6px; cursor: pointer;
  color: var(--nlf-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.nlf-tab:hover { background: var(--nlf-hover); }
.nlf-tab.active { background: var(--nlf-accent); color: var(--nlf-accent-fg); }
.nlf-viewheader {
  display: flex; align-items: center; gap: 6px; padding: 6px 10px;
  border-bottom: 1px solid var(--nlf-border); font-size: 12px;
}
.nlf-viewheader button {
  background: none; border: none; color: var(--nlf-accent-text); cursor: pointer;
  padding: 2px 6px; border-radius: 4px; font-size: 12px;
}
.nlf-viewheader button:hover { background: var(--nlf-hover); }
.nlf-viewheader-name {
  font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.nlf-body { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.nlf-listview { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.nlf-listbar { padding: 6px 8px 0; display: flex; justify-content: flex-end; }
.nlf-list { flex: 1; overflow-y: auto; padding: 4px 8px 8px; }
.nlf-item { display: flex; align-items: center; gap: 6px; border-radius: 6px; }
.nlf-item:hover { background: var(--nlf-hover); }
.nlf-checkbox { accent-color: var(--nlf-accent); flex-shrink: 0; }
.nlf-item-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px;
  background: none; border: none; cursor: pointer; text-align: left;
  padding: 5px 6px; color: var(--nlf-fg); border-radius: 6px;
}
.nlf-item-title {
  font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.nlf-item-meta {
  display: flex; align-items: center; gap: 5px; font-size: 11px;
  color: var(--nlf-muted); overflow: hidden; white-space: nowrap;
}
.nlf-item-folder { overflow: hidden; text-overflow: ellipsis; }
.nlf-pin-icon { color: var(--nlf-accent-text); flex-shrink: 0; }
.nlf-missing-badge {
  font-size: 10px; border: 1px solid var(--nlf-border); border-radius: 8px;
  padding: 0 5px; color: var(--nlf-muted); flex-shrink: 0;
}
.nlf-bulkbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  padding: 8px; border-top: 1px solid var(--nlf-border); font-size: 12px;
}
.nlf-selected-count { color: var(--nlf-muted); width: 100%; }
.nlf-select, .nlf-taginput, .nlf-input {
  font: inherit; font-size: 12px; padding: 4px 6px;
  border: 1px solid var(--nlf-border); border-radius: 6px;
  background: var(--nlf-bg); color: var(--nlf-fg); max-width: 100%;
}
.nlf-taginput { flex: 1; min-width: 80px; }
.nlf-smallbutton {
  font-size: 12px; padding: 4px 10px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--nlf-border); background: var(--nlf-bg); color: var(--nlf-fg);
}
.nlf-smallbutton:hover { background: var(--nlf-hover); }
.nlf-smallbutton:disabled { opacity: 0.5; cursor: default; }
.nlf-footer {
  display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; border-top: 1px solid var(--nlf-border);
}
.nlf-modal {
  position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
  z-index: 2147483647; width: 360px; max-width: calc(100vw - 32px);
  max-height: 80vh; overflow-y: auto;
  background: var(--nlf-bg); color: var(--nlf-fg);
  border: 1px solid var(--nlf-border); border-radius: var(--nlf-radius);
  box-shadow: var(--nlf-shadow); padding: 16px; font-size: 13px;
}
.nlf-modal h2 { margin: 0 0 12px; font-size: 15px; }
.nlf-modal-actions {
  display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; flex-wrap: wrap;
}
.nlf-modal-actions button, .nlf-primary {
  font: inherit; font-size: 12px; padding: 6px 12px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--nlf-border); background: var(--nlf-bg); color: var(--nlf-fg);
}
.nlf-modal-actions button:hover { background: var(--nlf-hover); }
.nlf-primary {
  background: var(--nlf-accent); border-color: var(--nlf-accent); color: var(--nlf-accent-fg);
}
.nlf-primary:hover { filter: brightness(1.1); }
.nlf-primary:disabled { opacity: 0.5; cursor: default; }
.nlf-errors { color: var(--nlf-danger); font-size: 12px; margin: 8px 0; }
.nlf-errors p { margin: 0 0 4px; font-weight: 600; }
.nlf-errors ul { margin: 0; padding-left: 18px; }
.nlf-radio {
  display: flex; gap: 8px; align-items: flex-start; margin: 8px 0;
  font-size: 12px; cursor: pointer;
}
.nlf-radio input { margin-top: 2px; accent-color: var(--nlf-accent); }
.nlf-muted { color: var(--nlf-muted); font-size: 12px; }
.nlf-rule {
  border: 1px solid var(--nlf-border); border-radius: 8px;
  padding: 8px; margin-bottom: 8px; font-size: 12px;
}
.nlf-rule-main { margin-bottom: 6px; word-break: break-word; }
.nlf-rule-main code { background: var(--nlf-hover); padding: 1px 4px; border-radius: 4px; }
.nlf-rule-actions {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.nlf-rule-actions label { display: flex; align-items: center; gap: 4px; cursor: pointer; }
.nlf-rule-actions input { accent-color: var(--nlf-accent); }
.nlf-rule-actions button {
  background: none; border: none; color: var(--nlf-danger); cursor: pointer;
  font-size: 12px; padding: 2px 6px; border-radius: 4px;
}
.nlf-rule-actions button:hover { background: var(--nlf-hover); }
.nlf-rule-form { border-top: 1px solid var(--nlf-border); padding-top: 10px; margin-top: 4px; }
.nlf-rule-form .nlf-input { width: 100%; margin-bottom: 6px; }
.nlf-row-gap { display: flex; gap: 6px; margin-bottom: 6px; }
.nlf-row-gap .nlf-select { flex: 1; min-width: 0; }
.nlf-toast {
  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
  z-index: 2147483647; background: var(--nlf-toast-bg); color: var(--nlf-toast-fg);
  padding: 8px 16px; border-radius: 8px; font-size: 12px;
  box-shadow: var(--nlf-shadow); max-width: 80vw;
}
.nlf-kv-row {
  display: flex; justify-content: space-between; gap: 12px;
  padding: 3px 0; font-size: 12px; border-bottom: 1px solid var(--nlf-hover);
}
.nlf-kv-label { color: var(--nlf-muted); flex-shrink: 0; }
.nlf-kv-value { text-align: right; word-break: break-word; }
.nlf-quota-bar {
  height: 6px; border-radius: 3px; background: var(--nlf-hover);
  margin: 6px 0; overflow: hidden;
}
.nlf-quota-fill { height: 100%; background: var(--nlf-accent); }
.nlf-quota-fill.warn { background: #e37400; }
.nlf-quota-fill.critical { background: var(--nlf-danger); }
.nlf-quota-warn { color: var(--nlf-danger); font-size: 12px; margin: 4px 0; }
.nlf-danger-text { color: var(--nlf-danger); }
.nlf-listbar { gap: 6px; }
.nlf-menu button:disabled { opacity: 0.4; cursor: default; }
.nlf-swatches { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 10px; }
.nlf-menu .nlf-swatch {
  width: 22px; height: 22px; padding: 0; border-radius: 50%;
  border: 2px solid transparent; flex-shrink: 0;
}
.nlf-menu .nlf-swatch:hover { filter: brightness(1.15); }
.nlf-menu .nlf-swatch.current { border-color: var(--nlf-fg); }
.nlf-panel-left .nlf-panel { left: 16px; right: auto; }
.nlf-panel-left .nlf-fab { left: 16px; right: auto; }
.nlf-sidepanel { background: var(--nlf-bg); color: var(--nlf-fg); }
.nlf-density-compact { font-size: 12px; }
.nlf-density-compact .nlf-header { padding: 6px 8px; }
.nlf-density-compact .nlf-searchwrap,
.nlf-density-compact .nlf-tabs,
.nlf-density-compact .nlf-footer,
.nlf-density-compact .nlf-bulkbar { padding: 5px; }
.nlf-density-compact .nlf-row { padding-top: 2px; padding-bottom: 2px; }
.nlf-density-compact .nlf-item-main { padding: 2px 4px; }
.nlf-density-compact .nlf-smallbutton,
.nlf-density-compact .nlf-modal-actions button,
.nlf-density-compact .nlf-primary { padding: 2px 7px; }
.nlf-density-compact .nlf-search,
.nlf-density-compact .nlf-select,
.nlf-density-compact .nlf-taginput,
.nlf-density-compact .nlf-input { padding: 2px 5px; }
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible,
[tabindex]:focus-visible { outline: 2px solid var(--nlf-accent); outline-offset: 2px; }
.nlf-kebab:focus-visible { opacity: 1; }
.nlf-folder-open {
  background: none; border: none; color: inherit; padding: 0; text-align: left;
  font: inherit; min-width: 0;
}
.nlf-settings-group { border: 0; padding: 0; margin: 0 0 10px; }
.nlf-settings-group legend { font-weight: 600; font-size: 12px; margin-bottom: 6px; }
.nlf-appearance-swatches { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.nlf-appearance-swatch {
  width: 28px; height: 28px; padding: 0; border-radius: 50%;
  border: 2px solid var(--nlf-border); cursor: pointer;
}
.nlf-appearance-swatch.current { border-color: var(--nlf-fg); box-shadow: 0 0 0 2px var(--nlf-bg), 0 0 0 4px var(--nlf-fg); }
.nlf-setting-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin: 8px 0; font-size: 12px;
}
.nlf-setting-row .nlf-select { min-width: 150px; }
.nlf-setting-row input[type="color"] { width: 48px; height: 30px; padding: 2px; background: var(--nlf-bg); border: 1px solid var(--nlf-border); border-radius: 6px; }
.nlf-rule-preview { border: 1px solid var(--nlf-border); border-radius: 8px; padding: 8px; margin: 8px 0; font-size: 12px; }
.nlf-rule-preview ul { margin: 6px 0; padding-left: 18px; max-height: 160px; overflow-y: auto; }
.nlf-rule-preview li { margin-bottom: 4px; }
.nlf-tag-name { font-weight: 600; word-break: break-word; }
.nlf-item-tags { overflow: hidden; text-overflow: ellipsis; color: var(--nlf-accent-text); }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; transition: none !important; }
}
`;

/** Page-level styles for the side panel document (no Shadow DOM there). */
export const SIDEPANEL_CSS = `
html, body { margin: 0; padding: 0; height: 100%; background: Canvas; color: CanvasText; }
.nlf-sidepanel { display: flex; flex-direction: column; height: 100vh; }
`;
