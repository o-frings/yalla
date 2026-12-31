// Yalla: the exercise data (default plans, the exercise catalogue, muscles, difficulty, mistakes, ratings). Loaded first.
import { bwNow, equipLevel } from "./app.js";
// the muscle groups, in display order (data: the sections and the maps use it)
// ================= muscle volume =================
const MGROUPS=["Chest","Lats","Upper Back","Lower Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Forearms","Quads","Adductors","Hamstrings","Glutes","Glute Med","Calves","Core","Neck"];

// ================= default plan =================
const DEFAULT_PLANS = [
{
  id:"ex-fullbody", name:"Short & Intense", level:"all levels", daysPerWeek:3,
  workouts:[
    {name:"Full Body A", sub:"Squat-led, ~30 min", rotate:true, ex:[
      {n:"Back Squat", t:"2 × 5–8", s:2},
      {n:"Barbell Bench Press", t:"2 × 6–10", s:2},
      {n:"Seated Row", t:"2 × 8–12", s:2, ss:"a"},
      {n:"Lateral Raise", t:"2 × 12–15", s:2, ss:"a"}]},
    {name:"Full Body B", sub:"Hinge-led, ~30 min", rotate:true, ex:[
      {n:"Romanian Deadlift", t:"2 × 6–10", s:2},
      {n:"Overhead Press", t:"2 × 6–10", s:2},
      {n:"Lat Pulldown", t:"2 × 8–12", s:2, ss:"a"},
      {n:"Triceps Pushdown", t:"2 × 10–15", s:2, ss:"a"}]},
    {name:"Full Body C", sub:"Machine-led, ~30 min", rotate:true, ex:[
      {n:"Leg Press", t:"2 × 8–12", s:2},
      {n:"Incline DB Press", t:"2 × 8–12", s:2},
      {n:"One-Arm DB Row", t:"2 × 8–12", s:2, ss:"a"},
      {n:"Incline DB Curl", t:"2 × 10–12", s:2, ss:"a"}]},
    {name:"Home", sub:"No gym — bodyweight, ~25 min", rotate:false, ex:[
      {n:"Bulgarian Split Squat", t:"2 × 10–12", s:2},
      {n:"Push-Ups", t:"2 × max", s:2},
      {n:"Inverted / Backpack Row", t:"2 × 8–12", s:2, ss:"a"},
      {n:"Pike Push-Ups", t:"2 × 6–12", s:2, ss:"a"},
      {n:"Plank", t:"2 × 30–45s", s:2}]},
  ]
},
{
  id:"ex-upperlower", name:"Upper / Lower", level:"intermediate", daysPerWeek:4,
  workouts:[
    {name:"Upper A", sub:"Strength-leaning push & pull", rotate:true, ex:[
      {n:"Barbell Bench Press", t:"3 × 6–10", s:3},
      {n:"Bent-Over Row", t:"3 × 6–10", s:3},
      {n:"Overhead Press", t:"3 × 8–12", s:3},
      {n:"Lateral Raise", t:"3 × 12–20", s:3, ss:"a"},
      {n:"Incline DB Curl", t:"3 × 8–12", s:3, ss:"a"}]},
    {name:"Lower A", sub:"Squat focus", rotate:true, ex:[
      {n:"Back Squat", t:"3 × 6–10", s:3},
      {n:"Romanian Deadlift", t:"3 × 8–12", s:3},
      {n:"Leg Press", t:"3 × 10–15", s:3},
      {n:"Standing Calf Raise", t:"3 × 8–12", s:3}]},
    {name:"Upper B", sub:"Higher-rep push & pull", rotate:true, ex:[
      {n:"Weighted Pull-Up", t:"3 × 6–10", s:3},
      {n:"Incline DB Press", t:"3 × 8–12", s:3},
      {n:"Seated Row", t:"3 × 8–12", s:3},
      {n:"Face Pulls", t:"3 × 15–20", s:3, ss:"a"},
      {n:"Triceps Pushdown", t:"3 × 10–15", s:3, ss:"a"}]},
    {name:"Lower B", sub:"Hinge focus", rotate:true, ex:[
      {n:"Front Squat", t:"3 × 6–10", s:3},
      {n:"Seated Leg Curl", t:"3 × 10–15", s:3},
      {n:"Walking Lunge", t:"3 × 10–12", s:3},
      {n:"Standing Calf Raise", t:"3 × 8–12", s:3}]},
  ]
},
{
  id:"ex-ppl", name:"Push · Pull · Legs", level:"advanced", daysPerWeek:6,
  workouts:[
    {name:"Push A", sub:"Chest, shoulders & triceps", rotate:true, ex:[
      {n:"Barbell Bench Press", t:"3 × 6–10", s:3},
      {n:"Overhead Press", t:"3 × 6–10", s:3},
      {n:"Incline DB Press", t:"3 × 8–12", s:3},
      {n:"Lateral Raise", t:"3 × 12–20", s:3, ss:"a"},
      {n:"Overhead Triceps Extension", t:"3 × 10–15", s:3, ss:"a"}]},
    {name:"Pull A", sub:"Back, rear delts & biceps", rotate:true, ex:[
      {n:"Weighted Pull-Up", t:"3 × 6–10", s:3},
      {n:"Bent-Over Row", t:"3 × 6–10", s:3},
      {n:"Face Pulls", t:"3 × 15–20", s:3, ss:"b"},
      {n:"Incline DB Curl", t:"3 × 8–12", s:3, ss:"b"},
      {n:"Hammer Curl", t:"3 × 10–12", s:3}]},
    {name:"Legs A", sub:"Quads, hamstrings & calves", rotate:true, ex:[
      {n:"Back Squat", t:"3 × 5–8", s:3},
      {n:"Romanian Deadlift", t:"3 × 6–10", s:3},
      {n:"Leg Press", t:"3 × 10–15", s:3},
      {n:"Seated Leg Curl", t:"3 × 10–15", s:3, ss:"c"},
      {n:"Standing Calf Raise", t:"4 × 8–12", s:4, ss:"c"}]},
    {name:"Push B", sub:"Volume-leaning push", rotate:true, ex:[
      {n:"Weighted Dip", t:"3 × 6–10", s:3},
      {n:"Seated DB Press", t:"3 × 8–12", s:3},
      {n:"Cable Fly", t:"3 × 10–15", s:3},
      {n:"Lateral Raise", t:"3 × 12–20", s:3, ss:"a"},
      {n:"Triceps Pushdown", t:"3 × 10–15", s:3, ss:"a"}]},
    {name:"Pull B", sub:"Volume-leaning pull", rotate:true, ex:[
      {n:"Lat Pulldown", t:"3 × 8–12", s:3},
      {n:"Chest-Supported Row", t:"3 × 8–12", s:3},
      {n:"Rear Delt Fly", t:"3 × 12–15", s:3, ss:"b"},
      {n:"Preacher Curl", t:"3 × 8–12", s:3, ss:"b"},
      {n:"Hammer Curl", t:"3 × 10–12", s:3}]},
    {name:"Legs B", sub:"Hinge & single-leg", rotate:true, ex:[
      {n:"Front Squat", t:"3 × 6–10", s:3},
      {n:"Hip Thrust", t:"3 × 8–12", s:3},
      {n:"Bulgarian Split Squat", t:"3 × 8–10", s:3},
      {n:"Leg Extension", t:"3 × 12–15", s:3, ss:"c"},
      {n:"Standing Calf Raise", t:"4 × 8–12", s:4, ss:"c"}]},
  ]
},
{
  id:"beginner-glp", name:"Glutes, Legs & Posture", level:"beginner", daysPerWeek:3,
  workouts:[
    {name:"Day 1", sub:"Glutes & hamstrings", rotate:true, ex:[
      {n:"Hip Thrust", t:"3 × 10–15", s:3},
      {n:"Goblet Squat", t:"3 × 8–12", s:3},
      {n:"Seated Leg Curl", t:"3 × 10–15", s:3},
      {n:"Cable Pull-Through", t:"2 × 12–15", s:2}]},
    {name:"Day 2", sub:"Quads & posture", rotate:true, ex:[
      {n:"Leg Press", t:"3 × 10–15", s:3},
      {n:"Reverse Lunge", t:"2 × 10–12", s:2},
      {n:"Face Pulls", t:"3 × 15–20", s:3},
      {n:"Band Pull-Aparts", t:"2 × 15–20", s:2}]},
    {name:"Day 3", sub:"Legs & core", rotate:true, ex:[
      {n:"Goblet Squat", t:"3 × 8–12", s:3},
      {n:"Glute Bridge", t:"3 × 12–20", s:3},
      {n:"Leg Extension", t:"3 × 12–15", s:3},
      {n:"Plank", t:"3 × 30–45s", s:3}]},
    {name:"Home", sub:"Bodyweight & posture — no gym", rotate:false, ex:[
      {n:"Glute Bridge", t:"3 × 15–20", s:3},
      {n:"Reverse Lunge", t:"3 × 10–12", s:3},
      {n:"Prone Y-Raise", t:"3 × 12–15", s:3},
      {n:"Wall Slides", t:"2 × 10–12", s:2},
      {n:"Chin Tucks", t:"2 × 10 (slow)", s:2},
      {n:"Plank", t:"3 × 30–45s", s:3}]},
  ]
},
{
  id:"ex-min6", name:"Minimalist 6-Day", level:"advanced", daysPerWeek:6,
  workouts:[
    {name:"Push A", sub:"Heavy press, ~30 min", rotate:true, ex:[
      {n:"Barbell Bench Press", t:"2 × 5–8", s:2},
      {n:"Overhead Press", t:"2 × 6–10", s:2},
      {n:"Lateral Raise", t:"2 × 12–20", s:2, ss:"a"},
      {n:"Triceps Pushdown", t:"2 × 10–15", s:2, ss:"a"}]},
    {name:"Pull A", sub:"Heavy pull, ~30 min", rotate:true, ex:[
      {n:"Weighted Pull-Up", t:"2 × 5–8", s:2},
      {n:"Bent-Over Row", t:"2 × 6–10", s:2},
      {n:"Face Pulls", t:"2 × 15–20", s:2, ss:"b"},
      {n:"Incline DB Curl", t:"2 × 8–12", s:2, ss:"b"}]},
    {name:"Legs A", sub:"Squat focus, ~30 min", rotate:true, ex:[
      {n:"Back Squat", t:"2 × 5–8", s:2},
      {n:"Romanian Deadlift", t:"2 × 6–10", s:2},
      {n:"Standing Calf Raise", t:"2 × 8–12", s:2, ss:"c"},
      {n:"Hanging Leg Raise", t:"2 × 10–15", s:2, ss:"c"}]},
    {name:"Push B", sub:"Volume press, ~30 min", rotate:true, ex:[
      {n:"Weighted Dip", t:"2 × 6–10", s:2},
      {n:"Seated DB Press", t:"2 × 8–12", s:2},
      {n:"Cable Fly", t:"2 × 10–15", s:2, ss:"a"},
      {n:"Overhead Triceps Extension", t:"2 × 10–15", s:2, ss:"a"}]},
    {name:"Pull B", sub:"Volume pull, ~30 min", rotate:true, ex:[
      {n:"Lat Pulldown", t:"2 × 8–12", s:2},
      {n:"Chest-Supported Row", t:"2 × 8–12", s:2},
      {n:"Rear Delt Fly", t:"2 × 12–15", s:2, ss:"b"},
      {n:"Hammer Curl", t:"2 × 10–12", s:2, ss:"b"}]},
    {name:"Legs B", sub:"Hinge & single-leg, ~30 min", rotate:true, ex:[
      {n:"Front Squat", t:"2 × 5–8", s:2},
      {n:"Hip Thrust", t:"2 × 8–12", s:2},
      {n:"Leg Extension", t:"2 × 12–15", s:2, ss:"c"},
      {n:"Seated Leg Curl", t:"2 × 12–15", s:2, ss:"c"}]},
    {name:"Home", sub:"No gym — bodyweight, ~25 min", rotate:false, ex:[
      {n:"Pike Push-Ups", t:"2 × 6–12", s:2},
      {n:"Inverted / Backpack Row", t:"2 × 8–12", s:2, ss:"a"},
      {n:"Bulgarian Split Squat", t:"2 × 10–12", s:2, ss:"a"},
      {n:"Prone Y-Raise", t:"2 × 12–15", s:2},
      {n:"Hollow Hold (sec)", t:"2 × 30–45s", s:2}]},
  ]
}
];
// ===== cross-gym detection =====
// The same machine at two gyms reads differently: different stack numbering, lever arms and pulley
// ratios. Mixing those numbers into one strength trend makes the trend meaningless, so sessions that
// look like a different building get detected and (once the lifter confirms) kept out of the modelling.
const GYM_RATIO   = 1.30;         // >30% apart in e1RM → candidate, two-sided (r>1.3 || r<1/1.3)
const GYM_REPGAP  = 4;            // ignore a pair whose top-set reps differ by more than this
const GYM_QUORUM  = 2;            // ≥2 in-scope lifts in a session must agree in sign (1 lift = a typo)
const GYM_CTRL    = 0.12;         // deload veto: if free weights also moved ≥12%, it's you, not the gym
const GYM_BASEN   = 3;            // prior same-gym entries needed before a lift can be judged
const GYM_STALE   = 60*86400000;  // a lift untouched this long carries detraining, not a venue change
const GYM_SESSGAP = 4*3600000;    // entries more than 4h apart belong to different sessions
const DELOAD_AT = 24;
const ICON={
  plus:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
  chat:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  minus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 12h7"/></svg>',
  swap:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l3 3-3 3M19 7H9M8 20l-3-3 3-3M5 17h10"/></svg>',
  flame:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12"/></svg>',
  pencil:'<svg class="pen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  sort:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  bell:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  key:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.85 12.15 20 3M16 7l3 3M13.5 9.5l2.5 2.5"/></svg>',
  chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="M7 14l3-3 3 2 4-6"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M8 5.5v13l11-6.5z"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11.5v4.5"/><path d="M12 8h.01"/></svg>',
  warn:'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  heartF:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 20.7l-1.5-1.35C5.4 14.75 2 11.7 2 7.95 2 5.2 4.2 3 6.95 3c1.55 0 3.05.72 4.05 1.87l1 1.15 1-1.15C14 3.72 15.5 3 17.05 3 19.8 3 22 5.2 22 7.95c0 3.75-3.4 6.8-8.5 11.4z"/></svg>',
  heartE:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 20.7l-1.5-1.35C5.4 14.75 2 11.7 2 7.95 2 5.2 4.2 3 6.95 3c1.55 0 3.05.72 4.05 1.87l1 1.15 1-1.15C14 3.72 15.5 3 17.05 3 19.8 3 22 5.2 22 7.95c0 3.75-3.4 6.8-8.5 11.4z"/></svg>',
  starF:'<svg class="star" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.95 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z"/></svg>',
  starH:'<svg class="star" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="hg"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.95 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z" fill="url(#hg)" stroke="currentColor" stroke-width="1"/></svg>',
  starE:'<svg class="star" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.95 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z"/></svg>',
};
const EQUIP={
  free:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6M7 7.5v9M17 7.5v9M20 9v6M7 12h10"/></svg>',
  machine:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="5" height="16" rx="1"/><path d="M6 8h5M6 12h5M6 16h5"/><path d="M14 12h4"/></svg>',
  cable:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="2.2"/><path d="M12 8.2v5.5"/><path d="M9.5 13.7h5l-1 4.6h-3z"/></svg>',
  body:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5.4" r="2.2"/><path d="M12 7.6v6.2M12 10l-4 2.4M12 10l4 2.4M12 13.8l-3 4.8M12 13.8l3 4.8"/></svg>',
  kb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 8a3 3 0 0 1 6 0"/><path d="M8.2 8.6a6 6 0 1 0 7.6 0"/></svg>',
};

const MCOLOR={ Chest:"#ff6b6b", Back:"#4dabf7", Shoulders:"#f59f00", Biceps:"#9775fa", Triceps:"#ff8787",
  Quads:"#20c997", Hamstrings:"#51cf66", Glutes:"#f783ac", "Glute Med":"#e64980", Calves:"#74c0fc", Core:"#ffd43b", Other:"#adb5bd",
  "Front Delts":"#f59f00", "Side Delts":"#ffa94d", "Rear Delts":"#e8590c", Neck:"#15aabf",
  // detailed back split + new auxiliary groups (Back kept above as a legacy alias for old data / cardio chips)
  Lats:"#4dabf7", "Upper Back":"#3b8fd9", "Lower Back":"#1f6fb2", Forearms:"#b197fc", Adductors:"#38d9a9" };
function muscleFor(name){
  if(MUSCLES[name]) return MUSCLES[name];
  const n=String(name).toLowerCase();
  if(/hip dip/.test(n)) return ["Core"];
  if(/upright row|high pull/.test(n)) return ["Side Delts","Upper Back"];
  if(/face pull|rear|reverse fl(y|ies)|reverse pec|band pull|bent.?over lateral|prone y/.test(n)) return ["Rear Delts","Upper Back"];
  if(/wrist curl|forearm/.test(n)) return ["Forearms"];
  if(/adduction|adductor|cossack|copenhagen/.test(n)) return ["Adductors"];
  if(/\brows?\b|shrug|bench pull|rack pull/.test(n)) return ["Upper Back","Lats","Biceps"];
  if(/pulldown|pull.?up|chin.?up|\blat\b|pull.?over/.test(n)) return ["Lats","Biceps"];
  if(/bench|chest|\bpec\b|push.?up|\bdips?\b|fly|flies/.test(n)) return ["Chest","Triceps"];
  if(/calf|calves/.test(n)) return ["Calves"];
  if(/leg curl|hamstring|nordic/.test(n)) return ["Hamstrings"];
  // hip abduction / lateral-hip work → upper (side) glutes = gluteus medius, distinct from the main glute max
  if(/abduction|clamshell|monster walk|lateral band walk|banded side step|side.?lying leg|glute med|hip abductor|fire.?hydrant/.test(n)) return ["Glute Med"];
  if(/deadlift|\brdl\b|romanian|good morning|hip thrust|glute|bridge|hinge/.test(n)) return ["Glutes","Hamstrings"];
  if(/squat|leg press|lunge|step.?up|thruster|leg extension|\bquad/.test(n)) return ["Quads","Glutes"];
  if(/curl/.test(n)) return ["Biceps"];
  if(/tricep|pushdown|skull|close.?grip/.test(n)) return ["Triceps"];
  if(/lateral raise|side delt|upright row/.test(n)) return ["Side Delts"];
  if(/press|front raise|shoulder|delt|\bohp\b|military|overhead|pike|handstand/.test(n)) return ["Front Delts","Triceps"];
  if(/\b(clean|snatch|swing)(s|es)?\b/.test(n)) return ["Glutes","Hamstrings"];
  if(/crunch|plank|\babs?\b|leg raise|hollow|core|sit.?up|woodchop|pallof|dead bug|twist|rotation|oblique|\bchop\b|landmine rotation|mountain climber|flutter|bird dog|v-?up/.test(n)) return ["Core"];
  return ["Other"];
}
function equipFor(name){
  if(EX_EQUIP[name]) return EX_EQUIP[name];   // set per exercise where the keywords below would misread the name
  const n=String(name).toLowerCase();
  if(/kettlebell|\bkb\b|turkish get-?up|goblet/.test(n)) return {key:"kb",label:"Kettlebell"};
  // Named gear beats the keyword lists below — "Machine Dip" matched \bdip\b and came out a bodyweight
  // movement charging the full bodyweight. Plate-loaded kit the keywords can't infer is named here too.
  if(/\bmachine\b|\bsmith\b|iso-?lateral|pendulum squat|v-?squat|rotary torso|low row|hip adduction|seated calf/.test(n)) return {key:"machine",label:"Machine"};
  if(/push.?up|pull.?up|chin.?up|\bdips?\b|plank|hollow|hanging|inverted|pike|sit.?up|dead bug|burpee|pistol|nordic|handstand|chair dip|bodyweight|leg.?raise|knee raise|flutter|toes.?to.?bar|v-?up|bicycle crunch|reverse crunch|russian twist|captain|\bl-?sit\b|dead hang|step.?up|bridge|prone|superman|wall slide|wall angel|wall sit|scapular|chin.?tuck|bird.?dog|snow.?angel|cat.?cow|backpack|towel row|glute.?ham|clamshell/.test(n)) return {key:"body",label:"Bodyweight"};
  if(/cable|pulldown|pushdown|pull-through|kickback|face.?pull|rope|crossover|abduction|woodchop|pallof|\bband(ed)?\b/.test(n)) return {key:"cable",label:"Cable / band"};
  if(/machine|leg press|leg curl|leg extension|pec.?deck|hack|smith|seated row|lat pulldown|ab.?machine|reverse pec|hyperextension|belt squat/.test(n)) return {key:"machine",label:"Machine"};
  return {key:"free",label:"Free weights"};
}
// Lifts whose logged weight is a property of the MACHINE, not the lifter. Plate-loaded frames (Smith,
// belt/pendulum/V-squat) are loaded in real kilograms and read the same everywhere, so they sit with the
// free weights. Bands have no comparable numeric load. Bodyweight is excluded because e.w is ADDED load
// only — and an Assisted Pull-Up's e.w is a counterweight, where a bigger number means weaker.
function gymVariable(name){
  const n=String(name).toLowerCase();
  if(isTimed(name) || isBW(name)) return false;
  if(/\bsmith\b|belt squat|pendulum squat|v-?squat|\bband(ed)?\b|monster walk|pallof|woodchop|\bsled\b/.test(n)) return false;   // a sled is loaded in real plates
  const k=equipFor(name).key;
  return k==="machine" || k==="cable";
}
// The control group: barbells and dumbbells weigh the same everywhere, so if THEY moved too it's a
// deload or a bad day, not a different gym.
function gymControl(name){ return equipFor(name).key==="free" && !isTimed(name) && !isBW(name); }
function gymOf(e){ return (e && e.gy!=null) ? e.gy : 0; }   // absent = the primary gym, so nothing migrates
function listWords(a){ return a.length<2?(a[0]||""):a.slice(0,-1).join(", ")+" and "+a[a.length-1]; }
// extended catalogue — muscle mapping for items the keyword fallback can't place cleanly
// Extension of the catalogue above. Nothing here may repeat a key from the MUSCLES literal — a repeat
// silently overwrites it, which is how "Good Morning" lost its lower-back credit and "Superman" its glutes.
// newer additions — incline barbell press, a reverse plank, extra core moves & isometric holds
// Rotational / anti-rotation core work (transverse-plane training) — recommended at least once a week.
// Covers true rotation (woodchop, twist, throw) and anti-rotation (Pallof, windmill) — both train the
// obliques/core to resist or produce trunk rotation, which straight-plane crunches/planks miss.
const ROTATIONAL=/woodchop|wood chop|landmine rotation|cable rotation|rotational throw|russian twist|pallof|windmill|windshield/i;
function isRotational(name){ return ROTATIONAL.test(String(name||"")); }
// ---- kettlebell catalogue ----
// Ballistics (swing/snatch/clean/high-pull) are power/conditioning moves — high-rep or timed, never heavy/low-rep.
// Grinds (squat/press/RDL/row/lunge/get-up) behave like any weighted move. KB_BALLISTIC gates the first group out
// of strength / "intensity" days; KB_POOL drives the dedicated Kettlebell-only mode. See buildPlan.
// ballistic / explosive KB moves — power & conditioning, kept off heavy strength/"intensity" days
const KB_BALLISTIC=/kettlebell swing|kb swing|snatch|kettlebell clean|kb clean|high pull/;
function explainFor(name){
  if(EXPLAIN[name]) return EXPLAIN[name];
  const g=muscleFor(name).filter(x=>x!=="Other");
  const why = g.length ? "Targets your "+listWords(g.map(x=>x.toLowerCase()))+". A solid pick — keep the reps clean and add a little each time."
                       : "Train it through a full range with control, and add a little each session.";
  return { why, cues:["Move through a full range of motion.","Control the weight on the way down.","Leave 1–2 reps in reserve, then build over time."] };
}
// ---- technical difficulty (1–5) + common mistakes ----
function difficultyFor(name){
  if(DIFF[name]!=null) return DIFF[name];
  const n=name.toLowerCase();
  if(/snatch|clean|jerk|muscle-up|pistol|turkish|nordic/.test(n)) return 5;
  if(/deadlift|\brdl\b|romanian|good morning|front squat|overhead press|\bohp\b|push press|barbell row|bent.?over|landmine press/.test(n)) return 4;
  if(/squat|bench|pull.?up|chin.?up|\bdip\b|hip thrust|lunge|split squat|bulgarian|\brow\b|handstand|pike/.test(n)) return 3;
  if(/curl|extension|raise|pushdown|\bfly\b|crossover|pec deck|machine|cable|leg press|leg curl|calf|crunch|plank|pull.?through|abduction|kickback|bridge/.test(n)) return 2;
  return 3;
}
const DIFF_LABEL=["","Beginner-friendly","Easy to learn","Moderate technique","Technical — practise it","Very technical"];
function dontsFor(name){
  if(DONTS[name]) return DONTS[name];
  if(difficultyFor(name)>=4) return ["Keep the spine neutral and braced throughout.","Control the weight — form beats ego here.","End the set when technique starts to break."];
  return [];
}
// ---- hypertrophy rating (1–5) ----
// An evidence-informed heuristic, not a measured value. Weighs: loaded stretch at long
// muscle length, full range of motion, and how easily load can be added near failure.
// (Equipment type — free weight vs machine — barely affects growth when volume matches.)
// the registry's h ratings; anything unrated falls back to these defaults by movement type
function hScore(name){
  if(HSCORE[name]) return {s:HSCORE[name][0], why:HSCORE[name][1]};
  const eq=equipFor(name).key;
  if(eq==="body") return {s:3, why:"Convenient bodyweight work; load is capped, so chase reps, tempo and range."};
  if(eq==="cable") return {s:3.5, why:"Constant-tension isolation you can dial in and progress."};
  if(eq==="kb") return {s:3.5, why:"Versatile kettlebell work; load caps out at the bell, so progress with reps, tempo and range."};
  return {s:3.5, why:"A solid hypertrophy choice — train it through a full range with a loaded stretch and add load over time."};
}
function starHTML(s){
  let h=''; for(let i=1;i<=5;i++){ h+= s>=i ? ICON.starF : (s>=i-0.5 ? ICON.starH : ICON.starE); } return h;
}
function scoreTag(name){ const s=hScore(name).s; return '<span class="scoretag" title="Hypertrophy rating '+s+'/5">'+ICON.starF+s+'</span>'; }
// venue: where you'd do the exercise — Gym (loaded), Park (bar/structure bodyweight), Home (floor/band)
// bodyweight-capable movements — performable home, park and gym, so they show in every venue filter
const VENUE_HOME=["Push-Ups","Pike Push-Ups","Walking Lunge","Reverse Lunge","Sissy Squat","Single-Leg RDL","Single-Leg Calf Raise","Standing Calf Raise","Bulgarian Split Squat","Glute Kickback","Lying Leg Raise","Superman","Bird Dog","Dead Bug","Side Plank","Bicycle Crunch","Reverse Crunch","Russian Twist","Mountain Climbers","Glute Bridge","Single-Leg Glute Bridge","Step-Up","Inverted / Backpack Row","Backpack Bent-Over Row","Towel Row","Chair Dips","Bench Dip","Clamshell"];
// bodyweight movements that still need gym apparatus (a GHD, a captain's chair, an ab wheel station)
const VENUE_GYM=["Glute-Ham Raise","Nordic Curl","Captain's Chair Raise"];
// (the catalogue was extended in Nov 2026 after a sweep of three open databases, free-exercise-db, wger and ExerciseDB,
// for common movements it lacked)
const EQ_LABEL={ free:"Free weights", machine:"Machine", cable:"Cable / band", body:"Bodyweight", kb:"Kettlebell" };
// ---- the exercise registry: one record per exercise, the one place its facts live. The tables the rest of the app
// reads (MUSCLES, ALTS, LIBRARY, EXPLAIN, DIFF, DONTS, MORE_CUES, HSCORE, EX_EQUIP, EX_VENUE, EX_TIMED, EX_BWF, EX_HOLDF)
// are built from it just below. Fields: n name; m muscle groups, the primary first (a secondary group counts as half a
// set); lib listed in the exercise picker; alts same-muscle alternatives offered by Swap; d technical difficulty 1–5; h
// hypertrophy rating [1–5, why], an evidence-informed heuristic, not a measured value, weighing loaded stretch at long
// muscle length, full range of motion, and how easily load can be added near failure (equipment type barely matters when
// volume matches); x what it is and c form cues (the info sheet); more further cues; no common mistakes. Only where the
// name-based rules would get it wrong: e equipment (free, machine, cable, body, kb), v venue, t logged in seconds (true)
// or reps (false), bw share of bodyweight moved per rep, hf share of bodyweight held in a timed set. An exercise's figure
// lives with the figures (FIG's OF table in fig.js); tests/coverage.mjs checks that every exercise named anywhere has one.
// Records are grouped by primary muscle. ----
const EX=[
  // Chest
  {n:"Archer Push-Up",m:["Chest", "Triceps", "Front Delts"],e:"body",bw:0.8,lib:1,d:3,h:[3.5, "Most of the load on one arm: a step toward the one-arm push-up."],x:"A wide push-up lowering toward one hand while the other arm straightens out to the side.",c:["Hands very wide, fingers turned out.", "Lower toward one hand, the other arm straight.", "Alternate sides each rep or each set."]},
  {n:"Barbell Bench Press",m:["Chest", "Triceps", "Front Delts"],d:3,h:[4, "Heavy, loadable press with a good chest stretch at the bottom."],x:"The benchmark upper-body press — chest, front delts and triceps, and the clearest measure of pushing strength.",c:["Shoulder blades pulled back and down, feet planted.", "Lower the bar to your lower chest with control.", "Drive up and slightly back toward your face."],no:["Don’t flare the elbows to 90° — tuck them slightly.", "Don’t bounce the bar off the chest.", "Don’t lift your hips off the bench."],alts:["Dumbbell Bench Press", "Machine Chest Press", "Weighted Dip"]},
  {n:"Barbell Floor Press",m:["Chest", "Triceps", "Front Delts"],e:"free",lib:1,d:3,h:[3, "The floor cuts the range short: great for lockout strength, lighter on the stretch."],x:"A bench press lying on the floor; the floor stops the elbows, so the triceps finish the lift.",c:["Lie under the bar in a rack, knees bent.", "Lower until the upper arms touch the floor, and pause.", "Press to lockout."]},
  {n:"Cable Chest Press",m:["Chest", "Triceps", "Front Delts"],lib:1,h:[3.5, "A press rather than a fly, but the cable holds tension through lockout where a bar doesn't."]},
  {n:"Cable Crossover",m:["Chest"],lib:1,h:[3.5, "Smooth constant-tension chest isolation; pick a setting that loads the stretch."],alts:["Cable Fly", "High-to-Low Cable Fly", "Low-to-High Cable Fly"]},
  {n:"Cable Fly",m:["Chest"],lib:1,d:2,h:[3.5, "Constant tension across the range, though less deep stretch under load than dumbbells."],alts:["Low-to-High Cable Fly", "High-to-Low Cable Fly", "Cable Crossover"]},
  {n:"Chest Press",m:["Chest", "Triceps", "Front Delts"],e:"machine",h:[4, "Stable pressing you can push close to failure safely."],alts:["Dumbbell Bench Press", "Push-Ups", "Incline Press"]},
  {n:"Decline Bench Press",m:["Chest", "Triceps"],lib:1},
  {n:"Decline Cable Fly",m:["Chest"],lib:1,h:[3.5, "Decline bench between the cables — lower pec, with tension held at the top where dumbbells lose it."],alts:["High-to-Low Cable Fly", "Decline Dumbbell Fly", "Cable Crossover"]},
  {n:"Decline Dumbbell Fly",m:["Chest"],lib:1,h:[3.5, "The lower-pec angle of the dumbbell fly family; tension drops off near the top."]},
  {n:"Decline Machine Press",m:["Chest", "Triceps"],lib:1,h:[3.5, "Lower-pec emphasis with the shoulder in a friendly position."]},
  {n:"Decline Push-Ups",m:["Chest", "Triceps", "Front Delts"],lib:1,x:"A push-up with the feet on a bench: more of your weight on the arms and more work for the upper chest.",c:["Feet on the bench, hands under the shoulders.", "Lower the chest to just off the floor.", "Press up, hips in line with the shoulders."],no:["Don’t let the hips sag.", "Don’t drop the head toward the floor."]},
  {n:"Deficit Push-Up",m:["Chest", "Triceps", "Front Delts"],e:"body",lib:1,d:2,h:[3.5, "Hands on blocks lets the chest sink past the hands: a bigger stretch than the floor gives."],x:"Push-ups with the hands raised on blocks or handles.",c:["Hands on stable blocks or push-up bars.", "Lower until your chest passes your hands.", "Keep the body straight."]},
  {n:"Dip",m:["Chest", "Triceps", "Front Delts"],lib:1,h:[4.5, "One of the best chest-and-triceps builders going — deep stretch, easy to load with a belt."],x:"Lower and raise yourself between parallel bars: chest, triceps and front delts under your full bodyweight.",c:["Start with locked arms, shoulders down.", "Lower until the upper arms are about parallel.", "Press back up to locked arms."],no:["Don’t sink so deep that the shoulders drop below the elbows.", "Don’t shrug the shoulders up to the ears.", "Don’t swing the legs for momentum."]},
  {n:"Dumbbell Bench Press",m:["Chest", "Triceps", "Front Delts"],lib:1,x:"A bench press with a dumbbell in each hand: each arm works on its own and the weights can go a little deeper than a bar.",c:["Shoulder blades back and down, feet planted.", "Lower the dumbbells beside your chest.", "Press up until they nearly meet over your shoulders."],no:["Don’t let the dumbbells drift out over your face.", "Don’t clank the dumbbells together at the top.", "Don’t lift your hips off the bench."]},
  {n:"Dumbbell Floor Press",m:["Chest", "Triceps"],lib:1,h:[3.5, "Bench pressing with the range cut at the floor — kind on the shoulder, lighter on the stretch."]},
  {n:"Dumbbell Fly",m:["Chest"],lib:1,h:[4, "Loads the chest through a deep stretch at the bottom — a strong isolation choice."]},
  {n:"Dumbbell Hex Press",m:["Chest", "Triceps"],e:"free",lib:1,d:2,h:[3, "Squeezing the dumbbells together loads the inner chest; the stretch is short."],x:"A dumbbell press with the bells squeezed together the whole time.",c:["Press the dumbbells hard into each other.", "Lower to the chest keeping them touching.", "Press up without letting them part."]},
  {n:"Flat Bench Cable Fly",m:["Chest"],lib:1,h:[4, "A dumbbell fly's path with the cable's even tension; the loaded stretch stays loaded at the bottom."],alts:["Dumbbell Fly", "Cable Fly", "Pec Deck"]},
  {n:"High-to-Low Cable Fly",m:["Chest"],lib:1,h:[4, "Cables set high, hands finishing at the hips — the sternal (lower) pec through a long arc."],alts:["Decline Cable Fly", "Cable Crossover", "Cable Fly"]},
  {n:"Incline Barbell Press",m:["Chest", "Front Delts", "Triceps"],lib:1,d:3,h:[4, "Heavy, loadable upper-chest press with a good stretch at the bottom."],x:"A heavy, loadable press tilted to bias the upper chest and front delts — the upper-chest equivalent of the flat bench.",c:["Set the bench to about 30°; higher shifts work to the shoulders.", "Lower the bar to your upper chest, elbows tucked ~45°.", "Drive up and slightly back over the shoulders."]},
  {n:"Incline Bench Press",m:["Chest", "Front Delts", "Triceps"],lib:1,x:"A bench press on a bench raised about 30°, which shifts the work toward the upper chest and front delts.",c:["Bench at about 30°, shoulder blades back.", "Lower the bar to the top of your chest.", "Press straight up over your shoulders."],no:["Don’t set the bench so steep that it turns into a shoulder press.", "Don’t bounce the bar off the chest.", "Don’t lift your hips off the bench."]},
  {n:"Incline Cable Fly",m:["Chest"],lib:1,h:[4, "The same upper-pec angle lying back on a bench, but the load peaks at the bottom stretch and the bench takes your torso out of it — so you can go heavier and nearer failure."],alts:["Low-to-High Cable Fly", "Incline Dumbbell Fly", "Cable Fly"]},
  {n:"Incline DB Press",m:["Chest", "Front Delts", "Triceps"],lib:1,x:"An incline press with dumbbells: upper chest and front delts, each arm on its own.",c:["Bench at about 30°, feet planted.", "Lower the dumbbells beside your upper chest.", "Press up over your shoulders."],no:["Don’t set the bench so steep that it turns into a shoulder press.", "Don’t let the dumbbells drift out over your face.", "Don’t lift your hips off the bench."]},
  {n:"Incline Dumbbell Fly",m:["Chest"],lib:1,h:[4, "Stretches the upper chest under load; great isolation for the clavicular fibres."]},
  {n:"Incline Machine Press",m:["Chest", "Front Delts", "Triceps"],lib:1,h:[4, "Upper-chest pressing on a fixed path — easy to push to failure without a spotter."]},
  {n:"Incline Push-Ups",m:["Chest", "Triceps"],lib:1,x:"A push-up with the hands on a bench or box: less of your weight on the arms, so it is easier than on the floor.",c:["Hands on the bench edge, body straight.", "Lower your chest to the edge.", "Press back to straight arms."],no:["Don’t let the hips sag.", "Don’t stop halfway down."]},
  {n:"Iso-Lateral Chest Press",m:["Chest", "Triceps", "Front Delts"],lib:1,h:[4.5, "One arm at a time, so the stronger side can't carry the set; plate-loaded and deeply loadable."]},
  {n:"Kettlebell Floor Press",m:["Chest", "Triceps"],lib:1,d:3,h:[3, "Triceps and chest pressing; the floor cuts the stretch short."],alts:["Dumbbell Bench Press", "Push-Ups", "Machine Chest Press"]},
  {n:"Knee Push-Up",m:["Chest", "Triceps", "Front Delts"],e:"body",bw:0.5,lib:1,d:1,h:[2.5, "The way in to push-ups: move to full push-ups once you clear 15–20."],x:"A push-up from the knees, which takes roughly a quarter off the load.",c:["Knees down, hips in line with the shoulders.", "Lower your chest to a fist's height off the floor.", "Press back up to straight arms."],no:["Don’t let the hips sag or pike up.", "Don’t stop halfway down."]},
  {n:"Low-to-High Cable Fly",m:["Chest"],lib:1,h:[3.5, "Standing, hips to collarbone. Upper pec, with the load hardest at the top where the hands meet — and your torso bracing against it."],alts:["Incline Cable Fly", "Cable Fly", "Cable Crossover"]},
  {n:"Machine Chest Fly",m:["Chest"],lib:1,d:1,h:[3.5, "Same movement as the pec deck — stable, easy-to-progress chest isolation."]},
  {n:"Machine Chest Press",m:["Chest", "Triceps", "Front Delts"],lib:1},
  {n:"Pec Deck",m:["Chest"],lib:1,d:1,h:[3.5, "Stable, easy-to-progress chest isolation; limited stretch versus free-weight flyes."]},
  {n:"Push-Ups",m:["Chest", "Triceps", "Front Delts"],lib:1,h:[3, "Great anywhere — load is capped, so add reps, tempo or elevate the feet."],x:"Bodyweight pressing for chest and triceps — scalable anywhere.",c:["Straight line head to heels, glutes tight.", "Lower the chest to just off the floor.", "Press up and slightly together."],no:["Don’t let the hips sag.", "Don’t flare the elbows straight out to the sides.", "Don’t stop halfway down."],alts:["Incline Push-Ups", "Decline Push-Ups", "Diamond Push-Ups"]},
  {n:"Reverse-Grip Bench Press",m:["Chest", "Triceps", "Front Delts"],e:"free",lib:1,d:4,h:[3.5, "Underhand pressing that favours the upper chest and is easy on the shoulders."],x:"A bench press with an underhand grip.",c:["Underhand grip, a little wider than the shoulders.", "Lower to the lower chest, elbows tucked.", "Use a spotter: the grip is less secure."],no:["Don’t use a thumbless grip.", "Don’t go heavy without a spotter."]},
  {n:"Ring Push-Up",m:["Chest", "Triceps", "Front Delts"],e:"body",v:"Park",lib:1,d:3,h:[3.5, "Rings (or TRX straps) let you sink deeper than the floor allows, with a stability challenge."],x:"Push-ups on gymnastic rings or suspension straps.",c:["Rings a few centimetres off the floor.", "Lower until the hands are beside your chest.", "Turn the rings out slightly at the top."]},
  {n:"Seated Cable Fly",m:["Chest"],lib:1,h:[3.5, "Seated and braced, which takes the torso out of it — easy to take close to failure."]},
  {n:"Single-Arm Cable Fly",m:["Chest"],lib:1,h:[3.5, "One side at a time through a longer arc across the body, so the stronger pec can't take over."],alts:["Cable Fly", "Cable Crossover", "Seated Cable Fly"]},
  {n:"Smith Machine Bench Press",m:["Chest", "Triceps", "Front Delts"],lib:1,h:[4, "A fixed bar path — slightly less stabiliser work, but you can chase failure safely alone."]},
  {n:"Smith Machine Incline Press",m:["Chest", "Front Delts", "Triceps"],lib:1,h:[4, "Upper chest with a guided bar; the easiest incline press to take to the last rep."]},
  {n:"Svend Press",m:["Chest"],e:"free",lib:1,d:1,h:[2.5, "Squeezing plates trains the inner chest, but the load is very light."],x:"Pressing two plates squeezed together straight out from the chest.",c:["Squeeze the plates hard between your palms.", "Press straight out from the chest.", "Keep squeezing as they come back."]},
  {n:"Wall Push-Up",m:["Chest", "Triceps"],e:"body",bw:0.3,lib:1,d:1,h:[2, "The gentlest push-up, for beginners and rehab. Step the feet further back to make it harder."],x:"Push-ups against a wall, for starting out or coming back from an injury.",c:["Hands on the wall at chest height.", "Body straight; lean in until your nose nears the wall.", "Push back to straight arms."]},
  {n:"Weighted Dip",m:["Chest", "Triceps", "Front Delts"],d:3,h:[4, "Deep stretch on chest and triceps; easy to add load over time."],x:"A heavy compound for lower chest and triceps. Lean forward for chest, stay upright for triceps.",c:["Lower until upper arms are about parallel.", "Keep shoulders down, away from the ears.", "Press to a strong lockout."],no:["Don’t sink so deep that the shoulders drop below the elbows.", "Don’t let the weight swing."],alts:["Incline DB Press", "Machine Chest Press", "Close-Grip Bench"]},
  {n:"Wide Push-Up",m:["Chest", "Front Delts", "Triceps"],e:"body",lib:1,d:2,h:[3, "A little more chest stretch than a standard push-up, with the same load cap."],x:"A push-up with the hands wider than the shoulders.",c:["Hands about one and a half shoulder-widths apart.", "Elbows at about 45°, not straight out.", "Chest to just above the floor."],no:["Don’t let the hips sag.", "Don’t flare the elbows straight out to the sides."]},
  // Lats
  {n:"Assisted Pull-Up",m:["Lats", "Biceps"]},
  {n:"Dumbbell Pullover",m:["Lats", "Chest"],lib:1},
  {n:"Iso-Lateral Pulldown",m:["Lats", "Biceps"],lib:1,h:[4, "Independent arms on a pulldown path; good for fixing a side-to-side imbalance."]},
  {n:"Lat Pulldown",m:["Lats", "Biceps"],lib:1,x:"A seated pull from overhead on a cable: the lats work as in a pull-up, with the load set to suit you.",c:["Thighs under the pad, a slight lean back.", "Pull the bar to the top of your chest.", "Let the arms straighten fully at the top."],no:["Don’t lean far back and swing the weight down.", "Don’t pull the bar behind your neck.", "Don’t let the stack yank your arms up; control it."]},
  {n:"Machine Pullover",m:["Lats", "Chest"],lib:1,h:[4.5, "The one machine that loads the lats through a full shortened-to-stretched arc — a rare and good stimulus."]},
  {n:"Muscle-Up",m:["Lats", "Chest", "Triceps"],e:"body",v:"Park",lib:1,d:5,h:[3.5, "A skill move, pull and dip in one; train it for strength and control."],x:"A pull-up that carries on over the bar into a dip.",c:["Pull hard, high to the lower chest.", "Lean forward and roll the wrists over the bar.", "Press out of the dip to lockout."],no:["Don’t kip wildly before you have strict pull-ups and dips.", "Don’t drop from the top — lower under control."]},
  {n:"Negative Pull-Up",m:["Lats", "Biceps"],e:"body",v:"Park",lib:1,d:2,h:[3.5, "Slow lowering builds the strength for full pull-ups, and the lowering itself is a strong stimulus."],x:"Step or jump to the top of a pull-up, then lower yourself as slowly as you can.",c:["Start with your chin over the bar.", "Take 3–5 seconds to lower.", "Step back up; don't pull."]},
  {n:"Neutral-Grip Lat Pulldown",m:["Lats", "Biceps"],lib:1,h:[4, "The comfiest pulldown grip for most shoulders, with a full lat stretch."],x:"A pulldown with a parallel-grip handle, palms facing each other.",c:["Thighs under the pad, chest up.", "Pull the handle to the top of your chest.", "Let the arms straighten fully at the top."],no:["Don’t lean far back and swing the weight down.", "Don’t let the stack yank your arms up; control it."]},
  {n:"Neutral-Grip Pull-Up",m:["Lats", "Biceps"],lib:1,h:[4.5, "The kindest pull-up on the elbows and shoulders, and the one most people can load soonest."],x:"A pull-up with the palms facing each other, easier on the shoulders and wrists than an overhand grip.",c:["Palms facing each other, start from a dead hang.", "Pull your chest toward the handles.", "Lower under control to straight arms."],no:["Don’t kip or swing for momentum.", "Don’t stop short — full dead hang each rep."]},
  {n:"Pull-Up",m:["Lats", "Biceps"],lib:1,d:3,h:[4, "Lats stretch fully overhead; add load once bodyweight is easy."],x:"Bodyweight king for back width and grip.",c:["Full dead hang to start.", "Pull your chest toward the bar.", "Control the way down — no dropping."],no:["Don’t kip or swing for momentum.", "Don’t stop short — full dead hang each rep.", "Don’t shrug; lead with the elbows."]},
  {n:"Pull-Ups",m:["Lats", "Biceps"],d:3,x:"Hang from a bar and pull your chest up to it: the main bodyweight lift for the lats.",c:["Full dead hang to start.", "Pull your chest toward the bar.", "Control the way down — no dropping."],no:["Don’t kip or swing for momentum.", "Don’t stop short — full dead hang each rep.", "Don’t shrug; lead with the elbows."]},
  {n:"Rope Climb",m:["Lats", "Biceps", "Forearms"],e:"body",v:"Gym",bw:1,lib:1,d:4,h:[3, "Big pulling and grip work; log each climb as a rep."],x:"Climbing a rope with the arms, using the legs at first.",c:["Lock the rope between your feet to start.", "Pull with the arms, then reach high again.", "Climb down hand over hand; don't slide."]},
  {n:"Scapular Pull-Up",m:["Lats", "Upper Back"],e:"body",bw:0.3,lib:1,d:1,h:[2, "Shoulder-blade control from a hang; a warm-up and pull-up progression, not a size move."],x:"From a dead hang, pulling the shoulders down without bending the arms: the first part of a pull-up.",c:["Hang with straight arms.", "Pull your shoulders down, away from your ears.", "Pause, then relax back into the hang."]},
  {n:"Single-Arm Lat Pulldown",m:["Lats", "Biceps"],lib:1,h:[4, "One side at a time, so the stronger lat can't take over."]},
  {n:"Straight-Arm Pulldown",m:["Lats"],lib:1},
  {n:"Underhand Lat Pulldown",m:["Lats", "Biceps"],e:"cable",lib:1,d:2,h:[4, "Palms facing you brings in more biceps, and many feel the lats work harder."],x:"A lat pulldown with the palms facing you.",c:["Palms toward you, shoulder-width.", "Pull the bar to your upper chest.", "Let the arms straighten fully at the top."],no:["Don’t lean far back and swing the weight down.", "Don’t let the stack yank your arms up; control it."]},
  {n:"Weighted Pull-Up",m:["Lats", "Biceps"],d:4,h:[4, "Lats reach a long stretch overhead — a strong, loadable back builder."],x:"The best builder for a wide back and strong biceps. Add load as it gets easy.",c:["Start from a full dead hang.", "Drive the elbows down, chest to the bar.", "Lower all the way under control."],no:["Don’t kip or swing for momentum.", "Don’t stop short — full dead hang each rep.", "Don’t shrug; lead with the elbows."],alts:["Lat Pulldown", "Assisted Pull-Up", "Inverted Row"]},
  {n:"Wide-Grip Pull-Up",m:["Lats", "Upper Back", "Biceps"],lib:1,h:[4.5, "The classic lat-width builder; add weight once you clear 10 clean reps."],x:"A pull-up with the hands wider than the shoulders, which puts more of the pull on the lats and upper back.",c:["Hands about one and a half shoulder-widths apart.", "Pull the elbows down toward your sides.", "Lower to a full dead hang."],no:["Don’t kip or swing for momentum.", "Don’t stop short — full dead hang each rep.", "Don’t shrug; lead with the elbows."]},
  // Upper Back
  {n:"Backpack Bent-Over Row",m:["Upper Back", "Lats", "Biceps"]},
  {n:"Band Row",m:["Upper Back", "Lats", "Biceps"]},
  {n:"Barbell Shrug",m:["Upper Back"],lib:1,h:[4, "The most direct trap builder; load it heavy and hold the top for a beat."]},
  {n:"Bent-Over Row",m:["Upper Back", "Lats", "Biceps"],d:4,h:[3.5, "Great back thickness; keep it strict and the lower back fresh."],x:"A horizontal pull that thickens the mid-back and trains the whole back to hold position.",c:["Hinge to about 45°, flat back, braced.", "Pull the bar to your lower ribs.", "Squeeze the shoulder blades, lower slowly."],no:["Don’t heave the torso up for momentum.", "Don’t round the back.", "Don’t shrug toward the ears."],alts:["Chest-Supported Row", "One-Arm DB Row", "T-Bar Row"]},
  {n:"Cable Shrug",m:["Upper Back"],lib:1,h:[3.5, "Traps with tension that doesn't fall off at the bottom the way a free-weight shrug does."]},
  {n:"Chest-Supported Row",m:["Upper Back", "Lats", "Biceps"],lib:1},
  {n:"Dumbbell Shrug",m:["Upper Back"],lib:1,h:[4, "Traps through a slightly longer range than the bar allows."]},
  {n:"Helms Row",m:["Upper Back", "Rear Delts", "Biceps"],e:"free",lib:1,d:2,h:[4, "Chest-supported rowing without a full bench setup; the lower back stays out of it."],x:"Standing behind an incline bench with your chest on its top edge, rowing two dumbbells.",c:["Chest on the top of an incline bench, feet behind.", "Row both dumbbells to the lower ribs.", "Keep your chest on the pad."]},
  {n:"Inverted / Backpack Row",m:["Upper Back", "Lats", "Biceps"],h:[3, "Anywhere back work; load is limited, so chase reps and tempo."],x:"A horizontal pull you can do anywhere — back and biceps without a gym.",c:["Body in a straight line, heels down.", "Pull the chest to the bar or table edge.", "Squeeze the shoulder blades."],alts:["Band Row", "Towel Row", "Backpack Bent-Over Row"]},
  {n:"Inverted Row",m:["Upper Back", "Lats", "Biceps"]},
  {n:"Iso-Lateral Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4.5, "Plate-loaded rowing, one side at a time, with the chest supported — heavy upper-back work and no lower-back tax."]},
  {n:"Kelso Shrug",m:["Upper Back"],e:"free",lib:1,d:1,h:[3, "Squeezing the shoulder blades together works the mid-traps; light on stretch."],x:"A shrug lying chest-down on an incline bench, pulling the shoulder blades together rather than up.",c:["Chest on an incline bench, arms hanging.", "Squeeze the shoulder blades together.", "Keep the arms straight."]},
  {n:"Kettlebell Row",m:["Upper Back", "Lats", "Biceps"],lib:1,d:3,h:[3.5, "Solid unilateral back work you can load and progress."],alts:["One-Arm DB Row", "Bent-Over Row", "Chest-Supported Row"]},
  {n:"Kneeling High Cable Row",m:["Upper Back", "Lats", "Rear Delts"],e:"cable",lib:1,d:2,h:[3.5, "Rows down and back from an arms-up stretch: upper back and lats."],x:"Kneeling at a high pulley and rowing the handles down and back toward the chest.",c:["Kneel facing a high pulley, arms reaching up.", "Drive the elbows down and back.", "Let the shoulder blades spread at the top."]},
  {n:"Kroc Row",m:["Upper Back", "Lats", "Biceps", "Forearms"],e:"free",lib:1,d:3,h:[4, "Heavy, high-rep one-arm rows: big back and grip work."],x:"A heavy one-arm dumbbell row for high reps, with a braced stance and a little controlled momentum.",c:["Brace one hand on a rack or bench.", "Row the dumbbell to your hip.", "A little body movement is fine; never jerk it."]},
  {n:"Low Row Machine",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4, "A low rowing angle that biases the lats more than a chest-height row."]},
  {n:"Machine High Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4, "Upper-back rowing with a fixed path — easy to take close to failure safely."]},
  {n:"Machine Shrug",m:["Upper Back"],lib:1,h:[3.5, "Traps without having to grip a heavy bar — the grip stops being the limit."]},
  {n:"Meadows Row",m:["Upper Back", "Lats", "Biceps"],lib:1},
  {n:"One-Arm DB Row",m:["Upper Back", "Lats", "Biceps"],lib:1},
  {n:"Pendlay Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4, "Dead-stop rowing — strict, powerful, and honest about the weight you can actually move."]},
  {n:"Rack Pull",m:["Upper Back", "Lower Back"],lib:1},
  {n:"Renegade Row",m:["Upper Back", "Core", "Lats"],e:"free",lib:1,d:3,h:[2.5, "Rowing from a plank: more anti-rotation core work than back growth."],x:"A dumbbell row from a push-up position, alternating sides.",c:["Feet wide for balance.", "Row one dumbbell without twisting the hips.", "Set it down softly and switch."]},
  {n:"Seal Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4.5, "Chest-supported so the lower back is out of it entirely; near-pure upper-back work."]},
  {n:"Seated Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[4, "Stable horizontal pull you can load and isolate the back with."],x:"A seated cable row: the back's thickness builder, with the legs bracing you and the cable keeping tension.",c:["Sit tall, knees soft, feet on the platform.", "Pull the handle to your lower ribs, elbows close.", "Let the shoulders reach forward on the way back."],no:["Don’t heave the torso back for momentum.", "Don’t shrug toward your ears.", "Don’t cut the stretch short at the front."],alts:["Lat Pulldown", "One-Arm DB Row", "Chest-Supported Row"]},
  {n:"Single-Arm Cable Row",m:["Upper Back", "Lats", "Biceps"],e:"cable",lib:1,d:2,h:[4, "One side at a time with a long reach forward: full stretch and even sides."],x:"A cable row with one handle, letting the shoulder reach forward for a longer stretch.",c:["Let the shoulder reach forward at the start.", "Pull the elbow back past your torso.", "Keep the torso still."],no:["Don’t heave the torso back for momentum.", "Don’t twist the torso to finish the pull."]},
  {n:"Smith Machine Row",m:["Upper Back", "Lats", "Biceps"],lib:1,h:[3.5, "Bar-path-guided rowing; strict, though the fixed line suits some torsos better than others."]},
  {n:"T-Bar Row",m:["Upper Back", "Lats", "Biceps"],lib:1},
  {n:"Towel Row",m:["Upper Back", "Lats", "Biceps"]},
  {n:"Yates Row",m:["Upper Back", "Lats", "Biceps"],e:"free",lib:1,d:3,h:[4, "A more upright, underhand barbell row: heavy, with more lats and biceps."],x:"A barbell row with an underhand grip and the torso about 30° forward, pulled to the belly.",c:["Underhand grip, torso about 30° forward.", "Pull the bar to your belly button.", "Lower to straight arms."]},
  // Lower Back
  {n:"Back Extension",m:["Lower Back", "Glutes", "Hamstrings"],lib:1},
  {n:"Reverse Hyperextension",m:["Lower Back", "Glutes"],lib:1,h:[3.5, "Loads the glutes and spinal erectors with almost no spinal compression."]},
  {n:"Superman",m:["Lower Back", "Glutes"],lib:1},
  // Front Delts
  {n:"Arnold Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1},
  {n:"Band Overhead Press",m:["Front Delts", "Side Delts", "Triceps"]},
  {n:"Battle Ropes",m:["Front Delts", "Core"],e:"free",t:true,hf:0,lib:1,d:1,h:[2, "Conditioning: great for heart rate, not a muscle builder. Log it in seconds."],x:"Whipping heavy ropes in waves or slams for time.",c:["Half squat, core braced.", "Drive the waves from the shoulders.", "Work in intervals: 20–30 seconds on, then rest."]},
  {n:"Behind-the-Neck Press",m:["Front Delts", "Side Delts", "Triceps"],e:"free",lib:1,d:4,h:[3.5, "More side delt than a front press, but only for shoulders with the mobility for it."],x:"An overhead press lowered behind the head.",c:["Only if it's pain-free for you.", "Lower the bar to the base of the skull, no further.", "Press straight up."],no:["Don’t force the range if the shoulders feel tight.", "Don’t push the head forward."]},
  {n:"Bradford Press",m:["Front Delts", "Side Delts", "Triceps"],e:"free",lib:1,d:4,h:[3, "Never locking out keeps the delts under tension; use light loads."],x:"Pressing the bar from the front of the head to behind it and back, without locking out.",c:["Press just high enough to clear the head.", "Alternate front and back each rep.", "Keep it light and smooth."]},
  {n:"Cable Front Raise",m:["Front Delts"],lib:1,h:[3, "Constant tension on the front delts — useful, though pressing already covers them."]},
  {n:"Front Raise",m:["Front Delts"],lib:1},
  {n:"Handstand Push-Up",m:["Front Delts", "Side Delts", "Triceps"],e:"body",v:"Home",lib:1,d:5,h:[4, "The hardest bodyweight shoulder press, with nearly all your bodyweight overhead."],x:"An upside-down shoulder press against a wall.",c:["Kick up to a wall, hands a bit wider than the shoulders.", "Lower your head to the floor, forming a triangle with your hands.", "Press back up to straight arms."],no:["Don’t drop onto your head — lower under control.", "Don’t try it before you can hold a wall handstand for 30 seconds."]},
  {n:"Kettlebell Clean & Press",m:["Front Delts", "Glutes", "Triceps"],lib:1,d:4},
  {n:"Kettlebell Overhead Press",m:["Front Delts", "Triceps"],lib:1,d:3,h:[3.5, "Builds the delts; pair with side-delt work for width."],alts:["Kettlebell Push Press", "Overhead Press", "Seated DB Press"]},
  {n:"Kettlebell Push Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1,d:4},
  {n:"Landmine Press",m:["Front Delts", "Chest"],lib:1},
  {n:"Machine Shoulder Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1},
  {n:"Overhead Carry",m:["Front Delts", "Core", "Upper Back"],e:"free",lib:1,d:2,h:[2.5, "Walking with a weight locked out overhead: shoulder stability and core, modest for size."],x:"Walking while holding a dumbbell or kettlebell locked out overhead.",c:["Arm locked straight, biceps by the ear.", "Ribs down; walk tall and slow.", "Switch arms each length."]},
  {n:"Overhead Press",m:["Front Delts", "Side Delts", "Triceps"],d:4,h:[3.5, "Builds the delts; stretch is modest, so add side-delt work too."],x:"A vertical press for strong, capped shoulders and a braced, stable core.",c:["Squeeze glutes and brace abs — no leaning back.", "Press up and slightly back over the crown of your head.", "Finish with biceps by your ears."],no:["Don’t lean back to press — brace abs and glutes.", "Don’t flare the ribs; keep them stacked over the hips.", "Don’t press around your face — clear the chin, then go up."],alts:["Seated DB Press", "Machine Shoulder Press", "Arnold Press"]},
  {n:"Pike Push-Ups",m:["Front Delts", "Side Delts", "Triceps"],lib:1,h:[3, "Bodyweight delt work; progress by raising the hips higher."],x:"A bodyweight overhead press — hips high shifts the load onto the shoulders.",c:["Hips high, head between the hands.", "Lower the crown toward the floor.", "Press back up to the pike."],alts:["Wall Handstand Hold", "Band Overhead Press", "Shoulder Press"]},
  {n:"Push Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1,d:4},
  {n:"Seated DB Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1,x:"A dumbbell shoulder press on an upright bench: the back pad lets you focus on the shoulders.",c:["Back against the pad, dumbbells at shoulder height.", "Press straight up until the arms are straight.", "Lower to shoulder height under control."],no:["Don’t arch the lower back off the pad.", "Don’t let the dumbbells drift forward."]},
  {n:"Shoulder Press",m:["Front Delts", "Side Delts", "Triceps"]},
  {n:"Smith Machine Overhead Press",m:["Front Delts", "Side Delts", "Triceps"],lib:1,h:[3.5, "Pressing overhead without balancing the bar — useful when going near failure alone."]},
  {n:"Wall Handstand Hold",m:["Front Delts", "Side Delts"]},
  // Side Delts
  {n:"Cable Lateral Raise",m:["Side Delts"],lib:1},
  {n:"Cable Upright Row",m:["Side Delts", "Upper Back"],e:"cable",lib:1,d:2,h:[3.5, "The cable keeps tension at the bottom. Stop at chest height if the shoulders pinch."],x:"An upright row from a low pulley.",c:["Grip about shoulder-width.", "Lead with the elbows up to chest height.", "Stop short if the shoulders pinch."]},
  {n:"Dumbbell Lateral Raise",m:["Side Delts"],lib:1},
  {n:"Kettlebell Halo",m:["Side Delts", "Core"],lib:1,d:2},
  {n:"Kettlebell High Pull",m:["Side Delts", "Upper Back"],lib:1,d:3},
  {n:"Lateral Raise",m:["Side Delts"],h:[3.5, "The side-delt builder — a cable keeps tension where it stretches."],x:"Isolation for the side delts — the muscle that builds shoulder width.",c:["Lead with the elbows, slight bend.", "Raise to about shoulder height, no higher.", "Lower slowly — control beats momentum."],alts:["Cable Lateral Raise", "Machine Lateral Raise", "Upright Row"]},
  {n:"Leaning Cable Lateral Raise",m:["Side Delts"],lib:1,h:[4.5, "Leaning away puts tension on the side delt at its longest — the best lateral variant."]},
  {n:"Lying Lateral Raise",m:["Side Delts"],e:"free",lib:1,d:2,h:[4, "Lying on your side moves the hardest part to the bottom, where the delt is stretched."],x:"A one-arm lateral raise lying sideways on an incline bench, so the delt works hardest where a standing raise is easiest.",c:["Lie on your side on a bench set to about 30°.", "Raise the dumbbell to just past vertical.", "Lower slowly all the way."]},
  {n:"Machine Lateral Raise",m:["Side Delts"]},
  {n:"Upright Row",m:["Side Delts", "Upper Back"],lib:1},
  // Rear Delts
  {n:"Band Pull-Apart",m:["Rear Delts", "Upper Back"]},
  {n:"Band Pull-Aparts",m:["Rear Delts", "Upper Back"],h:[3, "Upper-back and posture health; very light loading."],alts:["Face Pulls", "Reverse Pec-Deck", "Prone Y-Raise"]},
  {n:"Bent-Over Lateral Raise",m:["Rear Delts"],lib:1},
  {n:"Cable External Rotation",m:["Rear Delts"],e:"cable",lib:1,d:1,h:[2, "Rotator-cuff work for healthy shoulders. Keep it light; it isn't a size move."],x:"Turning the forearm outward against a cable or band, for the rotator cuff that keeps the shoulder joint stable.",c:["Elbow at your side; a rolled towel under the arm helps.", "Rotate the hand out, elbow bent at 90°.", "Return slowly. Light weight, high reps."]},
  {n:"Cable Rear Delt Fly",m:["Rear Delts"],lib:1},
  {n:"Cable Y-Raise",m:["Rear Delts", "Upper Back"],lib:1,h:[4, "Rear delts and lower traps through a long arc — strong for posture and the overhead position."]},
  {n:"Cuban Press",m:["Rear Delts", "Side Delts"],e:"free",lib:1,d:3,h:[2, "A shoulder-health drill for the rotator cuff; light weights only."],x:"An upright row, then rotating the forearms up, then a press, in one movement.",c:["Upright row until the elbows are at shoulder height.", "Rotate the forearms up to vertical.", "Press overhead, then reverse each step."]},
  {n:"Face Pull",m:["Rear Delts", "Upper Back"]},
  {n:"Face Pulls",m:["Rear Delts", "Upper Back"],lib:1,h:[3, "Rear delts and posture — light, supportive work."],alts:["Band Pull-Apart", "Reverse Pec-Deck", "Rear Delt Fly"]},
  {n:"Prone T-Raise",m:["Rear Delts"],lib:1},
  {n:"Prone Y-Raise",m:["Rear Delts", "Upper Back"]},
  {n:"Prone Y-T-W",m:["Rear Delts", "Upper Back"]},
  {n:"Rear Delt Fly",m:["Rear Delts"],lib:1},
  {n:"Rear Delt Row",m:["Rear Delts", "Upper Back"],e:"free",lib:1,d:2,h:[3.5, "A row with the elbows out wide: rear delts, with more load than a fly allows."],x:"A row with the elbows flared and the hands pulled to the upper chest.",c:["Elbows out wide from the body.", "Pull toward the upper chest.", "Lower slowly without shrugging."]},
  {n:"Rear-Delt Fly",m:["Rear Delts"]},
  {n:"Reverse Pec Deck",m:["Rear Delts", "Upper Back"],lib:1},
  {n:"Reverse Pec-Deck",m:["Rear Delts", "Upper Back"]},
  {n:"Scapular Wall Slide",m:["Rear Delts", "Upper Back"]},
  {n:"Wall Angels",m:["Rear Delts", "Upper Back"],lib:1},
  {n:"Wall Slide",m:["Rear Delts", "Upper Back"]},
  {n:"Wall Slides",m:["Rear Delts", "Upper Back"]},
  // Biceps
  {n:"Barbell Curl",m:["Biceps"],lib:1,x:"The classic biceps lift: both arms at once, easy to load in small steps.",c:["Shoulder-width grip, elbows by your sides.", "Curl up without leaning back.", "Lower all the way to straight arms."],no:["Don’t lean back to heave the bar up.", "Don’t let the elbows drift forward."]},
  {n:"Bayesian Cable Curl",m:["Biceps"],lib:1,h:[4.5, "Curling with the arm behind the body puts the long head at full stretch under load."]},
  {n:"Cable Curl",m:["Biceps"],lib:1,x:"A curl on a low pulley: the cable keeps tension at the bottom, where a dumbbell curl goes light.",c:["Stand close to the low pulley, elbows by your sides.", "Curl without leaning back.", "Lower to a straight arm against the cable."],no:["Don’t lean back to start the rep.", "Don’t let the elbows drift forward."]},
  {n:"Cable Hammer Curl",m:["Biceps", "Forearms"],e:"cable",lib:1,d:1,h:[3.5, "Brachialis and forearm work with tension that doesn't fade at the bottom."],x:"A thumbs-up curl on a rope at a low pulley, for the brachialis, the muscle under the biceps that thickens the arm.",c:["Rope on a low pulley, thumbs up.", "Keep the elbows still at your sides.", "Squeeze at the top, lower to straight arms."]},
  {n:"Concentration Curl",m:["Biceps"],lib:1},
  {n:"Cross-Body Hammer Curl",m:["Biceps", "Forearms"],e:"free",lib:1,d:1,h:[3.5, "Brachialis-biased curl, with a touch more stretch than a straight hammer curl."],x:"A hammer curl brought across the body toward the opposite shoulder.",c:["Thumb up, curl toward the opposite chest.", "The upper arm stays still.", "Lower slowly to a straight arm."]},
  {n:"Drag Curl",m:["Biceps"],e:"free",lib:1,d:2,h:[3, "The elbows travel back, so the biceps work short. A good finisher, light on stretch."],x:"A barbell curl that drags the bar up the body while the elbows move back, keeping the front delts out of it.",c:["Keep the bar touching your body.", "Pull the elbows back as the bar rises.", "Lower along the same path."]},
  {n:"Dumbbell Curl",m:["Biceps"],e:"free",lib:1,d:1,h:[3.5, "The everyday curl. Lower all the way each rep; an incline or Bayesian curl adds more stretch."],x:"The standard biceps builder: easy to load, and each arm has to do its own work.",c:["Elbows pinned by your sides.", "Turn the palms up as the weights rise.", "Lower to a straight arm every rep."],no:["Don’t let the elbows drift forward.", "Don’t swing the body to start the rep.", "Don’t stop short of a straight arm."]},
  {n:"EZ-Bar Curl",m:["Biceps"],lib:1,h:[3.5, "Solid biceps work; incline curls add more stretch."],x:"Direct biceps work to round out all your pulling — the angled bar is easier on the wrists.",c:["Elbows pinned to your sides.", "Curl up without swinging the torso.", "Lower slowly through the full stretch."],no:["Don’t swing the torso to move the bar.", "Don’t let the elbows drift forward."]},
  {n:"Hammer Curl",m:["Biceps", "Forearms"],lib:1,h:[3.5, "Hits the brachialis and forearms; pair with a stretchy curl."],x:"A thumbs-up curl for the brachialis and forearm, the muscles that add thickness under and beside the biceps.",c:["Thumbs up, elbows by your sides.", "Curl without swinging the torso.", "Lower to a straight arm."],no:["Don’t let the elbows drift forward.", "Don’t swing the body to start the rep."]},
  {n:"Incline DB Curl",m:["Biceps"],lib:1,h:[4.5, "Stretches the biceps hard at the bottom — among the best curls for size."],x:"Curling from an incline lets the arms hang back, putting the biceps on a deep stretch — one of the best curls for size.",c:["Lie back so your arms hang behind you.", "Curl without swinging; keep the elbows back.", "Lower slowly into the full stretch."]},
  {n:"Incline Hammer Curl",m:["Biceps", "Forearms"],e:"free",lib:1,d:2,h:[4, "The incline adds a loaded stretch to brachialis work."],x:"Hammer curls lying back on an incline bench, so the arms hang behind the body.",c:["Bench at 45–60°, arms hanging straight.", "Thumbs up; don't let the elbows drift forward.", "Lower all the way."]},
  {n:"Machine Biceps Curl",m:["Biceps"],lib:1,h:[3.5, "Fixed-path curling you can take to failure without swinging."]},
  {n:"Machine Preacher Curl",m:["Biceps"],lib:1,h:[4, "Fixed-path biceps work with the arm in front — very easy to push to true failure."]},
  {n:"Overhead Cable Curl",m:["Biceps"],e:"cable",lib:1,d:2,h:[3.5, "Biceps work with the arms raised; good variety, less stretch than a Bayesian curl."],x:"Curling two high-pulley handles toward your head with the arms out to the sides.",c:["Arms out at shoulder height, palms up.", "Curl the handles toward your ears.", "Keep the upper arms level."]},
  {n:"Preacher Curl",m:["Biceps"],lib:1,h:[4, "Keeps tension in the stretched part of the curl."]},
  {n:"Preacher Hammer Curl",m:["Biceps", "Forearms"],e:"free",lib:1,d:1,h:[3.5, "Strict brachialis work; the pad stops any swing."],x:"A thumbs-up dumbbell curl over the preacher pad.",c:["Armpit snug against the top of the pad.", "Thumb up, curl to just short of vertical.", "Lower slowly; don't bounce at the bottom."]},
  {n:"Spider Curl",m:["Biceps"],lib:1},
  {n:"Zottman Curl",m:["Biceps", "Forearms"],lib:1,h:[3, "Curls up, reverses down — biceps and forearms in one, at the cost of load."],x:"Curl up palms-up, turn the palms down at the top and lower slowly: biceps on the way up, forearms on the way down.",c:["Palms up, curl to the top.", "Turn the palms down at the top.", "Lower slowly with the palms down."],no:["Don’t rush the lowering — that's where the forearms work.", "Don’t let the elbows drift forward."]},
  // Triceps
  {n:"Bench Dip",m:["Triceps", "Chest"],lib:1,h:[2.5, "Convenient triceps work, but the shoulder position is unkind and the load caps fast."]},
  {n:"Cable Triceps Kickback",m:["Triceps"],e:"cable",lib:1,d:2,h:[3.5, "The cable loads the bent-arm start, where a dumbbell kickback has almost no tension."],x:"A kickback from a low pulley.",c:["Hinge forward, upper arm level with the floor.", "Straighten the arm fully behind you.", "Keep the upper arm still."]},
  {n:"Chair Dips",m:["Triceps", "Front Delts"],lib:1},
  {n:"Close-Grip Bench",m:["Triceps", "Chest"]},
  {n:"Close-Grip Bench Press",m:["Triceps", "Chest"],lib:1,x:"A bench press with the hands about shoulder-width apart, which moves more of the work to the triceps.",c:["Hands about shoulder-width, shoulder blades back.", "Lower to the lower chest with the elbows close.", "Press back up over the shoulders."],no:["Don’t bring the hands closer than shoulder-width; it strains the wrists.", "Don’t let the elbows flare out.", "Don’t lift your hips off the bench."]},
  {n:"Close-Grip Push-Up",m:["Triceps", "Chest"],e:"body",lib:1,d:2,h:[3, "A triceps-biased push-up; raise the feet or wear a vest to progress."],x:"A push-up with the hands under the shoulders and elbows tucked: more triceps, less chest.",c:["Hands shoulder-width or a little narrower.", "Elbows brush your sides on the way down.", "Body in one straight line."],no:["Don’t let the hips sag.", "Don’t let the elbows drift out."]},
  {n:"Diamond Push-Ups",m:["Triceps", "Chest"],lib:1,x:"A push-up with the hands together under the chest, which moves more of the work to the triceps.",c:["Hands together under your chest.", "Lower until your chest nears your hands.", "Press back up, body in one straight line."],no:["Don’t let the hips sag.", "Don’t let the elbows flare out."]},
  {n:"JM Press",m:["Triceps", "Chest"],e:"free",lib:1,d:4,h:[4, "Lets the triceps handle far more weight than an extension, through a deep elbow bend."],x:"Half close-grip bench press, half skull crusher: the bar comes down toward the chin.",c:["Close grip, elbows tucked toward your feet.", "Lower the bar toward your chin; let the elbows travel forward.", "Press back to lockout."],no:["Don’t flare the elbows out.", "Don’t let the bar drop toward your face — control the lowering."]},
  {n:"Lying Dumbbell Triceps Extension",m:["Triceps"],e:"free",lib:1,d:2,h:[4, "A skull crusher's stretch with a free wrist path that's kinder on the elbows."],x:"A skull crusher with dumbbells: each arm works alone and the wrists find their own angle.",c:["Upper arms angled slightly back past vertical.", "Lower the dumbbells beside your head.", "Straighten fully without flaring the elbows."]},
  {n:"Machine Dip",m:["Triceps", "Chest"],lib:1,h:[3.5, "Dipping with the load dialled in, so you can work at a weight your bodyweight alone doesn't allow."]},
  {n:"Machine Triceps Extension",m:["Triceps"],lib:1,h:[3.5, "Stable overhead-style triceps work you can take right to failure."]},
  {n:"Overhead Triceps Extension",m:["Triceps"],lib:1,h:[4.5, "Long head under deep stretch — ~1.4× the growth of pushdowns in studies."],x:"Takes the long head of the triceps through a deep overhead stretch — studies show ~1.4× the growth of pushdowns.",c:["Keep the elbows pointing up and tucked in.", "Lower behind your head into a full stretch.", "Press to a strong lockout."]},
  {n:"Reverse-Grip Pushdown",m:["Triceps", "Forearms"],e:"cable",lib:1,d:1,h:[3, "Palms-up pushdown that shifts work to the inner head; light by nature."],x:"A pushdown with the palms facing up.",c:["Palms up on a straight bar or single handle.", "Elbows stay at your sides.", "Lock out fully each rep."]},
  {n:"Ring Dip",m:["Triceps", "Chest", "Front Delts"],e:"body",v:"Park",lib:1,d:4,h:[4.5, "A dip on moving rings: deep stretch and very demanding. Add load once you own strict reps."],x:"Dips on gymnastic rings. The rings move, so chest and shoulders work to hold you steady.",c:["Turn the rings out at the top.", "Lower until the shoulders pass the elbows.", "Keep the rings close to your body."],no:["Don’t sink so deep that the shoulders drop below the elbows.", "Don’t let the rings drift away from your body."]},
  {n:"Rope Overhead Triceps Extension",m:["Triceps"],lib:1,h:[4.5, "Overhead puts the long head at full stretch — the strongest triceps position there is."]},
  {n:"Rope Pushdown",m:["Triceps"],lib:1,h:[4, "The rope lets the hands separate at the bottom, so the triceps finish fully shortened."]},
  {n:"Single-Arm Cable Pushdown",m:["Triceps"],e:"cable",lib:1,d:1,h:[3, "Pushdowns one arm at a time: even sides, but the long head stays short."],x:"A one-handed pushdown, so the weaker arm can't hide behind the stronger one.",c:["Elbow pinned at your side.", "Push to full lockout and squeeze.", "Let it rise until the forearm passes level."]},
  {n:"Skull Crusher",m:["Triceps"],lib:1},
  {n:"Smith Machine Close-Grip Press",m:["Triceps", "Chest"],lib:1,h:[3.5, "Triceps pressing on a guided path; stable enough to overload safely."]},
  {n:"Tate Press",m:["Triceps"],e:"free",lib:1,d:3,h:[3, "Triceps work near lockout; good variety, modest stretch."],x:"Lying with dumbbells pressed up, the elbows bend out to the sides until the dumbbells touch your chest.",c:["Start with the dumbbells pressed up, ends touching.", "Bend the elbows out, lowering the bells to your chest.", "Straighten the elbows to press back up."]},
  {n:"Triceps Kickback",m:["Triceps"],e:"free",lib:1,h:[3, "Squeezes the triceps fully shortened, but a dumbbell gives almost no tension at the bent-arm start."]},
  {n:"Triceps Pushdown",m:["Triceps"],lib:1,h:[3, "Handy triceps work; overhead extensions stretch the long head for more growth."],x:"Convenient triceps work; the overhead extension stretches the long head for more growth.",c:["Elbows tucked and still.", "Push down to a full lockout.", "Control the weight back up."]},
  // Forearms
  {n:"Dead Hang",m:["Forearms", "Lats"],lib:1,d:1,h:[2.5, "Grip, shoulder and lat decompression hold — supportive work, not a size driver."],x:"Hang from a bar to build grip, decompress the spine and stretch the lats — the foundation for every pull-up.",c:["Full grip, arms straight, shoulders active (not fully shrugged up).", "Relax the lower body and breathe.", "Build the hold time; add load once it's easy."]},
  {n:"Farmer's Carry",m:["Forearms", "Core"],lib:1},
  {n:"Hand Gripper",m:["Forearms"],e:"free",lib:1,d:1,h:[2, "Crushing grip strength for the fingers; small for size."],x:"Squeezing a spring hand gripper shut.",c:["Set the gripper deep in the hand.", "Squeeze until the handles touch.", "Open slowly."]},
  {n:"Kettlebell Farmer's Carry",m:["Forearms", "Core", "Upper Back"],lib:1,d:2,h:[3, "Loaded carry for grip, traps and a braced core; progress the load and distance."],x:"Pick up heavy bells and walk — grip, traps and a braced, upright core.",c:["Stand tall, shoulders back, ribs down.", "Take short, controlled steps.", "Don't let the load tip you side to side."],alts:["Kettlebell Suitcase Carry", "Weighted Plank", "Dead Bug"]},
  {n:"Plate Pinch",m:["Forearms"],e:"free",t:true,hf:0,lib:1,d:1,h:[2, "Pinch-grip holds for the thumb and fingers: grip work, not size. Log it in seconds."],x:"Holding two plates together, smooth sides out, pinched between fingers and thumb.",c:["Two plates, smooth sides out.", "Pinch with the whole thumb and fingers.", "Hold for time, then build the weight."]},
  {n:"Reverse Curl",m:["Forearms", "Biceps"],lib:1},
  {n:"Reverse Wrist Curl",m:["Forearms"],lib:1},
  {n:"Wrist Curl",m:["Forearms"],lib:1},
  {n:"Wrist Roller",m:["Forearms"],e:"free",lib:1,d:1,h:[3, "Works both sides of the forearm through a long range; count each full roll up and down as a rep."],x:"Rolling a weight up on a cord by twisting a bar in your hands.",c:["Arms straight out in front.", "Roll the weight all the way up, one hand at a time.", "Lower it by reversing slowly."]},
  // Quads
  {n:"Back Squat",m:["Quads", "Glutes"],d:4,h:[4, "Full-depth squats load the quads and glutes at long lengths."],x:"The foundational leg builder — quads and glutes, plus full-body tension.",c:["Brace before you descend, chest tall.", "Sit to at least parallel, knees tracking over toes.", "Drive through mid-foot to stand."],more:["Spread the floor with your feet to keep the knees tracking out.", "Brace hard, then sit down and back as one piece."],no:["Don’t let the knees cave inward.", "Don’t round or overarch the lower back.", "Don’t rise hips-first into a good-morning."],alts:["Hack Squat", "Leg Press", "Goblet Squat"]},
  {n:"Belt Squat",m:["Quads", "Glutes"],lib:1,h:[4, "Heavy quad work with the load on the hips instead of the spine."]},
  {n:"Bodyweight Squat",m:["Quads", "Glutes"],e:"body",bw:0.6,lib:1,d:1,h:[2.5, "The base squat pattern. Light, so use it to learn or as a high-rep finisher."],x:"The plain squat with no weight: the movement every loaded squat builds on.",c:["Feet shoulder-width, toes turned slightly out.", "Sit down between your heels, chest up.", "Stand all the way up."]},
  {n:"Box Squat",m:["Quads", "Glutes"],lib:1,h:[3.5, "Squatting to a fixed depth; great for consistency, slightly less stretch under load."]},
  {n:"Bulgarian Split Squat",m:["Quads", "Glutes"],d:4,h:[4.5, "Big loaded stretch on quads and glutes, one leg at a time."],x:"Single-leg work for balanced quads and glutes — it evens out side-to-side gaps.",c:["Back foot on the bench, weight on the front leg.", "Drop straight down, front shin near vertical.", "Push through the front heel."],no:["Don’t let the front knee cave in.", "Don’t lean so far you lose the front-leg stretch.", "Don’t push off the back foot — it stays light.", "Don’t let the front heel lift."],alts:["Reverse Lunge", "Step-Up", "Walking Lunge"]},
  {n:"Burpee",m:["Quads", "Chest", "Core"],e:"body",v:"Home",bw:0.4,lib:1,d:2,h:[2, "Conditioning: great for work capacity, little for muscle size."],x:"Squat, jump back to a plank, jump in and leap up: full-body conditioning.",c:["Hands down, jump the feet back to a plank.", "Chest to the floor, or skip the push-up.", "Jump the feet in and leap up, arms overhead."]},
  {n:"Forward Lunge",m:["Quads", "Glutes"],e:"free",v:"Home",lib:1,d:3,h:[3.5, "Stepping forward adds a braking load on the knee; switch to reverse lunges if knees complain."],x:"Stepping forward into a lunge and pushing back to standing, with or without dumbbells.",c:["Big step forward; both knees to about 90°.", "Front knee over the middle of the foot.", "Push off the front foot back to standing."]},
  {n:"Front Squat",m:["Quads", "Glutes"],d:4,h:[4, "Upright torso means a deep, honest quad stretch under load."],x:"A quad-focused squat that demands an upright torso and a strong core.",c:["Elbows high to keep the bar shelf solid.", "Stay tall the whole rep.", "Sit between your hips, full depth."],more:["Keep the elbows high; rest the bar on the front delts, not the hands.", "Sit straight down between the hips, chest tall."],no:["Don’t let the elbows drop — it collapses you forward.", "Don’t round the upper back.", "Don’t rise hips-first; lead with the chest."],alts:["Hack Squat", "Leg Press", "Bulgarian Split Squat"]},
  {n:"Front-Foot-Elevated Split Squat",m:["Quads", "Glutes"]},
  {n:"Goblet Squat",m:["Quads", "Glutes"],lib:1,d:2,h:[3.5, "Great depth, but load is capped by what you can hold."],alts:["Leg Press", "Back Squat", "Hack Squat"]},
  {n:"Hack Squat",m:["Quads", "Glutes"],lib:1,d:2},
  {n:"Heel-Elevated Squat",m:["Quads", "Glutes"],e:"free",lib:1,d:2,h:[4, "Raised heels let the knees travel further forward: a deep, quad-heavy squat."],x:"A squat with the heels on a wedge or plates (also called a cyclist squat).",c:["Heels on a slant board or plates, feet close.", "Stay upright; knees forward over the toes.", "Go as deep as you can control."]},
  {n:"Kettlebell Bulgarian Split Squat",m:["Quads", "Glutes"],lib:1,d:4,h:[4.5, "Big loaded stretch on quads and glutes, one leg at a time."],x:"A Bulgarian split squat holding a kettlebell in each hand at your sides.",c:["Back foot on the bench, weight on the front leg.", "Drop straight down, front shin near vertical.", "Push through the front heel."],no:["Don’t let the front heel lift.", "Don’t let the front knee cave in.", "Don’t push off the back foot — it stays light."],alts:["Kettlebell Reverse Lunge", "Bulgarian Split Squat", "Step-Up"]},
  {n:"Kettlebell Front Squat",m:["Quads", "Glutes"],lib:1,d:3,h:[3.5, "Honest quad stretch, though load caps out at what you can rack."],alts:["Goblet Squat", "Kettlebell Reverse Lunge", "Back Squat"]},
  {n:"Kettlebell Reverse Lunge",m:["Quads", "Glutes"],lib:1,d:3,h:[4, "Loaded stretch on the front leg, easy on the knees."],alts:["Kettlebell Bulgarian Split Squat", "Walking Lunge", "Step-Up"]},
  {n:"Landmine Squat",m:["Quads", "Glutes"],e:"free",lib:1,d:2,h:[3.5, "An easy-to-learn front-loaded squat; the load caps at what you can hold at the chest."],x:"A squat holding the end of a landmine barbell at the chest.",c:["Hold the bar end at your chest with both hands.", "Lean slightly into the bar and sit down.", "Drive up through the whole foot."]},
  {n:"Leg Extension",m:["Quads"],lib:1,h:[3.5, "Isolates the quads — emphasise the stretched bottom portion."],alts:["Step-Up", "Sissy Squat", "Front-Foot-Elevated Split Squat"]},
  {n:"Leg Press",m:["Quads", "Glutes"],lib:1,d:1,h:[4, "Deep, stable and easy to overload to failure."]},
  {n:"Pendulum Squat",m:["Quads", "Glutes"],lib:1,h:[4.5, "An arced path that keeps tension on the quads through the whole range, with almost no spinal load."]},
  {n:"Pistol Progression",m:["Quads", "Glutes"],lib:1},
  {n:"Reverse Lunge",m:["Quads", "Glutes"],lib:1,h:[4, "Loaded stretch on the front leg, easy on the knees."]},
  {n:"Reverse Nordic",m:["Quads"],e:"body",v:"Home",bw:0.5,lib:1,d:3,h:[3.5, "Loads the quads at long length with only bodyweight."],x:"Kneeling and leaning back in a straight line from knees to head.",c:["Kneel tall with the hips locked straight.", "Lean back slowly as far as you can control.", "Squeeze the quads to come back up."]},
  {n:"Seated Leg Press",m:["Quads", "Glutes"],lib:1,h:[4, "Horizontal pressing for the quads; gentler on the lower back than the 45-degree sled."]},
  {n:"Single-Leg Leg Extension",m:["Quads"],e:"machine",lib:1,d:1,h:[3.5, "Each quad on its own; spend time in the bottom of the range."],x:"The leg extension one leg at a time, to even out a side-to-side difference.",c:["Pad just above the ankle.", "Straighten fully and squeeze.", "Lower slowly into a deep bend."]},
  {n:"Single-Leg Leg Press",m:["Quads", "Glutes"],e:"machine",lib:1,d:1,h:[4, "One leg at a time on the press: deep, stable, and it evens out the sides."],x:"The leg press with one leg, so the stronger side can't carry the set.",c:["Foot in the middle of the platform.", "Lower until the knee nears your chest, hips down.", "Press without slamming the knee straight."]},
  {n:"Sissy Squat",m:["Quads"],lib:1},
  {n:"Sled Push",m:["Quads", "Glutes", "Calves"],e:"machine",v:"Gym",lib:1,d:1,h:[3, "Heavy leg work with no lowering phase: little soreness, good conditioning. Log lengths as reps."],x:"Driving a loaded sled across the floor.",c:["Hands on the poles, body leaning at about 45°.", "Drive with short, powerful steps.", "Count lengths; add plates to progress."]},
  {n:"Smith Machine Split Squat",m:["Quads", "Glutes"],lib:1,h:[4, "Single-leg work without the balance challenge, so the quad is what actually fails."]},
  {n:"Smith Machine Squat",m:["Quads", "Glutes"],lib:1,h:[3.5, "A fixed bar path lets you chase failure without a spotter."]},
  {n:"Split Squat",m:["Quads", "Glutes"],lib:1,h:[4, "A static lunge — brutal on the quads and the easiest single-leg move to progress."],x:"A squat in a split stance, one leg at a time: quads and glutes without a heavy bar on the back.",c:["Long stance, back heel up.", "Drop the back knee straight down toward the floor.", "Push through the front foot to rise."],no:["Don’t let the front heel lift.", "Don’t let the front knee cave in.", "Don’t bang the back knee on the floor."]},
  {n:"Step-Up",m:["Quads", "Glutes"],lib:1},
  {n:"Thruster",m:["Quads", "Front Delts", "Glutes"],e:"free",lib:1,d:4,h:[3, "A front squat straight into a press: conditioning-heavy, with legs and shoulders sharing the work."],x:"A front squat that drives straight into an overhead press.",c:["Bar or dumbbells racked at the shoulders.", "Squat, then drive up and press in one motion.", "Bring the weight back to the shoulders as you descend."]},
  {n:"Trap-Bar Deadlift",m:["Quads", "Glutes", "Lower Back"]},
  {n:"V-Squat",m:["Quads", "Glutes"],lib:1,h:[4, "Guided squatting with the torso supported — quad-dominant and easy to load."]},
  {n:"Walking Lunge",m:["Quads", "Glutes"],lib:1},
  {n:"Walking Lunges",m:["Quads", "Glutes"],h:[4, "Stretch plus unilateral balance for quads and glutes."],alts:["Reverse Lunge", "Step-Up", "Bulgarian Split Squat"]},
  {n:"Wall Sit",m:["Quads", "Glutes"],lib:1,d:1,h:[2.5, "A quad-endurance isometric — easy on the joints, capped for size; build the time."],x:"A simple, joint-friendly quad hold — sit against a wall and let the thighs burn. Great for building quad endurance anywhere.",c:["Slide down until the thighs are parallel, knees over ankles.", "Keep the back flat against the wall.", "Hold and breathe; add time each session."]},
  {n:"Zercher Squat",m:["Quads", "Glutes", "Upper Back"],e:"free",lib:1,d:4,h:[4, "The bar in the elbows keeps you upright and deep: heavy on quads and core."],x:"A squat holding the barbell in the crooks of the elbows.",c:["Bar in the crooks of the elbows, hands together.", "Sit straight down, chest up.", "Wrap the bar in a pad if the arms complain."]},
  // Hamstrings
  {n:"Deadlift",m:["Hamstrings", "Glutes", "Lower Back"],d:5,h:[3, "Unmatched for strength; for pure leg growth, RDLs give more loaded stretch."],x:"The ultimate posterior-chain lift — hamstrings, glutes and back, and raw total-body strength.",c:["Bar over mid-foot, shoulders just ahead of it.", "Brace hard and push the floor away.", "Keep the bar close, dragging up your legs."],more:["Set the bar over mid-foot and pull the slack out of the bar first.", "Take a big breath into your belly and brace as if for a punch.", "Push the floor away, then stand tall and squeeze the glutes."],no:["Don’t round your lower back — brace and keep a neutral spine.", "Don’t yank the bar; build tension, then push the floor away.", "Don’t let your hips shoot up before the bar moves.", "Don’t lean back or hyperextend at the top."],alts:["Trap-Bar Deadlift", "Rack Pull", "Romanian Deadlift"]},
  {n:"Deficit Deadlift",m:["Hamstrings", "Glutes", "Lower Back"],e:"free",lib:1,d:5,h:[3.5, "Standing on a plate lengthens the pull: strength off the floor more than size."],x:"A deadlift standing on a low platform, so the bar starts lower.",c:["Stand on a 2–5 cm plate or platform.", "Same setup as the deadlift, hips a little lower.", "Push the floor away, bar close."],no:["Don’t round the back to reach the lower start.", "Don’t use a deficit you can't set up well in."]},
  {n:"Glute-Ham Raise",m:["Hamstrings", "Glutes"],lib:1,h:[4.5, "Knee-flexion hamstring work at bodyweight; add a plate once you own the reps."]},
  {n:"Good Morning",m:["Hamstrings", "Glutes", "Lower Back"],lib:1,d:4,no:["Don’t go heavy — it loads the low back hard.", "Don’t round the spine.", "Don’t bend the knees into a squat."]},
  {n:"Kettlebell Romanian Deadlift",m:["Hamstrings", "Glutes"],lib:1,d:3,h:[4, "Loads the hamstrings through a deep hinge — load is capped by the bell, so chase reps."],x:"A loaded hip hinge with the bells — hamstrings and glutes through a deep stretch.",c:["Soft knees, push the hips back.", "Lower the bells along your legs until you feel the stretch.", "Drive the hips forward to stand tall."],no:["Don’t turn it into a squat — it’s a hip hinge.", "Don’t chase range by rounding; stop where the hamstrings tighten.", "Don’t let the bell drift away from your legs."],alts:["Romanian Deadlift", "Two-Hand Kettlebell Swing", "Single-Leg RDL"]},
  {n:"Kickstand RDL",m:["Hamstrings", "Glutes"],e:"free",lib:1,d:3,h:[4, "Most of the load on one leg with two-footed balance: an easy way into single-leg hinging."],x:"A Romanian deadlift with the back foot on its toes as a kickstand.",c:["Back foot on its toes, half a step behind.", "Hinge at the hips, weight on the front heel.", "Stand by driving the front hip forward."]},
  {n:"Leg Curl",m:["Hamstrings"]},
  {n:"Lying Leg Curl",m:["Hamstrings"],lib:1},
  {n:"Nordic Curl",m:["Hamstrings"],lib:1,d:5},
  {n:"Romanian Deadlift",m:["Hamstrings", "Glutes", "Lower Back"],d:4,h:[4.5, "Loads hamstrings and glutes through a deep stretch — a top-tier growth move."],x:"A hip hinge that loads hamstrings and glutes through a long stretch.",c:["Soft knees, push the hips back.", "Lower along your legs until you feel the stretch.", "Drive the hips forward to stand tall."],more:["Soft knees, push the hips back, bar grazing the legs.", "Feel the hamstring stretch, then drive the hips forward to stand."],no:["Don’t turn it into a squat — it’s a hip hinge.", "Don’t chase range by rounding; stop where the hamstrings tighten.", "Don’t let the bar drift away from your legs."],alts:["Single-Leg RDL", "Good Morning", "Cable Pull-Through"]},
  {n:"Seated Leg Curl",m:["Hamstrings"],h:[4.5, "Trains the hamstrings stretched — research favours it over the lying curl."],x:"Isolates the hamstrings, balancing your hinge work.",c:["Pad just above the heels.", "Curl fully and squeeze.", "Resist on the way back."],alts:["Lying Leg Curl", "Swiss-Ball Curl", "Nordic Curl"]},
  {n:"Single-Leg RDL",m:["Hamstrings", "Glutes"],lib:1,d:4,no:["Don’t rotate the hips open — keep them square.", "Don’t round the back reaching for the floor.", "Don’t rush — balance first, then load."]},
  {n:"Slider Leg Curl",m:["Hamstrings", "Glutes"],e:"body",v:"Home",bw:0.4,lib:1,d:2,h:[3.5, "Hamstring curls at home on sliders or a towel; move to one leg to progress."],x:"Lying on your back with heels on sliders or a towel, bridging up and pulling the heels in.",c:["Bridge the hips up first.", "Pull the heels toward you, hips high.", "Slide back out slowly."]},
  {n:"Standing Leg Curl",m:["Hamstrings"],lib:1,h:[4, "One hamstring at a time with the hip extended — a different length than the seated curl."]},
  {n:"Stiff-Leg Deadlift",m:["Hamstrings", "Glutes", "Lower Back"],lib:1,h:[4.5, "A long loaded hamstring stretch — one of the strongest hamstring stimuli there is."]},
  {n:"Swiss-Ball Curl",m:["Hamstrings"]},
  // Glutes
  {n:"Cable Pull-Through",m:["Glutes", "Hamstrings"],lib:1},
  {n:"Curtsy Lunge",m:["Glutes", "Glute Med", "Quads"],e:"free",v:"Home",lib:1,d:2,h:[3, "Stepping behind and across shifts work to the outer glutes."],x:"A reverse lunge stepping behind and across the other leg, like a curtsy.",c:["Step one leg back and across behind you.", "Keep the hips facing forward.", "Drive through the front heel to stand."]},
  {n:"Donkey Kick",m:["Glutes"],e:"body",v:"Home",bw:0.12,lib:1,d:1,h:[2.5, "Bodyweight glute kickback; add an ankle weight or a band to progress."],x:"On hands and knees, kicking one bent leg up toward the ceiling.",c:["Knee bent at 90°, back flat.", "Drive the heel up toward the ceiling.", "Don't arch the lower back."]},
  {n:"Glute Bridge",m:["Glutes", "Hamstrings"],lib:1,h:[3.5, "Strong glute squeeze; floor limits the stretch a little."]},
  {n:"Glute Kickback",m:["Glutes"],lib:1},
  {n:"Hip Thrust",m:["Glutes", "Hamstrings"],d:3,h:[4, "Maximal glute tension and simple to load — pair with a stretch move like RDLs."],x:"The most direct glute builder — heavy loads through full hip extension.",c:["Upper back on the bench, chin tucked.", "Drive through your heels.", "Squeeze the glutes hard at the top, ribs down."],no:["Don’t hyperextend the low back — finish with the glutes.", "Don’t push through the toes; drive the heels.", "Don’t let the chin drift up; keep ribs down."],alts:["Glute Bridge", "Hip Thrust Machine", "Cable Pull-Through"]},
  {n:"Hip Thrust Machine",m:["Glutes", "Hamstrings"]},
  {n:"Kettlebell Clean",m:["Glutes", "Hamstrings", "Biceps"],lib:1,d:4,h:[3, "A power move to rack the bell — light on hypertrophy, big on conditioning."],alts:["Kettlebell Clean & Press", "Kettlebell High Pull", "Two-Hand Kettlebell Swing"]},
  {n:"Kettlebell Snatch",m:["Glutes", "Hamstrings", "Side Delts"],lib:1,d:5,h:[3, "Explosive full-body conditioning; chase crisp reps, not slow grinding."],x:"One smooth pull from the floor to overhead — full-body power and conditioning.",c:["Drive with the hips, keep the bell close.", "Punch the hand through at the top so it doesn't bang the wrist.", "Lower under control back into the hinge."],alts:["Kettlebell Clean & Press", "One-Arm Kettlebell Swing", "Kettlebell High Pull"]},
  {n:"One-Arm Kettlebell Swing",m:["Glutes", "Hamstrings", "Lower Back"],lib:1,d:3,h:[3, "Ballistic posterior-chain work with an anti-rotation demand; train it for power and conditioning."],alts:["Two-Hand Kettlebell Swing", "Kettlebell Snatch", "Kettlebell High Pull"]},
  {n:"Reverse Plank",m:["Glutes", "Core", "Hamstrings"],lib:1,d:2,h:[2.5, "A posterior-chain endurance hold — great for posture and glute/hamstring tension, modest for size."],x:"A posterior-chain hold — glutes, hamstrings and lower back fight gravity while the shoulders and core brace. A balancing counter to all the front-side plank work.",c:["Hands under the shoulders, fingers forward; hips up to a straight line.", "Squeeze the glutes hard and keep the ribs down — don't sag.", "Hold and breathe; build the time gradually."]},
  {n:"Single-Leg Glute Bridge",m:["Glutes", "Hamstrings"],lib:1,h:[3.5, "Unilateral glute work you can do anywhere."]},
  {n:"Single-Leg Hip Thrust",m:["Glutes", "Hamstrings"],alts:["Glute Bridge", "Step-Up", "Hip Thrust"]},
  {n:"Smith Machine Hip Thrust",m:["Glutes", "Hamstrings"],lib:1,h:[4, "Hip thrusting without wrestling the bar into place; the setup stops being the hard part."]},
  {n:"Sumo Deadlift",m:["Glutes", "Quads", "Adductors"],lib:1,h:[4, "A wide-stance pull that shares the work between glutes, quads and adductors."]},
  {n:"Two-Hand Kettlebell Swing",m:["Glutes", "Hamstrings", "Lower Back"],lib:1,d:3,h:[3, "A power/conditioning move — great for the posterior chain and heart rate, modest for pure size."],x:"An explosive hip hinge for the whole posterior chain — power, conditioning and a hard glute snap.",c:["Hike the bell back between your legs like a snap pass.", "Snap the hips through — the arms just guide it to chest height.", "It's a hinge, not a squat or a front raise."],alts:["One-Arm Kettlebell Swing", "Kettlebell Romanian Deadlift", "Hip Thrust"]},
  // Glute Med
  {n:"Banded Side Steps",m:["Glute Med"],lib:1,h:[3, "Glute-medius activation — light, so treat it as support work."]},
  {n:"Cable Abduction",m:["Glute Med"]},
  {n:"Clamshell",m:["Glute Med"],lib:1,h:[2.5, "Light glute-medius activation; useful for hips and warm-ups, not a size driver."]},
  {n:"Fire Hydrant",m:["Glute Med", "Glutes"],e:"body",v:"Home",lib:1,d:1,h:[2, "Side-glute activation on all fours; light, best as a warm-up."],x:"On hands and knees, lifting one bent leg out to the side.",c:["Hands under shoulders, knees under hips.", "Lift the knee out to the side, still bent.", "Keep the hips level."]},
  {n:"Hip Abduction",m:["Glute Med"],e:"machine",lib:1,h:[3, "Targets the upper glutes; light loading, more of a finisher."],alts:["Banded Side Steps", "Cable Abduction", "Side-Lying Leg Raise"]},
  {n:"Monster Walk",m:["Glute Med"],e:"cable",lib:1,d:1,h:[2.5, "Band walking for the side glutes: activation work."],x:"Walking forward and back in a half squat with a band around the legs.",c:["Band above the knees or around the ankles.", "Half squat, feet wide.", "Step diagonally, keeping the band tight."]},
  {n:"Side-Lying Leg Raise",m:["Glute Med"]},
  // Adductors
  {n:"Cable Adduction (inner)",m:["Adductors"],lib:1},
  {n:"Copenhagen Plank",m:["Adductors", "Core"],lib:1},
  {n:"Cossack Squat",m:["Adductors", "Quads", "Glutes"],lib:1},
  {n:"Hip Adduction",m:["Adductors"],lib:1},
  {n:"Lateral Lunge",m:["Adductors", "Quads", "Glutes"],e:"free",v:"Home",lib:1,d:2,h:[3.5, "Stretches the inner thigh under load, in a side-to-side direction most training skips."],x:"A lunge out to the side, for inner thighs, quads and glutes.",c:["Step wide to one side and sit back into that hip.", "Trailing leg straight, both feet flat.", "Push back to the middle."]},
  {n:"Side-Lying Hip Adduction",m:["Adductors"],e:"body",v:"Home",bw:0.12,lib:1,d:1,h:[2.5, "Inner-thigh work with no equipment; light, so add an ankle weight to progress."],x:"Lying on your side and lifting the bottom leg.",c:["Top leg bent, foot planted in front.", "Lift the straight bottom leg.", "Lower slowly."]},
  // Calves
  {n:"Calf Raises",m:["Calves"],h:[3.5, "Effective when you hit a full stretch each rep."],alts:["Seated Calf Raise", "Leg-Press Calf Raise", "Single-Leg Calf Raise"]},
  {n:"Donkey Calf Raise",m:["Calves"],lib:1,h:[4, "Bent at the hip, the calves sit at a longer stretch than in a standing raise."]},
  {n:"Leg-Press Calf Raise",m:["Calves"],e:"machine",lib:1},
  {n:"Seated Calf Raise",m:["Calves"],lib:1},
  {n:"Seated Dumbbell Calf Raise",m:["Calves"],e:"free",lib:1,d:1,h:[3.5, "Bent-knee calf work for the soleus when there's no seated calf machine."],x:"Sitting with dumbbells on your knees and raising the heels, for the soleus, the lower calf muscle.",c:["Balls of the feet on a plate or step.", "Dumbbells resting on the knees.", "Full stretch at the bottom, pause at the top."]},
  {n:"Single-Leg Calf Raise",m:["Calves"],lib:1},
  {n:"Smith Machine Calf Raise",m:["Calves"],lib:1,h:[4, "Calves with a guided bar — simple to load heavy and hold the stretch."]},
  {n:"Standing Calf Raise",m:["Calves"],e:"machine",h:[4, "Full stretch at the bottom — train the whole range."],x:"Builds the calves through a full stretch-to-squeeze range.",c:["Drop the heels for a deep stretch.", "Rise all the way onto the toes.", "Pause at the top, lower slowly."],alts:["Seated Calf Raise", "Leg-Press Calf Raise", "Single-Leg Calf Raise"]},
  {n:"Tibialis Raise",m:["Calves"],lib:1,h:[3, "Trains the shin — a small muscle, but it balances the calf and helps the ankles."]},
  // Core
  {n:"Ab Wheel Rollout",m:["Core"],h:[3.5, "A hard anti-extension stretch for the abs."],x:"A brutal anti-extension drill — the abs fight to stop the spine sagging.",c:["Brace hard, tuck the ribs.", "Roll out only as far as you keep a flat back.", "Pull back with the abs, not the arms."],alts:["Cable Crunch", "Hanging Leg Raise", "Weighted Plank"]},
  {n:"Ab-Machine Crunch",m:["Core"]},
  {n:"Bear Crawl",m:["Core", "Front Delts", "Quads"],e:"body",t:true,lib:1,d:2,h:[2, "Conditioning and shoulder stability more than size; log it in seconds."],x:"Crawling on hands and feet with the knees just off the floor.",c:["Knees a few centimetres off the floor, back flat.", "Move the opposite hand and foot together.", "Small steps, hips low."]},
  {n:"Bicycle Crunch",m:["Core"],lib:1},
  {n:"Bird Dog",m:["Core"],lib:1},
  {n:"Body Saw",m:["Core"],e:"body",v:"Home",bw:0.3,lib:1,d:3,h:[3.5, "Rocking back from a forearm plank loads the abs like an ab wheel."],x:"In a forearm plank with the feet on sliders, rocking the body forward and back from the shoulders.",c:["Forearm plank, feet on sliders or a towel.", "Push back from the elbows, then pull forward.", "Keep the hips in line."]},
  {n:"Cable Crunch",m:["Core"],h:[3.5, "Loadable ab work you can actually progress."],x:"Loaded ab flexion you can progress like any other lift.",c:["Round the spine — ribs toward hips.", "Keep the hips still; it isn't a hinge.", "Control back to the stretch."],alts:["Ab-Machine Crunch", "Hanging Leg Raise", "Decline Crunch"]},
  {n:"Cable Rotation",m:["Core"],lib:1},
  {n:"Cable Side Bend",m:["Core"],e:"cable",lib:1,d:1,h:[2.5, "Loaded side bending for the obliques with steady tension; keep it moderate."],x:"Standing side-on to a low pulley and bending away from it.",c:["Handle in the hand nearest the low pulley.", "Bend away from the stack, then let it draw you back.", "Keep the hips still."]},
  {n:"Cable Woodchopper",m:["Core"],lib:1},
  {n:"Captain's Chair Raise",m:["Core"]},
  {n:"Cat-Cow",m:["Core"],lib:1},
  {n:"Crunch",m:["Core"],e:"body",lib:1,d:1,h:[3, "The basic ab curl. Hold a plate, or move to cable crunches, to keep progressing."],x:"Curling the shoulders off the floor toward the hips: the simplest direct ab exercise.",c:["Knees bent, lower back on the floor.", "Curl the ribs toward the hips.", "Lower with control; don't pull on your neck."]},
  {n:"Dead Bug",m:["Core"],lib:1},
  {n:"Decline Crunch",m:["Core"]},
  {n:"Decline Sit-Up",m:["Core"],lib:1,d:2,h:[3.5, "Loadable ab flexion through a long range — hold a plate to progress like any lift."],x:"A loaded-friendly sit-up — the decline adds range and lets you hold a plate to progress the abs like any lift.",c:["Anchor the feet, round up one vertebra at a time.", "Don't yank the neck — lead with the ribs.", "Lower slowly; add a plate once bodyweight is easy."]},
  {n:"Dragon Flag",m:["Core"],e:"body",v:"Park",bw:0.3,lib:1,d:5,h:[3.5, "An advanced full-body lever: very hard anti-extension work for the abs."],x:"Lying on a bench holding on behind your head, lifting the body straight up and lowering it as one rigid piece.",c:["Grip the bench behind your head.", "Body rigid from shoulders to toes.", "Lower slowly; bend the knees to make it easier."],no:["Don’t let the hips sag out of line.", "Don’t rest on your neck — the weight sits on the upper back."]},
  {n:"Dumbbell Side Bend",m:["Core"],lib:1,h:[2.5, "Loaded lateral flexion for the obliques; modest, and easy to overdo."]},
  {n:"Flutter Kicks",m:["Core"],lib:1,d:1,h:[2.5, "High-rep lower-ab endurance — light, best as a finisher."],x:"A high-rep lower-ab and hip-flexor burner that trains the abs to hold a hollow position under fatigue.",c:["Press the low back into the floor.", "Small, quick alternating kicks with straight legs.", "Keep breathing — don't let the back arch."]},
  {n:"Hanging Knee Raise",m:["Core"],lib:1,d:2,h:[3, "Scalable hanging ab work; progress to straight legs, then add ankle weight."],x:"A scalable lower-ab builder — easier than the straight-leg raise, with the same anti-swing demand.",c:["Hang still, no swinging.", "Curl the knees up toward the chest, rounding the pelvis.", "Lower slowly under control."]},
  {n:"Hanging Leg Raise",m:["Core"],h:[3.5, "Lower abs and hip flexors with a useful stretch."],x:"Trains the lower abs and hip flexors with a strong anti-swing demand.",c:["Start from a controlled hang, no swinging.", "Raise the legs with intent.", "Lower slowly — that's the work."],alts:["Lying Leg Raise", "Captain's Chair Raise", "Reverse Crunch"]},
  {n:"Hanging Oblique Knee Raise",m:["Core"],e:"body",lib:1,d:3,h:[3, "Hanging knee raises to the side: obliques and lower abs together."],x:"From a hang, raising the knees up and toward one side, alternating.",c:["Hang still, no swing.", "Bring both knees up toward one shoulder.", "Lower under control, then switch sides."]},
  {n:"Hanging Windshield Wipers",m:["Core"],e:"body",bw:0.18,lib:1,d:5,h:[3, "Advanced rotation from a hang; get strict toes-to-bar first."],x:"Hanging with the legs raised to the bar and sweeping them from side to side.",c:["Legs up at the bar, straight or bent.", "Rotate them to one side, then the other.", "Move slowly; don't swing."]},
  {n:"Heel Touches",m:["Core"],e:"body",bw:0.18,lib:1,d:1,h:[2, "Side-to-side oblique endurance work, not a size driver."],x:"Lying with knees bent and shoulders lifted, reaching side to side to tap each heel.",c:["Shoulders off the floor the whole set.", "Reach to one heel, then the other.", "Keep the lower back down."]},
  {n:"Hollow Hold",m:["Core"]},
  {n:"Hollow Hold (sec)",m:["Core"],h:[2.5, "An anti-extension hold — superb for control, modest for size."],x:"An isometric that teaches a braced, hollow core — the basis of every hard lift.",c:["Press the low back into the floor.", "Reach arms and legs long.", "Breathe shallow and hold the brace."],alts:["Plank", "Leg Raises", "Dead Bug"]},
  {n:"Hollow Hold + Leg Raises",m:["Core"]},
  {n:"Jackknife Sit-Up",m:["Core"],e:"body",lib:1,d:2,h:[3, "Arms and legs meet in the middle: hard work along the whole length of the abs."],x:"Lying flat and raising straight arms and straight legs to meet over the hips.",c:["Start long: arms overhead, legs straight.", "Lift both to meet above the hips.", "Lower slowly without touching down."]},
  {n:"Kettlebell Suitcase Carry",m:["Core", "Side Delts"],lib:1,d:2,h:[3, "Single-side carry that hammers the obliques to resist the lean."]},
  {n:"Kettlebell Windmill",m:["Core", "Hamstrings"],lib:1,d:4},
  {n:"L-Sit",m:["Core"],lib:1,d:4,h:[3, "A hard isometric for the abs and hip flexors — superb control, modest for size."],x:"A brutal isometric — the abs and hip flexors hold the legs out straight while the arms support your weight.",c:["Press the floor or parallettes down hard, shoulders away from the ears.", "Lift the legs to horizontal, toes pointed.", "Hold; build the time, or tuck the knees to scale."]},
  {n:"Landmine Rotation",m:["Core"],lib:1},
  {n:"Leg Raises",m:["Core"]},
  {n:"Lying Leg Raise",m:["Core"],lib:1},
  {n:"Medicine Ball Rotational Throw",m:["Core"],lib:1},
  {n:"Medicine Ball Slam",m:["Core", "Lats"],e:"free",lib:1,d:2,h:[2, "Explosive slams for power and conditioning, not size."],x:"Lifting a slam ball overhead and throwing it hard into the floor.",c:["Use a dead (non-bouncing) slam ball.", "Reach tall, then slam with the whole body.", "Squat to pick it up; don't round your back."]},
  {n:"Mountain Climbers",m:["Core"],lib:1},
  {n:"Oblique Crunch",m:["Core"],e:"body",lib:1,d:1,h:[2.5, "A side-bending crunch for the obliques; light, so use it as a finisher."],x:"A crunch with the knees dropped to one side, bringing in the obliques.",c:["Knees dropped to one side.", "Curl the ribs toward the top hip.", "Slow on the way down."]},
  {n:"Pallof Press",m:["Core"],lib:1},
  {n:"Plank",m:["Core"],lib:1},
  {n:"Plank Shoulder Taps",m:["Core"],e:"body",t:false,bw:0.3,lib:1,d:1,h:[2.5, "Anti-rotation from a plank; add reps while the hips stay still."],x:"Tapping each shoulder from a high plank without letting the hips rock.",c:["High plank, feet wider than the hips.", "Tap the opposite shoulder, one hand at a time.", "Keep the hips level."]},
  {n:"Reverse Crunch",m:["Core"],lib:1},
  {n:"Rotary Torso",m:["Core"],lib:1,h:[2.5, "Loaded trunk rotation. Go light — the lumbar spine rotates very little by design."]},
  {n:"Russian Twist",m:["Core"],lib:1},
  {n:"Side Plank",m:["Core"],lib:1},
  {n:"Sit-Up",m:["Core"],e:"body",lib:1,d:1,h:[3, "Full trunk flexion through a long range; anchor the feet or hold a plate."],x:"Sitting all the way up from lying down: abs and hip flexors through a long range.",c:["Feet anchored or knees bent.", "Curl up one vertebra at a time.", "Lower slowly back down."]},
  {n:"Stability Ball Crunch",m:["Core"],e:"body",lib:1,d:1,h:[3.5, "The ball lets the abs start from a stretch, for more range than a floor crunch."],x:"A crunch lying back over an exercise ball.",c:["Ball under your lower back, feet wide.", "Let your upper back drape over the ball.", "Crunch up to the ribs; don't sit all the way up."]},
  {n:"Suitcase Carry",m:["Core", "Forearms"]},
  {n:"Toes-to-Bar",m:["Core", "Lats"],lib:1,d:4,h:[3.5, "Full hip-and-trunk flexion under a long lever — strong lower-ab builder."],x:"An advanced hanging raise — full hip and trunk flexion, with the lats and grip working hard to control the swing.",c:["Start from a controlled hollow hang.", "Drive the toes to the bar with straight-ish legs.", "Lower with control, no kipping."]},
  {n:"Turkish Get-Up",m:["Core", "Front Delts", "Glutes"],lib:1,d:5,h:[3, "A full-body stability and shoulder-control drill — superb skill, modest for size."],x:"Stand up and lie back down with a bell locked overhead — unmatched for shoulder stability and control.",c:["Eyes on the bell, arm locked vertical throughout.", "Move slowly through each step — roll, post, bridge, lunge, stand.", "Reverse the steps with the same control."],alts:["Kettlebell Windmill", "Pallof Press", "Suitcase Carry"]},
  {n:"V-Up",m:["Core"],lib:1,d:2,h:[3, "Hits the abs top and bottom at once; chase clean reps, then slow the lower."],x:"A full-body crunch — reach the hands and feet together so the abs flex top and bottom at once.",c:["Lie long, arms overhead.", "Fold to a V, hands toward the toes.", "Lower slowly without slamming the legs down."]},
  {n:"Weighted Decline Crunch",m:["Core"],lib:1},
  {n:"Weighted Plank",m:["Core"]},
  // Neck
  {n:"Chin Tuck",m:["Neck"]},
  {n:"Chin Tucks",m:["Neck"]},
  {n:"Neck Curl",m:["Neck"],lib:1,h:[3, "Direct neck flexor work — start very light and keep the reps slow."]},
  {n:"Neck Extension",m:["Neck"],lib:1,h:[3, "Builds the back of the neck; go light, and never force the end range."]},
  // (no muscles)
  {n:"Chin-Up",lib:1}
];
const MUSCLES={}, ALTS={}, LIBRARY=[], EXPLAIN={}, DIFF={}, DONTS={}, MORE_CUES={}, HSCORE={};
const EX_EQUIP={}, EX_VENUE={}, EX_TIMED=new Map(), EX_BWF=new Map(), EX_HOLDF=new Map();
EX.forEach(x=>{ const n=x.n;
  if(x.m) MUSCLES[n]=x.m; if(x.alts) ALTS[n]=x.alts; if(x.lib) LIBRARY.push(n);
  if(x.x!=null||x.c) EXPLAIN[n]=Object.assign({},x.x!=null?{why:x.x}:{},x.c?{cues:x.c}:{});
  if(x.d!=null) DIFF[n]=x.d; if(x.no) DONTS[n]=x.no; if(x.more) MORE_CUES[n]=x.more; if(x.h) HSCORE[n]=x.h;
  if(x.e) EX_EQUIP[n]={key:x.e, label:EQ_LABEL[x.e]}; if(x.v) EX_VENUE[n]=x.v;
  if(x.t!=null) EX_TIMED.set(n,x.t); if(x.bw!=null) EX_BWF.set(n,x.bw); if(x.hf!=null) EX_HOLDF.set(n,x.hf);
});
function venueFor(name){
  if(EX_VENUE[name]) return EX_VENUE[name];
  if(VENUE_GYM.indexOf(name)>=0) return "Gym";
  if(VENUE_HOME.indexOf(name)>=0) return "Home";
  const n=String(name).toLowerCase();
  // bands are purchased gear, not a zero-equipment home staple — they fall through to the loaded (gym) tier
  const k=equipFor(name).key;
  if(k==="free"||k==="machine"||k==="cable"||k==="kb") return "Gym";   // kettlebells are gym equipment here, not a no-equipment home item
  if(/pull.?up|chin.?up|\bdip\b|hanging|inverted|muscle.?up|pike|handstand|bar\b/.test(n)) return "Park";
  return "Home";
}
// the exercise list always groups by muscle; a top toggle filters by available equipment
function sectionKeyFor(name){ return muscleFor(name)[0]||"Other"; }
function sectionLabel(key){ return key; }
function sectionOrder(){ return MGROUPS.concat(["Other"]); }
// equipment availability: full gym → workout park (bars + bodyweight) → no equipment (bodyweight only)
const LEVELS=[["gym","Full gym"],["park","Park"],["none","No equipment"]];
function exLevel(name){ const v=venueFor(name); return v==="Gym"?"gym":(v==="Park"?"park":"none"); }
function levelAllows(name){ const l=exLevel(name);
  if(equipLevel==="gym") return true;
  if(equipLevel==="park") return l!=="gym";   // park bars + bodyweight
  return l==="none";                           // bodyweight only
}
function planVolume(plan){
  const totals={}, byEx={};
  (plan.workouts||[]).forEach(w=> (w.ex||[]).forEach(e=>{
    const groups=muscleFor(e.n), n=Math.max(1, parseInt(e.s)||3);
    byEx[e.n]=(byEx[e.n]||0)+n;
    groups.forEach((g,i)=> totals[g]=(totals[g]||0)+(i===0?n:n*0.5));
  }));
  return {totals, byEx};
}
// per-plan quality scores (0–5). Hypertrophy = set-weighted mean of the evidence-informed exercise ratings.
// Balance = muscle coverage + evenness + push/pull and quad/posterior symmetry.
function planScores(plan){
  let sw=0, ssum=0;
  (plan.workouts||[]).forEach(w=>(w.ex||[]).forEach(e=>{ if(!e.n) return; const s=Math.max(1,parseInt(e.s)||3); sw+=hScore(e.n).s*s; ssum+=s; }));
  const hyp = ssum ? sw/ssum : 0;
  const {totals}=planVolume(plan);
  const major=["Chest","Lats","Upper Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
  const vals=major.map(m=>totals[m]||0), nz=vals.filter(v=>v>0);
  const coverage=nz.length/major.length;
  const mean=nz.length?nz.reduce((a,b)=>a+b,0)/nz.length:0;
  const sd=nz.length?Math.sqrt(nz.reduce((a,b)=>a+(b-mean)*(b-mean),0)/nz.length):1;
  const even=mean?Math.max(0,1-(sd/mean)):0;
  const push=(totals.Chest||0)+(totals["Front Delts"]||0)+(totals["Side Delts"]||0)+(totals.Triceps||0), pull=(totals.Lats||0)+(totals["Upper Back"]||0)+(totals["Rear Delts"]||0)+(totals.Biceps||0);
  const ppl=(push&&pull)?Math.min(push,pull)/Math.max(push,pull):0;
  const quad=(totals.Quads||0), post=(totals.Hamstrings||0)+(totals.Glutes||0);
  const ql=(quad&&post)?Math.min(quad,post)/Math.max(quad,post):0;
  const balance = 5*(0.45*coverage + 0.25*even + 0.18*ppl + 0.12*ql);
  return { hyp:Math.round(hyp*10)/10, balance:Math.round(balance*10)/10 };
}
function round1(x){ return Math.round(x*10)/10; }
// estimated session length. Heavy compounds rest longest; supersetted accessories share one rest per round.
// rest used by the time ESTIMATE only (not the in-workout timer) — these are realistic elapsed rests, a touch over the prescribed minimum
function restSecFor(name){
  const n=String(name).toLowerCase();
  if(/squat|deadlift|bench press|overhead press|push press|weighted pull|weighted dip|romanian|hip thrust|t-bar|bent-over row|rack pull|trap-bar/.test(n)) return 180;
  if(/\bpress\b|\brow\b|pulldown|pull-?up|chin-?up|\bdip\b|lunge|split squat|leg press|hack|good morning|pull-through|leg curl|leg extension/.test(n)) return 130;
  if(muscleFor(name)[0]==="Core") return 60;
  return 90;
}
function exWork(name){ const r=restSecFor(name); return r>=180?55:r>=130?45:40; }
// per-exercise overhead — changing exercises takes ~3 min: walking to the station, waiting for / adjusting equipment, warm-up ramp sets, loading plates
function exSetup(name){ const r=restSecFor(name); return r>=180?210:r>=130?180:150; }
function workoutMinutes(w){
  if(!w || !w.ex || !w.ex.length) return 0;
  const ex=w.ex; let sec=360; let i=0;       // ~6 min general warm-up
  while(i<ex.length){
    const ss=ex[i].ss;
    if(ss){ let j=i; const grp=[]; while(j<ex.length && ex[j].ss===ss){ grp.push(ex[j]); j++; }
      const rounds=Math.max.apply(null, grp.map(g=>Math.max(1,parseInt(g.s)||3)));
      const workSum=grp.reduce((a,g)=>a+exWork(g.n),0);
      sec += 150 + rounds*workSum + rounds*Math.max(0,grp.length-1)*20 + Math.max(0,rounds-1)*105; i=j;
    } else { const e=ex[i], s=Math.max(1,parseInt(e.s)||3);
      sec += exSetup(e.n) + s*exWork(e.n) + Math.max(0,s-1)*restSecFor(e.n); i++; }
  }
  return Math.round(sec/60/5)*5;             // nearest 5 min
}
// a superset must stay in one gym area — group only consecutive isolation accessories that share equipment
// the physical gym area a move lives in — supersets only pair within the same one (no running across the gym)
function exArea(name){
  const k=equipFor(name).key;
  if(k==="cable"||k==="machine"||k==="body"||k==="kb") return k;
  const n=String(name).toLowerCase();   // split "free weights" into the dumbbell rack vs the barbell/rack platform
  if(/dumbbell|\bdb\b|goblet|hammer curl|arnold|one-arm|incline db|lateral raise|rear delt fly|overhead triceps|triceps extension|chest-supported|split squat|bulgarian|\blunge\b|step-up|single-leg/.test(n)) return "dumbbell";
  return "barbell";
}
function regroupSupersets(w, mode){
  if(!w||!w.ex) return;
  w.ex.forEach(e=>{ delete e.ss; });
  if(mode==="off") return;   // supersets disabled — leave every move as straight sets
  const ISO=["Side Delts","Rear Delts","Biceps","Triceps"], aggressive=mode==="aggressive";
  const pairable=e=>{ const m=muscleFor(e.n)[0]; if(m==="Core") return false; return aggressive ? true : ISO.indexOf(m)>=0; };
  const maxRun=aggressive?2:4;   // a superset pairs NON-COMPETING moves (no shared muscle, primary or secondary) at one station
  let gi=0, i=0;
  while(i<w.ex.length){
    if(pairable(w.ex[i])){ const ar=exArea(w.ex[i].n), used=new Set(muscleFor(w.ex[i].n)); let j=i+1;
      while(j<w.ex.length && (j-i)<maxRun && pairable(w.ex[j]) && exArea(w.ex[j].n)===ar && muscleFor(w.ex[j].n).every(m=>!used.has(m))){ muscleFor(w.ex[j].n).forEach(m=>used.add(m)); j++; }
      if(j-i>=2){ const tag=String.fromCharCode(97+gi++); for(let k=i;k<j;k++) w.ex[k].ss=tag; i=j; }
      else i++;
    } else i++;
  }
}
// ---- bodyweight exercises: load = (fraction of) bodyweight + any added weight ----
const BWLOAD={ "pull-up":1,"chin-up":1,"dip":1,"muscle-up":1,"push-up":0.65,"pike":0.66,
  "inverted":0.6,"backpack row":0.6,"row":0.6,"bulgarian":0.85,"split squat":0.85,"lunge":0.8,
  "pistol":0.9,"step-up":0.85,"glute bridge":0.5,"bridge":0.5,"nordic":0.7,"handstand":0.9 };
function isBW(name){ return equipFor(name).key==="body"; }
// ---- isometric / timed holds: logged by SECONDS, not reps (plank, hollow, wall sit, dead hang, L-sit…) ----
// \bhang\b matches "dead hang" but not "hanging" (that's a rep move); \bhold\b covers any "… Hold".
const TIMED_RE=/plank|hollow|\(sec\)|\bhold\b|wall sit|\bl-?sit\b|dead hang|\bhang\b(?! (power )?(clean|snatch))|isometric/i;
function isTimed(name){ return EX_TIMED.has(name) ? EX_TIMED.get(name) : TIMED_RE.test(String(name)); }
// fraction of bodyweight a hold supports — used for the time-based volume proxy
function holdFrac(name){ if(EX_HOLDF.has(name)) return EX_HOLDF.get(name);
  const n=String(name).toLowerCase();
  if(/dead hang|\bhang\b/.test(n)) return 1;       // whole bodyweight on the grip/lats
  if(/handstand/.test(n)) return 0.9;              // matches BWLOAD's rep-load for the same movement
  if(/\bl-?sit\b/.test(n)) return 0.9;
  if(/wall sit/.test(n)) return 0.6;
  if(/side plank|copenhagen/.test(n)) return 0.45;
  if(/reverse plank/.test(n)) return 0.5;
  if(/hollow/.test(n)) return 0.45;
  if(/superman/.test(n)) return 0.2;
  if(/plank/.test(n)) return 0.6;
  return 0.5;
}
const HOLD_SEC_PER_REP=3;                          // ~3s of time-under-tension ≈ one rep-equivalent
function bwLoadFrac(name){
  const n=String(name).toLowerCase();
  if(isTimed(name)) return 0;   // holds use the time-based proxy (see setVol/effVolume), not rep-volume
  if(EX_BWF.has(name)) return EX_BWF.get(name);
  // Postural / neck / scapular activation moves barely move bodyweight — counting them at the 0.65
  // default made e.g. Chin Tucks tally as much tonnage as a push-up. Treat them as a light fraction.
  if(/chin.?tuck|\bneck\b|wall slide|wall angel|scap(ula|ular)|snow.?angel|cat.?cow|bird.?dog|prone (y|t|w|i)\b|y-?raise|t-?raise|w-?raise/.test(n)) return 0.08;
  // core flexion (leg raises, crunches, sit-ups, twists): you move your legs/torso, not your whole bodyweight —
  // counting them at the 0.65 default massively overstated tonnage. ~0.18 of bodyweight is a fairer rep load.
  if(/leg.?raise|knee raise|flutter|toes.?to.?bar|v-?up|bicycle|russian twist|reverse crunch|crunch|\bsit-?up\b|captain|dead bug/.test(n)) return 0.18;
  // These have to be checked before the BWLOAD table below, whose "pull-up" and "dip" keys are
  // substrings of them and would otherwise charge the full bodyweight.
  if(/assisted/.test(n)) return 0.55;                 // the machine/band carries the rest
  if(/chair dip|bench dip/.test(n)) return 0.45;      // feet on the floor — not a parallel-bar dip
  if(/superman/.test(n)) return 0.15;                 // a prone extension lifts the torso, not the body
  if(/clamshell|fire.?hydrant/.test(n)) return 0.12;  // side-lying hip work moves one limb
  if(/glute.?ham/.test(n)) return 0.7;                // GHD raise, like the Nordic curl
  for(const k in BWLOAD){ if(n.includes(k)) return BWLOAD[k]; }
  return 0.65;
}
// effective session tonnage. mode "total" counts bodyweight load; "lifted" counts only external weight (conventional)
function effVolume(name, e, mode){
  mode = mode || "total";
  if(isTimed(name)){                                  // hold: seconds (in e.r) → rep-equivalents × hold load
    const secs=parseInt(e.r)||0, sets=(e.n!=null)?e.n:1, ext=parseFloat(e.w)||0, reps=secs/HOLD_SEC_PER_REP;
    if(mode==="lifted") return Math.round(ext*reps*sets);
    const load=bwNow()*holdFrac(name)+ext; if(load<=0||secs<=0) return 0;
    return Math.round(load*reps*sets);
  }
  if(isBW(name)){
    const ext=(parseFloat(e.w)||0)*(parseInt(e.r)||0)*((e.n!=null)?e.n:1);
    if(mode==="lifted") return Math.round(ext);
    const frac=bwLoadFrac(name); if(frac===0) return 0;
    const load=bwNow()*frac + (parseFloat(e.w)||0);
    return Math.round(load*(parseInt(e.r)||0)*((e.n!=null)?e.n:1));
  }
  return (e.v!=null) ? e.v : ((parseFloat(e.w)||0)*(parseInt(e.r)||0)*((e.n!=null)?e.n:1));
}
// effective load & volume for a SINGLE set (bodyweight counted in), for the live volume column & PR detection
function setLoad(name, w){ const wv=parseFloat(w)||0; if(isBW(name)){ const f=bwLoadFrac(name); return f? bwNow()*f+wv : wv; } return wv; }
function setVol(name, w, r){
  if(isTimed(name)){ const secs=parseInt(r)||0; if(secs<=0) return 0; return Math.round((bwNow()*holdFrac(name)+(parseFloat(w)||0))*(secs/HOLD_SEC_PER_REP)); }
  const reps=parseInt(r)||0; if(reps<=0) return 0; return Math.round(setLoad(name,w)*reps); }
// ---- what strength is read from (the strength trend, the 4-week forecast and what it learns): body weight and free weights ----
// The number on a machine or a cable depends on its pulleys, levers and friction, so it says little about strength elsewhere.
// freeLift: its sets count as training for the forecast. An exercise the person typed in counts only when its name says what
// it is done with or is a barbell classic, because an unknown name would otherwise pass for a free weight.
const FREE_WORDS=/barbell|dumbbell|bench press|overhead press|military press|\bohp\b|\brdl\b|romanian|\b(db|bb)\b|\bez\b|trap.?bar|landmine|sandbag|deadlift|squat|thruster|snatch|\bclean\b|\bjerk\b/i;
function freeLift(name){ const k=equipFor(name).key; if(/assisted/i.test(name)) return false;   // there the weight on the stack helps
  return k==="body" || k==="kb" || (k==="free" && (!!MUSCLES[name] || FREE_WORDS.test(name))); }
// strengthLift: and its best set can be turned into a one-rep max, so repetitions of a lift that moves a real load: an outside
// weight, or at least BODY_MIN of the body (a push-up is 0.65, a crunch 0.18)
const BODY_MIN=.45;
function strengthLift(name){ return freeLift(name) && !isTimed(name) && !/carry|throw|slam|gripper|roller|climb/i.test(name) && (!isBW(name) || bwLoadFrac(name)>=BODY_MIN); }
// the whole load of one rep in kg, for a person of kg kilograms: a pull-up lifts the body and what hangs from it
function strengthLoad(name, w, kg){ const x=parseFloat(w)||0; return isBW(name) ? bwLoadFrac(name)*kg+x : x; }
// push, pull or legs, for the strength page: the main muscle decides, so deadlifts and swings are legs (the hips lift them).
// Two pulls work the side of the shoulder first. Core and neck are none of the three: they count in the overall line alone.
const LIFT_GROUPS={ push:["Chest","Front Delts","Side Delts","Triceps"], pull:["Lats","Upper Back","Rear Delts","Biceps","Forearms"], legs:["Quads","Hamstrings","Glutes","Glute Med","Adductors","Calves","Lower Back"] };
function liftGroup(name){ if(/upright row|high pull/i.test(name)) return "pull"; const g=muscleFor(name)[0]; return Object.keys(LIFT_GROUPS).find(k=>LIFT_GROUPS[k].includes(g))||null; }
function fmtVol(v){ return v>=10000 ? (v/1000).toFixed(1).replace(/\.0$/,'')+'k' : ''+v; }

// what the other files use from this one
export {
  ALTS, DEFAULT_PLANS, DELOAD_AT, DIFF, DIFF_LABEL, DONTS, EQUIP, EX, EXPLAIN, GYM_BASEN, GYM_CTRL, GYM_QUORUM,
  GYM_RATIO, GYM_SESSGAP, HSCORE, ICON, KB_BALLISTIC, LIBRARY, MCOLOR, MGROUPS, MORE_CUES, MUSCLES, VENUE_GYM,
  VENUE_HOME, bwLoadFrac, difficultyFor, dontsFor, effVolume, equipFor, exArea, exLevel, explainFor, fmtVol, freeLift,
  gymControl, gymOf, gymVariable, hScore, isBW, isRotational, isTimed, levelAllows, liftGroup, listWords, muscleFor, planScores,
  planVolume, regroupSupersets, round1, scoreTag, sectionKeyFor, sectionLabel, sectionOrder, setVol, starHTML,
  strengthLift, strengthLoad, workoutMinutes
};
