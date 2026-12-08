import { Gamepad2, Globe, Home, Settings, ShoppingBag, Trophy, User, Users } from 'lucide-react';
import { MainTab } from '../../types';

interface AnimatedTabIconProps {
  tab: MainTab;
  active: boolean;
  clickNonce: number;
  size?: number;
  strokeWidth?: number;
}

export function AnimatedTabIcon({
  tab,
  active,
  clickNonce,
  size = 20,
  strokeWidth = 2,
}: AnimatedTabIconProps) {
  const animKey = active ? `${tab}-${clickNonce}` : tab;

  if (tab === 'tournament') {
    return (
      <span
        key={animKey}
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="overflow-visible"
        >
          {/* Left sword blade + hilt */}
          <g className={active ? 'animate-sword-left' : undefined}>
            <path d="M5 19L18.5 5.5" />
            <path d="M14.5 5.5H18.5V9.5" />
            <path d="M4 15.5L8.5 20" />
            <path d="M3.5 20.5L6.2 17.8" />
          </g>
          {/* Right sword blade + hilt */}
          <g className={active ? 'animate-sword-right' : undefined}>
            <path d="M19 19L5.5 5.5" />
            <path d="M9.5 5.5H5.5V9.5" />
            <path d="M20 15.5L15.5 20" />
            <path d="M20.5 20.5L17.8 17.8" />
          </g>
          {/* Clash impact spark at crossing center */}
          {active && (
            <g className="animate-sword-spark text-amber-400" stroke="currentColor" strokeWidth="1.9">
              <path d="M12 3.2V6.2" />
              <path d="M12 17.8V20.5" />
              <path d="M4.5 12H7.2" />
              <path d="M16.8 12H19.5" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity="0.65" />
            </g>
          )}
        </svg>
      </span>
    );
  }

  const animClass = active
    ? tab === 'home'
      ? 'animate-tab-home'
      : tab === 'games'
        ? 'animate-tab-games'
        : tab === 'lobby'
          ? 'animate-tab-lobby'
          : tab === 'leaderboard'
            ? 'animate-tab-global'
            : tab === 'store'
              ? 'animate-tab-store'
              : tab === 'achievements'
                ? 'animate-tab-awards'
                : tab === 'profile'
                  ? 'animate-tab-profile'
                  : 'animate-tab-settings'
    : '';

  const Icon =
    tab === 'home'
      ? Home
      : tab === 'games'
        ? Gamepad2
        : tab === 'lobby'
          ? Users
          : tab === 'leaderboard'
            ? Globe
            : tab === 'store'
              ? ShoppingBag
              : tab === 'achievements'
                ? Trophy
                : tab === 'profile'
                  ? User
                  : Settings;

  return (
    <span
      key={animKey}
      className={`inline-flex items-center justify-center shrink-0 ${animClass}`}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size, height: size }} strokeWidth={strokeWidth} />
    </span>
  );
}
