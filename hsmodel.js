// The healthspan rules: health questions, markers and recommendations. Pure functions of their arguments: no page, no
// storage, no clock (the caller passes `now`), so research/healthspan.test.mjs runs them under Node in a moment.
// app.js gathers the person's data into one record `d` (see hsData there); health.js draws the results.
//
// d: { now, age, sex:"male"|"female"|null, H (cm), kg, waist (cm), trend (weight change in % a week, or null),
//      rhr:[{d,v}], bp:[{d,s,di}], runs:[{d,mins,dist,hr}], easy, hard (min a week, 4-week average), weeks (of log, 0..4),
//      strength (days a week, 4-week average), missed:[muscle groups not trained in 7 days], push (0..10, see PUSH), longest (km, the longest run of the last 30 days), active (days with exercise in
//      the last 28), hardWeeks (weeks with hard cardio in the last 12), sinceHard (days, or null), legsToday, worn, cut,
//      chair:[{d,t,seat}] (seconds until seated the fifth time; t null = not able), balance:[{d,l,r,tandem}], did:{power:[ts], balance:[ts]} (practice ticked off) }
// h: the stored answers { at, a:{question:boolean}, cleared }, or null when the questions are open

const DAY = 86400000, YEAR = 365 * DAY;

// ---------------------------------------------------------------- the health questions
// `when` limits a question to the people it is for; `sub` follows a yes to its parent
export const QUESTIONS = [
  { id: "symptoms", t: "Chest pain at rest or when you move? Or, in the last 12 months, a blackout or losing your balance from dizziness?" },
  { id: "disease", t: "A heart condition, stroke, high blood pressure, diabetes or kidney disease?" },
  { id: "lows", t: "Do you take insulin or tablets that can make your blood sugar too low?", sub: "disease" },
  { id: "other", t: "Another long-term condition, or regular medicine for one?" },
  { id: "slow", t: "Medicine that slows your heart (such as a beta-blocker), a pacemaker or atrial fibrillation?" },
  { id: "joint", t: "A bone, joint or muscle problem that exercise could make worse?" },
  { id: "preg", t: "Are you pregnant, or did you give birth in the last months?", when: d => d.sex !== "male" },
  { id: "supervised", t: "Has a doctor told you to exercise only under medical supervision?" },
  { id: "fall", t: "Have you fallen in the last 12 months?", when: d => d.age >= 65 },
  { id: "regular", t: "Have you exercised on 3 or more days a week for the last 3 months?" },
  { id: "hide", t: "Hide advice about weight and waist?", s: "Choose yes if you have had an eating disorder, or if you prefer it that way." },
];
export function asked(d, a) { return QUESTIONS.filter(q => (!q.when || q.when(d)) && (!q.sub || (a && a[q.sub] === true))); }
export function complete(d, a) { return !!a && asked(d, a).every(q => typeof a[q.id] === "boolean"); }

// ---------------------------------------------------------------- what is open to this person
// state: "age" (no age yet), "minor", "ask" (questions open, or older than a year), "symptoms", "supervised", "open"
// hard: intervals; timed: the chair and balance tests; heart: markers that read the heart rate; weight: waist and weight
// hold: no training advice at all (symptoms, supervised, or a very high blood pressure in the last two days)
// noHard: hard efforts are closed for a known reason (so not merely unanswered); needsClearance: a doctor first
export function access(h, d) {
  const a = (h && h.a) || {}, cleared = !!(h && h.cleared) && d.now - h.cleared < YEAR;   // "a doctor has cleared me", good for a year
  const slow = !!a.slow, preg = !!a.preg && d.sex !== "male", bp = pressure(d), high = !!bp && (bp.last.s > 160 || bp.last.di >= 100);
  const ill = !!(a.disease || a.other || slow || a.symptoms), regular = !!a.regular || d.active >= 12, needsClearance = ill && !cleared;
  const closed = needsClearance || preg || high, shown = { heart: !slow, weight: !a.hide && !preg };   // what the person asked to hide stays hidden, whatever the state
  const none = { hard: false, timed: false, helper: false, notes: [], ...shown, noHard: closed, needsClearance, regular, preg, hold: !!bp && bp.urgent };
  // a yes to these holds at once: without an age, with other questions open (a birthday can add one), and after the year
  if (a.symptoms && !cleared) return { ...none, state: "symptoms", hold: true };
  if (a.supervised && !cleared) return { ...none, state: "supervised", hold: true };
  if (!d.age) return { ...none, state: "age" };
  if (d.age < 18) return { ...none, state: "minor", noHard: false };
  if (!complete(d, h && h.a)) return { ...none, state: "ask" };
  if (d.now - h.at > YEAR) return { ...none, state: "ask", again: true };
  const hard = !closed && !(d.age >= 65 && !regular && !cleared), notes = [];
  if (ill && !cleared) notes.push(regular
    ? "Easy activity is fine to continue. Ask your doctor before hard efforts and timed tests."
    : "Ask your doctor before you start something new.");
  if (a.lows) notes.push("Check your glucose before, during and after exercise and carry fast sugar. Low blood sugar can come hours later. Ask your diabetes team about your doses.");
  if (preg) notes.push("In pregnancy and after birth: 150 minutes of moderate movement a week is good for most people. No new hard training, nothing with a risk of falling, and no lying flat on your back after the first three months. After a caesarean, ask your doctor or midwife when to start again.");
  if (high) notes.push("Your last blood pressure was high. No hard intervals and no timed tests until it is under control.");
  if (a.joint) notes.push("Set what hurts under Niggle or injury on the Me page, and the plan works around it.");
  return { ...none, state: "open", hard, noHard: !hard, timed: !preg && !needsClearance && !high, helper: d.age >= 65 || !!a.fall, fall: !!a.fall, joint: !!a.joint, late: d.age > 45 && !regular && !cleared, notes };
}

// ---------------------------------------------------------------- markers
// VO2max without an exercise test (HUNT study, Nes et al. 2011), in ml/kg/min. Its activity index is frequency × intensity ×
// duration, 0 to 45: how often 0/1/2/3, how hard 0 (no sweat) / 5 (sweat, out of breath) / 10 (near exhaustion), how long
// 1 or, from half an hour, 1.5. `push` is the mean of the intensity scores of the person's minutes.
export function activityIndex(perWeek, minsEach, push) { return (perWeek < .75 ? 0 : perWeek < 1.75 ? 1 : perWeek < 3.5 ? 2 : 3) * push * (minsEach < 30 ? 1 : 1.5); }
export const PUSH = { z1: 0, z2: 2.5, z3: 5, z4: 5, z5: 10 };   // our reading of the effort zones; "steady" lies between the first two answers
export function hunt(sex, age, waist, rhr, pa) {
  return sex === "female" ? 74.74 - .247 * age - .259 * waist - .114 * rhr + .198 * pa : 100.27 - .296 * age - .369 * waist - .155 * rhr + .226 * pa;
}
export const HUNT_SD = { male: 5.7, female: 5.14 };
// one run: the oxygen cost of its pace (ACSM, level ground) over the share of the heart-rate reserve it took
export function runVO2(r, age, rhr) {
  const v = r.dist * 1000 / r.mins, max = 208 - .7 * age, share = (r.hr - rhr) / (max - rhr);
  if (!(r.mins >= 10) || !(v >= 134 && v <= 350) || !(share >= .45 && share <= .95)) return null;   // ACSM's running equation starts at 134 m/min
  return 3.5 + .2 * v / share;
}
// start value and runs weighted by their precision. All runs of one person share an error (their own maximum heart rate and
// running economy differ from the formulas'), so more runs narrow the range only so far: shares of the value, from a simulation
// of those errors (heart rate maximum sd 10, economy 6%, resting pulse sd 3, drift and sensor 4 ± 4).
const SHARED = .1, EACH = .05;
export function fitness(d) {
  const rs = (d.rhr || []).filter(x => d.now - x.d < 183 * DAY), rhr = rs.length ? rs[rs.length - 1].v : null;
  if (!(d.sex === "male" || d.sex === "female") || !(d.age >= 20 && d.age <= 90)) return { need: ["sex", "age"].filter(k => !d[k]) };
  if (!d.waist || !rhr) return { need: [!d.waist && "waist", !rhr && "rhr"].filter(Boolean) };
  const start = hunt(d.sex, d.age, d.waist, rhr, activityIndex(d.perWeek || 0, d.minsEach || 0, d.push || 0)), sd0 = HUNT_SD[d.sex];
  const runs = (d.runs || []).filter(r => d.now - r.d < 84 * DAY).map(r => runVO2(r, d.age, rhr)).filter(Boolean);
  let v = start, sd = sd0;
  if (runs.length) { const m = runs.reduce((a, b) => a + b, 0) / runs.length, vr = m * m * (SHARED * SHARED + EACH * EACH / runs.length), w0 = 1 / (sd0 * sd0), w1 = 1 / vr; v = (start * w0 + m * w1) / (w0 + w1); sd = Math.sqrt(1 / (w0 + w1)); }
  const ref = reference(d.sex, d.age);
  return { v, lo: v - 1.28 * sd, hi: v + 1.28 * sd, sd, runs: runs.length, ref, z: (v - ref.m) / ref.sd };   // 1.28 sd either side: 8 in 10
}
// measured VO2max of healthy Norwegian adults (Loe et al. 2013, the study behind the equation): mean and sd at 25, 35 … 75
const REF = { male: [[54.4, 8.4], [49.1, 7.5], [47.2, 7.7], [42.6, 7.4], [39.2, 6.7], [35.3, 6.5]], female: [[43, 7.7], [40, 6.8], [38.4, 6.9], [34.4, 5.7], [31.1, 5.1], [28.3, 5.2]] };
export function reference(sex, age) {
  const T = REF[sex], x = Math.max(0, Math.min(T.length - 1, (age - 25) / 10)), i = Math.min(T.length - 2, Math.floor(x)), f = x - i;
  return { m: T[i][0] * (1 - f) + T[i + 1][0] * f, sd: T[i][1] * (1 - f) + T[i + 1][1] * f };
}

// the weekly minimum for health (WHO 2020): 150 moderate minutes, a hard minute counts double, and 2 days of strength
export const MIN_AEROBIC = 150, MIN_STRENGTH = 2;
// longestRun: in km, a tenth over the longest of the last 30 days (Schuster Brandt Frandsen et al. 2025)
export function weekly(d) { return { longestRun: d.longest ? Math.floor(d.longest * 11 + 1e-6) / 10 : null, aerobic: Math.round(d.easy + 2 * d.hard), strength: Math.round(d.strength * 10) / 10, missed: d.missed || [], weeks: d.weeks }; }

// leg power from five chair stands (Alcazar et al. 2018), in W per kg. t: seconds for five, seat: its height in cm
export function chairPower(t, H, seat) { return .9 * 9.81 * (.5 * H - seat) / 100 / (t / 5 * .5); }
export const POWER_LOW = { male: 2.5, female: 1.9 };   // from people of about 67 to 97, so nobody under 60 is judged by it
export function power(d) {
  const s = (d.chair || []).slice().sort((a, b) => a.d - b.d); if (!s.length) return null;
  const last = s[s.length - 1]; if (last.t == null) return { last, able: false, low: true, series: [] };
  const w = x => chairPower(x.t, d.H, x.seat || 43), series = d.H ? s.filter(x => x.t != null).map(w) : [], v = d.H ? w(last) : null, step = d.sex === "female" ? .33 : .42;   // smaller changes are within the test's own error
  const ch = series.length > 1 ? v - series[0] : 0; return { last, able: true, v, series, change: Math.abs(ch) < step ? 0 : ch, low: v != null && d.age >= 60 && v < (POWER_LOW[d.sex] || POWER_LOW.female) };
}

// waist to height (NICE NG246): only below a BMI of 35
export function bmi(d) { return d.kg && d.H ? d.kg / (d.H / 100) ** 2 : null; }
export function waist(d) {
  if (!d.waist || !d.H || bmi(d) >= 35) return null;
  const r = d.waist / d.H; return { r, band: r >= .6 ? "high" : r >= .5 ? "raised" : r >= .4 ? "ok" : "low" };
}

const dayOf = t => { const x = new Date(t); return x.getFullYear() * 372 + x.getMonth() * 31 + x.getDate(); };
const midnight = t => new Date(t).setHours(0, 0, 0, 0), apart = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY);   // whole calendar days, whatever the clocks do
const perDay = s => { const m = new Map(); s.forEach(x => m.set(dayOf(x.d), x)); return [...m.values()]; };   // the last reading of each day
// resting heart rate: its trend, the level that needs a doctor, and a rise over the person's own average on two mornings running
export const RHR_RISE = 8;
export function resting(d) {
  const s = perDay((d.rhr || []).slice().sort((a, b) => a.d - b.d)); if (!s.length) return null;
  const last = s[s.length - 1], recent = d.now - last.d < 183 * DAY, l3 = s.slice(-3);
  const high = recent && last.v > 100, doctor = high && l3.length === 3 && l3.every(x => x.v > 100) && last.d - l3[0].d < 14 * DAY, low = recent && last.v < 40;
  const two = s.slice(-2), base = s.slice(0, -2).filter(x => last.d - x.d < 30 * DAY), avg = base.length >= 3 ? base.reduce((a, x) => a + x.v, 0) / base.length : null;
  const up = avg != null && dayOf(d.now) === dayOf(last.d) && two.length === 2 && apart(two[0].d, last.d) === 1 && two.every(x => x.v >= avg + RHR_RISE);
  return { last, avg, high, doctor, low, up, series: s.map(x => x.v) };
}

// blood pressure at home: 135/85 or more on several days needs a doctor, 180/120 the same day. A very high reading is urgent for
// two days; after that it asks for a new one.
export function pressure(d) {
  const s = (d.bp || []).slice().sort((a, b) => a.d - b.d); if (!s.length) return null;
  const last = s[s.length - 1], days = perDay(s.filter(x => last.d - x.d < 30 * DAY)), hi = x => x.s >= 135 || x.di >= 85;
  return { last, urgent: (last.s >= 180 || last.di >= 120) && d.now - last.d < 2 * DAY, stale: (last.s >= 180 || last.di >= 120) && d.now - last.d >= 2 * DAY, high: days.length >= 3 && days.filter(hi).length * 2 > days.length, once: hi(last), series: s.map(x => x.s) };
}

// one-leg stand, eyes open, up to 45 s: the mean best time by age (Springer et al. 2007). Under 10 s on the better leg is the
// limit of Araujo et al. 2022, so the better leg counts.
export const BALANCE_MAX = 45;
export function balanceMean(age) { return age < 40 ? 45 : age < 50 ? 42 : age < 60 ? 41 : age < 70 ? 32 : age < 80 ? 21 : 9; }
export function balance(d, acc) {
  const s = (d.balance || []).slice().sort((a, b) => a.d - b.d); if (!s.length) return null;
  const last = s[s.length - 1]; if (last.tandem === false) return { last, tandem: false, low: true, doctor: true, series: [] };
  const best = x => Math.max(x.l, x.r), v = best(last), low = v < 10;
  return { last, v, mean: balanceMean(d.age), low, doctor: low && (d.age < 70 || !!(acc && acc.fall)), series: s.filter(x => x.tandem !== false).map(best) };
}

// ---------------------------------------------------------------- hard intervals, built up over about eight weeks
export const STEPS = [[1, 2], [2, 2], [3, 3], [4, 3]];   // 4 × minutes hard, minutes easy between
export function intervals(d) {
  let n = d.hardWeeks || 0; if (d.sinceHard != null && d.sinceHard > 28) n = Math.max(0, Math.min(n, 6) - 2);   // a month off: one step back
  const i = Math.min(STEPS.length - 1, Math.floor(n / 2)), [on, off] = STEPS[i]; return { step: i + 1, on, off };
}

// ---------------------------------------------------------------- recommendations
// Each: { id, t (what), s (why), act (what the button does), score }. score = gap to the target (0..1) × strength of the
// evidence (0..1) × how well it fits today (0..1). Doctor's visits come before any training.
const EV = { aerobic: 1, strength: .9, balance65: .9, waist: .6, power: .6, hard: .6, balance: .5, bp: .5, again: .3 };
const OLD = 91 * DAY;
export function recommend(h, d) {
  const acc = access(h, d), out = [], add = (id, score, t, s, act, x) => { if (score > 0) out.push({ id, score, t, s, act, ...x }); };
  // readings that need a doctor come first, whatever the answers
  const bp = pressure(d), hr = acc.heart ? resting(d) : null, b = bmi(d);
  if (bp && bp.urgent) add("bpnow", 9, "Get medical help today", "Your last blood pressure was " + bp.last.s + "/" + bp.last.di + ". Sit for five minutes and measure again. If it is still 180/120 or more, call a doctor today. With chest pain, breathlessness, weakness or trouble speaking, call emergency services.", "bp", { doctor: true });
  else if (bp && bp.stale) add("bpagain", 6, "Measure your blood pressure today", "It was " + bp.last.s + "/" + bp.last.di + " the last time. If it is 180/120 or more again, call a doctor the same day.", "bp", { doctor: true });
  else if (bp && bp.high) add("bpdoc", 5, "See a doctor about your blood pressure", "135/85 or more on most days you measured in the last month.", "bp", { doctor: true });
  if (acc.state === "minor" || acc.state === "age") return out;
  if (hr && hr.doctor) add("rhrdoc", 5, "See a doctor about your pulse", "Above 100 at rest on three days. With chest pain, breathlessness or fainting, call emergency services.", "rhr", { doctor: true });
  else if (hr && hr.high) add("rhrhigh", 3, "Measure your pulse again", "Above 100 at rest. Sit for five minutes first, and do it on three days.", "rhr", { doctor: true });
  else if (hr && hr.low) add("rhrlow", 4, "Mention your low pulse to a doctor", "Under 40 can be normal in trained people. Go promptly if you are dizzy, faint or eating little.", "rhr", { doctor: true });
  if (acc.hold) return done(out);
  if (acc.weight && b != null && b < 18.5) add("light", 4, "Talk to a doctor about your weight", "Your weight is low for your height. Eating enough protects muscle, bones and hormones.", null, { doctor: true });
  if (acc.state === "ask") { if (!out.some(x => x.doctor)) add("ask", 2, acc.again ? "Check your health answers" : "Answer a few health questions", acc.again ? "They are a year old." : "About a minute. The advice here then fits you.", "ask"); return done(out); }

  const bal = balance(d, acc), pow = power(d), enough = d.weeks >= 1, a = Math.round(d.easy + 2 * d.hard);
  if (bal && bal.doctor) add("baldoc", 4, bal.tandem === false ? "Ask a doctor for a falls check" : "Mention your balance to a doctor", bal.tandem === false ? "Ten seconds heel to toe was not possible." : "Under 10 seconds on your better leg is short for your age.", "balance", { doctor: true });
  if (pow && !pow.able) add("powdoc", 4, "Ask a doctor or physiotherapist about your legs", "Getting up without your hands was not possible. The right exercises can change that.", "chair", { doctor: true });
  if (hr && hr.up) add("easy", 1.5, "Take it easy today", "Your resting pulse is " + Math.round(hr.last.v - hr.avg) + " above your average for the second morning. Possible reasons: poor sleep, illness, alcohol, hard training. With a fever, do not train.", null);
  if (acc.needsClearance && !acc.regular) { add("clear", 2, "Check with your doctor first", "Take your plan along. Then tell me here that it is fine.", "ask", { doctor: true }); return done(out); }

  if (enough && a < MIN_AEROBIC) { const step = Math.max(10, Math.round(a * .2 / 5) * 5), next = Math.max(a + 5, Math.min(MIN_AEROBIC, a + step));
    add("aerobic", (1 - a / MIN_AEROBIC) * EV.aerobic, "Move " + (next - a) + " minutes more this week", (a ? "About " + a + " minutes a week lately" : "No cardio in your log lately") + ". The minimum for health is " + MIN_AEROBIC + ". Brisk walking counts.", "easy", { mins: next - a }); }
  if (enough && d.strength < MIN_STRENGTH - .25) add("strength", (1 - d.strength / MIN_STRENGTH) * EV.strength * (d.worn ? .5 : 1), "Add a 20-minute strength session", "About " + Math.round(d.strength * 10) / 10 + " strength days a week lately. The minimum for health is " + MIN_STRENGTH + ".", "short");
  // practice that is ticked off by hand: its days in the last week, none asked for twice on one day
  const did = k => perDay(((d.did || {})[k] || []).map(t => ({ d: t })).filter(x => d.now - x.d < 7 * DAY)), prac = (id, score, want, t, s) => { const n = did(id), today = n.some(x => dayOf(x.d) === dayOf(d.now));
    if (!today && n.length < want) add(id, score * (1 - .5 * n.length / want), t, s + " " + (n.length ? n.length + " of " + want + " days done in the last week." : want + " days a week."), "did"); };
  if (!acc.preg) {
    if (acc.timed && pow && pow.able && pow.low) prac("power", .7 * EV.power * (acc.joint ? .4 : 1), 2, "Practise standing up", "2 sets of 6 from a chair, without your hands, as long as nothing hurts. After four weeks, hold a light weight.");
    else if (acc.hard && d.age >= 60 && !d.worn && !acc.joint && !d.injured) prac("power", .35 * EV.power, 2, "Train your legs for speed", "3 sets of 8 squats, up fast and down in two to three seconds, with a weight you could lift 15 times.");   // the trials are with people over 60
    if (d.age >= 65) prac("balance", (bal && !bal.low ? .35 : .7) * EV.balance65, 3, "Train your balance", "By a counter: stand on one leg, walk heel to toe, step sideways. Ten minutes at first, later up to half an hour.");
    else if (bal && bal.low) prac("balance", .7 * EV.balance, 3, "Train your balance", "Stand on one leg by a counter, a minute per leg. Hold on until you no longer need to.");
  }
  if (acc.hard && a >= 90 && d.weeks >= 4 && (d.sinceHard == null || d.sinceHard >= 7) && !d.worn && !d.legsToday && !(hr && hr.up) && !d.injured) { const i = intervals(d);
    add("hard", (d.sinceHard == null || d.sinceHard > 14 ? .6 : .35) * EV.hard * Math.min(1, a / MIN_AEROBIC) ** 3, "Try 4 × " + i.on + " min hard", "With " + i.off + " min easy between, 10 min to warm up and 5 to cool down. Once a week is plenty, away from heavy leg days. Log the " + 4 * i.on + " hard minutes as hard." + (acc.late ? " You are over 45 and new to hard efforts, so ask a doctor first." : ""), "hard", { mins: 4 * i.on }); }
  const w = acc.weight ? waist(d) : null;
  if (w && (w.band === "raised" || w.band === "high") && !(b != null && b < 20)) { const cut = d.cut && !(d.trend != null && d.trend < -1);
    add("waist", Math.min(1, .3 + (w.r - .5) * 7) * EV.waist, "Bring your waist under half your height", "That is " + Math.floor(d.H / 2) + " cm for you; it was " + Math.round(d.waist) + ". Keep lifting and add easy minutes." + (d.trend != null && d.trend < -1 ? " You are losing more than 1% a week, so eat a little more." : cut ? " Eat a little less, " + (d.age >= 65 ? "after asking a doctor or dietitian." : "and keep the protein high.") : ""), "waist"); }
  if (d.age >= 40 && !bp) add("bp", .5 * EV.bp, "Know your blood pressure", "From 40, have it checked at least every five years. High pressure has no symptoms.", "bp");
  // a marker that was never measured, or not for three months
  const stale = s => !s || !s.last || d.now - s.last.d > OLD, was = s => (s ? "The last time is over three months ago." : "It takes two minutes.");
  if (acc.timed && !acc.joint && !d.injured && !d.legsToday && stale(pow)) add("chair", (pow ? .5 : .8) * EV.again, "Test your leg power", was(pow), "chair");
  if (acc.timed && !d.injured && d.age >= 40 && stale(bal)) add("baltest", (d.age >= 60 ? .9 : .5) * EV.again, "Test your balance", was(bal), "balance");
  return done(out);
}
const done = out => out.sort((x, y) => y.score - x.score);
