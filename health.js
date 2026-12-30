// The Healthspan page: what would help most, the markers with their tests, and the health questions. Loaded when it is
// first opened. The rules live in hsmodel.js; this file only draws them and saves what the person enters.
import * as M from "./hsmodel.js";
import {
  acquireWake, beep, confirmAsk, esc, health, hsAct, hsBtn, hsData, hsSave, mDate, mSeries, openMeasure, releaseWake,
  saveMeasure, sparkline, srcLi, toast
} from "./app.js";
import { $, settings, sset, timer } from "./sync.js";

const STOP = "<b>Stop at once</b> with chest pain, dizziness or unusual breathlessness. Call emergency services (112 or 999) if chest pain does not go away, spreads to the arm, neck, jaw, stomach or back, or comes with sweating, sickness, light-headedness or breathlessness, or if you faint. If it passed, see a doctor before you exercise again.";
const SMALL = "General information for fitness and wellbeing. Yalla makes no diagnosis and does not check your blood pressure or pulse for illness: ask a doctor about your readings. Your answers, tests and blood pressure stay on this phone and in your own backup file.";
// the same words for every person and every reading (see pressure() in hsmodel.js)
const BP_ALL = "<b>For everybody:</b> at home, 135/85 or more counts as high, and a doctor should look at it. Above 180/120, wait a few minutes and measure again. If it is still that high, contact a doctor the same day. With chest or back pain, breathlessness, numbness, weakness, a change in vision or trouble speaking, call emergency services (112 or 999) at once. From 40, have it checked at least every five years.";
const PULSE_ALL = "<b>For everybody:</b> most adults have 60 to 100 beats a minute at rest, and very fit people often fewer. See a doctor if your pulse is fast, slow or uneven again and again, above all when you feel faint, dizzy or tired. With chest pain, breathlessness or fainting, call emergency services (112 or 999).";
const r1 = x => Math.round(x * 10) / 10, sec = x => r1(x) + " s", plur = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const btn = (k, l, cls) => '<button class="btn ' + (cls || "tinted sm") + '" type="button" data-hs="' + k + '">' + l + "</button>";
const p = t => '<p class="msum-cap">' + t + "</p>";

let view = null, draft = null, T = null;   // view: null (the page), "ask", "chair", "balance"; draft: open answers; T: the test under way

export function refresh() { if (!view && $("sheetHealth").classList.contains("show") && !$("healthBody").contains(document.activeElement?.closest("input"))) draw(); }   // readings changed elsewhere (never under the person's fingers)
export function showHealth(v) {
  stopClock(); T = null; draft = null;
  const acc = M.access((health || {}).q, hsData());
  if (v === "ask" && acc.state !== "age" && acc.state !== "minor") return go("ask");
  if ((v === "chair" || v === "balance") && acc.timed) return startTest(v);
  go(null); const el = v && $("healthBody").querySelector('[data-m="' + v + '"]');
  if (el) { el.open = true; setTimeout(() => el.scrollIntoView({ block: "center" }), 60); }
}
function go(v) { view = v; if (v !== "chair" && v !== "balance") { stopClock(); T = null; } draw(); $("healthBody").scrollTop = 0; }
function draw() {
  const box = $("healthBody"), open = [...box.querySelectorAll("details[open]")].map(x => x.dataset.m);
  box.innerHTML = view === "ask" ? askHTML() : view ? testHTML() : pageHTML();
  if (!view) open.forEach(m => { const x = box.querySelector('[data-m="' + m + '"]'); if (x) x.open = true; });
}

// ---------------------------------------------------------------- the page
function pageHTML() {
  const d = hsData(), h = (health || {}).q || null, acc = M.access(h, d), R = M.recommend(h, d), st = acc.state;
  const bpFirst = (acc.hold ? R.map(x => recHTML(x, true)).join("") : "") + (acc.hold || (d.bp || []).length ? bpHTML(d) : "");   // a reading can always be corrected, also without an age
  if (st === "age") return lead("Stay strong for longer", "The advice here depends on your age.") + '<div class="row"><input id="hsAge" type="number" inputmode="numeric" placeholder="Age" aria-label="Age in years">' + btn("age", "Save", "sm") + "</div>" + bpFirst + p(SMALL);
  if (st === "minor") return lead("An hour of movement a day", "That is the guideline for your age, with muscle and bone work on three days a week. The markers on this page are for adults.") + sources(["who20"]) + bpFirst;
  let o = "";
  const again = '<div class="hsrow">' + btn("cleared", st === "supervised" ? "They agreed to it" : "A doctor has cleared me") + btn("ask", "Change my answers", "plain sm") + "</div>";
  if (acc.hold) o += R.map(x => recHTML(x, true)).join("") + (st !== "symptoms" && st !== "supervised" ? "" : (st === "symptoms"
    ? lead("Please see a doctor before you exercise again", "You told me about chest pain, a blackout or losing your balance from dizziness. Until then there is no training advice here.") + p(STOP)
    : lead("Ask your care team first", "You told me to exercise only under medical supervision. Show them your plan; they know what is safe for you.")) + again);
  else {
    const [a, ...more] = R;
    o += a ? '<div class="ed-label">Would help you most</div>' + recHTML(a, true) : lead("All minimums met", "Strength, movement and your markers are where they should be. Keep going.");
    if (more.length) o += '<div class="ed-label">After that</div><div class="group">' + more.slice(0, 3).map(x => recHTML(x)).join("") + "</div>";
    if (acc.needsClearance) o += '<div class="hsrow">' + btn("cleared", "My doctor has cleared me for hard exercise") + "</div>";
    if (acc.notes.length) o += '<div class="msum">' + acc.notes.map(p).join("") + "</div>";
  }
  o += '<div class="ed-label">Your markers</div>' + (acc.hold ? "" : weekHTML(d, acc) + (acc.heart ? fitHTML(d) : "") + (st === "ask" || acc.preg ? "" : powerHTML(d, acc) + balHTML(d, acc)) + (acc.weight ? waistHTML(d) : "")) + bpHTML(d) + (acc.heart ? rhrHTML(d) : "");
  if (h) o += '<button class="mrow" type="button" data-hs="ask"><span class="mrow-ic" aria-hidden="true"></span><span>Your health answers, ' + mDate(h.at) + '</span><span class="injchev">›</span></button>';
  return o + research() + p(SMALL);
}
const lead = (t, s) => '<div class="sheetlead"><div class="lh">' + t + '</div><div class="lc">' + s + "</div></div>";
function recHTML(r, big) {
  const b = hsBtn(r);
  return (big ? '<div class="group">' : "") + '<div class="pad hstep"><p><b>' + esc(r.t) + "</b><small>" + esc(r.s) + "</small></p>" + (b ? '<button class="btn tinted sm" type="button" data-rec="' + r.id + '">' + b + "</button>" : "") + (r.id === "hard" ? '<small class="hsstop">' + STOP + "</small>" : "") + "</div>" + (big ? "</div>" : "");
}
// one marker: a row that opens to what it means, its trend and how to measure it
function marker(id, label, val, sub, body, series) {
  return '<details class="msite" data-m="' + id + '"><summary><span class="mk">' + label + '<small class="mhowl">' + sub + '</small></span><span class="mv">' + (val || "<small>add</small>") + '</span><span class="injchev"></span></summary><div class="mbody">' + (series && series.length > 1 ? '<div class="hsspark">' + sparkline(series.slice(-12), "var(--accent)") + "</div>" : "") + body + "</div></details>";
}
function weekHTML(d, acc) {
  const w = M.weekly(d); if (d.weeks < 1) return marker("week", "Weekly minimum", null, "After a week of logging", p("150 minutes of moderate movement and two days of strength a week, for all major muscle groups. Hard minutes count double."));
  const hit = w.aerobic >= M.MIN_AEROBIC && d.strength >= M.MIN_STRENGTH - .25;
  return marker("week", "Weekly minimum", hit ? "met" : w.aerobic + " <small>of 150 min</small>", "Average of the last " + (d.weeks >= 3.9 ? "four weeks" : plur(Math.max(1, Math.round(d.weeks)), "week")),
    '<div class="hsbars">' + bar("Active minutes", w.aerobic, M.MIN_AEROBIC) + bar("Strength days", w.strength, M.MIN_STRENGTH) + "</div>" + (w.missed.length ? p("Not trained in the last seven days: <b>" + w.missed.join(", ") + "</b>.") : "") + (w.longestRun && !acc.noHard && !acc.needsClearance ? p("Your next longest run: up to <b>" + w.longestRun + " km</b>, a tenth over the longest of the last month. Bigger jumps were linked with more injuries.") : "") + p("Hard minutes count double. This is the floor for health; your own training goals sit above it. Up to 300 minutes bring more.") + sources(["who20", "runspike25"]));
}
const bar = (l, v, t) => '<div class="hbar"><span>' + l + '</span><i><b style="width:' + Math.min(100, Math.round(v / t * 100)) + '%"></b></i><em>' + v + " / " + t + "</em></div>";
function fitHTML(d) {
  const f = M.fitness(d);
  if (f.need) return d.age < 20 ? "" : marker("fit", "Fitness (VO₂max)", null, "Needs " + f.need.map(x => ({ sex: "your sex in the profile", age: "your age", waist: "your waist", rhr: "your resting pulse" })[x]).join(" and "), p("Estimated without a test, from your age, waist, resting pulse and activity.") + (f.need.includes("waist") ? btn("waist", "Measure waist") : f.need.includes("rhr") ? btn("rhr", "Enter resting pulse") : ""));
  const who = (d.sex === "female" ? "women" : "men") + " of " + d.age, place = f.z > 1 ? "well above average" : f.z > .5 ? "above average" : f.z > -.5 ? "about average" : f.z > -1 ? "below average" : "well below average";
  return marker("fit", "Fitness (VO₂max)", "about " + Math.round(f.v), place[0].toUpperCase() + place.slice(1) + " for " + who,
    p("Most likely between <b>" + Math.round(f.lo) + " and " + Math.round(f.hi) + "</b> ml of oxygen per kg and minute. The average of healthy Norwegian " + who + " is about " + Math.round(f.ref.m) + ".") +
    p(f.runs ? "From your profile and " + plur(f.runs, "run") + " with distance and heart rate in the last 12 weeks." : "From your profile only. Log runs of ten minutes or more with distance and heart rate, and the range gets narrower.") + p("Eight in ten people with your numbers lie in that range. A lab test with a breathing mask is the exact way.") + sources(["nes11", "loe13", "acsmIntensity11"]));
}
function powerHTML(d, acc) {
  const w = M.power(d), test = acc.timed ? btn("chair", w ? "Test again" : "Test now") : p("Ask your doctor before this test.");
  if (!w) return marker("chair", "Leg power", null, "Five times up from a chair", p("How fast you get up from a chair shows how much power your legs have. Power fades earlier than strength and keeps you independent.") + test);
  return marker("chair", "Leg power", !w.able ? "see a doctor" : w.v ? r1(w.v) + " <small>W/kg</small>" : sec(w.last.t), !w.able ? "Standing up without hands was not possible" : sec(w.last.t) + " for five, " + mDate(w.last.d),
    p(!w.able ? "A doctor or physiotherapist can find out why and give you the right exercises." : w.low ? "Low for your age group. Practice helps at any age." : d.age >= 60 ? "In the range where daily life stays easy." : "Your own trend counts here: the limits in research come from people over 60. Among adults in Latin America the middle value falls from " + (d.sex === "female" ? "4.5 in the twenties to 2.4" : "5.2 in the twenties to 2.8") + " in the seventies.") + (w.series.length > 1 ? p(w.change ? "<b>" + (w.change > 0 ? "Up " : "Down ") + r1(Math.abs(w.change)) + "</b> since your first test." : "Steady since your first test. Small differences are within the error of the test.") : "") + test + sources(["alcazar18", "baltasar21", "ottoyanez26"]), w.series);
}
function balHTML(d, acc) {
  const b = M.balance(d, acc), test = acc.timed ? btn("balance", b ? "Test again" : "Test now") : p("Ask your doctor before this test.");
  if (!b) return marker("balance", "Balance", null, "One leg, eyes open", p("Good balance prevents falls, which are a main reason why older people lose their independence.") + test);
  return marker("balance", "Balance", b.tandem === false ? "see a doctor" : (b.v >= M.BALANCE_MAX ? "45 s" : sec(b.v)), b.tandem === false ? "Heel to toe was not possible" : "Better leg, " + mDate(b.last.d),
    (b.tandem === false ? p("Ask your doctor for a falls check.") : p("Left " + sec(b.last.l) + ", right " + sec(b.last.r) + ". People of your age hold it for about " + b.mean + " s on average.")) + test + sources(["springer07", "araujo22"]), b.series);
}
function waistHTML(d) {
  const w = M.waist(d); if (M.bmi(d) >= 35) return "";
  return marker("waist", "Waist to height", w ? w.r.toFixed(2) : null, w ? ({ high: "0.6 or more: high risk", raised: "Half your height or more: raised risk", ok: "Under half your height", low: "Under 0.4: slim" })[w.band] : "Keep it under half your height",
    p("Belly fat says more about your heart than your weight does. The aim is under half your height" + (d.H ? ", <b>" + Math.floor(d.H / 2) + " cm</b> for you" : "") + ".") + (w && w.band === "low" ? p("There is no reason to lose weight.") : "") + (d.H ? btn("waist", "Measure") : p("Add your height in Settings.")) + sources(["niceWHtR"]), mSeries("waist").map(x => x.v));
}
function bpHTML(d) {
  const b = M.pressure(d);
  return marker("bp", "Blood pressure", b ? b.last.s + "/" + b.last.di : null, b ? mDate(b.last.d) : "Optional",
    p(BP_ALL) + p("To measure, sit for five minutes, back supported, feet flat, cuff on the bare upper arm at heart height.") +
    '<div class="row"><input id="hsSys" type="number" inputmode="numeric" placeholder="Upper" aria-label="Upper value (systolic)"><input id="hsDia" type="number" inputmode="numeric" placeholder="Lower" aria-label="Lower value (diastolic)">' + btn("bpsave", "Save", "sm") + "</div>" + list(d.bp, x => x.s + "/" + x.di, "bpdel") + sources(["nhsBP", "ahaBP"]), b && b.series);
}
function rhrHTML(d) {
  const r = M.resting(d);
  return marker("rhr", "Resting pulse", r ? Math.round(r.last.v) + " <small>bpm</small>" : null, r ? (r.avg != null ? "Your average is " + Math.round(r.avg) + ", " : "") + mDate(r.last.d) : "On waking, before you get up",
    p(PULSE_ALL) + p("Count your pulse for 30 seconds on waking and double it. It usually falls as the heart gets fitter, and it can rise with poor sleep, illness, alcohol or hard training. With a fever, do not train.") +
    '<div class="row"><input id="hsRhr" type="number" inputmode="numeric" placeholder="bpm" aria-label="Resting pulse in beats per minute">' + btn("rhrsave", "Save", "sm") + "</div>" + sources(["bhfPulse", "zhang16"]), r && r.series);
}
const list = (a, f, k) => (a && a.length ? '<div class="mhist">' + a.slice(-6).reverse().map(x => '<div class="mh"><span>' + mDate(x.d) + "</span><span>" + f(x) + '</span><button class="mdel" type="button" data-hs="' + k + '" data-d="' + x.d + '" aria-label="Delete this entry">✕</button></div>').join("") + "</div>" : "");
const sources = ks => { const li = ks.map(srcLi).filter(x => !/undefined/.test(x)).join(""); return li ? '<details class="hssrc"><summary>Source' + (ks.length > 1 ? "s" : "") + "</summary><ul>" + li + "</ul></details>" : ""; };

// what large studies found, away from anybody's own numbers
const FINDINGS = [
  ["Fitness: each step of 3.5 in VO₂max (one MET) is linked with 11 to 17% lower mortality.", "lang24"],
  ["Meeting both weekly minimums is linked with about 40% lower mortality than meeting neither.", "zhao20"],
  ["Strength training: the link with lower mortality is strongest at about 30 to 60 minutes a week. What more does is unclear.", "momma"],
  ["Leg power: over 65, low power in the chair stand was linked with higher mortality.", "garcia26"],
  ["Balance: people of 51 to 75 who could not stand on one leg for ten seconds died more often in the seven years after.", "araujo22"],
  ["Waist: above half your height, mortality rises with waist size.", "jayedi20"],
  ["Resting pulse: each 10 beats more are linked with 9% higher mortality.", "zhang16"],
  ["In trials with people over 60, balance and functional exercise reduced the number of falls by 24%.", "sherrington19"],
  ["In trials, hard intervals of 4 × 4 minutes raised VO₂max by about 7% in eight weeks.", "helgerud07"],
];
function research() {
  return '<details class="msite" data-m="why"><summary><span class="mk">What the research says<small class="mhowl">Findings about large groups of people</small></span><span class="mv"></span><span class="injchev"></span></summary><div class="mbody">'
    + FINDINGS.map(([t, k]) => p(t) + sources([k])).join("") + p("Seven hours of sleep or more, not smoking and sitting less count as well. “Linked” means that both were seen together; it does not prove that one causes the other.") + sources(["sleep15"]) + "</div></details>";
}

// ---------------------------------------------------------------- the questions
function askHTML() {
  const d = hsData(), h = (health || {}).q; if (!draft) draft = { ...((h && h.a) || {}) };
  const q = M.asked(d, draft), left = q.filter(x => typeof draft[x.id] !== "boolean").length;
  return lead("A few health questions", "They decide which advice and tests are right for you. Ask your doctor when you are unsure.") +
    q.map(x => '<div class="hsq" role="group" aria-label="' + esc(x.t) + '"><p>' + esc(x.t) + (x.s ? "<small>" + esc(x.s) + "</small>" : "") + '</p><div class="seg">' + [[true, "Yes"], [false, "No"]].map(([v, l]) => '<button type="button" class="s' + (draft[x.id] === v ? " active" : "") + '" data-q="' + x.id + '" data-v="' + (v ? 1 : "") + '" aria-pressed="' + (draft[x.id] === v) + '">' + l + "</button>").join("") + "</div></div>").join("") +
    '<button class="btn wide" type="button" data-hs="asksave"' + (left ? " disabled" : "") + ">" + (left ? plur(left, "answer") + " to go" : "Save") + "</button>" + '<div class="hsrow">' + btn("back", "Not now", "plain sm") + (h ? btn("askdel", "Delete my answers", "plain sm") : "") + "</div>" + p(SMALL);
}
async function saveAnswers() {
  const d = hsData(), a = {}; M.asked(d, draft).forEach(q => a[q.id] = draft[q.id]); if (!M.complete(d, a)) return;
  await hsSave({ q: { at: Date.now(), a, cleared: null } }); draft = null;   // new answers: an old clearance no longer covers them
  if (a.joint) toast("Set what hurts under Niggle or injury on Me, and your plan works around it.", true);
  go(null);
}

// ---------------------------------------------------------------- the two tests
// T: { kind, step: "how" | "hands" | "tandem" | "ready" | "count" | "run" | "rest" | "result", leg, tries, got }
const CHAIR = 43; let iv = 0;
function stopClock() { if (iv) { clearInterval(iv); iv = 0; if (!timer.running) releaseWake(); } }
function startTest(kind) { T = { kind, step: "how", tries: [], l: [], r: [], leg: "l", seat: ((health || {}).chair || []).slice(-1)[0]?.seat || CHAIR }; go(kind); }
function testHTML() {
  const d = hsData(), acc = M.access((health || {}).q, d), chair = T.kind === "chair", back = '<div class="hsrow">' + btn("back", "Cancel", "plain sm") + "</div>", helper = acc.helper ? "<li><b>Have someone stand beside you.</b></li>" : "";
  if (T.step === "how") return lead(chair ? "Five times up from a chair" : "Standing on one leg", "About three minutes. Do it rested, " + (chair ? "never after leg training." : "with shoes and socks off.")) + "<ol class=\"hsol\">" + (chair
    ? "<li>A firm chair without armrests, its back against a wall. Shoes on.</li>" + helper + "<li>Sit in the middle, feet flat. Hold the phone flat on your chest, arms crossed.</li><li>At the beep, stand up fully and sit down again, five times, as fast as you safely can.</li><li>Tap the screen when you sit down for the fifth time.</li>"
    : "<li>Barefoot in a corner or beside a kitchen counter, so you can catch yourself.</li>" + helper + "<li>Eyes open, look at a point on the wall. Arms at your sides, the phone in one hand.</li><li>At the beep, lift one foot and hold it behind the other calf. Tap the screen when it touches the floor, your standing foot moves or you hold on.</li><li>45 seconds is the most.</li>") + "</ol>" +
    (chair ? '<div class="setrowi hsseat"><label for="hsSeat">Height of the seat</label><input id="hsSeat" type="number" inputmode="decimal" value="' + T.seat + '"><span>cm</span></div>' : "") + '<p class="msum-cap hsstop">' + STOP + "</p>" + btn("next", "I am ready", "wide") + back;
  if (T.step === "hands") return lead("First, one slow stand", "Arms crossed, without using your hands. Did it work, without pain?") + '<div class="hsrow">' + btn("handsyes", "Yes", "sm") + btn("handsno", "No") + "</div>" + back;
  if (T.step === "tandem") return lead("First, heel to toe", "Hold the counter, put one foot right in front of the other, then let go. Could you stand like that for ten seconds?") + '<div class="hsrow">' + btn("tanyes", "Yes", "sm") + btn("tanno", "No") + "</div>" + back;
  if (T.step === "ready") { const n = T.tries.length, legs = T.leg === "l" ? "left" : "right";
    return lead(chair ? (n === 0 ? "A practice round" : "Try " + n + " of 2") : "Stand on your " + legs + " leg", chair ? (n === 0 ? "It does not count." : n === 2 ? "Rest for two minutes first." : "This one counts.") : "Try " + (T[T.leg].length + 1) + " of 2. The better one counts.") + btn("start", "Start", "wide") + back; }
  if (T.step === "count" || T.step === "run") return '<button class="hsclock" type="button" data-hs="tap"><b id="hsTime">' + (T.step === "count" ? T.left : "0.0") + "</b><span>" + (T.step === "count" ? "Get ready" : chair ? "Tap when you sit down for the fifth time" : "Tap when your foot touches the floor") + "</span></button>";
  const best = chair ? Math.min(...T.tries.slice(1)) : 0;
  return chair ? lead(sec(best) + " for five", d.H ? r1(M.chairPower(best, d.H, T.seat)) + " watts per kg of body weight." : "Add your height in Settings for your power.") + btn("save", "Save", "wide") + back
    : lead("Left " + sec(Math.max(...T.l)) + ", right " + sec(Math.max(...T.r)), "The better leg counts for the result, and both are kept.") + btn("save", "Save", "wide") + back;
}
function begin() {
  T.step = "count"; T.left = 3; T.at = Date.now(); draw(); acquireWake(); let next = Date.now() + 1000, t0 = 0;
  iv = setInterval(() => {
    if (!$("sheetHealth").classList.contains("show") || !T) { stopClock(); T = null; view = null; return; }   // the sheet was closed
    const now = Date.now();
    if (T.step === "count") { if (now < next) return; T.left--; next += 1000; if (T.left > 0) { $("hsTime").textContent = T.left; return; } beep(); T.step = "run"; T.t0 = t0 = now; draw(); return; }
    const s = (now - t0) / 1000; $("hsTime").textContent = s.toFixed(1);
    if (T.kind === "balance" && s >= M.BALANCE_MAX) { beep(); tap(M.BALANCE_MAX); } else if (s > 120) tap();
  }, 50);
}
function tap(full) {
  if (Date.now() - T.at < 500) return;   // the second half of a double tap on Start
  if (T.step === "count") { stopClock(); T.step = "ready"; return draw(); }   // a tap before the beep: start over
  const s = full || Math.min((Date.now() - T.t0) / 1000, T.kind === "balance" ? M.BALANCE_MAX : 999); if (T.kind === "chair" && s < 3) return;   // nobody stands up five times in three seconds: a slip of the thumb
  stopClock();
  if (T.kind === "chair") { T.tries.push(s); T.step = T.tries.length === 3 ? "result" : "ready"; }
  else { const a = T[T.leg]; a.push(s); if (a.length === 2 || s >= M.BALANCE_MAX) { if (T.leg === "l") { T.leg = "r"; T.step = "ready"; } else T.step = "result"; } else T.step = "ready"; }
  draw();
}
async function saveTest(x) { const k = T.kind; await hsSave({ [k]: (((health || {})[k]) || []).concat({ d: Date.now(), ...x }).slice(-60) }); go(null); toast("Saved."); }

// ---------------------------------------------------------------- taps
const num = id => parseFloat(String(($(id) || {}).value || "").replace(",", "."));
const ACT = {
  back: () => { draft = null; go(null); }, ask: () => go("ask"), asksave: saveAnswers,
  askdel: () => confirmAsk("Delete your health answers? The advice that depends on them goes away.", "Delete", async () => { await hsSave({ q: null }); draft = null; go(null); }),
  cleared: () => confirmAsk("Has a doctor who knows your health cleared you for hard exercise? This holds for a year, or until something changes.", "Yes, cleared", async () => { await hsSave({ q: { ...health.q, cleared: Date.now() } }); go(null); }, "safe"),
  age: async () => { const a = num("hsAge"); if (!(a >= 12 && a <= 100)) return toast("Enter your age in years."); settings.age = Math.round(a); await sset("settings", settings); await hsSave({}); go(null); },
  waist: () => openMeasure("waist"), rhr: () => { const x = $("healthBody").querySelector('[data-m="rhr"]'); if (x) { x.open = true; x.scrollIntoView({ block: "center" }); } },
  chair: () => startTest("chair"), balance: () => startTest("balance"),
  bpsave: async () => { const s = Math.round(num("hsSys")), di = Math.round(num("hsDia")); if (!(s >= 70 && s <= 260 && di >= 40 && di <= 160 && s > di)) return toast("Check the two values: the upper one is the larger."); await hsSave({ bp: ((health || {}).bp || []).concat({ d: Date.now(), s, di }).slice(-200) }); draw(); },
  bpdel: async b => { await hsSave({ bp: health.bp.filter(x => x.d !== +b.dataset.d) }); draw(); },
  rhrsave: async () => { if (await saveMeasure("rhr", num("hsRhr"))) { await hsSave({}); draw(); } },
  next: () => { const helper = M.access((health || {}).q, hsData()).helper; if (T.kind === "chair") { const s = num("hsSeat"); if (!(s >= 35 && s <= 60)) return toast("The seat should be between 35 and 60 cm high."); T.seat = s; T.step = "hands"; } else T.step = helper ? "tandem" : "ready"; draw(); },
  handsyes: () => { T.step = "ready"; draw(); }, handsno: () => saveTest({ t: null, seat: T.seat }),
  tanyes: () => { T.step = "ready"; draw(); }, tanno: () => saveTest({ l: 0, r: 0, tandem: false }),
  start: begin, tap: () => tap(),
  save: () => saveTest(T.kind === "chair" ? { t: r1(Math.min(...T.tries.slice(1))), seat: T.seat } : { l: r1(Math.max(...T.l)), r: r1(Math.max(...T.r)) }),
};
$("healthBody").addEventListener("click", e => {
  const q = e.target.closest("[data-q]"); if (q) { draft[q.dataset.q] = !!q.dataset.v; const y = $("healthBody").scrollTop; draw(); $("healthBody").scrollTop = y; return; }
  const r = e.target.closest("[data-rec]"); if (r) { const x = M.recommend((health || {}).q, hsData()).find(y => y.id === r.dataset.rec); if (!x) draw(); else { hsAct(x); if (x.act === "did") draw(); } return; }
  const b = e.target.closest("[data-hs]"); if (b && !b.disabled) ACT[b.dataset.hs](b);
});
