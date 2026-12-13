import * as THREE from 'three';
import { type BuildPieceType, type PlacedBuildPiece } from './building';

export interface BuildingMaterialPack {
  cedarMat: THREE.MeshStandardMaterial;
  whiteTrimMat: THREE.MeshPhysicalMaterial;
  roofTileMat: THREE.MeshPhysicalMaterial;
  windowGlassMat: THREE.MeshPhysicalMaterial;
  chromeBracketMat: THREE.MeshStandardMaterial;
  ghostValidMat: THREE.MeshPhysicalMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  glowOrbMat: THREE.MeshPhysicalMaterial;
}

/**
 * Creates a BoxGeometry with UVs mapped uniformly in real-world meters (1 UV repeat = tileMeters)
 * so cedar planks align cleanly at identical thickness across floors, walls, doorway jambs, rafters & stairs.
 */
function scaledBoxGeo(w: number, h: number, d: number, tileMeters = 2.0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);

    if (ny > 0.5) {
      uv.setXY(i, (px + w * 0.5) / tileMeters, (pz + d * 0.5) / tileMeters);
    } else if (nx > 0.5) {
      uv.setXY(i, (pz + d * 0.5) / tileMeters, (py + h * 0.5) / tileMeters);
    } else {
      uv.setXY(i, (px + w * 0.5) / tileMeters, (py + h * 0.5) / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds rich, multi-part architectural house & waterfront pieces (planks, trim, glass panes, rafters, treads, docks, lamps, planters, arches)
 * — explicitly NOT chunky voxel/Minecraft blocks.
 */
export function createBuildingPieceMesh(
  pieceType: BuildPieceType,
  mats: BuildingMaterialPack,
  isGhost = false,
): THREE.Group {
  const g = new THREE.Group();
  const cedar = isGhost ? mats.ghostValidMat : mats.cedarMat;
  const trim = isGhost ? mats.ghostValidMat : mats.whiteTrimMat;
  const roof = isGhost ? mats.ghostValidMat : mats.roofTileMat;
  const glass = isGhost ? mats.ghostValidMat : mats.windowGlassMat;
  const chrome = isGhost ? mats.ghostValidMat : mats.chromeBracketMat;
  const foliage = isGhost ? mats.ghostValidMat : mats.foliageMat;
  const glowOrb = isGhost ? mats.ghostValidMat : mats.glowOrbMat;

  if (pieceType === 'plankFloor') {
    const deck = new THREE.Mesh(scaledBoxGeo(3.98, 0.14, 3.98), cedar);
    deck.position.y = 0.15;
    deck.castShadow = !isGhost;
    deck.receiveShadow = !isGhost;
    g.add(deck);

    const frame = new THREE.Mesh(scaledBoxGeo(4.02, 0.12, 4.02), trim);
    frame.position.y = 0.06;
    frame.receiveShadow = !isGhost;
    g.add(frame);
  } else if (pieceType === 'plankWall') {
    const wallCore = new THREE.Mesh(scaledBoxGeo(3.98, 2.56, 0.18), cedar);
    wallCore.position.y = 1.4;
    wallCore.castShadow = !isGhost;
    wallCore.receiveShadow = !isGhost;
    g.add(wallCore);

    const baseboard = new THREE.Mesh(scaledBoxGeo(4.02, 0.14, 0.23), trim);
    baseboard.position.y = 0.07;
    g.add(baseboard);

    const topBeam = new THREE.Mesh(scaledBoxGeo(4.02, 0.16, 0.24), trim);
    topBeam.position.y = 2.72;
    g.add(topBeam);
  } else if (pieceType === 'glassWall') {
    const sill = new THREE.Mesh(scaledBoxGeo(4.0, 0.36, 0.22), cedar);
    sill.position.y = 0.18;
    sill.castShadow = !isGhost;
    g.add(sill);

    const header = new THREE.Mesh(scaledBoxGeo(4.02, 0.2, 0.22), trim);
    header.position.y = 2.7;
    g.add(header);

    [-1.9, 0, 1.9].forEach((mx) => {
      const mullion = new THREE.Mesh(scaledBoxGeo(0.14, 2.34, 0.2), trim);
      mullion.position.set(mx, 1.48, 0);
      g.add(mullion);
    });

    const pane = new THREE.Mesh(scaledBoxGeo(3.76, 2.26, 0.06), glass);
    pane.position.y = 1.48;
    pane.renderOrder = isGhost ? 4 : 3;
    g.add(pane);
  } else if (pieceType === 'doorway') {
    [-1.475, 1.475].forEach((px) => {
      const jambPanel = new THREE.Mesh(scaledBoxGeo(1.05, 2.66, 0.18), cedar);
      jambPanel.position.set(px, 1.33, 0);
      jambPanel.castShadow = !isGhost;
      jambPanel.receiveShadow = !isGhost;
      g.add(jambPanel);
    });

    const lintel = new THREE.Mesh(scaledBoxGeo(4.02, 0.42, 0.24), trim);
    lintel.position.y = 2.59;
    lintel.castShadow = !isGhost;
    g.add(lintel);

    const glassTransom = new THREE.Mesh(scaledBoxGeo(1.88, 0.24, 0.08), glass);
    glassTransom.position.set(0, 2.26, 0);
    g.add(glassTransom);
  } else if (pieceType === 'slopedRoof') {
    const angle = Math.atan2(1.35, 4.4);
    const slopeLen = Math.hypot(4.4, 1.35) + 0.35;

    const roofPitchGroup = new THREE.Group();
    roofPitchGroup.position.set(0, 0.78, 0);
    roofPitchGroup.rotation.x = angle;

    const shinglePanel = new THREE.Mesh(scaledBoxGeo(4.35, 0.14, slopeLen), roof);
    shinglePanel.position.y = 0.08;
    shinglePanel.castShadow = !isGhost;
    shinglePanel.receiveShadow = !isGhost;
    roofPitchGroup.add(shinglePanel);

    const fasciaTrim = new THREE.Mesh(scaledBoxGeo(4.42, 0.1, slopeLen + 0.06), trim);
    fasciaTrim.position.y = 0.02;
    roofPitchGroup.add(fasciaTrim);

    [-1.6, 0, 1.6].forEach((rx) => {
      const rafter = new THREE.Mesh(scaledBoxGeo(0.14, 0.16, slopeLen - 0.1), cedar);
      rafter.position.set(rx, -0.09, 0);
      roofPitchGroup.add(rafter);
    });

    g.add(roofPitchGroup);
  } else if (pieceType === 'pillar') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.56, 12), cedar);
    shaft.position.y = 1.4;
    shaft.castShadow = !isGhost;
    g.add(shaft);

    const base = new THREE.Mesh(scaledBoxGeo(0.32, 0.14, 0.32), trim);
    base.position.y = 0.07;
    g.add(base);

    const cap = new THREE.Mesh(scaledBoxGeo(0.34, 0.14, 0.34), chrome);
    cap.position.y = 2.73;
    g.add(cap);
  } else if (pieceType === 'stairs') {
    const steps = 6;
    const stepH = 1.4 / steps;
    const stepD = 2.8 / steps;

    for (let i = 0; i < steps; i++) {
      const tread = new THREE.Mesh(scaledBoxGeo(2.26, 0.09, stepD + 0.06), cedar);
      tread.position.set(0, (i + 0.9) * stepH, 1.4 - (i + 0.5) * stepD);
      tread.castShadow = !isGhost;
      tread.receiveShadow = !isGhost;
      g.add(tread);
    }

    const stringerAngle = Math.atan2(1.4, 2.8);
    const stringerLen = Math.hypot(2.8, 1.4);
    [-1.12, 1.12].forEach((sx) => {
      const stringer = new THREE.Mesh(scaledBoxGeo(0.12, 0.18, stringerLen), trim);
      stringer.position.set(sx, 0.65, 0);
      stringer.rotation.x = stringerAngle;
      stringer.castShadow = !isGhost;
      g.add(stringer);

      // Sloped cedar handrail + aqua-glass balustrade + chrome stanchions
      const handrail = new THREE.Mesh(scaledBoxGeo(0.09, 0.07, stringerLen + 0.1), cedar);
      handrail.position.set(sx, 1.48, 0);
      handrail.rotation.x = stringerAngle;
      g.add(handrail);

      const glassBalustrade = new THREE.Mesh(scaledBoxGeo(0.04, 0.62, stringerLen - 0.18), glass);
      glassBalustrade.position.set(sx, 1.1, 0);
      glassBalustrade.rotation.x = stringerAngle;
      glassBalustrade.renderOrder = isGhost ? 4 : 3;
      g.add(glassBalustrade);

      [-1.15, 0, 1.15].forEach((sz) => {
        const postY = 0.72 + ((1.4 - sz) / 2.8) * 1.38 - 0.35;
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.78, 8), chrome);
        stanchion.position.set(sx, postY, sz);
        g.add(stanchion);
      });
    });
  } else if (pieceType === 'glassRail') {
    const glassPanel = new THREE.Mesh(scaledBoxGeo(3.84, 0.84, 0.05), glass);
    glassPanel.position.y = 0.48;
    glassPanel.renderOrder = isGhost ? 4 : 3;
    g.add(glassPanel);

    const handrail = new THREE.Mesh(scaledBoxGeo(4.02, 0.08, 0.14), cedar);
    handrail.position.y = 0.98;
    g.add(handrail);

    [-1.92, 0, 1.92].forEach((px) => {
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.96, 10), chrome);
      stanchion.position.set(px, 0.48, 0);
      g.add(stanchion);
    });
  } else if (pieceType === 'waterDock') {
    // 7 spaced sunlit cedar pier planks + perimeter ceramic stringer + twin buoyant pontoons + chrome cleats
    const slatCount = 7;
    const slatDepth = 3.96 / slatCount;
    for (let i = 0; i < slatCount; i++) {
      const slat = new THREE.Mesh(scaledBoxGeo(3.96, 0.11, slatDepth - 0.06), cedar);
      slat.position.set(0, 0.18, -1.98 + (i + 0.5) * slatDepth);
      slat.castShadow = !isGhost;
      slat.receiveShadow = !isGhost;
      g.add(slat);
    }

    [-1.88, 1.88].forEach((fx) => {
      const curb = new THREE.Mesh(scaledBoxGeo(0.18, 0.15, 4.02), trim);
      curb.position.set(fx, 0.14, 0);
      g.add(curb);
    });

    [-1.42, 1.42].forEach((px) => {
      const pontoon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.82, 12), roof);
      pontoon.rotation.x = Math.PI / 2;
      pontoon.position.set(px, -0.06, 0);
      g.add(pontoon);
    });

    [-1.72, 1.72].forEach((cx) => {
      const cleatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 8), chrome);
      cleatBase.position.set(cx, 0.28, 1.72);
      g.add(cleatBase);
    });
  } else if (pieceType === 'bubbleLamp') {
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.22, 16), trim);
    basePlinth.position.y = 0.11;
    basePlinth.castShadow = !isGhost;
    g.add(basePlinth);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.48, 14), trim);
    stem.position.y = 0.94;
    stem.castShadow = !isGhost;
    g.add(stem);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.14, 14), chrome);
    collar.position.y = 1.68;
    g.add(collar);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 16), glowOrb);
    orb.position.y = 1.98;
    g.add(orb);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.032, 10, 28), chrome);
    halo.position.y = 1.98;
    halo.rotation.x = Math.PI / 3;
    g.add(halo);
  } else if (pieceType === 'planterBox') {
    const trough = new THREE.Mesh(scaledBoxGeo(2.08, 0.44, 0.84), trim);
    trough.position.y = 0.22;
    trough.castShadow = !isGhost;
    trough.receiveShadow = !isGhost;
    g.add(trough);

    const lip = new THREE.Mesh(scaledBoxGeo(2.18, 0.08, 0.92), cedar);
    lip.position.y = 0.46;
    g.add(lip);

    const mossBed = new THREE.Mesh(scaledBoxGeo(1.94, 0.14, 0.72), foliage);
    mossBed.position.y = 0.48;
    g.add(mossBed);

    for (let i = 0; i < 6; i++) {
      const fx = -0.75 + i * 0.3;
      const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.24 + (i % 2) * 0.06, 10, 8), foliage);
      shrub.scale.set(1.1, 0.95, 0.95);
      shrub.position.set(fx, 0.64, (i % 2 === 0 ? 1 : -1) * 0.08);
      g.add(shrub);

      if (i % 2 === 0) {
        const bloom = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.04, 0.06, 6), trim);
        bloom.position.set(fx, 0.86, 0.06);
        g.add(bloom);
      }
    }
  } else if (pieceType === 'glassArch') {
    [-1.82, 1.82].forEach((px) => {
      const baseFoot = new THREE.Mesh(scaledBoxGeo(0.42, 0.14, 0.92), chrome);
      baseFoot.position.set(px, 0.07, 0);
      g.add(baseFoot);

      const post = new THREE.Mesh(scaledBoxGeo(0.28, 2.25, 0.72), trim);
      post.position.set(px, 1.24, 0);
      post.castShadow = !isGhost;
      g.add(post);

      const capPlate = new THREE.Mesh(scaledBoxGeo(0.36, 0.12, 0.84), cedar);
      capPlate.position.set(px, 2.38, 0);
      g.add(capPlate);
    });

    const archShape = new THREE.Shape();
    archShape.absarc(0, 0, 1.96, 0, Math.PI, false);
    archShape.absarc(0, 0, 1.84, Math.PI, 0, true);
    archShape.closePath();
    const archCanopyGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 1.18,
      bevelEnabled: false,
      curveSegments: 24,
    });
    archCanopyGeo.translate(0, 0, -0.59);
    const canopy = new THREE.Mesh(archCanopyGeo, glass);
    canopy.position.set(0, 2.36, 0);
    canopy.renderOrder = isGhost ? 4 : 3;
    g.add(canopy);

    [-0.56, 0.56].forEach((rz) => {
      const archRib = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.08, 10, 32, Math.PI), chrome);
      archRib.position.set(0, 2.36, rz);
      g.add(archRib);
    });
  }

  return g;
}

export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}

export function syncPlacedPieceMesh(group: THREE.Group, piece: PlacedBuildPiece): void {
  group.position.set(piece.x, piece.y, piece.z);
  group.rotation.y = piece.rotY;
  group.userData.pieceId = piece.id;
  group.traverse((child) => {
    child.userData.pieceId = piece.id;
  });
}
