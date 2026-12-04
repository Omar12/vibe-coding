import { OrbitControls, TransformControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  BoxGeometry,
} from 'three';
import { SUBJECT_BY_ID } from '../config/catalog';
import { depthOfField, toSpherical } from '../config/optics';
import type { StudioConfig } from '../config/types';
import { engineState } from './engineState';
import { focusDistanceFor } from './PhotoCamera';
import { setHelperLayer } from './StudioLights';

/**
 * Draws the photo camera body, its frustum, the focus plane and the
 * near/far limits of the depth of field, for the studio (overhead) view.
 */
function CameraRigHelper({ config }: { config: StudioConfig }) {
  const { group, lines, body } = useMemo(() => {
    const group = new Group();
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(new Array(3 * 2 * 36).fill(0), 3));
    const lines = new LineSegments(geo, new LineBasicMaterial({ vertexColors: false, color: '#ffd166', toneMapped: false }));
    const body = new Mesh(new BoxGeometry(0.14, 0.1, 0.18), new MeshBasicMaterial({ color: '#ffd166', wireframe: true, toneMapped: false }));
    group.add(lines, body);
    setHelperLayer(group);
    return { group, lines, body };
  }, []);
  useEffect(
    () => () => {
      lines.geometry.dispose();
      (lines.material as LineBasicMaterial).dispose();
      body.geometry.dispose();
      (body.material as MeshBasicMaterial).dispose();
    },
    [lines, body],
  );
  const cfg = useRef(config);
  cfg.current = config;

  useFrame(() => {
    const cam = engineState.photoCamera;
    if (!cam) return;
    const c = cfg.current;
    body.position.copy(cam.position);
    body.quaternion.copy(cam.quaternion);
    const fd = focusDistanceFor(c);
    const dof = depthOfField(c.camera.focalLength, c.camera.aperture, fd);
    const planes = [Math.max(0.3, dof.near), fd, Math.min(Number.isFinite(dof.far) ? dof.far : 60, 60)];
    const tanY = Math.tan((cam.fov * Math.PI) / 360);
    const tanX = tanY * cam.aspect;
    const pos = lines.geometry.getAttribute('position') as Float32BufferAttribute;
    let i = 0;
    const push = (x: number, y: number, z: number) => {
      const v = cam.localToWorld(new Object3D().position.set(x, y, z));
      pos.setXYZ(i++, v.x, v.y, v.z);
    };
    const far = planes[2];
    // Frustum edges to the far DoF plane.
    for (const [sx, sy] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      push(0, 0, 0);
      push(sx * tanX * far, sy * tanY * far, -far);
    }
    // Rectangles at near-DoF, focus and far-DoF.
    for (const d of planes) {
      const corners = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ];
      for (let k = 0; k < 4; k++) {
        const a = corners[k];
        const b = corners[(k + 1) % 4];
        push(a[0] * tanX * d, a[1] * tanY * d, -d);
        push(b[0] * tanX * d, b[1] * tanY * d, -d);
      }
    }
    while (i < pos.count) pos.setXYZ(i++, cam.position.x, cam.position.y, cam.position.z);
    pos.needsUpdate = true;
    lines.geometry.computeBoundingSphere();
  });

  return <primitive object={group} />;
}

function LightGizmo({
  config,
  selectedLightId,
  onLightMoved,
}: {
  config: StudioConfig;
  selectedLightId: string | null;
  onLightMoved: (id: string, patch: { azimuth: number; elevation: number; distance: number }) => void;
}) {
  const [target, setTarget] = useState<Object3D | null>(null);
  const handle = useMemo(() => new Object3D(), []);
  const dragging = useRef(false);
  const center = SUBJECT_BY_ID[config.subject.id].lightCenter;
  const light = config.lights.find((l) => l.id === selectedLightId);

  useLayoutEffect(() => {
    setTarget(light ? handle : null);
  }, [light, handle]);

  useFrame(() => {
    if (!light || dragging.current) return;
    const obj = engineState.lightObjects.get(light.id);
    if (obj) handle.position.copy(obj.position);
  });

  if (!light || !target) return <primitive object={handle} />;
  return (
    <>
      <primitive object={handle} />
      <TransformControls
        object={target}
        mode="translate"
        size={0.8}
        onMouseDown={() => (dragging.current = true)}
        onMouseUp={() => (dragging.current = false)}
        onObjectChange={() => {
          const p = handle.position;
          const s = toSpherical(p.x - center[0], Math.max(0.05 - center[1], p.y - center[1]), p.z - center[2]);
          onLightMoved(light.id, {
            azimuth: Math.round(s.azimuth),
            elevation: Math.round(Math.max(-60, Math.min(89, s.elevation))),
            distance: Math.round(Math.max(0.3, Math.min(15, s.distance)) * 100) / 100,
          });
        }}
      />
    </>
  );
}

/** Free work camera with orbit controls and light gizmos. */
export function StudioView({
  config,
  active,
  selectedLightId,
  onLightMoved,
}: {
  config: StudioConfig;
  active: boolean;
  selectedLightId: string | null;
  onLightMoved: (id: string, patch: { azimuth: number; elevation: number; distance: number }) => void;
}) {
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  const cam = useMemo(() => {
    const c = new PerspectiveCamera(45, 1, 0.05, 500);
    c.position.set(6, 6, 7);
    c.layers.enableAll();
    return c;
  }, []);
  useLayoutEffect(() => {
    if (active) set({ camera: cam });
  }, [active, cam, set]);
  useEffect(() => {
    cam.aspect = size.width / Math.max(1, size.height);
    cam.updateProjectionMatrix();
  }, [cam, size.width, size.height]);

  return (
    <>
      <primitive object={cam} />
      <CameraRigHelper config={config} />
      {active && (
        <>
          <OrbitControls camera={cam} makeDefault target={[0, 1, 0]} enableDamping={false} />
          <LightGizmo config={config} selectedLightId={selectedLightId} onLightMoved={onLightMoved} />
        </>
      )}
    </>
  );
}
