// Runs the test suites against the app in this repo (or the folder given with --app) and reports every PASS and FAIL.
// Each suite is a Node script that boots the app in WebKit (lib.mjs) and prints one PASS or FAIL line per check. The
// figure and 3D suites run in both themes. Usage: node tests/run.mjs [suite …] [--app dir] [--jobs n]
// --shard 1/2 runs one of two halves (the release tests share the suites out over two machines, see .github/workflows); --list only names the runs.
// Exits with 1 when any check fails, any suite crashes, or a suite passes nothing.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// [suite, kind]: 1 runs in the light and the dark theme, 0 once, 2 a research test run by Node alone (no browser)
const SUITES = [
  ['av7',1],['av8',1],['av9',1],['coverage',0],
  ['batchB',1],['batchC',1],['batchD',1],['batchE',1],['batchF',1],['batchG',1],['batchH',1],['batchI',1],['batchJ',1],['batchK',1],['batchL',1],['batchM',1],['batchN',1],['batchO',1],
  ['figapp',1],
  ['av6',0],['av5',0],['av3app',0],['avatar',0],['neck',0],['av4phys',0],['swkeep',0],['meas',0],['mmap',0],['own',0],['step4',0],['std',0],['final',0],['newex',0],['cardio2',0],['copyset',0],['sessbody',0],['suggest',0],['joints',0],['spine',0],['mussize',0],['bodyedit',0],['hangsmooth',0],['figsmooth',0],['floor',0],['zoom',0],['context',0],['fullskin',0],['mma',0],['physics',0],['me',1],['moves',0],['shoulder',0],['proportions',0],['clip',0],['fibres',0],['fat',0],['models',0],['strength',0],['health',1],['home',1],['poses',0],['selfhit',0],['backbar',0],
  // the research models and their parity with the app's compact mirrors (no browser): judged by their exit code
  ['research/growth-model.test',2],['research/ledger.test',2],['research/healthspan.test',2],
];

// a suite of many small steps is shared out over several runs side by side (it gets its part as k/n)
const PARTS = { figapp: 4, moves: 3 };
// about how long a run takes, in seconds on GitHub's Macs, for those over half a minute: the long ones start first, and
// the shards get equal shares. A guess that is off only costs time: every run is in exactly one shard whatever it says
const SECS = { figapp: 260, spine: 360, clip: 270, av8: 260, floor: 230, selfhit: 230, joints: 190, bodyedit: 130, av7: 120, av3app: 100, fibres: 90, fat: 60, home: 40, health: 45, figsmooth: 80, poses: 80, av5: 60, av6: 55, hangsmooth: 50, coverage: 40, av9: 40, shoulder: 40, zoom: 45, fullskin: 45, mma: 90, physics: 45, me: 40, moves: 110, batchC: 40, batchB: 40 };

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const app = path.resolve(opt('--app', path.join(here, '..'))), jobs = +opt('--jobs', process.env.JOBS || 4), [shard, shards] = opt('--shard', '1/1').split('/').map(Number);
if (!(shards >= 1 && shard >= 1 && shard <= shards)) { console.error('--shard wants k/n, such as 1/2'); process.exit(2); }
const list = args.includes('--list'); if (list) args.splice(args.indexOf('--list'), 1);   // only names the runs
const pick = args.length ? SUITES.filter(([n]) => args.includes(n)) : SUITES;
if (args.length && pick.length !== args.length) { console.error('unknown suite(s):', args.filter(a => !SUITES.some(([n]) => n === a)).join(' ')); process.exit(2); }
const secs = ([n]) => SECS[n] || 25;
const every = pick.flatMap(([n, kind]) => kind === 1 ? [[n, 'light'], [n, 'dark']] : [[n, kind === 2 ? 'node' : null]])
  .flatMap(([n, t]) => PARTS[n] ? Array.from({ length: PARTS[n] }, (_, i) => [n, t, (i + 1) + '/' + PARTS[n]]) : [[n, t]])
  .sort((a, b) => secs(b) - secs(a));
// each run goes to the shard with the least to do so far: the same split on every machine
const load = Array(shards).fill(0), runs = every.filter(r => { const i = load.indexOf(Math.min(...load)); load[i] += secs(r); return i === shard - 1; });
if (list) { runs.forEach(r => console.log(r.filter(Boolean).join(' '))); process.exit(0); }
const out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });   // screenshots land here (ignored by git)

const runOne = ([n, theme, part]) => new Promise(res => {
  const research = theme === 'node', file = research ? path.join(here, '..', n + '.mjs') : path.join(here, n + '.mjs');
  const t0 = Date.now(), p = spawn(process.execPath, research ? [file] : [file, app, ...(theme ? [theme] : []), ...(part ? [part] : [])], { cwd: out });
  let text = ''; p.stdout.on('data', d => text += d); p.stderr.on('data', d => text += d);
  p.on('close', code => {
    const lines = text.split('\n'), m = research && /(\d+)(?:\/\d+)? passed/.exec(text);
    const pass = research ? (m ? +m[1] : 0) : lines.filter(l => l.startsWith('PASS')).length, fails = lines.filter(l => /^\s*(FAIL|not ok)\b/.test(l));
    const bad = fails.length > 0 || code !== 0 || pass === 0;
    res({ label: n.replace('research/', '') + (theme && !research ? ' ' + theme : '') + (part ? ' ' + part : ''), pass, fails, bad, crash: code !== 0 || pass === 0 ? (l => [...l.filter(x => /Error:|waiting for locator|intercepts pointer|outside of the viewport/.test(x)).slice(0, 6), ...l.slice(-6)])(text.trim().split('\n')).join('\n') : '', secs: (Date.now() - t0) / 1000 });
  });
});

// a long suite draws the 3D body all the time: it counts as two, so that a small machine never draws four of them at once
// and a check's few seconds are enough. Longest first; a light suite goes ahead when a long one does not fit beside the rest
const weight = r => jobs > 1 && secs(r) >= 50 ? 2 : 1, todo = runs.slice(), results = []; let busy = 0; const waiting = [];
const take = async () => { for (;;) { if (!todo.length) return null; const i = todo.findIndex(r => busy + weight(r) <= jobs); if (i >= 0) { const [r] = todo.splice(i, 1); busy += weight(r); return r; } await new Promise(res => waiting.push(res)); } };
const give = r => { busy -= weight(r); waiting.splice(0).forEach(f => f()); };
await Promise.all(Array.from({ length: Math.min(jobs, runs.length) }, async () => {
  for (let run; (run = await take());) { const r = await runOne(run); give(run); results.push(r);
    console.log((r.bad ? 'FAIL ' : 'ok   ') + r.label.padEnd(18) + String(r.pass).padStart(4) + ' pass' + (r.fails.length ? ', ' + r.fails.length + ' fail' : '') + '  (' + r.secs.toFixed(0) + ' s)');
    r.fails.forEach(f => console.log('       ' + f.slice(0, 400)));
    if (r.crash && !r.fails.length) console.log('       crashed or passed nothing:\n' + r.crash.split('\n').map(l => '       ' + l).join('\n')); }
}));
const bad = results.filter(r => r.bad), total = results.reduce((a, r) => a + r.pass, 0);
console.log('\n' + (bad.length ? bad.length + ' of ' + results.length + ' runs failed' : 'all ' + results.length + ' runs passed') + ' (' + total + ' checks passed)');
process.exit(bad.length ? 1 : 0);
