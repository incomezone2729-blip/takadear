import React from 'react';

interface InstagramLogoProps {
  className?: string;
}

export const InstagramLogo: React.FC<InstagramLogoProps> = ({ className = 'w-6 h-6' }) => {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="32" x2="32" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="45%" stopColor="#DD2A7B" />
          <stop offset="78%" stopColor="#8134AF" />
          <stop offset="100%" stopColor="#515BD4" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill={`url(#${gradId})`} />
      <rect
        x="8"
        y="8"
        width="20"
        height="20"
        rx="6"
        stroke="#FFFFFF"
        strokeWidth="2.4"
      />
      <circle cx="18" cy="18" r="4.6" stroke="#FFFFFF" strokeWidth="2.4" />
      <circle cx="24" cy="12" r="1.5" fill="#FFFFFF" />
    </svg>
  );
};
