import {
  resolveBuiltCeilings,
  resolveBuiltCollisions,
  resolveBuiltFloorHeight,
  type PlacedBuildPiece,
} from './building';
import {
  groundHeightAt,
  JumpPadDef,
  ObstacleDef,
  PlatformDef,
  WATER_SURFACE_Y,
  WORLD_RADIUS,
} from './worldData';

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  grounded: boolean;
  isSwimming: boolean;
  swimSubmerge: number;
  swimStrokePhase: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeldPrev: boolean;
  squashX: number;
  squashY: number;
  gaitPhase: number;
  speed: number;
  maxSpeedReached: number;
  isSprinting: boolean;
  turnRate: number;
  forwardAccel: number;
  airTime: number;
  landingCushion: number;
  lastStepMilestone: number;
  lastSwimMilestone: number;
  ridingDolphinId: string | null;
  ridePitch: number;
  rideRoll: number;
  rideAirborne: boolean;
  fishingEquipped: boolean;
  fishingPhase: 'idle' | 'casting' | 'waiting' | 'biting' | 'reeling' | 'caught';
  fishingPhaseTimer: number;
  fishingReelHeld: boolean;
  events: {
    jumped: boolean;
    landed: boolean;
    padBoosted: boolean;
    stepped: boolean;
    splashed: boolean;
    swimStroked: boolean;
  };
}

export interface CameraRigState {
  yaw: number;
  pitch: number;
  distance: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  posX: number;
  posY: number;
  posZ: number;
  fov: number;
  trauma: number;
}

export interface ControllerInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  orbitDeltaX: number;
  orbitDeltaY: number;
  zoomDelta: number;
}

export const PLAYER_RADIUS = 0.45;
export const WALK_SPEED = 7.4;
export const SPRINT_SPEED = 11.8;
export const SWIM_SPEED = 6.4;
export const SWIM_SPRINT_SPEED = 9.6;
export const ACCEL_GROUND = 36.0;
export const DECEL_GROUND = 28.0;
export const ACCEL_AIR = 14.0;
export const ACCEL_SWIM = 18.0;
export const GRAVITY = 28.0;
export const JUMP_VELOCITY = 10.6;
export const SWIM_LEAP_VELOCITY = 9.2;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.13;

export function createInitialPlayerState(): PlayerState {
  // Spawn at open plaza (0, 0, 5) facing North (-Z) toward the sunlit glass monument arch
  return {
    x: 0,
    y: groundHeightAt(0, 5),
    z: 5,
    vx: 0,
    vy: 0,
    vz: 0,
    facingYaw: Math.PI, // local +Z model rotated by PI faces -Z (toward monument)
    grounded: true,
    isSwimming: false,
    swimSubmerge: 0,
    swimStrokePhase: 0,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    jumpHeldPrev: false,
    squashX: 1,
    squashY: 1,
    gaitPhase: 0,
    speed: 0,
    maxSpeedReached: 0,
    isSprinting: false,
    turnRate: 0,
    forwardAccel: 0,
    airTime: 0,
    landingCushion: 0,
    lastStepMilestone: 0,
    lastSwimMilestone: 0,
    ridingDolphinId: null,
    ridePitch: 0,
    rideRoll: 0,
    rideAirborne: false,
    fishingEquipped: false,
    fishingPhase: 'idle',
    fishingPhaseTimer: 0,
    fishingReelHeld: false,
    events: {
      jumped: false,
      landed: false,
      padBoosted: false,
      stepped: false,
      splashed: false,
      swimStroked: false,
    },
  };
}

export function createInitialCameraRig(player: PlayerState): CameraRigState {
  const yaw = 0.12; // subtle cinematic offset revealing river coves, bridge, globe, hills, skyline & sunburst
  const pitch = 0.13;
  const distance = 5.6;
  const targetX = player.x;
  const targetY = player.y + 1.5;
  const targetZ = player.z;
  return {
    yaw,
    pitch,
    distance,
    targetX,
    targetY,
    targetZ,
    posX: targetX + Math.sin(yaw) * Math.cos(pitch) * distance,
    posY: targetY + Math.sin(pitch) * distance,
    posZ: targetZ + Math.cos(yaw) * Math.cos(pitch) * distance,
    fov: 54,
    trauma: 0,
  };
}

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const alpha = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * alpha;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  const alpha = 1 - Math.exp(-lambda * dt);
  return normalizeAngle(current + diff * alpha);
}

/**
 * Computes normalized camera-relative XZ movement intent from input flags and camera yaw.
 */
export function computeCameraRelativeMove(
  input: Pick<ControllerInput, 'forward' | 'backward' | 'left' | 'right'>,
  cameraYaw: number,
): { x: number; z: number } {
  const forwardAxis = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const rightAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (forwardAxis === 0 && rightAxis === 0) {
    return { x: 0, z: 0 };
  }

  // Camera sits at (+sin(yaw), +cos(yaw)) relative to player; looking forward is (-sin(yaw), -cos(yaw))
  const fwdX = -Math.sin(cameraYaw);
  const fwdZ = -Math.cos(cameraYaw);
  const rgtX = Math.cos(cameraYaw);
  const rgtZ = -Math.sin(cameraYaw);

  const rx = fwdX * forwardAxis + rgtX * rightAxis;
  const rz = fwdZ * forwardAxis + rgtZ * rightAxis;
  const len = Math.hypot(rx, rz);
  if (len < 1e-6) {
    return { x: 0, z: 0 };
  }
  return { x: rx / len, z: rz / len };
}

function isInsidePlatformFootprint(px: number, pz: number, p: PlatformDef, pad = 0.2): boolean {
  if (p.shape === 'cylinder') {
    const r = (p.radius ?? 1) + pad;
    return (px - p.x) * (px - p.x) + (pz - p.z) * (pz - p.z) <= r * r;
  }
  const hw = (p.halfW ?? 1) + pad;
  const hd = (p.halfD ?? 1) + pad;
  return Math.abs(px - p.x) <= hw && Math.abs(pz - p.z) <= hd;
}

export function computeFloorHeight(
  px: number,
  pz: number,
  py: number,
  platforms: PlatformDef[],
  builtPieces: PlacedBuildPiece[] = [],
): number {
  let floorY = groundHeightAt(px, pz);
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (isInsidePlatformFootprint(px, pz, p, PLAYER_RADIUS * 0.65)) {
      // Allow stepping up smoothly or landing on top if feet are near/above topY
      if (py >= p.topY - 0.55 && p.topY > floorY) {
        floorY = p.topY;
      }
    }
  }
  if (builtPieces.length > 0) {
    const builtY = resolveBuiltFloorHeight(px, pz, py, builtPieces, PLAYER_RADIUS);
    if (builtY > floorY) {
      floorY = builtY;
    }
  }
  return floorY;
}

export function stepPlayer(
  player: PlayerState,
  input: ControllerInput,
  cameraYaw: number,
  rawDt: number,
  platforms: PlatformDef[],
  obstacles: ObstacleDef[],
  jumpPads: JumpPadDef[],
  builtPieces: PlacedBuildPiece[] = [],
): void {
  const dt = Math.min(rawDt, 0.05);
  player.events.jumped = false;
  player.events.landed = false;
  player.events.padBoosted = false;
  player.events.stepped = false;
  player.events.splashed = false;
  player.events.swimStroked = false;

  // 1. Movement intent
  const move = computeCameraRelativeMove(input, cameraYaw);
  const hasMove = move.x !== 0 || move.z !== 0;
  player.isSprinting = input.sprint && hasMove;

  const targetSpeed = hasMove
    ? player.isSwimming
      ? player.isSprinting
        ? SWIM_SPRINT_SPEED
        : SWIM_SPEED
      : player.isSprinting
        ? SPRINT_SPEED
        : WALK_SPEED
    : 0;
  const targetVx = move.x * targetSpeed;
  const targetVz = move.z * targetSpeed;

  const accel = player.isSwimming
    ? ACCEL_SWIM
    : player.grounded
      ? hasMove
        ? ACCEL_GROUND
        : DECEL_GROUND
      : ACCEL_AIR;
  const prevSpeed = Math.hypot(player.vx, player.vz);
  player.vx = dampValue(player.vx, targetVx, accel * 0.35, dt);
  player.vz = dampValue(player.vz, targetVz, accel * 0.35, dt);

  if (!hasMove && Math.hypot(player.vx, player.vz) < 0.06) {
    player.vx = 0;
    player.vz = 0;
  }
  const nextSpeed = Math.hypot(player.vx, player.vz);
  const rawForwardAccel = (nextSpeed - prevSpeed) / Math.max(dt, 0.001);
  player.forwardAccel = dampValue(
    player.forwardAccel,
    Math.max(-18, Math.min(18, rawForwardAccel)),
    10,
    dt,
  );

  // Smoothly turn character toward movement direction and track angular turnRate for banking
  let instantTurnRate = 0;
  if (hasMove) {
    const prevFacing = player.facingYaw;
    const targetYaw = Math.atan2(move.x, move.z);
    player.facingYaw = dampAngle(player.facingYaw, targetYaw, player.isSwimming ? 10 : 14, dt);
    instantTurnRate = normalizeAngle(player.facingYaw - prevFacing) / Math.max(dt, 0.001);
  }
  player.turnRate = dampValue(player.turnRate, Math.max(-8, Math.min(8, instantTurnRate)), 12, dt);

  // 2. Coyote & Jump Buffering / Swim Water Leap
  if (player.grounded && !player.isSwimming) {
    player.coyoteTimer = COYOTE_TIME;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    player.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (player.isSwimming && input.jumpJustPressed) {
    player.vy = SWIM_LEAP_VELOCITY;
    player.squashX = 0.86;
    player.squashY = 1.18;
    player.events.splashed = true;
    player.events.jumped = true;
    player.jumpBufferTimer = 0;
  } else if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.squashX = 0.84;
    player.squashY = 1.22;
    player.events.jumped = true;
  }

  // Variable jump height cut if jump released early while rising out of water/ground
  if (!player.isSwimming && !input.jumpHeld && player.jumpHeldPrev && player.vy > 2.5) {
    player.vy *= 0.48;
  }
  player.jumpHeldPrev = input.jumpHeld;

  // 3. Gravity or Buoyancy integration
  if (!player.isSwimming) {
    player.vy -= GRAVITY * dt;
  }

  const prevY = player.y;
  const preResolveX = player.x + player.vx * dt;
  const preResolveZ = player.z + player.vz * dt;
  player.x = preResolveX;
  player.z = preResolveZ;
  player.y += player.vy * dt;

  // 4. Platform ceiling head-bonk & side push-out (for floating decks & tall pedestals)
  const headHeight = 1.68;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const bottomY = p.topY - p.height;
    if (
      player.vy > 0 &&
      isInsidePlatformFootprint(player.x, player.z, p, PLAYER_RADIUS * 0.55) &&
      prevY + headHeight <= bottomY + 0.08 &&
      player.y + headHeight > bottomY
    ) {
      player.y = bottomY - headHeight;
      player.vy = -0.5;
    }
    if (player.y < p.topY - 0.55 && player.y + headHeight > bottomY) {
      if (p.shape === 'cylinder') {
        const minDist = (p.radius ?? 1) + PLAYER_RADIUS;
        const dx = player.x - p.x;
        const dz = player.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 1e-5) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = minDist - dist;
          player.x += nx * push;
          player.z += nz * push;
          const vn = player.vx * nx + player.vz * nz;
          if (vn < 0) {
            player.vx -= vn * nx;
            player.vz -= vn * nz;
          }
        }
      } else {
        const hw = (p.halfW ?? 1) + PLAYER_RADIUS;
        const hd = (p.halfD ?? 1) + PLAYER_RADIUS;
        const dx = player.x - p.x;
        const dz = player.z - p.z;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
          const penX = hw - Math.abs(dx);
          const penZ = hd - Math.abs(dz);
          if (penX < penZ) {
            const sgn = dx >= 0 ? 1 : -1;
            player.x += sgn * penX;
            if (player.vx * sgn < 0) player.vx = 0;
          } else {
            const sgn = dz >= 0 ? 1 : -1;
            player.z += sgn * penZ;
            if (player.vz * sgn < 0) player.vz = 0;
          }
        }
      }
    }
  }

  // 5. Pillar / tree / monument obstacle radial collision with velocity sliding
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (player.y < o.topY && player.y + headHeight > o.bottomY) {
      const minDist = o.radius + PLAYER_RADIUS;
      const dx = player.x - o.x;
      const dz = player.z - o.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 1e-5) {
        const nx = dx / dist;
        const nz = dz / dist;
        const push = minDist - dist;
        player.x += nx * push;
        player.z += nz * push;
        const vn = player.vx * nx + player.vz * nz;
        if (vn < 0) {
          player.vx -= vn * nx;
          player.vz -= vn * nz;
        }
      }
    }
  }

  // 5b. Player-built house wall, doorway jamb, stairs underside, ceiling & post collisions
  if (builtPieces.length > 0) {
    resolveBuiltCeilings(player, prevY, builtPieces, PLAYER_RADIUS);
    const beforeBuiltX = player.x;
    const beforeBuiltZ = player.z;
    resolveBuiltCollisions(player, builtPieces, PLAYER_RADIUS);
    const pushX = player.x - beforeBuiltX;
    const pushZ = player.z - beforeBuiltZ;
    const pushLen = Math.hypot(pushX, pushZ);
    if (pushLen > 1e-4) {
      const nx = pushX / pushLen;
      const nz = pushZ / pushLen;
      const vn = player.vx * nx + player.vz * nz;
      if (vn < 0) {
        player.vx -= vn * nx;
        player.vz -= vn * nz;
      }
    }
  }

  // 6. Soft circular world boundary
  const distFromCenter = Math.hypot(player.x, player.z);
  if (distFromCenter > WORLD_RADIUS) {
    const scale = WORLD_RADIUS / distFromCenter;
    player.x *= scale;
    player.z *= scale;
  }

  // 7. Floor / platform landing & Swimming water-volume buoyancy resolution
  const floorY = computeFloorHeight(player.x, player.z, prevY, platforms, builtPieces);
  const wasGrounded = player.grounded;
  const wasSwimming = player.isSwimming;
  const deepWater = floorY < WATER_SURFACE_Y - 0.52;
  const swimSurfaceTarget = Math.max(floorY + 0.04, WATER_SURFACE_Y - 0.92);

  if (deepWater && player.y <= WATER_SURFACE_Y - 0.30) {
    player.isSwimming = true;
    player.grounded = false;

    if (!wasSwimming) {
      if (player.vy < -1.8) {
        player.events.splashed = true;
        player.landingCushion = 0.25;
      }
      player.vy *= 0.45;
    }

    const desiredSwimY = input.jumpHeld ? swimSurfaceTarget + 0.28 : swimSurfaceTarget;
    const depthDiff = desiredSwimY - player.y;
    player.vy += (depthDiff * 20.0 - player.vy * 6.8) * dt;
    player.y += player.vy * dt;

    if (player.y < floorY) {
      player.y = floorY;
      if (player.vy < 0) player.vy = 0;
    }
  } else {
    player.isSwimming = false;
    if (player.y <= floorY && player.vy <= 0) {
      const impactVy = -player.vy;
      player.y = floorY;
      player.vy = 0;
      player.grounded = true;
      if (!wasGrounded && impactVy > 3.2) {
        const intensity = Math.min(1, impactVy / 14);
        player.squashX = 1 + 0.24 * intensity;
        player.squashY = 1 - 0.22 * intensity;
        player.landingCushion = Math.max(player.landingCushion, intensity);
        player.events.landed = true;
      }
    } else if (player.y > floorY + 0.08) {
      player.grounded = false;
    }
  }

  player.swimSubmerge = dampValue(player.swimSubmerge, player.isSwimming ? 1 : 0, 10, dt);
  player.landingCushion = Math.max(0, player.landingCushion - dt * 4.5);
  player.airTime = !player.grounded && !player.isSwimming ? player.airTime + dt : 0;

  // 8. Jump Pads
  for (let i = 0; i < jumpPads.length; i++) {
    const pad = jumpPads[i];
    const dXZ = Math.hypot(player.x - pad.x, player.z - pad.z);
    if (dXZ <= pad.radius && Math.abs(player.y - pad.y) <= 0.65 && player.vy <= 2.0) {
      player.vy = pad.boostVelocity;
      player.grounded = false;
      player.isSwimming = false;
      player.coyoteTimer = 0;
      player.squashX = 0.78;
      player.squashY = 1.28;
      player.events.padBoosted = true;
    }
  }

  // 9. Squash & stretch recovery, distance-synced gait phase & swim stroke milestones
  player.squashX = dampValue(player.squashX, 1, 14, dt);
  player.squashY = dampValue(player.squashY, 1, 14, dt);

  player.speed = Math.hypot(player.vx, player.vz);
  if (player.speed > player.maxSpeedReached) {
    player.maxSpeedReached = player.speed;
  }

  if (player.isSwimming) {
    const strokeRate = player.speed > 0.35 ? player.speed * 1.18 : 2.15;
    player.swimStrokePhase += strokeRate * dt;
    if (player.speed > 1.2) {
      const swimMilestone = Math.floor(player.swimStrokePhase / Math.PI);
      if (swimMilestone > player.lastSwimMilestone) {
        player.lastSwimMilestone = swimMilestone;
        player.events.swimStroked = true;
      }
    }
  } else if (player.grounded && player.speed > 0.25) {
    player.gaitPhase += player.speed * dt * 1.45;
    const stepMilestone = Math.floor(player.gaitPhase / Math.PI);
    if (stepMilestone > player.lastStepMilestone) {
      player.lastStepMilestone = stepMilestone;
      player.events.stepped = true;
    }
  }
}

export function stepCamera(
  rig: CameraRigState,
  player: PlayerState,
  input: Pick<ControllerInput, 'orbitDeltaX' | 'orbitDeltaY' | 'zoomDelta'>,
  rawDt: number,
  obstacles: ObstacleDef[],
): void {
  const dt = Math.min(rawDt, 0.05);

  rig.yaw = normalizeAngle(rig.yaw - input.orbitDeltaX);
  rig.pitch = Math.max(-0.08, Math.min(1.12, rig.pitch + input.orbitDeltaY));
  rig.distance = Math.max(4.0, Math.min(12.5, rig.distance + input.zoomDelta));

  // Smooth target anchor at character chest/shoulders
  const desiredTargetX = player.x;
  const desiredTargetY = player.y + 1.38;
  const desiredTargetZ = player.z;

  rig.targetX = dampValue(rig.targetX, desiredTargetX, 16, dt);
  rig.targetY = dampValue(rig.targetY, desiredTargetY, 12, dt);
  rig.targetZ = dampValue(rig.targetZ, desiredTargetZ, 16, dt);

  // Compute ideal camera offset & pull-in against pillars/terrain
  const dirX = Math.sin(rig.yaw) * Math.cos(rig.pitch);
  const dirY = Math.sin(rig.pitch);
  const dirZ = Math.cos(rig.yaw) * Math.cos(rig.pitch);

  let effectiveDist = rig.distance;

  // Raymarch short steps from target toward camera against obstacle cylinders
  const steps = 8;
  for (let s = 1; s <= steps; s++) {
    const d = (rig.distance * s) / steps;
    const sx = rig.targetX + dirX * d;
    const sy = rig.targetY + dirY * d;
    const sz = rig.targetZ + dirZ * d;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (sy >= o.bottomY && sy <= o.topY + 0.3) {
        const distToAxis = Math.hypot(sx - o.x, sz - o.z);
        if (distToAxis < o.radius + 0.35) {
          effectiveDist = Math.min(effectiveDist, Math.max(2.2, d - 0.35));
        }
      }
    }
  }

  let desiredPosX = rig.targetX + dirX * effectiveDist;
  let desiredPosY = rig.targetY + dirY * effectiveDist;
  let desiredPosZ = rig.targetZ + dirZ * effectiveDist;

  // Prevent camera clipping below ground or underwater surface
  const terrainAtCam = groundHeightAt(desiredPosX, desiredPosZ);
  const minCamY = Math.max(terrainAtCam + 0.55, WATER_SURFACE_Y + 0.35);
  if (desiredPosY < minCamY) {
    desiredPosY = minCamY;
  }

  rig.posX = dampValue(rig.posX, desiredPosX, 18, dt);
  rig.posY = dampValue(rig.posY, desiredPosY, 18, dt);
  rig.posZ = dampValue(rig.posZ, desiredPosZ, 18, dt);

  // Subtle sprint / dolphin-glide FOV kick
  const targetFov =
    player.ridingDolphinId && player.speed > 12
      ? 64
      : player.isSprinting && player.speed > 5
        ? 61
        : 54;
  rig.fov = dampValue(rig.fov, targetFov, 7, dt);

  if (player.events.padBoosted) {
    rig.trauma = Math.min(1, rig.trauma + 0.45);
  } else if (player.events.landed) {
    rig.trauma = Math.min(1, rig.trauma + 0.22);
  }
  rig.trauma = Math.max(0, rig.trauma - dt * 1.8);
}

/**
 * Seats the player cleanly onto a ridden dolphin and syncs motion/orientation state.
 */
export function syncPlayerToDolphin(
  player: PlayerState,
  dolphin: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    roll: number;
    speed: number;
    airborne: boolean;
    breachFlag: boolean;
    splashFlag: boolean;
  },
  rawDt: number,
): void {
  const dt = Math.min(rawDt, 0.05);
  player.events.jumped = dolphin.breachFlag;
  player.events.landed = false;
  player.events.padBoosted = false;
  player.events.stepped = false;
  player.events.splashed = dolphin.breachFlag || dolphin.splashFlag;
  player.events.swimStroked = false;

  const prevYaw = player.facingYaw;
  const prevSpeed = player.speed;
  // Offset slightly behind the dorsal saddle along the dolphin's forward heading
  const seatBack = -0.18;
  player.x = dolphin.x + Math.sin(dolphin.yaw) * seatBack;
  player.z = dolphin.z + Math.cos(dolphin.yaw) * seatBack;
  player.y = dolphin.y + 0.14;
  player.vx = dolphin.vx;
  player.vy = dolphin.vy;
  player.vz = dolphin.vz;
  player.facingYaw = dolphin.yaw;
  player.speed = dolphin.speed;
  const rawRideAccel = (dolphin.speed - prevSpeed) / Math.max(dt, 0.001);
  player.forwardAccel = dampValue(
    player.forwardAccel,
    Math.max(-18, Math.min(18, rawRideAccel)),
    10,
    dt,
  );
  player.airTime = dolphin.airborne ? player.airTime + dt : 0;
  player.isSprinting = dolphin.speed > 15;
  player.grounded = false;
  player.isSwimming = false;
  player.swimSubmerge = dampValue(player.swimSubmerge, 0, 12, dt);
  player.ridePitch = dolphin.pitch;
  player.rideRoll = dolphin.roll;
  player.rideAirborne = dolphin.airborne;
  player.turnRate = dampValue(
    player.turnRate,
    Math.max(-8, Math.min(8, normalizeAngle(dolphin.yaw - prevYaw) / Math.max(dt, 0.001))),
    12,
    dt,
  );
  player.squashX = dampValue(player.squashX, 1, 14, dt);
  player.squashY = dampValue(player.squashY, 1, 14, dt);
}
