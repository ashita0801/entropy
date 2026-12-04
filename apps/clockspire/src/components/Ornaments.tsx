import { ENTROPY_PALETTE as P } from './characters/entropyTheme';

/**
 * Decorative antique-gold ornaments. They carry no information, so they are
 * hidden from assistive technology. They are not character art.
 */
export function GoldDivider({ className }: { readonly className?: string }) {
  return (
    <svg
      className={['ornament', 'gold-divider', className ?? ''].filter(Boolean).join(' ')}
      viewBox="0 0 240 16"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke={P.antiqueGold} strokeLinecap="round">
        <path d="M4 8 H96" strokeOpacity="0.55" />
        <path d="M144 8 H236" strokeOpacity="0.55" />
        <path d="M100 8 Q110 1 120 8 Q130 15 140 8" strokeWidth="1.2" />
        <path d="M100 8 Q110 15 120 8 Q130 1 140 8" strokeWidth="1.2" strokeOpacity="0.7" />
      </g>
      <circle cx="120" cy="8" r="2.2" fill={P.nyxaraViolet} />
      <circle cx="4" cy="8" r="1.4" fill={P.antiqueGold} />
      <circle cx="236" cy="8" r="1.4" fill={P.antiqueGold} />
    </svg>
  );
}

/** A filigree corner; rotate with CSS for the other corners. */
export function GoldCorner({ className }: { readonly className?: string }) {
  return (
    <svg
      className={['ornament', 'gold-corner', className ?? ''].filter(Boolean).join(' ')}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke={P.antiqueGold} strokeLinecap="round">
        <path d="M2 46 V10 Q2 2 10 2 H46" strokeWidth="1.2" />
        <path d="M8 46 V16 Q8 8 16 8 H46" strokeOpacity="0.45" />
        <path d="M2 18 Q14 18 14 6" strokeOpacity="0.6" />
      </g>
      <circle cx="10" cy="10" r="1.8" fill={P.nyxaraViolet} fillOpacity="0.8" />
    </svg>
  );
}
