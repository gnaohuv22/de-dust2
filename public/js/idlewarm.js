// Idle-time warm-up queue (game.js: the first-person guns not built at load). Pure scheduling, no DOM / three imports.
//  - a slot builds at most one item, and only when the idle deadline has at least MIN_IDLE_MS left and room for an average build so
//    far; otherwise it waits for the next slot
//  - outside live play (loading screen, warm-up, buy time, round end) one item is also forced once the queue has waited FORCE_MS, so
//    it drains before play
//  - in live play no slot is ever forced, at most one item is built per frame, and a build that ran past FRAME_BUDGET_MS skips the
//    following frames until the cost averages out to that budget; what is left waits for the next buy time
export const MIN_IDLE_MS = 8, FORCE_MS = 250, FRAME_BUDGET_MS = 4;

// queue: ids to build; build(id) builds one and returns true, or returns false if there was nothing to do; isLive(): live play now?; frameNo(): a counter the render loop
// bumps once per frame; alive(): false stops the queue. ric(cb, opts) / now() default to requestIdleCallback / performance.now.
export function runIdleWarm({ queue, build, isLive, frameNo, alive, ric, now }) {
  const q = queue.slice();
  now = now || (() => performance.now());
  ric = ric || (typeof requestIdleCallback === 'function'
    ? (cb, opts) => requestIdleCallback(cb, opts)
    : (cb, opts) => setTimeout(() => cb({ timeRemaining: () => 0, didTimeout: true }), opts ? opts.timeout : 50));   // no idle callbacks: forced slots only, never in live play
  let nextFrame = -Infinity;   // live play: first frame number allowed to build again
  let waitSince = -1;          // outside live play: when the queue started waiting (kept across re-queues, which restart the browser's timeout)
  const stats = { built: 0, forced: 0, liveBuilt: 0, waited: 0, maxLiveMs: 0, totalMs: 0 };
  const schedule = () => { if (q.length && alive()) ric(step, isLive() ? undefined : { timeout: FORCE_MS }); };
  const step = (dl) => {
    if (!alive()) return;
    const live = isLive(), f = frameNo(), left = dl.timeRemaining(), t = now();
    // the slot must have >= 8 ms and room for an average build so far, so the build ends inside the idle time
    const roomy = left >= MIN_IDLE_MS && left >= (stats.built ? stats.totalMs / stats.built : 0);
    let ok;
    if (live) { waitSince = -1; ok = roomy && f >= nextFrame; }
    else { if (waitSince < 0) waitSince = t; ok = roomy || dl.didTimeout || t - waitSince >= FORCE_MS; }
    if (!ok) stats.waited++;
    else while (q.length) {
      const t0 = now();
      if (!build(q.shift())) continue;   // already built (bought meanwhile): costs nothing, take the next
      const ms = now() - t0;
      stats.built++; stats.totalMs += ms; waitSince = -1;
      if (!roomy) stats.forced++;
      if (live) { stats.liveBuilt++; stats.maxLiveMs = Math.max(stats.maxLiveMs, ms); nextFrame = f + Math.max(1, Math.ceil(ms / FRAME_BUDGET_MS)); }
      break;
    }
    schedule();
  };
  schedule();
  return stats;
}
