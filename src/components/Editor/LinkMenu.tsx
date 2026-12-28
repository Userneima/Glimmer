import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getMarkRange, posToDOMRect, type Editor, type EditorEvents } from '@tiptap/core';
import { ExternalLink, Pencil, Unlink } from 'lucide-react';
import { normalizeLink, openLink } from '../../utils/links';
import { showToast } from '../../utils/toast';
import { DOCUMENT_SWAP, editLinkEvent } from './editorEvents';
import { menuStyle, placeMenu, visibleBounds, type MenuPosition } from './floatingMenu';
import { setTransientHighlights } from './transientHighlights';

type OpenLink = {
  mode: 'view' | 'edit';
  from: number;
  to: number;
  /** Empty when the text is not a link yet. */
  href: string;
};

const iconButton = 'rounded-apple-sm p-2 text-primary-600 transition-colors hover:bg-primary-100';

/** Clicking a link shows where it goes; the same panel takes the address of a new one. */
export const LinkMenu: React.FC<{ editor: Editor }> = ({ editor }) => {
  const [link, setLink] = useState<OpenLink | null>(null);
  const [draft, setDraft] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ top: 0, left: 0, side: 'above', isInView: true });
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const open = useCallback((next: OpenLink) => {
    setDraft(next.href);
    setIsInvalid(false);
    setLink(next);
  }, []);
  const close = useCallback(() => setLink(null), []);

  const linkAround = useCallback((pos: number) => {
    const type = editor.schema.marks.link;
    const range = getMarkRange(editor.state.doc.resolve(pos), type);
    if (!range) return null;
    const mark = editor.state.doc.nodeAt(range.from)?.marks.find((item) => item.type === type);
    return { ...range, href: String(mark?.attrs.href ?? '') };
  }, [editor]);

  useEffect(() => {
    if (editor.isDestroyed) return;
    const dom = editor.view.dom;

    const handleClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor || !dom.contains(anchor)) return;
      event.preventDefault();
      const found = linkAround(editor.view.posAtDOM(anchor, 0));
      if (!found) return;
      if (event.metaKey || event.ctrlKey) openLink(found.href);
      else if (editor.state.selection.empty) open({ mode: 'view', ...found });
    };

    const handleEdit = () => {
      const { from, to, empty } = editor.state.selection;
      if (editor.isActive('codeBlock') || editor.isActive('code') || editor.isActive('image')) {
        showToast('代码和图片上不能加链接。');
        return;
      }
      const around = linkAround(from);
      // At once: what is typed right after the shortcut belongs in the address field.
      // Inside one link the whole link is edited, otherwise exactly what is selected.
      flushSync(() => {
        if (around && from >= around.from && to <= around.to) open({ mode: 'edit', ...around });
        else open({ mode: 'edit', from, to, href: empty ? '' : String(editor.getAttributes('link').href ?? '') });
      });
    };

    const handleTransaction = ({ transaction }: EditorEvents['transaction']) => {
      setLink((current) => {
        if (!current) return null;
        if (transaction.docChanged || transaction.getMeta(DOCUMENT_SWAP)) return null;
        if (current.mode === 'edit' || !transaction.selectionSet) return current;
        const { from, to, empty } = transaction.selection;
        return empty && from >= current.from && to <= current.to ? current : null;
      });
    };

    dom.addEventListener('click', handleClick);
    dom.addEventListener(editLinkEvent, handleEdit);
    editor.on('transaction', handleTransaction);
    return () => {
      dom.removeEventListener('click', handleClick);
      dom.removeEventListener(editLinkEvent, handleEdit);
      editor.off('transaction', handleTransaction);
    };
  }, [editor, linkAround, open]);

  const place = useCallback(() => {
    const menu = menuRef.current;
    if (!link || !menu) return;
    setPosition(placeMenu(posToDOMRect(editor.view, link.from, link.to), visibleBounds(editor.view.dom), {
      width: menu.offsetWidth,
      height: menu.offsetHeight,
    }));
  }, [editor, link]);
  useLayoutEffect(place, [place, isInvalid]);

  // The text being linked stays marked while the focus is in the address field.
  const isEditing = link?.mode === 'edit';
  const from = link?.from ?? 0;
  const to = link?.to ?? 0;
  useLayoutEffect(() => {
    if (!isEditing) return;
    setTransientHighlights(editor, { range: { from, to } });
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
    return () => {
      if (!editor.isDestroyed) setTransientHighlights(editor, { range: null });
    };
  }, [editor, isEditing, from, to]);

  const isOpen = link !== null;
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      close();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
      editor.view.focus();
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [isOpen, close, place, editor]);

  if (!link) return null;

  const save = () => {
    const href = normalizeLink(draft);
    if (!href) {
      setIsInvalid(true);
      return;
    }
    const chain = editor.chain().setTextSelection({ from: link.from, to: link.to });
    if (link.from === link.to) {
      chain.insertContent({ type: 'text', text: draft.trim(), marks: [{ type: 'link', attrs: { href } }] });
    } else {
      chain.setLink({ href }).setTextSelection(link.to);
    }
    // What is typed next is ordinary text, not more of the link.
    chain.command(({ tr, state }) => {
      tr.setStoredMarks((state.storedMarks ?? tr.selection.$from.marks()).filter((mark) => mark.type.name !== 'link'));
      return true;
    }).run();
    close();
    editor.view.focus();
  };

  const remove = () => {
    editor.chain().setTextSelection({ from: link.from, to: link.to }).unsetLink().setTextSelection(link.to).run();
    close();
    editor.view.focus();
  };

  return (
    <div
      ref={menuRef}
      data-link-menu=""
      className="glimmer-panel fixed z-50 w-max max-w-[calc(100vw-16px)] rounded-apple-lg border p-1.5 shadow-apple-lg backdrop-blur-apple"
      style={menuStyle(position)}
      onMouseDown={(event) => {
        // Pressing a button must not take the caret out of the text.
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
    >
      {link.mode === 'edit' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <div className="flex items-center gap-1.5">
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setIsInvalid(false);
              }}
              placeholder="粘贴或输入网址"
              aria-label="链接地址"
              aria-invalid={isInvalid}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="glimmer-field w-64 min-w-0 rounded-apple-sm px-2.5 py-1.5 text-sm text-primary-900 focus:outline-none"
              // It opens focused: fading the ring in would flash the browser's dark outline.
              style={{ transition: 'none' }}
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="shrink-0 rounded-apple-sm px-2.5 py-1.5 text-sm font-medium text-[var(--aurora-accent)] transition-colors hover:bg-primary-100 disabled:opacity-40"
            >
              确定
            </button>
            {link.href && (
              <button type="button" onClick={remove} title="去掉链接" aria-label="去掉链接" className={iconButton}>
                <Unlink size={15} strokeWidth={1.75} />
              </button>
            )}
          </div>
          {isInvalid && (
            <p role="alert" className="px-1 pt-1.5 text-xs text-semantic-error">这不是网址或邮箱，检查一下再试。</p>
          )}
        </form>
      ) : (
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => openLink(link.href)}
            title={link.href}
            className="flex min-w-0 items-center gap-1.5 rounded-apple-sm px-2 py-1.5 text-sm font-medium text-[var(--aurora-accent)] transition-colors hover:bg-primary-100"
          >
            <ExternalLink size={14} strokeWidth={1.9} className="shrink-0" />
            <span className="shrink-0">打开</span>
            <span className="max-w-56 truncate font-normal text-primary-500">
              {link.href.replace(/^(https?:\/\/|mailto:)/i, '')}
            </span>
          </button>
          <button type="button" onClick={() => open({ ...link, mode: 'edit' })} title="修改链接" aria-label="修改链接" className={iconButton}>
            <Pencil size={15} strokeWidth={1.75} />
          </button>
          <button type="button" onClick={remove} title="去掉链接" aria-label="去掉链接" className={iconButton}>
            <Unlink size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  );
};
