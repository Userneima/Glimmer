import { Extension, type Editor } from '@tiptap/core';
import { Plugin } from 'prosemirror-state';
import {
  comboFromEvent,
  isAppShortcut,
  isFixedShortcut,
  isRetiredDefault,
  shortcutForCombo,
  type ShortcutId,
} from '../../utils/shortcuts';
import { editLink } from './editorEvents';
import { toggleDefaultColor } from './textColor';

const heading = (level: 1 | 2 | 3 | 4 | 5 | 6) => (editor: Editor) => editor.commands.toggleHeading({ level });

// Fixed shortcuts are absent: their own extensions keep handling them. So are the
// app-wide ones, see hooks/useAppShortcuts.ts.
const COMMANDS: Partial<Record<ShortcutId, (editor: Editor) => boolean>> = {
  bold: (editor) => editor.commands.toggleBold(),
  italic: (editor) => editor.commands.toggleItalic(),
  underline: (editor) => editor.commands.toggleUnderline(),
  strike: (editor) => editor.commands.toggleStrike(),
  code: (editor) => editor.commands.toggleCode(),
  highlight: (editor) => editor.commands.toggleHighlight(),
  defaultColor: toggleDefaultColor,
  heading1: heading(1),
  heading2: heading(2),
  heading3: heading(3),
  heading4: heading(4),
  heading5: heading(5),
  heading6: heading(6),
  paragraph: (editor) => editor.commands.setParagraph(),
  orderedList: (editor) => editor.commands.toggleOrderedList(),
  bulletList: (editor) => editor.commands.toggleBulletList(),
  taskList: (editor) => editor.commands.toggleTaskList(),
  quote: (editor) => editor.commands.toggleBlockquote(),
  link: editLink,
};

export const EditorShortcuts = Extension.create({
  name: 'editorShortcuts',
  // Ahead of the bindings the Tiptap extensions bring along.
  priority: 1000,

  addProseMirrorPlugins() {
    const { editor } = this;
    return [new Plugin({
      props: {
        handleKeyDown: (_view, event) => {
          const combo = comboFromEvent(event);
          if (!combo) return false;
          const id = shortcutForCombo(combo);
          if (id && isAppShortcut(id)) return false;
          if (id && !isFixedShortcut(id)) {
            // Handled even when the command does not apply here, or the browser
            // would run its own formatting for keys like Cmd+B.
            COMMANDS[id]?.(editor);
            return true;
          }
          return isRetiredDefault(combo);
        },
      },
    })];
  },
});
