// Performance / network readout in the bottom-right corner: frame rate, ping and simulation tick rate.
const $ = (id) => document.getElementById(id);

let styled = false;
const col = (v, good, ok) => v <= good ? '#8fe08f' : v <= ok ? '#e8d070' : '#ff7a6a';

// fps: measured frames per second (capped at 60); stats: connection.stats() -> { ping, tick, local, jitter?, late? };
// scale: render resolution scale (shown when below 100 %, e.g. lowered by dynamic resolution)
export function showStats(fps, stats, scale = 1) {
  const el = $('fps');
  if (!el) return;
  if (!styled) {
    styled = true;
    Object.assign(el.style, { fontSize: '12px', fontFamily: 'Consolas, monospace', color: '#ddd', background: 'rgba(0,0,0,0.35)',
      padding: '1px 6px', borderRadius: '3px', textShadow: '0 1px 1px #000', whiteSpace: 'nowrap' });
  }
  // LAN: median ping ± jitter; "late" = snapshots per second that arrived well behind schedule (TCP stalls / server
  // hitches; shown only when it happens) — the remote players' jitter buffer hides small ones
  const jit = stats.jitter != null && stats.jitter >= 1 ? ` <span style="color:${col(stats.jitter, 8, 25)}">±${Math.round(stats.jitter)}</span>` : '';
  const ping = stats.local ? '<span style="color:#9ab">local</span>'
    : stats.ping == null ? '— ms' : `<span style="color:${col(stats.ping, 50, 120)}">${Math.round(stats.ping)} ms</span>${jit}`;
  const late = !stats.local && stats.late >= 0.25 ? ` · <span style="color:${col(stats.late, 1, 4)}">late ${stats.late.toFixed(1)}/s</span>` : '';
  const tick = stats.tick == null ? '—' : `<span style="color:${col(-stats.tick, -55, -40)}">${Math.round(stats.tick)}</span>`;
  const res = scale < 0.995 ? ` · res ${Math.round(scale * 100)}%` : '';
  el.innerHTML = `<span style="color:${col(-fps, -55, -30)}">${fps}</span> fps${res} · ping ${ping}${late} · ${tick} tick`;
}
