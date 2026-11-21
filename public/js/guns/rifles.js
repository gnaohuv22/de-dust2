// Family 3: rifles and snipers (owned by one worker). Phase A did the first three; add a gun with two lines:
//   import * as galil from './galil.js';           // below
//   export const RIFLES = { ..., galil };          // one entry per line
import * as ak47 from './ak47.js';
import * as m4a1s from './m4a1s.js';
import * as awp from './awp.js';
import * as galil from './galil.js';
import * as famas from './famas.js';
import * as m4a4 from './m4a4.js';
import * as sg553 from './sg553.js';
import * as aug from './aug.js';
import * as ssg08 from './ssg08.js';
import * as g3sg1 from './g3sg1.js';
import * as scar20 from './scar20.js';

export const RIFLES = {
  ak47,
  m4a1s,
  awp,
  galil,
  famas,
  m4a4,
  sg553,
  aug,
  ssg08,
  g3sg1,
  scar20,
};
