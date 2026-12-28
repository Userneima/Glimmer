// 日记列表右边那一列：这篇「今日计划」里勾了几条、一共几条。
// 只数「今日计划」小标题下面的顶层事项（子项算在上一级里），到下一个同级或更高的小标题为止；
// 空着的和模板里的占位事项不算。没有「今日计划」或里面一条都没有时返回 null，列表那一格留空。
// 用一个很小的标签扫描器而不是 DOMParser：列表一次要算几百篇，而且测试环境里没有 DOM。

export type PlanProgress = { done: number; total: number };

const PLAN_HEADING = '今日计划';
const PLACEHOLDER_TASKS = new Set(['下一步最小动作', '需要确认的关键事项']);

const cleanText = (text: string) => text
  .replace(/&nbsp;|&#160;|\u00A0/g, ' ')
  .replace(/[\u200B-\u200D\uFEFF]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

type OpenItem = { checked: boolean; text: string; collecting: boolean };

export const computePlanProgress = (html: string): PlanProgress | null => {
  if (!html || !html.includes('taskItem')) return null;

  let done = 0;
  let total = 0;
  let inPlan = false;
  let planLevel = 0;
  let heading: { level: number; text: string } | null = null;
  // 当前打开的 ul/ol，记它是不是任务清单；顶层任务清单 = 栈里只有一层且是任务清单。
  const lists: boolean[] = [];
  let item: OpenItem | null = null;
  let itemDepth = 0;

  const finishItem = () => {
    if (!item) return;
    const text = cleanText(item.text);
    if (text && !PLACEHOLDER_TASKS.has(text)) {
      total += 1;
      if (item.checked) done += 1;
    }
    item = null;
  };

  // 注释整段跳过；属性值里可能有 >，按引号成对匹配（同 diaryPreview）。
  const tokens = html.match(/<!--[\s\S]*?-->|<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</g) ?? [];
  for (const token of tokens) {
    if (token[0] !== '<') {
      if (heading) heading.text += token;
      else if (item?.collecting) item.text += token;
      continue;
    }
    const tag = /^<\/?\s*([a-zA-Z0-9]+)/.exec(token)?.[1]?.toLowerCase();
    if (!tag || token.startsWith('<!--')) continue;
    const closing = token[1] === '/';
    const headingLevel = /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0;

    // 粘进事项里的标题不算分节，只认清单外面的。
    if (headingLevel && lists.length === 0) {
      if (!closing) {
        heading = { level: headingLevel, text: '' };
      } else if (heading) {
        const text = cleanText(heading.text).replace(/\s/g, '').replace(/[:：]$/, '');
        if (text === PLAN_HEADING) {
          inPlan = true;
          planLevel = heading.level;
        } else if (inPlan && heading.level <= planLevel) {
          inPlan = false;
        }
        heading = null;
      }
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      if (!closing) {
        lists.push(/data-type\s*=\s*["']taskList["']/.test(token));
        // 子清单开始了：上一级事项的文字到这里为止。
        if (item) item.collecting = false;
      } else {
        lists.pop();
      }
      continue;
    }

    if (tag === 'li') {
      const topLevelTask = lists.length === 1 && lists[0];
      if (!closing && topLevelTask && inPlan && /data-type\s*=\s*["']taskItem["']/.test(token)) {
        finishItem();
        item = { checked: /data-checked\s*=\s*["']true["']/.test(token), text: '', collecting: true };
        itemDepth = lists.length;
      } else if (closing && item && lists.length === itemDepth) {
        finishItem();
      }
    }
  }
  finishItem();

  return total > 0 ? { done, total } : null;
};

// 按日记缓存：正文没变就不重算，列表滚动、搜索时不会把几百篇再扫一遍。
const cache = new Map<string, { content: string; progress: PlanProgress | null }>();

export const getPlanProgress = (content: string, diaryId?: string): PlanProgress | null => {
  if (!diaryId) return computePlanProgress(content);
  const hit = cache.get(diaryId);
  if (hit && hit.content === content) return hit.progress;
  const progress = computePlanProgress(content);
  cache.set(diaryId, { content, progress });
  return progress;
};
