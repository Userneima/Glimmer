import { getDesktopStoreItem, removeDesktopStoreItem, setDesktopStoreItem } from './desktopStore';

// 界面自己的小设置（主题、字号这类），不属于任何一个账号的数据。
// 桌面版跟日记一起写进数据文件，换 webview 的存储或清浏览器缓存不会丢；网页版退回 localStorage。
export const getUiSetting = (key: string): string | null => {
  const desktopValue = getDesktopStoreItem(key);
  if (desktopValue !== null) return desktopValue;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const setUiSetting = (key: string, value: string) => {
  if (setDesktopStoreItem(key, value)) return;
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn('Failed to save UI setting', key, err);
  }
};

export const removeUiSetting = (key: string) => {
  removeDesktopStoreItem(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // 删不掉只是残留，不影响下一次读取
  }
};
