// Registry of the per-gun modules. models.js buildGun() asks GUN_MODULES[id] first and falls back to its inline
// builders for ids that are not here; viewmodel.js reads gunView(id) for the per-gun view-model settings.
//
// One registry file per family, so three workers can add guns in parallel without touching the same file:
//   pistols.js  (family 1)   smg.js  (family 2: SMGs, shotguns, machine guns)   rifles.js  (family 3: rifles, snipers)
// A gun module (guns/<id>.js) exports `build(g, hq)` and optionally `view` (see GUN_STYLE.md); a family file maps
// the weapon id to the module namespace: `import * as glock from './glock.js'; export const PISTOLS = { glock };`.
import * as knife from './knife.js';
import { PISTOLS } from './pistols.js';
import { SMG } from './smg.js';
import { RIFLES } from './rifles.js';
import { NADES } from './nades.js';   // grenades + C4
import { KNIFE_MODULES } from './knives.js';   // the other knives a player can choose

export const GUN_MODULES = { ...PISTOLS, ...SMG, ...RIFLES, ...NADES, knife, ...KNIFE_MODULES };

// the module's view-model settings (position / rotation / hand / tracks / reload choreography), or null
export function gunView(id) {
  const m = GUN_MODULES[id];
  return (m && m.view) || null;
}
