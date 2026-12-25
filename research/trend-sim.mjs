// trend-sim.mjs — how often the growth signal says "growing" for simulated lifters whose real gain is known.
//
// Ten weeks, two sessions a week (each kept with 90% probability), 4 sets a session, estimated 1RMs with 3% weekly and 2%
// set-to-set scatter. The old rule (until v314: the better of two ratios of three-week means, 8% up) is kept here for
// comparison: it said "growing" about 30% of the time whatever the real gain. Run: `node research/trend-sim.mjs`. Seeded.

import { classifyMuscle, N } from "./growth-core.mjs";

let seed = 11;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const nrm = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const oldRule = (S, L) => { const r = (a) => { const e = mean(a.slice(N - 6, N - 3)); return e > 0 ? mean(a.slice(N - 3)) / e : 0; }, d = mean(S.slice(N - 3)), t = Math.max(r(S), r(L)); return d >= 6 ? t >= 1.08 || t === 0 : d >= 5 && t >= 1.15; };

export function share(gain, { lifts = 1, attend = 0.9, noise = 0.03, setGain = 0, miss = -1, n = 2000 } = {}) {
  let now = 0, old = 0;
  for (let i = 0; i < n; i++) {
    const L = Array.from({ length: lifts }, () => new Array(N).fill(0)), S = new Array(N).fill(0);
    for (let w = 0; w < N; w++) {
      if (w === miss) continue;
      const wk = noise * 0.7 * nrm();                     // a good or bad week shows in every lift
      for (let d = 0; d < 2; d++) if (rnd() < attend) for (let l = 0; l < lifts; l++) {
        L[l][w] = Math.max(L[l][w], 100 * Math.exp(gain * w + wk + noise * 0.7 * nrm() + 0.67 * noise * nrm()));
        S[w] += (4 + setGain * w) / lifts;
      }
    }
    if (classifyMuscle(S, L).state === "grow") now++;
    if (oldRule(S, S.map((_, w) => Math.max(...L.map((l) => l[w]))))) old++;
  }
  return { now: now / n, old: old / n };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const pc = (x) => (100 * x).toFixed(0).padStart(4) + "%";
  console.log('\nShare of simulated lifters called "growing" (6+ hard sets a week)\n');
  console.log("  real gain per week     one lift   two lifts   old rule");
  for (const g of [-0.005, 0, 0.0025, 0.005, 0.0075, 0.01, 0.015]) {
    const a = share(g), b = share(g, { lifts: 2 });
    console.log(`  ${((100 * g).toFixed(2) + "%").padStart(9)}              ${pc(a.now)}       ${pc(b.now)}      ${pc(a.old)}`);
  }
  const m = share(0, { attend: 1, miss: 4 }), s = share(0, { attend: 1, setGain: 0.35 });
  console.log(`\n  no gain, one week missed: ${pc(m.now)} (old rule ${pc(m.old)})   sets rising steadily: ${pc(s.now)} (old rule ${pc(s.old)})`);
}
