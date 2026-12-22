import React from 'react';
import { Download, FileText, Info, Keyboard, Palette, Settings2, ShieldCheck, Upload, UserRound } from 'lucide-react';
import { t } from '../../i18n';
import type { AppearanceSettings } from '../../types/settings';
import { Modal } from './Modal';
import { DataSafetyPanel } from './DataSafetyPanel';
import { SettingsAboutPanel } from './SettingsAboutPanel';
import { SettingsAccountPanel } from './SettingsAccountPanel';
import { SettingsAppearancePanel } from './SettingsAppearancePanel';
import { SettingsShortcutsPanel } from './SettingsShortcutsPanel';
import { SettingsSection } from './SettingsSection';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: () => void;
  onExport: () => void;
  onRetrySync: () => void;
  onLogout: () => void;
  onOpenTemplate: () => void;
  appearance: AppearanceSettings;
}

type SettingsTab = 'appearance' | 'general' | 'shortcuts' | 'data' | 'account' | 'about';

type SettingsNavItem = {
  id: SettingsTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
};

const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: 'appearance',
    label: '外观',
    description: '主题、字号与标色',
    icon: Palette,
  },
  {
    id: 'general',
    label: '常规',
    description: '导入导出与模板',
    icon: Settings2,
  },
  {
    id: 'shortcuts',
    label: '快捷键',
    description: '查看与修改按键',
    icon: Keyboard,
  },
  {
    id: 'data',
    label: '数据安全',
    description: '备份、恢复与队列',
    icon: ShieldCheck,
  },
  {
    id: 'account',
    label: '账号',
    description: '登录与同步',
    icon: UserRound,
  },
  {
    id: 'about',
    label: '关于',
    description: '版本与更新',
    icon: Info,
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onImport,
  onExport,
  onRetrySync,
  onLogout,
  onOpenTemplate,
  appearance,
}) => {
  const [activeTab, setActiveTab] = React.useState<SettingsTab>('general');

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('Settings')} maxWidth="4xl">
      <div className="grid gap-5 md:min-h-[520px] md:grid-cols-[190px_1fr]">
        <nav className="glimmer-card rounded-2xl border p-1.5">
          <div className="grid grid-cols-3 gap-1 md:grid-cols-1">
            {SETTINGS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-center transition-all active:scale-[0.98] md:flex-row md:items-start md:gap-3 md:px-3 md:text-left ${
                    isActive
                      ? 'glimmer-card-active text-sky-700 shadow-sm'
                      : 'text-slate-500 hover:bg-[var(--glimmer-surface-card-hover)] hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      isActive ? 'glimmer-info-strip text-sky-600' : 'glimmer-card text-slate-400'
                    }`}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold md:text-sm">{item.label}</span>
                    <span className="mt-0.5 hidden text-xs leading-4 text-slate-400 md:block">{item.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="min-w-0">
          {activeTab === 'appearance' && <SettingsAppearancePanel appearance={appearance} />}

          {activeTab === 'general' && (
            <div className="space-y-6">
              <SettingsSection
                title={t('Data Management')}
                description="导入的内容会写进这台电脑；登录了云同步的话，也会同步到云端。导出只生成文件。"
              >
                <div className="grid grid-cols-1 gap-3">
                  <button
                    onClick={() => {
                      onImport();
                      onClose();
                    }}
                    className="glimmer-action-row flex items-center gap-4 rounded-2xl p-4 text-left transition-colors"
                  >
                    <div className="glimmer-action-icon-success flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl">
                      <Upload size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-medium text-slate-800">{t('Import diaries and folders')}</h4>
                      <p className="mt-1 text-sm leading-5 text-slate-500">{t('Import from JSON, MD, HTML, TXT, DOCX, PDF')}</p>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      onExport();
                      onClose();
                    }}
                    className="glimmer-action-row flex items-center gap-4 rounded-2xl p-4 text-left transition-colors"
                  >
                    <div className="glimmer-action-icon flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl">
                      <Download size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-medium text-slate-800">{t('Export diaries')}</h4>
                      <p className="mt-1 text-sm leading-5 text-slate-500">{t('Export to JSON, MD, HTML, DOCX, PDF')}</p>
                    </div>
                  </button>
                </div>
              </SettingsSection>

              <SettingsSection
                title="新日记模板"
                description="每次新建日记都会复制这份模板的标题和正文。改动只影响之后新建的日记；登录云同步时，其他设备也会用这份模板。"
              >
                <button
                  onClick={() => {
                    onClose();
                    onOpenTemplate();
                  }}
                  className="glimmer-action-row flex w-full items-center gap-4 rounded-2xl p-4 text-left transition-colors"
                >
                  <div className="glimmer-action-icon flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl">
                    <FileText size={19} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-medium text-slate-800">编辑模板</h4>
                    <p className="mt-1 text-sm leading-5 text-slate-500">在编辑器里打开模板</p>
                  </div>
                </button>
              </SettingsSection>
            </div>
          )}

          {activeTab === 'shortcuts' && <SettingsShortcutsPanel />}

          {activeTab === 'data' && <DataSafetyPanel />}

          {activeTab === 'account' && (
            <SettingsAccountPanel onClose={onClose} onRetrySync={onRetrySync} onLogout={onLogout} />
          )}

          {activeTab === 'about' && <SettingsAboutPanel />}
        </div>
      </div>
    </Modal>
  );
};
