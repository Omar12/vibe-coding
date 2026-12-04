/**
 * Test hook: window.__studio exposes the store, recipes and capture so
 * automated checks can drive every setting and compare rendered pixels.
 */
import { engineState, requestCapture } from './engine/engineState';
import { EXERCISES } from './learn/exercises';
import { RECIPES } from './presets/recipes';
import { applyRecipe } from './state/actions';
import { useStore } from './state/store';

export function installDebugApi() {
  (window as unknown as { __studio: unknown }).__studio = {
    store: useStore,
    engine: engineState,
    capture: requestCapture,
    recipes: RECIPES,
    exercises: EXERCISES,
    applyRecipe,
  };
}
