import React from 'react';
import { LogIn, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { useLastSyncSuccessAt } from '../../hooks/useLastSyncSuccessAt';
import { useSyncQueue } from '../../hooks/useSyncQueue';
import { t } from '../../i18n';
import { formatDateTime } from '../../utils/date';
import { SettingsSection } from './SettingsSection';

interface SettingsAccountPanelProps {
  onClose: () => void;
  onRetrySync: () => void;
  onLogout: () => void;
}

export const SettingsAccountPanel: React.FC<SettingsAccountPanelProps> = ({ onClose, onRetrySync, onLogout }) => {
  const { user, isConfigured, requestSignIn, storageUserId } = useAuth();
  const lastSyncAt = useLastSyncSuccessAt();
  const { items: queueItems } = useSyncQueue(storageUserId);

  const pendingCount = queueItems.length;
  // 队列按入队顺序排，从后往前找才是最近一次出错。
  const syncError = [...queueItems].reverse().find((item) => item.lastError)?.lastError ?? null;

  return (
    <div className="space-y-6">
      <SettingsSection
        title="云同步账号"
        description="登录后日记会同步到云端。退出登录不会删掉这台电脑上的日记。"
      >
        {!isConfigured ? (
          <p className="text-sm text-slate-500">这个版本没有配置云同步。</p>
        ) : user ? (
          <div className="glimmer-card flex flex-col gap-3 rounded-2xl border px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="text-xs text-slate-500">当前账号</div>
              <div className="mt-0.5 truncate text-sm font-medium text-slate-800">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-apple-lg border px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
            >
              <LogOut size={15} />
              {t('Log out')}
            </button>
          </div>
        ) : (
          <div className="glimmer-card flex flex-col gap-3 rounded-2xl border px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div className="text-sm text-slate-600">还没有登录，日记只存在这台电脑上。</div>
            <button
              type="button"
              onClick={() => {
                onClose();
                requestSignIn();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-apple-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-sky-600"
            >
              <LogIn size={15} />
              {t('Sign in')}
            </button>
          </div>
        )}
      </SettingsSection>

      {isConfigured && user && (
        <SettingsSection
          title="同步状态"
          description="手动同步会先重试当前账号还没发出去的改动，再从云端拉一次最新内容。"
        >
          <div className="glimmer-card space-y-3 rounded-2xl border px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600">上次同步成功</span>
              <span className="text-sm font-medium text-slate-800">
                {lastSyncAt ? formatDateTime(lastSyncAt) : '还没有同步过'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600">待同步操作</span>
              <span className="text-sm font-medium text-slate-800">{pendingCount} 条</span>
            </div>
            {syncError && (
              <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs leading-5 text-red-600">
                {syncError}
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onRetrySync}
                className="inline-flex items-center justify-center gap-2 rounded-apple-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-100"
              >
                <RefreshCw size={15} />
                {t('Manual sync')}
              </button>
            </div>
          </div>
        </SettingsSection>
      )}
    </div>
  );
};
