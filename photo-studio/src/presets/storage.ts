/** Preset persistence (localStorage) and JSON import/export. */
import { normalizeConfig } from '../config/normalize';
import type { StudioConfig } from '../config/types';

const KEY = 'photo-studio.presets.v1';
const SESSION_KEY = 'photo-studio.session.v1';

export interface SavedPreset {
  id: string;
  name: string;
  savedAt: string;
  config: StudioConfig;
}

export function listPresets(): SavedPreset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p) => p && typeof p.name === 'string')
      .map((p) => ({ id: String(p.id ?? p.name), name: String(p.name).slice(0, 60), savedAt: String(p.savedAt ?? ''), config: normalizeConfig(p.config) }));
  } catch {
    return [];
  }
}

export function savePreset(name: string, config: StudioConfig): SavedPreset[] {
  const list = listPresets().filter((p) => p.name !== name);
  list.unshift({ id: `${Date.now().toString(36)}`, name: name.slice(0, 60), savedAt: new Date().toISOString(), config });
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function deletePreset(id: string): SavedPreset[] {
  const list = listPresets().filter((p) => p.id !== id);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

/** Autosave of the working session so a reload does not lose work. */
export function saveSession(config: StudioConfig) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(config));
  } catch {
    /* storage full or disabled */
  }
}

export function loadSession(): StudioConfig | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? normalizeConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function exportJson(config: StudioConfig): string {
  return JSON.stringify({ app: 'photo-studio-sandbox', ...config }, null, 2);
}

export function importJson(text: string): StudioConfig {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') throw new Error('Not a settings file');
  return normalizeConfig(parsed);
}

export function downloadBlob(data: Blob | string, filename: string) {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'application/json' }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
