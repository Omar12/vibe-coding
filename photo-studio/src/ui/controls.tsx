import { useState, type ReactNode } from 'react';
import { getPath } from '../config/normalize';
import { FIDELITY_LABEL, getSetting, type Fidelity, type Setting } from '../config/registry';
import type { LightConfig } from '../config/types';
import { HELP } from '../learn/settingsHelp';
import { useStore } from '../state/store';

export function Panel({ title, children, defaultOpen = true, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`panel ${open ? 'open' : ''}`}>
      <header className="panel-head">
        <button className="panel-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="chev">{open ? '▾' : '▸'}</span>
          {title}
        </button>
        {right}
      </header>
      {open && <div className="panel-body">{children}</div>}
    </section>
  );
}

export function FidelityBadge({ fidelity }: { fidelity: Fidelity }) {
  return (
    <span className={`badge fid-${fidelity}`} title={FIDELITY_LABEL[fidelity]}>
      {fidelity === 'physical' ? 'PHY' : fidelity === 'approximation' ? 'APX' : fidelity === 'artistic' ? 'ART' : 'AID'}
    </span>
  );
}

function formatValue(s: Setting, v: number, unitOverride?: string) {
  if (s.kind !== 'number') return String(v);
  if (s.format) return s.format(v);
  const decimals = s.step >= 1 ? 0 : s.step >= 0.1 ? 1 : s.step >= 0.01 ? 2 : s.step >= 0.001 ? 3 : 4;
  const unit = unitOverride ?? s.unit ?? '';
  return `${v.toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
}

interface RowProps {
  setting: Setting;
  value: unknown;
  onChange: (v: unknown) => void;
  onReset: () => void;
  helpKey: string;
  label?: string;
  unit?: string;
  readout?: ReactNode;
  disabled?: boolean;
  testId?: string;
}

export function ControlRow({ setting, value, onChange, onReset, helpKey, label, unit, readout, disabled, testId }: RowProps) {
  const learning = useStore((s) => s.ui.learningMode);
  const setUi = useStore((s) => s.setUi);
  const help = HELP[helpKey];
  const [editing, setEditing] = useState<string | null>(null);
  const name = label ?? setting.label;

  let input: ReactNode = null;
  if (setting.kind === 'number') {
    const v = value as number;
    input = (
      <div className="num-row">
        <input
          type="range"
          min={setting.min}
          max={setting.max}
          step={setting.step}
          value={v}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={name}
          data-testid={testId}
        />
        <input
          className="num"
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={editing ?? formatValue(setting, v, unit)}
          onFocus={() => setEditing(String(v))}
          onChange={(e) => setEditing(e.target.value)}
          onBlur={() => {
            const n = parseFloat(editing ?? '');
            if (Number.isFinite(n)) onChange(Math.min(setting.max, Math.max(setting.min, n)));
            setEditing(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') {
              setEditing(null);
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label={`${name} value`}
        />
      </div>
    );
  } else if (setting.kind === 'bool') {
    input = (
      <label className="switch">
        <input type="checkbox" checked={value as boolean} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={name} data-testid={testId} />
        <span />
      </label>
    );
  } else if (setting.kind === 'enum') {
    input = (
      <select value={value as string} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={name} data-testid={testId}>
        {setting.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else {
    input = <input type="color" value={value as string} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={name} data-testid={testId} />;
  }

  const inline = setting.kind === 'bool' || setting.kind === 'color';
  return (
    <div className={`ctl ${inline ? 'inline' : ''} ${disabled ? 'disabled' : ''}`}>
      <div className="ctl-head">
        <span className="ctl-label">{name}</span>
        <FidelityBadge fidelity={setting.fidelity} />
        <span className="ctl-actions">
          {help && (
            <button className="icon" title="Explain this setting" onClick={() => setUi('helpKey', helpKey)}>
              ?
            </button>
          )}
          <button className="icon" title="Reset to default" onClick={onReset} disabled={disabled}>
            ↺
          </button>
        </span>
        {inline && input}
      </div>
      {!inline && input}
      {readout && <div className="readout">{readout}</div>}
      {learning && help && <p className="learn-inline">{help.what}</p>}
    </div>
  );
}

/** A control bound to a StudioConfig path. */
export function Field({ k, label, readout, disabled }: { k: string; label?: string; readout?: ReactNode; disabled?: boolean }) {
  const setting = getSetting(k);
  const value = useStore((s) => getPath(s.config, k));
  const setValue = useStore((s) => s.setValue);
  const resetValue = useStore((s) => s.resetValue);
  return (
    <ControlRow
      setting={setting}
      value={value}
      onChange={(v) => setValue(k, v)}
      onReset={() => resetValue(k)}
      helpKey={k}
      label={label}
      readout={readout}
      disabled={disabled}
      testId={k}
    />
  );
}

/** A control bound to one field of one light. */
export function LightField({ light, field, unit, readout }: { light: LightConfig; field: keyof LightConfig; unit?: string; readout?: ReactNode }) {
  const key = `light.${String(field)}`;
  const setting = getSetting(key);
  const setLightValue = useStore((s) => s.setLightValue);
  const resetLightValue = useStore((s) => s.resetLightValue);
  return (
    <ControlRow
      setting={setting}
      value={light[field]}
      onChange={(v) => setLightValue(light.id, field, v)}
      onReset={() => resetLightValue(light.id, field)}
      helpKey={key}
      unit={unit}
      readout={readout}
      testId={key}
    />
  );
}

export function ChipRow<T extends string | number>({ options, value, onPick, format }: { options: T[]; value?: T; onPick: (v: T) => void; format?: (v: T) => string }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={String(o)} className={`chip ${o === value ? 'on' : ''}`} onClick={() => onPick(o)}>
          {format ? format(o) : String(o)}
        </button>
      ))}
    </div>
  );
}
