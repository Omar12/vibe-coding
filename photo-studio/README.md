# Photo Studio Sandbox

A browser-based 3D photography studio for learning photography. You set up a scene, place a camera and up to five lights, and grade the result like a real photo. Every control changes the rendered image. Every control also explains what it does, what goes wrong and how it relates to real gear.

Built with Three.js, React + TypeScript, React Three Fiber, Drei, `postprocessing` and Vite. There is no backend: presets and the working session are kept in `localStorage`.

## Setup

Requires Node 20+ and a browser with WebGL 2.

```bash
cd photo-studio
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

Add `?fresh` to the URL to start without restoring the last session.

### Tests

```bash
npm test                     # unit tests (optics math, config validation, content completeness)
npm run dev &                # the browser tests need the dev server
npm run test:render          # renders every setting at two values and checks the image changes (78 cases)
node scripts/e2e.mjs         # capture at 4K, presets, reload, JSON import/export, resets, GLB import
```

The browser scripts use Playwright with headless Chromium (software WebGL via SwiftShader). Set `URL=` to point them at another server. Images go to `test-output/`. `scripts/recipes-sheet.mjs` and `scripts/ui-shots.mjs` produce contact sheets for a manual visual check.

## What's in it

| Area | Contents |
|---|---|
| Scenes | Studio cyclorama, urban street, neon alley (wet reflective floor), parking garage, tropical coast (physical sky and sun) |
| Subjects | Portrait bust, car, material study (metal, glass, rough/gloss spheres), product bottle, your own GLB/GLTF |
| Camera | Orbit/elevation/distance around a target, target offset, **dolly** (moves the camera) vs **focal length** (zoom, changes FOV), roll, aperture f/1.2–f/22, manual or auto focus, click-to-focus, DoF quality, aspect ratio. Readouts: FOV, DoF near/far, hyperfocal distance |
| Lighting | Up to 5 lights: point, spot, area (softbox), directional. Position around the subject, aim offset (feathering), intensity in physical units, hue/saturation or Kelvin, range, inner/outer cone, shadows (softness, bias). Presets: stage, reflector, flash, ring, softbox, bulb. Gizmo dragging, light helpers and an overhead plan view |
| Effects | Exposure, contrast, highlights, shadows, saturation, sharpness, grain, temperature, tint, gamma, tone-mapping curve, lens flare, bloom, chromatic aberration, vignette, colour isolation. All real shaders, no CSS filters |
| Overlays | Rule-of-thirds, golden-ratio and centre guides; focus reticle; in-focus zone highlight; light helpers; overhead lighting map. Never included in captures |
| Learn | 10 recipes (cinematic, portrait, automotive, neon, 80s, noir, bright/airy, dark/moody, product, music video). Learning mode with help for every setting. 10 guided exercises. Before/after compare with a draggable split |
| Output | Clean PNG up to 4K, named presets, JSON export/import (validated and clamped), per-setting / per-section / full reset |

Camera-view controls: left-drag orbits, right- or Shift-drag pans, the wheel dollies and Alt/Ctrl+wheel zooms (focal length). Double-click sets focus on that point. On touch: one finger orbits, two fingers pan, and pinch dollies or zooms (switchable). Keys (viewport focused): A/D or ←/→ orbit, ↑/↓ change elevation, Shift+arrows pan, W/S dolly, `[` `]` zoom, Q/E roll, and holding Alt gives fine steps.

## Architecture

```
src/
  config/     single source of truth: typed StudioConfig, defaults, settings registry,
              validation (normalizeConfig/applyPatch), pure optics + colour + lighting math
  state/      zustand store (config + UI state) and actions coordinating store and engine
  engine/     React Three Fiber scene: camera, lights, environments, subjects, post pipeline
    postfx/   custom effects (optics/DoF, CA, lens flare, grade, sharpen, grain) + PostPipeline
  presets/    light presets, recipes (as config patches), localStorage + JSON I/O
  learn/      help text for every setting, exercises
  ui/         panels and controls; reads/writes the store only
```

- **One serializable config.** Everything the image depends on is in `StudioConfig`. Recipes, exercises, presets, session autosave and JSON files are all patches or snapshots of it.
- **Registry-driven settings.** `config/registry.ts` lists every setting with range, step, unit, default and a *fidelity* tag. UI rows, clamping, resets, help lookup and the render tests are all generated from it, so a setting cannot exist without being validated, documented and tested.
- **Engine independent of UI.** The engine only reads the config. UI components never touch Three.js objects. `engine/engineState.ts` is the small bridge that handles capture requests, focus-reticle projection and frame accounting.
- **Resources.** Geometries, materials, textures, render targets and imported models are disposed when replaced. The pipeline resizes with the canvas and DPR.

### Render pipeline order

1. Scene render into a half-float target (no MSAA, so depth and colour line up for DoF)
2. **Optics**: thin-lens depth of field gather, then exposure, white balance, vignette and in-focus zone guide (linear HDR)
3. **Lens**: chromatic aberration, mipmap bloom, lens flare. Skipped when all are off
4. **Tone mapping** (AgX / ACES / Neutral / Linear), then the **Grade**: contrast, highlights/shadows, saturation, tint, gamma, colour isolation
5. **SMAA**
6. **Sharpen** and **Grain** (display space, as on a camera or in a raw developer)

Captures re-render the photo camera offscreen at the requested size with helpers hidden. They don't screenshot the canvas. DoF blur is defined relative to the frame size, so a 4K capture matches the viewport preview.

## Rendering limitations and approximations

Each setting has a badge in the UI: **Physical** (follows real optics or photometry), **Approx.** (right behaviour, simplified model), **Artistic** (a look, not a simulation) or **Aid** (a guide, never rendered into captures).

- **Depth of field** is a post-process gather over one depth layer using thin-lens circle-of-confusion math, so the amount of blur is physically correct. Limits:
  - No partial occlusion: you can't see "behind" a blurred foreground edge.
  - Bokeh is a uniform disc (no cat's-eye or onion rings).
  - Blur is capped at about 60 px per 1620 px of frame.
  - Transparent and glass surfaces blur according to the depth of whatever is behind them.
- **Exposure is separate from aperture.** Changing the f-number changes depth of field but not brightness. This is like a camera in aperture-priority mode, and it lets learners study one variable at a time. Use Effects → Exposure to brighten or darken the image. ISO and shutter speed are not modelled. There is no motion blur.
- **Light units** are three.js physical units (candela, lux, nits) with inverse-square falloff. Light **range** fades light to zero at that distance (three.js windowing). Real light never cuts off.
- **Area lights** (RectAreaLight) cannot cast shadows in three.js. A hidden spotlight at the same position carries 60% of the energy and casts the shadow. This approximates a large soft source, but shadow softness is a PCF filter radius and does not grow with source size or distance.
- **No global illumination.** Bounce light is faked with a hemisphere ambient plus a RoomEnvironment or sky image-based reflection probe. There's no colour bleeding from walls and no true contact occlusion beyond shadows.
- **Reflections**: the wet floor in the alley uses a planar reflector (blurred, roughness-mixed). Other surfaces use the environment probe, so they don't reflect nearby objects.
- **Fog/haze** is exponential distance fog. There are no volumetric light shafts.
- **Lens flare** is an artistic screen-space effect: ghosts and a streak from bright light sources, hidden by depth when occluded. It is not a physical lens simulation.
- **Chromatic aberration** is lateral (radial colour shift) only. There's no longitudinal or purple fringing. **Vignette** is a smooth radial falloff with amount and softness, not a model of a specific lens.
- **White balance / tint** apply per-channel gains in linear light (a von Kries-style model), not a full camera colour-matrix pipeline.
- **Grain** is procedural, luminance-weighted noise. It looks like film grain but is not a model of a real film stock.
- **Bloom** is an energy-based glow on HDR highlights. It doesn't model veiling glare or diffraction.
- **Imported models** are kept for the session only. They are not stored in presets, localStorage or JSON. Their materials are used as authored, with shadows enabled.
- **Sky/sun** in the coast scene uses the analytic Preetham-style sky. Sun brightness is scaled for the tone mapper, not measured in real lux.
- **Performance.** DoF quality (48/96/192 samples) and the viewport DPR are the main costs. Captures always render at full quality. Very large captures are limited by the GPU's maximum texture size, and the actual size is shown on save. The production bundle is about 1.9 MB (590 KB gzipped), mostly three.js.
