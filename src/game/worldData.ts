export interface PlatformDef {
  id: string;
  shape: 'cylinder' | 'box';
  x: number;
  z: number;
  topY: number;
  height: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
  style: 'ceramic' | 'aquaGlass' | 'limeTerrace';
}

export interface ObstacleDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  bottomY: number;
  topY: number;
}

export interface JumpPadDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  boostVelocity: number;
}

export interface CharacterTheme {
  id: 'aqua' | 'lime' | 'cobalt';
  label: string;
  primaryHex: number;
  accentHex: number;
  visorGlowHex: number;
  coreHex: number;
  swatchColor: string;
}

export const CHARACTER_THEMES: CharacterTheme[] = [
  {
    id: 'aqua',
    label: 'Azure Glass',
    primaryHex: 0x1cb5ff,
    accentHex: 0x0284c7,
    visorGlowHex: 0x7dd3fc,
    coreHex: 0x67f5ff,
    swatchColor: '#1cb5ff',
  },
  {
    id: 'cobalt',
    label: 'Sapphire Soda',
    primaryHex: 0x2563eb,
    accentHex: 0x1d4ed8,
    visorGlowHex: 0x93c5fd,
    coreHex: 0x38bdf8,
    swatchColor: '#2563eb',
  },
  {
    id: 'lime',
    label: 'Glacier Mint',
    primaryHex: 0x14d4b8,
    accentHex: 0x059669,
    visorGlowHex: 0x6ee7b7,
    coreHex: 0xa7f3d0,
    swatchColor: '#14d4b8',
  },
];

// Massive open Frutiger Aero world (840m across!)
export const WORLD_RADIUS = 420;
export const WATER_SURFACE_Y = -0.20;

export function riverCenterZ(x: number): number {
  // Keeps x = 0 exactly at z = -38 for the Blue-Arch Bridge while curving left & right bends into panoramic view
  return -38 + Math.sin(x * 0.032) * 10.5 + Math.min(13.5, Math.abs(x) * 0.24);
}

export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Compact central promenade radius 8m + north walkway corridor toward bridge
  const inNorthWalkway = Math.abs(x) < 4.5 && z <= 0 && z >= -20;
  if (r <= 8.2 || inNorthWalkway) {
    return 0;
  }

  // Smooth transition out of central promenade into rolling emerald meadows
  const edgeR = Math.min(r - 8.2, inNorthWalkway ? 0 : Math.hypot(x, Math.max(0, z)) - 8.2);
  const t = Math.min(1, Math.max(0, edgeR) / 22);
  const smooth = t * t * (3 - 2 * t);

  const wave1 = Math.sin(x * 0.034) * Math.cos(z * 0.034) * 3.6;
  const wave2 = Math.sin((x * 0.7 - z) * 0.022) * 2.3;
  const macroHill = Math.sin(x * 0.012) * Math.sin(z * 0.012) * 4.5;

  // Gentle flat lakeside build meadow around (26, 22) for easy house building near spawn
  const meadowDist = Math.hypot(x - 26, z - 22);
  const meadowFlat = meadowDist < 18 ? Math.max(0, 1 - meadowDist / 18) : 0;

  // Scenic meandering cobalt river channel cutting east-west along riverCenterZ(x)
  const rDist = Math.abs(z - riverCenterZ(x));
  const riverT = rDist < 16.5 ? 1 - rDist / 16.5 : 0;
  const riverDip = riverT * riverT * 4.4;

  // Sparkling mirror-cobalt cove flanking left (-20, -18) and right (+22, -18) of the promenade
  const leftCoveDist = Math.hypot(x - -20, z - -18);
  const leftCoveDip = leftCoveDist < 14.5 ? (1 - leftCoveDist / 14.5) * 2.8 : 0;

  const rightCoveDist = Math.hypot(x - 22, z - -18);
  const rightCoveDip = rightCoveDist < 13.0 ? (1 - rightCoveDist / 13.0) * 2.5 : 0;

  // Tranquil lagoon basin in the west (-42, -28)
  const lagoonDist = Math.hypot(x - -42, z - -28);
  const lagoonDip = lagoonDist < 18 ? (1 - lagoonDist / 18) * 2.9 : 0;

  // Distant Far-South Sapphire Bay lagoon (-25, 165)
  const southBayDist = Math.hypot(x - -25, z - 165);
  const southBayDip = southBayDist < 36 ? (1 - southBayDist / 36) * 3.4 : 0;

  // Soft sloping coastline beyond radius 375 down toward the surrounding ocean
  const coastSlope = r > 375 ? (r - 375) * 0.25 : 0;

  const baseH =
    (wave1 + wave2 + macroHill + 1.55) * smooth * (1 - meadowFlat * 0.85) +
    meadowFlat * 0.15;

  return Math.max(
    -3.2,
    baseH - Math.max(riverDip, leftCoveDip, rightCoveDip, lagoonDip, southBayDip) - coastSlope,
  );
}

export const WORLD_PLATFORMS: PlatformDef[] = [
  // Central Plaza East stepped Frutiger Aero glass & white ceramic ascent
  {
    id: 'step-1',
    shape: 'cylinder',
    x: 8.5,
    z: -4.5,
    topY: 0.9,
    height: 0.9,
    radius: 2.6,
    style: 'ceramic',
  },
  {
    id: 'step-2',
    shape: 'cylinder',
    x: 13.0,
    z: -8.5,
    topY: 1.95,
    height: 1.95,
    radius: 2.4,
    style: 'aquaGlass',
  },
  {
    id: 'step-3',
    shape: 'cylinder',
    x: 17.5,
    z: -4.0,
    topY: 3.1,
    height: 3.1,
    radius: 2.5,
    style: 'ceramic',
  },
  {
    id: 'sky-deck',
    shape: 'cylinder',
    x: 17.5,
    z: 3.5,
    topY: 4.2,
    height: 0.65,
    radius: 3.4,
    style: 'aquaGlass',
  },
  // Extended East Horizon Bridge Platforms
  {
    id: 'east-bridge-1',
    shape: 'box',
    x: 26.5,
    z: 3.5,
    topY: 4.5,
    height: 0.6,
    halfW: 3.4,
    halfD: 2.2,
    style: 'ceramic',
  },
  {
    id: 'east-bridge-2',
    shape: 'cylinder',
    x: 36.5,
    z: 3.5,
    topY: 5.2,
    height: 5.5,
    radius: 4.2,
    style: 'aquaGlass',
  },
  // West meadow terrace bridge
  {
    id: 'west-deck-1',
    shape: 'box',
    x: -10.5,
    z: -2.0,
    topY: 0.85,
    height: 0.85,
    halfW: 2.5,
    halfD: 2.5,
    style: 'limeTerrace',
  },
  {
    id: 'west-deck-2',
    shape: 'box',
    x: -15.5,
    z: -7.5,
    topY: 2.0,
    height: 2.0,
    halfW: 3.0,
    halfD: 2.6,
    style: 'ceramic',
  },
  {
    id: 'west-sky-pad',
    shape: 'cylinder',
    x: -15.5,
    z: -15.5,
    topY: 3.4,
    height: 0.7,
    radius: 3.2,
    style: 'aquaGlass',
  },
  // North monument dais (landmark vista straight ahead from spawn)
  {
    id: 'monument-dais',
    shape: 'cylinder',
    x: 0,
    z: -15.5,
    topY: 0.52,
    height: 0.52,
    radius: 4.8,
    style: 'ceramic',
  },
  // Walkable Blue-Arch River Bridge (x = 0, spans river at z = -38 smoothly)
  {
    id: 'bridge-south-approach',
    shape: 'box',
    x: 0,
    z: -25.5,
    topY: 0.72,
    height: 2.4,
    halfW: 3.2,
    halfD: 3.5,
    style: 'ceramic',
  },
  {
    id: 'bridge-main-span',
    shape: 'box',
    x: 0,
    z: -38.0,
    topY: 1.22,
    height: 0.55,
    halfW: 3.4,
    halfD: 9.2,
    style: 'ceramic',
  },
  {
    id: 'bridge-north-approach',
    shape: 'box',
    x: 0,
    z: -50.5,
    topY: 0.72,
    height: 2.4,
    halfW: 3.2,
    halfD: 3.5,
    style: 'ceramic',
  },
  // South overlook terrace
  {
    id: 'south-overlook',
    shape: 'cylinder',
    x: 0,
    z: 18.5,
    topY: 1.25,
    height: 1.4,
    radius: 3.5,
    style: 'limeTerrace',
  },
  // North Glass Globe Plaza Dais
  {
    id: 'north-globe-dais',
    shape: 'cylinder',
    x: 0,
    z: -68.0,
    topY: 1.65,
    height: 2.5,
    radius: 8.5,
    style: 'ceramic',
  },
  {
    id: 'north-globe-step',
    shape: 'cylinder',
    x: 0,
    z: -58.0,
    topY: 1.18,
    height: 1.8,
    radius: 3.4,
    style: 'aquaGlass',
  },
  // West Lagoon Island Deck
  {
    id: 'west-lagoon-island',
    shape: 'cylinder',
    x: -42.0,
    z: -28.0,
    topY: 1.2,
    height: 2.8,
    radius: 5.5,
    style: 'ceramic',
  },
  // East Aqua Water-Lens Pavilion Deck
  {
    id: 'east-dome-deck',
    shape: 'cylinder',
    x: 52.0,
    z: 24.0,
    topY: 2.4,
    height: 3.2,
    radius: 7.2,
    style: 'ceramic',
  },
  // South-East Solarium Terrace
  {
    id: 'se-solarium-deck',
    shape: 'cylinder',
    x: 78.0,
    z: 92.0,
    topY: 4.5,
    height: 5.2,
    radius: 7.5,
    style: 'limeTerrace',
  },
  // North-West Kinetic Spire Deck
  {
    id: 'nw-spire-deck',
    shape: 'cylinder',
    x: -72.0,
    z: 56.0,
    topY: 4.2,
    height: 5.2,
    radius: 6.2,
    style: 'aquaGlass',
  },
  // Far North Horizon Eco-Atrium Plateau (z = -185)
  {
    id: 'far-north-atrium',
    shape: 'cylinder',
    x: 0,
    z: -185.0,
    topY: 5.2,
    height: 6.5,
    radius: 12.0,
    style: 'ceramic',
  },
  // Far South Sapphire Bay Pier (-25, 165)
  {
    id: 'south-bay-pier',
    shape: 'cylinder',
    x: -25.0,
    z: 165.0,
    topY: 1.4,
    height: 3.6,
    radius: 8.5,
    style: 'aquaGlass',
  },
  // Far East Emerald Overlook (185, -40)
  {
    id: 'far-east-overlook',
    shape: 'cylinder',
    x: 185.0,
    z: -40.0,
    topY: 6.0,
    height: 7.5,
    radius: 9.0,
    style: 'limeTerrace',
  },
  // Far West Sky Terrace (-190, 20)
  {
    id: 'far-west-terrace',
    shape: 'cylinder',
    x: -190.0,
    z: 20.0,
    topY: 5.5,
    height: 7.0,
    radius: 9.0,
    style: 'ceramic',
  },
];

export const WORLD_OBSTACLES: ObstacleDef[] = [
  // Left & right legs of the central Frutiger Aero Glass Arch at z = -15.5
  {
    id: 'arch-pillar-left',
    x: -4.2,
    z: -15.5,
    radius: 0.75,
    bottomY: 0,
    topY: 8.2,
  },
  {
    id: 'arch-pillar-right',
    x: 4.2,
    z: -15.5,
    radius: 0.75,
    bottomY: 0,
    topY: 8.2,
  },
  // Blue Arch Bridge side piers
  {
    id: 'bridge-pier-sw',
    x: -3.55,
    z: -29.0,
    radius: 0.55,
    bottomY: -2,
    topY: 5.0,
  },
  {
    id: 'bridge-pier-se',
    x: 3.55,
    z: -29.0,
    radius: 0.55,
    bottomY: -2,
    topY: 5.0,
  },
  {
    id: 'bridge-pier-nw',
    x: -3.55,
    z: -47.0,
    radius: 0.55,
    bottomY: -2,
    topY: 5.0,
  },
  {
    id: 'bridge-pier-ne',
    x: 3.55,
    z: -47.0,
    radius: 0.55,
    bottomY: -2,
    topY: 5.0,
  },
  // Decorative glass planter columns around the plaza edge
  {
    id: 'plaza-column-nw',
    x: -10.5,
    z: -10.5,
    radius: 0.75,
    bottomY: 0,
    topY: 4.2,
  },
  {
    id: 'plaza-column-ne',
    x: 10.5,
    z: -10.5,
    radius: 0.75,
    bottomY: 0,
    topY: 4.2,
  },
  {
    id: 'plaza-column-sw',
    x: -10.5,
    z: 10.5,
    radius: 0.75,
    bottomY: 0,
    topY: 4.2,
  },
  {
    id: 'plaza-column-se',
    x: 10.5,
    z: 10.5,
    radius: 0.75,
    bottomY: 0,
    topY: 4.2,
  },
  // North Glass Globe Pedestal
  {
    id: 'north-globe-pedestal',
    x: 0,
    z: -68.0,
    radius: 1.55,
    bottomY: 0,
    topY: 11.0,
  },
  // NW Kinetic Spire central pylon
  {
    id: 'nw-spire-pylon',
    x: -72.0,
    z: 56.0,
    radius: 0.9,
    bottomY: 0,
    topY: 16.0,
  },
  // Left Cove Glossy Display Monitor & Water-Splash Sculpture (-15.0, 0.35, -20.5, rotY = 0.52)
  {
    id: 'splash-monitor-center',
    x: -15.0,
    z: -20.5,
    radius: 1.05,
    bottomY: -1.5,
    topY: 4.1,
  },
  {
    id: 'splash-monitor-left',
    x: -15.0 - Math.cos(0.52) * 1.15,
    z: -20.5 + Math.sin(0.52) * 1.15,
    radius: 0.82,
    bottomY: -0.5,
    topY: 4.1,
  },
  {
    id: 'splash-monitor-right',
    x: -15.0 + Math.cos(0.52) * 1.15,
    z: -20.5 - Math.sin(0.52) * 1.15,
    radius: 0.82,
    bottomY: -0.5,
    topY: 4.1,
  },
  // Far North Eco-Atrium twin arch pillars
  {
    id: 'far-north-pillar-w',
    x: -9.5,
    z: -185.0,
    radius: 0.78,
    bottomY: 5.0,
    topY: 17.0,
  },
  {
    id: 'far-north-pillar-e',
    x: 9.5,
    z: -185.0,
    radius: 0.78,
    bottomY: 5.0,
    topY: 17.0,
  },
  // South Bay, Far East & Far West landmark arch feet
  {
    id: 'south-arch-west',
    x: -31.8,
    z: 165.0,
    radius: 0.52,
    bottomY: 1.2,
    topY: 8.5,
  },
  {
    id: 'south-arch-east',
    x: -18.2,
    z: 165.0,
    radius: 0.52,
    bottomY: 1.2,
    topY: 8.5,
  },
  {
    id: 'east-arch-a',
    x: 185.0 + Math.cos(Math.PI / 3) * 6.8,
    z: -40.0 - Math.sin(Math.PI / 3) * 6.8,
    radius: 0.52,
    bottomY: 5.8,
    topY: 13.0,
  },
  {
    id: 'east-arch-b',
    x: 185.0 - Math.cos(Math.PI / 3) * 6.8,
    z: -40.0 + Math.sin(Math.PI / 3) * 6.8,
    radius: 0.52,
    bottomY: 5.8,
    topY: 13.0,
  },
  {
    id: 'west-arch-a',
    x: -190.0 + Math.cos(-Math.PI / 4) * 6.8,
    z: 20.0 - Math.sin(-Math.PI / 4) * 6.8,
    radius: 0.52,
    bottomY: 5.3,
    topY: 12.5,
  },
  {
    id: 'west-arch-b',
    x: -190.0 - Math.cos(-Math.PI / 4) * 6.8,
    z: 20.0 + Math.sin(-Math.PI / 4) * 6.8,
    radius: 0.52,
    bottomY: 5.3,
    topY: 12.5,
  },
];

export interface WorldTreeSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export const WORLD_TREES: WorldTreeSpec[] = (() => {
  const coords: Array<[number, number, number]> = [];
  for (let i = 0; i < 230; i++) {
    const angle = (i / 230) * Math.PI * 2 + (i % 7) * 0.17;
    const ringBand = i % 9;
    const dist = 24 + ringBand * 35 + ((i * 13) % 20);
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < 12 && tz < -10 && tz > -198) continue;
    if (Math.abs(tz - riverCenterZ(tx)) < 16.5) continue;
    if (Math.hypot(tx - -20, tz - -18) < 15.5) continue;
    if (Math.hypot(tx - 22, tz - -18) < 14.0) continue;
    if (Math.hypot(tx - 26, tz - 22) < 18) continue;
    if (Math.hypot(tx - -42, tz - -28) < 20) continue;
    if (Math.hypot(tx - 52, tz - 24) < 12) continue;
    if (Math.hypot(tx - 78, tz - 92) < 11) continue;
    if (Math.hypot(tx - -72, tz - 56) < 10) continue;
    if (Math.hypot(tx - -25, tz - 165) < 38) continue;
    if (Math.hypot(tx - 185, tz - -40) < 14) continue;
    if (Math.hypot(tx - -190, tz - 20) < 14) continue;
    const ty = groundHeightAt(tx, tz);
    if (ty < 0.15) continue;
    coords.push([tx, ty, tz]);
  }
  for (let i = 0; i < 72; i++) {
    const angle = -Math.PI * 0.72 + (i / 71) * Math.PI * 0.68;
    const dist = 198 + (i % 4) * 7;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    if (Math.abs(tx) < 12) continue;
    coords.push([tx, Math.max(0.2, groundHeightAt(tx, tz)), tz]);
  }
  return coords.map(([x, y, z], idx) => ({
    x,
    y,
    z,
    scale: 0.94 + ((idx * 37) % 52) / 100,
  }));
})();

WORLD_TREES.forEach((tree, idx) => {
  WORLD_OBSTACLES.push({
    id: `eco-tree-${idx}`,
    x: tree.x,
    z: tree.z,
    radius: 0.36 * tree.scale,
    bottomY: tree.y - 0.5,
    topY: tree.y + 4.4 * tree.scale,
  });
});

export const WORLD_JUMP_PADS: JumpPadDef[] = [
  {
    id: 'pad-east',
    x: 5.8,
    y: 0.08,
    z: 4.5,
    radius: 1.45,
    boostVelocity: 14.5,
  },
  {
    id: 'pad-west',
    x: -5.8,
    y: 0.08,
    z: 4.5,
    radius: 1.45,
    boostVelocity: 14.5,
  },
  {
    id: 'pad-north',
    x: 0,
    y: 0.60,
    z: -15.5,
    radius: 1.5,
    boostVelocity: 16.5,
  },
  {
    id: 'pad-lagoon',
    x: -42.0,
    y: 1.28,
    z: -28.0,
    radius: 1.55,
    boostVelocity: 17.5,
  },
  {
    id: 'pad-globe-plaza',
    x: 4.8,
    y: 1.72,
    z: -68.0,
    radius: 1.55,
    boostVelocity: 18.0,
  },
  {
    id: 'pad-east-dome',
    x: 52.0,
    y: 2.48,
    z: 24.0,
    radius: 1.55,
    boostVelocity: 17.5,
  },
  {
    id: 'pad-far-north',
    x: 0,
    y: 5.28,
    z: -185.0,
    radius: 1.8,
    boostVelocity: 20.0,
  },
  {
    id: 'pad-south-bay',
    x: -25.0,
    y: 1.48,
    z: 165.0,
    radius: 1.7,
    boostVelocity: 18.5,
  },
];
