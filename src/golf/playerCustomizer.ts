import {
  AbstractMesh,
  Color3,
  MaterialDefines,
  MaterialPluginBase,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShaderLanguage,
  ShadowGenerator,
  TransformNode,
  UniformBuffer,
} from '@babylonjs/core';

export interface PlayerAppearanceSettings {
  /** Toggle sporty golf cap ON/OFF */
  hatEnabled: boolean;
  /** Cap crown color (matches reference sporty crimson-red!) */
  hatColorHex: string;
  /** Cap curved visor/bill color */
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
  hatColorHex: '#e4423f',
  hatBrimHex: '#ca3230',
  hatRoughness: 0.78,
  shirtHex: '#3c68b2',
  pantsHex: '#e6eaec',
  shoesHex: '#4b6594',
  hairHex: '#8f5233',
  brightness: 1.28,
  hatOffsetY: 0.132,
  hatOffsetZ: 0.012,
  hatScale: 1.0,
};

/**
 * GPU MaterialPlugin on the golfer's baked PBR material (`Color_material`):
 * Cleanly recolors the Sweater/Shirt, Pants, Shoes, and Hair regions in real time
 * and applies gentle backlit brightness lift while preserving skin tones and creases!
 */
class PlayerOutfitColorPlugin extends MaterialPluginBase {
  public shirtLinear = new Color3(0.05, 0.14, 0.44);
  public pantsLinear = new Color3(0.79, 0.82, 0.84);
  public shoesLinear = new Color3(0.07, 0.13, 0.30);
  public hairLinear = new Color3(0.27, 0.08, 0.03);
  public brightness = 1.28;

  constructor(material: PBRMaterial) {
    super(material, 'PlayerOutfitColor', 205, { PLAYER_OUTFIT_CUSTOM: true }, true, true);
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

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uPlrShirtCol', this.shirtLinear);
    uniformBuffer.updateColor3('uPlrPantsCol', this.pantsLinear);
    uniformBuffer.updateColor3('uPlrShoesCol', this.shoesLinear);
    uniformBuffer.updateColor3('uPlrHairCol', this.hairLinear);
    uniformBuffer.updateFloat('uPlrBrightness', this.brightness);
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef PLAYER_OUTFIT_CUSTOM
          {
            // Evaluate original linear albedo hue/chroma from Color_material to target each garment cleanly
            vec3 src = surfaceAlbedo;
            float maxC = max(src.r, max(src.g, src.b));
            float minC = min(src.r, min(src.g, src.b));
            float chroma = maxC - minC;
            float lum = dot(src, vec3(0.299, 0.587, 0.114));

            // 1. True deep-red/auburn hair ONLY (strictly excludes warm peach face/hands skin where g > r * 0.36!)
            float isHair =
              smoothstep(0.03, 0.12, src.r - src.g * 2.85) *
              smoothstep(0.03, 0.12, src.r - src.b * 3.0) *
              smoothstep(0.06, 0.18, chroma);
            // 2. Blue sweater / shirt (dominant blue channel)
            float isShirt = smoothstep(0.015, 0.06, src.b - max(src.r, src.g) * 1.15) * (1.0 - isHair);
            // 3. Light stone-grey pants (low chroma, medium-high luminance)
            float isNeutral = 1.0 - smoothstep(0.035, 0.11, chroma);
            float isPants = isNeutral * smoothstep(0.18, 0.34, lum) * (1.0 - isShirt) * (1.0 - isHair);
            // 4. Dark shoes / belt (low chroma, low luminance)
            float isShoes = isNeutral * (1.0 - smoothstep(0.08, 0.20, lum)) * (1.0 - isShirt) * (1.0 - isHair);

            // Preserve soft cloth fold shading while lifting shadow values so garments stay crisp and bright!
            float shirtShade = clamp(0.86 + lum * 1.15, 0.80, 1.32);
            float pantsShade = clamp(0.84 + lum * 0.44, 0.82, 1.18);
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
  // 1. Attach live garment recolor plugin to the golfer's PBR material & lift ambient sky fill
  const outfitPlugins: PlayerOutfitColorPlugin[] = [];
  const golferPbrMats: PBRMaterial[] = [];
  const seenMats = new Set<PBRMaterial>();
  for (const m of golferMeshes) {
    if (m.material instanceof PBRMaterial && !seenMats.has(m.material)) {
      seenMats.add(m.material);
      golferPbrMats.push(m.material);
      outfitPlugins.push(new PlayerOutfitColorPlugin(m.material));
    }
  }

  // 2. Sculpt a crisp sporty 3D baseball/golf cap matching the reference red cap & parent to mixamorig:Head!
  const capRoot = new TransformNode('wallacePlayerGolfCapRoot', scene);
  if (headBoneNode) {
    capRoot.parent = headBoneNode;
  }

  const crownMat = new PBRMaterial('wallacePlayerCapCrownMat', scene);
  crownMat.metallic = 0.0;
  crownMat.roughness = initial.hatRoughness;
  crownMat.specularIntensity = 0.24;
  crownMat.environmentIntensity = 0.78;

  const brimMat = new PBRMaterial('wallacePlayerCapBrimMat', scene);
  brimMat.metallic = 0.0;
  brimMat.roughness = initial.hatRoughness;
  brimMat.specularIntensity = 0.24;
  brimMat.environmentIntensity = 0.78;

  const capMeshes: Mesh[] = [];
  const registerCapMesh = (m: Mesh, mat: PBRMaterial) => {
    m.material = mat;
    m.isPickable = false;
    m.receiveShadows = true;
    m.parent = capRoot;
    if (shadowGen) {
      shadowGen.addShadowCaster(m, false);
    }
    capMeshes.push(m);
  };

  // Fitted 6-panel domed cap crown hugging the top of the golfer's head
  const crown = MeshBuilder.CreateSphere(
    'playerCapCrown',
    { diameterX: 0.215, diameterY: 0.195, diameterZ: 0.235, slice: 0.56, segments: 18 },
    scene,
  );
  crown.position.set(0, 0.0, -0.004);
  registerCapMesh(crown, crownMat);

  // Clean subtle lower sweatband cuff rim around the crown base
  const band = MeshBuilder.CreateCylinder(
    'playerCapBand',
    { diameterTop: 0.214, diameterBottom: 0.218, height: 0.024, tessellation: 20 },
    scene,
  );
  band.scaling.z = 1.08;
  band.position.set(0, 0.008, -0.004);
  registerCapMesh(band, brimMat);

  // Classic small top cap button (squatchee)
  const topBtn = MeshBuilder.CreateSphere(
    'playerCapButton',
    { diameterX: 0.022, diameterY: 0.012, diameterZ: 0.022, segments: 8 },
    scene,
  );
  topBtn.position.set(0, 0.098, -0.004);
  registerCapMesh(topBtn, brimMat);

  // Sporty curved forward visor / bill extending cleanly over the golfer's eyes (+Z in Mixamo Head local space!)
  const brim = MeshBuilder.CreateCylinder(
    'playerCapBrim',
    { diameter: 0.21, height: 0.014, tessellation: 24 },
    scene,
  );
  brim.scaling.set(1.06, 1.0, 1.42);
  brim.position.set(0, 0.008, 0.104);
  brim.rotation.x = 0.12; // Classic sporty downward brow tilt!
  registerCapMesh(brim, brimMat);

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

    const crownCol = safeHex(cfg.hatColorHex, DEFAULT_PLAYER_APPEARANCE.hatColorHex);
    const brimCol = safeHex(cfg.hatBrimHex, DEFAULT_PLAYER_APPEARANCE.hatBrimHex);
    crownMat.albedoColor = crownCol;
    brimMat.albedoColor = brimCol;
    crownMat.roughness = cfg.hatRoughness;
    brimMat.roughness = cfg.hatRoughness;

    // Gentle soft sky-fill on cap & golfer body so shadow sides always stay crisp, light, and clean!
    const envLift = Math.min(1.35, Math.max(0.38, 0.68 * bright));
    const capFill = Math.max(0, (bright - 0.72) * 0.14);
    crownMat.environmentIntensity = envLift;
    brimMat.environmentIntensity = envLift;
    crownMat.emissiveColor = crownCol.scale(capFill);
    brimMat.emissiveColor = brimCol.scale(capFill);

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
  };

  update(initial);

  return {
    update,
    dispose: () => {
      for (const m of capMeshes) m.dispose();
      capRoot.dispose();
      crownMat.dispose();
      brimMat.dispose();
    },
  };
}
