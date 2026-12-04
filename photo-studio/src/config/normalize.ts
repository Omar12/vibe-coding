import { createDefaultConfig, DEFAULT_LIGHT, makeLight } from './defaults';
import { SETTINGS, type Setting } from './registry';
import { CONFIG_VERSION, MAX_LIGHTS, type DeepPartial, type LightConfig, type StudioConfig } from './types';

const HEX = /^#[0-9a-f]{6}$/i;

function coerce(setting: Setting, value: unknown, fallback: unknown): unknown {
  switch (setting.kind) {
    case 'number': {
      const v = typeof value === 'number' && Number.isFinite(value) ? value : (fallback as number);
      return Math.min(setting.max, Math.max(setting.min, v));
    }
    case 'bool':
      return typeof value === 'boolean' ? value : fallback;
    case 'enum':
      return setting.options.some((o) => o.value === value) ? value : fallback;
    case 'color':
      return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback;
  }
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

export function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let o: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    o = o[parts[i]] as Record<string, unknown>;
  }
  o[parts[parts.length - 1]] = value;
}

function normalizeLight(raw: unknown, index: number): LightConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = makeLight({
    id: typeof r.id === 'string' && r.id ? r.id : `L${index + 1}`,
    name: typeof r.name === 'string' && r.name ? r.name.slice(0, 40) : `Light ${index + 1}`,
  });
  const out = base as unknown as Record<string, unknown>;
  for (const s of SETTINGS) {
    if (!s.key.startsWith('light.')) continue;
    const field = s.key.slice(6);
    out[field] = coerce(s, r[field], (DEFAULT_LIGHT as Record<string, unknown>)[field]);
  }
  const presets = ['custom', 'stage', 'reflector', 'flash', 'ring', 'softbox', 'bulb'];
  out.preset = presets.includes(r.preset as string) ? r.preset : 'custom';
  const l = out as unknown as LightConfig;
  if (l.innerAngle > l.outerAngle) l.innerAngle = l.outerAngle;
  return l;
}

/**
 * Turn any untrusted object (imported JSON, localStorage) into a valid
 * StudioConfig: unknown keys dropped, missing keys defaulted, numbers clamped.
 */
export function normalizeConfig(raw: unknown): StudioConfig {
  const def = createDefaultConfig();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = createDefaultConfig() as unknown as Record<string, unknown>;
  for (const s of SETTINGS) {
    if (s.key.startsWith('light.')) continue;
    setPath(out, s.key, coerce(s, getPath(r, s.key), getPath(def, s.key)));
  }
  // Enum-like ids that are not in the slider registry.
  const env = getPath(r, 'environment.id');
  if (['studio', 'street', 'alley', 'garage', 'coast'].includes(env as string)) setPath(out, 'environment.id', env);
  const subj = getPath(r, 'subject.id');
  if (['bust', 'car', 'objects', 'product', 'imported'].includes(subj as string)) setPath(out, 'subject.id', subj);

  if (Array.isArray(r.lights)) {
    const seen = new Set<string>();
    out.lights = r.lights.slice(0, MAX_LIGHTS).map((l, i) => {
      const nl = normalizeLight(l, i);
      if (seen.has(nl.id)) nl.id = `${nl.id}-${i}`;
      seen.add(nl.id);
      return nl;
    });
  }
  out.version = CONFIG_VERSION;
  return out as unknown as StudioConfig;
}

/** Apply a recipe/exercise patch on top of a config. Objects merge, arrays replace. */
export function applyPatch(base: StudioConfig, patch: DeepPartial<StudioConfig>): StudioConfig {
  const merge = (a: unknown, p: unknown): unknown => {
    if (p === undefined) return a;
    if (Array.isArray(p) || p === null || typeof p !== 'object') return structuredClone(p);
    const o = { ...(a as Record<string, unknown>) };
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) o[k] = merge(o[k], v);
    return o;
  };
  return normalizeConfig(merge(base, patch));
}
