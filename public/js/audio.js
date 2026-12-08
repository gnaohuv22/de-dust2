// Synthesised sound effects (WebAudio, no asset files) with 3D positioning.
import { WEAPONS } from '../shared/weapons.js';

// f/q: crack band-pass, dec: decay (s), thump: low tone (Hz), vol. Optional k = class layer:
//   sil (suppressed: soft "thwip" + action clack, short range), boom (shotgun low blast),
//   mg (heavy chest thump), heavy (magnum pistol tail), snipe (bolt click), awp (deep echoes + bolt click)
const GUN = {
  glock: { f: 2600, q: 0.9, dec: 0.09, thump: 140, vol: 0.55 },
  usp: { f: 1500, q: 1.4, dec: 0.05, thump: 90, vol: 0.4, k: 'sil' },
  p2000: { f: 2300, q: 0.9, dec: 0.1, thump: 130, vol: 0.58 },
  p250: { f: 2000, q: 0.9, dec: 0.12, thump: 115, vol: 0.62 },
  fiveseven: { f: 2900, q: 1.1, dec: 0.1, thump: 150, vol: 0.55 },
  tec9: { f: 2450, q: 1, dec: 0.08, thump: 135, vol: 0.55 },
  cz75: { f: 2350, q: 1, dec: 0.08, thump: 125, vol: 0.55 },
  elite: { f: 2500, q: 0.9, dec: 0.09, thump: 135, vol: 0.55 },
  deagle: { f: 1000, q: 0.8, dec: 0.28, thump: 90, vol: 0.9, k: 'heavy' },
  revolver: { f: 850, q: 0.7, dec: 0.34, thump: 75, vol: 1.0, k: 'heavy' },
  mac10: { f: 2300, q: 1, dec: 0.07, thump: 120, vol: 0.5 },
  mp9: { f: 2500, q: 1, dec: 0.07, thump: 120, vol: 0.5 },
  mp7: { f: 2700, q: 1.1, dec: 0.07, thump: 125, vol: 0.5 },
  mp5sd: { f: 1300, q: 1.5, dec: 0.05, thump: 85, vol: 0.38, k: 'sil' },
  ump45: { f: 1900, q: 0.9, dec: 0.1, thump: 105, vol: 0.58 },
  p90: { f: 2800, q: 1.1, dec: 0.065, thump: 130, vol: 0.5 },
  bizon: { f: 2200, q: 1, dec: 0.075, thump: 115, vol: 0.5 },
  nova: { f: 800, q: 0.7, dec: 0.32, thump: 70, vol: 1, k: 'boom' },
  xm1014: { f: 900, q: 0.7, dec: 0.28, thump: 72, vol: 0.95, k: 'boom' },
  mag7: { f: 700, q: 0.7, dec: 0.34, thump: 62, vol: 1.05, k: 'boom' },
  sawedoff: { f: 650, q: 0.6, dec: 0.36, thump: 58, vol: 1.1, k: 'boom' },
  negev: { f: 1150, q: 0.8, dec: 0.17, thump: 78, vol: 0.85, k: 'mg' },
  m249: { f: 1050, q: 0.8, dec: 0.2, thump: 72, vol: 0.9, k: 'mg' },
  galil: { f: 1500, q: 0.9, dec: 0.15, thump: 100, vol: 0.75 },
  famas: { f: 1700, q: 0.9, dec: 0.14, thump: 100, vol: 0.72 },
  ak47: { f: 1250, q: 0.8, dec: 0.2, thump: 95, vol: 0.85 },
  m4a4: { f: 1650, q: 0.9, dec: 0.16, thump: 100, vol: 0.75 },
  m4a1s: { f: 1200, q: 1.3, dec: 0.06, thump: 80, vol: 0.42, k: 'sil' },
  sg553: { f: 1400, q: 0.85, dec: 0.18, thump: 92, vol: 0.8 },
  aug: { f: 1550, q: 0.9, dec: 0.17, thump: 96, vol: 0.78 },
  ssg08: { f: 1300, q: 0.8, dec: 0.35, thump: 80, vol: 0.85, k: 'snipe' },
  awp: { f: 720, q: 0.7, dec: 0.76, thump: 60, vol: 1.15, k: 'awp' },
  g3sg1: { f: 1050, q: 0.75, dec: 0.4, thump: 70, vol: 1.0 },
  scar20: { f: 1100, q: 0.75, dec: 0.38, thump: 72, vol: 1.0 },
};
// unknown guns fall back to their class
const CLASS_SOUND = {
  pistol: GUN.p250, smg: GUN.ump45, shotgun: GUN.nova, mg: GUN.m249, rifle: GUN.galil, sniper: GUN.g3sg1,
};

function soundEnvelope(param, now, attack, dur, vol, linger) {
  param.setValueAtTime(0.0001, now);
  param.exponentialRampToValueAtTime(vol, now + attack);
  if (linger) param.exponentialRampToValueAtTime(vol * linger, now + attack + (dur - attack) * 0.48);
  param.exponentialRampToValueAtTime(0.0001, now + dur);
}

export class Sfx {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.comp = this.ctx.createDynamicsCompressor();
    // master -> muffle low-pass + dip (flashbangs / close blasts, see setMuffle) -> compressor -> out
    this.muffle = this.ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.4;
    this.muffleGain = this.ctx.createGain();
    this.master.connect(this.muffle).connect(this.muffleGain).connect(this.comp).connect(this.ctx.destination);
    this.muffleK = -1; this.blastMuffle = 0; this.blastDecay = 1.6;
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.listenerPos = [0, 0, 0];
    // room reverb: one shared convolver (generated impulse response), fed by a per-sound send (see out())
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = impulseResponse(this.ctx, 1.5, 2.6);
    this.reverb.connect(this.master);
    // hooks set by the game (null = off): occluder(pos) -> 0 (clear line) .. 1 (fully behind walls);
    // roomAt(pos) -> reverb send 0..1 for a sound made at pos (enclosed tunnels ring more than open streets)
    this.occluder = null; this.roomAt = null;
  }
  resume() { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* context closed (match left) before the resume finished */ }); }
  // Called every frame with how blind the player is (0..1, following the flash's white-out and afterimage decay): the
  // whole mix goes through a low-pass with a volume dip (muffleCurve), on top of the tinnitus ring. A close HE
  // (blast()) adds a lighter dip that fades over ~1.6 s. Parameter ramps keep it click-free and it restores fully.
  setMuffle(flash, dt = 1 / 60) {
    this.blastMuffle = Math.max(0, this.blastMuffle - dt / this.blastDecay);
    const k = Math.max(flash || 0, this.blastMuffle);
    if (Math.abs(k - this.muffleK) < 0.002 && !(k === 0 && this.muffleK !== 0)) return;   // small changes are skipped, the final restore never
    this.muffleK = k;
    const { freq, gain } = muffleCurve(k), now = this.ctx.currentTime;
    this.muffle.frequency.setTargetAtTime(freq, now, 0.04);
    this.muffleGain.gain.setTargetAtTime(gain, now, 0.04);
  }
  blast(dist, heavy = false) {
    const range = heavy ? 28 : 10;
    if (dist >= range) return;
    const strength = (heavy ? 0.75 : 0.55) * (1 - dist / range);
    if (strength < this.blastMuffle) return;
    this.blastMuffle = strength;
    this.blastDecay = heavy ? 3.4 : 1.6;
  }
  setVolume(v) { this.master.gain.value = v; }
  setListener(pos, fwd) {
    const L = this.ctx.listener, t = this.ctx.currentTime;
    this.listenerPos = [pos.x, pos.y, pos.z];
    if (L.positionX) {
      L.positionX.setValueAtTime(pos.x, t); L.positionY.setValueAtTime(pos.y, t); L.positionZ.setValueAtTime(pos.z, t);
      L.forwardX.setValueAtTime(fwd.x, t); L.forwardY.setValueAtTime(fwd.y, t); L.forwardZ.setValueAtTime(fwd.z, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else { L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
  }
  // reverb send from node, wet 0..1 (skipped when negligible)
  send(node, wet) {
    if (!(wet > 0.02)) return;
    const s = this.ctx.createGain(); s.gain.value = Math.min(1, wet);
    node.connect(s).connect(this.reverb);
  }
  // output node for a sound at pos (null = 2D / local). room: the local sound (pos null) also rings in the
  // listener's surroundings (own shots in a tunnel); positional sounds always get their room's reverb.
  out(pos, vol = 1, far = false, room = false) {
    const g = this.ctx.createGain(); g.gain.value = vol;
    if (!pos) {
      g.connect(this.master);
      if (room && this.roomAt) this.send(g, this.roomAt(this.listenerPos) * 0.7);
      return g;
    }
    const dist = Math.hypot(pos[0] - this.listenerPos[0], pos[1] - this.listenerPos[1], pos[2] - this.listenerPos[2]);
    const p = this.ctx.createPanner();
    // HRTF: front / back and above / below are audible (Catwalk vs Lower, Short vs Ramp), not only left / right
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = far ? 8 : 2.5; p.rolloffFactor = far ? 0.7 : 1.1; p.maxDistance = 400;
    if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(...pos);
    // air absorption past 25 m, plus occlusion: behind walls a sound loses its highs and some level
    const occ = this.occluder && dist > 1.5 ? this.occluder(pos) : 0;
    const { freq, gain } = occlusionCurve(occ, far);
    const cutoff = Math.min(dist > 25 ? Math.max(500, 6000 - dist * 50) : 22000, freq);
    let head = g;
    if (cutoff < 18000) { const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.5; head = head.connect(lp); }
    if (gain < 1) { const og = this.ctx.createGain(); og.gain.value = gain; head = head.connect(og); }
    head.connect(p);
    p.connect(this.master);
    // the room it is made in; a hidden source is heard partly through its reflections
    if (this.roomAt) this.send(p, this.roomAt(pos) + occ * 0.12);
    return g;
  }
  noiseBurst(dest, { t = 0, dur = 0.1, f = 1000, q = 1, type = 'bandpass', vol = 1, attack = 0.002, f2 = null, linger = 0 }) {
    const c = this.ctx, now = c.currentTime + t;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, now); flt.Q.value = q;
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, now + dur);
    const g = c.createGain();
    soundEnvelope(g.gain, now, attack, dur, vol, linger);
    src.connect(flt).connect(g).connect(dest);
    src.start(now, Math.random() * 1.5); src.stop(now + dur + 0.05);
  }
  tone(dest, { t = 0, dur = 0.1, f = 440, f2 = null, type = 'sine', vol = 0.5, attack = 0.003, linger = 0 }) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    const g = c.createGain();
    soundEnvelope(g.gain, now, attack, dur, vol, linger);
    o.connect(g).connect(dest); o.start(now); o.stop(now + dur + 0.05);
  }

  gun(w, pos) {
    const P = GUN[w] || CLASS_SOUND[WEAPONS[w]?.type]; if (!P) return;
    const crack = P.f * 0.76;
    const thump = P.thump;
    if (P.k === 'sil') {
      // Suppressed shots have a low puff, a short "thwip" and a close mechanical click.
      const o = this.out(pos, P.vol * (pos ? 1.3 : 1), false, true);
      this.noiseBurst(o, { dur: P.dec * 2.5, f: crack, f2: crack * 0.45, q: P.q, vol: 0.9, attack: 0.004, linger: 0.09 });
      this.noiseBurst(o, { dur: 0.055, f: 3900, f2: 1700, q: 2, vol: 0.3 });
      this.noiseBurst(o, { t: 0.023, dur: 0.043, f: 3000, q: 5, vol: 0.36 });
      this.tone(o, { dur: 0.11, f: thump * 1.55, f2: thump * 0.55, vol: 0.4 });
      return;
    }
    const awp = P.k === 'awp';
    const o = this.out(pos, P.vol * (pos ? 1.6 : 1), true, true);
    this.noiseBurst(o, { dur: P.dec * 1.35, f: crack, f2: crack * 0.65, q: P.q, vol: 1 });
    this.noiseBurst(o, { dur: P.dec * 2.9, f: crack * 0.56, f2: crack * 0.17, q: 0.5, type: 'lowpass', vol: 0.5, linger: awp ? 0.16 : 0.075 });
    this.tone(o, { dur: 0.15 + P.dec * 0.25, f: thump * 1.65, f2: thump * (awp ? 0.78 : 0.5), vol: awp ? 0.85 : 0.65 });
    if (P.k === 'boom') {
      // shotgun: wide low blast with a rolling tail
      this.noiseBurst(o, { dur: 0.68, f: 430, f2: 85, type: 'lowpass', vol: 0.78, attack: 0.003, linger: 0.12 });
      this.tone(o, { dur: 0.37, f: 82, f2: 38, vol: 0.72 });
    } else if (P.k === 'mg') {
      // machine gun: heavy chest thump and a bit of belt rattle
      this.tone(o, { dur: 0.22, f: 77, f2: 40, vol: 0.68 });
      this.noiseBurst(o, { t: 0.03, dur: 0.04, f: 3400, q: 6, vol: 0.18 });
    } else if (P.k === 'heavy') {
      // magnum pistol: long low tail
      this.noiseBurst(o, { dur: 0.6, f: 540, f2: 105, type: 'lowpass', vol: 0.58, linger: 0.11 });
      this.tone(o, { dur: 0.28, f: 96, f2: 44, vol: 0.56 });
    } else if (awp) {
      // Two filtered reflections give the AWP a longer report.
      this.noiseBurst(o, { t: 0.12, dur: 1.42, f: 480, f2: 155, q: 0.65, vol: 0.55, attack: 0.022, linger: 0.23 });
      this.noiseBurst(o, { t: 0.33, dur: 1.65, f: 320, f2: 90, q: 0.6, vol: 0.29, attack: 0.045, linger: 0.2 });
    }
    if (awp || P.k === 'snipe') this.noiseBurst(o, { t: 0.5, dur: 0.12, f: 3000, q: 3, vol: 0.15 });
  }
  // fire-mode switch click (two clicks for burst)
  fireMode(burst) {
    const o = this.out(null, 0.4);
    this.noiseBurst(o, { dur: 0.025, f: 3800, q: 6, vol: 0.7 });
    if (burst) this.noiseBurst(o, { t: 0.07, dur: 0.025, f: 4300, q: 6, vol: 0.7 });
  }
  // R8 hammer being pulled back before the shot
  hammer(pos) {
    const o = this.out(pos, pos ? 0.35 : 0.45);
    this.noiseBurst(o, { dur: 0.04, f: 2600, q: 4, vol: 0.6 });
    this.noiseBurst(o, { t: 0.13, dur: 0.03, f: 4200, q: 7, vol: 0.7 });
  }
  knife(pos, heavy = false) {
    const o = this.out(pos, 0.5);
    if (heavy) this.noiseBurst(o, { t: 0.18, dur: 0.22, f: 1800, f2: 5000, q: 1.5, vol: 0.7, attack: 0.04 });   // thrust after the wind-up
    else this.noiseBurst(o, { dur: 0.16, f: 4200 + Math.random() * 800, f2: 900, q: 2, vol: 0.6 });
  }
  knifeFlesh(pos, heavy) {
    const o = this.out(pos, 0.7);
    this.noiseBurst(o, { dur: heavy ? 0.14 : 0.09, f: 650, q: 1.2, vol: 1 });
    this.tone(o, { dur: 0.08, f: 220, f2: 90, vol: 0.5 });
  }
  knifeWall(pos) {
    const o = this.out(pos, 0.6);
    this.tone(o, { dur: 0.12, f: 2900 + Math.random() * 500, vol: 0.25, type: 'triangle' });
    this.noiseBurst(o, { dur: 0.06, f: 3500, q: 5, vol: 0.6 });
  }
  empty(pos) { this.noiseBurst(this.out(pos, 0.4), { dur: 0.03, f: 3500, q: 5, vol: 0.6 }); }
  // another player's reload (positional): the stages at the times the third-person animation reaches them
  // (catch, mag out, mag seated, action closed)
  reload(pos, dur, empty = true) {
    const o = this.out(pos, pos ? 0.6 : 0.45);
    this.reloadPart('magrelease', o, dur * 0.1); this.reloadPart('magout', o, dur * 0.13);
    this.reloadPart('magin', o, dur * 0.55); if (empty) this.reloadPart('boltfwd', o, dur * 0.78);
  }
  // individual reload stages, triggered by the first-person animation (dest / t: optional output node and delay)
  reloadPart(name, dest = null, t = 0) {
    const o = dest || this.out(null, 0.5);
    switch (name) {
      case 'magrelease': this.noiseBurst(o, { t, dur: 0.025, f: 3200, q: 6, vol: 0.45 }); break;                                                   // mag catch click
      case 'magout': this.noiseBurst(o, { t, dur: 0.05, f: 1500, q: 3, vol: 0.8 }); this.noiseBurst(o, { t: t + 0.03, dur: 0.08, f: 700, q: 1.5, vol: 0.5 }); break;
      case 'magin': this.noiseBurst(o, { t, dur: 0.04, f: 2200, q: 4, vol: 0.9 }); this.noiseBurst(o, { t: t + 0.02, dur: 0.06, f: 900, q: 2, vol: 0.7 }); break;
      case 'magtap': this.noiseBurst(o, { t, dur: 0.05, f: 500, q: 1.2, type: 'lowpass', vol: 0.5 }); break;                                      // pat on the base plate
      case 'boltback': this.noiseBurst(o, { t, dur: 0.05, f: 2800, q: 5, vol: 0.7 }); this.noiseBurst(o, { t: t + 0.03, dur: 0.07, f: 1300, q: 2, vol: 0.5 }); break;
      case 'boltfwd': this.noiseBurst(o, { t, dur: 0.04, f: 3300, q: 6, vol: 0.9 }); this.tone(o, { t, dur: 0.05, f: 900, f2: 400, vol: 0.25 }); break;
      case 'sliderelease': this.noiseBurst(o, { t, dur: 0.02, f: 4200, q: 6, vol: 0.5 }); this.noiseBurst(o, { t: t + 0.015, dur: 0.045, f: 2600, q: 3, vol: 0.9 }); this.tone(o, { t: t + 0.015, dur: 0.04, f: 1100, f2: 500, vol: 0.2 }); break;   // slide stop, slide slams home
      case 'boltrelease': this.noiseBurst(o, { t, dur: 0.03, f: 2400, q: 4, vol: 0.5 }); this.noiseBurst(o, { t: t + 0.02, dur: 0.07, f: 1500, q: 2, vol: 0.9 }); this.tone(o, { t: t + 0.02, dur: 0.07, f: 600, f2: 250, vol: 0.3 }); break;      // paddle, bolt carrier slams forward
      case 'shell': this.noiseBurst(o, { t, dur: 0.05, f: 1900, q: 3, vol: 0.6 }); break;
      case 'pump': this.noiseBurst(o, { t, dur: 0.06, f: 1200, q: 2, vol: 0.8 }); this.noiseBurst(o, { t: t + 0.12, dur: 0.06, f: 1600, q: 3, vol: 0.8 }); break;
      // --- draw (deploy) cues, timed by the first-person draw animation (viewmodel.js drawPose)
      case 'grab': this.noiseBurst(o, { t, dur: 0.035, f: 700, q: 1, type: 'lowpass', vol: 0.35 }); this.noiseBurst(o, { t: t + 0.01, dur: 0.015, f: 3000, q: 5, vol: 0.15 }); break;   // glove on metal
      case 'chback': this.noiseBurst(o, { t, dur: 0.07, f: 2300, f2: 1400, q: 3, vol: 0.65 }); this.noiseBurst(o, { t: t + 0.055, dur: 0.02, f: 3600, q: 6, vol: 0.55 }); break;   // handle scrapes back, stops
      case 'chfwd': this.noiseBurst(o, { t, dur: 0.04, f: 3000, q: 5, vol: 0.95 }); this.noiseBurst(o, { t, dur: 0.06, f: 450, type: 'lowpass', vol: 0.5 }); this.tone(o, { t, dur: 0.06, f: 700, f2: 300, vol: 0.3 }); break;   // carrier slams home
      case 'hkslap': this.noiseBurst(o, { t, dur: 0.035, f: 650, q: 1, type: 'lowpass', vol: 0.7 }); this.noiseBurst(o, { t: t + 0.012, dur: 0.045, f: 2800, q: 5, vol: 0.95 }); this.tone(o, { t: t + 0.012, dur: 0.06, f: 650, f2: 280, vol: 0.3 }); break;   // palm slap, bolt flies home
      case 'slideback': this.noiseBurst(o, { t, dur: 0.05, f: 3300, f2: 2200, q: 4, vol: 0.6 }); break;
      case 'slidefwd': this.noiseBurst(o, { t, dur: 0.03, f: 4200, q: 6, vol: 0.8 }); this.tone(o, { t, dur: 0.04, f: 1300, f2: 600, vol: 0.2 }); break;
      case 'boltlift': this.noiseBurst(o, { t, dur: 0.025, f: 2600, q: 5, vol: 0.5 }); break;
      case 'boltpull': this.noiseBurst(o, { t, dur: 0.08, f: 1800, f2: 1200, q: 2, vol: 0.6 }); this.noiseBurst(o, { t: t + 0.07, dur: 0.02, f: 3200, q: 6, vol: 0.4 }); break;
      case 'boltpush': this.noiseBurst(o, { t, dur: 0.07, f: 1300, f2: 2000, q: 2, vol: 0.6 }); break;
      case 'boltlock': this.noiseBurst(o, { t, dur: 0.03, f: 2400, q: 4, vol: 0.8 }); this.tone(o, { t, dur: 0.05, f: 500, f2: 250, vol: 0.25 }); break;
      case 'pumpback': this.noiseBurst(o, { t, dur: 0.07, f: 1100, f2: 800, q: 2, vol: 0.8 }); this.noiseBurst(o, { t: t + 0.06, dur: 0.02, f: 2500, q: 5, vol: 0.6 }); break;
      case 'pumpfwd': this.noiseBurst(o, { t, dur: 0.06, f: 1300, f2: 1700, q: 2.5, vol: 0.85 }); this.noiseBurst(o, { t: t + 0.05, dur: 0.025, f: 2800, q: 5, vol: 0.8 }); break;
      case 'cylclick': this.noiseBurst(o, { t, dur: 0.015, f: 4500, q: 8, vol: 0.4 }); break;   // R8 cylinder ratchet
      case 'hammertouch': this.noiseBurst(o, { t, dur: 0.02, f: 3800, q: 7, vol: 0.35 }); break;
      case 'nadetoss': this.noiseBurst(o, { t, dur: 0.1, f: 900, f2: 1600, q: 0.8, vol: 0.25, attack: 0.03 }); break;
      case 'nadecatch': this.noiseBurst(o, { t, dur: 0.04, f: 500, q: 1, type: 'lowpass', vol: 0.6 }); this.noiseBurst(o, { t: t + 0.015, dur: 0.015, f: 5200, q: 9, vol: 0.35 }); break;   // palm, spoon tick
      case 'nadecatchglass': this.noiseBurst(o, { t, dur: 0.04, f: 500, q: 1, type: 'lowpass', vol: 0.6 }); this.tone(o, { t: t + 0.01, dur: 0.07, f: 2400, vol: 0.12, type: 'triangle' }); break;
      case 'knifedraw': this.noiseBurst(o, { t, dur: 0.16, f: 3000, f2: 6500, q: 2, vol: 0.45, attack: 0.02 }); this.tone(o, { t: t + 0.1, dur: 0.15, f: 5200, vol: 0.06 }); break;   // out of the sheath
      case 'knifeflip': this.noiseBurst(o, { t, dur: 0.14, f: 1500, f2: 3500, q: 1.2, vol: 0.3, attack: 0.03 }); break;
      case 'knifecatch': this.noiseBurst(o, { t, dur: 0.04, f: 450, q: 1, type: 'lowpass', vol: 0.5 }); this.noiseBurst(o, { t: t + 0.01, dur: 0.02, f: 5000, q: 8, vol: 0.15 }); break;
    }
  }
  pin(pos) { const o = this.out(pos, 0.45); this.tone(o, { dur: 0.05, f: 3200, vol: 0.3, type: 'triangle' }); this.noiseBurst(o, { t: 0.04, dur: 0.05, f: 4500, q: 6, vol: 0.4 }); }
  throwNade(pos) { this.noiseBurst(this.out(pos, 0.5), { dur: 0.22, f: 700, f2: 2500, q: 0.8, vol: 0.5, attack: 0.05 }); }
  bounce(pos, w) {
    const o = this.out(pos, 0.5);
    if (w === 'molotov') this.noiseBurst(o, { dur: 0.04, f: 3800, q: 8, vol: 0.5 });
    else { this.tone(o, { dur: 0.08, f: 1100 + Math.random() * 600, vol: 0.25, type: 'triangle' }); this.noiseBurst(o, { dur: 0.03, f: 2600, q: 4, vol: 0.4 }); }
  }
  heBlast(pos) {
    const o = this.out(pos, 1.55, true);
    this.noiseBurst(o, { dur: 0.2, f: 1350, f2: 480, q: 0.55, vol: 0.95 });
    this.noiseBurst(o, { dur: 2.25, f: 360, f2: 95, type: 'lowpass', vol: 1.25, attack: 0.025, linger: 0.27 });
    this.tone(o, { dur: 1.8, f: 85, f2: 39, vol: 0.78, linger: 0.23 });
    this.noiseBurst(o, { t: 0.22, dur: 1.85, f: 530, f2: 160, q: 0.6, vol: 0.32, attack: 0.075, linger: 0.2 });
  }
  flashBang(pos) {
    const o = this.out(pos, 1.4, true);
    this.noiseBurst(o, { dur: 0.63, f: 3000, f2: 850, q: 0.6, vol: 1, attack: 0.002 });
    this.tone(o, { dur: 0.54, f: 168, f2: 72, vol: 0.57, linger: 0.16 });
    this.noiseBurst(o, { t: 0.095, dur: 1.35, f: 980, f2: 320, q: 0.55, vol: 0.35, attack: 0.03, linger: 0.19 });
  }
  // ear ringing while blinded
  tinnitus(dur) {
    const c = this.ctx, now = c.currentTime;
    const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = 3600;
    const g = c.createGain();
    // joins past the muffle low-pass (the ring must stay), so the volume setting is applied here
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.18 * this.master.gain.value), now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.comp); osc.start(now); osc.stop(now + dur + 0.05);
  }
  // hurt grunt (fall damage): a short, low voiced "ugh", harder when the landing took a lot
  grunt(hard = false) {
    const o = this.out(null, hard ? 0.7 : 0.5);
    this.tone(o, { dur: hard ? 0.24 : 0.18, f: 180, f2: 100, vol: 0.45, type: 'sawtooth', attack: 0.02 });
    this.noiseBurst(o, { dur: 0.16, f: 650, f2: 240, q: 1.2, vol: 0.5, attack: 0.03 });
  }
  smokeHiss(pos) {
    const o = this.out(pos, 0.74, true);
    this.noiseBurst(o, { dur: 0.26, f: 780, f2: 290, q: 0.8, vol: 0.6 });
    this.noiseBurst(o, { t: 0.03, dur: 3.05, f: 2800, f2: 1150, q: 0.5, vol: 0.64, attack: 0.13, linger: 0.3 });
  }
  fireIgnition(pos, glass) {
    const o = this.out(pos, 1, true);
    if (glass) {
      for (let i = 0; i < 7; i++) this.noiseBurst(o, { t: i * 0.032, dur: 0.09, f: 3300 + Math.random() * 2800, q: 5, vol: 0.54 });
    } else {
      this.noiseBurst(o, { dur: 0.27, f: 1050, f2: 370, q: 0.65, vol: 0.8 });
      this.tone(o, { dur: 0.37, f: 120, f2: 65, vol: 0.42, linger: 0.2 });
    }
    this.noiseBurst(o, { t: 0.03, dur: 1.85, f: 620, f2: 170, type: 'lowpass', vol: 0.95, attack: 0.09, linger: 0.35 });
    this.noiseBurst(o, { t: 0.11, dur: 1.7, f: 1400, f2: 390, q: 0.6, vol: 0.46, attack: 0.17, linger: 0.28 });
  }
  fireFizzle(pos) {
    const o = this.out(pos, 0.6);
    this.noiseBurst(o, { dur: 0.95, f: 2400, f2: 1000, q: 0.75, vol: 0.75, attack: 0.035, linger: 0.25 });
  }
  fireCrackle(pos) {
    const o = this.out(pos, 0.5);
    for (let i = 0; i < 3; i++) this.noiseBurst(o, { t: Math.random() * 0.3, dur: 0.03, f: 1500 + Math.random() * 2500, q: 3, vol: 0.5 });
    this.noiseBurst(o, { dur: 0.7, f: 520, type: 'lowpass', vol: 0.3, attack: 0.09, linger: 0.45 });
  }
  // weapon switch: a gear / cloth rustle as the weapon comes out (the action itself is voiced by the draw cues)
  deploy() { const o = this.out(null, 0.3); this.noiseBurst(o, { dur: 0.09, f: 1200, q: 0.7, vol: 0.5, attack: 0.015 }); this.noiseBurst(o, { t: 0.03, dur: 0.03, f: 2400, q: 3, vol: 0.3 }); }
  // footstep on a surface ('sand' | 'tile' | 'wood', see map.js floorSurfaceAt): a teammate's steps are quieter,
  // like CS, so the loud ones are the enemies
  step(pos, vol = 0.35, surf = 'sand', ally = false) {
    const o = this.out(pos, vol * (ally ? 0.45 : 1), false, true), r = Math.random();
    if (surf === 'tile') {
      // heel click on stone and a short thud
      this.noiseBurst(o, { dur: 0.035, f: 1700 + r * 500, q: 2.2, vol: 0.75 });
      this.noiseBurst(o, { dur: 0.06, f: 380 + r * 80, type: 'lowpass', vol: 0.8 });
    } else if (surf === 'wood') {
      // hollow knock on planks / crates
      this.tone(o, { dur: 0.09, f: 190 + r * 40, f2: 120, vol: 0.45, type: 'triangle' });
      this.noiseBurst(o, { dur: 0.05, f: 850 + r * 200, q: 3, vol: 0.6 });
      this.noiseBurst(o, { dur: 0.07, f: 300, type: 'lowpass', vol: 0.6 });
    } else {
      // soft crunch in the sand
      this.noiseBurst(o, { dur: 0.07, f: 450 + r * 200, q: 0.8, type: 'lowpass', vol: 1 });
      this.noiseBurst(o, { t: 0.01, dur: 0.06, f: 3200 + r * 800, q: 1.2, vol: 0.14 });
    }
  }
  land(pos, surf = 'sand') {
    const o = this.out(pos, 0.5, false, true);
    this.noiseBurst(o, { dur: 0.12, f: 300, type: 'lowpass', vol: 1 });
    if (surf === 'wood') this.tone(o, { dur: 0.12, f: 150, f2: 90, vol: 0.45, type: 'triangle' });
    else if (surf === 'tile') this.noiseBurst(o, { dur: 0.04, f: 1500, q: 2, vol: 0.5 });
    else this.noiseBurst(o, { t: 0.01, dur: 0.1, f: 2800, q: 1, vol: 0.15 });
  }
  hitFlesh(pos) { this.noiseBurst(this.out(pos, 0.6), { dur: 0.08, f: 700, q: 1.5, vol: 1 }); }
  headshot(pos) { const o = this.out(pos, 0.5); this.tone(o, { dur: 0.25, f: 2600, vol: 0.5, type: 'triangle' }); this.tone(o, { dur: 0.18, f: 3900, vol: 0.3 }); }
  killDing() { const o = this.out(null, 0.25); this.tone(o, { dur: 0.15, f: 880, vol: 0.5, type: 'triangle' }); this.tone(o, { t: 0.08, dur: 0.2, f: 1320, vol: 0.5, type: 'triangle' }); }
  buy() { this.noiseBurst(this.out(null, 0.4), { dur: 0.05, f: 1600, q: 2, vol: 0.7 }); this.noiseBurst(this.out(null, 0.3), { t: 0.08, dur: 0.05, f: 2200, q: 2, vol: 0.7 }); }
  pickup(pos) { this.noiseBurst(this.out(pos, 0.4), { dur: 0.08, f: 1800, q: 2, vol: 0.7 }); }
  beep(pos, hi = false) { this.tone(this.out(pos, 0.9, true), { dur: 0.12, f: hi ? 3000 : 2400, vol: 0.4, type: 'square' }); }
  keypad(pos) { const o = this.out(pos, 0.6); for (let i = 0; i < 7; i++) this.tone(o, { t: i * 0.3, dur: 0.08, f: 1200 + Math.random() * 900, vol: 0.3, type: 'square' }); }
  defuse(pos) { const o = this.out(pos, 0.6); for (let i = 0; i < 6; i++) this.noiseBurst(o, { t: i * 0.35, dur: 0.04, f: 3000, q: 4, vol: 0.6 }); }
  explosion(pos) {
    const o = this.out(pos, 1.9, true);
    this.noiseBurst(o, { dur: 0.44, f: 760, f2: 200, q: 0.58, vol: 1.15, attack: 0.008, linger: 0.2 });
    this.tone(o, { dur: 3.5, f: 67, f2: 31, vol: 0.94, attack: 0.027, linger: 0.4 });
    this.tone(o, { t: 0.018, dur: 2.5, f: 120, f2: 55, vol: 0.37, attack: 0.055, linger: 0.29 });
    this.noiseBurst(o, { t: 0.025, dur: 5.85, f: 280, f2: 55, type: 'lowpass', vol: 1.45, attack: 0.085, linger: 0.39 });
    this.noiseBurst(o, { t: 0.32, dur: 4.9, f: 410, f2: 95, q: 0.55, vol: 0.64, attack: 0.18, linger: 0.33 });
    this.noiseBurst(o, { t: 0.78, dur: 2.9, f: 1000, f2: 270, q: 0.7, vol: 0.25, attack: 0.19, linger: 0.24 });
  }
  roundSting(win) {
    const o = this.out(null, 0.35);
    const notes = win ? [523, 659, 784, 1046] : [392, 349, 311, 262];
    notes.forEach((f, i) => this.tone(o, { t: i * 0.13, dur: 0.35, f, vol: 0.4, type: 'triangle' }));
  }
}

// Occlusion for k = 0 (clear line) .. 1 (behind solid walls): the low-pass cutoff slides from 20 kHz to ~700 Hz
// (~1.1 kHz for loud far-carrying sounds, which keep more of their crack) and the level drops by up to 45 %. Pure.
export function occlusionCurve(k, far = false) {
  k = Math.max(0, Math.min(1, +k || 0));
  const lo = far ? 1100 : 700;
  return { freq: Math.exp(Math.log(20000) + (Math.log(lo) - Math.log(20000)) * k), gain: 1 - 0.45 * k };
}

// Stereo noise impulse response with an exponential decay: a generic room for the reverb send.
function impulseResponse(ctx, seconds, decay) {
  const rate = ctx.sampleRate, len = Math.floor(rate * seconds), buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < rate * 0.012 ? i / (rate * 0.012) : 1); }
  }
  return buf;
}

// Muffle curve for k = 0 (clear) .. 1 (fully blind): the cutoff slides exponentially from 18 kHz down to 350 Hz and
// the level dips to 55 %. Pure, so it can be tested without an AudioContext.
export function muffleCurve(k) {
  k = Math.max(0, Math.min(1, +k || 0));
  return { freq: Math.exp(Math.log(18000) + (Math.log(350) - Math.log(18000)) * k), gain: 1 - 0.45 * k };
}

export function say(text, enabled = true) {
  if (!enabled || !window.speechSynthesis) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = 0.8; u.volume = 0.8;
    speechSynthesis.speak(u);
  } catch { /* ignore */ }
}
