import { captureSize, capturePng, setCompare, snapshotBefore } from '../state/actions';
import { useStore } from '../state/store';

const RES = [1280, 1920, 2560, 3840];

export function BottomBar() {
  const ui = useStore((s) => s.ui);
  const config = useStore((s) => s.config);
  const { setUi, resetAll, setConfig, toast } = useStore.getState();
  const size = captureSize(ui.captureLongEdge, config);
  return (
    <footer className="bottombar">
      <div className="group">
        <button className="btn primary" onClick={capturePng} disabled={ui.busy} data-testid="capture">
          {ui.busy ? 'Rendering…' : '● Capture PNG'}
        </button>
        <select value={ui.captureLongEdge} onChange={(e) => setUi('captureLongEdge', Number(e.target.value))} aria-label="Output resolution">
          {RES.map((r) => (
            <option key={r} value={r}>
              {r === 3840 ? '4K' : r === 2560 ? 'QHD' : r === 1920 ? 'Full HD' : 'HD'} long edge ({r}px)
            </option>
          ))}
        </select>
        <span className="dim">
          {size.width}×{size.height}
        </span>
      </div>
      <div className="group">
        <button className="btn" onClick={snapshotBefore} data-testid="snapshot">
          Snapshot “before”
        </button>
        <button className={`btn ${ui.compare.active ? 'on' : ''}`} onClick={() => setCompare(!ui.compare.active)} disabled={!ui.compare.beforeImage} data-testid="compare">
          Compare
        </button>
        <button
          className="btn"
          disabled={!ui.compare.beforeConfig}
          onClick={() => {
            if (ui.compare.beforeConfig) {
              setConfig(ui.compare.beforeConfig);
              toast('Restored the "before" settings');
            }
          }}
        >
          Restore before
        </button>
      </div>
      <div className="group">
        <div className="seg">
          <button className={ui.viewMode === 'camera' ? 'on' : ''} onClick={() => setUi('viewMode', 'camera')} data-testid="view-camera">
            Camera view
          </button>
          <button className={ui.viewMode === 'studio' ? 'on' : ''} onClick={() => setUi('viewMode', 'studio')} data-testid="view-studio">
            Studio view
          </button>
        </div>
        <button className={`btn ${config.overlays.overheadMap ? 'on' : ''}`} onClick={() => useStore.getState().setValue('overlays.overheadMap', !config.overlays.overheadMap)}>
          Diagram
        </button>
        <button className={`btn ${ui.learningMode ? 'on' : ''}`} onClick={() => setUi('learningMode', !ui.learningMode)}>
          Learning mode
        </button>
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Reset the entire scene to defaults?')) {
              resetAll();
              toast('Scene reset');
            }
          }}
          data-testid="reset-all"
        >
          Reset scene
        </button>
      </div>
    </footer>
  );
}
