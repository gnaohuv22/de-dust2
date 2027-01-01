// Gun finishes a player can choose, one per gun. Looks only, like the knives (knives.js): the sim just hands each player's choice on
// (`sk`: { weapon id: finish }), the client paints the gun with it (js/skins.js). A gun without an entry keeps its own look.
import { WEAPONS } from './weapons.js';

export const SKINS = {
  fade: 'Fade', vector: 'Vector', web: 'Crimson Web', nebula: 'Nebula', tiger: 'Tiger', gold: 'Gold', circuit: 'Circuit', digital: 'Digital Blue', dune: 'Dune Camo', blossom: 'Blossom',
  doppler: 'Doppler', hardened: 'Case Hardened', damascus: 'Damascus', dragon: 'Dragon', beast: 'Beast', wave: 'Great Wave',
  redline: 'Redline', pearl: 'Blueprint Pearl', neon: 'Neon City', skull: 'Skullbreaker', wildfire: 'Wildfire', lightning: 'Lightning',
};
export const canPaint = (id) => Object.hasOwn(WEAPONS, id) && (WEAPONS[id].slot === 1 || WEAPONS[id].slot === 2);
export const SKIN_GUNS = Object.keys(WEAPONS).filter(canPaint);
// what a client or a saved setting says, reduced to known guns and finishes
export function skinsOf(v) {
  const out = {};
  if (v && typeof v === 'object') for (const id of SKIN_GUNS) if (Object.hasOwn(v, id) && typeof v[id] === 'string' && Object.hasOwn(SKINS, v[id])) out[id] = v[id];
  return out;
}
