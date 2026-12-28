import { getDiaryTextBlocks } from './diaryPreview.ts';

// 搜索只比标题和正文里看得见的字。正文存的是 HTML，直接在里面找会漏掉加粗了一半的词，
// 也会把标签名（data、span、p）当成命中。

export type TextSegment = { text: string; hit: boolean };

/** 按空格拆成几个词，每个词都要出现。 */
export const searchTerms = (query: string): string[] => (
  [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))]
);

const escape = (term: string) => term.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

export const termsPattern = (terms: string[]) => (
  new RegExp([...terms].sort((a, b) => b.length - a.length).map(escape).join('|'), 'giu')
);

export const countTerms = (text: string, terms: string[]): number => (
  terms.filter((term) => new RegExp(escape(term), 'iu').test(text)).length
);

type SearchableDiary = { id: string; title: string; content: string };

export const matchesDiary = (diary: SearchableDiary, terms: string[]): boolean => {
  const text = [diary.title, ...getDiaryTextBlocks(diary.content, diary.id)].join('\n');
  return countTerms(text, terms) === terms.length;
};

export const highlightTerms = (text: string, terms: string[]): TextSegment[] => {
  const segments: TextSegment[] = [];
  let end = 0;
  for (const match of text.matchAll(termsPattern(terms))) {
    if (match.index > end) segments.push({ text: text.slice(end, match.index), hit: false });
    segments.push({ text: match[0], hit: true });
    end = match.index + match[0].length;
  }
  if (end < text.length) segments.push({ text: text.slice(end), hit: false });
  return segments;
};

// 列表栏窄（一行十来个字），命中的词前面只留几个字，保证它落在第一行里看得见。
const CONTEXT_BEFORE = 4;
const SNIPPET_LENGTH = 100;

/** 正文里命中的那一句，挑词最集中的一段；只有标题命中时返回 null。 */
export const searchSnippet = (diary: SearchableDiary, terms: string[]): TextSegment[] | null => {
  let best = '';
  let bestCount = 0;
  for (const block of getDiaryTextBlocks(diary.content, diary.id)) {
    const count = countTerms(block, terms);
    if (count > bestCount) {
      best = block;
      bestCount = count;
    }
  }
  if (bestCount === 0) return null;

  const first = best.search(termsPattern(terms));
  // 按完整字符切，免得把表情切成半个。
  const before = [...best.slice(0, first)];
  const after = [...best.slice(first)];
  const start = Math.max(0, before.length - CONTEXT_BEFORE);
  const isCut = after.length > SNIPPET_LENGTH;
  return highlightTerms(
    (start > 0 ? '…' : '') + before.slice(start).join('') + after.slice(0, SNIPPET_LENGTH).join('') + (isCut ? '…' : ''),
    terms,
  );
};
