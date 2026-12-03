import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Target } from 'lucide-react';
import { t } from '../../i18n';
import { parseLongTermFocus, shortName } from '../../utils/longTermFocus';
import { toDateInputValue } from '../../utils/date';
import { shouldExpandFocusStrip } from '../../utils/focusStripVisibility';

// 每篇日记上方的「长期在做」。内容只从「长期任务」文档里读，这里不能编辑：
// 改就点过去在文档里改，免得同一份清单在两处各有一份。
// 手动收起的状态一直有效；除此之外，每天第一次打开时展开一次，之后收成一行。
const MANUAL_COLLAPSED_KEY = 'glimmer-longterm-strip-collapsed';
const SHOWN_DATE_KEY = 'glimmer-longterm-strip-shown-date';
// 展开时只露前五件：十件一起展开会把正文挤下去，剩下的点「展开全部」再看。
const VISIBLE_COUNT = 5;

const readManualCollapsed = () => {
  try {
    return localStorage.getItem(MANUAL_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};

const readShownDate = () => {
  try {
    return localStorage.getItem(SHOWN_DATE_KEY);
  } catch {
    return null;
  }
};

const todayKey = () => toDateInputValue(Date.now());

type LongTermFocusStripProps = {
  sourceHtml: string;
  onOpenSource: () => void;
};

export const LongTermFocusStrip: React.FC<LongTermFocusStripProps> = ({ sourceHtml, onOpenSource }) => {
  const items = useMemo(() => parseLongTermFocus(sourceHtml), [sourceHtml]);
  // 手机上默认收成一行，点再展开。窗口宽度只在打开时量一次，拖窄拉宽时不会自己翻面。
  const [initialExpanded] = useState(() => shouldExpandFocusStrip({
    today: todayKey(),
    lastShownDate: readShownDate(),
    manuallyCollapsed: readManualCollapsed(),
    isNarrow: typeof window !== 'undefined' && window.innerWidth < 768,
  }));
  const [collapsed, setCollapsed] = useState(!initialExpanded);
  // 只露前五件，剩下的点「展开全部」。不记忆：每次打开先看到短的那版。
  const [expanded, setExpanded] = useState(false);
  // 下一步默认收成一行，点哪行展开哪行。不记忆：下次打开还是先看一行。
  // 按名字记：文档里插入、删除、调顺序后，展开的还是原来那件。
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set<string>());
  const hiddenCount = items.length - VISIBLE_COUNT;
  const showAll = expanded && hiddenCount > 0;
  // 清单删到五件以内时忘掉「展开全部」，以后再变长还是先露前五件。
  if (hiddenCount <= 0 && expanded) setExpanded(false);
  // 文档里按他排的顺序，靠前的就是他当前最在意的。
  const visibleItems = showAll ? items : items.slice(0, VISIBLE_COUNT);
  // 括号前的短名撞了就显示全名，不然几件事看起来一样。
  const shortNameCounts = new Map<string, number>();
  items.forEach((item) => {
    const short = shortName(item.name);
    shortNameCounts.set(short, (shortNameCounts.get(short) ?? 0) + 1);
  });
  const displayName = (name: string) => {
    const short = shortName(name);
    return (shortNameCounts.get(short) ?? 0) > 1 ? name : short;
  };

  // 真展开了才记下今天已经展示过；窄屏默认收起、手动收起都不算，晚点在电脑上打开还能自动展开一次。
  useEffect(() => {
    if (!initialExpanded) return;
    try {
      localStorage.setItem(SHOWN_DATE_KEY, todayKey());
    } catch {
      // 记不住只是下次打开还会展开
    }
  }, [initialExpanded]);

  const toggle = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem(MANUAL_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // 记不住只是下次打开还按默认来
      }
      return next;
    });
  };

  const toggleRow = (key: string) => {
    setOpenRows((value) => {
      const next = new Set(value);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // 文档里还没有这一节就不占地方。
  if (items.length === 0) return null;

  return (
    <div className="glimmer-content-column py-1.5">
      <div className="text-sm">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggle}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-primary-500 transition-colors hover:text-primary-900"
            aria-expanded={!collapsed}
            title={collapsed ? items.map((item) => displayName(item.name)).join(' · ') : undefined}
          >
            {collapsed ? <ChevronRight size={13} className="shrink-0" /> : <ChevronDown size={13} className="shrink-0" />}
            <Target size={13} strokeWidth={1.75} className="shrink-0" />
            <span className="shrink-0">{collapsed ? t('Long-term focus label') : t('Long-term focus', { count: items.length })}</span>
            {collapsed && (
              <span className="min-w-0 truncate font-normal text-primary-400">
                {items.map((item) => displayName(item.name)).join(' · ')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSource}
            className="shrink-0 text-xs font-medium text-primary-400 transition-colors hover:text-accent-600"
          >
            {t('Edit long-term focus')}
          </button>
        </div>
        {!collapsed && (
          // 名字定宽一列，下一步跟着名字的第一行起，长短名字都不会拉出一条空档。
          <ul className="mt-1.5 space-y-0.5 pl-5">
            {visibleItems.map((item, index) => {
              const name = displayName(item.name);
              const rowOpen = openRows.has(item.name);
              const nameSpan = (
                <span className={`w-28 shrink-0 text-primary-800 ${rowOpen ? 'whitespace-normal break-words' : 'truncate'}`} title={item.name}>
                  {name}
                </span>
              );

              // 没有下一步的事只显示名字，点开也没有别的可看。
              if (item.next === null) {
                return (
                  <li key={`${index}-${item.name}`}>
                    <div className="flex items-baseline gap-3 rounded-md px-2 py-1 -mx-2">
                      {nameSpan}
                    </div>
                  </li>
                );
              }

              return (
                <li key={`${index}-${item.name}`}>
                  <button
                    type="button"
                    onClick={() => toggleRow(item.name)}
                    className="-mx-2 flex w-[calc(100%+1rem)] items-baseline gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-[var(--glimmer-surface-card-hover)]"
                    aria-expanded={rowOpen}
                    title={rowOpen ? undefined : item.next}
                  >
                    {nameSpan}
                    <span className={`min-w-0 flex-1 text-[13px] text-primary-500 ${rowOpen ? 'whitespace-normal' : 'truncate'}`}>
                      {item.next}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!collapsed && hiddenCount > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-1 pl-5 text-xs font-medium text-primary-400 transition-colors hover:text-accent-600"
            aria-expanded={showAll}
          >
            {showAll ? t('Show fewer') : t('Show the other {count}', { count: hiddenCount })}
          </button>
        ) : null}
      </div>
    </div>
  );
};
