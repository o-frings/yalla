// The PACE table of av3.js: how much longer each moment of a movement takes than it is written down, so that a body could do it.
// Usage: node tools/pace.mjs [movement or technique …]; without names, all of them (a few minutes). It prints the rows to put
// into av3.js; needed again whenever the moments of a movement (ACTS, TECH) change. tests/physics.mjs checks the result.
// The engine runs here without a browser: av3.js is read, and its inside handed out by a line put before its last return.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '..'), want = process.argv.slice(2);
// what a body does on the ground, m/s²: how fast its centre of mass sinks, is pushed up and is moved sideways
const LIM = { down: 6.8, up: 11, side: 3.2 }, DT = 1 / 120, W = 6;

globalThis.window ??= { matchMedia: () => ({ matches: false }), addEventListener() {} };
globalThis.document ??= { hidden: false, addEventListener() {}, documentElement: {}, createElement: () => ({ getContext: () => null }) };
globalThis.fetch = async () => new Response(fs.readFileSync(path.join(app, 'avatar.bin.gz')));
const src = fs.readFileSync(path.join(app, 'av3.js'), 'utf8'), cut = src.lastIndexOf('  return {supported, show,');
if (cut < 0) throw Error('the last return of av3.js has changed');
const INSIDE = `  const paceTool={addv,qrot,jp,com,poseAt,idleStep,startAct,startFight,ACTS,TECH,PACE,make:async b=>{ await load(); Q=shape(b); lean=leanOf(b); weld(); FLEX=flexOffsets(); assemble(); idleReset(); look={sex:b.sex}; },get data(){return data;},get J0(){return J0;},get H(){return H;},get idl(){return idl;},get clock(){return clock;},set clock(v){clock=v;}};\n`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pace-'));
fs.writeFileSync(path.join(dir, 'av3.mjs'), src.slice(0, cut) + INSIDE + src.slice(cut).replace('return {supported', 'return {paceTool, supported'));
fs.writeFileSync(path.join(dir, 'data.js'), 'export const MCOLOR={};'); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
const E = (await import(pathToFileURL(path.join(dir, 'av3.mjs')))).AV3.paceTool; fs.rmSync(dir, { recursive: true });
await E.make(JSON.parse(fs.readFileSync(path.join(here, 'pace-body.json'))));

// a movement from start to end, 120 moments a second: its centre of mass and whether anything touches the floor
const bi = E.data.bi, k = E.H / 170, j0 = n => E.jp(E.J0, bi[n]);
const SOLE = ['l', 'r'].flatMap(q => { const f = j0('foot_' + q), b = j0('ball_' + q); return [['foot_' + q, [-3, -f[1], -4.5]], ['foot_' + q, [3, -f[1], -4.5]], ['ball_' + q, [-4.5, -b[1], 0]], ['ball_' + q, [4.5, -b[1], 0]], ['ball_' + q, [0, -b[1], 6.5]]]; });
const step = () => { E.clock += DT; E.idleStep(DT); return E.poseAt(E.clock); };
const watch = go => { for (let i = 0; i < 4000 && E.idl.pose; i++) step(); for (let i = 0; i < 60; i++) step(); E.idl.nextPose = 1e9; go(); const F = []; let after = 0;
  while (after < 48 && F.length < 4800) { const S = step(), p = E.idl.pose; if (!p) after++;
    F.push({ e: p ? p.e : null, com: E.com(S), down: SOLE.some(([b, o]) => E.addv(S.X[bi[b]], E.qrot(S.R[bi[b]], o))[1] < 1.2) || ['hand_l', 'hand_r'].some(h => S.X[bi[h]][1] < 9 * k) || S.X[bi.Head][1] < 26 * k }); }
  return F; };

const P = E.PACE, all = [...Object.keys(E.ACTS).map(n => [n, 0]), ...Object.keys(E.TECH).filter(n => n !== 'bounce').map(n => [n, 1])].filter(([n]) => !want.length || want.includes(n));
for (const [n, fight] of all) {
  const L = fight ? E.TECH[n] : E.ACTS[n], f = L.map(() => 1), first = fight ? 6 + E.TECH.bounce.length : 1; let worst = 0;
  for (let round = 0; round < 24; round++) {
    P[n] = f.map(x => x * 100); let T; const F = watch(() => { fight ? E.startFight('x', 0, [n]) : E.startAct(n); const p = E.idl.pose; T = (p.T || p.fight.T).slice(); }), N = F.length;
    const C = F.map((_, i) => { const G = F.slice(Math.max(0, i - 3), i + 4); return [0, 1, 2].map(c => G.reduce((s, g) => s + g.com[c], 0) / G.length); }), over = L.map(() => 0), air = L.map(() => []); worst = 0;
    for (let i = W; i < N - W; i++) { if (F[i].e == null) continue; const g = T.findIndex(t => t > F[i].e) - first; if (g < 0 || g >= L.length) continue;
      const a = [0, 1, 2].map(c => (C[i + W][c] - 2 * C[i][c] + C[i - W][c]) / (W * DT) ** 2 / 100);
      if (!F[i].down) { if (F.slice(i - W, i + W + 1).every(x => !x.down)) air[g].push(-a[1]); continue; }
      const jump = F.slice(Math.max(0, i - W - 2), i + W + 3).some(x => !x.down), x = Math.max(-a[1] / LIM.down, a[1] / (LIM.up * (jump ? 1.5 : 1)), Math.hypot(a[0], a[2]) / LIM.side); over[g] = Math.max(over[g], x); worst = Math.max(worst, x); }
    // a moment that asks too much gets longer, and the moments either side a little; a flight as long as gravity makes it
    let done = true; const by = f.map(() => 1);
    over.forEach((x, g) => { if (x <= 1) return; done = false; const q = Math.min(1.12, Math.sqrt(x)); by[g] = Math.max(by[g], q); for (const h of [g - 1, g + 1]) if (h >= 0 && h < f.length) by[h] = Math.max(by[h], 1 + (q - 1) / 2); });
    for (let g = 0; g < air.length; g++) { if (air[g].length < 4) continue; let h = g, G = []; while (h < air.length && air[h].length >= 4) G = G.concat(air[h++]); const q = Math.sqrt(G.reduce((a, b) => a + b) / G.length / 9.81); if (Math.abs(q - 1) > .02) done = false; for (let i = g; i < h; i++) by[i] = Math.max(.93, Math.min(1.07, q)); g = h; }
    if (done) break; f.forEach((x, g) => { f[g] = Math.min(2.6, x * by[g]); });
  }
  P[n] = f.map(x => Math.round(x * 100)); console.log(P[n].every(x => x === 100) ? `    // ${n}: as written` : `    ${n}:[${P[n]}],` + (worst > 1.02 ? `   // still ${worst.toFixed(2)} times the limit` : ''));
}
