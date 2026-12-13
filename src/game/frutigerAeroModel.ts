import * as THREE from 'three';
import { dampValue, type PlayerState } from './controller';
import { CHARACTER_THEMES, type CharacterTheme } from './worldData';

export interface CharacterSkeleton {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  leftShoulder: THREE.Bone;
  leftElbow: THREE.Bone;
  leftWrist: THREE.Bone;
  rightShoulder: THREE.Bone;
  rightElbow: THREE.Bone;
  rightWrist: THREE.Bone;
  leftHip: THREE.Bone;
  leftKnee: THREE.Bone;
  leftAnkle: THREE.Bone;
  rightHip: THREE.Bone;
  rightKnee: THREE.Bone;
  rightAnkle: THREE.Bone;
}

export interface AeroCharacterRig {
  root: THREE.Group;
  bodyScaleGroup: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: CharacterSkeleton;
  coreOrb: THREE.Mesh;
  innerBubbles: THREE.Mesh[];
  fishingRod: {
    group: THREE.Group;
    tipMarker: THREE.Object3D;
  };
  materials: {
    outerGlass: THREE.MeshPhysicalMaterial;
    deepGlass: THREE.MeshPhysicalMaterial;
    innerJelly: THREE.MeshPhysicalMaterial;
    coreGlow: THREE.MeshStandardMaterial;
    bubbleWhite: THREE.MeshBasicMaterial;
  };
  disposables: Array<THREE.BufferGeometry | THREE.Material>;
}

/**
 * Generates a closed swept tube geometry from ordered (x, y, z, radius) control rings
 * so limbs curve smoothly out from the broad shoulders and taper organically to rounded ends.
 */
function createSweptLimbGeo(
  rings: Array<{ x: number; y: number; z: number; r: number }>,
  radialSegments = 20,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const stride = radialSegments + 1;

  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const vx = ring.x + Math.cos(theta) * ring.r;
      const vy = ring.y;
      const vz = ring.z + Math.sin(theta) * ring.r;
      positions.push(vx, vy, vz);
    }
  }

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds linear bone skinIndex/skinWeight attributes along the Y axis across ordered (boneIdx, yCenter) anchors.
 */
function applyVerticalSkinWeights(
  geo: THREE.BufferGeometry,
  anchors: Array<{ boneIndex: number; y: number }>,
  falloffRadius: number,
): void {
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const vy = pos.getY(i);
    if (anchors.length === 1) {
      skinIndices[i * 4] = anchors[0].boneIndex;
      skinWeights[i * 4] = 1;
      continue;
    }

    let b0 = anchors[0].boneIndex;
    let b1 = anchors[1].boneIndex;
    let w0 = 1;
    let w1 = 0;

    if (vy <= anchors[0].y) {
      b0 = anchors[0].boneIndex;
      w0 = 1;
    } else if (vy >= anchors[anchors.length - 1].y) {
      b0 = anchors[anchors.length - 1].boneIndex;
      w0 = 1;
    } else {
      for (let s = 0; s < anchors.length - 1; s++) {
        const a = anchors[s];
        const b = anchors[s + 1];
        if (vy >= a.y && vy <= b.y) {
          const mid = (a.y + b.y) * 0.5;
          const lo = Math.max(a.y, mid - falloffRadius);
          const hi = Math.min(b.y, mid + falloffRadius);
          const t = hi > lo ? THREE.MathUtils.clamp((vy - lo) / (hi - lo), 0, 1) : 0.5;
          const smoothT = t * t * (3 - 2 * t);
          b0 = a.boneIndex;
          b1 = b.boneIndex;
          w0 = 1 - smoothT;
          w1 = smoothT;
          break;
        }
      }
    }

    skinIndices[i * 4] = b0;
    skinIndices[i * 4 + 1] = b1;
    skinWeights[i * 4] = w0;
    skinWeights[i * 4 + 1] = w1;
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

export function buildFrutigerAeroCharacter(isSoftwareGl: boolean): AeroCharacterRig {
  const theme = CHARACTER_THEMES[0];
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  // Rich glossy blue glass outer shell (substantially less transparent, cohesive iconic figure finish)
  const outerGlass = new THREE.MeshPhysicalMaterial({
    color: theme.primaryHex,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.9,
    iridescenceIOR: 1.38,
    ior: 1.48,
    envMapIntensity: 1.75,
    specularIntensity: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.89 : 0.91,
    depthWrite: true,
  });

  // Kept for theme compatibility
  const deepGlass = new THREE.MeshPhysicalMaterial({
    color: theme.accentHex,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.75,
    ior: 1.46,
    envMapIntensity: 1.6,
    transparent: true,
    opacity: 0.92,
    depthWrite: true,
  });

  // Luminous inner sapphire-cyan jelly core (subtly visible beneath outerGlass)
  const innerJelly = new THREE.MeshPhysicalMaterial({
    color: theme.visorGlowHex,
    emissive: theme.primaryHex,
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 0.85,
  });

  const coreGlow = new THREE.MeshStandardMaterial({
    color: theme.coreHex,
    emissive: theme.coreHex,
    emissiveIntensity: 1.4,
    roughness: 0.1,
  });

  const bubbleWhite = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });

  disposables.push(outerGlass, deepGlass, innerJelly, coreGlow, bubbleWhite);

  const root = new THREE.Group();
  root.name = 'AeroRigRoot';

  const bodyScaleGroup = new THREE.Group();
  root.add(bodyScaleGroup);

  // === 1. BUILD REAL THREE.Bone HIERARCHY ===
  // Proportions matching the classic broad-shouldered Frutiger Aero figure silhouette
  const hips = new THREE.Bone(); // 0
  hips.name = 'hips';
  hips.position.set(0, 0.64, 0);

  const spine = new THREE.Bone(); // 1
  spine.name = 'spine';
  spine.position.set(0, 0.22, 0); // world y = 0.86
  hips.add(spine);

  const chest = new THREE.Bone(); // 2
  chest.name = 'chest';
  chest.position.set(0, 0.26, 0); // world y = 1.12
  spine.add(chest);

  const neck = new THREE.Bone(); // 3
  neck.name = 'neck';
  neck.position.set(0, 0.21, 0.005); // world y = 1.33
  chest.add(neck);

  const head = new THREE.Bone(); // 4
  head.name = 'head';
  head.position.set(0, 0.06, 0); // world y = 1.39
  neck.add(head);

  const leftShoulder = new THREE.Bone(); // 5
  leftShoulder.name = 'leftShoulder';
  leftShoulder.position.set(0.28, 0.06, 0); // world (0.28, 1.18, 0)
  chest.add(leftShoulder);

  const leftElbow = new THREE.Bone(); // 6
  leftElbow.name = 'leftElbow';
  leftElbow.position.set(0.05, -0.24, 0); // world (0.33, 0.94, 0)
  leftShoulder.add(leftElbow);

  const leftWrist = new THREE.Bone(); // 7
  leftWrist.name = 'leftWrist';
  leftWrist.position.set(-0.005, -0.22, 0.015); // world (0.325, 0.72, 0.015)
  leftElbow.add(leftWrist);

  const rightShoulder = new THREE.Bone(); // 8
  rightShoulder.name = 'rightShoulder';
  rightShoulder.position.set(-0.28, 0.06, 0);
  chest.add(rightShoulder);

  const rightElbow = new THREE.Bone(); // 9
  rightElbow.name = 'rightElbow';
  rightElbow.position.set(-0.05, -0.24, 0);
  rightShoulder.add(rightElbow);

  const rightWrist = new THREE.Bone(); // 10
  rightWrist.name = 'rightWrist';
  rightWrist.position.set(0.005, -0.22, 0.015);
  rightElbow.add(rightWrist);

  const leftHip = new THREE.Bone(); // 11
  leftHip.name = 'leftHip';
  leftHip.position.set(0.125, -0.02, 0); // world (0.125, 0.62, 0)
  hips.add(leftHip);

  const leftKnee = new THREE.Bone(); // 12
  leftKnee.name = 'leftKnee';
  leftKnee.position.set(0, -0.26, 0); // world (0.125, 0.36, 0)
  leftHip.add(leftKnee);

  const leftAnkle = new THREE.Bone(); // 13
  leftAnkle.name = 'leftAnkle';
  leftAnkle.position.set(0, -0.25, 0); // world (0.125, 0.11, 0)
  leftKnee.add(leftAnkle);

  const rightHip = new THREE.Bone(); // 14
  rightHip.name = 'rightHip';
  rightHip.position.set(-0.125, -0.02, 0);
  hips.add(rightHip);

  const rightKnee = new THREE.Bone(); // 15
  rightKnee.name = 'rightKnee';
  rightKnee.position.set(0, -0.26, 0);
  rightHip.add(rightKnee);

  const rightAnkle = new THREE.Bone(); // 16
  rightAnkle.name = 'rightAnkle';
  rightAnkle.position.set(0, -0.25, 0);
  rightKnee.add(rightAnkle);

  const allBones: THREE.Bone[] = [
    hips,          // 0
    spine,         // 1
    chest,         // 2
    neck,          // 3
    head,          // 4
    leftShoulder,  // 5
    leftElbow,     // 6
    leftWrist,     // 7
    rightShoulder, // 8
    rightElbow,    // 9
    rightWrist,    // 10
    leftHip,       // 11
    leftKnee,      // 12
    leftAnkle,     // 13
    rightHip,      // 14
    rightKnee,     // 15
    rightAnkle,    // 16
  ];

  bodyScaleGroup.add(hips);
  bodyScaleGroup.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(allBones);

  const makeSkinnedPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    renderOrder: number,
    castShadow: boolean,
  ): THREE.SkinnedMesh => {
    disposables.push(geo);
    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.renderOrder = renderOrder;
    skinned.castShadow = castShadow;
    skinned.frustumCulled = false;
    bodyScaleGroup.add(skinned);
    skinned.bind(skeleton);
    return skinned;
  };

  // === 2. BROAD-SHOULDERED SLEEK TORSO (Hips -> Spine -> Chest) ===
  const torsoProfile = [
    new THREE.Vector2(0.0, 0.56),
    new THREE.Vector2(0.145, 0.60),
    new THREE.Vector2(0.195, 0.67),
    new THREE.Vector2(0.205, 0.78),
    new THREE.Vector2(0.23, 0.92),
    new THREE.Vector2(0.265, 1.05),
    new THREE.Vector2(0.295, 1.16),
    new THREE.Vector2(0.27, 1.24),
    new THREE.Vector2(0.19, 1.29),
    new THREE.Vector2(0.105, 1.33),
    new THREE.Vector2(0.0, 1.35),
  ];
  const outerTorsoGeo = new THREE.LatheGeometry(torsoProfile, 28);
  // Broad across shoulders, sleek front-to-back
  outerTorsoGeo.scale(1.10, 1.0, 0.76);

  const innerTorsoGeo = new THREE.LatheGeometry(torsoProfile, 22);
  innerTorsoGeo.scale(1.10 * 0.72, 0.88, 0.76 * 0.70);
  innerTorsoGeo.translate(0, 0.11, 0);

  const torsoAnchors = [
    { boneIndex: 0, y: 0.66 }, // hips
    { boneIndex: 1, y: 0.88 }, // spine
    { boneIndex: 2, y: 1.14 }, // chest
  ];
  applyVerticalSkinWeights(innerTorsoGeo, torsoAnchors, 0.11);
  applyVerticalSkinWeights(outerTorsoGeo, torsoAnchors, 0.11);
  makeSkinnedPart(innerTorsoGeo, innerJelly, 1, false);
  makeSkinnedPart(outerTorsoGeo, outerGlass, 3, true);

  // Smooth neck collar connecting chest smoothly into head
  const neckGeo = createSweptLimbGeo(
    [
      { x: 0, y: 1.28, z: 0, r: 0.105 },
      { x: 0, y: 1.34, z: 0.002, r: 0.088 },
      { x: 0, y: 1.40, z: 0.005, r: 0.082 },
      { x: 0, y: 1.46, z: 0.005, r: 0.085 },
    ],
    18,
  );
  applyVerticalSkinWeights(
    neckGeo,
    [
      { boneIndex: 2, y: 1.29 },
      { boneIndex: 3, y: 1.36 },
      { boneIndex: 4, y: 1.44 },
    ],
    0.04,
  );
  makeSkinnedPart(neckGeo, outerGlass, 3, false);

  // Suspended luminous core & floating jelly bubbles inside chest glass
  const coreOrbGeo = new THREE.SphereGeometry(0.085, 16, 12);
  coreOrbGeo.scale(1, 1.15, 0.85);
  disposables.push(coreOrbGeo);
  const coreOrb = new THREE.Mesh(coreOrbGeo, coreGlow);
  coreOrb.position.set(0, -0.09, 0.02);
  coreOrb.renderOrder = 2;
  chest.add(coreOrb);

  const bubbleGeo = new THREE.SphereGeometry(0.036, 12, 10);
  disposables.push(bubbleGeo);
  const bubbleOffsets: Array<[number, number, number, number]> = [
    [-0.10, -0.22, 0.08, 0.9],
    [0.11, -0.04, 0.07, 0.75],
    [0.07, -0.28, -0.07, 1.0],
    [-0.08, 0.02, -0.06, 0.7],
  ];
  const innerBubbles = bubbleOffsets.map(([bx, by, bz, sc]) => {
    const b = new THREE.Mesh(bubbleGeo, bubbleWhite);
    b.position.set(bx, by, bz);
    b.scale.setScalar(sc);
    b.userData.baseY = by;
    b.userData.baseX = bx;
    b.renderOrder = 2;
    chest.add(b);
    return b;
  });

  // === 3. PROPORTIONED SLEEK FACELESS HEAD (Classic glossy orb/oval over neck) ===
  const outerHeadGeo = new THREE.SphereGeometry(0.225, 28, 22);
  outerHeadGeo.scale(0.96, 1.06, 1.0);
  const innerHeadGeo = new THREE.SphereGeometry(0.165, 20, 16);
  innerHeadGeo.scale(0.95, 1.05, 0.98);
  disposables.push(outerHeadGeo, innerHeadGeo);

  const innerHead = new THREE.Mesh(innerHeadGeo, innerJelly);
  innerHead.position.set(0, 0.19, 0); // 1.39 + 0.19 = 1.58
  innerHead.renderOrder = 1;
  head.add(innerHead);

  const outerHead = new THREE.Mesh(outerHeadGeo, outerGlass);
  outerHead.position.set(0, 0.19, 0);
  outerHead.castShadow = true;
  outerHead.renderOrder = 3;
  head.add(outerHead);

  // === 4. CURVED SHOULDER-INTEGRATED SLEEK ARMS (Long sleek silhouette matching ref) ===
  const buildSkinnedArm = (side: 1 | -1, shoulderIdx: number, elbowIdx: number, wristIdx: number) => {
    const outerArmRings = [
      { x: side * 0.305, y: 0.56, z: 0.025, r: 0.0 },
      { x: side * 0.305, y: 0.58, z: 0.022, r: 0.062 },
      { x: side * 0.308, y: 0.65, z: 0.015, r: 0.082 },
      { x: side * 0.312, y: 0.79, z: 0.008, r: 0.088 },
      { x: side * 0.316, y: 0.94, z: 0.0, r: 0.092 },
      { x: side * 0.31, y: 1.07, z: 0.0, r: 0.094 },
      { x: side * 0.285, y: 1.16, z: 0.0, r: 0.092 },
      { x: side * 0.24, y: 1.21, z: 0.0, r: 0.082 },
      { x: side * 0.19, y: 1.22, z: 0.0, r: 0.05 },
      { x: side * 0.16, y: 1.22, z: 0.0, r: 0.0 },
    ];
    const outerGeo = createSweptLimbGeo(outerArmRings, 18);

    const innerArmRings = outerArmRings.map((ring) => ({
      ...ring,
      r: ring.r * 0.72,
    }));
    const innerGeo = createSweptLimbGeo(innerArmRings, 14);

    const anchors = [
      { boneIndex: wristIdx, y: 0.65 },
      { boneIndex: elbowIdx, y: 0.94 },
      { boneIndex: shoulderIdx, y: 1.17 },
      { boneIndex: 2, y: 1.22 },
    ];
    applyVerticalSkinWeights(innerGeo, anchors, 0.08);
    applyVerticalSkinWeights(outerGeo, anchors, 0.08);
    makeSkinnedPart(innerGeo, innerJelly, 1, false);
    makeSkinnedPart(outerGeo, outerGlass, 3, true);
  };

  buildSkinnedArm(1, 5, 6, 7);
  buildSkinnedArm(-1, 8, 9, 10);

  // === 5. SLEEK TAPERED INTEGRATED LEGS (No chunky cartoon boots) ===
  const buildSkinnedLeg = (side: 1 | -1, hipIdx: number, kneeIdx: number, ankleIdx: number) => {
    const outerLegRings = [
      { x: side * 0.12, y: 0.0, z: 0.025, r: 0.0 },
      { x: side * 0.12, y: 0.022, z: 0.025, r: 0.068 },
      { x: side * 0.12, y: 0.065, z: 0.02, r: 0.084 },
      { x: side * 0.12, y: 0.12, z: 0.008, r: 0.085 },
      { x: side * 0.12, y: 0.24, z: 0.0, r: 0.092 },
      { x: side * 0.12, y: 0.36, z: 0.0, r: 0.098 },
      { x: side * 0.12, y: 0.50, z: 0.0, r: 0.106 },
      { x: side * 0.12, y: 0.59, z: 0.0, r: 0.108 },
      { x: side * 0.105, y: 0.64, z: 0.0, r: 0.082 },
      { x: side * 0.09, y: 0.66, z: 0.0, r: 0.0 },
    ];
    const outerGeo = createSweptLimbGeo(outerLegRings, 18);

    const innerLegRings = outerLegRings.map((ring) => ({
      ...ring,
      r: ring.r * 0.72,
    }));
    const innerGeo = createSweptLimbGeo(innerLegRings, 14);

    const anchors = [
      { boneIndex: ankleIdx, y: 0.11 },
      { boneIndex: kneeIdx, y: 0.36 },
      { boneIndex: hipIdx, y: 0.60 },
      { boneIndex: 0, y: 0.67 },
    ];
    applyVerticalSkinWeights(innerGeo, anchors, 0.085);
    applyVerticalSkinWeights(outerGeo, anchors, 0.085);
    makeSkinnedPart(innerGeo, innerJelly, 1, false);
    makeSkinnedPart(outerGeo, outerGlass, 3, true);
  };

  buildSkinnedLeg(1, 11, 12, 13);
  buildSkinnedLeg(-1, 14, 15, 16);

  // === 6. SLEEK FRUTIGER AERO FISHING ROD ON RIGHT WRIST ===
  const rodGroup = new THREE.Group();
  rodGroup.visible = false;
  rodGroup.position.set(0, -0.02, 0.02);
  rodGroup.rotation.x = -Math.PI * 0.44;
  rightWrist.add(rodGroup);

  const rodGripMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fdff,
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 1.0,
  });
  const rodChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.88,
  });
  const rodBlankMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.9,
  });
  const rodGripGeo = new THREE.CylinderGeometry(0.028, 0.034, 0.36, 12);
  rodGripGeo.translate(0, -0.04, 0);
  const rodReelSeatGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.09, 12);
  rodReelSeatGeo.rotateZ(Math.PI / 2);
  rodReelSeatGeo.translate(0.045, -0.14, 0.03);
  const rodShaftGeo = new THREE.CylinderGeometry(0.008, 0.022, 1.55, 10);
  rodShaftGeo.translate(0, -0.96, 0);
  const rodGuideGeo = new THREE.TorusGeometry(0.024, 0.005, 8, 14);
  const rodTipOrbGeo = new THREE.SphereGeometry(0.022, 10, 8);
  disposables.push(
    rodGripMat,
    rodChromeMat,
    rodBlankMat,
    rodGripGeo,
    rodReelSeatGeo,
    rodShaftGeo,
    rodGuideGeo,
    rodTipOrbGeo,
  );

  const rodGrip = new THREE.Mesh(rodGripGeo, rodGripMat);
  const rodReel = new THREE.Mesh(rodReelSeatGeo, rodChromeMat);
  const rodShaft = new THREE.Mesh(rodShaftGeo, rodBlankMat);
  rodGroup.add(rodGrip, rodReel, rodShaft);

  [-0.55, -1.05, -1.5].forEach((gy, gi) => {
    const guide = new THREE.Mesh(rodGuideGeo, rodChromeMat);
    guide.position.set(0, gy, 0.022 - gi * 0.005);
    guide.scale.setScalar(1 - gi * 0.22);
    rodGroup.add(guide);
  });

  const rodTipOrb = new THREE.Mesh(rodTipOrbGeo, coreGlow);
  rodTipOrb.position.set(0, -1.73, 0);
  rodGroup.add(rodTipOrb);

  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(0, -1.75, 0);
  rodGroup.add(tipMarker);

  return {
    root,
    bodyScaleGroup,
    skeleton,
    bones: {
      hips,
      spine,
      chest,
      neck,
      head,
      leftShoulder,
      leftElbow,
      leftWrist,
      rightShoulder,
      rightElbow,
      rightWrist,
      leftHip,
      leftKnee,
      leftAnkle,
      rightHip,
      rightKnee,
      rightAnkle,
    },
    coreOrb,
    innerBubbles,
    fishingRod: {
      group: rodGroup,
      tipMarker,
    },
    materials: {
      outerGlass,
      deepGlass,
      innerJelly,
      coreGlow,
      bubbleWhite,
    },
    disposables,
  };
}

export function getRodTipWorldPosition(rig: AeroCharacterRig, out: THREE.Vector3): THREE.Vector3 {
  rig.fishingRod.tipMarker.updateWorldMatrix(true, false);
  return rig.fishingRod.tipMarker.getWorldPosition(out);
}

export function applyCharacterTheme(rig: AeroCharacterRig, theme: CharacterTheme): void {
  rig.materials.outerGlass.color.setHex(theme.primaryHex);
  rig.materials.innerJelly.color.setHex(theme.visorGlowHex);
  rig.materials.innerJelly.emissive.setHex(theme.primaryHex);
  rig.materials.coreGlow.color.setHex(theme.coreHex);
  rig.materials.coreGlow.emissive.setHex(theme.coreHex);
}

export function animateCharacterRig(
  rig: AeroCharacterRig,
  player: PlayerState,
  elapsed: number,
  dt: number,
): void {
  const b = rig.bones;

  rig.root.position.set(player.x, player.y, player.z);
  rig.root.rotation.y = player.facingYaw;

  // Grounded squash-and-stretch on jump takeoff & landing
  rig.bodyScaleGroup.scale.set(player.squashX, player.squashY, player.squashX);

  // Ambient inner heart & suspended bubble float inside chest glass
  rig.coreOrb.position.y = -0.09 + Math.sin(elapsed * 2.5) * 0.02;
  rig.coreOrb.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.07);
  for (let i = 0; i < rig.innerBubbles.length; i++) {
    const bubble = rig.innerBubbles[i];
    const baseY = Number(bubble.userData.baseY ?? 0);
    const baseX = Number(bubble.userData.baseX ?? 0);
    bubble.position.y = baseY + Math.sin(elapsed * 2.6 + i * 1.6) * 0.025;
    bubble.position.x = baseX + Math.cos(elapsed * 1.9 + i * 2.1) * 0.012;
  }

  // Turn banking angle driven by smoothed angular turn velocity
  const bankTarget = THREE.MathUtils.clamp(-player.turnRate * 0.055, -0.28, 0.28);

  rig.fishingRod.group.visible =
    player.fishingEquipped && !player.ridingDolphinId && !player.isSwimming && player.swimSubmerge < 0.3;

  if (player.ridingDolphinId) {
    // === EXPRESSIVE DOLPHIN-RIDING POSE (Carving hydro-lean + one-hand wave on breach leaps) ===
    const speedNorm = THREE.MathUtils.clamp(player.speed / 16, 0, 1);
    const accelTilt = THREE.MathUtils.clamp(player.forwardAccel / 14, -0.14, 0.18);
    const bounce = Math.sin(elapsed * (6.5 + speedNorm * 4.2)) * (0.022 + speedNorm * 0.018);
    const airborneAmt = player.rideAirborne ? 1 : 0;

    b.hips.position.y = dampValue(b.hips.position.y, 0.24 + bounce + airborneAmt * 0.03, 16, dt);
    b.hips.position.x = dampValue(b.hips.position.x, 0, 14, dt);
    b.hips.rotation.x = dampValue(
      b.hips.rotation.x,
      0.20 + speedNorm * 0.16 + accelTilt * 0.6 + player.ridePitch * 0.72,
      14,
      dt,
    );
    b.hips.rotation.z = dampValue(b.hips.rotation.z, player.rideRoll * 0.9 + bankTarget * 0.55, 14, dt);
    b.hips.rotation.y = dampValue(b.hips.rotation.y, -bankTarget * 0.25, 14, dt);

    b.spine.rotation.x = dampValue(b.spine.rotation.x, 0.15 + speedNorm * 0.12 + accelTilt * 0.5, 14, dt);
    b.spine.rotation.z = dampValue(b.spine.rotation.z, bankTarget * 0.35, 12, dt);
    b.spine.rotation.y = dampValue(b.spine.rotation.y, 0, 12, dt);
    b.chest.rotation.x = dampValue(b.chest.rotation.x, 0.12 + speedNorm * 0.08 - airborneAmt * 0.10, 14, dt);
    b.chest.rotation.y = dampValue(b.chest.rotation.y, airborneAmt * 0.18, 12, dt);

    b.neck.rotation.x = dampValue(b.neck.rotation.x, -0.06, 12, dt);
    b.neck.rotation.y = dampValue(b.neck.rotation.y, 0, 12, dt);
    b.head.rotation.x = dampValue(b.head.rotation.x, -0.22 - player.ridePitch * 0.45, 12, dt);
    b.head.rotation.z = dampValue(b.head.rotation.z, -player.rideRoll * 0.45 - bankTarget * 0.25, 12, dt);
    b.head.rotation.y = dampValue(
      b.head.rotation.y,
      THREE.MathUtils.clamp(-player.turnRate * 0.08, -0.34, 0.34),
      12,
      dt,
    );

    // Left hand grips dorsal fin while right arm raises in a celebratory arc on dolphin breach leaps
    b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -0.96 - speedNorm * 0.12, 14, dt);
    b.rightShoulder.rotation.x = dampValue(
      b.rightShoulder.rotation.x,
      player.rideAirborne ? -1.68 + Math.sin(elapsed * 8.0) * 0.14 : -0.96 - speedNorm * 0.12,
      14,
      dt,
    );
    b.leftShoulder.rotation.z = dampValue(b.leftShoulder.rotation.z, 0.20, 14, dt);
    b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, player.rideAirborne ? -0.56 : -0.20, 14, dt);
    b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.48, 14, dt);
    b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, player.rideAirborne ? -0.26 : -0.48, 14, dt);
    b.leftWrist.rotation.x = dampValue(b.leftWrist.rotation.x, -0.15, 14, dt);
    b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, player.rideAirborne ? 0.1 : -0.15, 14, dt);

    // Legs gripping saddle smoothly
    const kneeTuck = 1.08 + speedNorm * 0.12 + airborneAmt * 0.14;
    b.leftHip.rotation.x = dampValue(b.leftHip.rotation.x, -0.82 - speedNorm * 0.06, 16, dt);
    b.rightHip.rotation.x = dampValue(b.rightHip.rotation.x, -0.82 - speedNorm * 0.06, 16, dt);
    b.leftHip.rotation.z = dampValue(b.leftHip.rotation.z, 0.44, 16, dt);
    b.rightHip.rotation.z = dampValue(b.rightHip.rotation.z, -0.44, 16, dt);
    b.leftKnee.rotation.x = dampValue(b.leftKnee.rotation.x, kneeTuck, 16, dt);
    b.rightKnee.rotation.x = dampValue(b.rightKnee.rotation.x, kneeTuck, 16, dt);
    b.leftAnkle.rotation.x = dampValue(b.leftAnkle.rotation.x, 0.42, 14, dt);
    b.rightAnkle.rotation.x = dampValue(b.rightAnkle.rotation.x, 0.42, 14, dt);
    return;
  }

  if (player.isSwimming || player.swimSubmerge > 0.35) {
    // === ATHLETIC FREESTYLE SWIMMING & FIGURE-8 WATER TREADING POSE ===
    const sp = player.swimStrokePhase;
    const swimMove = THREE.MathUtils.clamp(player.speed / 2.2, 0, 1);
    const swimSprint = THREE.MathUtils.clamp((player.speed - 6.6) / 3.0, 0, 1);
    const treadBob = Math.sin(elapsed * 2.5) * 0.048;

    const bodyPitch = THREE.MathUtils.lerp(0.14, 1.18 + swimSprint * 0.08, swimMove);
    const swimRoll = Math.sin(sp) * (0.28 + 0.06 * swimSprint) * swimMove;
    b.hips.position.y = dampValue(b.hips.position.y, THREE.MathUtils.lerp(0.68 + treadBob, 0.89, swimMove), 12, dt);
    b.hips.position.x = dampValue(b.hips.position.x, 0, 12, dt);
    b.hips.rotation.x = dampValue(b.hips.rotation.x, bodyPitch, 10, dt);
    b.hips.rotation.z = dampValue(b.hips.rotation.z, bankTarget * 0.8 + swimRoll, 10, dt);
    b.hips.rotation.y = dampValue(b.hips.rotation.y, -Math.cos(sp) * 0.16 * swimMove, 10, dt);

    b.spine.rotation.x = dampValue(b.spine.rotation.x, -0.09 * swimMove, 10, dt);
    b.spine.rotation.z = dampValue(b.spine.rotation.z, bankTarget * 0.35 + Math.sin(sp) * 0.08 * swimMove, 10, dt);
    b.spine.rotation.y = dampValue(b.spine.rotation.y, Math.sin(sp) * 0.12 * swimMove, 10, dt);
    b.chest.rotation.x = dampValue(b.chest.rotation.x, -0.15 * swimMove, 10, dt);
    b.chest.rotation.y = dampValue(b.chest.rotation.y, Math.sin(sp) * (0.24 + 0.06 * swimSprint) * swimMove, 10, dt);

    // Head stays lifted above waterline with slight freestyle breath turn synced to shoulder roll
    const breathTurn = Math.sin(sp * 0.5) * 0.14 * swimMove;
    b.neck.rotation.x = dampValue(b.neck.rotation.x, THREE.MathUtils.lerp(-0.04, -0.22, swimMove), 10, dt);
    b.neck.rotation.y = dampValue(b.neck.rotation.y, breathTurn * 0.5, 10, dt);
    b.head.rotation.x = dampValue(b.head.rotation.x, THREE.MathUtils.lerp(-0.08, -0.74, swimMove), 10, dt);
    b.head.rotation.z = dampValue(b.head.rotation.z, -swimRoll * 0.55 - bankTarget * 0.3, 10, dt);
    b.head.rotation.y = dampValue(
      b.head.rotation.y,
      THREE.MathUtils.clamp(-player.turnRate * 0.08, -0.32, 0.32) + breathTurn,
      10,
      dt,
    );

    // Tread figure-8 sculling vs. Freestyle high-elbow out-of-water recovery + underwater catch
    const treadLeftX = -0.48 + Math.sin(sp) * 0.36;
    const treadRightX = -0.48 - Math.sin(sp) * 0.36;
    const freeLeftX = -Math.PI * 0.5 + Math.cos(sp) * (1.46 + 0.12 * swimSprint);
    const freeRightX = -Math.PI * 0.5 - Math.cos(sp) * (1.46 + 0.12 * swimSprint);

    b.leftShoulder.rotation.x = dampValue(
      b.leftShoulder.rotation.x,
      THREE.MathUtils.lerp(treadLeftX, freeLeftX, swimMove),
      13,
      dt,
    );
    b.rightShoulder.rotation.x = dampValue(
      b.rightShoulder.rotation.x,
      THREE.MathUtils.lerp(treadRightX, freeRightX, swimMove),
      13,
      dt,
    );
    b.leftShoulder.rotation.z = dampValue(
      b.leftShoulder.rotation.z,
      THREE.MathUtils.lerp(0.56 + Math.cos(sp) * 0.28, 0.24 + Math.max(0, Math.sin(sp)) * 0.42, swimMove),
      13,
      dt,
    );
    b.rightShoulder.rotation.z = dampValue(
      b.rightShoulder.rotation.z,
      THREE.MathUtils.lerp(-0.56 - Math.cos(sp) * 0.28, -0.24 - Math.max(0, -Math.sin(sp)) * 0.42, swimMove),
      13,
      dt,
    );

    b.leftElbow.rotation.x = dampValue(
      b.leftElbow.rotation.x,
      THREE.MathUtils.lerp(-0.62 + Math.cos(sp) * 0.18, -0.20 - Math.max(0, -Math.sin(sp)) * 0.78, swimMove),
      13,
      dt,
    );
    b.rightElbow.rotation.x = dampValue(
      b.rightElbow.rotation.x,
      THREE.MathUtils.lerp(-0.62 - Math.cos(sp) * 0.18, -0.20 - Math.max(0, Math.sin(sp)) * 0.78, swimMove),
      13,
      dt,
    );
    b.leftWrist.rotation.x = dampValue(b.leftWrist.rotation.x, Math.sin(sp) * 0.28 * swimMove, 12, dt);
    b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, -Math.sin(sp) * 0.28 * swimMove, 12, dt);

    // Frog-style breaststroke tread splay when stationary -> crisp pointed-toe flutter kick when moving
    const treadSplay = (1 - swimMove) * 0.16 * (0.5 + 0.5 * Math.sin(sp));
    b.leftHip.rotation.z = dampValue(b.leftHip.rotation.z, treadSplay, 12, dt);
    b.rightHip.rotation.z = dampValue(b.rightHip.rotation.z, -treadSplay, 12, dt);

    const kickFreq = swimMove > 0.2 ? sp * 2.15 : sp;
    const kickAmp = THREE.MathUtils.lerp(0.32, 0.48 + 0.08 * swimSprint, swimMove);
    b.leftHip.rotation.x = dampValue(b.leftHip.rotation.x, Math.sin(kickFreq) * kickAmp, 14, dt);
    b.rightHip.rotation.x = dampValue(b.rightHip.rotation.x, -Math.sin(kickFreq) * kickAmp, 14, dt);
    b.leftKnee.rotation.x = dampValue(
      b.leftKnee.rotation.x,
      THREE.MathUtils.lerp(0.54 + Math.cos(sp) * 0.28, 0.20 + Math.max(0, -Math.sin(kickFreq)) * 0.30, swimMove),
      14,
      dt,
    );
    b.rightKnee.rotation.x = dampValue(
      b.rightKnee.rotation.x,
      THREE.MathUtils.lerp(0.54 - Math.cos(sp) * 0.28, 0.20 + Math.max(0, Math.sin(kickFreq)) * 0.30, swimMove),
      14,
      dt,
    );
    b.leftAnkle.rotation.x = dampValue(b.leftAnkle.rotation.x, 0.58, 12, dt);
    b.rightAnkle.rotation.x = dampValue(b.rightAnkle.rotation.x, 0.58, 12, dt);
    return;
  }

  // Smoothly return hip splay & spine yaw back to grounded neutral once out of water/dolphin
  b.leftHip.rotation.z = dampValue(b.leftHip.rotation.z, 0, 14, dt);
  b.rightHip.rotation.z = dampValue(b.rightHip.rotation.z, 0, 14, dt);
  b.hips.rotation.x = dampValue(b.hips.rotation.x, 0, 14, dt);
  b.spine.rotation.y = dampValue(b.spine.rotation.y, 0, 14, dt);

  if (!player.grounded) {
    // === MULTI-PHASE AIRBORNE JUMP (Launch Rise -> Weightless Apex Hang -> Dive Landing Prep) ===
    const upFactor = THREE.MathUtils.clamp(player.vy / 11, -1, 1);
    const riseBlend = THREE.MathUtils.clamp(player.vy / 6.5, 0, 1);
    const apexBlend = THREE.MathUtils.clamp(1 - Math.abs(player.vy) / 3.2, 0, 1);
    const fallBlend = THREE.MathUtils.clamp((-player.vy + Math.max(0, player.airTime - 0.35) * 4) / 8.5, 0, 1);

    b.hips.position.y = dampValue(b.hips.position.y, 0.66 - fallBlend * 0.03, 12, dt);
    b.hips.position.x = dampValue(b.hips.position.x, 0, 12, dt);
    b.hips.rotation.z = dampValue(b.hips.rotation.z, bankTarget * 0.72, 10, dt);
    b.hips.rotation.y = dampValue(b.hips.rotation.y, 0.16 * riseBlend - 0.05 * fallBlend, 10, dt);

    b.spine.rotation.x = dampValue(b.spine.rotation.x, 0.04 - riseBlend * 0.08 + fallBlend * 0.14, 10, dt);
    b.spine.rotation.z = dampValue(b.spine.rotation.z, bankTarget * 0.4, 10, dt);
    b.chest.rotation.y = dampValue(b.chest.rotation.y, -0.16 * riseBlend + 0.05 * fallBlend, 10, dt);
    b.chest.rotation.x = dampValue(b.chest.rotation.x, 0.04 + fallBlend * 0.10, 10, dt);

    // Split athletic launch stride blending into balanced symmetrical landing brace on descent
    const leftHipRise = -0.62;
    const rightHipRise = 0.34;
    const hipFall = -0.34;
    b.leftHip.rotation.x = dampValue(
      b.leftHip.rotation.x,
      THREE.MathUtils.lerp(leftHipRise * riseBlend - 0.2 * apexBlend, hipFall, fallBlend),
      12,
      dt,
    );
    b.rightHip.rotation.x = dampValue(
      b.rightHip.rotation.x,
      THREE.MathUtils.lerp(rightHipRise * riseBlend - 0.12 * apexBlend, hipFall * 0.85, fallBlend),
      12,
      dt,
    );

    b.leftKnee.rotation.x = dampValue(
      b.leftKnee.rotation.x,
      THREE.MathUtils.lerp(0.95 * riseBlend + 0.55 * apexBlend, 0.62, fallBlend),
      12,
      dt,
    );
    b.rightKnee.rotation.x = dampValue(
      b.rightKnee.rotation.x,
      THREE.MathUtils.lerp(0.32 * riseBlend + 0.45 * apexBlend, 0.56, fallBlend),
      12,
      dt,
    );
    b.leftAnkle.rotation.x = dampValue(b.leftAnkle.rotation.x, 0.34 - fallBlend * 0.20, 12, dt);
    b.rightAnkle.rotation.x = dampValue(b.rightAnkle.rotation.x, 0.36 - fallBlend * 0.22, 12, dt);

    // Lead arm lifts dynamically on jump -> wings wide at apex -> sweeps softly forward/back for landing balance
    const leftArmX = -1.18 * riseBlend - 0.72 * apexBlend - 0.46 * fallBlend;
    const rightArmX = -1.42 * riseBlend - 0.78 * apexBlend - 0.52 * fallBlend;
    b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, leftArmX, 12, dt);
    b.rightShoulder.rotation.x = dampValue(b.rightShoulder.rotation.x, rightArmX, 12, dt);

    const airArmSplay = 0.26 + 0.34 * apexBlend + 0.18 * fallBlend;
    b.leftShoulder.rotation.z = dampValue(b.leftShoulder.rotation.z, airArmSplay, 12, dt);
    b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -airArmSplay, 12, dt);
    b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.45 - 0.18 * riseBlend, 12, dt);
    b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, -0.35 - 0.20 * riseBlend, 12, dt);
    b.leftWrist.rotation.x = dampValue(b.leftWrist.rotation.x, 0.12 * apexBlend, 12, dt);
    b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, 0.12 * apexBlend, 12, dt);

    b.neck.rotation.x = dampValue(b.neck.rotation.x, -0.05 * riseBlend + 0.08 * fallBlend, 10, dt);
    b.neck.rotation.y = dampValue(b.neck.rotation.y, 0, 10, dt);
    b.head.rotation.x = dampValue(b.head.rotation.x, -0.14 * upFactor + 0.10 * fallBlend, 10, dt);
    b.head.rotation.z = dampValue(b.head.rotation.z, -bankTarget * 0.32, 10, dt);
    b.head.rotation.y = dampValue(
      b.head.rotation.y,
      THREE.MathUtils.clamp(-player.turnRate * 0.06, -0.25, 0.25),
      10,
      dt,
    );
    return;
  }

  // === GROUNDED BLENDED LOCOMOTION (Living Idle <-> Walk <-> Sprint + Accel/Brake Lean + Landing Cushion) ===
  const moveBlend = THREE.MathUtils.clamp(player.speed / 1.4, 0, 1);
  const sprintBlend = THREE.MathUtils.clamp((player.speed - 6.8) / 4.5, 0, 1);
  const accelLean = THREE.MathUtils.clamp(player.forwardAccel / 14, -0.16, 0.20) * moveBlend;
  const cushion = player.landingCushion;

  const idleWeightSway = Math.sin(elapsed * 1.55);
  const idleBreath = Math.sin(elapsed * 2.2);
  const idleGlanceYaw = Math.sin(elapsed * 0.65) * 0.095 + Math.sin(elapsed * 0.27) * 0.05;
  const idleHeadTilt = Math.sin(elapsed * 0.85) * 0.045;

  const p = player.gaitPhase;
  const strideAmp = 0.58 + 0.34 * sprintBlend;
  const doubleBounce = Math.abs(Math.sin(p)) * (0.048 + 0.042 * sprintBlend);
  const lateralShift = Math.sin(p) * 0.025;

  const computeLegPose = (phase: number) => {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const hipX = -s * strideAmp;
    // Crisp high knee-drive on forward swing + subtle shock-absorbing stance yield
    const swingLift = Math.max(0, c) * (0.76 + 0.42 * sprintBlend);
    const stanceSoft = Math.max(0, -c) * 0.14;
    const kneeX = swingLift + stanceSoft;
    // Distinct heel-strike preparation + energetic plantar-flexed toe-off push
    const ankleX = -c * (0.24 + 0.08 * sprintBlend) + Math.max(0, -s) * (0.26 + 0.12 * sprintBlend);
    return { hipX, kneeX, ankleX };
  };

  const leftStride = computeLegPose(p);
  const rightStride = computeLegPose(p + Math.PI);

  const cushionDrop = cushion * 0.11;
  const cushionKnee = cushion * 0.68;
  const cushionLean = cushion * 0.20;

  b.hips.position.y = dampValue(
    b.hips.position.y,
    0.64 - cushionDrop + doubleBounce * moveBlend + (1 - moveBlend) * idleBreath * 0.014,
    18,
    dt,
  );
  b.hips.position.x = dampValue(
    b.hips.position.x,
    THREE.MathUtils.lerp(idleWeightSway * 0.024, lateralShift, moveBlend),
    14,
    dt,
  );
  b.hips.rotation.y = dampValue(
    b.hips.rotation.y,
    Math.cos(p) * (0.12 + 0.07 * sprintBlend) * moveBlend + (1 - moveBlend) * idleWeightSway * 0.03,
    14,
    dt,
  );
  b.hips.rotation.z = dampValue(
    b.hips.rotation.z,
    bankTarget + THREE.MathUtils.lerp(idleWeightSway * 0.028, -Math.sin(p) * 0.045, moveBlend),
    12,
    dt,
  );

  const targetLean = (0.08 + 0.17 * sprintBlend) * moveBlend + accelLean + cushionLean;
  b.spine.rotation.x = dampValue(b.spine.rotation.x, targetLean * 0.56, 14, dt);
  b.spine.rotation.z = dampValue(b.spine.rotation.z, bankTarget * 0.45, 12, dt);
  b.chest.rotation.x = dampValue(
    b.chest.rotation.x,
    targetLean * 0.44 + (1 - moveBlend) * idleBreath * 0.026,
    14,
    dt,
  );
  // Fluid counter-rotation against pelvis twist
  b.chest.rotation.y = dampValue(
    b.chest.rotation.y,
    -Math.cos(p) * (0.16 + 0.09 * sprintBlend) * moveBlend - (1 - moveBlend) * idleWeightSway * 0.03,
    14,
    dt,
  );

  b.leftHip.rotation.x = dampValue(
    b.leftHip.rotation.x,
    leftStride.hipX * moveBlend - cushion * 0.30,
    18,
    dt,
  );
  b.rightHip.rotation.x = dampValue(
    b.rightHip.rotation.x,
    rightStride.hipX * moveBlend - cushion * 0.30,
    18,
    dt,
  );
  b.leftKnee.rotation.x = dampValue(
    b.leftKnee.rotation.x,
    leftStride.kneeX * moveBlend + cushionKnee,
    18,
    dt,
  );
  b.rightKnee.rotation.x = dampValue(
    b.rightKnee.rotation.x,
    rightStride.kneeX * moveBlend + cushionKnee,
    18,
    dt,
  );
  b.leftAnkle.rotation.x = dampValue(
    b.leftAnkle.rotation.x,
    leftStride.ankleX * moveBlend - cushion * 0.30,
    18,
    dt,
  );
  b.rightAnkle.rotation.x = dampValue(
    b.rightAnkle.rotation.x,
    rightStride.ankleX * moveBlend - cushion * 0.30,
    18,
    dt,
  );

  const armSwing = (0.56 + 0.44 * sprintBlend) * moveBlend;
  b.leftShoulder.rotation.x = dampValue(
    b.leftShoulder.rotation.x,
    Math.sin(p) * armSwing + (1 - moveBlend) * idleWeightSway * 0.045,
    16,
    dt,
  );
  b.rightShoulder.rotation.x = dampValue(
    b.rightShoulder.rotation.x,
    -Math.sin(p) * armSwing - (1 - moveBlend) * idleWeightSway * 0.045,
    16,
    dt,
  );

  const armSpread = 0.045 + 0.075 * sprintBlend + cushion * 0.16;
  b.leftShoulder.rotation.z = dampValue(
    b.leftShoulder.rotation.z,
    armSpread + (1 - moveBlend) * idleBreath * 0.022,
    12,
    dt,
  );
  b.rightShoulder.rotation.z = dampValue(
    b.rightShoulder.rotation.z,
    -armSpread - (1 - moveBlend) * idleBreath * 0.022,
    12,
    dt,
  );

  const baseElbowBend = -0.14 - (0.36 + 0.54 * sprintBlend) * moveBlend - cushion * 0.18;
  b.leftElbow.rotation.x = dampValue(
    b.leftElbow.rotation.x,
    baseElbowBend - Math.max(0, -Math.sin(p)) * (0.26 + 0.10 * sprintBlend) * moveBlend,
    16,
    dt,
  );
  b.rightElbow.rotation.x = dampValue(
    b.rightElbow.rotation.x,
    baseElbowBend - Math.max(0, Math.sin(p)) * (0.26 + 0.10 * sprintBlend) * moveBlend,
    16,
    dt,
  );
  b.leftWrist.rotation.x = dampValue(b.leftWrist.rotation.x, Math.sin(p) * 0.12 * moveBlend, 14, dt);
  b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, -Math.sin(p) * 0.12 * moveBlend, 14, dt);

  b.neck.rotation.x = dampValue(b.neck.rotation.x, -targetLean * 0.22, 12, dt);
  b.neck.rotation.y = dampValue(b.neck.rotation.y, (1 - moveBlend) * idleGlanceYaw * 0.35, 10, dt);
  b.head.rotation.x = dampValue(
    b.head.rotation.x,
    -targetLean * 0.45 + (1 - moveBlend) * idleBreath * 0.025,
    12,
    dt,
  );
  b.head.rotation.z = dampValue(
    b.head.rotation.z,
    -bankTarget * 0.45 + (1 - moveBlend) * idleHeadTilt,
    10,
    dt,
  );
  b.head.rotation.y = dampValue(
    b.head.rotation.y,
    THREE.MathUtils.clamp(-player.turnRate * 0.06, -0.25, 0.25) + (1 - moveBlend) * idleGlanceYaw * 0.65,
    10,
    dt,
  );

  // === EXPRESSIVE FISHING POSE BLENDS (Hold, Cast Whip, Wait, Bite Alert, Athletic Reel, Trophy Catch) ===
  if (player.fishingEquipped) {
    const fp = player.fishingPhase;
    const ft = player.fishingPhaseTimer;

    if (fp === 'casting') {
      const backSwing = ft < 0.14;
      b.spine.rotation.x = dampValue(b.spine.rotation.x, backSwing ? -0.18 : 0.16, 22, dt);
      b.chest.rotation.y = dampValue(b.chest.rotation.y, backSwing ? -0.28 : 0.14, 22, dt);
      b.rightShoulder.rotation.x = dampValue(b.rightShoulder.rotation.x, backSwing ? -2.35 : -0.82, 24, dt);
      b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -0.16, 18, dt);
      b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, backSwing ? -0.78 : -0.24, 24, dt);
      b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, backSwing ? -0.22 : 0.18, 22, dt);
      b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -0.58, 18, dt);
      b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.62, 18, dt);
    } else if (fp === 'biting') {
      b.hips.position.y = dampValue(b.hips.position.y, 0.60, 18, dt);
      b.spine.rotation.x = dampValue(b.spine.rotation.x, -0.08, 18, dt);
      b.rightShoulder.rotation.x = dampValue(b.rightShoulder.rotation.x, -0.96 + Math.sin(elapsed * 22) * 0.08, 20, dt);
      b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -0.16, 16, dt);
      b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, -0.54, 20, dt);
      b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, 0.12, 18, dt);
      b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -0.68, 18, dt);
      b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.78, 18, dt);
      b.head.rotation.x = dampValue(b.head.rotation.x, 0.06, 16, dt);
    } else if (fp === 'reeling') {
      const tugOsc = Math.sin(elapsed * 9.5) * 0.09;
      const crankFreq = player.fishingReelHeld ? elapsed * 16.0 : elapsed * 2.5;
      const crankAmp = player.fishingReelHeld ? 0.34 : 0.06;
      b.hips.position.y = dampValue(b.hips.position.y, 0.59, 16, dt);
      b.spine.rotation.x = dampValue(b.spine.rotation.x, -0.16 + tugOsc * 0.35, 16, dt);
      b.chest.rotation.x = dampValue(b.chest.rotation.x, -0.08, 16, dt);
      b.chest.rotation.y = dampValue(b.chest.rotation.y, 0.14 + tugOsc * 0.4, 14, dt);
      b.rightShoulder.rotation.x = dampValue(b.rightShoulder.rotation.x, -0.84 + tugOsc, 18, dt);
      b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -0.16, 14, dt);
      b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, -0.46, 18, dt);
      b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, 0.18, 16, dt);
      b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -0.76 + Math.sin(crankFreq) * crankAmp, 18, dt);
      b.leftShoulder.rotation.z = dampValue(b.leftShoulder.rotation.z, 0.14, 14, dt);
      b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.92 + Math.cos(crankFreq) * crankAmp, 18, dt);
      b.leftKnee.rotation.x = dampValue(b.leftKnee.rotation.x, 0.38, 14, dt);
      b.rightKnee.rotation.x = dampValue(b.rightKnee.rotation.x, 0.34, 14, dt);
      b.head.rotation.x = dampValue(b.head.rotation.x, 0.08, 14, dt);
    } else if (fp === 'caught') {
      const cheer = Math.sin(elapsed * 7.0) * 0.08;
      b.hips.position.y = dampValue(b.hips.position.y, 0.65 + Math.abs(cheer) * 0.15, 16, dt);
      b.spine.rotation.x = dampValue(b.spine.rotation.x, -0.06, 14, dt);
      b.chest.rotation.y = dampValue(b.chest.rotation.y, 0.12, 14, dt);
      b.rightShoulder.rotation.x = dampValue(b.rightShoulder.rotation.x, -1.42 + cheer, 16, dt);
      b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -0.34, 14, dt);
      b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, -0.40, 14, dt);
      b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, 0.16, 14, dt);
      b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -2.12 - cheer, 16, dt);
      b.leftShoulder.rotation.z = dampValue(b.leftShoulder.rotation.z, 0.44, 14, dt);
      b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.28, 14, dt);
      b.head.rotation.x = dampValue(b.head.rotation.x, -0.24, 14, dt);
    } else {
      // 'idle' or 'waiting' holding fishing rod diagonally forward & up
      const waitBob = fp === 'waiting' ? Math.sin(elapsed * 2.0) * 0.035 : 0;
      const rodShoulderX = fp === 'waiting' ? -0.78 : -0.64;
      b.rightShoulder.rotation.x = dampValue(
        b.rightShoulder.rotation.x,
        rodShoulderX + waitBob + Math.sin(p) * 0.10 * moveBlend,
        16,
        dt,
      );
      b.rightShoulder.rotation.z = dampValue(b.rightShoulder.rotation.z, -0.18, 14, dt);
      b.rightElbow.rotation.x = dampValue(b.rightElbow.rotation.x, -0.48, 16, dt);
      b.rightWrist.rotation.x = dampValue(b.rightWrist.rotation.x, 0.14, 14, dt);
      if (fp === 'waiting') {
        b.leftShoulder.rotation.x = dampValue(b.leftShoulder.rotation.x, -0.48, 14, dt);
        b.leftShoulder.rotation.z = dampValue(b.leftShoulder.rotation.z, 0.08, 14, dt);
        b.leftElbow.rotation.x = dampValue(b.leftElbow.rotation.x, -0.72, 14, dt);
      }
    }
  }
}
