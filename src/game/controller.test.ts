import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCameraRelativeMove,
  createInitialCameraRig,
  createInitialPlayerState,
  dampAngle,
  JUMP_VELOCITY,
  SPRINT_SPEED,
  stepCamera,
  stepPlayer,
  syncPlayerToDolphin,
  WALK_SPEED,
  type ControllerInput,
} from './controller';
import {
  createInitialDolphins,
  DOLPHIN_CRUISE_SPEED,
  DOLPHIN_LEAP_VELOCITY,
  DOLPHIN_SPRINT_SPEED,
  findNearestMountableDolphin,
  resolvePlayerDolphinInteractions,
  stepDolphins,
} from './dolphins';
import { createInitialFish, stepFish } from './fish';
import {
  castFishingLine,
  createInitialFishingState,
  getFishingLureTarget,
  stepFishing,
  triggerFishingAction,
} from './fishing';
import {
  computeBuildPlacement,
  computeMouseBuildPlacement,
  resolveBuiltCollisions,
  resolveBuiltFloorHeight,
  STORY_HEIGHT,
  type PlacedBuildPiece,
} from './building';
import {
  groundHeightAt,
  WORLD_JUMP_PADS,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
  WORLD_RADIUS,
  WORLD_TREES,
} from './worldData';

test('expanded open world supports roaming beyond 250m up to WORLD_RADIUS 420m', () => {
  assert.ok(WORLD_RADIUS >= 400, 'WORLD_RADIUS should be at least 400m');
  const player = createInitialPlayerState();
  player.x = 0;
  player.z = -240;
  player.y = 10;
  stepPlayer(
    player,
    idleInput({ forward: true, sprint: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(Math.hypot(player.x, player.z) > 235, 'player can explore far distant regions');
});

test('architectural house pieces support floors, stairs, sloped roofs, solid walls, and pass-through doorways', () => {
  const pieces: PlacedBuildPiece[] = [
    { id: 'f1', type: 'plankFloor', x: 24, y: 0.2, z: 24, rotY: 0 },
    { id: 'w1', type: 'plankWall', x: 24, y: 0.42, z: 22, rotY: 0 },
    { id: 'd1', type: 'doorway', x: 24, y: 0.42, z: 26, rotY: 0 },
    { id: 's1', type: 'stairs', x: 28, y: 0.2, z: 24, rotY: 0 },
    { id: 'r1', type: 'slopedRoof', x: 24, y: 3.22, z: 24, rotY: 0 },
  ];

  // Plank floor elevates player smoothly to floor top (0.42)
  const floorY = resolveBuiltFloorHeight(24, 24, 0.5, pieces, 0.45);
  assert.ok(Math.abs(floorY - 0.42) < 0.01);

  // Stairs elevate gradually from z = +1.4 (bottom 0.2) to z = -1.4 (top 1.6)
  const midStairY = resolveBuiltFloorHeight(28, 24, 1.0, pieces, 0.45);
  assert.ok(Math.abs(midStairY - 0.9) < 0.05);

  // Sloped roof is walkable on top
  const roofY = resolveBuiltFloorHeight(24, 24, 4.2, pieces, 0.45);
  assert.ok(roofY > 3.9 && roofY < 4.2);

  // Solid plank wall blocks walking straight through z = 22
  const wallBox = { x: 24, y: 0.6, z: 22.1 };
  resolveBuiltCollisions(wallBox, pieces, 0.45);
  assert.ok(Math.abs(wallBox.z - 22) >= 0.55, 'solid plank wall pushes player out');

  // Open doorway center at (24, 26) allows walking freely through without push-out
  const doorBox = { x: 24, y: 0.6, z: 26.0 };
  resolveBuiltCollisions(doorBox, pieces, 0.45);
  assert.ok(Math.abs(doorBox.x - 24) < 1e-6 && Math.abs(doorBox.z - 26.0) < 1e-6, 'doorway center is open');

  // Compute build placement aligns to 2m bay grid and snaps slopedRoof onto story height
  const roofSnap = computeBuildPlacement(24, 0.42, 28, Math.PI, 'slopedRoof', 0, pieces);
  assert.equal(roofSnap.x % 2, 0);
  assert.equal(roofSnap.z % 2, 0);
  assert.ok(Math.abs(roofSnap.y - (0.42 + STORY_HEIGHT)) < 0.01, 'sloped roof snaps to wall/story top');
});

test('mouse cursor raycast building snaps floors edge-to-edge, auto-rotates walls, snaps corner posts & centers roofs', () => {
  const baseFloor: PlacedBuildPiece = {
    id: 'floor_base',
    type: 'plankFloor',
    x: 20,
    y: 0.2,
    z: 20,
    rotY: 0,
  };
  const pieces = [baseFloor];

  // Aiming near east half (+X) of existing floor snaps next 4m plankFloor flush at x = 24
  const nextFloor = computeMouseBuildPlacement({
    hitX: 21.4,
    hitY: 0.42,
    hitZ: 20.1,
    hitPieceId: 'floor_base',
    pieceType: 'plankFloor',
    manualRotY: 0,
    existingPieces: pieces,
  });
  assert.equal(nextFloor.x, 24);
  assert.equal(nextFloor.z, 20);
  assert.equal(nextFloor.y, 0.2);

  // Aiming near east perimeter edge auto-rotates plankWall 90° and seats at floorTop (0.42)
  const eastWall = computeMouseBuildPlacement({
    hitX: 21.7,
    hitY: 0.42,
    hitZ: 20.2,
    hitPieceId: 'floor_base',
    pieceType: 'plankWall',
    manualRotY: 0,
    existingPieces: pieces,
  });
  assert.equal(eastWall.x, 22);
  assert.equal(eastWall.z, 20);
  assert.ok(Math.abs(eastWall.y - 0.42) < 1e-6);
  assert.ok(Math.abs(eastWall.rotY - Math.PI / 2) < 1e-6);

  // Aiming near north-west corner snaps corner pillar cleanly at (18, 0.42, 18)
  const cornerPost = computeMouseBuildPlacement({
    hitX: 18.6,
    hitY: 0.42,
    hitZ: 18.5,
    hitPieceId: 'floor_base',
    pieceType: 'pillar',
    manualRotY: 0,
    existingPieces: pieces,
  });
  assert.equal(cornerPost.x, 18);
  assert.equal(cornerPost.z, 18);
  assert.ok(Math.abs(cornerPost.y - 0.42) < 1e-6);

  // Aiming slopedRoof at a wall adjacent to floor_base centers the roof over floor_base at story height
  const wallPiece: PlacedBuildPiece = {
    id: 'wall_east',
    type: 'plankWall',
    x: 22,
    y: 0.42,
    z: 20,
    rotY: Math.PI / 2,
  };
  const roofOverFloor = computeMouseBuildPlacement({
    hitX: 22,
    hitY: 1.8,
    hitZ: 20,
    hitPieceId: 'wall_east',
    pieceType: 'slopedRoof',
    manualRotY: 0,
    existingPieces: [baseFloor, wallPiece],
  });
  assert.equal(roofOverFloor.x, 20);
  assert.equal(roofOverFloor.z, 20);
  assert.ok(Math.abs(roofOverFloor.y - (0.42 + STORY_HEIGHT)) < 1e-6);
});

function idleInput(overrides: Partial<ControllerInput> = {}): ControllerInput {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    jumpHeld: false,
    jumpJustPressed: false,
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    zoomDelta: 0,
    ...overrides,
  };
}

test('camera-relative movement maps W/D accurately for rotated camera yaw', () => {
  // At yaw = 0, camera sits at +Z looking toward -Z
  const forwardZero = computeCameraRelativeMove(
    { forward: true, backward: false, left: false, right: false },
    0,
  );
  assert.ok(Math.abs(forwardZero.x) < 1e-6);
  assert.ok(Math.abs(forwardZero.z - -1) < 1e-6);

  const rightZero = computeCameraRelativeMove(
    { forward: false, backward: false, left: false, right: true },
    0,
  );
  assert.ok(Math.abs(rightZero.x - 1) < 1e-6);
  assert.ok(Math.abs(rightZero.z) < 1e-6);

  // At yaw = PI / 2, camera sits at +X looking toward -X
  const forwardQuarter = computeCameraRelativeMove(
    { forward: true, backward: false, left: false, right: false },
    Math.PI / 2,
  );
  assert.ok(Math.abs(forwardQuarter.x - -1) < 1e-6);
  assert.ok(Math.abs(forwardQuarter.z) < 1e-6);
});

test('player walks, sprints, and settles at expected speeds', () => {
  const player = createInitialPlayerState();
  for (let i = 0; i < 60; i++) {
    stepPlayer(player, idleInput({ forward: true }), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
  }
  assert.ok(player.z < 5, 'player should move forward (-Z)');
  assert.ok(Math.abs(player.speed - WALK_SPEED) < 0.35);

  for (let i = 0; i < 60; i++) {
    stepPlayer(
      player,
      idleInput({ forward: true, sprint: true }),
      0,
      1 / 60,
      WORLD_PLATFORMS,
      WORLD_OBSTACLES,
      WORLD_JUMP_PADS,
    );
  }
  assert.ok(Math.abs(player.speed - SPRINT_SPEED) < 0.45);
});

test('jump buffering and variable jump cut behave responsively', () => {
  const player = createInitialPlayerState();
  // Trigger jump
  stepPlayer(
    player,
    idleInput({ jumpJustPressed: true, jumpHeld: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.equal(player.events.jumped, true);
  assert.equal(player.grounded, false);
  assert.ok(player.vy > JUMP_VELOCITY * 0.8);

  // Release jump early while ascending -> variable jump cut halves upward velocity
  const vyBeforeRelease = player.vy;
  stepPlayer(
    player,
    idleInput({ jumpHeld: false }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(player.vy < vyBeforeRelease * 0.6);
});

test('player lands on elevated platform and collides radially with pillars', () => {
  const player = createInitialPlayerState();
  // Place player above step-1 platform (x: 8.5, z: -4.5, topY: 0.9)
  player.x = 8.5;
  player.z = -4.5;
  player.y = 1.6;
  player.vy = -4.0;
  player.grounded = false;

  for (let i = 0; i < 20; i++) {
    stepPlayer(player, idleInput(), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
  }
  assert.equal(player.grounded, true);
  assert.ok(Math.abs(player.y - 0.9) < 0.01);

  // Push into arch-pillar-left at (-4.2, -15.5, radius 0.75)
  player.x = -4.2;
  player.z = -15.3;
  player.y = 0.55;
  stepPlayer(player, idleInput(), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
  const distFromPillar = Math.hypot(player.x - -4.2, player.z - -15.5);
  assert.ok(distFromPillar >= 0.75 + 0.45 - 0.01);
});

test('camera rig damps smoothly and respects ground/zoom clamps', () => {
  const player = createInitialPlayerState();
  const rig = createInitialCameraRig(player);
  stepCamera(
    rig,
    player,
    { orbitDeltaX: 0.5, orbitDeltaY: -2.0, zoomDelta: -20 },
    1 / 60,
    WORLD_OBSTACLES,
  );
  assert.ok(rig.distance >= 4.0);
  assert.ok(rig.pitch >= -0.08);
  assert.ok(rig.posY >= 0.55);
});

test('dampAngle wraps across -PI to +PI without spinning the long way', () => {
  const next = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
  // Should move positive across PI toward -PI + 0.1 (i.e. near PI or -PI), not toward 0
  assert.ok(Math.abs(next) > 2.8);
});

test('turning and hard landings produce turnRate and landingCushion impulses', () => {
  const player = createInitialPlayerState();
  // Turn right rapidly from PI toward +PI/2
  stepPlayer(
    player,
    idleInput({ right: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(Math.abs(player.turnRate) > 0.1);

  // Hard landing triggers landingCushion
  player.y = 2.0;
  player.vy = -10.0;
  player.grounded = false;
  for (let i = 0; i < 20; i++) {
    stepPlayer(player, idleInput(), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
    if (player.events.landed) break;
  }
  assert.ok(player.landingCushion > 0.2);
});

test('open-world exploration allows roaming well past old 54m arena limit', () => {
  const player = createInitialPlayerState();
  player.x = 0;
  player.z = -90;
  player.y = 10;
  stepPlayer(
    player,
    idleInput({ forward: true, sprint: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(Math.hypot(player.x, player.z) > 85, 'player can roam freely into distant open world');
});

test('player walks smoothly over the Blue-Arch River Bridge without falling into the river', () => {
  const player = createInitialPlayerState();
  player.x = 0;
  player.z = -23.0;
  player.y = 0.75;
  for (let i = 0; i < 120; i++) {
    stepPlayer(
      player,
      idleInput({ forward: true, sprint: true }),
      0,
      1 / 60,
      WORLD_PLATFORMS,
      WORLD_OBSTACLES,
      WORLD_JUMP_PADS,
    );
  }
  assert.ok(player.z < -34, 'player should advance cleanly onto the river bridge deck');
  assert.ok(player.y >= 1.15, 'player should stay supported on the bridge deck above the river');
});

test('entering deep water triggers swimming buoyancy, swim speed, stroke events, and Space water leap', () => {
  const player = createInitialPlayerState();
  // Drop player into Left Cove deep water (-20, -18)
  player.x = -20;
  player.z = -18;
  player.y = 0.2;
  player.vy = -4.5;
  player.grounded = false;

  let sawSplash = false;
  let sawStroke = false;
  for (let i = 0; i < 65; i++) {
    stepPlayer(
      player,
      idleInput({ forward: true }),
      0,
      1 / 60,
      WORLD_PLATFORMS,
      WORLD_OBSTACLES,
      WORLD_JUMP_PADS,
    );
    if (player.events.splashed) sawSplash = true;
    if (player.events.swimStroked) sawStroke = true;
  }

  assert.equal(player.isSwimming, true, 'player should be swimming in deep cove water');
  assert.equal(sawSplash, true, 'entering water fast should trigger splashed event');
  assert.equal(sawStroke, true, 'swimming forward should trigger swimStroked event');
  assert.ok(player.y > -1.35 && player.y < -0.75, 'player should float buoyantly near water surface');
  assert.ok(player.speed > 4.5 && player.speed <= 6.6, 'player moves at swim speed');

  // Press Space while swimming -> leaps upward out of water
  stepPlayer(
    player,
    idleInput({ jumpJustPressed: true, jumpHeld: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.equal(player.events.jumped, true);
  assert.ok(player.vy > 7.0, 'Space leap launches player out of water');
});

test('waterDock floats over deep water, keeps player dry, and new build pieces snap & collide cleanly', () => {
  // Aiming waterDock over deep cove (-20, -18) snaps dock neatly at waterline
  const dockSnap = computeMouseBuildPlacement({
    hitX: -20.4,
    hitY: -0.2,
    hitZ: -18.2,
    hitPieceId: null,
    pieceType: 'waterDock',
    manualRotY: 0,
    existingPieces: [],
  });
  assert.equal(dockSnap.x, -20);
  assert.equal(dockSnap.z, -18);
  assert.ok(Math.abs(dockSnap.y - -0.36) < 0.02);

  const dock: PlacedBuildPiece = {
    id: 'dock_1',
    type: 'waterDock',
    x: dockSnap.x,
    y: dockSnap.y,
    z: dockSnap.z,
    rotY: 0,
  };

  // Standing on dock over deep water keeps player dry (not swimming!)
  const player = createInitialPlayerState();
  player.x = -20;
  player.z = -18;
  player.y = dock.y + 0.24;
  stepPlayer(player, idleInput(), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS, [dock]);
  assert.equal(player.isSwimming, false, 'standing on floating dock stays dry');
  assert.equal(player.grounded, true);

  // Stair-on-stair stacking advances 2.8m along local -Z and rises +1.4m
  const stair1: PlacedBuildPiece = { id: 'st1', type: 'stairs', x: 10, y: 0, z: 10, rotY: 0 };
  const stair2Snap = computeMouseBuildPlacement({
    hitX: 10,
    hitY: 1.3,
    hitZ: 8.8,
    hitPieceId: 'st1',
    pieceType: 'stairs',
    manualRotY: 0,
    existingPieces: [stair1],
  });
  assert.equal(stair2Snap.x, 10);
  assert.ok(Math.abs(stair2Snap.z - 7.2) < 0.01);
  assert.ok(Math.abs(stair2Snap.y - 1.4) < 0.01);

  // GlassArch center is walk-through while side piers block
  const arch: PlacedBuildPiece = { id: 'arch1', type: 'glassArch', x: 14, y: 0, z: 14, rotY: 0 };
  const archCenter = { x: 14, y: 0.4, z: 14 };
  resolveBuiltCollisions(archCenter, [arch], 0.45);
  assert.equal(archCenter.z, 14, 'glassArch center allows walking through');

  const archSide = { x: 15.82, y: 0.4, z: 14.3 };
  resolveBuiltCollisions(archSide, [arch], 0.45);
  assert.ok(archSide.z > 14.4, 'glassArch pier pushes player cleanly out');
});

test('dolphin mounting, steerable water gliding, sprint speed, breaching leaps, and splash landings work accurately', () => {
  const dolphins = createInitialDolphins();
  assert.ok(dolphins.length >= 6, 'world should spawn multiple patrolling dolphins');

  // Far away at plaza spawn -> no dolphin within mount radius
  assert.equal(findNearestMountableDolphin(dolphins, 0, 5), null);

  // Near Left Cove dolphin -> finds nearest mountable dolphin
  const target = dolphins[0];
  const near = findNearestMountableDolphin(dolphins, target.x + 2.0, target.z);
  assert.ok(near !== null && near.id === target.id, 'finds nearby dolphin within mount radius');

  // Steer ridden dolphin westward along deep Main River water (-22 -> -50)
  const player = createInitialPlayerState();
  target.x = -22;
  target.z = -35;
  target.y = -0.34;
  target.vx = 0;
  target.vz = 0;
  player.ridingDolphinId = target.id;

  let elapsed = 0;
  for (let i = 0; i < 60; i++) {
    elapsed += 1 / 60;
    stepDolphins(dolphins, elapsed, 1 / 60, target.id, {
      moveX: -1,
      moveZ: 0,
      sprint: false,
      jumpJustPressed: false,
    });
    syncPlayerToDolphin(player, target, 1 / 60);
  }
  assert.ok(target.x < -28, 'ridden dolphin glides across open water');
  assert.ok(Math.abs(target.speed - DOLPHIN_CRUISE_SPEED) < 1.2, 'settles near dolphin cruise speed');
  assert.equal(player.isSwimming, false, 'riding dolphin keeps player out of swim state');
  assert.equal(player.ridingDolphinId, target.id);

  // Sprint boosts dolphin toward sprint speed in deep water
  for (let i = 0; i < 45; i++) {
    elapsed += 1 / 60;
    stepDolphins(dolphins, elapsed, 1 / 60, target.id, {
      moveX: -1,
      moveZ: 0,
      sprint: true,
      jumpJustPressed: false,
    });
  }
  assert.ok(target.speed > DOLPHIN_CRUISE_SPEED + 2 && target.speed <= DOLPHIN_SPRINT_SPEED + 0.5);

  // Press Space -> dolphin breaches high into the air and triggers breachFlag, then splashFlag on dive
  elapsed += 1 / 60;
  stepDolphins(dolphins, elapsed, 1 / 60, target.id, {
    moveX: -1,
    moveZ: 0,
    sprint: true,
    jumpJustPressed: true,
  });
  assert.equal(target.breachFlag, true, 'Space triggers dolphin breach leap');
  assert.equal(target.airborne, true);
  assert.ok(target.vy > DOLPHIN_LEAP_VELOCITY * 0.9);

  let sawSplash = false;
  for (let i = 0; i < 100; i++) {
    elapsed += 1 / 60;
    stepDolphins(dolphins, elapsed, 1 / 60, target.id, {
      moveX: -1,
      moveZ: 0,
      sprint: false,
      jumpJustPressed: false,
    });
    if (target.splashFlag) {
      sawSplash = true;
      break;
    }
  }
  assert.equal(sawSplash, true, 're-entering water after leap triggers splashFlag');
});

test('autonomous dolphins have real momentum, gravity leaps, obstacle/pod collisions, and swimming player separation', () => {
  const dolphins = createInitialDolphins();

  // Dismounted / displaced dolphin swims smoothly with finite velocity instead of teleporting
  const d0 = dolphins[0];
  d0.x = -19.5;
  d0.z = -18.5;
  d0.vx = 0;
  d0.vz = 0;
  stepDolphins(dolphins, 0.5, 1 / 60, null, { moveX: 0, moveZ: 0, sprint: false, jumpJustPressed: false });
  assert.ok(Math.hypot(d0.x - -19.5, d0.z - -18.5) < 0.5, 'dolphin does not teleport to patrol point');
  assert.ok(d0.speed > 0.1, 'dolphin accelerates smoothly under steering');

  // Dolphin collides solidly with bridge pier obstacle at (-3.55, -29.0, radius 0.55)
  d0.x = -3.55;
  d0.z = -28.6;
  d0.y = -0.25;
  stepDolphins(dolphins, 0.52, 1 / 60, null, { moveX: 0, moveZ: 0, sprint: false, jumpJustPressed: false });
  assert.ok(Math.hypot(d0.x - -3.55, d0.z - -29.0) >= 0.55 + 0.68 * d0.scale - 0.05);

  // Two overlapping dolphins push apart cleanly
  const d1 = dolphins[1];
  d0.x = -20;
  d0.z = -18;
  d0.y = -0.25;
  d1.x = -20.2;
  d1.z = -18;
  d1.y = -0.25;
  stepDolphins(dolphins, 0.55, 1 / 60, null, { moveX: 0, moveZ: 0, sprint: false, jumpJustPressed: false });
  assert.ok(Math.hypot(d0.x - d1.x, d0.z - d1.z) > 0.25, 'pods separate physically');

  // Swimming player gently collides with nearby un-ridden dolphin
  const player = createInitialPlayerState();
  player.x = d0.x + 0.3;
  player.z = d0.z;
  player.y = d0.y;
  player.vx = -3.0;
  resolvePlayerDolphinInteractions(player, dolphins);
  assert.ok(Math.hypot(player.x - d0.x, player.z - d0.z) > 0.55, 'swimming player separates from dolphin');
});

test('fish scatter from disturbances and flying fish launch, spread wings, glide, and splash down', () => {
  const fish = createInitialFish();
  const butterfly = fish.filter((f) => f.kind === 'butterfly');
  const flying = fish.filter((f) => f.kind === 'flying');
  assert.ok(butterfly.length >= 20, 'spawns butterflyfish school');
  assert.ok(flying.length >= 12, 'spawns flying fish school');

  // Place a flying fish in deep West Lagoon (-42, -28) with cooldown ready and startle it
  const ff = flying[0];
  ff.x = -42;
  ff.z = -28;
  ff.y = -0.45;
  ff.vx = 4.2;
  ff.vz = 0;
  ff.vy = 0;
  ff.leapCooldown = 0;

  let breached = false;
  let maxWingSpread = 0;
  let maxY = -10;
  let splashed = false;
  const startX = ff.x;
  let elapsed = 0;

  for (let i = 0; i < 160; i++) {
    elapsed += 1 / 60;
    stepFish(
      fish,
      elapsed,
      1 / 60,
      i < 5 ? [{ x: -43.2, y: -0.4, z: -28, radius: 5.0, strength: 14.0 }] : [],
    );
    if (ff.breachFlag) breached = true;
    if (ff.wingSpread > maxWingSpread) maxWingSpread = ff.wingSpread;
    if (ff.y > maxY) maxY = ff.y;
    if (ff.splashFlag) {
      splashed = true;
      break;
    }
  }

  assert.equal(breached, true, 'startled flying fish launches out of deep water');
  assert.ok(maxWingSpread > 0.7, 'flying fish spreads wings wide while gliding');
  assert.ok(maxY > 0.35, 'flying fish soars cleanly above water surface');
  assert.equal(splashed, true, 'flying fish splashes back into water after glide');
  assert.ok(Math.hypot(ff.x - startX, ff.z - -28) > 4.5, 'aerodynamic glide carries flying fish several meters');
});

test('Left Cove monitor, Eco-Trees, stairs underside, and overhead ceilings collide solidly', () => {
  assert.ok(WORLD_TREES.length >= 120, `WORLD_TREES exports full deterministic forest (got ${WORLD_TREES.length})`);

  // 1. Left Cove monitor at (-15, -20.5) blocks player
  const player = createInitialPlayerState();
  player.x = -15.0;
  player.z = -19.8;
  player.y = 0.2;
  stepPlayer(player, idleInput({ forward: true }), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
  assert.ok(
    Math.hypot(player.x - -15.0, player.z - -20.5) >= 1.05 + 0.45 - 0.02,
    'splash monitor pushes player cleanly out',
  );

  // 2. Left Cove monitor also blocks dolphins swimming near shore
  const dolphins = createInitialDolphins();
  const d0 = dolphins[0];
  d0.x = -15.0;
  d0.z = -19.9;
  d0.y = 0.0;
  stepDolphins(dolphins, 0.5, 1 / 60, null, { moveX: 0, moveZ: 0, sprint: false, jumpJustPressed: false });
  assert.ok(
    Math.hypot(d0.x - -15.0, d0.z - -20.5) >= 1.05 + 0.68 * d0.scale - 0.05,
    'splash monitor blocks dolphins cleanly',
  );

  // 3. Eco-Tree trunk pushes player out
  const tree = WORLD_TREES[0];
  player.x = tree.x + 0.1;
  player.z = tree.z;
  player.y = tree.y;
  player.vx = -6.0;
  player.vz = 0;
  stepPlayer(player, idleInput(), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS);
  assert.ok(
    Math.hypot(player.x - tree.x, player.z - tree.z) >= 0.36 * tree.scale + 0.45 - 0.02,
    'eco-tree trunk blocks player collision',
  );

  // 4. Stairs back/underside blocks player while allowing ramp ascent on top
  const stair: PlacedBuildPiece = { id: 'st_col', type: 'stairs', x: 26, y: 0.15, z: 22, rotY: 0 };
  const stairBack = { x: 26, y: 0.15, z: 20.5 };
  resolveBuiltCollisions(stairBack, [stair], 0.45);
  assert.ok(stairBack.z < 20.4, 'stairs high back pushes player cleanly out');

  // 5. Overhead plankFloor & sky-deck bonk jumping player's head cleanly
  const gY = groundHeightAt(26, 22);
  const overheadFloor: PlacedBuildPiece = { id: 'ceil_f', type: 'plankFloor', x: 26, y: gY + 2.2, z: 22, rotY: 0 };
  player.x = 26;
  player.z = 22;
  player.y = gY + 0.48; // top of head = gY + 2.16 (just below bottomY = gY + 2.2)
  player.vy = 10.0;
  player.grounded = false;
  stepPlayer(player, idleInput({ jumpHeld: true }), 0, 1 / 60, WORLD_PLATFORMS, WORLD_OBSTACLES, WORLD_JUMP_PADS, [
    overheadFloor,
  ]);
  assert.ok(player.y + 1.68 <= gY + 2.21, 'jumping underneath plankFloor stops head at ceiling');
  assert.ok(player.vy < 0, 'head-bonk reverses upward velocity');

  // 6. forwardAccel & airTime track smoothly for animation system
  const runner = createInitialPlayerState();
  stepPlayer(
    runner,
    idleInput({ forward: true, sprint: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(runner.forwardAccel > 0.5, 'sprinting forward produces positive forwardAccel');
  stepPlayer(
    runner,
    idleInput({ jumpJustPressed: true, jumpHeld: true }),
    0,
    1 / 60,
    WORLD_PLATFORMS,
    WORLD_OBSTACLES,
    WORLD_JUMP_PADS,
  );
  assert.ok(runner.airTime > 0, 'airborne jump accumulates airTime');
});

test('fishing casts onto water, attracts live fish, hooks bites, and reels in catch records', () => {
  const fish = createInitialFish();
  const fishing = createInitialFishingState({ totalCaught: 0, bestCmBySpecies: {} });
  fishing.equipped = true;

  // 1. Casting inland onto dry plaza ground lands on ground and triggers dryMiss cleanly
  const player = createInitialPlayerState();
  player.x = 0;
  player.y = 0.2;
  player.z = 12;
  player.facingYaw = 0; // faces +Z (dry south plaza)
  assert.equal(castFishingLine(fishing, player, { x: 0, z: 20 }), true);
  assert.equal(fishing.phase, 'casting');
  let sawDryMiss = false;
  for (let i = 0; i < 80; i++) {
    stepFishing(fishing, player, fish, 1 / 60, false, i / 60);
    if (fishing.events.dryMiss) {
      sawDryMiss = true;
      break;
    }
  }
  assert.equal(sawDryMiss, true, 'casting onto dry plaza triggers dryMiss');
  assert.equal(fishing.phase, 'idle');

  // 2. Casting toward Left Cove deep water (-18, -18) splashes down into waiting
  player.x = -12.5;
  player.y = 0.2;
  player.z = -18.0;
  player.facingYaw = -Math.PI / 2;
  assert.equal(castFishingLine(fishing, player, { x: -19, z: -18 }), true);

  let sawSplash = false;
  let elapsed = 0;
  for (let i = 0; i < 90; i++) {
    elapsed += 1 / 60;
    stepFishing(fishing, player, fish, 1 / 60, false, elapsed);
    if (fishing.events.bobberSplashed && fishing.phase === 'waiting') {
      sawSplash = true;
      break;
    }
  }
  assert.equal(sawSplash, true, 'water cast splashes bobber into waiting');
  assert.equal(fishing.bobberInWater, true);

  // 3. Lure target attracts a nearby fish and advances to biting
  const lure = getFishingLureTarget(fishing);
  assert.ok(lure !== null && lure.x < -15, 'lure target tracks bobber in water');
  const nearFish = fish[0];
  nearFish.x = fishing.bobberX + 3.2;
  nearFish.z = fishing.bobberZ;
  nearFish.y = -0.5;
  nearFish.airborne = false;

  let sawBite = false;
  for (let i = 0; i < 240; i++) {
    elapsed += 1 / 60;
    stepFish(fish, elapsed, 1 / 60, [], [], getFishingLureTarget(fishing));
    stepFishing(fishing, player, fish, 1 / 60, false, elapsed);
    if (fishing.phase === 'biting') {
      sawBite = true;
      break;
    }
  }
  assert.equal(sawBite, true, 'attracted fish strikes bobber into biting phase');

  // 4. Hooking transitions to reeling; releasing cools tension; holding reels in catch
  assert.equal(triggerFishingAction(fishing, player, null, fish, elapsed), 'hook');
  assert.equal(fishing.phase, 'reeling');

  const initialTension = fishing.tension;
  stepFishing(fishing, player, fish, 0.2, false, elapsed + 0.2);
  assert.ok(fishing.tension < initialTension, 'releasing reel button eases line tension');

  let caught = false;
  for (let i = 0; i < 240; i++) {
    elapsed += 1 / 60;
    // Pulse slightly if tension gets high to simulate natural reeling
    const hold = fishing.tension < 0.85;
    stepFishing(fishing, player, fish, 1 / 60, hold, elapsed);
    if (fishing.events.caught) {
      caught = true;
      break;
    }
  }
  assert.equal(caught, true, 'reeling fish to 100% completes catch');
  assert.equal(fishing.phase, 'caught');
  assert.equal(fishing.totalCaught, 1);
  assert.ok(fishing.lastCatch !== null && fishing.lastCatch.sizeCm > 0);
  assert.equal(fishing.lastCatch.isNewRecord, true);
});




