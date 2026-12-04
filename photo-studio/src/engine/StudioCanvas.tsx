import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { PCFShadowMap } from 'three';
import type { StudioConfig } from '../config/types';
import { EnvironmentRoot } from './environments/Environment';
import { PhotoCamera } from './PhotoCamera';
import { PostFX } from './PostFX';
import { StudioLights } from './StudioLights';
import { StudioView } from './StudioView';
import { SubjectRoot } from './subjects/Subjects';

export interface StudioCanvasProps {
  config: StudioConfig;
  viewMode: 'camera' | 'studio';
  selectedLightId: string | null;
  importedModelUrl: string | null;
  onLightMoved: (id: string, patch: { azimuth: number; elevation: number; distance: number }) => void;
}

/**
 * Engine entry point. Renders a StudioConfig; knows nothing about the UI
 * other than the callbacks it is handed.
 */
export function StudioCanvas({ config, viewMode, selectedLightId, importedModelUrl, onLightMoved }: StudioCanvasProps) {
  return (
    <Canvas
      flat
      shadows={{ type: PCFShadowMap }}
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      style={{ touchAction: 'none' }}
    >
      <PhotoCamera config={config} active={viewMode === 'camera'} />
      <StudioView config={config} active={viewMode === 'studio'} selectedLightId={selectedLightId} onLightMoved={onLightMoved} />
      <EnvironmentRoot env={config.environment} />
      <Suspense fallback={null}>
        <SubjectRoot subject={config.subject} importedUrl={importedModelUrl} />
      </Suspense>
      <StudioLights config={config} selectedLightId={selectedLightId} />
      <PostFX config={config} photoView={viewMode === 'camera'} />
    </Canvas>
  );
}
