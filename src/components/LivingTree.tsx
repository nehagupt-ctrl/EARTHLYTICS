import type { TreeBloomState } from '../lib/livingCampus';

interface LivingTreeProps {
  state: TreeBloomState;
  size?: number;
  className?: string;
  label?: string;
  /** Slight visual variety between trees */
  variant?: 'jacaranda' | 'rain' | 'neem';
}

const PALETTES: Record<
  TreeBloomState,
  {
    trunk: string;
    trunkDark: string;
    soil: string;
    leafDark: string;
    leafMid: string;
    leafLight: string;
    accent: string;
    accentAlt: string;
    droop?: boolean;
  }
> = {
  blooming: {
    trunk: '#6e4526',
    trunkDark: '#472a14',
    soil: '#3d6e35',
    leafDark: '#166534',
    leafMid: '#22c55e',
    leafLight: '#86efac',
    accent: '#f472b6', // pink blossom
    accentAlt: '#fef08a', // sunlit pollen/gold blossom
  },
  healthy: {
    trunk: '#6e4526',
    trunkDark: '#472a14',
    soil: '#4b783c',
    leafDark: '#14532d',
    leafMid: '#2ea043',
    leafLight: '#86efac',
    accent: '#4ade80',
    accentAlt: '#bbf7d0',
  },
  stressed: {
    trunk: '#684729',
    trunkDark: '#432c16',
    soil: '#82733c',
    leafDark: '#713f12',
    leafMid: '#ca8a04',
    leafLight: '#facc15',
    accent: '#fb923c',
    accentAlt: '#fde047',
    droop: true,
  },
  wilting: {
    trunk: '#573c26',
    trunkDark: '#362314',
    soil: '#785a3a',
    leafDark: '#452b16',
    leafMid: '#7c5329',
    leafLight: '#a17342',
    accent: '#b45309',
    accentAlt: '#dc2626',
    droop: true,
  },
};

/**
 * Crisp 16x18 pixel-art Living Campus tree that visibly blooms, thrives,
 * yellows when stressed, or wilts with bare branches & fallen leaves based
 * on a building's live sustainability health score.
 */
export function LivingTree({
  state,
  size = 34,
  className = '',
  label,
  variant = 'neem',
}: LivingTreeProps) {
  const base = PALETTES[state];
  const bloomColor =
    state === 'blooming'
      ? variant === 'jacaranda'
        ? '#c084fc'
        : variant === 'rain'
          ? '#fb7185'
          : base.accent
      : base.accent;
  const bloomAlt =
    state === 'blooming'
      ? variant === 'jacaranda'
        ? '#e9d5ff'
        : base.accentAlt
      : base.accentAlt;

  return (
    <svg
      width={size}
      height={Math.round(size * 1.12)}
      viewBox="0 0 16 18"
      shapeRendering="crispEdges"
      role="img"
      aria-label={label || `Campus tree (${state})`}
      className={`pixelated shrink-0 ${className}`}
    >
      {/* Ground grass/soil mound */}
      <rect x="4" y="16" width="8" height="2" fill="rgba(16,32,26,0.38)" />
      <rect x="5" y="15" width="6" height="2" fill={base.soil} />

      {/* Trunk & root flare */}
      <rect x="7" y="9" width="2" height="7" fill={base.trunk} />
      <rect x="7" y="9" width="1" height="7" fill={base.trunkDark} />
      <rect x="6" y="15" width="1" height="1" fill={base.trunkDark} />
      <rect x="9" y="15" width="1" height="1" fill={base.trunk} />

      {state === 'wilting' ? (
        <>
          {/* Sparse bare drooping branches */}
          <rect x="5" y="9" width="2" height="1" fill={base.trunkDark} />
          <rect x="4" y="10" width="1" height="2" fill={base.trunkDark} />
          <rect x="9" y="8" width="2" height="1" fill={base.trunk} />
          <rect x="11" y="9" width="1" height="2" fill={base.trunk} />
          <rect x="6" y="7" width="4" height="1" fill={base.trunkDark} />
          {/* Dry sparse foliage tufts drooping downward */}
          <rect x="4" y="7" width="3" height="2" fill={base.leafDark} />
          <rect x="9" y="6" width="3" height="2" fill={base.leafDark} />
          <rect x="6" y="5" width="4" height="2" fill={base.leafMid} />
          <rect x="3" y="10" width="2" height="2" fill={base.leafMid} />
          <rect x="11" y="10" width="2" height="2" fill={base.leafLight} />
          <rect x="7" y="4" width="2" height="1" fill={base.leafLight} />
          {/* Fallen dry leaves on ground */}
          <rect x="2" y="16" width="2" height="1" fill={base.accent} />
          <rect x="11" y="16" width="2" height="1" fill={base.leafLight} />
          <rect x="4" y="14" width="1" height="1" fill={base.leafMid} />
          <rect x="12" y="13" width="1" height="1" fill={base.accent} />
        </>
      ) : state === 'stressed' ? (
        <>
          {/* Slightly drooping yellowing crown */}
          <rect x="3" y="7" width="10" height="4" fill={base.leafDark} />
          <rect x="4" y="4" width="8" height="4" fill={base.leafDark} />
          <rect x="2" y="9" width="2" height="3" fill={base.leafMid} />
          <rect x="12" y="9" width="2" height="3" fill={base.leafMid} />
          <rect x="4" y="5" width="8" height="4" fill={base.leafMid} />
          <rect x="5" y="3" width="6" height="2" fill={base.leafMid} />
          <rect x="5" y="4" width="4" height="2" fill={base.leafLight} />
          <rect x="8" y="6" width="3" height="2" fill={base.leafLight} />
          {/* Few amber drooping leaves */}
          <rect x="3" y="10" width="1" height="1" fill={base.accent} />
          <rect x="12" y="13" width="1" height="1" fill={base.accent} />
          <rect x="3" y="16" width="1" height="1" fill={base.leafLight} />
          <rect x="11" y="16" width="1" height="1" fill={base.accent} />
        </>
      ) : (
        <>
          {/* Lush rounded canopy (Healthy or Blooming) */}
          <rect x="3" y="5" width="10" height="5" fill={base.leafDark} />
          <rect x="2" y="6" width="12" height="4" fill={base.leafDark} />
          <rect x="4" y="2" width="8" height="4" fill={base.leafDark} />
          <rect x="3" y="5" width="10" height="4" fill={base.leafMid} />
          <rect x="5" y="2" width="6" height="3" fill={base.leafMid} />
          {/* Sunlit upper crown highlights */}
          <rect x="4" y="4" width="4" height="2" fill={base.leafLight} />
          <rect x="6" y="2" width="3" height="1" fill={base.leafLight} />
          <rect x="9" y="5" width="3" height="2" fill={base.leafLight} />

          {/* Blooming flowers & drifting petals */}
          {state === 'blooming' ? (
            <>
              <rect x="3" y="5" width="2" height="2" fill={bloomColor} />
              <rect x="4" y="5" width="1" height="1" fill={bloomAlt} />
              <rect x="7" y="2" width="2" height="2" fill={bloomColor} />
              <rect x="8" y="2" width="1" height="1" fill={bloomAlt} />
              <rect x="10" y="4" width="2" height="2" fill={bloomColor} />
              <rect x="11" y="4" width="1" height="1" fill={bloomAlt} />
              <rect x="6" y="7" width="2" height="1" fill={bloomAlt} />
              <rect x="11" y="7" width="2" height="1" fill={bloomColor} />
              <rect x="3" y="8" width="1" height="1" fill={bloomAlt} />
              {/* Tiny floating petals around tree */}
              <rect x="1" y="4" width="1" height="1" fill={bloomColor} />
              <rect x="14" y="5" width="1" height="1" fill={bloomAlt} />
              <rect x="2" y="13" width="1" height="1" fill={bloomColor} />
              <rect x="13" y="12" width="1" height="1" fill={bloomAlt} />
            </>
          ) : (
            <>
              <rect x="5" y="6" width="1" height="1" fill={bloomAlt} />
              <rect x="10" y="6" width="1" height="1" fill={bloomAlt} />
            </>
          )}
        </>
      )}
    </svg>
  );
}
