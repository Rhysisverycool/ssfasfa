import { type PlacedBuildPiece, resolveBuiltCollisions } from './building';
import { dampAngle, dampValue, normalizeAngle } from './controller';
import {
  groundHeightAt,
  riverCenterZ,
  WATER_SURFACE_Y,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
} from './worldData';

export type FishKind = 'butterfly' | 'flying';

export interface FishSimState {
  id: string;
  kind: FishKind;
  homeX: number;
  homeZ: number;
  homeRadius: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  tailPhase: number;
  wingSpread: number;
  cruiseDepth: number;
  cruiseSpeed: number;
  leapCooldown: number;
  phase: number;
  scale: number;
  airborne: boolean;
  wasAirborne: boolean;
  breachFlag: boolean;
  splashFlag: boolean;
}

export interface FishDisturbance {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
}

export function createInitialFish(): FishSimState[] {
  const fish: FishSimState[] = [];

  // 38 Butterflyfish across Left Cove, Right Cove, West Lagoon, River & South Bay
  for (let i = 0; i < 38; i++) {
    const inLeftCove = i < 6;
    const inRightCove = i >= 6 && i < 11;
    const inLagoon = i >= 11 && i < 19;
    const inSouthBay = i >= 30;
    const riverX = -26 + (i - 19) * 5.2;

    const homeX = inLeftCove
      ? -20
      : inRightCove
        ? 22
        : inLagoon
          ? -42
          : inSouthBay
            ? -25 + (i - 33) * 4.5
            : riverX;
    const homeZ = inLeftCove
      ? -18
      : inRightCove
        ? -18
        : inLagoon
          ? -28
          : inSouthBay
            ? 165
            : riverCenterZ(riverX);
    const homeRadius =
      inLeftCove || inRightCove
        ? 6.2
        : inLagoon
          ? 10.5
          : inSouthBay
            ? 14.0
            : 5.5;

    const ang = i * 1.15;
    const spawnR = (0.35 + (i % 4) * 0.16) * homeRadius;
    const x = homeX + Math.cos(ang) * spawnR;
    const z = homeZ + Math.sin(ang) * spawnR;
    const floor = groundHeightAt(x, z);
    const desiredY = WATER_SURFACE_Y - 0.36 - (i % 3) * 0.14;
    const y = Math.min(WATER_SURFACE_Y - 0.16, Math.max(floor + 0.25, desiredY));
    const speed = 2.2 + (i % 5) * 0.32;
    const yaw = ang + Math.PI * 0.5;

    fish.push({
      id: `butterfly_${i}`,
      kind: 'butterfly',
      homeX,
      homeZ,
      homeRadius,
      x,
      y,
      z,
      vx: Math.sin(yaw) * speed,
      vy: 0,
      vz: Math.cos(yaw) * speed,
      yaw,
      pitch: 0,
      roll: 0,
      tailPhase: i * 0.9,
      wingSpread: 0,
      cruiseDepth: WATER_SURFACE_Y - 0.36 - (i % 3) * 0.14,
      cruiseSpeed: speed,
      leapCooldown: 99,
      phase: i * 1.15,
      scale: 0.96 + (i % 3) * 0.24,
      airborne: false,
      wasAirborne: false,
      breachFlag: false,
      splashFlag: false,
    });
  }

  // 18 Flying Fish patrolling Left Cove, Right Cove, River, West Lagoon & South Bay
  const flyingHomes: Array<{ x: number; z: number; radius: number }> = [
    { x: -20, z: -18, radius: 6.5 },
    { x: -18, z: -17, radius: 6.0 },
    { x: -22, z: -19, radius: 6.5 },
    { x: 22, z: -18, radius: 6.0 },
    { x: 20, z: -17, radius: 6.0 },
    { x: -16, z: riverCenterZ(-16), radius: 7.5 },
    { x: -10, z: riverCenterZ(-10), radius: 7.5 },
    { x: 10, z: riverCenterZ(10), radius: 7.5 },
    { x: 18, z: riverCenterZ(18), radius: 7.5 },
    { x: 28, z: riverCenterZ(28), radius: 7.5 },
    { x: -40, z: -26, radius: 10.5 },
    { x: -45, z: -30, radius: 10.5 },
    { x: -38, z: -31, radius: 10.0 },
    { x: -22, z: 162, radius: 14.0 },
    { x: -28, z: 168, radius: 14.0 },
    { x: -25, z: 158, radius: 14.0 },
    { x: -32, z: riverCenterZ(-32), radius: 8.0 },
    { x: 38, z: riverCenterZ(38), radius: 8.0 },
  ];

  flyingHomes.forEach((h, idx) => {
    const ang = idx * 1.7;
    const x = h.x + Math.cos(ang) * 2.2;
    const z = h.z + Math.sin(ang) * 2.2;
    const floor = groundHeightAt(x, z);
    const y = Math.min(WATER_SURFACE_Y - 0.14, Math.max(floor + 0.25, WATER_SURFACE_Y - 0.24));
    const speed = 4.6 + (idx % 3) * 0.45;
    const yaw = ang + Math.PI * 0.5;
    fish.push({
      id: `flying_${idx}`,
      kind: 'flying',
      homeX: h.x,
      homeZ: h.z,
      homeRadius: h.radius,
      x,
      y,
      z,
      vx: Math.sin(yaw) * speed,
      vy: 0,
      vz: Math.cos(yaw) * speed,
      yaw,
      pitch: 0,
      roll: 0,
      tailPhase: idx * 1.3,
      wingSpread: 0,
      cruiseDepth: WATER_SURFACE_Y - 0.24,
      cruiseSpeed: speed,
      leapCooldown: 0.7 + (idx % 6) * 0.65,
      phase: idx * 1.4,
      scale: 0.98 + (idx % 3) * 0.16,
      airborne: false,
      wasAirborne: false,
      breachFlag: false,
      splashFlag: false,
    });
  });

  return fish;
}

function resolveFishSolidObstacles(
  f: FishSimState,
  radius: number,
  builtPieces: PlacedBuildPiece[],
): void {
  for (let i = 0; i < WORLD_OBSTACLES.length; i++) {
    const o = WORLD_OBSTACLES[i];
    if (f.y < o.topY && f.y + 0.35 > o.bottomY) {
      const minDist = o.radius + radius;
      const dx = f.x - o.x;
      const dz = f.z - o.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 1e-5) {
        const nx = dx / dist;
        const nz = dz / dist;
        f.x += nx * (minDist - dist);
        f.z += nz * (minDist - dist);
        const vn = f.vx * nx + f.vz * nz;
        if (vn < 0) {
          f.vx -= 1.45 * vn * nx;
          f.vz -= 1.45 * vn * nz;
        }
      }
    }
  }

  for (let i = 0; i < WORLD_PLATFORMS.length; i++) {
    const p = WORLD_PLATFORMS[i];
    const bottomY = p.topY - p.height;
    if (f.y < p.topY && f.y + 0.35 > bottomY) {
      if (p.shape === 'cylinder') {
        const minDist = (p.radius ?? 1) + radius;
        const dx = f.x - p.x;
        const dz = f.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist && dist > 1e-5) {
          const nx = dx / dist;
          const nz = dz / dist;
          f.x += nx * (minDist - dist);
          f.z += nz * (minDist - dist);
          const vn = f.vx * nx + f.vz * nz;
          if (vn < 0) {
            f.vx -= 1.45 * vn * nx;
            f.vz -= 1.45 * vn * nz;
          }
        }
      } else {
        const hw = (p.halfW ?? 1) + radius;
        const hd = (p.halfD ?? 1) + radius;
        const dx = f.x - p.x;
        const dz = f.z - p.z;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
          const penX = hw - Math.abs(dx);
          const penZ = hd - Math.abs(dz);
          if (penX < penZ) {
            const sgn = dx >= 0 ? 1 : -1;
            f.x += sgn * penX;
            if (f.vx * sgn < 0) f.vx *= -0.5;
          } else {
            const sgn = dz >= 0 ? 1 : -1;
            f.z += sgn * penZ;
            if (f.vz * sgn < 0) f.vz *= -0.5;
          }
        }
      }
    }
  }

  if (builtPieces.length > 0) {
    resolveBuiltCollisions(f, builtPieces, radius);
  }
}

/**
 * Advances physics-driven reef fish and soaring flying fish:
 * - Underwater buoyancy, fluid drag, schooling boids, shoreline containment, and obstacle/dock collision
 * - Disturbance scattering away from swimming players and surging dolphins
 * - Flying fish ballistic takeoff, aerodynamic wing lift & glide across the water surface, and splashdown
 */
export function stepFish(
  fish: FishSimState[],
  elapsed: number,
  rawDt: number,
  disturbances: FishDisturbance[] = [],
  builtPieces: PlacedBuildPiece[] = [],
  lure: { x: number; z: number; strength: number } | null = null,
): void {
  const dt = Math.min(rawDt, 0.05);

  for (let i = 0; i < fish.length; i++) {
    const f = fish[i];
    f.breachFlag = false;
    f.splashFlag = false;
    f.leapCooldown = Math.max(0, f.leapCooldown - dt);

    const inWater = f.y <= WATER_SURFACE_Y - 0.02;

    if (inWater) {
      // 1. Natural swimming wander + home basin spring
      const wanderAngle =
        elapsed * (f.kind === 'flying' ? 0.55 : 0.48) + f.phase + Math.sin(elapsed * 0.9 + f.phase) * 0.55;
      let steerX = Math.cos(wanderAngle) * 1.4;
      let steerZ = Math.sin(wanderAngle) * 1.4;

      const toHomeX = f.homeX - f.x;
      const toHomeZ = f.homeZ - f.z;
      const homeDist = Math.hypot(toHomeX, toHomeZ);
      if (homeDist > f.homeRadius * 0.65 && homeDist > 1e-4) {
        const pull = Math.min(4.2, (homeDist - f.homeRadius * 0.65) * 0.85);
        steerX += (toHomeX / homeDist) * pull;
        steerZ += (toHomeZ / homeDist) * pull;
      }

      // 2. Boids separation + gentle school alignment
      for (let j = 0; j < fish.length; j++) {
        if (i === j) continue;
        const other = fish[j];
        const dx = f.x - other.x;
        const dz = f.z - other.z;
        const dy = f.y - other.y;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 1.8 && distSq > 1e-5) {
          const d = Math.sqrt(distSq);
          const rep = (1.35 - d) * 4.2;
          if (rep > 0) {
            steerX += (dx / d) * rep;
            steerZ += (dz / d) * rep;
          }
        } else if (other.kind === f.kind && distSq < 20) {
          steerX += other.vx * 0.08;
          steerZ += other.vz * 0.08;
        }
      }

      // 3. Flee away from swimming player or fast dolphins (+ trigger Flying Fish escape launch!)
      let startled = false;
      for (let k = 0; k < disturbances.length; k++) {
        const dist = disturbances[k];
        const dx = f.x - dist.x;
        const dz = f.z - dist.z;
        const d = Math.hypot(dx, dz);
        if (d < dist.radius && d > 1e-4) {
          const factor = (1 - d / dist.radius) * dist.strength;
          steerX += (dx / d) * factor;
          steerZ += (dz / d) * factor;
          if (d < dist.radius * 0.72) {
            startled = true;
          }
        }
      }

      // 3b. Curious attraction toward floating fishing bobber when calm
      if (lure && !startled) {
        const lx = lure.x - f.x;
        const lz = lure.z - f.z;
        const ld = Math.hypot(lx, lz);
        if (ld < 10.5 && ld > 0.25) {
          const pull = (1 - ld / 10.5) * lure.strength;
          steerX += (lx / ld) * pull;
          steerZ += (lz / ld) * pull;
        }
      }

      // 4. Shoreline slope repulsion so fish steer away from shallow banks
      const eps = 1.1;
      const gxPos = groundHeightAt(f.x + eps, f.z);
      const gxNeg = groundHeightAt(f.x - eps, f.z);
      const gzPos = groundHeightAt(f.x, f.z + eps);
      const gzNeg = groundHeightAt(f.x, f.z - eps);
      const localFloor = groundHeightAt(f.x, f.z);
      if (localFloor > WATER_SURFACE_Y - 0.42) {
        const gradX = (gxPos - gxNeg) / (2 * eps);
        const gradZ = (gzPos - gzNeg) / (2 * eps);
        const gLen = Math.hypot(gradX, gradZ);
        if (gLen > 1e-4) {
          steerX -= (gradX / gLen) * 14.0;
          steerZ -= (gradZ / gLen) * 14.0;
        }
      }

      const steerLen = Math.hypot(steerX, steerZ);
      const desiredSpeed = startled ? f.cruiseSpeed * 1.75 : f.cruiseSpeed;
      const targetVx = steerLen > 1e-4 ? (steerX / steerLen) * desiredSpeed : f.vx;
      const targetVz = steerLen > 1e-4 ? (steerZ / steerLen) * desiredSpeed : f.vz;

      f.vx = dampValue(f.vx, targetVx, startled ? 7.5 : 3.6, dt);
      f.vz = dampValue(f.vz, targetVz, startled ? 7.5 : 3.6, dt);

      // Buoyant vertical depth control inside water column
      const targetY = Math.min(
        WATER_SURFACE_Y - 0.14,
        Math.max(localFloor + 0.25, f.cruiseDepth + Math.sin(elapsed * 2.2 + f.phase) * 0.08),
      );
      const depthError = targetY - f.y;
      f.vy += (depthError * 18.0 - f.vy * 6.5) * dt;

      // Flying Fish takeoff! Burst skyward when over deep water & cooldown elapsed (or startled)
      const hSpd = Math.hypot(f.vx, f.vz);
      const deepEnough = localFloor < WATER_SURFACE_Y - 0.58;
      const wantsLaunch =
        f.kind === 'flying' &&
        deepEnough &&
        f.leapCooldown <= 0 &&
        (startled || Math.sin(elapsed * 0.9 + f.phase * 1.7) > 0.72);

      if (wantsLaunch) {
        const dirX = hSpd > 0.2 ? f.vx / hSpd : Math.sin(f.yaw);
        const dirZ = hSpd > 0.2 ? f.vz / hSpd : Math.cos(f.yaw);
        const launchSpeed = 9.4 + (f.phase % 1.8);
        f.vx = dirX * launchSpeed;
        f.vz = dirZ * launchSpeed;
        f.vy = 5.6 + (f.phase % 1.4);
        f.y = WATER_SURFACE_Y + 0.03;
        f.leapCooldown = 2.8 + (f.phase % 2.4);
        f.breachFlag = true;
      }

      f.wingSpread = dampValue(f.wingSpread, 0, 12, dt);
    } else {
      // === AIRBORNE FLIGHT / AERODYNAMIC WING GLIDE ===
      if (f.kind === 'flying') {
        f.wingSpread = dampValue(f.wingSpread, 1, 14, dt);
        const hSpd = Math.hypot(f.vx, f.vz);
        // Aerodynamic lift opposes gravity smoothly as long as airspeed stays brisk
        const wingLift = Math.min(13.0, hSpd * 1.32) * f.wingSpread;
        const netGravity = 16.5 - wingLift;
        f.vy -= netGravity * dt;
        // Subtle aerodynamic drag + slight wing-camber steering curve
        const drag = Math.exp(-0.22 * dt);
        f.vx *= drag;
        f.vz *= drag;
        // Gentle banked glide curve while soaring
        const bankTurn = Math.sin(elapsed * 2.0 + f.phase) * 0.55 * dt;
        const cosT = Math.cos(bankTurn);
        const sinT = Math.sin(bankTurn);
        const nvx = f.vx * cosT - f.vz * sinT;
        const nvz = f.vx * sinT + f.vz * cosT;
        f.vx = nvx;
        f.vz = nvz;
      } else {
        f.vy -= 22.0 * dt;
        f.wingSpread = dampValue(f.wingSpread, 0, 12, dt);
      }
    }

    const nextX = f.x + f.vx * dt;
    const nextZ = f.z + f.vz * dt;
    const nextFloor = groundHeightAt(nextX, nextZ);

    // Keep underwater fish from moving onto dry land; airborne flying fish can soar over shoals
    if (!inWater || nextFloor < WATER_SURFACE_Y - 0.26) {
      f.x = nextX;
      f.z = nextZ;
    } else {
      const gxOnly = groundHeightAt(nextX, f.z);
      const gzOnly = groundHeightAt(f.x, nextZ);
      if (gxOnly < WATER_SURFACE_Y - 0.26) {
        f.x = nextX;
        f.vz *= -0.55;
      } else if (gzOnly < WATER_SURFACE_Y - 0.26) {
        f.z = nextZ;
        f.vx *= -0.55;
      } else {
        f.vx *= -0.6;
        f.vz *= -0.6;
      }
    }

    f.y += f.vy * dt;

    resolveFishSolidObstacles(f, 0.34 * f.scale, builtPieces);

    // Prevent fish from ever clipping into terrain floor
    const floorNow = groundHeightAt(f.x, f.z);
    const minY = floorNow + 0.22 * f.scale;
    if (f.y < minY) {
      f.y = minY;
      if (f.vy < 0) f.vy = Math.abs(f.vy) * 0.25;
      // If a flying fish lands on dry land, flop/hop gently toward home water
      if (floorNow > WATER_SURFACE_Y - 0.15) {
        const tx = f.homeX - f.x;
        const tz = f.homeZ - f.z;
        const td = Math.hypot(tx, tz) || 1;
        f.vx = (tx / td) * 4.5;
        f.vz = (tz / td) * 4.5;
        f.vy = 4.2;
      }
    }

    // Track water surface breach / splashdown
    const nowAirborne = f.y > WATER_SURFACE_Y + 0.03;
    if (f.wasAirborne && !nowAirborne) {
      f.splashFlag = true;
      f.vy *= 0.32;
    }
    f.airborne = nowAirborne;
    f.wasAirborne = nowAirborne;

    const hSpd = Math.hypot(f.vx, f.vz);
    if (hSpd > 0.15) {
      const prevYaw = f.yaw;
      const targetYaw = Math.atan2(f.vx, f.vz);
      f.yaw = dampAngle(f.yaw, targetYaw, nowAirborne ? 8 : 11, dt);
      const turnRate = normalizeAngle(f.yaw - prevYaw) / Math.max(dt, 0.001);
      f.roll = dampValue(
        f.roll,
        Math.max(-0.55, Math.min(0.55, -turnRate * 0.14)),
        10,
        dt,
      );
    }

    const desiredPitch = nowAirborne
      ? -Math.atan2(f.vy, Math.max(3.0, hSpd)) * 0.9
      : -Math.atan2(f.vy, Math.max(2.0, hSpd)) * 0.55;
    f.pitch = dampValue(f.pitch, desiredPitch, 12, dt);
    f.tailPhase += (nowAirborne ? 13.5 : 5.5 + hSpd * 1.45) * dt;
  }
}
