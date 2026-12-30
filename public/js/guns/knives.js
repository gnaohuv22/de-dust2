// The knives a player can choose besides the karambit (shared/knives.js): model id -> module (build, view)
import '../../shared/knives.js';
import * as butterfly from './knives/butterfly.js';
import * as m9 from './knives/m9.js';
import * as talon from './knives/talon.js';
import * as skeleton from './knives/skeleton.js';
import * as flip from './knives/flip.js';
import * as stiletto from './knives/stiletto.js';
import * as kukri from './knives/kukri.js';

export const KNIFE_MODULES = { knife_butterfly: butterfly, knife_m9: m9, knife_talon: talon, knife_skeleton: skeleton, knife_flip: flip, knife_stiletto: stiletto, knife_kukri: kukri };
