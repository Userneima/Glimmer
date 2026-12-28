import { Extension, type Editor } from '@tiptap/core';
import type { ResolvedPos } from 'prosemirror-model';

// 段首缩进照飞书：只有第一行往里缩两个字，后面几行照常顶格。
// 存成段落上的 data-first-indent，同时写一条行内 text-indent，
// 导出的 HTML、PDF 和其他读正文的地方不用另配样式也能缩进。

const isInList = ($pos: ResolvedPos) => {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === 'listItem' || name === 'taskItem') return true;
  }
  return false;
};

/**
 * 给选区里的段落加上或去掉首行缩进。列表里的段落不算。
 * found：选区里有没有可以缩进的段落；changed：有没有段落真的变了。
 */
export const setFirstLineIndent = (editor: Editor, on: boolean) => {
  const { state } = editor;
  const { from, to } = state.selection;
  const tr = state.tr;
  let found = false;
  let changed = false;

  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name !== 'paragraph') return true;
    if (isInList(state.doc.resolve(pos))) return false;
    found = true;
    if (Boolean(node.attrs.firstLineIndent) !== on) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, firstLineIndent: on });
      changed = true;
    }
    return false;
  });

  if (changed) editor.view.dispatch(tr);
  return { found, changed };
};

export const ParagraphIndent = Extension.create({
  name: 'paragraphIndent',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          firstLineIndent: {
            default: false,
            // 回车分出的下一段跟着缩进，和飞书一样
            keepOnSplit: true,
            parseHTML: (element) => element.hasAttribute('data-first-indent'),
            renderHTML: (attributes) => (attributes.firstLineIndent
              ? { 'data-first-indent': '', style: 'text-indent: 2em' }
              : {}),
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      // 光标在缩进段落的最前面时，退格先去掉缩进，再按一次才和上一段合并
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        const { $from } = selection;
        if (!selection.empty || $from.parentOffset !== 0) return false;
        if ($from.parent.type.name !== 'paragraph' || !$from.parent.attrs.firstLineIndent) return false;
        if (isInList($from)) return false;
        return editor.commands.updateAttributes('paragraph', { firstLineIndent: false });
      },
    };
  },
});
