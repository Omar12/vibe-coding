/** UI-level actions that coordinate the store and the engine (capture, compare, recipes). */
import { aspectValue } from '../config/optics';
import type { DeepPartial, StudioConfig } from '../config/types';
import { engineState, requestCapture, waitForConfig } from '../engine/engineState';
import { RECIPE_BY_ID } from '../presets/recipes';
import { downloadBlob } from '../presets/storage';
import { useStore } from './store';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function captureSize(longEdge: number, config: StudioConfig): { width: number; height: number } {
  const a = aspectValue(config.camera.aspect);
  const max = Math.min(longEdge, engineState.maxTextureSize);
  return a >= 1 ? { width: max, height: Math.round(max / a) } : { width: Math.round(max * a), height: max };
}

/** Render a clean frame from the photo camera. Switches to camera view first if needed. */
export async function renderPhoto(longEdge: number): Promise<string> {
  const { ui, setUi } = useStore.getState();
  if (ui.viewMode !== 'camera') {
    setUi('viewMode', 'camera');
    await nextFrame();
    await nextFrame();
  }
  // Make sure the latest settings have actually reached the scene before reading pixels.
  const latest = useStore.getState().config;
  await waitForConfig(latest, 2);
  const { width, height } = captureSize(longEdge, latest);
  return requestCapture(width, height);
}

export async function capturePng() {
  const s = useStore.getState();
  s.setUi('busy', true);
  try {
    const url = await renderPhoto(s.ui.captureLongEdge);
    const blob = await (await fetch(url)).blob();
    const { width, height } = captureSize(s.ui.captureLongEdge, s.config);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadBlob(blob, `photo-studio-${width}x${height}-${stamp}.png`);
    s.toast(`Saved PNG ${width}×${height}`);
  } catch (err) {
    s.toast(`Capture failed: ${(err as Error).message}`);
  } finally {
    useStore.getState().setUi('busy', false);
  }
}

/** Store the current frame and settings as the "before" state for comparison. */
export async function snapshotBefore() {
  const s = useStore.getState();
  const el = document.querySelector('[data-viewport-canvas]') as HTMLElement | null;
  const longEdge = el ? Math.max(el.clientWidth, el.clientHeight) * Math.min(2, window.devicePixelRatio || 1) : 1600;
  const image = await renderPhoto(Math.round(longEdge));
  const cfg = structuredClone(useStore.getState().config);
  s.setUi('compare', { ...useStore.getState().ui.compare, beforeImage: image, beforeConfig: cfg });
  s.toast('Before snapshot taken. Change settings, then compare.');
}

export function setCompare(active: boolean) {
  const s = useStore.getState();
  if (active && !s.ui.compare.beforeImage) {
    s.toast('Take a "before" snapshot first');
    return;
  }
  s.setUi('compare', { ...s.ui.compare, active });
}

/** If the camera moved since the snapshot, the comparison is no longer like-for-like. */
export function compareCameraMismatch(): boolean {
  const { ui, config } = useStore.getState();
  const b = ui.compare.beforeConfig;
  if (!b) return false;
  return JSON.stringify(b.camera) !== JSON.stringify(config.camera);
}

export function restoreBeforeCamera() {
  const { ui, patchConfig } = useStore.getState();
  if (ui.compare.beforeConfig) patchConfig({ camera: ui.compare.beforeConfig.camera });
}

export function applyRecipe(id: string) {
  const r = RECIPE_BY_ID[id];
  if (!r) return;
  const s = useStore.getState();
  s.resetAll();
  useStore.getState().patchConfig(r.patch);
  s.setUi('activeRecipeId', id);
  s.toast(`Applied "${r.title}". Every setting is still editable.`);
}

export async function applyExerciseStep(patch: DeepPartial<StudioConfig> | undefined, snapshot?: boolean, compare?: boolean) {
  const s = useStore.getState();
  if (patch) s.patchConfig(patch);
  if (snapshot) await snapshotBefore();
  if (compare) setCompare(true);
}
