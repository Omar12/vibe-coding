import { useRef } from 'react';
import { SUBJECT_BY_ID } from '../config/catalog';
import { lightColorHex } from '../config/color';
import { lightPlacement } from '../config/lighting';
import { aspectValue, cameraPosition, horizontalFov, toSpherical } from '../config/optics';
import { useStore } from '../state/store';

const SIZE = 220;

/**
 * Top-down lighting diagram in the style photographers sketch: subject at the
 * centre, camera with its field of view, lights with beam direction. Lights can
 * be dragged; their height is preserved while moving in plan.
 */
export function OverheadMap() {
  const config = useStore((s) => s.config);
  const selectedId = useStore((s) => s.ui.selectedLightId);
  const { setUi, setLightValue } = useStore.getState();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);

  const center = SUBJECT_BY_ID[config.subject.id].lightCenter;
  const cam = cameraPosition(config.camera);
  const placements = config.lights.map((l) => ({ l, p: lightPlacement(l, center) }));
  const extent = Math.max(
    3,
    Math.hypot(cam[0] - center[0], cam[2] - center[2]) * 1.15,
    ...placements.map(({ l, p }) => (l.type === 'directional' ? 0 : Math.hypot(p.position[0] - center[0], p.position[2] - center[2]) * 1.15)),
  );
  const scale = (SIZE / 2 - 14) / extent;
  // Plan view seen from above: +X right, +Z down (towards the default camera).
  const sx = (x: number) => SIZE / 2 + (x - center[0]) * scale;
  const sy = (z: number) => SIZE / 2 + (z - center[2]) * scale;

  const camAz = Math.atan2(config.camera.targetX - cam[0], config.camera.targetZ - cam[2]);
  const hfov = (horizontalFov(config.camera.focalLength, aspectValue(config.camera.aspect)) * Math.PI) / 180;
  const fovLen = Math.min(extent * 0.9, Math.hypot(cam[0] - center[0], cam[2] - center[2]) * 1.3);
  const wedge = [camAz - hfov / 2, camAz + hfov / 2].map((a) => [sx(cam[0] + Math.sin(a) * fovLen), sy(cam[2] + Math.cos(a) * fovLen)]);

  const onMove = (e: React.PointerEvent) => {
    const id = drag.current;
    if (!id || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * SIZE;
    const py = ((e.clientY - r.top) / r.height) * SIZE;
    const x = (px - SIZE / 2) / scale;
    const z = (py - SIZE / 2) / scale;
    const l = config.lights.find((q) => q.id === id);
    if (!l) return;
    const height = Math.sin((l.elevation * Math.PI) / 180) * l.distance;
    const s = toSpherical(x, height, z);
    setLightValue(id, 'azimuth', Math.round(s.azimuth));
    setLightValue(id, 'elevation', Math.round(Math.max(-60, Math.min(89, s.elevation))));
    setLightValue(id, 'distance', Math.round(Math.max(0.3, Math.min(15, s.distance)) * 100) / 100);
  };

  return (
    <div className="overhead" onPointerDown={(e) => e.stopPropagation()}>
      <div className="overhead-title">Overhead lighting diagram</div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        width={SIZE}
        height={SIZE}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        {[1, 2, 3, 4, 5, 6, 8, 10, 15].filter((m) => m < extent).map((m) => (
          <circle key={m} cx={SIZE / 2} cy={SIZE / 2} r={m * scale} className="ring" />
        ))}
        <polygon points={`${sx(cam[0])},${sy(cam[2])} ${wedge[0].join(',')} ${wedge[1].join(',')}`} className="fov" />
        <circle cx={SIZE / 2} cy={SIZE / 2} r={Math.max(4, 0.25 * scale)} className="subject" />
        <line x1={SIZE / 2} y1={SIZE / 2} x2={sx(center[0] + Math.sin((config.subject.rotation * Math.PI) / 180) * 0.6)} y2={sy(center[2] + Math.cos((config.subject.rotation * Math.PI) / 180) * 0.6)} className="facing" />
        <g transform={`translate(${sx(cam[0])},${sy(cam[2])}) rotate(${(-camAz * 180) / Math.PI})`}>
          <rect x={-7} y={-12} width={14} height={10} className="cam" />
          <rect x={-3} y={-2} width={6} height={4} className="cam" />
        </g>
        {placements.map(({ l, p }) => {
          const color = lightColorHex(l.hue, Math.max(0.35, l.saturation));
          const dirAng = Math.atan2(p.direction[0], p.direction[2]);
          if (l.type === 'directional') {
            const ex = sx(center[0] - p.direction[0] * extent * 0.9);
            const ey = sy(center[2] - p.direction[2] * extent * 0.9);
            return (
              <g key={l.id} opacity={l.enabled ? 1 : 0.35} onClick={() => setUi('selectedLightId', l.id)}>
                <line x1={ex} y1={ey} x2={SIZE / 2} y2={SIZE / 2} stroke={color} strokeDasharray="4 3" />
                <circle cx={ex} cy={ey} r={7} fill={color} className={l.id === selectedId ? 'sel' : ''} />
              </g>
            );
          }
          const x = sx(p.position[0]);
          const y = sy(p.position[2]);
          const beam = l.type === 'spot' ? (l.outerAngle * Math.PI) / 360 : l.type === 'area' ? 0.9 : Math.PI;
          const reach = Math.min(extent, l.distance * 1.1) * scale;
          const a1 = dirAng - beam;
          const a2 = dirAng + beam;
          return (
            <g key={l.id} opacity={l.enabled ? 1 : 0.35}>
              {l.type !== 'point' && (
                <polygon
                  points={`${x},${y} ${x + Math.sin(a1) * reach},${y + Math.cos(a1) * reach} ${x + Math.sin(a2) * reach},${y + Math.cos(a2) * reach}`}
                  fill={color}
                  opacity={0.13}
                />
              )}
              {l.type === 'point' && <circle cx={x} cy={y} r={reach * 0.5} fill={color} opacity={0.08} />}
              <line x1={x} y1={y} x2={x + Math.sin(dirAng) * reach * 0.6} y2={y + Math.cos(dirAng) * reach * 0.6} stroke={color} strokeWidth={1.5} />
              {l.type === 'area' ? (
                <rect
                  x={-(l.width * scale) / 2}
                  y={-3}
                  width={Math.max(6, l.width * scale)}
                  height={6}
                  transform={`translate(${x},${y}) rotate(${(-dirAng * 180) / Math.PI})`}
                  fill={color}
                  className={`lamp ${l.id === selectedId ? 'sel' : ''}`}
                  onPointerDown={(e) => {
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    drag.current = l.id;
                    setUi('selectedLightId', l.id);
                  }}
                />
              ) : (
                <circle
                  cx={x}
                  cy={y}
                  r={7}
                  fill={color}
                  className={`lamp ${l.id === selectedId ? 'sel' : ''}`}
                  onPointerDown={(e) => {
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    drag.current = l.id;
                    setUi('selectedLightId', l.id);
                  }}
                />
              )}
              <text x={x + 9} y={y - 8} className="lbl">
                {l.name}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="overhead-legend">Rings at 1 m steps (wider further out) · drag lights to move them, their height stays fixed</div>
    </div>
  );
}
