import {
  AbstractMesh,
  Color3,
  HighlightLayer,
  Material,
  Mesh,
  PBRMaterial,
  StandardMaterial,
} from '@babylonjs/core';
import '@babylonjs/core/Layers/effectLayerSceneComponent';

export interface EditableMaterialParams {
  albedoHex: string;
  emissiveHex: string;
  emissiveIntensity: number;
  roughness: number;
  metallic: number;
  specularIntensity: number;
  environmentIntensity: number;
  clearCoatIntensity: number;
  clearCoatRoughness: number;
}

export interface SceneMaterialItem {
  id: string;
  label: string;
  category: 'Trees' | 'Course' | 'Props' | 'Environment' | 'Player';
  meshCount: number;
  params: EditableMaterialParams;
  modified: boolean;
}

interface InternalMaterialRecord {
  id: string;
  label: string;
  category: SceneMaterialItem['category'];
  materials: Material[];
  meshes: AbstractMesh[];
  initial: EditableMaterialParams;
  current: EditableMaterialParams;
  modified: boolean;
}

const FRIENDLY_MATERIAL_META: Record<
  string,
  { label: string; category: SceneMaterialItem['category'] }
> = {
  'material.014': { label: 'Pine Trees — Foliage', category: 'Trees' },
  'material.013': { label: 'Pine Trees — Trunks', category: 'Trees' },
  'material.011': { label: 'Canopy Trees — Leaves A', category: 'Trees' },
  'material.012': { label: 'Canopy Trees — Leaves B', category: 'Trees' },
  'material.016': { label: 'Canopy Trees — Trunks', category: 'Trees' },
  chioma: { label: 'Hero Oak — Canopy', category: 'Trees' },
  'material tree 2': { label: 'Hero Oak — Trunk', category: 'Trees' },
  'material.004': { label: 'Blossom Tree — Petals', category: 'Trees' },
  'material.003': { label: 'Blossom Tree — Trunk', category: 'Trees' },
  'material.027': { label: 'Bushes — Olive Shrubs', category: 'Trees' },
  'material.033': { label: 'Bushes — Golden Shrubs', category: 'Trees' },
  'material.052': { label: 'Bushes — Emerald Shrubs', category: 'Trees' },
  'material.001': { label: 'Tee Marker Logs', category: 'Props' },
  'material.081': { label: 'Fallen Log', category: 'Props' },
  'material.005': { label: 'Tree Stump', category: 'Props' },
  'material.017': { label: 'Small Wood Props', category: 'Props' },
  'support beams': { label: 'Wooden Fence', category: 'Props' },
  mat_bridge_1: { label: 'Wooden Bridge — Planks', category: 'Props' },
  mat_bridge_2: { label: 'Wooden Bridge — Rails', category: 'Props' },
  'little birdhouse': { label: 'Birdhouse — Body', category: 'Props' },
  'little birdhouse base': { label: 'Birdhouse — Trim', category: 'Props' },
  'gc_flag_flag_gc_flag_(3)': { label: 'Pin Flag Cloth', category: 'Props' },
  'gc_flag_plot_gc_flag_(3)': { label: 'Pin Flagstick', category: 'Props' },
  teesign: { label: 'HOLE 7 3D Sign', category: 'Props' },
  'material.028': { label: 'Boulders — Dark Slate', category: 'Environment' },
  'material.024': { label: 'Boulders — Light Granite', category: 'Environment' },
  'material.025': { label: 'Boulders — Medium Stone', category: 'Environment' },
  'material.029': { label: 'Rocks — Deep Slate', category: 'Environment' },
  'material.030': { label: 'Rocks — River Stone', category: 'Environment' },
  material: { label: 'Alpine Mountains — Rock', category: 'Environment' },
  material_1: { label: 'Alpine Mountains — Snow', category: 'Environment' },
  wallaceemissivecloud: { label: 'Cartoon Sky Clouds', category: 'Environment' },
  sand_bunker_01: { label: 'Sand Bunker', category: 'Course' },
  bunker_fringe: { label: 'Bunker Lip Fringe', category: 'Course' },
  wallaceblendermat_rough: { label: 'Rough / Fairway Grass', category: 'Course' },
  'wallaceblendermat_banks.001': { label: 'Creek Banks Earth', category: 'Course' },
  color_material: { label: 'Golfer Outfit', category: 'Player' },
  club: { label: 'Golf Club — Head', category: 'Player' },
  chrome: { label: 'Golf Club — Shaft', category: 'Player' },
  grip: { label: 'Golf Club — Grip', category: 'Player' },
};

function normalizeGroupKey(matName: string): string {
  const lower = matName.toLowerCase();
  if (lower.startsWith('teesignmat_')) return 'teesign';
  if (lower.startsWith('wallaceemissivecloudmat_')) return 'wallaceemissivecloud';
  return lower;
}

function readParamsFromMaterial(mat: Material): EditableMaterialParams {
  if (mat instanceof PBRMaterial) {
    const alb = (mat.albedoColor ?? Color3.White()).toGammaSpace();
    const em = (mat.emissiveColor ?? Color3.Black()).toGammaSpace();
    return {
      albedoHex: alb.toHexString().toLowerCase(),
      emissiveHex: em.toHexString().toLowerCase(),
      emissiveIntensity: Number((mat.emissiveIntensity ?? 1).toFixed(2)),
      roughness: Number((mat.roughness ?? 0.85).toFixed(2)),
      metallic: Number((mat.metallic ?? 0).toFixed(2)),
      specularIntensity: Number((mat.specularIntensity ?? 1).toFixed(2)),
      environmentIntensity: Number((mat.environmentIntensity ?? 0.6).toFixed(2)),
      clearCoatIntensity: mat.clearCoat.isEnabled ? Number(mat.clearCoat.intensity.toFixed(2)) : 0,
      clearCoatRoughness: Number((mat.clearCoat.roughness ?? 0.1).toFixed(2)),
    };
  }
  if (mat instanceof StandardMaterial) {
    const dif = mat.diffuseColor ?? Color3.White();
    const em = mat.emissiveColor ?? Color3.Black();
    return {
      albedoHex: dif.toHexString().toLowerCase(),
      emissiveHex: em.toHexString().toLowerCase(),
      emissiveIntensity: em.r + em.g + em.b > 0.01 ? 1.0 : 0.0,
      roughness: 0.9,
      metallic: 0.0,
      specularIntensity: 0.2,
      environmentIntensity: 0.4,
      clearCoatIntensity: 0,
      clearCoatRoughness: 0.15,
    };
  }
  return {
    albedoHex: '#cccccc',
    emissiveHex: '#000000',
    emissiveIntensity: 0,
    roughness: 0.85,
    metallic: 0,
    specularIntensity: 0.5,
    environmentIntensity: 0.5,
    clearCoatIntensity: 0,
    clearCoatRoughness: 0.15,
  };
}

function safeColorFromHex(hex: string, fallback: Color3): Color3 {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return fallback.clone();
  }
  try {
    return Color3.FromHexString(hex.trim());
  } catch {
    return fallback.clone();
  }
}

function applyParamsToMaterial(mat: Material, p: EditableMaterialParams): void {
  if (!mat) return;
  const alb = safeColorFromHex(p.albedoHex, Color3.White());
  const em = safeColorFromHex(p.emissiveHex, Color3.Black());
  const safeNum = (v: number, fb: number) => (Number.isFinite(v) ? v : fb);

  if (mat instanceof PBRMaterial) {
    mat.albedoColor = alb.toLinearSpace();
    mat.emissiveColor = em.toLinearSpace();
    mat.emissiveIntensity = safeNum(p.emissiveIntensity, 0);
    mat.roughness = Math.max(0, Math.min(1, safeNum(p.roughness, 0.85)));
    mat.metallic = Math.max(0, Math.min(1, safeNum(p.metallic, 0)));
    mat.specularIntensity = Math.max(0, Math.min(2, safeNum(p.specularIntensity, 0.25)));
    mat.environmentIntensity = Math.max(0, Math.min(3, safeNum(p.environmentIntensity, 0.5)));
    const ccInt = Math.max(0, Math.min(1, safeNum(p.clearCoatIntensity, 0)));
    mat.clearCoat.isEnabled = ccInt > 0.01;
    mat.clearCoat.intensity = ccInt;
    mat.clearCoat.roughness = Math.max(0.02, Math.min(1, safeNum(p.clearCoatRoughness, 0.15)));
  } else if (mat instanceof StandardMaterial) {
    mat.diffuseColor = alb;
    mat.emissiveColor = em.scale(safeNum(p.emissiveIntensity, 0));
  }
}

export class SceneMaterialInspector {
  private records = new Map<string, InternalMaterialRecord>();
  private meshToId = new Map<AbstractMesh, string>();
  private highlightLayer: HighlightLayer | null = null;
  private cachedCatalog: SceneMaterialItem[] | null = null;

  public setHighlightOutline(id: string | null): void {
    if (this.highlightLayer) {
      this.highlightLayer.removeAllMeshes();
      this.highlightLayer.isEnabled = false;
    }
    if (!id) return;
    const rec = this.records.get(id);
    if (!rec || rec.meshes.length === 0) return;

    const firstValid = rec.meshes.find((m) => !m.isDisposed());
    if (!firstValid) return;

    if (!this.highlightLayer) {
      try {
        const hl = new HighlightLayer('wallaceDevSelectHighlight', firstValid.getScene(), {
          mainTextureRatio: 0.5,
          blurHorizontalSize: 1.0,
          blurVerticalSize: 1.0,
        });
        hl.innerGlow = false;
        hl.outerGlow = true;
        this.highlightLayer = hl;
      } catch {
        this.highlightLayer = null;
        return;
      }
    }

    const outlineCol = Color3.FromHexString('#ffe14d');
    this.highlightLayer.isEnabled = true;
    let added = 0;
    for (const m of rec.meshes) {
      if (added >= 40) break;
      if (m instanceof Mesh && !m.isDisposed() && m.isVisible) {
        this.highlightLayer.addMesh(m, outlineCol);
        added++;
      }
    }
  }

  public dispose(): void {
    this.highlightLayer?.dispose();
    this.highlightLayer = null;
    this.records.clear();
    this.meshToId.clear();
    this.cachedCatalog = null;
  }

  public indexSceneMeshes(meshes: AbstractMesh[]): void {
    if (this.highlightLayer) {
      this.highlightLayer.removeAllMeshes();
      this.highlightLayer.isEnabled = false;
    }
    this.records.clear();
    this.meshToId.clear();
    this.cachedCatalog = null;

    for (const mesh of meshes) {
      if (mesh.isDisposed() || !mesh.material || mesh.getTotalVertices() <= 0) continue;
      const matName = mesh.material.name ?? '';
      const lower = matName.toLowerCase();

      // Skip internal HUD/FX/sky/parametric-turf & removed mountain materials!
      if (
        !matName ||
        lower === 'material' ||
        lower === 'material_1' ||
        mesh.name.toLowerCase().includes('mountain') ||
        lower.includes('wallaceparametricturf') ||
        lower.includes('wallacerealisticfringe') ||
        lower.includes('wallacestylizedrough') ||
        lower.includes('wallacestylizedbank') ||
        lower.includes('wallacestylizedbunker') ||
        lower.includes('wallacecrispskydome') ||
        lower.includes('wallacestylizedwater') ||
        lower.includes('aaa') ||
        lower.includes('tracer') ||
        lower.includes('grid') ||
        lower.includes('divot') ||
        lower.includes('overlay') ||
        lower.includes('golf_game_with_characters') ||
        lower.includes('landingring') ||
        lower.includes('golfcup') ||
        lower.includes('golfball') ||
        lower.includes('sunsolarcorona') ||
        lower.includes('fx')
      ) {
        continue;
      }

      const key = normalizeGroupKey(matName);
      const meta = FRIENDLY_MATERIAL_META[key] ?? {
        label: matName,
        category: lower.includes('tree') || lower.includes('leaf') ? 'Trees' : 'Props',
      };

      let rec = this.records.get(key);
      if (!rec) {
        const init = readParamsFromMaterial(mesh.material);
        rec = {
          id: key,
          label: meta.label,
          category: meta.category,
          materials: [mesh.material],
          meshes: [mesh],
          initial: { ...init },
          current: { ...init },
          modified: false,
        };
        this.records.set(key, rec);
      } else {
        if (!rec.materials.includes(mesh.material)) {
          rec.materials.push(mesh.material);
        }
        rec.meshes.push(mesh);
      }
      this.meshToId.set(mesh, key);
    }
  }

  public getIdForMesh(mesh: AbstractMesh | null): string | null {
    if (!mesh) return null;
    return this.meshToId.get(mesh) ?? null;
  }

  public getCatalog(): SceneMaterialItem[] {
    if (this.cachedCatalog) return this.cachedCatalog;
    const order: Record<SceneMaterialItem['category'], number> = {
      Trees: 0,
      Props: 1,
      Environment: 2,
      Course: 3,
      Player: 4,
    };
    this.cachedCatalog = Array.from(this.records.values())
      .map((r) => ({
        id: r.id,
        label: r.label,
        category: r.category,
        meshCount: r.meshes.length,
        params: { ...r.current },
        modified: r.modified,
      }))
      .sort((a, b) => order[a.category] - order[b.category] || a.label.localeCompare(b.label));
    return this.cachedCatalog;
  }

  public updateMaterial(id: string, partial: Partial<EditableMaterialParams>): void {
    const rec = this.records.get(id);
    if (!rec) return;
    rec.current = { ...rec.current, ...partial };
    rec.modified = true;
    this.cachedCatalog = null;
    for (const mat of rec.materials) {
      applyParamsToMaterial(mat, rec.current);
    }
  }

  public resetMaterial(id: string): void {
    const rec = this.records.get(id);
    if (!rec) return;
    rec.current = { ...rec.initial };
    rec.modified = false;
    this.cachedCatalog = null;
    for (const mat of rec.materials) {
      applyParamsToMaterial(mat, rec.current);
    }
  }

  public exportModifiedJson(extra?: Record<string, unknown>): string {
    const modifiedMaterials: Record<string, { label: string; params: EditableMaterialParams }> = {};
    for (const rec of this.records.values()) {
      if (rec.modified) {
        modifiedMaterials[rec.id] = { label: rec.label, params: { ...rec.current } };
      }
    }
    return JSON.stringify(
      {
        modifiedMaterials,
        ...(extra ?? {}),
      },
      null,
      2,
    );
  }
}
