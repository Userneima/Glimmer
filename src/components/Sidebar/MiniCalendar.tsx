import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { parseDateInputValue, toDateInputValue } from '../../utils/date';

interface MiniCalendarProps {
  /** 选中的那天，YYYY-MM-DD。 */
  value: string;
  /** 最晚能选到哪天（今天）。 */
  max: string;
  /** 这一天已经有日记：格子下面点一个小点。 */
  hasDiary: (day: string) => boolean;
  onChange: (day: string) => void;
}

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];

// 补写用的小日历：替掉浏览器自带的日期框。周一开头，有日记的日子带一个小点，
// 一眼看出哪几天还空着；今天之后的日子不能选。方向键按天、按周移动。
export const MiniCalendar: React.FC<MiniCalendarProps> = ({ value, max, hasDiary, onChange }) => {
  // max 由调用方给今天，一定是合法日期；value 可能还空着，空着就停在今天那个月。
  const maxTime = parseDateInputValue(max) ?? 0;
  const [month, setMonth] = useState(() => {
    const initial = new Date(parseDateInputValue(value) ?? maxTime);
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  // 推荐的日子晚到（同步刚回来）时，跟着翻到它那个月；用户自己翻过的月份不动。
  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue) {
    setShownValue(value);
    const next = parseDateInputValue(value);
    if (next !== null) {
      const date = new Date(next);
      if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
        setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
      }
    }
  }
  const gridRef = useRef<HTMLDivElement>(null);
  const maxMonth = new Date(new Date(maxTime).getFullYear(), new Date(maxTime).getMonth(), 1).getTime();

  const lead = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateInputValue(
      new Date(month.getFullYear(), month.getMonth(), i + 1, 12).getTime())),
  ];

  // Tab 进来落在哪一格：这个月里有选中的那天就是它，否则是这个月最后一个能选的日子。
  const selectable = cells.filter((day): day is string => !!day && (parseDateInputValue(day) ?? 0) <= maxTime);
  const tabbable = selectable.includes(value) ? value : selectable[selectable.length - 1];

  // 打开时焦点直接进日历，方向键就能挑日子。
  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, []);

  const shiftMonth = (delta: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));

  const pick = (day: string) => {
    onChange(day);
    const date = new Date(parseDateInputValue(day)!);
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus());
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    const focused = (event.target as HTMLElement).dataset?.day;
    const current = parseDateInputValue(focused ?? value) ?? maxTime;
    const next = new Date(current);
    next.setDate(next.getDate() + step);
    if (next.getTime() <= maxTime) pick(toDateInputValue(next.getTime()));
  };

  return (
    <div className="glimmer-mini-calendar">
      <div className="flex items-center justify-between">
        <button type="button" className="glimmer-sidebar-icon" onClick={() => shiftMonth(-1)} aria-label="上个月">
          <ChevronLeft size={15} />
        </button>
        <span className="text-[13px] font-semibold" style={{ color: 'var(--aurora-primary)' }}>
          {month.getFullYear()}年{month.getMonth() + 1}月
        </span>
        <button
          type="button"
          className="glimmer-sidebar-icon disabled:opacity-30"
          onClick={() => shiftMonth(1)}
          disabled={month.getTime() >= maxMonth}
          aria-label="下个月"
        >
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="glimmer-mini-calendar-grid" role="group" aria-label="选择日期" ref={gridRef} onKeyDown={handleKeyDown}>
        {WEEK.map((day) => <span key={day} className="glimmer-mini-calendar-week">{day}</span>)}
        {cells.map((day, index) => {
          if (!day) return <span key={`blank-${index}`} />;
          const future = (parseDateInputValue(day) ?? 0) > maxTime;
          const selected = day === value;
          const written = hasDiary(day);
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              disabled={future}
              tabIndex={day === tabbable ? 0 : -1}
              onClick={() => pick(day)}
              className={`glimmer-mini-calendar-day${selected ? ' is-selected' : ''}${day === max ? ' is-today' : ''}`}
              aria-pressed={selected}
              aria-label={`${Number(day.slice(5, 7))}月${Number(day.slice(8))}日${written ? '，已有日记' : ''}`}
            >
              {Number(day.slice(8))}
              {written && <span className="glimmer-mini-calendar-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
