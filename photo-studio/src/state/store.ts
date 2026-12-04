import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { createDefaultConfig, makeLight } from '../config/defaults';
import { applyPatch, getPath, normalizeConfig, setPath } from '../config/normalize';
import { ENVIRONMENT_BY_ID, SUBJECT_BY_ID } from '../config/catalog';
import {
  MAX_LIGHTS,
  type DeepPartial,
  type EnvironmentId,
  type LightConfig,
  type LightPresetId,
  type StudioConfig,
  type SubjectId,
} from '../config/types';
import { applyLightPreset } from '../presets/lightPresets';

export type RightTab = 'camera' | 'lighting' | 'effects' | 'overlays';
export type LeftTab = 'scene' | 'recipes' | 'learn' | 'presets';
export type ViewMode = 'camera' | 'studio';

export interface CompareState {
  beforeImage: string | null;
  beforeConfig: StudioConfig | null;
  active: boolean;
  split: number;
}

export interface UiState {
  leftTab: LeftTab;
  rightTab: RightTab;
  viewMode: ViewMode;
  selectedLightId: string | null;
  learningMode: boolean;
  helpKey: string | null;
  compare: CompareState;
  captureLongEdge: number;
  activeRecipeId: string | null;
  activeExerciseId: string | null;
  toast: { text: string; id: number } | null;
  importedModelUrl: string | null;
  importedModelName: string | null;
  pinchMode: 'dolly' | 'zoom';
  busy: boolean;
}

interface Store {
  config: StudioConfig;
  ui: UiState;
  setValue: (path: string, value: unknown) => void;
  setLightValue: (id: string, field: keyof LightConfig, value: unknown) => void;
  resetValue: (path: string) => void;
  resetLightValue: (id: string, field: keyof LightConfig) => void;
  setConfig: (c: StudioConfig) => void;
  patchConfig: (p: DeepPartial<StudioConfig>) => void;
  resetAll: () => void;
  setEnvironment: (id: EnvironmentId) => void;
  setSubject: (id: SubjectId, reframe: boolean) => void;
  addLight: () => void;
  duplicateLight: (id: string) => void;
  removeLight: (id: string) => void;
  applyLightPreset: (id: string, preset: LightPresetId) => void;
  setUi: <K extends keyof UiState>(k: K, v: UiState[K]) => void;
  toast: (text: string) => void;
}

const initialUi: UiState = {
  leftTab: 'scene',
  rightTab: 'camera',
  viewMode: 'camera',
  selectedLightId: 'key',
  learningMode: false,
  helpKey: null,
  compare: { beforeImage: null, beforeConfig: null, active: false, split: 0.5 },
  captureLongEdge: 1920,
  activeRecipeId: null,
  activeExerciseId: null,
  toast: null,
  importedModelUrl: null,
  importedModelName: null,
  pinchMode: 'dolly',
  busy: false,
};

let toastId = 0;

export const useStore = create<Store>()(
  immer((set, get) => ({
    config: createDefaultConfig(),
    ui: initialUi,

    setValue: (path, value) =>
      set((s) => {
        setPath(s.config as unknown as Record<string, unknown>, path, value);
      }),

    setLightValue: (id, field, value) =>
      set((s) => {
        const l = s.config.lights.find((x) => x.id === id);
        if (!l) return;
        (l as unknown as Record<string, unknown>)[field] = value;
        if (field === 'outerAngle' && l.innerAngle > l.outerAngle) l.innerAngle = l.outerAngle;
        if (field === 'innerAngle' && l.innerAngle > l.outerAngle) l.outerAngle = l.innerAngle;
      }),

    resetValue: (path) =>
      set((s) => {
        const def = createDefaultConfig();
        setPath(s.config as unknown as Record<string, unknown>, path, structuredClone(getPath(def, path)));
      }),

    resetLightValue: (id, field) =>
      set((s) => {
        const idx = s.config.lights.findIndex((x) => x.id === id);
        if (idx < 0) return;
        const def = createDefaultConfig().lights.find((l) => l.id === id) ?? makeLight();
        (s.config.lights[idx] as unknown as Record<string, unknown>)[field] = (def as unknown as Record<string, unknown>)[field];
      }),

    setConfig: (c) =>
      set((s) => {
        s.config = normalizeConfig(c);
        if (!s.config.lights.some((l) => l.id === s.ui.selectedLightId)) {
          s.ui.selectedLightId = s.config.lights[0]?.id ?? null;
        }
      }),

    patchConfig: (p) => get().setConfig(applyPatch(get().config, p)),

    resetAll: () =>
      set((s) => {
        s.config = createDefaultConfig();
        s.ui.selectedLightId = 'key';
        s.ui.activeRecipeId = null;
      }),

    setEnvironment: (id) =>
      set((s) => {
        s.config.environment = { ...s.config.environment, ...ENVIRONMENT_BY_ID[id].defaults, id };
      }),

    setSubject: (id, reframe) =>
      set((s) => {
        const meta = SUBJECT_BY_ID[id];
        s.config.subject = { ...s.config.subject, ...meta.material, id, rotation: 0 };
        if (reframe) Object.assign(s.config.camera, meta.framing);
      }),

    addLight: () =>
      set((s) => {
        if (s.config.lights.length >= MAX_LIGHTS) return;
        const l = makeLight({ name: `Light ${s.config.lights.length + 1}`, azimuth: 30 * s.config.lights.length - 60 });
        s.config.lights.push(l);
        s.ui.selectedLightId = l.id;
      }),

    duplicateLight: (id) =>
      set((s) => {
        if (s.config.lights.length >= MAX_LIGHTS) return;
        const src = s.config.lights.find((l) => l.id === id);
        if (!src) return;
        const l = makeLight({ ...structuredClone(src), id: undefined, name: `${src.name} copy`, azimuth: src.azimuth + 20 });
        s.config.lights.push(l);
        s.ui.selectedLightId = l.id;
      }),

    removeLight: (id) =>
      set((s) => {
        s.config.lights = s.config.lights.filter((l) => l.id !== id);
        if (s.ui.selectedLightId === id) s.ui.selectedLightId = s.config.lights[0]?.id ?? null;
      }),

    applyLightPreset: (id, preset) =>
      set((s) => {
        const idx = s.config.lights.findIndex((l) => l.id === id);
        if (idx < 0) return;
        s.config.lights[idx] = applyLightPreset(s.config.lights[idx], preset, s.config.camera);
      }),

    setUi: (k, v) =>
      set((s) => {
        (s.ui as UiState)[k] = v;
      }),

    toast: (text) =>
      set((s) => {
        toastId += 1;
        s.ui.toast = { text, id: toastId };
      }),
  })),
);

/** Non-react access for the engine and tests. */
export const getConfig = () => useStore.getState().config;
