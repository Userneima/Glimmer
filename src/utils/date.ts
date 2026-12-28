export const formatDate = (timestamp: number): string => {
  return new Date(timestamp).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

export const formatDateForTitle = (timestamp: number): string => {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

// 补写日记用：判断两天是不是同一天、把日期输入框的值和当天的中午互转。
// 用本地时间的年月日，不走 toISOString（那是 UTC，晚上会差一天）。
export const startOfDay = (timestamp: number): number => {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

export const isSameDay = (a: number, b: number): boolean => startOfDay(a) === startOfDay(b);

export const atNoon = (timestamp: number): number => {
  const date = new Date(timestamp);
  date.setHours(12, 0, 0, 0);
  return date.getTime();
};

export const toDateInputValue = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const parseDateInputValue = (value: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
};

export const formatDateTime = (timestamp: number): string => {
  return new Date(timestamp).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

export const formatRelativeTime = (timestamp: number): string => {
  const now = Date.now();
  const diffMs = now - timestamp;
  const future = diffMs < 0;
  const absMs = Math.abs(diffMs);

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  let value: number;
  let unit: string;

  if (absMs < minute) {
    return future ? '马上' : '刚刚';
  }

  if (absMs < hour) {
    value = Math.floor(absMs / minute);
    unit = '分钟';
  } else if (absMs < day) {
    value = Math.floor(absMs / hour);
    unit = '小时';
  } else {
    value = Math.floor(absMs / day);
    unit = '天';
  }

  return future ? `${value}${unit}后` : `${value}${unit}前`;
};

export const formatTime = (timestamp: number): string => {
  return new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

// 工具条右侧的编辑时间：当天写「23:30」，其他日子写「12/01」。
// 一周里的保留时刻会让人以为是今天，所以按天换写法。
export const formatEditedStamp = (timestamp: number, now: number = Date.now()): string => {
  if (isSameDay(timestamp, now)) return formatTime(timestamp);
  const date = new Date(timestamp);
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
};

// 标题开头的 20260924 是哪一天；没有日期或日期不存在（如 20260231）返回 null。
const titleDay = (title?: string): Date | null => {
  const match = (title || '').trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
    ? parsed
    : null;
};

// 一篇日记写的是哪一天。标题里的日期优先：他有时隔天补写，
// 这时创建时间是补写那天，不是日记说的那天。
export const diaryDay = (diary: { title?: string; createdAt: number }): Date => {
  const fromTitle = titleDay(diary.title);
  if (fromTitle) return fromTitle;
  const created = new Date(diary.createdAt);
  return new Date(created.getFullYear(), created.getMonth(), created.getDate());
};

export const weekdayLabel = (date: Date): string => `周${'日一二三四五六'[date.getDay()]}`;

// 日记列表一行：标题开头的日期拆出来放左边的日期栏，标题只留后面的名字
// （「20261227-返程」→ 27 日 + 「返程」）。没有日期的标题原样返回。
export const splitDiaryTitle = (title?: string): { day: Date | null; name: string } => {
  const trimmed = (title || '').trim();
  const day = titleDay(trimmed);
  if (!day) return { day: null, name: trimmed };
  return { day, name: trimmed.slice(8).replace(/^[\s\-_·:：—|.]+/, '').trim() };
};
