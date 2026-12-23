import {
  AbstractMesh,
  Color3,
  Material,
  MaterialDefines,
  MaterialPluginBase,
  Mesh,
  PBRMaterial,
  Scene,
  ShaderLanguage,
  ShadowGenerator,
  TransformNode,
  UniformBuffer,
  VertexBuffer,
} from '@babylonjs/core';
import { createParametricGolfCap, type CapSkinOverrides } from './parametricGolfCap';

export type CapSkinId = 'classic_blue' | 'forest_khaki' | 'tour_crimson' | 'clubhouse_white';

export interface CapSkinPreset {
  id: CapSkinId;
  name: string;
  subtitle: string;
  crownHex: string;
  brimHex: string;
  underBrimHex: string;
  seamHex: string;
  innerHex: string;
  logoTintHex: string;
  roughness: number;
}

/**
 * Curated 3D Parametric Golf Cap skins (matching the Wallace Creek model sheets).
 * Add new cap skins here to automatically appear in both the Customize Pie Menu and Dev Zone!
 */
export const CAP_SKINS: readonly CapSkinPreset[] = [
  {
    id: 'classic_blue',
    name: 'Wallace Blue',
    subtitle: 'Vibrant Blue & Orange',
    crownHex: '#2278d4',
    brimHex: '#f28224',
    underBrimHex: '#cf711d',
    seamHex: '#154b94',
    innerHex: '#102446',
    logoTintHex: '#ffffff',
    roughness: 0.72,
  },
  {
    id: 'forest_khaki',
    name: 'Forest & Khaki',
    subtitle: 'Deep Pine & Tan Suede',
    crownHex: '#2b5b41',
    brimHex: '#d4b17b',
    underBrimHex: '#a67a44',
    seamHex: '#183927',
    innerHex: '#10261a',
    logoTintHex: '#fff8e7',
    roughness: 0.78,
  },
  {
    id: 'tour_crimson',
    name: 'Tour Crimson',
    subtitle: 'Heritage Red & Navy',
    crownHex: '#d63b38',
    brimHex: '#1f3666',
    underBrimHex: '#152548',
    seamHex: '#94211f',
    innerHex: '#141c2c',
    logoTintHex: '#ffffff',
    roughness: 0.72,
  },
  {
    id: 'clubhouse_white',
    name: 'Clubhouse Ivory',
    subtitle: 'Crisp White & Pine',
    crownHex: '#edf1f5',
    brimHex: '#256945',
    underBrimHex: '#1a4d32',
    seamHex: '#b8c3d0',
    innerHex: '#1b2c23',
    logoTintHex: '#ffffff',
    roughness: 0.74,
  },
] as const;

export function getCapSkinPreset(id: CapSkinId | string | undefined): CapSkinPreset {
  return CAP_SKINS.find((s) => s.id === id) ?? CAP_SKINS[0];
}

export interface PlayerAppearanceSettings {
  /** Toggle sporty golf cap ON/OFF */
  hatEnabled: boolean;
  /** Active parametric golf cap skin preset */
  hatSkinId: CapSkinId;
  /** Cap crown color (matches Wallace Blue or Forest Green model sheets!) */
  hatColorHex: string;
  /** Cap curved visor/bill & accent color */
  hatBrimHex: string;
  /** Cap fabric roughness */
  hatRoughness: number;
  /** Sweater / Polo shirt color (crisp sunlit tour navy!) */
  shirtHex: string;
  /** Golf trousers / pants color (crisp bright light stone-grey!) */
  pantsHex: string;
  /** Golf shoes color (clean lighter slate-navy!) */
  shoesHex: string;
  /** Golfer hair color (visible when hat is OFF or peeking below cap) */
  hairHex: string;
  /** Global player material brightness / ambient fill lift (0.75..1.65) */
  brightness: number;
  /** Cap vertical position fine-tune on head bone (m) */
  hatOffsetY: number;
  /** Cap forward/back fine-tune on head bone (m) */
  hatOffsetZ: number;
  /** Cap overall scale multiplier */
  hatScale: number;
}

export const DEFAULT_PLAYER_APPEARANCE: PlayerAppearanceSettings = {
  hatEnabled: true,
  hatSkinId: 'classic_blue',
  hatColorHex: '#2278d4',
  hatBrimHex: '#f28224',
  hatRoughness: 0.72,
  shirtHex: '#3c68b2',
  pantsHex: '#e6eaec',
  shoesHex: '#4b6594',
  hairHex: '#8f5233',
  brightness: 1.28,
  hatOffsetY: 0.140,
  hatOffsetZ: 0.010,
  hatScale: 1.0,
};

const GARMENT_ZONE_ATTR = 'aGarmentZone';

/**
 * Classifies a Mixamo bone name into one of the 4 golfer garment channels:
 *  0 = Shirt/Torso/Arms, 1 = Pants/Hips/Legs, 2 = Shoes/Feet/Toes, 3 = Head/Neck
 */
function classifyBoneGarmentChannel(boneName: string): 0 | 1 | 2 | 3 {
  const n = boneName.toLowerCase();
  if (n.includes('foot') || n.includes('toe')) return 2;
  if (n.includes('upleg') || n.includes('leg') || n.includes('hips')) return 1;
  if (n.includes('head') || n.includes('neck')) return 3;
  return 0;
}

/**
 * Computes a per-vertex vec4 attribute (`aGarmentZone`) from the skinned golfer's Mixamo bone weights:
 *   x = shirt/torso weight, y = pants/legs weight, z = shoes/feet weight, w = head/neck weight.
 * This cleanly separates identically-colored navy blue shoes from the navy blue shirt,
 * and ensures pants, shirt, shoes, and hair each recolor independently with zero bleed!
 */
function stampGolferGarmentZoneAttribute(mesh: AbstractMesh): void {
  if (!(mesh instanceof Mesh)) return;
  const vCount = mesh.getTotalVertices();
  if (vCount <= 0) return;

  const zoneData = new Float32Array(vCount * 4);
  const skeleton = mesh.skeleton;
  const boneIndices = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
  const boneWeights = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);

  if (skeleton && boneIndices && boneWeights && boneIndices.length >= vCount * 4 && boneWeights.length >= vCount * 4) {
    const channelByBoneIdx = new Map<number, 0 | 1 | 2 | 3>();
    skeleton.bones.forEach((bone, arrIdx) => {
      const ch = classifyBoneGarmentChannel(bone.name);
      channelByBoneIdx.set(arrIdx, ch);
      const explicitIdx = bone.getIndex();
      if (explicitIdx >= 0) {
        channelByBoneIdx.set(explicitIdx, ch);
      }
    });

    for (let v = 0; v < vCount; v++) {
      const base = v * 4;
      let z0 = 0;
      let z1 = 0;
      let z2 = 0;
      let z3 = 0;
      for (let k = 0; k < 4; k++) {
        const w = boneWeights[base + k];
        if (w <= 0) continue;
        const bIdx = Math.round(boneIndices[base + k]);
        const ch = channelByBoneIdx.get(bIdx) ?? 0;
        if (ch === 0) z0 += w;
        else if (ch === 1) z1 += w;
        else if (ch === 2) z2 += w;
        else z3 += w;
      }
      const sum = z0 + z1 + z2 + z3;
      if (sum > 1e-5) {
        const inv = 1 / sum;
        zoneData[base] = z0 * inv;
        zoneData[base + 1] = z1 * inv;
        zoneData[base + 2] = z2 * inv;
        zoneData[base + 3] = z3 * inv;
      }
    }
  }

  mesh.setVerticesData(GARMENT_ZONE_ATTR, zoneData, false, 4);
}

/**
 * GPU MaterialPlugin on the golfer's baked PBR material (`Color_material`):
 * Uses per-vertex Mixamo skeleton garment zones (`aGarmentZone`) + exact linear albedo detectors
 * to cleanly recolor Shirt, Pants, Shoes, and Hair independently in real time while preserving
 * natural peach skin tones, white buttons/laces, and cloth fold shading!
 */
class PlayerOutfitColorPlugin extends MaterialPluginBase {
  public shirtLinear = new Color3(0.05, 0.14, 0.44);
  public pantsLinear = new Color3(0.79, 0.82, 0.84);
  public shoesLinear = new Color3(0.07, 0.13, 0.30);
  public hairLinear = new Color3(0.27, 0.08, 0.03);
  public brightness = 1.28;

  constructor(material: PBRMaterial) {
    super(material, 'PlayerOutfitColor', 205, { PLAYER_OUTFIT_CUSTOM: true }, true, false);
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  public override getClassName(): string {
    return 'PlayerOutfitColorPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['PLAYER_OUTFIT_CUSTOM'] = true;
  }

  public override getAttributes(attributes: string[]): void {
    attributes.push(GARMENT_ZONE_ATTR);
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uPlrShirtCol', size: 3, type: 'vec3' },
        { name: 'uPlrPantsCol', size: 3, type: 'vec3' },
        { name: 'uPlrShoesCol', size: 3, type: 'vec3' },
        { name: 'uPlrHairCol', size: 3, type: 'vec3' },
        { name: 'uPlrBrightness', size: 1, type: 'float' },
      ],
      fragment: `
        #ifdef PLAYER_OUTFIT_CUSTOM
          uniform vec3 uPlrShirtCol;
          uniform vec3 uPlrPantsCol;
          uniform vec3 uPlrShoesCol;
          uniform vec3 uPlrHairCol;
          uniform float uPlrBrightness;
        #endif
      `,
    };
  }

  private pushUniforms(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uPlrShirtCol', this.shirtLinear);
    uniformBuffer.updateColor3('uPlrPantsCol', this.pantsLinear);
    uniformBuffer.updateColor3('uPlrShoesCol', this.shoesLinear);
    uniformBuffer.updateColor3('uPlrHairCol', this.hairLinear);
    uniformBuffer.updateFloat('uPlrBrightness', this.brightness);
  }

  public override hardBindForSubMesh(uniformBuffer: UniformBuffer): void {
    this.pushUniforms(uniformBuffer);
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    this.pushUniforms(uniformBuffer);
  }

  public override getCustomCode(shaderType: string): { [pointName: string]: string } | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
          #ifdef PLAYER_OUTFIT_CUSTOM
            attribute vec4 aGarmentZone;
            varying vec4 vGarmentZone;
          #endif
        `,
        CUSTOM_VERTEX_MAIN_END: `
          #ifdef PLAYER_OUTFIT_CUSTOM
            vGarmentZone = aGarmentZone;
          #endif
        `,
      };
    }

    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef PLAYER_OUTFIT_CUSTOM
          varying vec4 vGarmentZone;
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef PLAYER_OUTFIT_CUSTOM
          {
            // Calibrated against exact Color_material linear albedo:
            //  - Navy shirt & navy shoe uppers: lin ~(0.034, 0.067, 0.125)
            //  - Warm stone-beige trousers:     lin ~(0.624, 0.617, 0.468)
            //  - Brick-red hair:                lin ~(0.451, 0.050, 0.036)
            //  - Peach face/hand skin:          lin ~(0.730, 0.337, 0.195)
            vec3 src = surfaceAlbedo;
            float maxC = max(src.r, max(src.g, src.b));
            float minC = min(src.r, min(src.g, src.b));
            float chroma = maxC - minC;
            float lum = dot(src, vec3(0.299, 0.587, 0.114));

            // 1. Navy blue fabric (shared by shirt and shoe uppers in baked texture)
            float isBlueFabric = smoothstep(0.012, 0.045, src.b - max(src.r, src.g) * 1.10);

            // 2. Brick-red hair ONLY (strictly excludes peach skin where g ~ 0.46 * r)
            float isRedHair =
              smoothstep(0.03, 0.12, src.r - src.g * 2.45) *
              smoothstep(0.03, 0.12, src.r - src.b * 2.60) *
              smoothstep(0.06, 0.18, chroma);

            // 3. Natural warm peach skin (face, neck, forearms, hands)
            float isSkin =
              smoothstep(0.10, 0.22, src.r - src.g) *
              smoothstep(0.03, 0.10, src.g - src.b) *
              (1.0 - isRedHair);

            // 4. Warm stone-beige trousers (r ~= g, r > b, lum ~ 0.60, chroma ~ 0.156; excludes white buttons & skin)
            float isBeigeCloth =
              (1.0 - smoothstep(0.05, 0.13, abs(src.r - src.g))) *
              (1.0 - smoothstep(0.16, 0.28, chroma)) *
              smoothstep(0.18, 0.36, lum) *
              (1.0 - smoothstep(0.84, 0.95, lum)) *
              (1.0 - isBlueFabric) *
              (1.0 - isRedHair) *
              (1.0 - isSkin);

            // 5. Dark neutral shoe/belt accents
            float isDarkNeutral =
              (1.0 - smoothstep(0.04, 0.12, chroma)) *
              (1.0 - smoothstep(0.12, 0.28, lum)) *
              (1.0 - isBlueFabric) *
              (1.0 - isRedHair);

            // Combine with per-vertex Mixamo skeleton garment zones (x=shirt, y=pants, z=shoes, w=head)
            float zoneSum = vGarmentZone.x + vGarmentZone.y + vGarmentZone.z + vGarmentZone.w;
            float hasZone = step(0.1, zoneSum);

            float shoeZoneMask  = mix(0.0, smoothstep(0.22, 0.62, vGarmentZone.z), hasZone);
            float pantsZoneMask = mix(1.0, smoothstep(0.18, 0.56, vGarmentZone.y), hasZone);
            float headZoneMask  = mix(1.0, smoothstep(0.15, 0.50, vGarmentZone.w), hasZone);

            // Mutually-exclusive garment masks:
            float isHair  = isRedHair * mix(1.0, max(headZoneMask, 0.35), hasZone);
            float isShoes = clamp((isBlueFabric + isDarkNeutral) * shoeZoneMask, 0.0, 1.0) * (1.0 - isHair);
            float isShirt = isBlueFabric * (1.0 - shoeZoneMask) * (1.0 - isHair);
            float isPants = isBeigeCloth * pantsZoneMask * (1.0 - shoeZoneMask) * (1.0 - isShirt) * (1.0 - isHair);

            // Preserve soft cloth shading while honoring the exact selected swatch colors cleanly!
            float shirtShade = clamp(0.86 + lum * 1.15, 0.80, 1.32);
            float pantsShade = clamp(0.76 + lum * 0.40, 0.78, 1.14);
            float shoeShade  = clamp(0.88 + lum * 1.30, 0.82, 1.28);
            float hairShade  = clamp(0.84 + lum * 1.05, 0.78, 1.24);

            vec3 outCol = src;
            outCol = mix(outCol, clamp(uPlrShirtCol * shirtShade, vec3(0.015), vec3(1.0)), isShirt);
            outCol = mix(outCol, clamp(uPlrPantsCol * pantsShade, vec3(0.015), vec3(1.0)), isPants);
            outCol = mix(outCol, clamp(uPlrShoesCol * shoeShade, vec3(0.015), vec3(1.0)), isShoes);
            outCol = mix(outCol, clamp(uPlrHairCol * hairShade, vec3(0.015), vec3(1.0)), isHair);
            surfaceAlbedo = clamp(outCol * uPlrBrightness, vec3(0.015), vec3(1.0));
          }
        #endif
      `,
    };
  }
}

export interface PlayerCustomizerRig {
  update: (settings: PlayerAppearanceSettings) => void;
  dispose: () => void;
}

/**
 * Builds a sleek 3D sporty golf cap parented directly to the Mixamo Head bone (`mixamorig:Head`)
 * and attaches the live PlayerOutfitColorPlugin to the golfer's mesh material!
 */
export function createPlayerCustomizer(
  scene: Scene,
  golferMeshes: AbstractMesh[],
  headBoneNode: TransformNode | null,
  shadowGen: ShadowGenerator | null,
  initial: PlayerAppearanceSettings,
): PlayerCustomizerRig {
  // 1. Stamp per-vertex skeleton garment zones & attach/reuse live garment recolor plugin on golfer's PBR material
  const outfitPlugins: PlayerOutfitColorPlugin[] = [];
  const golferPbrMats: PBRMaterial[] = [];
  const seenMats = new Set<PBRMaterial>();
  for (const m of golferMeshes) {
    stampGolferGarmentZoneAttribute(m);
    if (m.material instanceof PBRMaterial && !seenMats.has(m.material)) {
      seenMats.add(m.material);
      golferPbrMats.push(m.material);
      const existing = m.material.pluginManager?.getPlugin('PlayerOutfitColor') as
        | PlayerOutfitColorPlugin
        | null
        | undefined;
      if (existing) {
        outfitPlugins.push(existing);
      } else {
        outfitPlugins.push(new PlayerOutfitColorPlugin(m.material));
      }
      m.material.markAsDirty(Material.AttributesDirtyFlag | Material.MiscDirtyFlag);
    }
  }

  // 2. Sculpt our structured 6-panel low-poly parametric Wallace Creek golf cap & parent to mixamorig:Head!
  const capRoot = new TransformNode('wallacePlayerGolfCapRoot', scene);
  if (headBoneNode) {
    capRoot.parent = headBoneNode;
  }

  const parametricCap = createParametricGolfCap(scene, capRoot, shadowGen, initial.hatRoughness);

  const safeHex = (hex: string, fb: string): Color3 => {
    const raw = typeof hex === 'string' ? hex.trim() : '';
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
      try {
        return Color3.FromHexString(raw);
      } catch {
        // fall through
      }
    }
    return Color3.FromHexString(fb);
  };

  const update = (cfg: PlayerAppearanceSettings) => {
    const bright = cfg.brightness ?? 1.28;
    capRoot.setEnabled(cfg.hatEnabled && Boolean(headBoneNode));
    capRoot.position.set(0, cfg.hatOffsetY, cfg.hatOffsetZ);
    capRoot.scaling.setAll(cfg.hatScale);

    const skin = getCapSkinPreset(cfg.hatSkinId);
    const crownCol = safeHex(cfg.hatColorHex, skin.crownHex);
    const brimCol = safeHex(cfg.hatBrimHex, skin.brimHex);

    // Apply skin-calibrated under-brim, seam, lining & logo tint when colors match the active skin preset
    const usingSkinCrown = cfg.hatColorHex.toLowerCase() === skin.crownHex.toLowerCase();
    const usingSkinBrim = cfg.hatBrimHex.toLowerCase() === skin.brimHex.toLowerCase();
    const overrides: CapSkinOverrides = {
      seamColor: usingSkinCrown ? safeHex(skin.seamHex, skin.crownHex) : undefined,
      innerColor: usingSkinCrown ? safeHex(skin.innerHex, '#122440') : undefined,
      underBrimColor: usingSkinBrim ? safeHex(skin.underBrimHex, skin.brimHex) : undefined,
      logoTintColor: safeHex(skin.logoTintHex, '#ffffff'),
    };

    // Gentle soft sky-fill on cap & golfer body so shadow sides always stay crisp, light, and clean!
    const envLift = Math.min(1.35, Math.max(0.38, 0.68 * bright));
    const capFill = Math.max(0, (bright - 0.72) * 0.14);
    parametricCap.updateAppearance(crownCol, brimCol, cfg.hatRoughness, envLift, capFill, overrides);

    const bodyFill = Math.max(0, (bright - 0.75) * 0.085);
    for (const mat of golferPbrMats) {
      mat.environmentIntensity = envLift;
      mat.emissiveColor = new Color3(bodyFill * 0.92, bodyFill * 0.98, bodyFill * 1.12);
    }

    for (const p of outfitPlugins) {
      safeHex(cfg.shirtHex, DEFAULT_PLAYER_APPEARANCE.shirtHex).toLinearSpaceToRef(p.shirtLinear);
      safeHex(cfg.pantsHex, DEFAULT_PLAYER_APPEARANCE.pantsHex).toLinearSpaceToRef(p.pantsLinear);
      safeHex(cfg.shoesHex, DEFAULT_PLAYER_APPEARANCE.shoesHex).toLinearSpaceToRef(p.shoesLinear);
      safeHex(cfg.hairHex, DEFAULT_PLAYER_APPEARANCE.hairHex).toLinearSpaceToRef(p.hairLinear);
      p.brightness = bright;
    }

    // Force immediate UBO re-sync on the very next frame so garment color changes never stall
    for (const mat of golferPbrMats) {
      mat.markAsDirty(Material.MiscDirtyFlag);
    }
  };

  update(initial);

  return {
    update,
    dispose: () => {
      parametricCap.dispose();
      capRoot.dispose();
    },
  };
}
