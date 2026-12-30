import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronRight, Target } from 'lucide-react';
import { t } from '../../i18n';
import { daysUntil, parseLongTermFocus, shortName } from '../../utils/longTermFocus';
import { toDateInputValue } from '../../utils/date';
import { shouldExpandFocusStrip } from '../../utils/focusStripVisibility';
import { PROGRESS_HOME, findProgressGroup, progressView, type ProgressGroup } from '../../utils/progressFeed';
import { openProgressLink, progressStore, startProgressPolling } from '../../utils/progressFeedBridge';

// 每篇日记上方的「在推」。内容只从「长期任务」文档里读，这里不能编辑：
// 显示「在推」那一节的事，加上「有截止的事」里 7 天内要到期的（见 longTermFocus.ts）。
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

// 进展那边的颜色：粉色是做了一半，橙色是有卡住的。日记里不闪，免得打扰写字。
const PROGRESS_DOING_COLOR = '#d98aa6';
const PROGRESS_STUCK_COLOR = '#e0954f';

// 快到截止的事在下一步前面标一句还剩几天，颜色和「卡住」同一种橙色。
const dueLabel = (due: number) => {
  const days = daysUntil(due, Date.now());
  if (days === 0) return t('Due today');
  return days > 0 ? t('Due in days', { count: days }) : t('Overdue days', { count: -days });
};

const DueTag: React.FC<{ due: number }> = ({ due }) => (
  <span className="mr-1.5 shrink-0" style={{ color: PROGRESS_STUCK_COLOR }}>{dueLabel(due)}</span>
);

const clockOf = (ms: number) => {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

// 读不到时保留上次那份，不报错、不挡写日记；变淡和隐藏每分钟按当前时间重算一次。
const useProgressSnapshot = () => {
  const state = useSyncExternalStore(progressStore.subscribe, progressStore.get);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => startProgressPolling(), []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);
  // 状态一变（读到新的或读失败）也按那一刻算，不等下一分钟。
  const at = Math.max(now, state.snapshot?.fetchedAt ?? 0, state.failedAt);
  const view = progressView(state.snapshot, state.failedAt, at);
  return { snapshot: view.visible ? state.snapshot : null, stale: view.stale };
};

const ProgressBadge: React.FC<{ group: ProgressGroup; stale: boolean; fetchedAt: number; open: boolean; onToggle: () => void }> = ({
  group, stale, fetchedAt, open, onToggle,
}) => {
  // 总件数一直写出来，有卡住的再补一句，不然「1 件卡住了」会把另外十几件藏起来。
  const label = group.stuck > 0
    ? `${t('Progress open count', { count: group.open })}，${t('Progress stuck count', { count: group.stuck })}`
    : t('Progress open count', { count: group.open });
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      title={stale ? t('Progress last updated', { time: clockOf(fetchedAt) }) : label}
      className={`flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-primary-400 transition-colors hover:text-accent-600 ${stale ? 'opacity-50' : ''}`}
    >
      <span
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ background: group.stuck > 0 ? PROGRESS_STUCK_COLOR : PROGRESS_DOING_COLOR }}
      />
      {/* 手机上只留数字，不然会挤掉下一步 */}
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{group.open}</span>
    </button>
  );
};

const ProgressList: React.FC<{ group: ProgressGroup }> = ({ group }) => {
  const [copied, setCopied] = useState<number | null>(null);
  const copy = (index: number, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(index);
      window.setTimeout(() => setCopied((value) => (value === index ? null : value)), 1500);
    }).catch((err) => console.warn('Failed to copy continue prompt', err));
  };
  const open = (url: string) => {
    openProgressLink(url).catch((err) => console.warn('Failed to open progress link', err));
  };
  const more = group.open - group.things.length;
  return (
    // 和下一步那一列对齐：名字列 7rem 加 0.75rem 间距。
    <ul className="mb-1 mt-0.5 space-y-1.5 pl-[7.75rem] max-sm:pl-3">
      {group.things.map((thing, index) => (
        <li key={`${index}-${thing.title}`} className="min-w-0 text-[13px]">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-full"
              style={{ background: thing.status === 'stuck' ? PROGRESS_STUCK_COLOR : PROGRESS_DOING_COLOR }}
            />
            <span className="min-w-0 max-w-[55%] shrink-0 truncate text-primary-800" title={thing.title}>{thing.title}</span>
            {thing.headline ? <span className="min-w-0 truncate text-primary-500" title={thing.headline}>{thing.headline}</span> : null}
          </div>
          {thing.next ? (
            <div className="truncate pl-3 text-primary-400" title={thing.next}>{t('Progress next step', { next: thing.next })}</div>
          ) : null}
          <div className="flex gap-3 pl-3 text-xs">
            {thing.prompt ? (
              <button type="button" onClick={() => copy(index, thing.prompt)} className="text-primary-400 transition-colors hover:text-accent-600">
                {copied === index ? t('Copied') : t('Copy continue prompt')}
              </button>
            ) : null}
            {thing.link ? (
              <button type="button" onClick={() => open(thing.link)} className="text-primary-400 transition-colors hover:text-accent-600">
                {t('View in map')}
              </button>
            ) : null}
          </div>
        </li>
      ))}
      {more > 0 ? (
        <li>
          <button type="button" onClick={() => open(PROGRESS_HOME)} className="text-xs text-primary-400 transition-colors hover:text-accent-600">
            {t('Progress more in map', { count: more })}
          </button>
        </li>
      ) : null}
    </ul>
  );
};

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
  // 哪几件展开了「没收尾」的清单，同样按名字记、不记忆。
  const [openProgress, setOpenProgress] = useState<Set<string>>(() => new Set<string>());
  const { snapshot: progress, stale: progressStale } = useProgressSnapshot();
  // 只有在推的事会被收起；快到期的事总是露出来，排在在推后面。
  const focusItems = items.filter((item) => item.due === null);
  const dueItems = items.filter((item) => item.due !== null);
  const hiddenCount = focusItems.length - VISIBLE_COUNT;
  const showAll = expanded && hiddenCount > 0;
  // 清单删到五件以内时忘掉「展开全部」，以后再变长还是先露前五件。
  if (hiddenCount <= 0 && expanded) setExpanded(false);
  // 文档里按他排的顺序，靠前的就是他当前最在意的。
  const visibleItems = showAll ? items : [...focusItems.slice(0, VISIBLE_COUNT), ...dueItems];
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

  const toggleProgress = (key: string) => {
    setOpenProgress((value) => {
      const next = new Set(value);
      if (next.has(key)) next.delete(key);
      else next.add(key);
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
            <span className="shrink-0">{collapsed ? t('Long-term focus label') : t('Long-term focus', { count: focusItems.length })}</span>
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

              // 进展那边没有这件，就和以前一样只有名字和下一步。
              const group = findProgressGroup(progress?.feed ?? null, item.name, (shortNameCounts.get(shortName(item.name)) ?? 0) === 1);
              const showProgress = !!group && group.open > 0;
              const progressOpen = showProgress && openProgress.has(item.name);
              const badge = showProgress && progress ? (
                <ProgressBadge
                  group={group}
                  stale={progressStale}
                  fetchedAt={progress.fetchedAt}
                  open={progressOpen}
                  onToggle={() => toggleProgress(item.name)}
                />
              ) : group && progress ? (
                // 对上了但都收尾了：写 0，和「进展那边没有这件」分得开。
                <span className={`shrink-0 px-1.5 py-1 text-xs text-primary-300 ${progressStale ? 'opacity-50' : ''}`}>
                  <span className="hidden sm:inline">{t('Progress open count', { count: 0 })}</span>
                  <span className="sm:hidden">0</span>
                </span>
              ) : null;

              // 没有下一步的事只显示名字，点开也没有别的可看。
              const row = item.next === null ? (
                <div className="-mx-2 flex min-w-0 flex-1 items-baseline gap-3 rounded-md px-2 py-1">
                  {nameSpan}
                  {item.due !== null ? <span className="text-[13px]"><DueTag due={item.due} /></span> : null}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleRow(item.name)}
                  className="-mx-2 flex min-w-0 flex-1 items-baseline gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-[var(--glimmer-surface-card-hover)]"
                  aria-expanded={rowOpen}
                  title={rowOpen ? undefined : item.next}
                >
                  {nameSpan}
                  <span className={`min-w-0 flex-1 text-[13px] text-primary-500 ${rowOpen ? 'whitespace-normal' : 'truncate'}`}>
                    {item.due !== null ? <DueTag due={item.due} /> : null}
                    {item.next}
                  </span>
                </button>
              );

              return (
                <li key={`${index}-${item.name}`}>
                  <div className="flex items-start gap-1">
                    {row}
                    {badge}
                  </div>
                  {progressOpen && group ? <ProgressList group={group} /> : null}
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
