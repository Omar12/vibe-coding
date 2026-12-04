import { FIDELITY_LABEL, SETTINGS_BY_KEY } from '../config/registry';
import { HELP } from '../learn/settingsHelp';
import { useStore } from '../state/store';
import { FidelityBadge } from './controls';

export function HelpDrawer() {
  const key = useStore((s) => s.ui.helpKey);
  const setUi = useStore((s) => s.setUi);
  if (!key) return null;
  const help = HELP[key];
  const setting = SETTINGS_BY_KEY[key];
  if (!help || !setting) return null;
  return (
    <div className="help-drawer" role="dialog" aria-label={`Help: ${setting.label}`}>
      <header>
        <h3>{setting.label}</h3>
        <FidelityBadge fidelity={setting.fidelity} />
        <button className="icon" onClick={() => setUi('helpKey', null)} aria-label="Close help">
          ✕
        </button>
      </header>
      <div className="help-body">
        <p className="fid-line">{FIDELITY_LABEL[setting.fidelity]}</p>
        <h4>What it controls</h4>
        <p>{help.what}</p>
        {help.increase !== '-' && (
          <>
            <h4>Increasing it</h4>
            <p>{help.increase}</p>
          </>
        )}
        {help.decrease !== '-' && (
          <>
            <h4>Decreasing it</h4>
            <p>{help.decrease}</p>
          </>
        )}
        {help.when !== '-' && (
          <>
            <h4>When to use it</h4>
            <p>{help.when}</p>
          </>
        )}
        {help.mistakes !== '-' && (
          <>
            <h4>Common mistakes</h4>
            <p>{help.mistakes}</p>
          </>
        )}
        {help.related.length > 0 && (
          <>
            <h4>Works together with</h4>
            <div className="chips wrap">
              {help.related.map((r) => (
                <button key={r} className="chip" onClick={() => setUi('helpKey', r)}>
                  {SETTINGS_BY_KEY[r]?.label ?? r}
                </button>
              ))}
            </div>
          </>
        )}
        {help.simulation && (
          <>
            <h4>How this simulator does it</h4>
            <p className="sim">{help.simulation}</p>
          </>
        )}
      </div>
    </div>
  );
}
