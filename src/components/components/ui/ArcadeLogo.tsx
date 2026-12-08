import { useId } from 'react';

export function ArcadeLogo({ size = 34 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const bgId = `ab-bg-${uid}`;
  const topId = `ab-top-${uid}`;
  const shineId = `ab-shine-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="6" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={topId} x1="24" y1="4" x2="24" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={shineId} x1="8" y1="8" x2="38" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer ArcadeBox chassis */}
      <rect x="3" y="4" width="42" height="40" rx="12" fill={`url(#${bgId})`} />
      <rect x="3" y="4" width="42" height="40" rx="12" fill={`url(#${shineId})`} />
      <rect
        x="3.75"
        y="4.75"
        width="40.5"
        height="38.5"
        rx="11.25"
        stroke="#93C5FD"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />

      {/* Top cartridge / cabinet crown accent */}
      <path
        d="M15 4H33L31.2 9.5C30.9 10.4 30.1 11 29.1 11H18.9C17.9 11 17.1 10.4 16.8 9.5L15 4Z"
        fill={`url(#${topId})`}
        fillOpacity="0.85"
      />
      <rect x="20" y="6.5" width="8" height="2" rx="1" fill="#DBEAFE" fillOpacity="0.7" />

      {/* Inner dark console screen / face */}
      <rect
        x="8"
        y="14"
        width="32"
        height="24"
        rx="7.5"
        fill="#070D1F"
        fillOpacity="0.92"
        stroke="#60A5FA"
        strokeOpacity="0.3"
        strokeWidth="1"
      />

      {/* Precision D-pad */}
      <path
        d="M15.2 21V24.2H12V27.4H15.2V30.6H18.4V27.4H21.6V24.2H18.4V21H15.2Z"
        fill="#F8FAFC"
      />

      {/* Electric blue & sky arcade buttons */}
      <circle cx="32.8" cy="22.8" r="2.4" fill="#38BDF8" />
      <circle cx="28.6" cy="27.4" r="2.4" fill="#F8FAFC" />
      <circle cx="35.4" cy="28.2" r="2.2" fill="#60A5FA" />
    </svg>
  );
}
