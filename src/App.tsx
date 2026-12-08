import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BottomNav } from './components/BottomNav';
import { TopBar } from './components/TopBar';
import { GameRenderer } from './components/games/GameRenderer';
import { AchievementsScreen } from './components/screens/AchievementsScreen';
import { AllGamesScreen } from './components/screens/AllGamesScreen';
import { DownloadLandingPage } from './components/screens/DownloadLandingPage';
import { HomeScreen } from './components/screens/HomeScreen';
import { LeaderboardScreen } from './components/screens/LeaderboardScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { StoreScreen } from './components/screens/StoreScreen';
import { TournamentScreen } from './components/screens/TournamentScreen';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { OfflineIndicator } from './components/ui/PWAInstallButton';
import { SplashScreen } from './components/ui/SplashScreen';
import { AppProvider, useApp } from './context/AppContext';

function ArcadeBoxShell() {
  const {
    activeTab,
    tabDirection,
    activeGameId,
    lobbyMatch,
    tournamentMatch,
    toastMessage,
    showDownloadPage,
    closeDownloadPage,
  } = useApp();
  const [showSplash, setShowSplash] = useState(() => !showDownloadPage);
  const handleSplashComplete = useCallback(() => setShowSplash(false), []);
  const slideOffset = tabDirection === 'backward' ? -26 : 26;
  const matchKey = tournamentMatch
    ? `t-${tournamentMatch.round}`
    : lobbyMatch
      ? `l-${lobbyMatch.roomId}-${lobbyMatch.matchRound}-${lobbyMatch.tourneyIndex}`
      : 'solo';

  if (showDownloadPage) {
    return (
      <>
        <DownloadLandingPage onOpenApp={closeDownloadPage} showBackToApp />
        <ConfirmDialog />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

      <AnimatePresence mode="wait" initial={false}>
        {activeGameId ? (
          <motion.div
            key={`game-${activeGameId}-${matchKey}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            <GameRenderer gameId={activeGameId} />
          </motion.div>
        ) : (
          <motion.div
            key="shell-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <TopBar />
            <AnimatePresence mode="wait" initial={false} custom={slideOffset}>
              <motion.main
                key={activeTab}
                custom={slideOffset}
                initial={{ opacity: 0, x: slideOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -slideOffset * 0.65 }}
                transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'home' && <HomeScreen />}
                {activeTab === 'games' && <AllGamesScreen />}
                {activeTab === 'tournament' && <TournamentScreen />}
                {activeTab === 'lobby' && <LobbyScreen />}
                {activeTab === 'leaderboard' && <LeaderboardScreen />}
                {activeTab === 'achievements' && <AchievementsScreen />}
                {activeTab === 'store' && <StoreScreen />}
                {activeTab === 'profile' && <ProfileScreen />}
                {activeTab === 'settings' && <SettingsScreen />}
              </motion.main>
            </AnimatePresence>
            <BottomNav />
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog />
      <OfflineIndicator />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-[70] max-w-[92vw] text-center px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold shadow-xl pointer-events-none animate-arcade-pop ${
            activeGameId ? 'bottom-6' : 'bottom-20 md:bottom-6'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ArcadeBoxShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
