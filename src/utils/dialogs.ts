// 应用自己的确认窗。桌面版的窗口不支持浏览器自带的 confirm / alert / prompt：
// 它们不弹出来，直接当作「取消」，按钮就像坏了一样。需要确认的地方都用这里。
export type ConfirmRequest = {
  title: string;
  /** 每一项单独成段。 */
  body: string[];
  confirmLabel: string;
  /** 会替换或丢掉内容的操作：确认按钮用红色，焦点先放在「取消」上。 */
  danger?: boolean;
};

type Host = (request: ConfirmRequest, answer: (confirmed: boolean) => void) => void;
let host: Host | null = null;

export const registerConfirmHost = (next: Host) => {
  host = next;
  return () => {
    if (host === next) host = null;
  };
};

export const confirmDialog = (request: ConfirmRequest): Promise<boolean> =>
  new Promise((resolve) => {
    if (host) host(request, resolve);
    else resolve(false);
  });

export const isDialogOpen = () => document.querySelector('[role="dialog"]') !== null;
