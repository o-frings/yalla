// Runs the test suites against the app in this repo (or the folder given with --app) and reports every PASS and FAIL.
// Each suite is a Node script that boots the app in WebKit (lib.mjs) and prints one PASS or FAIL line per check. The
// figure and 3D suites run in both themes. Usage: node tests/run.mjs [suite …] [--app dir] [--jobs n]
// Exits with 1 when any check fails, any suite crashes, or a suite passes nothing.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// [suite, kind]: 1 runs in the light and the dark theme, 0 once, 2 a research test run by Node alone (no browser)
const SUITES = [
  ['av7',1],['av8',1],['av9',1],['coverage',0],
  ['batchB',1],['batchC',1],['batchD',1],['batchE',1],['batchF',1],['batchG',1],['batchH',1],['batchI',1],['batchJ',1],['batchK',1],['batchL',1],['batchM',1],['batchN',1],['batchO',1],
  ['figapp',1],
  ['av6',0],['av5',0],['av3app',0],['avatar',0],['neck',0],['av4phys',0],['swkeep',0],['meas',0],['mmap',0],['own',0],['step4',0],['std',0],['final',0],['newex',0],['cardio2',0],['copyset',0],['sessbody',0],['suggest',0],['joints',0],['spine',0],['mussize',0],['bodyedit',0],['hangsmooth',0],['figsmooth',0],['floor',0],['shoulder',0],['proportions',0],['clip',0],['fibres',0],['poses',0],['selfhit',0],['backbar',0],
  // the research models and their parity with the app's compact mirrors (no browser): judged by their exit code
  ['research/growth-model.test',2],['research/ledger.test',2],
];

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const app = path.resolve(opt('--app', path.join(here, '..'))), jobs = +opt('--jobs', process.env.JOBS || 4);
const pick = args.length ? SUITES.filter(([n]) => args.includes(n)) : SUITES;
if (args.length && pick.length !== args.length) { console.error('unknown suite(s):', args.filter(a => !SUITES.some(([n]) => n === a)).join(' ')); process.exit(2); }
const runs = pick.flatMap(([n, kind]) => kind === 1 ? [[n, 'light'], [n, 'dark']] : [[n, kind === 2 ? 'node' : null]]);
const out = path.join(here, 'out'); fs.mkdirSync(out, { recursive: true });   // screenshots land here (ignored by git)

const runOne = ([n, theme]) => new Promise(res => {
  const research = theme === 'node', file = research ? path.join(here, '..', n + '.mjs') : path.join(here, n + '.mjs');
  const t0 = Date.now(), p = spawn(process.execPath, research ? [file] : [file, app, ...(theme ? [theme] : [])], { cwd: out });
  let text = ''; p.stdout.on('data', d => text += d); p.stderr.on('data', d => text += d);
  p.on('close', code => {
    const lines = text.split('\n'), m = research && /(\d+)(?:\/\d+)? passed/.exec(text);
    const pass = research ? (m ? +m[1] : 0) : lines.filter(l => l.startsWith('PASS')).length, fails = lines.filter(l => /^\s*(FAIL|not ok)\b/.test(l));
    const bad = fails.length > 0 || code !== 0 || pass === 0;
    res({ label: n.replace('research/', '') + (theme && !research ? ' ' + theme : ''), pass, fails, bad, crash: code !== 0 || pass === 0 ? text.trim().split('\n').slice(-6).join('\n') : '', secs: (Date.now() - t0) / 1000 });
  });
});

const results = []; let next = 0;
await Promise.all(Array.from({ length: Math.min(jobs, runs.length) }, async () => {
  while (next < runs.length) { const r = await runOne(runs[next++]); results.push(r);
    console.log((r.bad ? 'FAIL ' : 'ok   ') + r.label.padEnd(16) + String(r.pass).padStart(4) + ' pass' + (r.fails.length ? ', ' + r.fails.length + ' fail' : '') + '  (' + r.secs.toFixed(0) + ' s)');
    r.fails.forEach(f => console.log('       ' + f.slice(0, 400)));
    if (r.crash && !r.fails.length) console.log('       crashed or passed nothing:\n' + r.crash.split('\n').map(l => '       ' + l).join('\n')); }
}));
const bad = results.filter(r => r.bad), total = results.reduce((a, r) => a + r.pass, 0);
console.log('\n' + (bad.length ? bad.length + ' of ' + results.length + ' runs failed' : 'all ' + results.length + ' runs passed') + ' (' + total + ' checks passed)');
process.exit(bad.length ? 1 : 0);
