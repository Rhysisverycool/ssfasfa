import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AeroAudio } from '../game/audio';
import {
  computeBuildPlacement,
  computeMouseBuildPlacement,
  loadSavedHouse,
  saveHouseToStorage,
  type BuildPieceType,
  type PlacedBuildPiece,
} from '../game/building';
import {
  createBuildingPieceMesh,
  disposeObject3D,
  syncPlacedPieceMesh,
} from '../game/buildingVisuals';
import {
  computeCameraRelativeMove,
  createInitialCameraRig,
  createInitialPlayerState,
  stepCamera,
  stepPlayer,
  syncPlayerToDolphin,
  type ControllerInput,
} from '../game/controller';
import {
  createInitialDolphins,
  findNearestMountableDolphin,
  resolvePlayerDolphinInteractions,
  stepDolphins,
} from '../game/dolphins';
import {
  createInitialFish,
  type FishDisturbance,
  stepFish,
} from '../game/fish';
import {
  type CaughtFishRecord,
  createInitialFishingState,
  type FishingPhase,
  getFishingLureTarget,
  stepFishing,
  stowFishingRod,
  triggerFishingAction,
} from '../game/fishing';
import {
  animateCharacterRig,
  applyCharacterTheme,
  buildFrutigerAeroCharacter,
  getRodTipWorldPosition,
  type AeroCharacterRig,
} from '../game/frutigerAeroModel';
import { buildFrutigerAeroWorld, type WorldVisuals } from '../game/worldBuilder';
import {
  CHARACTER_THEMES,
  WATER_SURFACE_Y,
  WORLD_JUMP_PADS,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
  type CharacterTheme,
} from '../game/worldData';

export type GameState = 'playing' | 'paused';

export interface FishingHudSnapshot {
  equipped: boolean;
  phase: FishingPhase;
  totalCaught: number;
  reelProgress: number;
  tension: number;
  lastCatch: CaughtFishRecord | null;
  bannerActive: boolean;
}

export interface AeroCanvasActions {
  resetRun: () => void;
  resetCamera: () => void;
  placePiece: () => void;
  removeLastOrNearestPiece: () => void;
  clearHouse: () => void;
  toggleRideDolphin: () => void;
  triggerFishing: () => void;
}

interface AeroCanvasProps {
  gameState: GameState;
  themeId: CharacterTheme['id'];
  muted: boolean;
  buildMode: boolean;
  fishingEquipped: boolean;
  selectedPiece: BuildPieceType;
  buildRotY: number;
  onBuiltCountChange: (count: number) => void;
  onDolphinRideChange: (nearDolphin: boolean, ridingDolphin: boolean) => void;
  onFishingStateChange: (snapshot: FishingHudSnapshot) => void;
  onContextError: (hasError: boolean) => void;
  actionsRef: React.MutableRefObject<AeroCanvasActions | null>;
}

export function AeroCanvas({
  gameState,
  themeId,
  muted,
  buildMode,
  fishingEquipped,
  selectedPiece,
  buildRotY,
  onBuiltCountChange,
  onDolphinRideChange,
  onFishingStateChange,
  onContextError,
  actionsRef,
}: AeroCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const gameStateRef = useRef<GameState>(gameState);
  const buildModeRef = useRef<boolean>(buildMode);
  const fishingEquippedRef = useRef<boolean>(fishingEquipped);
  const selectedPieceRef = useRef<BuildPieceType>(selectedPiece);
  const buildRotYRef = useRef<number>(buildRotY);
  const onBuiltCountChangeRef = useRef(onBuiltCountChange);
  const onDolphinRideChangeRef = useRef(onDolphinRideChange);
  const onFishingStateChangeRef = useRef(onFishingStateChange);
  const onContextErrorRef = useRef(onContextError);
  const charRigRef = useRef<AeroCharacterRig | null>(null);
  const audioRef = useRef<AeroAudio | null>(null);

  gameStateRef.current = gameState;
  buildModeRef.current = buildMode;
  fishingEquippedRef.current = fishingEquipped;
  selectedPieceRef.current = selectedPiece;
  buildRotYRef.current = buildRotY;
  onBuiltCountChangeRef.current = onBuiltCountChange;
  onDolphinRideChangeRef.current = onDolphinRideChange;
  onFishingStateChangeRef.current = onFishingStateChange;
  onContextErrorRef.current = onContextError;

  // Apply theme changes live without rebuilding WebGL scene
  useEffect(() => {
    if (!charRigRef.current) return;
    const theme = CHARACTER_THEMES.find((t) => t.id === themeId) ?? CHARACTER_THEMES[0];
    applyCharacterTheme(charRigRef.current, theme);
  }, [themeId]);

  // Apply mute state live
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      onContextErrorRef.current(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onContextErrorRef.current(true);
    };
    const handleContextRestored = () => {
      onContextErrorRef.current(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6fd4ff);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      1200,
    );

    const hemiLight = new THREE.HemisphereLight(0x6bd4ff, 0x10661e, 0.48);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9ee, 1.24);
    keyLight.position.set(22, 34, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.46);
    rimLight.position.set(-20, 14, -24);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const maxTextureSize = renderer.capabilities.maxTextureSize || 4096;
    const world: WorldVisuals = buildFrutigerAeroWorld(
      scene,
      maxAnisotropy,
      isSoftwareGl,
      maxTextureSize,
    );
    const charRig = buildFrutigerAeroCharacter(isSoftwareGl);
    charRigRef.current = charRig;
    const initialTheme = CHARACTER_THEMES.find((t) => t.id === themeId) ?? CHARACTER_THEMES[0];
    applyCharacterTheme(charRig, initialTheme);
    scene.add(charRig.root);

    // --- Architectural House Building Scene Layer ---
    const houseGroup = new THREE.Group();
    scene.add(houseGroup);
    const placedMeshMap = new Map<string, THREE.Group>();
    const builtPieces: PlacedBuildPiece[] = loadSavedHouse();

    const addPieceMesh = (piece: PlacedBuildPiece) => {
      const meshGroup = createBuildingPieceMesh(piece.type, world.buildingMats, false);
      syncPlacedPieceMesh(meshGroup, piece);
      houseGroup.add(meshGroup);
      placedMeshMap.set(piece.id, meshGroup);
    };

    builtPieces.forEach(addPieceMesh);
    onBuiltCountChangeRef.current(builtPieces.length);

    // Ghost preview group with cached piece templates
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;
    scene.add(ghostGroup);
    const ghostCache = new Map<BuildPieceType, THREE.Group>();
    let activeGhostType: BuildPieceType | null = null;

    const getGhostMesh = (pieceType: BuildPieceType): THREE.Group => {
      let cached = ghostCache.get(pieceType);
      if (!cached) {
        cached = createBuildingPieceMesh(pieceType, world.buildingMats, true);
        ghostCache.set(pieceType, cached);
      }
      return cached;
    };

    const audio = new AeroAudio();
    audio.muted = muted;
    audioRef.current = audio;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Mouse-raycast aiming state for intuitive architectural building
    const raycaster = new THREE.Raycaster();
    const mouseNdc = new THREE.Vector2(0, 0);
    let hasMouseAim = false;
    const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const _aimPlaneHit = new THREE.Vector3();
    const raycastTargets: THREE.Object3D[] = [...world.raycastSurfaces, houseGroup];

    const resolveCursorPlacement = (): {
      placement: { x: number; y: number; z: number; rotY: number };
      hitPieceId: string | null;
    } => {
      const pieceType = selectedPieceRef.current;
      const manualRotY = buildRotYRef.current;
      if (!hasMouseAim) {
        return {
          placement: computeBuildPlacement(
            player.x,
            player.y,
            player.z,
            player.facingYaw,
            pieceType,
            manualRotY,
            builtPieces,
          ),
          hitPieceId: null,
        };
      }

      raycaster.setFromCamera(mouseNdc, camera);
      const hits = raycaster.intersectObjects(raycastTargets, true);
      if (hits.length > 0) {
        const hit = hits[0];
        let cur: THREE.Object3D | null = hit.object;
        let hitPieceId: string | null = null;
        while (cur) {
          if (typeof cur.userData?.pieceId === 'string') {
            hitPieceId = cur.userData.pieceId;
            break;
          }
          cur = cur.parent;
        }

        let hx = hit.point.x;
        let hy = hit.point.y;
        let hz = hit.point.z;
        const distFromPlayer = Math.hypot(hx - player.x, hz - player.z);
        if (distFromPlayer > 36) {
          const scale = 36 / distFromPlayer;
          hx = player.x + (hx - player.x) * scale;
          hz = player.z + (hz - player.z) * scale;
          hitPieceId = null;
        }

        return {
          placement: computeMouseBuildPlacement({
            hitX: hx,
            hitY: hy,
            hitZ: hz,
            hitPieceId,
            pieceType,
            manualRotY,
            existingPieces: builtPieces,
          }),
          hitPieceId,
        };
      }

      _aimPlane.set(THREE.Object3D.DEFAULT_UP, -player.y);
      if (raycaster.ray.intersectPlane(_aimPlane, _aimPlaneHit)) {
        let hx = _aimPlaneHit.x;
        let hz = _aimPlaneHit.z;
        const dist = Math.hypot(hx - player.x, hz - player.z);
        if (dist > 18) {
          const scale = 18 / dist;
          hx = player.x + (hx - player.x) * scale;
          hz = player.z + (hz - player.z) * scale;
        }
        return {
          placement: computeMouseBuildPlacement({
            hitX: hx,
            hitY: player.y,
            hitZ: hz,
            hitPieceId: null,
            pieceType,
            manualRotY,
            existingPieces: builtPieces,
          }),
          hitPieceId: null,
        };
      }

      return {
        placement: computeBuildPlacement(
          player.x,
          player.y,
          player.z,
          player.facingYaw,
          pieceType,
          manualRotY,
          builtPieces,
        ),
        hitPieceId: null,
      };
    };

    // Simulation state
    let player = createInitialPlayerState();
    let cameraRig = createInitialCameraRig(player);
    let dolphins = createInitialDolphins();
    let fish = createInitialFish();
    let fishing = createInitialFishingState();
    fishing.equipped = fishingEquippedRef.current;
    let lastNearDolphin = false;
    let lastRidingDolphin = false;
    let lastFishingKey = '';
    onDolphinRideChangeRef.current(false, false);

    const emitFishingSnapshot = (force = false) => {
      const bannerActive = fishing.caughtBannerTimer > 0 && fishing.lastCatch !== null;
      const progQ = Math.round(fishing.reelProgress * 40);
      const tensQ = Math.round(fishing.tension * 40);
      const key = `${fishing.equipped}|${fishing.phase}|${fishing.totalCaught}|${bannerActive}|${progQ}|${tensQ}`;
      if (!force && key === lastFishingKey) return;
      lastFishingKey = key;
      onFishingStateChangeRef.current({
        equipped: fishing.equipped,
        phase: fishing.phase,
        totalCaught: fishing.totalCaught,
        reelProgress: fishing.reelProgress,
        tension: fishing.tension,
        lastCatch: fishing.lastCatch,
        bannerActive,
      });
    };
    emitFishingSnapshot(true);

    const _waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_SURFACE_Y);
    const _waterHit = new THREE.Vector3();
    const _rodTipWorld = new THREE.Vector3();

    const resolveWaterAimPoint = (): { x: number; z: number } | null => {
      if (!hasMouseAim) return null;
      raycaster.setFromCamera(mouseNdc, camera);
      if (raycaster.ray.intersectPlane(_waterPlane, _waterHit)) {
        return { x: _waterHit.x, z: _waterHit.z };
      }
      return null;
    };

    const resetRun = () => {
      player = createInitialPlayerState();
      cameraRig = createInitialCameraRig(player);
      dolphins = createInitialDolphins();
      fish = createInitialFish();
      const savedTotal = fishing.totalCaught;
      const savedBest = fishing.bestCmBySpecies;
      fishing = createInitialFishingState({ totalCaught: savedTotal, bestCmBySpecies: savedBest });
      fishing.equipped = fishingEquippedRef.current;
      lastNearDolphin = false;
      lastRidingDolphin = false;
      onDolphinRideChangeRef.current(false, false);
      emitFishingSnapshot(true);
    };

    const resetCamera = () => {
      cameraRig.yaw = 0;
      cameraRig.pitch = 0.28;
      cameraRig.distance = 6.8;
    };

    const placePiece = () => {
      const { placement } = resolveCursorPlacement();
      const newPiece: PlacedBuildPiece = {
        id: `piece_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: selectedPieceRef.current,
        x: placement.x,
        y: placement.y,
        z: placement.z,
        rotY: placement.rotY,
      };
      builtPieces.push(newPiece);
      addPieceMesh(newPiece);
      saveHouseToStorage(builtPieces);
      onBuiltCountChangeRef.current(builtPieces.length);
      world.spawnBubbles(newPiece.x, newPiece.y + 0.6, newPiece.z, 8, 2.0);
      audio.unlock();
      audio.playJump();
    };

    const removeLastOrNearestPiece = () => {
      if (builtPieces.length === 0) return;
      const { placement, hitPieceId } = resolveCursorPlacement();
      let removeIdx = hitPieceId ? builtPieces.findIndex((p) => p.id === hitPieceId) : -1;
      if (removeIdx < 0) {
        removeIdx = builtPieces.length - 1;
        let bestDist = 3.2;
        for (let i = builtPieces.length - 1; i >= 0; i--) {
          const p = builtPieces[i];
          const d = Math.hypot(p.x - placement.x, p.y - placement.y, p.z - placement.z);
          if (d < bestDist) {
            bestDist = d;
            removeIdx = i;
          }
        }
      }
      const [removed] = builtPieces.splice(removeIdx, 1);
      const meshGroup = placedMeshMap.get(removed.id);
      if (meshGroup) {
        houseGroup.remove(meshGroup);
        disposeObject3D(meshGroup);
        placedMeshMap.delete(removed.id);
      }
      saveHouseToStorage(builtPieces);
      onBuiltCountChangeRef.current(builtPieces.length);
      world.spawnBubbles(removed.x, removed.y + 0.5, removed.z, 6, 1.5);
    };

    const clearHouse = () => {
      if (builtPieces.length === 0) return;
      placedMeshMap.forEach((meshGroup) => {
        houseGroup.remove(meshGroup);
        disposeObject3D(meshGroup);
      });
      placedMeshMap.clear();
      builtPieces.length = 0;
      saveHouseToStorage(builtPieces);
      onBuiltCountChangeRef.current(0);
    };

    const toggleRideDolphin = (preferredId?: string) => {
      if (player.ridingDolphinId) {
        player.ridingDolphinId = null;
        player.vy = 7.4;
        player.y += 0.35;
        player.grounded = false;
        player.ridePitch = 0;
        player.rideRoll = 0;
        player.rideAirborne = false;
        world.spawnBubbles(player.x, player.y, player.z, 8, 2.2);
        audio.unlock();
        audio.playJump();
        return;
      }

      const candidate = preferredId
        ? dolphins.find((d) => d.id === preferredId && Math.hypot(d.x - player.x, d.z - player.z) <= 12.0) ?? null
        : findNearestMountableDolphin(dolphins, player.x, player.z);
      if (!candidate) return;

      player.ridingDolphinId = candidate.id;
      syncPlayerToDolphin(player, candidate, 0.016);
      world.spawnBubbles(candidate.x, candidate.y + 0.2, candidate.z, 12, 2.8);
      audio.unlock();
      audio.playDolphinChirp();
    };

    const triggerFishing = (useMouseAim = false) => {
      if (!fishing.equipped) return;
      const aim = useMouseAim ? resolveWaterAimPoint() : null;
      const res = triggerFishingAction(fishing, player, aim, fish, totalElapsed);
      if (res === 'cast') {
        audio.unlock();
        audio.playCastWhoosh();
      } else if (res === 'hook') {
        audio.unlock();
        audio.playSplash();
        world.spawnBubbles(fishing.bobberX, WATER_SURFACE_Y + 0.04, fishing.bobberZ, 10, 2.4);
      }
      emitFishingSnapshot(true);
    };

    actionsRef.current = {
      resetRun,
      resetCamera,
      placePiece,
      removeLastOrNearestPiece,
      clearHouse,
      toggleRideDolphin: () => toggleRideDolphin(),
      triggerFishing: () => triggerFishing(false),
    };

    // Unified Input State
    const keysDown = new Set<string>();
    let jumpJustPressed = false;
    let dragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerDownButton = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let orbitAccumX = 0;
    let orbitAccumY = 0;
    let zoomAccum = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (e.code === 'Space' && !keysDown.has('Space')) {
        if (fishing.equipped && !buildModeRef.current && !player.isSwimming && !player.ridingDolphinId) {
          if (fishing.phase !== 'reeling') {
            triggerFishing(false);
          }
        } else {
          jumpJustPressed = true;
        }
        e.preventDefault();
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysDown.add(e.code);
      audio.unlock();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const clearInputs = () => {
      keysDown.clear();
      dragging = false;
      jumpJustPressed = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearInputs();
    };

    const updateMouseNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      hasMouseAim = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (e.button !== 0 && e.button !== 2) return;
      updateMouseNdc(e.clientX, e.clientY);
      dragging = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      pointerDownButton = e.button;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      audio.unlock();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (document.pointerLockElement === renderer.domElement) {
        orbitAccumX += e.movementX * 0.0038;
        orbitAccumY += e.movementY * 0.0032;
        return;
      }
      updateMouseNdc(e.clientX, e.clientY);
      if (!dragging) return;
      if (fishing.equipped && fishing.phase === 'reeling' && pointerDownButton === 0) {
        return;
      }
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      orbitAccumX += dx * 0.0065;
      orbitAccumY += dy * 0.0055;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (
        dragging &&
        gameStateRef.current === 'playing' &&
        e.button === pointerDownButton
      ) {
        updateMouseNdc(e.clientX, e.clientY);
        const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        if (moved < 6) {
          if (buildModeRef.current) {
            if (pointerDownButton === 0) {
              placePiece();
            } else if (pointerDownButton === 2) {
              removeLastOrNearestPiece();
            }
          } else if (pointerDownButton === 0) {
            if (fishing.equipped && !player.isSwimming && !player.ridingDolphinId) {
              if (fishing.phase !== 'reeling') {
                triggerFishing(true);
              }
            } else {
              raycaster.setFromCamera(mouseNdc, camera);
              const dolphinHits = raycaster.intersectObject(world.dolphinGroup, true);
              if (dolphinHits.length > 0) {
                const hitId = dolphinHits[0].object.userData?.dolphinId;
                if (typeof hitId === 'string') {
                  toggleRideDolphin(hitId);
                }
              }
            }
          }
        }
      }
      dragging = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (buildModeRef.current) {
        e.preventDefault();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (gameStateRef.current !== 'playing') return;
      zoomAccum += e.deltaY * 0.005;
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', onResize);

    const _shakeOffset = new THREE.Vector3();
    let lastTime = performance.now();
    let totalElapsed = 0;
    let prevGameState: GameState = gameStateRef.current;

    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const curState = gameStateRef.current;
      if (curState !== prevGameState) {
        if (curState !== 'playing') {
          clearInputs();
        }
        prevGameState = curState;
      }

      if (curState === 'playing') {
        totalElapsed += dt;

        // Sync fishing rod equip state cleanly with React prop
        const desiredEquipped = fishingEquippedRef.current && !buildModeRef.current;
        if (desiredEquipped !== fishing.equipped) {
          if (desiredEquipped) {
            fishing.equipped = true;
          } else {
            stowFishingRod(fishing);
          }
        }

        const keyOrbit =
          ((keysDown.has('KeyE') ? 1 : 0) - (keysDown.has('KeyQ') ? 1 : 0)) * 2.1 * dt;

        const input: ControllerInput = {
          forward: keysDown.has('KeyW') || keysDown.has('ArrowUp'),
          backward: keysDown.has('KeyS') || keysDown.has('ArrowDown'),
          left: keysDown.has('KeyA') || keysDown.has('ArrowLeft'),
          right: keysDown.has('KeyD') || keysDown.has('ArrowRight'),
          sprint: keysDown.has('ShiftLeft') || keysDown.has('ShiftRight'),
          jumpHeld: keysDown.has('Space'),
          jumpJustPressed,
          orbitDeltaX: orbitAccumX + keyOrbit,
          orbitDeltaY: orbitAccumY,
          zoomDelta: zoomAccum,
        };
        jumpJustPressed = false;
        orbitAccumX = 0;
        orbitAccumY = 0;
        zoomAccum = 0;

        if (player.ridingDolphinId) {
          const rideMove = computeCameraRelativeMove(input, cameraRig.yaw);
          stepDolphins(
            dolphins,
            totalElapsed,
            dt,
            player.ridingDolphinId,
            {
              moveX: rideMove.x,
              moveZ: rideMove.z,
              sprint: input.sprint,
              jumpJustPressed: input.jumpJustPressed,
            },
            builtPieces,
          );
          const riddenDolphin = dolphins.find((d) => d.id === player.ridingDolphinId);
          if (riddenDolphin) {
            syncPlayerToDolphin(player, riddenDolphin, dt);
            if (riddenDolphin.breachFlag) {
              audio.playDolphinChirp();
            }
          } else {
            player.ridingDolphinId = null;
          }
        } else {
          stepPlayer(
            player,
            input,
            cameraRig.yaw,
            dt,
            WORLD_PLATFORMS,
            WORLD_OBSTACLES,
            WORLD_JUMP_PADS,
            builtPieces,
          );
          stepDolphins(
            dolphins,
            totalElapsed,
            dt,
            null,
            {
              moveX: 0,
              moveZ: 0,
              sprint: false,
              jumpJustPressed: false,
            },
            builtPieces,
          );
          resolvePlayerDolphinInteractions(player, dolphins);
        }

        const fishDisturbances: FishDisturbance[] = [];
        if (player.isSwimming || player.ridingDolphinId) {
          fishDisturbances.push({
            x: player.x,
            y: player.y,
            z: player.z,
            radius: player.ridingDolphinId ? 7.2 : 4.8,
            strength: player.ridingDolphinId ? 15.0 : 9.5,
          });
        }
        for (let i = 0; i < dolphins.length; i++) {
          const d = dolphins[i];
          if (d.speed > 2.2) {
            fishDisturbances.push({
              x: d.x,
              y: d.y,
              z: d.z,
              radius: 5.2,
              strength: 11.5,
            });
          }
        }
        const lureTarget = getFishingLureTarget(fishing);
        stepFish(fish, totalElapsed, dt, fishDisturbances, builtPieces, lureTarget);

        const reelHeld =
          fishing.phase === 'reeling' &&
          (keysDown.has('Space') || (dragging && pointerDownButton === 0));
        stepFishing(fishing, player, fish, dt, reelHeld, totalElapsed);

        if (fishing.events.bobberSplashed) {
          audio.playSplash();
          world.spawnBubbles(fishing.bobberX, WATER_SURFACE_Y + 0.03, fishing.bobberZ, 8, 2.2);
        }
        if (fishing.events.bit) {
          audio.playFishBite();
          world.spawnBubbles(fishing.bobberX, WATER_SURFACE_Y + 0.04, fishing.bobberZ, 12, 2.8);
        }
        if (fishing.events.reelTick) {
          audio.playReelTick();
        }
        if (fishing.events.caught) {
          audio.playFishCaught();
          world.spawnBubbles(player.x, player.y + 1.5, player.z, 16, 3.0);
        }

        player.fishingEquipped = fishing.equipped;
        player.fishingPhase = fishing.phase;
        player.fishingPhaseTimer = fishing.phaseTimer;
        player.fishingReelHeld = reelHeld;
        emitFishingSnapshot();

        world.syncDolphins(dolphins);
        world.syncFish(fish, totalElapsed);
        const nearDolphin =
          !player.ridingDolphinId && findNearestMountableDolphin(dolphins, player.x, player.z) !== null;
        const ridingDolphin = player.ridingDolphinId !== null;
        if (nearDolphin !== lastNearDolphin || ridingDolphin !== lastRidingDolphin) {
          lastNearDolphin = nearDolphin;
          lastRidingDolphin = ridingDolphin;
          onDolphinRideChangeRef.current(nearDolphin, ridingDolphin);
        }

        stepCamera(cameraRig, player, input, dt, WORLD_OBSTACLES);

        if (!isSoftwareGl) {
          keyLight.position.set(player.x + 22, player.y + 34, player.z + 18);
          keyLight.target.position.set(player.x, player.y, player.z);
        }

        // Update live mouse-raycasted architectural snapping ghost preview
        if (buildModeRef.current) {
          const curPieceType = selectedPieceRef.current;
          if (activeGhostType !== curPieceType) {
            if (activeGhostType) {
              const oldGhost = ghostCache.get(activeGhostType);
              if (oldGhost) ghostGroup.remove(oldGhost);
            }
            ghostGroup.add(getGhostMesh(curPieceType));
            activeGhostType = curPieceType;
          }
          const { placement } = resolveCursorPlacement();
          ghostGroup.position.set(placement.x, placement.y, placement.z);
          ghostGroup.rotation.y = placement.rotY;
          ghostGroup.visible = true;
          world.buildingMats.ghostValidMat.opacity = 0.44 + Math.sin(totalElapsed * 4.5) * 0.1;
        } else {
          ghostGroup.visible = false;
        }

        if (player.events.splashed) {
          audio.playSplash();
          world.spawnBubbles(player.x, -0.1, player.z, 12, 2.8);
        }
        if (player.events.swimStroked) {
          audio.playSwimStroke();
          world.spawnBubbles(player.x, -0.14, player.z, 4, 1.5);
        }
        if (player.events.jumped) {
          audio.playJump();
          world.spawnBubbles(player.x, player.y + 0.15, player.z, 7, 2.2);
        }
        if (player.events.padBoosted) {
          audio.playPadBoost();
          world.spawnBubbles(player.x, player.y + 0.2, player.z, 16, 4.2);
        }
        if (player.events.landed) {
          audio.playLand();
          world.spawnBubbles(player.x, player.y + 0.1, player.z, 5, 1.8);
        }
        if (player.events.stepped) {
          audio.playStep(player.isSprinting);
          if (player.isSprinting) {
            world.spawnBubbles(player.x, player.y + 0.2, player.z, 2, 1.3);
          }
        }

        animateCharacterRig(charRig, player, totalElapsed, dt);
        charRig.root.updateMatrixWorld(true);
        getRodTipWorldPosition(charRig, _rodTipWorld);
        world.syncFishingVisuals(fishing, _rodTipWorld, player.x, player.y, player.z, totalElapsed);
        world.updateWorld(totalElapsed, dt, player.x, player.y, player.z, builtPieces);

        const shake = cameraRig.trauma * cameraRig.trauma * 0.14;
        _shakeOffset.set(
          (Math.random() - 0.5) * shake,
          (Math.random() - 0.5) * shake,
          (Math.random() - 0.5) * shake,
        );
        camera.position.set(
          cameraRig.posX + _shakeOffset.x,
          cameraRig.posY + _shakeOffset.y,
          cameraRig.posZ + _shakeOffset.z,
        );
        camera.lookAt(cameraRig.targetX, cameraRig.targetY, cameraRig.targetZ);
        if (Math.abs(camera.fov - cameraRig.fov) > 0.05) {
          camera.fov = cameraRig.fov;
          camera.updateProjectionMatrix();
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      actionsRef.current = null;
      charRigRef.current = null;

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      placedMeshMap.forEach((meshGroup) => disposeObject3D(meshGroup));
      ghostCache.forEach((meshGroup) => disposeObject3D(meshGroup));
      audio.dispose();
      charRig.disposables.forEach((d) => d.dispose());
      world.disposables.forEach((d) => d.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="aero-canvas-container"
      className={
        buildMode
          ? 'fixed inset-0 w-full h-full cursor-crosshair'
          : 'fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing'
      }
    />
  );
}
