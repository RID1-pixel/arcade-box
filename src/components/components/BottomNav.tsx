import { Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { MainTab } from '../types';
import { getLevelFromXp } from '../utils/progression';
import { AnimatedTabIcon } from './ui/AnimatedTabIcon';

const TABS: { id: MainTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'games', label: 'Games' },
  { id: 'tournament', label: 'Tourney' },
  { id: 'lobby', label: 'Lobby' },
  { id: 'leaderboard', label: 'Global' },
  { id: 'profile', label: 'Profile' },
];

export function BottomNav() {
  const { activeTab, tabClickNonce, setActiveTab, profile } = useApp();
  const { level } = getLevelFromXp(profile.xp);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800/90 bg-white/92 dark:bg-[#080D1B]/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-6 h-15 max-w-lg mx-auto">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const locked = tab.id === 'lobby' && level < 5;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 cursor-pointer ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute top-0 w-7 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
                />
              )}
              <motion.div
                animate={{
                  y: active ? -2 : 0,
                  scale: active ? 1.1 : 1,
                }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                className="relative"
              >
                <AnimatedTabIcon
                  tab={tab.id}
                  active={active}
                  clickNonce={tabClickNonce}
                  size={20}
                  strokeWidth={active ? 2.4 : 1.9}
                />
                {locked && (
                  <Lock className="w-2.5 h-2.5 text-amber-400 absolute -top-1 -right-1.5" />
                )}
              </motion.div>
              <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
