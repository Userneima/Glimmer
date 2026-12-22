import { Extension, type Editor } from '@tiptap/core';
import type { EditorState } from 'prosemirror-state';
import type { InkPair } from '../../utils/inkColor';
import {
  findTextColor,
  getDefaultTextColor,
  isColorAutoBoldEnabled,
  type TextColor,
} from '../../utils/textColorSettings';

// Remembers on the colour span that its bold came from colouring, not from the writer.
// Two things depend on it: recolouring text whose bold was removed must not bring
// the bold back, and clearing the colour takes away only the bold it brought.
export const TextColorBehavior = Extension.create({
  name: 'textColorBehavior',

  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          autoBold: {
            default: null,
            parseHTML: (element) => (element.hasAttribute('data-auto-bold') ? true : null),
            renderHTML: (attributes) => (attributes.autoBold ? { 'data-auto-bold': '' } : {}),
          },
        },
      },
    ];
  },
});

/** Colours the selection; colour and bold land in one step, so one undo reverts both. */
export const applyTextColor = (
  editor: Editor,
  ink: InkPair,
  autoBold: boolean,
) => editor.chain().focus().command(({ tr, state }) => {
  const { textStyle, bold } = state.schema.marks;
  const { from, to } = tr.selection;
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return;
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + node.nodeSize);
    const existing = textStyle.isInSet(node.marks)?.attrs;
    const addBold = autoBold && !existing?.autoBold && !bold.isInSet(node.marks);
    if (addBold) tr.addMark(start, end, bold.create());
    tr.addMark(start, end, textStyle.create({
      ...existing,
      color: ink.light,
      darkInk: ink.dark,
      autoBold: addBold || existing?.autoBold || null,
    }));
  });
  return true;
}).run();

export const clearTextColor = (editor: Editor) => editor.chain().focus().command(({ tr, state }) => {
  const { textStyle, bold } = state.schema.marks;
  const { from, to } = tr.selection;
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !textStyle.isInSet(node.marks)?.attrs.autoBold) return;
    tr.removeMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), bold);
  });
  // Drops the whole textStyle mark: unsetting its attributes one by one leaves
  // an empty span behind.
  tr.removeMark(from, to, textStyle);
  return true;
}).run();

/**
 * The colour of the selection, or of what is typed next when there is only a caret.
 * A half-coloured selection has no colour of its own: choosing one fills in the rest.
 */
export const readTextColor = ({ doc, schema, selection, storedMarks }: EditorState) => {
  const { textStyle } = schema.marks;
  const { from, to, empty, $from } = selection;
  if (empty) {
    const attrs = textStyle.isInSet(storedMarks ?? $from.marks())?.attrs;
    return {
      isColorable: $from.parent.type.allowsMarkType(textStyle),
      hasColor: Boolean(attrs?.color),
      color: findTextColor(attrs),
    };
  }

  let hasColor = false;
  const found = new Set<TextColor | undefined>();
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    // Inline code and code blocks cannot carry a colour, so they have no say.
    if (!node.isText || !parent?.type.allowsMarkType(textStyle)) return;
    if (node.marks.some((mark) => mark.type !== textStyle && mark.type.excludes(textStyle))) return;
    const attrs = textStyle.isInSet(node.marks)?.attrs;
    if (attrs?.color) hasColor = true;
    found.add(findTextColor(attrs));
  });
  return {
    isColorable: found.size > 0,
    hasColor,
    color: found.size === 1 ? [...found][0] : undefined,
  };
};

/**
 * Default colour on, or back to plain text when the whole selection already has
 * it. With only a caret it applies to what is typed next, the way bold does.
 */
export const toggleDefaultColor = (editor: Editor): boolean => {
  const ink = getDefaultTextColor();
  const autoBold = isColorAutoBoldEnabled();
  const { state } = editor;
  const { isColorable, color } = readTextColor(state);
  if (!isColorable) return false;

  const isOn = color?.id === ink.id;
  if (!state.selection.empty) {
    return isOn ? clearTextColor(editor) : applyTextColor(editor, ink, autoBold);
  }

  const { textStyle, bold } = state.schema.marks;
  let marks = state.storedMarks ?? state.selection.$from.marks();
  const existing = textStyle.isInSet(marks)?.attrs;
  if (isOn) {
    marks = textStyle.removeFromSet(marks);
    if (existing?.autoBold) marks = bold.removeFromSet(marks);
  } else {
    const addBold = autoBold && !existing?.autoBold && !bold.isInSet(marks);
    if (addBold) marks = bold.create().addToSet(marks);
    marks = textStyle.create({
      ...existing,
      color: ink.light,
      darkInk: ink.dark,
      autoBold: addBold || existing?.autoBold || null,
    }).addToSet(marks);
  }
  editor.view.dispatch(state.tr.setStoredMarks(marks));
  return true;
};
