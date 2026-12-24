// Does this browser compile JavaScript, or only interpret it? Edge's "Enhance your security on the web" and Chrome's V8 optimizer
// setting switch the compiler (JIT) off per site; the game then runs 5 to 20 times slower, and only the player can change that.
let known;
export function interpreted() {
  if (known !== undefined) return known;
  // a plain loop against a sort done by the browser itself (native code either way), so that a slow or busy processor does not count:
  // the loop takes 0.05 - 0.26 of the sort's time when compiled, 1.1 - 2 when interpreted
  const src = new Float64Array(20000); for (let i = 0, q = 1; i < src.length; i++) src[i] = q = (q * 48271) % 2147483647;
  const loop = () => { let a = 1, s = 0; for (let i = 0; i < 100000; i++) { a = (a * 48271 + 11) & 0xffffff; s ^= a >> 3; } return s; };
  const best = (f) => { let b = Infinity; for (let i = 0; i < 5; i++) { const t = performance.now(); f(); b = Math.min(b, performance.now() - t); } return b; };
  const slow = () => best(loop) > 0.6 * Math.max(0.1, best(() => src.slice().sort()));
  return known = slow() && slow();
}
export const SLOW_JS = 'This browser is running the game without its JavaScript compiler, so frame rates will be low.';
export const SLOW_JS_FIX = /\bEdg\//.test(globalThis.navigator?.userAgent || '')
  ? 'Edge: click the icon to the left of the address, turn off "Enhance security for this site", then reload.'
  : 'Allow JavaScript optimization (V8 optimizer) for this site in the browser\'s site settings, then reload.';
