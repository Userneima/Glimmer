import { Extension, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { countTerms, termsPattern } from '../../utils/diarySearch';

// Marks that exist on screen only: search matches, and the text a link is being
// added to while the focus is in the address field. Nothing here is ever a
// transaction, so opening a diary from a search cannot change it.
type Highlights = {
  terms: string[];
  /** Index into the matches, or -1. */
  current: number;
  range: { from: number; to: number } | null;
};

declare module '@tiptap/core' {
  interface Storage {
    transientHighlights: Highlights;
  }
}

type Match = { from: number; to: number };

/** Every match in the text, and the one to show first: where most of the words are together. */
export const findMatches = (doc: ProseMirrorNode, terms: string[]): { matches: Match[]; best: number } => {
  const matches: Match[] = [];
  let best = -1;
  let bestCount = 0;
  const pattern = terms.length > 0 ? termsPattern(terms) : null;
  if (!pattern) return { matches, best };
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // One character per inline leaf keeps text offsets equal to document positions.
    const text = node.textBetween(0, node.content.size, undefined, '\ufffc');
    const found = [...text.matchAll(pattern)];
    if (found.length === 0) return false;
    const count = countTerms(text, terms);
    if (count > bestCount) {
      bestCount = count;
      best = matches.length;
    }
    found.forEach((match) => {
      matches.push({ from: pos + 1 + match.index, to: pos + 1 + match.index + match[0].length });
    });
    return false;
  });
  return { matches, best };
};

export const setTransientHighlights = (editor: Editor, next: Partial<Highlights>) => {
  Object.assign(editor.storage.transientHighlights, next);
  editor.view.updateState(editor.state);
};

export const TransientHighlights = Extension.create({
  name: 'transientHighlights',

  addStorage(): Highlights {
    return { terms: [], current: -1, range: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage as Highlights;
    let cached: { doc: ProseMirrorNode; terms: string[]; matches: Match[] } | null = null;
    return [new Plugin({
      props: {
        decorations: ({ doc }) => {
          const { terms, current, range } = storage;
          if (terms.length === 0 && !range) return null;
          if (cached?.doc !== doc || cached.terms !== terms) {
            cached = { doc, terms, matches: findMatches(doc, terms).matches };
          }
          const decorations = cached.matches.map((match, index) => (
            Decoration.inline(match.from, match.to, { class: index === current ? 'search-hit is-current' : 'search-hit' })
          ));
          if (range && range.to <= doc.content.size) {
            decorations.push(Decoration.inline(range.from, range.to, { class: 'pending-link' }));
          }
          return DecorationSet.create(doc, decorations);
        },
      },
    })];
  },
});
