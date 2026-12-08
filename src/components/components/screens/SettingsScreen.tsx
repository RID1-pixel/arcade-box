import { ArrowLeft, Gamepad2, Moon, Sun, Trash2, Vibrate, Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GAMES } from '../../data/games';
import { ArcadeLogo } from '../ui/ArcadeLogo';
import { DifficultySlider } from '../ui/DifficultySlider';
import { DownloadAppSection } from '../ui/DownloadAppSection';
import { ControlModeToggle } from '../ui/VirtualJoystick';

export function SettingsScreen() {
  const {
    settings,
    toggleSound,
    toggleHaptics,
    setTheme,
    requestConfirm,
    resetAllProgress,
    setActiveTab,
    authUser,
  } = useApp();

  const handleReset = () => {
    requestConfirm({
      title: 'Are you sure?',
      message:
        'This will permanently erase your local XP, player level, high scores, favorites, daily streaks, tournament logs, and unlocked awards on this device.',
      confirmLabel: 'Yes, Delete Everything',
      destructive: true,
      secondaryToggleLabel: authUser
        ? 'Also delete my synced Global Leaderboard scores and cloud profile'
        : undefined,
      onConfirm: (alsoDeleteCloud) => resetAllProgress(Boolean(alsoDeleteCloud)),
    });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Back to Profile"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          Settings
        </h1>
      </div>

      {/* Gameplay & AI Preferences */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 divide-y divide-slate-100 dark:divide-slate-800/80 shadow-sm overflow-hidden">
        <div className="p-5">
          <DifficultySlider compact />
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Touch Controls
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Joystick or D-Pad
              </p>
            </div>
          </div>

          <ControlModeToggle />
        </div>
      </section>

      {/* Preferences Card */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 divide-y divide-slate-100 dark:divide-slate-800/80 shadow-sm overflow-hidden">
        {/* Sound Toggle */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Sound Effects
              </h2>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.soundEnabled}
            onClick={toggleSound}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              settings.soundEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            aria-label="Toggle sound effects"
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Haptic Feedback Toggle */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Vibrate className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Haptics
              </h2>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.hapticsEnabled}
            onClick={toggleHaptics}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              settings.hapticsEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            aria-label="Toggle haptic feedback"
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                settings.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Appearance */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              {settings.theme === 'dark' ? (
                <Moon className="w-5 h-5" />
              ) : (
                <Sun className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Theme
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
          </div>
        </div>

      </section>

      {/* Download Packages & Native Build Tools */}
      <DownloadAppSection />

      {/* Reset Progress */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 flex items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Reset Progress
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Erase local scores, XP, streaks, and badges.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          Reset
        </button>
      </section>

      {/* About ArcadeBox */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-3.5">
          <ArcadeLogo size={42} />
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              ArcadeBox v1.8
            </h2>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              RID1 Labs · {GAMES.length} Offline Arcade Games
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
