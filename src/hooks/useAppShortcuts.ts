import { useEffect, useRef } from 'react';
import { isDialogOpen } from '../utils/dialogs';
import { comboFromEvent, isAppShortcut, shortcutForCombo } from '../utils/shortcuts';

/** Shortcuts that work wherever the focus is. Quiet while a dialog is open. */
export const useAppShortcuts = (actions: { search: () => void; newDiary: () => void }) => {
  const actionsRef = useRef(actions);
  useEffect(() => { actionsRef.current = actions; });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const combo = comboFromEvent(event);
      const id = combo && shortcutForCombo(combo);
      if (!id || !isAppShortcut(id) || event.isComposing || isDialogOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) actionsRef.current[id as 'search' | 'newDiary']();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);
};
