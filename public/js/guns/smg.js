// Family 2: SMGs, shotguns and machine guns (owned by one worker). Add a gun with two lines:
//   import * as mp9 from './mp9.js';               // below
//   export const SMG = { mp9, ... };               // one entry per line
import * as mac10 from './mac10.js';
import * as mp9 from './mp9.js';
import * as mp7 from './mp7.js';
import * as mp5sd from './mp5sd.js';
import * as ump45 from './ump45.js';
import * as p90 from './p90.js';
import * as bizon from './bizon.js';
import * as nova from './nova.js';
import * as xm1014 from './xm1014.js';
import * as mag7 from './mag7.js';
import * as sawedoff from './sawedoff.js';
import * as negev from './negev.js';
import * as m249 from './m249.js';

export const SMG = { mac10, mp9, mp7, mp5sd, ump45, p90, bizon, nova, xm1014, mag7, sawedoff, negev, m249 };
