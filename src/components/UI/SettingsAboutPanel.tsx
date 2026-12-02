import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { checkForDesktopUpdate, getDesktopAppVersion, offerDesktopUpdate } from '../../utils/desktopUpdate';
import { isTauriRuntime } from '../../utils/desktopStore';
import { showToast } from '../../utils/toast';
import { SettingsSection } from './SettingsSection';

export const SettingsAboutPanel: React.FC = () => {
  const isDesktop = React.useMemo(() => isTauriRuntime(), []);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;

    let cancelled = false;
    void getDesktopAppVersion().then((version) => {
      if (!cancelled) setAppVersion(version ?? '未知');
    });

    return () => {
      cancelled = true;
    };
  }, [isDesktop]);

  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    try {
      const result = await checkForDesktopUpdate();
      if (result.status === 'available') {
        offerDesktopUpdate(result.offer);
      } else if (result.status === 'none') {
        showToast('已是最新版本', 'success');
      } else if (result.status === 'error') {
        showToast(`检查更新失败：${result.message}`, 'error');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  return (
    <SettingsSection
      title="关于 Glimmer"
      description="本地优先的日记应用，日记默认只存在这台设备上，登录云同步后才跨设备。"
    >
      <div
        className="glimmer-card divide-y overflow-hidden rounded-2xl border"
        style={{ borderColor: 'var(--glimmer-border)' }}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <span className="text-sm text-slate-600">版本</span>
          <span className="text-sm font-medium text-slate-800">
            {isDesktop ? appVersion ?? '读取中…' : '网页版'}
          </span>
        </div>
        <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-800">检查更新</div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {isDesktop
                ? '桌面版平时会自动检查；有新版本时右下角会出现更新提示。'
                : '网页版每次打开都是最新版本，不需要更新。'}
            </p>
          </div>
          {isDesktop && (
            <button
              type="button"
              onClick={() => {
                void handleCheckUpdate();
              }}
              disabled={isCheckingUpdate}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-apple-lg border px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-[var(--glimmer-surface-card-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={15} className={isCheckingUpdate ? 'animate-spin' : ''} />
              {isCheckingUpdate ? '正在检查…' : '检查更新'}
            </button>
          )}
        </div>
      </div>
    </SettingsSection>
  );
};
