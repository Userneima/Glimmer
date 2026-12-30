export type LongTermFocusItem = {
  name: string;
  next: string | null;
  // 「有截止的事」那一节里的事才有：截止那天的本地零点。在推的事为 null。
  due: number | null;
};

// 「长期任务」文档里标题含这几个字的那一节，就是顶部横栏要显示的清单。
// 「在推」是 2026-12-30 起的写法，「长期在做」是更早的写法，两种都认。
export const LONG_TERM_FOCUS_HEADING = '长期在做';
const FOCUS_HEADINGS = ['在推', LONG_TERM_FOCUS_HEADING];
// 答应了别人、有日子的事放在标题含「截止」的那一节，截止前 DUE_SOON_DAYS 天内（含已过期）才上横栏。
const DUE_HEADING = '截止';
const PARKED_HEADING = '搁置';
export const DUE_SOON_DAYS = 7;
const DUE_PREFIX = /^截止\s*[:：]?\s*/;
const DAY_MS = 24 * 60 * 60 * 1000;

type ParsedItem = { name: string; next: string | null; dueText: string | null };

const NEXT_PREFIX = /^下一步\s*[:：]?\s*/;

// 横栏里名字只留括号前那截。括号里常写主线、班级、课表这类细节，
// 全名会把一整行挤满还显示不全。没有括号，或括号前是空的，就用原名。
export const shortName = (name: string): string => {
  const cut = name.search(/[（(]/);
  if (cut < 0) return name;
  return name.slice(0, cut).trim() || name;
};

const ownText = (li: Element) => {
  // 只取这一项自己的文字，不带下面嵌套的子项。
  const parts: string[] = [];
  li.childNodes.forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE && ['UL', 'OL'].includes((node as Element).tagName)) return;
    parts.push(node.textContent ?? '');
  });
  return parts.join(' ').replace(/\s+/g, ' ').trim();
};

const parseItem = (li: Element): ParsedItem | null => {
  // 勾掉的事不再显示。
  if (li.getAttribute('data-checked') === 'true') return null;
  let name = ownText(li);
  let next: string | null = null;
  let dueText: string | null = null;

  li.querySelectorAll(':scope > ul > li, :scope > ol > li').forEach((child) => {
    const text = ownText(child);
    if (next === null && NEXT_PREFIX.test(text)) next = text.replace(NEXT_PREFIX, '').trim() || null;
    if (dueText === null && DUE_PREFIX.test(text)) dueText = text.replace(DUE_PREFIX, '').trim();
  });

  // 也认写在同一行里的「名字；下一步：…」。前面要有标点或空格隔开，「没有下一步的事」这种句子不拆。
  if (next === null) {
    const inline = name.match(/^(.+?)[，,；;。\s]+下一步\s*[:：]?\s*(.+)$/);
    if (inline) {
      name = inline[1].trim();
      // 「名字；下一步：」冒号后面没写东西时，别把冒号本身当成下一步。
      next = inline[2].replace(/^[:：]+/, '').trim() || null;
    }
  }

  if (!name) return null;
  return { name, next, dueText };
};

const listItems = (list: Element) =>
  Array.from(list.querySelectorAll(':scope > li'))
    .map(parseItem)
    .filter((item): item is ParsedItem => item !== null);

const startOfDay = (ms: number) => {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

// 没写年份的日子最多当成 OVERDUE_GUESS_DAYS 天前已过期，再早就算明年的：12 月写「7-05」是明年 7 月，
// 1 月初写「12-28」是刚过去的那天。
const OVERDUE_GUESS_DAYS = 60;

// 「截止：2027-01-05」「截止：1-05 交初稿」「截止：1月5日」「截止：1/5」都认，取写在最前面的日子。
// 数字前后紧挨着别的数字或字母的不算（「112-200」「v1.2」）。读不出日子返回 null。
export const parseDueDate = (text: string, now: number): number | null => {
  const full = text.match(/(?<![\w.])(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?!\d)/);
  const short = text.match(/(?<![\w.])(\d{1,2})\s*(?:[-/]|月)\s*(\d{1,2})(?![\d.])/);
  const useFull = full !== null && (short === null || (full.index ?? 0) <= (short.index ?? 0));
  const [year, month, day] = useFull
    ? [Number(full![1]), Number(full![2]), Number(full![3])]
    : short ? [null, Number(short[1]), Number(short[2])] : [null, 0, 0];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const at = (y: number) => {
    const date = new Date(y, month - 1, day);
    return date.getMonth() === month - 1 ? date.getTime() : null;
  };
  if (year !== null) return at(year);
  const thisYear = new Date(now).getFullYear();
  return [thisYear - 1, thisYear, thisYear + 1]
    .map(at)
    .find((value) => value !== null && daysUntil(value, now) >= -OVERDUE_GUESS_DAYS) ?? null;
};

// 截止那天和今天差几天：0 是今天，负数是已经过了。
export const daysUntil = (due: number, now: number) => Math.round((due - startOfDay(now)) / DAY_MS);

const isHeading = (el: Element) => /^H[1-6]$/.test(el.tagName);

// 从某个标题开始，到下一个同级或更高的标题为止，这一节里所有顶层列表项。
const sectionItems = (blocks: Element[], start: number): ParsedItem[] => {
  const level = Number(blocks[start].tagName[1]);
  const items: ParsedItem[] = [];
  for (const el of blocks.slice(start + 1)) {
    if (isHeading(el) && Number(el.tagName[1]) <= level) break;
    if (el.tagName === 'UL' || el.tagName === 'OL') items.push(...listItems(el));
  }
  return items;
};

export const parseLongTermFocus = (html: string, now: number = Date.now()): LongTermFocusItem[] => {
  if (!html || !(FOCUS_HEADINGS.some((heading) => html.includes(heading)) || html.includes('下一步') || html.includes(DUE_HEADING))) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = Array.from(doc.body.children);
  const headingIndex = (word: string) => blocks.findIndex((el) => isHeading(el) && (el.textContent ?? '').includes(word));
  const start = FOCUS_HEADINGS.map(headingIndex).find((index) => index >= 0) ?? -1;
  const dueStart = headingIndex(DUE_HEADING);

  // 一个分组标题都没有时（复制粘贴丢了标题行，或更早的写法），每个写了「下一步」的顶层列表项都算一件。
  // 只要有「截止」或「搁置」这类分组标题，就只按分组读，搁置的事不上横栏。
  if (start < 0 && dueStart < 0 && headingIndex(PARKED_HEADING) < 0) {
    return blocks
      .filter((el) => el.tagName === 'UL' || el.tagName === 'OL')
      .flatMap(listItems)
      .filter((item) => item.next !== null)
      .map(({ name, next }) => ({ name, next, due: null }));
  }

  const focus = start < 0 ? [] : sectionItems(blocks, start).map(({ name, next }) => ({ name, next, due: null }));
  // 在推的排前面，按他排的顺序；快到期的跟在后面，按截止日子先后。
  const dueSoon = dueStart < 0 ? [] : sectionItems(blocks, dueStart)
    .map(({ name, next, dueText }) => ({ name, next, due: dueText === null ? null : parseDueDate(dueText, now) }))
    .filter((item): item is LongTermFocusItem & { due: number } => item.due !== null && daysUntil(item.due, now) <= DUE_SOON_DAYS)
    .sort((a, b) => a.due - b.due);
  return [...focus, ...dueSoon];
};
