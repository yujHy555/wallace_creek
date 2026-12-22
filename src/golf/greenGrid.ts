import {
  Color3,
  Color4,
  InstancedMesh,
  LinesMesh,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { TerrainSampler } from './golfPhysics';

interface SlopeBead {
  mesh: InstancedMesh;
  startPos: Vector3;
  endPos: Vector3;
  phase: number;
  speed: number;
}

/**
 * 3D Putting Green Break Grid:
 * Always centers on the putting green around pinPos, draping a metric 0.85m contour grid
 * over the actual green geometry with slope-colored lines & flowing downhill break beads!
 */
export class GreenBreakGrid {
  private scene: Scene;
  private root: TransformNode;
  private lineMesh: LinesMesh | null = null;
  private beadTemplates: Mesh[] = [];
  private beads: SlopeBead[] = [];
  private visible = false;
  private beadsVisible = true;
  private builtOnce = false;

  constructor(scene: Scene) {
    this.scene = scene;
    this.root = new TransformNode('greenBreakGridRoot', scene);
    this.root.setEnabled(false);

    // Three slope-intensity bead templates (gentle cyan-green, medium gold, steep orange-red)
    const colors = [
      new Color3(0.35, 1.0, 0.72),
      new Color3(1.0, 0.88, 0.16),
      new Color3(1.0, 0.28, 0.18),
    ];
    colors.forEach((col, idx) => {
      // Sleek, smaller broadcast break beads (0.044m diameter) with alpha blending for silky fade-in/out!
      const tpl = MeshBuilder.CreateSphere(`greenBeadTpl_${idx}`, { diameter: 0.044, segments: 8 }, scene);
      const mat = new StandardMaterial(`greenBeadMat_${idx}`, scene);
      mat.emissiveColor = col;
      mat.diffuseColor = Color3.Black();
      mat.specularColor = Color3.Black();
      mat.disableLighting = true;
      mat.alpha = 0.88;
      mat.needDepthPrePass = false;
      tpl.material = mat;
      tpl.isPickable = false;
      tpl.isVisible = false;
      tpl.parent = this.root;
      this.beadTemplates.push(tpl);
    });
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public areBeadsVisible(): boolean {
    return this.beadsVisible;
  }

  public setVisible(show: boolean): void {
    this.visible = show;
    this.syncVisibility();
  }

  public setBeadsVisible(show: boolean): void {
    this.beadsVisible = show;
    this.syncVisibility();
  }

  private syncVisibility(): void {
    const anyVisible = this.visible || this.beadsVisible;
    this.root.setEnabled(anyVisible);
    if (this.lineMesh) {
      this.lineMesh.isVisible = this.visible;
    }
    for (const b of this.beads) {
      b.mesh.isVisible = this.beadsVisible;
    }
  }

  public rebuild(_ballPos: Vector3, pinPos: Vector3, sampleTerrain: TerrainSampler, force = false): void {
    if (this.builtOnce && !force) return;
    this.clearGeometry();

    // Always center directly on the putting green (pinPos) with generous 22m radius!
    const centerX = pinPos.x;
    const centerZ = pinPos.z;
    const radius = 22;
    const spacing = 0.9;
    const halfSteps = Math.ceil(radius / spacing);
    const dim = halfSteps * 2 + 1;
    const refY = pinPos.y + 12.0;

    const nodes: Array<{ pos: Vector3; slope: number } | null> = new Array(dim * dim).fill(null);

    for (let iz = 0; iz < dim; iz++) {
      const z = centerZ + (iz - halfSteps) * spacing;
      for (let ix = 0; ix < dim; ix++) {
        const x = centerX + (ix - halfSteps) * spacing;
        const s = sampleTerrain(x, z, refY);
        if (s.hit && (s.surface === 'green' || s.surface === 'fringe')) {
          const slopeMag = Math.hypot(s.normal.x, s.normal.z);
          nodes[iz * dim + ix] = {
            pos: new Vector3(x, s.y + 0.065, z),
            slope: slopeMag,
          };
        }
      }
    }

    const lines: Vector3[][] = [];
    const colors: Color4[][] = [];

    const addSegment = (a: Vector3, b: Vector3, allowBead: boolean) => {
      const dy = b.y - a.y;
      const grade = Math.abs(dy) / spacing;
      const col = this.gradeToColor(grade);
      lines.push([a, b]);
      colors.push([col, col]);

      // Fewer, cleaner, calmer break beads (~140 max on meaningful slopes > 0.9% grade)
      if (allowBead && grade > 0.009 && this.beads.length < 145) {
        const downhillStart = dy < 0 ? a : b;
        const downhillEnd = dy < 0 ? b : a;
        const tier = grade > 0.045 ? 2 : grade > 0.022 ? 1 : 0;
        const inst = this.beadTemplates[tier].createInstance(`gb_${this.beads.length}`);
        inst.parent = this.root;
        inst.isPickable = false;
        inst.isVisible = this.beadsVisible;
        // Calm, serene broadcast reading pace (~3x slower & less frantic!)
        const speed = Math.min(0.88, 0.16 + grade * 7.6);
        const phase = Math.random();
        inst.position.copyFrom(Vector3.Lerp(downhillStart, downhillEnd, phase));
        this.beads.push({
          mesh: inst,
          startPos: downhillStart,
          endPos: downhillEnd,
          phase,
          speed,
        });
      }
    };

    for (let iz = 0; iz < dim; iz++) {
      for (let ix = 0; ix < dim; ix++) {
        const cur = nodes[iz * dim + ix];
        if (!cur) continue;
        // Checker-sparse placement so fewer dots clutter the green while preserving clear slope reads everywhere!
        const sparseOk = ((ix + iz) & 1) === 0;
        if (ix + 1 < dim) {
          const right = nodes[iz * dim + (ix + 1)];
          if (right && Math.abs(right.pos.y - cur.pos.y) < 0.65) {
            addSegment(cur.pos, right.pos, sparseOk);
          }
        }
        if (iz + 1 < dim) {
          const fwd = nodes[(iz + 1) * dim + ix];
          if (fwd && Math.abs(fwd.pos.y - cur.pos.y) < 0.65) {
            addSegment(cur.pos, fwd.pos, !sparseOk && (ix & 1) === 0);
          }
        }
      }
    }

    if (lines.length > 0) {
      this.lineMesh = MeshBuilder.CreateLineSystem(
        'greenGridLines',
        { lines, colors, updatable: false },
        this.scene,
      );
      this.lineMesh.parent = this.root;
      this.lineMesh.isPickable = false;
      this.lineMesh.alpha = 0.88;
      this.lineMesh.isVisible = this.visible;
      this.builtOnce = true;
    }

    this.syncVisibility();
  }

  public update(dtSec: number): void {
    if (!this.beadsVisible || this.beads.length === 0) return;
    for (let i = 0; i < this.beads.length; i++) {
      const b = this.beads[i];
      b.phase = (b.phase + b.speed * dtSec) % 1.0;
      Vector3.LerpToRef(b.startPos, b.endPos, b.phase, b.mesh.position);

      // Silky fade-in (0..0.24) and fade-out (0.76..1.0) so dots NEVER pop in or out of existence!
      let fade = 1.0;
      if (b.phase < 0.24) {
        const t = b.phase / 0.24;
        fade = t * t * (3 - 2 * t);
      } else if (b.phase > 0.76) {
        const t = (1.0 - b.phase) / 0.24;
        fade = t * t * (3 - 2 * t);
      }
      b.mesh.visibility = fade * 0.9;
      const sc = 0.22 + 0.78 * fade;
      b.mesh.scaling.set(sc, sc, sc);
    }
  }

  private gradeToColor(grade: number): Color4 {
    if (grade < 0.014) {
      return new Color4(0.35, 1.0, 0.82, 0.9);
    }
    if (grade < 0.038) {
      const t = (grade - 0.014) / 0.024;
      return new Color4(0.35 + 0.65 * t, 1.0 - 0.08 * t, 0.82 * (1 - t), 0.94);
    }
    const t = Math.min(1, (grade - 0.038) / 0.045);
    return new Color4(1.0, 0.92 - 0.65 * t, 0.14 * (1 - t), 0.98);
  }

  private clearGeometry(): void {
    if (this.lineMesh) {
      this.lineMesh.dispose();
      this.lineMesh = null;
    }
    for (const b of this.beads) {
      b.mesh.dispose();
    }
    this.beads = [];
    this.builtOnce = false;
  }

  public dispose(): void {
    this.clearGeometry();
    for (const tpl of this.beadTemplates) {
      tpl.dispose();
    }
    this.beadTemplates = [];
    this.root.dispose();
  }
}
