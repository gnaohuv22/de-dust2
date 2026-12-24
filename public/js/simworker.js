// The offline match on a thread of its own, so that neither the bots' thinking nor a browser that interprets JavaScript
// (jit.js) holds up the frame rate. net.js WorkerConnection is the other end; the page says how many 60 Hz steps to run.
import { Sim } from '../shared/sim.js';

const STEP = 1 / 60;
let sim = null, me = 0, match = 0, errors = 0;
// (one bad tick or message must not end the match)
function guarded(what, f) { try { f(); } catch (e) { if (++errors <= 5) console.error(what + ' threw (#' + errors + '):', e); } }

function step(n) {
  let ev = [];
  for (let i = 0; i < n; i++) { guarded('sim.update', () => sim.update(STEP)); ev = ev.concat(sim.drainEvents()); }
  postMessage({ t: 'ran', match, n, ev, snap: sim.snapshot() });
}

onmessage = ({ data: d }) => {
  if (d.t === 'start') {
    sim = new Sim(d.cfg); match = d.match;
    me = sim.addPlayer(d.player).id;
    sim.fillBots();
    postMessage({ t: 'ready', match, id: me, snap: sim.snapshot() });
    return;
  }
  if (!sim || d.match !== match) return;
  if (d.t === 'stop') { sim = null; return; }
  if (d.t === 'place') { const p = sim.players.get(me); p.pos = { ...d.pos }; p.spawnSeq++; return; }   // (map inspector)
  if (d.m) guarded('handleMessage', () => sim.handleMessage(me, d.m));
  if (d.n) step(d.n);
  else if (d.m && d.m.t !== 'in') postMessage({ t: 'ran', match, n: 0, ev: [], snap: sim.snapshot() });   // a purchase and the like shows at once
};
postMessage({ t: 'up' });
