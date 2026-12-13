import type { FishKind, FishSimState } from './fish';
import { groundHeightAt, WATER_SURFACE_Y } from './worldData';

export type FishingPhase = 'idle' | 'casting' | 'waiting' | 'biting' | 'reeling' | 'caught';

export interface FishSpeciesDef {
  id: string;
  name: string;
  rarity: 'Common' | 'Uncommon' | 'Rare';
  modelKind: FishKind;
  tintHex: number;
  minCm: number;
  maxCm: number;
  pullStrength: number;
}

export const FISH_SPECIES: FishSpeciesDef[] = [
  {
    id: 'aqua_butterfly',
    name: 'Aqua Butterflyfish',
    rarity: 'Common',
    modelKind: 'butterfly',
    tintHex: 0xffffff,
    minCm: 18,
    maxCm: 32,
    pullStrength: 0.42,
  },
  {
    id: 'crystal_tetra',
    name: 'Crystal Prism Tetra',
    rarity: 'Common',
    modelKind: 'butterfly',
    tintHex: 0x7dd3fc,
    minCm: 14,
    maxCm: 24,
    pullStrength: 0.35,
  },
  {
    id: 'silver_flying',
    name: 'Silver Flying Fish',
    rarity: 'Uncommon',
    modelKind: 'flying',
    tintHex: 0xe0f2fe,
    minCm: 26,
    maxCm: 44,
    pullStrength: 0.65,
  },
  {
    id: 'sunburst_tang',
    name: 'Sunburst Reef Tang',
    rarity: 'Uncommon',
    modelKind: 'butterfly',
    tintHex: 0xfde047,
    minCm: 22,
    maxCm: 36,
    pullStrength: 0.56,
  },
  {
    id: 'emerald_koi',
    name: 'Emerald Lagoon Koi',
    rarity: 'Rare',
    modelKind: 'butterfly',
    tintHex: 0x5eead4,
    minCm: 38,
    maxCm: 58,
    pullStrength: 0.78,
  },
  {
    id: 'starlight_glider',
    name: 'Starlight Sky-Glider',
    rarity: 'Rare',
    modelKind: 'flying',
    tintHex: 0xa5f3fc,
    minCm: 42,
    maxCm: 66,
    pullStrength: 0.88,
  },
];

export interface CaughtFishRecord {
  speciesId: string;
  name: string;
  rarity: FishSpeciesDef['rarity'];
  modelKind: FishKind;
  tintHex: number;
  sizeCm: number;
  isNewRecord: boolean;
}

export interface FishingSaveData {
  totalCaught: number;
  bestCmBySpecies: Record<string, number>;
}

export interface FishingState {
  equipped: boolean;
  phase: FishingPhase;
  phaseTimer: number;
  bobberX: number;
  bobberY: number;
  bobberZ: number;
  bobberVx: number;
  bobberVy: number;
  bobberVz: number;
  bobberInWater: boolean;
  castOriginX: number;
  castOriginY: number;
  castOriginZ: number;
  waitTargetSec: number;
  biteWindowRemaining: number;
  attractedFishId: string | null;
  activeSpecies: FishSpeciesDef;
  reelProgress: number;
  tension: number;
  fishPullPhase: number;
  reelTickTimer: number;
  lastCatch: CaughtFishRecord | null;
  caughtBannerTimer: number;
  totalCaught: number;
  bestCmBySpecies: Record<string, number>;
  events: {
    castStarted: boolean;
    bobberSplashed: boolean;
    bit: boolean;
    reelTick: boolean;
    caught: boolean;
    escaped: boolean;
    dryMiss: boolean;
  };
}

const FISHING_STORAGE_KEY = 'aerostride_fishing_v1';

export function loadFishingSave(): FishingSaveData {
  if (typeof window === 'undefined') {
    return { totalCaught: 0, bestCmBySpecies: {} };
  }
  try {
    const raw = window.localStorage.getItem(FISHING_STORAGE_KEY);
    if (!raw) return { totalCaught: 0, bestCmBySpecies: {} };
    const parsed = JSON.parse(raw);
    const totalCaught = typeof parsed?.totalCaught === 'number' ? Math.max(0, parsed.totalCaught) : 0;
    const bestCmBySpecies: Record<string, number> = {};
    if (parsed?.bestCmBySpecies && typeof parsed.bestCmBySpecies === 'object') {
      Object.entries(parsed.bestCmBySpecies).forEach(([k, v]) => {
        if (typeof v === 'number' && Number.isFinite(v)) {
          bestCmBySpecies[k] = v;
        }
      });
    }
    return { totalCaught, bestCmBySpecies };
  } catch {
    return { totalCaught: 0, bestCmBySpecies: {} };
  }
}

export function saveFishingData(data: FishingSaveData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FISHING_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function createInitialFishingState(save?: FishingSaveData): FishingState {
  const loaded = save ?? loadFishingSave();
  return {
    equipped: false,
    phase: 'idle',
    phaseTimer: 0,
    bobberX: 0,
    bobberY: 0,
    bobberZ: 0,
    bobberVx: 0,
    bobberVy: 0,
    bobberVz: 0,
    bobberInWater: false,
    castOriginX: 0,
    castOriginY: 0,
    castOriginZ: 0,
    waitTargetSec: 3.2,
    biteWindowRemaining: 0,
    attractedFishId: null,
    activeSpecies: FISH_SPECIES[0],
    reelProgress: 0,
    tension: 0,
    fishPullPhase: 0,
    reelTickTimer: 0,
    lastCatch: null,
    caughtBannerTimer: 0,
    totalCaught: loaded.totalCaught,
    bestCmBySpecies: { ...loaded.bestCmBySpecies },
    events: {
      castStarted: false,
      bobberSplashed: false,
      bit: false,
      reelTick: false,
      caught: false,
      escaped: false,
      dryMiss: false,
    },
  };
}

function clearFishingEvents(fishing: FishingState): void {
  fishing.events.castStarted = false;
  fishing.events.bobberSplashed = false;
  fishing.events.bit = false;
  fishing.events.reelTick = false;
  fishing.events.caught = false;
  fishing.events.escaped = false;
  fishing.events.dryMiss = false;
}

export function stowFishingRod(fishing: FishingState): void {
  fishing.equipped = false;
  fishing.phase = 'idle';
  fishing.phaseTimer = 0;
  fishing.bobberInWater = false;
  fishing.attractedFishId = null;
  fishing.reelProgress = 0;
  fishing.tension = 0;
}

export function canCastFromPlayer(player: {
  isSwimming: boolean;
  ridingDolphinId: string | null;
}): boolean {
  return !player.isSwimming && !player.ridingDolphinId;
}

function pickSpeciesForCast(
  bobberX: number,
  bobberZ: number,
  attractedFish: FishSimState | null,
  seed: number,
): FishSpeciesDef {
  const depth = WATER_SURFACE_Y - groundHeightAt(bobberX, bobberZ);
  const roll = Math.abs(Math.sin(seed * 12.9898 + bobberX * 0.37 + bobberZ * 0.71) * 43758.5453) % 1;

  if (attractedFish?.kind === 'flying') {
    if (depth > 1.3 && roll > 0.72) {
      return FISH_SPECIES.find((s) => s.id === 'starlight_glider') ?? FISH_SPECIES[2];
    }
    return FISH_SPECIES.find((s) => s.id === 'silver_flying') ?? FISH_SPECIES[2];
  }

  if (depth > 1.45 && roll > 0.78) {
    return FISH_SPECIES.find((s) => s.id === 'emerald_koi') ?? FISH_SPECIES[0];
  }
  if (roll > 0.54) {
    return FISH_SPECIES.find((s) => s.id === 'sunburst_tang') ?? FISH_SPECIES[0];
  }
  if (roll > 0.28) {
    return FISH_SPECIES.find((s) => s.id === 'crystal_tetra') ?? FISH_SPECIES[0];
  }
  return FISH_SPECIES[0];
}

export function castFishingLine(
  fishing: FishingState,
  player: {
    x: number;
    y: number;
    z: number;
    facingYaw: number;
    isSwimming: boolean;
    ridingDolphinId: string | null;
  },
  aimTarget?: { x: number; z: number } | null,
): boolean {
  if (!fishing.equipped || !canCastFromPlayer(player)) return false;

  let dirX = Math.sin(player.facingYaw);
  let dirZ = Math.cos(player.facingYaw);
  let range = 8.4;

  if (aimTarget) {
    const dx = aimTarget.x - player.x;
    const dz = aimTarget.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.6) {
      dirX = dx / dist;
      dirZ = dz / dist;
      range = Math.max(3.6, Math.min(13.5, dist));
      player.facingYaw = Math.atan2(dirX, dirZ);
    }
  } else {
    // Gently auto-sample forward water depth along 5..12.5m so shore casts land cleanly in deep water
    for (let probe = 5.0; probe <= 12.5; probe += 1.25) {
      const px = player.x + dirX * probe;
      const pz = player.z + dirZ * probe;
      if (groundHeightAt(px, pz) < WATER_SURFACE_Y - 0.35) {
        range = Math.min(13.5, probe + 1.25);
        break;
      }
    }
  }

  const startX = player.x + dirX * 0.75;
  const startY = player.y + 1.55;
  const startZ = player.z + dirZ * 0.75;

  // Solve ballistic arc reaching target (x, z) at WATER_SURFACE_Y with pleasant arc apex
  const flightTime = Math.max(0.45, Math.min(0.88, range / 13.5));
  const gravity = 20.0;
  const targetY = WATER_SURFACE_Y;
  const vy = (targetY - startY + 0.5 * gravity * flightTime * flightTime) / flightTime;

  fishing.phase = 'casting';
  fishing.phaseTimer = 0;
  fishing.castOriginX = player.x;
  fishing.castOriginY = player.y;
  fishing.castOriginZ = player.z;
  fishing.bobberX = startX;
  fishing.bobberY = startY;
  fishing.bobberZ = startZ;
  fishing.bobberVx = (dirX * range) / flightTime;
  fishing.bobberVy = vy;
  fishing.bobberVz = (dirZ * range) / flightTime;
  fishing.bobberInWater = false;
  fishing.attractedFishId = null;
  fishing.reelProgress = 0;
  fishing.tension = 0;
  fishing.waitTargetSec = 2.4 + (Math.abs(Math.sin(player.x * 0.3 + player.z * 0.7)) * 2.2);
  fishing.events.castStarted = true;
  return true;
}

export function triggerFishingAction(
  fishing: FishingState,
  player: {
    x: number;
    y: number;
    z: number;
    facingYaw: number;
    isSwimming: boolean;
    ridingDolphinId: string | null;
  },
  aimTarget?: { x: number; z: number } | null,
  fish: FishSimState[] = [],
  elapsed = 0,
): 'cast' | 'hook' | 'cancel' | 'dismiss' | 'none' {
  if (!fishing.equipped) return 'none';

  if (fishing.phase === 'idle') {
    return castFishingLine(fishing, player, aimTarget) ? 'cast' : 'none';
  }

  if (fishing.phase === 'waiting') {
    fishing.phase = 'idle';
    fishing.phaseTimer = 0;
    fishing.bobberInWater = false;
    fishing.attractedFishId = null;
    return 'cancel';
  }

  if (fishing.phase === 'biting') {
    fishing.phase = 'reeling';
    fishing.phaseTimer = 0;
    fishing.reelProgress = 0.24;
    fishing.tension = 0.26;
    fishing.fishPullPhase = elapsed * 2.3;
    fishing.reelTickTimer = 0;
    const matched = fishing.attractedFishId
      ? fish.find((f) => f.id === fishing.attractedFishId) ?? null
      : null;
    fishing.activeSpecies = pickSpeciesForCast(fishing.bobberX, fishing.bobberZ, matched, elapsed + 1.3);
    fishing.events.bobberSplashed = true;
    return 'hook';
  }

  if (fishing.phase === 'caught') {
    fishing.phase = 'idle';
    fishing.phaseTimer = 0;
    return 'dismiss';
  }

  return 'none';
}

export function getFishingLureTarget(
  fishing: FishingState,
): { x: number; z: number; strength: number } | null {
  if (!fishing.equipped || !fishing.bobberInWater) return null;
  if (fishing.phase !== 'waiting' && fishing.phase !== 'biting') return null;
  return {
    x: fishing.bobberX,
    z: fishing.bobberZ,
    strength: fishing.phase === 'biting' ? 6.5 : 4.2,
  };
}

export function stepFishing(
  fishing: FishingState,
  player: {
    x: number;
    y: number;
    z: number;
    facingYaw: number;
    isSwimming: boolean;
    ridingDolphinId: string | null;
  },
  fish: FishSimState[],
  rawDt: number,
  reelHeld: boolean,
  elapsed: number,
): void {
  const dt = Math.min(rawDt, 0.05);
  clearFishingEvents(fishing);
  fishing.caughtBannerTimer = Math.max(0, fishing.caughtBannerTimer - dt);

  if (!fishing.equipped) {
    return;
  }

  if (player.isSwimming || player.ridingDolphinId) {
    if (fishing.phase !== 'idle') {
      fishing.phase = 'idle';
      fishing.bobberInWater = false;
      fishing.attractedFishId = null;
      fishing.reelProgress = 0;
      fishing.tension = 0;
    }
    return;
  }

  fishing.phaseTimer += dt;

  if (fishing.phase === 'casting') {
    const gravity = 20.0;
    fishing.bobberVy -= gravity * dt;
    fishing.bobberX += fishing.bobberVx * dt;
    fishing.bobberY += fishing.bobberVy * dt;
    fishing.bobberZ += fishing.bobberVz * dt;

    const floorY = groundHeightAt(fishing.bobberX, fishing.bobberZ);
    const overWater = floorY < WATER_SURFACE_Y - 0.18;

    if (overWater && fishing.bobberY <= WATER_SURFACE_Y + 0.02) {
      fishing.bobberY = WATER_SURFACE_Y;
      fishing.bobberVx = 0;
      fishing.bobberVy = 0;
      fishing.bobberVz = 0;
      fishing.bobberInWater = true;
      fishing.phase = 'waiting';
      fishing.phaseTimer = 0;
      fishing.events.bobberSplashed = true;
    } else if (!overWater && fishing.bobberY <= floorY + 0.06) {
      fishing.bobberInWater = false;
      fishing.phase = 'idle';
      fishing.phaseTimer = 0;
      fishing.events.dryMiss = true;
    } else if (fishing.phaseTimer > 2.2) {
      fishing.phase = 'idle';
      fishing.phaseTimer = 0;
    }
    return;
  }

  if (fishing.phase === 'waiting') {
    const lineDist = Math.hypot(fishing.bobberX - player.x, fishing.bobberZ - player.z);
    if (lineDist > 20.0) {
      fishing.phase = 'idle';
      fishing.bobberInWater = false;
      return;
    }

    // Find closest underwater fish swimming near the bobber
    let nearest: FishSimState | null = null;
    let nearestDist = 11.0;
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      if (f.airborne) continue;
      const d = Math.hypot(f.x - fishing.bobberX, f.z - fishing.bobberZ);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = f;
      }
    }
    fishing.attractedFishId = nearest ? nearest.id : null;

    // Gentle wave float on water surface
    fishing.bobberY = WATER_SURFACE_Y + Math.sin(elapsed * 3.4) * 0.024;

    const fishStruck = nearest !== null && nearestDist < 1.15 && fishing.phaseTimer >= 1.15;
    const timedBite = fishing.phaseTimer >= fishing.waitTargetSec;

    if (fishStruck || timedBite) {
      fishing.phase = 'biting';
      fishing.phaseTimer = 0;
      fishing.biteWindowRemaining = 2.35;
      fishing.events.bit = true;
      fishing.events.bobberSplashed = true;
    }
    return;
  }

  if (fishing.phase === 'biting') {
    fishing.biteWindowRemaining -= dt;
    // Sharp bobber plunge & jitter when fish bites
    fishing.bobberY = WATER_SURFACE_Y - 0.14 + Math.sin(elapsed * 26.0) * 0.055;
    if (fishing.biteWindowRemaining <= 0) {
      fishing.phase = 'waiting';
      fishing.phaseTimer = 0;
      fishing.waitTargetSec = 2.2 + Math.abs(Math.sin(elapsed * 2.1)) * 1.8;
      fishing.events.escaped = true;
    }
    return;
  }

  if (fishing.phase === 'reeling') {
    const pull = fishing.activeSpecies.pullStrength;
    fishing.fishPullPhase += dt * (4.4 + pull * 2.6);

    const dxToPlayer = player.x - fishing.bobberX;
    const dzToPlayer = player.z - fishing.bobberZ;
    const dist = Math.hypot(dxToPlayer, dzToPlayer) || 1;
    const dirX = dxToPlayer / dist;
    const dirZ = dzToPlayer / dist;
    const perpX = -dirZ;
    const perpZ = dirX;

    // Fish thrashes laterally while player draws it closer
    const dartSpeed = (2.6 + pull * 1.8) * Math.sin(fishing.fishPullPhase);
    let nextX = fishing.bobberX + perpX * dartSpeed * dt;
    let nextZ = fishing.bobberZ + perpZ * dartSpeed * dt;

    if (reelHeld) {
      const pullRate = 0.46 - pull * 0.09;
      fishing.reelProgress = Math.min(1, fishing.reelProgress + pullRate * dt);
      const tensionBuild = 0.18 + pull * 0.15 + Math.max(0, Math.sin(fishing.fishPullPhase)) * 0.08;
      fishing.tension = Math.min(1.06, fishing.tension + tensionBuild * dt);
      const drawSpeed = Math.min(dist - 1.2, (3.2 + pull * 0.6) * dt);
      if (drawSpeed > 0) {
        nextX += dirX * drawSpeed;
        nextZ += dirZ * drawSpeed;
      }
      fishing.reelTickTimer += dt;
      if (fishing.reelTickTimer >= 0.14) {
        fishing.reelTickTimer = 0;
        fishing.events.reelTick = true;
      }
    } else {
      fishing.tension = Math.max(0.06, fishing.tension - 0.78 * dt);
      fishing.reelProgress = Math.max(0.08, fishing.reelProgress - 0.045 * dt);
      // Slight pull-out resist if slack
      nextX -= dirX * 0.85 * pull * dt;
      nextZ -= dirZ * 0.85 * pull * dt;
    }

    // Keep bobber over water during struggle
    if (groundHeightAt(nextX, nextZ) < WATER_SURFACE_Y - 0.15) {
      fishing.bobberX = nextX;
      fishing.bobberZ = nextZ;
    }
    fishing.bobberY = WATER_SURFACE_Y - 0.06 + Math.sin(elapsed * 20.0) * 0.04;

    // Line snap only if player holds continuously past full redline
    if (fishing.tension >= 1.05) {
      fishing.phase = 'idle';
      fishing.phaseTimer = 0;
      fishing.bobberInWater = false;
      fishing.tension = 0;
      fishing.reelProgress = 0;
      fishing.events.escaped = true;
      return;
    }

    if (fishing.reelProgress >= 1) {
      const sp = fishing.activeSpecies;
      const roll =
        Math.abs(Math.sin(elapsed * 19.3 + fishing.bobberX + fishing.bobberZ) * 17.3) % 1;
      const sizeCm = Math.round(sp.minCm + roll * (sp.maxCm - sp.minCm));
      const prevBest = fishing.bestCmBySpecies[sp.id] ?? 0;
      const isNewRecord = sizeCm > prevBest;
      if (isNewRecord) {
        fishing.bestCmBySpecies[sp.id] = sizeCm;
      }
      fishing.totalCaught += 1;
      fishing.lastCatch = {
        speciesId: sp.id,
        name: sp.name,
        rarity: sp.rarity,
        modelKind: sp.modelKind,
        tintHex: sp.tintHex,
        sizeCm,
        isNewRecord,
      };
      fishing.phase = 'caught';
      fishing.phaseTimer = 0;
      fishing.bobberInWater = false;
      fishing.tension = 0;
      fishing.reelProgress = 1;
      fishing.caughtBannerTimer = 3.2;
      fishing.events.caught = true;
      fishing.events.bobberSplashed = true;
      saveFishingData({
        totalCaught: fishing.totalCaught,
        bestCmBySpecies: fishing.bestCmBySpecies,
      });
    }
    return;
  }

  if (fishing.phase === 'caught') {
    if (fishing.phaseTimer >= 2.5) {
      fishing.phase = 'idle';
      fishing.phaseTimer = 0;
      fishing.reelProgress = 0;
    }
  }
}
