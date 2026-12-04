import { SUBJECT_BY_ID, subjectFocusPoint } from '../config/catalog';
import { lightColorHex } from '../config/color';
import { illuminanceAtSubject } from '../config/lighting';
import { aspectValue, depthOfField, diagonalFov, effectiveFocusDistance, formatDistance, horizontalFov, magnification, verticalFov } from '../config/optics';
import { LIGHT_FIELDS_BY_TYPE, lightIntensityUnit } from '../config/registry';
import { MAX_LIGHTS, type LightConfig, type LightPresetId } from '../config/types';
import { LIGHT_PRESETS } from '../presets/lightPresets';
import { useStore, type RightTab } from '../state/store';
import { ChipRow, Field, LightField, Panel } from './controls';

const TABS: { id: RightTab; label: string }[] = [
  { id: 'camera', label: 'Camera' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'effects', label: 'Effects' },
  { id: 'overlays', label: 'Overlays' },
];

function CameraTab() {
  const cam = useStore((s) => s.config.camera);
  const subject = useStore((s) => s.config.subject);
  const setValue = useStore((s) => s.setValue);
  const a = aspectValue(cam.aspect);
  const fd = effectiveFocusDistance(cam, subjectFocusPoint(subject));
  const dof = depthOfField(cam.focalLength, cam.aperture, fd);
  const focusToSubject = () => {
    setValue('camera.focusDistance', Math.round(effectiveFocusDistance({ ...cam, autoFocus: true }, subjectFocusPoint(subject)) * 100) / 100);
  };
  return (
    <>
      <Panel title="Position (moves the camera)">
        <p className="hint">Drag in the viewport to orbit, use the scroll wheel to dolly, right-drag or Shift-drag to pan.</p>
        <Field k="camera.distance" readout={<>Camera-to-subject {formatDistance(fd)}</>} />
        <Field k="camera.azimuth" />
        <Field k="camera.elevation" />
        <Field k="camera.targetY" />
        <Field k="camera.targetX" />
        <Field k="camera.targetZ" />
        <Field k="camera.roll" />
        <button
          className="btn small"
          onClick={() => useStore.getState().patchConfig({ camera: SUBJECT_BY_ID[subject.id].framing })}
        >
          Reframe on subject
        </button>
      </Panel>
      <Panel title="Lens (field of view)">
        <p className="hint">Alt or Ctrl + scroll wheel zooms. Zooming changes the field of view only, the camera does not move.</p>
        <Field
          k="camera.focalLength"
          readout={
            <>
              FOV {horizontalFov(cam.focalLength, a).toFixed(1)}° H · {verticalFov(cam.focalLength, a).toFixed(1)}° V · {diagonalFov(cam.focalLength, a).toFixed(1)}° D
            </>
          }
        />
        <ChipRow options={[16, 24, 35, 50, 85, 135, 200]} value={cam.focalLength} onPick={(v) => setValue('camera.focalLength', v)} format={(v) => `${v}mm`} />
        <Field k="camera.aspect" />
      </Panel>
      <Panel title="Focus & depth of field">
        <Field k="camera.aperture" />
        <ChipRow options={[1.4, 2, 2.8, 4, 5.6, 8, 11, 16]} value={cam.aperture} onPick={(v) => setValue('camera.aperture', v)} format={(v) => `f/${v}`} />
        <Field k="camera.autoFocus" />
        <Field k="camera.focusDistance" disabled={cam.autoFocus} readout={cam.autoFocus ? <>Autofocus: {formatDistance(fd)} (subject focus point)</> : <>Double-click in the viewport to focus on a surface</>} />
        {!cam.autoFocus && (
          <button className="btn small" onClick={focusToSubject}>
            Focus on subject
          </button>
        )}
        <Field k="camera.dofEnabled" />
        <Field k="camera.dofQuality" />
        <div className="stats">
          <div>
            <span>Near limit</span>
            <b>{formatDistance(dof.near)}</b>
          </div>
          <div>
            <span>Far limit</span>
            <b>{formatDistance(dof.far)}</b>
          </div>
          <div>
            <span>Depth of field</span>
            <b>{formatDistance(dof.total)}</b>
          </div>
          <div>
            <span>Hyperfocal</span>
            <b>{formatDistance(dof.hyperfocal)}</b>
          </div>
          <div>
            <span>Magnification</span>
            <b>1:{(1 / magnification(cam.focalLength, fd)).toFixed(0)}</b>
          </div>
        </div>
      </Panel>
    </>
  );
}

function stopsLabel(e: number, ref: number) {
  if (e <= 0 || ref <= 0) return '—';
  const s = Math.log2(e / ref);
  return `${s >= 0 ? '+' : ''}${s.toFixed(1)} stops vs brightest`;
}

function LightEditor({ light, keyIllum }: { light: LightConfig; keyIllum: number }) {
  const applyPreset = useStore((s) => s.applyLightPreset);
  const setLightValue = useStore((s) => s.setLightValue);
  const fields = LIGHT_FIELDS_BY_TYPE[light.type];
  const E = illuminanceAtSubject(light);
  const preset = LIGHT_PRESETS.find((p) => p.id === light.preset);
  return (
    <>
      <Panel title="Modifier preset">
        <div className="chips wrap">
          {LIGHT_PRESETS.map((p) => (
            <button key={p.id} className={`chip ${light.preset === p.id ? 'on' : ''}`} title={p.summary} onClick={() => applyPreset(light.id, p.id as LightPresetId)}>
              {p.label}
            </button>
          ))}
        </div>
        {preset && (
          <div className="note">
            <b>{preset.label}:</b> {preset.summary}
            <div className="fid-note">
              <span className="badge fid-approximation">SIM</span> {preset.fidelityNote}
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Source">
        <div className="ctl">
          <div className="ctl-head">
            <span className="ctl-label">Name</span>
          </div>
          <input className="text" value={light.name} maxLength={40} onChange={(e) => setLightValue(light.id, 'name', e.target.value)} />
        </div>
        <LightField light={light} field="enabled" />
        <LightField light={light} field="type" />
        <LightField
          light={light}
          field="intensity"
          unit={lightIntensityUnit(light.type)}
          readout={
            <>
              ≈ {E.toFixed(1)} lux at subject · {stopsLabel(E, keyIllum)}
            </>
          }
        />
        <LightField light={light} field="hue" readout={<span className="swatch" style={{ background: lightColorHex(light.hue, light.saturation) }} />} />
        <LightField light={light} field="saturation" />
        {fields.includes('width') && <LightField light={light} field="width" />}
        {fields.includes('height') && <LightField light={light} field="height" />}
      </Panel>
      <Panel title="Placement">
        <p className="hint">Position is measured around the subject. Drag the light in the overhead diagram, or switch to Studio view to use the 3D gizmo.</p>
        <LightField light={light} field="azimuth" />
        <LightField light={light} field="elevation" />
        <LightField light={light} field="distance" />
        <LightField light={light} field="aimYaw" />
        <LightField light={light} field="aimPitch" />
      </Panel>
      {(fields.includes('outerAngle') || fields.includes('range')) && (
        <Panel title="Beam & falloff">
          {fields.includes('outerAngle') && <LightField light={light} field="outerAngle" />}
          {fields.includes('innerAngle') && <LightField light={light} field="innerAngle" />}
          {fields.includes('range') && <LightField light={light} field="range" />}
        </Panel>
      )}
      {fields.includes('castShadow') && (
        <Panel title="Shadows">
          <LightField light={light} field="castShadow" />
          {light.castShadow && (
            <>
              <LightField light={light} field="shadowSoftness" />
              <LightField light={light} field="shadowBias" />
            </>
          )}
          {light.type === 'area' && <p className="hint">Area-light shadows are approximated by a hidden soft spot light that carries 60% of this light.</p>}
        </Panel>
      )}
    </>
  );
}

function LightingTab() {
  const lights = useStore((s) => s.config.lights);
  const selectedId = useStore((s) => s.ui.selectedLightId);
  const setUi = useStore((s) => s.setUi);
  const { addLight, duplicateLight, removeLight, setLightValue } = useStore.getState();
  const selected = lights.find((l) => l.id === selectedId) ?? lights[0];
  const keyIllum = Math.max(0, ...lights.map(illuminanceAtSubject));
  return (
    <>
      <Panel
        title={`Lights (${lights.length}/${MAX_LIGHTS})`}
        right={
          <button className="btn small" onClick={addLight} disabled={lights.length >= MAX_LIGHTS} data-testid="add-light">
            + Add
          </button>
        }
      >
        {lights.length === 0 && <p className="hint">No lights. Only ambient and environment light remain. Add a light to start shaping the subject.</p>}
        <ul className="light-list">
          {lights.map((l) => (
            <li key={l.id} className={l.id === selected?.id ? 'sel' : ''} onClick={() => setUi('selectedLightId', l.id)}>
              <input
                type="checkbox"
                checked={l.enabled}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setLightValue(l.id, 'enabled', e.target.checked)}
                aria-label={`Enable ${l.name}`}
              />
              <span className="swatch" style={{ background: lightColorHex(l.hue, l.saturation) }} />
              <span className="lname">{l.name}</span>
              <span className="ltype">{l.type}</span>
              <span className="lstat">{stopsLabel(illuminanceAtSubject(l), keyIllum).replace(' vs brightest', '')}</span>
            </li>
          ))}
        </ul>
        {selected && (
          <div className="row-btns">
            <button className="btn small" onClick={() => duplicateLight(selected.id)} disabled={lights.length >= MAX_LIGHTS}>
              Duplicate
            </button>
            <button className="btn small danger" onClick={() => removeLight(selected.id)}>
              Remove
            </button>
          </div>
        )}
      </Panel>
      {selected && <LightEditor key={selected.id} light={selected} keyIllum={keyIllum} />}
    </>
  );
}

function EffectsTab() {
  const fx = useStore((s) => s.config.effects);
  return (
    <>
      <Panel title="Exposure & tone">
        <Field k="effects.exposure" />
        <Field k="effects.toneMapping" />
        <Field k="effects.contrast" />
        <Field k="effects.highlights" />
        <Field k="effects.shadows" />
        <Field k="effects.gamma" />
      </Panel>
      <Panel title="Colour">
        <Field k="effects.temperature" />
        <Field k="effects.tint" />
        <Field k="effects.saturation" />
        <Field k="effects.colorIsolation" />
        {fx.colorIsolation && (
          <>
            <Field k="effects.isolationHue" readout={<span className="swatch wide" style={{ background: lightColorHex(fx.isolationHue, 1) }} />} />
            <Field k="effects.isolationRange" />
          </>
        )}
      </Panel>
      <Panel title="Lens character">
        <Field k="effects.bloomIntensity" />
        <Field k="effects.bloomThreshold" />
        <Field k="effects.bloomRadius" />
        <Field k="effects.lensFlare" readout={fx.lensFlare > 0 ? <>Flare appears only when a light or the sun is visible to the lens.</> : undefined} />
        <Field k="effects.chromaticAberration" />
        <Field k="effects.vignette" />
        <Field k="effects.vignetteSoftness" />
      </Panel>
      <Panel title="Texture">
        <Field k="effects.sharpness" />
        <Field k="effects.grain" />
        <Field k="effects.grainSize" />
      </Panel>
    </>
  );
}

function OverlaysTab() {
  const pinch = useStore((s) => s.ui.pinchMode);
  const setUi = useStore((s) => s.setUi);
  return (
    <>
      <Panel title="Composition & focus aids">
        <p className="hint">Overlays help you compose. They are never included in captured images.</p>
        <Field k="overlays.grid" />
        <Field k="overlays.focusGuide" />
        <Field k="overlays.focusPoint" />
        <Field k="overlays.horizon" />
        <Field k="overlays.lightHelpers" />
        <Field k="overlays.overheadMap" />
      </Panel>
      <Panel title="Touch & keyboard">
        <div className="ctl">
          <div className="ctl-head">
            <span className="ctl-label">Two-finger pinch does</span>
          </div>
          <ChipRow options={['dolly', 'zoom'] as const as unknown as ('dolly' | 'zoom')[]} value={pinch} onPick={(v) => setUi('pinchMode', v)} format={(v) => (v === 'dolly' ? 'Dolly (move)' : 'Zoom (lens)')} />
        </div>
        <table className="keys">
          <tbody>
            <tr><td>Drag</td><td>Orbit camera</td></tr>
            <tr><td>Right / Shift-drag</td><td>Pan</td></tr>
            <tr><td>Wheel</td><td>Dolly (camera moves)</td></tr>
            <tr><td>Alt/Ctrl + wheel</td><td>Zoom (focal length)</td></tr>
            <tr><td>Double-click</td><td>Focus on surface</td></tr>
            <tr><td>A/D ←/→</td><td>Orbit</td></tr>
            <tr><td>↑/↓</td><td>Orbit height</td></tr>
            <tr><td>W/S</td><td>Dolly in/out</td></tr>
            <tr><td>[ / ]</td><td>Zoom out/in</td></tr>
            <tr><td>Q/E</td><td>Roll</td></tr>
            <tr><td>Shift+arrows</td><td>Pan</td></tr>
            <tr><td>Alt + key</td><td>Fine steps</td></tr>
          </tbody>
        </table>
        <p className="hint">Click the viewport first to give it keyboard focus.</p>
      </Panel>
    </>
  );
}

export function RightSidebar() {
  const tab = useStore((s) => s.ui.rightTab);
  const setUi = useStore((s) => s.setUi);
  return (
    <aside className="sidebar right">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setUi('rightTab', t.id)} data-testid={`tab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="scroll">
        {tab === 'camera' && <CameraTab />}
        {tab === 'lighting' && <LightingTab />}
        {tab === 'effects' && <EffectsTab />}
        {tab === 'overlays' && <OverlaysTab />}
      </div>
    </aside>
  );
}
