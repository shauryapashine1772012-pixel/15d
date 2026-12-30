import type { CoverMotif } from '../types/audio';

interface CoverArtProps {
  motif: CoverMotif;
  title: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CoverArtProps['size']>, string> = {
  sm: 'w-10 h-10 rounded-xl',
  md: 'w-12 h-12 rounded-xl',
  lg: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl',
  xl: 'w-28 h-28 sm:w-36 sm:h-36 rounded-2xl shadow-lg shadow-[#2563EB]/12',
};

export function CoverArt({ motif, title, size = 'md', className = '' }: CoverArtProps) {
  const initials = title
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#EEF3FE] ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      {motif === 'monsoon' && (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="cg-monsoon" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#DBEAFE" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#cg-monsoon)" />
          <circle cx="68" cy="48" r="18" fill="#FFFFFF" fillOpacity="0.24" />
          <circle cx="34" cy="60" r="12" fill="#93C5FD" fillOpacity="0.38" />
          <circle cx="54" cy="54" r="6" fill="#FFFFFF" fillOpacity="0.65" />
          <g stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round">
            <line x1="20" y1="12" x2="15" y2="34" />
            <line x1="40" y1="20" x2="34" y2="46" />
            <line x1="60" y1="8" x2="54" y2="32" />
            <line x1="80" y1="18" x2="74" y2="44" />
            <line x1="30" y1="68" x2="25" y2="90" />
            <line x1="68" y1="66" x2="63" y2="92" />
          </g>
        </svg>
      )}

      {motif === 'raga' && (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="cg-raga" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EDE9FE" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#cg-raga)" />
          <path
            d="M28 100 V54 A22 22 0 0 1 72 54 V100 Z"
            fill="#FFFFFF"
            fillOpacity="0.18"
            stroke="#FFFFFF"
            strokeOpacity="0.65"
            strokeWidth="1.6"
          />
          <circle cx="50" cy="64" r="7" fill="#FFFFFF" fillOpacity="0.88" />
          <line x1="16" y1="84" x2="84" y2="84" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.2" />
        </svg>
      )}

      {motif === 'orbital' && (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="cg-orb" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#cg-orb)" />
          <g fill="none" strokeLinecap="round">
            <ellipse cx="50" cy="52" rx="38" ry="20" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="2.5" />
            <ellipse cx="50" cy="52" rx="26" ry="13" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" />
            <ellipse cx="50" cy="52" rx="14" ry="7" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="2.2" />
          </g>
          <circle cx="76" cy="48" r="4" fill="#FFFFFF" />
        </svg>
      )}

      {motif === 'horizon' && (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="cg-hor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E0E7FF" />
              <stop offset="50%" stopColor="#60A5FA" />
              <stop offset="54%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#cg-hor)" />
          <g stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2">
            <line x1="20" y1="64" x2="80" y2="64" />
            <line x1="28" y1="73" x2="72" y2="73" />
            <line x1="36" y1="82" x2="64" y2="82" />
          </g>
        </svg>
      )}

      {motif === 'analog' && (
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="cg-ana" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill="url(#cg-ana)" />
          <circle cx="40" cy="54" r="24" fill="#FFFFFF" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.8" />
          <line x1="40" y1="54" x2="52" y2="41" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="69" y="28" width="14" height="48" rx="7" fill="#FFFFFF" fillOpacity="0.26" />
          <ellipse cx="76" cy="58" rx="4.5" ry="10" fill="#93C5FD" />
        </svg>
      )}

      {motif === 'upload' && (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#2563EB] to-[#60A5FA]">
          <span className="font-display font-semibold tracking-tight text-white text-sm">
            {initials || 'AU'}
          </span>
        </div>
      )}
    </div>
  );
}
