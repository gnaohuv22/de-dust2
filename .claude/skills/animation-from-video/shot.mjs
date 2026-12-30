// Used by film.sh: node shot.mjs OUT.png URL WIDTH HEIGHT - opens the page in a hidden Edge of its own, waits until it has drawn (its canvas is shown), saves a picture
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [out, url, w, h] = process.argv.slice(2), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-')), sleep = (ms) => new Promise(r => setTimeout(r, ms));
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--hide-scrollbars', '--disable-extensions', '--disable-sync', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
let code = 1, ws;
try {
  const end = Date.now() + 45000, note = path.join(dir, 'DevToolsActivePort'); let port, page;
  while (!port && Date.now() < end) { await sleep(50); try { port = fs.readFileSync(note, 'utf8').split('\n')[0]; } catch { /* not up yet */ } }
  while (!page && Date.now() < end) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page'); if (!page) await sleep(50); }
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let n = 0; const wait = new Map(), errors = [], send = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d.result || d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false }); await send('Page.navigate', { url });
  let done = false; while (!done && !errors.length && Date.now() < end) { await sleep(100); done = (await send('Runtime.evaluate', { expression: "location.href !== 'about:blank' && document.getElementById('c')?.style.display === 'block'" })).result?.value; }
  if (done) { fs.writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log(out + ' ok'); code = 0; } else console.log('nothing drawn: ' + (errors.join('\n') || 'no answer in time (is the server running?)'));
  await Promise.race([send('Browser.close'), sleep(1500)]);
} catch (e) { console.log('failed: ' + (e.stack || e.message || e)); }
edge.kill(); await sleep(150); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* still in use: left in the temp folder */ }
process.exit(code);
