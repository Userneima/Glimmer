import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Editor, useEditorState } from '@tiptap/react';
import { redoDepth, undoDepth } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from 'prosemirror-model';
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Image as ImageIcon,
  Minus,
  Undo,
  Redo,
  Indent,
  Outdent,
  ListEnd,
  ListRestart,
} from 'lucide-react';

import { t } from '../../i18n';
import { withShortcut, type ShortcutId } from '../../utils/shortcuts';
import { useShortcuts } from '../../hooks/useShortcuts';
import { formatEditedStamp } from '../../utils/date';
import { indentEditorSelection, outdentEditorSelection } from '../../utils/editorIndentation';

interface EditorToolbarProps {
  editor: Editor;
  wordCount: number;
  editedAt: number;
}

type ToolbarButtonProps = {
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  title: string;
};

type OrderedListInfo = {
  node: ProseMirrorNode;
  pos: number;
  start: number;
  itemCount: number;
};

// A task list inside a bullet list is a task list: only the closest one is lit.
const getInnermostList = (editor: Editor): string | null => {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const { name } = $from.node(depth).type;
    if (name === 'bulletList' || name === 'orderedList' || name === 'taskList') return name;
  }
  return null;
};

const getOrderedListAtSelection = (editor: Editor): OrderedListInfo | null => {
  const { $from } = editor.state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name !== 'orderedList') continue;

    return {
      node,
      pos: $from.before(depth),
      start: Number(node.attrs.start || 1),
      itemCount: node.childCount,
    };
  }

  return null;
};

const getPreviousOrderedList = (editor: Editor, currentListPos: number): OrderedListInfo | null => {
  let previous: OrderedListInfo | null = null;

  editor.state.doc.descendants((node, pos) => {
    if (pos >= currentListPos) return false;
    if (node.type.name === 'orderedList') {
      previous = {
        node,
        pos,
        start: Number(node.attrs.start || 1),
        itemCount: node.childCount,
      };
    }
    return true;
  });

  return previous;
};

const setOrderedListStart = (editor: Editor, start: number) => {
  const currentList = getOrderedListAtSelection(editor);
  if (!currentList) return;

  const safeStart = Math.max(1, Math.trunc(start));
  const { state, view } = editor;
  view.dispatch(
    state.tr.setNodeMarkup(currentList.pos, undefined, {
      ...currentList.node.attrs,
      start: safeStart,
    })
  );
  view.focus();
};

// 图标按钮：28×28、无边框，靠底色和颜色表示悬停与当前状态。
// 触摸端要在 touchend 里补一次点击，否则手指抬起时按钮先失焦、命令落不到正文上。
const ToolbarButton: React.FC<ToolbarButtonProps> = ({ onClick, isActive = false, disabled = false, children, title }) => {
  const touchCommandHandledRef = React.useRef(false);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);

  return (
    <button
      type="button"
      onClick={(event) => {
        if (touchCommandHandledRef.current) {
          touchCommandHandledRef.current = false;
          event.preventDefault();
          return;
        }
        onClick();
      }}
      title={title}
      disabled={disabled}
      aria-pressed={isActive}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onTouchStart={(event) => {
        // 不在这里 preventDefault：工具条要能横滑。只记下起点，抬起时判断是点还是滑。
        const touch = event.touches[0];
        touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(event) => {
        if (disabled) return;
        const start = touchStartRef.current;
        const touch = event.changedTouches[0];
        touchStartRef.current = null;
        if (start && touch && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 8) return;
        event.preventDefault();
        touchCommandHandledRef.current = true;
        onClick();
        window.setTimeout(() => {
          touchCommandHandledRef.current = false;
        }, 350);
      }}
      className="editor-toolbar-button"
    >
      {children}
    </button>
  );
};

export const EditorToolbar: React.FC<EditorToolbarProps> = ({ editor, wordCount, editedAt }) => {
  useShortcuts();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [isStuck, setIsStuck] = useState(false);

  // 只有吸在顶上的时候才画分隔线、加底色。滚动容器由 AppLayout 提供，
  // 用 data-editor-scroll 标出来，桌面和手机是同一个判断。
  useEffect(() => {
    const bar = toolbarRef.current;
    const scroller = bar?.closest('[data-editor-scroll]');
    if (!bar || !(scroller instanceof HTMLElement)) return;

    const update = () => {
      const stuck = scroller.scrollTop > 0
        && bar.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 1;
      setIsStuck(stuck);
    };

    update();
    scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      scroller.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const orderedListState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      const currentList = getOrderedListAtSelection(currentEditor);
      if (!currentList) return null;
      const previousList = getPreviousOrderedList(currentEditor, currentList.pos);

      return {
        start: currentList.start,
        continuationStart: previousList ? previousList.start + previousList.itemCount : null,
      };
    },
  });

  // The toolbar does not re-render when only the caret moves, so what is lit has
  // to come from here and not from editor.isActive() while rendering.
  const active = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      headingLevel: [1, 2, 3, 4, 5, 6].find((level) => currentEditor.isActive('heading', { level })) ?? 0,
      list: getInnermostList(currentEditor),
      quote: currentEditor.isActive('blockquote'),
      canUndo: undoDepth(currentEditor.state) > 0,
      canRedo: redoDepth(currentEditor.state) > 0,
    }),
  });

  const maxUsedHeading = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      let maxLevel = 0;
      currentEditor.state.doc.descendants((node) => {
        if (node.type.name === 'heading') {
          const level = Number(node.attrs.level || 0);
          if (level > maxLevel) {
            maxLevel = level;
          }
        }
      });
      return maxLevel;
    },
  });

  const maxVisibleHeadingLevel = Math.min(6, Math.max(3, maxUsedHeading + 1));

  const addImage = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const url = event.target?.result as string;
          editor.chain().focus().setImage({ src: url }).run();
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  }, [editor]);

  const renderHeadingIcon = (level: number) => {
    // 为所有标题级别使用相同的居中容器，确保对齐一致
    return (
      <span className="flex items-center justify-center">
        {level === 1 && <Heading1 size={16} />}
        {level === 2 && <Heading2 size={16} />}
        {level === 3 && <Heading3 size={16} />}
        {level >= 4 && <span className="text-xs">H{level}</span>}
      </span>
    );
  };

  return (
    <div ref={toolbarRef} className={`editor-toolbar sticky top-0 z-20${isStuck ? ' is-stuck' : ''}`}>
      <div className="glimmer-content-column editor-toolbar-inner">
        <div className="editor-toolbar-tools" role="toolbar" aria-label={t('Formatting')}>
          <div className="editor-toolbar-group">
            <ToolbarButton onClick={() => editor.chain().focus().undo().run()} disabled={!active.canUndo} title={withShortcut(t('Undo'), 'undo')}>
              <Undo size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton onClick={() => editor.chain().focus().redo().run()} disabled={!active.canRedo} title={withShortcut(t('Redo'), 'redo')}>
              <Redo size={16} strokeWidth={1.75} />
            </ToolbarButton>
          </div>

          <div className="editor-toolbar-group">
            {Array.from({ length: maxVisibleHeadingLevel }, (_, index) => index + 1).map((level) => (
              <ToolbarButton
                key={level}
                onClick={() => editor.chain().focus().toggleHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 }).run()}
                isActive={active.headingLevel === level}
                title={withShortcut(t(`Heading ${level}`), `heading${level}` as ShortcutId)}
              >
                {renderHeadingIcon(level)}
              </ToolbarButton>
            ))}
          </div>

          <div className="editor-toolbar-group">
            <ToolbarButton
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              isActive={active.list === 'bulletList'}
              title={withShortcut(t('Bullet List'), 'bulletList')}
            >
              <List size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              isActive={active.list === 'orderedList'}
              title={withShortcut(t('Ordered List'), 'orderedList')}
            >
              <ListOrdered size={16} strokeWidth={1.75} />
            </ToolbarButton>
            {orderedListState && (
              <>
                <ToolbarButton
                  onClick={() => {
                    if (!orderedListState.continuationStart) return;
                    setOrderedListStart(editor, orderedListState.continuationStart);
                  }}
                  disabled={!orderedListState.continuationStart}
                  title={`${t('Continue ordered list')}${orderedListState.continuationStart ? ` (${orderedListState.continuationStart})` : ''}`}
                >
                  <ListEnd size={16} strokeWidth={1.75} />
                </ToolbarButton>
                <ToolbarButton
                  onClick={() => setOrderedListStart(editor, 1)}
                  disabled={orderedListState.start === 1}
                  title={t('Restart ordered list')}
                >
                  <ListRestart size={16} strokeWidth={1.75} />
                </ToolbarButton>
              </>
            )}
            <ToolbarButton
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              isActive={active.list === 'taskList'}
              title={withShortcut(t('Task List'), 'taskList')}
            >
              <CheckSquare size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton onClick={() => indentEditorSelection(editor)} title={withShortcut(t('Indent'), 'indent')}>
              <Indent size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton onClick={() => outdentEditorSelection(editor)} title={withShortcut(t('Outdent'), 'outdent')}>
              <Outdent size={16} strokeWidth={1.75} />
            </ToolbarButton>
          </div>

          <div className="editor-toolbar-group">
            <ToolbarButton
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              isActive={active.quote}
              title={withShortcut(t('Quote'), 'quote')}
            >
              <Quote size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton onClick={addImage} title={t('Add Image')}>
              <ImageIcon size={16} strokeWidth={1.75} />
            </ToolbarButton>
            <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title={t('Horizontal Rule')}>
              <Minus size={16} strokeWidth={1.75} />
            </ToolbarButton>
          </div>
        </div>

        <span className="editor-toolbar-meta">
          {wordCount} {t('words')} · {t('Edited at {time}', { time: formatEditedStamp(editedAt) })}
        </span>
      </div>
    </div>
  );
};
