import {
  Color3,
  MeshBuilder,
  PBRMaterial,
  Scene,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { BALL_RADIUS_M, type TerrainSampler } from './golfPhysics';

interface FlyingPiece {
  node: TransformNode;
  vel: Vector3;
  angVel: Vector3;
  active: boolean;
  bounces: number;
}

export interface FlyingGolfTeeRig {
  /** Seats an intact wooden golf tee cleanly beneath the ball on the tee box (hides on non-tee lies). */
  placeOnTee: (ballPos: Vector3, groundY: number, isTeeLie: boolean) => void;
  /** Launches the wooden tee into a randomized tumbling arc (sometimes snapping into 2 flying pieces!) */
  launchFromImpact: (aimDirXZ: Vector3, cameraPos: Vector3, power01: number) => void;
  /** Steps airborne tee physics & ground bounces (0 work when seated/idle). */
  update: (dt: number, sampleTerrain: TerrainSampler) => void;
  dispose: () => void;
}

/**
 * Lightweight (~90 triangles, 1 material) sculpted wooden golf tee that sits under the ball on tee boxes
 * and pops dynamically into the air across the camera's pass when struck — with randomized tumbling arcs
 * and ~35% chance to snap dramatically into 2 spinning halves!
 */
export function createFlyingGolfTee(scene: Scene): FlyingGolfTeeRig {
  const root = new TransformNode('wallaceFlyingGolfTeeRoot', scene);

  // Classic crisp tournament birch-white painted wooden tee with subtle warm satin sheen
  const woodMat = new PBRMaterial('wallaceGolfTeeWoodMat', scene);
  woodMat.albedoColor = Color3.FromHexString('#fff6df');
  woodMat.metallic = 0.02;
  woodMat.roughness = 0.36;

  const stripeMat = new PBRMaterial('wallaceGolfTeeStripeMat', scene);
  stripeMat.albedoColor = Color3.FromHexString('#e5382e');
  stripeMat.metallic = 0.04;
  stripeMat.roughness = 0.32;

  // Slightly heroic arcade scale (~1.65x real-life 70mm tee = ~11.5cm) so it reads clearly tumbling past the camera!
  // Split cleanly at local y = 0.0 into TOP CUP PIECE & BOTTOM PEG PIECE!
  const topPivot = new TransformNode('wallaceTeeTopHalf', scene);
  topPivot.parent = root;

  const upperShaft = MeshBuilder.CreateCylinder(
    'wallaceTeeUpperShaft',
    { height: 0.044, diameterTop: 0.014, diameterBottom: 0.011, tessellation: 10 },
    scene,
  );
  upperShaft.position.set(0, 0.022, 0);
  upperShaft.material = woodMat;
  upperShaft.isPickable = false;
  upperShaft.parent = topPivot;

  const redBand = MeshBuilder.CreateCylinder(
    'wallaceTeeStripeBand',
    { height: 0.011, diameterTop: 0.0145, diameterBottom: 0.0135, tessellation: 10 },
    scene,
  );
  redBand.position.set(0, 0.032, 0);
  redBand.material = stripeMat;
  redBand.isPickable = false;
  redBand.parent = topPivot;

  const cupHead = MeshBuilder.CreateCylinder(
    'wallaceTeeCupHead',
    { height: 0.018, diameterTop: 0.032, diameterBottom: 0.014, tessellation: 12 },
    scene,
  );
  cupHead.position.set(0, 0.052, 0);
  cupHead.material = woodMat;
  cupHead.isPickable = false;
  cupHead.parent = topPivot;

  const bottomPivot = new TransformNode('wallaceTeeBottomHalf', scene);
  bottomPivot.parent = root;

  const lowerPeg = MeshBuilder.CreateCylinder(
    'wallaceTeeLowerPeg',
    { height: 0.058, diameterTop: 0.011, diameterBottom: 0.002, tessellation: 10 },
    scene,
  );
  lowerPeg.position.set(0, -0.029, 0);
  lowerPeg.material = woodMat;
  lowerPeg.isPickable = false;
  lowerPeg.parent = bottomPivot;

  // Intact assembly pivot (used when tee flies whole without snapping!)
  const intactPivot = new TransformNode('wallaceTeeIntactPivot', scene);
  intactPivot.parent = root;

  let isVisibleOnCourse = false;
  let isBroken = false;
  let intactPiece: FlyingPiece = {
    node: intactPivot,
    vel: Vector3.Zero(),
    angVel: Vector3.Zero(),
    active: false,
    bounces: 0,
  };
  let topPiece: FlyingPiece = {
    node: topPivot,
    vel: Vector3.Zero(),
    angVel: Vector3.Zero(),
    active: false,
    bounces: 0,
  };
  let bottomPiece: FlyingPiece = {
    node: bottomPivot,
    vel: Vector3.Zero(),
    angVel: Vector3.Zero(),
    active: false,
    bounces: 0,
  };

  const setEnabled = (en: boolean) => {
    isVisibleOnCourse = en;
    root.setEnabled(en);
  };
  setEnabled(false);

  const placeOnTee = (ballPos: Vector3, groundY: number, isTeeLie: boolean) => {
    intactPiece.active = false;
    topPiece.active = false;
    bottomPiece.active = false;
    isBroken = false;

    if (!isTeeLie) {
      setEnabled(false);
      return;
    }

    // Re-attach both halves cleanly onto intactPivot so the seated tee is 100% seamless!
    topPivot.parent = intactPivot;
    bottomPivot.parent = intactPivot;
    topPivot.position.set(0, 0, 0);
    topPivot.rotation.set(0, 0, 0);
    bottomPivot.position.set(0, 0, 0);
    bottomPivot.rotation.set(0, 0, 0);

    // Seat cup rim cleanly touching the underside of the golf ball with peg embedded into the turf
    const teeMidY = Math.max(groundY + 0.015, ballPos.y - BALL_RADIUS_M - 0.052);
    intactPivot.position.set(ballPos.x, teeMidY, ballPos.z);
    intactPivot.rotation.set(0, Math.random() * Math.PI * 2, 0);
    setEnabled(true);
  };

  const launchFromImpact = (aimDirXZ: Vector3, cameraPos: Vector3, power01: number) => {
    if (!isVisibleOnCourse) return;
    const pwr = Math.max(0.55, Math.min(1.15, power01));
    const fwd = new Vector3(aimDirXZ.x, 0, aimDirXZ.z);
    if (fwd.lengthSquared() < 1e-4) fwd.set(0, 0, -1);
    else fwd.normalize();
    const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

    // Direction gently biased toward camera's passing foreground sightline so the tumbling tee is super visible!
    const toCam = new Vector3(cameraPos.x - intactPivot.position.x, 0, cameraPos.z - intactPivot.position.z);
    if (toCam.lengthSquared() > 1e-3) toCam.normalize();
    else toCam.copyFrom(fwd.scale(-1));

    // ~36% chance the wooden tee snaps dramatically into 2 flying pieces on impact!
    isBroken = Math.random() < 0.36;
    const sideSign = Math.random() < 0.5 ? 1 : -1;

    if (!isBroken) {
      // Whole tee pops high & tumbles dramatically across the camera sweep!
      const fwdSpd = (1.6 + Math.random() * 2.8) * pwr;
      const sideSpd = sideSign * (0.9 + Math.random() * 1.9) * pwr;
      const camBias = (0.4 + Math.random() * 1.1) * pwr;
      const upSpd = (3.8 + Math.random() * 2.4) * pwr;

      intactPiece.vel.set(
        fwd.x * fwdSpd + right.x * sideSpd + toCam.x * camBias,
        upSpd,
        fwd.z * fwdSpd + right.z * sideSpd + toCam.z * camBias,
      );
      intactPiece.angVel.set(
        (Math.random() > 0.5 ? 1 : -1) * (13 + Math.random() * 14),
        (Math.random() - 0.5) * 16,
        (Math.random() > 0.5 ? 1 : -1) * (11 + Math.random() * 14),
      );
      intactPiece.bounces = 0;
      intactPiece.active = true;
    } else {
      // Detach both halves into independent world-space pieces so they fly apart spinning in opposite directions!
      const origin = intactPivot.position.clone();
      topPivot.parent = root;
      bottomPivot.parent = root;
      topPivot.position.copyFrom(origin);
      topPivot.position.y += 0.015;
      topPivot.rotation.set(0, Math.random() * Math.PI * 2, 0);

      bottomPivot.position.copyFrom(origin);
      bottomPivot.position.y -= 0.01;
      bottomPivot.rotation.set(0, Math.random() * Math.PI * 2, 0);

      // Top cup half rockets higher & forward/sideways across camera view
      const topFwd = (2.1 + Math.random() * 2.6) * pwr;
      const topSide = sideSign * (1.2 + Math.random() * 2.1) * pwr;
      const topCam = (0.5 + Math.random() * 1.2) * pwr;
      topPiece.vel.set(
        fwd.x * topFwd + right.x * topSide + toCam.x * topCam,
        (4.4 + Math.random() * 2.2) * pwr,
        fwd.z * topFwd + right.z * topSide + toCam.z * topCam,
      );
      topPiece.angVel.set(
        (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 16),
        (Math.random() - 0.5) * 20,
        (Math.random() > 0.5 ? 1 : -1) * (16 + Math.random() * 15),
      );
      topPiece.bounces = 0;
      topPiece.active = true;

      // Bottom peg half kicks sharply to the opposite side with rapid counter-spin
      const botFwd = (0.6 + Math.random() * 2.0) * pwr;
      const botSide = -sideSign * (1.4 + Math.random() * 2.2) * pwr;
      const botCam = (0.8 + Math.random() * 1.3) * pwr;
      bottomPiece.vel.set(
        fwd.x * botFwd + right.x * botSide + toCam.x * botCam,
        (3.1 + Math.random() * 1.9) * pwr,
        fwd.z * botFwd + right.z * botSide + toCam.z * botCam,
      );
      bottomPiece.angVel.set(
        (Math.random() > 0.5 ? 1 : -1) * (15 + Math.random() * 15),
        (Math.random() - 0.5) * 18,
        (Math.random() > 0.5 ? 1 : -1) * (14 + Math.random() * 16),
      );
      bottomPiece.bounces = 0;
      bottomPiece.active = true;
    }
  };

  const stepPiece = (piece: FlyingPiece, dt: number, sampleTerrain: TerrainSampler) => {
    if (!piece.active) return;
    piece.vel.y -= 9.81 * dt;
    piece.node.position.x += piece.vel.x * dt;
    piece.node.position.y += piece.vel.y * dt;
    piece.node.position.z += piece.vel.z * dt;

    if (
      !Number.isFinite(piece.node.position.x) ||
      !Number.isFinite(piece.node.position.y) ||
      !Number.isFinite(piece.node.position.z) ||
      piece.node.position.y < -60
    ) {
      piece.active = false;
      return;
    }

    piece.node.rotation.x += piece.angVel.x * dt;
    piece.node.rotation.y += piece.angVel.y * dt;
    piece.node.rotation.z += piece.angVel.z * dt;

    const g = sampleTerrain(piece.node.position.x, piece.node.position.z, piece.node.position.y + 3);
    const floorY = g.hit ? g.y + 0.018 : -20;
    if (piece.node.position.y <= floorY) {
      piece.node.position.y = floorY;
      piece.bounces++;
      if (piece.bounces >= 3 || Math.abs(piece.vel.y) < 0.55) {
        // Settle cleanly lying flat on the tee turf!
        piece.vel.set(0, 0, 0);
        piece.angVel.set(0, 0, 0);
        piece.node.rotation.x = Math.PI * 0.5;
        piece.active = false;
      } else {
        piece.vel.y = Math.abs(piece.vel.y) * 0.42;
        piece.vel.x *= 0.58;
        piece.vel.z *= 0.58;
        piece.angVel.scaleInPlace(0.55);
      }
    }
  };

  const update = (dtRaw: number, sampleTerrain: TerrainSampler) => {
    if (!isVisibleOnCourse || !Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt = Math.min(0.08, dtRaw);
    if (intactPiece.active) stepPiece(intactPiece, dt, sampleTerrain);
    if (topPiece.active) stepPiece(topPiece, dt, sampleTerrain);
    if (bottomPiece.active) stepPiece(bottomPiece, dt, sampleTerrain);
  };

  return {
    placeOnTee,
    launchFromImpact,
    update,
    dispose: () => {
      upperShaft.dispose();
      redBand.dispose();
      cupHead.dispose();
      lowerPeg.dispose();
      woodMat.dispose();
      stripeMat.dispose();
      topPivot.dispose();
      bottomPivot.dispose();
      intactPivot.dispose();
      root.dispose();
    },
  };
}
