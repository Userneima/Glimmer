// 列表摘要只取正文：跳过小标题（「流水账」「今日计划」），段落和列表项之间用空格隔开。
// 新日记的模板只有两个小标题和两个空勾选框，摘要取不到字，返回空字符串，由界面显示「还没写」。
const BLOCK_TAGS = new Set([
  'p', 'div', 'li', 'ul', 'ol', 'blockquote', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'tr', 'td', 'th', 'section', 'article',
  'br', 'hr', 'img',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  copy: '©',
  reg: '®',
  trade: '™',
};

// 少见的具名实体在浏览器里交给 DOM 解码；测试环境没有 document，就原样保留。
const decodeNamedEntity = (entity: string, match: string): string => {
  const known = NAMED_ENTITIES[entity];
  if (known !== undefined) return known;
  if (typeof document === 'undefined') return match;
  const textarea = document.createElement('textarea');
  textarea.innerHTML = match;
  return textarea.value;
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return decodeNamedEntity(entity, match);
  });

const buildTextBlocks = (html: string, includeHeadings: boolean): string[] => {
  if (!html) return [];

  const parts: string[] = [];
  let current = '';
  let headingLevel = 0;
  let skippedTag: string | null = null;

  const flush = () => {
    const text = current.replace(/\s+/g, ' ').trim();
    if (text) parts.push(text);
    current = '';
  };

  // Tiptap 产出的 HTML 结构简单，按标签顺序走一遍就够，不依赖浏览器 DOM（测试里也能跑）。
  // 注释整段跳过；标签里带引号的属性值可能含 >，按引号成对匹配，免得属性残片漏进正文。
  const tokenRe = /<!--[\s\S]*?-->|<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html))) {
    const token = match[0];

    if (token.startsWith('<!--')) continue;
    if (token === '<') {
      if (headingLevel === 0 && !skippedTag) current += token;
      continue;
    }
    if (token.startsWith('<')) {
      const tagMatch = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(token);
      if (!tagMatch) continue;
      const isClosing = tagMatch[1] === '/';
      const tag = tagMatch[2].toLowerCase();

      if (tag === 'script' || tag === 'style') {
        if (isClosing) skippedTag = null;
        else if (!token.endsWith('/>')) skippedTag = tag;
        continue;
      }

      const isHeading = /^h[1-6]$/.test(tag);
      if (isHeading) {
        flush();
        if (!includeHeadings) headingLevel = isClosing ? Math.max(0, headingLevel - 1) : headingLevel + 1;
        continue;
      }
      if (BLOCK_TAGS.has(tag)) flush();
      continue;
    }

    if (headingLevel > 0 || skippedTag) continue;
    current += decodeEntities(token);
  }

  flush();

  return parts;
};

const buildBodyText = (html: string): string => buildTextBlocks(html, false).join(' ');

// 正文全文（跳过小标题、不带截断），字数和摘要都从这里取，只维护一套解析。
export const getDiaryBodyText = (html: string): string => buildBodyText(html);

// 搜索用：每段一条，小标题也算。每敲一个字都要过一遍所有日记，所以按日记缓存，只存最新一份。
const blocksCache = new Map<string, { html: string; blocks: string[] }>();

export const getDiaryTextBlocks = (html: string, diaryId: string): string[] => {
  const cached = blocksCache.get(diaryId);
  if (cached && cached.html === html) return cached.blocks;
  const blocks = buildTextBlocks(html, true);
  blocksCache.set(diaryId, { html, blocks });
  return blocks;
};

const buildPreviewText = (html: string): string => {
  const text = buildBodyText(html);
  return text.slice(0, 100) + (text.length > 100 ? '...' : '');
};

// 每次渲染都把列表里的每篇日记解析一遍不划算：按日记 id 缓存，内容没变就直接用上次的结果。
// 只按 id 存最新一份，编辑时的中间版本不会堆积（内容里可能有 base64 图片，按内容做键会占很多内存）。
const previewCache = new Map<string, { html: string; preview: string }>();

export const getDiaryPreviewText = (html: string, diaryId?: string): string => {
  if (diaryId === undefined) return buildPreviewText(html);
  const cached = previewCache.get(diaryId);
  if (cached && cached.html === html) return cached.preview;

  const preview = buildPreviewText(html);
  previewCache.set(diaryId, { html, preview });
  return preview;
};
