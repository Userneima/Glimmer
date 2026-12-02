import { useCallback, useEffect, useState } from 'react';
import type { GlimmerTheme, GlimmerThemeMode } from '../types/settings';
import { getUiSetting, removeUiSetting, setUiSetting } from '../utils/uiSetting';

const NIGHT_START_HOUR = 18;
const DAY_START_HOUR = 6;
const THEME_MODE_KEY = 'glimmer-theme-mode';
const LEGACY_OVERRIDE_KEY = 'glimmer-theme-override';

const getTimeTheme = (date = new Date()): GlimmerTheme => {
  const hour = date.getHours();
  return hour >= NIGHT_START_HOUR || hour < DAY_START_HOUR ? 'dark' : 'light';
};

const getStoredMode = (): GlimmerThemeMode => {
  const stored = getUiSetting(THEME_MODE_KEY);
  if (stored === 'auto' || stored === 'light' || stored === 'dark') return stored;
  // 旧版本只记了手动选的明暗，没有「跟随时间」这个选项，读到时按手动处理。
  const legacy = getUiSetting(LEGACY_OVERRIDE_KEY);
  if (legacy === 'light' || legacy === 'dark') return legacy;
  return 'auto';
};

const resolveTheme = (mode: GlimmerThemeMode): GlimmerTheme =>
  mode === 'auto' ? getTimeTheme() : mode;

const applyTheme = (theme: GlimmerTheme) => {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
};

export const useAutoTimeTheme = () => {
  const [mode, setMode] = useState<GlimmerThemeMode>(getStoredMode);
  const [theme, setTheme] = useState<GlimmerTheme>(() => resolveTheme(getStoredMode()));

  useEffect(() => {
    const syncTheme = () => {
      const nextTheme = resolveTheme(getStoredMode());
      applyTheme(nextTheme);
      setTheme(nextTheme);
    };

    syncTheme();
    const intervalId = window.setInterval(syncTheme, 60 * 1000);

    return () => window.clearInterval(intervalId);
  }, []);

  const setThemeMode = useCallback((nextMode: GlimmerThemeMode) => {
    setUiSetting(THEME_MODE_KEY, nextMode);
    removeUiSetting(LEGACY_OVERRIDE_KEY);

    setMode(nextMode);
    const nextTheme = resolveTheme(nextMode);
    applyTheme(nextTheme);
    setTheme(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    // 侧栏的明暗按钮一直是手动切换，切完就固定在这个明暗，不再跟随时间。
    setThemeMode(theme === 'dark' ? 'light' : 'dark');
  }, [setThemeMode, theme]);

  return { theme, mode, setThemeMode, toggleTheme };
};
