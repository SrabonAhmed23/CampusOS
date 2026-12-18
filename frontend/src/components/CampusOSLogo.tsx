export default function CampusOSLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="CampusOS Logo"
    >
      <defs>
        <linearGradient id="cosGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#cosGrad)" />
      {/* Stylized hexagonal OS core + academic chevron */}
      <path
        d="M24 10L36 16.5V31.5L24 38L12 31.5V16.5L24 10Z"
        stroke="#04101C"
        strokeWidth="2.6"
        fill="rgba(4, 16, 28, 0.18)"
      />
      <path
        d="M17 21.5L24 17.5L31 21.5L24 25.5L17 21.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M19.5 24.5V29C19.5 30.2 21.5 31.5 24 31.5C26.5 31.5 28.5 30.2 28.5 29V24.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}