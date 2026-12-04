import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { subjectFocusPoint } from '../config/catalog';
import { aspectValue, depthOfField, effectiveFocusDistance, formatDistance, horizontalFov } from '../config/optics';
import { attachCameraInput } from '../engine/cameraInput';
import { engineState } from '../engine/engineState';
import { StudioCanvas } from '../engine/StudioCanvas';
import { compareCameraMismatch, restoreBeforeCamera, setCompare } from '../state/actions';
import { useStore } from '../state/store';
import { OverheadMap } from './OverheadMap';

function useBoxSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

function Grid({ type }: { type: string }) {
  if (type === 'none') return null;
  const lines: number[] = type === 'thirds' ? [1 / 3, 2 / 3] : type === 'golden' ? [0.382, 0.618] : [0.5];
  return (
    <svg className="grid-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
      {lines.map((p) => (
        <g key={p}>
          <line x1={p * 100} y1={0} x2={p * 100} y2={100} />
          <line x1={0} y1={p * 100} x2={100} y2={p * 100} />
        </g>
      ))}
      {type !== 'center' && lines.flatMap((x) => lines.map((y) => <circle key={`${x}-${y}`} cx={x * 100} cy={y * 100} r={0.7} />))}
    </svg>
  );
}

function FocusReticle() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = ref.current;
      const f = engineState.focusScreen;
      if (el) {
        el.style.left = `${f.x * 100}%`;
        el.style.top = `${f.y * 100}%`;
        el.style.opacity = f.visible ? '1' : '0';
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="reticle" />;
}

function Horizon({ roll }: { roll: number }) {
  const level = Math.abs(roll) < 0.5;
  return (
    <div className="horizon">
      <div className="ref" />
      <div className={`line ${level ? 'level' : ''}`} style={{ transform: `rotate(${roll}deg)` }} />
      <span>{roll.toFixed(1)}°</span>
    </div>
  );
}

function Fps() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      if (ref.current) ref.current.textContent = `${engineState.fps.toFixed(0)} fps`;
    }, 500);
    return () => clearInterval(id);
  }, []);
  return <span ref={ref} className="fps" />;
}

function CompareOverlay() {
  const compare = useStore((s) => s.ui.compare);
  const setUi = useStore((s) => s.setUi);
  useStore((s) => s.config.camera); // re-render on camera change for mismatch check
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  if (!compare.active || !compare.beforeImage) return null;
  const mismatch = compareCameraMismatch();
  const move = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    setUi('compare', { ...useStore.getState().ui.compare, split: Math.min(1, Math.max(0, (clientX - r.left) / r.width)) });
  };
  return (
    <div
      ref={ref}
      className="compare"
      onPointerDown={(e) => {
        dragging.current = true;
        (e.target as Element).setPointerCapture(e.pointerId);
        move(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && move(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
    >
      <img src={compare.beforeImage} alt="Before" style={{ clipPath: `inset(0 ${(1 - compare.split) * 100}% 0 0)` }} draggable={false} />
      <div className="divider" style={{ left: `${compare.split * 100}%` }} />
      <span className="tag l">BEFORE</span>
      <span className="tag r">AFTER</span>
      {mismatch && (
        <div className="compare-warn">
          The camera has moved since the snapshot, so this is not a like-for-like comparison.
          <button className="btn small" onClick={(e) => (e.stopPropagation(), restoreBeforeCamera())} onPointerDown={(e) => e.stopPropagation()}>
            Restore before camera
          </button>
        </div>
      )}
      <button className="btn small close" onPointerDown={(e) => e.stopPropagation()} onClick={() => setCompare(false)}>
        Exit compare
      </button>
    </div>
  );
}

export function Viewport() {
  const config = useStore((s) => s.config);
  const ui = useStore((s) => s.ui);
  const outer = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const { w, h } = useBoxSize(outer);
  const [hud, setHud] = useState<{ text: string; t: number } | null>(null);

  const aspect = aspectValue(config.camera.aspect);
  const pad = 16;
  const availW = Math.max(100, w - pad * 2);
  const availH = Math.max(100, h - pad * 2);
  const fw = Math.floor(availW / availH > aspect ? availH * aspect : availW);
  const fh = Math.floor(fw / aspect);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    return attachCameraInput(el, {
      getCamera: () => useStore.getState().config.camera,
      patch: (p) => useStore.getState().patchConfig({ camera: p }),
      hud: (text) => setHud({ text, t: Date.now() }),
      isLocked: () => useStore.getState().ui.viewMode !== 'camera' || useStore.getState().ui.compare.active,
      getPinchMode: () => useStore.getState().ui.pinchMode,
    });
  }, []);

  useEffect(() => {
    if (!hud) return;
    const id = setTimeout(() => setHud((x) => (x && Date.now() - x.t >= 1400 ? null : x)), 1500);
    return () => clearTimeout(id);
  }, [hud]);

  const fd = effectiveFocusDistance(config.camera, subjectFocusPoint(config.subject));
  const dof = depthOfField(config.camera.focalLength, config.camera.aperture, fd);
  const photo = ui.viewMode === 'camera';

  return (
    <main className="viewport" ref={outer}>
      <div className="frame" ref={frame} style={{ width: fw, height: fh }} tabIndex={0} data-viewport-canvas aria-label="Camera viewport">
        <StudioCanvas
          config={config}
          viewMode={ui.viewMode}
          selectedLightId={ui.selectedLightId}
          importedModelUrl={ui.importedModelUrl}
          onLightMoved={(id, p) => {
            const s = useStore.getState();
            s.setLightValue(id, 'azimuth', p.azimuth);
            s.setLightValue(id, 'elevation', p.elevation);
            s.setLightValue(id, 'distance', p.distance);
          }}
        />
        {photo && <Grid type={config.overlays.grid} />}
        {photo && config.overlays.focusPoint && <FocusReticle />}
        {photo && config.overlays.horizon && <Horizon roll={config.camera.roll} />}
        {!photo && <div className="mode-banner">STUDIO VIEW · free work camera · drag the gizmo to move the selected light · the yellow frustum is the photo camera with its focus and depth-of-field planes</div>}
        {hud && <div className="hud">{hud.text}</div>}
        <CompareOverlay />
        {photo && (
          <div className="readouts">
            <span>{config.camera.focalLength} mm</span>
            <span>f/{config.camera.aperture}</span>
            <span>{horizontalFov(config.camera.focalLength, aspect).toFixed(1)}° FOV</span>
            <span>focus {formatDistance(fd)}</span>
            <span>DoF {config.camera.dofEnabled ? formatDistance(dof.total) : 'off'}</span>
            <span>{config.effects.exposure >= 0 ? '+' : ''}{config.effects.exposure.toFixed(1)} EV</span>
            <Fps />
          </div>
        )}
      </div>
      {config.overlays.overheadMap && <OverheadMap />}
    </main>
  );
}
