// Registry of the grenade and bomb modules (see GUN_STYLE.md section 1): weapon id -> module namespace.
import * as hegrenade from './hegrenade.js';
import * as flashbang from './flashbang.js';
import * as smokegrenade from './smokegrenade.js';
import * as molotov from './molotov.js';
import * as incgrenade from './incgrenade.js';
import * as c4 from './c4.js';

export const NADES = { hegrenade, flashbang, smokegrenade, molotov, incgrenade, c4 };
