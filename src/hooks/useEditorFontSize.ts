import { useCallback, useEffect, useState } from 'react';
import { EDITOR_FONT_SIZE_PX, type EditorFontSize } from '../types/settings';
import { getUiSetting, setUiSetting } from '../utils/uiSetting';

const EDITOR_FONT_SIZE_KEY = 'glimmer-editor-font-size';

const getStoredFontSize = (): EditorFontSize => {
  const stored = getUiSetting(EDITOR_FONT_SIZE_KEY);
  if (stored === 'small' || stored === 'standard' || stored === 'large') return stored;
  return 'standard';
};

const applyFontSize = (fontSize: EditorFontSize) => {
  document.documentElement.style.setProperty('--editor-font-size', `${EDITOR_FONT_SIZE_PX[fontSize]}px`);
};

export const useEditorFontSize = () => {
  const [fontSize, setFontSizeState] = useState<EditorFontSize>(getStoredFontSize);

  useEffect(() => {
    applyFontSize(fontSize);
  }, [fontSize]);

  const setFontSize = useCallback((nextSize: EditorFontSize) => {
    setUiSetting(EDITOR_FONT_SIZE_KEY, nextSize);
    setFontSizeState(nextSize);
  }, []);

  return { fontSize, setFontSize };
};
