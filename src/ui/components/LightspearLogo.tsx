import React from "react";

export interface LightspearLogoProps {
  size?: number;
  className?: string;
}

export const LightspearLogo = React.memo(function LightspearLogo({
  size = 24,
  className,
}: LightspearLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ls-logo-bg" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="55%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#0ea5e9" />
        </linearGradient>
        <linearGradient id="ls-logo-beam" x1="7" y1="25" x2="26" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.4" />
          <stop offset="55%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="29" height="29" rx="7.5" fill="url(#ls-logo-bg)" />
      <path
        d="M6.5 22.5C11.2 14.5 15.8 20.5 25.5 11.5"
        stroke="#ffffff"
        strokeOpacity="0.3"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M8 24L23.5 8.5"
        stroke="url(#ls-logo-beam)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M25.5 6.5L21.5 15.8L19.4 12.6L16.2 10.5L25.5 6.5Z" fill="#ffffff" />
      <circle cx="8.5" cy="23.5" r="2.1" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
});
