import { useState } from 'react';
import { CAMPUS_ASSETS } from '../data/assets';
import type { AvatarConfig, CampusBuilding } from '../types/earthlytics';

/**
 * Customizable 16x20 pixel-art SVG avatar for Eco Hub & Explorer Certificate
 */
export function PixelAvatarSVG({
  avatar,
  size = 96,
  className = '',
}: {
  avatar: AvatarConfig;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={Math.round(size * 1.25)}
      viewBox="0 0 16 20"
      className={`pixelated ${className}`}
      role="img"
      aria-label="Custom pixel campus explorer avatar"
      shapeRendering="crispEdges"
    >
      {/* Ground shadow */}
      <rect x="3" y="18" width="10" height="2" fill="rgba(16,32,26,0.22)" />

      {/* Backpack behind shoulders */}
      {avatar.accessory === 'backpack' && (
        <>
          <rect x="2" y="9" width="2" height="6" fill="#7c4a1d" />
          <rect x="12" y="9" width="2" height="6" fill="#7c4a1d" />
          <rect x="3" y="10" width="1" height="2" fill="#d99b26" />
        </>
      )}

      {/* Shoes */}
      <rect x="5" y="17" width="3" height="2" fill="#231f20" />
      <rect x="8" y="17" width="3" height="2" fill="#231f20" />

      {/* Trousers */}
      <rect x="5" y="14" width="6" height="3" fill="#1e3a8a" />
      <rect x="7" y="15" width="2" height="2" fill="#172554" />

      {/* Shirt / Outfit */}
      <rect x="4" y="9" width="8" height="5" fill={avatar.outfitColor} />
      <rect x="6" y="9" width="4" height="2" fill="#facc15" />
      <rect x="7" y="10" width="2" height="4" fill="rgba(255,255,255,0.2)" />

      {/* Arms */}
      <rect x="3" y="10" width="1" height="4" fill={avatar.skinTone} />
      <rect x="12" y="10" width="1" height="4" fill={avatar.skinTone} />

      {/* Eco tote bag */}
      {avatar.accessory === 'tote' && (
        <>
          <rect x="12" y="11" width="1" height="2" fill="#f6f8f5" />
          <rect x="11" y="13" width="4" height="4" fill="#d99b26" />
          <rect x="12" y="14" width="2" height="2" fill="#1b4d3a" />
        </>
      )}

      {/* Head */}
      <rect x="4" y="3" width="8" height="6" fill={avatar.skinTone} />
      {/* Hair */}
      <rect x="4" y="2" width="8" height="2" fill={avatar.hairColor} />
      <rect x="3" y="3" width="1" height="4" fill={avatar.hairColor} />
      <rect x="12" y="3" width="1" height="4" fill={avatar.hairColor} />
      {/* Eyes & smile */}
      <rect x="6" y="5" width="1" height="2" fill="#10201a" />
      <rect x="9" y="5" width="1" height="2" fill="#10201a" />
      <rect x="7" y="7" width="2" height="1" fill="#8b4d3d" />
      {/* Rosy cheeks */}
      <rect x="5" y="6" width="1" height="1" fill="rgba(218,100,90,0.45)" />
      <rect x="10" y="6" width="1" height="1" fill="rgba(218,100,90,0.45)" />

      {/* Leaf cap accessory */}
      {avatar.accessory === 'leaf_cap' && (
        <>
          <rect x="3" y="2" width="10" height="2" fill="#1b4d3a" />
          <rect x="4" y="1" width="8" height="1" fill="#2f7d57" />
          <rect x="10" y="3" width="4" height="1" fill="#1b4d3a" />
          <rect x="7" y="0" width="2" height="1" fill="#86efac" />
          <rect x="9" y="0" width="1" height="1" fill="#facc15" />
        </>
      )}
    </svg>
  );
}

/**
 * Eco Campus Guide mascot pixel SVG
 */
export function EcoMascotSVG({ size = 48, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={`pixelated ${className}`}
      shapeRendering="crispEdges"
      aria-label="Eco campus guide"
    >
      <rect x="4" y="14" width="8" height="2" fill="rgba(16,32,26,0.22)" />
      <rect x="6" y="1" width="3" height="2" fill="#4ade80" />
      <rect x="8" y="0" width="2" height="1" fill="#facc15" />
      <rect x="7" y="3" width="2" height="1" fill="#1b4d3a" />
      <rect x="4" y="4" width="8" height="6" fill="#2f7d57" />
      <rect x="5" y="5" width="6" height="4" fill="#d9f99d" />
      <rect x="6" y="6" width="1" height="2" fill="#10201a" />
      <rect x="9" y="6" width="1" height="2" fill="#10201a" />
      <rect x="7" y="8" width="2" height="1" fill="#1b4d3a" />
      <rect x="5" y="10" width="6" height="4" fill="#1b4d3a" />
      <rect x="6" y="11" width="4" height="2" fill="#facc15" />
      <rect x="3" y="10" width="2" height="2" fill="#4ade80" />
      <rect x="11" y="9" width="2" height="2" fill="#4ade80" />
    </svg>
  );
}

/**
 * Crisp pixel-art sprites for the 3 proposed sustainability concept stations
 */
export function ConceptKioskSprite({
  code,
  className = '',
}: {
  code: 'ENK' | 'WSK' | 'WTK' | string;
  className?: string;
}) {
  if (code === 'ENK') {
    return (
      <svg viewBox="0 0 64 48" className={`pixelated w-full h-full ${className}`} shapeRendering="crispEdges" role="img" aria-label="Energy Audit Kiosk Concept">
        <rect x="0" y="0" width="64" height="48" fill="#8fd3f4" />
        <rect x="0" y="30" width="64" height="18" fill="#4e9a51" />
        <rect x="4" y="32" width="56" height="12" fill="#5fae5a" />
        <rect x="6" y="29" width="52" height="2" fill="#d9e2dc" />
        {/* Support poles */}
        <rect x="16" y="20" width="3" height="17" fill="#334155" />
        <rect x="45" y="20" width="3" height="17" fill="#334155" />
        {/* Angled PV Canopy */}
        <rect x="10" y="11" width="44" height="9" fill="#1e3a8a" />
        <rect x="12" y="12" width="9" height="7" fill="#3b82f6" />
        <rect x="22" y="12" width="9" height="7" fill="#3b82f6" />
        <rect x="32" y="12" width="9" height="7" fill="#3b82f6" />
        <rect x="42" y="12" width="10" height="7" fill="#3b82f6" />
        <rect x="10" y="10" width="44" height="2" fill="#facc15" />
        {/* Inverter readout pedestal */}
        <rect x="26" y="24" width="12" height="13" fill="#f8fafc" />
        <rect x="28" y="26" width="8" height="5" fill="#10201a" />
        <rect x="29" y="27" width="4" height="2" fill="#4ade80" />
        <rect x="31" y="33" width="2" height="2" fill="#d99b26" />
        {/* Sun */}
        <rect x="52" y="4" width="6" height="6" fill="#facc15" />
      </svg>
    );
  }
  if (code === 'WTK') {
    return (
      <svg viewBox="0 0 64 48" className={`pixelated w-full h-full ${className}`} shapeRendering="crispEdges" role="img" aria-label="Water and Rainwater Harvesting Kiosk Concept">
        <rect x="0" y="0" width="64" height="48" fill="#a8e0f5" />
        <rect x="0" y="30" width="64" height="18" fill="#4e9a51" />
        {/* Catchment Canopy */}
        <rect x="10" y="12" width="32" height="4" fill="#145b68" />
        <rect x="12" y="10" width="28" height="3" fill="#1d8597" />
        <rect x="13" y="16" width="3" height="19" fill="#334155" />
        <rect x="36" y="16" width="3" height="19" fill="#334155" />
        {/* Downpipe */}
        <rect x="39" y="15" width="2" height="12" fill="#cbd5e1" />
        <rect x="41" y="25" width="4" height="2" fill="#cbd5e1" />
        {/* Blue Rainwater Tank */}
        <rect x="43" y="20" width="12" height="17" fill="#0284c7" />
        <rect x="44" y="21" width="4" height="15" fill="#38bdf8" />
        <rect x="42" y="19" width="14" height="2" fill="#0369a1" />
        {/* Reed-bed basin */}
        <rect x="16" y="32" width="20" height="7" fill="#78716c" />
        <rect x="18" y="34" width="16" height="4" fill="#0ea5e9" />
        <rect x="20" y="30" width="2" height="6" fill="#15803d" />
        <rect x="24" y="29" width="2" height="7" fill="#16a34a" />
        <rect x="30" y="30" width="2" height="6" fill="#15803d" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 48" className={`pixelated w-full h-full ${className}`} shapeRendering="crispEdges" role="img" aria-label="Waste and Bioenergy Kiosk Concept">
      <rect x="0" y="0" width="64" height="48" fill="#bae6fd" />
      <rect x="0" y="30" width="64" height="18" fill="#4e9a51" />
      {/* Green canopy */}
      <rect x="8" y="12" width="48" height="4" fill="#1b4d3a" />
      <rect x="10" y="10" width="44" height="3" fill="#2f7d57" />
      <rect x="11" y="16" width="3" height="19" fill="#52525b" />
      <rect x="50" y="16" width="3" height="19" fill="#52525b" />
      {/* 4 Color-coded sorting bins */}
      <rect x="16" y="26" width="6" height="10" fill="#16a34a" />
      <rect x="23" y="26" width="6" height="10" fill="#2563eb" />
      <rect x="30" y="26" width="6" height="10" fill="#eab308" />
      <rect x="37" y="26" width="6" height="10" fill="#dc2626" />
      <rect x="16" y="25" width="6" height="2" fill="#14532d" />
      <rect x="23" y="25" width="6" height="2" fill="#1e3a8a" />
      <rect x="30" y="25" width="6" height="2" fill="#a16207" />
      <rect x="37" y="25" width="6" height="2" fill="#7f1d1d" />
      {/* Compost drum */}
      <rect x="44" y="27" width="8" height="7" fill="#78350f" />
      <rect x="45" y="28" width="6" height="2" fill="#b45309" />
      <rect x="45" y="34" width="2" height="4" fill="#334155" />
      <rect x="49" y="34" width="2" height="4" fill="#334155" />
    </svg>
  );
}

/**
 * Distinct crisp pixel-art architectural SVG portraits for Ratnam Theatre & The Hideout Café
 */
function RatnamPortraitSVG() {
  return (
    <svg viewBox="0 0 120 90" className="pixelated w-full h-full object-cover" shapeRendering="crispEdges" role="img" aria-label="Ratnam Open-Air Theatre pixel portrait">
      <rect x="0" y="0" width="120" height="42" fill="#6cc4ee" />
      <rect x="12" y="8" width="18" height="5" fill="#fff" />
      <rect x="16" y="5" width="10" height="4" fill="#fff" />
      <rect x="86" y="12" width="22" height="5" fill="#fff" />
      <rect x="92" y="9" width="11" height="4" fill="#fff" />
      <rect x="0" y="38" width="120" height="52" fill="#5da64e" />
      {/* Distant campus treeline */}
      <rect x="0" y="28" width="120" height="12" fill="#2d6a3e" />
      <rect x="8" y="22" width="14" height="14" fill="#3b8249" />
      <rect x="94" y="20" width="18" height="16" fill="#3b8249" />
      {/* Semicircular stepped stone amphitheatre */}
      <rect x="18" y="36" width="84" height="8" fill="#d6c5a3" />
      <rect x="22" y="42" width="76" height="8" fill="#c3ae87" />
      <rect x="26" y="48" width="68" height="8" fill="#d6c5a3" />
      <rect x="30" y="54" width="60" height="8" fill="#b49c73" />
      <rect x="36" y="60" width="48" height="8" fill="#d6c5a3" />
      {/* Stage circle */}
      <rect x="44" y="68" width="32" height="10" fill="#e6d6b8" />
      <rect x="48" y="70" width="24" height="6" fill="#c7b28e" />
      {/* Royal blue & gold accent bollards */}
      <rect x="14" y="38" width="3" height="12" fill="#1e3a8a" />
      <rect x="14" y="37" width="3" height="2" fill="#facc15" />
      <rect x="103" y="38" width="3" height="12" fill="#1e3a8a" />
      <rect x="103" y="37" width="3" height="2" fill="#facc15" />
      {/* Palm trees */}
      <rect x="7" y="26" width="3" height="30" fill="#7c4a1d" />
      <rect x="2" y="22" width="14" height="4" fill="#1b4d3a" />
      <rect x="4" y="20" width="10" height="3" fill="#4e9a51" />
      <rect x="110" y="26" width="3" height="30" fill="#7c4a1d" />
      <rect x="104" y="22" width="14" height="4" fill="#1b4d3a" />
      <rect x="106" y="20" width="10" height="3" fill="#4e9a51" />
    </svg>
  );
}

function HideoutCafePortraitSVG() {
  return (
    <svg viewBox="0 0 120 90" className="pixelated w-full h-full object-cover" shapeRendering="crispEdges" role="img" aria-label="The Hideout Cafe pixel portrait">
      <rect x="0" y="0" width="120" height="46" fill="#7fd0f7" />
      <rect x="16" y="10" width="18" height="4" fill="#fff" />
      <rect x="82" y="14" width="22" height="5" fill="#fff" />
      <rect x="0" y="44" width="120" height="46" fill="#5fae5a" />
      {/* Wooden raised deck */}
      <rect x="12" y="58" width="96" height="22" fill="#8b5a2b" />
      <rect x="12" y="58" width="96" height="3" fill="#b47b44" />
      {/* Red roof */}
      <polygon points="22,42 60,18 98,42" fill="#a63d32" />
      <polygon points="28,42 60,22 92,42" fill="#c04b3e" />
      {/* Glass and timber facade */}
      <rect x="28" y="42" width="64" height="20" fill="#6b4226" />
      <rect x="32" y="45" width="18" height="14" fill="#7dd3fc" />
      <rect x="53" y="45" width="14" height="17" fill="#fde68a" />
      <rect x="70" y="45" width="18" height="14" fill="#7dd3fc" />
      {/* Patio umbrellas */}
      <rect x="22" y="58" width="2" height="12" fill="#334155" />
      <rect x="15" y="54" width="16" height="4" fill="#1e3a8a" />
      <rect x="19" y="54" width="4" height="4" fill="#facc15" />
      <rect x="94" y="58" width="2" height="12" fill="#334155" />
      <rect x="87" y="54" width="16" height="4" fill="#a63d32" />
      <rect x="91" y="54" width="4" height="4" fill="#fff" />
    </svg>
  );
}

/**
 * Framed architectural portrait matcher for BuildingTerminal popups
 */
export function BuildingPortrait({
  building,
  className = '',
}: {
  building: CampusBuilding;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (building.isConcept) {
    return (
      <div className={`relative overflow-hidden bg-[#10201a] ${className}`}>
        <ConceptKioskSprite code={building.code} />
      </div>
    );
  }

  if (building.code === 'RAT') {
    return (
      <div className={`relative overflow-hidden bg-[#10201a] ${className}`}>
        <RatnamPortraitSVG />
      </div>
    );
  }

  if (building.code === 'CAF') {
    return (
      <div className={`relative overflow-hidden bg-[#10201a] ${className}`}>
        <HideoutCafePortraitSVG />
      </div>
    );
  }

  const generatedPortrait = CAMPUS_ASSETS.portraits[building.code];
  if (generatedPortrait && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-gradient-to-br from-[#1b4d3a] to-[#10201a] ${className}`}>
        <img
          src={generatedPortrait}
          alt={building.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover pixelated"
        />
      </div>
    );
  }

  if (building.mapCrop && !imgFailed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#2b5b3c] pixelated ${className}`}
        role="img"
        aria-label={`${building.name} aerial pixel map view`}
        style={{
          backgroundImage: `url(${CAMPUS_ASSETS.campusMap})`,
          backgroundPosition: `${building.mapCrop.posX} ${building.mapCrop.posY}`,
          backgroundSize: building.mapCrop.zoom,
          backgroundRepeat: 'no-repeat',
        }}
      />
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-[#1b4d3a] via-[#145b68] to-[#10201a] text-white p-4 ${className}`}
    >
      <span className="font-pixel-title text-lg text-[#facc15]">{building.code}</span>
      <span className="text-xs text-white/80 mt-2 text-center">{building.shortName}</span>
    </div>
  );
}

/**
 * Earthlytics rounded-square pixel sprout-and-globe emblem
 */
export function EarthlyticsLogoBadge({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-xl bg-[#224d38] border border-[#f5e3a3]/60 shadow-inner shrink-0 ${className}`}
    >
      <svg
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        viewBox="0 0 16 16"
        className="pixelated"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {/* Outer globe ring */}
        <rect x="4" y="2" width="8" height="12" fill="#f7f4e8" />
        <rect x="2" y="4" width="12" height="8" fill="#f7f4e8" />
        <rect x="3" y="3" width="10" height="10" fill="#f7f4e8" />
        {/* Inner dark soil base */}
        <rect x="5" y="10" width="6" height="3" fill="#5c3d1e" />
        {/* Green sprout */}
        <rect x="7" y="6" width="2" height="5" fill="#1b4d3a" />
        <rect x="4" y="5" width="3" height="2" fill="#4ade80" />
        <rect x="9" y="5" width="3" height="2" fill="#4ade80" />
        <rect x="5" y="4" width="2" height="1" fill="#86efac" />
        <rect x="9" y="4" width="2" height="1" fill="#86efac" />
        {/* Sun glint */}
        <rect x="7" y="2" width="2" height="2" fill="#facc15" />
      </svg>
    </div>
  );
}

/**
 * Crisp 12x16 pixel-art guide sprites for Eco, Wattson, Aqua, and Recy
 */
export function GuidePixelSprite({
  guideId,
  size = 38,
  headOnly = false,
  className = '',
}: {
  guideId: 'eco' | 'wattson' | 'aqua' | 'recy' | string;
  size?: number;
  headOnly?: boolean;
  className?: string;
}) {
  const palette: Record<string, { hat: string; hatBand: string; shirt: string; hair: string; skin: string; badge: string }> = {
    eco: { hat: '#2f8f54', hatBand: '#86efac', shirt: '#1b4d3a', hair: '#e6b83c', skin: '#f3cfa4', badge: '#facc15' },
    wattson: { hat: '#f5b82e', hatBand: '#fde68a', shirt: '#ea7a1f', hair: '#4a2e16', skin: '#f3cfa4', badge: '#10201a' },
    aqua: { hat: '#22a3e8', hatBand: '#bae6fd', shirt: '#1477b8', hair: '#1e3a5f', skin: '#f3cfa4', badge: '#e0f2fe' },
    recy: { hat: '#28a75c', hatBand: '#bbf7d0', shirt: '#166534', hair: '#2e1f14', skin: '#f0c597', badge: '#fef08a' },
  };
  const p = palette[guideId] || palette.eco;

  return (
    <svg
      width={size}
      height={headOnly ? size : Math.round(size * 1.33)}
      viewBox={headOnly ? '1 1 10 9' : '0 0 12 16'}
      className={`pixelated ${className}`}
      shapeRendering="crispEdges"
      aria-label={`${guideId} pixel guide sprite`}
    >
      {!headOnly && <rect x="2" y="14" width="8" height="2" fill="rgba(16,32,26,0.28)" />}
      {/* Hat / cap */}
      <rect x="3" y="1" width="6" height="2" fill={p.hat} />
      <rect x="2" y="2" width="8" height="2" fill={p.hat} />
      <rect x="3" y="3" width="6" height="1" fill={p.hatBand} />
      {/* Tiny pixel insignia on hat */}
      <rect x="5" y="1" width="2" height="1" fill={p.badge} />
      {/* Hair / ears */}
      <rect x="2" y="4" width="1" height="3" fill={p.hair} />
      <rect x="9" y="4" width="1" height="3" fill={p.hair} />
      {/* Face */}
      <rect x="3" y="4" width="6" height="4" fill={p.skin} />
      {/* Eyes */}
      <rect x="4" y="5" width="1" height="2" fill="#10201a" />
      <rect x="7" y="5" width="1" height="2" fill="#10201a" />
      {/* Smile */}
      <rect x="5" y="7" width="2" height="1" fill="#8b4d3d" />
      {/* Torso */}
      <rect x="2" y="8" width="8" height="4" fill={p.shirt} />
      <rect x="5" y="9" width="2" height="2" fill={p.badge} />
      {/* Arms */}
      <rect x="1" y="9" width="1" height="3" fill={p.skin} />
      <rect x="10" y="9" width="1" height="3" fill={p.skin} />
      {/* Legs */}
      {!headOnly && (
        <>
          <rect x="3" y="12" width="2" height="3" fill="#1f2937" />
          <rect x="7" y="12" width="2" height="3" fill="#1f2937" />
        </>
      )}
    </svg>
  );
}

