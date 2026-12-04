import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { subjectFocusPoint } from '../config/catalog';
import { cameraPosition, effectiveFocusDistance } from '../config/optics';
import type { StudioConfig } from '../config/types';
import { engineState, HELPER_LAYER } from './engineState';

const tmpTarget = new Vector3();
const tmpPos = new Vector3();

/** Apply camera settings to a three.js camera. Pure function of the config. */
export function applyCameraConfig(cam: PerspectiveCamera, config: StudioConfig) {
  const c = config.camera;
  const p = cameraPosition(c);
  cam.position.set(p[0], p[1], p[2]);
  tmpTarget.set(c.targetX, c.targetY, c.targetZ);
  cam.up.set(0, 1, 0);
  cam.lookAt(tmpTarget);
  cam.rotateZ((-c.roll * Math.PI) / 180);
  cam.filmGauge = 36;
  cam.setFocalLength(c.focalLength);
  cam.updateMatrixWorld();
}

/**
 * The photographic camera. Its transform and lens are derived every frame
 * from the config; nothing else may move it.
 */
export function PhotoCamera({ config, active }: { config: StudioConfig; active: boolean }) {
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  const camRef = useRef<PerspectiveCamera>(null!);
  if (!camRef.current) {
    camRef.current = new PerspectiveCamera(40, 1.5, 0.05, 400);
    camRef.current.name = 'PhotoCamera';
  }
  const cfg = useRef(config);
  cfg.current = config;

  useLayoutEffect(() => {
    engineState.photoCamera = camRef.current;
    return () => {
      if (engineState.photoCamera === camRef.current) engineState.photoCamera = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (active) set({ camera: camRef.current });
  }, [active, set]);

  useEffect(() => {
    const cam = camRef.current;
    cam.aspect = size.width / Math.max(1, size.height);
    cam.updateProjectionMatrix();
  }, [size.width, size.height]);

  useFrame(() => {
    const cam = camRef.current;
    if (engineState.capturing) return;
    applyCameraConfig(cam, cfg.current);
    const showHelpers = active && cfg.current.overlays.lightHelpers;
    if (showHelpers) cam.layers.enable(HELPER_LAYER);
    else cam.layers.disable(HELPER_LAYER);
  }, -2);

  return <primitive object={camRef.current} />;
}

export function focusDistanceFor(config: StudioConfig): number {
  return effectiveFocusDistance(config.camera, subjectFocusPoint(config.subject));
}

export function photoCameraWorldPosition(config: StudioConfig): Vector3 {
  const p = cameraPosition(config.camera);
  return tmpPos.set(p[0], p[1], p[2]);
}
