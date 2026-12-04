import { useRef, useState } from 'react';
import { ENVIRONMENT_BY_ID, ENVIRONMENTS, SUBJECT_BY_ID, SUBJECTS } from '../config/catalog';
import { lightColorHex } from '../config/color';
import { applyPatch } from '../config/normalize';
import { createDefaultConfig } from '../config/defaults';
import { horizontalFov, aspectValue } from '../config/optics';
import { lightIntensityUnit } from '../config/registry';
import type { StudioConfig } from '../config/types';
import { EXERCISES } from '../learn/exercises';
import { RECIPES, type Recipe } from '../presets/recipes';
import { deletePreset, downloadBlob, exportJson, importJson, listPresets, savePreset, type SavedPreset } from '../presets/storage';
import { applyExerciseStep, applyRecipe } from '../state/actions';
import { useStore, type LeftTab } from '../state/store';
import { Field, Panel } from './controls';

const TABS: { id: LeftTab; label: string }[] = [
  { id: 'scene', label: 'Scene' },
  { id: 'recipes', label: 'Recipes' },
  { id: 'learn', label: 'Learn' },
  { id: 'presets', label: 'Presets' },
];

function SceneTab() {
  const env = useStore((s) => s.config.environment);
  const subject = useStore((s) => s.config.subject);
  const importedName = useStore((s) => s.ui.importedModelName);
  const { setEnvironment, setSubject, setUi, toast } = useStore.getState();
  const [reframe, setReframe] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const meta = ENVIRONMENT_BY_ID[env.id];
  const smeta = SUBJECT_BY_ID[subject.id];

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (!/\.(glb|gltf)$/i.test(f.name)) {
      toast('Please choose a .glb or .gltf file');
      return;
    }
    const prev = useStore.getState().ui.importedModelUrl;
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(f);
    setUi('importedModelUrl', url);
    setUi('importedModelName', f.name);
    setSubject('imported', reframe);
    toast(`Loaded ${f.name}`);
  };

  return (
    <>
      <Panel title="Environment">
        <div className="cards">
          {ENVIRONMENTS.map((e) => (
            <button key={e.id} className={`card ${env.id === e.id ? 'on' : ''}`} onClick={() => setEnvironment(e.id)} data-testid={`env-${e.id}`}>
              <b>{e.label}</b>
              <span>{e.description}</span>
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={`${meta.label} conditions`}>
        {meta.fields.map((f) => (
          <Field key={f} k={`environment.${f}`} />
        ))}
      </Panel>
      <Panel title="Subject">
        <label className="check">
          <input type="checkbox" checked={reframe} onChange={(e) => setReframe(e.target.checked)} /> Reframe the camera when switching
        </label>
        <div className="cards">
          {SUBJECTS.filter((s) => s.id !== 'imported').map((s) => (
            <button key={s.id} className={`card ${subject.id === s.id ? 'on' : ''}`} onClick={() => setSubject(s.id, reframe)} data-testid={`subject-${s.id}`}>
              <b>{s.label}</b>
              <span>{s.description}</span>
            </button>
          ))}
          <button className={`card ${subject.id === 'imported' ? 'on' : ''}`} onClick={() => fileRef.current?.click()}>
            <b>Import GLTF / GLB…</b>
            <span>{importedName ? `Current: ${importedName}` : 'Load your own model. It stays in this session only.'}</span>
          </button>
          <input ref={fileRef} type="file" accept=".glb,.gltf,model/gltf-binary" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </Panel>
      {subject.id !== 'imported' && (
        <Panel title="Subject material">
          <p className="hint">{smeta.materialNote}</p>
          <Field k="subject.color" />
          <Field k="subject.roughness" />
          <Field k="subject.metalness" />
          <Field k="subject.rotation" />
        </Panel>
      )}
      {subject.id === 'imported' && (
        <Panel title="Subject">
          <p className="hint">{smeta.materialNote}</p>
          <Field k="subject.rotation" />
        </Panel>
      )}
    </>
  );
}

function recipeSummary(r: Recipe): { camera: string[]; lighting: string[]; post: string[] } {
  const c: StudioConfig = applyPatch(createDefaultConfig(), r.patch);
  const cam = c.camera;
  const e = c.effects;
  const d = createDefaultConfig().effects;
  const post: string[] = [];
  const label: Record<string, string> = {
    exposure: 'Exposure', contrast: 'Contrast', highlights: 'Highlights', shadows: 'Shadows', saturation: 'Saturation', sharpness: 'Sharpness',
    grain: 'Grain', temperature: 'Temperature', tint: 'Tint', gamma: 'Gamma', bloomIntensity: 'Bloom', lensFlare: 'Lens flare',
    chromaticAberration: 'Chromatic aberration', vignette: 'Vignette',
  };
  for (const [k, l] of Object.entries(label)) {
    const v = e[k as keyof typeof e] as number;
    if (v !== (d[k as keyof typeof d] as number)) post.push(`${l} ${v > 0 && k !== 'saturation' && k !== 'gamma' ? '+' : ''}${v}`);
  }
  post.unshift(`Tone curve: ${e.toneMapping.toUpperCase()}`);
  return {
    camera: [
      `${cam.focalLength} mm (${horizontalFov(cam.focalLength, aspectValue(cam.aspect)).toFixed(0)}° FOV) at ${cam.distance} m`,
      `f/${cam.aperture}, ${cam.aspect}`,
      `${cam.elevation > 0 ? 'Slightly above' : cam.elevation < 0 ? 'Below' : 'At'} eye level (${cam.elevation}°)${cam.roll ? `, ${cam.roll}° roll` : ''}`,
    ],
    lighting: c.lights.length
      ? c.lights.map((l) => `${l.name}: ${l.type}, ${l.azimuth}° around / ${l.elevation}° up, ${l.distance} m, ${l.intensity} ${lightIntensityUnit(l.type)}`)
      : ['No studio lights: natural light only'],
    post,
  };
}

function RecipesTab() {
  const active = useStore((s) => s.ui.activeRecipeId);
  const [open, setOpen] = useState<string | null>(active ?? 'portrait');
  return (
    <>
      <p className="hint pad">Pick a look, read what it takes, then apply it. Everything stays editable afterwards.</p>
      {RECIPES.map((r) => {
        const isOpen = open === r.id;
        const sum = isOpen ? recipeSummary(r) : null;
        return (
          <div key={r.id} className={`recipe ${isOpen ? 'open' : ''} ${active === r.id ? 'active' : ''}`}>
            <button className="recipe-head" onClick={() => setOpen(isOpen ? null : r.id)} data-testid={`recipe-${r.id}`}>
              <span>{r.title}</span>
              {active === r.id && <span className="pill">applied</span>}
            </button>
            {isOpen && sum && (
              <div className="recipe-body">
                <p className="result">{r.result}</p>
                <h4>Conditions</h4>
                <ul>{r.conditions.map((x) => <li key={x}>{x}</li>)}</ul>
                <h4>Camera</h4>
                <ul>{sum.camera.map((x) => <li key={x}>{x}</li>)}</ul>
                <h4>Lighting</h4>
                <ul>{sum.lighting.map((x) => <li key={x}>{x}</li>)}</ul>
                <h4>Post-processing</h4>
                <ul>{sum.post.map((x) => <li key={x}>{x}</li>)}</ul>
                <h4>Why it works</h4>
                <ul>{r.why.map((x) => <li key={x}>{x}</li>)}</ul>
                <button className="btn primary" onClick={() => applyRecipe(r.id)} data-testid={`apply-${r.id}`}>
                  Apply preset
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function LearnTab() {
  const activeId = useStore((s) => s.ui.activeExerciseId);
  const learning = useStore((s) => s.ui.learningMode);
  const setUi = useStore((s) => s.setUi);
  const [done, setDone] = useState<Record<string, number>>({});
  const ex = EXERCISES.find((e) => e.id === activeId);
  return (
    <>
      <div className="pad">
        <label className="check">
          <input type="checkbox" checked={learning} onChange={(e) => setUi('learningMode', e.target.checked)} /> Learning mode: explain every control inline
        </label>
        <p className="hint">Every control also has a <b>?</b> button with a full explanation. Badges show how each setting is simulated: PHY physically based, APX approximation, ART artistic effect, AID viewing aid.</p>
      </div>
      {!ex && (
        <div className="cards pad">
          {EXERCISES.map((e) => (
            <button key={e.id} className="card" onClick={() => setUi('activeExerciseId', e.id)} data-testid={`exercise-${e.id}`}>
              <b>{e.title}</b>
              <span>{e.goal}</span>
            </button>
          ))}
        </div>
      )}
      {ex && (
        <div className="exercise pad">
          <button className="btn small" onClick={() => setUi('activeExerciseId', null)}>
            ← All exercises
          </button>
          <h3>{ex.title}</h3>
          <p className="result">{ex.goal}</p>
          <p>{ex.concept}</p>
          <ol className="steps">
            {ex.steps.map((s, i) => (
              <li key={i} className={(done[ex.id] ?? -1) >= i ? 'done' : ''}>
                <p>{s.text}</p>
                {(s.patch || s.snapshot || s.compare) && (
                  <button
                    className="btn small primary"
                    onClick={async () => {
                      await applyExerciseStep(s.patch, s.snapshot, s.compare);
                      setDone((d) => ({ ...d, [ex.id]: Math.max(d[ex.id] ?? -1, i) }));
                    }}
                  >
                    {s.snapshot ? 'Set up & snapshot "before"' : s.compare ? 'Apply & compare' : 'Apply'}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <h4>What to look for</h4>
          <ul>{ex.observe.map((o) => <li key={o}>{o}</li>)}</ul>
        </div>
      )}
    </>
  );
}

function PresetsTab() {
  const [presets, setPresets] = useState<SavedPreset[]>(() => listPresets());
  const [name, setName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { setConfig, toast } = useStore.getState();
  const save = () => {
    const n = name.trim() || `Preset ${new Date().toLocaleString()}`;
    setPresets(savePreset(n, useStore.getState().config));
    setName('');
    toast(`Saved "${n}"`);
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      setConfig(importJson(await f.text()));
      toast(`Imported ${f.name}`);
    } catch (err) {
      toast(`Import failed: ${(err as Error).message}`);
    }
  };
  return (
    <>
      <Panel title="Save current setup">
        <div className="row-btns">
          <input className="text" placeholder="Preset name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <button className="btn primary small" onClick={save} data-testid="save-preset">
            Save
          </button>
        </div>
        <p className="hint">Presets are stored in this browser (localStorage). Imported 3D models are not stored.</p>
      </Panel>
      <Panel title={`Saved presets (${presets.length})`}>
        {presets.length === 0 && <p className="hint">Nothing saved yet.</p>}
        <ul className="preset-list">
          {presets.map((p) => (
            <li key={p.id}>
              <div>
                <b>{p.name}</b>
                <span>
                  {ENVIRONMENT_BY_ID[p.config.environment.id].label} · {SUBJECT_BY_ID[p.config.subject.id].label} · {p.config.lights.length} lights
                  {p.config.lights.map((l) => (
                    <i key={l.id} className="swatch" style={{ background: lightColorHex(l.hue, l.saturation) }} />
                  ))}
                </span>
              </div>
              <button className="btn small" onClick={() => (setConfig(p.config), toast(`Loaded "${p.name}"`))}>
                Load
              </button>
              <button className="btn small" onClick={() => downloadBlob(exportJson(p.config), `${p.name.replace(/[^\w-]+/g, '_')}.json`)}>
                JSON
              </button>
              <button className="btn small danger" onClick={() => setPresets(deletePreset(p.id))} aria-label={`Delete ${p.name}`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Settings file (JSON)">
        <div className="row-btns">
          <button className="btn small" onClick={() => downloadBlob(exportJson(useStore.getState().config), 'photo-studio-settings.json')} data-testid="export-json">
            Export current
          </button>
          <button className="btn small" onClick={() => fileRef.current?.click()}>
            Import…
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
        <p className="hint">Imported files are validated: unknown keys are ignored and values are clamped to valid ranges.</p>
      </Panel>
    </>
  );
}

export function LeftSidebar() {
  const tab = useStore((s) => s.ui.leftTab);
  const setUi = useStore((s) => s.setUi);
  return (
    <aside className="sidebar left">
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setUi('leftTab', t.id)} data-testid={`ltab-${t.id}`}>
            {t.label}
          </button>
        ))}
      </nav>
      <div className="scroll">
        {tab === 'scene' && <SceneTab />}
        {tab === 'recipes' && <RecipesTab />}
        {tab === 'learn' && <LearnTab />}
        {tab === 'presets' && <PresetsTab />}
      </div>
    </aside>
  );
}
