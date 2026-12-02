import React from 'react';
import { Check } from 'lucide-react';
import { EDITOR_FONT_SIZE_PX, type AppearanceSettings, type EditorFontSize, type GlimmerThemeMode } from '../../types/settings';
import { SettingsSection } from './SettingsSection';

const THEME_MODE_OPTIONS: { value: GlimmerThemeMode; label: string }[] = [
  { value: 'auto', label: '跟随时间' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

const FONT_SIZE_OPTIONS: { value: EditorFontSize; label: string; px: number }[] = [
  { value: 'small', label: '小', px: EDITOR_FONT_SIZE_PX.small },
  { value: 'standard', label: '标准', px: EDITOR_FONT_SIZE_PX.standard },
  { value: 'large', label: '大', px: EDITOR_FONT_SIZE_PX.large },
];

export const SettingsAppearancePanel: React.FC<{ appearance: AppearanceSettings }> = ({ appearance }) => {
  const { themeMode, editorFontSize, onThemeModeChange, onEditorFontSizeChange } = appearance;

  return (
    <div className="space-y-6">
      <SettingsSection
        title="主题"
        description="「跟随时间」会在 6:00 到 18:00 用浅色，其余时间用深色；手动选一个明暗后固定不变。"
      >
        <div className="glimmer-card grid grid-cols-3 gap-1 rounded-2xl border p-1.5">
          {THEME_MODE_OPTIONS.map((option) => {
            const isActive = themeMode === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onThemeModeChange(option.value)}
                className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 py-3 text-sm font-medium transition-all active:scale-[0.98] md:gap-1.5 md:px-3 ${
                  isActive
                    ? 'glimmer-card-active text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:bg-[var(--glimmer-surface-card-hover)]'
                }`}
              >
                {isActive && <Check size={14} />}
                {option.label}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        title="正文字号"
        description="只影响日记正文，界面其他文字不变。手机上最小保持 16px，避免输入时自动放大。"
      >
        <div className="glimmer-card grid grid-cols-3 gap-1 rounded-2xl border p-1.5">
          {FONT_SIZE_OPTIONS.map((option) => {
            const isActive = editorFontSize === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onEditorFontSizeChange(option.value)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 transition-all active:scale-[0.98] ${
                  isActive
                    ? 'glimmer-card-active text-sky-700 shadow-sm'
                    : 'text-slate-600 hover:bg-[var(--glimmer-surface-card-hover)]'
                }`}
              >
                <span
                  className="editor-font-preview leading-none"
                  style={{ '--preview-font-size': `${option.px}px` } as React.CSSProperties}
                >
                  写日记
                </span>
                <span className="text-xs text-slate-400">{option.label}</span>
              </button>
            );
          })}
        </div>
      </SettingsSection>
    </div>
  );
};
