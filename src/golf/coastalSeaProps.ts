import {
  AbstractMesh,
  Color3,
  DynamicTexture,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';

export interface CoastalRockFootprint {
  x: number;
  z: number;
  radius: number;
  topY: number;
}

export interface CoastalSeaSceneryRig {
  rockFootprints: CoastalRockFootprint[];
  updateHorizonColor: (col: Color3) => void;
  dispose: () => void;
}

/**
 * Generates artistic clusters of faceted low-poly grey alpine sea rocks along the outer coastline
 * & back mountain shores (using 2 ultra-fast GPU ThinInstance meshes = 2 draw calls total!),
 * PLUS a subtle dreamy soft-blur atmospheric sea-mist horizon band around the distant sea mountains!
 */
export function createCoastalSeaScenery(
  scene: Scene,
  teePos: Vector3,
  pinPos: Vector3,
  waterLevelY: number,
  sampleLandHeightY: (x: number, z: number) => number | null,
): CoastalSeaSceneryRig {
  // Compute course forward/right frame so coastal rocks frame the scenic outer bay & back sea mountains
  // without EVER encroaching on the playable tee -> green corridor!
  const toPin = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const fwd = toPin.lengthSquared() > 1 ? toPin.normalize() : new Vector3(0, 0, -1);
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();
  const midCourse = Vector3.Lerp(teePos, pinPos, 0.55);

  // Deterministic pseudo-random helper so rock clusters look hand-placed & identical every run!
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Curated scenic coastal sea-rock cluster anchors (flanking the bay left/right, around the green island sea,
  // and scattered gracefully along the distant sea-mountain coastline!)
  const clusterSpecs: Array<{ fDist: number; rDist: number; count: number; baseScale: number; spread: number }> = [
    // Left outer coastline & cove
    { fDist: 38, rDist: -54, count: 4, baseScale: 3.4, spread: 10 },
    { fDist: 78, rDist: -68, count: 5, baseScale: 4.5, spread: 14 },
    { fDist: 126, rDist: -62, count: 4, baseScale: 5.2, spread: 15 },
    { fDist: 168, rDist: -84, count: 5, baseScale: 6.4, spread: 20 },
    // Right outer coastline & sea stacks
    { fDist: 44, rDist: 56, count: 4, baseScale: 3.2, spread: 10 },
    { fDist: 92, rDist: 64, count: 5, baseScale: 4.6, spread: 14 },
    { fDist: 138, rDist: 72, count: 4, baseScale: 5.4, spread: 16 },
    { fDist: 180, rDist: 92, count: 5, baseScale: 6.8, spread: 22 },
    // Back sea coastline framing the distant mountains behind the island green!
    { fDist: 162, rDist: -26, count: 4, baseScale: 5.0, spread: 16 },
    { fDist: 174, rDist: 28, count: 4, baseScale: 5.2, spread: 16 },
    { fDist: 215, rDist: -58, count: 5, baseScale: 7.4, spread: 24 },
    { fDist: 228, rDist: 12, count: 4, baseScale: 6.8, spread: 22 },
    { fDist: 218, rDist: 62, count: 5, baseScale: 7.2, spread: 24 },
  ];

  // Build 2 sculpted faceted low-poly grey rock templates matching the Blender rock aesthetic
  const buildFacetedRock = (name: string, hex: string, rough: number): Mesh => {
    const rock = MeshBuilder.CreatePolyhedron(name, { type: 1, size: 1.0 }, scene);
    rock.convertToFlatShadedMesh();
    const mat = new PBRMaterial(`${name}Mat`, scene);
    mat.albedoColor = Color3.FromHexString(hex);
    mat.metallic = 0.04;
    mat.roughness = rough;
    mat.specularIntensity = 0.22;
    mat.environmentIntensity = 0.4;
    rock.material = mat;
    rock.isPickable = false;
    rock.receiveShadows = true;
    // Strict camera frustum culling so off-screen coastal rock batches cost ZERO GPU work!
    rock.alwaysSelectAsActiveMesh = false;
    rock.cullingStrategy = AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY;
    return rock;
  };

  const darkRockMaster = buildFacetedRock('wallaceCoastalSeaRockDark', '#5c6670', 0.88);
  const lightRockMaster = buildFacetedRock('wallaceCoastalSeaRockLight', '#7e8894', 0.85);

  const darkMats: number[] = [];
  const lightMats: number[] = [];
  const rockFootprints: CoastalRockFootprint[] = [];

  for (const cl of clusterSpecs) {
    const cPos = teePos.add(fwd.scale(cl.fDist)).add(right.scale(cl.rDist));
    for (let i = 0; i < cl.count; i++) {
      const ang = rand() * Math.PI * 2;
      const radOff = i === 0 ? 0 : (0.35 + rand() * 0.65) * cl.spread;
      const rx = cPos.x + Math.cos(ang) * radOff;
      const rz = cPos.z + Math.sin(ang) * radOff;

      // Keep strictly in open water / outer coastline (never place on tee, fairway, or putting green!)
      const landY = sampleLandHeightY(rx, rz);
      if (landY !== null && landY > waterLevelY + 1.2) continue;

      const sBase = cl.baseScale * (i === 0 ? 1.15 : 0.45 + rand() * 0.68);
      const sx = sBase * (0.85 + rand() * 0.55);
      const sy = sBase * (0.52 + rand() * 0.48);
      const sz = sBase * (0.85 + rand() * 0.55);
      // Nestle rock firmly partially submerged into the sea waterline so concentric foam wraps around it!
      const ry = waterLevelY + sy * 0.16;

      const q = Quaternion.RotationYawPitchRoll(
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.35,
        (rand() - 0.5) * 0.35,
      );
      const m = Matrix.Compose(new Vector3(sx, sy, sz), q, new Vector3(rx, ry, rz));
      const arr = m.asArray();
      const targetArr = rand() < 0.58 ? darkMats : lightMats;
      for (let k = 0; k < 16; k++) targetArr.push(arr[k]);

      rockFootprints.push({
        x: rx,
        z: rz,
        radius: Math.max(sx, sz) * 0.92,
        topY: ry + sy * 0.85,
      });
    }
  }

  if (darkMats.length > 0) {
    darkRockMaster.thinInstanceSetBuffer('matrix', new Float32Array(darkMats), 16, true);
    darkRockMaster.thinInstanceRefreshBoundingInfo(true, true);
    darkRockMaster.freezeWorldMatrix();
    darkRockMaster.doNotSyncBoundingInfo = true;
  } else {
    darkRockMaster.isVisible = false;
  }
  if (lightMats.length > 0) {
    lightRockMaster.thinInstanceSetBuffer('matrix', new Float32Array(lightMats), 16, true);
    lightRockMaster.thinInstanceRefreshBoundingInfo(true, true);
    lightRockMaster.freezeWorldMatrix();
    lightRockMaster.doNotSyncBoundingInfo = true;
  } else {
    lightRockMaster.isVisible = false;
  }

  // === DREAMY SOFT ATMOSPHERIC HORIZON MIST VEIL RING BY THE BACK SEA MOUNTAINS (0.01ms GPU cost!) ===
  // Soft vertical-feathered translucent ribbon wrapping the distant sea horizon so the back sea mountains
  // sit inside a gentle cinematic soft-blur haze without any expensive full-screen DoF pass!
  const mistTex = new DynamicTexture('wallaceHorizonMistTex', { width: 64, height: 256 }, scene, true);
  const mCtx = mistTex.getContext();
  mCtx.clearRect(0, 0, 64, 256);
  const vGrad = mCtx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  vGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.22)');
  vGrad.addColorStop(0.56, 'rgba(255, 255, 255, 0.54)');
  vGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.36)');
  vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  mCtx.fillStyle = vGrad;
  mCtx.fillRect(0, 0, 64, 256);
  mistTex.hasAlpha = true;
  mistTex.update();

  const mistMat = new StandardMaterial('wallaceHorizonMistMat', scene);
  mistMat.diffuseTexture = mistTex;
  mistMat.opacityTexture = mistTex;
  mistMat.useAlphaFromDiffuseTexture = true;
  mistMat.emissiveColor = Color3.FromHexString('#dce9f4');
  mistMat.diffuseColor = Color3.Black();
  mistMat.specularColor = Color3.Black();
  mistMat.disableLighting = true;
  mistMat.disableDepthWrite = true;
  mistMat.backFaceCulling = false;
  mistMat.alpha = 0.52;

  // Inner soft mist veil drifting gently near the back sea-mountain base (~250m radius)
  const nearMistRing = MeshBuilder.CreateCylinder(
    'wallaceMountainMistVeilNear',
    { diameter: 520, height: 58, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE, hasRings: false },
    scene,
  );
  // Open-ended cylinder (remove caps by scaling? Better: CreateTube or open cylinder via enclose=false!
  // In Babylon CreateCylinder, enclose=false is not a cap remover — CreateCylinder with cap: Mesh.NO_CAP removes top & bottom caps!)
  nearMistRing.dispose();

  const mountainMistVeil = MeshBuilder.CreateCylinder(
    'wallaceMountainMistVeil',
    { diameter: 540, height: 64, tessellation: 40, cap: Mesh.NO_CAP },
    scene,
  );
  mountainMistVeil.position.set(midCourse.x, waterLevelY + 22, midCourse.z);
  mountainMistVeil.material = mistMat;
  mountainMistVeil.isPickable = false;
  mountainMistVeil.applyFog = false;
  mountainMistVeil.freezeWorldMatrix();

  const farHorizonVeil = MeshBuilder.CreateCylinder(
    'wallaceFarHorizonSoftBlurVeil',
    { diameter: 1120, height: 145, tessellation: 40, cap: Mesh.NO_CAP },
    scene,
  );
  farHorizonVeil.position.set(midCourse.x, waterLevelY + 46, midCourse.z);
  farHorizonVeil.material = mistMat;
  farHorizonVeil.isPickable = false;
  farHorizonVeil.applyFog = false;
  farHorizonVeil.freezeWorldMatrix();

  return {
    rockFootprints,
    updateHorizonColor: (col: Color3) => {
      mistMat.emissiveColor.copyFrom(col);
    },
    dispose: () => {
      mountainMistVeil.dispose();
      farHorizonVeil.dispose();
      mistMat.dispose();
      mistTex.dispose();
      darkRockMaster.material?.dispose();
      darkRockMaster.dispose();
      lightRockMaster.material?.dispose();
      lightRockMaster.dispose();
    },
  };
}
