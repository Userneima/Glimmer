import { useLayoutEffect, useRef, type RefObject } from 'react';
import { createDocument, type Editor } from '@tiptap/core';
import { EditorState, TextSelection } from 'prosemirror-state';
import { DOCUMENT_SWAP } from './editorEvents';
import { findMatches, setTransientHighlights } from './transientHighlights';

// One editor shows every diary. Switching swaps its whole state, so each diary
// keeps its own undo history, caret and scroll position, and undo can never
// bring one diary's text into another.

type SavedDocument = {
  state: EditorState;
  /** The stored HTML it was opened from, or null once it has been edited. */
  source: string | null;
};

const MAX_SAVED = 30;

/** Ask for the caret: in a new diary's first empty line, or at the start of the text. */
export type FocusRequest = { diaryId: string; at: 'firstEmptyLine' | 'start' };
/** Ask to bring a search match into view. */
export type SearchJump = { diaryId: string; to: 'best' | 'next' | 'previous' };

// A request is an object made once per action; it is acted on once, even when
// the editor is rebuilt or the effect runs again.
const handledRequests = new WeakSet<object>();
const takeRequest = (request: { diaryId: string } | null, diaryId: string) => {
  if (!request || request.diaryId !== diaryId || handledRequests.has(request)) return false;
  handledRequests.add(request);
  return true;
};

// Plugins complete a document on its first transaction (an empty line after a
// closing list). Done here, so that a mere click is not saved as an edit.
const loadState = (editor: Editor, content: string) => {
  const { plugins } = editor.state;
  const doc = createDocument(content, editor.schema, editor.options.parseOptions);
  const parsed = EditorState.create({ doc, plugins });
  return EditorState.create({ doc: parsed.applyTransaction(parsed.tr).state.doc, plugins });
};

const getScroller = (editor: Editor) => editor.view.dom.closest('[data-editor-scroll]');

const scrollToPosition = (editor: Editor, position: number) => {
  const scroller = getScroller(editor);
  if (!scroller) return;
  const area = scroller.getBoundingClientRect();
  const top = area.top + (scroller.querySelector<HTMLElement>('.editor-toolbar')?.offsetHeight ?? 0);
  const { top: matchTop, bottom: matchBottom } = editor.view.coordsAtPos(position);
  // Already in plain sight: stepping through matches must not make the page jump.
  if (matchTop > top + 24 && matchBottom < area.bottom - 48) return;
  scroller.scrollTop += matchTop - top - (area.bottom - top) * 0.3;
};

const placeCaret = (editor: Editor, at: FocusRequest['at']) => {
  const { doc } = editor.state;
  let firstEmpty = -1;
  let firstText = -1;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (node.type.name === 'heading') return false;
    if (firstText < 0) firstText = pos + 1;
    if (firstEmpty < 0 && node.content.size === 0) firstEmpty = pos + 1;
    return false;
  });
  const target = at === 'firstEmptyLine' && firstEmpty >= 0 ? firstEmpty : firstText;
  const position = target >= 0 ? target : doc.content.size;
  editor.view.dispatch(
    editor.state.tr.setSelection(TextSelection.near(doc.resolve(position))).scrollIntoView(),
  );
  editor.view.focus();
};

export const useDiarySwitch = ({
  editor, diaryId, documentKey, content, pendingEdits, sourceRef, searchTerms, searchJump, focusRequest,
}: {
  editor: Editor | null;
  diaryId: string;
  /** Changes with the diary, and when what is on screen must not be undone into what comes next. */
  documentKey: string;
  content: string;
  /** What has been typed but not yet come back through `content`. */
  pendingEdits: RefObject<Set<string>>;
  sourceRef: RefObject<string | null>;
  searchTerms: string[];
  searchJump: SearchJump | null;
  focusRequest: FocusRequest | null;
}) => {
  const shownRef = useRef<{ editor: Editor | null; diaryId: string; documentKey: string }>({ editor: null, diaryId, documentKey });
  const savedRef = useRef(new Map<string, SavedDocument>());
  const scrollRef = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const scroller = getScroller(editor);
    if (!scroller) return;
    const remember = () => scrollRef.current.set(shownRef.current.diaryId, scroller.scrollTop);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => scroller.removeEventListener('scroll', remember);
  }, [editor]);

  // 外部正文变化（切日记、任务迁移重写）在这里替换。
  // 注意不要给整篇替换加 addToHistory: false 来「避免占撤销点」：整篇 replaceWith
  // 之后，撤销栈里已有事件的位置会全部失效，Ctrl+Z 会变成哑操作（实测 undo 返回
  // true 但内容不动）。不能撤销回去的替换由 AppLayout 换一个 documentKey。
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const pending = pendingEdits.current;
    const shown = shownRef.current;

    if (shown.editor !== editor || shown.documentKey !== documentKey) {
      const saved = savedRef.current;
      if (shown.editor === editor) {
        saved.delete(shown.documentKey);
        saved.set(shown.documentKey, { state: editor.state, source: sourceRef.current });
      } else {
        // A state only fits the editor it was made in.
        saved.clear();
      }
      if (saved.size > MAX_SAVED) saved.delete(saved.keys().next().value!);

      const next = saved.get(documentKey);
      pending.clear();
      if (next) editor.view.updateState(next.state.reconfigure({ plugins: editor.state.plugins }));
      // Changed elsewhere since (sync, a moved task): its history no longer fits.
      if (next && (next.source === content || editor.getHTML() === content)) {
        sourceRef.current = next.source;
      } else {
        editor.view.updateState(loadState(editor, content));
        sourceRef.current = content;
      }
      shownRef.current = { editor, diaryId, documentKey };
      if (shown.diaryId !== diaryId) {
        const scroller = getScroller(editor);
        if (scroller) scroller.scrollTop = scrollRef.current.get(diaryId) ?? 0;
      }
      // The toolbar and the menus follow transactions; a swapped state is not one.
      editor.emit('transaction', {
        editor,
        transaction: editor.state.tr.setMeta(DOCUMENT_SWAP, true),
        appendedTransactions: [],
      });
      return;
    }

    if (content === sourceRef.current) return;
    // 连续输入时父组件可能还在回传上一笔。等最新正文回传后再清掉整批，
    // 否则整篇替换会吞掉后面的字，并把光标移到文末。
    const current = editor.getHTML();
    if (pending.has(content) && content !== current) return;
    pending.clear();
    if (content !== current) {
      editor.commands.setContent(content, { emitUpdate: false });
      sourceRef.current = content;
    }
  }, [content, diaryId, documentKey, editor, pendingEdits, sourceRef]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (!takeRequest(searchJump, diaryId)) {
      setTransientHighlights(editor, { terms: searchTerms, current: -1 });
      return;
    }
    const { matches, best } = findMatches(editor.state.doc, searchTerms);
    const { current: previous } = editor.storage.transientHighlights;
    const count = matches.length;
    let current = best;
    if (count > 0 && previous >= 0 && searchJump?.to !== 'best') {
      current = (Math.min(previous, count - 1) + (searchJump?.to === 'next' ? 1 : count - 1)) % count;
    }
    setTransientHighlights(editor, { terms: searchTerms, current });
    if (current >= 0) {
      scrollToPosition(editor, matches[current].from);
    } else {
      // Only the title matches.
      getScroller(editor)?.scrollTo({ top: 0 });
    }
  }, [diaryId, documentKey, editor, searchJump, searchTerms]);

  useLayoutEffect(() => {
    if (editor && !editor.isDestroyed && focusRequest && takeRequest(focusRequest, diaryId)) placeCaret(editor, focusRequest.at);
  }, [diaryId, documentKey, editor, focusRequest]);

  return shownRef;
};
