/**
 * Post-processing pipeline. Framework-agnostic: owns an EffectComposer and
 * maps a StudioConfig onto shader uniforms. Order follows a real imaging chain:
 *
 *  1. Render (linear HDR, half float, MSAA)
 *  2. Optics: thin-lens DoF, exposure, white balance, optical vignette
 *  3. Lens: chromatic aberration, bloom, lens flare (still linear HDR)
 *  4. Tone curve (film/sensor response), then display-referred grade
 *  5. Anti-aliasing (SMAA). Not MSAA: blended edge pixels would carry
 *     background depth into the depth-of-field gather and halo the subject.
 *  6. Output: sharpening, grain (applied last, as on a print or scan)
 */
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { HalfFloatType, type Camera, type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three';
import { aspectValue, circleOfConfusionMm, COC_LIMIT_MM, sensorSize } from '../../config/optics';
import type { StudioConfig, ToneMapping } from '../../config/types';
import { ChromaticAberrationFx, GradeEffect, GrainEffect, LensFlareFx, MAX_FLARES, OpticsEffect, SharpenEffect } from './effects';

export interface FlareSource {
  position: Vector3;
  color: [number, number, number];
  /** 0..1+, already includes intensity and emitter facing. */
  strength: number;
}

export interface FrameInputs {
  config: StudioConfig;
  focusDistance: number;
  flareSources: FlareSource[];
  /** True while rendering a capture: viewing aids are switched off. */
  capturing: boolean;
  /** False for the studio (work camera) view, where lens simulation makes no sense. */
  photoCamera: boolean;
}

const TONE: Record<ToneMapping, ToneMappingMode> = {
  agx: ToneMappingMode.AGX,
  aces: ToneMappingMode.ACES_FILMIC,
  neutral: ToneMappingMode.NEUTRAL,
  linear: ToneMappingMode.LINEAR,
};

/** Quality changes only sample density (noise), never the amount of blur. */
const DOF_MAX_BLUR = 60;
const DOF_QUALITY = {
  low: { samples: 48, cap: DOF_MAX_BLUR },
  medium: { samples: 96, cap: DOF_MAX_BLUR },
  high: { samples: 192, cap: DOF_MAX_BLUR },
};

const REF_LONG = 1620;

export function whiteBalanceGains(temperature: number, tint: number): [number, number, number] {
  let r = 1 + 0.32 * temperature;
  let g = 1 - 0.22 * tint;
  let b = 1 - 0.32 * temperature;
  r *= 1 + 0.1 * tint;
  b *= 1 + 0.1 * tint;
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return [r / luma, g / luma, b / luma];
}

export class PostPipeline {
  readonly composer: EffectComposer;
  private renderPass: RenderPass;
  private optics = new OpticsEffect();
  private ca = new ChromaticAberrationFx();
  private bloom: BloomEffect;
  private flare = new LensFlareFx();
  private tone: ToneMappingEffect;
  private grade = new GradeEffect();
  private sharpen = new SharpenEffect();
  private grain = new GrainEffect();
  private lensPass: EffectPass;
  private passes: EffectPass[];
  private frame = 0;
  private tmp = new Vector3();
  private height = 1;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.15, intensity: 0, radius: 0.6 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.renderPass = new RenderPass(scene, camera);
    const opticsPass = new EffectPass(camera, this.optics);
    this.lensPass = new EffectPass(camera, this.ca, this.bloom, this.flare);
    const tonePass = new EffectPass(camera, this.tone, this.grade);
    const aaPass = new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.HIGH }));
    const outputPass = new EffectPass(camera, this.sharpen, this.grain);
    this.passes = [opticsPass, this.lensPass, tonePass, aaPass, outputPass];
    this.composer.addPass(this.renderPass);
    for (const p of this.passes) this.composer.addPass(p);
  }

  setCamera(camera: Camera) {
    this.composer.setMainCamera(camera);
  }

  setSize(width: number, height: number) {
    this.height = height;
    this.composer.setSize(width, height, false);
  }

  update(input: FrameInputs, camera: PerspectiveCamera) {
    const { config } = input;
    const cam = config.camera;
    const fx = config.effects;
    const aspect = aspectValue(cam.aspect);
    this.frame += 1;

    // --- Optics
    const o = this.optics;
    const dofOn = cam.dofEnabled && input.photoCamera;
    o.u('uExposure').value = Math.pow(2, fx.exposure);
    const wb = whiteBalanceGains(fx.temperature, fx.tint);
    (o.u('uWbGain').value as Vector3).set(wb[0], wb[1], wb[2]);
    o.u('uDofOn').value = dofOn ? 1 : 0;
    o.u('uFocalMm').value = cam.focalLength;
    o.u('uFNumber').value = cam.aperture;
    o.u('uFocusMm').value = input.focusDistance * 1000;
    const sensor = sensorSize(aspect);
    o.u('uSensorW').value = sensor.w;
    const ref = aspect >= 1 ? [REF_LONG, REF_LONG / aspect] : [REF_LONG * aspect, REF_LONG];
    (o.u('uRefSize').value as { set: (x: number, y: number) => void }).set(ref[0], ref[1]);
    const q = DOF_QUALITY[cam.dofQuality];
    // Size the sampling disc to the largest blur actually present (background at infinity or near foreground).
    const cocInf = circleOfConfusionMm(cam.focalLength, cam.aperture, input.focusDistance, 1e5);
    const cocNear = circleOfConfusionMm(cam.focalLength, cam.aperture, input.focusDistance, Math.max(0.15, input.focusDistance * 0.4));
    const maxR = (0.5 * Math.max(cocInf, cocNear)) / sensor.w * ref[0];
    o.u('uMaxBlur').value = Math.min(q.cap, Number.isFinite(maxR) ? maxR : q.cap);
    o.u('uSamples').value = q.samples;
    o.u('uFocusGuide').value = config.overlays.focusGuide && !input.capturing && input.photoCamera ? 1 : 0;
    o.u('uCocLimit').value = COC_LIMIT_MM;
    o.u('uVignette').value = fx.vignette;
    o.u('uVignetteSoft').value = fx.vignetteSoftness;

    // --- Lens
    this.ca.uniforms.get('uAmount')!.value = fx.chromaticAberration;
    this.bloom.intensity = fx.bloomIntensity;
    this.bloom.luminanceMaterial.threshold = fx.bloomThreshold;
    this.bloom.mipmapBlurPass.radius = fx.bloomRadius;
    this.flare.uniforms.get('uIntensity')!.value = input.photoCamera ? fx.lensFlare : 0;
    this.updateFlares(input.flareSources, camera, fx.lensFlare > 0 && input.photoCamera);
    this.lensPass.enabled = fx.chromaticAberration > 0 || fx.bloomIntensity > 0 || (fx.lensFlare > 0 && input.photoCamera);

    // --- Tone + grade
    if (this.tone.mode !== TONE[fx.toneMapping]) this.tone.mode = TONE[fx.toneMapping];
    const g = this.grade.uniforms;
    g.get('uContrast')!.value = fx.contrast;
    g.get('uHighlights')!.value = fx.highlights;
    g.get('uShadows')!.value = fx.shadows;
    g.get('uSaturation')!.value = fx.saturation;
    g.get('uGamma')!.value = fx.gamma;
    g.get('uIsoOn')!.value = fx.colorIsolation ? 1 : 0;
    g.get('uIsoHue')!.value = fx.isolationHue;
    g.get('uIsoRange')!.value = fx.isolationRange;

    // --- Output
    this.sharpen.uniforms.get('uAmount')!.value = fx.sharpness;
    this.sharpen.uniforms.get('uScale')!.value = Math.max(1, this.height / 1080);
    this.grain.uniforms.get('uAmount')!.value = fx.grain;
    this.grain.uniforms.get('uSize')!.value = fx.grainSize;
    // Frozen while capturing so the exported frame is deterministic.
    if (!input.capturing) this.grain.uniforms.get('uSeed')!.value = (this.frame % 64) * 0.731;
  }

  private updateFlares(sources: FlareSource[], camera: PerspectiveCamera, on: boolean) {
    const lights = this.flare.lights;
    for (let i = 0; i < MAX_FLARES; i++) {
      const s = sources[i];
      lights[i].set(0, 0, 0, 0);
      if (!on || !s || s.strength <= 0) continue;
      const v = this.tmp.copy(s.position).applyMatrix4(camera.matrixWorldInverse);
      const dist = -v.z;
      if (dist <= camera.near) continue;
      v.copy(s.position).project(camera);
      const u = v.x * 0.5 + 0.5;
      const w = v.y * 0.5 + 0.5;
      const edge = Math.min(u, 1 - u, w, 1 - w);
      if (edge < -0.02) continue;
      const fade = Math.min(1, Math.max(0, (edge + 0.02) / 0.08));
      lights[i].set(u, w, dist, s.strength * fade);
      this.flare.colors[i].set(s.color[0], s.color[1], s.color[2]);
    }
  }

  render(delta: number) {
    this.composer.render(delta);
  }

  dispose() {
    for (const p of this.passes) p.dispose();
    this.renderPass.dispose();
    this.composer.dispose();
  }
}
