import type { StorageData } from '../types/models';
import type { StorageService } from '../storage/storageService';
import {
  ACCENT_COLORS,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
} from '../domain/appearance';
import type { AppearanceSettings } from '../domain/appearance';
import { t } from '../i18n';
import { useDialogA11y } from './useDialogA11y';

interface AppearanceModalProps {
  data: StorageData;
  storage: StorageService;
  onClose: () => void;
}

export function AppearanceModal({ data, storage, onClose }: AppearanceModalProps) {
  const dialogRef = useDialogA11y(onClose);
  const appearance = normalizeAppearance(data.appearance);
  const update = (patch: Partial<AppearanceSettings>): void => {
    void storage.setAppearance(patch);
  };

  return (
    <>
      <div class="nlf-backdrop" onClick={onClose} />
      <div
        ref={dialogRef}
        class="nlf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('appearance')}
        tabIndex={-1}
      >
        <h2>{t('appearance')}</h2>
        <fieldset class="nlf-settings-group">
          <legend>{t('accentColor')}</legend>
          <div class="nlf-appearance-swatches">
            {ACCENT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                class={`nlf-appearance-swatch${appearance.accentColor === color ? ' current' : ''}`}
                style={{ background: color }}
                title={color}
                aria-label={`${t('accentColor')} ${color}`}
                aria-pressed={appearance.accentColor === color}
                onClick={() => update({ accentColor: color })}
              />
            ))}
          </div>
          <label class="nlf-setting-row">
            <span>{t('customColor')}</span>
            <input
              type="color"
              value={appearance.accentColor}
              aria-label={t('customColor')}
              onInput={(e) => update({ accentColor: e.currentTarget.value })}
            />
          </label>
        </fieldset>
        <label class="nlf-setting-row">
          <span>{t('theme')}</span>
          <select
            class="nlf-select"
            value={appearance.theme}
            onChange={(e) =>
              update({ theme: e.currentTarget.value as AppearanceSettings['theme'] })
            }
          >
            <option value="system">{t('themeSystem')}</option>
            <option value="light">{t('themeLight')}</option>
            <option value="dark">{t('themeDark')}</option>
          </select>
        </label>
        <label class="nlf-setting-row">
          <span>{t('density')}</span>
          <select
            class="nlf-select"
            value={appearance.density}
            onChange={(e) =>
              update({ density: e.currentTarget.value as AppearanceSettings['density'] })
            }
          >
            <option value="comfortable">{t('densityComfortable')}</option>
            <option value="compact">{t('densityCompact')}</option>
          </select>
        </label>
        <label class="nlf-setting-row">
          <span>{t('panelSide')}</span>
          <select
            class="nlf-select"
            value={appearance.panelSide}
            onChange={(e) =>
              update({ panelSide: e.currentTarget.value as AppearanceSettings['panelSide'] })
            }
          >
            <option value="right">{t('sideRight')}</option>
            <option value="left">{t('sideLeft')}</option>
          </select>
        </label>
        <p class="nlf-muted">{t('panelSideHint')}</p>
        <label class="nlf-setting-row">
          <span>{t('pageFilterBarLabel')}</span>
          <input
            type="checkbox"
            checked={appearance.pageFilterBar}
            aria-label={t('pageFilterBarLabel')}
            onChange={(e) => update({ pageFilterBar: e.currentTarget.checked })}
          />
        </label>
        <p class="nlf-muted">{t('pageFilterBarHint')}</p>
        <div class="nlf-modal-actions">
          <button
            type="button"
            onClick={() => void storage.setAppearance({ ...DEFAULT_APPEARANCE })}
          >
            {t('resetAppearance')}
          </button>
          <button type="button" class="nlf-primary" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </>
  );
}
