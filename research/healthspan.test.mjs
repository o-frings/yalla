// healthspan.test.mjs: the safety rules, markers and recommendations of ../hsmodel.js, run by Node alone.
// Run: `node research/healthspan.test.mjs`. The first block walks through every combination of answers for people of
// several ages, so no combination can open what one of its answers closes.
import * as M from "../hsmodel.js";
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; if (!c) console.log("FAIL  " + n + "  " + (x === undefined ? "" : JSON.stringify(x))); else console.log("PASS  " + n); };
const near = (n, got, want, tol) => ok(n + " (" + (+got).toFixed(2) + ")", Math.abs(got - want) <= tol, got);
const DAY = 86400000, now = new Date(2026, 11, 20, 12).getTime();
const base = { now, age: 45, sex: "male", H: 180, kg: 80, waist: 85, trend: 0, rhr: [], bp: [], runs: [], easy: 160, hard: 0, perWeek: 3, minsEach: 50, weeks: 4, strength: 3, missed: [], active: 20, hardWeeks: 0, sinceHard: null, legsToday: false, worn: false, cut: false, injured: false, chair: [], balance: [], did: {} };
const D = x => ({ ...base, ...x }), NO = { symptoms: false, disease: false, lows: false, other: false, slow: false, joint: false, preg: false, supervised: false, fall: false, regular: true, hide: false };
const H = (a, x) => ({ at: now - DAY, a: { ...NO, ...a }, cleared: null, ...x });
const ids = (h, d) => M.recommend(h, d).map(r => r.id), day = n => now - n * DAY;

console.log("\n== Safety: every combination of answers ==");
{
  const K = Object.keys(NO), bad = [], train = ["hard", "power", "balance", "strength", "aerobic", "chair", "baltest", "waist"]; let n = 0;
  for (const age of [17, 30, 50, 70]) for (const sex of ["male", "female"]) for (const cleared of [null, now - 10 * DAY, now - 400 * DAY]) for (let i = 0; i < 1 << K.length; i++) {
    const a = {}; K.forEach((k, j) => a[k] = !!(i >> j & 1)); const d = D({ age, sex, active: 5, waist: 100, cut: true, strength: 1, easy: 100, chair: [{ d: day(100), t: 20, seat: 43 }] }), h = { at: now - DAY, a, cleared }, x = M.access(h, d), r = ids(h, d), okd = cleared && now - cleared < 365 * DAY; n++;
    const ill = a.disease || a.other || a.slow || a.symptoms, say = w => bad.length < 5 && bad.push([w, age, sex, a, !!okd]), preg = a.preg && sex !== "male";
    if (age < 18 && (r.length || !["minor", "symptoms", "supervised"].includes(x.state))) say("advice under 18");
    if (a.symptoms && !okd && r.length) say("advice with symptoms");
    if (a.supervised && !okd && r.length) say("advice though supervised only");
    if (ill && !okd && (x.hard || x.timed || r.includes("hard") || r.includes("chair") || r.includes("baltest"))) say("hard effort or timed test without clearance");
    if (ill && !okd && !a.regular && train.some(t => r.includes(t))) say("training advice for an inactive person with a disease");
    if (preg && (x.hard || x.timed || ["hard", "power", "balance", "chair", "baltest", "waist"].some(t => r.includes(t)))) say("test, intervals or weight advice in pregnancy");
    if (a.hide && (x.weight || r.includes("waist") || r.includes("light"))) say("weight advice though hidden");
    if (a.slow && x.heart) say("heart-rate marker on medicine that slows the heart");
    if (age >= 65 && !a.regular && !okd && x.hard) say("intervals for an inactive person over 65");
    if ((age >= 65 || a.fall) && x.state === "open" && age >= 18 && !x.helper) say("no helper");
  }
  ok(n + " combinations: nothing opens what an answer closes", !bad.length, bad);
}
ok("no answers yet: only the questions are offered", JSON.stringify(ids(null, D({ easy: 0 }))) === '["ask"]', ids(null, D({ easy: 0 })));
ok("symptoms and supervision hold at once, with other questions still open", M.access({ at: now, a: { symptoms: true } }, D({ age: 70 })).state === "symptoms" && M.access({ at: now, a: { supervised: true } }, D()).state === "supervised" && !ids({ at: now, a: { symptoms: true } }, D({ easy: 0 })).length);
ok("they hold without an age and under 18", [0, 16].every(age => M.access(H({ symptoms: true }), D({ age })).state === "symptoms" && M.access(H({ supervised: true }), D({ age })).state === "supervised"));
ok("a disease still closes hard efforts when the answers have lapsed or a question is open", [M.access(H({ disease: true, regular: false }, { at: day(400) }), D({ active: 2 })), M.access({ at: now, a: { disease: true } }, D({ age: 70, active: 2 }))].every(x => x.state === "ask" && x.noHard && x.needsClearance && !x.regular) && !M.access(null, D()).noHard);
ok("one answer missing counts as no answers", M.access({ at: now, a: { ...NO, symptoms: undefined } }, D()).state === "ask");
ok("no age: nothing", !ids(H(), D({ age: 0 })).length && M.access(H(), D({ age: 0 })).state === "age");
ok("answers lapse after a year, symptoms do not", M.access(H({}, { at: day(366) }), D()).again === true && M.access(H({ symptoms: true }, { at: day(500) }), D()).state === "symptoms");
ok("what was hidden stays hidden when the answers have lapsed", !M.access(H({ hide: true, slow: true }, { at: day(366) }), D()).weight && !M.access(H({ slow: true }, { at: day(366) }), D()).heart);
ok("a clearance lasts a year", M.access(H({ disease: true }, { cleared: day(300) }), D()).hard && !M.access(H({ disease: true }, { cleared: day(366) }), D()).hard);
ok("questions fit the person", !M.asked(D(), {}).some(q => q.id === "preg" || q.id === "fall" || q.id === "lows") && M.asked(D({ sex: "female", age: 70 }), { disease: true }).length === M.QUESTIONS.length);
ok("low-sugar medicine: the glucose note, and no numbers for doses", /glucose/.test(M.access(H({ disease: true, lows: true }), D()).notes.join()));

console.log("\n== Blood pressure and pulse are a log: no reading changes any advice ==");
const bp = (...v) => v.map(([n, s, di]) => ({ d: day(n), s, di })), rh = (...v) => v.map(([n, x]) => ({ d: day(n), v: x }));
{ const usual = bp([5, 122, 78], [3, 121, 77], [1, 118, 76]), calm = rh([20, 55], [15, 56], [10, 54], [1, 55], [0, 56]), bad = []; let n = 0;
  const B = [bp([0, 190, 125]), bp([5, 142, 88], [3, 141, 90], [1, 150, 100]), bp([0, 85, 50]), bp([700, 200, 130])], P = [rh([4, 104], [2, 120], [0, 118]), rh([0, 36]), rh([20, 55], [15, 56], [10, 54], [1, 65], [0, 66])];
  const people = [H(), H({ disease: true }), H({ slow: true }), H({ symptoms: true }), H({ supervised: true }), H({}, { at: day(400) }), null], lives = [{}, { age: 70 }, { age: 0 }, { age: 16 }, { easy: 60, strength: 1, waist: 95 }];
  const all = (h, x) => { const d = D(x); return JSON.stringify([M.access(h, d), M.recommend(h, d)]); };
  for (const h of people) for (const x of lives) { const want = all(h, { ...x, bp: usual, rhr: calm }); for (const b of B) for (const r of P) { n++; if (all(h, { ...x, bp: b, rhr: r }) !== want) bad.push([h && h.a, x, b, r]); } }
  ok(n + " combinations of readings and people: the same access and the same advice as with usual readings", n === 420 && !bad.length, bad[0]); }
ok("no advice names a reading", !/pulse|180|135/.test(JSON.stringify(M.recommend(H(), D({ bp: bp([0, 190, 125]), rhr: rh([0, 130]) })))));
ok("from 40, a check of the blood pressure is suggested to whoever has logged none", ids(H(), D()).includes("bp") && !ids(H(), D({ bp: bp([1, 190, 125]) })).includes("bp") && !ids(H(), D({ age: 39 })).includes("bp"));
ok("known high blood pressure in the answers still asks for a doctor before hard efforts", !M.access(H({ disease: true }), D()).hard && !M.access(H({ disease: true }), D()).timed);
ok("the log: last reading, own average of the days before, trend", (() => { const p = M.pressure(D({ bp: bp([1, 130, 80], [3, 120, 75]) })), r = M.resting(D({ rhr: rh([9, 60], [6, 57], [3, 54], [0, 90]) })); return p.last.s === 130 && p.series.join() === "120,130" && r.last.v === 90 && r.avg === 57 && Object.keys(p).join() === "last,series" && Object.keys(r).join() === "last,avg,series"; })());
ok("underweight: talk to a doctor, never lose weight", ids(H(), D({ kg: 58, waist: 95 })).includes("light") && !ids(H(), D({ kg: 58, waist: 95 })).includes("waist"));
ok("losing over 1% a week: never told to eat less", /eat a little more/.test(M.recommend(H(), D({ waist: 100, cut: true, trend: -1.3 })).find(r => r.id === "waist").s) && /Eat a little less/.test(M.recommend(H(), D({ waist: 100, cut: true })).find(r => r.id === "waist").s) && !/less/.test(M.recommend(H(), D({ waist: 100 })).find(r => r.id === "waist").s));

console.log("\n== Markers ==");
near("HUNT, man of 45, waist 85, pulse 60, index 1.9", M.hunt("male", 45, 85, 60, 1.9), 100.27 - 13.32 - 31.365 - 9.3 + .4294, .01);
near("HUNT, woman of 45, waist 75, pulse 60, index 1.9", M.hunt("female", 45, 75, 60, 1.9), 74.74 - 11.115 - 19.425 - 6.84 + .3762, .01);
near("a run at 10 km/h that takes 70% of the reserve", M.runVO2({ d: now, mins: 30, dist: 5, hr: 60 + .7 * (208 - 31.5 - 60) }, 45, 60), 3.5 + .2 * 166.67 / .7, .05);
ok("a walk, a sprint or a wrong pulse is no fitness test", [[30, 3, 110], [30, 12, 160], [30, 5, 80], [8, 1.5, 150]].every(([mins, dist, hr]) => M.runVO2({ mins, dist, hr }, 45, 60) === null));
{ const f0 = M.fitness(D({ rhr: rh([1, 60]) })), run = n => Array.from({ length: n }, (_, i) => ({ d: day(i), mins: 30, dist: 5, hr: 150 })), f1 = M.fitness(D({ rhr: rh([1, 60]), runs: run(1) })), f9 = M.fitness(D({ rhr: rh([1, 60]), runs: run(40) }));
  ok("the activity index runs from 0 to 45, and strolling scores nothing", M.activityIndex(5, 60, 10) === 45 && M.activityIndex(3, 45, 5) === 15 && M.activityIndex(5, 60, 0) === 0 && M.activityIndex(.5, 60, 10) === 0);
  ok("runs narrow the range, but only so far", f0.sd > f1.sd && f1.sd > f9.sd && f9.sd > 3.2, [f0.sd, f1.sd, f9.sd]); ok("fitness asks for what is missing", JSON.stringify(M.fitness(D({ waist: null })).need) === '["waist","rhr"]'); }
{ const p = (...t) => M.power(D({ chair: t.map((x, i) => ({ d: day(200 - i * 95), t: x, seat: 43 })) })).change; ok("a change in leg power counts from the error of the test on", p(10) === 0 && p(10, 9.6) === 0 && p(10, 8) > .9 && p(8, 10) < -.9, [p(10, 9.6), p(10, 8)]); }
near("chair stand: 1.80 m, 43 cm seat, 10 s", M.chairPower(10, 180, 43), .9 * 9.81 * .47 / 1, .001);
ok("nobody under 60 is called low", !M.power(D({ age: 59, chair: [{ d: now, t: 25, seat: 43 }] })).low && M.power(D({ age: 60, chair: [{ d: now, t: 25, seat: 43 }] })).low);
ok("not able to stand up: doctor, no number", ids(H(), D({ age: 70, chair: [{ d: now, t: null, seat: 43 }] })).includes("powdoc"));
ok("balance under 10 s: a doctor below 70 or after a fall, practice at any age", ids(H(), D({ balance: [{ d: now, l: 8, r: 9 }] })).includes("baldoc") && !ids(H(), D({ balance: [{ d: now, l: 8, r: 20 }] })).includes("baldoc") && !ids(H(), D({ age: 82, balance: [{ d: now, l: 8, r: 9 }] })).includes("baldoc") && ids(H({ fall: true }), D({ age: 82, balance: [{ d: now, l: 8, r: 9 }] })).includes("baldoc"));
ok("waist to height: bands, and none from a BMI of 35", M.waist(D({ waist: 89 })).band === "ok" && M.waist(D({ waist: 90 })).band === "raised" && M.waist(D({ waist: 108 })).band === "high" && M.waist(D({ waist: 120, kg: 114 })) === null);

console.log("\n== Recommendations ==");
ok("under the minimum: at most 20% or 10 minutes more", /10 minutes/.test(M.recommend(H(), D({ easy: 0 }))[0].t) && /20 minutes/.test(M.recommend(H(), D({ easy: 100 }))[0].t) && ids(H(), D({ easy: 100 })).includes("hard") && /10 minutes/.test(M.recommend(H(), D({ easy: 140 })).find(r => r.id === "aerobic").t));
ok("the next longest run: a tenth more", M.weekly(D({ longest: 10 })).longestRun === 11 && M.weekly(D({ longest: 7.7 })).longestRun === 8.4 && M.weekly(D({ longest: 0 })).longestRun === null);
ok("speed work for the legs is for people over 60, where the trials are", !ids(H(), D({ age: 59 })).includes("power") && ids(H(), D({ age: 60 })).includes("power"));
ok("just under the minimum: a sensible step", /Move 5 minutes/.test(M.recommend(H(), D({ easy: 149 })).find(r => r.id === "aerobic").t));
ok("the interval button logs the hard minutes only", M.recommend(H(), D()).find(r => r.id === "hard").mins === 4);
ok("a hard minute counts double", !ids(H(), D({ easy: 50, hard: 50 })).includes("aerobic"));
ok("the bigger gap comes first", ids(H(), D({ easy: 20, strength: 1.5 }))[0] === "aerobic" && ids(H(), D({ easy: 130, strength: 0 }))[0] === "strength");
ok("intervals build up: 4 × 1, 2, 3, 4 min over eight weeks", [0, 1, 2, 4, 6, 12].map(n => M.intervals(D({ hardWeeks: n, sinceHard: 7 })).on).join() === "1,1,2,3,4,4" && M.intervals(D({ hardWeeks: 8, sinceHard: 40 })).on === 3);
ok("intervals: not in the first four weeks, not under 90 easy minutes, not twice a week, not after legs, not worn out, not injured", ids(H(), D()).includes("hard") && ![{ weeks: 3 }, { easy: 80 }, { sinceHard: 3 }, { legsToday: true }, { worn: true }, { injured: true }].some(x => ids(H(), D(x)).includes("hard")));
ok("over 45 and new to hard efforts: the line about the doctor", /doctor/.test(M.recommend(H({ regular: false }), D({ age: 50, active: 8 })).find(r => r.id === "hard").s) && !/doctor/.test(M.recommend(H(), D({ age: 50 })).find(r => r.id === "hard").s));
ok("practice done today is not asked for again today, and three days are enough", ids(H(), D({ age: 70 })).includes("balance") && !ids(H(), D({ age: 70, did: { balance: [now] } })).includes("balance") && ids(H(), D({ age: 70, did: { balance: [day(2)] } })).includes("balance") && !ids(H(), D({ age: 70, did: { balance: [day(1), day(3), day(5)] } })).includes("balance"));
ok("everything met and measured: nothing left to say", !ids(H(), D({ age: 38, hard: 20, sinceHard: 2, chair: [{ d: day(3), t: 8, seat: 43 }], balance: [{ d: day(3), l: 45, r: 45 }] })).length, ids(H(), D({ age: 38, hard: 20, sinceHard: 2, chair: [{ d: day(3), t: 8, seat: 43 }], balance: [{ d: day(3), l: 45, r: 45 }] })));
ok("a week without a log is not called a gap", !ids(H(), D({ weeks: .4, easy: 0, strength: 0 })).some(x => x === "aerobic" || x === "strength"));
ok("every recommendation has words, and no claim of years", (() => { const all = []; for (const age of [25, 45, 70]) for (const x of [{}, { easy: 0, strength: 0, waist: 110, cut: true }, { chair: [{ d: now, t: 30, seat: 43 }], balance: [{ d: now, l: 4, r: 5 }] }]) all.push(...M.recommend(H(), D({ age, ...x }))); return all.every(r => r.t && r.s && !/undefined|NaN|null|years? (of life|longer)|mortality/.test(r.t + r.s)); })());
console.log("\n" + pass + "/" + (pass + fail) + " passed"); process.exit(fail ? 1 : 0);
