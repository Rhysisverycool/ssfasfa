import * as THREE from 'three';
import { type PlacedBuildPiece } from './building';
import { type BuildingMaterialPack } from './buildingVisuals';
import { computeFloorHeight } from './controller';
import { createInitialDolphins, type DolphinSimState } from './dolphins';
import { createInitialFish, type FishSimState } from './fish';
import type { FishingState } from './fishing';
import {
  createButterflyFishTexture,
  createCedarPlankTexture,
  createContactShadowTexture,
  createDolphinTexture,
  createFlyingFishTexture,
  createGlobeTexture,
  createMeadowTexture,
  createPlazaTileTexture,
  createSkyscraperFacadeTexture,
  createWaterWaveTexture,
  createWhaleTexture,
} from './textures';
import {
  groundHeightAt,
  riverCenterZ,
  WATER_SURFACE_Y,
  WORLD_JUMP_PADS,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
  WORLD_TREES,
} from './worldData';

export interface BubbleParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

interface SkyBubbleSpec {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  bobSpeed: number;
  bobAmp: number;
  driftPhase: number;
}

interface BirdSpec {
  centerX: number;
  centerZ: number;
  y: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  scale: number;
}

export interface WorldVisuals {
  skyUniforms: { uTime: { value: number } };
  waterTex: THREE.CanvasTexture;
  monumentSphere: THREE.Mesh;
  monumentRingA: THREE.Mesh;
  monumentRingB: THREE.Mesh;
  globeInner: THREE.Mesh;
  globeRing: THREE.Mesh;
  spireRotorGroup: THREE.Group;
  jumpPadRings: THREE.Mesh[];
  playerShadow: THREE.Mesh;
  dolphinGroup: THREE.Group;
  buildingMats: BuildingMaterialPack;
  raycastSurfaces: THREE.Object3D[];
  spawnBubbles: (x: number, y: number, z: number, count: number, speed?: number) => void;
  syncDolphins: (dolphins: DolphinSimState[]) => void;
  syncFish: (fish: FishSimState[], elapsed: number) => void;
  syncFishingVisuals: (
    fishing: FishingState,
    rodTipWorld: THREE.Vector3,
    playerX: number,
    playerY: number,
    playerZ: number,
    elapsed: number,
  ) => void;
  updateWorld: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    builtPieces?: PlacedBuildPiece[],
  ) => void;
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
}

export function buildFrutigerAeroWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  maxTextureSize = 4096,
): WorldVisuals {
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  // --- 1. Vivid Cobalt-to-Aqua Frutiger Aero Sky Dome with Sculpted FBM Cumulus Clouds & 8-Ray Sunburst Flare ---
  const skyUniforms = { uTime: { value: 0 } };
  const skyGeo = new THREE.SphereGeometry(750, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.15, 1.0);
        // Deep royal Frutiger Aero cerulean-cobalt sky matching Refs 3 & 4
        vec3 horizon = vec3(0.62, 0.92, 1.0);
        vec3 midSky = vec3(0.025, 0.45, 0.94);
        vec3 zenith = vec3(0.004, 0.14, 0.66);
        vec3 col = mix(horizon, midSky, smoothstep(-0.02, 0.11, h));
        col = mix(col, zenith, smoothstep(0.11, 0.42, h));

        // Radiant 8-point Frutiger Aero starburst sun & prismatic lens-flare halo in deep cobalt upper-right sky
        vec3 sunDir = normalize(vec3(0.26, 0.35, -0.90));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
        vec3 sunUp = normalize(cross(sunDir, sunRight));
        float sx = dot(dir - sunDir, sunRight);
        float sy = dot(dir - sunDir, sunUp);
        float distSun = length(vec2(sx, sy));

        // Billowing white cumulus clouds kept cleanly clear of the sun core so rays pop crisply
        vec2 cUv = dir.xz / (max(dir.y, 0.10) + 0.15);
        float cBase = fbm(cUv * 1.15 + vec2(uTime * 0.012, -uTime * 0.006));
        float cDetail = fbm(cUv * 2.6 - vec2(uTime * 0.008, uTime * 0.01));
        float cloudDensity = smoothstep(0.50, 0.76, cBase * 0.74 + cDetail * 0.36);
        float sunClear = smoothstep(0.20, 0.42, distSun);
        float cloudMask = smoothstep(0.01, 0.07, h) * (1.0 - smoothstep(0.20, 0.38, h)) * sunClear;
        vec3 cloudLit = mix(vec3(0.76, 0.92, 1.0), vec3(1.0, 1.0, 1.0), smoothstep(0.48, 0.78, cDetail));
        col = mix(col, cloudLit, cloudDensity * cloudMask * 0.95);

        // Crisp jewel-like 8-point Frutiger Aero star flare (needle rays like Refs 3 & 4)
        float ang = atan(sy, sx);
        float rays4A = pow(max(0.0, cos(ang * 2.0)), 22.0);
        float rays4B = pow(max(0.0, cos(ang * 2.0 + 0.7854)), 34.0) * 0.68;
        float starFlare = (rays4A + rays4B) * exp(-distSun * 9.5);
        float haloRing = exp(-pow((distSun - 0.14) * 34.0, 2.0)) * 0.22;

        col += vec3(1.0, 0.99, 0.95) * (pow(sunAmt, 240.0) * 2.1 + starFlare * 1.35);
        col += vec3(0.65, 0.92, 1.0) * pow(sunAmt, 28.0) * 0.36;
        col += vec3(0.64, 0.94, 1.0) * haloRing;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  disposables.push(skyGeo, skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  scene.fog = new THREE.FogExp2(0x8cd9ff, 0.00042);

  // --- 2. 4K Rolling Vivid Emerald-Lime Meadow Terrain & Surrounding Water ---
  const meadowTex = createMeadowTexture(maxAnisotropy, maxTextureSize);
  meadowTex.repeat.set(115, 115);
  const plazaTex = createPlazaTileTexture(maxAnisotropy, maxTextureSize);
  const waterTex = createWaterWaveTexture(maxAnisotropy, maxTextureSize);
  waterTex.repeat.set(42, 42);
  const globeTex = createGlobeTexture(maxAnisotropy, maxTextureSize);
  const skylineTex = createSkyscraperFacadeTexture(maxAnisotropy, maxTextureSize);
  const cedarPlankTex = createCedarPlankTexture(maxAnisotropy, maxTextureSize);
  const butterflyFishTex = createButterflyFishTexture(maxAnisotropy);
  const dolphinTex = createDolphinTexture(maxAnisotropy);
  const whaleTex = createWhaleTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  disposables.push(
    meadowTex,
    plazaTex,
    waterTex,
    globeTex,
    skylineTex,
    cedarPlankTex,
    butterflyFishTex,
    dolphinTex,
    whaleTex,
    shadowTex,
  );

  const terrainSegs = isSoftwareGl ? 120 : 148;
  const terrainGeo = new THREE.PlaneGeometry(920, 920, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: meadowTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = skyUniforms.uTime;
    terrainMat.userData.shader = shader;
    shader.vertexShader =
      'varying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShaderWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vShaderWorldNormal = normalize(mat3(modelMatrix) * normal);
        `,
      );
    shader.fragmentShader =
      'uniform float uTime;\nvarying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float macroWave = sin(vShaderWorldPos.x * 0.042) * cos(vShaderWorldPos.z * 0.042);
        float breezeShimmer = 0.5 + 0.5 * sin(vShaderWorldPos.x * 0.13 - uTime * 1.15 + cos(vShaderWorldPos.z * 0.11) * 1.8);
        // Deep calibrated LINEAR RGB so rolling meadows stay rich saturated Vista emerald-lime under ACES Filmic
        vec3 sunnyLime = vec3(0.045, 0.220, 0.004);
        vec3 lushEmerald = vec3(0.004, 0.088, 0.004);
        float hillSun = clamp(dot(normalize(vShaderWorldNormal), normalize(vec3(0.36, 0.85, -0.45))), 0.0, 1.0);
        vec3 grassShade = mix(lushEmerald, sunnyLime, clamp(macroWave * 0.35 + hillSun * 0.65, 0.0, 1.0));
        float bladeContrast = mix(0.62, 1.38, clamp(diffuseColor.g * 1.45, 0.0, 1.0));
        diffuseColor.rgb = grassShade * bladeContrast * (0.92 + 0.16 * breezeShimmer);
        float shoreBlend = 1.0 - smoothstep(-0.30, -0.02, vShaderWorldPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.42, 0.24), shoreBlend * 0.68);
        `,
      );
  };
  disposables.push(terrainGeo, terrainMat);
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  const raycastSurfaces: THREE.Object3D[] = [terrain];

  // Shared PBR Materials
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: plazaTex,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 0.95,
    clearcoatRoughness: 0.07,
  });
  const solidWhiteCeramic = new THREE.MeshPhysicalMaterial({
    color: 0xf6fbff,
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const aquaGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x22b8ff,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    iridescence: 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.64 : 0.74,
    transmission: isSoftwareGl ? 0 : 0.42,
    thickness: 0.8,
  });
  aquaGlassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = skyUniforms.uTime;
    aquaGlassMat.userData.shader = shader;
    shader.vertexShader =
      'varying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShaderWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vShaderWorldNormal = normalize(mat3(modelMatrix) * normal);
        `,
      );
    shader.fragmentShader =
      'uniform float uTime;\nvarying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 gViewDir = normalize(cameraPosition - vShaderWorldPos);
        float gNdotV = clamp(abs(dot(normalize(vShaderWorldNormal), gViewDir)), 0.0, 1.0);
        float gFresnel = pow(1.0 - gNdotV, 2.2);
        vec3 gIrid = 0.5 + 0.5 * cos(gNdotV * 4.5 + uTime * 0.65 + vec3(0.0, 1.5, 3.0));
        outgoingLight += mix(vec3(0.4, 0.95, 1.0), gIrid, 0.45) * gFresnel * 0.52;
        #include <opaque_fragment>
        `,
      );
  };

  const bridgeBlueSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.16,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const limeTerraceMat = new THREE.MeshPhysicalMaterial({
    color: 0x7be638,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    roughness: 0.14,
    metalness: 0.92,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: waterTex,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 0.85,
    envMapIntensity: 0.22,
    transparent: true,
    opacity: 0.92,
  });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = skyUniforms.uTime;
    waterMat.userData.shader = shader;
    shader.vertexShader =
      'uniform float uTime;\nvarying vec3 vShaderWorldPos;\nvarying float vWaveHeight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 wpPre = modelMatrix * vec4(transformed, 1.0);
        float waveMask = step(wpPre.y, -0.05);
        float wDisp = (sin(wpPre.x * 0.36 + uTime * 1.85) * 0.036 + cos(wpPre.z * 0.44 - uTime * 1.5) * 0.030) * waveMask;
        transformed.y += wDisp;
        vWaveHeight = wDisp;
        vShaderWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );
    shader.fragmentShader =
      'uniform float uTime;\nvarying vec3 vShaderWorldPos;\nvarying float vWaveHeight;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec2 wCoord = vShaderWorldPos.xz * 0.44;
          float wc1 = abs(sin(wCoord.x + uTime * 0.9 + sin(wCoord.y * 1.35 - uTime * 0.6)));
          float wc2 = abs(cos(wCoord.y * 1.15 - uTime * 0.72 + cos(wCoord.x * 1.2 + uTime * 0.5)));
          float wCaustic = pow(clamp(1.0 - min(wc1, wc2), 0.0, 1.0), 4.2);
          // Deep saturated LINEAR RGB ocean cobalt-to-aqua palette (Ref 1 & Ref 2)
          vec3 deepCobalt = vec3(0.002, 0.058, 0.420);
          vec3 crystalAqua = vec3(0.008, 0.240, 0.680);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.45, mix(deepCobalt, crystalAqua, 0.5 + vWaveHeight * 8.0), 0.72);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.82, 0.98), wCaustic * 0.48);
          `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          vec3 wViewDir = normalize(cameraPosition - vShaderWorldPos);
          float wFresnel = pow(1.0 - clamp(abs(wViewDir.y), 0.0, 1.0), 3.8);
          vec3 reflDir = reflect(-wViewDir, normalize(vec3(sin(vShaderWorldPos.x * 0.6 + uTime * 1.4) * 0.04, 1.0, cos(vShaderWorldPos.z * 0.7 - uTime * 1.2) * 0.04)));
          vec3 skyRefl = mix(vec3(0.02, 0.28, 0.80), vec3(0.003, 0.06, 0.40), clamp(reflDir.y * 1.6, 0.0, 1.0));
          float bridgeShadow = smoothstep(7.0, 2.5, abs(vShaderWorldPos.x)) * smoothstep(14.0, 4.0, abs(vShaderWorldPos.z + 38.0));
          skyRefl = mix(skyRefl, vec3(0.004, 0.14, 0.52), bridgeShadow * 0.65);
          float sunGlint = pow(max(dot(reflDir, normalize(vec3(0.26, 0.35, -0.90))), 0.0), 64.0);
          outgoingLight = mix(outgoingLight, skyRefl, wFresnel * 0.42) + vec3(1.0, 0.98, 0.90) * sunGlint * 1.25;
          #include <opaque_fragment>
          `,
        );
  };

  // House Building 4K Architectural Material Pack with sunlit cedar varnish shader
  const cedarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cedarPlankTex,
    roughness: 0.4,
    metalness: 0.06,
  });
  cedarMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShaderWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vShaderWorldNormal = normalize(mat3(modelMatrix) * normal);
        `,
      );
    shader.fragmentShader =
      'varying vec3 vShaderWorldPos;\nvarying vec3 vShaderWorldNormal;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 cViewDir = normalize(cameraPosition - vShaderWorldPos);
        float cRim = pow(1.0 - clamp(abs(dot(normalize(vShaderWorldNormal), cViewDir)), 0.0, 1.0), 3.0);
        outgoingLight += vec3(0.24, 0.16, 0.08) * cRim * 0.35;
        #include <opaque_fragment>
        `,
      );
  };

  const roofTileMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const ghostValidMat = new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.05,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.62,
    metalness: 0.0,
  });
  const glowOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.05,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.9,
  });
  const buildingMats: BuildingMaterialPack = {
    cedarMat,
    whiteTrimMat: solidWhiteCeramic,
    roofTileMat,
    windowGlassMat: aquaGlassMat,
    chromeBracketMat: chromeMat,
    ghostValidMat,
    foliageMat,
    glowOrbMat,
  };

  disposables.push(
    ceramicMat,
    solidWhiteCeramic,
    aquaGlassMat,
    bridgeBlueSteelMat,
    limeTerraceMat,
    chromeMat,
    waterMat,
    cedarMat,
    roofTileMat,
    ghostValidMat,
    foliageMat,
    glowOrbMat,
  );

  // Crystal-clear continuous river & ocean water surface at y = WATER_SURFACE_Y (subdivided for wave shader)
  const waterSegs = isSoftwareGl ? 56 : 88;
  const waterPlaneGeo = new THREE.PlaneGeometry(1440, 1440, waterSegs, waterSegs);
  waterPlaneGeo.rotateX(-Math.PI / 2);
  disposables.push(waterPlaneGeo);
  const waterPlane = new THREE.Mesh(waterPlaneGeo, waterMat);
  waterPlane.position.set(0, WATER_SURFACE_Y, 0);
  scene.add(waterPlane);
  raycastSurfaces.push(waterPlane);

  // --- 3. Sleek Compact Ceramic Courtyard & North Promenade Walkway (framing emerald hills & cobalt water!) ---
  const plazaGeo = new THREE.CylinderGeometry(8.2, 8.6, 0.22, 48);
  const northWalkGeo = new THREE.BoxGeometry(5.6, 0.22, 14.0);
  disposables.push(plazaGeo, northWalkGeo);

  const plaza = new THREE.Mesh(plazaGeo, ceramicMat);
  plaza.position.set(0, -0.09, 0);
  plaza.receiveShadow = true;
  scene.add(plaza);
  raycastSurfaces.push(plaza);

  const northWalk = new THREE.Mesh(northWalkGeo, ceramicMat);
  northWalk.position.set(0, -0.09, -11.0);
  northWalk.receiveShadow = true;
  scene.add(northWalk);
  raycastSurfaces.push(northWalk);

  const plazaTrimGeo = new THREE.TorusGeometry(8.2, 0.11, 12, 64);
  plazaTrimGeo.rotateX(Math.PI / 2);
  disposables.push(plazaTrimGeo);
  const plazaTrim = new THREE.Mesh(plazaTrimGeo, chromeMat);
  plazaTrim.position.set(0, 0.03, 0);
  scene.add(plazaTrim);

  const centerMedallionGeo = new THREE.CylinderGeometry(2.3, 2.4, 0.04, 36);
  disposables.push(centerMedallionGeo);
  const centerMedallion = new THREE.Mesh(centerMedallionGeo, solidWhiteCeramic);
  centerMedallion.position.set(0, 0.02, 0);
  centerMedallion.receiveShadow = true;
  scene.add(centerMedallion);

  // --- 4. Hero Landmark Monument: Sleek Frutiger Aero Glass Arch (North at z = -15.5) ---
  const monumentGroup = new THREE.Group();
  monumentGroup.position.set(0, 0, -15.5);
  scene.add(monumentGroup);

  const archPillarGeo = new THREE.CylinderGeometry(0.38, 0.52, 6.8, 20);
  const archCapGeo = new THREE.SphereGeometry(0.50, 18, 14);
  disposables.push(archPillarGeo, archCapGeo);
  [-4.2, 4.2].forEach((px) => {
    const pillar = new THREE.Mesh(archPillarGeo, solidWhiteCeramic);
    pillar.position.set(px, 3.4, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    monumentGroup.add(pillar);

    const cap = new THREE.Mesh(archCapGeo, chromeMat);
    cap.position.set(px, 6.8, 0);
    monumentGroup.add(cap);
  });

  const archCurveGeo = new THREE.TorusGeometry(4.2, 0.28, 16, 48, Math.PI);
  disposables.push(archCurveGeo);
  const archCurve = new THREE.Mesh(archCurveGeo, aquaGlassMat);
  archCurve.position.set(0, 6.8, 0);
  archCurve.castShadow = true;
  monumentGroup.add(archCurve);

  const monumentSphereGeo = new THREE.SphereGeometry(0.92, 28, 22);
  const monumentRingAGeo = new THREE.TorusGeometry(1.36, 0.065, 12, 42);
  const monumentRingBGeo = new THREE.TorusGeometry(1.68, 0.048, 12, 42);
  disposables.push(monumentSphereGeo, monumentRingAGeo, monumentRingBGeo);

  const monumentSphere = new THREE.Mesh(monumentSphereGeo, aquaGlassMat);
  monumentSphere.position.set(0, 8.4, 0);
  monumentGroup.add(monumentSphere);

  const monumentRingA = new THREE.Mesh(monumentRingAGeo, chromeMat);
  monumentRingA.position.set(0, 8.4, 0);
  monumentGroup.add(monumentRingA);

  const monumentRingB = new THREE.Mesh(monumentRingBGeo, limeTerraceMat);
  monumentRingB.position.set(0, 8.4, 0);
  monumentGroup.add(monumentRingB);

  // --- 5. Iconic Blue-Arch River Bridge (Ref 1: spans river at z = -38) ---
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, -38.0);
  scene.add(bridgeGroup);

  const bridgePierGeo = new THREE.CylinderGeometry(0.48, 0.68, 6.2, 16);
  const bridgeArchRibGeo = new THREE.TorusGeometry(9.2, 0.48, 14, 48, Math.PI);
  bridgeArchRibGeo.rotateY(Math.PI / 2);
  const hangerGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8);
  disposables.push(bridgePierGeo, bridgeArchRibGeo, hangerGeo);

  [-3.55, 3.55].forEach((sideX) => {
    [-9.0, 9.0].forEach((pierZ) => {
      const pier = new THREE.Mesh(bridgePierGeo, solidWhiteCeramic);
      pier.position.set(sideX, 0.6, pierZ);
      pier.castShadow = true;
      bridgeGroup.add(pier);
    });

    const rib = new THREE.Mesh(bridgeArchRibGeo, bridgeBlueSteelMat);
    rib.position.set(sideX, 1.25, 0);
    rib.castShadow = true;
    bridgeGroup.add(rib);

    for (let hz = -6.5; hz <= 6.5; hz += 2.6) {
      const archY = Math.sqrt(Math.max(0, 9.2 * 9.2 - hz * hz));
      const rodH = Math.max(0.5, archY);
      const rod = new THREE.Mesh(hangerGeo, chromeMat);
      rod.scale.set(1, rodH, 1);
      rod.position.set(sideX, 1.25 + rodH / 2, hz);
      bridgeGroup.add(rod);
    }
  });

  // --- 6. Hero Frutiger Aero Glass Earth Globe + Curling Crystal Water Splash & Glossy Monitor (Ref 2 & ref_1) ---
  const globeGroup = new THREE.Group();
  globeGroup.position.set(0, 1.65, -68.0);
  scene.add(globeGroup);

  const pedestalGeo = new THREE.CylinderGeometry(1.25, 1.85, 2.5, 24);
  const globeInnerGeo = new THREE.SphereGeometry(3.05, 32, 24);
  const globeInnerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: globeTex,
    roughness: 0.18,
    metalness: 0.12,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.34,
  });
  const globeOuterGeo = new THREE.SphereGeometry(3.52, 32, 24);
  const globeRingGeo = new THREE.TorusGeometry(4.45, 0.14, 12, 56);
  disposables.push(pedestalGeo, globeInnerGeo, globeInnerMat, globeOuterGeo, globeRingGeo);

  const pedestal = new THREE.Mesh(pedestalGeo, solidWhiteCeramic);
  pedestal.position.y = 1.25;
  pedestal.castShadow = true;
  globeGroup.add(pedestal);

  const globeInner = new THREE.Mesh(globeInnerGeo, globeInnerMat);
  globeInner.position.y = 5.4;
  globeGroup.add(globeInner);

  const globeOuter = new THREE.Mesh(globeOuterGeo, aquaGlassMat);
  globeOuter.position.y = 5.4;
  globeOuter.renderOrder = 3;
  globeGroup.add(globeOuter);

  const globeRing = new THREE.Mesh(globeRingGeo, chromeMat);
  globeRing.position.y = 5.4;
  globeRing.rotation.x = Math.PI / 3;
  globeGroup.add(globeRing);

  // Iconic Frutiger Aero Glossy Display & Curling Water Splash elevated clearly in Left Cove (-15.0, 0.35, -20.5)
  const splashMonument = new THREE.Group();
  splashMonument.position.set(-15.0, 0.35, -20.5);
  splashMonument.rotation.y = 0.52;
  scene.add(splashMonument);

  const monitorFrameGeo = new THREE.BoxGeometry(3.6, 2.7, 0.55);
  const monitorScreenGeo = new THREE.BoxGeometry(3.15, 2.25, 0.1);
  const monitorStandGeo = new THREE.CylinderGeometry(0.32, 0.95, 1.0, 20);
  const monitorScreenMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: waterTex,
    emissive: 0x0284c7,
    emissiveIntensity: 0.42,
    roughness: 0.05,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const splashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, -0.3, 0.4),
    new THREE.Vector3(-1.8, 1.4, 0.7),
    new THREE.Vector3(-0.3, 2.1, 0.8),
    new THREE.Vector3(1.5, 1.5, 0.6),
    new THREE.Vector3(2.8, 0.3, 0.2),
  ]);
  const splashTubeGeo = new THREE.TubeGeometry(splashCurve, 28, 0.36, 12, false);
  const splashCrestGeo = new THREE.SphereGeometry(0.28, 12, 10);
  disposables.push(
    monitorFrameGeo,
    monitorScreenGeo,
    monitorStandGeo,
    monitorScreenMat,
    splashTubeGeo,
    splashCrestGeo,
  );

  const monitorFrame = new THREE.Mesh(monitorFrameGeo, solidWhiteCeramic);
  monitorFrame.position.y = 1.95;
  monitorFrame.castShadow = true;
  splashMonument.add(monitorFrame);

  const monitorScreen = new THREE.Mesh(monitorScreenGeo, monitorScreenMat);
  monitorScreen.position.set(0, 1.95, 0.26);
  splashMonument.add(monitorScreen);

  const monitorStand = new THREE.Mesh(monitorStandGeo, chromeMat);
  monitorStand.position.y = 0.35;
  splashMonument.add(monitorStand);

  const splashRibbon = new THREE.Mesh(splashTubeGeo, aquaGlassMat);
  splashRibbon.renderOrder = 3;
  splashMonument.add(splashRibbon);

  [
    [-1.4, 2.35, 0.95, 1.0],
    [-0.4, 2.65, 1.0, 1.3],
    [0.8, 2.25, 0.85, 0.95],
    [2.1, 1.35, 0.55, 0.8],
  ].forEach(([dx, dy, dz, sc]) => {
    const drop = new THREE.Mesh(splashCrestGeo, solidWhiteCeramic);
    drop.position.set(dx, dy, dz);
    drop.scale.setScalar(sc);
    splashMonument.add(drop);
  });

  // --- 7. East Aqua Water-Lens Dome Pavilion (at 52, 24) ---
  const domeGroup = new THREE.Group();
  domeGroup.position.set(52.0, 2.4, 24.0);
  scene.add(domeGroup);

  const domeHemisphereGeo = new THREE.SphereGeometry(6.6, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const domeRimGeo = new THREE.TorusGeometry(6.6, 0.22, 12, 48);
  domeRimGeo.rotateX(Math.PI / 2);
  const domePlanterGeo = new THREE.TorusGeometry(4.4, 0.45, 10, 36);
  domePlanterGeo.rotateX(Math.PI / 2);
  disposables.push(domeHemisphereGeo, domeRimGeo, domePlanterGeo);

  const domeGlass = new THREE.Mesh(domeHemisphereGeo, aquaGlassMat);
  domeGlass.position.y = 0.4;
  domeGlass.renderOrder = 3;
  domeGroup.add(domeGlass);

  const domeRim = new THREE.Mesh(domeRimGeo, chromeMat);
  domeRim.position.y = 0.4;
  domeGroup.add(domeRim);

  const domePlanter = new THREE.Mesh(domePlanterGeo, limeTerraceMat);
  domePlanter.position.y = 0.1;
  domeGroup.add(domePlanter);

  // --- 8. West Lagoon Halo, NW Kinetic Pinwheel Spire & SE Solarium Halo ---
  const lagoonHaloGeo = new THREE.TorusGeometry(5.8, 0.28, 12, 48);
  lagoonHaloGeo.rotateX(Math.PI / 2);
  disposables.push(lagoonHaloGeo);
  const lagoonHalo = new THREE.Mesh(lagoonHaloGeo, aquaGlassMat);
  lagoonHalo.position.set(-42.0, 5.4, -28.0);
  lagoonHalo.rotation.z = 0.14;
  scene.add(lagoonHalo);

  const spireGroup = new THREE.Group();
  spireGroup.position.set(-72.0, 0, 56.0);
  scene.add(spireGroup);

  const spirePylonGeo = new THREE.CylinderGeometry(0.45, 0.92, 15.5, 18);
  const spireFinGeo = new THREE.BoxGeometry(0.24, 4.2, 0.85);
  disposables.push(spirePylonGeo, spireFinGeo);

  const spirePylon = new THREE.Mesh(spirePylonGeo, solidWhiteCeramic);
  spirePylon.position.y = 7.75;
  spirePylon.castShadow = true;
  spireGroup.add(spirePylon);

  const spireRotorGroup = new THREE.Group();
  spireRotorGroup.position.set(0, 15.5, 0);
  spireGroup.add(spireRotorGroup);

  const rotorCore = new THREE.Mesh(monumentSphereGeo, chromeMat);
  rotorCore.scale.setScalar(0.68);
  spireRotorGroup.add(rotorCore);

  for (let b = 0; b < 4; b++) {
    const fin = new THREE.Mesh(spireFinGeo, aquaGlassMat);
    const angle = (b / 4) * Math.PI * 2;
    fin.position.set(Math.cos(angle) * 2.2, Math.sin(angle) * 2.2, 0);
    fin.rotation.z = angle + Math.PI / 4;
    spireRotorGroup.add(fin);
  }

  const solariumHaloGeo = new THREE.TorusGeometry(6.8, 0.34, 14, 48);
  solariumHaloGeo.rotateX(Math.PI / 2);
  disposables.push(solariumHaloGeo);
  const solariumHalo = new THREE.Mesh(solariumHaloGeo, aquaGlassMat);
  solariumHalo.position.set(78.0, 8.8, 92.0);
  solariumHalo.rotation.x = -0.15;
  scene.add(solariumHalo);

  // --- 8b. Distant Open-World Horizon Landmarks (North Eco-Atrium, South Bay, Far East/West) ---
  const farNorthRingGeo = new THREE.TorusGeometry(10.5, 0.42, 14, 56);
  const farNorthPillarGeo = new THREE.CylinderGeometry(0.5, 0.75, 11.0, 16);
  disposables.push(farNorthRingGeo, farNorthPillarGeo);
  const farNorthAtrium = new THREE.Group();
  farNorthAtrium.position.set(0, 5.2, -185.0);
  scene.add(farNorthAtrium);

  [-9.5, 9.5].forEach((px) => {
    const pMesh = new THREE.Mesh(farNorthPillarGeo, solidWhiteCeramic);
    pMesh.position.set(px, 5.5, 0);
    farNorthAtrium.add(pMesh);
  });
  const northSkyRing = new THREE.Mesh(farNorthRingGeo, aquaGlassMat);
  northSkyRing.position.set(0, 11.5, 0);
  farNorthAtrium.add(northSkyRing);
  const northAccentRing = new THREE.Mesh(lagoonHaloGeo, chromeMat);
  northAccentRing.scale.setScalar(1.35);
  northAccentRing.position.set(0, 11.5, 0);
  farNorthAtrium.add(northAccentRing);

  // Far-South Sapphire Bay Pier Beacon (-25, 165)
  const southArchGeo = new THREE.TorusGeometry(6.8, 0.32, 12, 42, Math.PI);
  disposables.push(southArchGeo);
  const southBayArch = new THREE.Mesh(southArchGeo, bridgeBlueSteelMat);
  southBayArch.position.set(-25.0, 1.4, 165.0);
  scene.add(southBayArch);

  const farEastArch = new THREE.Mesh(southArchGeo, limeTerraceMat);
  farEastArch.position.set(185.0, 6.0, -40.0);
  farEastArch.rotation.y = Math.PI / 3;
  scene.add(farEastArch);

  const farWestArch = new THREE.Mesh(southArchGeo, aquaGlassMat);
  farWestArch.position.set(-190.0, 5.5, 20.0);
  farWestArch.rotation.y = -Math.PI / 4;
  scene.add(farWestArch);

  // --- 9. Sleek Multi-Silhouette Downtown Glass Skyline Cluster (Refs 1, 4, ref_3) ---
  const towerCount = 68;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  towerGeo.translate(0, 0.5, 0);
  const cylTowerGeo = new THREE.CylinderGeometry(0.46, 0.52, 1, 18);
  cylTowerGeo.translate(0, 0.5, 0);
  const spireCrownGeo = new THREE.CylinderGeometry(0.03, 0.22, 1, 8);
  spireCrownGeo.translate(0, 0.5, 0);
  const towerMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skylineTex,
    roughness: 0.16,
    metalness: 0.16,
    clearcoat: 0.85,
    envMapIntensity: 0.28,
  });
  disposables.push(towerGeo, cylTowerGeo, spireCrownGeo, towerMat);
  const isCylTower = (idx: number) => idx % 5 === 1;
  let cylTowers = 0;
  for (let i = 0; i < towerCount; i++) {
    if (isCylTower(i)) cylTowers++;
  }
  const boxTowers = towerCount - cylTowers;
  const skylineInst = new THREE.InstancedMesh(towerGeo, towerMat, boxTowers);
  const skylineCylInst = new THREE.InstancedMesh(cylTowerGeo, towerMat, cylTowers);
  const spireInst = new THREE.InstancedMesh(spireCrownGeo, chromeMat, towerCount);
  const skyDummy = new THREE.Object3D();
  const spireDummy = new THREE.Object3D();
  const towerTint = new THREE.Color();

  let boxIdx = 0;
  let cylIdx = 0;
  for (let i = 0; i < towerCount; i++) {
    // Tightly overlapping metropolitan skyline cluster on North-East horizon behind emerald ridge (Ref 4)
    const tNorm = i / (towerCount - 1);
    const angle = -Math.PI * 0.42 + tNorm * Math.PI * 0.24;
    const dist = 248 + ((i * 19) % 34);
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const width = 7.2 + ((i * 11) % 8.5);
    const depth = 6.5 + ((i * 7) % 6.5);
    // Natural stepped downtown peak (tall central landmark spires tapering cleanly into flanks)
    const clusterPeak = 1.0 - Math.abs(tNorm * 2 - 0.92) * 0.72;
    const height = (20 + ((i * 31) % 64)) * Math.max(0.32, clusterPeak);

    skyDummy.position.set(tx, -4.5, tz);
    skyDummy.rotation.y = angle + Math.PI / 2;
    skyDummy.scale.set(width, height, depth);
    skyDummy.updateMatrix();

    towerTint.setHSL(0.54 + (i % 4) * 0.015, 0.42, 0.62 + (i % 5) * 0.05);

    if (isCylTower(i)) {
      skylineCylInst.setMatrixAt(cylIdx, skyDummy.matrix);
      skylineCylInst.setColorAt(cylIdx, towerTint);
      cylIdx++;
    } else {
      skylineInst.setMatrixAt(boxIdx, skyDummy.matrix);
      skylineInst.setColorAt(boxIdx, towerTint);
      boxIdx++;
    }

    const hasNeedleSpire = i % 9 === 0 && height > 48;
    spireDummy.position.set(tx, -4.5 + height, tz);
    spireDummy.rotation.y = 0;
    spireDummy.scale.set(
      hasNeedleSpire ? width * 0.18 : 0.01,
      hasNeedleSpire ? 16.0 : 0.01,
      hasNeedleSpire ? depth * 0.18 : 0.01,
    );
    spireDummy.updateMatrix();
    spireInst.setMatrixAt(i, spireDummy.matrix);
  }
  skylineInst.instanceMatrix.needsUpdate = true;
  skylineCylInst.instanceMatrix.needsUpdate = true;
  spireInst.instanceMatrix.needsUpdate = true;
  if (skylineInst.instanceColor) skylineInst.instanceColor.needsUpdate = true;
  if (skylineCylInst.instanceColor) skylineCylInst.instanceColor.needsUpdate = true;
  skylineInst.computeBoundingSphere();
  skylineCylInst.computeBoundingSphere();
  spireInst.computeBoundingSphere();
  scene.add(skylineInst, skylineCylInst, spireInst);

  // --- 10. Crystal-Clear Glossy Soap Bubbles (Refs 1, 2, 4, ref_0) ---
  const giantBubbleGeo = new THREE.SphereGeometry(1, 36, 28);
  const giantBubbleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: skyUniforms.uTime,
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      uniform float uTime;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewDir);
        float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
        // Ultra-sharp razor Fresnel rim so sky & skyline show cleanly through bubble center
        float rim = pow(1.0 - ndotv, 5.2);
        float innerEdge = pow(1.0 - ndotv, 2.8) * 0.09;

        // Subtle soap-film prismatic sheen along edge
        float phase = (1.0 - ndotv) * 9.0 + n.y * 2.2 + uTime * 0.45;
        vec3 irid = 0.58 + 0.42 * cos(phase + vec3(0.0, 2.094, 4.188));
        vec3 rimColor = mix(vec3(0.88, 0.99, 1.0), irid, 0.28);

        // Two crisp glossy Frutiger Aero window highlights (top-left bright spot + bottom-right crescent)
        vec3 rDir = reflect(-v, n);
        float specSpot = smoothstep(0.90, 0.975, max(dot(rDir, normalize(vec3(-0.46, 0.68, 0.56))), 0.0));
        float specArc = pow(max(dot(rDir, normalize(vec3(0.45, -0.62, 0.64))), 0.0), 28.0) * 0.62;
        float spec = clamp(specSpot * 0.98 + specArc, 0.0, 1.0);

        vec3 finalRgb = mix(rimColor, vec3(1.0), clamp(spec + rim * 0.72, 0.0, 1.0));
        float alpha = clamp(rim * 0.90 + innerEdge + spec * 0.96 + 0.012, 0.012, 0.98);
        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
  });
  disposables.push(giantBubbleGeo, giantBubbleMat);

  const skyBubbles: SkyBubbleSpec[] = [];
  const bubbleLayout: Array<[number, number, number, number]> = [
    [-12.0, 8.8, -22, 1.85],
    [22.5, 10.6, -24, 2.2],
    [-22, 15.0, -48, 3.6],
    [32, 14.5, -56, 3.4],
    [-44, 19.0, -44, 4.4],
    [54, 17.0, -14, 3.4],
    [-64, 22.0, 14, 4.0],
    [34, 25.0, 44, 4.2],
    [-36, 20.0, 64, 3.6],
    [-32, 26.0, -96, 5.6],
    [42, 25.0, -92, 5.2],
    [16, 13.5, 20, 2.2],
    [-18, 14.5, 24, 2.4],
    [95, 28.0, -120, 6.8],
    [-110, 32.0, -105, 7.0],
    [140, 26.0, 40, 6.4],
    [-145, 28.0, 35, 6.6],
    [-28, 26.0, 150, 6.4],
    [72, 30.0, 135, 7.0],
  ];
  bubbleLayout.forEach(([bx, by, bz, radius], idx) => {
    const mesh = new THREE.Mesh(giantBubbleGeo, giantBubbleMat);
    mesh.position.set(bx, by, bz);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 5;
    scene.add(mesh);
    skyBubbles.push({
      mesh,
      baseX: bx,
      baseY: by,
      baseZ: bz,
      bobSpeed: 0.45 + (idx % 5) * 0.12,
      bobAmp: 0.8 + (idx % 3) * 0.45,
      driftPhase: idx * 1.3,
    });
  });

  // --- 11. Walkable Platforms ---
  WORLD_PLATFORMS.forEach((p) => {
    const mat =
      p.style === 'aquaGlass'
        ? aquaGlassMat
        : p.style === 'limeTerrace'
          ? limeTerraceMat
          : solidWhiteCeramic;
    let geo: THREE.BufferGeometry;
    if (p.shape === 'cylinder') {
      geo = new THREE.CylinderGeometry(p.radius ?? 2, (p.radius ?? 2) * 1.04, p.height, 28);
    } else {
      geo = new THREE.BoxGeometry((p.halfW ?? 2) * 2, p.height, (p.halfD ?? 2) * 2);
    }
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.x, p.topY - p.height / 2, p.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    raycastSurfaces.push(mesh);

    if (p.shape === 'cylinder') {
      const rimGeo = new THREE.TorusGeometry(p.radius ?? 2, 0.055, 10, 32);
      rimGeo.rotateX(Math.PI / 2);
      disposables.push(rimGeo);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      rim.position.set(p.x, p.topY - 0.02, p.z);
      scene.add(rim);
    }
  });

  // --- 12. Decorative Glass Planter Columns with Plinths ---
  const colBodyGeo = new THREE.CylinderGeometry(0.62, 0.74, 3.6, 20);
  const colCapGeo = new THREE.SphereGeometry(0.78, 18, 14);
  const colPlinthGeo = new THREE.CylinderGeometry(1.05, 1.25, 1.8, 20);
  disposables.push(colBodyGeo, colCapGeo, colPlinthGeo);
  WORLD_OBSTACLES.filter((o) => o.id.startsWith('plaza-column')).forEach((o) => {
    const group = new THREE.Group();
    group.position.set(o.x, o.bottomY, o.z);
    const plinth = new THREE.Mesh(colPlinthGeo, ceramicMat);
    plinth.position.y = -0.75;
    group.add(plinth);

    const col = new THREE.Mesh(colBodyGeo, solidWhiteCeramic);
    col.position.y = 1.8;
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);

    const orbCap = new THREE.Mesh(colCapGeo, aquaGlassMat);
    orbCap.position.y = 3.95;
    group.add(orbCap);
    scene.add(group);
  });

  // --- 13. Glowing Hydro Jump Pads ---
  const padBaseGeo = new THREE.CylinderGeometry(1.45, 1.75, 0.48, 28);
  const padRingGeo = new THREE.TorusGeometry(1.15, 0.085, 12, 32);
  padRingGeo.rotateX(Math.PI / 2);
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.18,
  });
  disposables.push(padBaseGeo, padRingGeo, padGlowMat);

  const jumpPadRings: THREE.Mesh[] = [];
  WORLD_JUMP_PADS.forEach((pad) => {
    const base = new THREE.Mesh(padBaseGeo, solidWhiteCeramic);
    base.position.set(pad.x, pad.y - 0.22, pad.z);
    base.receiveShadow = true;
    scene.add(base);

    const ring = new THREE.Mesh(padRingGeo, padGlowMat);
    ring.position.set(pad.x, pad.y + 0.06, pad.z);
    scene.add(ring);
    jumpPadRings.push(ring);
  });

  // --- 14. Instanced Lush Emerald Eco-Trees, Horizon Ridge Treeline & Waving 3D Grass/Daisies ---
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.8, 12);
  trunkGeo.translate(0, 1.4, 0);
  const canopyMainGeo = new THREE.SphereGeometry(1.55, 16, 14);
  canopyMainGeo.translate(0, 3.3, 0);
  const canopyTopGeo = new THREE.SphereGeometry(1.05, 14, 12);
  canopyTopGeo.translate(0.55, 4.2, 0.25);

  const treeCanopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.25,
    envMapIntensity: 0.10,
  });
  disposables.push(trunkGeo, canopyMainGeo, canopyTopGeo, treeCanopyMat);

  const trunksInst = new THREE.InstancedMesh(trunkGeo, solidWhiteCeramic, WORLD_TREES.length);
  const canopiesInst = new THREE.InstancedMesh(canopyMainGeo, treeCanopyMat, WORLD_TREES.length);
  const topsInst = new THREE.InstancedMesh(canopyTopGeo, treeCanopyMat, WORLD_TREES.length);
  trunksInst.castShadow = true;
  canopiesInst.castShadow = true;
  topsInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  WORLD_TREES.forEach((tree, idx) => {
    dummy.position.set(tree.x, tree.y - 0.05, tree.z);
    dummy.rotation.y = idx * 1.1;
    dummy.scale.setScalar(tree.scale);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(idx, dummy.matrix);
    canopiesInst.setMatrixAt(idx, dummy.matrix);
    topsInst.setMatrixAt(idx, dummy.matrix);

    tintColor.setHSL(0.29 + ((idx % 5) * 0.015), 0.92, 0.11 + (idx % 3) * 0.025);
    canopiesInst.setColorAt(idx, tintColor);
    tintColor.offsetHSL(0.015, 0.03, 0.04);
    topsInst.setColorAt(idx, tintColor);
  });
  trunksInst.instanceMatrix.needsUpdate = true;
  canopiesInst.instanceMatrix.needsUpdate = true;
  topsInst.instanceMatrix.needsUpdate = true;
  if (canopiesInst.instanceColor) canopiesInst.instanceColor.needsUpdate = true;
  if (topsInst.instanceColor) topsInst.instanceColor.needsUpdate = true;
  trunksInst.computeBoundingSphere();
  canopiesInst.computeBoundingSphere();
  topsInst.computeBoundingSphere();
  scene.add(trunksInst, canopiesInst, topsInst);

  // 3D Waving Meadow Grass Tufts + Underwater Lagoon Grass + White Lotus/Daisy Blooms (Refs 3 & 4)
  const grassBladeGeo = new THREE.BufferGeometry();
  const gVerts = new Float32Array([
    -0.08, 0, 0,   0.08, 0, 0,   0.03, 0.44, 0.05,
    0, 0, -0.08,   0, 0, 0.08,   -0.04, 0.48, 0.03,
    -0.05, 0, 0.05, 0.05, 0, -0.05, 0.04, 0.38, -0.05,
  ]);
  grassBladeGeo.setAttribute('position', new THREE.BufferAttribute(gVerts, 3));
  grassBladeGeo.computeVertexNormals();
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.14,
  });
  grassBladeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = skyUniforms.uTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 gInstWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gInstWorld = instanceMatrix * gInstWorld;
        #endif
        float gBend = smoothstep(0.04, 0.48, position.y);
        transformed.x += sin(uTime * 2.1 + gInstWorld.x * 0.28 + gInstWorld.z * 0.22) * 0.09 * gBend;
        transformed.z += cos(uTime * 1.7 + gInstWorld.z * 0.31) * 0.07 * gBend;
        `,
      );
  };
  const daisyGeo = new THREE.CylinderGeometry(0.14, 0.05, 0.04, 6);
  daisyGeo.translate(0, 0.28, 0);
  const daisyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfffbeb,
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  disposables.push(grassBladeGeo, grassBladeMat, daisyGeo, daisyMat);

  const grassCoords: Array<[number, number, number, number, boolean]> = [];
  for (let i = 0; i < 1150; i++) {
    const isNearBorder = i < 360;
    const isUnderwater = i >= 950;
    let gx: number;
    let gz: number;
    let gy: number;
    if (isUnderwater) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 2.5 + ((i * 19) % 10);
      const inLeftCove = i % 2 === 0;
      gx = (inLeftCove ? -20 : -42) + Math.cos(ang) * rad;
      gz = (inLeftCove ? -18 : -28) + Math.sin(ang) * rad;
      gy = groundHeightAt(gx, gz);
    } else if (isNearBorder) {
      const ang = (i / 360) * Math.PI * 2 + (i % 5) * 0.09;
      const rad = 9.2 + ((i * 7) % 18);
      gx = Math.cos(ang) * rad;
      gz = Math.sin(ang) * rad;
      if (Math.abs(gx) < 3.6 && gz <= 0 && gz >= -19) continue;
      gy = groundHeightAt(gx, gz);
      if (gy < 0.02) continue;
    } else {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 24 + ((i * 23) % 135);
      gx = Math.cos(ang) * rad;
      gz = Math.sin(ang) * rad;
      if (Math.hypot(gx - 26, gz - 22) < 16) continue;
      gy = groundHeightAt(gx, gz);
      if (gy < 0.02) continue;
    }
    grassCoords.push([gx, gy, gz, 0.85 + (i % 5) * 0.22, isUnderwater]);
  }

  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassBladeMat, grassCoords.length);
  const daisyCoords = grassCoords.filter((_, idx) => idx % 6 === 0 && !grassCoords[idx][4]);
  const daisyInst = new THREE.InstancedMesh(daisyGeo, daisyMat, daisyCoords.length);

  grassCoords.forEach(([gx, gy, gz, sc, underwater], i) => {
    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set(0, i * 0.77, 0);
    dummy.scale.set(sc, sc * (underwater ? 1.55 : 1.0), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);

    if (underwater) {
      tintColor.setHSL(0.28 + (i % 3) * 0.02, 0.92, 0.22);
    } else {
      tintColor.setHSL(0.28 + (i % 4) * 0.015, 0.92, 0.11 + (i % 3) * 0.025);
    }
    grassInst.setColorAt(i, tintColor);
  });
  daisyCoords.forEach(([dx, dy, dz, sc], i) => {
    dummy.position.set(dx, dy - 0.04, dz);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.setScalar(sc * 0.85);
    dummy.updateMatrix();
    daisyInst.setMatrixAt(i, dummy.matrix);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  daisyInst.instanceMatrix.needsUpdate = true;
  daisyInst.computeBoundingSphere();
  scene.add(grassInst, daisyInst);

  // --- 15. Physics-Driven Striped Butterflyfish & Aerodynamic Flying Fish ---
  const fishBodyGeo = new THREE.SphereGeometry(0.32, 14, 10);
  fishBodyGeo.scale(0.48, 0.95, 1.42);
  const fishTailGeo = new THREE.ConeGeometry(0.26, 0.42, 4);
  fishTailGeo.rotateX(-Math.PI / 2);
  fishTailGeo.translate(0, 0, -0.52);
  const fishMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: butterflyFishTex,
    roughness: 0.22,
    metalness: 0.1,
  });
  disposables.push(fishBodyGeo, fishTailGeo, fishMat);

  const initialFish = createInitialFish();
  const initialButterfly = initialFish.filter((f) => f.kind === 'butterfly');
  const initialFlying = initialFish.filter((f) => f.kind === 'flying');

  const fishBodyInst = new THREE.InstancedMesh(fishBodyGeo, fishMat, initialButterfly.length);
  const fishTailInst = new THREE.InstancedMesh(fishTailGeo, fishMat, initialButterfly.length);
  const fishPalette = [0xffffff, 0xfffbeb, 0xfef08a, 0xfde68a, 0xe0f2fe];
  initialButterfly.forEach((_, i) => {
    tintColor.setHex(fishPalette[i % fishPalette.length]);
    fishBodyInst.setColorAt(i, tintColor);
    fishTailInst.setColorAt(i, tintColor);
  });
  if (fishBodyInst.instanceColor) fishBodyInst.instanceColor.needsUpdate = true;
  if (fishTailInst.instanceColor) fishTailInst.instanceColor.needsUpdate = true;
  fishBodyInst.frustumCulled = false;
  fishTailInst.frustumCulled = false;
  scene.add(fishBodyInst, fishTailInst);

  // Flying Fish sculpted sleek torpedo body, forked caudal tail, and translucent swept glide wings
  const flyingTex = createFlyingFishTexture(maxAnisotropy);
  const flyingProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.04, -0.34),
    new THREE.Vector2(0.11, -0.05),
    new THREE.Vector2(0.14, 0.18),
    new THREE.Vector2(0.11, 0.36),
    new THREE.Vector2(0.04, 0.48),
    new THREE.Vector2(0.0, 0.52),
  ];
  const flyingBodyGeo = new THREE.LatheGeometry(flyingProfile, 14);
  flyingBodyGeo.rotateY(Math.PI);
  flyingBodyGeo.rotateX(Math.PI / 2);
  flyingBodyGeo.scale(0.84, 0.96, 1.0);

  const flyingTailShape = new THREE.Shape();
  flyingTailShape.moveTo(0, 0);
  flyingTailShape.lineTo(-0.24, 0.18);
  flyingTailShape.lineTo(-0.11, 0.02);
  flyingTailShape.lineTo(-0.26, -0.22);
  flyingTailShape.lineTo(0, -0.05);
  flyingTailShape.closePath();
  const flyingTailGeo = new THREE.ExtrudeGeometry(flyingTailShape, {
    depth: 0.018,
    bevelEnabled: false,
  });
  flyingTailGeo.translate(0, 0, -0.009);
  flyingTailGeo.rotateY(Math.PI / 2);

  const flyingWingShape = new THREE.Shape();
  flyingWingShape.moveTo(0, 0.12);
  flyingWingShape.quadraticCurveTo(0.45, 0.16, 0.78, -0.18);
  flyingWingShape.quadraticCurveTo(0.44, -0.22, 0.04, -0.14);
  flyingWingShape.closePath();
  const flyingWingGeoR = new THREE.ExtrudeGeometry(flyingWingShape, {
    depth: 0.014,
    bevelEnabled: false,
  });
  flyingWingGeoR.rotateX(Math.PI / 2);

  const flyingWingGeoL = flyingWingGeoR.clone();
  flyingWingGeoL.scale(-1, 1, 1);

  const flyingBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: flyingTex,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const flyingWingMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  disposables.push(
    flyingTex,
    flyingBodyGeo,
    flyingTailGeo,
    flyingWingGeoR,
    flyingWingGeoL,
    flyingBodyMat,
    flyingWingMat,
  );

  const flyingBodyInst = new THREE.InstancedMesh(flyingBodyGeo, flyingBodyMat, initialFlying.length);
  const flyingTailInst = new THREE.InstancedMesh(flyingTailGeo, flyingWingMat, initialFlying.length);
  const flyingWingLInst = new THREE.InstancedMesh(flyingWingGeoL, flyingWingMat, initialFlying.length);
  const flyingWingRInst = new THREE.InstancedMesh(flyingWingGeoR, flyingWingMat, initialFlying.length);
  flyingBodyInst.frustumCulled = false;
  flyingTailInst.frustumCulled = false;
  flyingWingLInst.frustumCulled = false;
  flyingWingRInst.frustumCulled = false;
  scene.add(flyingBodyInst, flyingTailInst, flyingWingLInst, flyingWingRInst);

  // Floating white water lilies on the West Lagoon, River & South Bay
  const lilyPadGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.04, 14);
  const lilyFlowerGeo = new THREE.OctahedronGeometry(0.18, 0);
  lilyFlowerGeo.translate(0, 0.14, 0);
  const lilyPadMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.4 });
  const lilyFlowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  disposables.push(lilyPadGeo, lilyFlowerGeo, lilyPadMat, lilyFlowerMat);

  const lilyPositions: Array<[number, number]> = [
    [-35, -24], [-48, -22], [-37, -34], [-49, -33], [-32, -29],
    [-14, riverCenterZ(-14) + 3], [14, riverCenterZ(14) - 3], [22, riverCenterZ(22) + 2],
    [-18, 158], [-32, 160], [-20, 173], [-34, 171],
  ];
  const lilyPadInst = new THREE.InstancedMesh(lilyPadGeo, lilyPadMat, lilyPositions.length);
  const lilyFlowerInst = new THREE.InstancedMesh(lilyFlowerGeo, lilyFlowerMat, lilyPositions.length);
  lilyPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, -0.33, lz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.setScalar(0.85 + (i % 3) * 0.22);
    dummy.updateMatrix();
    lilyPadInst.setMatrixAt(i, dummy.matrix);
    lilyFlowerInst.setMatrixAt(i, dummy.matrix);
  });
  lilyPadInst.instanceMatrix.needsUpdate = true;
  lilyFlowerInst.instanceMatrix.needsUpdate = true;
  scene.add(lilyPadInst, lilyFlowerInst);

  // --- 15b. Sculpted Animated Frutiger Aero Dolphins (Leaping & Patrolling Coves, River, Lagoon & Bay) ---
  const dolphinBodyProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -1.05),
    new THREE.Vector2(0.07, -0.78),
    new THREE.Vector2(0.16, -0.42),
    new THREE.Vector2(0.28, -0.05),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.28, 0.68),
    new THREE.Vector2(0.19, 0.96),
    new THREE.Vector2(0.07, 1.15),
    new THREE.Vector2(0.03, 1.34),
    new THREE.Vector2(0.0, 1.38),
  ];
  const dolphinBodyGeo = new THREE.LatheGeometry(dolphinBodyProfile, 16);
  dolphinBodyGeo.rotateY(Math.PI);
  dolphinBodyGeo.rotateX(Math.PI / 2);
  dolphinBodyGeo.scale(0.86, 1.0, 1.0);

  const dolphinDorsalShape = new THREE.Shape();
  dolphinDorsalShape.moveTo(0, 0);
  dolphinDorsalShape.quadraticCurveTo(0.2, 0.32, -0.24, 0.44);
  dolphinDorsalShape.quadraticCurveTo(-0.18, 0.16, -0.34, 0);
  dolphinDorsalShape.closePath();
  const dolphinDorsalGeo = new THREE.ExtrudeGeometry(dolphinDorsalShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  dolphinDorsalGeo.translate(0, 0, -0.02);
  dolphinDorsalGeo.rotateY(Math.PI / 2);

  const dolphinPecShape = new THREE.Shape();
  dolphinPecShape.moveTo(0, 0);
  dolphinPecShape.quadraticCurveTo(0.32, -0.08, 0.48, -0.32);
  dolphinPecShape.quadraticCurveTo(0.2, -0.26, 0.04, -0.14);
  dolphinPecShape.closePath();
  const dolphinPecGeo = new THREE.ExtrudeGeometry(dolphinPecShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  dolphinPecGeo.rotateX(Math.PI / 2);

  const dolphinFlukeShape = new THREE.Shape();
  dolphinFlukeShape.moveTo(0, 0);
  dolphinFlukeShape.quadraticCurveTo(0.34, -0.08, 0.46, -0.34);
  dolphinFlukeShape.quadraticCurveTo(0.18, -0.2, 0, -0.16);
  dolphinFlukeShape.quadraticCurveTo(-0.18, -0.2, -0.46, -0.34);
  dolphinFlukeShape.quadraticCurveTo(-0.34, -0.08, 0, 0);
  const dolphinFlukeGeo = new THREE.ExtrudeGeometry(dolphinFlukeShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  dolphinFlukeGeo.rotateX(Math.PI / 2);

  const dolphinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: dolphinTex,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const dolphinFinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.18,
    metalness: 0.08,
    clearcoat: 1.0,
  });
  disposables.push(
    dolphinBodyGeo,
    dolphinDorsalGeo,
    dolphinPecGeo,
    dolphinFlukeGeo,
    dolphinMat,
    dolphinFinMat,
  );

  const dolphinGroup = new THREE.Group();
  scene.add(dolphinGroup);

  const dolphinVisuals = new Map<string, { root: THREE.Group; tailPivot: THREE.Group }>();
  const initialDolphins = createInitialDolphins();

  initialDolphins.forEach((d) => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(dolphinBodyGeo, dolphinMat);
    root.add(body);

    const dorsal = new THREE.Mesh(dolphinDorsalGeo, dolphinFinMat);
    dorsal.position.set(0, 0.28, 0.04);
    root.add(dorsal);

    const pecR = new THREE.Mesh(dolphinPecGeo, dolphinFinMat);
    pecR.position.set(0.2, -0.08, 0.42);
    pecR.rotation.z = -0.35;
    root.add(pecR);

    const pecL = new THREE.Mesh(dolphinPecGeo, dolphinFinMat);
    pecL.scale.x = -1;
    pecL.position.set(-0.2, -0.08, 0.42);
    pecL.rotation.z = 0.35;
    root.add(pecL);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -1.0);
    const flukes = new THREE.Mesh(dolphinFlukeGeo, dolphinFinMat);
    tailPivot.add(flukes);
    root.add(tailPivot);

    root.scale.setScalar(d.scale);
    root.position.set(d.x, d.y, d.z);
    root.traverse((obj) => {
      obj.userData.dolphinId = d.id;
    });
    dolphinGroup.add(root);
    dolphinVisuals.set(d.id, { root, tailPivot });
  });

  // --- 15c. Sculpted Animated Frutiger Aero Whales (Majestic Deep-Water Cruisers with Blowhole Spouts) ---
  const whaleBodyProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -4.4),
    new THREE.Vector2(0.24, -3.5),
    new THREE.Vector2(0.48, -2.4),
    new THREE.Vector2(0.84, -1.0),
    new THREE.Vector2(1.12, 0.5),
    new THREE.Vector2(1.18, 1.9),
    new THREE.Vector2(1.04, 3.2),
    new THREE.Vector2(0.76, 4.1),
    new THREE.Vector2(0.36, 4.7),
    new THREE.Vector2(0.0, 4.95),
  ];
  const whaleBodyGeo = new THREE.LatheGeometry(whaleBodyProfile, 16);
  whaleBodyGeo.rotateY(Math.PI);
  whaleBodyGeo.rotateX(Math.PI / 2);
  whaleBodyGeo.scale(1.06, 0.92, 1.0);

  const whalePecShape = new THREE.Shape();
  whalePecShape.moveTo(0, 0);
  whalePecShape.quadraticCurveTo(1.25, -0.32, 2.25, -1.25);
  whalePecShape.quadraticCurveTo(1.2, -1.05, 0.15, -0.58);
  whalePecShape.closePath();
  const whalePecGeo = new THREE.ExtrudeGeometry(whalePecShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  whalePecGeo.rotateX(Math.PI / 2);

  const whaleFlukeShape = new THREE.Shape();
  whaleFlukeShape.moveTo(0, 0);
  whaleFlukeShape.quadraticCurveTo(1.15, -0.18, 1.72, -0.95);
  whaleFlukeShape.quadraticCurveTo(0.7, -0.52, 0, -0.42);
  whaleFlukeShape.quadraticCurveTo(-0.7, -0.52, -1.72, -0.95);
  whaleFlukeShape.quadraticCurveTo(-1.15, -0.18, 0, 0);
  const whaleFlukeGeo = new THREE.ExtrudeGeometry(whaleFlukeShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  whaleFlukeGeo.rotateX(Math.PI / 2);

  const whaleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: whaleTex,
    roughness: 0.2,
    metalness: 0.06,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  });
  const whaleFinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f4c81,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.9,
  });
  disposables.push(whaleBodyGeo, whalePecGeo, whaleFlukeGeo, whaleMat, whaleFinMat);

  interface WhaleActor {
    root: THREE.Group;
    tailPivot: THREE.Group;
    mode: 'circle' | 'river';
    centerX: number;
    centerZ: number;
    radiusX: number;
    radiusZ: number;
    spanX: number;
    speed: number;
    phase: number;
    scale: number;
    spoutTimer: number;
  }

  const createWhaleActor = (
    spec: Omit<WhaleActor, 'root' | 'tailPivot' | 'spoutTimer'>,
  ): WhaleActor => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(whaleBodyGeo, whaleMat);
    root.add(body);

    const dorsal = new THREE.Mesh(dolphinDorsalGeo, whaleFinMat);
    dorsal.scale.set(1.8, 1.6, 1.8);
    dorsal.position.set(0, 0.88, -1.1);
    root.add(dorsal);

    const pecR = new THREE.Mesh(whalePecGeo, whaleFinMat);
    pecR.position.set(0.92, -0.25, 1.35);
    pecR.rotation.z = -0.24;
    root.add(pecR);

    const pecL = new THREE.Mesh(whalePecGeo, whaleFinMat);
    pecL.scale.x = -1;
    pecL.position.set(-0.92, -0.25, 1.35);
    pecL.rotation.z = 0.24;
    root.add(pecL);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -4.25);
    const flukes = new THREE.Mesh(whaleFlukeGeo, whaleFinMat);
    tailPivot.add(flukes);
    root.add(tailPivot);

    root.scale.setScalar(spec.scale);
    scene.add(root);
    return { ...spec, root, tailPivot, spoutTimer: 0 };
  };

  const whaleActors: WhaleActor[] = [
    createWhaleActor({ mode: 'river', centerX: 12, centerZ: 0, radiusX: 11, radiusZ: 1.4, spanX: 11, speed: 0.18, phase: 0.2, scale: 0.96 }),
    createWhaleActor({ mode: 'circle', centerX: -43, centerZ: -28, radiusX: 7.5, radiusZ: 6.2, spanX: 0, speed: 0.15, phase: 2.1, scale: 0.88 }),
    createWhaleActor({ mode: 'river', centerX: -66, centerZ: 0, radiusX: 16, radiusZ: 1.8, spanX: 16, speed: 0.14, phase: 4.0, scale: 1.04 }),
    createWhaleActor({ mode: 'circle', centerX: -25, centerZ: 166, radiusX: 16, radiusZ: 12, spanX: 0, speed: 0.13, phase: 1.2, scale: 1.15 }),
  ];

  // --- 16. Swept-Wing White Sky Seabirds Soaring Across Open Sky (Refs 1 & 2) ---
  const birdGeo = new THREE.BufferGeometry();
  const birdVertices = new Float32Array([
    0, 0, 0.45,     -0.65, 0.24, 0.05,   0, 0, -0.25,
    -0.65, 0.24, 0.05, -1.35, 0.08, -0.28, 0, 0, -0.25,
    0, 0, 0.45,      0, 0, -0.25,         0.65, 0.24, 0.05,
    0.65, 0.24, 0.05, 0, 0, -0.25,        1.35, 0.08, -0.28,
  ]);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(birdVertices, 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  disposables.push(birdGeo, birdMat);

  const birdSpecs: BirdSpec[] = [];
  for (let i = 0; i < 24; i++) {
    const isHeroFlock = i < 6;
    birdSpecs.push({
      centerX: isHeroFlock ? -14 + i * 5.2 : ((i % 4) - 1.5) * 48,
      centerZ: isHeroFlock ? -32 - i * 4.0 : -110 + Math.floor(i / 4) * 45,
      y: isHeroFlock ? 11.5 + (i % 3) * 2.2 : 18 + (i % 5) * 3.5,
      radiusX: isHeroFlock ? 14 + i * 2.5 : 28 + (i % 3) * 12,
      radiusZ: isHeroFlock ? 10 + i * 1.5 : 22 + (i % 4) * 9,
      speed: 0.22 + (i % 4) * 0.05,
      phase: i * 0.95,
      scale: isHeroFlock ? 1.45 + (i % 2) * 0.35 : 1.05 + (i % 3) * 0.28,
    });
  }
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, birdSpecs.length);
  birdInst.frustumCulled = false;
  scene.add(birdInst);

  // --- 17. Ground Contact Shadow Disc under Player ---
  const playerShadowGeo = new THREE.CircleGeometry(0.68, 24);
  playerShadowGeo.rotateX(-Math.PI / 2);
  const playerShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  disposables.push(playerShadowGeo, playerShadowMat);
  const playerShadow = new THREE.Mesh(playerShadowGeo, playerShadowMat);
  playerShadow.position.set(0, 0.062, 5);
  scene.add(playerShadow);

  // --- 18. Zero-GC Pooled Bubble Particle Ring Buffer (Footsteps + Lagoon/Dome Fizz) ---
  const MAX_BUBBLES = 112;
  const bubbleGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xbaf2ff,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
  });
  disposables.push(bubbleGeo, bubbleMat);
  const bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, MAX_BUBBLES);
  bubbleInst.frustumCulled = false;
  scene.add(bubbleInst);

  const bubbles: BubbleParticle[] = Array.from({ length: MAX_BUBBLES }, () => ({
    active: false,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    scale: 0,
  }));
  let bubbleCursor = 0;

  const pDummy = new THREE.Object3D();
  for (let i = 0; i < MAX_BUBBLES; i++) {
    pDummy.position.set(0, -100, 0);
    pDummy.scale.setScalar(0.001);
    pDummy.updateMatrix();
    bubbleInst.setMatrixAt(i, pDummy.matrix);
  }
  bubbleInst.instanceMatrix.needsUpdate = true;

  const spawnBubbles = (x: number, y: number, z: number, count: number, speed = 2.6) => {
    for (let i = 0; i < count; i++) {
      const b = bubbles[bubbleCursor];
      bubbleCursor = (bubbleCursor + 1) % MAX_BUBBLES;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      b.active = true;
      b.x = x + (Math.random() - 0.5) * 0.4;
      b.y = y + Math.random() * 0.35;
      b.z = z + (Math.random() - 0.5) * 0.4;
      b.vx = Math.cos(angle) * spd;
      b.vy = 1.2 + Math.random() * speed * 1.1;
      b.vz = Math.sin(angle) * spd;
      b.age = 0;
      b.life = 0.45 + Math.random() * 0.45;
      b.scale = 0.6 + Math.random() * 0.9;
    }
  };

  let ambientFizzTimer = 0;

  const updateWorld = (
    elapsed: number,
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    builtPieces: PlacedBuildPiece[] = [],
  ) => {
    skyUniforms.uTime.value = elapsed;
    waterTex.offset.x = (elapsed * 0.028) % 1;
    waterTex.offset.y = (elapsed * 0.018) % 1;

    monumentSphere.position.y = 8.2 + Math.sin(elapsed * 1.4) * 0.28;
    monumentRingA.rotation.x = elapsed * 0.65;
    monumentRingA.rotation.y = elapsed * 0.45;
    monumentRingB.rotation.z = -elapsed * 0.52;
    monumentRingB.rotation.x = Math.PI / 3 + Math.sin(elapsed * 0.4) * 0.25;

    globeInner.rotation.y = elapsed * 0.22;
    globeRing.rotation.z = elapsed * 0.35;

    spireRotorGroup.rotation.z = elapsed * 0.9;

    for (let i = 0; i < skyBubbles.length; i++) {
      const sb = skyBubbles[i];
      sb.mesh.position.y = sb.baseY + Math.sin(elapsed * sb.bobSpeed + sb.driftPhase) * sb.bobAmp;
      sb.mesh.position.x = sb.baseX + Math.cos(elapsed * 0.25 + sb.driftPhase) * 0.9;
    }

    // Update animated deep-water whales with gentle surfacing & blowhole bubble spouts
    for (let i = 0; i < whaleActors.length; i++) {
      const w = whaleActors[i];
      const ang = elapsed * w.speed + w.phase;
      let wx: number;
      let wz: number;
      let vx: number;
      let vz: number;
      if (w.mode === 'river') {
        wx = w.centerX + Math.sin(ang) * w.spanX;
        wz = riverCenterZ(wx) + Math.cos(ang) * w.radiusZ;
        const eps = 0.02;
        const wxNext = w.centerX + Math.sin(ang + eps) * w.spanX;
        const wzNext = riverCenterZ(wxNext) + Math.cos(ang + eps) * w.radiusZ;
        vx = ((wxNext - wx) / eps) * w.speed;
        vz = ((wzNext - wz) / eps) * w.speed;
      } else {
        wx = w.centerX + Math.cos(ang) * w.radiusX;
        wz = w.centerZ + Math.sin(ang) * w.radiusZ;
        vx = -Math.sin(ang) * w.radiusX * w.speed;
        vz = Math.cos(ang) * w.radiusZ * w.speed;
      }

      const surfaceWave = Math.sin(elapsed * 0.55 + w.phase);
      const wy = WATER_SURFACE_Y - 0.62 + Math.max(-0.25, surfaceWave) * 0.78;
      const pitch = -Math.cos(elapsed * 0.55 + w.phase) * 0.15;
      const yaw = Math.atan2(vx, vz);

      w.root.position.set(wx, wy, wz);
      w.root.rotation.order = 'YXZ';
      w.root.rotation.set(pitch, yaw, Math.sin(ang) * 0.06);
      w.tailPivot.rotation.x = Math.sin(elapsed * 2.1 + w.phase) * 0.3;

      if (wy > WATER_SURFACE_Y - 0.32) {
        w.spoutTimer += dt;
        if (w.spoutTimer >= 0.36) {
          w.spoutTimer = 0;
          const blowX = wx + Math.sin(yaw) * 2.5 * w.scale;
          const blowZ = wz + Math.cos(yaw) * 2.5 * w.scale;
          spawnBubbles(blowX, WATER_SURFACE_Y + 0.36, blowZ, 5, 3.0);
        }
      }
    }

    for (let i = 0; i < birdSpecs.length; i++) {
      const bd = birdSpecs[i];
      const ang = elapsed * bd.speed + bd.phase;
      const bx = bd.centerX + Math.cos(ang) * bd.radiusX;
      const bz = bd.centerZ + Math.sin(ang) * bd.radiusZ;
      const dx = -Math.sin(ang) * bd.radiusX;
      const dz = Math.cos(ang) * bd.radiusZ;
      const heading = Math.atan2(dx, dz);
      const wingFlap = 0.75 + Math.sin(elapsed * 5.2 + bd.phase) * 0.28;
      pDummy.position.set(bx, bd.y + Math.sin(elapsed * 1.4 + bd.phase) * 0.6, bz);
      pDummy.rotation.set(0, heading, Math.sin(ang) * 0.18);
      pDummy.scale.set(bd.scale, bd.scale * wingFlap, bd.scale);
      pDummy.updateMatrix();
      birdInst.setMatrixAt(i, pDummy.matrix);
    }
    birdInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < jumpPadRings.length; i++) {
      const r = jumpPadRings[i];
      r.position.y = WORLD_JUMP_PADS[i].y + 0.08 + Math.sin(elapsed * 3.4 + i) * 0.04;
    }

    // Contact shadow tracking beneath player across terrain, bridge, decks & built floors/stairs/roofs
    const shadowFloor = computeFloorHeight(playerX, playerZ, playerY, WORLD_PLATFORMS, builtPieces);
    playerShadow.position.set(playerX, Math.min(playerY, shadowFloor) + 0.062, playerZ);
    const heightAboveFloor = Math.max(0, playerY - shadowFloor);
    const shadowScale = Math.max(0.45, 1 - heightAboveFloor * 0.12);
    playerShadow.scale.setScalar(shadowScale);
    playerShadowMat.opacity = Math.max(0.18, 0.55 - heightAboveFloor * 0.09);

    ambientFizzTimer += dt;
    if (ambientFizzTimer >= 0.35) {
      ambientFizzTimer = 0;
      if (Math.hypot(playerX - 52, playerZ - 24) < 35) {
        spawnBubbles(52 + (Math.random() - 0.5) * 4, 2.6, 24 + (Math.random() - 0.5) * 4, 2, 1.5);
      } else if (Math.hypot(playerX - -42, playerZ - -28) < 40) {
        spawnBubbles(-42 + (Math.random() - 0.5) * 8, -0.3, -28 + (Math.random() - 0.5) * 8, 2, 1.4);
      }
    }

    let anyChanged = false;
    for (let i = 0; i < MAX_BUBBLES; i++) {
      const b = bubbles[i];
      if (!b.active) continue;
      anyChanged = true;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        pDummy.position.set(0, -100, 0);
        pDummy.scale.setScalar(0.001);
        pDummy.updateMatrix();
        bubbleInst.setMatrixAt(i, pDummy.matrix);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.vy += 0.9 * dt;
      const t = b.age / b.life;
      const s = b.scale * Math.sin(t * Math.PI);
      pDummy.position.set(b.x, b.y, b.z);
      pDummy.scale.setScalar(Math.max(0.01, s));
      pDummy.updateMatrix();
      bubbleInst.setMatrixAt(i, pDummy.matrix);
    }
    if (anyChanged) {
      bubbleInst.instanceMatrix.needsUpdate = true;
    }
  };

  const syncDolphins = (dolphins: DolphinSimState[]) => {
    for (let i = 0; i < dolphins.length; i++) {
      const d = dolphins[i];
      const vis = dolphinVisuals.get(d.id);
      if (!vis) continue;
      vis.root.position.set(d.x, d.y, d.z);
      vis.root.rotation.order = 'YXZ';
      vis.root.rotation.set(d.pitch, d.yaw, d.roll);
      vis.tailPivot.rotation.x = Math.sin(d.tailPhase) * (d.ridden ? 0.44 : 0.38);

      if (d.breachFlag || d.splashFlag) {
        spawnBubbles(d.x, WATER_SURFACE_Y + 0.04, d.z, d.ridden ? 7 : 6, 2.0);
      }
      if (d.ridden && !d.airborne && d.speed > 4.0 && Math.random() < 0.32) {
        const wakeX = d.x - Math.sin(d.yaw) * 1.25;
        const wakeZ = d.z - Math.cos(d.yaw) * 1.25;
        spawnBubbles(wakeX, WATER_SURFACE_Y + 0.02, wakeZ, 2, 1.15);
      }
    }
  };

  const _fishPivot = new THREE.Object3D();
  const _fishChild = new THREE.Object3D();
  _fishPivot.add(_fishChild);

  const syncFish = (fish: FishSimState[], elapsed: number) => {
    let bIdx = 0;
    let fIdx = 0;
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      if (f.kind === 'butterfly') {
        if (bIdx >= fishBodyInst.count) continue;
        pDummy.position.set(f.x, f.y, f.z);
        pDummy.rotation.order = 'YXZ';
        pDummy.rotation.set(f.pitch, f.yaw, f.roll);
        pDummy.scale.setScalar(f.scale);
        pDummy.updateMatrix();
        fishBodyInst.setMatrixAt(bIdx, pDummy.matrix);
        pDummy.rotation.y = f.yaw + Math.sin(f.tailPhase) * 0.22;
        pDummy.updateMatrix();
        fishTailInst.setMatrixAt(bIdx, pDummy.matrix);
        bIdx++;
        continue;
      }

      if (fIdx >= flyingBodyInst.count) continue;
      _fishPivot.position.set(f.x, f.y, f.z);
      _fishPivot.rotation.order = 'YXZ';
      _fishPivot.rotation.set(f.pitch, f.yaw, f.roll);
      _fishPivot.scale.setScalar(f.scale);
      _fishPivot.updateMatrixWorld(true);
      flyingBodyInst.setMatrixAt(fIdx, _fishPivot.matrixWorld);

      // Tail flicks dynamically behind body
      _fishChild.position.set(0, 0, -0.49);
      _fishChild.rotation.set(0, Math.sin(f.tailPhase) * (f.airborne ? 0.18 : 0.28), 0);
      _fishChild.scale.setScalar(1);
      _fishChild.updateMatrixWorld(true);
      flyingTailInst.setMatrixAt(fIdx, _fishChild.matrixWorld);

      // Left & right swept pectoral wings fold neatly underwater and snap open to soar in air
      const flutter = f.airborne ? Math.sin(elapsed * 18 + f.phase) * 0.08 : 0;
      const spreadScale = 0.22 + f.wingSpread * 0.88;
      const foldYaw = (1 - f.wingSpread) * 0.92;
      const foldDihedral = (1 - f.wingSpread) * -0.58 + f.wingSpread * 0.14 + flutter;

      _fishChild.position.set(0.08, 0.02, 0.14);
      _fishChild.rotation.set(0, -foldYaw, foldDihedral);
      _fishChild.scale.set(spreadScale, 1, 0.55 + f.wingSpread * 0.45);
      _fishChild.updateMatrixWorld(true);
      flyingWingRInst.setMatrixAt(fIdx, _fishChild.matrixWorld);

      _fishChild.position.set(-0.08, 0.02, 0.14);
      _fishChild.rotation.set(0, foldYaw, -foldDihedral);
      _fishChild.scale.set(spreadScale, 1, 0.55 + f.wingSpread * 0.45);
      _fishChild.updateMatrixWorld(true);
      flyingWingLInst.setMatrixAt(fIdx, _fishChild.matrixWorld);

      if (f.breachFlag || f.splashFlag) {
        spawnBubbles(f.x, WATER_SURFACE_Y + 0.03, f.z, 5, 1.8);
      }
      fIdx++;
    }
    fishBodyInst.instanceMatrix.needsUpdate = true;
    fishTailInst.instanceMatrix.needsUpdate = true;
    flyingBodyInst.instanceMatrix.needsUpdate = true;
    flyingTailInst.instanceMatrix.needsUpdate = true;
    flyingWingLInst.instanceMatrix.needsUpdate = true;
    flyingWingRInst.instanceMatrix.needsUpdate = true;
  };

  // --- 19. 3D Fishing Bobber, Catenary Fishing Line & Spinning Caught Fish Trophy ---
  const bobberGroup = new THREE.Group();
  bobberGroup.visible = false;
  scene.add(bobberGroup);

  const bobberTopGeo = new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const bobberBotGeo = new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const bobberPinGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.24, 8);
  const bobberRippleGeo = new THREE.RingGeometry(0.18, 0.28, 24);
  bobberRippleGeo.rotateX(-Math.PI / 2);

  const bobberRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.25,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const bobberPearlMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const bobberRippleMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(
    bobberTopGeo,
    bobberBotGeo,
    bobberPinGeo,
    bobberRippleGeo,
    bobberRedMat,
    bobberPearlMat,
    bobberRippleMat,
  );

  const bobberTopMesh = new THREE.Mesh(bobberTopGeo, bobberRedMat);
  const bobberBotMesh = new THREE.Mesh(bobberBotGeo, bobberPearlMat);
  const bobberPinMesh = new THREE.Mesh(bobberPinGeo, chromeMat);
  bobberPinMesh.position.y = 0.09;
  const bobberRippleMesh = new THREE.Mesh(bobberRippleGeo, bobberRippleMat);
  bobberRippleMesh.position.y = 0.02;
  bobberGroup.add(bobberTopMesh, bobberBotMesh, bobberPinMesh, bobberRippleMesh);

  const LINE_SEGMENTS = 16;
  const linePositions = new Float32Array((LINE_SEGMENTS + 1) * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.88,
  });
  disposables.push(lineGeo, lineMat);
  const fishingLine = new THREE.Line(lineGeo, lineMat);
  fishingLine.visible = false;
  fishingLine.frustumCulled = false;
  scene.add(fishingLine);

  const caughtTrophyGroup = new THREE.Group();
  caughtTrophyGroup.visible = false;
  scene.add(caughtTrophyGroup);

  const trophyButterflyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: butterflyFishTex,
    roughness: 0.16,
    clearcoat: 1.0,
  });
  const trophyFlyingMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: flyingTex,
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  disposables.push(trophyButterflyMat, trophyFlyingMat);

  const trophyButterflyRoot = new THREE.Group();
  const tbBody = new THREE.Mesh(fishBodyGeo, trophyButterflyMat);
  const tbTail = new THREE.Mesh(fishTailGeo, trophyButterflyMat);
  trophyButterflyRoot.add(tbBody, tbTail);
  trophyButterflyRoot.scale.setScalar(1.25);

  const trophyFlyingRoot = new THREE.Group();
  const tfBody = new THREE.Mesh(flyingBodyGeo, trophyFlyingMat);
  const tfTail = new THREE.Mesh(flyingTailGeo, flyingWingMat);
  tfTail.position.set(0, 0, -0.49);
  const tfWingR = new THREE.Mesh(flyingWingGeoR, flyingWingMat);
  tfWingR.position.set(0.08, 0.02, 0.14);
  tfWingR.rotation.z = 0.15;
  const tfWingL = new THREE.Mesh(flyingWingGeoL, flyingWingMat);
  tfWingL.position.set(-0.08, 0.02, 0.14);
  tfWingL.rotation.z = -0.15;
  trophyFlyingRoot.add(tfBody, tfTail, tfWingR, tfWingL);
  trophyFlyingRoot.scale.setScalar(1.3);

  caughtTrophyGroup.add(trophyButterflyRoot, trophyFlyingRoot);

  const syncFishingVisuals = (
    fishing: FishingState,
    rodTipWorld: THREE.Vector3,
    playerX: number,
    playerY: number,
    playerZ: number,
    elapsed: number,
  ) => {
    const showLine =
      fishing.equipped &&
      (fishing.phase === 'casting' ||
        fishing.phase === 'waiting' ||
        fishing.phase === 'biting' ||
        fishing.phase === 'reeling');

    bobberGroup.visible = showLine;
    fishingLine.visible = showLine;

    if (showLine) {
      bobberGroup.position.set(fishing.bobberX, fishing.bobberY, fishing.bobberZ);
      bobberGroup.rotation.z =
        fishing.phase === 'biting' || fishing.phase === 'reeling'
          ? Math.sin(elapsed * 22) * 0.28
          : Math.sin(elapsed * 3.1) * 0.08;

      if (fishing.bobberInWater) {
        const ripPhase = (elapsed * (fishing.phase === 'biting' || fishing.phase === 'reeling' ? 2.4 : 1.1)) % 1;
        bobberRippleMesh.visible = true;
        bobberRippleMesh.scale.setScalar(0.8 + ripPhase * (fishing.phase === 'biting' ? 2.5 : 1.6));
        bobberRippleMesh.position.y = WATER_SURFACE_Y - fishing.bobberY + 0.025;
        bobberRippleMat.opacity = (1 - ripPhase) * 0.72;
      } else {
        bobberRippleMesh.visible = false;
      }

      const sag =
        fishing.phase === 'reeling' || fishing.phase === 'biting'
          ? 0.06
          : fishing.phase === 'casting'
            ? 0.18
            : 0.42;
      const posAttr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= LINE_SEGMENTS; i++) {
        const t = i / LINE_SEGMENTS;
        const lx = THREE.MathUtils.lerp(rodTipWorld.x, fishing.bobberX, t);
        const lz = THREE.MathUtils.lerp(rodTipWorld.z, fishing.bobberZ, t);
        const linearY = THREE.MathUtils.lerp(rodTipWorld.y, fishing.bobberY + 0.08, t);
        const dip = Math.sin(t * Math.PI) * sag;
        posAttr.setXYZ(i, lx, linearY - dip, lz);
      }
      posAttr.needsUpdate = true;
    }

    const showTrophy = fishing.equipped && fishing.phase === 'caught' && fishing.lastCatch !== null;
    caughtTrophyGroup.visible = showTrophy;
    if (showTrophy && fishing.lastCatch) {
      const pop = Math.min(1, fishing.phaseTimer / 0.3);
      const easeOut = 1 - Math.pow(1 - pop, 3);
      caughtTrophyGroup.position.set(
        playerX,
        playerY + 1.55 + easeOut * 0.65 + Math.sin(elapsed * 4.5) * 0.06,
        playerZ,
      );
      caughtTrophyGroup.rotation.y = elapsed * 2.6;
      caughtTrophyGroup.rotation.z = Math.sin(elapsed * 5.0) * 0.12;
      const isFly = fishing.lastCatch.modelKind === 'flying';
      trophyFlyingRoot.visible = isFly;
      trophyButterflyRoot.visible = !isFly;
      trophyFlyingMat.color.setHex(fishing.lastCatch.tintHex);
      trophyButterflyMat.color.setHex(fishing.lastCatch.tintHex);
    }
  };

  return {
    skyUniforms,
    waterTex,
    monumentSphere,
    monumentRingA,
    monumentRingB,
    globeInner,
    globeRing,
    spireRotorGroup,
    jumpPadRings,
    playerShadow,
    dolphinGroup,
    buildingMats,
    raycastSurfaces,
    spawnBubbles,
    syncDolphins,
    syncFish,
    syncFishingVisuals,
    updateWorld,
    disposables,
  };
}
