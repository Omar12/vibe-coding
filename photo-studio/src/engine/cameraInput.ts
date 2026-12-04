/**
 * DOM input -> camera config patches. Moving the camera (orbit, dolly, pan)
 * and zooming the lens (focal length) are deliberately separate gestures.
 *
 *  Mouse:  left-drag orbit · right/shift-drag pan · wheel dolly · Alt/Ctrl+wheel zoom · double-click focus
 *  Touch:  1 finger orbit · 2-finger drag pan · pinch dolly (or zoom, per pinch mode)
 *  Keys:   A/D or ←/→ orbit · ↑/↓ orbit height · W/S dolly · [ ] zoom · Q/E roll · Shift+arrows pan
 */
import { Raycaster, Vector2, Vector3 } from 'three';
import { aspectValue, horizontalFov } from '../config/optics';
import type { CameraConfig } from '../config/types';
import { engineState } from './engineState';

export interface CameraInputOptions {
  getCamera: () => CameraConfig;
  patch: (p: Partial<CameraConfig>) => void;
  hud: (text: string) => void;
  isLocked: () => boolean;
  getPinchMode: () => 'dolly' | 'zoom';
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

const raycaster = new Raycaster();

/** Distance from the photo camera to the first surface under a normalised screen point (0..1, y down). */
export function pickFocusDistance(x: number, y: number): number | null {
  const cam = engineState.photoCamera;
  const scene = engineState.scene;
  if (!cam || !scene) return null;
  raycaster.setFromCamera(new Vector2(x * 2 - 1, -(y * 2 - 1)), cam);
  raycaster.layers.set(0);
  const hits = raycaster.intersectObjects(scene.children, true).filter((h) => (h.object as { isMesh?: boolean }).isMesh);
  if (!hits.length) return null;
  // Convert ray length into distance along the optical axis (focus is a plane).
  const dir = raycaster.ray.direction;
  const forward = cam.getWorldDirection(new Vector3());
  const cos = dir.dot(forward);
  return hits[0].distance * cos;
}

export function attachCameraInput(el: HTMLElement, o: CameraInputOptions): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let mode: 'orbit' | 'pan' | null = null;
  let pinchStart = 0;
  let pinchBase = { distance: 0, focalLength: 0 };
  let last = { x: 0, y: 0 };

  const describeDolly = (c: CameraConfig) => `DOLLY · camera moves · ${c.distance.toFixed(2)} m from subject`;
  const describeZoom = (c: CameraConfig) =>
    `ZOOM · lens changes · ${Math.round(c.focalLength)} mm (${horizontalFov(c.focalLength, aspectValue(c.aspect)).toFixed(1)}° FOV)`;

  const pan = (dx: number, dy: number) => {
    const c = o.getCamera();
    const h = el.clientHeight || 1;
    const vfov = (2 * Math.atan(24 / (2 * c.focalLength)) * 180) / Math.PI;
    const scale = (2 * c.distance * Math.tan((vfov * Math.PI) / 360)) / h;
    const az = (c.azimuth * Math.PI) / 180;
    const el2 = (c.elevation * Math.PI) / 180;
    // Camera right and up vectors (ignoring roll).
    const right = [Math.cos(az), 0, -Math.sin(az)];
    const up = [-Math.sin(az) * Math.sin(el2), Math.cos(el2), -Math.cos(az) * Math.sin(el2)];
    o.patch({
      targetX: clamp(c.targetX - (right[0] * dx - up[0] * dy) * scale, -10, 10),
      targetY: clamp(c.targetY - (-up[1] * dy) * scale, 0, 5),
      targetZ: clamp(c.targetZ - (right[2] * dx - up[2] * dy) * scale, -10, 10),
    });
    o.hud('PAN · camera and pivot move sideways');
  };

  const orbit = (dx: number, dy: number) => {
    const c = o.getCamera();
    o.patch({ azimuth: Math.round(wrap(c.azimuth - dx * 0.3) * 10) / 10, elevation: Math.round(clamp(c.elevation + dy * 0.2, -30, 85) * 10) / 10 });
    o.hud('ORBIT · camera circles the pivot');
  };

  const onPointerDown = (e: PointerEvent) => {
    if (o.isLocked()) return;
    el.setPointerCapture(e.pointerId);
    el.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      mode = e.button === 2 || e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
      last = { x: e.clientX, y: e.clientY };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      const c = o.getCamera();
      pinchBase = { distance: c.distance, focalLength: c.focalLength };
      last = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      mode = null;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId) || o.isLocked()) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && mode) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (mode === 'orbit') orbit(dx, dy);
      else pan(dx, dy);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const ratio = pinchStart / Math.max(1, d);
      if (o.getPinchMode() === 'dolly') {
        o.patch({ distance: clamp(pinchBase.distance * ratio, 0.4, 30) });
        o.hud(describeDolly(o.getCamera()));
      } else {
        o.patch({ focalLength: clamp(pinchBase.focalLength / ratio, 12, 400) });
        o.hud(describeZoom(o.getCamera()));
      }
      pan(mid.x - last.x, mid.y - last.y);
      last = mid;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) mode = null;
    if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      last = { ...p };
      mode = 'orbit';
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (o.isLocked()) return;
    e.preventDefault();
    const c = o.getCamera();
    const k = Math.exp(clamp(e.deltaY, -100, 100) * 0.0015);
    if (e.altKey || e.ctrlKey || e.metaKey) {
      o.patch({ focalLength: Math.round(clamp(c.focalLength / k, 12, 400)) });
      o.hud(describeZoom(o.getCamera()));
    } else {
      o.patch({ distance: Math.round(clamp(c.distance * k, 0.4, 30) * 100) / 100 });
      o.hud(describeDolly(o.getCamera()));
    }
  };

  const onDblClick = (e: MouseEvent) => {
    if (o.isLocked()) return;
    const r = el.getBoundingClientRect();
    const d = pickFocusDistance((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (d && d > 0.05) {
      o.patch({ autoFocus: false, focusDistance: Math.round(clamp(d, 0.3, 50) * 100) / 100 });
      o.hud(`FOCUS · set to ${d.toFixed(2)} m (autofocus off)`);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (o.isLocked() || e.target !== el) return;
    const c = o.getCamera();
    const step = e.altKey ? 0.25 : 1;
    const key = e.key.toLowerCase();
    let handled = true;
    if (e.shiftKey && key.startsWith('arrow')) {
      const px = 20 * step;
      if (key === 'arrowleft') pan(-px, 0);
      if (key === 'arrowright') pan(px, 0);
      if (key === 'arrowup') pan(0, -px);
      if (key === 'arrowdown') pan(0, px);
    } else if (key === 'a' || key === 'arrowleft') orbit(-12 * step, 0);
    else if (key === 'd' || key === 'arrowright') orbit(12 * step, 0);
    else if (key === 'arrowup') orbit(0, 10 * step);
    else if (key === 'arrowdown') orbit(0, -10 * step);
    else if (key === 'w' || key === 's') {
      const f = key === 'w' ? 0.95 : 1.05;
      o.patch({ distance: Math.round(clamp(c.distance * (step === 1 ? f : 1 + (f - 1) / 4), 0.4, 30) * 100) / 100 });
      o.hud(describeDolly(o.getCamera()));
    } else if (key === '[' || key === ']') {
      const f = key === ']' ? 1.06 : 1 / 1.06;
      o.patch({ focalLength: Math.round(clamp(c.focalLength * f, 12, 400)) });
      o.hud(describeZoom(o.getCamera()));
    } else if (key === 'q' || key === 'e') {
      o.patch({ roll: clamp(c.roll + (key === 'q' ? -1 : 1) * step, -45, 45) });
      o.hud(`ROLL · ${o.getCamera().roll.toFixed(1)}°`);
    } else handled = false;
    if (handled) e.preventDefault();
  };

  const onContext = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerup', onPointerUp);
  el.addEventListener('pointercancel', onPointerUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('dblclick', onDblClick);
  el.addEventListener('keydown', onKey);
  el.addEventListener('contextmenu', onContext);
  return () => {
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('pointermove', onPointerMove);
    el.removeEventListener('pointerup', onPointerUp);
    el.removeEventListener('pointercancel', onPointerUp);
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('dblclick', onDblClick);
    el.removeEventListener('keydown', onKey);
    el.removeEventListener('contextmenu', onContext);
  };
}
