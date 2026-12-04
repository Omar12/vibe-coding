/**
 * Mutable, non-serialisable runtime state shared between engine modules
 * (three.js objects, per-frame derived data). Never holds settings: those
 * live only in StudioConfig.
 */
import type { Object3D, PerspectiveCamera, Scene } from 'three';
import type { FlareSource } from './postfx/pipeline';

export const HELPER_LAYER = 1;

export interface CaptureRequest {
  width: number;
  height: number;
  resolve: (dataUrl: string) => void;
  reject: (err: Error) => void;
}

export const engineState = {
  photoCamera: null as PerspectiveCamera | null,
  scene: null as Scene | null,
  flareSources: [] as FlareSource[],
  /** Sun and other set lights that can flare. */
  envFlareSources: [] as FlareSource[],
  /** Light objects by id, so studio-view gizmos can attach to them. */
  lightObjects: new Map<string, Object3D>(),
  /** Projected focus point for the reticle overlay (normalised 0..1, y down). */
  focusScreen: { x: 0.5, y: 0.5, visible: false },
  capturing: false,
  /** The config object the last rendered frame was built from (lets callers wait for a change to reach the GPU). */
  frameConfig: null as unknown,
  frameCount: 0,
  captureQueue: [] as CaptureRequest[],
  maxTextureSize: 4096,
  fps: 0,
};

/** Resolve once a frame has been rendered from `config` (or newer), plus `extra` frames for shadow maps etc. */
export function waitForConfig(config: unknown, extra = 1, timeoutMs = 5000): Promise<void> {
  const start = performance.now();
  return new Promise((resolve) => {
    let seenAt = -1;
    const tick = () => {
      if (seenAt < 0 && engineState.frameConfig === config) seenAt = engineState.frameCount;
      if ((seenAt >= 0 && engineState.frameCount - seenAt >= extra) || performance.now() - start > timeoutMs) resolve();
      else requestAnimationFrame(tick);
    };
    tick();
  });
}

/** Request a clean render of the photo camera at an exact resolution. Resolves to a PNG data URL. */
export function requestCapture(width: number, height: number): Promise<string> {
  return new Promise((resolve, reject) => {
    engineState.captureQueue.push({ width, height, resolve, reject });
  });
}
