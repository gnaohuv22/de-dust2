// The knives a player can choose from. For the game they are all WEAPONS.knife (same damage, same speed, same kill credit): only the
// look, the sounds' timing and the animations differ, so the sim keeps the id 'knife' and each player carries `kn`, a key of KNIVES.
// model: the id the view model, the arms and the icons know it by (guns/knives.js); the karambit is the plain 'knife'.
import { WEAPONS } from './weapons.js';

export const KNIVES = {
  karambit: { name: 'Karambit', model: 'knife' },
  butterfly: { name: 'Butterfly Knife' },
  m9: { name: 'M9 Bayonet' },
  talon: { name: 'Talon Knife' },
  skeleton: { name: 'Skeleton Knife' },
  flip: { name: 'Flip Knife' },
  stiletto: { name: 'Stiletto Knife' },
  kukri: { name: 'Kukri Knife' },
};
export const DEFAULT_KNIFE = 'karambit';
export const knifeOf = (k) => typeof k === 'string' && Object.hasOwn(KNIVES, k) ? k : DEFAULT_KNIFE;
for (const k in KNIVES) KNIVES[k].model ||= 'knife_' + k;
// the client's look-ups by weapon id (WEAPONS[id].type ...) work for the models too; not enumerable, so that no list of weapons holds them
for (const k in KNIVES) { const { model, name } = KNIVES[k]; if (model !== 'knife') Object.defineProperty(WEAPONS, model, { value: { ...WEAPONS.knife, name, skin: k }, enumerable: false }); }
export const KNIFE_MODELS = Object.values(KNIVES).map(K => K.model);
export const knifeModel = (k) => KNIVES[knifeOf(k)].model;
// the model of weapon `id` in the hands of a player with the knife `kn`
export const weaponModel = (id, kn) => id === 'knife' ? knifeModel(kn) : id;
