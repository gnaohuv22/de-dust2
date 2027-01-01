// Weapon & equipment table. Prices, damage, ammo, reload, inaccuracy and recoil follow CS2 as of December 2026 (community sheet
// of the game files, last weapon change March 18 2026, plus the AUG reload of October 8). Inaccuracy = (spread + inaccuracy) / 1000,
// recover = recovery time / ln 10, recoil climb = recoil magnitude x 0.026 (AK-47 = 0.78), semi-auto pistols x 0.044.
// Not CS2's numbers: SMGs (made for fighting on the run: small `move`, full damage up to `near`, a steeper falloff behind it) and
// the AUG / SG 553 sight (steadier than CS2's).
// (Numbers: speeds in m/s (CS units x 0.0254; the game runs MOVE times as fast, see below the table), inaccuracy in
// radians, recoil in degrees, rangeMod = damage multiplier per 12.7 m / 500 units, counted from `near` metres on). Shared by client
// (HUD, buy menu, crosshair) and sim.
//
// Optional flags:
//   auto       hold to fire                     dual      two pistols (Dual Berettas)
//   burst      RMB toggles a 3-round burst mode (Glock: semi <-> burst, FAMAS: auto <-> burst)
//              { n, gap: s between burst shots, cool: s after a burst, spread: added inaccuracy (rad),
//                fire: multiplier on per-shot inaccuracy, recoil: multiplier on view punch }
//   revolver   LMB cocks the hammer (delay) then fires an accurate shot, RMB fans the hammer
//              { hammer, fanRof, fanSpread, fanRecoil }
//   scope      sniper scope (black overlay, zoom levels)   sight  light zoom (AUG / SG 553 red dot)
//   scopedRof  slower cycle while zoomed (sight rifles)     scopedSpeed  move speed while zoomed
//   silenced   quiet shot, bots only hear it close by
//   scopedRecoil, scopedFire  multipliers on the recoil / the inaccuracy each shot adds while zoomed (sight rifles)
//   hs         headshot multiplier (default 4)
//   shells     loaded shell by shell: a reload keeps what is in the gun. Every other gun drops the used magazine with
//              whatever is left in it (CS2, March 2026), so reserve is a whole number of magazines
//   settle     { after, inacc }: inaccuracy drops while spraying (Negev)
//   pellets / pelletSpread  shotguns

import { MOVE, BODY } from './body.js';

// up: climb per shot over the first n shots, max: top of the climb, side / start / freq: the left-right sweeps from shot `start` on,
// lean: which way the first shots drift before that (1 = right, -1 = left, 0 = straight up)
const rc = (up, n, max, side, start, freq, lean = 0) => ({ up, n, max, side, start, freq, lean });

export const WEAPONS = {
  // primary: fast slashes (40, then 25 in a quick combo; 90 in the back)
  // secondary (RMB): slow heavy stab after a short wind-up (65 front, instant kill in the back)
  knife: { name: 'Knife', slot: 3, type: 'knife', melee: true, damage: 40, comboDamage: 25, rof: 0.45, range: 2.0, backstab: 90,
    heavy: { damage: 65, backstab: 180, rof: 1.05, range: 1.65, windup: 0.22 }, speed: 6.35, reward: 1500, deploy: 0.4, pen: 0.85 },
  c4: { name: 'C4 Explosive', slot: 5, type: 'c4', speed: 6.35, deploy: 0.5 },

  // ------------------------------------------------------------------ pistols
  // light guns move well: pistols are more accurate on the run than SMGs, SMGs than rifles; the Tec-9 is
  // the run-and-gun pistol, the Desert Eagle / R8 the heavy ones
  glock: { name: 'Glock-18', slot: 2, type: 'pistol', team: 'T', price: 200, damage: 30, pen: 0.47, rof: 0.15, mag: 20, reserve: 60, reload: 2.27,
    speed: 6.1, rangeMod: 0.85, reward: 300, deploy: 0.6,
    burst: { n: 3, gap: 0.05, cool: 0.5, spread: 0.013, fire: 0.8, recoil: 1.67 },
    inacc: { stand: 0.0076, crouch: 0.0062, move: 0.01, air: 0.25, fire: 0.056, fireMax: 0.168, recover: 0.1151 },
    recoil: rc(0.8, 20, 4.5, 0.4, 3, 1.3) },
  usp: { name: 'USP-S', slot: 2, type: 'pistol', team: 'CT', price: 200, damage: 35, pen: 0.505, rof: 0.17, mag: 12, reserve: 24, reload: 2.17,
    speed: 6.1, rangeMod: 0.91, reward: 300, deploy: 0.6, silenced: true,
    inacc: { stand: 0.0064, crouch: 0.0052, move: 0.0139, air: 0.25, fire: 0.052, fireMax: 0.156, recover: 0.152 },
    recoil: rc(1.02, 12, 4.8, 0.32, 3, 1.1) },
  p2000: { name: 'P2000', slot: 2, type: 'pistol', team: 'CT', price: 200, damage: 35, pen: 0.505, rof: 0.17, mag: 13, reserve: 52, reload: 2.27,
    speed: 6.1, rangeMod: 0.91, reward: 300, deploy: 0.6,
    inacc: { stand: 0.0069, crouch: 0.0057, move: 0.013, air: 0.25, fire: 0.05, fireMax: 0.15, recover: 0.152 },
    recoil: rc(1.16, 13, 5.3, 0.4, 3, 1.1) },
  p250: { name: 'P250', slot: 2, type: 'pistol', price: 300, damage: 38, pen: 0.64, rof: 0.15, mag: 13, reserve: 39, reload: 2.27,
    speed: 6.1, rangeMod: 0.9, reward: 300, deploy: 0.6,
    inacc: { stand: 0.0111, crouch: 0.0088, move: 0.02, air: 0.25, fire: 0.0525, fireMax: 0.1574, recover: 0.1498 },
    recoil: rc(1.16, 13, 5.2, 0.4, 2, 1.2) },
  fiveseven: { name: 'Five-SeveN', slot: 2, type: 'pistol', team: 'CT', price: 500, damage: 32, pen: 0.9115, rof: 0.15, mag: 20, reserve: 40, reload: 2.27,
    speed: 6.1, rangeMod: 0.81, reward: 300, deploy: 0.6,
    inacc: { stand: 0.0111, crouch: 0.0088, move: 0.04, air: 0.25, fire: 0.025, fireMax: 0.075, recover: 0.152 },
    recoil: rc(1.11, 20, 5.3, 0.44, 3, 1.2) },
  tec9: { name: 'Tec-9', slot: 2, type: 'pistol', team: 'T', price: 500, damage: 33, pen: 0.906, rof: 0.12, mag: 18, reserve: 54, reload: 2.57,
    speed: 6.1, rangeMod: 0.79, reward: 300, deploy: 0.6,
    // run and gun: barely any movement penalty, low bloom and a gentle climb, so it stays steady while running
    inacc: { stand: 0.0069, crouch: 0.0057, move: 0.0038, air: 0.25, fire: 0.045, fireMax: 0.135, recover: 0.1698 },
    recoil: rc(1.02, 18, 5.5, 0.68, 3, 1.4) },
  cz75: { name: 'CZ75-Auto', slot: 2, type: 'pistol', price: 500, damage: 31, pen: 0.7765, rof: 0.1, mag: 12, reserve: 24, reload: 2.8, auto: true,
    speed: 6.1, rangeMod: 0.85, reward: 300, deploy: 0.6,
    inacc: { stand: 0.0134, crouch: 0.0106, move: 0.0134, air: 0.25, fire: 0.035, fireMax: 0.105, recover: 0.1276 },
    recoil: rc(0.81, 12, 5.2, 0.86, 3, 0.9) },
  elite: { name: 'Dual Berettas', slot: 2, type: 'pistol', price: 300, damage: 38, pen: 0.575, rof: 0.12, mag: 30, reserve: 60, reload: 3.77, dual: true,
    speed: 6.1, rangeMod: 0.79, reward: 300, deploy: 0.7,
    inacc: { stand: 0.009, crouch: 0.0073, move: 0.0179, air: 0.25, fire: 0.0112, fireMax: 0.0335, recover: 0.228 },
    recoil: rc(1.2, 30, 7.2, 0.96, 2, 2.6) },
  deagle: { name: 'Desert Eagle', slot: 2, type: 'pistol', price: 700, damage: 53, hs: 3.9, pen: 0.93, rof: 0.225, mag: 7, reserve: 21, reload: 2.2,
    speed: 5.84, rangeMod: 0.85, reward: 300, deploy: 0.7,
    inacc: { stand: 0.0062, crouch: 0.0042, move: 0.0481, air: 0.3, fire: 0.0722, fireMax: 0.1517, recover: 0.3521 },
    recoil: rc(2.14, 7, 5.8, 0.49, 1, 1.7) },
  revolver: { name: 'R8 Revolver', slot: 2, type: 'pistol', price: 600, damage: 86, pen: 0.932, rof: 0.5, mag: 8, reserve: 16, reload: 2.27,
    speed: 5.59, rangeMod: 0.94, reward: 300, deploy: 0.8,
    revolver: { hammer: 0.24, fanRof: 0.4, fanSpread: 0.0775, fanRecoil: 2.25 },
    inacc: { stand: 0.0025, crouch: 0.0015, move: 0.0065, air: 0.3, fire: 0.05, fireMax: 0.105, recover: 0.3908 },
    recoil: rc(0.89, 8, 2.4, 0.15, 1, 1.6) },

  // ------------------------------------------------------------------ SMGs
  mac10: { name: 'MAC-10', slot: 1, type: 'smg', team: 'T', price: 1050, damage: 29, pen: 0.575, rof: 0.075, mag: 30, reserve: 90, reload: 2.85, reloadPace: 1.11, auto: true,
    speed: 6.1, near: 8, rangeMod: 0.68, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0125, crouch: 0.0106, move: 0.0065, air: 0.2, fire: 0.0048, fireMax: 0.0143, recover: 0.1737 },
    recoil: rc(0.45, 10, 4, 1.6, 5, 0.6, 1) },
  mp9: { name: 'MP9', slot: 1, type: 'smg', team: 'CT', price: 1250, damage: 26, pen: 0.6, rof: 0.07, mag: 30, reserve: 60, reload: 2.6, reloadPace: 1.22, auto: true,
    speed: 6.1, near: 8, rangeMod: 0.78, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0096, crouch: 0.0086, move: 0.0095, air: 0.2, fire: 0.0037, fireMax: 0.0111, recover: 0.112 },
    recoil: rc(0.5, 10, 4.5, 1.7, 5, 0.6, -1) },
  mp7: { name: 'MP7', slot: 1, type: 'smg', price: 1400, damage: 30, pen: 0.625, rof: 0.08, mag: 30, reserve: 90, reload: 3.13, reloadPace: 1.1, auto: true,
    speed: 5.59, near: 8, rangeMod: 0.8, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0106, crouch: 0.0091, move: 0.0105, air: 0.2, fire: 0.0022, fireMax: 0.0065, recover: 0.1898 },
    recoil: rc(0.4, 10, 3.7, 1.25, 6, 0.55, 1) },
  mp5sd: { name: 'MP5-SD', slot: 1, type: 'smg', price: 1400, damage: 28, pen: 0.625, rof: 0.08, mag: 30, reserve: 90, reload: 3.2, reloadPace: 1.09, auto: true,
    speed: 5.97, near: 8, rangeMod: 0.8, reward: 600, deploy: 0.8, silenced: true,
    inacc: { stand: 0.0106, crouch: 0.0091, move: 0.0095, air: 0.2, fire: 0.0022, fireMax: 0.0065, recover: 0.1898 },
    recoil: rc(0.4, 10, 3.7, 1.3, 6, 0.5, -1) },
  ump45: { name: 'UMP-45', slot: 1, type: 'smg', price: 1200, damage: 35, pen: 0.65, rof: 0.09, mag: 25, reserve: 75, reload: 3.43, reloadPace: 1.1, auto: true,
    speed: 5.84, near: 8, rangeMod: 0.64, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0144, crouch: 0.0111, move: 0.0125, air: 0.2, fire: 0.0034, fireMax: 0.0103, recover: 0.152 },
    recoil: rc(0.56, 9, 5, 1.8, 5, 0.5, 1) },
  p90: { name: 'P90', slot: 1, type: 'smg', price: 2350, damage: 26, pen: 0.69, rof: 0.07, mag: 50, reserve: 100, reload: 4.21, reloadPace: 1.375, auto: true,
    speed: 5.84, near: 8, rangeMod: 0.78, reward: 300, deploy: 0.8,
    inacc: { stand: 0.0135, crouch: 0.0112, move: 0.0095, air: 0.2, fire: 0.0029, fireMax: 0.0086, recover: 0.1615 },
    recoil: rc(0.4, 14, 5, 1.7, 7, 0.4, -1) },
  bizon: { name: 'PP-Bizon', slot: 1, type: 'smg', price: 1300, damage: 27, pen: 0.63, rof: 0.08, mag: 64, reserve: 128, reload: 3.81, reloadPace: 1.57, auto: true,
    speed: 6.1, near: 8, rangeMod: 0.68, reward: 600, deploy: 0.8,
    inacc: { stand: 0.014, crouch: 0.0115, move: 0.0095, air: 0.2, fire: 0.0029, fireMax: 0.0086, recover: 0.144 },
    recoil: rc(0.44, 14, 5.2, 1.8, 7, 0.45, 1) },

  // ------------------------------------------------------------------ heavy: shotguns and machine guns
  nova: { name: 'Nova', slot: 1, type: 'shotgun', price: 1050, damage: 26, shells: true, pellets: 9, pelletSpread: 0.065, pen: 0.5, rof: 0.88, mag: 8, reserve: 32, reload: 3.0,
    speed: 5.59, rangeMod: 0.7, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.0367, air: 0.2, fire: 0, fireMax: 0, recover: 0.1997 },
    recoil: rc(3.5, 8, 8, 0.5, 1, 1.5) },
  xm1014: { name: 'XM1014', slot: 1, type: 'shotgun', price: 2000, damage: 20, shells: true, pellets: 6, pelletSpread: 0.07, pen: 0.8, rof: 0.35, mag: 7, reserve: 32, reload: 2.9,
    speed: 5.46, rangeMod: 0.7, reward: 600, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.036, air: 0.2, fire: 0, fireMax: 0, recover: 0.2171 },
    recoil: rc(1.96, 6, 6.8, 0.45, 1, 1.3) },
  mag7: { name: 'MAG-7', slot: 1, type: 'shotgun', team: 'CT', price: 1300, damage: 30, pellets: 8, pelletSpread: 0.045, pen: 0.75, rof: 0.85, mag: 5, reserve: 15, reload: 2.75, reloadPace: 1.11,
    speed: 5.72, rangeMod: 0.45, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.016, air: 0.2, fire: 0, fireMax: 0, recover: 0.1737 },
    recoil: rc(4.04, 5, 8.5, 0.43, 1, 1.5) },
  sawedoff: { name: 'Sawed-Off', slot: 1, type: 'shotgun', team: 'T', price: 1100, damage: 32, shells: true, pellets: 8, pelletSpread: 0.085, pen: 0.75, rof: 0.85, mag: 7, reserve: 32, reload: 3.2,
    speed: 5.33, rangeMod: 0.45, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.0168, air: 0.2, fire: 0, fireMax: 0, recover: 0.1997 },
    recoil: rc(3.5, 7, 7.8, 0.49, 1, 1.5) },
  negev: { name: 'Negev', slot: 1, type: 'mg', price: 1700, damage: 35, pen: 0.71, rof: 0.075, mag: 150, reserve: 300, reload: 6.7, reloadPace: 1.175, auto: true,
    speed: 3.81, rangeMod: 0.97, reward: 300, deploy: 1.2,
    settle: { after: 10, inacc: 0.006 },   // turns into a laser once the spray settles
    inacc: { stand: 0.0122, crouch: 0.0096, move: 0.1591, air: 0.35, fire: 0.03, fireMax: 0.09, recover: 0.1303 },
    recoil: rc(0.52, 6, 3.2, 0.69, 6, 0.3, 1) },
  m249: { name: 'M249', slot: 1, type: 'mg', price: 5200, damage: 32, pen: 0.8, rof: 0.08, mag: 100, reserve: 200, reload: 6.7, reloadPace: 1.175, auto: true,
    speed: 4.95, rangeMod: 0.97, reward: 300, deploy: 1.2,
    inacc: { stand: 0.0097, crouch: 0.0073, move: 0.1563, air: 0.35, fire: 0.0036, fireMax: 0.0107, recover: 0.36 },
    recoil: rc(0.65, 9, 6, 1.86, 8, 0.35, -1) },

  // ------------------------------------------------------------------ rifles
  galil: { name: 'Galil AR', slot: 1, type: 'rifle', team: 'T', price: 1800, damage: 30, pen: 0.775, rof: 0.09, mag: 35, reserve: 140, reload: 3.3, reloadPace: 1.09, auto: true,
    speed: 5.46, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0094, crouch: 0.0072, move: 0.1236, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1737 },
    recoil: rc(0.55, 9, 5.3, 1.94, 8, 0.45, 1) },
  famas: { name: 'FAMAS', slot: 1, type: 'rifle', team: 'CT', price: 1950, damage: 30, pen: 0.7, rof: 0.09, mag: 25, reserve: 100, reload: 3.3, reloadPace: 1.1, auto: true,
    speed: 5.59, rangeMod: 0.96, reward: 300, deploy: 1.0,
    burst: { n: 3, gap: 0.075, cool: 0.55, spread: -0.0039, fire: 0.55, recoil: 1 },   // burst is tighter than full auto
    inacc: { stand: 0.0082, crouch: 0.0061, move: 0.0993, air: 0.35, fire: 0.006, fireMax: 0.0181, recover: 0.1628 },
    recoil: rc(0.52, 9, 4.9, 1.79, 8, 0.5, -1) },
  ak47: { name: 'AK-47', slot: 1, type: 'rifle', team: 'T', price: 2700, damage: 36, pen: 0.775, rof: 0.1, mag: 30, reserve: 90, reload: 3, reloadPace: 1.235, auto: true,
    speed: 5.46, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.007, crouch: 0.0054, move: 0.1751, air: 0.35, fire: 0.0078, fireMax: 0.0234, recover: 0.1898 },
    recoil: rc(0.78, 9, 7.2, 2.6, 9, 0.42, 1) },
  m4a4: { name: 'M4A4', slot: 1, type: 'rifle', team: 'CT', price: 2900, damage: 33, pen: 0.7, rof: 0.09, mag: 30, reserve: 120, reload: 3.35, reloadPace: 1.09, auto: true,
    speed: 5.72, rangeMod: 0.97, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0055, crouch: 0.0047, move: 0.1379, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1748 },
    recoil: rc(0.6, 9, 5.6, 1.93, 9, 0.5, -1) },
  m4a1s: { name: 'M4A1-S', slot: 1, type: 'rifle', team: 'CT', price: 2900, damage: 38, hs: 3.475, pen: 0.7, rof: 0.1, mag: 20, reserve: 60, reload: 3.35, reloadPace: 1.09, auto: true,
    speed: 5.72, rangeMod: 0.94, reward: 300, deploy: 1.0, silenced: true,
    inacc: { stand: 0.0054, crouch: 0.0046, move: 0.122, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1748 },
    recoil: rc(0.55, 9, 5.2, 1.59, 9, 0.5, -1) },
  sg553: { name: 'SG 553', slot: 1, type: 'rifle', team: 'T', price: 3000, damage: 30, scopedRecoil: 0.42, scopedFire: 0.5, pen: 1.0, rof: 0.11, mag: 30, reserve: 90, reload: 3.05, reloadPace: 1.1, auto: true,
    sight: true, zoom: [45], speed: 5.33, scopedSpeed: 3.81, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0064, crouch: 0.0044, scoped: 0.0041, move: 0.136, air: 0.35, fire: 0.008, fireMax: 0.0239, recover: 0.1967 },
    recoil: rc(0.73, 9, 6.8, 2.5, 8, 0.45, 1) },
  aug: { name: 'AUG', slot: 1, type: 'rifle', team: 'CT', price: 3300, damage: 28, scopedRecoil: 0.38, scopedFire: 0.5, pen: 0.9, rof: 0.1, mag: 30, reserve: 90, reload: 3.27, reloadPace: 1.1, auto: true,
    sight: true, zoom: [45], speed: 5.59, scopedSpeed: 3.81, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0054, crouch: 0.0042, scoped: 0.004, move: 0.1354, air: 0.35, fire: 0.0073, fireMax: 0.0219, recover: 0.1867 },
    recoil: rc(0.62, 9, 6, 2.01, 9, 0.5, -1) },

  // ------------------------------------------------------------------ snipers
  ssg08: { name: 'SSG 08', slot: 1, type: 'sniper', price: 1700, damage: 88, pen: 0.85, rof: 1.25, mag: 10, reserve: 20, reload: 3.7, reloadPace: 1.1, scope: true, zoom: [40, 15],
    speed: 5.84, scopedSpeed: 5.84, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0032, crouch: 0.003, unscoped: 0.032, move: 0.1235, air: 0.12, fire: 0.0229, fireMax: 0.0688, recover: 0.0617 },
    recoil: rc(2.5, 3, 4, 0.3, 0, 1) },
  awp: { name: 'AWP', slot: 1, type: 'sniper', price: 4750, damage: 115, pen: 0.975, rof: 1.455, mag: 5, reserve: 10, reload: 4.4, reloadPace: 1.2, scope: true, zoom: [40, 10],
    speed: 5.08, scopedSpeed: 2.54, rangeMod: 0.99, reward: 100, deploy: 1.1,
    inacc: { stand: 0.0022, crouch: 0.0017, unscoped: 0.081, move: 0.1765, air: 0.3, fire: 0.0539, fireMax: 0.1615, recover: 0.1498 },
    recoil: rc(3.5, 3, 5, 0.3, 0, 1) },
  g3sg1: { name: 'G3SG1', slot: 1, type: 'sniper', team: 'T', price: 5000, damage: 80, pen: 0.825, rof: 0.25, mag: 20, reserve: 40, reload: 5.6, reloadPace: 1.25, scope: true, auto: true, zoom: [40, 15],
    speed: 5.46, scopedSpeed: 3.05, rangeMod: 0.98, reward: 300, deploy: 1.1,
    inacc: { stand: 0.0023, crouch: 0.0018, unscoped: 0.0261, move: 0.1505, air: 0.3, fire: 0.0186, fireMax: 0.0558, recover: 0.2362 },
    recoil: rc(0.7, 6, 3, 0.3, 2, 0.8) },   // DMR: soft kick, little bloom
  scar20: { name: 'SCAR-20', slot: 1, type: 'sniper', team: 'CT', price: 5000, damage: 80, pen: 0.825, rof: 0.25, mag: 20, reserve: 40, reload: 4.02, reloadPace: 1.25, scope: true, auto: true, zoom: [40, 15],
    speed: 5.46, scopedSpeed: 3.05, rangeMod: 0.98, reward: 300, deploy: 1.1,
    inacc: { stand: 0.0023, crouch: 0.0018, unscoped: 0.0261, move: 0.1505, air: 0.3, fire: 0.0186, fireMax: 0.0558, recover: 0.2362 },
    recoil: rc(0.65, 6, 3, 0.3, 2, 0.8) },   // DMR: soft kick, little bloom

  // grenades (slot 4): fuse in seconds, max = how many one player may carry, pin = seconds from pulling the pin until it can leave the hand
  // (as long as the pin animation: dur of `pin` in js/nadehold.js and js/guns/<grenade>.js)
  hegrenade: { name: 'HE Grenade', slot: 4, type: 'grenade', nade: 'he', price: 300, max: 1, fuse: 1.6, damage: 99, radius: 8.89, pen: 0.575,
    speed: 6.1, reward: 300, deploy: 0.55, pin: 1 },
  flashbang: { name: 'Flashbang', slot: 4, type: 'grenade', nade: 'flash', price: 200, max: 2, fuse: 1.6, speed: 6.1, deploy: 0.55, pin: 1 },
  smokegrenade: { name: 'Smoke Grenade', slot: 4, type: 'grenade', nade: 'smoke', price: 300, max: 1, fuse: 1.2, speed: 6.1, deploy: 0.55, pin: 1 },
  molotov: { name: 'Molotov', slot: 4, type: 'grenade', nade: 'fire', team: 'T', price: 400, max: 1, fuse: 2.0, damage: 34, pen: 1, speed: 6.1, reward: 300, deploy: 0.55, pin: 1.1 },
  incgrenade: { name: 'Incendiary', slot: 4, type: 'grenade', nade: 'fire', team: 'CT', price: 500, max: 1, fuse: 2.0, damage: 34, pen: 1, speed: 6.1, reward: 300, deploy: 0.55, pin: 1.08 },
};
// from here on in game speeds (body.js MOVE)
for (const W of Object.values(WEAPONS)) { if (W.speed) W.speed *= MOVE; if (W.scopedSpeed) W.scopedSpeed *= MOVE; }

// HE blast damage d metres from the body (the nearest point of its upright axis), before armour. CS2: 99 at the blast,
// straight down to nothing at 350 units (8.89 m); armour lets 57.5% through (57 at most). Teammates take 85% of it.
export function heDamage(d) { const G = WEAPONS.hegrenade; return G.damage * Math.max(0, 1 - d / G.radius); }
export const HE_TEAM_DAMAGE = 0.85;

export const GRENADES = ['hegrenade', 'flashbang', 'smokegrenade', 'molotov', 'incgrenade'];

// Wall penetration budget: metres of crate-grade material a bullet can pass through in total (map.js PEN_DENSITY
// scales it per material: doors are thin, sandstone walls thick). Class base x the armour-penetration stat:
// AWP 1.46, SG 553 1.3, AK-47 1.0, M4A4 0.91, P90 0.62, Desert Eagle 0.74, Glock 0.38; shotguns never penetrate.
const PEN_BASE = { sniper: 1.5, rifle: 1.3, mg: 1.3, smg: 0.9, pistol: 0.8 };
export function wallPen(W) { return (PEN_BASE[W.type] || 0) * (W.pen || 0); }
export const PEN_MAX_SURFACES = 2;   // a bullet passes at most two obstacles
// Damage left after a penetrated surface: an entry cost plus a share that grows with the budget it used
export function penDamageMul(used, budget) { return Math.max(0.15, 0.85 - 0.6 * used / budget); }
export const BOT_WALLBANG_DAMAGE = 0.4;
export const MAX_GRENADES = 4;
// physics shared by sim (authoritative) and client (trajectory preview)
export const NADE = { gravity: 8.1, speed: 17, bounce: 0.45, friction: 0.5, radius: 0.06, smokeRadius: 3.7, smokeTime: 18, fireRadius: 3.2, fireTime: 7 };

// Launch velocity for a throw: CS adds ~10 degrees of up-tilt and inherits some player velocity
export function throwVelocity(yaw, pitch, strength, vel) {
  let p = pitch * 180 / Math.PI;
  p = p + (90 - Math.abs(p)) / 90 * 10;
  const pr = p * Math.PI / 180, sp = NADE.speed * (0.3 + 0.7 * strength);
  const cp = Math.cos(pr);
  return [-Math.sin(yaw) * cp * sp + vel.x * 1.1, Math.sin(pr) * sp + vel.y * 0.5, -Math.cos(yaw) * cp * sp + vel.z * 1.1];
}

export const EQUIPMENT = {
  kevlar: { name: 'Kevlar Vest', price: 650 },
  helmet: { name: 'Kevlar + Helmet', price: 1000 },
  defuser: { name: 'Defuse Kit', price: 400, team: 'CT' },
};

// CS-style buy menu; other-team items are hidden. Number keys: category, then item.
export const BUY_MENU = [
  { cat: 'Pistols', items: ['glock', 'usp', 'p2000', 'p250', 'elite', 'tec9', 'fiveseven', 'cz75', 'deagle', 'revolver'] },
  { cat: 'SMGs', items: ['mac10', 'mp9', 'mp7', 'mp5sd', 'ump45', 'p90', 'bizon'] },
  { cat: 'Heavy', items: ['nova', 'xm1014', 'sawedoff', 'mag7', 'negev', 'm249'] },
  { cat: 'Rifles', items: ['galil', 'famas', 'ak47', 'm4a4', 'm4a1s', 'sg553', 'aug'] },
  { cat: 'Snipers', items: ['ssg08', 'awp', 'g3sg1', 'scar20'] },
  { cat: 'Grenades', items: ['flashbang', 'smokegrenade', 'hegrenade', 'molotov', 'incgrenade'] },
  { cat: 'Gear', items: ['kevlar', 'helmet', 'defuser'] },
];

// What a new magazine does to a gun: returns [magazine, reserve] afterwards (guns loaded shell by shell: sim.js updateWeapon)
export function reloaded(W, ws) {
  const take = Math.min(W.mag, ws.reserve);
  return [take, ws.reserve - take];
}
// Spare ammo the way CS2 shows it: magazines, or single shells
export const spareAmmo = (W, reserve) => W.shells ? reserve : Math.ceil(reserve / W.mag);

export const itemInfo = (id) => WEAPONS[id] || EQUIPMENT[id];

// Fire-mode label for the HUD (burst = the weapon instance's burst toggle)
export function fireModeLabel(W, burst) {
  if (!W || !W.mag) return '';
  if (W.burst && burst) return 'BURST';
  if (W.revolver) return 'R8';
  return W.auto ? 'AUTO' : 'SEMI';
}
// "Switched to …" notice, like CS
export function fireModeNotice(W, burst) {
  return burst ? 'Switched to burst-fire mode' : W.auto ? 'Switched to automatic' : 'Switched to semi-automatic';
}

function hash(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// Automatic rifles / SMGs / MGs: the first shot already kicks (FIRST of the normal climb), but the first few climb and bloom a
// little less, so 2-3 round bursts stay controllable. The spray has caught up with the full pattern by shot EASE.
const EASE = { rifle: 5, mg: 5, smg: 4 }, FIRST = 0.7;
function easeN(W) { return W.auto ? EASE[W.type] || 0 : 0; }
// share (0-1) of the normal inaccuracy added by shot index i
export function shotEase(W, i) { const e = easeN(W); return e ? Math.min(1, (i + 1) / e) : 1; }

// The gun's spray pattern (the part of the recoil a player can learn): [pitchUp, yawRight] in degrees for shot index i.
// Up from the first shot on, leaning to one side (r.lean), then sweeping left and right from shot r.start.
const LEAN = 0.42;   // the early drift, as a share of the sweep's width
export function recoilAt(W, i) {
  const r = W.recoil;
  if (!r) return [0, 0];
  const e = easeN(W), k = i + 1;
  const climb = k < e ? k * (FIRST + (1 - FIRST) * i / (e - 1)) : k;
  let up = i < r.n ? climb * r.up : r.n * r.up + (i + 1 - r.n) * r.up * 0.12;
  if (up > r.max) up = r.max;
  if (i >= r.n) up -= r.up * 0.45 * (1 - Math.cos((i - r.n) * 0.9));   // at the top it bobs instead of running along a line
  let side = 0;
  if (r.lean && i <= r.start) side = r.lean * r.side * LEAN * Math.sin(Math.PI * i / (r.start + 1));
  if (i >= r.start) { const k = i - r.start; side += (r.lean < 0 ? 1 : r.lean > 0 ? -1 : 1) * r.side * Math.sin(k * r.freq + 0.6) * Math.min(1, (k + 1) / 3); }
  side += (hash(i + r.up * 10) - 0.5) * r.up * 0.35;
  return [up, side];
}
// ...and the part nobody can learn: every shot lands a little off the pattern, and the error drifts, so no two sprays are the
// same. n = [pitch, yaw] of the shot before (degrees), changed in place.
const JITTER = { pistol: 0.3, smg: 0.45, rifle: 0.32, mg: 0.32, sniper: 0.15, shotgun: 0.3 };
export function recoilNoise(W, n) {
  const j = W.recoil ? W.recoil.up * (JITTER[W.type] || 0) : 0;
  n[0] = n[0] * 0.5 + (Math.random() - 0.5) * j;
  n[1] = n[1] * 0.7 + (Math.random() * 2 - 1) * j;
  return n;
}

// The jolt of the view with every shot (degrees, a spring in game.js). Only a picture: the bullets do not follow it, and it is
// gone before the next shot of even the fastest rifle. first = the opening shot of a tap or spray (the hardest).
const JOLT = { pistol: 0.5, smg: 0.85, rifle: 1.05, mg: 0.8, sniper: 0.5, shotgun: 0.45 }, JOLT_ID = { tec9: 0.43, fiveseven: 0.45, elite: 0.35, deagle: 0.65, revolver: 1.5, g3sg1: 0.9, scar20: 0.9 };
export function viewJolt(id, first) {
  const W = WEAPONS[id];
  return W && W.recoil ? W.recoil.up * (JOLT_ID[id] || JOLT[W.type] || 0) * (first ? 1.25 : 0.7) : 0;
}

// is a shot fired `gap` s after the one before an opening shot? Pistols go by the pause, semi-automatic or not (spammed = a spray)
export function joltFirst(W, gap) { return W.type === 'pistol' ? gap > Math.max(0.35, W.rof + 0.05) : !W.auto || gap > W.rof + 0.12; }

// Damage of one bullet after `dist` metres, before hit part and armour
export function damageAt(W, dist) { return W.damage * Math.pow(W.rangeMod || 1, Math.max(0, dist - (W.near || 0)) / 12.7); }

// Current inaccuracy cone (radians) given movement state.
// s.scoped: sniper scope / rifle sight zoomed; s.mode: 'burst' (burst shot) or 'fan' (R8 secondary)
export function computeSpread(W, s) {
  const I = W.inacc;
  if (!I) return 0;
  let base = s.crouch ? I.crouch : I.stand;
  if (W.scope && !s.scoped) base = I.unscoped;
  else if (W.sight && s.scoped && I.scoped != null) base = I.scoped * (s.crouch ? 0.75 : 1);
  const ms = W.speed;
  const mv = Math.min(1, Math.max(0, s.speed - ms * 0.34) / (ms * 0.66));
  let sp = base + I.move * mv;
  if (!s.onGround) sp += I.air;
  if (s.mode === 'burst' && W.burst) sp += W.burst.spread;
  else if (s.mode === 'fan' && W.revolver) sp += W.revolver.fanSpread;
  return Math.max(0, sp + (s.shotInacc || 0));
}

// seconds after a shot before a bolt-action sniper can zoom (again): the bolt is worked with the eye off the scope. 0 for every other gun
export function boltTime(W) { return W.scope && !W.auto ? W.rof * 0.85 : 0; }

// View punch starts to recover this long after a shot. Snipers recover right away, so a follow-up
// shot (bolt cycled / next DMR shot) isn't thrown high by the previous one's kick.
export function punchRecoverAfter(W) { return W.type === 'sniper' ? 0.15 : (W.rof || 0.2) + 0.06; }

// Being hit throws the aim (view and shots alike) up by `base + damage x per` degrees (at most `one` per hit, `sum` in all; `armor`:
// share left with armour on the part) and to a random side; it dies away with `back` per second. A player keeps enough control to
// shoot back. Bots work it into their aim by themselves and get a much harder knock, so hitting them first still pays off.
export const HIT_PUNCH = { base: 0.15, per: 0.018, one: 1.5, sum: 2.2, armor: 0.4, side: 0.35, back: 10 };
export const HIT_PUNCH_BOT = { base: 0.6, per: 0.09, one: 9, sum: 25, armor: 0.5, side: 0.4, back: 6 };

// "Accurate range" (m), as CS2's shop shows it: how far the first shot, standing still (scoped, if the gun has a scope), stays on a plate
// 30 cm wide - here a quarter wider, like the players
export function accurateRange(W) {
  const I = W.inacc;
  return I ? 0.1524 * BODY / Math.tan((W.sight ? I.scoped : I.stand) + (W.pellets ? W.pelletSpread : 0)) : 0;
}

export function moveSpeed(W, scoped) {
  return scoped && W.scopedSpeed ? W.scopedSpeed : W.speed;
}

// Deathmatch phases: the match clock is split into four equal parts, each unlocking more guns (everything is free in a
// Deathmatch). Guns only: no grenades. dmAllowed(id, phase): may this weapon be bought in that phase?
export const DM_PHASES = [
  { name: 'Pistols', note: 'pistols only' },
  { name: 'Light guns', note: 'SMGs and the R8 Revolver' },
  { name: 'Medium guns', note: 'SSG 08, shotguns, Galil AR / FAMAS' },
  { name: 'Heavy guns', note: 'everything' },
];
const DM_MEDIUM = new Set(['ssg08', 'galil', 'famas']);
export function dmAllowed(id, phase) {
  const W = WEAPONS[id];
  if (!W || W.melee) return true;   // (the knife; gear is not in WEAPONS)
  if (W.type === 'grenade') return false;
  if (phase >= 3) return true;
  if (W.type === 'pistol') return id !== 'revolver' || phase >= 1;
  if (W.type === 'smg') return phase >= 1;
  if (W.type === 'shotgun' || DM_MEDIUM.has(id)) return phase >= 2;
  return false;
}
