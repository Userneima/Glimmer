// 「长期在做」横栏什么时候默认展开：
// 每天第一次打开日记时展开一次，之后同一天再打开别的日记默认收成一行。
// 他手动收起过就一直收起，直到他再手动展开（手动状态存在另一个键里）。
// 窄屏（手机上）默认就收成一行，点一下再展开；也不占掉当天的那次自动展开。
export type FocusStripVisibilityInput = {
  /** 今天，YYYY-MM-DD（本地时间） */
  today: string;
  /** 上一次显示横栏那天的日期，没显示过是 null */
  lastShownDate: string | null;
  /** 他手动收起过没有 */
  manuallyCollapsed: boolean;
  /** 窗口窄（手机宽度，< 768） */
  isNarrow: boolean;
};

export const shouldExpandFocusStrip = ({
  today,
  lastShownDate,
  manuallyCollapsed,
  isNarrow,
}: FocusStripVisibilityInput): boolean => {
  if (manuallyCollapsed) return false;
  if (isNarrow) return false;
  return lastShownDate !== today;
};
