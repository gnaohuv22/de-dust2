// Weapon & equipment table. Prices, damage, ammo, reload, inaccuracy and recoil follow CS2 as of December 2026 (community sheet
// of the game files, last weapon change March 18 2026, plus the AUG reload of October 8). Inaccuracy = (spread + inaccuracy) / 1000,
// recover = recovery time / ln 10, recoil climb = recoil magnitude x 0.026 (AK-47 = 0.78), semi-auto pistols x 0.044.
// (Numbers: speeds in m/s (CS units x 0.0254; the game runs MOVE times as fast, see below the table), inaccuracy in
// radians, recoil in degrees, rangeMod = damage multiplier per 12.7 m / 500 units). Shared by client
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
//   scopedRecoil  multiplier on view punch while zoomed (sight rifles)
//   hs         headshot multiplier (default 4)
//   shells     loaded shell by shell: a reload keeps what is in the gun. Every other gun drops the used magazine with
//              whatever is left in it (CS2, March 2026), so reserve is a whole number of magazines
//   settle     { after, inacc }: inaccuracy drops while spraying (Negev)
//   pellets / pelletSpread  shotguns

import { MOVE } from './body.js';

const rc = (up, n, max, side, start, freq) => ({ up, n, max, side, start, freq });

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
  mac10: { name: 'MAC-10', slot: 1, type: 'smg', team: 'T', price: 1050, damage: 29, pen: 0.575, rof: 0.075, mag: 30, reserve: 90, reload: 2.57, auto: true,
    speed: 6.1, rangeMod: 0.8, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0139, crouch: 0.0106, move: 0.014, air: 0.2, fire: 0.0048, fireMax: 0.0143, recover: 0.1737 },
    recoil: rc(0.47, 10, 4.2, 1.5, 6, 0.6) },
  mp9: { name: 'MP9', slot: 1, type: 'smg', team: 'CT', price: 1250, damage: 26, pen: 0.6, rof: 0.07, mag: 30, reserve: 60, reload: 2.13, auto: true,
    speed: 6.1, rangeMod: 0.87, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0096, crouch: 0.0086, move: 0.029, air: 0.2, fire: 0.0037, fireMax: 0.0111, recover: 0.112 },
    recoil: rc(0.55, 10, 4.9, 1.64, 6, 0.6) },
  mp7: { name: 'MP7', slot: 1, type: 'smg', price: 1400, damage: 30, pen: 0.625, rof: 0.08, mag: 30, reserve: 90, reload: 3.13, auto: true,
    speed: 5.59, rangeMod: 0.87, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0106, crouch: 0.0091, move: 0.0199, air: 0.2, fire: 0.0022, fireMax: 0.0065, recover: 0.1898 },
    recoil: rc(0.42, 10, 3.8, 1.12, 7, 0.55) },
  mp5sd: { name: 'MP5-SD', slot: 1, type: 'smg', price: 1400, damage: 28, pen: 0.625, rof: 0.08, mag: 30, reserve: 90, reload: 2.94, auto: true,
    speed: 5.97, rangeMod: 0.87, reward: 600, deploy: 0.8, silenced: true,
    inacc: { stand: 0.0106, crouch: 0.0091, move: 0.03, air: 0.2, fire: 0.0022, fireMax: 0.0065, recover: 0.1898 },
    recoil: rc(0.42, 10, 3.9, 1.2, 7, 0.5) },
  ump45: { name: 'UMP-45', slot: 1, type: 'smg', price: 1200, damage: 35, pen: 0.65, rof: 0.09, mag: 25, reserve: 75, reload: 3.43, auto: true,
    speed: 5.84, rangeMod: 0.75, reward: 600, deploy: 0.8,
    inacc: { stand: 0.0144, crouch: 0.0111, move: 0.0288, air: 0.2, fire: 0.0034, fireMax: 0.0103, recover: 0.152 },
    recoil: rc(0.6, 9, 5.3, 1.74, 6, 0.5) },
  p90: { name: 'P90', slot: 1, type: 'smg', price: 2350, damage: 26, pen: 0.69, rof: 0.07, mag: 50, reserve: 100, reload: 3.37, auto: true,
    speed: 5.84, rangeMod: 0.86, reward: 300, deploy: 0.8,
    inacc: { stand: 0.0146, crouch: 0.0112, move: 0.031, air: 0.2, fire: 0.0029, fireMax: 0.0086, recover: 0.1615 },
    recoil: rc(0.42, 14, 5.2, 1.56, 9, 0.4) },
  bizon: { name: 'PP-Bizon', slot: 1, type: 'smg', price: 1300, damage: 27, pen: 0.63, rof: 0.08, mag: 64, reserve: 128, reload: 2.43, auto: true,
    speed: 6.1, rangeMod: 0.8, reward: 600, deploy: 0.8,
    inacc: { stand: 0.015, crouch: 0.0115, move: 0.0276, air: 0.2, fire: 0.0029, fireMax: 0.0086, recover: 0.144 },
    recoil: rc(0.47, 14, 5.5, 1.72, 9, 0.45) },

  // ------------------------------------------------------------------ heavy: shotguns and machine guns
  nova: { name: 'Nova', slot: 1, type: 'shotgun', price: 1050, damage: 26, shells: true, pellets: 9, pelletSpread: 0.065, pen: 0.5, rof: 0.88, mag: 8, reserve: 32, reload: 3.0,
    speed: 5.59, rangeMod: 0.7, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.0367, air: 0.2, fire: 0, fireMax: 0, recover: 0.1997 },
    recoil: rc(3.5, 8, 8, 0.5, 1, 1.5) },
  xm1014: { name: 'XM1014', slot: 1, type: 'shotgun', price: 2000, damage: 20, shells: true, pellets: 6, pelletSpread: 0.07, pen: 0.8, rof: 0.35, mag: 7, reserve: 32, reload: 2.9,
    speed: 5.46, rangeMod: 0.7, reward: 600, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.036, air: 0.2, fire: 0, fireMax: 0, recover: 0.2171 },
    recoil: rc(1.96, 6, 6.8, 0.45, 1, 1.3) },
  mag7: { name: 'MAG-7', slot: 1, type: 'shotgun', team: 'CT', price: 1300, damage: 30, pellets: 8, pelletSpread: 0.045, pen: 0.75, rof: 0.85, mag: 5, reserve: 15, reload: 2.47,
    speed: 5.72, rangeMod: 0.45, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.016, air: 0.2, fire: 0, fireMax: 0, recover: 0.1737 },
    recoil: rc(4.04, 5, 8.5, 0.43, 1, 1.5) },
  sawedoff: { name: 'Sawed-Off', slot: 1, type: 'shotgun', team: 'T', price: 1100, damage: 32, shells: true, pellets: 8, pelletSpread: 0.085, pen: 0.75, rof: 0.85, mag: 7, reserve: 32, reload: 3.2,
    speed: 5.33, rangeMod: 0.45, reward: 900, deploy: 0.9,
    inacc: { stand: 0.007, crouch: 0.0053, move: 0.0168, air: 0.2, fire: 0, fireMax: 0, recover: 0.1997 },
    recoil: rc(3.5, 7, 7.8, 0.49, 1, 1.5) },
  negev: { name: 'Negev', slot: 1, type: 'mg', price: 1700, damage: 35, pen: 0.71, rof: 0.075, mag: 150, reserve: 300, reload: 5.7, auto: true,
    speed: 3.81, rangeMod: 0.97, reward: 300, deploy: 1.2,
    settle: { after: 10, inacc: 0.006 },   // turns into a laser once the spray settles
    inacc: { stand: 0.0122, crouch: 0.0096, move: 0.1591, air: 0.35, fire: 0.03, fireMax: 0.09, recover: 0.1303 },
    recoil: rc(0.52, 6, 3.2, 0.69, 6, 0.3) },
  m249: { name: 'M249', slot: 1, type: 'mg', price: 5200, damage: 32, pen: 0.8, rof: 0.08, mag: 100, reserve: 200, reload: 5.7, auto: true,
    speed: 4.95, rangeMod: 0.97, reward: 300, deploy: 1.2,
    inacc: { stand: 0.0097, crouch: 0.0073, move: 0.1563, air: 0.35, fire: 0.0036, fireMax: 0.0107, recover: 0.36 },
    recoil: rc(0.65, 9, 6, 1.86, 8, 0.35) },

  // ------------------------------------------------------------------ rifles
  galil: { name: 'Galil AR', slot: 1, type: 'rifle', team: 'T', price: 1800, damage: 30, pen: 0.775, rof: 0.09, mag: 35, reserve: 140, reload: 3.03, auto: true,
    speed: 5.46, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0094, crouch: 0.0072, move: 0.1236, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1737 },
    recoil: rc(0.55, 9, 5.3, 1.94, 8, 0.45) },
  famas: { name: 'FAMAS', slot: 1, type: 'rifle', team: 'CT', price: 1950, damage: 30, pen: 0.7, rof: 0.09, mag: 25, reserve: 100, reload: 3.3, auto: true,
    speed: 5.59, rangeMod: 0.96, reward: 300, deploy: 1.0,
    burst: { n: 3, gap: 0.075, cool: 0.55, spread: -0.0039, fire: 0.55, recoil: 1 },   // burst is tighter than full auto
    inacc: { stand: 0.0082, crouch: 0.0061, move: 0.0993, air: 0.35, fire: 0.006, fireMax: 0.0181, recover: 0.1628 },
    recoil: rc(0.52, 9, 4.9, 1.79, 8, 0.5) },
  ak47: { name: 'AK-47', slot: 1, type: 'rifle', team: 'T', price: 2700, damage: 36, pen: 0.775, rof: 0.1, mag: 30, reserve: 90, reload: 2.43, auto: true,
    speed: 5.46, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.007, crouch: 0.0054, move: 0.1751, air: 0.35, fire: 0.0078, fireMax: 0.0234, recover: 0.1898 },
    recoil: rc(0.78, 9, 7.2, 2.6, 9, 0.42) },
  m4a4: { name: 'M4A4', slot: 1, type: 'rifle', team: 'CT', price: 2900, damage: 33, pen: 0.7, rof: 0.09, mag: 30, reserve: 120, reload: 3.07, auto: true,
    speed: 5.72, rangeMod: 0.97, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0055, crouch: 0.0047, move: 0.1379, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1748 },
    recoil: rc(0.6, 9, 5.6, 1.93, 9, 0.5) },
  m4a1s: { name: 'M4A1-S', slot: 1, type: 'rifle', team: 'CT', price: 2900, damage: 38, hs: 3.475, pen: 0.7, rof: 0.1, mag: 20, reserve: 60, reload: 3.07, auto: true,
    speed: 5.72, rangeMod: 0.94, reward: 300, deploy: 1.0, silenced: true,
    inacc: { stand: 0.0054, crouch: 0.0046, move: 0.122, air: 0.35, fire: 0.007, fireMax: 0.021, recover: 0.1748 },
    recoil: rc(0.55, 9, 5.2, 1.59, 9, 0.5) },
  sg553: { name: 'SG 553', slot: 1, type: 'rifle', team: 'T', price: 3000, damage: 30, scopedRecoil: 0.68, pen: 1.0, rof: 0.11, mag: 30, reserve: 90, reload: 2.77, auto: true,
    sight: true, zoom: [45], speed: 5.33, scopedSpeed: 3.81, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0064, crouch: 0.0044, scoped: 0.0041, move: 0.136, air: 0.35, fire: 0.008, fireMax: 0.0239, recover: 0.1967 },
    recoil: rc(0.73, 9, 6.8, 2.5, 8, 0.45) },
  aug: { name: 'AUG', slot: 1, type: 'rifle', team: 'CT', price: 3300, damage: 28, scopedRecoil: 0.67, pen: 0.9, rof: 0.1, mag: 30, reserve: 90, reload: 3.27, auto: true,
    sight: true, zoom: [45], speed: 5.59, scopedSpeed: 3.81, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0054, crouch: 0.0042, scoped: 0.004, move: 0.1354, air: 0.35, fire: 0.0073, fireMax: 0.0219, recover: 0.1867 },
    recoil: rc(0.62, 9, 6, 2.01, 9, 0.5) },

  // ------------------------------------------------------------------ snipers
  ssg08: { name: 'SSG 08', slot: 1, type: 'sniper', price: 1700, damage: 88, pen: 0.85, rof: 1.25, mag: 10, reserve: 20, reload: 3.7, scope: true, zoom: [40, 15],
    speed: 5.84, scopedSpeed: 5.84, rangeMod: 0.98, reward: 300, deploy: 1.0,
    inacc: { stand: 0.0032, crouch: 0.003, unscoped: 0.032, move: 0.1235, air: 0.12, fire: 0.0229, fireMax: 0.0688, recover: 0.0617 },
    recoil: rc(2.5, 3, 4, 0.3, 0, 1) },
  awp: { name: 'AWP', slot: 1, type: 'sniper', price: 4750, damage: 115, pen: 0.975, rof: 1.455, mag: 5, reserve: 10, reload: 3.67, scope: true, zoom: [40, 10],
    speed: 5.08, scopedSpeed: 2.54, rangeMod: 0.99, reward: 100, deploy: 1.1,
    inacc: { stand: 0.0022, crouch: 0.0017, unscoped: 0.081, move: 0.1765, air: 0.3, fire: 0.0539, fireMax: 0.1615, recover: 0.1498 },
    recoil: rc(3.5, 3, 5, 0.3, 0, 1) },
  g3sg1: { name: 'G3SG1', slot: 1, type: 'sniper', team: 'T', price: 5000, damage: 80, pen: 0.825, rof: 0.25, mag: 20, reserve: 40, reload: 4.67, scope: true, auto: true, zoom: [40, 15],
    speed: 5.46, scopedSpeed: 3.05, rangeMod: 0.98, reward: 300, deploy: 1.1,
    inacc: { stand: 0.0023, crouch: 0.0018, unscoped: 0.0261, move: 0.1505, air: 0.3, fire: 0.0186, fireMax: 0.0558, recover: 0.2362 },
    recoil: rc(0.7, 6, 3, 0.3, 2, 0.8) },   // DMR: soft kick, little bloom
  scar20: { name: 'SCAR-20', slot: 1, type: 'sniper', team: 'CT', price: 5000, damage: 80, pen: 0.825, rof: 0.25, mag: 20, reserve: 40, reload: 3.07, scope: true, auto: true, zoom: [40, 15],
    speed: 5.46, scopedSpeed: 3.05, rangeMod: 0.98, reward: 300, deploy: 1.1,
    inacc: { stand: 0.0023, crouch: 0.0018, unscoped: 0.0261, move: 0.1505, air: 0.3, fire: 0.0186, fireMax: 0.0558, recover: 0.2362 },
    recoil: rc(0.65, 6, 3, 0.3, 2, 0.8) },   // DMR: soft kick, little bloom

  // grenades (slot 4): fuse in seconds, max = how many one player may carry
  hegrenade: { name: 'HE Grenade', slot: 4, type: 'grenade', nade: 'he', price: 300, max: 1, fuse: 1.6, damage: 98, radius: 8.5, pen: 0.57,
    speed: 6.1, reward: 300, deploy: 0.55 },
  flashbang: { name: 'Flashbang', slot: 4, type: 'grenade', nade: 'flash', price: 200, max: 2, fuse: 1.6, speed: 6.1, deploy: 0.55 },
  smokegrenade: { name: 'Smoke Grenade', slot: 4, type: 'grenade', nade: 'smoke', price: 300, max: 1, fuse: 1.2, speed: 6.1, deploy: 0.55 },
  molotov: { name: 'Molotov', slot: 4, type: 'grenade', nade: 'fire', team: 'T', price: 400, max: 1, fuse: 2.0, damage: 34, pen: 1, speed: 6.1, reward: 300, deploy: 0.55 },
  incgrenade: { name: 'Incendiary', slot: 4, type: 'grenade', nade: 'fire', team: 'CT', price: 500, max: 1, fuse: 2.0, damage: 34, pen: 1, speed: 6.1, reward: 300, deploy: 0.55 },
};
// from here on in game speeds (body.js MOVE)
for (const W of Object.values(WEAPONS)) { if (W.speed) W.speed *= MOVE; if (W.scopedSpeed) W.scopedSpeed *= MOVE; }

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

// What a reload does to a gun: returns [magazine, reserve] afterwards
export function reloaded(W, ws) {
  const take = Math.min(W.shells ? W.mag - ws.mag : W.mag, ws.reserve);
  return [W.shells ? ws.mag + take : take, ws.reserve - take];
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

// Automatic rifles / SMGs / MGs: the first shots of a tap or short burst kick and bloom less, so 2-3
// round bursts stay close to the crosshair (CS2-like first-bullet control). The spray then catches up
// with the full pattern by shot EASE (unchanged from there on).
const EASE = { rifle: 5, mg: 5, smg: 4 };
function easeN(W) { return W.auto ? EASE[W.type] || 0 : 0; }
// share (0-1) of the normal inaccuracy added by shot index i
export function shotEase(W, i) { const e = easeN(W); return e ? Math.min(1, (i + 1) / e) : 1; }

// Deterministic spray pattern: returns [pitchUp, yawRight] in degrees for shot index i
export function recoilAt(W, i) {
  const r = W.recoil;
  if (!r) return [0, 0];
  const e = easeN(W), k = i + 1;
  const climb = k < e ? k * k / e : k;   // quadratic start that meets the linear climb at shot e
  let up = i < r.n ? climb * r.up : r.n * r.up + (i + 1 - r.n) * r.up * 0.12;
  if (up > r.max) up = r.max;
  let side = 0;
  if (i >= r.start) { const k = i - r.start; side = r.side * Math.sin(k * r.freq + 0.6) * Math.min(1, (k + 1) / 3); }
  side += (hash(i + r.up * 10) - 0.5) * r.up * 0.35 * (e ? Math.min(1, k / e) : 1);
  return [up, side];
}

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

// View punch starts to recover this long after a shot. Snipers recover right away, so a follow-up
// shot (bolt cycled / next DMR shot) isn't thrown high by the previous one's kick.
export function punchRecoverAfter(W) { return W.type === 'sniper' ? 0.15 : (W.rof || 0.2) + 0.06; }

export const HIT_PUNCH_RECOVERY = 6;

export function moveSpeed(W, scoped) {
  return scoped && W.scopedSpeed ? W.scopedSpeed : W.speed;
}

// Deathmatch phases: the match clock is split into four equal parts, each unlocking more guns (everything is free in a
// Deathmatch). Grenades and gear are always on. dmAllowed(id, phase): may this gun be bought in that phase?
export const DM_PHASES = [
  { name: 'Pistols', note: 'pistols only' },
  { name: 'Light guns', note: 'SMGs and the R8 Revolver' },
  { name: 'Medium guns', note: 'SSG 08, shotguns, Galil AR / FAMAS' },
  { name: 'Heavy guns', note: 'everything' },
];
const DM_MEDIUM = new Set(['ssg08', 'galil', 'famas']);
export function dmAllowed(id, phase) {
  const W = WEAPONS[id];
  if (!W || W.type === 'grenade' || W.melee) return true;   // (grenades, the knife; gear is not in WEAPONS)
  if (phase >= 3) return true;
  if (W.type === 'pistol') return id !== 'revolver' || phase >= 1;
  if (W.type === 'smg') return phase >= 1;
  if (W.type === 'shotgun' || DM_MEDIUM.has(id)) return phase >= 2;
  return false;
}
