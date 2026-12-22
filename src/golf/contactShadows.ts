import {
  AbstractMesh,
  Color3,
  DynamicTexture,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { TerrainSample } from './golfPhysics';

export interface StaticContactShadowTarget {
  x: number;
  z: number;
  refY: number;
  radiusX: number;
  radiusZ: number;
  yawRad?: number;
  opacity?: number;
}

/**
 * Ultra-optimized AAA Contact Shadow & Grounded Ambient Occlusion System:
 * - Uses ONE shared soft procedural radial AO texture + GPU ThinInstances (1 single draw call!)
 *   for ALL trees, bushes, boulders, rocks, stumps, logs, fences, HOLE 7 sign, and flagstick.
 * - Provides dedicated slope-conforming contact AO shadows right under the Golfer's shoes
 *   and a height-reactive contact shadow beneath the live Golf Ball (effortless height readability!).
 */
export class ContactShadowSystem {
  private aoTex: DynamicTexture;
  private staticMat: StandardMaterial;
  private staticMasterMesh: Mesh;
  private golferShadowRoot: TransformNode;
  private golferShoeShadowLeft: Mesh;
  private golferShoeShadowRight: Mesh;
  private golferStanceShadow: Mesh;
  private ballContactShadow: Mesh;
  private ballShadowMat: StandardMaterial;
  private golferMat: StandardMaterial;
  private golferStanceMat: StandardMaterial;
  // Reusable zero-GC scratch vectors/quaternions for per-frame contact shadow updates
  private readonly scratchUp = new Vector3(0, 1, 0);
  private readonly scratchNorm = new Vector3(0, 1, 0);
  private readonly scratchAxis = new Vector3();
  private readonly scratchSlopeQ = new Quaternion();
  private readonly scratchYawQ = new Quaternion();
  private readonly scratchOutQ = new Quaternion();

  constructor(scene: Scene) {

    // 1. Crisp 128x128 smooth multi-falloff contact AO texture (tight dark core + silky feather!)
    this.aoTex = new DynamicTexture('wallaceContactAoTex', 128, scene, true);
    const ctx = this.aoTex.getContext();
    ctx.clearRect(0, 0, 128, 128);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(6, 16, 6, 0.88)');
    grad.addColorStop(0.28, 'rgba(8, 20, 8, 0.72)');
    grad.addColorStop(0.58, 'rgba(10, 24, 10, 0.34)');
    grad.addColorStop(0.84, 'rgba(12, 26, 12, 0.08)');
    grad.addColorStop(1.0, 'rgba(12, 26, 12, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    this.aoTex.hasAlpha = true;
    this.aoTex.update();

    const createShadowMat = (name: string, alpha: number) => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseTexture = this.aoTex;
      mat.useAlphaFromDiffuseTexture = true;
      mat.diffuseColor = Color3.FromHexString('#091708');
      mat.emissiveColor = Color3.FromHexString('#050d04');
      mat.specularColor = Color3.Black();
      mat.disableLighting = true;
      mat.alpha = alpha;
      mat.backFaceCulling = true;
      mat.disableDepthWrite = true;
      mat.zOffset = -2.5;
      return mat;
    };

    // 2. Single Thin-Instanced Master Quad for ALL static scene prop contact shadows (1 GPU draw call!)
    this.staticMat = createShadowMat('wallaceStaticContactAoMat', 0.62);
    this.staticMasterMesh = MeshBuilder.CreateGround(
      'wallaceStaticContactShadows',
      { width: 2, height: 2, subdivisions: 1 },
      scene,
    );
    this.staticMasterMesh.material = this.staticMat;
    this.staticMasterMesh.isPickable = false;
    this.staticMasterMesh.receiveShadows = false;
    this.staticMasterMesh.isVisible = false;
    this.staticMasterMesh.alwaysSelectAsActiveMesh = true;

    // 3. Dedicated Crisp Grounded Contact Shadows under Golfer's Shoes + Soft Stance Occlusion
    this.golferMat = createShadowMat('wallaceGolferContactAoMat', 0.78);
    this.golferShadowRoot = new TransformNode('golferContactShadowRoot', scene);

    this.golferStanceShadow = MeshBuilder.CreateGround(
      'golferStanceAo',
      { width: 1.05, height: 0.72, subdivisions: 1 },
      scene,
    );
    this.golferStanceMat = createShadowMat('wallaceGolferStanceAoMat', 0.36);
    this.golferStanceShadow.material = this.golferStanceMat;
    this.golferStanceShadow.position.set(0, 0.012, 0);
    this.golferStanceShadow.isPickable = false;
    this.golferStanceShadow.parent = this.golferShadowRoot;

    this.golferShoeShadowLeft = MeshBuilder.CreateGround(
      'golferShoeAoLeft',
      { width: 0.32, height: 0.44, subdivisions: 1 },
      scene,
    );
    this.golferShoeShadowLeft.material = this.golferMat;
    this.golferShoeShadowLeft.position.set(0.02, 0.016, -0.22);
    this.golferShoeShadowLeft.isPickable = false;
    this.golferShoeShadowLeft.parent = this.golferShadowRoot;

    this.golferShoeShadowRight = MeshBuilder.CreateGround(
      'golferShoeAoRight',
      { width: 0.32, height: 0.44, subdivisions: 1 },
      scene,
    );
    this.golferShoeShadowRight.material = this.golferMat;
    this.golferShoeShadowRight.position.set(0.02, 0.016, 0.22);
    this.golferShoeShadowRight.isPickable = false;
    this.golferShoeShadowRight.parent = this.golferShadowRoot;

    // 4. Live Height-Reactive Golf Ball Ground Contact Shadow (gives crisp grounded feel on green/tee/fairway!)
    this.ballShadowMat = createShadowMat('wallaceBallContactAoMat', 0.74);
    this.ballContactShadow = MeshBuilder.CreateGround(
      'golfBallContactAo',
      { width: 0.13, height: 0.13, subdivisions: 1 },
      scene,
    );
    this.ballContactShadow.material = this.ballShadowMat;
    this.ballContactShadow.isPickable = false;
    this.ballContactShadow.isVisible = true;
  }

  /**
   * Builds ONE GPU ThinInstance buffer placing slope-conforming contact AO shadows beneath every
   * tree, bush, boulder, rock, stump, fence, log, HOLE 7 letter, and flagstick on the course!
   */
  public bakeStaticSceneContacts(
    meshes: AbstractMesh[],
    sampleTerrain: (x: number, z: number, refY?: number) => TerrainSample,
    extraTargets?: Array<{ x: number; z: number; refY: number; radius: number }>,
  ): void {
    const targets: StaticContactShadowTarget[] = [];
    const seenPositions: Array<{ x: number; z: number; r: number }> = [];

    const addIfUnique = (t: StaticContactShadowTarget) => {
      const avgR = (t.radiusX + t.radiusZ) * 0.5;
      for (let i = 0; i < seenPositions.length; i++) {
        const s = seenPositions[i];
        const dx = s.x - t.x;
        const dz = s.z - t.z;
        const minSep = Math.min(s.r, avgR) * 0.42;
        if (dx * dx + dz * dz < minSep * minSep) {
          return;
        }
      }
      seenPositions.push({ x: t.x, z: t.z, r: avgR });
      targets.push(t);
    };

    for (const mesh of meshes) {
      if (!mesh.isVisible || !mesh.isEnabled() || mesh.getTotalVertices() <= 0) continue;
      const lower = mesh.name.toLowerCase();
      const matLower = (mesh.material?.name ?? '').toLowerCase();

      // Skip terrain, water, clouds, mountains, golfer, UI/FX, and bridge
      if (
        lower.startsWith('hole_geo_main') ||
        lower.includes('water') ||
        lower.includes('cloud') ||
        lower.includes('mountain') ||
        lower.includes('overlay') ||
        lower.includes('golf_game_with_characters') ||
        lower.includes('man_low') ||
        lower.includes('mixamo') ||
        lower.includes('golfclub') ||
        lower.includes('sphere') ||
        lower === 'circle' ||
        lower.startsWith('circle.') ||
        lower.includes('bridge') ||
        mesh.skeleton
      ) {
        continue;
      }

      mesh.computeWorldMatrix(true);
      const bb = mesh.getBoundingInfo().boundingBox;
      const sizeX = bb.maximumWorld.x - bb.minimumWorld.x;
      const sizeZ = bb.maximumWorld.z - bb.minimumWorld.z;
      const sizeY = bb.maximumWorld.y - bb.minimumWorld.y;
      const cx = bb.centerWorld.x;
      const cz = bb.centerWorld.z;
      const minY = bb.minimumWorld.y;

      // Skip gigantic merged background groups or microscopic fragments
      if (sizeX > 26 || sizeZ > 26 || (sizeX < 0.08 && sizeZ < 0.08)) continue;

      const isTree =
        matLower.includes('material.014') ||
        matLower.includes('material.013') ||
        matLower.includes('material.011') ||
        matLower.includes('material.012') ||
        matLower.includes('material.016') ||
        matLower.includes('chioma') ||
        matLower.includes('tree') ||
        matLower.includes('material.004') ||
        matLower.includes('material.003');
      const isBush =
        matLower.includes('material.027') ||
        matLower.includes('material.033') ||
        matLower.includes('material.052');
      const isRock =
        lower.includes('rock') ||
        lower.startsWith('object_104') ||
        lower.startsWith('object_106') ||
        lower === 'object_108' ||
        lower === 'object_110' ||
        lower.startsWith('object_112') ||
        matLower.includes('material.028') ||
        matLower.includes('material.024') ||
        matLower.includes('material.025') ||
        matLower.includes('material.029') ||
        matLower.includes('material.030');
      const isSign = lower.startsWith('text');
      const isLog = lower.includes('log_low') || matLower.includes('material.001') || matLower.includes('material.081');
      const isStump = matLower.includes('material.005');
      const isFlag = lower.includes('gc flag') || lower.includes('flag');

      if (isLog && lower.includes('log_low')) {
        // Two separate tee marker logs sit inside one merged mesh: add crisp contact shadows for BOTH!
        const leftX = bb.minimumWorld.x + sizeX * 0.12;
        const rightX = bb.maximumWorld.x - sizeX * 0.12;
        addIfUnique({ x: leftX, z: cz, refY: minY + 4, radiusX: 0.62, radiusZ: 0.48 });
        addIfUnique({ x: rightX, z: cz, refY: minY + 4, radiusX: 0.62, radiusZ: 0.48 });
        continue;
      }

      if (isSign) {
        // Crisp elongated base contact AO beneath the glossy HOLE 7 letters!
        const rX = Math.max(0.55, sizeX * 0.56);
        const rZ = Math.max(0.55, sizeZ * 0.56);
        addIfUnique({ x: cx, z: cz, refY: minY + 4, radiusX: rX, radiusZ: rZ });
        continue;
      }

      if (isFlag) {
        addIfUnique({ x: cx, z: cz, refY: minY + 4, radiusX: 0.24, radiusZ: 0.24 });
        continue;
      }

      if (isTree) {
        // Tight rich ambient occlusion right under tree trunk & lower canopy footprint!
        const r = Math.max(0.85, Math.min(4.2, Math.max(sizeX, sizeZ) * 0.46));
        addIfUnique({ x: cx, z: cz, refY: minY + Math.min(4, sizeY * 0.5) + 3, radiusX: r, radiusZ: r });
        continue;
      }

      if (isBush || isStump) {
        const rX = Math.max(0.45, Math.min(2.6, sizeX * 0.58));
        const rZ = Math.max(0.45, Math.min(2.6, sizeZ * 0.58));
        addIfUnique({ x: cx, z: cz, refY: minY + 4, radiusX: rX, radiusZ: rZ });
        continue;
      }

      if (isRock) {
        const rX = Math.max(0.55, Math.min(5.2, sizeX * 0.56));
        const rZ = Math.max(0.55, Math.min(5.2, sizeZ * 0.56));
        addIfUnique({ x: cx, z: cz, refY: minY + 5, radiusX: rX, radiusZ: rZ });
        continue;
      }

      // General small grounded props (wooden posts, birdhouse bases, logs, etc.)
      if (sizeY < 6 && sizeX < 8 && sizeZ < 8) {
        const rX = Math.max(0.35, sizeX * 0.52);
        const rZ = Math.max(0.35, sizeZ * 0.52);
        addIfUnique({ x: cx, z: cz, refY: minY + 4, radiusX: rX, radiusZ: rZ });
      }
    }

    if (extraTargets && extraTargets.length > 0) {
      for (const et of extraTargets) {
        addIfUnique({ x: et.x, z: et.z, refY: et.refY + 4.0, radiusX: et.radius, radiusZ: et.radius });
      }
    }

    const matrices: number[] = [];
    const up = Vector3.Up();

    for (const t of targets) {
      const g = sampleTerrain(t.x, t.z, t.refY);
      // NEVER place a grounded contact AO disc on water OR on top of a rock/boulder!
      if (!g.hit || g.surface === 'water' || g.surface === 'rock') continue;

      const n = g.normal.lengthSquared() > 0.1 ? g.normal.clone().normalize() : up;
      // Compute minimal quaternion aligning +Y ground quad cleanly onto the exact terrain slope normal!
      const dot = Math.max(-1, Math.min(1, Vector3.Dot(up, n)));
      let slopeQ = Quaternion.Identity();
      if (dot < 0.9999) {
        const axis = Vector3.Cross(up, n);
        if (axis.lengthSquared() > 1e-6) {
          axis.normalize();
          slopeQ = Quaternion.RotationAxis(axis, Math.acos(dot));
        }
      }
      if (t.yawRad) {
        const yawQ = Quaternion.RotationAxis(up, t.yawRad);
        slopeQ = slopeQ.multiply(yawQ);
      }

      // Lift slightly along terrain normal (2.2cm) so zero Z-fighting on sloped hillsides!
      const pos = new Vector3(t.x + n.x * 0.022, g.y + n.y * 0.022, t.z + n.z * 0.022);
      const scale = new Vector3(t.radiusX, 1, t.radiusZ);
      const mat = Matrix.Compose(scale, slopeQ, pos);
      const arr = mat.asArray();
      for (let k = 0; k < 16; k++) matrices.push(arr[k]);
    }

    if (matrices.length > 0) {
      this.staticMasterMesh.thinInstanceSetBuffer('matrix', new Float32Array(matrices), 16, true);
      this.staticMasterMesh.isVisible = true;
      this.staticMasterMesh.freezeWorldMatrix();
    } else {
      this.staticMasterMesh.isVisible = false;
    }
  }

  /**
   * Aligns the golfer's twin shoe contact AO pads + soft stance AO directly underneath
   * his exact stance world position & terrain slope normal!
   */
  public updateGolferContactShadow(
    footWorldX: number,
    footGroundY: number,
    footWorldZ: number,
    aimYawRad: number,
    slopeNormal: Vector3,
    visible = true,
  ): void {
    this.golferShadowRoot.setEnabled(visible);
    if (!visible || !Number.isFinite(footWorldX) || !Number.isFinite(footGroundY) || !Number.isFinite(footWorldZ)) {
      return;
    }

    const up = this.scratchUp;
    const n = this.scratchNorm;
    if (slopeNormal.lengthSquared() > 0.1) {
      n.copyFrom(slopeNormal).normalize();
    } else {
      n.set(0, 1, 0);
    }
    const dot = Math.max(-1, Math.min(1, Vector3.Dot(up, n)));
    this.scratchSlopeQ.set(0, 0, 0, 1);
    if (dot < 0.9999) {
      Vector3.CrossToRef(up, n, this.scratchAxis);
      if (this.scratchAxis.lengthSquared() > 1e-6) {
        this.scratchAxis.normalize();
        Quaternion.RotationAxisToRef(this.scratchAxis, Math.acos(dot), this.scratchSlopeQ);
      }
    }
    Quaternion.RotationAxisToRef(up, aimYawRad, this.scratchYawQ);
    this.scratchSlopeQ.multiplyToRef(this.scratchYawQ, this.scratchOutQ);
    if (!this.golferShadowRoot.rotationQuaternion) {
      this.golferShadowRoot.rotationQuaternion = this.scratchOutQ.clone();
    } else {
      this.golferShadowRoot.rotationQuaternion.copyFrom(this.scratchOutQ);
    }
    this.golferShadowRoot.position.set(
      footWorldX + n.x * 0.015,
      footGroundY + n.y * 0.015,
      footWorldZ + n.z * 0.015,
    );
  }

  /**
   * Updates the crisp height-reactive contact shadow directly under the live golf ball:
   * razor-tight dark dot when resting on tee/green/rough, softly expanding & fading as the ball launches!
   */
  public updateBallContactShadow(
    ballPos: Vector3,
    groundY: number,
    groundNormal: Vector3,
    visible: boolean,
  ): void {
    if (!visible || !Number.isFinite(groundY) || !Number.isFinite(ballPos.x) || !Number.isFinite(ballPos.y) || !Number.isFinite(ballPos.z)) {
      this.ballContactShadow.isVisible = false;
      return;
    }
    const heightAbove = Math.max(0, ballPos.y - groundY);
    if (heightAbove > 6.5) {
      this.ballContactShadow.isVisible = false;
      return;
    }
    this.ballContactShadow.isVisible = true;
    const hNorm = Math.min(1, heightAbove / 6.5);
    const scale = 1.0 + hNorm * 3.8;
    this.ballShadowMat.alpha = 0.78 * Math.pow(1 - hNorm, 1.85);

    const up = this.scratchUp;
    const n = this.scratchNorm;
    if (groundNormal.lengthSquared() > 0.1) {
      n.copyFrom(groundNormal).normalize();
    } else {
      n.set(0, 1, 0);
    }
    const dot = Math.max(-1, Math.min(1, Vector3.Dot(up, n)));
    this.scratchSlopeQ.set(0, 0, 0, 1);
    if (dot < 0.9999) {
      Vector3.CrossToRef(up, n, this.scratchAxis);
      if (this.scratchAxis.lengthSquared() > 1e-6) {
        this.scratchAxis.normalize();
        Quaternion.RotationAxisToRef(this.scratchAxis, Math.acos(dot), this.scratchSlopeQ);
      }
    }
    if (!this.ballContactShadow.rotationQuaternion) {
      this.ballContactShadow.rotationQuaternion = this.scratchSlopeQ.clone();
    } else {
      this.ballContactShadow.rotationQuaternion.copyFrom(this.scratchSlopeQ);
    }
    this.ballContactShadow.scaling.set(scale, 1, scale);
    this.ballContactShadow.position.set(
      ballPos.x + n.x * 0.014,
      groundY + n.y * 0.014,
      ballPos.z + n.z * 0.014,
    );
  }

  public dispose(): void {
    this.ballContactShadow.dispose();
    this.ballShadowMat.dispose();
    this.golferShoeShadowLeft.dispose();
    this.golferShoeShadowRight.dispose();
    this.golferStanceShadow.dispose();
    this.golferShadowRoot.dispose();
    this.golferMat.dispose();
    this.golferStanceMat.dispose();
    this.staticMasterMesh.dispose();
    this.staticMat.dispose();
    this.aoTex.dispose();
  }
}
