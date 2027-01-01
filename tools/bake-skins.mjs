// Draws the gun finishes of tools/finishes in a headless browser and saves them: public/assets/skins/<id>.webp (picture) and <id>.m.webp
// (red metal, green rough, blue glow), and their figures in public/js/finishes.js. Run after any change there:
//   node tools/bake-skins.mjs [path to chrome or edge]
// The names the players see are in public/shared/skins.js. A finish is either an entry of basic.js or a file of its own.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { SKINS } from '../public/shared/skins.js';

const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, 'finishes'), out = path.join(here, '../public/assets/skins');
const exe = process.argv[2] || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f => fs.existsSync(f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const server = http.createServer((q, r) => {
  const f = path.join(src, path.basename(q.url)), js = q.url.endsWith('.js') && fs.existsSync(f);
  r.writeHead(200, { 'Content-Type': js ? 'text/javascript' : 'text/html' }); r.end(js ? fs.readFileSync(f) : '<!doctype html>');
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bakeskins-'));
const p = spawn(exe, ['--headless=new', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + dir, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
try {
  let port; for (let i = 0; i < 100 && !port; i++) { await wait(150); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not yet */ } }
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let n = 0; const waiting = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); waiting.delete(m.id); };
  const run = async (f, ...a) => {
    const r = await new Promise(r => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true } })); });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const draw = async (id) => {
    const T = await import('/tools.js'), F = (await import('/basic.js')).default[id] || (await import(`/${id}.js`)).default;
    const save = async (what, k, q) => { const c = new OffscreenCanvas(T.W * k, T.H * k), g = c.getContext('2d', { willReadFrequently: true }); g.scale(k, k); F[what](g, T.random(F.seed)); const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); };
    const { whole, cover, metal, rough, glow, pearl } = F;
    return { figures: { whole, cover, metal, rough, glow, pearl, mask: !!F.mask || undefined }, pic: await save('draw', F.res || 1, 0.9), mask: F.mask && await save('mask', 1, 0.9) };
  };
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const lines = []; let size = 0;
  for (const id of Object.keys(SKINS)) {
    const r = await run(draw, id), pic = Buffer.from(r.pic, 'base64'), mask = r.mask && Buffer.from(r.mask, 'base64');
    fs.writeFileSync(path.join(out, id + '.webp'), pic); if (mask) fs.writeFileSync(path.join(out, id + '.m.webp'), mask);
    const v = createHash('sha1').update(pic).update(mask || '').digest('hex').slice(0, 8); size += pic.length + (mask?.length || 0);
    lines.push(`  ${id}: ${JSON.stringify({ ...r.figures, v }).replace(/"(\w+)":/g, ' $1: ').replace(/"/g, "'").replace('}', ' }')},`);
    console.log(id, Math.round(pic.length / 1024) + ' KB', mask ? '+ ' + Math.round(mask.length / 1024) + ' KB' : '');
  }
  fs.writeFileSync(path.join(here, '../public/js/finishes.js'), `// Written by tools/bake-skins.mjs: do not edit. The figures of each finish (what they mean: tools/finishes/basic.js); v: version of its pictures\nexport const FINISH = {\n${lines.join('\n')}\n};\n`);
  console.log('total', Math.round(size / 1024) + ' KB');
  ws.close();
} finally { p.kill(); server.close(); await wait(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* the browser still holds it */ } }
process.exit(0);
