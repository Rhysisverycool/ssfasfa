import { groundHeightAt, WATER_SURFACE_Y } from './worldData';

export type BuildPieceType =
  | 'plankFloor'
  | 'plankWall'
  | 'glassWall'
  | 'doorway'
  | 'stairs'
  | 'slopedRoof'
  | 'pillar'
  | 'glassRail'
  | 'waterDock'
  | 'bubbleLamp'
  | 'planterBox'
  | 'glassArch';

export interface BuildPieceDef {
  type: BuildPieceType;
  label: string;
  hotkey: string;
  width: number;
  height: number;
  depth: number;
}

export interface PlacedBuildPiece {
  id: string;
  type: BuildPieceType;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export const BUILD_PIECES: BuildPieceDef[] = [
  { type: 'plankFloor', label: 'Plank Floor', hotkey: '1', width: 4.0, height: 0.22, depth: 4.0 },
  { type: 'plankWall', label: 'Plank Wall', hotkey: '2', width: 4.0, height: 2.8, depth: 0.22 },
  { type: 'glassWall', label: 'Glass Wall', hotkey: '3', width: 4.0, height: 2.8, depth: 0.18 },
  { type: 'doorway', label: 'Doorway', hotkey: '4', width: 4.0, height: 2.8, depth: 0.22 },
  { type: 'stairs', label: 'Stairs', hotkey: '5', width: 2.4, height: 1.4, depth: 2.8 },
  { type: 'slopedRoof', label: 'Sloped Roof', hotkey: '6', width: 4.2, height: 1.5, depth: 4.4 },
  { type: 'pillar', label: 'Post', hotkey: '7', width: 0.28, height: 2.8, depth: 0.28 },
  { type: 'glassRail', label: 'Glass Rail', hotkey: '8', width: 4.0, height: 1.05, depth: 0.14 },
  { type: 'waterDock', label: 'Timber Dock', hotkey: '9', width: 4.0, height: 0.24, depth: 4.0 },
  { type: 'bubbleLamp', label: 'Bubble Lamp', hotkey: '0', width: 0.9, height: 2.35, depth: 0.9 },
  { type: 'planterBox', label: 'Planter Box', hotkey: '-', width: 2.2, height: 0.65, depth: 0.95 },
  { type: 'glassArch', label: 'Glass Arch', hotkey: '=', width: 4.0, height: 3.3, depth: 1.4 },
];

export const STORY_HEIGHT = 2.8;

export interface MouseBuildInput {
  hitX: number;
  hitY: number;
  hitZ: number;
  hitPieceId: string | null;
  pieceType: BuildPieceType;
  manualRotY: number;
  existingPieces: PlacedBuildPiece[];
}

function isDeckLike(type: BuildPieceType): boolean {
  return type === 'plankFloor' || type === 'waterDock';
}

function isDecorProp(type: BuildPieceType): boolean {
  return type === 'bubbleLamp' || type === 'planterBox';
}

/**
 * Computes magnetic architectural placement from the live 3D mouse cursor hit point and hit piece.
 */
export function computeMouseBuildPlacement({
  hitX,
  hitY,
  hitZ,
  hitPieceId,
  pieceType,
  manualRotY,
  existingPieces,
}: MouseBuildInput): { x: number; y: number; z: number; rotY: number } {
  let targetPiece = hitPieceId
    ? existingPieces.find((p) => p.id === hitPieceId) ?? null
    : null;

  // Magnetic snap if cursor is just outside an existing floor/dock/wall/stair edge
  if (!targetPiece && existingPieces.length > 0) {
    let bestDist = 3.1;
    for (let i = 0; i < existingPieces.length; i++) {
      const p = existingPieces[i];
      if (
        p.type !== 'plankFloor' &&
        p.type !== 'waterDock' &&
        p.type !== 'plankWall' &&
        p.type !== 'glassWall' &&
        p.type !== 'doorway' &&
        p.type !== 'stairs'
      ) {
        continue;
      }
      const d = Math.hypot(hitX - p.x, hitZ - p.z);
      if (d < bestDist && Math.abs(hitY - p.y) < 3.4) {
        bestDist = d;
        targetPiece = p;
      }
    }
  }

  if (targetPiece && isDeckLike(targetPiece.type)) {
    const { lx, lz } = worldToLocalXZ(hitX, hitZ, targetPiece.x, targetPiece.z, targetPiece.rotY);
    const deckThickness = targetPiece.type === 'waterDock' ? 0.24 : 0.22;
    const floorTop = targetPiece.y + deckThickness;

    if (isDeckLike(pieceType)) {
      const offLX = Math.abs(lx) >= Math.abs(lz) ? (lx >= 0 ? 4.0 : -4.0) : 0;
      const offLZ = Math.abs(lz) > Math.abs(lx) ? (lz >= 0 ? 4.0 : -4.0) : 0;
      const wOff = localToWorldDirXZ(offLX, offLZ, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: targetPiece.y,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }

    if (isDecorProp(pieceType)) {
      const snapLX = Math.max(-1.6, Math.min(1.6, Math.round(lx * 2) / 2));
      const snapLZ = Math.max(-1.6, Math.min(1.6, Math.round(lz * 2) / 2));
      const wOff = localToWorldDirXZ(snapLX, snapLZ, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: floorTop,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }

    if (
      pieceType === 'plankWall' ||
      pieceType === 'glassWall' ||
      pieceType === 'doorway' ||
      pieceType === 'glassRail' ||
      pieceType === 'glassArch'
    ) {
      let offLX = 0;
      let offLZ = 0;
      let edgeRot = 0;
      if (Math.abs(lx) >= Math.abs(lz)) {
        offLX = lx >= 0 ? 2.0 : -2.0;
        edgeRot = Math.PI / 2;
      } else {
        offLZ = lz >= 0 ? 2.0 : -2.0;
        edgeRot = 0;
      }
      const wOff = localToWorldDirXZ(offLX, offLZ, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: floorTop,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + edgeRot + manualRotY,
      };
    }

    if (pieceType === 'pillar') {
      const wOff = localToWorldDirXZ(lx >= 0 ? 2.0 : -2.0, lz >= 0 ? 2.0 : -2.0, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: floorTop,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }

    if (pieceType === 'slopedRoof') {
      return {
        x: targetPiece.x,
        y: floorTop + STORY_HEIGHT,
        z: targetPiece.z,
        rotY: targetPiece.rotY + manualRotY,
      };
    }

    if (pieceType === 'stairs') {
      if (Math.abs(lx) < 1.35 && Math.abs(lz) < 1.35) {
        return {
          x: targetPiece.x,
          y: floorTop,
          z: targetPiece.z,
          rotY: targetPiece.rotY + manualRotY,
        };
      }
      const offLX = Math.abs(lx) >= Math.abs(lz) ? (lx >= 0 ? 3.4 : -3.4) : 0;
      const offLZ = Math.abs(lz) > Math.abs(lx) ? (lz >= 0 ? 3.4 : -3.4) : 0;
      const wOff = localToWorldDirXZ(offLX, offLZ, targetPiece.rotY);
      const sx = targetPiece.x + wOff.wx;
      const sz = targetPiece.z + wOff.wz;
      return {
        x: Math.round(sx * 100) / 100,
        y: Math.max(groundHeightAt(sx, sz), WATER_SURFACE_Y - 0.16, targetPiece.y - 1.18),
        z: Math.round(sz * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }
  }

  if (
    targetPiece &&
    (targetPiece.type === 'plankWall' ||
      targetPiece.type === 'glassWall' ||
      targetPiece.type === 'doorway' ||
      targetPiece.type === 'pillar')
  ) {
    const { lx } = worldToLocalXZ(hitX, hitZ, targetPiece.x, targetPiece.z, targetPiece.rotY);
    if (pieceType === 'slopedRoof') {
      // If a floor/dock sits beside this wall, center roof over that bay cleanly
      let anchorFloor: PlacedBuildPiece | null = null;
      let bestFDist = 3.2;
      for (let i = 0; i < existingPieces.length; i++) {
        const f = existingPieces[i];
        if (!isDeckLike(f.type)) continue;
        const d = Math.hypot(f.x - targetPiece.x, f.z - targetPiece.z);
        if (d < bestFDist && Math.abs(f.y + 0.22 - targetPiece.y) < 0.6) {
          bestFDist = d;
          anchorFloor = f;
        }
      }
      return {
        x: anchorFloor ? anchorFloor.x : targetPiece.x,
        y: targetPiece.y + STORY_HEIGHT,
        z: anchorFloor ? anchorFloor.z : targetPiece.z,
        rotY: (anchorFloor ? anchorFloor.rotY : targetPiece.rotY) + manualRotY,
      };
    }

    if (pieceType === 'plankWall' || pieceType === 'glassWall' || pieceType === 'doorway') {
      if (hitY >= targetPiece.y + 2.0) {
        return {
          x: targetPiece.x,
          y: targetPiece.y + STORY_HEIGHT,
          z: targetPiece.z,
          rotY: targetPiece.rotY + manualRotY,
        };
      }
      const wOff = localToWorldDirXZ(lx >= 0 ? 4.0 : -4.0, 0, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: targetPiece.y,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }
  }

  if (targetPiece?.type === 'stairs') {
    if (pieceType === 'stairs') {
      // Stair-on-stair continuous climb toward upper story
      const wOff = localToWorldDirXZ(0, -2.8, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: Math.round((targetPiece.y + 1.4) * 100) / 100,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }
    if (isDeckLike(pieceType)) {
      const deckThickness = pieceType === 'waterDock' ? 0.24 : 0.22;
      const wOff = localToWorldDirXZ(0, -3.4, targetPiece.rotY);
      return {
        x: Math.round((targetPiece.x + wOff.wx) * 100) / 100,
        y: Math.round((targetPiece.y + 1.4 - deckThickness) * 100) / 100,
        z: Math.round((targetPiece.z + wOff.wz) * 100) / 100,
        rotY: targetPiece.rotY + manualRotY,
      };
    }
  }

  // Open terrain / water placement: 0.5m fine grid for decor props, 2m structural bay grid for buildings
  const grid = isDecorProp(pieceType) ? 0.5 : 2.0;
  const x = Math.round(hitX / grid) * grid;
  const z = Math.round(hitZ / grid) * grid;
  const gY = groundHeightAt(x, z);
  const deckUnder = resolveBuiltFloorHeight(x, z, hitY + 0.4, existingPieces, 0.05);
  const surfaceY = Number.isFinite(deckUnder) ? Math.max(gY, deckUnder) : gY;

  if (pieceType === 'waterDock') {
    const overWater = gY < WATER_SURFACE_Y - 0.05 && !Number.isFinite(deckUnder);
    const dockY = overWater
      ? Math.round((WATER_SURFACE_Y - 0.16) * 100) / 100
      : surfaceY;
    return { x, y: dockY, z, rotY: manualRotY };
  }

  const y = Math.max(surfaceY, WATER_SURFACE_Y - 0.16);
  return { x, y, z, rotY: manualRotY };
}

/**
 * Fallback placement relative to player position/facing when mouse hasn't aimed yet.
 */
export function computeBuildPlacement(
  playerX: number,
  playerY: number,
  playerZ: number,
  facingYaw: number,
  pieceType: BuildPieceType,
  rotY: number,
  existingPieces: PlacedBuildPiece[],
): { x: number; y: number; z: number; rotY: number } {
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);

  const reach = pieceType === 'plankFloor' || pieceType === 'slopedRoof' || pieceType === 'waterDock' ? 4.4 : 3.4;
  const rawX = playerX + fwdX * reach;
  const rawZ = playerZ + fwdZ * reach;

  return computeMouseBuildPlacement({
    hitX: rawX,
    hitY: playerY,
    hitZ: rawZ,
    hitPieceId: null,
    pieceType,
    manualRotY: rotY,
    existingPieces,
  });
}

function worldToLocalXZ(
  wx: number,
  wz: number,
  px: number,
  pz: number,
  rotY: number,
): { lx: number; lz: number } {
  const dx = wx - px;
  const dz = wz - pz;
  const cos = Math.cos(-rotY);
  const sin = Math.sin(-rotY);
  return {
    lx: dx * cos - dz * sin,
    lz: dx * sin + dz * cos,
  };
}

function localToWorldDirXZ(lx: number, lz: number, rotY: number): { wx: number; wz: number } {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return {
    wx: lx * cos - lz * sin,
    wz: lx * sin + lz * cos,
  };
}

/**
 * Evaluates walkable floor/dock/stair/roof/planter top elevation across all player-built architectural pieces.
 */
export function resolveBuiltFloorHeight(
  px: number,
  pz: number,
  py: number,
  pieces: PlacedBuildPiece[],
  playerRadius: number,
): number {
  let maxFloor = -Infinity;
  const pad = playerRadius * 0.65;

  for (let i = 0; i < pieces.length; i++) {
    const b = pieces[i];
    const { lx, lz } = worldToLocalXZ(px, pz, b.x, b.z, b.rotY);

    if (b.type === 'plankFloor' || b.type === 'waterDock') {
      const topY = b.y + (b.type === 'waterDock' ? 0.24 : 0.22);
      if (Math.abs(lx) <= 2.0 + pad && Math.abs(lz) <= 2.0 + pad) {
        if (py >= topY - 0.55 && topY > maxFloor) {
          maxFloor = topY;
        }
      }
    } else if (b.type === 'stairs') {
      // Stairs rise from lz = +1.4 (bottom y) to lz = -1.4 (top y + 1.4)
      if (Math.abs(lx) <= 1.2 + pad && Math.abs(lz) <= 1.4 + pad) {
        const t = Math.max(0, Math.min(1, (1.4 - lz) / 2.8));
        const stairY = b.y + t * 1.4;
        if (py >= stairY - 0.6 && stairY > maxFloor) {
          maxFloor = stairY;
        }
      }
    } else if (b.type === 'slopedRoof') {
      // Roof slopes gently from lz = +2.2 (eave y) up to lz = -2.2 (ridge y + 1.35)
      if (Math.abs(lx) <= 2.1 + pad && Math.abs(lz) <= 2.2 + pad) {
        const t = Math.max(0, Math.min(1, (2.2 - lz) / 4.4));
        const roofY = b.y + 0.14 + t * 1.35;
        if (py >= roofY - 0.6 && roofY > maxFloor) {
          maxFloor = roofY;
        }
      }
    } else if (b.type === 'plankWall' || b.type === 'glassWall' || b.type === 'doorway') {
      const topY = b.y + STORY_HEIGHT;
      if (Math.abs(lx) <= 2.0 + pad && Math.abs(lz) <= 0.16 + pad) {
        if (py >= topY - 0.55 && topY > maxFloor) {
          maxFloor = topY;
        }
      }
    } else if (b.type === 'planterBox') {
      const topY = b.y + 0.56;
      if (Math.abs(lx) <= 1.05 + pad * 0.5 && Math.abs(lz) <= 0.44 + pad * 0.5) {
        if (py >= topY - 0.45 && topY > maxFloor) {
          maxFloor = topY;
        }
      }
    }
  }

  return maxFloor;
}

/**
 * Pushes player cleanly out of solid built walls, doorway/arch piers, pillars, railings, and lamps
 * while keeping doorway and glass arch centers freely walk-through.
 */
export function resolveBuiltCollisions(
  player: { x: number; y: number; z: number },
  pieces: PlacedBuildPiece[],
  playerRadius: number,
): void {
  const pushLocalBox = (
    b: PlacedBuildPiece,
    centerLocalX: number,
    centerLocalZ: number,
    halfW: number,
    halfD: number,
    bottomY: number,
    topY: number,
  ) => {
    if (player.y >= topY - 0.45 || player.y + 1.66 <= bottomY) return;

    const { lx, lz } = worldToLocalXZ(player.x, player.z, b.x, b.z, b.rotY);
    const dx = lx - centerLocalX;
    const dz = lz - centerLocalZ;
    const hw = halfW + playerRadius;
    const hd = halfD + playerRadius;

    if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
      const penX = hw - Math.abs(dx);
      const penZ = hd - Math.abs(dz);
      let pushLX = 0;
      let pushLZ = 0;
      if (penX < penZ) {
        pushLX = dx >= 0 ? penX : -penX;
      } else {
        pushLZ = dz >= 0 ? penZ : -penZ;
      }
      const worldPush = localToWorldDirXZ(pushLX, pushLZ, b.rotY);
      player.x += worldPush.wx;
      player.z += worldPush.wz;
    }
  };

  for (let i = 0; i < pieces.length; i++) {
    const b = pieces[i];
    if (b.type === 'plankWall' || b.type === 'glassWall') {
      pushLocalBox(b, 0, 0, 2.0, 0.11, b.y, b.y + STORY_HEIGHT);
    } else if (b.type === 'doorway') {
      // Left jamb (-2.0..-0.95) and Right jamb (+0.95..+2.0), leaving 1.9m open doorway center
      pushLocalBox(b, -1.475, 0, 0.525, 0.11, b.y, b.y + STORY_HEIGHT);
      pushLocalBox(b, 1.475, 0, 0.525, 0.11, b.y, b.y + STORY_HEIGHT);
    } else if (b.type === 'glassArch') {
      // Wide open 3.2m arch center with twin outer piers at ±1.82
      pushLocalBox(b, -1.82, 0, 0.22, 0.48, b.y, b.y + 3.1);
      pushLocalBox(b, 1.82, 0, 0.22, 0.48, b.y, b.y + 3.1);
    } else if (b.type === 'pillar') {
      pushLocalBox(b, 0, 0, 0.16, 0.16, b.y, b.y + STORY_HEIGHT);
    } else if (b.type === 'glassRail') {
      pushLocalBox(b, 0, 0, 2.0, 0.08, b.y, b.y + 1.05);
    } else if (b.type === 'plankFloor' || b.type === 'waterDock') {
      pushLocalBox(b, 0, 0, 2.0, 2.0, b.y, b.y + (b.type === 'waterDock' ? 0.24 : 0.22));
    } else if (b.type === 'bubbleLamp') {
      pushLocalBox(b, 0, 0, 0.34, 0.34, b.y, b.y + 2.3);
    } else if (b.type === 'planterBox') {
      pushLocalBox(b, 0, 0, 1.05, 0.44, b.y, b.y + 0.56);
    } else if (b.type === 'stairs') {
      const { lx, lz } = worldToLocalXZ(player.x, player.z, b.x, b.z, b.rotY);
      const t = Math.max(0, Math.min(1, (1.4 - lz) / 2.8));
      const rampTopY = b.y + t * 1.4;
      // Only block when body is below the ramp surface (walking into back/sides underneath stairs)
      if (player.y < rampTopY - 0.52 && player.y + 1.65 > b.y) {
        pushLocalBox(b, 0, 0, 1.18, 1.4, b.y, rampTopY);
      }
    }
  }
}

/**
 * Resolves upward head-bonk collisions against overhead built floors, water docks, and sloped roofs.
 */
export function resolveBuiltCeilings(
  player: { x: number; y: number; z: number; vy: number },
  prevY: number,
  pieces: PlacedBuildPiece[],
  playerRadius: number,
): void {
  if (player.vy <= 0) return;
  const headHeight = 1.68;
  const pad = playerRadius * 0.55;

  for (let i = 0; i < pieces.length; i++) {
    const b = pieces[i];
    if (b.type === 'plankFloor' || b.type === 'waterDock' || b.type === 'slopedRoof') {
      const { lx, lz } = worldToLocalXZ(player.x, player.z, b.x, b.z, b.rotY);
      const hw = b.type === 'slopedRoof' ? 2.05 : 2.0;
      const hd = b.type === 'slopedRoof' ? 2.15 : 2.0;
      if (Math.abs(lx) <= hw + pad && Math.abs(lz) <= hd + pad) {
        let bottomY = b.y;
        if (b.type === 'slopedRoof') {
          const t = Math.max(0, Math.min(1, (2.2 - lz) / 4.4));
          bottomY = b.y + t * 1.35;
        }
        if (prevY + headHeight <= bottomY + 0.08 && player.y + headHeight > bottomY) {
          player.y = bottomY - headHeight;
          player.vy = -0.5;
        }
      }
    }
  }
}

const STORAGE_KEY = 'aerostride_house_v1';

export function loadSavedHouse(): PlacedBuildPiece[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PlacedBuildPiece =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.type === 'string' &&
        typeof item.x === 'number' &&
        typeof item.y === 'number' &&
        typeof item.z === 'number' &&
        typeof item.rotY === 'number',
    );
  } catch {
    return [];
  }
}

export function saveHouseToStorage(pieces: PlacedBuildPiece[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pieces));
  } catch {
    // Ignore storage quota errors
  }
}
