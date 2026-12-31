// bake-map.py puts roofs on the houses, and a back on the walls that stand above them. A player must see none of that: it would look like a
// wall or a ledge that the map does not have. This looks around from every place a player can stand, crouch or jump (the graphics card draws it,
// in a browser without a window), lists the faces in view in roofs-trim.json beside the map's source, and bake-map.py leaves them out.
//   MAP=mirage node tools/trim-roofs.mjs tools/mirage-src      (after bake-map.py and bake-nav.mjs, then both once more)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
const src = process.argv[2], root = new URL('../public/', import.meta.url), file = path.join(src, 'roofs-trim.json');
const { MAP_ID } = await import(new URL('shared/map-id.js', root)), { meshRaycast } = await import(new URL('shared/map-mesh.js', root)), { navNodes } = await import(new URL('shared/map-nav.js', root));
const eyes = navNodes.filter((_, i) => i % 3 === 0).map((n, i) => { const up = [1.1, 1.65, 2.3][i % 3], h = meshRaycast(n.x, n.y + 0.6, n.z, 0, 1, 0, up); return [n.x, h ? Math.min(n.y + up, h.y - 0.12) : n.y + up, n.z]; });

function look({ eyes }) {   // (runs in the page)
  const EDGE = 512, ACROSS = 8, gl = document.createElement('canvas').getContext('webgl2', { antialias: false }), say = t => fetch('/done', { method: 'POST', body: t });
  (async () => {
    const b = await (await fetch('/view.bin')).arrayBuffer(), long = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, long))), T = { f4: Float32Array, u4: Uint32Array };
    const get = n => { const [t, at, count] = head.arrays[n]; return new T[t](b, 4 + long + at, count); }, pos = [], id = [];
    const put = (P, I, from, to, name) => { for (let k = from; k < to; k++) { pos.push(P[I[k] * 3], P[I[k] * 3 + 1], P[I[k] * 3 + 2]); id.push(name ? Math.floor((k - from) / 3) + 1 : 0); } };
    for (const s of ['tiles', 'props']) { const I = get(s + '_idx').slice(); for (const [, from, n] of head[s].breaks) I.fill(0, from, from + n); put(get(s + '_pos'), I, 0, head[s].solid); if (s === 'tiles') put(get('tiles_pos'), I, head.tiles.count, I.length, true); }
    const shader = (kind, text) => { const s = gl.createShader(kind); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;' + text); gl.compileShader(s); return s; }, p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, 'in vec3 a;in float i;uniform mat4 m;flat out float v;void main(){v=i;gl_Position=m*vec4(a,1.);}')); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, 'flat in float v;out vec4 o;void main(){int n=int(v+.5);o=vec4(n&255,n>>8&255,n>>16,255)/255.;}'));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return say('error ' + gl.getProgramInfoLog(p)); gl.useProgram(p);
    for (const [n, size, data] of [['a', 3, pos], ['i', 1, id]]) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); const at = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); }
    const all = EDGE * ACROSS, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (const [kind, where] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, kind, all, all); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, r); }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); const M = gl.getUniformLocation(p, 'm'), dots = new Uint32Array(all * all), bytes = new Uint8Array(dots.buffer), seen = {}; let tile = 0;
    const read = () => { gl.readPixels(0, 0, all, all, gl.RGBA, gl.UNSIGNED_BYTE, bytes); for (let k = all + 1; k < dots.length; k++) { const d = dots[k], n = d & 0xffffff; if (n && dots[k - 1] === d && dots[k - all] === d && dots[k - all - 1] === d) seen[n - 1] = (seen[n - 1] || 0) + 1; } tile = 0; };   // (single dots are cracks between two walls)
    // right, up, back of the six ways to look
    const ways = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]], near = 0.04, far = 260;
    for (const e of eyes) for (const w of ways) {
      if (!tile) { gl.viewport(0, 0, all, all); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
      gl.viewport(tile % ACROSS * EDGE, Math.floor(tile / ACROSS) * EDGE, EDGE, EDGE);
      const [r, u, k] = w, t = w.map(q => -(q[0] * e[0] + q[1] * e[1] + q[2] * e[2])), A = -(far + near) / (far - near), B = -2 * far * near / (far - near), m = [];
      for (let c = 0; c < 4; c++) { const [x, y, z] = c < 3 ? [r[c], u[c], k[c]] : t; m.push(x, y, A * z + (c === 3 ? B : 0), -z); }
      gl.uniformMatrix4fv(M, false, m); gl.drawArrays(gl.TRIANGLES, 0, id.length);
      if (++tile === ACROSS * ACROSS) read();
    }
    if (tile) read(); say(JSON.stringify(seen));
  })().catch(e => say('error ' + e.stack));
}

const answer = await new Promise(done => {
  const server = http.createServer((q, r) => {
    if (q.url === '/view.bin') return r.end(fs.readFileSync(new URL(`assets/${MAP_ID}/view.bin`, root)));
    if (q.url === '/done') { let t = ''; q.on('data', d => t += d).on('end', () => { r.end(); setTimeout(() => { page.kill(); server.close(); done(t); }, 200); }); return; }
    r.setHeader('Content-Type', 'text/html'); r.end(q.url === '/' ? `<script>(${look})(${JSON.stringify({ eyes })})</script>` : '');
  });
  let page; const kept = fs.mkdtempSync(path.join(os.tmpdir(), 'trim'));
  server.listen(0, '127.0.0.1', () => { page = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${kept}`, '--no-first-run', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }); page.on('exit', () => setTimeout(() => fs.rm(kept, { recursive: true, force: true }, () => {}), 500)); });
});
if (answer.startsWith('error')) throw new Error(answer);
const seen = JSON.parse(answer), b = fs.readFileSync(new URL(`assets/${MAP_ID}/view.bin`, root)), { unpack } = await import(new URL('shared/map-mesh.js', root)), { tiles_pos: P, tiles_idx: I, tiles: { count } } = unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const found = Object.keys(seen).map(n => [0, 1, 2].map(i => +([0, 1, 2].reduce((s, j) => s + P[I[count + n * 3 + j] * 3 + i], 0) / 3).toFixed(3)));
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];   // (left out already, so not in view.bin any more)
fs.writeFileSync(file, JSON.stringify([...old, ...found]));
console.log(MAP_ID, 'faces in view of a player:', found.length, 'found now,', old.length, 'before, from', eyes.length, 'places' + (found.length ? '; run bake-map.py and bake-nav.mjs again' : ''));
