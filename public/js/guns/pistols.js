// Family 1: pistols (owned by one worker). Add a gun with two lines (nothing else in the project changes):
//   import * as glock from './glock.js';          // below
//   export const PISTOLS = { glock, ... };        // one entry per line
// Shared pistol building blocks live in pistols_util.js (family-local).
import * as glock from './glock.js';
import * as usp from './usp.js';
import * as p2000 from './p2000.js';
import * as p250 from './p250.js';
import * as fiveseven from './fiveseven.js';
import * as tec9 from './tec9.js';
import * as cz75 from './cz75.js';
import * as elite from './elite.js';
import * as deagle from './deagle.js';
import * as revolver from './revolver.js';

export const PISTOLS = {
  glock,
  usp,
  p2000,
  p250,
  fiveseven,
  tec9,
  cz75,
  elite,
  deagle,
  revolver,
};
