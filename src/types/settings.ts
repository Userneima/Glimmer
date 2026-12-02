export type GlimmerTheme = 'light' | 'dark';

export type GlimmerThemeMode = 'auto' | 'light' | 'dark';

export type EditorFontSize = 'small' | 'standard' | 'large';

export const EDITOR_FONT_SIZE_PX: Record<EditorFontSize, number> = {
  small: 14,
  standard: 16,
  large: 18,
};

export type AppearanceSettings = {
  themeMode: GlimmerThemeMode;
  editorFontSize: EditorFontSize;
  onThemeModeChange: (mode: GlimmerThemeMode) => void;
  onEditorFontSizeChange: (size: EditorFontSize) => void;
};
