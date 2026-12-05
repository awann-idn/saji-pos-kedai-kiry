import React from 'react';

export const PosHeroIllustration: React.FC<{ className?: string }> = ({ className = 'w-full h-36' }) => (
  <svg viewBox="0 0 360 200" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
    <path
      d="M74 44C66 44 60 38.5 60 31.5C60 25.3 64.7 20.1 70.8 19.2C73.2 12.6 79.6 8 87 8C96.4 8 104 15.6 104 25C104 25.4 104 25.8 103.9 26.2C108.5 27.6 112 31.9 112 37C112 40.9 108.9 44 105 44H74Z"
      stroke="var(--text-main)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M112 34H152V56" stroke="var(--accent-warm)" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
    <circle cx="152" cy="56" r="3" fill="var(--accent-cta)" />

    <path
      d="M126 68L228 48L244 118L142 138L126 68Z"
      fill="var(--bg-card)"
      stroke="var(--text-main)"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M136 80L220 63" stroke="var(--accent-warm)" strokeWidth="2" strokeLinecap="round" />
    <rect x="145" y="88" width="22" height="16" rx="3" transform="rotate(-11 145 88)" fill="var(--accent-warm)" fillOpacity="0.25" stroke="var(--accent-warm)" strokeWidth="1.5" />
    <rect x="174" y="82" width="22" height="16" rx="3" transform="rotate(-11 174 82)" fill="var(--accent-cta)" fillOpacity="0.25" stroke="var(--accent-cta)" strokeWidth="1.5" />
    <rect x="203" y="76" width="18" height="32" rx="3" transform="rotate(-11 203 76)" stroke="var(--text-main)" strokeWidth="1.5" />

    <path
      d="M112 152L218 130L264 152L158 176L112 152Z"
      fill="var(--bg-elevated)"
      stroke="var(--text-main)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M112 152V168L158 190L264 166V152"
      stroke="var(--text-main)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M172 174L204 167" stroke="var(--accent-cta)" strokeWidth="2.5" strokeLinecap="round" />

    <path
      d="M254 96L294 86C296 105 288 122 302 136L262 146C250 132 256 114 254 96Z"
      fill="var(--bg-card)"
      stroke="var(--text-main)"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M264 106L284 101M265 117L282 113M267 128L286 123" stroke="var(--accent-warm)" strokeWidth="1.8" strokeLinecap="round" />

    <path d="M68 122H94L90 156H72L68 122Z" fill="var(--bg-card)" stroke="var(--text-main)" strokeWidth="2" strokeLinejoin="round" />
    <path d="M65 122H97" stroke="var(--accent-cta)" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M77 108C77 103 82 103 82 98M85 110C85 105 90 105 90 100" stroke="var(--accent-warm)" strokeWidth="1.6" strokeLinecap="round" />

    <circle cx="286" cy="54" r="4" stroke="var(--accent-warm)" strokeWidth="1.8" />
    <circle cx="52" cy="90" r="3" stroke="var(--accent-cta)" strokeWidth="1.8" />
  </svg>
);

export const EmptyCartIllustration: React.FC<{ className?: string }> = ({ className = 'w-28 h-24' }) => (
  <svg viewBox="0 0 160 130" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M34 46L80 28L126 46L80 64L34 46Z" fill="var(--bg-card)" stroke="var(--text-main)" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M34 46V84L80 102V64" fill="var(--bg-elevated)" stroke="var(--text-main)" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M126 46V84L80 102" stroke="var(--text-main)" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M56 37L102 55" stroke="var(--accent-warm)" strokeWidth="1.6" strokeDasharray="3 3" strokeLinecap="round" />
    <circle cx="122" cy="28" r="10" fill="var(--accent-cta)" fillOpacity="0.2" stroke="var(--accent-cta)" strokeWidth="1.8" />
    <path d="M122 23V33M117 28H127" stroke="var(--accent-cta)" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const KitchenReadyIllustration: React.FC<{ className?: string }> = ({ className = 'w-36 h-28' }) => (
  <svg viewBox="0 0 180 130" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
    <path d="M40 86C40 60 62 42 90 42C118 42 140 60 140 86H40Z" fill="var(--bg-card)" stroke="var(--text-main)" strokeWidth="2" strokeLinejoin="round" />
    <path d="M30 86H150" stroke="var(--accent-warm)" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="90" cy="36" r="5" stroke="var(--accent-cta)" strokeWidth="2" />
    <path d="M62 24C62 18 68 18 68 12M114 24C114 18 120 18 120 12" stroke="var(--accent-warm)" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="136" cy="40" r="11" fill="#22C55E" fillOpacity="0.2" stroke="#22C55E" strokeWidth="1.8" />
    <path d="M131 40L134.5 43.5L141 36.5" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CustomerLoyaltyIllustration: React.FC<{ className?: string }> = ({ className = 'w-32 h-24' }) => (
  <svg viewBox="0 0 160 120" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
    <rect x="28" y="34" width="88" height="56" rx="10" transform="rotate(-6 28 34)" fill="var(--bg-card)" stroke="var(--text-main)" strokeWidth="1.8" />
    <circle cx="54" cy="58" r="10" stroke="var(--accent-warm)" strokeWidth="1.8" />
    <path d="M74 52H102M74 62H94" stroke="var(--text-main)" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="124" cy="32" r="8" stroke="var(--accent-cta)" strokeWidth="1.8" />
  </svg>
);
