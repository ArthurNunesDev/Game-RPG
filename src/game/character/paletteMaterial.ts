import { Color, Vector3, type IUniform, type MeshStandardMaterial } from "three";
import type { PaletteColor } from "./catalog";

/**
 * As texturas KayKit são paletas 8×4: cada célula é um gradiente vertical de uma "cor-material".
 * Nas texturas dos Adventurers, as células (0,0), (1,0) e (2,0) são sempre pele, cabelo e olhos.
 *
 * O shader:
 *  - recolore essas três células para a cor escolhida, preservando o sombreado do gradiente
 *    (luminância do texel ÷ luminância do centro da célula);
 *  - aplica a tinta da região só nas demais células, para pintar a roupa sem pintar a pele.
 */

export interface PaletteUniforms {
  readonly uSkin: IUniform<Color>;
  readonly uHair: IUniform<Color>;
  readonly uEyes: IUniform<Color>;
  /** 1 = recolorir, 0 = cor original, por canal (pele, cabelo, olhos). */
  readonly uRecolor: IUniform<Vector3>;
}

export function createPaletteUniforms(): PaletteUniforms {
  return {
    uSkin: { value: new Color("#ffffff") },
    uHair: { value: new Color("#ffffff") },
    uEyes: { value: new Color("#ffffff") },
    uRecolor: { value: new Vector3(0, 0, 0) },
  };
}

const CHANNEL_UNIFORM: Record<PaletteColor, keyof Omit<PaletteUniforms, "uRecolor">> = {
  skin: "uSkin",
  hair: "uHair",
  eyes: "uEyes",
};
const CHANNEL_INDEX: Record<PaletteColor, "x" | "y" | "z"> = { skin: "x", hair: "y", eyes: "z" };

export function setPaletteColor(uniforms: PaletteUniforms, channel: PaletteColor, hex: string | null): void {
  uniforms.uRecolor.value[CHANNEL_INDEX[channel]] = hex ? 1 : 0;
  if (hex) uniforms[CHANNEL_UNIFORM[channel]].value.set(hex);
}

const FRAGMENT_UNIFORMS = /* glsl */ `
uniform vec3 uTint;
uniform float uPalette;
uniform vec3 uSkin;
uniform vec3 uHair;
uniform vec3 uEyes;
uniform vec3 uRecolor;
`;

const MAP_FRAGMENT = /* glsl */ `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec2 paletteCell = floor( clamp( vMapUv, 0.0, 0.9999 ) * vec2( 8.0, 4.0 ) );
  vec3 regionTint = uTint;
  if ( uPalette > 0.5 && paletteCell.y < 0.5 && paletteCell.x < 2.5 ) {
    vec3 target = paletteCell.x < 0.5 ? uSkin : ( paletteCell.x < 1.5 ? uHair : uEyes );
    float enabled = paletteCell.x < 0.5 ? uRecolor.x : ( paletteCell.x < 1.5 ? uRecolor.y : uRecolor.z );
    vec3 cellMid = texture2D( map, ( paletteCell + 0.5 ) / vec2( 8.0, 4.0 ) ).rgb;
    const vec3 lumaWeights = vec3( 0.2126, 0.7152, 0.0722 );
    float shade = dot( sampledDiffuseColor.rgb, lumaWeights ) / max( dot( cellMid, lumaWeights ), 1e-3 );
    sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, target * clamp( shade, 0.0, 1.6 ), enabled );
    regionTint = vec3( 1.0 );
  }
  diffuseColor *= vec4( regionTint, 1.0 ) * sampledDiffuseColor;
#endif
`;

export interface PaletteMaterialHandle {
  readonly material: MeshStandardMaterial;
  readonly tint: IUniform<Color>;
}

/**
 * Prepara um MeshStandardMaterial (já clonado) para o recolor.
 * `palette` = false para texturas sem o layout de pele/cabelo/olhos (pack Skeletons, props).
 */
export function applyPaletteShader(
  material: MeshStandardMaterial,
  shared: PaletteUniforms,
  palette: boolean,
): PaletteMaterialHandle {
  const tint: IUniform<Color> = { value: new Color("#ffffff") };
  const paletteFlag: IUniform<number> = { value: palette ? 1 : 0 };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTint = tint;
    shader.uniforms.uPalette = paletteFlag;
    shader.uniforms.uSkin = shared.uSkin;
    shader.uniforms.uHair = shared.uHair;
    shader.uniforms.uEyes = shared.uEyes;
    shader.uniforms.uRecolor = shared.uRecolor;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_UNIFORMS}`)
      .replace("#include <map_fragment>", MAP_FRAGMENT);
  };
  // Mesmo código de shader para todos: o three reaproveita o programa compilado.
  material.customProgramCacheKey = () => "kaykit-palette-v1";
  material.needsUpdate = true;
  return { material, tint };
}
