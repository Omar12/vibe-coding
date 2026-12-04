/**
 * Custom post-processing effects for the `postprocessing` library.
 * Each effect is a real GPU shader operating on the rendered HDR image.
 */
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector2, Vector3, Vector4 } from 'three';

/* ------------------------------------------------------------------ */
/* Optics: thin-lens depth of field + exposure + white balance +       */
/* optical vignetting + focus guide. Runs on linear HDR light.         */
/* ------------------------------------------------------------------ */

const opticsFrag = /* glsl */ `
uniform float uExposure;
uniform vec3 uWbGain;
uniform float uDofOn;
uniform float uFocalMm;
uniform float uFNumber;
uniform float uFocusMm;
uniform float uSensorW;
uniform vec2 uRefSize;
uniform float uMaxBlur;
uniform float uSamples;
uniform float uFocusGuide;
uniform float uCocLimit;
uniform float uVignette;
uniform float uVignetteSoft;

// Thin-lens circle of confusion diameter on the sensor, in mm.
float cocMm(float depth) {
  float d = max(-getViewZ(depth) * 1000.0, 1.0);
  return uFocalMm * uFocalMm * abs(d - uFocusMm) / (uFNumber * d * max(uFocusMm - uFocalMm, 1.0));
}

// Blur radius in reference pixels (long side = uRefSize.x or y).
float cocRadius(float depth) {
  return min(0.5 * cocMm(depth) / uSensorW * uRefSize.x, uMaxBlur);
}

float ignoise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 col = inputColor.rgb;

  if (uDofOn > 0.5 && uMaxBlur > 0.5) {
    float centerR = cocRadius(depth);
    vec2 px = 1.0 / uRefSize;
    vec3 acc = col;
    float tot = 1.0;
    float rot = ignoise(gl_FragCoord.xy) * 6.2831853;
    float n = uSamples;
    float spacing = uMaxBlur / sqrt(n) * 0.9;
    for (int i = 0; i < 256; i++) {
      if (float(i) >= uSamples) break;
      float fi = float(i) + 0.5;
      float radius = uMaxBlur * sqrt(fi / n);
      float ang = fi * 2.39996323 + rot;
      vec2 tc = uv + vec2(cos(ang), sin(ang)) * px * radius;
      // Snap to a texel centre so colour and depth describe the same pixel
      // (bilinear colour blends at silhouettes would otherwise inherit background blur).
      tc = (floor(tc * resolution) + 0.5) / resolution;
      vec3 sc = texture2D(inputBuffer, tc).rgb;
      float sd = readDepth(tc);
      float sr = cocRadius(sd);
      // Background samples may not bleed over a sharper foreground pixel.
      if (sd > depth) sr = min(sr, centerR * 2.0);
      float m = smoothstep(max(radius - spacing, 0.0), radius + spacing * 0.25, sr);
      acc += mix(acc / tot, sc, m);
      tot += 1.0;
    }
    col = acc / tot;
  }

  // Sensor exposure and white balance act on linear light.
  col *= uExposure * uWbGain;

  // Optical vignetting (cos^4-like falloff approximation).
  if (uVignette > 0.0) {
    vec2 d = (uv - 0.5) * vec2(aspect, 1.0);
    float r = length(d) / length(vec2(aspect, 1.0) * 0.5);
    float start = mix(0.85, 0.05, uVignetteSoft);
    col *= 1.0 - uVignette * smoothstep(start, 1.1, r);
  }

  if (uFocusGuide > 0.5) {
    float c = cocMm(depth);
    float inFocus = 1.0 - smoothstep(uCocLimit * 0.8, uCocLimit * 1.25, c);
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(0.1, 1.0, 0.25) * max(lum, 0.15) * 1.6, inFocus * 0.55);
  }

  outputColor = vec4(col, inputColor.a);
}
`;

export class OpticsEffect extends Effect {
  constructor() {
    super('OpticsEffect', opticsFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['uExposure', new Uniform(1)],
        ['uWbGain', new Uniform(new Vector3(1, 1, 1))],
        ['uDofOn', new Uniform(1)],
        ['uFocalMm', new Uniform(50)],
        ['uFNumber', new Uniform(2.8)],
        ['uFocusMm', new Uniform(2000)],
        ['uSensorW', new Uniform(36)],
        ['uRefSize', new Uniform(new Vector2(1620, 1080))],
        ['uMaxBlur', new Uniform(20)],
        ['uSamples', new Uniform(96)],
        ['uFocusGuide', new Uniform(0)],
        ['uCocLimit', new Uniform(0.029)],
        ['uVignette', new Uniform(0)],
        ['uVignetteSoft', new Uniform(0.5)],
      ]),
    });
  }
  u(name: string) {
    return this.uniforms.get(name)!;
  }
}

/* ------------------------------------------------------------------ */
/* Lateral chromatic aberration: R and B magnified differently.        */
/* ------------------------------------------------------------------ */

const caFrag = /* glsl */ `
uniform float uAmount;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uAmount <= 0.0) { outputColor = inputColor; return; }
  vec2 d = uv - 0.5;
  float k = uAmount * 0.014;
  vec3 c = vec3(0.0);
  // 3 taps per channel to smear rather than double the image.
  for (int i = 0; i < 3; i++) {
    float t = (float(i) + 1.0) / 3.0;
    c.r += texture2D(inputBuffer, uv - d * k * t).r;
    c.g += texture2D(inputBuffer, uv - d * k * t * 0.15).g;
    c.b += texture2D(inputBuffer, uv + d * k * t).b;
  }
  outputColor = vec4(c / 3.0, inputColor.a);
}
`;

export class ChromaticAberrationFx extends Effect {
  constructor() {
    super('ChromaticAberrationFx', caFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([['uAmount', new Uniform(0)]]),
    });
  }
}

/* ------------------------------------------------------------------ */
/* Lens flare: analytic glow, starburst, streak, ghosts and halo from  */
/* every light whose emitter is on screen and not occluded.            */
/* ------------------------------------------------------------------ */

export const MAX_FLARES = 6;

const flareFrag = /* glsl */ `
uniform vec4 uLights[${MAX_FLARES}];   // xy = uv, z = distance (m), w = strength
uniform vec3 uColors[${MAX_FLARES}];
uniform float uIntensity;

float visibility(vec2 p, float dist) {
  float vis = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec2 q = p + vec2(float(x), float(y)) * texelSize * 3.0;
      if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
      float sceneDist = -getViewZ(readDepth(q));
      vis += step(dist * 0.97, sceneDist);
    }
  }
  return vis / 9.0;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec3 add = vec3(0.0);
  if (uIntensity > 0.0) {
    for (int i = 0; i < ${MAX_FLARES}; i++) {
      vec4 L = uLights[i];
      if (L.w <= 0.0) continue;
      float vis = visibility(L.xy, L.z) * L.w;
      if (vis <= 0.001) continue;
      vec3 lc = uColors[i];
      vec2 d = (uv - L.xy) * vec2(aspect, 1.0);
      float r = length(d);
      float ang = atan(d.y, d.x);
      // Core glow and veiling glare.
      float glow = exp(-r * 18.0) * 1.2 + 0.0025 / (r * r + 0.0025) * 0.35;
      // Six-blade aperture starburst.
      float burst = pow(abs(cos(ang * 3.0 + 0.3)), 60.0) * exp(-r * 5.0) * 0.8;
      // Horizontal streak (anamorphic-style).
      float streak = exp(-abs(d.y) * 160.0) * exp(-abs(d.x) * 2.2) * 0.35;
      vec3 f = lc * (glow + burst + streak);
      // Ghosts mirrored through the optical centre.
      vec2 axis = vec2(0.5) - L.xy;
      for (int g = 0; g < 5; g++) {
        float fg = float(g);
        float offs = 0.45 + fg * 0.38;
        vec2 gp = L.xy + axis * offs * 2.0;
        float size = 0.025 + 0.03 * fract(fg * 0.618 + 0.2);
        float gr = length((uv - gp) * vec2(aspect, 1.0));
        float ghost = smoothstep(size, size * 0.55, gr) * 0.12;
        vec3 gt = mix(vec3(0.4, 0.8, 1.0), vec3(1.0, 0.55, 0.3), fract(fg * 0.37));
        f += lc * gt * ghost;
      }
      // Halo ring centred on the light.
      float hr = r;
      float halo = exp(-pow((hr - 0.42) * 22.0, 2.0)) * 0.06;
      float spectral = 0.5 + 0.5 * sin(hr * 60.0);
      f += lc * halo * mix(vec3(1.0, 0.4, 0.3), vec3(0.3, 0.6, 1.0), spectral);
      add += f * vis;
    }
  }
  outputColor = vec4(inputColor.rgb + add * uIntensity, inputColor.a);
}
`;

export class LensFlareFx extends Effect {
  lights: Vector4[];
  colors: Vector3[];
  constructor() {
    const lights = Array.from({ length: MAX_FLARES }, () => new Vector4());
    const colors = Array.from({ length: MAX_FLARES }, () => new Vector3(1, 1, 1));
    super('LensFlareFx', flareFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ['uLights', new Uniform(lights)],
        ['uColors', new Uniform(colors)],
        ['uIntensity', new Uniform(0)],
      ]),
    });
    this.lights = lights;
    this.colors = colors;
  }
}

/* ------------------------------------------------------------------ */
/* Grade: display-referred tonal and colour adjustments after the tone */
/* curve, in a gamma-encoded (perceptual) space.                       */
/* ------------------------------------------------------------------ */

const gradeFrag = /* glsl */ `
uniform float uContrast;
uniform float uHighlights;
uniform float uShadows;
uniform float uSaturation;
uniform float uGamma;
uniform float uIsoOn;
uniform float uIsoHue;
uniform float uIsoRange;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = pow(clamp(inputColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);

  // Shadows / highlights: luminance-masked lift or pull.
  float l = dot(c, W);
  float shMask = 1.0 - smoothstep(0.0, 0.55, l);
  float hiMask = smoothstep(0.45, 1.0, l);
  float dl = uShadows * 0.35 * shMask + uHighlights * 0.35 * hiMask;
  c = clamp(c + dl, 0.0, 1.0);

  // Contrast around middle grey (0.5 encoded), soft-clipped.
  c = clamp((c - 0.5) * (1.0 + uContrast) + 0.5, 0.0, 1.0);

  // Saturation and colour isolation.
  l = dot(c, W);
  vec3 grey = vec3(l);
  float keep = uSaturation;
  if (uIsoOn > 0.5) {
    vec3 hsl = RGBToHSL(c);
    float dh = abs(hsl.x * 360.0 - uIsoHue);
    dh = min(dh, 360.0 - dh);
    float halfR = uIsoRange * 0.5;
    float mask = 1.0 - smoothstep(halfR, halfR + 12.0, dh);
    mask *= smoothstep(0.06, 0.18, hsl.y);
    c = mix(grey, mix(grey, c, uSaturation), mask);
  } else {
    c = mix(grey, c, keep);
  }
  c = max(c, 0.0);

  // Gamma (mid-tone power curve).
  c = pow(c, vec3(1.0 / uGamma));

  outputColor = vec4(pow(c, vec3(2.2)), inputColor.a);
}
`;

export class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', gradeFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['uContrast', new Uniform(0)],
        ['uHighlights', new Uniform(0)],
        ['uShadows', new Uniform(0)],
        ['uSaturation', new Uniform(1)],
        ['uGamma', new Uniform(1)],
        ['uIsoOn', new Uniform(0)],
        ['uIsoHue', new Uniform(0)],
        ['uIsoRange', new Uniform(30)],
      ]),
    });
  }
}

/* ------------------------------------------------------------------ */
/* Sharpen (unsharp mask) / soften, resolution independent.            */
/* ------------------------------------------------------------------ */

const sharpenFrag = /* glsl */ `
uniform float uAmount;
uniform float uScale;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (abs(uAmount) < 0.001) { outputColor = inputColor; return; }
  float r = uScale * (uAmount < 0.0 ? 2.5 : 1.0);
  vec2 t = texelSize * r;
  vec3 blur = texture2D(inputBuffer, uv + vec2(t.x, 0.0)).rgb + texture2D(inputBuffer, uv - vec2(t.x, 0.0)).rgb
    + texture2D(inputBuffer, uv + vec2(0.0, t.y)).rgb + texture2D(inputBuffer, uv - vec2(0.0, t.y)).rgb;
  blur *= 2.0;
  blur += texture2D(inputBuffer, uv + t).rgb + texture2D(inputBuffer, uv - t).rgb
    + texture2D(inputBuffer, uv + vec2(t.x, -t.y)).rgb + texture2D(inputBuffer, uv + vec2(-t.x, t.y)).rgb;
  blur = (blur + inputColor.rgb * 4.0) / 16.0;
  vec3 c = uAmount > 0.0
    ? inputColor.rgb + (inputColor.rgb - blur) * uAmount * 2.0
    : mix(inputColor.rgb, blur, min(-uAmount * 1.2, 1.0));
  outputColor = vec4(max(c, 0.0), inputColor.a);
}
`;

export class SharpenEffect extends Effect {
  constructor() {
    super('SharpenEffect', sharpenFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([
        ['uAmount', new Uniform(0)],
        ['uScale', new Uniform(1)],
      ]),
    });
  }
}

/* ------------------------------------------------------------------ */
/* Film grain: luminance-dependent, resolution independent.            */
/* ------------------------------------------------------------------ */

const grainFrag = /* glsl */ `
uniform float uAmount;
uniform float uSize;
uniform float uSeed;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uAmount <= 0.0) { outputColor = inputColor; return; }
  // Grain cells defined relative to a 1080-line frame so captures match the preview.
  vec2 p = uv * vec2(1080.0 * aspect, 1080.0) / uSize + uSeed * 17.0;
  float g = (vnoise(p) + vnoise(p * 1.7 + 3.1) + vnoise(p * 2.9 - 7.3)) / 3.0 - 0.5;
  vec3 c = inputColor.rgb;
  float l = dot(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), vec3(0.2126, 0.7152, 0.0722));
  // Film grain is most visible in the mid-tones.
  float w = 0.25 + 3.0 * l * (1.0 - l);
  vec3 enc = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + g * uAmount * 0.55 * w;
  outputColor = vec4(pow(clamp(enc, 0.0, 1.0), vec3(2.2)), inputColor.a);
}
`;

export class GrainEffect extends Effect {
  constructor() {
    super('GrainEffect', grainFrag, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['uAmount', new Uniform(0)],
        ['uSize', new Uniform(1.2)],
        ['uSeed', new Uniform(0)],
      ]),
    });
  }
}
