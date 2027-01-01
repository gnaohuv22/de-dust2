// Sound effects (WebAudio) with 3D positioning. The sounds are synthesised (synth/): each is rendered once, at page load, into a few
// variants; drawing a knife and a blade on stone are two short recordings.
import { WEAPONS } from '../shared/weapons.js';
import { RECIPES, bake } from './synth/bank.js';
import { TUNE } from './synth/tune.js';

const RECORDED = { file: 'knife.ogg', sounds: {   // name -> variants [start s, length s, level]
  knifedraw: [[0.05, 0.49373, 0.32], [0.59373, 0.64317, 0.41]],
  'knife.wall': [[1.2869, 0.47456, 0.42], [1.81146, 0.43579, 0.71], [2.29725, 0.47846, 0.31]],
} };
const clips = {};   // name -> [{ buf, vol }], shared by every match of this page
let loading = null;
export function loadSounds() {
  return loading ||= (async () => {
    const recorded = (async () => {
      const res = await fetch(new URL('../assets/audio/' + RECORDED.file, import.meta.url)); if (!res.ok) throw new Error('status ' + res.status);
      const all = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await res.arrayBuffer()), data = all.getChannelData(0);
      for (const name in RECORDED.sounds) clips[name] = RECORDED.sounds[name].map(([start, len, vol]) => {
        const a = Math.round(start * 48000), buf = new AudioBuffer({ length: Math.round(len * 48000), sampleRate: 48000, numberOfChannels: 1 });
        buf.copyToChannel(data.subarray(a, a + buf.length), 0); return { buf, vol };
      });
    })().catch(e => console.warn('knife sounds:', e.message));
    // the first variant of everything, then the second ones ...: after a moment no sound is missing
    const jobs = []; for (let v = 0; v < 8; v++) for (const name in RECIPES) if (v < (RECIPES[name].n || 1)) jobs.push([name, v]);
    const work = async () => { for (let j; (j = jobs.shift());) { try { const c = await bake(...j); (clips[j[0]] ||= []).push(c); } catch (e) { console.warn('sound', j[0], e.message); } } };
    await Promise.all([recorded, work(), work()]);
  })();
}

// the open-air tail and the distant report of a gun, by its class
const TAIL = { deagle: 'heavy', revolver: 'heavy', usp: 'sil', m4a1s: 'sil', mp5sd: 'sil', awp: 'awp' }, FAR = { mg: 'rifle' };

export class Sfx {
  constructor(ctx = null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = ctx || new AC();
    loadSounds();
    this.last = {};           // last variant played of each sound (never the same twice in a row)
    this.tails = new Map();   // shooter id -> the gain of the last shot's tail: the next shot turns it down
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    // a safety limiter for loud moments only (its built-in make-up gain is taken back): levels and attacks stay as they were made
    this.comp = this.ctx.createDynamicsCompressor(); this.comp.threshold.value = -3; this.comp.knee.value = 0; this.comp.ratio.value = 20; this.comp.attack.value = 0.001; this.comp.release.value = 0.12;
    this.post = this.ctx.createGain(); this.post.gain.value = 0.82;
    // master -> muffle low-pass + dip (flashbangs / close blasts, see setMuffle) -> compressor -> out
    this.muffle = this.ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.4;
    this.muffleGain = this.ctx.createGain();
    this.master.connect(this.muffle).connect(this.muffleGain).connect(this.comp).connect(this.post).connect(this.ctx.destination);
    this.muffleK = -1; this.blastMuffle = 0; this.blastDecay = 1.6;
    this.listenerPos = [0, 0, 0];
    // reverb of a room (generated impulse response), fed by a per-sound send (see out()); low notes ringing on would only blur the next shot
    this.reverb = this.ctx.createConvolver(); this.reverb.buffer = roomImpulse(this.ctx);
    { const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; hp.Q.value = 0.5; this.reverb.connect(hp).connect(this.master); }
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
  // starts one variant of a sound (never the same twice in a row): { src, gain }, null while it is not rendered yet. pos: null = local, else
  // where it is made; or dest = an output node made by the caller
  play(name, pos, vol = 1, { far = false, room = false, rate = 1, vary = 0.03, t = 0, dest = null } = {}) {
    const set = clips[name]; if (!set) return null;
    let i = Math.floor(Math.random() * set.length); if (set.length > 1 && i === this.last[name]) i = (i + 1) % set.length;
    this.last[name] = i;
    const c = this.ctx, src = c.createBufferSource(), gain = c.createGain(), at = c.currentTime + t;
    src.buffer = set[i].buf; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); gain.gain.value = vol * set[i].vol;
    src.connect(gain).connect(dest || this.out(pos, 1, far, room)); src.start(at);
    return { src, gain };
  }
  // reverb send from node, wet 0..1 (skipped when negligible)
  send(node, wet) { if (wet > 0.02) { const s = this.ctx.createGain(); s.gain.value = Math.min(1, wet); node.connect(s).connect(this.reverb); } }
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
    // air takes the highest notes of far sounds, walls in between take much more (occlusion)
    const occ = this.occluder && dist > 1.5 ? this.occluder(pos) : 0;
    const { freq, gain } = occlusionCurve(occ, far);
    const cutoff = Math.min(dist > 12 ? Math.max(2500, 16000 * Math.exp(-dist / 60)) : 22000, freq);
    let head = g;
    if (cutoff < 18000) { const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.5; head = head.connect(lp); }
    if (gain < 1) { const og = this.ctx.createGain(); og.gain.value = gain; head = head.connect(og); }
    head.connect(p);
    p.connect(this.master);
    // the room it is made in; a hidden source is heard partly through its reflections
    if (this.roomAt) this.send(p, (far ? 1.4 : 1) * this.roomAt(pos) + occ * 0.12);
    return g;
  }
  // a shot of weapon w; pos null = my own (or the spectated) gun; id: the shooter. The report is dry; the echo of the streets follows as a
  // sound of its own, turned down by the shooter's next shot: automatic fire stays a row of clear reports with one long tail at its end
  gun(w, pos, id = 0) {
    const type = WEAPONS[w]?.type; if (!type) return;
    const now = this.ctx.currentTime, L = this.listenerPos, at = pos || L, tail = TAIL[w] || FAR[type] || type, roll = tail === 'awp' ? 0.25 : 0, quiet = tail === 'sil', o = this.out(pos, 1, !quiet, true);
    this.tails.get(id)?.setTargetAtTime(0.28, now, 0.02);
    const wet = 10 ** ((TUNE['gun.' + w]?.tail || 0) / 20) * (1 - 0.3 * (this.roomAt ? Math.min(1, Math.max(0, (this.roomAt(at) - 0.07) / 0.35)) : 0)), g = this.ctx.createGain(); g.connect(o); this.tails.set(id, g.gain);   // under a roof the reverb takes over a part
    // with distance the crack gives way to the rolling report
    const d = pos ? Math.hypot(pos[0] - L[0], pos[1] - L[1], pos[2] - L[2]) : 0, k = quiet ? 0 : Math.min(1, Math.max(0, (d - 12) / 50)) * Math.PI / 2;
    if (k < 1.55) this.play('gun.' + w, null, Math.cos(k), { dest: o, vary: 0.015 });
    if (k < 1.55 || roll) this.play('tail.' + tail, null, (Math.cos(k) + roll * Math.sin(k)) * wet, { dest: g, t: 0.035, vary: 0.04 });   // (roll: how much of the AWP's long echo still follows its distant report)
    if (k > 0.03) this.play('far.' + (FAR[type] || type), null, Math.sin(k), { dest: g, vary: 0.04 });
  }
  // the last quarter of a magazine (10 rounds at most) warns on my own (or the spectated) shots: a thin tick, firmer and a little higher as
  // it empties; the last round rings differently. left: rounds in the gun after this shot
  lowAmmo(w, left) {
    const n = Math.min(10, Math.floor(WEAPONS[w]?.mag / 4));
    if (!(left <= n)) return;   // (also: no magazine, or a server that does not say)
    if (left <= 0) { this.play('lowammo.last', null, 1, { t: 0.06, vary: 0.01 }); return; }
    const k = 1 - left / n;
    this.play('lowammo', null, 0.6 + 0.4 * k, { t: 0.045, rate: 1 + 0.08 * k, vary: 0.01 });
  }
  // fire-mode switch click (two clicks for burst)
  fireMode(burst) { this.play('switch', null); if (burst) this.play('switch', null, 0.8, { t: 0.07 }); }
  hammer(pos) { this.play('hammer', pos); }   // R8 hammer being pulled back before the shot
  knife(pos, heavy = false) { this.play(heavy ? 'knife.stab' : 'knife.swing', pos, 1, { t: heavy ? 0.16 : 0, vary: 0.06 }); }   // the thrust follows the wind-up
  knifeFlesh(pos, heavy) { this.play('knife.flesh', pos, heavy ? 1.25 : 1, { rate: heavy ? 0.9 : 1, vary: 0.05 }); }
  knifeWall(pos) { this.play('knife.wall', pos, 1, { vary: 0.05 }); }
  zoom() { this.play('zoom'); }
  // a stage of another player's reload, where they stand (models.js PlayerModel.cues)
  reloadAt(name, pos, w) { this.reloadPart(name, this.out(pos, 1.2), 0, w); }
  // one handling cue of the first-person animations (dest / t: optional output node and delay; w: the weapon in hand)
  reloadPart(name, dest = null, t = 0, w = null) {
    const own = name + '.' + WEAPONS[w]?.type; this.play(clips[own] ? own : name, null, 1, { dest, t, vary: 0.025 });
  }
  pin(pos) { this.play('pin', pos); }
  throwNade(pos) { this.play('throw', pos); }
  bounce(pos, w) { this.play(w === 'molotov' ? 'bounce.glass' : 'bounce', pos, 1, { vary: 0.06 }); }
  heBlast(pos) { this.play('he', pos, 1, { far: true }); }
  flashBang(pos) { this.play('flash', pos, 1, { far: true }); }
  // ear ringing while blinded
  tinnitus(dur) {
    const c = this.ctx, now = c.currentTime;
    const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = 3600;
    const g = c.createGain();
    // joins past the muffle low-pass (the ring must stay), so the volume setting is applied here
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.18 * this.master.gain.value), now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.comp); osc.start(now); osc.stop(now + dur + 0.05);
  }
  smokeHiss(pos) { this.play('smoke', pos, 1, { far: true }); }
  fireIgnition(pos, glass) { if (glass) this.play('glass', pos, 1, { far: true }); this.play('ignite', pos, 1, { far: true }); }
  fireFizzle(pos) { this.play('fizzle', pos); }
  burning(pos) { this.play('burn', pos, pos ? 1.5 : 1, { vary: 0.08 }); }   // fire on a body (mine: pos null)
  fireCrackle(pos) { this.play('fire', pos, 1, { vary: 0.08 }); }
  // footstep on a surface ('sand' | 'tile' | 'wood' | 'metal', see map.js floorSurfaceAt): a teammate's steps are quieter,
  // like CS, so the loud ones are the enemies
  step(pos, vol = 0.35, surf = 'sand', ally = false) { const k = this.carry(pos); if (k > 0) this.play('step.' + surf, pos, k * vol * (!pos ? 1.07 : ally ? 0.9 : 2), { room: true, vary: 0.05 }); }
  land(pos, surf = 'sand') { const k = this.carry(pos); if (k > 0) this.play('land.' + surf, pos, k, { room: true, vary: 0.05 }); }
  // how much of a footstep at pos arrives (the panner alone never lets a sound end)
  carry(pos) {
    if (!pos) return 1;
    const d = Math.hypot(pos[0] - this.listenerPos[0], pos[1] - this.listenerPos[1], pos[2] - this.listenerPos[2]);
    return d < STEP_FULL ? 1 : d >= STEP_REACH ? 0 : stepCarry(d, this.occluder ? this.occluder(pos) : 0);
  }
  hitFlesh(pos) { this.play('flesh', pos, 1, { vary: 0.06 }); }
  headshot(pos) { this.play('dink', pos, 0.5, { far: true }); }
  // my own bullet into somebody's head: at any distance, right at the ear and just after the report, which would cover it
  myHeadshot() { const now = this.ctx.currentTime; if (now - (this.headAt ?? -1) < 0.05) return; this.headAt = now; this.play('dink', null, 1, { t: 0.04, vary: 0.02 }); }   // (once for all the pellets of a shot)
  killDing() { this.play('killding', null, 1, { vary: 0 }); }
  pickup(pos) { this.play('pickup', pos); }
  beep(pos, hi = false) { this.play(hi ? 'beephi' : 'beep', pos, 1, { far: true, vary: 0 }); }
  keypad(pos) { const o = this.out(pos); for (let i = 0; i < 7; i++) this.play('key', null, 1, { dest: o, t: i * 0.3 + Math.random() * 0.06, vary: 0 }); }
  defuse(pos) { this.play('defuse', pos, 1, { far: true }); }   // (loud: the one sign that the defuse has begun)
  explosion(pos) { this.play('c4', pos, 1, { far: true, vary: 0 }); }
  roundSting(win) { this.play(win ? 'stingwin' : 'stinglose', null, 1, { vary: 0 }); }
  // a bullet into a wall / the floor near the listener ('stone' | 'sand' | 'wood' | 'metal'); at most one in 45 ms (shotguns)
  impact(pos, surf = 'stone') { const now = this.ctx.currentTime; if (now - (this.impactAt ?? -1) < 0.045) return; if (this.play('impact.' + surf, pos, 1, { vary: 0.08 })) this.impactAt = now; }
  whiz(pos) { this.play('whiz', pos, 1, { vary: 0.08 }); }   // a bullet passing close by
  // the empty case of my own sniper rifle on the floor
  casing(surf, t) { if (surf !== 'sand') this.play('case', null, 1, { t, vary: 0.08, room: true }); }
}

// Footsteps keep their level up to STEP_FULL metres, then fade out: silent from STEP_REACH on (about CS2's 1100 units), behind solid walls
// from STEP_WALLED on. occ: 0 (clear line) .. 1 (behind walls). Pure.
const STEP_FULL = 8, STEP_REACH = 28, STEP_WALLED = 20;
export function stepCarry(d, occ = 0) {
  const k = Math.max(0, Math.min(1, (d - STEP_FULL) / (STEP_REACH + (STEP_WALLED - STEP_REACH) * occ - STEP_FULL)));
  return 1 - k * k * (3 - 2 * k);
}

// Occlusion for k = 0 (clear line) .. 1 (behind solid walls): the low-pass cutoff slides from 20 kHz to ~700 Hz
// (~1.1 kHz for loud far-carrying sounds, which keep more of their crack) and the level drops by up to 45 %. Pure.
export function occlusionCurve(k, far = false) {
  k = Math.max(0, Math.min(1, +k || 0));
  const lo = far ? 1100 : 700;
  return { freq: Math.exp(Math.log(20000) + (Math.log(lo) - Math.log(20000)) * k), gain: 1 - 0.45 * k };
}

// Stereo impulse response of a stone room / tunnel: some early reflections off the walls, then noise that fades and gets duller as it does
function roomImpulse(ctx, seconds = 1.3, tau = 0.24) {
  const rate = ctx.sampleRate, len = Math.floor(rate * seconds), buf = ctx.createBuffer(2, len, rate), g0 = Math.floor(0.012 * rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let a = 0, b = 0, k = 0;
    for (let i = g0; i < len; i++) {
      const t = (i - g0) / rate, e = Math.exp(-t / tau); if (!(i & 31)) k = 1 - Math.exp(-6.2832 * 4200 * (0.25 + 0.75 * e) / rate);
      a += k * (Math.random() * 2 - 1 - a); b += k * (a - b); d[i] = b * e * Math.min(1, t / 0.03) * Math.min(1, (len - i) / (rate * 0.05));
    }
    for (const [t, v] of [[0.006, 0.7], [0.0115, 0.6], [0.0174, 0.5], [0.0262, 0.4], [0.0381, 0.3]]) d[Math.floor(t * (c ? 1.13 : 1) * rate)] += v;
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
