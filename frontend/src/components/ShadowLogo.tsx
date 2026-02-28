import React, { useId } from 'react';

interface ShadowLogoProps {
  size?: number;
  className?: string;
}

export function ShadowLogo({ size = 32, className = '' }: ShadowLogoProps) {
  const uid = useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      role="img"
      aria-label="ShadowLend"
    >
      <defs>
        <linearGradient id={`${uid}mg`} x1="6" y1="4" x2="42" y2="47" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7C3AFF" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id={`${uid}eg`} x1="12" y1="17" x2="36" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C4B5FD" />
          <stop offset="0.4" stopColor="#7C3AFF" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <filter id={`${uid}glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer aura */}
      <path
        d="M24 2C12 2,2 12,2 24C2 36,12 46,24 46C36 46,46 36,46 24C46 12,36 2,24 2Z"
        fill={`url(#${uid}mg)`}
        opacity="0.08"
      />

      {/* Hood / mask shape */}
      <path
        d="M24 4C16 4,8 12,8 22C8 32,14 42,20 45L24 47L28 45C34 42,40 32,40 22C40 12,32 4,24 4Z"
        fill={`url(#${uid}mg)`}
        opacity="0.2"
        stroke={`url(#${uid}mg)`}
        strokeWidth="0.5"
        strokeOpacity="0.35"
      />

      {/* Inner face plane */}
      <path
        d="M24 7C17 7,11 13,11 22C11 29,15 38,21 42L24 44L27 42C33 38,37 29,37 22C37 13,31 7,24 7Z"
        fill={`url(#${uid}mg)`}
        opacity="0.1"
      />

      {/* Left eye */}
      <path
        d="M12 23L21 17L22.5 25.5L13.5 27.5Z"
        fill={`url(#${uid}eg)`}
        filter={`url(#${uid}glow)`}
      />

      {/* Right eye */}
      <path
        d="M36 23L27 17L25.5 25.5L34.5 27.5Z"
        fill={`url(#${uid}eg)`}
        filter={`url(#${uid}glow)`}
      />

      {/* Nose ridge */}
      <path
        d="M23.5 25L24.5 25L24 33Z"
        fill={`url(#${uid}mg)`}
        opacity="0.18"
      />

      {/* Mouth hint */}
      <path
        d="M20 36Q24 38.5,28 36"
        stroke={`url(#${uid}mg)`}
        strokeWidth="0.7"
        strokeOpacity="0.15"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
