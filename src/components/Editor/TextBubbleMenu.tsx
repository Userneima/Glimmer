import React, { useCallback, useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Editor } from '@tiptap/react';
import { Bold, Italic, Underline as UnderlineIcon, Strikethrough, Code, Link as LinkIcon, RotateCcw, Ban, Pin } from 'lucide-react';
import { NodeSelection } from 'prosemirror-state';
import { t } from '../../i18n';
import { useShortcuts } from '../../hooks/useShortcuts';
import {
  TEXT_COLORS,
  getDefaultTextColor,
  isColorAutoBoldEnabled,
  setDefaultTextColor,
  type TextColor,
} from '../../utils/textColorSettings';
import { shortcutLabel, withShortcut } from '../../utils/shortcuts';
import { applyTextColor, clearTextColor, readTextColor } from './textColor';

interface TextBubbleMenuProps {
  editor: Editor;
}

type MenuPosition = {
  top: number;
  left: number;
  /** Which edge of the menu `top` refers to. */
  side: 'above' | 'below';
  /** False once what it acts on has scrolled out of the writing area. */
  isInView: boolean;
};

const GAP = 8;

type Bounds = { top: number; bottom: number; left: number; right: number };

// The part of the window the writing area shows: beside the sidebar, under the toolbar.
const visibleBounds = (editorDom: HTMLElement): Bounds => {
  const scroller = editorDom.closest('[data-editor-scroll]');
  const area = scroller?.getBoundingClientRect();
  const toolbar = scroller?.querySelector('.editor-toolbar')?.getBoundingClientRect();
  return {
    top: Math.max(0, area?.top ?? 0, toolbar?.bottom ?? 0),
    bottom: Math.min(window.innerHeight, area?.bottom ?? window.innerHeight),
    left: Math.max(0, area?.left ?? 0),
    right: Math.min(window.innerWidth, area?.right ?? window.innerWidth),
  };
};

// Never on top of what it acts on: above it, below when there is no room, and
// only for a selection taller than the writing area pinned to its top edge.
const placeMenu = (target: DOMRect, bounds: Bounds, menu: { width: number; height: number }): MenuPosition => {
  const half = menu.width / 2 + GAP;
  const left = Math.max(bounds.left + half, Math.min(bounds.right - half, target.left + target.width / 2));
  const isInView = target.bottom > bounds.top && target.top < bounds.bottom;
  if (target.top - GAP - menu.height >= bounds.top) {
    return { top: target.top - GAP, left, side: 'above', isInView };
  }
  if (target.bottom + GAP + menu.height <= bounds.bottom) {
    return { top: target.bottom + GAP, left, side: 'below', isInView };
  }
  return { top: bounds.top + GAP, left, side: 'below', isInView };
};

type ImageAttrs = {
  src: string;
  style?: string;
};

const parseImageWidthPercent = (style: unknown): number => {
  if (typeof style !== 'string') return 100;
  const match = style.match(/width:\s*(\d+(?:\.\d+)?)%/i);
  if (!match) return 100;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(10, Math.round(value)));
};

type BubbleButtonProps = {
  onMouseDown: (event: React.MouseEvent<HTMLButtonElement>) => void;
  isActive?: boolean;
  title: string;
  children: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onMouseDown' | 'title' | 'children' | 'className'>;

const BubbleButton: React.FC<BubbleButtonProps> = ({ onMouseDown, isActive, title, children, ...rest }) => (
  <button
    type="button"
    onMouseDown={onMouseDown}
    title={title}
    {...rest}
    className={`p-2 rounded-apple-sm transition-all duration-200 active:scale-95 ${
      isActive ? '' : 'text-primary-600 hover:bg-primary-100'
    }`}
    style={isActive ? {
      color: 'var(--aurora-accent)',
      backgroundColor: 'color-mix(in srgb, var(--aurora-accent) 18%, transparent)',
    } : undefined}
    aria-pressed={isActive}
  >
    {children}
  </button>
);

// The theme lives on the root element; the bubble menu only needs to know
// which half of the pair is on screen right now.
const isDarkTheme = () =>
  typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';

export const TextBubbleMenu: React.FC<TextBubbleMenuProps> = ({ editor }) => {
  useShortcuts();
  const [isVisible, setIsVisible] = useState(false);
  const [isImageMode, setIsImageMode] = useState(false);
  const [imageWidthPercent, setImageWidthPercent] = useState(100);
  const [position, setPosition] = useState<MenuPosition>({ top: 0, left: 0, side: 'above', isInView: true });
  const [defaultColor, setDefaultColor] = useState(getDefaultTextColor);

  const menuRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const targetRectRef = useRef<DOMRect | null>(null);
  // From press to release on the menu itself: it must not move or close under the
  // pointer. Safari takes the focus out of the text without giving it to the slider.
  const isPressingMenuRef = useRef(false);

  // The menu's size is only known once it is on screen, so it is placed again
  // before paint whenever it appears or switches between text and image.
  const placeAt = useCallback((target: DOMRect) => {
    if (isPressingMenuRef.current) return;
    targetRectRef.current = target;
    const menu = menuRef.current;
    setPosition(placeMenu(target, visibleBounds(editor.view.dom), {
      width: menu?.offsetWidth ?? 0,
      height: menu?.offsetHeight ?? 0,
    }));
  }, [editor]);

  useLayoutEffect(() => {
    if (isVisible && targetRectRef.current) placeAt(targetRectRef.current);
  }, [isVisible, isImageMode, placeAt]);

  const updateMenuState = useCallback(() => {
    try {
      const { selection } = editor.state;
      const isInUse = editor.isFocused || isPressingMenuRef.current;

      // Out of the way until the drag ends: it would run into it.
      if (isDraggingRef.current || !isInUse || editor.isActive('table')) {
        setIsVisible(false);
        return;
      }

      // If an image node is active/selected, show image controls anchored to the image
      if (editor.isActive('image')) {
        try {
          const pos = selection.from;
          // nodeDOM gives the DOM node for a document position
          const domNode = editor.view.nodeDOM(pos);
          let imgEl: HTMLElement | null = null;
          if (domNode instanceof HTMLElement) {
            if (domNode.nodeName === 'IMG') {
              imgEl = domNode;
            } else {
              imgEl = domNode.querySelector('img');
            }
          }

          if (imgEl) {
            const rect = imgEl.getBoundingClientRect();
            setImageWidthPercent(parseImageWidthPercent(imgEl.getAttribute('style')));
            placeAt(rect);
            setIsImageMode(true);
            setIsVisible(true);
            return;
          }
        } catch {
          // fallthrough to text selection behavior
        }
      }

      setIsImageMode(false);

      if (selection.empty) {
        setIsVisible(false);
        return;
      }

      const domSelection = window.getSelection();
      if (!domSelection || domSelection.rangeCount === 0 || domSelection.isCollapsed) {
        setIsVisible(false);
        return;
      }

      const range = domSelection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      if (rect.width === 0 && rect.height === 0) {
        setIsVisible(false);
        return;
      }

      placeAt(rect);
      setIsVisible(true);
    } catch (err) {
      console.warn('Failed to update editor bubble menu', err);
      setIsVisible(false);
    }
  }, [editor, placeAt]);

  useEffect(() => {
    const handleUpdate = () => {
      requestAnimationFrame(updateMenuState);
    };

    // Only follows what is already open: scrolling the diary list must not bring
    // back a menu that closed when the focus left the text.
    const handleViewportChange = () => {
      if (menuRef.current) handleUpdate();
    };

    const handleBlur = () => {
      if (!isPressingMenuRef.current) setIsVisible(false);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.ProseMirror')) return;
      isDraggingRef.current = true;
    };
    const handlePointerEnd = () => {
      if (isPressingMenuRef.current) {
        isPressingMenuRef.current = false;
        if (!editor.isFocused) editor.commands.focus(undefined, { scrollIntoView: false });
      } else if (!isDraggingRef.current) {
        return;
      }
      isDraggingRef.current = false;
      handleUpdate();
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointerup', handlePointerEnd, true);
    window.addEventListener('pointercancel', handlePointerEnd, true);
    // Capture: the writing area scrolls inside its own container.
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    editor.on('selectionUpdate', handleUpdate);
    editor.on('transaction', handleUpdate);
    editor.on('focus', handleUpdate);
    editor.on('blur', handleBlur);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointerup', handlePointerEnd, true);
      window.removeEventListener('pointercancel', handlePointerEnd, true);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      editor.off('selectionUpdate', handleUpdate);
      editor.off('transaction', handleUpdate);
      editor.off('focus', handleUpdate);
      editor.off('blur', handleBlur);
    };
  }, [editor, updateMenuState]);

  const handleAction = useCallback(
    (action: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      action();
    },
    []
  );

  const addLink = useCallback(() => {
    const url = window.prompt(t('Enter URL:'));
    if (url) {
      editor.chain().focus().setLink({ href: url }).run();
    }
  }, [editor]);

  const setImageWidth = useCallback((widthValue: string | null) => {
    // widthValue like '50%' or null to reset
    if (!editor) return;
    // try updateAttributes; fallback to setImage on the currently selected node
    try {
      editor.chain().focus().updateAttributes('image', widthValue ? { style: `width: ${widthValue};` } : { style: null, width: null }).run();
    } catch {
      // best-effort: replace node with same src and new attrs
      const { selection } = editor.state;
      const node = selection instanceof NodeSelection ? selection.node : null;
      if (node && node.type && node.type.name === 'image') {
        const attrs: ImageAttrs = { src: String(node.attrs.src ?? '') };
        if (widthValue) attrs.style = `width: ${widthValue};`;
        editor.chain().focus().setImage(attrs).run();
      }
    }
  }, [editor]);

  const handleImageWidthChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const nextWidth = Number(event.target.value);
    if (!Number.isFinite(nextWidth)) return;
    setImageWidthPercent(nextWidth);
    setImageWidth(`${nextWidth}%`);
  }, [setImageWidth]);

  const { color: activeColor, hasColor } = readTextColor(editor.state);

  const pickColor = (color: TextColor) => {
    // Pressing the colour the text already has takes it off, like Bold does.
    if (activeColor?.id === color.id) clearTextColor(editor);
    else applyTextColor(editor, color, isColorAutoBoldEnabled());
  };

  const canSetDefault = Boolean(activeColor) && activeColor?.id !== defaultColor.id;
  const defaultKeys = shortcutLabel('defaultColor');

  return (
    <>
      {isVisible && (
        <div
          ref={menuRef}
          data-text-menu=""
          className="glimmer-panel fixed z-50 w-max backdrop-blur-apple border rounded-apple-lg shadow-apple-lg p-1.5"
          style={{
            top: `${position.top}px`,
            left: `${position.left}px`,
            transform: `translate(-50%, ${position.side === 'above' ? '-100%' : '0'})`,
            visibility: position.isInView ? undefined : 'hidden',
          }}
          onPointerDownCapture={() => {
            isPressingMenuRef.current = true;
          }}
        >
          {isImageMode ? (
            // Image sizing controls
            <div className="flex items-center gap-2 px-2 py-1">
              <span className="w-9 text-right text-xs font-medium tabular-nums" style={{ color: 'var(--aurora-secondary)' }}>
                {imageWidthPercent}%
              </span>
              <input
                aria-label={t('Image Width')}
                title={t('Image Width')}
                type="range"
                min="10"
                max="100"
                step="1"
                value={imageWidthPercent}
                onChange={handleImageWidthChange}
                className="h-2 w-36 cursor-pointer accent-sky-500"
              />
              <BubbleButton
                onMouseDown={handleAction(() => {
                  setImageWidthPercent(100);
                  setImageWidth(null);
                })}
                title={t('Reset Image Size')}
              >
                <RotateCcw size={15} strokeWidth={1.8} />
              </BubbleButton>
            </div>
          ) : (
            // Text formatting controls
            <>
              <div className="flex items-center justify-between">
                <BubbleButton
                  onMouseDown={handleAction(() => editor.chain().focus().toggleBold().run())}
                  isActive={editor.isActive('bold')}
                  title={withShortcut(t('Bold'), 'bold')}
                >
                  <Bold size={16} strokeWidth={1.75} />
                </BubbleButton>
                <BubbleButton
                  onMouseDown={handleAction(() => editor.chain().focus().toggleItalic().run())}
                  isActive={editor.isActive('italic')}
                  title={withShortcut(t('Italic'), 'italic')}
                >
                  <Italic size={16} strokeWidth={1.75} />
                </BubbleButton>
                <BubbleButton
                  onMouseDown={handleAction(() => editor.chain().focus().toggleUnderline().run())}
                  isActive={editor.isActive('underline')}
                  title={withShortcut(t('Underline'), 'underline')}
                >
                  <UnderlineIcon size={16} strokeWidth={1.75} />
                </BubbleButton>
                <BubbleButton
                  onMouseDown={handleAction(() => editor.chain().focus().toggleStrike().run())}
                  isActive={editor.isActive('strike')}
                  title={withShortcut(t('Strikethrough'), 'strike')}
                >
                  <Strikethrough size={16} strokeWidth={1.75} />
                </BubbleButton>
                <BubbleButton
                  onMouseDown={handleAction(() => editor.chain().focus().toggleCode().run())}
                  isActive={editor.isActive('code')}
                  title={withShortcut(t('Code'), 'code')}
                >
                  <Code size={16} strokeWidth={1.75} />
                </BubbleButton>
                <BubbleButton
                  onMouseDown={handleAction(addLink)}
                  isActive={editor.isActive('link')}
                  title={t('Add Link')}
                >
                  <LinkIcon size={16} strokeWidth={1.75} />
                </BubbleButton>
              </div>
              <div
                className="mt-1 flex items-center border-t pt-1"
                style={{ borderColor: 'var(--glimmer-border)' }}
              >
                {TEXT_COLORS.map((color) => {
                  const isActive = activeColor?.id === color.id;
                  const isDefault = defaultColor.id === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      title={isDefault && defaultKeys ? `${color.name}（默认，${defaultKeys}）` : color.name}
                      aria-label={color.name}
                      aria-pressed={isActive}
                      onMouseDown={handleAction(() => pickColor(color))}
                      className="group relative flex h-8 w-7 items-center justify-center"
                    >
                      <span
                        className="h-4 w-4 rounded-full transition-transform duration-150 group-hover:scale-125"
                        style={{
                          backgroundColor: isDarkTheme() ? color.dark : color.light,
                          boxShadow: isActive
                            ? '0 0 0 2px var(--glimmer-surface-strong), 0 0 0 4px var(--aurora-accent)'
                            : undefined,
                        }}
                      />
                      {isDefault && (
                        <span
                          data-default-color={color.id}
                          className="absolute bottom-0 h-[3px] w-[3px] rounded-full"
                          style={{ backgroundColor: 'var(--aurora-secondary)' }}
                        />
                      )}
                    </button>
                  );
                })}
                <span className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--glimmer-border)' }} />
                <button
                  type="button"
                  aria-disabled={!hasColor}
                  title={t('Clear Color')}
                  aria-label={t('Clear Color')}
                  onMouseDown={handleAction(() => { if (hasColor) clearTextColor(editor); })}
                  className={`flex h-8 w-7 items-center justify-center rounded-apple-sm text-primary-600 ${
                    hasColor ? 'hover:bg-primary-100' : 'cursor-default opacity-35'
                  }`}
                >
                  <Ban size={15} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  aria-disabled={!canSetDefault}
                  title={canSetDefault
                    ? `把${activeColor?.name}设为默认颜色${defaultKeys ? `（${defaultKeys}）` : ''}`
                    : `默认颜色是${defaultColor.name}，先点别的颜色再点这里就能换`}
                  aria-label="设为默认颜色"
                  onMouseDown={handleAction(() => {
                    if (!canSetDefault || !activeColor) return;
                    setDefaultTextColor(activeColor);
                    setDefaultColor(activeColor);
                  })}
                  className={`flex h-8 w-7 items-center justify-center rounded-apple-sm text-primary-600 ${
                    canSetDefault ? 'hover:bg-primary-100' : 'cursor-default opacity-35'
                  }`}
                >
                  <Pin size={15} strokeWidth={1.75} />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
