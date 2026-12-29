// effects - water, glints, snow cover, outlines and rim glow.
import * as THREE from 'three';
import { patchMaterial } from '../core/patch.js';
import { glsl, NOISE_GLSL } from '../core/glsl/chunks.js';
import { createSurface } from '../surfaces/index.js';
import { glintTexture } from '../textures/glow.js';

/**
 * Water for rivers, ponds and lakes: a calm, glossy, dark blue-green surface (the sim's river / pond / steamboat
 * water and the cockpit demo's lakes all landed near 0x2f5f74 .. 0x31607a), with moving ripples drawn as a normal
 * perturbation from two drifting noise fields. Made for horizontal surfaces (y up). Returns a MeshStandardMaterial;
 * material.userData.water = { awTime, awRipple, awRippleScale, awFlow }: advance awTime.value (s) every frame.
 */
export function waterMaterial({ color = 0x2f5f74, roughness = 0.08, metalness = 0, opacity = 0.9, ripple = 0.35, rippleScale = 0.35, flow = [0.4, 0.15], envMap = 'sky', envMapIntensity = 1 } = {}) {
  const m = createSurface({ color, roughness, metalness, transparent: opacity < 1, opacity, envMap, envMapIntensity });
  const U = { awTime: { value: 0 }, awRipple: { value: ripple }, awRippleScale: { value: rippleScale }, awFlow: { value: new THREE.Vector2(...flow) } };
  patchMaterial(m, {
    key: 'water-ripples',
    uniforms: U,
    vertexPars: 'varying vec3 vAwWaterPos;',
    vertex: { begin_vertex: `{
  vec4 awP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  awP = instanceMatrix * awP;
#endif
  vAwWaterPos = (modelMatrix * awP).xyz;
}` },
    fragmentPars: `varying vec3 vAwWaterPos;\nuniform float awTime, awRipple, awRippleScale;\nuniform vec2 awFlow;\n${glsl(NOISE_GLSL)}
float awWaterH(vec2 p) {
  return awValueNoise2(p + awFlow * awTime) * 0.6 + awValueNoise2(p * 2.3 - awFlow.yx * awTime * 1.7) * 0.4;
}`,
    fragment: {
      normal_fragment_maps: `{
  vec2 awP = vAwWaterPos.xz * awRippleScale;
  float awE = 0.05;
  float awH = awWaterH(awP);
  vec2 awG = vec2(awWaterH(awP + vec2(awE, 0.0)) - awH, awWaterH(awP + vec2(0.0, awE)) - awH) / awE;
  vec3 awN = normalize(vec3(-awG.x * awRipple, 1.0, -awG.y * awRipple));
  normal = normalize((viewMatrix * vec4(awN, 0.0)).xyz);
}`,
    },
  });
  m.userData.water = U;
  return m;
}

/**
 * A sparkle sprite material (four-point star; the sim's gold-toilet glint): additive, not tone mapped. Animate the
 * opacity for a twinkle.
 */
export function glintMaterial({ color = 0xffffff, opacity = 1 } = {}) {
  return new THREE.SpriteMaterial({ map: glintTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
}

/**
 * Snow cover on up-facing surfaces of any lit material (sim weather.js patchSnowMaterial; trees whiten the same way):
 * slope-based, one shared amount uniform for the whole scene. Returns { awSnow, awSnowColor }.
 */
export function snowCover(material, { amount = 1, color = 0xe6edf9, uniforms = null } = {}) {
  const U = uniforms || { awSnow: { value: amount }, awSnowColor: { value: new THREE.Color(color) } };
  patchMaterial(material, {
    key: 'snow-cover',
    uniforms: U,
    fragmentPars: 'uniform float awSnow;\nuniform vec3 awSnowColor;',
    fragment: {
      normal_fragment_maps: `if (awSnow > 0.0) {
  vec3 awUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float awS = smoothstep(0.55, 0.88, dot(normalize(normal), awUp)) * awSnow;
  diffuseColor.rgb = mix(diffuseColor.rgb, awSnowColor, awS * 0.85);
}`,
    },
  });
  return U;
}

/**
 * An outline shell (inverted hull): draw a second mesh with this material and the same geometry; back faces pushed
 * out along the normals by `width` meters (ground-school plane3d.js / saucer3d.js highlight outlines; people's
 * clothing layers push the same way). Smooth normals give the cleanest line. Returns a MeshBasicMaterial;
 * userData.outline = { awOutlineWidth }.
 */
export function outlineMaterial({ color = 0xffd25a, width = 0.02, opacity = 1 } = {}) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, toneMapped: false, transparent: opacity < 1, opacity });
  const U = { awOutlineWidth: { value: width } };
  patchMaterial(m, {
    key: 'outline',
    uniforms: U,
    vertexPars: 'uniform float awOutlineWidth;',
    vertex: { begin_vertex: 'transformed += normalize(normal) * awOutlineWidth;' },
  });
  m.userData.outline = U;
  return m;
}

/**
 * A rim (fresnel) glow shell: additive, brightest where the surface turns away from the eye (force fields, the
 * saucer's cloak shimmer and heat glow in hangar doily/build.js, selection highlights). power ~1.5..4.
 */
export function rimGlowMaterial({ color = 0x66ccff, power = 2.2, amount = 1, bands = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, amount: { value: amount }, bands: { value: bands }, time: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vPos;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `uniform vec3 color; uniform float power, amount, bands, time;
varying vec3 vN; varying vec3 vV; varying vec3 vPos;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float facing = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
  float fres = pow(1.0 - facing, max(power, 0.5));
  float band = mix(1.0, 0.55 + 0.45 * sin(vPos.y * 13.0 + time * 3.1), clamp(bands, 0.0, 1.0));
  float a = amount * (0.12 + 0.88 * fres) * band;
  gl_FragColor = vec4(color * a, a);
}`,
  });
}
