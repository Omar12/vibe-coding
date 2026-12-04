import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Vector2, Vector3 } from 'three';
import { subjectFocusPoint } from '../config/catalog';
import type { StudioConfig } from '../config/types';
import { engineState, HELPER_LAYER } from './engineState';
import { applyCameraConfig, focusDistanceFor } from './PhotoCamera';
import { PostPipeline } from './postfx/pipeline';

const tmpSize = new Vector2();
const tmpV = new Vector3();

/**
 * Owns the post-processing pipeline and the render loop (priority 1 takes over
 * rendering from R3F). Also services capture requests between frames.
 */
export function PostFX({ config, photoView }: { config: StudioConfig; photoView: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const viewport = useThree((s) => s.viewport);
  const pipeline = useMemo(() => new PostPipeline(gl, scene, camera), [gl, scene]); // eslint-disable-line react-hooks/exhaustive-deps
  const cfg = useRef(config);
  cfg.current = config;
  const fpsAcc = useRef({ t: 0, n: 0 });

  useEffect(() => () => pipeline.dispose(), [pipeline]);
  useLayoutEffect(() => {
    engineState.scene = scene;
    engineState.maxTextureSize = gl.capabilities.maxTextureSize;
  }, [scene, gl]);
  useLayoutEffect(() => pipeline.setCamera(camera), [pipeline, camera]);
  useLayoutEffect(() => {
    pipeline.setSize(size.width * viewport.dpr, size.height * viewport.dpr);
  }, [pipeline, size.width, size.height, viewport.dpr]);

  useFrame((state, delta) => {
    const c = cfg.current;
    const req = engineState.captureQueue.shift();
    if (req) {
      const cam = engineState.photoCamera;
      if (!cam) {
        req.reject(new Error('No photo camera'));
        return;
      }
      const prevRatio = gl.getPixelRatio();
      gl.getSize(tmpSize);
      const prevW = tmpSize.x;
      const prevH = tmpSize.y;
      const prevAspect = cam.aspect;
      try {
        engineState.capturing = true;
        pipeline.setCamera(cam);
        applyCameraConfig(cam, c);
        cam.layers.disable(HELPER_LAYER);
        gl.setPixelRatio(1);
        gl.setSize(req.width, req.height, false);
        pipeline.setSize(req.width, req.height);
        cam.aspect = req.width / req.height;
        cam.updateProjectionMatrix();
        pipeline.update(
          { config: c, focusDistance: focusDistanceFor(c), flareSources: [...engineState.flareSources, ...engineState.envFlareSources], capturing: true, photoCamera: true },
          cam,
        );
        pipeline.render(0);
        // Read back in the same task, before the browser composites/clears the drawing buffer.
        req.resolve(gl.domElement.toDataURL('image/png'));
      } catch (err) {
        req.reject(err as Error);
      } finally {
        engineState.capturing = false;
        gl.setPixelRatio(prevRatio);
        gl.setSize(prevW, prevH, false);
        pipeline.setSize(prevW * prevRatio, prevH * prevRatio);
        cam.aspect = prevAspect;
        cam.updateProjectionMatrix();
        pipeline.setCamera(state.camera);
      }
    }

    const photo = engineState.photoCamera;
    // Focus reticle projection for the UI overlay.
    if (photo) {
      const fp = subjectFocusPoint(c.subject);
      tmpV.set(fp[0], fp[1], fp[2]).project(photo);
      engineState.focusScreen.x = tmpV.x * 0.5 + 0.5;
      engineState.focusScreen.y = 1 - (tmpV.y * 0.5 + 0.5);
      engineState.focusScreen.visible = tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1;
    }

    pipeline.update(
      {
        config: c,
        focusDistance: focusDistanceFor(c),
        flareSources: [...engineState.flareSources, ...engineState.envFlareSources],
        capturing: false,
        photoCamera: photoView,
      },
      (photoView ? photo : state.camera) as never,
    );
    pipeline.render(delta);
    engineState.frameConfig = c;
    engineState.frameCount += 1;

    const f = fpsAcc.current;
    f.t += delta;
    f.n += 1;
    if (f.t > 0.5) {
      engineState.fps = f.n / f.t;
      f.t = 0;
      f.n = 0;
    }
  }, 1);

  return null;
}
