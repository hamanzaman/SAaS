interface BrandLogoProps {
  logoDataUrl?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-11 w-11 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
};

export function BrandLogo({
  logoDataUrl,
  alt = 'Expert Digital',
  size = 'sm',
  className = '',
}: BrandLogoProps) {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt={alt}
        className={`shrink-0 border border-slate-200 object-cover dark:border-slate-700 ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden shadow-sm ring-1 ring-white/10 ${SIZE_CLASSES[size]} ${className}`}
      aria-label={alt}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        role="img"
        aria-label={alt}
      >
        <defs>
          <radialGradient id="edBgGlow" cx="12%" cy="88%" r="95%" fx="10%" fy="90%">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="28%" stopColor="#2563eb" />
            <stop offset="58%" stopColor="#0f1b5c" />
            <stop offset="88%" stopColor="#030712" />
            <stop offset="100%" stopColor="#020308" />
          </radialGradient>
          <linearGradient id="edWaveFade" x1="25%" y1="50%" x2="72%" y2="28%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="55%" stopColor="#e2e8f0" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#f8fafc" stopOpacity="1" />
          </linearGradient>
          <linearGradient id="edBarSolid" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
        </defs>

        {/* Deep electric blue to obsidian gradient background */}
        <rect width="100" height="100" fill="url(#edBgGlow)" />

        {/* Dynamic flowing horizontal wave "E" bars */}
        {/* 1. Top outer wave bar */}
        <path
          d="M 22 39 C 38 39, 44 21, 61 21 L 79 21"
          stroke="url(#edBarSolid)"
          strokeWidth="9"
          strokeLinecap="butt"
        />

        {/* 2. Upper inner wave bar (fading out of center spine) */}
        <path
          d="M 26 51 C 40 51, 46 34, 61 34 L 71 34"
          stroke="url(#edWaveFade)"
          strokeWidth="9"
          strokeLinecap="butt"
        />

        {/* 3. Lower inner wave bar */}
        <path
          d="M 22 51 C 38 51, 44 66, 61 66 L 71 66"
          stroke="url(#edBarSolid)"
          strokeWidth="9"
          strokeLinecap="butt"
        />

        {/* 4. Bottom outer wave bar */}
        <path
          d="M 22 63 C 38 63, 44 79, 61 79 L 79 79"
          stroke="url(#edBarSolid)"
          strokeWidth="9"
          strokeLinecap="butt"
        />
      </svg>
    </div>
  );
}
