import { Coins, Vibrate, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { MainTab } from '../types';
import { getLevelFromXp } from '../utils/progression';
import { AnimatedTabIcon } from './ui/AnimatedTabIcon';
import { ArcadeLogo } from './ui/ArcadeLogo';
import { PlayerAvatar } from './ui/Avatars';
import { PWAInstallButton } from './ui/PWAInstallButton';

const NAV_LINKS: { id: MainTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'games', label: 'Games' },
  { id: 'tournament', label: 'Tournament' },
  { id: 'lobby', label: 'Lobby' },
  { id: 'leaderboard', label: 'Global' },
  { id: 'store', label: 'Store' },
  { id: 'achievements', label: 'Awards' },
  { id: 'profile', label: 'Profile' },
];

export function TopBar() {
  const { activeTab, tabClickNonce, setActiveTab, profile, settings, toggleSound, toggleHaptics } = useApp();
  const { level } = getLevelFromXp(profile.xp);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#060913]/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Zone 1: Brand */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-1.5 sm:gap-2.5 text-left min-w-0 shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl py-1 cursor-pointer"
        >
          <span className="shrink-0 sm:hidden">
            <ArcadeLogo size={26} />
          </span>
          <span className="hidden sm:inline-flex shrink-0">
            <ArcadeLogo size={30} />
          </span>
          <span className="font-display text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            ArcadeBox
          </span>
        </button>

        {/* Zone 2: Desktop Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-3.5 lg:gap-5 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => {
            const active = activeTab === item.id;
            const locked = item.id === 'lobby' && level < 5;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'text-blue-600 dark:text-blue-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <AnimatedTabIcon
                  tab={item.id}
                  active={active}
                  clickNonce={tabClickNonce}
                  size={15}
                  strokeWidth={active ? 2.3 : 1.9}
                />
                <span>{item.label}</span>
                {locked && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    Lv5
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="top-nav-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Coins Store, Quick Sound/Haptics, Install, Player Level & Settings */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`min-h-[34px] sm:min-h-[36px] px-2 sm:px-2.5 py-1 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-mono font-bold tabular-nums flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'store'
                ? 'bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-300 hover:bg-amber-500/20'
            }`}
            title="Open Store (Avatars & Colors)"
            aria-label={`Open Store — ${profile.coins} coins`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>{profile.coins.toLocaleString()}</span>
          </button>

          <PWAInstallButton compact />

          <button
            type="button"
            onClick={toggleSound}
            className={`min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg sm:rounded-xl border transition-colors cursor-pointer shrink-0 ${
              settings.soundEnabled
                ? 'bg-slate-100 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-sky-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-500 dark:text-rose-400 hover:bg-rose-500/20'
            }`}
            aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title={settings.soundEnabled ? 'Sound ON' : 'Sound OFF'}
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleHaptics}
            className={`hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer ${
              settings.hapticsEnabled
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-400'
            }`}
            aria-label={settings.hapticsEnabled ? 'Disable haptics' : 'Enable haptics'}
            title={settings.hapticsEnabled ? 'Haptics ON' : 'Haptics OFF'}
          >
            <Vibrate className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="hidden sm:flex items-center gap-2 pr-2 pl-1.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            title="View Profile"
          >
            <PlayerAvatar avatarId={profile.avatarId} size={28} />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
              Lv. {level}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-lg sm:rounded-xl transition-colors cursor-pointer shrink-0 ${
              activeTab === 'settings'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
            aria-label="Settings"
          >
            <AnimatedTabIcon
              tab="settings"
              active={activeTab === 'settings'}
              clickNonce={tabClickNonce}
              size={18}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
