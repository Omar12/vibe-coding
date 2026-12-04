import { useEffect } from 'react';
import { loadSession, saveSession } from './presets/storage';
import { useStore } from './state/store';
import { BottomBar } from './ui/BottomBar';
import { HelpDrawer } from './ui/HelpDrawer';
import { LeftSidebar } from './ui/LeftSidebar';
import { RightSidebar } from './ui/RightSidebar';
import { Viewport } from './ui/Viewport';

function Toast() {
  const toast = useStore((s) => s.ui.toast);
  const setUi = useStore((s) => s.setUi);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setUi('toast', null), 3200);
    return () => clearTimeout(id);
  }, [toast, setUi]);
  return toast ? <div className="toast">{toast.text}</div> : null;
}

/** Restore the previous session once, then autosave (debounced). Skipped with ?fresh. */
function useSessionPersistence() {
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('fresh')) {
      const saved = loadSession();
      if (saved) useStore.getState().setConfig(saved);
    }
    let t = 0;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.config === prev.config) return;
      clearTimeout(t);
      t = window.setTimeout(() => saveSession(s.config), 500);
    });
    // Flush immediately when the page is hidden or closed so no change is lost.
    const flush = () => {
      clearTimeout(t);
      saveSession(useStore.getState().config);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      unsub();
      clearTimeout(t);
      window.removeEventListener('pagehide', flush);
    };
  }, []);
}

export function App() {
  useSessionPersistence();
  return (
    <div className="app">
      <header className="topbar">
        <span className="logo">◎</span>
        <h1>Photo Studio Sandbox</h1>
        <span className="sub">Desired result → scene → camera → light → post</span>
      </header>
      <LeftSidebar />
      <Viewport />
      <RightSidebar />
      <BottomBar />
      <HelpDrawer />
      <Toast />
    </div>
  );
}
