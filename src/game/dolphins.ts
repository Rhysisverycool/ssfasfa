import { type PlacedBuildPiece, resolveBuiltCollisions } from './building';
import { dampAngle, dampValue, normalizeAngle, PLAYER_RADIUS } from './controller';
import {
  groundHeightAt,
  riverCenterZ,
  WATER_SURFACE_Y,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
} from './worldData';

export interface DolphinSimState {
  id: string;
  mode: 'circle' | 'river';
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  spanX: number;
  patrolSpeed: number;
  phase: number;
  scale: number;
  leapOffset: number;
  breachCooldown: number;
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
  tailPhase: number;
  airborne: boolean;
  wasAirborne: boolean;
  ridden: boolean;
  breachFlag: boolean;
  splashFlag: boolean;
}

export const DOLPHIN_CRUISE_SPEED = 13.8;
export const DOLPHIN_SPRINT_SPEED = 21.0;
export const DOLPHIN_LEAP_VELOCITY = 12.6;
export const DOLPHIN_MOUNT_RADIUS = 6.5;

function computePatrolPose(d: DolphinSimState, elapsed: number): {
  x: number;
  z: number;
  vx: number;
  vz: number;
} {
  const ang = elapsed * d.patrolSpeed + d.phase;
  if (d.mode === 'river') {
    const x = d.centerX + Math.sin(ang) * d.spanX;
    const z = riverCenterZ(x) + Math.cos(ang) * d.radiusZ;
    const eps = 0.02;
    const xNext = d.centerX + Math.sin(ang + eps) * d.spanX;
    const zNext = riverCenterZ(xNext) + Math.cos(ang + eps) * d.radiusZ;
    return {
      x,
      z,
      vx: ((xNext - x) / eps) * d.patrolSpeed,
      vz: ((zNext - z) / eps) * d.patrolSpeed,
    };
  }
  return {
    x: d.centerX + Math.cos(ang) * d.radiusX,
    z: d.centerZ + Math.sin(ang) * d.radiusZ,
    vx: -Math.sin(ang) * d.radiusX * d.patrolSpeed,
    vz: Math.cos(ang) * d.radiusZ * d.patrolSpeed,
  };
}

export function createInitialDolphins(): DolphinSimState[] {
  const specs: Array<{
    mode: 'circle' | 'river';
    centerX: number;
    centerZ: number;
    radiusX: number;
    radiusZ: number;
    spanX: number;
    patrolSpeed: number;
    phase: number;
    scale: number;
    leapOffset: number;
  }> = [
    // Friendly shore-accessible dolphins in Left & Right coves
    { mode: 'circle', centerX: -17, centerZ: -17, radiusX: 4.6, radiusZ: 4.0, spanX: 0, patrolSpeed: 0.72, phase: 0.2, scale: 1.12, leapOffset: 0.0 },
    { mode: 'circle', centerX: -21, centerZ: -19, radiusX: 6.0, radiusZ: 4.8, spanX: 0, patrolSpeed: 0.68, phase: 2.1, scale: 0.98, leapOffset: 1.3 },
    { mode: 'circle', centerX: 19, centerZ: -17, radiusX: 4.5, radiusZ: 3.9, spanX: 0, patrolSpeed: 0.76, phase: 1.8, scale: 1.1, leapOffset: 2.0 },
    // Main River & West Lagoon / South Bay pods
    { mode: 'river', centerX: -14, centerZ: 0, radiusX: 11, radiusZ: 2.2, spanX: 11, patrolSpeed: 0.58, phase: 0.4, scale: 1.14, leapOffset: 2.7 },
    { mode: 'river', centerX: 12, centerZ: 0, radiusX: 10, radiusZ: 2.0, spanX: 10, patrolSpeed: 0.62, phase: 2.6, scale: 1.05, leapOffset: 3.8 },
    { mode: 'river', centerX: 28, centerZ: 0, radiusX: 9, radiusZ: 2.2, spanX: 9, patrolSpeed: 0.6, phase: 4.1, scale: 1.0, leapOffset: 1.2 },
    { mode: 'circle', centerX: -42, centerZ: -28, radiusX: 8.2, radiusZ: 6.8, spanX: 0, patrolSpeed: 0.64, phase: 3.1, scale: 1.16, leapOffset: 4.4 },
    { mode: 'circle', centerX: -25, centerZ: 165, radiusX: 14, radiusZ: 11, spanX: 0, patrolSpeed: 0.52, phase: 1.1, scale: 1.2, leapOffset: 2.1 },
  ];

  return specs.map((s, idx) => {
    const state: DolphinSimState = {
      id: `dolphin_${idx}`,
      ...s,
      breachCooldown: 1.2 + (s.leapOffset % 3.5),
      x: s.centerX,
      y: WATER_SURFACE_Y - 0.28,
      z: s.mode === 'river' ? riverCenterZ(s.centerX) : s.centerZ,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      tailPhase: s.phase,
      airborne: false,
      wasAirborne: false,
      ridden: false,
      breachFlag: false,
      splashFlag: false,
    };
    const pose = computePatrolPose(state, 0);
    state.x = pose.x;
    state.z = pose.z;
    state.vx = pose.vx;
    state.vz = pose.vz;
    state.speed = Math.hypot(pose.vx, pose.vz);
    state.yaw = Math.atan2(pose.vx, pose.vz);
    return state;
  });
}

export function findNearestMountableDolphin(
  dolphins: DolphinSimState[],
  px: number,
  pz: number,
  maxRadius = DOLPHIN_MOUNT_RADIUS,
): DolphinSimState | null {
  let best: DolphinSimState | null = null;
  let bestDist = maxRadius;
  for (let i = 0; i < dolphins.length; i++) {
    const d = dolphins[i];
    const dist = Math.hypot(d.x - px, d.z - pz);
    if (dist <= bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

function resolveDolphinWorldCollisions(
  d: DolphinSimState,
  builtPieces: PlacedBuildPiece[],
): void {
  const radius = 0.68 * d.scale;

  // Pillars, bridge piers, monument arches
  for (let i = 0; i < WORLD_OBSTACLES.length; i++) {
    const o = WORLD_OBSTACLES[i];
    if (d.y < o.topY && d.y + 0.55 > o.bottomY) {
      const minDist = o.radius + radius;
      const dx = d.x - o.x;
      const dz = d.z - o.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 1e-5) {
        const nx = dx / dist;
        const nz = dz / dist;
        d.x += nx * (minDist - dist);
        d.z += nz * (minDist - dist);
        const vn = d.vx * nx + d.vz * nz;
        if (vn < 0) {
          d.vx -= 1.35 * vn * nx;
          d.vz -= 1.35 * vn * nz;
        }
      }
    }
  }

  // Platforms, bridge approaches, lagoon island, docks
  for (let i = 0; i < WORLD_PLATFORMS.length; i++) {
    const p = WORLD_PLATFORMS[i];
    const bottomY = p.topY - p.height;
    if (d.y < p.topY - 0.15 && d.y + 0.55 > bottomY) {
      if (p.shape === 'cylinder') {
        const minDist = (p.radius ?? 1) + radius;
        const dx = d.x - p.x;
        const dz = d.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 1e-5) {
          const nx = dx / dist;
          const nz = dz / dist;
          d.x += nx * (minDist - dist);
          d.z += nz * (minDist - dist);
          const vn = d.vx * nx + d.vz * nz;
          if (vn < 0) {
            d.vx -= 1.35 * vn * nx;
            d.vz -= 1.35 * vn * nz;
          }
        }
      } else {
        const hw = (p.halfW ?? 1) + radius;
        const hd = (p.halfD ?? 1) + radius;
        const dx = d.x - p.x;
        const dz = d.z - p.z;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
          const penX = hw - Math.abs(dx);
          const penZ = hd - Math.abs(dz);
          if (penX < penZ) {
            const sgn = dx >= 0 ? 1 : -1;
            d.x += sgn * penX;
            if (d.vx * sgn < 0) d.vx *= -0.45;
          } else {
            const sgn = dz >= 0 ? 1 : -1;
            d.z += sgn * penZ;
            if (d.vz * sgn < 0) d.vz *= -0.45;
          }
        }
      }
    }
  }

  // Player-built docks, walls & piers
  if (builtPieces.length > 0) {
    resolveBuiltCollisions(d, builtPieces, radius);
  }

  // Clamp above terrain bottom so dolphins never clip underground
  const floor = groundHeightAt(d.x, d.z);
  const minCenterY = floor + 0.28 * d.scale;
  if (d.y < minCenterY) {
    d.y = minCenterY;
    if (d.vy < 0) d.vy = Math.abs(d.vy) * 0.25;
    // Slide down shallow slope back into deep water if stranded on bank
    if (floor > WATER_SURFACE_Y - 0.35) {
      const eps = 1.0;
      const gx = groundHeightAt(d.x + eps, d.z) - groundHeightAt(d.x - eps, d.z);
      const gz = groundHeightAt(d.x, d.z + eps) - groundHeightAt(d.x, d.z - eps);
      const gl = Math.hypot(gx, gz);
      if (gl > 1e-4) {
        d.vx -= (gx / gl) * 3.8;
        d.vz -= (gz / gl) * 3.8;
      }
    }
  }
}

/**
 * Separates a swimming/wading player cleanly from un-ridden dolphins with buoyant momentum exchange.
 */
export function resolvePlayerDolphinInteractions(
  player: { x: number; y: number; z: number; vx: number; vz: number; ridingDolphinId: string | null },
  dolphins: DolphinSimState[],
): void {
  if (player.ridingDolphinId) return;
  for (let i = 0; i < dolphins.length; i++) {
    const d = dolphins[i];
    if (Math.abs(player.y - d.y) > 1.35) continue;
    const minDist = PLAYER_RADIUS + 0.62 * d.scale;
    const dx = player.x - d.x;
    const dz = player.z - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist && dist > 1e-4) {
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;
      player.x += nx * overlap * 0.6;
      player.z += nz * overlap * 0.6;
      d.x -= nx * overlap * 0.4;
      d.z -= nz * overlap * 0.4;
      const rvx = player.vx - d.vx;
      const rvz = player.vz - d.vz;
      const relN = rvx * nx + rvz * nz;
      if (relN < 0) {
        player.vx -= relN * 0.5 * nx;
        player.vz -= relN * 0.5 * nz;
        d.vx += relN * 0.45 * nx;
        d.vz += relN * 0.45 * nz;
      }
    }
  }
}

export interface DolphinRideInput {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpJustPressed: boolean;
}

/**
 * Advances ALL dolphins with real physics:
 * - Finite velocity/steering, Archimedes buoyancy, gravity, water drag, and breach impulses
 * - Shoreline keeping, terrain floor clamping, and obstacle/platform/built-piece collisions
 * - Pod separation between dolphins and responsive player riding control
 */
export function stepDolphins(
  dolphins: DolphinSimState[],
  elapsed: number,
  rawDt: number,
  riddenId: string | null,
  rideInput: DolphinRideInput,
  builtPieces: PlacedBuildPiece[] = [],
): void {
  const dt = Math.min(rawDt, 0.05);

  for (let i = 0; i < dolphins.length; i++) {
    const d = dolphins[i];
    d.breachFlag = false;
    d.splashFlag = false;
    d.breachCooldown = Math.max(0, d.breachCooldown - dt);

    if (d.id === riddenId) {
      d.ridden = true;
      const hasMove = rideInput.moveX !== 0 || rideInput.moveZ !== 0;
      const targetSpeed = hasMove
        ? rideInput.sprint
          ? DOLPHIN_SPRINT_SPEED
          : DOLPHIN_CRUISE_SPEED
        : 0;

      const targetVx = rideInput.moveX * targetSpeed;
      const targetVz = rideInput.moveZ * targetSpeed;
      d.vx = dampValue(d.vx, targetVx, hasMove ? 8.5 : 4.2, dt);
      d.vz = dampValue(d.vz, targetVz, hasMove ? 8.5 : 4.2, dt);

      let steerTurnRate = 0;
      if (hasMove) {
        const prevYaw = d.yaw;
        const targetYaw = Math.atan2(rideInput.moveX, rideInput.moveZ);
        d.yaw = dampAngle(d.yaw, targetYaw, 10, dt);
        steerTurnRate = normalizeAngle(d.yaw - prevYaw) / Math.max(dt, 0.001);
      }

      const nextX = d.x + d.vx * dt;
      const nextZ = d.z + d.vz * dt;
      const nextGround = groundHeightAt(nextX, nextZ);

      // Keep ridden dolphin gliding inside water basins unless soaring high mid-leap
      if (nextGround < WATER_SURFACE_Y - 0.35 || d.y > WATER_SURFACE_Y + 0.35) {
        d.x = nextX;
        d.z = nextZ;
      } else {
        const gxOnly = groundHeightAt(nextX, d.z);
        const gzOnly = groundHeightAt(d.x, nextZ);
        if (gxOnly < WATER_SURFACE_Y - 0.35) {
          d.x = nextX;
          d.vz *= -0.25;
        } else if (gzOnly < WATER_SURFACE_Y - 0.35) {
          d.z = nextZ;
          d.vx *= -0.25;
        } else {
          d.vx *= -0.2;
          d.vz *= -0.2;
        }
      }

      const inWater = d.y <= WATER_SURFACE_Y - 0.02;
      if (inWater && rideInput.jumpJustPressed) {
        d.vy = DOLPHIN_LEAP_VELOCITY;
        d.y = WATER_SURFACE_Y + 0.02;
        d.breachFlag = true;
      } else if (!inWater) {
        d.vy -= 23.0 * dt;
      } else {
        const cruiseDepth = WATER_SURFACE_Y - 0.08 + Math.sin(elapsed * 3.4) * 0.04;
        const depthDiff = cruiseDepth - d.y;
        d.vy += (depthDiff * 24.0 - d.vy * 8.0) * dt;
      }

      d.y += d.vy * dt;
      resolveDolphinWorldCollisions(d, builtPieces);

      const nowAirborne = d.y > WATER_SURFACE_Y + 0.04;
      if (d.wasAirborne && !nowAirborne) {
        d.splashFlag = true;
        d.vy *= 0.35;
      }
      d.airborne = nowAirborne;
      d.wasAirborne = nowAirborne;

      d.speed = Math.hypot(d.vx, d.vz);
      const hSpd = Math.max(4.5, d.speed);
      const desiredPitch = nowAirborne
        ? -Math.atan2(d.vy, hSpd) * 0.85
        : Math.sin(elapsed * 3.0) * 0.06 - Math.min(0.14, d.speed * 0.006);
      d.pitch = dampValue(d.pitch, desiredPitch, 12, dt);
      d.roll = dampValue(d.roll, Math.max(-0.45, Math.min(0.45, -steerTurnRate * 0.06)), 10, dt);
      d.tailPhase += (nowAirborne ? 11.5 : 4.2 + d.speed * 0.55) * dt;
      continue;
    }

    // === AUTONOMOUS PHYSICAL SWIMMING, BUOYANCY & BREACHING LEAPS ===
    if (d.ridden) {
      d.ridden = false;
      d.breachCooldown = 2.4;
      if (d.mode === 'circle') {
        d.phase = Math.atan2(d.z - d.centerZ, d.x - d.centerX) - elapsed * d.patrolSpeed;
      }
    }

    const pose = computePatrolPose(d, elapsed);
    const toTargetX = pose.x - d.x;
    const toTargetZ = pose.z - d.z;
    const targetDist = Math.hypot(toTargetX, toTargetZ);

    // Steering velocity seeks patrol point smoothly without teleportation
    const pullFactor = Math.min(1.8, targetDist * 0.45);
    const desiredVx = pose.vx + (targetDist > 0.2 ? (toTargetX / targetDist) * pullFactor * 3.2 : 0);
    const desiredVz = pose.vz + (targetDist > 0.2 ? (toTargetZ / targetDist) * pullFactor * 3.2 : 0);

    const inWater = d.y <= WATER_SURFACE_Y - 0.02;
    const steerLambda = inWater ? 3.8 : 0.6;
    d.vx = dampValue(d.vx, desiredVx, steerLambda, dt);
    d.vz = dampValue(d.vz, desiredVz, steerLambda, dt);

    const nextX = d.x + d.vx * dt;
    const nextZ = d.z + d.vz * dt;
    const nextGround = groundHeightAt(nextX, nextZ);

    if (nextGround < WATER_SURFACE_Y - 0.34 || d.y > WATER_SURFACE_Y + 0.25) {
      d.x = nextX;
      d.z = nextZ;
    } else {
      const gxOnly = groundHeightAt(nextX, d.z);
      const gzOnly = groundHeightAt(d.x, nextZ);
      if (gxOnly < WATER_SURFACE_Y - 0.34) {
        d.x = nextX;
        d.vz *= -0.45;
      } else if (gzOnly < WATER_SURFACE_Y - 0.34) {
        d.z = nextZ;
        d.vx *= -0.45;
      } else {
        d.vx *= -0.5;
        d.vz *= -0.5;
      }
    }

    const currentFloor = groundHeightAt(d.x, d.z);
    if (inWater) {
      // Trigger natural physical breach leap over deep water when cooldown expires
      if (
        d.breachCooldown <= 0 &&
        currentFloor < WATER_SURFACE_Y - 0.72 &&
        Math.hypot(d.vx, d.vz) > 1.8
      ) {
        d.vy = 8.4 + (d.leapOffset % 1.4);
        d.y = WATER_SURFACE_Y + 0.02;
        d.breachCooldown = 4.6 + (d.leapOffset % 1.8);
        d.breachFlag = true;
      } else {
        const targetDepth = Math.max(
          currentFloor + 0.3 * d.scale,
          WATER_SURFACE_Y - 0.26 + Math.sin(elapsed * 2.8 + d.phase) * 0.08,
        );
        const depthDiff = targetDepth - d.y;
        d.vy += (depthDiff * 20.0 - d.vy * 7.2) * dt;
      }
    } else {
      // Real gravity in air
      d.vy -= 22.0 * dt;
    }

    d.y += d.vy * dt;
    resolveDolphinWorldCollisions(d, builtPieces);

    const nowAirborne = d.y > WATER_SURFACE_Y + 0.04;
    if (d.wasAirborne && !nowAirborne) {
      d.splashFlag = true;
      d.vy *= 0.35;
    }
    d.airborne = nowAirborne;
    d.wasAirborne = nowAirborne;

    d.speed = Math.hypot(d.vx, d.vz);
    if (d.speed > 0.2) {
      const prevYaw = d.yaw;
      const targetYaw = Math.atan2(d.vx, d.vz);
      d.yaw = dampAngle(d.yaw, targetYaw, 8, dt);
      const turnRate = normalizeAngle(d.yaw - prevYaw) / Math.max(dt, 0.001);
      d.roll = dampValue(
        d.roll,
        Math.max(-0.42, Math.min(0.42, -turnRate * 0.08)),
        10,
        dt,
      );
    }

    const hSpd = Math.max(2.5, d.speed);
    const desiredPitch = nowAirborne
      ? -Math.atan2(d.vy, hSpd) * 0.9
      : -Math.atan2(d.vy, hSpd) * 0.55;
    d.pitch = dampValue(d.pitch, desiredPitch, 11, dt);
    d.tailPhase += (nowAirborne ? 11.2 : 5.0 + d.speed * 0.95) * dt;
  }

  // Dolphin-to-dolphin solid buoyant separation
  for (let i = 0; i < dolphins.length; i++) {
    const a = dolphins[i];
    for (let j = i + 1; j < dolphins.length; j++) {
      const b = dolphins[j];
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const minDist = (a.scale + b.scale) * 0.72;
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 1e-4) {
        const nx = dx / dist;
        const nz = dz / dist;
        const push = (minDist - dist) * 0.5;
        a.x += nx * push;
        a.z += nz * push;
        b.x -= nx * push;
        b.z -= nz * push;

        const rvx = a.vx - b.vx;
        const rvz = a.vz - b.vz;
        const relN = rvx * nx + rvz * nz;
        if (relN < 0) {
          a.vx -= relN * 0.45 * nx;
          a.vz -= relN * 0.45 * nz;
          b.vx += relN * 0.45 * nx;
          b.vz += relN * 0.45 * nz;
        }
      }
    }
  }
}
