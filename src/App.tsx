import { AppLayout } from './components/Layout/AppLayout';
import { AuthScreen } from './components/Auth/AuthScreen';
import { useAuth } from './context/useAuth';
import { useAutoTimeTheme } from './hooks/useAutoTimeTheme';
import { useEditorFontSize } from './hooks/useEditorFontSize';
import { t } from './i18n';

function App() {
  const { user, loading, isConfigured, localUserId, signInRequested, cancelSignIn } = useAuth();
  const { theme, mode, setThemeMode, toggleTheme } = useAutoTimeTheme();
  const { fontSize, setFontSize } = useEditorFontSize();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--glimmer-bg)' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-apple-lg bg-gradient-to-br from-accent-500 to-accent-600 flex items-center justify-center shadow-apple animate-pulse">
            <svg className="w-6 h-6 text-white animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          </div>
          <p className="font-medium" style={{ color: 'var(--aurora-muted)' }}>{t('Loading...')}</p>
        </div>
      </div>
    );
  }

  // 这台机器上认得出账号时就直接进主界面——本地日记不该因为云端连不上而看不见。
  // 只有从没登录过、或用户自己点了登录，才挡在登录界面。
  if (isConfigured && !user && (signInRequested || !localUserId)) {
    return <AuthScreen onCancel={localUserId ? cancelSignIn : undefined} />;
  }

  return (
    <AppLayout
      theme={theme}
      onToggleTheme={toggleTheme}
      appearance={{
        themeMode: mode,
        editorFontSize: fontSize,
        onThemeModeChange: setThemeMode,
        onEditorFontSizeChange: setFontSize,
      }}
    />
  );
}

export default App;
