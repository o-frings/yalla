// Yalla: the app itself (pages, workouts, plans, progress, settings). Loaded last; it starts the app.
// the entry module: data, sync, av3 and fig are imported first, in this order, so they evaluate in it
import {
  ALTS, DEFAULT_PLANS, DELOAD_AT, DIFF, DIFF_LABEL, DONTS, EQUIP, EX, EXPLAIN, GYM_BASEN, GYM_CTRL, GYM_QUORUM,
  GYM_RATIO, GYM_SESSGAP, HSCORE, ICON, KB_BALLISTIC, LIBRARY, MCOLOR, MGROUPS, MORE_CUES, MUSCLES, VENUE_GYM,
  VENUE_HOME, bwLoadFrac, difficultyFor, dontsFor, effVolume, equipFor, exArea, exLevel, explainFor, fmtVol, freeLift,
  gymControl, gymOf, gymVariable, hScore, isBW, isRotational, isTimed, levelAllows, listWords, muscleFor, planScores,
  planVolume, regroupSupersets, round1, scoreTag, sectionKeyFor, sectionLabel, sectionOrder, setVol, starHTML,
  liftGroup, strengthLift, strengthLoad, workoutMinutes
} from "./data.js";
import {
  $, ABSENT_MS, AGG, CLOUD_KEYS, DRAFT_TTL, ROSE_GAMMA, ROSE_MID, SUBGROUPS, _authSeen, _localSet, _msgThreadChan,
  _msgThreadUid, _nameCache, _reconciled, agoStr, assertUniqueIds, bindFriendTap, buildLiveState, bw, calib, cfont,
  closeReactUI, cloudAvailable, cloudConfigured, cloudDeleteData, cloudForcePush, cloudLogin, cloudLogout,
  cloudPublish, cloudReady, cloudTouchWorkout, cloudUser, cloudVerify, consistPost, dbHardened, dispName, drawRose,
  e2eBackupExists, endLive, expandLegacyMtot, extlog, feedSkyHTML, fitText, grantLive, haptic, hist, last, ledger,
  liveTick, mergeGrowingSettings, openChat, openLiveView, openMessages, openWorkoutDetail, pendingAddCode, plans,
  promptBackup, pushDisable, pushSubscribe, renderAccount, renderConversations, renderFeed, rest, ringsSharedToast,
  roseGroups, roseRadii, roseTotals, saveDisplayName, sb, setBw, setCalib, setExtlog, setHist, setLast, setLedger,
  setPendingAddCode, setPlans, setSb, setSettings, set_MsgThreadChan, set_MsgThreadUid, settings, sget, sset,
  ssetQuiet, swapOptions, timer, tombAdd, updateGymRow, updateLiveRow
} from "./sync.js";
import { AV3 } from "./av3.js";
import { FIG } from "./fig.js";
import { PUSH, access, recommend } from "./hsmodel.js";
// list and picker state only the app changes:
let equipLevel="gym";
let _noRise=false;
let _finPadDrop=null;
let exSort="az";
// session state only the app changes (declared here, where it is written; the other files read it):
let _syncOwner=false;
let _booting=true;
let draft={};
let swaps={};
let swapIdx=null;
let freeMode=false;
let _lastSetEl=0;
let _lastSetAt=0;
let _absenceAsked=false;
let sessGym=null;
let curWk=0;
let editing=null;
// app logic that read the app's state from data.js (so data.js needs nothing from the other files):
function muscleVolume(days, metric, volMode){
  metric=metric||"sets"; volMode=volMode||"total";
  const cutoff = days ? Date.now()-days*86400000 : 0;
  const totals={}, byEx={};
  Object.keys(hist).forEach(name=>{
    const groups=muscleFor(name);
    (hist[name]||[]).forEach(e=>{
      if(e.d>=cutoff){
        let amt;
        if(metric==="vol") amt = effVolume(name, e, volMode);
        else amt = ((e.n!=null) ? e.n : 1) * effortOf(e);   // effort-weighted: easy sets count as half
        byEx[name]=(byEx[name]||0)+amt;
        groups.forEach((g,i)=> totals[g]=(totals[g]||0)+(i===0?amt:amt*0.5));
      }
    });
  });
  if(metric==="vol"){
    // expand coarse legacy/cardio muscle tokens into the detailed groups so old logs still land on the radar
    const splitM=m=> m==="Shoulders" ? ["Front Delts","Side Delts","Rear Delts"]
                   : m==="Back" ? ["Lats","Upper Back","Lower Back"] : [m];
    // Resistance done elsewhere (kind:"muscle") counts in full; pure cardio never touches the radar; strength-y
    // activities (climbing, martial arts) contribute a fraction via the mvol baked in at log time. See ACTIVITIES.mf.
    (extlog||[]).forEach(e=>{ const v = e.kind==="muscle" ? e.vol : (e.mvol||0); if(!v) return;
      if(e.d>=cutoff && e.muscles && e.muscles.length){ const per=v/e.muscles.length;
        e.muscles.forEach(m=>{ const gs=splitM(m); gs.forEach(g=> totals[g]=(totals[g]||0)+per/gs.length); }); } });
  }
  return {totals, byEx};
}
// ---- confirm dialog (used for every deletion) ----
let _confirmYes=null;
function confirmAsk(msg, yesLabel, onYes, yesClass){ $("cMsg").textContent=msg; const y=$("cYes"); y.textContent=yesLabel||"Delete"; y.className=yesClass||"danger"; _confirmYes=onYes; $("confirmWrap").classList.add("show"); }
function confirmClose(){ $("confirmWrap").classList.remove("show"); _confirmYes=null; }
function bwNow(){
  if(bw && bw.length){ const latest=bw.reduce((a,b)=> b.d>a.d?b:a); const kg=parseFloat(latest.kg); if(kg>0) return kg; }
  return parseFloat(settings.goalStart)||75;
}
// body weight on a day, from the weigh-ins: their mean over the two weeks before (one morning says little), else the last
// earlier one, else the first there is. Null without weigh-ins.
function bwAt(t){ const A=(bw||[]).filter(x=>parseFloat(x.kg)>0); if(!A.length) return null; const before=A.filter(x=>x.d<=t), two=before.filter(x=>t-x.d<14*86400000);
  return two.length ? two.reduce((s,x)=>s+parseFloat(x.kg),0)/two.length : parseFloat((before.length ? before.reduce((a,x)=>x.d>a.d?x:a) : A.reduce((a,x)=>x.d<a.d?x:a)).kg); }
// the load a set moved in kg, for the strength trend and forecast: body weight included where the body is what is lifted
const liftLoad=(name,e,kg)=>strengthLoad(name, e.w, isBW(name) ? (kg!=null ? kg : bwAt(e.d)!=null ? bwAt(e.d) : bwNow()) : 0);
const liftMax=(name,e)=>e1rm(liftLoad(name,e),e.r);
function bestVol(name){ const h=hist[name]; if(!h||!h.length) return 0; let m=0; h.forEach(e=>{ const v=setVol(name,e.w,e.r); if(v>m) m=v; }); return m; }

// ---- session timer ----
function tmrFmt(s){ s=Math.floor(s); const m=Math.floor(s/60), ss=s%60; return m+":"+(ss<10?"0":"")+ss; }
function tmrElapsed(){ return timer.elapsed + (timer.running && timer.startedAt ? (Date.now()-timer.startedAt)/1000 : 0); }
function tmrRender(){
  $("tmrTime").textContent=tmrFmt(tmrElapsed());
  $("timerBar").classList.toggle("run", timer.running);
  $("tmrToggle").innerHTML = timer.running ? ICON.pause : ICON.play;
  $("tmrToggle").setAttribute("aria-label", timer.running ? "Pause the session timer" : "Resume the session timer");
  const paused = !timer.running && timer.elapsed>0;
  $("tmrLbl").textContent = paused ? "paused" : "";
  $("tmrReset").style.display = paused ? "" : "none";   // reset only once paused: a stray tap mid-set can't end the session
  updateTimerStick();
  updateTrainingState();
}
// A session is "underway" once the clock is running or paused mid-workout. In that state the Workout
// screen drops its setup chrome (start buttons, day toggle, header icons) so training fills the screen.
function sessionUnderway(){ return timer.running || timer.elapsed>0; }
// "Still training?" — offered when a session is open but no set has been completed for ABSENT_MS.
// On iOS the page is suspended while backgrounded, so this fires on RETURN rather than during the absence;
// a true push needs a push listener in sw.js, which doesn't exist. Finishing is non-destructive: the prompt
// saves through the normal Finish path, which counts time to the last set (B5).
function maybeAskFinish(){
  if(!plans.length) return;                       // init() hasn't finished loading yet
  if(_absenceAsked || !sessionUnderway() || !_lastSetAt) return;
  if($("confirmWrap") && $("confirmWrap").classList.contains("show")) return;
  const ago=Math.round((Date.now()-_lastSetAt)/60000); if(ago < ABSENT_MS/60000) return;
  _absenceAsked=true;                             // re-armed by the next completed set (see restStart)
  confirmAsk("No sets for "+ago+" minutes. Finish this workout? Your time counts up to your last set.",
             "Finish", ()=>{ try{ Promise.resolve($("saveBtn").onclick()).catch(()=>toast("Couldn't save — your sets are still here.")); }catch(e){} }, "go");
}
function updateTrainingState(){ const on=sessionUnderway(); document.body.classList.toggle("training", on);
  const tb=$("timersBar"); if(tb) tb.classList.toggle("idle", !on);   // no timer before a session: the first logged set starts it
  const ps=$("planSwitch"); if(ps) ps.disabled=on;   // no plan switching mid-session
  updateClearBtn(); }
// Pin the Workout title row, with the session and rest timers in it, to the top while a workout's underway (active timer
// OR a running rest). .stick makes the row sticky; .under fades in its frosted backdrop once the page has scrolled, so at the
// top of the page nothing changes.
function updateTimerStick(){
  const w=$("largeTitle"); if(!w) return;
  const rb=$("restBar");
  w.classList.toggle("stick", sessionUnderway() || !!(rb && rb.classList.contains("show")));
}
(function(){ const pg=$("pageWorkout"), lt=$("largeTitle"); if(!pg || !lt) return;
  const under=()=> lt.classList.toggle("under", pg.scrollTop>2);
  pg.addEventListener("scroll", under, {passive:true}); under(); })();
function tmrStart(){ if(timer.running) return; timer.startedAt=Date.now(); timer.running=true; timer.iv=setInterval(tmrRender,1000); tmrRender(); acquireWake(); }
function tmrPause(){ if(!timer.running) return; timer.elapsed=tmrElapsed(); timer.running=false; timer.startedAt=null; if(timer.iv){clearInterval(timer.iv);timer.iv=null;} tmrRender(); if(!(rest.iv&&rest.startedAt)) releaseWake(); }
function tmrReset(){ timer.elapsed=0; timer.running=false; timer.startedAt=null;
  _lastSetEl=0; _lastSetAt=0; _absenceAsked=false;   // a reset session must not inherit a stale stamp
  document.querySelectorAll("#exlist .setrow").forEach(r=>r.dataset.rested="");
  if(typeof _prCelebrated!=="undefined") _prCelebrated.clear();   // a new session celebrates its own PR sets
  if(timer.iv){clearInterval(timer.iv);timer.iv=null;} tmrRender(); if(!(rest.iv&&rest.startedAt)) releaseWake(); }
$("tmrToggle").onclick=()=> timer.running ? tmrPause() : tmrStart();
$("tmrReset").onclick=tmrReset;
tmrRender();
// ---- rest timer between sets ----
let _ac;
function beep(){ try{ _ac=_ac||new (window.AudioContext||window.webkitAudioContext)(); if(_ac.state==="suspended") _ac.resume();
  const o=_ac.createOscillator(), g=_ac.createGain(); o.connect(g); g.connect(_ac.destination);
  o.frequency.value=880; const t=_ac.currentTime; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.18,t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+0.4);
  o.start(t); o.stop(t+0.42); }catch(e){} }
// requestPermission() returns a promise that REJECTS when called outside a user gesture, and a sync
// try/catch can't catch that — it surfaced as an unhandled rejection in the console every time a set was
// logged programmatically. Older Safari uses the callback form and returns undefined, hence the guard.
function ensureNotifyPerm(){ try{ if(window.Notification && Notification.permission==="default"){
  const p=Notification.requestPermission(); if(p && p.catch) p.catch(()=>{}); } }catch(e){} }
// Screen Wake Lock — keep the display awake while a set/rest is running so the timer stays visible without
// the phone sleeping. (A true lock-screen live countdown like Hevy's needs a native app / iOS Live Activity;
// a PWA can't render one. This is the feasible half: don't let the screen sleep mid-workout.)
let _wakeLock=null;
async function acquireWake(){ try{ if("wakeLock" in navigator && !_wakeLock){ _wakeLock=await navigator.wakeLock.request("screen"); _wakeLock.addEventListener("release",()=>{ _wakeLock=null; }); } }catch(e){} }
function releaseWake(){ try{ if(_wakeLock){ _wakeLock.release(); _wakeLock=null; } }catch(e){} }
// the OS drops a wake lock when the tab backgrounds; re-acquire on return if a timer is still active
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState!=="visible") return;
  // repaint both clocks on return: the intervals are throttled or frozen while backgrounded, so the
  // displayed time can be minutes stale even though the underlying Date.now() maths is sound
  if(timer.running||timer.elapsed>0) tmrRender();
  if(rest.iv&&rest.startedAt){ rest.elapsed=Math.max(0,Math.round((Date.now()-rest.startedAt)/1000)); restRender(); }
  if(timer.running || (rest.iv && rest.startedAt)) acquireWake();
  maybeAskFinish(); });
setInterval(()=>{ try{ maybeAskFinish(); }catch(e){} }, 60000);
function restRender(){ const t=rest.elapsed; $("restTime").textContent=tmrFmt(t);
  $("restProg").style.width=(rest.target?Math.max(0,Math.min(100,(t/rest.target)*100)):0)+"%"; }
// counts UP from 0; called fresh every time a set is finished so rest never carries over between sets
function restStart(sec){ _lastSetEl=tmrElapsed(); _lastSetAt=Date.now(); _absenceAsked=false;
  rest.target=Math.max(5, sec||(shortOn()?Math.min(SHORT_REST,settings.restSec||180):settings.restSec)||180); rest.elapsed=0; rest.startedAt=Date.now(); rest.alerted=false; ensureNotifyPerm();
  $("restBar").classList.remove("done"); restRender(); restShow(true); acquireWake();
  if(rest.iv) clearInterval(rest.iv);
  rest.iv=setInterval(()=>{ rest.elapsed=Math.max(0,Math.round((Date.now()-rest.startedAt)/1000)); restRender(); if(!rest.alerted && rest.elapsed>=rest.target) restReached(); }, 250); }
function restStop(){ if(rest.iv){ clearInterval(rest.iv); rest.iv=null; } rest.startedAt=null; $("restBar").classList.remove("done"); restShow(false); if(!timer.running) releaseWake(); }
// The rest pill lives in the pinned title row, so showing or hiding it changes how far down the cards start. The page
// scrolls by the same amount, so the cards stay put: the rest starts as a set is completed, often by a tap on the next
// field, and that field must not slide away from the finger.
function restShow(on){ const rb=$("restBar"), pg=$("pageWorkout"), ref=$("strengthWrap");
  if(rb.classList.contains("show")===on){ updateTimerStick(); return; }
  const y0=ref ? ref.getBoundingClientRect().top : 0;
  rb.classList.toggle("show", on); updateTimerStick();
  const d=ref ? ref.getBoundingClientRect().top-y0 : 0;
  if(pg && d) pg.scrollTop=Math.max(0, pg.scrollTop+d); }
function restReached(){ rest.alerted=true;
  if(navigator.vibrate) try{ navigator.vibrate([0,220,120,220]); }catch(e){}
  try{ if(window.Notification && Notification.permission==="granted") new Notification("Rest done 💪", {body:"Time for your next set.", tag:"yalla-rest", renotify:true}); }catch(e){}
  beep(); toast("Rest target reached — next set!", true);
  $("restBar").classList.add("done"); }  // keep counting up until the next set restarts it (or skip)
function restAdjust(d){ if(!$("restBar").classList.contains("show")) return; rest.target=Math.max(15,Math.min(1800,rest.target+d)); if(!shortOn()){ settings.restSec=rest.target; sset("settings",settings); } if(rest.elapsed<rest.target){ rest.alerted=false; $("restBar").classList.remove("done"); } restRender(); }
// set the rest target to an exact value (also the saved default for next time)
function restSetTarget(sec){ rest.target=Math.max(5,Math.min(1800,Math.round(sec))); if(!shortOn()){ settings.restSec=rest.target; sset("settings",settings); }
  if(rest.elapsed<rest.target){ rest.alerted=false; $("restBar").classList.remove("done"); } restRender(); }
// Parse a rest duration. With a colon it's mm:ss. Without one — the case a numeric keypad forces, since
// it has no colon — digits are read microwave-style (last two = seconds, the rest = minutes): "300" → 3:00,
// "130" → 1:30, "90" → 1:30, "45" → 0:45. This fixes "type 300 for 3:00 and it jumps to 5:00" (300 s).
function parseRest(v){ v=String(v).trim(); if(!v) return 0;
  if(v.indexOf(":")>=0){ const p=v.split(":"); return (parseInt(p[0])||0)*60+(parseInt(p[1])||0); }
  const d=parseInt(v.replace(/\D/g,""))||0; return Math.floor(d/100)*60 + (d%100); }
// tap the time → type an exact rest (mm:ss or seconds). The live counter is paused on the swapped-in input.
let _restEditing=false;
function restEdit(){ if(_restEditing || !$("restBar").classList.contains("show")) return; _restEditing=true;
  const span=$("restTime"), inp=document.createElement("input");
  inp.type="text"; inp.inputMode="numeric"; inp.className="restedit"; inp.value=tmrFmt(rest.target); inp.setAttribute("aria-label","Set rest time");
  span.style.display="none"; span.parentNode.insertBefore(inp, span.nextSibling); inp.focus(); inp.select();
  const done=commit=>{ if(!_restEditing) return; _restEditing=false;
    if(commit){ const sec=parseRest(inp.value); if(sec) restSetTarget(sec); }
    inp.remove(); span.style.display=""; restRender(); };
  inp.onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); done(true); } else if(e.key==="Escape"){ done(false); } };
  inp.onblur=()=>done(true);
}
$("restSkip").onclick=restStop;
$("restMinus").onclick=()=>restAdjust(-15);
$("restPlus").onclick=()=>restAdjust(15);
$("restTime").onclick=restEdit;
$("exlist").addEventListener("change", e=>{ if(!e.target.classList||(!e.target.classList.contains("w")&&!e.target.classList.contains("r"))) return;
  const row=e.target.closest(".setrow"); if(!row) return;
  const g=row.closest(".group"), name=g&&g.dataset.ex;
  const wv=row.querySelector(".w").value.trim(), rv=row.querySelector(".r").value.trim();
  // a set is "done" once reps are in and either a weight is entered, it's a timed hold, or it's a
  // bodyweight move (no weight needed) — the bodyweight case is why rest sometimes didn't start.
  // write-once per row: going back to fix a typo on set 1 used to send a running 2:40 rest back to 0:00,
  // and the blur fired by tapping Finish used to re-stamp the last-set time at Finish time
  if(!row.dataset.rested && rv!=="" && (wv!=="" || row.classList.contains("timed") || (name&&isBW(name)))){
    row.dataset.rested="1"; if(!timer.running && timer.elapsed===0) tmrStart(); restStart(); } captureDraft();
  refreshSetFocus(g); prSetDone(row); });
// Visual only: a logged set's number becomes a filled check disc. Same "done" rule as the rest-timer
// trigger; never changes what's logged.
function setRowDone(row, name){
  if(row.classList.contains("warm")) return false;
  const w=row.querySelector(".w"), r=row.querySelector(".r");
  const wv=w?w.value.trim():"", rv=r?r.value.trim():"";
  return rv!=="" && (wv!=="" || row.classList.contains("timed") || (name&&isBW(name)));
}
function refreshSetFocus(g){
  if(!g||!g.dataset) return; const name=g.dataset.ex;
  let done=0, total=0;
  let n=0;
  g.querySelectorAll(".setrow").forEach(row=>{
    const ok=setRowDone(row, name), was=row.classList.contains("done"), sn=row.querySelector(".sn");
    row.classList.toggle("done", ok);
    // pop the disc only when a set turns done after the row is on screen, not when a render restores it
    if(sn && ok && !was && row.dataset.seen){ sn.classList.add("justdone"); sn.addEventListener("animationend", ()=> sn.classList.remove("justdone"), {once:true}); }
    row.dataset.seen="1";
    const warm=row.classList.contains("warm"); if(!warm){ total++; n++; if(ok) done++; }   // warm-ups aren't working sets
    if(sn) sn.setAttribute("aria-label", warm ? "Warm-up set, tap to make it a working set" : "Set "+n+(ok?", done":"")+", tap to mark warm-up");
  });
  // The counter is injected rather than built into the two header templates (plan mode and free mode),
  // so there is one place that knows how to count a set as done.
  const head=g.querySelector(".exhead"); if(!head) return;
  let tag=head.querySelector(".setcount");
  if(!tag){ tag=document.createElement("span"); tag.className="setcount";
    const nm=head.querySelector(".nm");
    if(nm && nm.nextSibling) head.insertBefore(tag, nm.nextSibling); else head.appendChild(tag); }
  tag.textContent = total ? done+"/"+total : "";
  tag.setAttribute("aria-label", total ? done+" of "+total+" sets done" : "");
  tag.style.display = total ? "" : "none";
  tag.classList.toggle("all", total>0 && done===total);
}
// ---- per-set hold timer for isometric moves: tap the button to start a count-up, tap again to log the seconds ----
let hold={ row:null, startedAt:0, iv:null };
function holdStop(write){
  if(hold.iv){ clearInterval(hold.iv); hold.iv=null; }
  const row=hold.row, started=hold.startedAt; hold.row=null;
  if(!row) return;
  const btn=row.querySelector(".holdbtn"); if(btn){ btn.classList.remove("running"); btn.innerHTML=ICON.play; }
  if(write){ const secs=Math.max(1,Math.round((Date.now()-started)/1000)); const rEl=row.querySelector(".r"); if(rEl) rEl.value=secs;
    const g=row.closest(".group"); updateSetVol(row, g&&g.dataset.ex); captureDraft(); refreshSetFocus(g);
    restStart();   // the hold IS the set — start the rest clock once it ends
    if(!prSetDone(row) && navigator.vibrate) try{ navigator.vibrate([0,40,30,40]); }catch(e){} }
}
function holdStart(row){
  if(hold.row) holdStop(true);                       // only one hold at a time
  hold.row=row; hold.startedAt=Date.now();
  const btn=row.querySelector(".holdbtn"); if(btn) btn.classList.add("running");
  if(!timer.running && timer.elapsed===0) tmrStart();
  hold.iv=setInterval(()=>{ const b=hold.row&&hold.row.querySelector(".holdbtn"); if(b) b.textContent=Math.round((Date.now()-hold.startedAt)/1000)+"s"; }, 200);
}
$("exlist").addEventListener("click", e=>{ const b=e.target.closest(".holdbtn"); if(!b) return; e.preventDefault();
  const row=b.closest(".setrow"); if(!row) return;
  if(hold.row===row) holdStop(true); else holdStart(row); });
function activePlan(){ return plans.find(p=>p.id===settings.activePlanId) || plans[0]; }
// intended sessions/week: a built plan stores it; otherwise collapse A/B/C variants of the same
// slot ("Upper A"/"Upper B" → one session) so the activity ring's target isn't doubled by Variety.
function planSessionsPerWeek(plan){
  if(plan && plan.daysPerWeek) return plan.daysPerWeek;
  const rl=(plan&&plan.workouts||[]).filter(w=>w.rotate!==false);
  const slots=new Set(rl.map(w=>String(w.name||"").replace(/\s+[A-C]$/,"").trim().toLowerCase()));
  return slots.size || rl.length;
}
// Build a same-muscle rotation pool for an accessory: the move itself first, then curated/library
// alternatives that suit the user's level, experience and injuries (one per movement family). Cap 3.
function rotationPool(name, lvl, inj, exp, taken){
  // `taken` = names/families already used elsewhere in the same session, so a rotation can't
  // duplicate another move (e.g. rotate an accessory into the slot's own compound bench press).
  const primary=muscleFor(name)[0]||"", out=[name], fams=new Set([familyKey(name)]);
  const usedN=(taken&&taken.names)||new Set(), usedF=(taken&&taken.fams)||new Set();
  const add=n=>{ if(out.length>=3 || !n || out.includes(n) || usedN.has(n)) return;
    if((muscleFor(n)[0]||"")!==primary) return;
    const f=familyKey(n); if(fams.has(f) || usedF.has(f)) return;
    if(injuryBlocks(n,inj) || !allowsAt(n,lvl) || !suitsExp(n,exp)) return;
    fams.add(f); out.push(n); };
  (ALTS[name]||[]).forEach(add);
  if(out.length<3) exerciseLibrary().forEach(add);
  return out;
}
// Auto-rotation overlay: for the active slot, pick each tagged accessory's variant from its rot pool
// by how many times the slot has been completed. rotKeep = indices the user pinned back to the base.
let rot={}, rotKeep=new Set(), _rotSig=null;
function applyRotation(){
  rot={}; rotKeep=new Set();
  const p=activePlan(), w=p&&p.workouts[curWk];
  if(freeMode || !w) return;
  const cnt=(settings.slotDone&&settings.slotDone[p.id+"|"+w.name])||0;
  w.ex.forEach((e,xi)=>{ if(e.rot&&e.rot.length>1){ const pick=e.rot[cnt%e.rot.length]; if(pick&&pick!==e.n) rot[xi]=pick; } });
}
// recompute the pick only when the slot (or its completion count) changes, so a manual swap or "keep" re-render doesn't
// reshuffle the variety or wipe the user's pins
function syncRotation(){ const p=activePlan(), w=p&&p.workouts[curWk]; if(!w) return; const rsig=p.id+"#"+curWk+"#"+((settings.slotDone&&settings.slotDone[p.id+"|"+w.name])||0);
  if(rsig!==_rotSig){ _rotSig=rsig; applyRotation(); } }
function rotateList(p){ return p.workouts.filter(w=>w.rotate!==false); }
function nextRotateIndex(p){
  const ptr=settings.pointers[p.id]||0; const rl=rotateList(p);
  if(!rl.length) return -1;
  const w=rl[ptr%rl.length]; return p.workouts.indexOf(w);
}

async function init(){
  setSettings(Object.assign(settings, (await sget("settings"))||{}));
  _syncOwner = !!(((await sget("_syncMeta"))||{}).__owner);   // this device syncs an account: its first reconcile may bring another device's stars
  applyTheme();
  const stored = await sget("plans");
  setPlans(stored ? stored : JSON.parse(JSON.stringify(DEFAULT_PLANS)));
  setLast((await sget("lastsets")) || {});
  setBw((await sget("bodyweight")) || []);
  setHist((await sget("history")) || {});
  setExtlog((await sget("extlog")) || []);
  measures=(await sget("measures")) || []; health=await sget("health");
  draft = (await sget("draft")) || {};
  setLedger((await sget("predledger")) || []); setCalib((await sget("calib")) || lgFreshCalib());
  ledgerTick(false);   // score any forecasts whose horizon completed while the app was closed (no emission)
  if(settings.achUnlocked==null) settings.achUnlocked=unlockedIds();
  if(!settings.planStartAt) settings.planStartAt=Date.now();   // start the "freshen" clock for the active plan
  if(!settings.rest3){ if(settings.restSec===90) settings.restSec=180; settings.rest3=true; await sset("settings",settings); }   // default rest moved 90s→3min (one-time bump of the old default)
  if(!settings.bodyDefaultsCleared){                            // clear the old shipped body defaults (68/75/male) so untouched profiles read empty
    if(settings.goalStart===68) settings.goalStart=null;
    if(settings.goalTarget===75) settings.goalTarget=null;
    if(settings.sex==="male" && settings.heightCm==null && settings.bodyfatPct==null) settings.sex=null;
    settings.bodyDefaultsCleared=true; await sset("settings",settings);
  }
  if(!settings.examplesV4){                          // refresh the built-in example plans (must run before the legacy plan-specific migrations below)
    const oldEx=["pushpull","ppl","fullbody","marie","beginner-glp","advanced-intense","intermediate-balanced"];
    setPlans(plans.filter(p=> !oldEx.includes(p.id)));                       // drop the previous demo plans (user-built plans are kept)
    DEFAULT_PLANS.forEach(d=>{ if(!plans.some(p=>p.id===d.id)) plans.push(JSON.parse(JSON.stringify(d))); });
    if(!plans.length) setPlans(JSON.parse(JSON.stringify(DEFAULT_PLANS)));
    if(!plans.some(p=>p.id===settings.activePlanId)) settings.activePlanId=plans[0].id;
    settings.examplesV4=true;
    await sset("plans",plans); await sset("settings",settings);
  }
  if(!settings.examplesV5){                          // restore the "Glutes, Legs & Posture" example (dropped when V4 switched to standard splits) — additive only
    DEFAULT_PLANS.forEach(d=>{ if(!plans.some(p=>p.id===d.id)) plans.push(JSON.parse(JSON.stringify(d))); });
    settings.examplesV5=true;
    await sset("plans",plans); await sset("settings",settings);
  }
  if(!settings.examplesV8){                          // refresh example plans to the latest (brief titles + attributes; adds Minimalist 6-Day)
    const exIds=DEFAULT_PLANS.map(d=>d.id);
    setPlans(plans.filter(p=> !exIds.includes(p.id)));
    DEFAULT_PLANS.forEach(d=> plans.push(JSON.parse(JSON.stringify(d))));
    if(!plans.some(p=>p.id===settings.activePlanId)) settings.activePlanId=plans[0].id;
    settings.examplesV8=true;
    await sset("plans",plans); await sset("settings",settings);
  }
  if(!settings.armsSmoothed){
    // Only upgrade the original, untouched Upper/Lower plan — never a customized one.
    const pp=plans.find(p=>p.id==="pushpull");
    const oldNames=["Upper A","Lower A","Upper B","Lower B","Travel"];
    if(pp && pp.workouts.length===5 && pp.workouts.every((w,i)=>w.name===oldNames[i])){
      const fresh=DEFAULT_PLANS.find(p=>p.id==="pushpull");
      pp.name=fresh.name;
      pp.workouts.forEach((w,i)=>{ w.name=fresh.workouts[i].name; w.sub=fresh.workouts[i].sub; });
      const addArm=(w,ex,before)=>{ if(!w.ex.some(e=>e.n===ex.n)){ const idx=w.ex.findIndex(e=>e.n===before); w.ex.splice(idx<0?w.ex.length:idx,0,ex); } };
      addArm(pp.workouts[0], {n:"EZ-Bar Curl",t:"3 × 8–12",s:3}, "Hanging Leg Raise");
      addArm(pp.workouts[2], {n:"Triceps Pushdown",t:"3 × 10–15",s:3}, "Cable Crunch");
      await sset("plans",plans);
    }
    settings.armsSmoothed=true;
    await sset("settings",settings);
  }
  if(!settings.titlesSmoothed){
    const pp=plans.find(p=>p.id==="pushpull");
    if(pp && (pp.name==="Push / Pull (Intensity)" || pp.name==="Upper / Lower Strength")) pp.name="Upper & Lower Strength";
    const mp=plans.find(p=>p.id==="marie");
    if(mp && mp.name==="Marie · Glutes & Legs") mp.name="Marie's Glutes & Legs";
    settings.titlesSmoothed=true;
    await sset("plans",plans); await sset("settings",settings);
  }
  if(!settings.marieHomeAdded){
    const mp=plans.find(p=>p.id==="marie");
    if(mp && !mp.workouts.some(w=>w.name==="Home")){
      const fresh=DEFAULT_PLANS.find(p=>p.id==="marie"), home=fresh&&fresh.workouts.find(w=>w.name==="Home");
      if(home) mp.workouts.push(JSON.parse(JSON.stringify(home)));
      await sset("plans",plans);
    }
    settings.marieHomeAdded=true;
    await sset("settings",settings);
  }
  if(!settings.armsUpgraded){
    // Evidence-based upgrade: arm moves → their lengthened-position variants (greater stretch = more growth).
    const pp=plans.find(p=>p.id==="pushpull");
    if(pp && pp.name==="Upper & Lower Strength"){
      pp.workouts.forEach(w=> w.ex.forEach(e=>{
        if(e.n==="EZ-Bar Curl") e.n="Incline DB Curl";
        if(e.n==="Triceps Pushdown") e.n="Overhead Triceps Extension";
      }));
      await sset("plans",plans);
    }
    settings.armsUpgraded=true;
    await sset("settings",settings);
  }
  if(!settings.deltsIntegrated){
    // ensure every loaded upper-body day trains the side and rear delts directly (not just as press/row helpers)
    const pp=plans.find(p=>p.id==="pushpull");
    if(pp){
      const UPPER=["Chest","Lats","Upper Back","Front Delts","Side Delts","Rear Delts"];
      const addBeforeCore=(w,ex)=>{ if(w.ex.some(e=>e.n===ex.n)) return; const ci=w.ex.findIndex(e=>muscleFor(e.n)[0]==="Core"); if(ci>=0) w.ex.splice(ci,0,ex); else w.ex.push(ex); };
      pp.workouts.forEach(w=>{
        const prims=(w.ex||[]).map(e=>muscleFor(e.n)[0]);
        const isUpper=prims.some(m=>UPPER.indexOf(m)>=0), hasGym=(w.ex||[]).some(e=>exLevel(e.n)==="gym");
        if(!isUpper || !hasGym) return;
        if(prims.indexOf("Side Delts")<0) addBeforeCore(w, {n:"Lateral Raise", t:"3 × 12–20", s:3});
        if(prims.indexOf("Rear Delts")<0) addBeforeCore(w, {n:"Face Pulls", t:"3 × 15–20", s:3});
      });
      await sset("plans",plans);
    }
    settings.deltsIntegrated=true;
    await sset("settings",settings);
  }
  if(!settings.accessorySupersets){
    // pair up the small isolation accessories (delts/arms) on upper gym days so they're done as a time-saving superset
    const pp=plans.find(p=>p.id==="pushpull");
    if(pp){
      const ISO=["Side Delts","Rear Delts","Biceps","Triceps"];
      pp.workouts.forEach(w=>{
        if(!(w.ex||[]).some(e=>exLevel(e.n)==="gym")) return;
        const idx=w.ex.map((e,i)=>ISO.indexOf(muscleFor(e.n)[0])>=0?i:-1).filter(i=>i>=0);
        if(idx.length>=2) idx.forEach(i=>{ if(!w.ex[i].ss) w.ex[i].ss="a"; });
      });
      await sset("plans",plans);
    }
    settings.accessorySupersets=true;
    await sset("settings",settings);
  }
  if(!settings.supersetsByArea){
    // a superset must stay in one gym area — re-group so dumbbell moves pair together and cable moves stay separate
    const pp=plans.find(p=>p.id==="pushpull");
    if(pp){ pp.workouts.forEach(w=>{ if((w.ex||[]).some(e=>exLevel(e.n)==="gym")) regroupSupersets(w); });
      await sset("plans",plans); }
    settings.supersetsByArea=true;
    await sset("settings",settings);
  }
  if(!settings.sharingOptIn){
    // Feed sharing is now opt-in (off by default). Reset any prior auto-on default to off.
    settings.shareActivity=false; settings.sharingOptIn=true;
    await sset("settings",settings);
  }
  if(settings.shareLevel==null){
    // Migrate the old on/off toggle to the 4-level intensity scale. "On" mapped to summary-only
    // (the old behaviour never shared weights), so the conservative carry-over is level 1.
    settings.shareLevel = settings.shareActivity ? 1 : 0;
    await sset("settings",settings);
  }
  if(!settings.ssSameArea){   // re-pair every superset within one gym area (dumbbell/barbell/cable/machine/body)
    plans.forEach(p=> (p.workouts||[]).forEach(w=>{ if((w.ex||[]).some(e=>e.ss)) regroupSupersets(w,"accessory"); }));
    settings.ssSameArea=true;
    await sset("plans",plans); await sset("settings",settings);
  }
  if(!settings.activePlanId) settings.activePlanId = plans[0].id;
  checkStars({silent:true});   // close-out: weeks earned while the app was closed are recorded, never celebrated (no-op before the seed)
  travelAccrue(); await ssetQuiet("settings",settings);   // bank time in the current context + start this launch's clock
  const ni = nextRotateIndex(activePlan()); curWk = ni>=0?ni:0;
  await loadEvidence(); // load canonical evidence.json → builds the coach-tip pool + Learn library
  decideTip();          // pick this launch's coach tip (if any) before the first render
  assertUniqueIds();    // a duplicated id silently binds handlers to the wrong element
  // Bring a mid-workout session back after a reload or an app kill. The service worker reloads the page on
  // every deploy and iOS evicts backgrounded PWAs, so a zeroed clock on a screen full of logged sets was
  // the commonest "the timer bugs" report. ONE-SHOT here — never from applyDraft(), which re-runs on every
  // mid-session render and would snap a live clock backwards on every tap.
  if(draft.__mode==="free") freeMode=true;
  const _d=draft[draftSig()];
  if(_d && _d.tm && Date.now()-(_d.t||0) <= DRAFT_TTL){
    const gap=Date.now()-(_d.t||0);
    // count only up to the last moment the app actually saw you (draft.t is refreshed by every keystroke
    // and by flushDraft on pagehide) — a phone that evicted the tab overnight must not come back showing
    // a 14-hour workout.
    timer.elapsed=(_d.tm.e||0) + (_d.tm.rn && _d.tm.sa ? Math.max(0,((_d.t||Date.now())-_d.tm.sa)/1000) : 0);
    timer.running=false; timer.startedAt=null;
    _lastSetEl=_d.le||0; _lastSetAt=_d.la||0; sessGym=_d.gy||null;
    if(_d.tm.rn && gap < ABSENT_MS) tmrStart();   // short gap → pick the clock straight back up
    else tmrRender();                             // long gap → come back paused; maybeAskFinish offers Finish
  }
  renderAll();
  showTab("overview");   // open on the coach home
  hideSplash();          // UI is painted — fade out the launch splash
  // first run of week stars: count the existing history after first paint, silently (seedStars no-ops once seeded)
  if(!settings.stars || settings.stars.seededEmpty){ const seed=()=>{ if(settings.stars) return starOwnBackfill(); seedStars(); renderStarsEverywhere(); };
    if(window.requestIdleCallback) requestIdleCallback(seed, {timeout:2000}); else setTimeout(seed, 300); }
  if(!settings.objective){ const ob=$("onboardWrap"); if(ob) ob.classList.add("show"); }   // ask the objective up front
  try{ if(location.hash && location.hash.indexOf("LIFTLOG1:")>=0){ openImport(decodeURIComponent(location.hash.slice(1))); } }catch(e){}
  if(!watchFromHash(300)) watchPending(300);   // an Apple Watch workout link, or one still pending from before a reload
  maybeBackupNudge();
  _booting=false;
}
// Gentle reminder to export a backup — phone storage can be cleared, so a months-old log shouldn't live only on-device.
function maybeBackupNudge(){
  try{
    const hasData = (hist && Object.keys(hist).length) || (settings.sessions||0) > 0;
    if(!hasData) return;
    const ref = settings.lastBackupAt || settings.lastBackupNudgeAt;
    if(!ref){ settings.lastBackupNudgeAt = Date.now(); sset("settings", settings); return; } // start the clock on first session with data
    if((Date.now()-ref)/86400000 < 14) return;                                               // at most once every 14 days
    settings.lastBackupNudgeAt = Date.now(); sset("settings", settings);
    setTimeout(()=>toast("Tip: back up your log in Settings ⚙ → Your data. Phones can clear saved app data.", true), 1400);
  }catch(e){}
}
// renderAll was the one render path that ignored freeMode, so anything calling it mid-free-session (theme
// apply, plan save/delete, restore, boot resume) painted the plan day over the free workout — and the next
// captureDraft() then wrote those plan rows into draft["free"].
function renderAll(){ renderNav(); renderDash(); renderSeg(); if(freeMode) renderFree(); else renderWorkout(); }

// ================= dashboard =================
function renderNav(){
  renderWkHeader();
  $("bwGoalTxt").textContent = settings.goalTarget!=null ? settings.goalTarget+" kg" : "—";
}
// ================= overview (coach home) =================
function ovGreetWord(){ const h=new Date().getHours(); return h<5?"Still up":h<12?"Good morning":h<18?"Good afternoon":"Good evening"; }
// "Good morning, Sam" — the late-night one is a question, so its "?" goes after the name
function ovGreeting(){ const w=ovGreetWord(), nm=settings.displayName||settings.name; return w+(nm?", "+nm:"")+(w==="Still up"?"?":""); }
// muscles the active plan actually intends to train (its objective) — so we flag what the plan targets, not what it deliberately skips
function planScopeMuscles(plan){
  if(!plan) return MGROUPS.slice();                                   // no plan → balanced (all muscles in scope)
  const t=planVolume(plan).totals, max=Math.max(1, ...MGROUPS.map(g=>t[g]||0));
  const scope=MGROUPS.filter(g=> (t[g]||0) >= max*0.30);              // ≥30% of the top muscle = deliberately trained
  return scope.length ? scope : MGROUPS.slice();
}
// is the active plan a broad/balanced build, or focused on a few areas?
function planObjective(plan){
  const general={muscle:"muscle gain",strength:"strength",fatloss:"fat loss",fitness:"general fitness"}[settings.objective]||"balanced muscle build";
  if(!plan) return {label:general, scope:MGROUPS.slice(), balanced:true};
  const scope=planScopeMuscles(plan), balanced=scope.length>=8;
  const t=planVolume(plan).totals;
  const top=MGROUPS.slice().sort((a,b)=>(t[b]||0)-(t[a]||0)).filter(g=>(t[g]||0)>0).slice(0,3).map(g=>MSHORT[g]||g);
  const label = balanced ? general : (general+" · "+listWords(top));
  return {label, scope, balanced};
}
function ovUnderMuscles(){
  if(!Object.keys(hist).length) return [];                            // nothing logged yet — don't nag
  const scope=planScopeMuscles(activePlan());
  const wk=weeklyEquiv(muscleVolume(28,"sets").totals, 28);
  return scope.filter(g=> !NO_TARGET.has(g) && (wk[g]||0) < WEEKLY_SET_MIN);   // plan targets it, but logs are under the growth threshold (Neck exempt)
}
// a small, fading deck for the overview — surfaces only tips you haven't read yet, a few at a time.
// feature tips drop off automatically once you've used the feature; evergreen ones you dismiss.
function discoverTips(){
  const tips=settings.seenTips||{}, read=settings.discRead||{}, builtPlan=plans.some(p=>/^(custom|plan)/.test(p.id)), logged=Object.keys(hist).length>0, all=[];
  if(!builtPlan) all.push({id:"build",t:"Build a plan around your goal",s:"Pick your days, time and focus — I choose the split and exercises for you.",btn:"Build a plan",act:"build"});
  if(!logged) all.push({id:"log",t:"Log your first session",s:"Tap a set to record weight × reps. I track progress per exercise across plans.",btn:"Go to workout",act:"workout"});
  if(!tips.muscles) all.push({id:"muscles",t:"See your muscle balance",s:"A radar of weekly sets per muscle vs the growth target — spot gaps at a glance.",btn:"Muscle balance",act:"balance"});
  all.push({id:"repeat",t:"Log like last time",s:"On any workout, tap “Log like last time” to prefill last session — then just tweak and finish.",btn:"Go to workout",act:"workout"});
  all.push({id:"swap",t:"Swap for today or for good",s:"Tap an exercise's swap icon, then choose “Permanently” to change it in the plan itself.",btn:"Go to workout",act:"workout"});
  all.push({id:"about",t:"Coach notes per plan",s:"Open “About” at the top-right of the workout list for the plan's focus, split and what to watch.",btn:"Go to workout",act:"workout"});
  all.push({id:"swipe",t:"Swipe between pages",s:"Swipe left or right to move through Overview, Workout and Me — no need to reach the tab bar."});
  return all.filter(x=> !read[x.id]).slice(0,3);   // only unread, a few at a time
}
// remove a single tip in place (no full re-render — avoids a scroll jump / shake)
function dismissTip(id, card){
  settings.discRead=settings.discRead||{}; settings.discRead[id]=1; sset("settings",settings);
  if(!card){ return; }
  const wrap=card.parentElement; card.remove();
  const dots=wrap && wrap.nextElementSibling && wrap.nextElementSibling.classList.contains("discdots") ? wrap.nextElementSibling : null;
  const left=wrap ? wrap.querySelectorAll(".disccard").length : 0;
  if(!left){ const lbl=wrap.previousElementSibling; if(lbl && lbl.classList.contains("ed-label")) lbl.remove(); if(dots) dots.remove(); wrap.remove(); }
  else if(dots){ dots.innerHTML=Array.from({length:left},(_,i)=>'<span class="discdot'+(i===0?" on":"")+'"></span>').join(""); }
}
// Discover deck now lives on the Me tab (a persistent container we repopulate, so dismiss-by-id + rebuild)
function renderMeDiscover(){
  const wrap=$("meDiscover"), zone=$("meDiscZone"), dotsEl=$("meDiscDots"); if(!wrap) return;
  const dt=discoverTips();
  if(!dt.length){ if(zone) zone.style.display="none"; wrap.style.display="none"; if(dotsEl) dotsEl.style.display="none"; return; }
  if(zone) zone.style.display=""; wrap.style.display="";
  wrap.innerHTML=dt.map(d=>'<div class="group ovnudge disccard"><div class="pad"><button class="discx" data-tip="'+d.id+'" aria-label="Dismiss">✕</button><div class="ovbig sm" style="padding-right:20px;">'+esc(d.t)+'</div><p class="ovp" style="margin-top:8px;">'+esc(d.s)+'</p>'+(d.act?'<button class="btn wide ovdisc" data-act="'+d.act+'" data-tip="'+d.id+'" style="margin-top:16px;">'+esc(d.btn)+'</button>':'')+'</div></div>').join('');
  if(dotsEl){ if(dt.length>1){ dotsEl.style.display=""; dotsEl.innerHTML=dt.map((_,i)=>'<span class="discdot'+(i===0?' on':'')+'"></span>').join(''); } else dotsEl.style.display="none"; }
  wrap.querySelectorAll(".discx").forEach(x=> x.onclick=(ev)=>{ ev.stopPropagation(); dismissTip(x.dataset.tip); renderMeDiscover(); });
  wrap.querySelectorAll(".ovdisc").forEach(b=> b.onclick=()=>{ closeSheet("Library"); if(b.dataset.tip){ settings.discRead=settings.discRead||{}; settings.discRead[b.dataset.tip]=1; sset("settings",settings); } ovAct(b.dataset.act); });
  if(dt.length>1 && dotsEl){ const cards=wrap.querySelectorAll(".disccard");
    wrap.onscroll=()=>{ let best=0, bd=1e9; cards.forEach((c,i)=>{ const d=Math.abs(c.offsetLeft-wrap.scrollLeft); if(d<bd){bd=d;best=i;} });
      dotsEl.querySelectorAll(".discdot").forEach((el,i)=> el.classList.toggle("on", i===best)); }; }
}
// ===== "This week" rings detail — tap the overview rings to see what each one means + which muscles
// you've trained vs the ones your plan targets but you haven't hit yet =====
function ringRow(color,label,val,target,desc,unit,dec){
  const pct=target?Math.min(100,Math.round(val/target*100)):0, done=target&&val>=target;
  const shown = dec ? round1(val) : Math.round(val);
  return '<div class="ringrow"><div class="ringrowhd"><span class="rrdot" style="background:'+color+'"></span>'
    +'<span class="rrlbl">'+label+'</span>'
    +'<span class="rrval"'+(done?' style="color:'+color+'"':'')+'>'+shown+' <small>/ '+target+(unit?' '+unit:'')+'</small>'+(done?' ✓':'')+'</span></div>'
    +'<div class="rrbar"><i style="width:'+pct+'%;background:'+color+'"></i></div>'
    +'<p class="rrdesc">'+desc+'</p></div>';
}
function openRingsDetail(){ renderRingsDetail(); openSheet("Rings"); }
// Weekly ring targets from the GROWTH model + your objective (not the active plan's prescribed days):
// aim for a per-muscle weekly dose across the major groups, scaled by goal, so the rings measure "enough
// to grow toward your objective" rather than "did you run the plan". Sessions follow from the volume.
function growthRingTargets(){
  const perMuscle = ({ muscle:WEEKLY_SET_TARGET, strength:8, fatloss:8, fitness:7 })[settings.objective] || 8;
  const majors = GAUGE_GROUPS.length;                       // the major muscle groups a rounded week should cover
  const sets = Math.round(majors * perMuscle * 0.6);        // whole-body hard sets ≈ per-muscle dose across majors, deflated for shared compound work
  return { sess: Math.max(2, Math.min(6, Math.ceil(sets/15))), sets, muscles: 12 };
}
function renderRingsDetail(){
  const box=$("ringsBody"); if(!box) return;
  const cut=starWeekRange(starWeekId())[0]; let setsWk=0; const musWk=new Set();   // Monday to Sunday, as the home bars
  Object.keys(hist).forEach(n=>{ const gs=muscleFor(n); (hist[n]||[]).forEach(e=>{ if(e.d>=cut){ setsWk+=(e.n!=null?e.n:1)*effortOf(e); gs.forEach(g=>{ if(MGROUPS.indexOf(g)>=0) musWk.add(g); }); } }); });
  const f7=weekSessions(), _gt=growthRingTargets(), sessTarget=weekSessTarget(), setsTarget=_gt.sets, dose=cardioDoseWeek(weekSoFar());
  let h="";
  h+=ringRow("#ff6b3d","Sessions",f7,sessTarget,"Session-equivalents this week — a short session counts in proportion to the work done, so a couple of micro sessions add up to a full one. Aim for "+sessTarget+" to spread enough weekly volume for your goal.",null,true);
  h+=ringRow("#4dabf7","Hard sets",setsWk,setsTarget,"Working sets across every muscle this week — quality sets taken near failure are what drive growth.");
  // trained vs not-trained breakdown (the heart of the muscles ring), shown inside the Muscles row
  const scope=planScopeMuscles(activePlan());
  const trained=MGROUPS.filter(g=>musWk.has(g));
  const missing=scope.filter(g=>!musWk.has(g));
  let chips='<div class="ed-label" style="margin-top:12px;">Trained this week</div>';
  chips+= trained.length ? '<div class="muschips">'+trained.map(g=>'<span class="muschip on">'+esc(MSHORT[g]||g)+'</span>').join('')+'</div>'
                         : '<p class="rrdesc">Nothing logged yet this week — your first session lights these up.</p>';
  if(missing.length){ chips+='<div class="ed-label" style="margin-top:10px;">Your plan targets — not yet this week</div>'
    +'<div class="muschips">'+missing.map(g=>'<span class="muschip">'+esc(MSHORT[g]||g)+'</span>').join('')+'</div>'; }
  h+=ringRow("#51cf66","Muscles",musWk.size,12,"Distinct muscle groups you've trained this week. Spreading the work keeps you balanced and injury-resistant.").replace(/<\/div>$/, ()=>chips+'</div>');
  const cTgt=cardioTargetMins();
  if(cTgt>0) h+=ringRow("#9775fa","Cardio",dose,cTgt,"Effort-adjusted aerobic minutes — a vigorous minute counts up to ~2× an easy one (you logged "+cardioMinsWeek(weekSoFar())+" actual min).","min");
  h+='<div class="libteaser" id="ringsToMus" style="margin-top:8px;">See your full muscle balance →</div>';
  box.innerHTML=h;
  const done=[f7>=sessTarget, setsWk>=setsTarget, musWk.size>=12].concat(cTgt>0?[dose>=cTgt]:[]), shut=done.filter(Boolean).length;
  const lead=$("ringsLead"); if(lead){ lead.className="lh"+(shut===done.length?" good":""); lead.textContent=shut+" of "+done.length+" rings closed"; }
  const link=$("ringsToMus"); if(link) link.onclick=()=>{ closeSheet("Rings"); openMuscles(); };
}
function lastWorkoutTs(){ let m=0; Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ if(e.d>m) m=e.d; })); return m; }
// most recent logged rotational / anti-rotation move (0 = never) — drives the weekly rotational nudge
function lastRotationalTs(){ let m=0; Object.keys(hist).forEach(n=>{ if(!isRotational(n)) return; (hist[n]||[]).forEach(e=>{ if(e.d>m) m=e.d; }); }); return m; }
function daysOff(){ const t=lastWorkoutTs(); return t ? daysSince(t) : -1; }   // -1 = never logged
// a balanced no-equipment session, started in free mode
const HOME_MOVES=["Push-Ups","Pike Push-Ups","Reverse Lunge","Glute Bridge","Plank"];
function startHomeWorkout(){
  const s={}; HOME_MOVES.forEach(m=> s[m]=[]);
  draft["free"]={ t:Date.now(), s }; sset("draft", draft);
  if(settings.surprise){ settings.surprise=false; sset("settings",settings); }   // else the tab-show surprise pick clobbers this draft
  freeMode=true; swaps={};
  renderSeg(); renderFree();
  showTab("workout");
  toast("Home workout ready — no equipment needed. Let's go!");
}
// ===== Spontaneous session — a coherent split day picked from your recent training, goals & growth signal. =====
// Standard day templates (pool build-keys). We score each against what's slipping / stale / under-projected,
// surface the best few, fill them from the exercise engine, and seed each pick from what you last lifted.
const SPON_DAYS=[
  { id:"push",  name:"Push",       g:["chest","shoulders","sidedelts","triceps"] },
  { id:"pull",  name:"Pull",       g:["lats","upperback","reardelts","biceps"] },
  { id:"legs",  name:"Legs",       g:["quads","hamstrings","glutes","glute med","adductors","calves"] },
  { id:"upper", name:"Upper body", g:["chest","lats","upperback","shoulders","sidedelts","triceps","biceps"] },
  { id:"lower", name:"Lower body", g:["quads","hamstrings","glutes","glute med","adductors","calves","core"] },
  { id:"full",  name:"Full body",  g:["chest","lats","quads","hamstrings","shoulders","core"] },
];
const SPON_N={ push:4, pull:4, legs:4, upper:6, lower:6, full:5 };   // base counts ≈ a standard ~45-min session
let _sponDays=[], _sponSel=0, _sponPr=null, _sponLen="standard";
// session length scales the exercise count (each pick ≈ 3 sets ≈ 9 min)
function sponCount(id){
  const base=SPON_N[id]||4, f=_sponLen==="quick"?0.65:_sponLen==="full"?1.35:1;
  return Math.max(3, Math.min(7, Math.round(base*f)));   // 7 ≈ 63 min, keeps "full" honest to ~60m
}
function sponMins(nEx){ return nEx*9; }
function sponWeakMatch(gl, weak){
  for(const w of weak){
    if(w==="back" && /back|lats/.test(gl)) return true;
    if(w==="arms" && /biceps|triceps|forearm/.test(gl)) return true;
    if(w==="shoulders" && /delt/.test(gl)) return true;
    if(gl.includes(w)) return true;
  }
  return false;
}
function sponFocusMatch(gl){
  const f=settings.focusAreas||[]; if(!f.length || f.includes("balanced")) return false;
  return f.some(x=>{
    if(x==="upper") return /chest|lat|back|delt|biceps|triceps|forearm/.test(gl);
    if(x==="lower"||x==="glutes") return /quad|hamstring|glute|calf|calves|adductor/.test(gl);
    if(x==="arms") return /biceps|triceps|forearm/.test(gl);
    if(x==="shoulders") return /delt/.test(gl);
    if(x==="chest") return /chest/.test(gl);
    if(x==="back") return /lat|back/.test(gl);
    return false;
  });
}
// priority per pool build-key: higher = more worth training today
function sponPriorities(){
  const gs=growthStatus(), stat={}; gs.per.forEach(p=>stat[p.g]=p);
  const fc=growthForecast(), gain={};
  if(fc && fc.perMuscle) fc.perMuscle.pace.forEach(m=>gain[m.g]=m.gain);
  const gvals=Object.values(gain), gmax=gvals.length?Math.max(...gvals):0, gmin=gvals.length?Math.min(...gvals):0, grange=Math.max(1e-6,gmax-gmin);
  const lastTs={}; Object.keys(hist).forEach(n=>{ let t=0; (hist[n]||[]).forEach(e=>{ if(e.d>t) t=e.d; });
    if(t) muscleFor(n).forEach(g=>{ if(!lastTs[g]||t>lastTs[g]) lastTs[g]=t; }); });
  const weak=new Set((settings.weakSpots||[]).map(w=>String(w).toLowerCase()));
  const pr={};
  MGROUPS.forEach(g=>{
    if(NO_TARGET.has(g)) return;
    const gl=g.toLowerCase(); let s=0, st=stat[g];
    if(st){ s += st.state==="shrink"?2.5 : st.state==="hold"?1.2 : 0.3; s += (1-(st.stim||0))*1.0; }
    else s += 1.4;                                              // trainable but quiet lately → keep balance
    if(gain[g]!=null) s += (gmax-gain[g])/grange*0.8;          // less projected gain now → more to unlock
    const ds = lastTs[g] ? daysSince(lastTs[g]) : 99;
    if(ds<2) s -= 2.2;                                          // hit in the last 2 days → let it recover
    else s += Math.min((ds-2)/3, 1.5)*0.8;                     // the longer since, the fresher
    if(sponWeakMatch(gl, weak)) s += 0.7;
    if(sponFocusMatch(gl))      s += 0.6;
    const k=buildKey(g); if(pr[k]==null || s>pr[k]) pr[k]=s;   // bucket to pool key, keep the neediest member
  });
  return pr;
}
// exercises performed in the single most-recent training day (to rotate away from repeating them)
function lastSessionMoves(){
  let mx=0; Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ if(e.d>mx) mx=e.d; }));
  if(!mx) return new Set();
  const day=new Date(mx).toDateString(), set=new Set();
  Object.keys(hist).forEach(n=>{ if((hist[n]||[]).some(e=>new Date(e.d).toDateString()===day)) set.add(n); });
  return set;
}
function sponWhy(day, pr){
  const gs=growthStatus(), stat={}; gs.per.forEach(p=>stat[p.g]=p);
  const members=MGROUPS.filter(g=>!NO_TARGET.has(g) && day.g.includes(buildKey(g)))
    .sort((a,b)=>(pr[buildKey(b)]||0)-(pr[buildKey(a)]||0));
  const reasons=members.slice(0,2).map(g=>{
    const st=stat[g], short=((typeof MSHORT!=="undefined"&&MSHORT[g])||g).toLowerCase();
    if(st && st.state==="shrink") return short+" slipping";
    if(st && st.state==="hold")   return short+" stalled";
    return short+" ready to grow";
  });
  return reasons.join(" · ");
}
// swap options for a slot: rotationPool's cross-family picks first, then same-muscle variants
// from the pool/library (same family allowed — e.g. another bench angle), up to 6 total
function sponAlts(name, inj, exp, taken){
  const primary=muscleFor(name)[0]||"";
  const out=rotationPool(name, equipLevel, inj, exp, taken).slice();
  const usedN=(taken&&taken.names)||new Set();
  const add=n=>{ if(out.length>=6 || !n || out.includes(n) || (n!==name&&usedN.has(n))) return;
    if((muscleFor(n)[0]||"")!==primary) return;
    if(injuryBlocks(n,inj) || !allowsAt(n,equipLevel) || !suitsExp(n,exp)) return;
    out.push(n); };
  (BUILD_POOL[buildKey(primary)]||[]).forEach(add);
  exerciseLibrary().forEach(add);
  return out;
}
// exercises to add to a free workout: a few (3), each for a different muscle group, by what is behind in the training
// history (sponPriorities: slipping or stalled muscles, long since trained, weak spots, focus) less what this session
// has already worked, so they complement it. Each comes with its versions for the equipment at hand (sponAlts, the
// suggested session's swaps); a lift the person knows is preferred, then the best rated
function suggestFreeEx(n){
  const pr=sponPriorities(), inj=activeInjuries(), exp=settings.exp||"intermediate", gs=growthStatus(), stat={}; gs.per.forEach(p=>stat[p.g]=p);
  const groups=[...document.querySelectorAll("#exlist .group[data-ex]")], inSess=groups.map(g=>g.dataset.ex), done={};
  groups.forEach(g=>{ const k=buildKey(muscleFor(g.dataset.ex)[0]||""); done[k]=(done[k]||0)+Math.max(1,g.querySelectorAll(".setrow.done").length); });
  const taken={ names:new Set(inSess), fams:new Set(inSess.map(familyKey)) }, known=x=>hist[x]&&hist[x].length?1:0, out=[];
  Object.keys(BUILD_POOL).filter(k=>pr[k]!=null).map(k=>({k, s:pr[k]-(done[k]||0)*.6})).sort((a,b)=>b.s-a.s).forEach(({k})=>{ if(out.length>=n) return;
    const c=(BUILD_POOL[k]||[]).filter(x=>!taken.names.has(x) && !taken.fams.has(familyKey(x)) && !injuryBlocks(x,inj) && allowsAt(x,equipLevel) && suitsExp(x,exp))
      .sort((a,b)=>known(b)-known(a) || suggestRank(b)-suggestRank(a));
    if(!c.length) return; const name=c[0], alts=sponAlts(name, inj, exp, taken);
    taken.names.add(name); taken.fams.add(familyKey(name));
    const g=MGROUPS.find(m=>buildKey(m)===k&&stat[m])||MGROUPS.find(m=>buildKey(m)===k)||k, st=stat[g], short=((MSHORT&&MSHORT[g])||g).toLowerCase();
    const why=short.charAt(0).toUpperCase()+short.slice(1)+(st&&st.state==="shrink"?" slipping":st&&st.state==="hold"?" stalled":" ready to grow")+(done[k]?"":" · none yet today");
    out.push({ list:[name].concat(alts.filter(x=>x!==name)), at:0, why }); });
  return out; }
function buildSponDay(day, pr, shuffle){
  const n=sponCount(day.id), inj=activeInjuries(), exp=settings.exp||"intermediate", obj=settings.objective||"muscle";
  const vals=day.g.map(k=>pr[k]!=null?pr[k]:0.5), mn=Math.min(...vals), mx=Math.max(...vals), rg=Math.max(1e-6,mx-mn);
  const W={}; day.g.forEach(k=>{ const v=pr[k]!=null?pr[k]:0.5; W[k]=0.45+((v-mn)/rg)*0.4; });   // neediest → more slots
  const offset = (lastWorkoutTs() ? daysSince(lastWorkoutTs()) : 0) + (shuffle||0)*7;   // shuffle rotates every slot
  let picks=pickWorkoutWeighted(day.g, n, inj, equipLevel, W, offset, exp, obj, "balanced", BUILD_POOL)||[];
  if(!picks.length) picks=day.g.slice(0,n).map(k=>({n:(BUILD_POOL[k]||[])[0]})).filter(p=>p.n);
  const lastMoves=lastSessionMoves(), taken={ names:new Set(picks.map(p=>p.n)), fams:new Set(picks.map(p=>familyKey(p.n))) };
  const ex=picks.map(p=>{
    let name=p.n; const alts=sponAlts(name, inj, exp, taken);
    if(lastMoves.has(name) && alts.length>1) name=alts[1];     // did it last session → offer a familiar alternate
    return { n:name, alts };
  });
  return { id:day.id, name:day.name, why:sponWhy(day, pr), ex, tpl:day, shuffle:shuffle||0 };
}
function spontaneousDays(){
  const pr=_sponPr=sponPriorities();
  return SPON_DAYS
    .map(d=>({ d, score:d.g.map(k=>pr[k]!=null?pr[k]:0.5).reduce((a,b)=>a+b,0)/d.g.length }))
    .sort((a,b)=>b.score-a.score).slice(0,3)
    .map(s=>buildSponDay(s.d, pr, 0));
}
function openSpontaneous(){
  _sponLen=settings.sponLen||"standard";
  _sponDays=spontaneousDays(); _sponSel=0;
  if(!_sponDays.length || !_sponDays.some(d=>d.ex.length)){ toast("Log a session or two first — then I can suggest one."); return; }
  renderSpon(); openSheet("Spon");
}
function renderSpon(){
  const box=$("sponBody"); if(!box) return;
  let h='<div class="sponpick">'+_sponDays.map((d,i)=>
    '<button class="sponcard'+(i===_sponSel?' on':'')+'" type="button" data-i="'+i+'"><span class="spname">'+esc(d.name)+'</span><span class="spwhy">'+esc(d.why)+'</span></button>'
  ).join('')+'</div>';
  const day=_sponDays[_sponSel];
  h+='<div class="ed-label">Session length</div>'
    +'<div class="utabs paneltabs" id="sponLenSeg">'
    +[["quick","Quick ~30m"],["standard","Standard ~45m"],["full","Full ~60m"]].map(([v,l])=>
      '<button class="utab'+(_sponLen===v?' active':'')+'" data-sl="'+v+'" type="button" aria-pressed="'+(_sponLen===v)+'">'+l+'</button>').join('')
    +'</div>';
  h+='<div class="ed-label sponexhd"><span>Exercises <span class="subhint">— ≈'+sponMins(day.ex.length)+' min · tap ↻ to swap</span></span>'
    +'<button class="spshuffle" id="sponShuf" type="button">↻ shuffle all</button></div><div class="sponex">'
    +day.ex.map((e,xi)=>{
      const mcol=MCOLOR[muscleFor(e.n)[0]]||"#888", meta=metaHTML(e.n,""), lt=(meta&&meta.lastText)?meta.lastText:"new to you";
      const canSwap=e.alts && e.alts.length>1;
      return '<div class="sponrow"><span class="cdot" style="background:'+mcol+'"></span>'
        +'<span class="sptext"><span class="spx">'+esc(e.n)+'</span><span class="spmeta">'+esc(lt)+'</span></span>'
        +(canSwap?'<button class="spswap" type="button" data-xi="'+xi+'" aria-label="Swap exercise">↻</button>':'')+'</div>';
    }).join('')+'</div>';
  h+='<button class="btn wide" id="sponStart" type="button" style="margin-top:16px;">Start this session</button>';
  box.innerHTML=h;
  box.querySelectorAll(".sponcard").forEach(c=> c.onclick=()=>{ _sponSel=+c.dataset.i; renderSpon(); });
  box.querySelectorAll("#sponLenSeg .utab").forEach(b=> b.onclick=async()=>{
    _sponLen=b.dataset.sl; settings.sponLen=_sponLen; await sset("settings",settings);
    _sponDays=_sponDays.map(d=>buildSponDay(d.tpl, _sponPr, d.shuffle));   // re-fit every day to the new length
    renderSpon();
  });
  box.querySelectorAll(".spswap").forEach(b=> b.onclick=()=>sponSwap(+b.dataset.xi));
  const sh=$("sponShuf"); if(sh) sh.onclick=()=>{
    // rotate every exercise to its next alternative — cycles endlessly and wraps back to the first option
    // (no "end"): each lift steps through its own alternatives, so tapping repeatedly runs in circles.
    const day=_sponDays[_sponSel]; let moved=false;
    day.ex.forEach(e=>{ if(e.alts && e.alts.length>1){ e.n=e.alts[(e.alts.indexOf(e.n)+1)%e.alts.length]; moved=true; } });
    if(!moved){ const d=_sponDays[_sponSel]; _sponDays[_sponSel]=buildSponDay(d.tpl,_sponPr,d.shuffle+1); }  // no alternates → fall back to a fresh draw
    renderSpon();
  };
  $("sponStart").onclick=sponStart;
}
function sponSwap(xi){
  const e=_sponDays[_sponSel].ex[xi]; if(!e.alts || e.alts.length<2) return;
  e.n=e.alts[(e.alts.indexOf(e.n)+1)%e.alts.length]; renderSpon();
}
function sponStart(){
  const day=_sponDays[_sponSel], s={}; day.ex.forEach(e=> s[e.n]=Array.from({length:objSets(e.n)},()=>({w:"",r:""})));
  draft["free"]={ t:Date.now(), s, spon:1, name:day.name, orig:Object.keys(s) }; sset("draft", draft);
  freeMode=true; swaps={}; closeSheet("Spon"); renderSeg(); renderFree(); showTab("workout");
  toast(day.name+" session ready — picked from your recent training. Let's go!");
}
// Short, research-backed coach tips. Each maps to a paper in PROG_SRC (full citation lives on the Muscle-balance
// sheet); `src` is the short attribution shown on the card. `id` is stable so recency tracking survives edits.
// `goals` (optional) restricts a tip to matching objectives (muscle/strength/fatloss/fitness) — mostly the
// nutrition tips; training tips have no `goals` and apply to everyone. Multiple distinct tips are drawn from
// each paper, staying within what it actually supports.
// Coach tips + the Learn library are built from the canonical evidence.json (see EVIDENCE.md), loaded once at
// startup. The old hand-maintained arrays are gone — evidence.json is the single source of truth.
let EVIDENCE = { studies:{}, advice:[], categories:[] };
let TIPS = [];        // start-page random tips, derived from EVIDENCE.advice (injury-care items excluded — they're contextual)
let TIP_DOI = {};     // tip id → study URL
let SRC_DOI = {};     // study key → study URL  (powers the muscle-balance / progress-insight / injury source links)
let PROG_SRC = {};    // study key → citation HTML (same surfaces)
async function loadEvidence(){
  try{ const r = await fetch("evidence.json"); if(r.ok) EVIDENCE = await r.json(); }   // sw.js serves it in one set with this app.js, so the two always match, online or offline
  catch(e){ /* offline before precache, or fetch error → tips, library & source links degrade gracefully */ }
  buildTips();
}
function studyUrl(k){ const s=EVIDENCE.studies[k]; if(!s) return null; return s.doi ? "https://doi.org/"+s.doi : (s.url||null); }
// full citation HTML for a source list, e.g. "Authors (year). Title. <i>Journal</i>. — why we use it"
function citeHTML(k){ const s=EVIDENCE.studies[k]; if(!s) return "";
  const t = esc(s.title||"");
  let h = esc(s.authors||"") + " (" + (s.year||"") + "). " + t + (/[?!.]$/.test(t)?" ":". ") + "<i>" + esc(s.journal||"") + "</i>.";
  if(s.grade) h += ' <span class="egrade eg-'+esc(s.grade.toLowerCase())+'">'+esc(s.grade)+' evidence</span>';
  if(s.note) h += ' <span>— ' + esc(s.note) + '</span>';
  return h; }
// short citation label, e.g. "Schoenfeld et al. 2017", from a study record
function shortCite(k){ const s=EVIDENCE.studies[k]; if(!s) return "";
  let first=(s.authors||"").split(/,| & /)[0].replace(/\s+[A-Z][A-Za-z]?(?:\s+[A-Z][A-Za-z]?)*$/,"").trim();
  if(!first) first=(s.authors||"");
  const multi=/,|&|et al/i.test(s.authors||"");
  return (first + (multi?" et al. ":" ") + (s.year||"")).trim(); }
function buildTips(){
  TIPS=[]; TIP_DOI={}; SRC_DOI={}; PROG_SRC={};
  // source links + citations for the muscle-balance, progress-insight and injury surfaces (keyed by study)
  Object.keys(EVIDENCE.studies||{}).forEach(k=>{ SRC_DOI[k]=studyUrl(k); PROG_SRC[k]=citeHTML(k); });
  // start-page random tips, derived from the advice list
  (EVIDENCE.advice||[]).forEach(a=>{
    const aud=a.audience||["all"];
    if(aud.some(x=>String(x).indexOf("injury:")===0)) return;        // injury-care advice is shown in context, not as a random tip
    const tip={ id:a.id, t:a.text, src:shortCite(a.study), tone:a.tone||"do", cat:a.category, strength:a.strength||"standard" };
    if(!(aud.length===1 && aud[0]==="all")) tip.goals=aud;            // goal-restricted (muscle / fatloss)
    TIPS.push(tip);
    TIP_DOI[a.id]=studyUrl(a.study);
  });
}
// one citation <li>, linked to its study where we have a URL
function srcLi(k){ const u=SRC_DOI[k];
  return u ? '<li><a class="srclink" href="'+u+'" target="_blank" rel="noopener">'+PROG_SRC[k]+' <span class="srcarrow">↗</span></a></li>'
           : '<li>'+PROG_SRC[k]+'</li>'; }
// Canonical reference to the model white paper. Every surface that describes a modelled mechanism
// (dose–response, growth signal, plan forecast, Monte Carlo projection, the strength ledger/bridge)
// links to it, so any model claim in the UI is traceable to the spec + evidence.
const WP_HREF = "growth-model-whitepaper.pdf";
const WP_LINK = '<a class="srclink" href="'+WP_HREF+'" target="_blank" rel="noopener">The method &amp; evidence (PDF) <span class="srcarrow">↗</span></a>';

// ===== Learn / coach library — browse every piece of advice from evidence.json, grouped & searchable =====
let libCat="all", libQuery="";
function openLibrary(){ renderMeDiscover(); libCat="all"; libQuery=""; const s=$("libSearch"); if(s) s.value=""; renderLibrary(); openSheet("Library"); }
function libTierLabel(t){ return {meta:"meta-analysis",rct:"RCT",review:"review / guideline",cohort:"cohort study","small-cohort":"small study",mechanism:"lab study"}[t]||t; }
function renderLibrary(){
  const chips=$("libChips"); if(!chips) return;
  const cats=EVIDENCE.categories||[];
  chips.innerHTML = ['<div class="s'+(libCat==="all"?" active":"")+'" data-cat="all">All</div>']
    .concat(cats.map(c=>'<div class="s'+(libCat===c.id?" active":"")+'" data-cat="'+esc(c.id)+'">'+esc(c.label)+'</div>')).join('');
  chips.querySelectorAll(".s").forEach(el=> el.onclick=()=>{ libCat=el.dataset.cat; renderLibrary(); });
  const q=libQuery.trim().toLowerCase();
  const order=cats.map(c=>c.id), catLabel={}; cats.forEach(c=>catLabel[c.id]=c.label);
  const adv=(EVIDENCE.advice||[]).filter(a=>{
    if(libCat!=="all" && a.category!==libCat) return false;
    if(q){ const s=EVIDENCE.studies[a.study]||{}; if((a.text+" "+(a.detail||"")+" "+(s.authors||"")+" "+(s.journal||"")).toLowerCase().indexOf(q)<0) return false; }
    return true;
  }).sort((a,b)=> (order.indexOf(a.category)-order.indexOf(b.category)));
  const list=$("libList");
  if(!adv.length){ list.innerHTML='<p class="freehint">'+((EVIDENCE.advice||[]).length?'No advice matches that search.':'Couldn’t load the library — check your connection and reopen.')+'</p>'; return; }
  const showHeaders=(libCat==="all"); let h="", last=null;
  adv.forEach(a=>{
    if(showHeaders && a.category!==last){ h+='<div class="ed-label">'+esc(catLabel[a.category]||a.category)+'</div>'; last=a.category; }
    const s=EVIDENCE.studies[a.study]||{}, url=studyUrl(a.study);
    const evClass = (s.evidence==="causal"||s.evidence==="causal-leaning") ? "ev-do" : (s.evidence==="marker" ? "ev-marker" : "ev-linked");
    const inner='<div class="pad">'
      +'<div class="libtop"><span class="libev '+evClass+'">'+esc(libTierLabel(s.tier||""))+'</span>'+(a.strength==="weak"?'<span class="libweak">weaker evidence</span>':'')+'</div>'
      +'<p class="libtext">'+esc(a.text)+'</p>'
      +'<div class="tipsrc">'+esc(a.detail||shortCite(a.study))+'</div>'
      +(url?'<div class="tiplink">Read the study ↗</div>':'')+'</div>';
    h+= url ? '<a class="group libcard" href="'+esc(url)+'" target="_blank" rel="noopener">'+inner+'</a>'
            : '<div class="group libcard">'+inner+'</div>';
  });
  list.innerHTML=h;
}
// Decided once per app launch (in init), so it doesn't reshuffle as you switch tabs. Roughly every 3rd open we
// surface a tip; which tip is drawn stochastically, weighted by how long since it was last shown (recency,
// squared — the repetition penalty). settings.tipMode picks the pool: "all" draws evenly from the whole
// library, "prefer" leans toward the current objective, "focus" restricts to objective-matching tips.
let currentTip=null;
function decideTip(){
  const ts = settings.tipState = settings.tipState || { opens:0, last:{} };
  ts.opens = (ts.opens||0) + 1;
  currentTip = null;
  const every = settings.tipEvery==null ? 3 : settings.tipEvery;   // user-set cadence; 0 = never show tips
  if(every>0 && TIPS.length && ts.opens > 1 && ts.opens % every === 0){   // skip the very first open; then ~every Nth
    const obj = settings.objective;
    const mode = settings.tipMode || "all";   // "all" = draw evenly from the whole library; "prefer" = lean toward the objective; "focus" = objective-matching tips only
    const matches = tip => !tip.goals || !obj || tip.goals.indexOf(obj) >= 0;
    const pool = mode==="focus" ? TIPS.filter(matches) : TIPS;
    // recency = opens since last shown (never-shown counts as opens+1). Squared so a just-seen tip is far less likely
    // to recur than one parked for a while — the repetition penalty. "prefer" then 3× the objective-matching tips;
    // weak single-cohort tips always show rarely.
    const w = pool.map(tip => { const at = ts.last[tip.id]; const since = at==null ? ts.opens + 1 : Math.max(0, ts.opens - at);
      let base = (since*since) || 0.01;                                   // 0.01 floor so a just-shown tip can still, rarely, recur
      if(mode==="prefer" && obj && tip.goals && tip.goals.indexOf(obj) >= 0) base *= 3;
      return tip.strength==="weak" ? base*0.25 : base; });
    const sum = w.reduce((a,b)=>a+b, 0);
    let r = Math.random() * sum, pick = 0;
    for(let i=0;i<pool.length;i++){ r -= w[i]; if(r <= 0){ pick = i; break; } }
    currentTip = pool[pick];
    ts.last[currentTip.id] = ts.opens;
  }
  ssetQuiet("settings", settings);   // launch bookkeeping: never makes this row look newer before the reconcile
}
// ================= home: today's session, how you feel, the week, one next step =================
let _ovAll=false, _step=null, _stepDone=null;
const ovLoad=(o,name)=> o ? (o.w ? o.w+" kg × "+o.r : o.r+(isTimed(name)?" s":" reps")) : "";
const ovList=a=>a.length<2 ? a.join("") : a.slice(0,-1).join(", ")+" and "+a[a.length-1];
// an exercise with today's numbers and what changed since last time
function ovRow(name, t){ const prev=last[name]||[], ov=overloadPlan(name, t, prev), top=topSet(ov.sets.filter(x=>parseInt(x.r)>0));
  return { name, load:ovLoad(top,name)||"First time, pick a weight", diff: !top ? "" : ov.chip ? ov.chip.label : "as last time", up:!!ov.chip }; }
// why this session looks the way it does, in one or two short sentences
function ovWhy(rows, list){ const v=feelToday(), out=[];
  if(easyWeek()) out.push("Easy week: the same weights, fewer sets.");
  else if(v<0) out.push("Worn out: last time’s weights"+(rows.some(r=>r.cut)?" and one set less.":"."));
  else if(v>0) out.push("Fresh: one more set on the first two lifts.");
  const off=resolveInjuryNames(activePlan().workouts[curWk]).filter(r=>r.drop).length; if(off) out.push(off+(off===1?" exercise rests":" exercises rest")+" for your "+ovList(activeInjuries().map(k=>INJ_LABEL[k]||k))+".");
  if(shortOn()) out.push((["","One lift","The two lifts","The three lifts"][rows.length]||"The lifts")+" that cover"+(rows.length===1?"s":"")+" the most, two sets each.");
  if(out.length) return out.join(" ");
  const r=rows.length && last[rows[0].name] && last[rows[0].name].length ? readiness(daysSince((hist[rows[0].name]||[]).reduce((m,e)=>Math.max(m,e.d),0))) : "progress";
  if(r==="return") return "Some time off from these lifts: match last time first.";
  if(r==="undertrained") return "The last weeks were light: repeat last time and find your rhythm.";
  if(r==="overreached") return holdWhy()+": hold the weights this week.";
  const seen={}; rows.slice(0,3).forEach(x=>{ const g=muscleFor(x.name)[0]; if(g && !seen[g]){ let t=0; Object.keys(hist).forEach(n=>{ if(muscleFor(n)[0]===g) (hist[n]||[]).forEach(e=>{ if(e.d>t) t=e.d; }); }); if(t) seen[g]=daysSince(t); } });
  const g=Object.keys(seen).sort((a,b)=>seen[b]-seen[a])[0], d=seen[g], up=list.filter(x=>x.up).length;
  if(g) out.push(g+": last trained "+(d<1?"today":d<2?"yesterday":d+" days ago")+".");
  if(up) out.push(up===list.length ? "Every lift goes up a step." : up+" of "+list.length+" lifts go"+(up===1?"es":"")+" up a step.");
  return out.join(" ") || "Pick weights you could lift one or two more times."; }
// what today's card shows: {kind, title, list, why, mt (sets per muscle for the body), mins, chips}
function ovToday(){ const surprise=!!settings.surprise, fd=draft["free"]||null, w=activePlan()&&activePlan().workouts[curWk], next=w?w.name:"", mt={};
  const add=(name,s)=>muscleFor(name).forEach((g,i)=>{ mt[g]=(mt[g]||0)+s*(i?.5:1); });
  const hold=hsHold(); if(hold) return Object.assign({ kind:"hold", list:[], mt },hold);
  if(sessionUnderway()){ let done=0,n=0; document.querySelectorAll("#exlist .group[data-ex]").forEach(g=>{ g.querySelectorAll(".setrow:not(.warm)").forEach(r=>{ n++; if(setRowDone(r,g.dataset.ex)) done++; }); const k=g.querySelectorAll(".setrow.done").length; if(k) add(g.dataset.ex,k); }); if(!done) document.querySelectorAll("#exlist .group[data-ex]").forEach(g=>add(g.dataset.ex,2));   // nothing done yet: what is coming
    const mins=Math.floor(tmrElapsed()/60);
    return { kind:"on", title:freeMode ? (fd&&fd.name)||"Free workout" : next||"Workout", list:[], why:(mins<1?"Just started":mins+" min in")+", "+done+" of "+n+" sets done.", mt }; }
  if(sessionToday()){ const t0=new Date().setHours(0,0,0,0), list=[]; let sets=0; Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ if(e.d<t0) return; const k=e.n!=null?+e.n||0:1; sets+=k; add(n,k); list.push({ name:n, load:ovLoad(e,n), diff:k+(k===1?" set":" sets"), up:false }); }));
    return { kind:"done", title:"Done for today", list, why:sets+" sets. Eat, sleep, and let it grow."+(next?" Next: "+next+".":""), mt }; }
  if(settings.restDay===todayKey()) return { kind:"rest", title:"Rest day", list:[], why:"Muscle is built between sessions."+(next?" Next: "+next+".":""), mt };
  if(surprise){ const names=fd&&fd.spon&&fd.s?Object.keys(fd.s):[]; names.forEach(n=>add(n,(fd.s[n]||[]).length||3));
    const list=names.map(n=>ovRow(n)); return { kind:"plan", surprise, title:names.length&&fd.name||"A session, picked for you", list, why:names.length?"Picked for you from what your muscles are due.":"Built from what your muscles are due.", mt, mins:names.length?sponMins(names.length):0 }; }
  if(!w) return { kind:"none", title:"Pick a plan to begin", list:[], why:"Your days, your time, your goal: I choose the exercises.", mt };
  const rows=dayRows(); resolveInjuryNames(w).forEach((r,xi)=>{ const x=rows.find(y=>y.xi===xi); if(x) x.cut=x.s<(parseInt(w.ex[xi].s)||3); });
  rows.forEach(r=>add(r.name,r.s)); const list=rows.map(r=>ovRow(r.name,r.t));
  return { kind:"plan", title:w.name, list, why:rows.length?ovWhy(rows,list):"Everything here is on hold for your injury. Pick another day, or rest.", mt, mins:rows.length?dayMinutes(rows):0, full:workoutMinutes(w), rows:rows.length }; }
function ovTodayHTML(T){ const all=_ovAll||T.list.length<=4, show=all?T.list:T.list.slice(0,3), off=daysOff();
  let h='<div class="group hday"><div class="htop'+(show.length?'':' sm')+'"><div class="hfig" id="ovFig"></div><div class="hk">'+(T.kind==="on"?"In progress":easyWeek()&&T.kind==="plan"?"Today · easy week":"Today")+'</div><h2 class="ht">'+esc(T.title)+'</h2>';
  if(show.length) h+='<ul class="hlist">'+show.map(x=>'<li><b>'+esc(x.name)+'</b><span>'+esc(x.load)+(x.diff?' <em'+(x.up?' class="up"':'')+'>'+esc(x.diff)+'</em>':'')+'</span></li>').join('')+'</ul>';
  if(!all) h+='<button class="hmore" type="button" data-h="all">'+(T.list.length-3)+' more</button>';
  h+='<p class="hwhy">'+esc(T.why)+'</p></div>';
  const chip=(k,l)=>'<button class="hchip" type="button" data-h="'+k+'">'+l+'</button>';
  if(T.kind==="plan"){ h+='<button class="btn wide" type="button" data-h="start">Start'+(T.mins?' · '+T.mins+' min':'')+'</button><div class="hchips">'
      +(T.surprise?'':shortOn()?chip("full","All "+T.full+" min"):T.full>SHORT_MIN+5&&T.rows>SHORT_N?chip("short",SHORT_MIN+" min"):'')+(off>=2?chip("home","At home"):'')+chip("cardio","Cardio")+chip("rest","Rest today")+'</div>'; }
  else if(T.kind==="on") h+='<button class="btn wide" type="button" data-h="go">Carry on</button>';
  else if(T.kind==="hold") h+='<button class="btn wide" type="button" data-h="health">'+esc(T.btn)+'</button>';
  else if(T.kind==="none") h+='<button class="btn wide" type="button" data-h="build">Build a plan</button>';
  else h+='<div class="hchips">'+(T.kind==="rest"?chip("train","Train after all"):'')+chip("cardio","Log cardio")+'</div>';
  return h+'</div>'; }
// the week so far, Monday to Sunday: sessions against the plan's days, and the cardio target split into easy and hard
// minutes. A hard minute counts about double (cardioZoneW), so an eighth of the target done hard plus the rest easy makes it up.
function weekSoFar(){ return Math.max(1/1440, (Date.now()-starWeekRange(starWeekId())[0])/86400000); }   // days since Monday 00:00
function weekSessions(){ const r=starWeekRange(starWeekId()), m=starDayMap(r[0],r[1]); let c=0; Object.keys(m).forEach(k=>{ c+=Math.min(1,m[k].s/QUALIFY_SETS); }); return Math.floor(c*10+1e-6)/10; }
function weekSessTarget(){ return Math.max(1,Math.min(6,Math.round(planSessionsPerWeek(activePlan()))||3)); }
function weekCardio(){ const from=starWeekRange(starWeekId())[0], T=cardioTargetMins(), r5=x=>Math.max(5,Math.round(x/5)*5), hardT=hsAccess().noHard?0:r5(T*.13); let easy=0,hard=0;   // hard efforts closed: the whole target is easy minutes
  cardioList().forEach(e=>{ if(e.d<from) return; const m=cardioMinsOf(e)*cardioFracOf(e); if(hardT && (e.zone==="z3"||e.zone==="z4"||e.zone==="z5")) hard+=m; else easy+=m; });
  return { easy:Math.round(easy), hard:Math.round(hard), easyT:r5(T-hardT*1.9), hardT }; }
function ovWeekHTML(){ const c=weekCardio(), left=7-Math.floor(weekSoFar()), row=(k,l,v,t,u)=>'<button class="hbar" type="button" data-h="'+k+'"><span>'+l+'</span><i><b style="width:'+Math.min(100,Math.round(v/t*100))+'%"></b></i><em>'+v+' / '+t+u+'</em></button>';
  return '<div class="ed-label edrow">This week<span class="edmeta">'+(left<=1?'last day':left+' days left')+'</span></div><div class="group"><div class="pad hweek">'
    +row("wk","Strength",weekSessions(),weekSessTarget(),"")+row("cd","Easy cardio",c.easy,c.easyT," min")+(c.hardT?row("cd","Hard cardio",c.hard,c.hardT," min"):"")+'</div></div>'; }
// ---- best next step: one thing that would help most, with a button that does it. "Not now" puts it away for a week and
// brings the next one. Each step: {id, u (urgency), t, s, btn, go()}; go() may return how to undo it. ----
function ovAddMove(name, wk){ const e={ n:name, t:"3 × 8–12", s:3 }; wk.ex.push(e); sset("plans",plans); planTouched(); return ()=>{ const i=wk.ex.indexOf(e); if(i>=0) wk.ex.splice(i,1); sset("plans",plans); planTouched(); }; }
function planTouched(){ renderSeg(); if(!freeMode) renderWorkout(); renderDash(); }
function ovSteps(){ const out=[], push=(id,u,t,s,btn,go,o)=>out.push(Object.assign({ id,u,t,s,btn,go },o)), w=activePlan()&&activePlan().workouts[curWk], logged=Object.keys(hist).length>0, left=7-Math.floor(weekSoFar());
  if(!settings.objective) push("goal",100,"Choose your goal","Every session then counts toward it.","Choose",()=>ovAct("objective"));
  if((settings.sinceDeload||0)>=DELOAD_AT && !easyWeek()) push("easy",95,"Take an easy week","The same weights, about 40% fewer sets. "+settings.sinceDeload+" sessions since the last one.","Start",startEasyWeek,{ did:"Easy week on for seven days" });
  if(cloudAvailable() && !cloudReady()) push("account",60,"Sign in","Your log is then safe if this phone is lost.","Sign in",()=>ovAct("account"));
  const H=hsData(), acc=access((health||{}).q,H), rec=recommend((health||{}).q,H);
  if(hsHold()) return out;   // no training advice before a doctor has looked at it
  const start=acc.needsClearance&&!acc.regular;   // ill and new to exercise: nothing new without a doctor
  if((settings.goalTarget==null || settings.heightCm==null || !settings.sex) && !hsHide()) push("body",55,"Add your height, weight and goal","For your body, your weight trend and your calories.","Add",()=>ovAct("body"));
  if(w && w.ex && logged && !freeMode && !start){ const perWk=sessionCredit(28)/Math.min(4,Math.max(1,histSpanWeeks())), want=weekSessTarget(), often=perWk>=want*.7, span=histSpanWeeks()>=3;
    if(span && !often && !shortOn() && !sessionUnderway() && !sessionToday() && w.ex.length>SHORT_N) push("short",70,"Try a "+SHORT_MIN+"-minute session today","About "+round1(perWk)+" of "+want+" sessions a week lately. Short ones keep the habit and most of the gains.","Use it",()=>{ setShort(true); return ()=>setShort(false); },{ did:"Today is a "+SHORT_MIN+"-minute session" });
    if(span && often){ const wk=weeklyEquiv(muscleVolume(28,"sets").totals,28), under=ovUnderMuscles().sort((a,b)=>(wk[a]||0)-(wk[b]||0));
      for(const g of under){ const x=suggestAdd(g).find(n=>allowsAt(n,equipLevel)); if(!x) continue; push("mus:"+g,45+Math.round(45*(1-(wk[g]||0)/WEEKLY_SET_MIN)),"Add "+x+" to "+w.name,g+": "+(wk[g]?round1(wk[g])+" sets a week lately":"no sets lately")+"; "+WEEKLY_SET_MIN+" or more a week make it grow.","Add",()=>ovAddMove(x,w),{ did:"Added "+x+" to "+w.name }); break; } }
    if(lastWorkoutTs()>Date.now()-14*86400000 && Date.now()-lastRotationalTs()>7*86400000 && !w.ex.some(e=>isRotational(e.n))){ const x=["Pallof Press","Cable Woodchopper","Russian Twist"].find(n=>!blockingInjury(n)&&allowsAt(n,equipLevel)); if(x) push("rot",38,"Add "+x+" to "+w.name,"Nothing has trained your trunk against twisting for a week.","Add",()=>ovAddMove(x,w),{ did:"Added "+x+" to "+w.name }); }
    if(settings.planStartAt && Date.now()-settings.planStartAt>42*86400000){ const taken={ names:new Set(w.ex.map(e=>e.n)), fams:new Set(w.ex.map(e=>familyKey(e.n))) };
      for(let i=w.ex.length-1;i>1;i--){ const e=w.ex[i]; if(e.rot&&e.rot.length>1) continue; const x=rotationPool(e.n,equipLevel,activeInjuries(),settings.exp||"intermediate",taken)[1]; if(!x) continue;
        push("fresh",30,"Swap "+e.n+" for "+x,"The same muscle from a new angle, after "+Math.floor((Date.now()-settings.planStartAt)/(7*86400000))+" weeks on this plan.","Swap",()=>{ const was=e.n, at=settings.planStartAt; e.n=x; settings.planStartAt=Date.now(); sset("plans",plans); sset("settings",settings); planTouched(); return ()=>{ e.n=was; settings.planStartAt=at; sset("plans",plans); sset("settings",settings); planTouched(); }; },{ did:x+" is in "+w.name }); break; } } }
  const c=weekCardio(); if(logged && left<=4){ const behind=1-c.easy/c.easyT, inWk=!freeMode&&w&&sessCardio().length;
    const iv=c.hard<c.hardT*.5&&rec.find(x=>x.id==="hard"); if(iv) push("hard",42,iv.t,iv.s,"Log",()=>goCardio("z4",iv.mins));   // built up over weeks, and only for whom hard efforts are open (hsmodel.js)
    if(behind>.35 && !start){ const n=Math.min(40,Math.max(10,Math.round((c.easyT-c.easy)/Math.max(1,left-1)/5)*5)), act=usualCardio();
      if(w && !freeMode && !inWk && !sessionToday()) push("easycd",40+Math.round(10*behind),"Finish "+w.name+" with "+act.toLowerCase(),c.easy+" of "+c.easyT+" easy minutes so far. About "+n+" min would do.","Add",()=>{ cdEdit(L=>{ L.push({ n:act, end:1 }); }); return ()=>cdEdit(L=>{ const i=L.map(x=>x.n).lastIndexOf(act); if(i>=0) L.splice(i,1); }); },{ did:act+" is at the end of "+w.name });
      else push("easycd",40+Math.round(10*behind),"Do "+n+" min of easy cardio",c.easy+" of "+c.easyT+" easy minutes so far this week.","Log",()=>goCardio("z2",n)); } }
  // from the Healthspan page: the first thing there that this list does not cover already
  rec.filter(x=>!["aerobic","strength","hard"].includes(x.id) && (logged||x.doctor)).forEach(x=>push("hs:"+x.id,x.doctor?200+x.score:x.id==="ask"?50:30+Math.round(35*x.score),x.t,x.s,hsBtn(x)||"Open",()=>hsAct(x),x.act==="did"?{ did:"Noted: "+x.t.toLowerCase() }:null));
  if((settings.objective==="fatloss"||settings.objective==="muscle") && settings.goalTarget!=null && !hsHide()){ const d=bw.length?daysSince(bw[bw.length-1].d):null;
    if(d==null || d>10) push("weight",d==null?40:35,"Weigh in",d==null?"Your first one starts the trend.":"The last one was "+d+" days ago.","Save",null,{ input:1 }); }
  const skip=Object.assign({},settings.stepSkip,(health||{}).skip); return out.filter(s=>!(skip[s.id]>Date.now()-7*86400000)).sort((a,b)=>b.u-a.u); }
function usualCardio(){ const n={}; cardioList().slice(-12).forEach(e=>{ if((e.cat||"cardio")==="cardio" && actsInCat("cardio").some(a=>a.n===e.name)) n[e.name]=(n[e.name]||0)+1; }); return Object.keys(n).sort((a,b)=>n[b]-n[a])[0]||"Cycling"; }
function goCardio(z, mins){ showTab("workout"); if(sessionUnderway()) return; cdZone=z||cdZone; cdActSel=usualCardio(); setTrainMode("cardio"); if(mins && $("cdMin")){ $("cdMin").placeholder=String(mins); } }
function startEasyWeek(){ const was={ s:settings.sinceDeload, a:settings.deloadAt, n:settings.deloadsTaken||0 }; settings.easyUntil=new Date().setHours(0,0,0,0)+EASY_DAYS*86400000; settings.sinceDeload=0; settings.deloadAt=Date.now(); settings.deloadsTaken=was.n+1; if(settings.stars) delete settings.stars.deloadDueWk;
  dayChanged(); renderDash(); return ()=>{ delete settings.easyUntil; settings.sinceDeload=was.s; settings.deloadAt=was.a; settings.deloadsTaken=was.n; dayChanged(); renderDash(); }; }
function ovStepHTML(){ let h='<div class="ed-label">Best next step</div><div class="group"><div class="pad hstep">';
  if(_stepDone) return h+'<p><b>'+esc(_stepDone.t)+'</b></p>'+(_stepDone.undo?'<button class="btn tinted sm" type="button" data-h="undo">Undo</button>':'')+'</div></div>';
  const s=_step=ovSteps()[0]||null; if(!s) return h+'<p>'+(Object.keys(hist).length?'<b>Nothing to fix</b><small>Your plan covers what you are after. Train, eat, sleep.</small>':'<b>Log your first session</b><small>From then on the advice here is about you.</small>')+'</p></div></div>';
  return h+'<p><b>'+esc(s.t)+'</b><small>'+esc(s.s)+'</small></p>'+(s.input?'<input id="ovKg" type="number" inputmode="decimal" placeholder="kg" aria-label="Weight in kg">':'')+'<button class="btn tinted sm" type="button" data-h="step">'+esc(s.btn)+'</button>'+'<button class="hnot" type="button" data-h="skip">Not now</button>'+'</div></div>'; }
const HARD_TIPS=["vo2hiit","cardiopolar","vilpa"];   // tips that ask for hard efforts
function ovTipHTML(){ if(!currentTip || (currentTip.cat==="nutrition"&&hsHide()) || (HARD_TIPS.includes(currentTip.id)&&hsAccess().noHard)) return "";
  // observational ('linked') tips are flagged "Linked in research"; causal ('do') tips "Backed by research"
  const linked=currentTip.tone==="linked", url=TIP_DOI[currentTip.id];
  const inner='<div class="pad"><div class="ovbig sm">'+(linked?'🌱':'💡')+' Did you know?</div>'
    +'<p class="ovp" style="margin-top:8px;">'+esc(currentTip.t)+'</p>'
    +'<div class="tipsrc">'+(linked?'Linked in research — ':'Backed by research — ')+esc(currentTip.src)+'</div>'
    +(url?'<div class="tiplink">Read the study ↗</div>':'')
    +'<div class="libteaser" id="ovLibLink">Browse all coaching tips →</div></div>';
  return '<div class="ed-label">'+(linked?'Health note':'Coach tip')+'</div>'+(url ? '<a class="group tipcard" href="'+esc(url)+'" target="_blank" rel="noopener">'+inner+'</a>' : '<div class="group">'+inner+'</div>'); }
let _ovT=null, _ovDay="";
document.addEventListener("visibilitychange", ()=>{ if(!document.hidden && _ovDay && _ovDay!==todayKey() && $("pageFeed").classList.contains("active")) renderOverview(); });   // reopened on another day: yesterday's card and answer go
function renderOverview(){ const host=$("ovBody"); if(!host) return; _ovDay=todayKey();
  $("ovGreet").textContent=ovGreeting();
  const T=_ovT=ovToday(), v=feelToday(), box=homeFigBox();
  host.innerHTML=ovTodayHTML(T)
    +(T.kind==="plan" ? '<div class="ed-label">How recovered do you feel?</div><div class="hfeel" role="group" aria-label="How recovered do you feel?">'+FEEL_LBL.map(([k,l])=>'<button type="button" data-feel="'+k+'" aria-pressed="'+(v===k)+'">'+l+'</button>').join('')+'</div>' : '')
    +(T.kind==="hold" ? "" : ovWeekHTML()+ovStepHTML());
  $("ovFig").replaceWith(box); renderHomeFig();
  const more=$("ovMore"); if(more){ more.innerHTML=ovStarsHTML()+(T.kind==="hold"?"":ovTipHTML()); const ll=$("ovLibLink"); if(ll) ll.onclick=e=>{ e.preventDefault(); e.stopPropagation(); openLibrary(); };   // sits inside the tip card's study link
    const os=$("ovStars"); if(os){ os.onclick=openStarsSheet; os.onkeydown=e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); openStarsSheet(); } }; } }
  if(settings.objective && !document.querySelector("#onboardWrap.show")) coach("swipe","Swipe left or right to move between your three pages — Overview, Workout and Me."); }
// the body on Today's card, with today's muscles in colour (what was trained, once it is done). Its box outlives the card's
// re-renders, so the 3D view is not started again on every tap; a tap on a muscle shows its movement.
let _homeFig=null;
function homeFigBox(){ if(!_homeFig){ _homeFig=document.createElement("div"); _homeFig.className="hfig avfig"; _homeFig.id="ovFig"; } return _homeFig; }
function renderHomeFig(){ const b=homeFigBox(), tint=sessTints((_ovT||{}).mt||{}), use3d=!av3Failed && AV3.supported(); b.classList.toggle("av3",use3d);
  if(!use3d){ b.innerHTML=FIG.avatar(tint); return; }
  let cv=b.querySelector("canvas"); if(!cv){ b.innerHTML='<div class="avflat"></div><canvas aria-label="Your body with today’s muscles in colour: drag to turn it"></canvas>'; cv=b.querySelector("canvas"); }
  if(!b.classList.contains("ready")) b.querySelector(".avflat").innerHTML=FIG.avatar(tint);   // the flat figure stands in while the mesh loads
  if(!$("pageFeed").classList.contains("active") || bvOpen) return; const fresh=!AV3._on(cv);
  AV3.show(cv, avatarBody(), tint, ()=>{}, renderHomeFig, { onTap:g=>{ if(!bvReduce()) AV3.perform(g); } }).then(()=>{ b.classList.add("ready"); const k=JSON.stringify(tint); if(!AV3._on(cv) || (!fresh && b._k===k)) return; b._k=k;   // new muscles, or just come back to this page (and still here once it has loaded): the side that shows more of them comes to the front
      const w=Object.keys(tint).filter(g=>MGROUPS.includes(g)), sum=back=>w.reduce((n,g)=>n+((BV_FACE[g]>3)===back&&BV_FACE[g]!==Math.PI/2?tint[g]:0),0); AV3.turnTo(sum(true)>sum(false)?Math.PI-.5:.35); }).catch(()=>{ av3Failed=true; b.innerHTML=""; b.classList.remove("ready"); renderHomeFig(); }); }
$("ovBody").addEventListener("click", e=>{ const f=e.target.closest("[data-feel]"); if(f){ setFeel(+f.dataset.feel); return; }
  const b=e.target.closest("[data-h]"); if(!b) return; const k=b.dataset.h;
  if(k==="start"){ if(!settings.surprise && freeMode) setStartMode("plan"); if(trainMode!=="strength") setTrainMode("strength"); showTab("workout"); }
  else if(k==="go"){ if(trainMode!=="strength") setTrainMode("strength"); showTab("workout"); }
  else if(k==="all"){ _ovAll=true; renderOverview(); }
  else if(k==="short"||k==="full") setShort(k==="short");
  else if(k==="home") startHomeWorkout();
  else if(k==="cardio") goCardio();
  else if(k==="rest"||k==="train"){ if(k==="rest") settings.restDay=todayKey(); else delete settings.restDay; sset("settings",settings); renderOverview(); }
  else if(k==="build") ovAct("build");
  else if(k==="health") openHealth(_ovT.act);
  else if(k==="wk") openRingsDetail();
  else if(k==="cd") openCardioDetail();
  else if(k==="skip"){ if(_step && /^hs:/.test(_step.id)) hsSave({ skip:Object.assign({},(health||{}).skip,{ [_step.id]:Date.now() }) });   // settings sync, health does not
    else if(_step){ const s=settings.stepSkip=settings.stepSkip||{}; s[_step.id]=Date.now(); sset("settings",settings); } renderOverview(); }
  else if(k==="undo"){ const u=_stepDone&&_stepDone.undo; _stepDone=null; if(u) u(); renderOverview(); }
  else if(k==="step"&&_step){ const s=_step; if(s.input){ const kg=parseFloat($("ovKg").value); if(isNaN(kg)||kg<30||kg>250){ toast("Enter a valid weight"); return; } $("bwInput").value=kg; $("bwBtn").click(); renderOverview(); return; }
    const u=s.go(); if(s.did){ _stepDone={ t:s.did, undo:typeof u==="function"?u:null }; renderOverview(); } } });
// ================= healthspan: the data for hsmodel.js, the card on Me, and the way into the page (health.js) =================
// Every page that gives advice asks one of these three: hsHold (no training advice at all, and what to say instead), hsAccess().noHard
// (no hard efforts), hsHide (nothing about losing or gaining weight).
const hsAns=()=>((health||{}).q||{}).a||{}, hsHide=()=>!!(hsAns().hide||(hsAns().preg&&settings.sex!=="male")), hsAccess=()=>access((health||{}).q,hsData());
function hsHold(){ const st=hsAccess().state;
  if(st==="symptoms") return { act:null, btn:"My health answers", title:"See a doctor first", why:"You told me about chest pain, a blackout or dizziness. Please see a doctor before you exercise again." };
  if(st==="supervised") return { act:null, btn:"My health answers", title:"Ask your care team", why:"You told me to train only under supervision. Show them your plan first." };
  return null; }
const HS_GROUPS={ legs:["Quads","Hamstrings","Adductors"], hips:["Glutes","Glute Med"], back:["Lats","Upper Back","Lower Back"], chest:["Chest"], shoulders:["Front Delts","Side Delts","Rear Delts"], arms:["Biceps","Triceps","Forearms"], abs:["Core"] };   // the major muscle groups of the guidelines
function hsData(){ const now=Date.now(), D=86400000, H=health||{}, from=now-28*D, m=starDayMap(from,now+D), days=Object.keys(m); let first=now, legs=false; const t0=new Date().setHours(0,0,0,0);
  Object.keys(hist).forEach(n=>{ const a=hist[n]||[]; if(!a.length) return; if(a[0].d<first) first=a[0].d; if(a[a.length-1].d>=t0 && HS_GROUPS.legs.concat("Glutes").includes(muscleFor(n)[0])) legs=true; });
  const C=cardioList(); C.forEach(e=>{ if(e.d<first) first=e.d; }); const weeks=Math.min(4,(now-first)/(7*D)), per=Math.max(1,weeks), c4=C.filter(e=>e.d>=from), hardOf=e=>e.zone==="z4"||e.zone==="z5";
  let easy=0,hard=0; c4.forEach(e=>{ const x=(cardioMinsOf(e)||(+e.dist||0)*7)*cardioFracOf(e); if(hardOf(e)) hard+=x; else easy+=x*(e.zone==="z1"?.7:1); });
  const hc=C.filter(e=>hardOf(e)&&e.d>now-84*D), hw=new Set(hc.map(e=>Math.floor((now-e.d)/(7*D)))), last=hc.reduce((a,e)=>Math.max(a,e.d),0), mus=muscleVolume(7,"sets").totals, w=mLatest("waist"), b=bw.filter(x=>x.d>=from), kg=bw.length?bwNow():null;
  return { now, age:+settings.age||0, sex:settings.sex, H:settings.heightCm||null, kg, waist:w&&now-w.d<365*D?w.v:null, trend:b.length>=4&&b[b.length-1].d-b[0].d>=13*D?linSlope(b.map(x=>[x.d/(7*D),x.kg]))/kg*100:null,
    rhr:mSeries("rhr"), bp:H.bp||[], runs:C.filter(e=>e.name==="Running"&&e.dist&&e.avgHr&&e.mins&&!(e.ascent>e.dist*10)).map(e=>({ d:e.d, mins:e.mins, dist:e.dist, hr:e.avgHr })),
    easy:easy/per, hard:hard/per, perWeek:c4.length/per, minsEach:c4.length?c4.reduce((a,e)=>a+cardioMinsOf(e),0)/c4.length:0, push:easy+hard?c4.reduce((a,e)=>a+cardioMinsOf(e)*(PUSH[e.zone]!=null?PUSH[e.zone]:PUSH.z2),0)/Math.max(1,c4.reduce((a,e)=>a+cardioMinsOf(e),0)):0,
    longest:C.reduce((a,e)=>e.name==="Running"&&e.dist&&now-e.d<30*D?Math.max(a,e.dist):a,0), weeks, strength:days.filter(k=>m[k].s>=QUALIFY_SETS||m[k].o>=1).length/per,
    missed:Object.keys(HS_GROUPS).filter(g=>HS_GROUPS[g].reduce((a,x)=>a+(mus[x]||0),0)<1), active:days.length, hardWeeks:hw.size, sinceHard:last?Math.floor((now-last)/D):null, legsToday:legs, worn:feelToday()<0||easyWeek(), cut:settings.objective==="fatloss", injured:activeInjuries().length>0,
    chair:H.chair||[], balance:H.balance||[], did:H.did||{} }; }
function linSlope(p){ const n=p.length, mx=p.reduce((a,x)=>a+x[0],0)/n, my=p.reduce((a,x)=>a+x[1],0)/n; let u=0,v=0; p.forEach(x=>{ u+=(x[0]-mx)*(x[1]-my); v+=(x[0]-mx)**2; }); return v?u/v:0; }
async function hsSave(patch){ health=Object.assign({},health,patch); await sset("health",health); renderDash(); renderOverview();
  if(settings.remindersOn && hsHold()){ settings.remindersOn=false; await sset("settings",settings); pushDisable(); toast("Training reminders are off for now. You can turn them on again in Settings."); } }
function hsDid(k){ const was=(health||{}).did||{}; hsSave({ did:Object.assign({},was,{ [k]:(was[k]||[]).concat(Date.now()).slice(-60) }) }); return ()=>hsSave({ did:was }); }
const HS_BTN={ easy:"Log cardio", hard:"Log cardio", short:"Start", did:"Done today", waist:"Measure", bp:"Enter", ask:"Answer", chair:"Test", balance:"Test" };
const hsBtn=r=>HS_BTN[r.act]||"";
function hsAct(r){ if(r.act==="did") return hsDid(r.id);
  if(r.act==="easy"||r.act==="hard"){ closeSheet("Health"); goCardio(r.act==="hard"?"z4":"z2",r.mins); }
  else if(r.act==="short"){ closeSheet("Health"); setShort(true); showTab("workout"); }
  else if(r.act==="waist") openMeasure("waist");
  else openHealth(r.act); }
let _hsPage=null;
function openHealth(view){ openSheet("Health"); return import("./health.js").then(m=>{ _hsPage=m; m.showHealth(view||null); }).catch(()=>{ closeSheet("Health"); toast("This page could not load. Try again when you are online."); }); }
function renderHsCard(){ const t=$("hsStat"), c=$("hsCap"); if(!t) return; const hold=hsHold(), nt=$("hsNote"), hide=hsHide(); if(_hsPage) _hsPage.refresh();
  nt.hidden=!hold; nt.innerHTML=hold?'<span><b>'+esc(hold.title)+'.</b> '+esc(hold.why)+'</span><button class="hmore" type="button">'+esc(hold.btn)+'</button>':""; if(hold) nt.querySelector("button").onclick=()=>openHealth(hold.act);
  $("insightZone").hidden=!!hold; $("bodyCard").classList.toggle("nowt",hide);   // the page's older advice follows the same answers
  const d=hsData(), q=(health||{}).q, a=access(q,d), r=recommend(q,d)[0];
  t.textContent = hold?hold.title:"Healthspan";
  c.textContent = hold?"Training advice is on hold":r?r.t:a.state==="age"?"Add your age":a.state==="minor"?"An hour of movement a day":"All minimums met"; }
if($("hsCard")){ $("hsCard").onclick=()=>openHealth(); $("hsCard").onkeydown=e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); openHealth(); } }; }
["healthClose","scrimHealth"].forEach(id=>{ if($(id)) $(id).onclick=()=>closeSheet("Health"); });
// route a next step to where the user acts on it
function ovAct(act){
  const goto=(id,focus)=>{ showTab("me"); const f=$(id); if(f&&f.closest("#sheetSettings")) openSheet("Settings"); for(let d=f&&f.closest("details");d;d=d.parentElement.closest("details")) d.open=true;
    setTimeout(()=>{ const el=$(id); if(el){ el.scrollIntoView({behavior:"smooth",block:"center"}); if(focus) el.focus(); } },80); };
  if(act==="weight") goto("bwInput", true);
  else if(act==="strength"){ showTab("me"); setTimeout(()=>openSheet("Strength"), 90); }
  else if(act==="vol"){ showTab("me"); setTimeout(()=>openSheet("Vol"), 90); }
  else if(act==="balance") openMuscles();
  else if(act==="account") goAccount();
  else if(act==="objective") goto("objChips");
  else if(act==="body") goto(settings.heightCm==null||!settings.sex?"heightIn":"goalStart", true);
  else if(act==="goal") goto("goalStart", true);
  else if(act==="build"){ showTab("workout"); openSheet("Build"); if(typeof updateBuildPreview==="function") updateBuildPreview(); coach("build","Tap a focus or drag the radar to emphasise muscles — your plan rebuilds around them. Pick your days and time and we choose the split."); }
  else showTab("workout");
}
// go to Me and reveal the account / sign-in section
function goAccount(){
  // login lives in the Settings sheet now — open it and scroll to the Account & sync block
  renderDash(); renderAccount(); openSheet("Settings");
  setTimeout(()=>{ const b=$("acctBox"); if(b){ b.scrollIntoView({behavior:"smooth",block:"center"});
    const e=$("acctEmail"); if(e && $("acctOut") && $("acctOut").style.display!=="none") e.focus(); } }, 380);
}
function renderDash(){
  _musGainCache=null;   // training data may have changed — the per-muscle projection has to be recomputed
  const now = bw.length?bw[bw.length-1].kg:null;
  $("bwNow").textContent = now!=null?now.toFixed(1):"—";
  $("bwNow").parentElement.classList.toggle("empty", now==null);
  const s=parseFloat(settings.goalStart), g=parseFloat(settings.goalTarget), hasGoal=!isNaN(s)&&!isNaN(g)&&g!==s;
  $("bwGoalTxt").textContent = hasGoal ? g+" kg" : "—";
  const reached = g<s ? now<=g : now>=g;   // a cut is reached from above, a gain from below
  $("bwGoalBtn").classList.toggle("unset",!hasGoal); $("bwLeft").textContent = !hasGoal ? "Set a goal weight ›" : (now!=null ? (reached?"reached — nice":Math.abs(g-now).toFixed(1)+" kg to go") : "log your first weigh-in");
  $("stSessions").textContent = Math.floor(settings.sessions||0);   // session-equivalents, whole part
  const hrs=(settings.timeTotal||0)/60;
  $("stTime").textContent = hrs>=10 ? Math.round(hrs) : round1(hrs);
  $("stSince").textContent = settings.sinceDeload;
  $("stBeat").textContent = settings.beatTotal||0;
  const due = settings.sinceDeload>=DELOAD_AT;
  $("stSince").classList.toggle("due",due); renderHsCard();
  $("deload").style.display = due ? "" : "none";
  $("spark").style.display = bw.length >= 3 ? "" : "none";
  drawSpark();
  animateProgBars();
  if($("heightIn") && document.activeElement!==$("heightIn")) $("heightIn").value = settings.heightCm||"";
  if($("bfIn") && document.activeElement!==$("bfIn")) $("bfIn").value = settings.bodyfatPct||"";
  if($("ageIn") && document.activeElement!==$("ageIn")) $("ageIn").value = settings.age||"";
  renderCalc(now);
  renderMeasureRow();
  FIG.setBody(personalBody());
  renderAvatar();
  renderCalendar();
  renderBaseActivity();
  renderGrowthForecast();  // draws the muscle-size projection inside the Strength detail sheet; sets _fcF
  renderStrength();        // strength summary card + strength detail sheet (reads _fcF for the size line)
  renderTrainingVolume();  // volume summary card (detail = Vol sheet, drawn by animateProgBars)
  renderGrowth();          // per-muscle "fix this first" line, above the per-muscle rows on the balance sheet
  renderGymCard();         // cross-gym proposal (no-op unless the detector finds something and it's unanswered)
  applyTileOrder();
  const po=$("progObj");   // objective-adherence score, moved onto the Progress tile
  if(po){ if(!Object.keys(hist).length || hsHold()){ po.textContent=hsHold()?"Training advice is on hold":"No sessions yet"; po.className="lh"; }
    else { const os=meObjectiveScore(7); po.className="lh "+(os.pct>=85?"good":os.pct<50?"under":"");
      po.textContent=os.objLabel+": "+(os.pct>=85?"on track":os.pct<50?"behind pace":"on your way")+" — "+os.pct+"% of this week's target."; } }
  renderCardioCard();
  renderMeDiscover();
  renderStars();
  renderAchievements();
  renderInsight();
  renderObjective();
  renderMeRadar();
}
function renderCalendar(){
  const grid=$("calGrid"); if(!grid) return;
  const trained=new Set();
  Object.keys(hist).forEach(n=> (hist[n]||[]).forEach(e=> trained.add(new Date(e.d).toDateString())));
  (extlog||[]).forEach(e=> trained.add(new Date(e.d).toDateString()));
  const WEEKS=10, today=new Date(); today.setHours(0,0,0,0);
  const dow=(today.getDay()+6)%7;                       // Monday = 0
  const start=new Date(today); start.setDate(today.getDate()-dow-(WEEKS-1)*7);
  // 8th column: an accent ✦ on weeks that earned a star, nothing otherwise (never a mark for a week without one)
  const E = starsOn() && settings.stars ? (settings.stars.earned||{}) : null;
  grid.classList.toggle("st", !!E); if($("calDow")) $("calDow").classList.toggle("st", !!E);
  let html="";
  for(let i=0;i<WEEKS*7;i++){
    const d=new Date(start); d.setDate(start.getDate()+i);
    const ds=d.toDateString(), cls=[];
    if(d>today) cls.push("future"); else if(trained.has(ds)) cls.push("on");
    if(ds===today.toDateString()) cls.push("today");
    html+='<div class="calcell'+(cls.length?' '+cls.join(' '):'')+'" title="'+ds+'"></div>';
    if(E && i%7===6){ const on=!!E[starWeekId(d)]; html+='<div class="calwk"'+(on?' role="img" aria-label="'+esc(STAR_COPY.calWeek)+'">✦':'>')+'</div>'; }
  }
  grid.innerHTML=html;
  const f7=trainingDays(7), f21=trainingDays(21);
  $("calCap").textContent = f7+f21===0
    ? "Your training days will show here once you log a workout — your recent pace shapes the progression cues."
    : "You trained on "+f7+" of the last 7 days and "+f21+" of the last 21. Sessions:";
}
function bmiCat(bmi){
  if(bmi<18.5) return "lean";
  if(bmi<25) return "healthy";
  if(bmi<30) return "above range";
  return "high";
}
function ffmiCat(ffmi, sex){
  const male=(sex||"male")!=="female";
  const b = male ? [18,20,22,23.5,26] : [14,15.5,17,18.5,21];
  const labels=["room to build","solid base","well-built","strong & muscular","exceptional","elite — rare air"];
  let i=0; while(i<b.length && ffmi>=b[i]) i++;
  return labels[i];
}
function renderCalc(now){
  document.querySelectorAll("#sexSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.sex===settings.sex));
  document.querySelectorAll("#expSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.exp===settings.exp));
  const box=$("calcRows"); if(!box) return;
  const h=settings.heightCm, bf=settings.bodyfatPct, rows=[];
  if(hsHide()){ box.innerHTML='<div class="empty">Hidden, as you chose on the Healthspan page.</div>'; return; }
  if(now!=null && h){
    const m=h/100, bmi=now/(m*m);
    rows.push(['BMI', bmi.toFixed(1)+' <small>'+bmiCat(bmi)+'</small>']);
    if(bf){
      const lean=now*(1-bf/100), fat=now*(bf/100), ffmi=lean/(m*m)+6.1*(1.8-m);
      rows.push(['Lean mass', lean.toFixed(1)+' <small>kg</small>']);
      rows.push(['Fat mass', fat.toFixed(1)+' <small>kg</small>']);
      rows.push(['FFMI', ffmi.toFixed(1)+' <small>'+ffmiCat(ffmi, settings.sex)+'</small>']);
    }
  }
  if(!rows.length){ box.innerHTML='<div class="empty">Add your height'+(now==null?' and log a weight':'')+' to see your BMI. Add body fat for lean mass and FFMI — the truest measure of what you\u2019ve built.</div>'; return; }
  let html = rows.map(r=>'<div class="calcrow"><span class="ck">'+r[0]+'</span><span class="cv">'+r[1]+'</span></div>').join('');
  html += '<div class="calcnote">BMI can\u2019t tell muscle from fat. For a lifter, FFMI is the truer gauge \u2014 it tracks the muscle you\u2019re actually building.</div>';
  box.innerHTML = html;
}
function drawSpark(){
  const c=$("spark"), ctx=c.getContext("2d"), W=c.width,H=c.height; ctx.clearRect(0,0,W,H);
  if(bw.length<2){ ctx.fillStyle=_axisColor(); ctx.font=cfont(W,"label");
    ctx.fillText("log weight a few times to see your trend",6,H/2+4); return; }
  const noGoal=hsHide(), gt=noGoal?NaN:parseFloat(settings.goalTarget), gs=noGoal?NaN:parseFloat(settings.goalStart);
  const ks=bw.map(p=>p.kg), extra=[...ks]; if(!isNaN(gt)) extra.push(gt); if(!isNaN(gs)) extra.push(gs);
  const min=Math.min(...extra)-1, max=Math.max(...extra)+1;
  const x=i=>6+(i/(bw.length-1))*(W-12), y=v=>H-4-((v-min)/(max-min))*(H-10);
  const ac=accentHex();
  if(!isNaN(gt)){ ctx.strokeStyle=hexAlpha(ac,.35); ctx.setLineDash([4,4]); ctx.beginPath();
    ctx.moveTo(6,y(gt)); ctx.lineTo(W-6,y(gt)); ctx.stroke(); ctx.setLineDash([]); }
  ctx.strokeStyle=ac; ctx.lineWidth=2.5; ctx.lineJoin="round"; ctx.beginPath();
  bw.forEach((p,i)=> i?ctx.lineTo(x(i),y(p.kg)):ctx.moveTo(x(i),y(p.kg))); ctx.stroke();
  ctx.fillStyle=ac; const li=bw.length-1; ctx.beginPath(); ctx.arc(x(li),y(bw[li].kg),3.5,0,7); ctx.fill();
}
// ---- tape measurements: girths, three body lengths and resting heart rate, kept like the weigh-ins ([{d, site, v}],
// v in cm, or beats a minute for the heart). The waist is the trend line (fat loss shows there first); the
// waist-to-height ratio follows NICE (keep the waist under half your height); a body-fat figure comes from the US
// military's circumference equations (Hodgdon & Friedl 1999; DoD Instruction 1308.3, 2002) and is shown only as a range: their
// standard error is about 3.5 points, and against DXA they read about 6 points low in Army trainees (Foulis et al. 2023).
// The men's waist is taken at the navel as those equations need; NICE measures midway between ribs and hips, a little higher.
// Lengths are taken once; the exercise figure is drawn with them. Nothing here compares a body with an ideal. ----
const MEASURE_SITES=[
  {id:"waist", group:"girth", label:"Waist", unit:"cm", min:40, max:200, y:590, x:[220,428],
    how:s=>s==="female"?"At the narrowest point between your ribs and hips, after a normal breath out.":"Level with your navel, after a normal breath out."},
  {id:"hips", group:"girth", label:"Hips", unit:"cm", min:50, max:200, y:706, x:[194,454], how:()=>"Around the widest part of your buttocks, feet together."},
  {id:"neck", group:"girth", label:"Neck", unit:"cm", min:20, max:70, y:268, x:[316,412], how:()=>"Just below the Adam’s apple, the tape sloping slightly down toward the front."},
  {id:"chest", group:"girth", label:"Chest", unit:"cm", min:50, max:200, y:430, x:[206,442], how:()=>"At nipple height, arms relaxed by your sides, after a normal breath out."},
  {id:"arm", group:"girth", label:"Upper arm", unit:"cm", min:15, max:70, y:480, x:[130,202], how:()=>"Arm hanging relaxed, halfway between the tip of the shoulder and the elbow."},
  {id:"thigh", group:"girth", label:"Mid-thigh", unit:"cm", min:25, max:100, y:850, x:[196,304], how:()=>"Standing on both feet, halfway between the hip crease and the top of the kneecap."},
  {id:"calf", group:"girth", label:"Calf", unit:"cm", min:20, max:70, y:1090, x:[204,288], how:()=>"Standing, around the widest part of the calf."},
  {id:"sit", group:"length", label:"Sitting height", unit:"cm", min:50, max:130, v:[470,760,120], how:()=>"Sit on a firm bench with your back to a wall. Lay a book flat on your head, mark the wall under it and measure from the bench to the mark."},
  {id:"knee", group:"length", label:"Knee height", unit:"cm", min:30, max:80, v:[470,1350,950], how:()=>"Sit with the knee bent to a right angle and the foot flat. Measure from the floor to the top of the thigh just behind the kneecap."},
  {id:"span", group:"length", label:"Arm span", unit:"cm", min:100, max:250, y:300, x:[52,676], how:()=>"Stand with your back to a wall, arms straight out at shoulder height. A partner measures from fingertip to fingertip."},
  {id:"rhr", group:"heart", label:"Resting heart rate", unit:"bpm", min:30, max:120, how:()=>"On waking, before you get up: count your pulse for 30 seconds and double it."}
];
let measures=[], health=null;   // health: the answers and tests of the Healthspan page, { q:{at,a,cleared}, chair, balance, bp, did }. Device-only: it is not in CLOUD_KEYS
const mSite=id=>MEASURE_SITES.find(s=>s.id===id);
function mSeries(id){ return measures.filter(m=>m.site===id).sort((a,b)=>a.d-b.d); }
function mLatest(id){ const s=mSeries(id); return s.length?s[s.length-1]:null; }
// waist-to-height ratio and its NICE band (0.4–0.49 no added risk, 0.5–0.59 increased, 0.6 and over high)
function waistToHeight(){ const w=mLatest("waist"), h=settings.heightCm; if(!w||!h||hsHide()) return null;
  const r=w.v/h; return {r, band: r>=.6?"high":r>=.5?"raised":"ok"}; }
// US Navy circumference equations (inches): men from abdomen and neck, women from waist, hips and neck
function navyBodyFat(){ const h=settings.heightCm, sex=settings.sex, w=mLatest("waist"), n=mLatest("neck"), hp=mLatest("hips");
  if(hsHide()||!h||!w||!n||(sex!=="male"&&sex!=="female")||(sex==="female"&&!hp)) return null;
  const i=v=>v/2.54, L=Math.log10;
  const bf = sex==="male" ? 86.010*L(i(w.v)-i(n.v))-70.041*L(i(h))+36.76 : 163.205*L(i(w.v)+i(hp.v)-i(n.v))-97.684*L(i(h))-78.387;
  if(!isFinite(bf)||bf<3||bf>60) return null;
  return {mid:bf, lo:Math.max(3,bf-4), hi:bf+4};
}
// the muscle map's front view with a dashed tape where to measure (a level band, or a length beside the body)
function measureGuide(site){ const v="front";
  let h='<svg class="mguide" viewBox="'+BODY_VB[v]+'" aria-hidden="true"><path class="bm-o" d="'+BODY[v].o+'"/>';
  Object.keys(BODY[v].r).forEach(r=>BODY[v].r[r].forEach(d=>{ h+='<path class="bm-b" d="'+d+'"/>'; }));
  const ln=(x1,y1,x2,y2)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" class="mtape"/>';
  if(site.x) h+=ln(site.x[0],site.y,site.x[1],site.y);
  if(site.v){ const [x,y0,y1]=site.v; h+=ln(x,y0,x,y1)+ln(x-18,y0,x+18,y0)+ln(x-18,y1,x+18,y1); }
  return h+'</svg>';
}
function mFmt(m,site){ return (site.unit==="bpm"?Math.round(m.v):(Math.round(m.v*10)/10).toFixed(1))+' <small>'+site.unit+'</small>'; }
function mDate(d){ return new Date(d).toLocaleDateString(undefined,{day:"numeric",month:"short"}); }
// the one line on the Body card
function renderMeasureRow(){ const t=$("measureRowTxt"); if(!t) return;
  const w=mLatest("waist"), wh=waistToHeight();
  t.textContent = w ? "Waist "+(Math.round(w.v*10)/10)+" cm"+(wh?" · "+wh.r.toFixed(2)+" of your height":"") : (measures.length?"Tape measurements":"Add tape measurements");
}
function renderMeasure(){ const box=$("measureBody"); if(!box) return; const sex=settings.sex;
  let h='<div class="sheetlead"><div class="lh">Tape measurements</div><div class="lc">'+(hsHide()?'Girths show where you grow.':'A scale can’t tell fat from muscle; a tape can. Your waist is the clearest line for fat loss, and girths show where you grow.')+'</div></div>'
    +'<details class="mhowto"'+(measures.length?'':' open')+'><summary>How to measure</summary><ol>'
    +'<li>Use a soft tape that doesn’t stretch, on bare skin or tight clothing.</li>'
    +'<li>Measure at the same time each time: in the morning, before eating or training.</li>'
    +'<li>Stand tall and relaxed, feet together, and read the tape after a normal breath out. Don’t tense or suck in.</li>'
    +'<li>Keep the tape level all the way round (a mirror helps), snug on the skin without pressing in.</li>'
    +'<li>Measure twice and enter the average. A change under half a centimetre is noise.</li>'
    +'<li>The three lengths need a wall or a partner, and you only need them once.</li>'
    +'</ol><p>Each site below says where the tape goes; open it for a picture.</p></details>';
  // the waist: trend, change and its ratio to height
  const ws=hsHide()?[]:mSeries("waist"), wh=waistToHeight();
  if(ws.length){ const last=ws[ws.length-1], first=ws[0], ch=last.v-first.v;
    h+='<div class="msum"><div class="msum-top"><span class="msum-v">'+mFmt(last,mSite("waist"))+'</span>'+(ws.length>1?sparkline(ws.map(m=>m.v),"var(--accent)"):"")+'</div>';
    if(ws.length>1) h+='<div class="msum-cap">'+(Math.abs(ch)<.3?"Steady":(ch<0?"Down ":"Up ")+Math.abs(Math.round(ch*10)/10)+" cm")+' since '+mDate(first.d)+'.</div>';
    if(wh) h+='<div class="msum-cap"><b>'+wh.r.toFixed(2)+'</b> of your height: '+(wh.band==="ok"?"under half, where NICE sees no added health risk.":wh.band==="raised"?"half or more, where NICE sees health risk start to rise.":"0.6 or more, where NICE sees a high health risk.")+'</div>';
    else if(!settings.heightCm) h+='<div class="msum-cap">Add your height in Settings to see your waist-to-height ratio.</div>';
    h+='</div>'; }
  const bf=navyBodyFat();
  if(bf) h+='<div class="msum"><div class="msum-cap">Body fat from the tape (the US military’s 1999 equations): <b>about '+Math.round(bf.lo)+'–'+Math.round(bf.hi)+'%</b>. A rough guide: in 1,407 US Army trainees the tape read about 6 points lower than a DXA scan on average. The waist trend shows change better.</div></div>';
  else if(ws.length && (sex==="male"||sex==="female")) h+='<div class="levelcap">Add your neck'+(sex==="female"?" and hips":"")+' for a rough body-fat range.</div>';
  const row=site=>{ const s=mSeries(site.id), l=s[s.length-1];
    return '<details class="msite" data-site="'+site.id+'"><summary><span class="mk">'+site.label+'<small class="mhowl">'+esc(site.how(sex))+'</small></span><span class="mv">'+(l?mFmt(l,site)+' <small>'+mDate(l.d)+'</small>':'<small>add</small>')+'</span><span class="injchev"></span></summary>'
      +'<div class="mbody">'+(site.group==="heart"?"":measureGuide(site))+'<div class="mhow">'+esc(site.how(sex))+'</div>'
      +'<div class="row"><input class="min" type="number" inputmode="decimal" step="0.1" placeholder="'+site.unit+'" aria-label="'+esc(site.label)+' in '+site.unit+'"><button class="btn sm msave" type="button">Save</button></div>'
      +(s.length?'<div class="mhist">'+s.slice().reverse().map(m=>'<div class="mh"><span>'+mDate(m.d)+'</span><span>'+mFmt(m,site)+'</span><button class="mdel" type="button" data-d="'+m.d+'" aria-label="Delete this entry">✕</button></div>').join("")+'</div>':'')
      +'</div></details>'; };
  h+='<div class="ed-label">Girths</div>'+MEASURE_SITES.filter(s=>s.group==="girth").map(row).join("");
  h+='<div class="ed-label">Lengths <span class="subhint">— once is enough</span></div>'+MEASURE_SITES.filter(s=>s.group==="length").map(row).join("");
  h+='<div class="ed-label">Heart</div>'+MEASURE_SITES.filter(s=>s.group==="heart").map(row).join("");
  h+='<div class="levelcap">How often: the waist every two to four weeks, the full set at the end of a training block. Over a single block, real change is about the size of a measuring slip, so compare across months.</div>';
  const open=[...box.querySelectorAll("details.msite[open]")].map(d=>d.dataset.site);
  box.innerHTML=h; open.forEach(id=>{ const d=box.querySelector('details.msite[data-site="'+id+'"]'); if(d) d.open=true; });
}
async function saveMeasure(site, val){ const s=mSite(site); if(!s) return;
  const v=parseFloat(String(val).replace(",","."));
  if(isNaN(v)||v<s.min||v>s.max){ toast(s.label+" should be between "+s.min+" and "+s.max+" "+s.unit+"."); return false; }
  measures.push({d:Date.now(), site, v}); await sset("measures",measures); renderMeasure(); renderMeasureRow(); renderHsCard(); renderOverview(); haptic&&haptic(8); return true;
}
async function deleteMeasure(d){ const i=measures.findIndex(m=>m.d===d); if(i<0) return; measures.splice(i,1); await sset("measures",measures); renderMeasure(); renderMeasureRow(); renderHsCard(); renderOverview(); }
function openMeasure(site){ renderMeasure(); openSheet("Measure");
  if(site){ const d=$("measureBody").querySelector('details.msite[data-site="'+site+'"]'); if(d){ d.open=true; setTimeout(()=>d.scrollIntoView({block:"center",behavior:"smooth"}),360); } } }
// the exercise figure's body: height and sex from the profile, lengths and girths from the latest tape measurements
function personalBody(){ const g=id=>{ const m=mLatest(id); return m?m.v:null; };
  return {H:settings.heightCm||null, sex:settings.sex==="female"?"f":"m", sit:g("sit"), knee:g("knee"), span:g("span"),
    neck:g("neck"), chest:g("chest"), waist:g("waist"), hips:g("hips"), thigh:g("thigh"), calf:g("calf"), arm:g("arm")}; }
(function(){ const box=$("measureBody"); if(!box) return;
  box.addEventListener("click", e=>{ const sv=e.target.closest(".msave"), dl=e.target.closest(".mdel");
    if(sv){ const det=sv.closest("details.msite"), inp=det.querySelector(".min"); saveMeasure(det.dataset.site, inp.value); }
    if(dl){ const d=+dl.dataset.d; confirmAsk("Delete this measurement?","Delete",()=>deleteMeasure(d)); } });
  box.addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.classList.contains("min")){ e.preventDefault(); const det=e.target.closest("details.msite"); saveMeasure(det.dataset.site, e.target.value); } });
  if($("measureRow")) $("measureRow").onclick=()=>openMeasure();
  if($("measureClose")) $("measureClose").onclick=()=>closeSheet("Measure");
  if($("scrimMeasure")) $("scrimMeasure").onclick=()=>closeSheet("Measure");
})();
// ---- the avatar on Me: the person's body in 3D (AV3 above), or the exercise figure's body (FIG) where WebGL is missing,
// standing at the top of the page with its muscles tinted by this week's sets. On the 3D body a tap on a muscle opens
// its panel in the card (sets, tape trend, grow / protect / measure); a tap on the text opens the balance sheet ----
let avPick=null, av3Failed=false;
// the standard body: the medians of the fit adults in ANSUR II (US Army, 2012), as shares of stature. Fit: at most 40 years
// old; men with 9–16% body fat and a fat-free mass index of 21.2–24 (206 of 4,082; medians: BMI 25.6, 14% fat), women with
// 23–31% and a BMI of 21–24.5 (275 of 1,986; BMI 22.4, 29%); body fat from the girths (the Navy formula, which reads women
// high). acro and delt: the biacromial and bideltoid breadths; thighU, thighL: the thigh under the buttock and above the
// kneecap, thigh the mean of the two; arm: .92 of the flexed one, forearm: 1.5 cm under the flexed one (the figure's arms
// hang relaxed). nat: the natural waist, .974 (men) and .916 (women) of the waist at the navel (the 1988 survey, DOD-HDBK-743A,
// tables 190 and 191); uafa: the upper arm's length over the forearm's, joint to joint (between de Leva 1996, 1.048 and 1.042, and ANSUR's elbow height); elbow and kneeg,
// the girths at the elbow (hanging) and the knee: the 1988 survey, tables 54 and 106;
// armL: the arm from shoulder joint to wrist, which puts the wrist and the elbow of a hanging arm near ANSUR's heights (83.6 and 109.7,
// 79.1 and 102.2; de Leva's segments give 56.0 and 50.5); the arm span alone left the arms 3 to 4 cm short, as the mesh's shoulders do not narrow when the arms go out;
// abv: the crown above the shoulder joints, which puts the points of the shoulders at ANSUR's acromial height (143.3, 133.0)
// the face: head height, chin to crown (the 1988 survey, table 121), head breadth and circumference, menton–sellion length and interpupillary breadth (ANSUR II medians, cm); jaw: the
// bigonial over the bizygomatic breadth (an adult CT sample: men 106.0 / 137.6 mm, women 97.7 / 128.3 mm)
const AV_FACE={m:{hh:23.2,hb:15.5,circ:57.4,msl:12.3,ipd:6.4,jaw:.77},f:{hh:21.8,hb:14.7,circ:56,msl:11.3,ipd:6.2,jaw:.76}};
const AV_REF={m:{H:175.5,sit:91.9,knee:55.2,span:182.1,abv:34.9,neck:39.5,chest:101.4,waist:82.5,nat:80.4,hips:97.7,thighU:60.2,thigh:50.1,thighL:40,kneeg:38.6,calf:38.6,ankle:22.8,arm:33,elbow:27.7,acro:41.8,delt:50.2,forearm:29.8,wrist:17.5,hand:19.4,foot:27.3,uafa:1.06,armL:55.8},
              f:{H:162.6,sit:85.7,knee:50.8,span:165.4,abv:33.2,neck:31.9,chest:87.9,waist:75.8,nat:69.4,hips:95.3,thighU:57,thigh:47.5,thighL:37.9,kneeg:36,calf:36,ankle:21.1,arm:26.1,elbow:23.4,acro:36.4,delt:42.8,forearm:23.9,wrist:15.3,hand:18,foot:24.5,uafa:1.055,armL:50.3}};
// the 3D body's inputs: targets in cm that AV3 fits the body to. Without tape, the standard fit adult of that sex and height
// (AV_REF), its girths moved by weight (the fat-mass index when body fat is known, else the BMI) and muscle (the
// fat-free mass index, else the stated experience), or by the person's own settings in the Adjust sheet (build, muscle,
// shoulders, hips, legs); each tape measurement, where taken, sets its part exactly. dlen and kg (against the standard)
// stay for the flat figure and the tests.
// the Adjust sheet's settings: build and muscle (overall), then each proportion, −1 … +1 around the standard (0)
const BODY_FACE=[["size","Head size","Smaller","Bigger"],["width","Face width","Narrower","Wider"],["jaw","Jaw","Narrower","Wider"],["chin","Chin length","Shorter","Longer"],["proj","Chin","Further back","Further forward"],["nose","Nose","Flatter","Longer"],["nosew","Nose width","Narrower","Wider"],["lips","Lips","Thinner","Fuller"],["mouthw","Mouth width","Narrower","Wider"],["mouth","Mouth height","Lower","Higher"],["cheeks","Cheekbones","Flatter","Stronger"],["eyes","Eye spacing","Closer","Wider"],["eyesize","Eye size","Smaller","Bigger"],["brows","Brows","Lower","Higher"],["forehead","Forehead","Sloped","Upright"],["crown","Back of the head","Flatter","Rounder"]];
// every muscle one can size on its own: [its name in the 3D body, label, where it is, its group on the muscle map]. A
// muscle without its own setting follows its group's (settings saved before the groups were split). Where a tape
// measurement sets a girth, the fit keeps that girth and the muscles only shift its shape
const BODY_MUS=[["Chest and shoulders",[["Upper Chest","Upper chest","below the collarbone","Chest"],["Lower Chest","Lower chest","above the ribs' edge","Chest"],["Front Delts","Front deltoid","front of the shoulder","Front Delts"],["Side Delts","Side deltoid","outside of the shoulder","Side Delts"],["Rear Delts","Rear deltoid","back of the shoulder","Rear Delts"]]],
  ["Back and neck",[["Upper Traps","Upper trapezius","neck to shoulder","Upper Back"],["Middle Traps","Middle trapezius and rhomboids","between the shoulder blades","Upper Back"],["Lower Traps","Lower trapezius","below the shoulder blades","Upper Back"],["Rotator Cuff","Infraspinatus and teres","on the shoulder blade","Upper Back"],["Lats","Latissimus dorsi","side of the back","Lats"],["Lower Back","Spinal erectors","along the lower spine","Lower Back"],["Neck","Sternocleidomastoid","front of the neck","Neck"]]],
  ["Arms",[["Biceps Brachii","Biceps","front of the upper arm","Biceps"],["Brachialis","Brachialis","under the biceps, near the elbow","Biceps"],["Triceps Long Head","Triceps, long head","inside of the upper arm","Triceps"],["Triceps Lateral Head","Triceps, lateral head","outside of the upper arm","Triceps"],["Triceps Medial Head","Triceps, medial head","just above the elbow","Triceps"],["Brachioradialis","Brachioradialis","thumb side of the forearm","Forearms"],["Forearm Flexors","Forearm flexors","palm side","Forearms"],["Forearm Extensors","Forearm extensors","back of the forearm","Forearms"]]],
  ["Trunk",[["Abs","Rectus abdominis","front of the belly","Core"],["Obliques","Obliques","side of the waist","Core"],["Serratus","Serratus anterior","side of the ribs","Core"]]],
  ["Hips and legs",[["Glutes","Gluteus maximus","buttock","Glutes"],["Glute Med","Gluteus medius","side of the hip","Glute Med"],["Rectus Femoris","Rectus femoris","middle of the thigh's front","Quads"],["Vastus Lateralis","Vastus lateralis","outside of the thigh","Quads"],["Vastus Medialis","Vastus medialis","inside, above the knee","Quads"],["Adductors","Adductors","inside of the thigh","Adductors"],["Biceps Femoris","Biceps femoris","back of the thigh, outside","Hamstrings"],["Semitendinosus","Semitendinosus and semimembranosus","back of the thigh, inside","Hamstrings"],["Inner Gastrocnemius","Gastrocnemius, inner head","inside of the calf","Calves"],["Outer Gastrocnemius","Gastrocnemius, outer head","outside of the calf","Calves"],["Soleus","Soleus","lower calf","Calves"],["Tibialis Anterior","Tibialis anterior","front of the shin",""]]]];
const BODY_GRP=[...new Set(BODY_MUS.flatMap(([,ms])=>ms.map(m=>m[3])).filter(Boolean))];
// the skeleton, each part on its own (the shoulders keep their old key): how far a slider reaches, as a share of the part
const BODY_BONE=[["Lengths",[["torso","Torso","Shorter","Longer",.08],["neck","Neck","Shorter","Longer",.12],["uarm","Upper arms","Shorter","Longer",.08],["farm","Forearms","Shorter","Longer",.08],["hand","Hands","Smaller","Bigger",.08],["thigh","Thighs","Shorter","Longer",.08],["shin","Shins","Shorter","Longer",.08],["foot","Feet","Shorter","Longer",.08]]],
  ["Widths",[["shoulders","Shoulders","Narrower","Broader",0],["ribs","Rib cage","Narrower","Broader",.08],["pelvis","Pelvis","Narrower","Broader",.08]]],
  ["Joints",[["elbow","Elbows","Thinner","Thicker",.12],["wrist","Wrists","Thinner","Thicker",.12],["knee","Knees","Thinner","Thicker",.12],["ankle","Ankles","Thinner","Thicker",.12]]]];
const bKey=k=>k==="shoulders"?k:"b_"+k;
const MUS_TAPE={Chest:"chest",Biceps:"arm",Triceps:"arm",Core:"waist",Glutes:"hips",Quads:"thigh",Hamstrings:"thigh",Adductors:"thigh",Calves:"calf",Neck:"neck"};
const mKey=g=>"m_"+g.replace(/ /g,"_");
const BODY_ADJ_KEYS=["build","fat","muscle","shoulders","chest","waist","hips","arms","forearms","thighs","calves","neck","legs","armlen"].concat(BODY_FACE.map(f=>"f_"+f[0])).concat(BODY_GRP.map(mKey)).concat(BODY_MUS.flatMap(([,ms])=>ms.map(m=>mKey(m[0]))).filter(k=>!BODY_GRP.some(g=>mKey(g)===k))).concat(BODY_BONE.flatMap(([,bs])=>bs.map(b=>bKey(b[0]))).filter(k=>k!=="shoulders"));
// a muscle's setting: its own, else its group's; a bone's: its own, else what the old "Legs" and "Arm length" sliders said
const musAdj=(adj,m)=>{ const v=adj[mKey(m[0])]; return v!=null?v:(m[3]&&adj[mKey(m[3])])||0; };
const boneAdj=(adj,k)=>{ const v=adj[bKey(k)]; return v!=null?v:k==="thigh"||k==="shin"?(adj.legs||0)*.5:k==="uarm"||k==="farm"?(adj.armlen||0)*.65:0; };
// each proportion's reach either way (a share of its target), and the tape site that overrides it
const BODY_PROP={shoulders:{k:.08,tape:null},chest:{k:.12,tape:"chest"},waist:{k:.18,tape:"waist"},hips:{k:.12,tape:"hips"},arms:{k:.15,tape:"arm"},forearms:{k:.12,tape:null},
  thighs:{k:.15,tape:"thigh"},calves:{k:.12,tape:"calf"},neck:{k:.10,tape:"neck"},legs:{k:0,tape:"knee"},armlen:{k:.03,tape:"span"}};
const BODY_FAT={m:[4,33],f:[18,50]};   // the body-fat slider's ends (%)
// where the body's fat lies: ten depots, the standard share of each in percent of all the body's fat for a man and a woman
// (whole numbers, 100 together). Trunk against limbs and the fat inside the belly follow DXA scans of adults of 18 to 30
// (LEAD: men 47% of their fat in the limbs, women 53%); how the trunk's and the limbs' share divides further is an estimate
const FAT_DEPOTS=[["head","Face & neck","",3,2],["arms","Arms","",12,12],["chest","Chest","",7,7],["uback","Upper back","",12,8],["belly","Belly","under the skin",8,7],["flank","Waist & lower back","",10,8],["hips","Hips & buttocks","",13,17],["thighs","Thighs","",24,29],["lower","Lower legs","",7,8],["visc","Inside the belly","around the organs",4,2]];
const dKey=(sx,id)=>"d_"+sx+"_"+id;
const fatStd=sx=>FAT_DEPOTS.map(d=>d[sx==="f"?4:3]), fatEnd=s=>[Math.max(1,Math.round(s/4)),Math.round(s*1.7)+3];
// the shares in use: the person's own, or the standard (also where the saved ones are not whole or not 100 together)
function fatShares(sx){ const a=settings.bodyAdj||{},v=FAT_DEPOTS.map(d=>a[dKey(sx,d[0])]); return v.every(x=>Number.isInteger(x)&&x>0)&&v.reduce((t,x)=>t+x,0)===100?v:fatStd(sx); }
// one depot set to v: the others give or take in proportion to what they hold, each within its ends, whole percents, 100 in all
function fatShift(from,i,v,sx){ const E=fatStd(sx).map(fatEnd),out=from.slice(); out[i]=Math.max(E[i][0],Math.min(E[i][1],Math.round(v))); const ix=from.map((_,j)=>j).filter(j=>j!==i); let x=ix.map(j=>from[j]);
  for(let it=0;it<30;it++){ const left=100-out[i]-x.reduce((t,y)=>t+y,0); if(Math.abs(left)<1e-6) break; const fr=ix.map((j,q)=>left>0?x[q]<E[j][1]-1e-9:x[q]>E[j][0]+1e-9),w=x.reduce((t,y,q)=>t+(fr[q]?y:0),0); if(!w){ out[i]+=left; break; } x=x.map((y,q)=>fr[q]?Math.max(E[ix[q]][0],Math.min(E[ix[q]][1],y+left*y/w)):y); }
  const fl=x.map(Math.floor); let r=100-out[i]-fl.reduce((t,y)=>t+y,0); x.map((y,q)=>[y-fl[q],q]).sort((a,b)=>b[0]-a[0]).forEach(([,q])=>{ if(r>0&&fl[q]<E[ix[q]][1]){ fl[q]++; r--; } }); ix.forEach((j,q)=>{ out[j]=fl[q]; }); return out; }
["m","f"].forEach(sx=>FAT_DEPOTS.forEach(d=>BODY_ADJ_KEYS.push(dKey(sx,d[0]))));
function bodyAdj(){ const a=settings.bodyAdj||{}, o={}; BODY_ADJ_KEYS.forEach(k=>{ o[k]=typeof a[k]==="number"?a[k]:null; }); return o; }
function avatarBody(){ const pb=personalBody(),sx=pb.sex,R=AV_REF[sx],H=pb.H||(sx==="f"?162.6:175.5),k=H/R.H,m2=(H/100)*(H/100),adj=bodyAdj(),A=x=>adj[x]||0;
  // build (wt) runs in BMI from the standard's: −1 at BMI 18.6 (men) or 17.4 (women), +1 at 40 or 36.4, fat and lean mass
  // moving together as they do across ANSUR II (per BMI point: up, .6 fat and .4 lean in men, .83 and .17 in women; down,
  // .45 and .55, .65 and .35). Muscle (lift) is the lean mass beyond that, ±1 for ±5 kg/m²
  const kg=bw&&bw.length&&settings.heightCm?bwNow():null, bf=+settings.bodyfatPct||0, fw=sx==="f", ref=fw?22.4:25.6, up=fw?14:14.4, dn=fw?5:7, cl=(v,a,c)=>Math.max(a,Math.min(c,v)), un=d=>d>=0?d/up:d/dn;
  let wt=0, lift=0;
  if(kg && bf>2 && bf<60){ const df=kg*bf/100/m2-(fw?6.5:3.6), dl=kg*(1-bf/100)/m2-(fw?16:22), pf=df>=0?(fw?.83:.6):(fw?.65:.45), d=df/pf; wt=un(d); lift=(dl-(1-pf)*d)/5; }
  else { if(kg) wt=un(kg/m2-ref); lift={intermediate:.05,advanced:.2}[settings.exp]||0; }
  const est0={muscle:+cl(lift,-1,1).toFixed(2)}, FT=BODY_FAT[sx];
  if(adj.muscle!=null) lift=adj.muscle; if(adj.build!=null) wt=adj.build; wt=cl(wt,-1,1); lift=cl(lift,-1,1);
  // the body-fat percentage of a build w at muscle l, by the same lines; a set percentage finds its build from the
  // person's own, a man's added weight then three quarters fat (the soldiers' .6 needed a BMI of 47 for 35%); where the
  // leanest or heaviest build is not enough, the muscle that gives it
  const fatOf=(w,l)=>{ const d=w*(w>=0?up:dn),p=w>=0?(fw?.83:.6):(fw?.65:.45),f=(fw?6.5:3.6)+p*d,m=(fw?16:22)+(1-p)*d+5*l; return 100*f/(f+m); };
  const seek=(f,t,rise)=>{ let a=-1,c=1; for(let i=0;i<24;i++){ const m=(a+c)/2; if((f(m)<t)===rise) a=m; else c=m; } return (a+c)/2; };
  // the muscles, each with its own setting: what they all share makes the whole body more or less muscular (the measured
  // way, below), only what sets one apart from the others shapes it alone. The body-fat percentage stays where it is
  const mv=BODY_MUS.flatMap(([,ms])=>ms.map(m=>musAdj(adj,m))), lo=Math.min(...mv), hi=Math.max(...mv), all=lo>0?lo:hi<0?hi:0, fat0=fatOf(wt,lift);
  if(all) lift+=all*(all>0?1-lift:.55*(1+lift));   // (down to a slight, untrained body: further, a woman's upper arm went under 20 cm)
  if(adj.fat!=null||all){ const t=cl(adj.fat!=null?adj.fat:fat0,FT[0],FT[1]); const w0=Math.max(0,wt),l0=lift,L=w=>l0-(fw?0:.6)*Math.max(0,w-w0); wt=seek(w=>fatOf(w,L(w)),t,true); lift=cl(L(wt),-1,1); if(Math.abs(fatOf(wt,lift)-t)>.2) lift=seek(l=>fatOf(wt,l),t,false); }
  est0.fat=Math.round(cl(adj.fat!=null?adj.fat:fat0,FT[0],FT[1]));
  // each girth's change at build −1 and +1, and with muscle ±1: least squares over ANSUR II's 4,082 men and 1,986 women, on
  // the fat-mass and fat-free mass indices; the bones' breadth stays
  const K=fw?{neck:[.05,.18],chest:[.085,.32],waist:[.14,.44],hips:[.10,.27],thigh:[.13,.32],calf:[.12,.22],arm:[.135,.37],forearm:[.085,.22],delt:[.065,.22],acro:[0,0],wrist:[.05,.10],ankle:[.08,.14]}
            :{neck:[.095,.19],chest:[.145,.27],waist:[.19,.42],hips:[.135,.24],thigh:[.18,.27],calf:[.13,.22],arm:[.20,.27],forearm:[.13,.18],delt:[.11,.19],acro:[0,0],wrist:[.05,.10],ankle:[.07,.14]};
  const MU={neck:.11,chest:.085,waist:-.02,hips:.05,thigh:.105,calf:.11,arm:.18,forearm:.14,delt:.09,acro:0,wrist:.07,ankle:.09},gf=x=>1+(wt<0?K[x][0]:K[x][1])*wt+MU[x]*lift;
  // the proportion sliders, each on its own part
  const P=x=>1+BODY_PROP[x].k*A(x),est={neck:gf("neck")*P("neck"), chest:gf("chest")*P("chest"), waist:gf("waist")*P("waist"), hips:gf("hips")*P("hips"), thigh:gf("thigh")*P("thighs"),
    calf:gf("calf")*P("calves"), arm:gf("arm")*P("arms"), forearm:gf("forearm")*P("forearms"), delt:gf("delt")*(1+.08*A("shoulders")), acro:1+.07*A("shoulders")};
  const kgs={}, cm={}; Object.keys(est).forEach(site=>{ kgs[site]=+(pb[site]?cl((pb[site]/H)/(R[site]/R.H),.7,1.45):est[site]).toFixed(3); cm[site]=+(pb[site]||R[site]*k*est[site]).toFixed(1); });
  // the skeleton: the parts share the person's height, so a longer torso means shorter legs and the other way round. Each
  // free part grows by its own setting, then the free ones together fill the height; a part measured with a tape keeps its
  // length (sitting height: the trunk with neck and head; knee height: the shin with the foot; arm span: the arms)
  const bone={}; BODY_BONE.forEach(([,bs])=>bs.forEach(([x,,,,r])=>{ if(x!=="shoulders") bone[x]=+(1+r*boneAdj(adj,x)).toFixed(4); }));
  const sit0=pb.sit||R.sit*k,knee0=pb.knee||R.knee*k,seg={a:sit0-.05*H,t:1.08*H-sit0-knee0,s:knee0-.03*H},fr={a:pb.sit?0:.66*bone.torso+.10*bone.neck+.24,t:bone.thigh,s:pb.knee?0:bone.shin};
  const held=(fr.a?0:seg.a)+(fr.s?0:seg.s),free=seg.a*fr.a+seg.t*fr.t+seg.s*fr.s,fill=(H-held)/free,A1=fr.a?seg.a*fr.a*fill:seg.a,S1=fr.s?seg.s*fr.s*fill:seg.s;
  cm.sit=+(A1+.05*H).toFixed(1); cm.knee=+(S1+.03*H).toFixed(1); cm.span=+(pb.span||R.span*k*(1+.273*(bone.uarm-1)+.264*(bone.farm-1)+.233*(bone.hand-1)+.23*.07*A("shoulders"))).toFixed(1);
  cm.armL=+(R.armL*k*(1+.514*(bone.uarm-1)+.486*(bone.farm-1))+(pb.span?(pb.span-R.span*k)/2:0)).toFixed(1);
  if(!pb.chest) cm.chest=+(cm.chest*(1+.5*(bone.ribs-1))).toFixed(1); if(!pb.hips) cm.hips=+(cm.hips*(1+.5*(bone.pelvis-1))).toFixed(1);
  // the parts that follow another: the natural waist less marked on a heavier body, the thigh's two ends with its middle
  const nr=R.nat/R.waist, tm=cm.thigh/R.thigh, B1=v=>+v.toFixed(1); cm.nat=B1(cm.waist*(nr+(1-nr)*.8*Math.max(0,wt))); cm.thighU=B1(R.thighU*tm); cm.thighL=B1(R.thighL*tm*bone.knee);
  cm.abv=B1(R.abv*k*(1+.24*(bone.neck-1))); cm.kneeg=B1(R.kneeg*tm*bone.knee); cm.elbow=B1(R.elbow*k*Math.sqrt(cm.arm*cm.forearm/(R.arm*R.forearm*k*k))*bone.elbow); 
  cm.ankle=B1(R.ankle*k*gf("ankle")*bone.ankle); cm.wrist=B1(R.wrist*k*gf("wrist")*bone.wrist); cm.hand=B1(R.hand*k*bone.hand); cm.foot=B1(R.foot*k*bone.foot); cm.uafa=+(R.uafa*bone.uarm/bone.farm).toFixed(3);
  const ds=pb.sit?pb.sit-R.sit*k:0, dk=pb.knee?pb.knee-R.knee*k:0, da=pb.span?(pb.span-R.span*k)/2:0;
  // the fat in kg, against the standard body's, and its spread over the depots
  const dw=wt*(wt>=0?up:dn),fi=(fw?6.5:3.6)+(wt>=0?(fw?.83:.6):(fw?.65:.45))*dw,fat={kg:+(fi*m2).toFixed(2),kg0:+((fw?6.5:3.6)*m2).toFixed(2),sh:fatShares(sx),sh0:fatStd(sx)};
  const face={full:+Math.max(-1,Math.min(1.6,wt*.6+lift*.1+(fat.sh[0]/fat.sh0[0]-1)*.35*fat.kg/fat.kg0)).toFixed(2)}; BODY_FACE.forEach(([k])=>{ face[k]=A("f_"+k); });
  // the face's fitted measures, moved by the person's own face settings (so a setting moves its target, not against the fit)
  const hk=Math.pow(k,.35),FR=AV_FACE[sx];
  cm.face={hb:+(FR.hb*hk*(1+.08*A("f_size"))).toFixed(2), hh:+(FR.hh*hk*(1+.08*A("f_size"))+1.0*A("f_chin")).toFixed(2), circ:+(FR.circ*hk*(1+.08*A("f_size"))).toFixed(2), msl:+(FR.msl*hk+1.0*A("f_chin")).toFixed(2), ipd:+(FR.ipd*hk+.7*A("f_eyes")).toFixed(2), jaw:+(FR.jaw*(1+.1*A("f_jaw"))).toFixed(3), proj:+(-.5+(A("f_proj")<0?.8:.5)*A("f_proj")).toFixed(2), lm:+((FR.msl*hk+1.0*A("f_chin"))*.27+.6*A("f_mouth")).toFixed(2)};   // lm: the lower lip to the chin's bottom, 27% of the nose root to the chin (the mesh's nose is long: more left no upper lip); proj: the chin's point 5 mm behind the lower lip's line (the median profile), half a centimetre more at most
  const hr=settings.avatarHair||{};
  const msz={}; BODY_MUS.forEach(([,ms])=>ms.forEach(m=>{ const v=musAdj(adj,m)-all; if(Math.abs(v)>.001) msz[m[0]]=+v.toFixed(2); }));
  const boned=Object.keys(bone).some(x=>bone[x]!==1), hold=Object.keys(est).filter(x=>pb[x]!=null);
  return {sex:sx, H:Math.round(H*10)/10, est:est0, fat, cm, face, msz, hold, bone:boned?bone:null, skin:avatarSkin()/100, hair:{style:hr.style||"",beard:!!hr.beard,tone:hr.tone||"dark"}, dlen:{torso:+ds.toFixed(1), thigh:+(-ds-dk).toFixed(1), shin:+dk.toFixed(1), arm:+da.toFixed(1)}, kg:kgs}; }
function avTints(){ const det=expandLegacyMtot(weeklyEquiv(muscleVolume(7,"sets","total").totals,7)||{}), tint={};
  // per muscle-map group, as the 3D body shows them; the broad groups too, for the flat figure
  MGROUPS.forEach(g=>{ const v=det[g]||0; if(v>0) tint[g]=v/WEEKLY_SET_TARGET; });
  GAUGE_GROUPS.forEach(g=>{ const v=gaugeVal(det,g); if(v>0&&tint[g]==null) tint[g]=v/WEEKLY_SET_TARGET; });
  return {det, tint}; }
// a muscle's panel, shared by the balance sheet's map and the avatar card: this week's sets, the tape trend where the
// tape shows that muscle, and the actions
function musPickHTML(g, det){ const x=Math.round(gaugeVal(det,g)*10)/10, site=MAP_SITE[g], ser=site?mSeries(site):[];
  let h='<div class="mmh"><i style="background:var(--accent)"></i><b>'+esc(g)+'</b><span>'+(NO_TARGET.has(g)?x+' sets this week':x+' of '+WEEKLY_SET_TARGET+' sets this week')+'</span></div>';
  if(site){ const st=mSite(site);
    if(ser.length){ const l=ser[ser.length-1],f=ser[0],ch=l.v-f.v; h+='<div class="mmline">'+st.label+' '+mFmt(l,st)+(ser.length>1?' · '+(Math.abs(ch)<.3?'steady':(ch>0?'up ':'down ')+Math.abs(Math.round(ch*10)/10)+' cm')+' since '+mDate(f.d):'')+'</div>'; }
    else h+='<div class="mmline">'+st.label+': not measured yet.</div>'; }
  return h+'<div class="mmbtns"><button class="btn tinted sm" type="button" data-act="grow">Grow this</button><button class="btn tinted sm" type="button" data-act="protect">Protect</button>'+(site?'<button class="btn tinted sm" type="button" data-act="measure">Measure</button>':'')+'</div>'; }
// the hero card on Me: the 3D body (or the flat figure where WebGL is missing), the week in one line and the heat key.
// A tap anywhere on it, the body included, opens the body view; a drag on the body turns it.
function renderAvatar(){ const box=$("meBody"); if(!box) return;
  const {det,tint}=avTints(), use3d=!av3Failed && AV3.supported();
  if(!box.querySelector(".avfig")) box.innerHTML='<div class="avfig'+(use3d?' av3':'')+'">'+(use3d?'<div class="avflat"></div><canvas aria-label="Your body in 3D: drag to turn it, tap to open"></canvas>':'')+'</div><div class="avtxt"></div>';
  const fig=box.querySelector(".avfig"), cv=fig.querySelector("canvas");
  box.classList.toggle("is3d", !!cv);
  if(cv && !bvOpen && $("pageMe").classList.contains("active")){ const flat=fig.querySelector(".avflat"); if(!fig.classList.contains("ready")) flat.innerHTML=FIG.avatar(tint);   // the flat figure stands in while the mesh loads
    AV3.show(cv, avatarBody(), tint, ()=>{}, renderAvatar, {onTap:g=>openBodyView(g)}).then(()=>fig.classList.add("ready"))
      .catch(()=>{ av3Failed=true; avPick=null; box.innerHTML=""; renderAvatar(); }); }
  else if(!cv) fig.innerHTML=FIG.avatar(tint);
  renderAvText(det); }
function renderAvText(det){ const box=$("meBody"), t=box&&box.querySelector(".avtxt"); if(!t) return; det=det||avTints().det;
  const is3d=box.classList.contains("is3d"), onT=GAUGE_GROUPS.filter(g=>gaugeVal(det,g)>=WEEKLY_SET_MIN).length, own=FIG.own||Object.keys(settings.bodyAdj||{}).length;
  const line=Object.keys(hist).length?'<b>'+onT+' of '+GAUGE_GROUPS.length+'</b> muscle groups on target this week':'Your muscles light up as you train';
  if(is3d){ t.innerHTML='<div class="avcap"><div class="avh">Your body</div>'+(Object.keys(hist).length?'':'<div class="avl">'+line+'</div>')+'</div>'+(Object.keys(hist).length?'<div class="avleg"><span>Sets, last 7 days</span><i></i></div>':'');
    if(!box.querySelector("#avAdjust")) box.insertAdjacentHTML("beforeend",'<button class="avadj" type="button" id="avAdjust" aria-label=""><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg></button>');
    box.querySelector("#avAdjust").setAttribute("aria-label",own?"Adjust your body (shaped to you)":"Make the body yours (a standard body for now)"); return; }
  t.innerHTML='<div class="avh">Your body</div><div class="avl">'+line+'</div>'
    +'<div class="avn">'+(FIG.own?'Shaped to your height and measurements.':'A standard body for now.')+'</div>'
    +'<div class="avbtns"><button class="btn tinted sm" type="button" id="avMeasure">'+(FIG.own?'Measurements':'Make it yours')+'</button></div>'; }
(function(){ const b=$("meBody"); if(!b) return; const go=()=>{ if(typeof _editing==="function"&&_editing()) return; if(b.classList.contains("is3d")) openBodyView(); else openMuscles(); };
  b.addEventListener("click", e=>{ if(e.target.closest("canvas")) return;
    if(e.target.closest("#avAdjust")){ openBodyView(null,"adj"); return; }
    if(e.target.closest("#avMeasure")){ if(!settings.heightCm && !FIG.own) toast("Add your height in Settings and a few tape measurements.",true); openMeasure(); return; }
    if(!e.target.closest("button")) go(); });
  b.addEventListener("keydown", e=>{ if((e.key==="Enter"||e.key===" ")&&e.target===b){ e.preventDefault(); go(); } }); })();
// ---- the body view: the 3D body full size in a sheet. Front / side / back turn it; the Muscles tab lists every group of
// the muscle map with this week's sets (a tap selects it on the body, turns the body to face it and opens its panel);
// the Adjust tab shapes it (muscles, body fat, frame) with the body updating as a slider moves.
// Tape measurements, where taken, still set their parts exactly. ----
let bvOpen=false, bvSel=null, bvTab="mus", bvRaf=0;
const BV_GROUPS=[["Upper body",["Chest","Front Delts","Side Delts","Rear Delts","Lats","Upper Back","Biceps","Triceps","Forearms","Neck"]],
  ["Core",["Core","Lower Back"]],["Lower body",["Glutes","Glute Med","Quads","Adductors","Hamstrings","Calves"]]];
const BV_FACE={Lats:Math.PI,"Upper Back":Math.PI,"Lower Back":Math.PI,"Rear Delts":Math.PI,Triceps:Math.PI,Hamstrings:Math.PI,Glutes:Math.PI,Calves:Math.PI,"Side Delts":Math.PI/2,"Glute Med":Math.PI/2};
// where a muscle's movement is seen best: from behind a little to the side, where the leg goes back or the trunk bends
const BV_MOVE={Chest:.9,"Rear Delts":Math.PI-.5,"Upper Back":Math.PI-.5,Lats:Math.PI-.3,"Lower Back":Math.PI-.95,Triceps:Math.PI-.95,Hamstrings:Math.PI-.95,Glutes:Math.PI-.8,Calves:Math.PI-.5,"Side Delts":.3,"Glute Med":.35,Quads:.5,Core:.4};
// a muscle picked on the card or in the list: the body turns to it and does what that muscle is for
function bvShowOff(g){ const on=!bvReduce()&&AV3.perform(g); bvTurn((on?BV_MOVE[g]:BV_FACE[g])||0); }
// the view opens as the card's body growing to full size: the big canvas starts drawn over the card's (scaled and
// moved there) and eases into place while the page fades in behind it; closing runs the same back
const bvReduce=()=>!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
function bvFlip(cv,from,to,dur){ const a=cv.getBoundingClientRect(); if(!from||!a.width) return;
  const m=r=>[r.left+r.width/2,r.top+r.height/2,r.height],[fx,fy,fh]=m(from),[ax,ay,ah]=m(a),xf=`translate(${fx-ax}px,${fy-ay}px) scale(${fh/ah})`;
  if(to){ cv.style.transition=`transform ${dur}ms cubic-bezier(.2,.8,.2,1)`; cv.style.transform=xf; return; }
  cv.style.transition="none"; cv.style.transform=xf; cv.getBoundingClientRect(); cv.style.transition=`transform ${dur}ms cubic-bezier(.2,.8,.2,1)`; cv.style.transform=""; }
function openBodyView(sel,tab){ if(av3Failed||!AV3.supported()){ openMuscles(); return; }
  const card=$("meBody"),src=card&&card.querySelector("canvas"),r0=src?src.getBoundingClientRect():null;
  bvOpen=true; bvSel=sel||null; bvTab=tab||"mus"; openSheet("Body"); card&&card.classList.add("expanded"); const drawn=bvDraw(); renderBodyTabs();
  const cv=$("bvCanvas"); if(cv&&r0&&!bvReduce()) bvFlip(cv,r0,false,460);
  bvMark(0); if(bvSel) Promise.all([drawn,new Promise(r=>setTimeout(r,400))]).then(()=>{ if(bvOpen&&bvTab==="mus"&&bvSel) bvShowOff(bvSel); }); }
function closeBodyView(){ if(!bvOpen) return; AV3.focusFace(false); AV3.zoom(1); bvLight(null); AV3.fatView(false); const card=$("meBody"),src=card&&card.querySelector("canvas"),cv=$("bvCanvas");
  const done=()=>{ bvOpen=false; closeSheet("Body"); if(cv){ cv.style.transition="none"; cv.style.transform=""; } AV3.clear(); card&&card.classList.remove("expanded"); renderAvatar(); };
  if(cv&&src&&!bvReduce()){ bvFlip(cv,src.getBoundingClientRect(),true,320); $("sheetBody").classList.add("closing"); setTimeout(()=>{ $("sheetBody").classList.remove("closing"); done(); },300); }
  else done(); }
// (re)draws the body in the sheet: a change of shape reshapes it, else only the colours and the selection update
function bvDraw(){ const cv=$("bvCanvas"); if(!cv) return; const {tint}=avTints();
  return AV3.show(cv, avatarBody(), bvTab==="adj"?{}:tint, g=>{ if(bvTab==="adj"){ const id=bvHead(g); AV3.select(null); if(bvPart==="fat"){ const f=AV3.fatAt(); if(f) bvAt($("bva_"+dKey(bvSx(),f))); } else if(g) bvJump(id); return; } bvSel=g; if(bvTab!=="mus"){ bvTab="mus"; renderBodyTabs(); } else renderBodyMus(); }, ()=>bvDraw(), {calm:bvTab==="adj",zoom:$("bvZoom")})
    .then(()=>{ AV3.select(bvTab==="adj"?null:bvSel); }).catch(()=>{ av3Failed=true; closeBodyView(); }); }
function bvGo(t){ if(t===bvTab) return; bvTab=t; bvLight(null); bvFatView(); AV3.focusFace(t==="adj"&&bvPart==="face"); renderBodyTabs(); bvDraw(); }   // the shape is judged on a plain body, without the week's colours
function renderBodyTabs(){ document.querySelectorAll("#bvTabs .s").forEach(x=>{ const on=x.dataset.t===bvTab; x.classList.toggle("active",on); x.setAttribute("aria-selected",on?"true":"false"); });
  document.querySelector("#sheetBody .bvlegend").hidden=bvTab!=="mus"; $("bvMus").hidden=bvTab!=="mus"; $("bvAdj").hidden=bvTab!=="adj"; if(bvTab==="mus") renderBodyMus(); else renderBodyAdj(); }
function renderBodyMus(){ const box=$("bvMus"); if(!box) return; const det=avTints().det;
  let h=bvSel?'<div class="mmpick bvpick">'+musPickHTML(bvSel,det)+'</div>':'<p class="bvhint">Tap a muscle on the body, or one below.</p>';
  BV_GROUPS.forEach(([sec,gs])=>{ h+='<div class="bvsec">'+sec+'</div>';
    gs.forEach(g=>{ const x=Math.round((det[g]||0)*10)/10, p=Math.min(100,x/WEEKLY_SET_TARGET*100), nt=NO_TARGET.has(g);
      h+='<button type="button" class="bvrow'+(g===bvSel?' on':'')+'" data-g="'+esc(g)+'" aria-pressed="'+(g===bvSel)+'"><span class="n">'+esc(g)+'</span><span class="bar"><i style="width:'+p.toFixed(0)+'%"></i></span><span class="v">'+(nt?x+' sets':x+' / '+WEEKLY_SET_TARGET)+'</span></button>'; }); });
  box.innerHTML=h; }
// hairstyles: the faded undercut is the "Peaky Blinders" cut (long on top, combed back; the sides faded to the skin)
const BV_HAIR=[["","None"],["buzz","Buzz cut"],["short","Short"],["undercut","Faded undercut"],["long","Long"],["buns","Buns"]];
// Adjust has three parts, and nothing is set in two places: Muscles (one slider for all, or one per group, and a group can
// be split into its single muscles), Body fat (one slider) and Frame (the skeleton). Where a slider is split its parts take
// its place, so each muscle and each bone always has exactly one slider on the page. Face & hair is a page behind a button.
// The part a slider shapes lights up on the body, and a tap on the body goes to that muscle's slider.
const BV_PARTS=[["mus","Muscles"],["fat","Fat & skin"],["frame","Frame"]];
const BV_MUS=[["Chest",["Chest"]],["Shoulders",["Front Delts","Side Delts","Rear Delts"]],["Back",["Upper Back","Lats","Lower Back"]],["Neck",["Neck"]],["Biceps",["Biceps"]],["Triceps",["Triceps"]],["Forearms",["Forearms"]],["Core",["Core"]],
  ["Glutes",["Glutes","Glute Med"]],["Quads",["Quads"]],["Hamstrings",["Hamstrings"]],["Inner thighs",["Adductors"]],["Lower legs",["Calves",""]]]
  .map(([lab,gs])=>{ const ms=BODY_MUS.flatMap(([,l])=>l).filter(m=>gs.includes(m[3])); return {lab,a:"Smaller",b:"Bigger",yaw:BV_FACE[gs[0]]||0,tape:MUS_TAPE[gs[0]],subs:ms.map(m=>({k:mKey(m[0]),lab:m[1],where:m[2],id:m[0]}))}; });
const BV_ALL={id:"x_all",lab:"All muscles",a:"Less",b:"More",subs:BV_MUS.flatMap(g=>g.subs)};
// the skeleton. The height is fixed, so longer legs are a shorter torso: the legs carry both, the torso has no slider
const BV_FRAME=[["Legs","Shorter, longer torso","Longer, shorter torso",["thigh","shin"]],["Arms","Shorter","Longer",["uarm","farm"]],["Shoulders","Narrower","Broader",["shoulders"]],["Rib cage","Narrower","Broader",["ribs"]],["Pelvis","Narrower","Broader",["pelvis"]],
  ["Neck length","Shorter","Longer",["neck"]],["Joints","Thinner","Thicker",["elbow","wrist","knee","ankle"]],["Hands and feet","Smaller","Bigger",["hand","foot"]]]
  .map(([lab,a,b,ks])=>({lab,a,b,yaw:0,subs:ks.map(k=>{ const B=BODY_BONE.flatMap(x=>x[1]).find(x=>x[0]===k); return {k:bKey(k),lab:B[1],a:B[2],b:B[3],id:"bone:"+k,bone:k}; })}));
[BV_MUS,BV_FRAME].forEach(L=>L.forEach(g=>{ g.id=g.subs.length>1?"x_"+g.lab.toLowerCase().replace(/ /g,"_"):g.subs[0].k; }));
const bvItem=k=>k===BV_ALL.id?BV_ALL:BV_MUS.concat(BV_FRAME).find(g=>g.id===k)||null;
// settings of the menu before this one that have no slider any more: they still hold until their part is reset
const BV_OLD={mus:{muscle:"Muscle",chest:"Chest",arms:"Upper arms",forearms:"Forearms",thighs:"Thighs",calves:"Calves",neck:"Neck"},fat:{waist:"Waist",hips:"Hips"},frame:{},face:{}};
let bvPart="mus", bvLit=null, bvEach=false, bvFrom=null;   // bvFrom: the fat shares when the finger went down on one of them
const bvSx=()=>settings.sex==="female"?"f":"m"; const bvSplit=new Set();   // bvEach: the muscles one group at a time; bvSplit: the groups shown as their parts
const bvKeys=part=>part==="mus"?Object.keys(BV_OLD.mus).concat(BODY_ADJ_KEYS.filter(k=>/^m_/.test(k))):part==="fat"?["build","fat"].concat(Object.keys(BV_OLD.fat),FAT_DEPOTS.map(d=>dKey(bvSx(),d[0]))):part==="frame"?["shoulders","legs","armlen"].concat(BODY_ADJ_KEYS.filter(k=>/^b_/.test(k))):BODY_ADJ_KEYS.filter(k=>/^f_/.test(k));
const bvVal=(adj,s)=>s.bone?(s.bone==="shoulders"?adj.shoulders||0:boneAdj(adj,s.bone)):musAdj(adj,BODY_MUS.flatMap(x=>x[1]).find(m=>m[0]===s.id));
const bvEven=(adj,g)=>{ const v=g.subs.map(s=>bvVal(adj,s)); return Math.max(...v)-Math.min(...v)<.001; };
// a torso length set in the old menu becomes the legs' (the same body, said once)
function bvTidy(){ const a=settings.bodyAdj; if(!a||typeof a.b_torso!=="number") return; const adj=bodyAdj(),r=x=>1+.08*x,n=.10*(1+.12*boneAdj(adj,"neck"))+.24,f=(.66+n)/(.66*r(a.b_torso)+n),b=Object.assign({},a); delete b.b_torso;
  ["thigh","shin"].forEach(k=>{ b[bKey(k)]=+Math.max(-1,Math.min(1,(r(boneAdj(adj,k))*f-1)/.08)).toFixed(3); }); settings.bodyAdj=b; sset("settings",settings); }
// where the body-fat slider's own value comes from; it follows the height until it is set
const bvFatNote=()=>+settings.bodyfatPct>2&&bw&&bw.length&&settings.heightCm&&bodyAdj().build==null&&bodyAdj().muscle==null?"From your profile":"Estimate";
// how transparent the mannequin's skin is, in percent: 0 solid, 60 as designed (av3.js SKIN.std), 100 the bare muscles
const avatarSkin=()=>settings.avatarSkin!=null&&settings.avatarSkin>=0&&settings.avatarSkin<=100?+settings.avatarSkin:60;
// the depots from the head down, the fat inside the belly next to the fat over it
const FAT_ORDER=[0,1,2,3,4,9,5,6,7,8], fatNote=(v,s)=>v===s?"":"Standard "+s+"%";
const FAT_SEE={head:0,arms:Math.PI*.72,chest:0,uback:Math.PI,belly:0,visc:0,flank:Math.PI*.82,hips:Math.PI*.85,thighs:Math.PI/5,lower:Math.PI*.8};
// the whole layer is shown while its page is open
const bvFatView=()=>AV3.fatView(bvOpen&&bvTab==="adj"&&bvPart==="fat");
// one depot dragged: the others follow from where they stood when the finger went down, on the page too
function bvFat(k,v){ const sx=bvSx(),st=fatStd(sx),i=FAT_DEPOTS.findIndex(d=>dKey(sx,d[0])===k); if(i<0) return; bvFrom=bvFrom||fatShares(sx); const sh=fatShift(bvFrom,i,v,sx),a=Object.assign({},settings.bodyAdj||{}),own=sh.some((x,j)=>x!==st[j]);
  FAT_DEPOTS.forEach((d,j)=>{ const q=dKey(sx,d[0]),r=$("bva_"+q); if(own) a[q]=sh[j]; else delete a[q]; if(!r) return; r.value=sh[j]; r.style.cssText=bvFill(+r.min,+r.max,sh[j]); $("bvv_"+q).textContent=sh[j]+"%"; r.closest(".arow").querySelector("small").textContent=fatNote(sh[j],st[j]); });
  settings.bodyAdj=a; $("bvFatSum").textContent=sh.reduce((t,x)=>t+x,0)+"%"; $("bvReset").hidden=false; }
function renderBodyAdj(){ bvFrom=null; bvFatView(); const box=$("bvAdj"); if(!box) return; bvTidy(); const adj=bodyAdj(), est=avatarBody().est, pb=personalBody(), sx=settings.sex==="female"?"female":"male", H=settings.heightCm||(sx==="female"?162.6:175.5);
  const row=(k,lab,a,b,lo,hi,val,note,step,off,where,btn)=>'<div class="arow'+(off?' off':'')+'"><div class="ah"><label for="bva_'+k+'">'+lab+(where?' <i>'+esc(where)+'</i>':'')+'</label><span class="ar"><small>'+(note||'')+'</small>'+(btn||'')+'</span></div>'
    +'<input class="rng" type="range" id="bva_'+k+'" data-k="'+k+'" min="'+lo+'" max="'+hi+'" step="'+(step||.05)+'" value="'+val+'"'+(off?' disabled':'')+' style="'+bvFill(lo,hi,val)+'"><div class="ends"><span>'+a+'</span><span>'+b+'</span></div></div>';
  const chip=(v,l,on)=>'<div class="s'+(on?' active':'')+'" data-v="'+v+'" role="button" tabindex="0">'+l+'</div>', changed=bvKeys(bvPart).some(k=>adj[k]!=null)||(bvPart==="face"&&Object.keys(settings.avatarHair||{}).length>0)||(bvPart==="fat"&&settings.avatarSkin!=null);
  // a group: one slider, or its parts in its place (always so while they differ: the way back is there when they are alike)
  const tp=s=>s.bone==="thigh"?pb.sit!=null&&pb.knee!=null:s.bone==="shin"&&pb.knee!=null, split=(g,l,on)=>'<button type="button" class="asplit" data-split="'+g.id+'" aria-expanded="'+on+'" aria-label="'+esc(g.lab+": "+l)+'">'+l+'</button>';
  const group=g=>{ const v=g.subs.map(s=>bvVal(adj,s)), even=bvEven(adj,g), note=t=>v.some(x=>x)?"":t, one=(s,i,sub)=>row(s.k,sub?s.lab:g.lab,s.a||g.a,s.b||g.b,-1,1,v[i].toFixed(2),tp(s)?"Tape":"",.05,tp(s),sub?s.where:"");
    if(g.subs.length===1) return one(g.subs[0],0,false);
    if(!even||bvSplit.has(g.id)) return '<div class="agrp"><div class="ah"><b>'+g.lab+'</b>'+(even?split(g,"One slider",true):'')+'</div>'+g.subs.map((s,i)=>one(s,i,true)).join('')+'</div>';
    const off=g.lab==="Legs"&&pb.sit!=null||g.lab==="Arms"&&pb.span!=null; return row(g.id,g.lab,g.a,g.b,-1,1,v[0].toFixed(2),off?"Tape":"",.05,off,"",split(g,"Split",false)); };
  let h='<div class="seg bvparts" id="bvParts" role="tablist" aria-label="What to adjust">'+BV_PARTS.map(([p,l])=>'<div class="s'+(p===bvPart?' active':'')+'" data-p="'+p+'" role="tab" tabindex="0" aria-selected="'+(p===bvPart)+'">'+l+'</div>').join('')+'</div>', hint='';
  if(bvPart==="mus"){ const even=bvEven(adj,BV_ALL);
    if(even&&!bvEach) h+=row(BV_ALL.id,BV_ALL.lab,BV_ALL.a,BV_ALL.b,-1,1,bvVal(adj,BV_ALL.subs[0]).toFixed(2),"",.05,false,"",split(BV_ALL,"One by one",false));
    else h+=(even?'<div class="ah aall"><span class="bvhint">Or tap a muscle on the body.</span>'+split(BV_ALL,"One slider for all",true)+'</div>':'<p class="bvhint">Or tap a muscle on the body.</p>')+BV_MUS.map(group).join('');
    if(BV_MUS.some(g=>g.tape&&pb[g.tape]!=null)) hint='Girths you have measured with a tape stay as measured.'; }
  else if(bvPart==="fat"){ const [lo,hi]=BODY_FAT[sx==="female"?"f":"m"]; h+=row("fat",'Body fat <b id="bvFt">'+est.fat+'%</b>',"Leaner","More",lo,hi,est.fat,adj.fat!=null?"":bvFatNote(),1);
    h+=row("skin",'Skin transparency <b id="bvSk">'+avatarSkin()+'%</b>',"Solid skin","Muscles only",0,100,avatarSkin(),"",5);
    const sh=fatShares(bvSx()),st=fatStd(bvSx()); h+='<div class="ah fathead"><div class="bvsec">Where the fat sits</div><small>Total <b id="bvFatSum">'+sh.reduce((t,x)=>t+x,0)+'%</b></small></div>'
      +FAT_ORDER.map(i=>{ const [id,lab,where]=FAT_DEPOTS[i],e=fatEnd(st[i]),k=dKey(bvSx(),id); return row(k,lab+' <b id="bvv_'+k+'">'+sh[i]+'%</b>',"Less","More",e[0],e[1],sh[i],fatNote(sh[i],st[i]),1,false,where); }).join('');
    hint='Tap a place on the body to find its slider. Raise one and the others give in proportion, so the total stays 100%. This page changes only the mannequin; the body fat in your profile stays as it is.'; }
  else if(bvPart==="frame"){ h+='<div class="seg" id="bvSex"><div class="s'+(sx==="male"?' active':'')+'" data-sex="male" role="button" tabindex="0">Man</div><div class="s'+(sx==="female"?' active':'')+'" data-sex="female" role="button" tabindex="0">Woman</div></div>'
      +row("height","Height <b id=\"bvHt\">"+Math.round(H)+" cm</b>","140","210",140,210,Math.round(H),settings.heightCm?"":"Standard",1)+BV_FRAME.map(group).join('');
    hint='Man or woman and the height are also used for your body stats.'; }
  else { const hr=settings.avatarHair||{};
    h+='<div class="bvsec">Hair</div><div class="seg wrap bvhair" id="bvHair">'+BV_HAIR.map(([v,l])=>chip(v,l,(hr.style||"")===v)).join('')+'</div>'
      +'<div class="arow"><div class="ah"><span>Beard</span></div><div class="seg" id="bvBeard">'+chip("0","None",!hr.beard)+chip("1","Beard",!!hr.beard)+'</div></div>'
      +'<div class="arow"><div class="ah"><span>Tone</span></div><div class="seg" id="bvTone">'+chip("dark","Dark",(hr.tone||"dark")==="dark")+chip("light","Light",hr.tone==="light")+'</div></div>';
    h+='<div class="bvsec">Face</div>';
    BODY_FACE.forEach(([k,lab,a,b])=>{ h+=row("f_"+k,lab,a,b,-1,1,(adj["f_"+k]||0).toFixed(2),"",.05); }); }
  const nm=bvPart==="face"?"face & hair":BV_PARTS.find(p=>p[0]===bvPart)[1].toLowerCase(), old=Object.keys(BV_OLD[bvPart]).filter(k=>adj[k]).map(k=>BV_OLD[bvPart][k]);
  if(old.length) hint+=(hint?' ':'')+'Set in the earlier menu and still in use: '+old.join(', ').toLowerCase()+'. The reset clears it.';
  h+=(hint?'<p class="bvhint">'+hint+'</p>':'')+'<button class="btn tinted sm" type="button" id="bvReset"'+(changed?'':' hidden')+'>Reset '+esc(nm)+'</button>'
    +(bvPart==="face"?'':'<div class="btnpair bvmore"><button class="btn plain" type="button" id="bvFaceBtn">Face &amp; hair</button><button class="btn plain" type="button" id="bvTape">Measurements</button></div>');
  box.innerHTML=h; }
// the coloured stretch of a slider: from the middle to the thumb where the standard sits in the middle, else from the left
function bvFill(lo,hi,v){ const p=(v-lo)/(hi-lo)*100,o=lo<0?50:0; return "--a:"+Math.min(o,p).toFixed(1)+"%;--b:"+Math.max(o,p).toFixed(1)+"%"; }
// turns the body and moves the Front / Side / Back switch with it (none marked at an angle between)
const bvMark=y=>$("bvViews").querySelectorAll("button").forEach(x=>x.classList.toggle("on",Math.abs(x.dataset.y-y)<.3));
function bvTurn(y){ AV3.turnTo(y); bvMark(y); }
// lights the part a setting shapes and turns the body to show it
function bvLight(k){ let id=null,yaw=null; const it=k&&/^x_/.test(k)&&bvItem(k); if(it&&it!==BV_ALL){ id=it.subs.map(s=>s.id).join("|"); yaw=it.yaw; }
  else if(k&&/^m_/.test(k)){ const m=BODY_MUS.flatMap(x=>x[1]).find(m=>mKey(m[0])===k); if(m){ id=m[0]; yaw=BV_SEE[m[0]]!=null?BV_SEE[m[0]]:BV_FACE[m[3]]||0; } }
  else if(k&&(k==="shoulders"||/^b_/.test(k))){ id="bone:"+k.replace("b_",""); yaw=0; }
  else if(k&&/^d_/.test(k)){ const f=k.slice(4); id="fat:"+f; yaw=FAT_SEE[f]; }
  if(id===bvLit) return; bvLit=id; AV3.light(id); if(yaw!=null) bvTurn(yaw); }
const BV_SEE={"Upper Traps":Math.PI,Serratus:Math.PI/4,Obliques:Math.PI/4,"Triceps Lateral Head":Math.PI*.7,Brachialis:Math.PI/3,"Vastus Lateralis":Math.PI/4,"Tibialis Anterior":Math.PI/6,"Forearm Extensors":Math.PI*.6};
// a tap on the body while the muscles are being shaped: to that muscle's slider
// the single muscle under a tap, always one of the group that was tapped
function bvHead(g){ const own=BODY_MUS.flatMap(([,ms])=>ms).filter(m=>m[3]===g).map(m=>m[0]); return AV3.headAt(own.length?own:null); }
function bvJump(id){ if(!id) return; bvPart="mus"; bvEach=true; renderBodyAdj(); const g=BV_MUS.find(g=>g.subs.some(s=>s.id===id)), r=$("bva_"+mKey(id))||g&&$("bva_"+g.id); bvAt(r); }
function bvAt(r){ if(!r) return; bvLight(r.dataset.k); const row=r.closest(".arow"); document.querySelectorAll("#bvAdj .arow.at").forEach(x=>x.classList.remove("at")); row.classList.add("at"); row.scrollIntoView({block:"center",behavior:bvReduce()?"auto":"smooth"}); }
(function(){ const sh=$("sheetBody"); if(!sh) return;
  $("bodyClose").onclick=closeBodyView; $("scrimBody").onclick=closeBodyView;
  $("bvViews").addEventListener("click",e=>{ const b=e.target.closest("button[data-y]"); if(!b) return; bvTurn(+b.dataset.y); });
  $("bvTabs").addEventListener("click",e=>{ const t=e.target.closest(".s[data-t]"); if(!t) return; bvGo(t.dataset.t); });
  $("bvTabs").addEventListener("keydown",e=>{ const t=e.target.closest(".s[data-t]"); if(t&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); bvGo(t.dataset.t); } });
  $("bvMus").addEventListener("click",e=>{ const act=e.target.closest("[data-act]"); if(act&&bvSel){ const g=bvSel; closeBodyView(); musMapAct(act.dataset.act,g); return; }
    const r=e.target.closest(".bvrow"); if(!r) return; const g=r.dataset.g; bvSel=bvSel===g?null:g; AV3.select(bvSel); if(bvSel) bvShowOff(g); renderBodyMus(); });
  const adj=$("bvAdj"), redraw=()=>{ if(!bvRaf) bvRaf=requestAnimationFrame(()=>{ bvRaf=0; bvDraw(); }); };
  adj.addEventListener("input",e=>{ const r=e.target.closest("input.rng"); if(!r) return; const k=r.dataset.k,v=+r.value; AV3.focusFace(/^f_/.test(k)); bvLight(k); r.style.cssText=bvFill(+r.min,+r.max,v);
    if(k==="skin"){ settings.avatarSkin=v; $("bvSk").textContent=v+"%"; $("bvReset").hidden=false; AV3.skin(v/100); return; }
    if(/^d_/.test(k)){ bvFat(k,v); redraw(); return; }
    if(k==="height"){ settings.heightCm=v; const l=$("bvHt"); if(l) l.textContent=v+" cm"; }
    else { const a=Object.assign({},settings.bodyAdj||{}),it=bvItem(k); (it?it.subs.map(s=>s.k):[k]).forEach(x=>{ a[x]=v; }); if(k==="fat"){ delete a.build; $("bvFt").textContent=v+"%"; } settings.bodyAdj=a; const sm=r.closest(".arow").querySelector("small"); if(sm) sm.textContent=""; $("bvReset").hidden=false; }
    redraw(); });
  adj.addEventListener("change",async e=>{ if(e.target.closest("input.rng")){ const k=e.target.dataset.k,kb=e.target.matches(":focus-visible"); bvFrom=null; await sset("settings",settings); if(k==="height") renderDash();
    else if(bvPart==="mus"||bvPart==="frame"){ renderBodyAdj(); const r=$("bva_"+k); if(r&&kb) r.focus({preventScroll:true}); } } });   // the ways to split and join follow the new values
  adj.addEventListener("click",async e=>{ const hs=e.target.closest("#bvHair .s,#bvBeard .s,#bvTone .s");
    if(hs){ const g=hs.parentNode.id,hr=Object.assign({},settings.avatarHair||{}); if(g==="bvHair") hr.style=hs.dataset.v; else if(g==="bvBeard") hr.beard=hs.dataset.v==="1"; else hr.tone=hs.dataset.v;
      settings.avatarHair=hr; await sset("settings",settings); hs.parentNode.querySelectorAll(".s").forEach(x=>x.classList.toggle("active",x===hs)); AV3.focusFace(true); redraw(); return; }
    const sx=e.target.closest("#bvSex .s");
    if(sx){ settings.sex=sx.dataset.sex; await sset("settings",settings); renderBodyAdj(); redraw(); return; }
    const pt=e.target.closest("#bvParts .s"); if(pt){ if(pt.dataset.p!==bvPart){ bvPart=pt.dataset.p; bvLight(null); AV3.focusFace(bvPart==="face"); renderBodyAdj(); } return; }
    const sp=e.target.closest(".asplit"); if(sp){ const id=sp.dataset.split; if(id===BV_ALL.id) bvEach=!bvEach; else if(!bvSplit.delete(id)) bvSplit.add(id); bvLight(null); renderBodyAdj(); const b=adj.querySelector('.asplit[data-split="'+id+'"]'); if(b) b.focus({preventScroll:true}); return; }
    if(e.target.closest("#bvFaceBtn")){ bvPart="face"; bvLight(null); AV3.focusFace(true); renderBodyAdj(); document.querySelector("#sheetBody .sheetbody").scrollTop=0; return; }
    if(e.target.closest("#bvReset")){ const a=Object.assign({},settings.bodyAdj||{}); bvKeys(bvPart).forEach(k=>{ delete a[k]; }); settings.bodyAdj=a; if(bvPart==="face") settings.avatarHair={}; if(bvPart==="fat") delete settings.avatarSkin; await sset("settings",settings); bvLight(null); renderBodyAdj(); redraw(); toast("Back to standard"); return; }
    if(e.target.closest("#bvTape")){ closeBodyView(); openMeasure(); } }); })();
// ---- weekly progress bars (Me sheet) ----
const PROG_WEEKS=10;
let progMeta={};
// (re)draw the metric charts and their captions — name kept for existing callers
function animateProgBars(){ drawAllProg(); fillProgSections(); }
function progWeeklyData(metric){
  const wkMs=7*86400000, now=Date.now(), N=PROG_WEEKS, out=new Array(N).fill(0);
  const idx=d=>{ const k=Math.floor((now-d)/wkMs); return (k>=0 && k<N) ? (N-1-k) : -1; }; // N-1 = this week
  if(metric==="weight"){
    const sum=new Array(N).fill(0), cnt=new Array(N).fill(0);
    (bw||[]).forEach(p=>{ const i=idx(p.d); if(i>=0){ sum[i]+=parseFloat(p.kg)||0; cnt[i]++; } });
    for(let i=0;i<N;i++) out[i]=cnt[i]?sum[i]/cnt[i]:0;
    return out;
  }
  if(metric==="sessions"){
    const days=Array.from({length:N},()=>new Set());
    Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ const i=idx(e.d); if(i>=0) days[i].add(new Date(e.d).toDateString()); }));
    for(let i=0;i<N;i++) out[i]=days[i].size;
    return out;
  }
  if(metric==="prs"){
    Object.keys(hist).forEach(n=>{
      const es=(hist[n]||[]).slice().sort((a,b)=>a.d-b.d); let best=0;
      es.forEach(e=>{ const w=parseFloat(e.w)||0, r=parseInt(e.r)||0, score=w>0?e1rm(w,r):r;
        if(score>best){ if(best>0){ const i=idx(e.d); if(i>=0) out[i]++; } best=score; } });
    });
    return out;
  }
  // volume (kg) or sets
  Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ const i=idx(e.d); if(i>=0) out[i]+= metric==="sets" ? ((e.n!=null?e.n:1)*effortOf(e)) : (e.v||0); }));
  return out;
}
const PROG_LABELS={ volume:"Weekly volume", sets:"Weekly hard sets", sessions:"Sessions per week", weight:"Avg body weight", prs:"New PRs per week" };
// "are we on track?" verdict per metric, from the last few weeks vs the weeks before
function progVerdict(metric, data){
  const N=data.length, mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  const recent=mean(data.slice(N-3)), earlier=mean(data.slice(Math.max(0,N-6), N-3));
  if(metric==="weight"){
    const gs=+settings.goalStart, gt=+settings.goalTarget, hasG=gs>0&&gt>0&&Math.abs(gt-gs)>0.5;
    const dir=hasG?(gt>gs?"gain":"lose"):settings.objective?objectiveDir():"maintain";   // a set goal weight wins, so this matches the goal line
    const nz=[]; data.forEach((v,i)=>{ if(v>0) nz.push([i,v]); });
    if(nz.length<2) return {lvl:"more", msg:"Log your weight a few weeks running to track this."};
    const f=nz[0], l=nz[nz.length-1], pctWk=((l[1]-f[1])/f[1])*100/Math.max(1,l[0]-f[0]);
    if(dir==="gain"){
      if(pctWk<0.05) return {lvl:"bad", msg:"Goal is to gain, but weight is flat — likely need to eat a bit more."};
      if(pctWk>1.2)  return {lvl:"watch", msg:"Gaining fast (~"+round1(pctWk)+"%/wk) — ease the surplus to stay lean."};
      return {lvl:"good", msg:"On track — gaining ~"+round1(pctWk)+"%/wk, a solid muscle-building pace."};
    }
    if(dir==="lose"){
      if(pctWk>-0.05) return {lvl:"bad", msg:"Goal is to lose, but weight isn't dropping — tighten intake."};
      if(pctWk<-1.5)  return {lvl:"watch", msg:"Losing fast (~"+round1(pctWk)+"%/wk) — slow down to keep muscle."};
      return {lvl:"good", msg:"On track — losing ~"+round1(Math.abs(pctWk))+"%/wk while training."};
    }
    return Math.abs(pctWk)<0.3 ? {lvl:"good", msg:"Holding steady around your goal."} : {lvl:"watch", msg:"Drifting from maintenance (~"+round1(pctWk)+"%/wk)."};
  }
  if(metric==="prs"){
    const total=data.reduce((a,b)=>a+b,0), last4=data.slice(N-4).reduce((a,b)=>a+b,0);
    if(total===0) return {lvl:"more", msg:"Log weight × reps and your PRs will show up here."};
    if(last4>0) return {lvl:"good", msg:last4+" PR"+(last4>1?"s":"")+" in the last 4 weeks — still progressing."};
    return {lvl:"watch", msg:"No PRs in ~4 weeks — add a rep or a little load, or more volume."};
  }
  if(metric==="sessions"){
    if(recent===0) return {lvl:"bad", msg:"No sessions logged in the last 3 weeks."};
    if(recent<1.5) return {lvl:"watch", msg:"Under ~1.5 sessions/wk lately — consistency is the main driver."};
    if(earlier>0 && recent<earlier*0.7) return {lvl:"watch", msg:"Training less often than before (~"+round1(recent)+"/wk vs "+round1(earlier)+")."};
    return {lvl:"good", msg:"Consistent — ~"+round1(recent)+" sessions/wk."};
  }
  const unit = metric==="volume" ? "volume" : "weekly sets";
  if(recent===0) return {lvl:"bad", msg:"No training logged in the last 3 weeks."};
  if(earlier===0) return {lvl:"good", msg:"Building your "+unit+" — keep it going."};
  const ratio=recent/earlier;
  if(ratio>=1.05) return {lvl:"good", msg:"Trending up — "+unit+" rising vs a month ago."};
  if(ratio>=0.9)  return {lvl:"good", msg:"On track — holding your "+unit+"."};
  if(ratio>=0.7)  return {lvl:"watch", msg:"Your "+unit+" is slipping a little — nudge it back up."};
  return {lvl:"bad", msg:"Your "+unit+" has dropped sharply — easy to lose progress here."};
}
// per-muscle weekly series (sets or volume), attributed like the radar (primary ×1, secondary ×0.5)
function progMuscleWeekly(metric){
  const wkMs=7*86400000, now=Date.now(), N=PROG_WEEKS;
  const idx=d=>{ const k=Math.floor((now-d)/wkMs); return (k>=0 && k<N) ? (N-1-k) : -1; };
  const series={}; MGROUPS.forEach(g=> series[g]=new Array(N).fill(0));
  Object.keys(hist).forEach(name=>{ const groups=muscleFor(name);
    (hist[name]||[]).forEach(e=>{ const i=idx(e.d); if(i<0) return;
      const amt = metric==="vol" ? effVolume(name,e,"total") : ((e.n!=null?e.n:1) * effortOf(e));
      groups.forEach((g,gi)=>{ if(series[g]) series[g][i]+= gi===0?amt:amt*0.5; }); });
  });
  return series;
}
// each lift's weekly best estimated 1RM (Epley φ with the self-calibrated denominator: the same e1rm() the PRs chart,
// effort model and prediction ledger use), listed under its PRIMARY muscle only. Kept apart by lift, because a heavier
// number on another machine is not more strength.
// how many reps a person gets at a given share of their best varies more the lighter the weight (Nuzzo et al. 2024, Sports
// Med 54:303), so an estimated 1RM from a long set says less about strength than one from up to twelve reps
const EST_REPS=12;
function progLifts(){
  const wkMs=7*86400000, now=Date.now(), N=PROG_WEEKS, by={}; MGROUPS.forEach(g=> by[g]=[]);
  Object.keys(hist).forEach(name=>{ const g=muscleFor(name)[0]; if(!g||!by[g]) return; const all=new Array(N).fill(0), low=new Array(N).fill(0);
    (hist[name]||[]).forEach(e=>{ const k=Math.floor((now-e.d)/wkMs); if(k<0||k>=N) return; const x=e1rm(e.w,e.r), i=N-1-k; if(x>all[i]) all[i]=x; if(+e.r<=EST_REPS && x>low[i]) low[i]=x; });
    const y=low.filter(v=>v>0).length>=TREND.MINW ? low : all;   // long sets are left out where shorter ones say enough
    if(y.some(v=>v>0)) by[g].push(y); });   // (nothing for bodyweight and timed moves: no external load)
  return by;
}
// ---- trend model: the same text as in research/growth-core.mjs (the test compares them) ----
// How a weekly series moves, with its uncertainty: the slope of its logarithm over the weeks that were trained (a missed
// week is no information, so it moves nothing), recent weeks counting more, and the variance of that slope.
const TREND={HL:5,S0:.025,NU:3,PRI:.0075,RHO:.5,P:.92,SS0:.2,SPRI:.05,SP:.95,SUP:.02,EASE:.75,MINW:3};
const trendCdf=z=>{ const t=1/(1+.3275911*Math.abs(z)/Math.SQRT2), e=1-t*(.254829592+t*(-.284496736+t*(1.421413741+t*(-1.453152027+t*1.061405429))))*Math.exp(-z*z/2); return z>=0?.5*(1+e):.5*(1-e); };
function trendSlope(y,s0){ const n=y.length, T=[]; for(let i=0;i<n;i++) if(y[i]>0) T.push([i, Math.log(y[i]), Math.pow(.5,(n-1-i)/TREND.HL)]);
  if(T.length<TREND.MINW || T[T.length-1][0]<n-3) return null;      // three trained weeks at least, one of them recent
  let w=0,mt=0,my=0; T.forEach(([t,l,k])=>{ w+=k; mt+=k*t; my+=k*l; }); mt/=w; my/=w;
  let sxx=0,sxy=0; T.forEach(([t,l,k])=>{ sxx+=k*(t-mt)*(t-mt); sxy+=k*(t-mt)*(l-my); }); const b=sxy/sxx;
  let rs=0,v=0; T.forEach(([t,l,k])=>{ const e=l-my-b*(t-mt); rs+=k*e*e; v+=k*k*(t-mt)*(t-mt); });
  const s2=(TREND.NU*s0*s0+rs/w*T.length)/(TREND.NU+T.length-2);    // the scatter, steadied by what is usual (s0)
  return {b, v:s2*v/(sxx*sxx)}; }
// A muscle's lifts together, each compared only with itself (so changing machines is no gain and no loss): their slopes by
// precision, less sure than independent ones (a good or bad week shows in all of them), pulled toward "no change" by how
// much lifters gain in general. pUp: how sure it is that strength is rising.
function loadTrend(lifts){ const L=lifts.map(y=>trendSlope(y,TREND.S0)).filter(Boolean), n=L.length; if(!n) return null;
  let p=0,q=0; L.forEach(s=>{ p+=1/s.v; q+=s.b/s.v; }); const c=1+(n-1)*TREND.RHO; p/=c; q/=c; p+=1/(TREND.PRI*TREND.PRI);
  return {b:q/p, pUp:trendCdf(q/Math.sqrt(p)), n}; }
// Weekly sets, the last three weeks against the three before: a change counts only when the trained weeks show it too, so
// a missed week is neither a rise nor a fall. Null while the earlier weeks hold fewer than two trained ones.
function setTrend(S){ const N=S.length, mean=a=>a.reduce((x,y)=>x+y,0)/a.length, R=S.slice(N-3), E=S.slice(N-6,N-3), r0=R.filter(x=>x>0), e0=E.filter(x=>x>0);
  if(e0.length<2 || !r0.length) return null;
  const a=mean(R)/mean(E), b=mean(r0)/mean(e0), r=a>1&&b>1?Math.min(a,b):a<1&&b<1?Math.max(a,b):1, g=trendSlope(S,TREND.SS0); let up=false;
  if(g){ const p=1/g.v+1/(TREND.SPRI*TREND.SPRI), q=g.b/g.v; up=r>1 && q/p>=TREND.SUP && trendCdf(q/Math.sqrt(p))>=TREND.SP; }
  return {r, up}; }
// The state of one muscle from its weekly effective sets S and its lifts' weekly best estimated 1RMs
function muscleState(S,lifts,o){ const mv=o.mv, mev=o.mev, P=o.p||TREND.P, ez=o.ease||TREND.EASE, N=S.length, sets=(S[N-1]+S[N-2]+S[N-3])/3;
  const load=loadTrend(lifts), vol=setTrend(S), rise=!!(load&&load.pUp>=P)||!!(vol&&vol.up), fall=!!(load&&load.pUp<=1-P), ease=!!(vol&&vol.r<ez), first=!load&&!vol;
  const state = sets<mv || (ease&&fall) ? "shrink" : sets>=mev ? (first||rise?"grow":"hold") : (rise&&sets>=mev-1?"grow":"hold");
  const near=(x,y)=>Math.abs(x-y)<1, unsure=!!load && !(vol&&vol.up) && load.pUp>=P-.12 && load.pUp<P+.04;
  return {state, sets, load, vol, rise, fall, ease, first, borderline: near(sets,mv)||near(sets,mev)||(sets>=mev-1&&unsure)}; }
// ---- end of the trend model ----
// ===== Growth signal: is each muscle (and the body overall) being trained enough to grow, hold, or lose size? =====
// Two evidence-based axes, combined per muscle:
//   DOSE  — recent weekly *effort-weighted* sets vs landmarks. Growth needs ~6–10+ fractional sets/muscle/wk
//           (sch17, drr, rpvol), and only sets taken near failure count fully — easy sets are halved
//           (robinson/refalo). Size is *maintained* on very little (bickel); under that, it slowly declines (mujika).
//   TREND — progressive overload, from heavier load or more reps (each lift's estimated 1RM against itself, week by
//           week) or from more effective sets (plotkin, sch10). "Growing" needs a rise that is 92% sure given how much the
//           numbers scatter. Checked on simulated lifters (research/trend-sim.mjs).
// Output is an estimate of the TRAINING STIMULUS, not measured muscle size — the app can't see your body.
function growthStatus(){
  const setsS=progMuscleWeekly("sets"), lifts=progLifts(), N=PROG_WEEKS;
  let activeWeeks=0; for(let i=0;i<N;i++){ if(MGROUPS.some(g=>setsS[g][i]>0)) activeWeeks++; }
  const per=[], total=new Array(N).fill(0);
  MGROUPS.forEach(g=>{ setsS[g].forEach((v,i)=>{ total[i]+=v; });
    if(NO_TARGET.has(g) || !setsS[g].some(v=>v>0)) return;   // exempt (Neck) or never trained → not shown
    const m=muscleState(setsS[g], lifts[g], {mv:WEEKLY_SET_MAINT, mev:WEEKLY_SET_MIN}), {state,sets,load,vol}=m;
    const pct=load?Math.round(load.b*400*10)/10:null;         // strength change over four weeks, in percent
    let why;
    if(sets<WEEKLY_SET_MAINT) why = sets<0.5 ? "barely trained lately — below what's needed to keep it" : "under-stimulated — below the volume needed to hold size";
    else if(state==="shrink") why="far fewer sets than before and the lifts are getting lighter — bring the sets back";
    else if(state==="grow") why = m.first ? "a growth dose — a few more weeks will show whether you are getting stronger" : sets<WEEKLY_SET_MIN ? "climbing toward a growth dose" : "enough hard sets and still building — a growth stimulus";
    else if(sets>=WEEKLY_SET_MIN) why = m.fall ? "plenty of hard sets but your lifts are going down — an easier week, sleep and food come first" : "plenty of hard sets but no clear rise yet — add a rep or a little load to push growth";
    else why = m.ease ? "above maintenance so size holds, but training has eased off sharply — add sets to keep progressing" : "around maintenance volume — enough to hold size, under the ~"+WEEKLY_SET_MIN+"–"+WEEKLY_SET_TARGET+" sets that drive growth";
    per.push({g, state, sets, trend:load?Math.exp(3*load.b):null, pct, load, vol, fall:m.fall, why, stim:doseStimulus(sets), borderline:m.borderline});
  });
  const rank={shrink:0, hold:1, grow:2};               // surface what needs attention first
  per.sort((a,b)=> rank[a.state]-rank[b.state] || b.sets-a.sets);
  const cnt=s=>per.filter(p=>p.state===s).length;
  const nGrow=cnt("grow"), nHold=cnt("hold"), nShrink=cnt("shrink"), active=per.length;
  const all=setTrend(total), trendAll = all ? all.r : null;   // the whole body's effective sets: a missed week alone does not count
  let cstate, cmsg;
  if(activeWeeks<3 || active===0){
    cstate="more"; cmsg="Log a few weeks of training and this will estimate, per muscle, whether your current training is enough to grow, hold, or slowly lose size.";
  } else if(nShrink>nGrow && nShrink>=Math.ceil(active/3)){
    cstate="shrink"; cmsg=nShrink+" of "+active+" trained muscles are under-stimulated — too little to hold size. Bump their weekly hard sets back up before you lose ground.";
  } else if(nGrow>=Math.max(1,Math.round(active*0.4)) && (trendAll===null || trendAll>=TREND.EASE)){
    cstate="grow"; cmsg=nGrow+" of "+active+" trained muscles are getting a growth stimulus"+(nHold?", "+nHold+" holding":"")+(nShrink?", "+nShrink+" slipping":"")+". Keep the progressive overload going.";
  } else {
    cstate="hold"; cmsg="You're mostly maintaining — "+nHold+" of "+active+" holding"+(nGrow?", "+nGrow+" growing":"")+(nShrink?", "+nShrink+" slipping":"")+". To grow, nudge load, reps or sets up on the flat groups.";
  }
  return { per, combined:{state:cstate, msg:cmsg, nGrow, nHold, nShrink, active} };
}
const GST_ARROW={grow:"↑", hold:"→", shrink:"↓"};
const GST_HEAD={grow:"Overall: growing", hold:"Overall: holding", shrink:"Overall: at risk", more:"Growth signal"};
// One actionable line under the per-muscle bars — what to fix first — instead of a second per-muscle view.
function renderGrowth(){
  const box=$("fcLagCap"); if(!box) return;
  const r=growthStatus();
  if(r.combined.state==="more" || !r.per.length || hsHold()){ box.style.display="none"; box.textContent=""; return; }
  box.style.display="";
  const name=p=>MSHORT[p.g]||p.g;
  const shrink=r.per.filter(p=>p.state==="shrink").map(name);
  const hold=r.per.filter(p=>p.state==="hold").map(name);
  if(shrink.length) box.textContent="Below maintenance — losing ground: "+shrink.join(", ")+". Add hard sets there first.";
  else if(hold.length) box.textContent="Holding but not building: "+hold.join(", ")+". Add a rep or a little load to push these.";
  else box.textContent="Every trained muscle is getting a growth stimulus — keep the overload going.";
}
// Draw ONE progress metric into a given canvas, optionally with a second metric laid faintly over it.
// Each series is scaled to its own range, so an overlay compares SHAPE rather than units — the point is
// to see when two measures of "how much did I train" stop agreeing. Returns the caption HTML + the data
// the verdict needs.
function drawProgChart(metric, canvasId, prog, overlay){
  prog = prog==null ? 1 : prog;
  const c=$(canvasId); if(!c) return {capHTML:"", vData:null}; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  _figFns[canvasId]=(p)=>drawProgChart(metric, canvasId, p, overlay);
  const ac=accentHex();
  const l3=(getComputedStyle(document.documentElement).getPropertyValue('--l3')||'#888').trim();
  const ink=(getComputedStyle(document.documentElement).getPropertyValue('--ink')||'#000').trim();
  const N=PROG_WEEKS, pad=12, base=H-26, top=12;
  const cx=i=> pad + i*((W-pad*2)/(N-1));
  const emptyMsg=()=>{ ctx.fillStyle=l3; ctx.font=cfont(W,"label"); ctx.textAlign="center"; ctx.fillText("Log a few workouts to see this build up.", W/2, H/2); };
  const xLabels=()=>{ ctx.fillStyle=l3; ctx.font=cfont(W,"label"); ctx.textAlign="left"; ctx.fillText(PROG_WEEKS+"w ago", pad, H-6); ctx.textAlign="right"; ctx.fillText("now", W-pad, H-6); };
  const baseline=()=>{ ctx.strokeStyle=hexAlpha(ac,.18); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(pad,base+0.5); ctx.lineTo(W-pad,base+0.5); ctx.stroke(); };

  // every metric draws the same way — one trend line — so the figures tell one consistent story
  // (per-muscle detail lives on the Muscle-balance sheet, not here)
  // ---- single trend line ----
  const data=progWeeklyData(metric);
  if(!data.some(v=>v>0)){ emptyMsg(); return {capHTML:"", vData:null}; }
  // y-mapper for a series. A lone line is zero-based, so its height still reads as magnitude. Weight never
  // is — and neither is either line on an overlaid chart, where the units differ and only the shapes are
  // comparable; zero-basing both there just presses them into a flat pair at the top of the plot.
  const scaleOf=(series, m)=>{
    let lo=0, hi=Math.max(...series);
    if(m==="weight" || overlay){
      const nz=series.filter(v=>v>0);
      if(nz.length){ lo=Math.min(...nz); hi=Math.max(...nz); const span=Math.max(1,hi-lo); lo=Math.max(0,lo-span*0.3); hi=hi+span*0.18; }
    }
    return v=> base-(hi>lo?(v-lo)/(hi-lo):0)*(base-top);
  };
  const mapY=scaleOf(data, metric);
  const oData = overlay ? progWeeklyData(overlay) : null;
  const hasOverlay = !!(oData && oData.some(v=>v>0));
  baseline();
  ctx.save(); ctx.beginPath(); ctx.rect(0,0, pad+prog*(W-pad*2)+8, H); ctx.clip();   // reveal the plotted line left→right; axes stay (+8 keeps the end dot whole)
  // companion line first, so the primary metric always reads on top of it
  if(hasOverlay){
    const oY=scaleOf(oData, overlay);
    ctx.strokeStyle=hexAlpha(ink,.30); ctx.lineWidth=2; ctx.lineJoin="round"; ctx.lineCap="round";
    ctx.beginPath(); oData.forEach((v,i)=>{ const x=cx(i), y=oY(v); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.stroke();
  }
  // line + dots over the weeks that have data (weight skips gaps; sessions/PRs plot every week incl. zeros)
  const valid=[]; data.forEach((v,i)=>{ if(metric!=="weight" || v>0) valid.push([i,v]); });
  ctx.strokeStyle=ac; ctx.lineWidth=3; ctx.lineJoin="round"; ctx.lineCap="round";
  ctx.beginPath(); valid.forEach(([i,v],k)=>{ const x=cx(i), y=mapY(v); k?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.stroke();
  valid.forEach(([i,v])=>{ ctx.beginPath(); ctx.arc(cx(i), mapY(v), i===N-1?5:3.5, 0, Math.PI*2); ctx.fillStyle = i===N-1?ac:hexAlpha(ac,.55); ctx.fill(); });
  // trend line — skipped when a companion line is present; three lines over ten weeks is noise, not detail
  const tp=[]; if(!hasOverlay) data.forEach((v,i)=>{ if(v>0) tp.push([i,v]); });
  if(tp.length>=2){
    const k=tp.length, sx=tp.reduce((a,p)=>a+p[0],0), sy=tp.reduce((a,p)=>a+p[1],0),
          sxy=tp.reduce((a,p)=>a+p[0]*p[1],0), sxx=tp.reduce((a,p)=>a+p[0]*p[0],0), den=k*sxx-sx*sx;
    const m=den?(k*sxy-sx*sy)/den:0, b0=(sy-m*sx)/k, i0=tp[0][0], i1=tp[tp.length-1][0];
    ctx.strokeStyle=hexAlpha(ink,.45); ctx.lineWidth=2.5; ctx.setLineDash([5,5]);
    ctx.beginPath(); ctx.moveTo(cx(i0), mapY(m*i0+b0)); ctx.lineTo(cx(i1), mapY(m*i1+b0)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
  xLabels();
  const fmtOf=(m,v)=> v>0 ? (m==="weight" ? round1(v)+" kg" : m==="volume" ? Math.round(v).toLocaleString()+" kg" : String(Math.round(v))) : "—";
  // with two unlabelled lines on the plot, the caption has to say which is which — a dot per series;
  // each dot stays on the line with its value
  const dot=k=>'<span class="progdot '+k+'"></span>', nw=s=>'<span style="white-space:nowrap">'+s+'</span>';
  let capHTML=PROG_LABELS[metric]+' · last '+PROG_WEEKS+' weeks · '+nw((hasOverlay?dot("a"):"")+'<b>this week: '+fmtOf(metric,data[N-1])+'</b>');
  if(hasOverlay) capHTML+=' · '+nw(dot("b")+'<b>'+fmtOf(overlay,oData[N-1])+'</b> '+(PROG_OVERLAY_NOUN[overlay]||overlay));
  return {capHTML, vData:data};
}
const PROG_OVERLAY_NOUN={ sets:"hard sets", sessions:"sessions", volume:"volume", prs:"PRs", weight:"kg" };
// One chart per question, each in the sheet that owns that question. Training load answers "am I training
// enough" — volume with hard sets over it, since the two only tell you something when they disagree.
// PRs answer "am I getting stronger", so they render in the Strength sheet; body weight sits under Body.
const PROG_CHARTS=[
  {metric:"volume", overlay:"sets", canvas:"progLoad", cap:"progCapLoad", verd:"progVerdLoad"},
  {metric:"prs",                    canvas:"progPR",   cap:"progCapPR",   verd:"progVerdPR"}
];
function drawAllProg(){ PROG_CHARTS.forEach(c=> progMeta[c.metric]=drawProgChart(c.metric, c.canvas, 1, c.overlay)); }
function setProgVerdict(id, metric, data){
  const ve=$(id); if(!ve) return;
  if(!data || !data.some(v=>v>0) || (metric==="weight"&&hsHide()) || hsHold()){ ve.style.display="none"; return; }
  const v=progVerdict(metric, data);
  ve.style.display="flex"; ve.className="progverd v-"+v.lvl; ve.querySelector(".pvtxt").textContent=v.msg;
}
function fillProgSections(){
  PROG_CHARTS.forEach(c=>{
    const meta=progMeta[c.metric]||{capHTML:"",vData:null};
    const cap=$(c.cap); if(cap) cap.innerHTML=meta.capHTML;
    setProgVerdict(c.verd, c.metric, meta.vData);
  });
  // the bodyweight chart is gone from the volume sheet, but its pacing verdict still earns its place —
  // it now sits under the Body sparkline, which is the weight trend it was judging all along
  setProgVerdict("bwVerd", "weight", progWeeklyData("weight"));
}
$("bwBtn").onclick=async()=>{ const v=parseFloat($("bwInput").value);
  if(isNaN(v)||v<30||v>250){ toast("Enter a valid weight"); return; }
  bw.push({d:Date.now(),kg:v}); await sset("bodyweight",bw); $("bwInput").value=""; renderDash(); toast("Bodyweight logged — staying consistent."); };
// deloadAt makes this week a light one for stars; deloadsTaken unlocks "Recovered"
$("deloadBtn").onclick=async()=>{ settings.sinceDeload=0; settings.deloadAt=Date.now(); settings.deloadsTaken=(settings.deloadsTaken||0)+1; if(settings.stars) delete settings.stars.deloadDueWk;
  const sr=checkStars({silent:false}), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr, {rings:false}); await sset("settings",settings); renderDash();
  celebrateMoment(Object.assign({ achIds:fresh, shared:cp.star, logged:"Deload done — fresh and ready. Go again!" }, sm)); };

// ================= workout =================
function renderSeg(){
  const p=activePlan(), seg=$("seg"); seg.innerHTML="";
  const ni=nextRotateIndex(p);
  p.workouts.forEach((w,i)=>{
    const s=document.createElement("button"); s.type="button"; s.className="utab"+(!freeMode && i===curWk?" active":""); s.setAttribute("aria-pressed", !freeMode && i===curWk);
    s.innerHTML=(i===ni?'<span class="ndot"></span>':'')+esc(w.name);
    s.onclick=()=>{ freeMode=false; curWk=i; swaps={}; renderSeg(); renderWorkout(); };
    seg.appendChild(s);
  });
  const ab=document.createElement("button"); ab.type="button"; ab.className="utab segabout";   // coach notes for the active plan, far right
  ab.setAttribute("aria-label","About this plan"); ab.title="About this plan";
  ab.innerHTML=ICON.info+"About";
  ab.onclick=()=> openAbout(activePlan());
  seg.appendChild(ab);
}
function topSet(a){ if(!a||!a.length) return null; let b=a[0]; a.forEach(s=>{ if((parseFloat(s.w)||0)>(parseFloat(b.w)||0)) b=s; }); return b; }
function daysSince(ts){ return Math.floor((Date.now()-ts)/86400000); }
function parseReps(t){
  if(!t) return null;
  if(/sec|max/i.test(t) || /\ds\b/i.test(t)) return null;
  const m=String(t).match(/[×x]\s*(\d+)\s*(?:[–\-]\s*(\d+))?/);
  if(!m) return null;
  const low=+m[1], high=m[2]?+m[2]:low; return {low,high};
}
// smallest realistic load jump for the next step. Dumbbells come in 1kg jumps up to 10kg, then 2kg
// (…8, 9, 10, 12, 14…), so the step depends on where the current load sits; big barbell lifts go up 5kg.
function incFor(name, w){
  if(exArea(name)==="dumbbell") return (w||0) < 10 ? 1 : 2;
  return /squat|deadlift|leg press|hip thrust|lunge|hack/i.test(name)?5:2.5;
}
// standard empty-bar weight, so barbell suggestions land on real totals: a 20kg Olympic bar, or ~8kg for a
// lighter curved/EZ bar (curls, skull crushers, preacher work). 0 = not loaded on a straight bar.
function barWeight(name){
  if(exArea(name)!=="barbell") return 0;
  return /ez-?bar|curl bar|preacher|skull|\bez\b/i.test(name) ? 8 : 20;
}
// next loadable weight at/above a target. On a barbell, plates go on in pairs (1.25kg pairs → 2.5kg jumps;
// big lifts step 5kg), so snap to empty bar + N pairs — an 8kg EZ-bar climbs 8 → 10.5 → 13, a 20kg bar
// 20 → 22.5 → 25. Dumbbells/machines pass through (incFor already lands them on the rack).
function snapLoad(name, target){
  const bar=barWeight(name); if(!bar) return target;
  if(target<=bar) return bar;
  const step=incFor(name);
  return Math.round((bar + Math.round((target-bar)/step)*step)*10)/10;
}
function nextLoad(name, w){ return snapLoad(name, (w||0) + incFor(name, w)); }
const FREQ_RECENT=21, FREQ_PAST=56;
function trainingDays(nDays){
  const cutoff=Date.now()-nDays*86400000, days=new Set();
  Object.keys(hist).forEach(n=> (hist[n]||[]).forEach(e=>{ if(e.d>=cutoff) days.add(new Date(e.d).toDateString()); }));
  return days.size;
}
// A day only counts as a real session once it clears this many hard sets — a couple of push-ups
// or chin tugs (1-3 sets) shouldn't fill the Sessions ring; a short focused session (5+) should.
const QUALIFY_SETS=5;
// sets logged per calendar day in the last nDays → { dateString: totalSets }
function daySetMap(nDays){
  const cutoff=Date.now()-nDays*86400000, m={};
  Object.keys(hist).forEach(n=> (hist[n]||[]).forEach(e=>{ if(e.d>=cutoff){ const k=new Date(e.d).toDateString(); m[k]=(m[k]||0)+(e.n||0); } }));
  return m;
}
function setsToday(){ const t=new Date().toDateString(); return daySetMap(1)[t]||0; }
function sessionToday(){ return setsToday()>=QUALIFY_SETS; }
// ===== session credit: a workout counts toward your weekly Sessions ring and lifetime tally in
// proportion to the work done, so short "micro sessions" aren't wasted. A full session (1.0) is your
// own typical session volume (the median of recent real sessions); a half-volume day ≈ 0.5, capped at
// 1.0/day. Until there's enough history to know your typical session, it falls back to a sets÷5 ramp. =====
const SESSION_REF_DAYS=90, SESSION_MIN_SAMPLES=3;
// effective volume per calendar day in the last nDays → { dateString: totalVol } (matches session.totalVol)
function dayVolMap(nDays){ const cutoff=Date.now()-nDays*86400000, m={};
  Object.keys(hist).forEach(n=> (hist[n]||[]).forEach(e=>{ if(e.d>=cutoff){ const k=new Date(e.d).toDateString(); m[k]=(m[k]||0)+(e.v||0); } }));
  return m; }
// your typical full-session volume = median volume of recent days that cleared the set gate (0 if too few)
function refSessionVol(){
  const setM=daySetMap(SESSION_REF_DAYS), volM=dayVolMap(SESSION_REF_DAYS);
  const vols=Object.keys(setM).filter(k=>setM[k]>=QUALIFY_SETS).map(k=>volM[k]||0).filter(v=>v>0).sort((a,b)=>a-b);
  return vols.length>=SESSION_MIN_SAMPLES ? (vols[Math.floor(vols.length/2)]||0) : 0;   // 0 → caller uses the sets ramp
}
function dayCredit(daySets, dayVol, ref){ ref=(ref!=null)?ref:refSessionVol();
  return ref>0 ? Math.max(0,Math.min(1, dayVol/ref)) : Math.max(0,Math.min(1, (daySets||0)/QUALIFY_SETS)); }
// session-equivalents over the last nDays — fractional, summing each day's credit
function sessionCredit(nDays){ const setM=daySetMap(nDays), volM=dayVolMap(nDays), ref=refSessionVol(); let c=0;
  Object.keys(setM).forEach(k=> c+= dayCredit(setM[k], volM[k]||0, ref)); return c; }
// credit for one finished workout (its volume vs your typical session), for the lifetime tally
function finishCredit(session){ const ref=refSessionVol();
  return ref>0 ? Math.max(0,Math.min(1, (session.totalVol||0)/ref)) : Math.max(0,Math.min(1, (session.sets||0)/QUALIFY_SETS)); }
// ===== week stars: one star per Monday–Sunday week in which you reach your target (default 2 sessions).
// Stars measure rhythm, not dose, so day credit is sets/5 (no volume, effort or median ref: deload, easy,
// injury and bodyweight days count in full, entries without v score, old weeks aren't judged against today)
// plus cardio at 30 zone-weighted min and other training by intensity, capped at 1.0 a day so a target
// always needs separate days. Stars are only ever added: settings.stars.earned never loses a key. =====
const STAR_OTHER={ low:0.34, med:0.67, high:1 }, STAR_MILESTONES=[12,26,52,104], STAR_WK=7*86400000;
const STAR_LIGHT={ deload:"Deload", injury:"Injury", travel:"Travel", ill:"Ill", busy:"Busy" };
// fill order by lifetime count: normalised 0–1 star positions (north up, east left) + edges between them
const SKY=[
  {id:"cas", name:"Cassiopeia", sky:1, pts:[[0.92,0.56],[0.67,0.73],[0.54,0.46],[0.31,0.49],[0.08,0.27]], edges:[[0,1],[1,2],[2,3],[3,4]]},
  {id:"uma", name:"The Plough", sky:1, pts:[[0.08,0.72],[0.2,0.52],[0.35,0.48],[0.55,0.45],[0.66,0.57],[0.92,0.47],[0.91,0.28]], edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]},
  {id:"cyg", name:"Cygnus", sky:1, pts:[[0.33,0.35],[0.45,0.51],[0.62,0.68],[0.78,0.92],[0.69,0.35],[0.79,0.13],[0.87,0.08],[0.3,0.72],[0.13,0.84]], edges:[[0,1],[1,2],[2,3],[1,4],[4,5],[5,6],[1,7],[7,8]]},
  {id:"leo", name:"Leo", sky:1, pts:[[0.77,0.7],[0.77,0.56],[0.69,0.48],[0.71,0.37],[0.87,0.3],[0.92,0.36],[0.32,0.46],[0.08,0.63],[0.32,0.6]], edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[2,6],[6,7],[7,8],[8,0]]},
  {id:"ori", name:"Orion", sky:1, pts:[[0.15,0.19],[0.36,0.08],[0.47,0.23],[0.4,0.52],[0.36,0.56],[0.3,0.59],[0.23,0.92],[0.59,0.86],[0.36,0.76],[0.85,0.21]], edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[0,5],[5,6],[3,7],[4,8],[2,9]]},
  {id:"sco", name:"Scorpius", sky:1, pts:[[0.82,0.08],[0.86,0.18],[0.87,0.31],[0.7,0.29],[0.64,0.32],[0.59,0.38],[0.48,0.6],[0.47,0.73],[0.45,0.89],[0.32,0.92],[0.13,0.91],[0.15,0.7]], edges:[[0,1],[1,2],[1,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,11]]},
  // second sky (stars 53–104), drawn with a cooler tint
  {id:"and", name:"Andromeda", sky:2, pts:[[0.92,0.74],[0.69,0.67],[0.48,0.5],[0.08,0.26],[0.57,0.4],[0.62,0.31],[0.72,0.57]], edges:[[0,1],[1,2],[2,3],[2,4],[4,5],[1,6]]},
  {id:"per", name:"Perseus", sky:2, pts:[[0.5,0.29],[0.62,0.16],[0.71,0.08],[0.38,0.36],[0.29,0.64],[0.32,0.92],[0.59,0.47],[0.6,0.6],[0.62,0.68]], edges:[[0,1],[1,2],[0,3],[3,4],[4,5],[0,6],[6,7],[7,8]]},
  {id:"gem", name:"Gemini", sky:2, pts:[[0.19,0.15],[0.08,0.33],[0.43,0.23],[0.71,0.46],[0.92,0.57],[0.34,0.6],[0.5,0.66],[0.77,0.85]], edges:[[0,1],[0,2],[2,3],[3,4],[1,5],[5,6],[6,7]]},
  {id:"peg", name:"Pegasus", sky:2, pts:[[0.47,0.57],[0.47,0.27],[0.08,0.57],[0.6,0.68],[0.77,0.79],[0.92,0.7],[0.59,0.21],[0.55,0.35],[0.79,0.33]], edges:[[0,1],[0,2],[0,3],[3,4],[4,5],[1,6],[1,7],[7,8]]},
  {id:"her", name:"Hercules", sky:2, pts:[[0.58,0.33],[0.44,0.35],[0.33,0.15],[0.57,0.08],[0.67,0.68],[0.33,0.56],[0.34,0.92]], edges:[[0,1],[1,2],[2,3],[3,0],[0,4],[1,5],[5,6]]},
  {id:"dra", name:"Draco", sky:2, pts:[[0.22,0.64],[0.27,0.63],[0.26,0.58],[0.22,0.56],[0.08,0.39],[0.31,0.42],[0.39,0.49],[0.43,0.53],[0.49,0.53],[0.64,0.44],[0.81,0.36],[0.92,0.37]], edges:[[0,1],[1,2],[2,3],[3,0],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,11]]}
];
// Every user-facing star string. Gain-framed; the copy test greps these for the banned words (spec §3).
const STAR_COPY={
  weekZero:"Any {T} sessions this week earn a star.",
  weekZeroOne:"One session this week earns a star.",
  weekZeroLight:"Light week · one session earns this week's star.",
  weekPart:"{W} of {T} this week",
  weekIn:"This week's star is in. Anything more is up to you.",
  weekInRest:"This week's star is in. Rest is part of the plan.",
  emptyNew:"Your first star comes with your first week of {s}. Short ones count.",
  emptyHist:"Any week with {s} earns a star.",
  skyCap:"{name} · {lit} of {total}",
  skyField:"All-time sky · {n} stars",
  since:"since {month}",
  year:"{year} · {stars}",
  intro:"Your sky so far: {stars} from your history. Each week you reach your target earns one; short sessions count. Stars stay yours.",
  introAll:"Your sky so far: {stars}. Each week you reach your target earns one; short sessions count. Stars stay yours.",
  picker:"Pick what fits your life. Two a week keeps most of what you've built.",
  planCtx:"Your plan has {d} days. Any {T} earn the star; the rings track the full plan.",
  lightHelp:"Busy, ill or just tired? One session earns this week's star.",
  how:"One star for each week you reach your target, Monday to Sunday. Short sessions and cardio count in part. Light weeks (deload, injury, travel, illness) need one session. Stars stay yours.",
  lightWeek:"light week",
  weekDetail:"Week of {date} · {s}",
  completedOn:"{name} · {month}",
  toastStar:"★ Week star · {n} in your sky",
  toastStarSuffix:"★ Week star",
  toastConst:"{name} complete ✦ · {n} stars",
  toastWelcome:"Welcome back · {n} in your sky",
  toastShared:" · shared with your friends",
  microWeek:"{W} of {T} this week",
  spotlight:"This week's star is in",
  feedConst:"Completed {name} ✦ · {n} weekly stars",
  feedMilestone:"{n} weekly stars ✦",
  ach52:"Fifty-two weeks with a star, each one at your own pace.",
  // Stars & achievements fold, Stars sheet, intro (UI pass)
  fold:"Stars & achievements", foldOff:"Achievements", off:"Week stars are off · Show them",
  skyOpen:"Open your stars", ok:"OK", ovLabel:"Stars", ovEmpty:"Week stars",
  done:"Completed", yourWeek:"Your week", matchPlan:"Match plan", light:"Light week", lightSw:"This week is light",
  lightAuto:"This week is already light ({why}).", howTitle:"How stars work",
  showStars:"Show stars", post:"Post completed constellations to friends",
  postHelp:"Only completed figures and milestones are posted, never a single week.",
  share:"Share your sky", skyNext:"{name} next",
  achEarned:"Earned {date}", achHist:"Earned from your history", achLocked:"Not unlocked yet",
  grpC:"Consistency", grpT:"Training", grpR:"Range", calWeek:"Week star",
  evWeekend:"Weekly totals count", evMaintain:"Less volume holds muscle", evComeback:"Time away barely dents strength", evDeload:"Easy weeks clear fatigue", evLinked:"linked",
  // share cards (counts, names and dates only) and the feed row
  tileWeekT:"Week star", tileConstT:"{name} complete", tileSkyT:"My sky",
  tileWeek:"Star {n} · since {month}", tileConst:"{n} weekly stars since {date}", tileSky:"{stars} · {c}", tileSess:"{s} this week", tileSessPast:"{s} · week of {date}",
  shareFig:"Share"
};
function starCopy(k, v){ return String(STAR_COPY[k]||"").replace(/\{(\w+)\}/g, (m,x)=> v && v[x]!=null ? v[x] : m); }
function starDayKey(t){ const d=new Date(t), m=d.getMonth()+1, x=d.getDate(); return d.getFullYear()+"-"+(m<10?"0":"")+m+"-"+(x<10?"0":"")+x; }
// a week's id is its Monday's LOCAL date "YYYY-MM-DD" (sorts as text, unlike weekKey()'s toDateString)
function starWeekId(d){ d=d!=null?new Date(d):new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return starDayKey(d); }
// [Monday 00:00, next Monday 00:00) in local time — Date(y,m,d+7) keeps DST weeks at their real 167/169 h
function starWeekRange(id){ const p=String(id).split("-").map(Number); return [new Date(p[0],p[1]-1,p[2]).getTime(), new Date(p[0],p[1]-1,p[2]+7).getTime()]; }
function starWeeksBetween(a,b){ return Math.round((starWeekRange(b)[0]-starWeekRange(a)[0])/STAR_WK); }
// one pass over hist + extlog → { "YYYY-MM-DD": {s:sets, c:cardio credit, o:other credit, tv:1 if a no/partial-gym travel set} }
function starDayMap(fromMs, toMs){
  const m={}; let lo=1/0, hi=-1/0, key="";
  const day=t=>{ if(t<lo || t>=hi){ const d=new Date(t); d.setHours(0,0,0,0); lo=d.getTime(); hi=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime(); key=starDayKey(lo); }   // entries arrive date-sorted: reuse the day's bounds
    return m[key]||(m[key]={s:0,c:0,o:0,tv:0}); };
  for(const n in hist){ const a=hist[n]; if(!Array.isArray(a)) continue;
    for(const e of a){ if(!e || !(e.d>=fromMs && e.d<toMs)) continue; const x=day(e.d);
      x.s += e.n!=null ? (+e.n||0) : 1; if(e.tv===2 || e.tv===3) x.tv=1; } }
  for(const e of (extlog||[])){ if(!e || !(e.d>=fromMs && e.d<toMs)) continue;
    if(e.kind==="cardio" || e.kind==="activity") day(e.d).c += (cardioMinsOf(e) || (+e.dist||0)*7)*cardioZoneW(e.zone)*cardioFracOf(e)/30;   // a run logged by distance only: a conservative 7 min/km
    else if(e.kind==="muscle") day(e.d).o += STAR_OTHER[e.intensity]!=null ? STAR_OTHER[e.intensity] : STAR_OTHER.med; }
  return m;
}
// W = sum of the week's day credits. floor: an injury-light week counts any logged day as at least 0.5
function weekStarCredit(id, map, floor){
  const d0=new Date(starWeekRange(id)[0]); let W=0, tv=0, days=0;
  for(let i=0;i<7;i++){ const x=map[starDayKey(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()+i))]; if(!x) continue;
    let c=Math.min(1, x.s/QUALIFY_SETS + x.c + x.o); if(floor) c=Math.max(0.5, c); W+=c; tv|=x.tv; days++; }
  return { W:Math.round(W*1e6)/1e6, tv, days };
}
function starBaseTarget(){ const t=(settings.stars||{}).target;
  if(t==="plan") return Math.max(2, Math.min(3, Math.round(planSessionsPerWeek(activePlan())*0.66)));
  const n=Math.round(+t); return n>=1 && n<=4 ? n : 2; }
// {T, mode:"n"|"l", why}. A light reason seen at ANY check is written to stars.light, so the week stays
// light after injury/travel mode is switched off. Live modes only speak for the week that is running now.
function starTargetFor(id, map){
  const st=settings.stars, L=(st && st.light) || {}, r=starWeekRange(id), cur=id===starWeekId();
  // injury is the one reason with its own credit rule (the 0.5 floor), so it replaces a weaker one recorded earlier
  if(cur && st && L[id] && L[id]!=="injury" && activeInjuries().length) (st.light=L)[id]="injury";
  let why=L[id]||null;
  if(!why && cur){
    if(activeInjuries().length) why="injury";
    else if(settings.travelMode && settings.travelMode!=="off") why="travel";
    else if(starDeloadWk()===id) why="deload";
  }
  if(!why && settings.deloadAt>=r[0] && settings.deloadAt<r[1]) why="deload";
  if(!why && weekStarCredit(id, map||starDayMap(r[0],r[1])).tv) why="travel";
  if(why && st && !L[id]) (st.light=L)[id]=why;
  // a target change applies from the week it was made: a past week keeps the target it was last judged at (stars.tAt),
  // else the one before the picker changed (stars.tPrev)
  const T = !cur && st && st.tAt && st.tAt[id]!=null ? st.tAt[id] : st && st.tWk && id<st.tWk ? (st.tPrev||2) : starBaseTarget();
  return why ? { T:1, mode:"l", why } : { T, mode:"n", why:null };
}
// the week a due deload first showed up: that one week is light, not every week until the button is pressed
function starDeloadWk(){ const st=settings.stars;
  if((settings.sinceDeload||0)<DELOAD_AT){ if(st && st.deloadDueWk) delete st.deloadDueWk; return null; }
  return st ? (st.deloadDueWk||(st.deloadDueWk=starWeekId())) : starWeekId(); }
function starCount(){ const st=settings.stars; return st && st.earned ? Object.keys(st.earned).length : 0; }
// where lifetime star n sits: the figure being filled, how many of it are lit, and the figures already done
function skyProgress(n){ n=n==null ? starCount() : n; let at=0;
  for(let i=0;i<SKY.length;i++){ const f=SKY[i], end=at+f.pts.length;
    if(n<end) return { fig:f, i, lit:n-at, total:f.pts.length, start:at, done:SKY.slice(0,i) };
    at=end; }
  return { fig:null, i:SKY.length, lit:0, total:0, start:at, done:SKY.slice(), field:n-at };   // past 104: the all-time field
}
// the figure completed when the count went n0 → n1 (the latest, if a sync crossed two)
function skyCompleted(n0, n1){ let at=0, hit=null; for(const f of SKY){ at+=f.pts.length; if(at>n0 && at<=n1) hit=f; } return hit; }
// a star after 4+ weeks without one, anywhere in the earned set (back-fillable)
function starHasComeback(){ const ks=Object.keys((settings.stars||{}).earned||{}).sort();
  for(let i=1;i<ks.length;i++) if(starWeeksBetween(ks[i-1],ks[i])-1>=4) return true; return false; }
// Evaluate the current and previous week (a late Sunday log, or data synced in). Older weeks are frozen.
// silent (init close-out, after a sync, or stars switched off): record only — star badges unlock quietly,
// because a synced star was celebrated on the device that earned it.
function checkStars(opts){
  opts=opts||{};
  const out={ star:null, fresh:[], constellation:null, milestone:null, comeback:false, count:starCount() };
  if(!settings.stars){ if(opts.silent) return out; seedStars(); }
  const st=settings.stars; st.earned=st.earned||{}; st.light=st.light||{};
  const silent=out.silent=!!opts.silent || st.on===false;   // callers celebrate only when !out.silent
  const cur=starWeekId(), prev=starWeekId(starWeekRange(cur)[0]-1), map=starDayMap(starWeekRange(prev)[0], starWeekRange(cur)[1]);
  const sig=()=>JSON.stringify([st.light, st.deloadDueWk, st.tAt, st.liveFrom]), n0=starCount(), lt0=sig();
  [prev, cur].forEach(id=>{ const t=starTargetFor(id, map); if(st.earned[id]) return;
    if(weekStarCredit(id, map, t.why==="injury").W >= t.T-1e-9){ st.earned[id]=t.mode; out.fresh.push(id); } });
  // the target each week is judged at: a plan switch or a synced target on Monday never re-scores last week
  const tA=st.tAt||{}; st.tAt={ [cur]:starBaseTarget() }; if(tA[prev]!=null) st.tAt[prev]=tA[prev];
  if(st.seededEmpty && !st.liveFrom && !opts.silent && weekStarCredit(cur, map).days) st.liveFrom=cur;   // backstop for a record seeded without it
  const n1=out.count=starCount();
  if(out.fresh.length){
    const id=out.star=out.fresh[out.fresh.length-1], before=Object.keys(st.earned).filter(k=>k<out.fresh[0]).sort().pop();
    out.comeback = !!before && starWeeksBetween(before, out.fresh[0])-1 >= 2;   // "Welcome back" — never names the gap
    out.constellation=skyCompleted(n0, n1);
    out.milestone=STAR_MILESTONES.filter(m=>m>n0 && m<=n1).pop()||null;
  }
  if(silent) starAchQuiet();
  if(out.fresh.length || sig()!==lt0) starSave();
  return out;
}
// a star write: local only until this sign-in's first reconcile, then pushed with it (see ssetQuiet)
function starSave(){ return ssetQuiet("settings", settings); }
// add every star badge the record already satisfies, with no toast (achAt: now, or "h" for the back-fill)
function starAchQuiet(at){
  if(settings.achUnlocked==null) return;
  const s=achStats(), have=new Set(settings.achUnlocked), when=settings.achAt=settings.achAt||{};
  ACHIEVEMENTS.forEach(a=>{ if(a.grp==="c" && !have.has(a.id) && a.test(s)){ have.add(a.id); if(when[a.id]==null) when[a.id]=at||Date.now(); } });   // an older build may have pruned the id: keep its first date
  settings.achUnlocked=[...have];
}
// First run of the feature (settings.stars == null): count the existing history, silently. Past weeks use
// the floor of 2 (a no/partial-gym travel week: 1), since past deload/injury weeks can't be recovered.
function seedStars(){
  if(settings.stars) return settings.stars;
  const cur=starWeekId(), st={ v:1, on:true, post:true, target:2, earned:{}, light:{}, posted:[], introSeen:false, seededAt:Date.now(), seedWk:cur };
  if((cloudUser || (_syncOwner && !_authSeen)) && !_reconciled) st.seededEmpty=true;   // signed in, first reconcile pending: another device may already judge these weeks live — count history after it (starLateBackfill)
  else if(!starBackfill(st, cur)){ st.seededEmpty=true; st.liveFrom=cur; }   // nothing logged yet: a sync that brings history in back-fills the weeks before cur (starLateBackfill)
  settings.stars=st;
  const r=starWeekRange(cur), map=starDayMap(r[0], r[1]), t=starTargetFor(cur, map);   // this week: live rules
  if(weekStarCredit(cur, map, t.why==="injury").W >= t.T-1e-9) st.earned[cur]=t.mode;
  // existing users have a non-null achUnlocked, so the new star badges must be added here or they'd all fire at the next finish
  if(settings.achUnlocked==null) settings.achUnlocked=unlockedIds();
  const when=settings.achAt=settings.achAt||{}; settings.achUnlocked.forEach(id=>{ if(when[id]==null) when[id]="h"; });
  starAchQuiet("h");
  starPostedUpTo(st);
  starSave();
  return st;
}
// Count the logged weeks before `upto` that hold no star yet, at the floor of 2 (a no/partial-gym travel week: 1).
// Only adds. Returns false when there is nothing logged at all.
function starBackfill(st, upto){
  let t0=1/0;
  for(const n in hist){ const a=hist[n]; if(Array.isArray(a)) for(const e of a) if(e && e.d>0 && e.d<t0) t0=e.d; }
  for(const e of (extlog||[])) if(e && e.d>0 && e.d<t0) t0=e.d;
  if(!isFinite(t0)) return false;
  const first=starWeekId(t0), map=starDayMap(starWeekRange(first)[0], starWeekRange(upto)[0]), E=st.earned=st.earned||{}, L=st.light=st.light||{};
  for(let id=first; id<upto; id=starWeekId(starWeekRange(id)[1])){ if(E[id]) continue; const w=weekStarCredit(id, map);
    if(w.W>=2-1e-9) E[id]="b";
    else if(w.tv && w.W>=1-1e-9){ E[id]="bl"; L[id]=L[id]||"travel"; } }
  return true;
}
// History a sync or restore brought in: count it (silent, adds only, floor 2) — but only the weeks before the
// earliest seed on any device (seedWk) and before an empty seed's live start (liveFrom). Those weeks were only ever
// judged by this back-fill, never live, so recounting them with more history can't re-score a live-judged week.
// A seed held back for the first reconcile (seedStars) on a device that turned out signed out: count its history now.
function starOwnBackfill(){ const st=settings.stars; if(!st || !st.seededEmpty || !_authSeen || cloudUser || _reconciled) return;
  starLateBackfill(); checkStars({silent:true}); renderStarsEverywhere(); }
function starSeedWk(st){ return st.seedWk || (st.seededAt ? starWeekId(st.seededAt) : null); }
function starLateBackfill(){
  const st=settings.stars;
  if(!st || !(Object.keys(hist).some(k=>(hist[k]||[]).length) || (extlog||[]).length)) return;
  const prev=starWeekId(starWeekRange(starWeekId())[0]-1), n0=starCount(), had=!!st.seededEmpty;
  if(!st.seedWk && st.seededAt) st.seedWk=starSeedWk(st);   // before seededAt moves below: the cut-off stays at the first seed
  starBackfill(st, [prev, st.liveFrom, st.seedWk].filter(Boolean).sort()[0]); delete st.seededEmpty;
  if(starCount()>n0){ starPostedUpTo(st, n0); starAchQuiet("h"); st.introSeen=false; st.seededAt=Date.now(); }   // one intro sheet, as after the first seed
  if(had || starCount()>n0) starSave();
}
// the back-fill never posts: mark the figures and milestones it crossed (count n0 → now) as posted
function starPostedUpTo(st, n0){ const n=starCount(), P=new Set(st.posted||[]), lo=n0||0; let at=0;
  SKY.forEach(f=>{ at+=f.pts.length; if(at>lo && at<=n) P.add("c:"+f.id); });
  STAR_MILESTONES.forEach(m=>{ if(m>lo && m<=n) P.add("m:"+m); });
  st.posted=[...P]; }
// Progression follows an inverse-U over recent training frequency:
//  • too sparse (after a layoff) → hold and rebuild   • regular & recovered → push
//  • most lifts down, or a deload near → hold or ease off toward a deload
// How the lifts are going right now: of those trained in the last ten days (and three times before that in the last eight
// weeks), how many came in at least 4% under their own recent average, twice the usual day-to-day scatter
const DIP=0.04;
function liftDips(){ const now=Date.now(), day=86400000; let n=0, down=0;
  Object.keys(hist).forEach(name=>{ const h=(hist[name]||[]).filter(e=>now-e.d<56*day && e1rm(e.w,e.r)>0).sort((a,b)=>a.d-b.d); if(h.length<4) return; const l=h[h.length-1]; if(now-l.d>10*day || l.ef===0) return;
    const p=h.slice(-4,-1).reduce((s,e)=>s+Math.log(e1rm(e.w,e.r)),0)/3; n++; if(Math.log(e1rm(l.w,l.r))<p-DIP) down++; });
  return {n, down, most:n>=3 && down>=n/2}; }
// ================= today's session as it will be done: how recovered the person feels, a short or an easy one =================
// One tap a day (settings.feel: day -> -1 worn out, 0 okay, 1 fresh; the last 60 days are kept) sets today's work. Asking the
// person is a good way to judge recovery: self-ratings followed training load more consistently than the usual measured
// markers in the review of Saw, Main and Gastin (2016, Br J Sports Med 50:281).
const todayKey=()=>starDayKey(Date.now()), FEEL_LBL=[[-1,"Worn out"],[0,"Okay"],[1,"Fresh"]], SHORT_N=3, SHORT_MIN=20, SHORT_REST=90, EASY_DAYS=7;
function feelToday(){ const f=settings.feel; return f && f[todayKey()]!=null ? f[todayKey()] : null; }
function wornDays(){ const f=settings.feel||{}, from=starDayKey(Date.now()-9*86400000); return Object.keys(f).filter(k=>k>=from && f[k]<0).length; }   // in the last ten days
function easyWeek(){ return (settings.easyUntil||0)>Date.now(); }
function planSig(){ const p=activePlan(), w=p&&p.workouts[curWk]; return w ? p.id+"|"+w.name : ""; }
function shortOn(){ const s=settings.shortDay; return !!s && !freeMode && s.d===todayKey() && s.sig===planSig(); }
// how many sets of an exercise today (nth: its place in the session)
function daySets(n, nth){ n=Math.max(1,parseInt(n)||3); const v=feelToday();
  if(easyWeek()) n=Math.max(1,Math.round(n*.6));
  else if(v<0) n=Math.max(Math.min(n,2), n-1);
  else if(v>0 && nth<2) n=Math.max(n,Math.min(5,n+1));
  return shortOn() ? Math.min(2,n) : n; }
// the short session (Iversen et al. 2021, Sports Med 51:2079: with little time, big lifts and a few sets per muscle): the three exercises that between them train the most, in the plan's order. Big lifts for muscles not
// yet covered come first (a muscle's first set counts most, so spread them).
function shortPick(rows){ const have={}, out=[]; const worth=r=>muscleFor(r.name).reduce((s,g,i)=>s+(have[g]?.15:1)*(i?.5:1),0);
  const left=rows.slice(); while(out.length<SHORT_N && left.length){ let b=0; left.forEach((r,i)=>{ if(worth(r)>worth(left[b])+1e-9) b=i; }); const r=left.splice(b,1)[0]; out.push(r); muscleFor(r.name).forEach(g=>have[g]=1); }
  return new Set(out.map(r=>r.xi)); }
// the plan day on screen as rows [{xi, name, t, s}], after injuries, swaps, rotation, the short session and today's sets
function dayRows(){ const p=activePlan(), w=p&&p.workouts[curWk]; if(!w) return []; syncRotation();
  let rows=resolveInjuryNames(w).map((r,xi)=>({ xi, name:r.name, t:w.ex[xi].t, s:w.ex[xi].s, ss:w.ex[xi].ss, drop:r.drop })).filter(r=>!r.drop);
  if(shortOn()){ const keep=shortPick(rows); rows=rows.filter(r=>keep.has(r.xi)); }
  rows.forEach((r,i)=>{ r.s=daySets(r.s,i); }); return rows; }
function dayMinutes(rows){ return shortOn() ? SHORT_MIN : workoutMinutes({ ex:rows.map(r=>({ n:r.name, s:r.s, ss:r.ss })) }); }
// a change to today's session: an untouched draft of it would bring the old sets back, so it goes
function dayChanged(){ if(!freeMode && !workoutHasEntries()){ delete draft[draftSig()]; sset("draft",draft); } sset("settings",settings);
  if(freeMode){ if(!workoutHasEntries() || (draft["free"]&&draft["free"].spon&&!sessionUnderway())) renderFree(); } else renderWorkout(); renderOverview(); }
function setFeel(v){ const f=settings.feel=settings.feel||{}, k=todayKey(); if(f[k]===v) delete f[k]; else f[k]=v;
  Object.keys(f).sort().slice(0,-60).forEach(x=>delete f[x]); dayChanged(); }
function setShort(on){ if(on) settings.shortDay={ d:todayKey(), sig:planSig() }; else delete settings.shortDay; dayChanged(); }
function readiness(days){
  const recent=trainingDays(FREQ_RECENT), past=trainingDays(FREQ_PAST), since=settings.sinceDeload||0, dips=liftDips();
  if(days>=14) return "return";                         // this lift specifically has gone stale
  if(recent<=2 && past>=4) return "undertrained";       // trained regularly before, sparse lately
  // fatigue shows in the lifts: most of them down, or training very often with a third of them down, or a deload near.
  // Training often alone is a habit, and with lifts that hold it is one that works.
  if(dips.most || wornDays()>=3 || (recent>=16 && dips.down>=1 && dips.down>=dips.n/3) || since>=DELOAD_AT-3) return "overreached";
  return "progress";
}
function holdWhy(){ return liftDips().most ? "Most of your lifts are a little down" : wornDays()>=3 ? "You felt worn out on three of the last ten days" : "You've trained hard for a while"; }
function suggestion(name, t){
  const h=hist[name]||[];
  if(!h.length) return { last:null, soft:true, show:true, cue:"First session — pick a weight you can handle for the target reps with 1–2 in reserve." };
  const lt=h[h.length-1], w=parseFloat(lt.w)||0, r=parseInt(lt.r)||0, days=daysSince(lt.d), rng=parseReps(t);
  const regime=readiness(days);
  // Chronic over-rep: the last few sessions all cleared the top of the target range — the load's gone
  // light, so it's time to add weight or move the range up. (Needs a real rep target to compare against.)
  const recent=h.slice(-3).map(e=>parseInt(e.r)||0);
  const overStreak = !!rng && recent.length>=2 && recent.every(rp=>rp>=rng.high);
  // show=true only when the cue says something a glance at "Last … · Nd ago" wouldn't: layoff/deload context or a
  // hit-the-ceiling milestone. Routine "beat it by a rep" cues are dropped from the card to cut per-card height.
  let cue, soft=false, show=false, over=null;
  if(regime==="return"){ soft=true; show=true; cue="Back after "+days+" days — match "+fmtSet(lt)+" to find your groove, then build from there."; }
  else if(regime==="undertrained"){ soft=true; show=true; cue="Training's been light lately — repeat "+fmtSet(lt)+" and rebuild your rhythm before adding load."; }
  else if(regime==="overreached"){ soft=true; show=true; cue=holdWhy()+" — hold around "+fmtSet(lt)+" this week and let your body catch up."; }
  else if(overStreak){ show=true;
    const range=bumpRange(rng.low+"–"+rng.high);
    over={ w: w>0?nextLoad(name,w):0, range };
    cue = w>0
      ? "You keep clearing "+rng.high+" reps — the weight's gone light. Step up the load, or raise your target range."
      : "You keep clearing "+rng.high+" reps — make it harder, or raise your target range."; }
  else if(!rng){ cue="Beat last time — add a rep or a little load over "+fmtSet(lt)+"."; }
  else if(r>=rng.high && w>0){ show=true; cue="Topped the range — add weight: try "+nextLoad(name,w)+"kg for "+rng.low+"+ reps."; }
  else if(r>=rng.high){ show=true; cue="You topped the range — make it harder and aim "+rng.low+"+ reps."; }
  else if(r>0){ cue="Beat it: aim "+(r+1)+" rep"+(r+1>1?"s":"")+(w?" at "+w+"kg":"")+" (target "+rng.low+"–"+rng.high+")."; }
  else { cue="Beat last time: "+fmtSet(lt)+"."; }
  return { last:lt, days, regime, cue, soft, show, over };
}
// Today's numbers for each set, shown as the grey values in the set rows: last time plus the next step of
// progressive overload, so "last time" and "what next" live in one place. chip = that step in two words
// (a load step is tappable and fills the weights); note = one short line, only when context changes the advice.
function overloadPlan(name, t, prev){
  const s=suggestion(name,t), rng=parseReps(t), timed=isTimed(name);
  const P=(prev||[]).map(p=>({w:p&&p.w!=null?String(p.w):"", r:p&&p.r!=null?String(p.r):""}));
  if(!s.last) return { sets:P, chip:null, note:"First time: pick a weight you could do 1–2 more reps with." };
  if(easyWeek()) return { sets:P, chip:null, note:"Easy week: last time's weights, fewer sets." };
  if(feelToday()<0) return { sets:P, chip:null, note:"Worn out today: last time's weights are enough." };
  if(s.regime==="return") return { sets:P, chip:null, note:"Back after "+s.days+" days: match last time first." };
  if(s.regime==="undertrained") return { sets:P, chip:null, note:"Light weeks lately: repeat last time." };
  if(s.regime==="overreached" && !(feelToday()>0 && !liftDips().most)) return { sets:P, chip:null, note:holdWhy()+": hold last time's numbers." };   // feeling fresh with lifts that hold: go on
  // double progression: add weight only once EVERY working set reached the top of the range last time (the best set
  // alone isn't enough); until then, add reps
  const lw=parseFloat(s.last.w)||0, lr=parseInt(s.last.r)||0, done=P.filter(p=>parseInt(p.r)>0);
  const topped = !!rng && (done.length ? done.every(p=>parseInt(p.r)>=rng.high) : lr>=rng.high);
  if(lw>0 && topped){
    const nw=(s.over && s.over.w) || nextLoad(name, lw), inc=Math.round((nw-lw)*100)/100;
    if(inc>0) return { sets:P.map(p=>({w:String(nw), r:rng?String(rng.low):p.r, uw:true})), chip:{label:"+"+inc+" kg", w:nw}, note:null };
  }
  if(topped) return { sets:P, chip:{label:"make it harder"}, note:null };   // bodyweight, top of the range
  const step=timed?5:1;
  let up=false;
  const sets=P.map(p=>{ const r=parseInt(p.r)||0; if(!r) return p;
    const nr = (rng && !timed) ? Math.min(r+step, rng.high) : r+step; if(nr>r) up=true; return { w:p.w, r:String(nr), ur:nr>r }; });
  return { sets, chip: up ? {label:"+"+step+(timed?" s":" rep")} : null, note:null };
}
function ovChipHTML(ov){
  if(!ov.chip) return "";
  const lbl='<span class="ovup" aria-hidden="true">↑</span>'+esc(ov.chip.label);
  return ov.chip.w ? '<button type="button" class="ovchip cuebtn addw" data-w="'+ov.chip.w+'" aria-label="Load '+ov.chip.w+' kg">'+lbl+'</button>'
                   : '<span class="ovchip">'+lbl+'</span>';
}
function metaHTML(name, t, xi){
  const s=suggestion(name,t);
  const lastText = s.last ? 'Last '+fmtSet(s.last)+' · '+s.days+'d ago' : '';
  let actions="";
  if(s.over && xi!=null){
    const btns=[];
    if(s.over.w) btns.push('<button type="button" class="cuebtn addw" data-i="'+xi+'" data-w="'+s.over.w+'">Load '+s.over.w+'kg</button>');
    // raising the target range writes to the plan — only offer it for plan slots (numeric index)
    if(typeof xi==="number") btns.push('<button type="button" class="cuebtn raise" data-i="'+xi+'" data-range="'+esc(s.over.range)+'">Raise target → '+esc(s.over.range)+'</button>');
    if(btns.length) actions='<div class="cueact">'+btns.join('')+'</div>';
  }
  return { lastText, soft:s.soft, show:s.show, over:!!s.over, cue:'<div class="cue'+(s.soft?' soft':'')+(s.over?' over':'')+'">'+s.cue+actions+'</div>' };
}
function draftSig(){ return freeMode ? "free" : (activePlan().id + "|" + curWk); }
let _draftTimer=null;
// snapshot every set row currently on screen so nothing typed is lost on a re-render or reload
function captureDraft(){
  updateClearBtn();
  const sig=draftSig(), map={}, efmap={}, efauto={};
  document.querySelectorAll("#exlist .group").forEach(g=>{
    const name=g.dataset.ex; if(!name) return; const arr=[];
    g.querySelectorAll(".setrow").forEach(r=>{ const w=r.querySelector(".w"), rp=r.querySelector(".r"); arr.push({w:w?w.value:"", r:rp?rp.value:"", warm:r.classList.contains("warm")?1:0}); });
    map[name]=arr;
    const bar=g.querySelector(".efbar"); if(bar){ efmap[name]=+bar.dataset.ef; efauto[name]=bar.dataset.auto==="1"?1:0; }
  });
  const cc=cdCards(), cd=cc.length ? cc.map(cdRead) : null;
  if(Object.keys(map).length===0 && !cd) return; // nothing on screen (e.g. mid-unload) — don't clobber a saved draft
  const prev=draft[sig];
  draft[sig]={ t:Date.now(), s:map, ef:efmap, efa:efauto, tm:{e:timer.elapsed, sa:timer.startedAt, rn:timer.running}, le:_lastSetEl, la:_lastSetAt, gy:sessGym,
    prc:[..._prCelebrated].filter(k=>k.startsWith(sig+"|")) };   // PR sets already celebrated, so a relaunch doesn't fire them again
  if(cd) draft[sig].cd=cd;
  if(prev && prev.spon) Object.assign(draft[sig], { spon:1, name:prev.name, tpl:prev.tpl, shuffle:prev.shuffle||0, orig:prev.orig });   // a suggested session keeps its name (and what it suggested) once you log into it
  draft.__mode = freeMode ? "free" : "plan";   // draft is device-only (not in CLOUD_KEYS), so no sync surface
  clearTimeout(_draftTimer); _draftTimer=setTimeout(()=>{ sset("draft", draft); }, 350);
  liveTick();   // if broadcasting, stream the latest set to watchers (throttled)
  renderSessionRose();   // keep the bottom-of-page balance rose in step with what's logged
}
// restore a workout's in-progress entries (values + added/removed set rows) after a render
function applyDraft(){
  const sig=draftSig(), d=draft[sig]; if(!d || !d.s) return;
  if(Date.now()-(d.t||0) > 20*3600*1000){ delete draft[sig]; sset("draft", draft); return; } // forget day-old drafts
  if(Array.isArray(d.prc)) d.prc.forEach(k=>_prCelebrated.add(k));
  document.querySelectorAll("#exlist .group").forEach(g=>{
    const name=g.dataset.ex, arr=d.s[name]; if(!arr) return;
    while(g.querySelectorAll(".setrow").length < arr.length){
      const n=g.querySelectorAll(".setrow").length+1, tmp=document.createElement("div");
      tmp.innerHTML=freeSetRow(n, null, name); g.querySelector(".cardfoot").insertAdjacentElement("beforebegin", tmp.firstChild);
    }
    let els=g.querySelectorAll(".setrow");
    for(let i=els.length-1;i>=arr.length;i--) els[i].remove();
    g.querySelectorAll(".setrow").forEach((r,i)=>{ const dv=arr[i]||{}, w=r.querySelector(".w"), rp=r.querySelector(".r");
      r.classList.toggle("warm", !!dv.warm);
      if(w) w.value=dv.w||""; if(rp) rp.value=dv.r||"";
      if(dv.warm || (w&&w.value)||(rp&&rp.value)) updateSetVol(r, name);
    });
    renumberSets(g);
    const bar=g.querySelector(".efbar");
    if(bar){
      const manual = d.efa && d.efa[name]===0;
      bar.dataset.auto = manual ? "0" : "1";
      if(manual){ const ev=d.ef&&d.ef[name]; if(ev!=null) setEffortSel(bar, +ev); }
      else refreshAutoEffort(g);   // re-estimate from the restored set values
    }
  });
  cdApply(d);
}
// persist immediately when the app is hidden/closed (iOS may suspend before the debounced save fires)
function flushDraft(){ try{ captureDraft(); clearTimeout(_draftTimer); sset("draft", draft); }catch(e){} }
window.addEventListener("pagehide", flushDraft);
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="hidden") flushDraft(); });
function renderWorkout(){
  // Surprise mode: propose a random data-picked session instead of the plan day (once, unless one's already loaded)
  if(settings.surprise && !freeMode && !sessionUnderway() && !(draft["free"]&&draft["free"].spon)){ loadSurprise(); return; }
  if(typeof renderTravelBanner==="function") renderTravelBanner();
  const p=activePlan(), w=p.workouts[curWk], list=$("exlist"); list.innerHTML=""; list.classList.toggle("norise", _noRise); _noRise=false;
  syncRotation();
  renderWkHeader();
  renderInjuryBanner();
  const injRes=resolveInjuryNames(w); let shown=0;
  const cdl=sessCardio();
  cdl.forEach((c,ci)=>{ if(!c.end) list.appendChild(buildCardioCard(c.n, ci, 0)); });   // warm-ups lead
  const rows=dayRows(), short=shortOn(), easy=!short&&easyWeek();   // today's exercises and sets
  if(short||easy){ const n=document.createElement("div"); n.className="daynote"; n.innerHTML='<span>'+(short?'Short session: '+rows.length+' of '+w.ex.length+' exercises, two sets each, '+SHORT_REST+' s rest.':'Easy week: the same weights, fewer sets.')+'</span>'+(short?'<button class="hmore" type="button">Show all</button>':''); if(short) n.querySelector("button").onclick=()=>setShort(false); list.appendChild(n); }
  w.ex.forEach((e,xi)=>{
    const r=injRes[xi], day=rows.find(x=>x.xi===xi);
    if(r.drop) return;                                        // severe: this body part is off-limits — omit the move
    shown++; if(!day) return;                                 // left out of a short session
    const blocker=r.blocker, isub=r.sub?r.name:null, name=r.name;
    const ssPrev=xi>0?w.ex[xi-1].ss:null, ssNext=xi<w.ex.length-1?w.ex[xi+1].ss:null;
    const inSS=!short && e.ss && (e.ss===ssPrev || e.ss===ssNext), ssStart=inSS && e.ss!==ssPrev;
    if(ssStart){ const lbl=document.createElement("div"); lbl.className="sslabel"; lbl.innerHTML=ICON.flame+"Superset · alternate moves, rest once per round"; list.appendChild(lbl); }
    const prev=last[name]||[], top=topSet(prev);
    const q="https://www.youtube.com/results?search_query="+encodeURIComponent("how to "+name);
    const canSwap=swapOptions(e).length>1;
    const swapped=swaps[xi] && swaps[xi]!==e.n;
    const rotKept = rot[xi]!=null && rotKeep.has(xi);   // a variety pick is available but pinned back to the base
    const g=document.createElement("div"); g.className="group"+(inSS?" ss":"")+(inSS && e.ss===ssPrev?" ss-cont":""); g.dataset.ex=name; g.style.animationDelay=(xi*0.05)+"s";
    const ov=overloadPlan(name, e.t, prev), eq=equipFor(name);
    const linksHTML='<button class="lnkic menubtn" data-i="'+xi+'" data-ex="'+esc(name)+'" data-swap="'+(canSwap?1:0)+'" aria-label="More actions">'+ICON.more+'</button>';
    const mcol=MCOLOR[muscleFor(name)[0]]||"#888888";
    const mp=[];
    if(e.t) mp.push('<button type="button" class="tg tgedit" data-i="'+xi+'" title="Edit sets &amp; reps">'+esc(e.t)+' '+ICON.pencil+'</button>');
    if(ov.chip) mp.push(ovChipHTML(ov));
    mp.push(scoreTag(name));
    const metaLine = '<div class="exmeta">'+mp.join('<span class="dot">·</span>')+'</div>';
    let head=`<div class="pad" style="padding-bottom:0">
      <div class="exhead"><span class="eqic tinted" style="background:${hexAlpha(mcol,.15)};color:${mcol}" title="${esc(eq.label)}">${EQUIP[eq.key]}</span><span class="nm">${esc(name)}</span>${linksHTML}</div>
      ${ swapped ? '<div class="swapnote">'+ICON.swap+'instead of '+esc(e.n)+'</div>'
         : isub ? '<div class="swapnote inj">'+ICON.swap+'working around your '+esc(INJ_LABEL[blocker]||'injury')+' · was '+esc(e.n)+'</div>'
         : r.rotated ? '<div class="swapnote rot">'+ICON.swap+'Variety · was '+esc(r.was)+' <button class="rotlnk rotkeep" data-i="'+xi+'">keep '+esc(r.was)+'</button></div>'
         : rotKept ? '<div class="swapnote rot muted">'+ICON.swap+'<button class="rotlnk rotuse" data-i="'+xi+'">try '+esc(rot[xi])+'</button> for variety</div>'
         : blocker ? '<div class="swapnote warn">'+ICON.warn+'tough on your '+esc(INJ_LABEL[blocker]||'injury')+' — ease off or swap</div>' : '' }
      ${metaLine}${ov.note?'<div class="ovnote">'+esc(ov.note)+'</div>':''}</div>`;
    let setsHTML="";
    for(let i=0;i<day.s;i++){ const k=Math.min(i,ov.sets.length-1); setsHTML+=buildSetRow(i+1, prev[i]||prev[k], name, ov.sets[k]); }   // a set more than last time repeats the last one
    g.innerHTML=head+setsHTML+cardFoot(name); list.appendChild(g);
    wireEffortBar(g);
    g.querySelector(".addset").onclick=()=>{ const n=g.querySelectorAll(".setrow").length+1;
      const tmp=document.createElement("div"); tmp.innerHTML=freeSetRow(n, null, name);
      g.querySelector(".cardfoot").insertAdjacentElement("beforebegin", tmp.firstChild); captureDraft(); refreshSetFocus(g); };
  });
  // when an injury rests a big chunk of the session, offer alternatives for unaffected areas
  const lost=injRes.filter(r=>r.drop).length;
  if(activeInjuries().length && (shown===0 || lost>=2)){
    const area=listWords(activeInjuries().map(k=>INJ_LABEL[k]||k));
    const sugg=injuryFillSuggestions(Math.min(Math.max(lost,2),4));
    const card=document.createElement("div"); card.className="group injfill";
    const head = shown===0
      ? "🩹 This session is all <b>"+esc(area)+"</b> work — fully rested right now."
      : "🩹 Resting your <b>"+esc(area)+"</b> drops "+lost+" move"+(lost>1?"s":"")+" here.";
    let h='<div class="pad"><div class="injfill-h">'+head+'</div>';
    if(sugg.length){
      h+='<p class="injfill-sub">Train an unaffected area instead — picked from your weak spots, focus and where you\'re light this week:</p>'
        +'<div class="injfill-list">'+sugg.map(s=>'<button class="injfill-add" data-add="'+esc(s.name)+'">'+ICON.plus
          +'<span>'+esc(s.name)+'</span><small>'+esc(MSHORT[BUILD_MG[s.key]]||s.key)+'</small></button>').join('')+'</div>';
    } else h+='<p class="injfill-sub">Pick a different day from the tabs above, or take this one as rest.</p>';
    h+='</div>';
    card.innerHTML=h; list.appendChild(card);
    card.querySelectorAll(".injfill-add").forEach(b=> b.onclick=()=> addToCurrentWorkout(b.dataset.add));
  }
  cdl.forEach((c,ci)=>{ if(c.end) list.appendChild(buildCardioCard(c.n, ci, 1)); });   // finishers close the lifts
  const addBtn=document.createElement("button"); addBtn.className="btn tinted wide";
  addBtn.innerHTML=ICON.plus+"Add exercise"; addBtn.onclick=()=>openAdd("plan"); list.appendChild(addBtn);
  applyDraft();
  list.querySelectorAll(".group").forEach(refreshSetFocus);   // mark logged sets done (visual only)
  renderStartMode();
  updateLiveRow();
  updateGymRow();
  renderSessionRose();
  updateClearBtn();
}
// the live muscle-balance rose under the workout — same shape friends see when they watch you live. It can show the
// session on the person's body instead (Chart / Body, kept in settings): each muscle tinted by its sets this session,
// full at 4 (a solid session's dose for one muscle)
const SESS_FULL=4;
function sessTints(mt){ const det=expandLegacyMtot(mt||{}), tint={};
  MGROUPS.forEach(g=>{ const v=det[g]||0; if(v>0) tint[g]=Math.min(1,v/SESS_FULL); });
  GAUGE_GROUPS.forEach(g=>{ const v=gaugeVal(det,g); if(v>0&&tint[g]==null) tint[g]=Math.min(1,v/SESS_FULL); });
  return tint; }
function renderSessionRose(){
  const card=$("sessRose"), cv=$("sessRoseCv"); if(!card||!cv) return;
  const st=buildLiveState(), mt=st.mtot||{}, agg=roseTotals(mt), G=roseGroups();
  const has=G.some(g=>(agg[g]||0)>0);
  card.style.display = has ? "" : "none";
  if(!has) return;
  const body=settings.sessView==="body", box=$("sessBody");
  $("sessView").querySelectorAll(".s").forEach(o=>o.classList.toggle("active", o.dataset.v===(body?"body":"rose")));
  cv.hidden=body; if(box) box.hidden=!body;
  if(body&&box){ const tint=sessTints(mt), on=$("pageWorkout").classList.contains("active"), use3d=!av3Failed && AV3.supported();
    if(use3d){ let bc=box.querySelector("canvas"); if(!bc){ box.innerHTML='<canvas aria-label="This session on your body in 3D: drag to turn it"></canvas>'; bc=box.querySelector("canvas"); }
      if(on) AV3.show(bc, avatarBody(), tint, ()=>{}, renderSessionRose, {}).catch(()=>{ av3Failed=true; box.innerHTML=""; renderSessionRose(); }); }   // only on screen: the one 3D view is the Me card's otherwise
    else box.innerHTML=FIG.avatar(tint); }
  // labelled rose so you can see which muscles you trained (only the trained wedges get a label)
  const gx=cv.getContext("2d"), W=cv.width, H=cv.height, R=Math.min(W,H)/2-62;   // leave room for edge labels
  gx.clearRect(0,0,W,H);
  drawRose(gx, W/2, H/2, R, G, agg, { color:g=>MCOLOR[g]||"#f08020", alpha:.72, rings:[0.5,1], grid:"rgba(127,127,127,.28)",
    labels:true, labelFont:cfont(W,"label"), labelGap:10, labelColor:g=>MCOLOR[g]||"#888" });
  const top=G.slice().sort((a,b)=>(agg[b]||0)-(agg[a]||0)).filter(g=>(agg[g]||0)>0).slice(0,3).map(g=>MSHORT[g]||g);
  const sub=$("sessRoseSub"); if(sub) sub.textContent=(st.doneSets||0)+" set"+(st.doneSets===1?"":"s")+" logged · mostly "+top.join(" · ");
}
$("sessView").addEventListener("click", e=>{ const o=e.target.closest(".s"); if(!o||o.classList.contains("active")) return;
  settings.sessView=o.dataset.v; sset("settings", settings); renderSessionRose(); });
// the 3D view after an exercise figure gave it up: back to the session card while the Workout page shows it, else the Me card
function heroBody(){ if($("pageFeed").classList.contains("active")) renderHomeFig(); else if($("pageWorkout").classList.contains("active") && settings.sessView==="body") renderSessionRose(); else renderAvatar(); }
// fill ONE exercise from its own last session (tap the "↻ Last …" chip on that exercise)
function fillExerciseLast(name){
  const g=[...document.querySelectorAll("#exlist .group")].find(x=>x.dataset.ex===name);
  const prev=name&&last[name];
  if(!g||!prev||!prev.length){ toast("No previous numbers for "+name+" yet"); return; }
  g.querySelectorAll(".setrow").forEach((r,i)=>{ if(r.classList.contains("warm")) return;
    const dv=prev[Math.min(i,prev.length-1)]||{}, w=r.querySelector(".w"), rp=r.querySelector(".r");
    if(w) w.value=(dv.w!=null?dv.w:""); if(rp) rp.value=(dv.r!=null?dv.r:""); if((w&&w.value)||(rp&&rp.value)) updateSetVol(r,name); });
  refreshAutoEffort(g); if(typeof refreshSetFocus==="function") refreshSetFocus(g); captureDraft();
  toast("Filled "+name+" from last time");
}
$("exlist").addEventListener("click", e=>{ const b=e.target.closest(".fillast"); if(!b) return; e.preventDefault(); fillExerciseLast(b.dataset.ex); });
// Clear workout: throw away everything entered for THIS workout (typed sets, the draft, the session and
// rest clocks, swaps; in Free mode the exercises you added) and return to Set up. Other workouts' drafts,
// the plan itself and saved history are untouched. A suggested session (Surprise) goes back to exactly
// what it suggested: its own exercises, each with its usual number of empty sets.
function abortSession(){
  const sig=draftSig(), d=draft[sig], orig=freeMode && d && d.spon ? sponOrig(d) : null;
  if(hold.row) holdStop(false);
  if(orig){ const s={}; orig.forEach(n=> s[n]=Array.from({length:objSets(n)},()=>({w:"",r:""})));
    draft[sig]={ t:Date.now(), s, spon:1, name:d.name, tpl:d.tpl, shuffle:d.shuffle||0, orig }; }
  else delete draft[sig];
  sset("draft", draft);
  swaps={}; sessGym=null; tmrReset(); restStop(); endLive(true);
  if(freeMode){ renderSeg(); renderFree(); } else { renderSeg(); renderWorkout(); }
  renderDash(); updateClearBtn();
  toast("Workout cleared");
}
// the exercises a suggested session started with (older drafts didn't store them: rebuild once from its template)
function sponOrig(d){
  if(!d.orig && d.tpl!=null){ _sponPr=_sponPr||(typeof sponPriorities==="function"?sponPriorities():null);
    try{ d.orig=buildSponDay(d.tpl, _sponPr, d.shuffle||0).ex.map(e=>e.n); }catch(e){} }
  return d.orig||null;
}
// what Clear would remove right now, read off the screen so it matches what you see
function workoutEntries(){
  const fd=freeMode ? draft["free"] : null, orig=fd && fd.spon ? sponOrig(fd) : null;
  const names=[...document.querySelectorAll("#exlist .group[data-ex]")].map(g=>g.dataset.ex);
  const ex=!freeMode ? 0 : orig ? names.filter(n=>!orig.includes(n)).length : names.length;   // a suggestion's own exercises stay
  const sets=[...document.querySelectorAll("#exlist .setrow")].filter(r=> [...r.querySelectorAll(".w,.r")].some(i=> i.value.trim()!=="")).length;
  const sw=freeMode ? 0 : Object.keys(swaps).length, cc=cdCards();
  const cd = cc.length>0 && (freeMode || cc.some(g=>[...g.querySelectorAll(".cm,.ck")].some(i=> i.value.trim()!=="")));   // Free: the cards go; a plan's stay, emptied
  return { ex, sets, sw, cd, timer:sessionUnderway() };
}
function workoutHasEntries(){ const e=workoutEntries(); return !!(e.ex || e.sets || e.sw || e.cd || e.timer); }
// shown whenever this workout has anything to lose, not only once the session clock runs
function updateClearBtn(){ const b=$("abortBtn"); if(b) b.hidden=!workoutHasEntries(); }
function askClearWorkout(){
  const e=workoutEntries(), parts=[], pl=(n,w)=> n+" "+w+(n===1?"":"s");
  if(e.ex) parts.push(pl(e.ex,"exercise"));
  if(e.sets) parts.push(pl(e.sets,"set"));
  if(e.sw) parts.push(pl(e.sw,"swap"));
  if(e.cd) parts.push("the cardio");
  const list = parts.length>1 ? parts.slice(0,-1).join(", ")+" and "+parts[parts.length-1] : parts[0];
  const what = list ? "removes "+list+(e.timer ? " and resets the session timer" : "") : e.timer ? "resets the session timer" : "removes what you've entered";
  const fd=draft["free"], nm = freeMode ? ((fd&&fd.spon&&fd.name) || "this free workout") : ((activePlan().workouts[curWk]||{}).name || "this workout");
  confirmAsk("Clear "+nm+"? This "+what+". Your plan and saved workouts stay.", "Clear", abortSession, "danger");
}
if($("abortBtn")) $("abortBtn").onclick=askClearWorkout;
let _finLock=0;   // swallow a double tap on Finish while the share sheet is still away
// A short finish bursts from the Finish button, scrolled back under the finger. The re-render can shorten the page
// (the session card and Clear workout go), leaving no room for that scroll; a spacer at the page's end gives it.
// It shrinks only from below the viewport as you scroll up, so nothing visible moves, and goes on a tab change.
function finishPad(pg, need){
  const old=pg.querySelector(":scope > .finpad"), prev=old ? old.offsetHeight : 0;   // a second short finish adds to it
  if(_finPadDrop) _finPadDrop();
  const sp=document.createElement("div"); sp.className="finpad"; sp.setAttribute("aria-hidden","true");
  let h=Math.ceil(need)+prev; sp.style.height=h+"px"; pg.appendChild(sp);
  const pad=parseFloat(getComputedStyle(pg).paddingBottom)||0;
  const shrink=()=>{ if(!sp.isConnected) return done();
    const cut=Math.min(h, Math.max(0, pg.scrollHeight-(pg.scrollTop+pg.clientHeight)-pad));   // spacer below the viewport
    if(cut>0){ h-=cut; sp.style.height=h+"px"; }
    if(h<=0) done(); };
  const done=()=>{ pg.removeEventListener("scroll", shrink); sp.remove(); if(_finPadDrop===done) _finPadDrop=null; };
  pg.addEventListener("scroll", shrink, { passive:true });
  _finPadDrop=done;
}
$("saveBtn").onclick=async()=>{
  if(Date.now()<_finLock) return;
  const savedSig=draftSig();
  const p=activePlan(); const w = freeMode ? null : p.workouts[curWk]; let logged=0, beaten=0;
  // travel tag: 1 = travel + full gym, 2 = travel + no gym, 3 = travel + partial gym, 0 = home (normal)
  const tvCode = settings.travelMode==="gym"?1 : settings.travelMode==="nogym"?2 : settings.travelMode==="partial"?3 : 0;
  const _fd=draft[savedSig];   // a suggested session keeps its own name in history/feed, not "Free workout"
  const sessName = freeMode ? ((_fd && _fd.spon && _fd.name) ? _fd.name : "Free workout") : (w?w.name:"Workout");
  const session={ name: sessName, sub:"", totalVol:0, sets:0, beaten:0, top:null, mtot:{}, exercises:[], date:Date.now() };
  document.querySelectorAll("#exlist .group").forEach(g=>{
    const name=g.dataset.ex, sets=[];
    // Compare against your best at THIS gym. last[name] is gym-blind, so walking into a gym whose stack
    // numbers read 30% high used to mint a PR on every machine — and beatTotal is a counter, so those
    // could never be taken back.
    const _sg=(hist[name]||[]).filter(e=>gymOf(e)===(sessGym||0));
    const pt = (settings.gymSplit && _sg.length) ? {w:_sg[_sg.length-1].w, r:_sg[_sg.length-1].r} : topSet(last[name]);
    const efbar=g.querySelector(".efbar"), ef = efbar ? (+efbar.dataset.ef) : 1;   // 0 easy · 1 hard (default) · 2 max
    g.querySelectorAll(".setrow").forEach(r=>{ if(r.classList.contains("warm")) return;   // warm-ups don't count as working sets
      const wv=r.querySelector(".w").value.trim(), rv=r.querySelector(".r").value.trim();
      if(rv!=="") sets.push({w:wv,r:rv}); });
    if(sets.length){ logged++; const nt=topSet(sets);
      // "beaten" by effective volume so timed holds (more seconds) and bodyweight moves (more reps) count too, not just added kg
      const pr=!!(pt&&nt&&setVol(name, nt.w, nt.r)>setVol(name, pt.w, pt.r)); if(pr) beaten++; last[name]=sets;
      const vol=sets.reduce((a,s)=>a+setVol(name, s.w, s.r),0);
      session.totalVol+=vol; session.sets+=sets.length;
      const tw=parseFloat(nt.w)||0, tr=parseInt(nt.r)||0;
      if(!session.top || tw>session.top.w) session.top={name, w:tw, r:tr};
      muscleFor(name).forEach((grp,gi)=> session.mtot[grp]=(session.mtot[grp]||0)+vol*(gi===0?1:0.5));
      session.exercises.push({ name, sets: sets.map(s=>({w:s.w, r:s.r})), pr:pr?1:0 });   // pr: marked on the share image
      const he={d:Date.now(), w:nt.w, r:nt.r, n:sets.length, v:Math.round(vol)}; if(tvCode) he.tv=tvCode;
      if(ef!==1) he.ef=ef;   // store only non-default effort (Hard=1 is the implied baseline for older logs)
      if(sessGym) he.gy=sessGym;   // absent = primary gym, same optional-field idiom as tv/ef
      (hist[name]=hist[name]||[]).push(he); }
  });
  const cdes=sessCardioEntries();   // the cardio cards, each its own cardio log entry
  if(!logged && cdes.length) return finishCardioOnly(cdes, savedSig);
  if(!logged){ toast(freeMode?"Add an exercise and log a set":"Log at least one set first"); return; }
  await sset("lastsets",last);
  await sset("history",hist);
  if(cdes.length){ extlog.push(...cdes); await sset("extlog",extlog);
    session.cardio=cdes.map(e=>{ const c={ name:e.name, mins:e.mins }; if(e.dist) c.dist=e.dist; if(e.end) c.end=1; return c; }); }
  _repDenom=null;   // new Max sets may shift the self-calibrated effort denominator
  await ledgerTick(true);   // score matured forecasts, update the posterior, emit this week's predictions
  // Session length runs to the LAST SET COMPLETED, not to the moment Finish was tapped — packing up,
  // showering or forgetting to hit Finish shouldn't inflate your training time. Floor at a minute so a
  // quick session doesn't read "0 min" (the first set stamps at ~0s, since the clock auto-starts on the
  // very keystroke being stamped); a session with nothing stamped falls back to the full clock.
  const mins=Math.max(session.sets>0?1:0, Math.round((_lastSetEl>0 ? _lastSetEl : tmrElapsed())/60));
  if(mins>0){ settings.timeTotal=(settings.timeTotal||0)+mins; }
  session.mins=mins; session.beaten=beaten; session.sub=logged+" exercise"+(logged>1?"s":"");
  session.end=_lastSetAt||session.date;   // the last set's wall-clock time: where the minutes stop (Finish may come much later)
  tmrReset(); restStop(); endLive(true);   // close any live broadcast; the finished workout posts to the feed below
  // Every workout adds session-equivalents to the lifetime tally in proportion to the work done, so a
  // short "micro session" still counts (see finishCredit). A full-substance session (>= QUALIFY_SETS sets)
  // additionally unlocks the share/feed + the travel-vs-home comparison. Work is logged above either way.
  const cred = finishCredit(session);
  settings.sessions = (settings.sessions||0) + cred;
  const qualifies = session.sets >= QUALIFY_SETS;
  // per-context travel tally: every session's credit accrues (micro included) so we can later compare
  // session-equivalents PER WEEK across home vs travel; the n/sets/vol/mins quality stats stay full-session-only.
  const tkey = tvCode===1?"gym" : tvCode===2?"nogym" : tvCode===3?"partial" : "home";
  const ts=settings.travelStats=settings.travelStats||{};
  const slot=ts[tkey]=ts[tkey]||{n:0,sets:0,vol:0,mins:0,cred:0};
  slot.cred=(slot.cred||0)+cred;
  if(qualifies){ slot.n++; slot.sets+=session.sets; slot.vol+=Math.round(session.totalVol); slot.mins+=mins; }
  settings.beatTotal = (settings.beatTotal||0) + beaten;
  if(freeMode){ settings.sinceDeload++; }
  else if(w.rotate!==false){
    settings.sinceDeload++;
    const rl=rotateList(p), idx=rl.indexOf(w);
    settings.pointers[p.id]=(idx+1)%rl.length;
    settings.slotDone=settings.slotDone||{};                 // advance this slot's variety rotation
    const sk=p.id+"|"+w.name; settings.slotDone[sk]=(settings.slotDone[sk]||0)+1;
  }
  const sr=checkStars(), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr);   // cp: the feed's consistency post, if any
  await sset("settings",settings);
  delete draft[savedSig]; await sset("draft", draft); sessGym=null;
  swaps={};
  const fy0=qualifies ? null : $("saveBtn").getBoundingClientRect().top;   // where the finger is
  _noRise=!qualifies;   // the cards around the bursting Finish button stay put, not fade in under it
  if(freeMode){ renderSeg(); renderFree(); renderDash(); }
  else { const ni=nextRotateIndex(p); if(w.rotate!==false && ni>=0) curWk=ni; renderSeg(); renderWorkout(); renderDash(); }
  // a short finish bursts from the Finish button: scroll so it stays under the finger after the re-render moved it
  if(fy0!=null){ const sb=$("saveBtn"), pg=sb && sb.closest(".page");
    if(pg && sb.getClientRects().length){ const dy=sb.getBoundingClientRect().top-fy0;
      if(Math.abs(dy)>4){ const room=pg.scrollHeight-pg.clientHeight-pg.scrollTop; if(dy>room) finishPad(pg, dy-room); pg.scrollTop+=dy; } } }
  // one burst, one toast, one haptic for the whole finish (PR, finish, unlocks). A micro session counts in
  // proportion to the work done (see finishCredit) and says so in the toast.
  // The tile that earned it explodes: a qualifying finish's share card, as its sheet lands (opened after the re-render
  // has painted, since the 1080×1350 tile paint is heavy; the burst fires as the sheet settles); a short finish's
  // Finish button where it now sits, else the first exercise card on screen.
  _finLock=Date.now()+450;
  const SHARE_AT=200, SHARE_LAND=300;
  celebrateMoment(Object.assign({ pr:beaten, qualifies, achIds:fresh, shared:cp.star,
    micro: (!qualifies && beaten===0) ? { sets:session.sets, pct:Math.round(cred*100) } : null,
    tile: qualifies ? "#sheetShare.show #sharePreview canvas" : ()=>[$("saveBtn")].concat([...document.querySelectorAll("#exlist .group")]),
    at: qualifies ? SHARE_AT+SHARE_LAND : 0, toastTop: true, finale: true }, sm));   // the toast goes up top: clear of the share sheet, or of the Finish button bursting at the bottom
  if(qualifies){
    const sk=starShareOf(sr);   // a week star adds a Star card to the sheet (it leads when a figure or milestone landed)
    setTimeout(()=>openShareTile(session, sk), SHARE_AT);
    cloudPublish(session);   // post a summary to the friends feed (no raw weights), if signed in + sharing on
  }
  else logStarShare(sr);   // a short finish that completes a figure offers its Star card, like the cardio/other logs
  ringsSharedToast(cp);
  cloudTouchWorkout();     // reset the 2-day "train at home" reminder timer (any movement counts)
};

// Finish with only cardio filled in: it is logged like Cardio-tab entries, and lifts typed but not completed stay
// in the draft
async function finishCardioOnly(cdes, sig){
  extlog.push(...cdes); await sset("extlog",extlog);
  tmrReset(); restStop(); endLive(true);
  const sr=checkStars(), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr);
  await sset("settings",settings);
  const d=draft[sig]; if(d){ delete d.cd; if(freeMode && !Object.keys(d.s||{}).length) delete draft[sig]; } await sset("draft", draft);
  _noRise=true;
  if(freeMode) renderFree(); else renderWorkout();
  renderDash(); cloudTouchWorkout();
  celebrateMoment(Object.assign({ achIds:fresh, shared:cp.star, logged:"Logged "+cdText(cdes),
    lead:[$("saveBtn")] }, sm));
  logStarShare(sr); ringsSharedToast(cp);
}

// ================= celebrations =================
// One moment → one burst, one toast, one haptic. outcome = { pr: lifts beaten, qualifies, micro: {sets, pct}
// for a sub-qualifying finish, achIds: fresh unlocks, star/constellation/milestone/comeback: the star part (from
// starMoment), shared: a completion went to the feed, logged: the plain toast for a log with nothing to celebrate,
// tile/at: the tile that explodes and when (see celebrate); without one, lead (the log row that earned it, then its
// button) or the moment's own tile when it is on screen
// (the sky card for a star, the unlocked achievement's tile), else the toast that names it; toastTop: the toast shows
// at the top of the screen, clear of a sheet that is about to open; finale: the Finish button's moment, which adds
// fireworks and more cannon volleys the more lifts were beaten }.
// Tiers (stars spec §5.2): 1 any finish, or a week star from a micro session or a cardio/other log; 2 a PR, or a
// week star on a qualifying finish; 3 a constellation, any achievement, star 52 or 104. The toast leads
// PR > constellation > star > achievement, with one detail and at most one suffix.
const CEL_HAPTIC={ 1:10, 2:[10,60,14], 3:[12,50,12,50,18] };
function celebrateMoment(o){
  o=o||{};
  const ach=(o.achIds||[]).map(id=>ACHIEVEMENTS.find(a=>a.id===id)).filter(Boolean), cst=o.constellation, n=starCount();
  const tier = (ach.length || cst || o.milestone>=52) ? 3 : (o.pr>0 || (o.star && o.qualifies)) ? 2 : (o.star || o.qualifies || o.micro) ? 1 : 0;   // every finish sparks, short sessions too
  const achT = ach.length ? ach[0].t+" unlocked" : "", starT = o.comeback ? "Welcome back" : STAR_COPY.toastStarSuffix;
  let msg="";
  if(o.pr>0) msg="New best! You beat "+o.pr+" lift"+(o.pr>1?"s":"")+(cst ? " · "+cst.name+" complete ✦" : o.star ? " · "+starT : achT ? " · "+achT : " — keep climbing.");
  else if(cst) msg=starCopy("toastConst",{name:cst.name, n})+(achT && !o.shared ? " · "+achT : "");
  else if(o.star) msg = achT ? starT+" · "+achT : starCopy(o.comeback ? "toastWelcome" : "toastStar", {n});
  else if(ach.length) msg="Achievement unlocked  "+ach[0].icon+"  "+ach[0].t+(ach.length>1?"  +"+(ach.length-1)+" more":"");
  if(msg && o.shared && (cst || o.milestone)) msg+=STAR_COPY.toastShared;
  if(msg) toast(msg, true, true, o.toastTop);
  else if(o.micro){ const wc=starWeekClause();   // neutral star clause: "62% of a session · 1.6 of 2 this week"
    toast("Logged "+o.micro.sets+" set"+(o.micro.sets===1?"":"s")+" — counts as "+o.micro.pct+"% of a session"+(wc ? " · "+wc : " toward your week. Every bit adds up."), false, false, o.toastTop); }
  else if(o.logged) toast(o.logged, false, false, o.toastTop);
  if(tier){ let tile=o.tile, at=o.at||0;
    if(!tile){ tile=[].concat(o.lead||[]); if(o.star || cst || o.milestone) tile.push("#sheetStars.show #starsBody > :first-child", "#meSky");
      ach.forEach(a=>tile.push('#achGrid .ach[data-id="'+a.id+'"]'));
      tile.push("#toast"); at=at||120; }   // the toast slides in first
    celebrate(tier, { stars:!!(o.star || cst || o.milestone), pr:o.pr>0, tile, at, haptic:CEL_HAPTIC[tier],
      finale: o.finale ? { prs:o.pr||0 } : null }); }
  return tier;
}
// The star part of a moment, after the spam guards (stars spec §5.2, §8): a silent check (or stars switched off)
// never celebrates; a week star celebrates at most once a week (stars.celWk); and once this week's star is in, an
// overreached week gets no star-flavoured moment: sr.quiet then also holds its feed post for a later week (consistPost)
// and keeps the Star card out of the share sheet (starShareOf). Call it before consistPost and before the handler saves.
function starMoment(sr){
  const st=settings.stars; if(!st || !sr || sr.silent || !(sr.fresh||[]).length) return {};
  const cur=starWeekId(), o={ star:sr.star, constellation:sr.constellation, milestone:sr.milestone, comeback:sr.comeback };
  if(st.earned[cur] && sr.fresh.indexOf(cur)<0 && readiness(0)==="overreached"){ sr.quiet=true; return {}; }
  if(st.celWk===cur){ o.star=null; o.comeback=false; if(!o.constellation && !o.milestone) return {}; }
  st.celWk=cur;
  return o;
}
// what a fresh star offers to share (from the raw check, so a quiet celebration can still be shared): the week card,
// or the completed figure. lead: the Star card opens first (a constellation or milestone just landed).
function starShareOf(sr){
  if(!sr || sr.silent || sr.quiet || !sr.star) return null;
  return sr.constellation ? { kind:"const", fig:sr.constellation, lead:true } : { kind:"week", week:sr.star, lead:!!sr.milestone };
}
// The single burst entry point. Old callers map: celebrate(true) → 2, celebrate(false) → 1, celebrate() → 3.
// The tile that earned the moment explodes into glitter: sparks start all over its rounded rect (mostly on its
// edges) and fly out from its centre, then drift down; the tile flashes and pops. PRs and unlocks add a shock-wave
// ring and confetti cannons; unlocks a second ring and a second wave. opts.tile: an element, a selector, a list of
// them or a function returning one; the first that is on screen (and not under an open sheet) is the tile, else the
// glitter breaks off the screen edges. opts.at: fire that many ms later (the target is resolved then, so a sheet
// can slide in first). opts.rings / opts.cannon / opts.pieces override the tier's shock-wave rings / pieces per cannon / glitter
// pieces, and opts.up throws the glitter up and sideways instead of down; opts.minor
// (a PR set) never interrupts a burst that isn't minor. opts.haptic buzzes with the bang. opts.stars (a star moment)
// turns a quarter of the pieces into white/gold 4-point sparkles, so stars look the same on every accent.
// opts.finale ({prs}: the lifts beaten) is the Finish moment: fireworks over the exploding tile and more cannon volleys,
// both growing with the PR count (see fireworks, confetti).
// Nothing fades: every piece falls until it has left the bottom of the screen. A new burst replaces one on screen; it
// is removed once its last piece is off screen (+150ms) or when the app is hidden.
let _burstEnd=null, _burstArm=0, _burstArmed=false, _burstMajor=0;   // _burstMajor: when a non-minor burst ends
// where el sits once the sheet it is in has landed (a sheet slides up from translateY(102%))
function landedRect(el){
  const r=el.getBoundingClientRect(), sh=el.closest(".sheet"); let dy=0;
  if(sh){ const m=getComputedStyle(sh).transform, v=m && /^matrix(3d)?\(([^)]+)\)/.exec(m);
    if(v){ const a=v[2].split(",").map(parseFloat); dy=(v[1] ? a[13] : a[5])||0; } }
  return { x:r.left, y:r.top-dy, w:r.width, h:r.height };
}
// the first candidate that is mostly on screen: {el, x, y, w, h, rad}, or null
function boomTarget(t){
  if(typeof t==="function") t=t();
  const open=document.querySelector(".sheet.show"), vw=innerWidth, vh=innerHeight;
  for(let el of [].concat(t||[])){
    if(typeof el==="string") el=document.querySelector(el);
    if(!el || !el.isConnected || !el.getClientRects().length) continue;
    if(open && !open.contains(el) && el.id!=="toast") continue;   // a tile under an open sheet can't be seen
    const r=landedRect(el);
    // a tile mid-animation (the toast's popin overshoot) is measured without its own transform: its settled box
    if(el.offsetWidth && getComputedStyle(el).transform!=="none"){ const cx=r.x+r.w/2, cy=r.y+r.h/2;
      r.w=el.offsetWidth; r.h=el.offsetHeight; r.x=cx-r.w/2; r.y=cy-r.h/2; }
    if(r.w<24 || r.h<16) continue;
    const vis=Math.max(0,Math.min(r.x+r.w,vw)-Math.max(r.x,0))*Math.max(0,Math.min(r.y+r.h,vh)-Math.max(r.y,0));
    if(vis < .6*r.w*r.h) continue;
    r.el=el; r.rad=Math.min(r.w/2, r.h/2, parseFloat(getComputedStyle(el).borderTopLeftRadius)||0);
    return r;
  }
  return null;
}
function celebrate(tier, opts){
  tier = tier===true ? 2 : tier===false ? 1 : tier==null ? 3 : tier;
  if(!(tier>=1)) return;
  const o=Object.assign({}, opts||{});
  if(o.minor && (_burstArmed || _burstMajor>Date.now())) return;   // a PR set never cuts into Finish's moment
  clearTimeout(_burstArm); _burstArmed=false;
  if(o.at>0){ const at=o.at; o.at=0; _burstArmed=true;
    // the buzz lands with the bang where the Vibration API exists (Android); iOS only buzzes inside the tap's gesture
    // (haptic() toggles a switch), so there it fires now rather than be dropped 500ms later
    if(o.haptic && !navigator.vibrate){ haptic(o.haptic); o.haptic=0; }
    _burstArm=setTimeout(()=>{ _burstArmed=false; celebrate(tier, o); }, at); return; }
  if(o.haptic) haptic(o.finale && navigator.vibrate ? fwBuzz(o.haptic, o.finale) : o.haptic);
  if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // the toast's ✦ carries it
  if(document.hidden) return;
  if(_burstEnd) _burstEnd();
  document.querySelectorAll(".burst,.confetti,.glitter").forEach(n=>n.remove());
  // low-end hint: half the pieces. WebKit buckets hardwareConcurrency to 4 or 8, so every iPhone says 4 — only
  // fewer than 4 counts.
  const low=(navigator.hardwareConcurrency||8)<4 || (navigator.deviceMemory||8)<=4;
  const vw=innerWidth, vh=innerHeight, tg=boomTarget(o.tile);
  o.box = tg || { x:0, y:0, w:vw, h:vh, rad:0, screen:true };   // no tile on screen: the screen's edges break off, with fewer cannon pieces
  const t=Math.min(tier,3), parts=[glitter(t, o, low)]; if(t>=2 || o.cannon || o.finale) parts.push(confetti(t, o, low));
  const b={ el:document.createElement("div"), ms:Math.max(...parts.map(p=>p.ms)) }; b.el.className="burst";
  _burstMajor = o.minor ? 0 : Date.now()+b.ms;
  parts.forEach(p=>b.el.appendChild(p.el));
  let timer=0;
  const onVis=()=>{ if(document.hidden) end(); };
  const end=()=>{ clearTimeout(timer); b.el.remove(); document.removeEventListener("visibilitychange", onVis); if(_burstEnd===end) _burstEnd=null; };
  _burstEnd=end; document.addEventListener("visibilitychange", onVis);
  requestAnimationFrame(()=>{ if(_burstEnd!==end) return; document.body.appendChild(b.el); timer=setTimeout(end, b.ms+150);
    if(tg) boomPop(tg.el, t); });
}
// the tile itself: a squeeze, then a pop past full size and a short shake (Web Animations, so it never restarts
// the tile's own CSS animations)
const _pops=new WeakMap();
function boomPop(el, t){
  if(!el.animate) return; const k=[0,.035,.05,.065][t], s=[0,3,4,5][t];
  const prev=_pops.get(el); if(prev) try{ prev.cancel(); }catch(e){}   // a new pop replaces one still running
  try{ _pops.set(el, el.animate([{ scale:"1", translate:"0 0" }, { scale:String(1-k*.9), translate:"0 0", offset:.12 },
    { scale:String(1+k), translate:-s+"px 0", offset:.32 }, { scale:String(1-k*.25), translate:s+"px 0", offset:.5 },
    { scale:String(1+k*.15), translate:-(s/2)+"px 0", offset:.68 }, { scale:"1", translate:"0 0" }],
    { duration:560, easing:"ease-out" })); }catch(e){}
}
// "#rrggbb" mixed toward "#rrggbb" by t (0…1); anything else comes back unchanged
function mixHex(a,b,t){ const p=h=>/^#[0-9a-f]{6}$/i.test(h)?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)):null, x=p(a), y=p(b);
  if(!x||!y) return a; return "#"+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,"0")).join(""); }
// Gravity: a piece that comes to rest at y (after its burst) falls by dy, far enough to leave the bottom of the screen;
// t is how long the fall takes: √distance, as under gravity, with ±12% for each piece's own drag (jit:0 for none).
// ~1.2s for a piece by the bottom, ~2.4s from the top of a phone screen.
function fallOut(y, s, jit){ const dy=Math.max(60, innerHeight+24+(s||0)-y);
  return { dy, t:.085*Math.sqrt(dy)*(1+(jit==null ? .12 : jit)*(Math.random()*2-1)) }; }
// The Finish moment's fireworks: 2 shells, +1 for each lift beaten, up to 6; from the third PR the last one is a big one
// that lights the screen edges. Each shell climbs from below the screen with a trail in one of the accent's hues
// (FW_UP), FW_GAP after the one before, and bursts at its point: a flash, then its sparks fly out in a ring (on Pink
// every other shell is a heart, of hearts) with champagne tips, and fall out of the screen together, keeping the shape.
const FW_T0=.12, FW_GAP=.32, FW_UP=.55;
function fwShells(fin){ return Math.min(6, 2+(fin.prs||0)); }
// Android: a tick as each shell bursts, after the moment's own buzz (iOS only buzzes inside the tap's gesture)
function fwBuzz(base, fin){ const p=[].concat(base); let at=p.reduce((a,b)=>a+b,0);
  for(let k=0;k<fwShells(fin);k++){ const b=Math.round((FW_T0+k*FW_GAP+FW_UP)*1000); if(b>at+20){ p.push(b-at, 9); at=b+9; } }
  return p; }
function fireworks(opts, low, cols, stc){
  const fin=opts.finale, S=fwShells(fin), big=(fin.prs||0)>=3, vw=innerWidth, vh=innerHeight, rnd=(a,b)=>a+Math.random()*(b-a);
  const pinkish=accentId()==="pink", gloss=getComputedStyle(document.documentElement).getPropertyValue("--heart-gloss").trim()||"#fff";
  const hues=[cols[0], cols[1], cols[5], cols[2]], tip=cols[4], html=[], bg={}; let ms=0;
  const slot=[...Array(S).keys()].sort(()=>Math.random()-.5);   // burst points spread across the width, in a random order
  for(let k=0;k<S;k++){
    const last=big && k===S-1, x=vw*(.14+.72*(slot[k]+.5)/S)+rnd(-12,12), y=vh*(last ? rnd(.26,.32) : rnd(.2,.44));
    const t0=FW_T0+k*FW_GAP, at=t0+FW_UP, c=hues[k%hues.length], heart=pinkish && k%2===1;
    const R=(last?1.45:1)*Math.min(115, vw*.27)*rnd(.88,1.08), N=Math.round((last?46:30)*(low?.55:1));
    html.push('<em class="shell" style="left:'+x.toFixed(1)+'px;top:'+y.toFixed(1)+'px;--c:'+c+';--rise:'+(vh+40-y).toFixed(0)+'px;--wx:'+rnd(-24,24).toFixed(0)
      +'px;--up:'+FW_UP+'s;--dl:'+t0.toFixed(2)+'s"></em>');
    html.push('<b class="fwfl" style="left:'+x.toFixed(1)+'px;top:'+y.toFixed(1)+'px;--c:'+c+';--d:'+(last?320:220)+'px;--dl:'+at.toFixed(2)+'s"></b>');
    if(last) html.push('<b class="tflash scr" style="left:0;top:0;width:'+vw+'px;height:'+vh+'px;--dl:'+at.toFixed(2)+'s"></b>');
    // one fall for the whole shell, far enough for its top spark to leave the screen, so the ring drops as a ring
    const f=fallOut(y-R, 24, 0), life=f.t/.84;
    for(let i=0;i<N;i++){ let ax, ay;
      if(heart){ const u=2*Math.PI*i/N; ax=Math.pow(Math.sin(u),3); ay=-(13*Math.cos(u)-5*Math.cos(2*u)-2*Math.cos(3*u)-Math.cos(4*u))/16; }
      else { const a=2*Math.PI*i/N+rnd(-.1,.1), r=Math.random()<.72 ? rnd(.86,1.04) : rnd(.25,.7); ax=Math.cos(a)*r; ay=Math.sin(a)*r; }
      const q=Math.random(); let cls, sz, b, rot="0deg";
      if(stc && q<.2){ cls="sp star"; sz=rnd(12,20); b=stc[Math.floor(Math.random()*stc.length)]; }
      else if(pinkish && (heart ? q<.6 : q<.14)){ const H = Math.random()<.8 ? c : tip; cls="ht"; sz = heart ? rnd(10,15) : rnd(9,14);
        b=bg["h"+H]||(bg["h"+H]="radial-gradient(circle at 32% 28%,"+gloss+" 0 9%,"+H+" 36%,"+mixHex(H,"#000000",.15)+" 100%)"); rot=rnd(-30,30).toFixed(0)+"deg"; }
      else if(q<.62){ cls="sp"; sz = Math.random()<.1 ? rnd(18,24) : rnd(9,16); b = Math.random()<.28 ? tip : c; rot=((Math.random()<.5?-1:1)*rnd(90,200)).toFixed(0)+"deg"; }
      else { cls="sq"; sz=rnd(4,7); b=bg["s"+c]||(bg["s"+c]="radial-gradient(circle at 35% 35%,#fff 0 18%,"+c+" 45%,"+mixHex(c,"#000000",.3)+" 100%)"); }
      const dl=at+Math.random()*.03;
      ms=Math.max(ms, (dl+life)*1000);
      html.push('<i class="'+cls+' t'+(i%2)+'" style="left:'+x.toFixed(1)+'px;top:'+y.toFixed(1)+'px;--s:'+sz.toFixed(1)+'px;background:'+b
        +';--bx:'+(ax*R).toFixed(1)+'px;--by:'+(ay*R).toFixed(1)+'px;--dy:'+(f.dy*rnd(1,1.08)).toFixed(0)+'px;--sw:'+rnd(-10,10).toFixed(1)
        +'px;--life:'+life.toFixed(2)+'s;--dl:'+dl.toFixed(3)+'s;--r0:0deg;--rot:'+rot+'"></i>'); }
  }
  return { html, ms };
}
// Confetti cannons for PRs and unlocks: volleys shot up from both bottom corners that fall back, in the accent's
// two hues (--cel-1…6; Orange keeps its own gold-leaning palette, rose included) with sparks mixed in: gold/white, or
// the accent's --spark-1…3 when it sets them (Pink: rose gold, champagne, pearl). A third of Pink's pieces are candy
// hearts. The main sparks come from glitter(), the exploding tile, which every accent bursts. Paper pieces flip as they
// fall, and every piece falls out of the bottom of the screen (fallOut). Finish fires one volley, two from the first PR
// and three from the third, half a second apart (about 120 pieces at most).
function confetti(tier, opts, low){
  const fin=opts.finale, np=fin ? Math.min(4, fin.prs||0) : 0, W = fin ? (np===0 ? 1 : np<3 ? 2 : 3) : 1;
  let P = fin ? [20,22,24,20,20][np] : opts.cannon||[0,0,20,24][tier]; if(low) P=Math.round(P/2);   // pieces per cannon per volley (opts.cannon: a PR set's small volley)
  if(opts.box && opts.box.screen) P=Math.round(P*.5);   // no tile: the cannons stay light so they don't bury the page
  const fx=!!(window.CSS && CSS.supports && CSS.supports("translate","1px"));
  const c=document.createElement("div"); c.className="confetti";
  if(!fx || !P) return { el:c, ms:0 };   // the arcs need individual transform properties
  let colors;
  if(accentId()==="orange") colors=["#ffd60a","#fbbf24","#f5a040","#fff3c4","#ff9f1c","#ff375f","#e8820c",
    document.documentElement.classList.contains("dark") ? "#ff4d5e" : "#ff2f3d"];   // gold-led, with its red end
  else { const cs=getComputedStyle(document.documentElement);
    colors=[1,2,3,4,5,6].map(i=>cs.getPropertyValue("--cel-"+i).trim()).filter(Boolean);
    if(colors.length<4){ const a=accentHex(), dk=document.documentElement.classList.contains("dark");
      colors=[a, mixHex(a,"#ffffff",.35), mixHex(a,"#ffffff",.65), mixHex(a,"#000000",.2), dk?"#ffd60a":"#e0a800"].concat(dk?["#fff8e7"]:[]); } }
  const dk=document.documentElement.classList.contains("dark"), csx=getComputedStyle(document.documentElement),
    tsp=[1,2,3].map(i=>csx.getPropertyValue("--spark-"+i).trim()).filter(Boolean),
    sparks=tsp.length ? tsp : dk ? ["#ffd60a","#fff3c4","#ffffff"] : ["#f5b400","#ffd60a","#f0a020"];
  const hearts=accentId()==="pink", rnd=(a,b)=>a+Math.random()*(b-a), vw=innerWidth, vh=innerHeight;
  let ms=0;
  const sp=opts.stars ? .4 : .25;   // a star moment: more white/gold sparks in the volleys
  const htBg={}, html=[];   // one gradient string per colour; every piece goes in with one innerHTML parse
  for(let w=0; w<W; w++) for(let side=0; side<2; side++) for(let i=0;i<P;i++){ let cls, st;
    if(Math.random()<sp){ cls="spk can"; st="--s:"+rnd(10,20).toFixed(1)+"px;background:"+sparks[Math.floor(Math.random()*sparks.length)]; }
    else { const col=colors[Math.floor(Math.random()*colors.length)];
      if(hearts && Math.random()<.33){ cls="can ht"; st="--s:"+rnd(10,17).toFixed(1)+"px;background:"
        +(htBg[col]||(htBg[col]="radial-gradient(circle at 32% 28%,#fff 0 9%,"+col+" 36%,"+mixHex(col,"#000000",.15)+" 100%)")); }
      else { cls="can fp"; st="background:"+col+(Math.random()>.5 ? ";border-radius:50%" : "")+";--fl:"+rnd(.22,.55).toFixed(2)+"s"; } }
    const wave = fin ? w*.5+(w ? rnd(0,.08) : 0) : tier===3 && i>=P*.6 ? .35 : 0;   // an unlock fires a second, smaller volley; Finish 1–3 full ones
    const by=-rnd(.48, w===1 ? .95 : .9)*vh, f=fallOut(vh+8+by, 16), dl=.06+wave+Math.random()*.12, life=f.t/.72; ms=Math.max(ms,(dl+life)*1000);
    html.push('<i class="'+cls+'" style="'+st+";left:"+(side? vw+6 : -6)+"px;top:"+(vh+8)+"px;--bx:"+((side?-1:1)*rnd(.12,.62)*vw).toFixed(0)+"px;--by:"+by.toFixed(0)
      +"px;--dy:"+f.dy.toFixed(0)+"px;--sw:"+rnd(-30,30).toFixed(0)+"px;--life:"+life.toFixed(2)+"s;--dl:"+dl.toFixed(3)+"s;--sz:"+(0.7+Math.random()*1.2).toFixed(2)
      +";--r0:"+rnd(0,360).toFixed(0)+"deg;--rot:"+((Math.random()<.5?-1:1)*rnd(360,900)).toFixed(0)+'deg"></i>');
  }
  c.innerHTML=html.join("");
  return { el:c, ms };
}
// The exploding tile, every accent: half 4-point sparks (a few large ones), then sequins and holographic flakes, in
// --glit-1…6. opts.box is the tile ({x,y,w,h,rad}, or the whole screen with screen:true). Each piece starts on the
// tile (two thirds on its rounded edge, the rest across its face) and flies out from the tile's centre, further the
// further out it sat, then falls with sway until it has left the bottom of the screen (fallOut). A small tile (an achievement) still
// throws across about a card's width, and pieces that would leave the screen bounce back in, so the burst stays
// centred on the tile. Over the tile: a short accent sheen (.tflash) with a light sweep; PRs add a shock-wave ring
// the tile's shape, unlocks a second ring and a second, smaller wave. Off-target (screen), the pieces break off the
// screen edges and fall inward behind a soft edge glow. Pink adds candy hearts (glossy, they flutter rather than
// spin), a few small 5-point stars and --holo foil flakes; a star moment keeps its white/gold sparkles.
const GLIT_SHARE=[30,15,10,25,12,8];
function glitter(tier, opts, low){
  const cs=getComputedStyle(document.documentElement), a=accentHex(), dflt=[a, mixHex(a,"#ffffff",.35), mixHex(a,"#ffffff",.6), "#ffffff", "#f6d38a", mixHex(a,"#000000",.2)];
  const cols=GLIT_SHARE.map((_,i)=>cs.getPropertyValue("--glit-"+(i+1)).trim()||dflt[i]);
  const pinkish=accentId()==="pink", holo=pinkish ? cs.getPropertyValue("--holo").trim().replace(/"/g,"'") : "", gloss=cs.getPropertyValue("--heart-gloss").trim()||"#fff";
  let N=opts.pieces||[0,140,168,172][tier]; if(opts.finale && opts.finale.prs>=2) N=Math.min(N,150); if(low) N=Math.round(N/2);
  const K=[0,.5,.62,.72][tier], V=[0,[40,130],[60,170],[70,200]][tier];
  const rnd=(a,b)=>a+Math.random()*(b-a), vw=innerWidth, vh=innerHeight;
  const pick=()=>{ let r=Math.random()*100; for(let i=0;i<cols.length;i++){ r-=GLIT_SHARE[i]; if(r<0) return cols[i]; } return cols[0]; };
  const fx=!!(window.CSS && CSS.supports && CSS.supports("translate","1px"));
  const B=opts.box, scr=!!B.screen, cx=B.x+B.w/2, cy=B.y+B.h/2, hw=B.w/2, hh=B.h/2, rad=B.rad||0;
  const reach=scr ? 0 : Math.max(0, Math.min(vw*.46, 180)-Math.max(hw,hh));   // a small tile still throws ~a card's width
  const lift=scr ? 0 : Math.max(0, Math.min(1, (cy/vh-.5)/.35))*[0,150,190,210][tier];   // a tile low on the screen throws upward, like a fountain
  const c=document.createElement("div"); c.className="glitter boom"+(fx?"":" fb");
  const f=document.createDocumentFragment(), n2=tier===3?Math.round(N*.22):0; let ms=0;
  // a star moment: a quarter of the pieces are white/gold 4-point star sparkles (gold and champagne on light, where white vanishes)
  const stc = opts.stars ? (document.documentElement.classList.contains("dark") ? ["#ffffff","#ffffff","#ffd60a","#f6d38a"] : ["#f5b400","#e0a800","#d9a94a"]) : null;
  const box=(cls, x, y, w, h, r, extra)=>{ const e=document.createElement("b"); e.className=cls;
    e.style.cssText="left:"+x.toFixed(1)+"px;top:"+y.toFixed(1)+"px;width:"+w.toFixed(1)+"px;height:"+h.toFixed(1)+"px;border-radius:"+r.toFixed(1)+"px"+(extra||""); return e; };
  if(fx){
    if(scr) f.appendChild(box("tflash scr", 0, 0, vw, vh, 0));
    else { const fl=box("tflash", B.x, B.y, B.w, B.h, rad); fl.appendChild(document.createElement("u")); f.appendChild(fl);
      const rings = opts.rings!=null ? opts.rings : opts.finale ? Math.min(3, 1+(opts.finale.prs||0)) : tier===3?2:tier===2?1:0;   // Finish: one ring, +1 a PR, up to 3
      for(let k=0;k<rings;k++) f.appendChild(box("tring", B.x, B.y, B.w, B.h, rad,
        ";--rs:"+[B.w,B.h].map(d=>(1+Math.min(1.2, 110/Math.max(40,d))*(k?1.3:1)).toFixed(2)).join(" ")+";--dl:"+(.05+k*.2).toFixed(2)+"s")); }   // grows ~110px each way, whatever its shape
  }
  // a point on the tile's rounded edge, u in 0…1 around it (corners follow the radius), pulled in by j px
  // segments clockwise from the top-left: top, TR corner, right, BR corner, bottom, BL corner, left, TL corner
  const SX=B.w-2*rad, SY=B.h-2*rad, Q=Math.PI*rad/2, SEG=[SX,Q,SY,Q,SX,Q,SY,Q], per=2*(SX+SY)+4*Q,
    X0=B.x+rad, X1=B.x+B.w-rad, Y0=B.y+rad, Y1=B.y+B.h-rad;
  let ex=cx, ey=cy;
  const sqBg={}, htBg={}, flBg={};   // one gradient string per colour, per burst
  const html=new Array(N);
  const edge=(u, j)=>{ let d=u*per, k=0, kl=-1;
    for(;k<8;k++){ const L=SEG[k]; if(!(L>0)) continue; kl=k; if(d<=L) break; d-=L; }
    if(k===8){ if(kl<0){ ex=cx; ey=cy; return; } k=kl; d=SEG[k]; }
    if(k&1){ const rj=Math.max(0,rad-j), t=(k-1)*Math.PI/4-Math.PI/2+d/rad, ox=k===1||k===3 ? X1 : X0, oy=k===3||k===5 ? Y1 : Y0;
      ex=ox+Math.cos(t)*rj; ey=oy+Math.sin(t)*rj; }
    else if(k===0){ ex=X0+d; ey=B.y+j; } else if(k===2){ ex=B.x+B.w-j; ey=Y0+d; }
    else if(k===4){ ex=X1-d; ey=B.y+B.h-j; } else { ex=B.x+j; ey=Y1-d; } };
  for(let i=0;i<N;i++){
    const w2=i>=N-n2;   // an unlock's second wave, from the face of the tile
    const onEdge = scr || (!w2 && Math.random()<.56);
    let px, py;
    if(onEdge){ edge(Math.random(), scr ? -6 : rnd(0,5)); px=ex; py=ey; }
    else { px=B.x+B.w*(.5+(Math.random()-.5)*.92); py=B.y+B.h*(.5+(Math.random()-.5)*.92); }
    if(opts.up && py>cy) py=2*cy-py;   // opts.up: the lower half starts from the upper half, clear of the row below
    const nx=(px-cx)/Math.max(hw,1), ny=(py-cy)/Math.max(hh,1), dn=Math.min(1.5,Math.hypot(nx,ny)), dist=Math.hypot(px-cx,py-cy);
    // out from the centre (direction taken on the tile's own proportions, so a wide button still throws up and down)
    let ang=Math.atan2(ny,nx)+rnd(-.38,.38), push;
    if(scr){ ang+=Math.PI; push=rnd(30,140); }                     // the screen edges throw inward, a little
    else push=(onEdge ? .45+.75*Math.pow(Math.random(),1.2) : .1+.6*Math.pow(Math.random(),1.5))*(K*dist*(w2?.55:1)+rnd(V[0],V[1])*(.45+.55*Math.min(1,dn))
      +reach*(onEdge ? rnd(.45,1) : rnd(.1,.6)));   // the face crumbles, the edge flies
    let bx=Math.cos(ang)*push, by=Math.sin(ang)*push-(scr?0:rnd(0,40)+lift*rnd(.4,1));
    if(opts.up && by>0){ bx*=1.25; by*=.3; }   // opts.up (a PR set): what flies down goes sideways, off the fields below
    if(!scr && (px+bx<10 || px+bx>vw-10)) bx=-bx*.8;   // bounce back in off the screen's side, so a tile by the edge still bursts both ways
    const C=pick(), k=Math.random(); let cls, sz, bg, r0="0deg", rot="0deg";
    if(stc && i%4===1){ cls="sp star"; sz = Math.random()<.2 ? rnd(24,34) : rnd(12,22); bg=stc[Math.floor(Math.random()*stc.length)]; rot=((Math.random()<.5?-1:1)*rnd(45,120)).toFixed(0)+"deg"; }
    else if(pinkish && k<.16){ const H=onEdge||Math.random()<.5 ? C : cols[3];   // candy hearts; on the face, pearl-pink
      cls="ht"; sz = Math.random()<.15 ? rnd(16,22) : rnd(9,15);
      bg=htBg[H]||(htBg[H]="radial-gradient(circle at 32% 28%,"+gloss+" 0 9%,"+H+" 36%,"+mixHex(H,"#000000",.15)+" 100%)");
      r0=rnd(-25,25).toFixed(0)+"deg"; rot=rnd(-30,30).toFixed(0)+"deg"; }
    else if(pinkish && k<.2){ cls="st5"; sz=rnd(8,13); bg = Math.random()<.5 ? cols[4] : cols[3]; rot=((Math.random()<.5?-1:1)*rnd(60,140)).toFixed(0)+"deg"; }
    else if(k<.5){ cls="sp"; sz = Math.random()<.08 ? rnd(22,30) : onEdge ? rnd(12,22) : rnd(10,20); bg = Math.random()<(onEdge||scr?.3:.55) ? cols[3] : C;   // the face glints whiter, so it shows on the tile's own colour
    rot=((Math.random()<.5?-1:1)*rnd(90,220)).toFixed(0)+"deg"; }
    else if(k<.8){ cls="sq"; sz=rnd(4,8);   // edge sequins are domed; the face's crumbs stay flat (cheaper to paint)
      bg = onEdge ? sqBg[C]||(sqBg[C]="radial-gradient(circle at 35% 35%,#fff 0 18%,"+C+" 45%,"+mixHex(C,"#000000",.3)+" 100%)") : C; }
    else { cls="fl"; sz=rnd(4,7); bg = holo || flBg[C]||(flBg[C]="linear-gradient(135deg,"+C+",#fff 50%,"+C+")"); r0="45deg"; }
    const fo=fallOut(py+by, sz), dl=(w2?.36:.04)+Math.random()*(w2?.12:.06), life=fo.t/.84;   // the burst is the first 16% of its life
    ms=Math.max(ms,(life+dl)*1000);
    html[i]='<i class="'+cls+' t'+(i%2)+'" style="left:'+px.toFixed(1)+'px;top:'+py.toFixed(1)+'px;--s:'+sz.toFixed(1)+'px;background:'+bg
      +';--bx:'+bx.toFixed(1)+'px;--by:'+by.toFixed(1)+'px;--dy:'+fo.dy.toFixed(0)
      +'px;--sw:'+rnd(-20,20).toFixed(1)+'px;--life:'+life.toFixed(2)+'s;--dl:'+dl.toFixed(3)+'s;--r0:'+r0+';--rot:'+rot+'"></i>';
  }
  if(opts.finale && fx){ const fw=fireworks(opts, low, cols, stc); html.push(...fw.html); ms=Math.max(ms, fw.ms); }
  c.innerHTML=html.join("");   // one parse for all the pieces (much cheaper than ~170 cssText sets)
  c.prepend(f);   // the sheen and rings sit under the pieces
  return { el:c, ms };
}

// ================= plans sheet =================
// Each animatable chart registers a redraw closure keyed by its canvas id. On sheet open we replay it
// with progress 0→1, so the PLOTTED DATA grows in (bars rise, lines draw, wedges expand) while the axes
// stay put — the same feel as the home spotlight.
let _figFns={};
function animateFig(id){
  const fn=_figFns[id], c=$(id); if(!fn||!c||!c.offsetParent) return;
  if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches){ fn(1); return; }
  const start=Date.now(), dur=1000;
  (function frame(){ const p=Math.min(1,(Date.now()-start)/dur), e=1-Math.pow(1-p,4); fn(e); if(p<1) requestAnimationFrame(frame); })();
}
function openSheet(s){ $("scrim"+s).classList.add("show"); const sh=$("sheet"+s); if(sh) sh.classList.add("show");
  if(sh && sh.classList.contains("detailsheet")) setTimeout(()=>{ sh.querySelectorAll(".sheetbody canvas").forEach(cv=>{ if(cv.id) animateFig(cv.id); }); }, 170);
}
function closeSheet(s){ $("scrim"+s).classList.remove("show"); $("sheet"+s).classList.remove("show"); if(s==="Share"){ clearTimeout(_burstArm); _burstArm=0; } if(s==="Info"&&FIG.stop()&&!bvOpen) heroBody(); }   // the 3D figure borrowed the avatar: hand it back (the session card on Workout, else the Me card)
$("closePlans").onclick=()=>closeSheet("Plans");
$("scrimPlans").onclick=()=>closeSheet("Plans");
// move the "set-once" groups (body details, appearance, account, data) off Me into the Settings sheet
(function(){ const body=$("settingsBody"); if(!body) return; ["setBody","setMisc"].forEach(id=>{ const el=$(id); if(el) body.appendChild(el); }); })();
// the goal weight's row under Goals and limits
function placeGoalBlock(){
  $("goalFold").hidden=hsHide(); $("goalV").textContent=settings.goalTarget!=null?"· "+settings.goalTarget+" kg":"· Not set";
  if($("goalStart")) $("goalStart").value = settings.goalStart!=null ? settings.goalStart : "";
  if($("goalTarget")) $("goalTarget").value = settings.goalTarget!=null ? settings.goalTarget : "";
}
$("openSettings").onclick=()=>{ renderDash(); renderAccount(); if($("setRestDefault")) $("setRestDefault").value=tmrFmt(settings.restSec||180); renderTipSeg(); renderTipModeSeg(); renderTravel(); openSheet("Settings"); };
$("settingsClose").onclick=()=>closeSheet("Settings");
if($("setRestDefault")) $("setRestDefault").onchange=e=>{ const sec=parseRest(e.target.value); if(sec){ settings.restSec=Math.max(5,Math.min(1800,Math.round(sec))); sset("settings",settings); } e.target.value=tmrFmt(settings.restSec||180); };
$("scrimSettings").onclick=()=>closeSheet("Settings");
// Friends sheet (the people) — opened from the Overview presence rail or Settings → Friends
function openFriends(){ renderFriends(); openSheet("Friends"); if(cloudReady() && dbHardened) coach("dmFriend","Tap a friend to open their profile · long-press to message them."); }
if($("friendsClose")) $("friendsClose").onclick=()=>closeSheet("Friends");
if($("scrimFriends")) $("scrimFriends").onclick=()=>closeSheet("Friends");
// end-to-end encrypted messages: open from the Friends hub
if($("ovMessages")) $("ovMessages").onclick=openMessages;   // the single inbox entry — overview chat icon
if($("msgBackupNav")) $("msgBackupNav").onclick=promptBackup;   // permanent home for key backup / change passphrase
function closeMessages(){ set_MsgThreadUid(null); closeReactUI(); if(_msgThreadChan){ try{ sb.removeChannel(_msgThreadChan); }catch(e){} set_MsgThreadChan(null); } closeSheet("Messages"); }
if($("msgClose")) $("msgClose").onclick=closeMessages;
if($("scrimMessages")) $("scrimMessages").onclick=closeMessages;
if($("msgBack")) $("msgBack").onclick=()=> _msgThreadUid?renderConversations():closeMessages();
if($("manageFriends")) $("manageFriends").onclick=()=>{ closeSheet("Settings"); openFriends(); };
// the signed-out CTA and the "Sharing & privacy" link both route into Settings → Account & sync
if($("friendsCTA")) $("friendsCTA").onclick=()=>{ closeSheet("Friends"); goAccount(); };
if($("friendsToSharing")) $("friendsToSharing").onclick=()=>{ closeSheet("Friends"); goAccount(); };
if($("feedCTA")) $("feedCTA").onclick=goAccount;   // signed-out overview feed prompt → Account & sync
// friend profile sheet
if($("profClose")) $("profClose").onclick=()=>closeSheet("Profile");
if($("scrimProfile")) $("scrimProfile").onclick=()=>closeSheet("Profile");
// avatar editor sheet
if($("avatarClose")) $("avatarClose").onclick=()=>closeSheet("Avatar");
if($("scrimAvatar")) $("scrimAvatar").onclick=()=>closeSheet("Avatar");
if($("avInitials")) $("avInitials").onclick=()=>{ _avEditEmoji=null; _avEditIcon=null; saveAvatar(); };
$("goalSave").onclick=async()=>{ const s=parseFloat($("goalStart").value),g=parseFloat($("goalTarget").value);
  if(isNaN(s)||isNaN(g)||g===s){ toast("Enter a start and a goal weight"); return; }
  settings.goalStart=s; settings.goalTarget=g; await sset("settings",settings); renderDash(); placeGoalBlock();
  toast("Goal saved"); };
if($("bwGoalBtn")) $("bwGoalBtn").onclick=()=>ovAct("goal");
// objective selector (Me) + first-run onboarding
// --- changes to objective/focus aren't saved until confirmed via an inline prompt right under the control ---
let _pendFocus=null, _pendObj=null;
function showInlineConfirm(boxId, msg, apply){
  const box=$(boxId); if(!box) return;
  box.innerHTML='<span class="icmsg">'+esc(msg)+'</span><span class="icbtns"><button class="iccancel">Cancel</button><button class="icok">Confirm</button></span>';
  box.classList.add("show");
  box.querySelector(".iccancel").onclick=cancelPending;
  box.querySelector(".icok").onclick=async()=>{ await apply(); };
}
function cancelPending(){ _pendFocus=null; _pendObj=null; ["objConfirm","focusConfirm"].forEach(id=>{ const b=$(id); if(b){ b.classList.remove("show"); b.innerHTML=""; } }); renderObjective(); }
document.querySelectorAll("#objChips .chip").forEach(c=> c.onclick=()=>{
  if(c.dataset.v===settings.objective && !_pendObj){ return; }
  _pendObj=c.dataset.v;
  document.querySelectorAll("#objChips .chip").forEach(x=>{ const on=x.dataset.v===_pendObj; x.classList.toggle("on",on); x.classList.toggle("pending",on); });
  showInlineConfirm("objConfirm", "Set your objective to “"+(OBJ_LABELS[_pendObj]||_pendObj)+"”?", async()=>{ const v=_pendObj; _pendObj=null; await setObjective(v); });
});
document.querySelectorAll("#onboardWrap .obopt").forEach(b=> b.onclick=()=> setObjective(b.dataset.obj));

// ================= pages / bottom tab bar =================
function showTab(name){
  clearTimeout(_burstArm); _burstArm=0;   // a burst waiting for the share card has nothing to land on now
  if(typeof cancelPending==="function") cancelPending();   // drop any unconfirmed objective/focus change on navigation
  if(window.__revealBar) window.__revealBar();             // always show the tab bar when switching tabs
  if(_finPadDrop) _finPadDrop();                           // a post-Finish spacer goes with the page change
  if(window.closeWkMenu) window.closeWkMenu(false);        // the Workout mode menu stays with its page
  document.querySelectorAll(".page").forEach(p=> p.classList.toggle("active", p.dataset.tab===name));
  document.querySelectorAll(".tabitem").forEach(t=> t.classList.toggle("active", t.dataset.tab===name));
  if(window.__pageGo) window.__pageGo(name); else { try{ window.scrollTo(0,0); }catch(e){} }
  if(name==="me"){
    $("goalStart").value=settings.goalStart||""; $("goalTarget").value=settings.goalTarget||"";
    $("heightIn").value=settings.heightCm||""; $("bfIn").value=settings.bodyfatPct||""; $("nameIn").value=settings.name||""; if($("ageIn")) $("ageIn").value=settings.age||"";
    renderDash(); renderAccount(); animateProgBars();
    const t=Date.now(); setTimeout(()=>maybeStarIntro(t), 450);   // once, after the first count of your history
  } else if(name==="workout"){
    if(settings.sessView==="body") renderSessionRose();   // the session card's body takes the one 3D view back from the Me card
    if(settings.surprise && !sessionUnderway() && !(draft["free"]&&draft["free"].spon)) loadSurprise();
    coach("workout","Tap a set to log your weight × reps. The coach tracks each exercise across all your plans, so progress carries over.");
  } else if(name==="overview"){
    _stepDone=null; _ovAll=false;
    renderOverview(); renderAccount();
    const t=Date.now(); setTimeout(()=>maybeStarIntro(t), 450);
  }
}
document.querySelectorAll(".tabitem").forEach(t=> t.onclick=()=> showTab(t.dataset.tab));
// SCROLL-LINKED tab bar (REVERSED): the bar tracks your scroll 1:1 — it slides UP INTO view as you scroll
// DOWN, and slides DOWN OUT of view as you scroll UP, at the same speed in both directions (no fixed-duration
// snap). window.__revealBar smoothly re-shows it on tab switch (tap or swipe) so the nav stays reachable.
// At the BOTTOM of the content the bar always stays present (fills the end-of-scroll space, absorbs bounce).
// Per-page scrollTop tracking (el._barLastY) so swiping between tabs can't jump it.
(function(){
  const bar=document.querySelector(".tabbar"); if(!bar) return;
  const EASE="transform .3s cubic-bezier(.4,0,.2,1)";   // smooth glide for programmatic reveals (tab switch / top)
  let offset=0, maxOff=120;
  function measure(){ maxOff=Math.round((bar.offsetHeight||100)*1.18); }   // px needed to tuck it fully off-screen
  function render(snap){
    bar.style.transition   = snap ? EASE : "none";        // snap=smooth glide; otherwise follow the finger 1:1
    bar.style.transform    = offset>0 ? "translateY("+offset+"px)" : "";
    bar.style.pointerEvents = offset>=maxOff-1 ? "none" : "";
  }
  // Re-show smoothly (called on every tab switch, tap or swipe) and re-anchor the active page's scroll.
  window.__revealBar=function(){ offset=0; render(true); const a=document.querySelector(".page.active"); if(a) a._barLastY=a.scrollTop; };
  function onScroll(e){
    const el=e.target; if(!el || !el.classList || !el.classList.contains("page") || !el.classList.contains("active")) return;
    const y=el.scrollTop;
    const prev = (el._barLastY==null) ? y : el._barLastY;
    el._barLastY = y;
    // At the bottom of the content the bar STAYS present (and absorbs iOS's rubber-band bounce, whose
    // settle-back would otherwise read as a scroll-up and hide it). This also fills what would be empty
    // space below the last item. Also covers short, non-scrolling pages (always at-bottom → bar shown).
    if(y + el.clientHeight >= el.scrollHeight - 4){ if(offset!==0){ offset=0; render(true); } return; }
    const dy=y-prev; if(dy===0) return;
    offset=Math.max(0, Math.min(maxOff, offset - dy));               // scroll DOWN (dy>0) → reveal; scroll UP → hide; clamped, 1:1
    render(false);
  }
  measure();
  window.addEventListener("resize", measure);
  document.querySelectorAll(".page").forEach(p=> p.addEventListener("scroll", onScroll, {passive:true}));
})();
// drag the three pages with your finger — Overview ↔ Workout ↔ Me track 1:1, snapping to the nearest on release
(function(){
  const ORDER=["overview","workout","me"];
  const pages=ORDER.map(n=>document.querySelector('.page[data-tab="'+n+'"]'));
  if(pages.some(p=>!p)) return;                          // structure changed — leave tab buttons as the fallback
  const shell=document.createElement("div"); shell.id="shell";          // fixed flex column: content fills, tab bar is the bottom row
  const pager=document.createElement("div"); pager.id="pager";
  const track=document.createElement("div"); track.id="track"; pager.appendChild(track);
  pages[0].parentNode.insertBefore(shell, pages[0]);
  shell.appendChild(pager);
  pages.forEach(p=> track.appendChild(p));               // all three pages move into the swipe track, in tab order
  const tabbar=document.querySelector(".tabbar"); if(tabbar) shell.appendChild(tabbar);  // overlay tab bar, painted last
  // Shell height is pure CSS 100vh — NO JS height-setting (see the #shell rule). On the installed iOS PWA,
  // reading visualViewport.height/innerHeight at launch returns a stale/short value (the DYNAMIC viewport
  // isn't initialized until a geometry change), which is exactly the cold-launch blank-strip bug; 100dvh has
  // the same flaw. 100vh is the static large viewport, correct from cold start in standalone, so we let CSS own it.
  const W=()=> pager.clientWidth || window.innerWidth;
  const curTab=()=>{ const a=document.querySelector(".page.active"); return a?a.dataset.tab:"overview"; };
  const clamp=(v,a,b)=> v<a?a:(v>b?b:v);
  // iOS-style rubber band: progressive resistance, asymptotes to ~the dimension
  const rubber=(over, dim)=> (1 - 1/(Math.abs(over)*0.55/dim + 1)) * dim * (over<0?-1:1);
  let idx=Math.max(0, ORDER.indexOf(curTab()));
  let tx=0;                                                        // the track's position (px) while a finger drags it
  const apply=()=>{ track.style.transform="translateX("+tx+"px)"; };
  // a settled page is placed in % of the track (the pager's width), so it stays square through any width change with no
  // resize handling: on rotation iOS can fire resize before the new width is laid out, and a px offset measured then was stale
  function place(i, animate, ms){ idx=Math.min(2,Math.max(0,i));
    track.style.transition = animate ? ("transform "+(ms||340)+"ms cubic-bezier(.32,.72,0,1)") : "none";
    track.style.transform="translateX("+(-idx*100)+"%)"; }
  window.__pageGo=(name)=>{ const i=ORDER.indexOf(name); if(i>=0 && i!==idx) place(i, true); };
  place(idx, false);
  // the pager clips its overflow but can still be scrolled sideways from script (scrollIntoView, focus on a page that's
  // sliding in), which would shift every page; hold it at 0
  pager.addEventListener("scroll", ()=>{ if(pager.scrollLeft) pager.scrollLeft=0; }, {passive:true});

  // don't hijack gestures meant for an input, canvas, button, horizontal strip, drag handle, the tab bar, or an open sheet
  const blocked=el=>{ for(let n=el; n && n!==document.body; n=n.parentElement){
    if(n.matches && n.matches('input,textarea,select,canvas,button,[data-act="grip"],.seg,.sexseg,.appearance,.chips,.tabbar,.sheet')) return true;
    const ox=getComputedStyle(n).overflowX; if((ox==="auto"||ox==="scroll") && n.scrollWidth>n.clientWidth+4) return true;
  } return false; };
  let x0=0, y0=0, armed=false, locked=false, dragging=false, lastX=0, lastT=0, vx=0, fromRow=null;
  pager.addEventListener("touchstart",e=>{
    if(e.touches.length!==1 || document.querySelector(".sheet.show, #onboardWrap.show") || blocked(e.target)){ armed=false; return; }
    x0=lastX=e.touches[0].clientX; y0=e.touches[0].clientY; lastT=Date.now(); vx=0; fromRow=e.target.closest(".setrow");
    armed=true; locked=false; dragging=false; track.style.transition="none";
  },{passive:true});
  pager.addEventListener("touchmove",e=>{
    if(!armed) return;
    const x=e.touches[0].clientX, y=e.touches[0].clientY, dx=x-x0, dy=y-y0;
    if(!locked){
      const adx=Math.abs(dx), ady=Math.abs(dy);
      if(adx<6 && ady<6) return;                                   // tiny deadzone, then decide quickly
      if(adx <= ady*1.2){ armed=false; return; }                   // vertical OR diagonal → let the page scroll (the common intent)
      if(fromRow && (dx<0 || fromRow.classList.contains("swiped"))){ armed=false; return; }   // a set row's swipe-to-delete
      locked=true; dragging=true;                                  // only a clearly horizontal drag pages between tabs
    }
    e.preventDefault();                                            // own the horizontal gesture
    const tm=Date.now(), dt=tm-lastT; if(dt>0){ vx=0.8*((x-lastX)/dt)+0.2*vx; lastX=x; lastT=tm; }  // smoothed px/ms
    const W0=W(); let nx=-idx*W0+dx;                               // 1:1 with the finger between pages…
    if(nx>0) nx=rubber(nx, W0);                                    // …only the two outer edges resist
    else if(nx<-2*W0) nx=-2*W0 + rubber(nx+2*W0, W0);
    tx=nx; apply();
  },{passive:false});
  const end=e=>{
    if(!armed) return; armed=false; if(!dragging){ return; } dragging=false;
    const W0=W(), dxe=(e.changedTouches?e.changedTouches[0].clientX-x0:0), proj=dxe + vx*150;  // momentum-projected landing
    const flick=Math.abs(vx)>0.3;                                  // a deliberate flick commits regardless of distance
    let target=idx;
    if((proj <= -W0*0.3 || (flick && vx<0)) && idx<2) target=idx+1;
    else if((proj >= W0*0.3 || (flick && vx>0)) && idx>0) target=idx-1;
    const remain=Math.abs(-target*W0 - tx);
    const ms=clamp(Math.round(remain/Math.max(Math.abs(vx),0.9)), 200, 420);  // continue the throw's momentum into the settle
    place(target, true, ms);
    if(ORDER[target]!==curTab()) showTab(ORDER[target]);          // highlight tab + render (place owns the visual)
  };
  pager.addEventListener("touchend",end,{passive:true});
  pager.addEventListener("touchcancel",end,{passive:true});
})();
// hide the tab bar while a field is focused — the keyboard otherwise floats a bottom-anchored bar up.
// restore is belt-and-braces: blur, any tap, and viewport changes all bring it back once nothing's focused.
(function(){
  const isField=el=> el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select,[contenteditable="true"]');
  const vv=window.visualViewport;
  const hide=()=> document.body.classList.add("kb");
  const show=()=>{ if(!isField(document.activeElement)) document.body.classList.remove("kb"); };
  document.addEventListener("focusin", e=>{ if(isField(e.target)) hide(); }, true);
  document.addEventListener("focusout", ()=> setTimeout(show, 80), true);
  document.addEventListener("touchend", ()=> setTimeout(show, 0), {passive:true});   // a tap always restores it if no field is focused
  window.addEventListener("pageshow", ()=> setTimeout(show, 0));
  if(vv){ vv.addEventListener("resize", show); }   // resize only — scroll fires constantly and would churn
  // fitSheetsToKeyboard: the keyboard covers the bottom of the screen without shrinking the page, so a sheet anchored
  // there would keep its lower part, and the field you type in, under the keys, and iOS would scroll the whole app to
  // chase the field. While a field has the keyboard, open sheets stand on it instead (html.kbsheet, --kb) and fit the
  // visible height (--vvh). The keyboard's height is what the visual viewport lost from the bottom of the layout one.
  if(!vv) return;
  const root=document.documentElement; let raf=0;
  const fit=()=>{ raf=0;
    const kb=Math.max(0, Math.round(root.clientHeight - vv.height - vv.offsetTop));
    const on=kb>80 && isField(document.activeElement) && !!document.querySelector(".sheet.show");
    if(on){ root.style.setProperty("--kb", kb+"px"); root.style.setProperty("--vvh", Math.round(vv.height)+"px"); }
    root.classList.toggle("kbsheet", on); };
  const req=()=>{ if(!raf) raf=requestAnimationFrame(fit); };
  vv.addEventListener("resize", req); vv.addEventListener("scroll", req);
  document.addEventListener("focusin", req, true);
  document.addEventListener("focusout", ()=> setTimeout(req, 80), true);
})();
$("bodySave").onclick=async()=>{
  const h=parseFloat($("heightIn").value), bf=parseFloat($("bfIn").value), a=parseInt($("ageIn").value);
  settings.heightCm = (!isNaN(h)&&h>=100&&h<=250) ? h : null;
  settings.bodyfatPct = (!isNaN(bf)&&bf>=2&&bf<=60) ? bf : null;
  settings.age = (!isNaN(a)&&a>=12&&a<=100) ? a : null;
  await sset("settings",settings); renderDash(); toast("Body details saved");
};
document.querySelectorAll("#sexSeg .s").forEach(s=> s.onclick=async()=>{ settings.sex=s.dataset.sex; await sset("settings",settings); renderDash(); });
document.querySelectorAll("#expSeg .s").forEach(s=> s.onclick=async()=>{ settings.exp=s.dataset.exp; await sset("settings",settings); renderDash(); });
$("nameIn").onchange=async()=>{ settings.name=$("nameIn").value.trim().slice(0,24); await sset("settings",settings); };

function renderPlanList(){
  const wrap=$("planList"); wrap.innerHTML="";
  plans.forEach(p=>{
    const active=p.id===settings.activePlanId;
    const sc=planScores(p);
    const item=document.createElement("div"); item.className="planitem";
    const row=document.createElement("div"); row.className="planrow"+(active?" active":"");
    row.innerHTML=`<div class="info"><div class="prhead"><span class="nm">${esc(p.name)}${active?' <span class="actag">Active</span>':''}</span>
        <button class="edit share" aria-label="Share ${esc(p.name)}">Share</button><button class="edit" aria-label="Edit ${esc(p.name)}">Edit</button></div>
        <div class="meta">${esc(planMeta(p))}</div>
        <div class="pscores"><span class="psc pscbtn" data-bal="1"><b>Balance</b> ${sc.balance}<small>/5</small> <span class="psccar">›</span></span><span class="psc"><b>Hypertrophy</b> ${sc.hyp}<small>/5</small></span></div></div>`;
    row.querySelector(".info").onclick=async(ev)=>{ if(ev.target.closest(".pscbtn,.edit")) return;   // Balance chip reveals the plan's rose; Share/Edit have their own handlers
      settings.activePlanId=p.id; settings.planStartAt=Date.now(); freeMode=false; swaps={}; const ni=nextRotateIndex(p); curWk=ni>=0?ni:0;
      await sset("settings",settings); renderAll(); closeSheet("Plans"); toast("Switched to "+p.name); };
    row.querySelector(".share").onclick=()=>openShare(p);
    row.querySelector(".edit:not(.share)").onclick=()=>{ closeSheet("Plans"); openEditor(p); };
    item.appendChild(row);
    // plan balance lives with the plan: tap the Balance chip to reveal this plan's projected-balance rose
    const bWrap=document.createElement("div"); bWrap.className="planbal"; bWrap.style.display="none";
    const bc=document.createElement("canvas"); bc.id="planbal_"+p.id; bc.width=720; bc.height=720; bc.className="planbalc";
    const bCap=document.createElement("p"); bCap.className="planbalcap";
    bWrap.appendChild(bc); bWrap.appendChild(bCap); item.appendChild(bWrap);
    row.querySelector(".pscbtn").onclick=(ev)=>{ ev.stopPropagation();
      const car=row.querySelector(".psccar");
      if(bWrap.style.display!=="none"){ bWrap.style.display="none"; if(car) car.style.transform=""; return; }
      bWrap.style.display="block"; if(car) car.style.transform="rotate(90deg)";
      const {totals}=planVolume(p);
      drawRadar(totals, bc.id, null, false, false);   // the plan's balance SHAPE (labelled); a plan cycle has no weekly target
      bCap.textContent="Balance "+sc.balance+"/5 — a fuller, rounder rose means more even coverage across muscles.";
    };
    wrap.appendChild(item);
  });
}
$("newPlan").onclick=()=>{ closeSheet("Plans"); openEditor(null); };

// ================= editor =================
function openEditor(plan){
  const isNew=!plan;
  editing = plan ? JSON.parse(JSON.stringify(plan))
                 : { id:"plan"+Date.now(), name:"", workouts:[{name:"Day 1", sub:"", rotate:true, ex:[{n:"",t:"3 × 8",s:3}]}] };
  $("edTitle").textContent = isNew?"New Plan":"Edit Plan";
  $("edName").value = editing.name;
  $("edDelete").style.display = isNew?"none":"block";
  renderEditor(); openSheet("Ed");
  coach("editor","Drag the ⠿ handle to reorder moves, tap the flame to superset two exercises, and add alternatives under each.");
}
function renderEditor(){
  const wrap=$("edWorkouts"); wrap.innerHTML="";
  editing.workouts.forEach((w,wi)=>{
    normalizeSS(w);
    const box=document.createElement("div"); box.className="ed-wk";
    let exHtml="";
    w.ex.forEach((e,ei)=>{ const linkedNext = ei<w.ex.length-1 && e.ss && e.ss===w.ex[ei+1].ss;
      exHtml+=`<div class="ed-ex${e.ss?' ss-on':''}" data-ei="${ei}">
      <div class="ed-ex-l1">
        <button class="exgrip" data-act="grip" aria-label="Drag to reorder">⠿</button>
        <input class="exn" placeholder="Exercise" value="${esc(e.n)}">
        <input class="ext" placeholder="3 × 8" value="${esc(e.t)}">
        <input class="exs" type="number" inputmode="numeric" placeholder="sets" value="${e.s}">
        ${ ei<w.ex.length-1 ? '<button class="exlink'+(linkedNext?' on':'')+'" data-act="sslink" title="Superset with the move below">'+ICON.flame+'</button>' : '<span class="exlink-sp"></span>' }
        <button class="del" data-act="delex">×</button>
      </div>
      <input class="exa" placeholder="alternatives (comma separated)" value="${esc((e.alts||[]).join(', '))}">
    </div>`; });
    box.innerHTML=`
      <div class="wkhead">
        <input class="wkn" placeholder="Workout name" value="${esc(w.name)}">
        <input class="wks" placeholder="subtitle" value="${esc(w.sub||'')}">
        <button class="del" data-act="delwk">×</button>
      </div>
      ${exHtml}
      <button class="miniadd" data-act="addex">+ Add exercise</button>
      <div class="rotwrap"><input type="checkbox" data-act="rot" ${w.rotate!==false?'checked':''}> counts toward rotation &amp; deload</div>`;
    box.dataset.wi=wi;
    wrap.appendChild(box);
  });
  bindEditor();
}
function readEditorDom(){
  // pull current field values into `editing` before structural changes
  editing.name=$("edName").value;
  document.querySelectorAll("#edWorkouts .ed-wk").forEach(box=>{
    const wi=+box.dataset.wi, w=editing.workouts[wi];
    w.name=box.querySelector(".wkn").value;
    w.sub=box.querySelector(".wks").value;
    w.rotate=box.querySelector('[data-act="rot"]').checked;
    box.querySelectorAll(".ed-ex").forEach(row=>{ const ei=+row.dataset.ei, e=w.ex[ei];
      e.n=row.querySelector(".exn").value; e.t=row.querySelector(".ext").value;
      e.s=Math.max(1,Math.min(10, parseInt(row.querySelector(".exs").value)||1));
      e.alts=row.querySelector(".exa").value.split(",").map(s=>s.trim()).filter(Boolean); });
  });
}
// drop stale superset tags left on non-adjacent moves (e.g. after a reorder or delete) and re-letter cleanly
function normalizeSS(w){ if(!w||!w.ex) return; const ex=w.ex, n=ex.length;
  const keep=[]; for(let i=0;i<n-1;i++) keep[i]=!!(ex[i].ss && ex[i].ss===ex[i+1].ss);
  ex.forEach(e=>{ delete e.ss; }); let code=97;
  for(let i=0;i<n-1;i++){ if(keep[i]){ if(!ex[i].ss) ex[i].ss=String.fromCharCode(code++); ex[i+1].ss=ex[i].ss; } }
}
// link/unlink an exercise with the one below it into a superset, then renumber the group tags cleanly
function toggleSS(w, ei){
  const ex=w.ex, n=ex.length; if(ei<0 || ei>=n-1) return;
  const linked=[]; for(let i=0;i<n-1;i++) linked[i]=!!(ex[i].ss && ex[i].ss===ex[i+1].ss);
  linked[ei]=!linked[ei];
  ex.forEach(e=>{ delete e.ss; });
  let code=97;
  for(let i=0;i<n-1;i++){ if(linked[i]){ if(!ex[i].ss) ex[i].ss=String.fromCharCode(code++); ex[i+1].ss=ex[i].ss; } }
}
function bindEditor(){
  document.querySelectorAll("#edWorkouts .ed-wk").forEach(box=>{
    const wi=+box.dataset.wi;
    box.querySelector('[data-act="addex"]').onclick=()=>{ readEditorDom(); editing.workouts[wi].ex.push({n:"",t:"3 × 8",s:3}); renderEditor(); };
    box.querySelector('[data-act="delwk"]').onclick=()=>{ readEditorDom(); if(editing.workouts.length>1) editing.workouts.splice(wi,1); else toast("Keep at least one workout"); renderEditor(); };
    box.querySelectorAll('[data-act="delex"]').forEach(b=>{ b.onclick=()=>{ readEditorDom();
      const ei=+b.closest(".ed-ex").dataset.ei; const w=editing.workouts[wi];
      if(w.ex.length>1) w.ex.splice(ei,1); else toast("Keep at least one exercise"); renderEditor(); }; });
    box.querySelectorAll('[data-act="sslink"]').forEach(btn=>{ btn.onclick=()=>{ readEditorDom();
      const ei=+btn.closest('.ed-ex').dataset.ei; toggleSS(editing.workouts[wi], ei); renderEditor(); }; });
    // drag a handle to reorder exercises within this workout
    box.querySelectorAll('.exgrip').forEach(handle=>{
      handle.addEventListener('pointerdown', e=>{
        e.preventDefault(); readEditorDom();
        const row=handle.closest('.ed-ex'); row.classList.add('dragging');
        const addBtn=box.querySelector('.miniadd');
        const onMove=ev=>{ ev.preventDefault(); const y=ev.clientY; let ref=null;
          box.querySelectorAll('.ed-ex').forEach(s=>{ if(s===row||ref) return; const rc=s.getBoundingClientRect(); if(y < rc.top+rc.height/2) ref=s; });
          box.insertBefore(row, ref||addBtn); };
        const onUp=()=>{ row.classList.remove('dragging');
          document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onUp);
          const order=Array.from(box.querySelectorAll('.ed-ex')).map(r=>+r.dataset.ei), old=editing.workouts[wi].ex;
          editing.workouts[wi].ex=order.map(ei=>old[ei]); renderEditor(); };
        document.addEventListener('pointermove', onMove, {passive:false}); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp);
      });
    });
  });
}
$("edAddWk").onclick=()=>{ readEditorDom(); editing.workouts.push({name:"Day "+(editing.workouts.length+1),sub:"",rotate:true,ex:[{n:"",t:"3 × 8",s:3}]}); renderEditor(); };
$("edCancel").onclick=()=>closeSheet("Ed");
$("scrimEd").onclick=()=>closeSheet("Ed");
$("edDelete").onclick=()=>{
  confirmAsk("Delete the plan “"+editing.name+"”? This can’t be undone.", "Delete plan", async()=>{
    setPlans(plans.filter(p=>p.id!==editing.id));
    if(!plans.length) setPlans(JSON.parse(JSON.stringify(DEFAULT_PLANS)));
    if(settings.activePlanId===editing.id) settings.activePlanId=plans[0].id;
    await sset("plans",plans); await sset("settings",settings);
    const ni=nextRotateIndex(activePlan()); curWk=ni>=0?ni:0;
    closeSheet("Ed"); renderAll(); toast("Plan deleted");
  });
};
$("edSave").onclick=async()=>{
  readEditorDom();
  if(!editing.name.trim()){ toast("Give the plan a name"); return; }
  // clean empty exercises
  editing.workouts.forEach(w=> w.ex=w.ex.filter(e=>e.n.trim()));
  editing.workouts=editing.workouts.filter(w=>w.ex.length);
  editing.workouts.forEach(normalizeSS);
  if(!editing.workouts.length){ toast("Add at least one exercise"); return; }
  const idx=plans.findIndex(p=>p.id===editing.id);
  const stayOnView = settings.activePlanId===editing.id && curWk < editing.workouts.length;
  if(idx>=0) plans[idx]=editing; else plans.push(editing);
  settings.activePlanId=editing.id; if(!settings.pointers[editing.id]) settings.pointers[editing.id]=0;
  await sset("plans",plans); await sset("settings",settings);
  if(!stayOnView){ const ni=nextRotateIndex(activePlan()); curWk=ni>=0?ni:0; }
  closeSheet("Ed"); renderAll(); toast("Plan saved");
};

// ================= share / import plans =================
function b64e(s){ return btoa(unescape(encodeURIComponent(s))); }
function b64d(s){ return decodeURIComponent(escape(atob(s))); }
function encodePayload(o){ return "LIFTLOG1:"+b64e(JSON.stringify(o)); }
function decodePayload(code){
  code=String(code||""); const i=code.indexOf("LIFTLOG1:"); if(i<0) throw new Error("no code");
  code=code.slice(i+9).replace(/\s+/g,"");
  return JSON.parse(b64d(code));
}
function sanitizePlan(obj){
  const wk=(obj.workouts||[]).map(w=>({
    name:String(w.name||"Workout").slice(0,40), sub:String(w.sub||"").slice(0,60), rotate:w.rotate!==false,
    ex:(w.ex||[]).filter(e=>e&&e.n).map(e=>({ n:String(e.n).slice(0,60), t:String(e.t||"3 × 8").slice(0,30),
      s:Math.max(1,Math.min(10,parseInt(e.s)||3)),
      alts:Array.isArray(e.alts)?e.alts.slice(0,8).map(a=>String(a).slice(0,60)):[] })),
    cardio:cdArr(w.cardio).filter(c=>c && cardioActs().includes(c.n)).slice(0,6).map(c=>({ n:c.n, end:c.end?1:0 }))
  })).filter(w=>w.ex.length).map(w=>{ if(!w.cardio.length) delete w.cardio; return w; });
  return { id:"plan"+Date.now()+Math.floor(Math.random()*99), name:String(obj.name||"Imported plan").slice(0,40), workouts:wk };
}
let sharePlanRef=null;
function openShare(p){
  sharePlanRef=p;
  $("shareTitle").textContent="Share “"+p.name+"”";
  const list=$("shareList"); list.innerHTML="";
  p.workouts.forEach((w,i)=>{
    const l=document.createElement("label"); l.className="wkpick";
    l.innerHTML='<input type="checkbox" data-i="'+i+'" checked><span>'+esc(w.name)+(w.sub?' · <span class="wsub">'+esc(w.sub)+'</span>':'')+'</span>';
    l.querySelector("input").onchange=shareCompute;
    list.appendChild(l);
  });
  shareCompute();
  $("shareNative").style.display = navigator.share ? "" : "none";
  openSheet("SharePlan");
}
function shareCompute(){
  const p=sharePlanRef, ta=$("shareCode");
  const picks=[...document.querySelectorAll('#shareList input:checked')].map(c=>+c.dataset.i);
  if(!picks.length){ ta.value="— select at least one workout —"; ta._msg=""; return; }
  const sel=picks.map(i=>p.workouts[i]).map(w=>{ const o={name:w.name,sub:w.sub,rotate:w.rotate,ex:w.ex}, cd=cdArr(w.cardio);
    if(cd.length) o.cardio=cd.map(c=>({ n:c.n, end:c.end?1:0 })); return o; });
  const all = sel.length===p.workouts.length;
  const obj = all ? { t:"plan", name:p.name, workouts:sel }
                  : { t:"workouts", name:p.name+" — "+sel.length+" workout"+(sel.length>1?"s":""), workouts:sel };
  const code=encodePayload(obj);
  ta.value=code;
  ta._msg='My Yalla '+(all?'plan':'workout'+(sel.length>1?'s':''))+' “'+obj.name+'”. Open Yalla → Plans → Import, then paste:\n\n'+code;
}
$("sharePlanClose").onclick=()=>closeSheet("SharePlan");
$("scrimSharePlan").onclick=()=>closeSheet("SharePlan");
if($("woClose")) $("woClose").onclick=()=>closeSheet("WO");
if($("scrimWO")) $("scrimWO").onclick=()=>closeSheet("WO");
$("shareCopy").onclick=()=>{
  const ta=$("shareCode"); ta.focus(); ta.select();
  const done=ok=>toast(ok?"Code copied":"Select the code and copy it");
  if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(ta.value).then(()=>done(true)).catch(()=>{ let ok=false; try{ok=document.execCommand("copy");}catch(e){} done(ok); }); }
  else { let ok=false; try{ok=document.execCommand("copy");}catch(e){} done(ok); }
};
$("shareNative").onclick=()=>{ if(navigator.share) navigator.share({title:"Yalla plan", text:$("shareCode")._msg}).catch(()=>{}); };

function openImport(prefill){ $("importText").value=prefill||""; openSheet("Import"); }
$("importClose").onclick=()=>closeSheet("Import");
$("scrimImport").onclick=()=>closeSheet("Import");
$("importPlan").onclick=()=>{ closeSheet("Plans"); openImport(""); };
$("importPlanBtn").onclick=async()=>{
  let obj; try{ obj=decodePayload($("importText").value); }catch(e){ obj=null; }
  if(!obj || (obj.t!=="plan" && obj.t!=="workouts")){ toast("That doesn’t look like a Yalla code"); return; }
  const np=sanitizePlan(obj);
  if(!np.workouts.length){ toast("No exercises found in that code"); return; }
  plans.push(np); settings.activePlanId=np.id; settings.planStartAt=Date.now(); settings.pointers[np.id]=0; freeMode=false;
  await sset("plans",plans); await sset("settings",settings);
  const ni=nextRotateIndex(np); curWk=ni>=0?ni:0;
  closeSheet("Import"); renderAll(); toast("Imported “"+np.name+"”");
};

// NO_TARGET muscles show a wedge when trained but carry NO weekly-volume target: never flagged as
// under-trained or chased by the plan builder / growth signal. Neck (posture moves), plus the smaller
// detail groups — Lower Back (gets ample work from compounds), Forearms and Adductors (grip/inner-thigh
// accessories most people don't program directly). They're still visible on the radar and emphasizable
// in the builder; they're just not part of the "are you under-training this?" model.
const NO_TARGET=new Set(["Neck","Lower Back","Forearms","Adductors","Glute Med"]);
const MSHORT={Chest:"Chest",Back:"Back",Shoulders:"Delts",Biceps:"Biceps",Triceps:"Triceps",Quads:"Quads",Hamstrings:"Hams",Glutes:"Glute Max","Glute Med":"Glute Med",Calves:"Calves",Core:"Core","Front Delts":"F·Delt","Side Delts":"S·Delt","Rear Delts":"R·Delt",Neck:"Neck",Lats:"Lats","Upper Back":"U·Back","Lower Back":"L·Back",Forearms:"Forearm",Adductors:"Adduct"};
let musWindow=7, musMetric="sets", musSrc="log", musVolMode="total", musScale="abs";
// Evidence-based weekly volume targets (fractional sets per muscle per week).
// Dose-response meta-regressions: benefits accrue across ~10+ hard sets/muscle/wk; ~4–6 is a rough
// lower bound (MEV) below which most trainees under-stimulate growth. One baseline for all groups —
// real per-muscle landmarks differ, but a single target keeps the read honest and legible.
const WEEKLY_SET_TARGET=10, WEEKLY_SET_MIN=6;
// Balance-radar-only per-muscle target factor: small muscles trained with many quick sets (calves, core,
// forearms) tolerate/expect more weekly volume, so a flat 10-set target makes them fill their spoke too
// easily and dominate the wheel. Scaling their target up balances the DISPLAY (the growth model's landmarks
// are untouched — see white paper). Calves were the worst offender.
const MUS_TGT_FACTOR={ Calves:1.5, Core:1.4, Forearms:1.4, "Side Delts":1.2, "Rear Delts":1.2, "Glute Med":1.2, Adductors:1.2 };
const musTarget=g=> WEEKLY_SET_TARGET*(MUS_TGT_FACTOR[g]||1);
// Maintenance volume (MV): muscle built by a program is held on very little — as little as ~1/3 of the
// building volume in older adults and ~1/9 in young trained adults (Bickel 2011); below that, size slowly
// declines over weeks of insufficient stimulus (Mujika 2000). We collect no age, so use one conservative
// floor of ~2 effective sets/wk; under it a previously-trained muscle reads as "under-stimulated / at risk".
const WEEKLY_SET_MAINT=2;
// ---- continuous dose–response backbone ----
// The integer landmarks above discretise a continuous relationship: weekly effective sets → hypertrophy
// stimulus, graded with diminishing returns (Schoenfeld 2017; Pelland 2026). We model the fraction of the
// attainable per-muscle growth stimulus at s effective sets/week as a saturating curve, calibrated so the
// practical target (~10 sets) captures ~80% of what is attainable:
//     σ(s) = 1 − exp(−s / τ),   τ = TARGET / ln 5 ≈ 6.21
// The landmarks are then read off this single curve rather than chosen independently:
//     σ(MV=2) ≈ 0.28,  σ(MEV=6) ≈ 0.62,  σ(TARGET=10) ≈ 0.80,  σ(MAV=20) ≈ 0.96,
// so MEV is the ~0.6 knee, TARGET the 0.8 point, and MAV the ~0.95 near-plateau. This grounds the
// thresholds in one meta-analytic function instead of leaving four free parameters.
const DOSE_TAU = WEEKLY_SET_TARGET / Math.log(5);
function doseStimulus(sets){ return sets>0 ? 1 - Math.exp(-sets/DOSE_TAU) : 0; }   // fraction 0..1 of attainable growth stimulus
// ---- effort / proximity-to-failure ----
// Only sets taken reasonably close to failure drive much growth: hypertrophy scales with proximity to
// failure and is roughly comparable across ~0–4 reps-in-reserve, dropping off with easier sets
// (Robinson/Pelland 2024 meta-regression; Refalo 2024 RCT). A logged set is credited by how hard it was:
//   0 Easy (>4 in reserve) → 0.5 of a set · 1 Hard (~1–3 RIR, the default) → 1 · 2 Max (0–1 RIR) → 1.
// "Max" gets no growth bonus over "Hard" (near-failure ≈ failure for size, and going to failure adds
// fatigue) but it still shows up in the load/overload trend via the extra reps it buys.
const EFFORT_FACTOR=[0.5, 1, 1];
const EFFORT_OPTS=[
  {lbl:"Easy", tip:"Left a lot in reserve (4+ reps). Counts as half a set toward growth."},
  {lbl:"Hard", tip:"Pushed close to failure (~1–3 reps in reserve). A full growth set."},
  {lbl:"Max",  tip:"Took it to failure (0–1 left). Full credit — no extra growth over Hard, just more fatigue."}
];
// effort factor for a logged history entry (defaults to Hard=1 for older logs with no effort field)
function effortOf(e){ const f=e&&e.ef!=null?e.ef:1; return EFFORT_FACTOR[f]!=null?EFFORT_FACTOR[f]:1; }
// span of the whole log in weeks (for converting "all time" totals to a weekly rate)
function histSpanWeeks(){
  let lo=Infinity, hi=0;
  Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ if(e.d<lo)lo=e.d; if(e.d>hi)hi=e.d; }));
  if(!isFinite(lo) || hi<=lo) return 1;
  return Math.max(1,(hi-lo)/(7*86400000));
}
// convert a totals-over-window map into sets/week
function weeklyEquiv(totals, windowDays){
  const wks = windowDays ? windowDays/7 : histSpanWeeks();
  const out={}; Object.keys(totals).forEach(g=> out[g]=totals[g]/wks); return out;
}
// summary cards → open their detail sheet on tap (ignored while editing the layout, so a drag doesn't open one)
const _editing=()=> $("meTiles")&&$("meTiles").classList.contains("editing");
$("meBalance").onclick=()=>{ if(_editing()) return; openMuscles(); };
if($("slCard")) $("slCard").onclick=()=>{ if(_editing()) return; openSheet("Strength"); };
if($("progPanel")) $("progPanel").onclick=()=>{ if(_editing()) return; openSheet("Vol"); };
if($("cardioCard")) $("cardioCard").onclick=()=>{ if(_editing()) return; if(cardioList().length) openCardioDetail(); else { showTab("workout"); if(!sessionUnderway()) setTrainMode("cardio"); } };
if($("strengthClose")) $("strengthClose").onclick=()=>closeSheet("Strength");
if($("scrimStrength")) $("scrimStrength").onclick=()=>closeSheet("Strength");
if($("volClose")) $("volClose").onclick=()=>closeSheet("Vol");
if($("scrimVol")) $("scrimVol").onclick=()=>closeSheet("Vol");
let meCache={};
$("musClose").onclick=()=>closeSheet("Mus");
$("scrimMus").onclick=()=>closeSheet("Mus");
if($("cardioClose")) $("cardioClose").onclick=()=>closeSheet("Cardio");
if($("scrimCardio")) $("scrimCardio").onclick=()=>closeSheet("Cardio");
if($("ringsClose")) $("ringsClose").onclick=()=>closeSheet("Rings");
if($("scrimRings")) $("scrimRings").onclick=()=>closeSheet("Rings");
if($("travelClose")) $("travelClose").onclick=()=>closeSheet("Travel");
if($("scrimTravel")) $("scrimTravel").onclick=()=>closeSheet("Travel");
if($("sponClose")) $("sponClose").onclick=()=>closeSheet("Spon");
if($("scrimSpon")) $("scrimSpon").onclick=()=>closeSheet("Spon");
$("libClose").onclick=()=>closeSheet("Library");
$("scrimLibrary").onclick=()=>closeSheet("Library");
$("libSearch").oninput=function(){ libQuery=this.value; renderLibrary(); scrollToResults("sheetLibrary", "libList", libQuery.trim()); };
$("meLearn").onclick=()=>openLibrary();
// ---- per-plan "about" / coach notes ----
// consistent attributes line for any plan: days (+home) · duration · level
function planMeta(plan){
  if(!plan || !plan.workouts) return "";
  const main=plan.workouts.filter(w=>w.rotate!==false);
  const days=main.length||plan.workouts.length;
  const hasHome=plan.workouts.some(w=>w.rotate===false || /home/i.test(w.name||""));
  const mins=(main.length?main:plan.workouts).map(workoutMinutes).filter(x=>x>0);
  const t=mins.length ? "~"+(Math.round(mins.reduce((a,b)=>a+b,0)/mins.length/5)*5)+" min" : "";
  return [days+" day"+(days===1?"":"s")+(hasHome?" + home":""), t, plan.level||""].filter(Boolean).join(" · ");
}
// Plan mode's subtitle is the active plan's name, which is how you switch plans: "Short & Intense ⌄".
// Its days · minutes · level live in the plan picker. Mid-session it's plain text (the header controls hide then too).
function renderPlanSub(){
  const el=$("planSub"); if(!el) return;
  const p=activePlan();
  el.innerHTML='<button class="plansw" id="planSwitch" type="button" aria-label="Change plan"><span class="plansw-nm">'+esc((p&&p.name)||"Plan")+'</span>'
    +'<svg class="plansw-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>';
  const b=$("planSwitch"); b.disabled=sessionUnderway() || trainMode!=="strength";   // cardio/activity logs don't use the plan
  b.onclick=()=>{ renderPlanList(); openSheet("Plans"); };
}
function splitType(plan){
  const names=plan.workouts.map(w=>(w.name||"").toLowerCase()).join(" ");
  const n=plan.workouts.filter(w=>w.rotate!==false).length || plan.workouts.length;
  if(/full body/.test(names)) return {type:"Full Body", why:"Each session trains the whole body, so every muscle gets hit "+n+"× a week. High frequency from few, short sessions — efficient and beginner-friendly."};
  if(/push|pull|legs/.test(names)) return {type:"Push · Pull · Legs", why:"Movements grouped by pattern so you can pack high weekly volume across "+n+" days. Best when you can train often and recover well."};
  if(/upper|lower/.test(names)) return {type:"Upper / Lower", why:"Alternating upper and lower days hits each muscle ~2× a week — the frequency/volume sweet spot for most intermediate lifters."};
  return {type:"Focused split", why:"A "+n+"-day rotation built around its emphasis."};
}
function openAbout(plan){
  const obj=planObjective(plan), sc=planScores(plan), sp=splitType(plan), t=planVolume(plan).totals;
  const top=MGROUPS.slice().sort((a,b)=>(t[b]||0)-(t[a]||0)).filter(g=>(t[g]||0)>0).slice(0,3).map(g=>MSHORT[g]||g);
  const missing=["Chest","Lats","Upper Back","Quads","Hamstrings","Glutes"].filter(g=>(t[g]||0)<1);   // major movers with ~no direct work
  const balTxt = sc.balance>=4?"well-rounded coverage" : sc.balance>=3?"a deliberate lean toward its focus" : "a strong, narrow focus";
  const hypTxt = sc.hyp>=4?"a high growth stimulus" : sc.hyp>=3?"a solid growth stimulus" : "a lighter, technique-friendly stimulus";
  const look=[];
  look.push("<b>Progressive overload</b> — when you hit the top of a rep range on all sets, add a rep or a little load next time. Keep ~1–3 reps in reserve.");
  look.push("<b>Enough volume</b> — aim for ~10+ hard sets a week for any muscle you care about. Tap Muscle balance to see where you stand.");
  if(missing.length) look.push("<b>Mind the gaps</b> — this plan does little direct "+esc(listWords(missing.map(m=>MSHORT[m]||m)))+". Fine if that's the intent; add a move if it matters to you.");
  look.push("<b>Recover</b> — take an easier week roughly every 6 weeks; I'll nudge you when you're due.");
  look.push("<b>Form first</b> — control the lowering phase and use a full range; that's where most of the growth (and safety) lives.");
  let h='';
  h+='<p class="ovp">'+esc(planMeta(plan))+'</p>';   // the next .ed-label brings the 24px gap
  h+='<div class="ed-label">Focus</div><p class="ovp">Built for <b>'+esc(obj.label)+'</b>. Run it on a rolling cycle and let the same exercises progress over time.</p>';
  h+='<div class="ed-label">The split</div><p class="ovp"><b>'+esc(sp.type)+'</b> — '+esc(sp.why)+'</p>';
  h+='<div class="ed-label">What I weighted it for</div><p class="ovp">Hypertrophy <b>'+sc.hyp+'/5</b> and balance <b>'+sc.balance+'/5</b> — '+hypTxt+' with '+balTxt+'.</p>';
  h+='<div class="ed-label">Things to look at</div><ul class="ovtodo">'+look.map(x=>'<li>'+x+'</li>').join('')+'</ul>';
  h+=planOutlookHTML(plan);
  $("aboutTitle").textContent=plan.name;
  $("aboutBody").innerHTML=h;
  openSheet("About");
}
$("aboutClose").onclick=()=>closeSheet("About");
$("scrimAbout").onclick=()=>closeSheet("About");
document.querySelectorAll("#musSeg .utab").forEach(s=> s.onclick=()=>{ musWindow=+s.dataset.d; renderMuscles(); });
document.querySelectorAll("#musMetric .utab").forEach(s=> s.onclick=()=>{ musMetric=s.dataset.m; renderMuscles(); });
document.querySelectorAll("#musVolMode .utab").forEach(s=> s.onclick=()=>{ musVolMode=s.dataset.vm; renderMuscles(); });
document.querySelectorAll("#musScale .utab").forEach(s=> s.onclick=()=>{ musScale=s.dataset.sc; renderMuscles(); });
const MUS_TIP="This radar shows your logged weekly sets per muscle against the ~10-set growth target — a dent means that muscle is under-dosed. Each plan's own balance lives with the plan.";
function openMuscles(){ musPick=null; if(!plans.some(p=>p.id===musSrc)) musSrc="log"; renderMuscles(); openSheet("Mus"); coach("muscles",MUS_TIP); }
// ---- the body map on the balance sheet: each muscle tinted by this week's hard sets against the weekly target; tap one to
// see its sets and the tape trend for that area, then grow it in the plan builder, protect it, or measure it ----
const MAP_GROUP={ "front|chest":"Chest","front|deltoids":"Shoulders","back|deltoids":"Shoulders","front|biceps":"Biceps","front|triceps":"Triceps","back|triceps":"Triceps",
  "front|abs":"Core","front|obliques":"Core","front|quadriceps":"Quads","back|hamstring":"Hamstrings","back|gluteal":"Glutes","front|calves":"Calves","back|calves":"Calves",
  "back|upper-back":"Back","front|trapezius":"Back","back|trapezius":"Back" };
const MAP_SITE={Chest:"chest",Back:"chest",Biceps:"arm",Triceps:"arm",Quads:"thigh",Hamstrings:"thigh",Glutes:"hips",Calves:"calf",Core:"waist"};   // where the tape shows that muscle
const MAP_INJ={Shoulders:"shoulders",Chest:"shoulders",Back:"lowback",Biceps:"elbows",Triceps:"elbows",Quads:"knees",Hamstrings:"lowback",Glutes:"lowback",Calves:"ankle",Core:"lowback",Forearms:"elbows","Lower Back":"lowback"};
let musPick=null, musMapMode="muscles";
function renderMusMap(){ const box=$("musMap"); if(!box) return;
  const det=expandLegacyMtot(weeklyEquiv(muscleVolume(7,"sets","total").totals,7)||{}), val=g=>gaugeVal(det,g);
  const view=v=>{ let h='<svg class="bm" viewBox="'+BODY_VB[v]+'" role="group" aria-label="'+(v==="front"?"Front":"Back")+' of the body"><path class="bm-o" d="'+BODY[v].o+'"/>';
    Object.keys(BODY[v].r).forEach(r=>{ const g=MAP_GROUP[v+"|"+r]; BODY[v].r[r].forEach(d=>{
      if(!g){ h+='<path class="bm-b" d="'+d+'"/>'; return; }
      const x=val(g), op=.22+.78*Math.min(1,x/WEEKLY_SET_TARGET);
      h+='<path class="mm'+(musPick===g?' sel':'')+'" data-g="'+g+'" d="'+d+'" fill="'+(x>0?(MCOLOR[g]||"#888"):'var(--fill)')+'"'+(x>0?' fill-opacity="'+op.toFixed(2)+'"':'')+'><title>'+esc(g)+'</title></path>'; }); });
    return h+'</svg>'; };
  const sw='<div class="utabs mmsw" role="group" aria-label="Show"><button class="utab'+(musMapMode==="muscles"?' active':'')+'" type="button" data-mode="muscles" aria-pressed="'+(musMapMode==="muscles")+'">Muscles</button><button class="utab'+(musMapMode==="cardio"?' active':'')+'" type="button" data-mode="cardio" aria-pressed="'+(musMapMode==="cardio")+'">Cardio</button></div>';
  if(musMapMode==="cardio"){ const mins=cardioDoseWeek(7), tgt=cardioTargetMins(), fr=Math.max(0,Math.min(1,mins/tgt));
    // a heart over the chest, filled from the bottom; cardio is its own axis, so the muscles stay plain here
    const hp="M364 492C312 452 274 424 274 386C274 360 294 342 318 342C338 342 354 354 364 372C374 354 390 342 410 342C434 342 454 360 454 386C454 424 416 452 364 492Z",y0=342,y1=492,fy=y1-(y1-y0)*fr;
    let h='<svg class="bm" viewBox="'+BODY_VB.front+'" role="img" aria-label="Cardio this week: '+mins+' of '+tgt+' minutes"><path class="bm-o" d="'+BODY.front.o+'"/>';
    Object.keys(BODY.front.r).forEach(r=>BODY.front.r[r].forEach(d=>{ h+='<path class="bm-b" d="'+d+'"/>'; }));
    h+='<defs><clipPath id="mmHeartClip"><rect x="262" y="'+fy.toFixed(1)+'" width="210" height="'+(y1-fy+2).toFixed(1)+'"/></clipPath></defs>'
      +'<path d="'+hp+'" fill="var(--sheetbg)" stroke="#9775fa" stroke-width="3" vector-effect="non-scaling-stroke"/><path d="'+hp+'" fill="#9775fa" clip-path="url(#mmHeartClip)"/></svg>';
    box.innerHTML=sw+'<div class="bodymap mmap">'+h+'</div><div class="mmcap"><b>'+mins+'</b> of '+tgt+' effort-adjusted minutes this week. Cardio is its own axis, apart from the muscles.</div>';
    return; }
  let html=sw+'<div class="bodymap mmap'+(musPick?' picking':'')+'">'+view("front")+view("back")+'</div><div class="mmcap">Colour fills as a muscle nears '+WEEKLY_SET_TARGET+' hard sets this week. Tap a muscle.</div>';
  if(musPick) html+='<div class="mmpick">'+musPickHTML(musPick,det)+'</div>';
  box.innerHTML=html; }
function musMapAct(act,g){
  if(act==="grow"){ const subs=SUBGROUPS[g]?emphMainSubs(g):[g];
    subs.forEach(m=>{ const cur=build.emphasis[m]!=null?build.emphasis[m]:.5; build.emphasis[m]=Math.max(cur,.9); }); build.focus=[];
    closeSheet("Mus"); showTab("workout"); openSheet("Build"); if(typeof syncEmphasisChips==="function") syncEmphasisChips(); updateBuildPreview();
    const legs=["Quads","Hamstrings","Glutes","Calves"].indexOf(g)>=0, cut=Date.now()-7*86400000;
    const run=legs ? cardioList().filter(e=>e.d>=cut && /run|jog|sprint|treadmill/i.test(e.name||"")).reduce((a,e)=>a+cardioMinsOf(e),0) : 0;
    toast(g+" raised in the plan builder. Build the plan to apply it."+(run>=90?" You ran "+Math.round(run)+" min this week: running holds back leg growth more than cycling does, so swap some runs for the bike or keep them on other days.":""), true); return; }
  if(act==="protect"){ closeSheet("Mus"); openInjurySheet(); const k=MAP_INJ[g]; if(k && !_pend[k]){ _pend[k]=2; renderInjurySheet(); } return; }
  if(act==="measure"){ closeSheet("Mus"); openMeasure(MAP_SITE[g]); }
}
(function(){ const box=$("musMap"); if(!box) return;
  box.addEventListener("click", e=>{ const m=e.target.closest("[data-mode]"); if(m){ musMapMode=m.dataset.mode; musPick=null; renderMusMap(); return; }
    const b=e.target.closest("[data-act]"); if(b&&musPick){ musMapAct(b.dataset.act, musPick); return; }
    const p=e.target.closest(".mm"); if(p){ musPick = musPick===p.dataset.g ? null : p.dataset.g; renderMusMap(); haptic&&haptic(6); } }); })();
function fmtKg(v){ return v>=1000 ? round1(v/1000)+"t" : Math.round(v)+"kg"; }
// target: if given, a spoke reaching the outer ring means that muscle hit `target` sets/week
// (so the chart reads "am I training each muscle enough?"); if omitted, spokes scale to the largest
// muscle (the old "which did I train most?" view).
let musExpanded=new Set();   // which rolled-up wedges (Shoulders / Back) are split open on the balance radar
// Value to plot for a display spoke. Sub-groups sum into their parent for raw volume; but in TARGET mode the
// ring is a PER-MUSCLE goal, so a collapsed parent shows the mean of its target-bearing heads (not the sum) —
// otherwise "Shoulders" would always peg the rim. Expanded sub-spokes and plain groups read straight through.
function radarVal(det, g, target){
  if(SUBGROUPS[g] && !musExpanded.has(g)){
    const subs = target ? SUBGROUPS[g].filter(s=>!NO_TARGET.has(s)) : SUBGROUPS[g];
    if(!subs.length) return 0;
    const sum=subs.reduce((a,s)=>a+(det[s]||0),0);
    return target ? sum/subs.length : sum;
  }
  return det[g]||0;
}
function drawRadar(totals, canvasId, target, noLabels, relative, prog){
  prog = prog==null ? 1 : prog;
  const c=$(canvasId||"musRadar"); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  _figFns[canvasId||"musRadar"]=(p)=>drawRadar(totals, canvasId, target, noLabels, relative, p);
  const det=expandLegacyMtot(totals||{}), G=roseGroups(musExpanded), n=G.length;
  const cx=W/2, cy=H/2, R=W*(noLabels?0.42:0.33);
  const cs=getComputedStyle(document.documentElement);
  const accent=(cs.getPropertyValue("--accent")||"#0a84ff").trim();
  const ring=(cs.getPropertyValue("--l2")||"#888").trim();   // target rim stays neutral so no accent matches a muscle colour
  const lab=(cs.getPropertyValue("--l3")||"#888").trim();
  const val=g=>radarVal(det, g, target);
  const max=Math.max(1, ...G.map(val));
  // Absolute (target) mode: the rim is a fixed per-muscle weekly goal, so short wedges read as gaps.
  // Relative mode: spokes scale to your most-trained muscle so the BALANCE SHAPE stays full-size at any
  // time window (a month no longer collapses toward the centre); the target then shows as a dashed ring.
  const norm = (target && !relative) ? (g=>Math.min(1,val(g)/target)) : (g=>val(g)/max);
  // Auxiliary (NO_TARGET) muscles have no weekly goal, so against the target ring they'd read as
  // permanent gaps. Match the small roses: show an aux spoke/label only when it was actually trained.
  const showSpoke=g=> val(g)>0 || !NO_TARGET.has(g);
  const radii=G.map(g=> showSpoke(g) ? norm(g)*prog : 0);   // wedges grow out from the centre
  // the original Me-page look: two faint grid rings + translucent wedges with a light coloured edge (softer than a solid rose)
  ctx.strokeStyle="rgba(128,128,128,.20)"; ctx.lineWidth=1.5;
  [0.5,1].forEach(fr=>{ ctx.beginPath(); ctx.arc(cx,cy,R*fr,0,Math.PI*2); ctx.stroke(); });
  const half=Math.PI/n - 0.06;
  G.forEach((g,i)=>{ const rr=R*radii[i]; if(rr<=0.5) return;
    const a=(-90+i*360/n)*Math.PI/180, col=MCOLOR[g]||accent;
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,rr,a-half,a+half); ctx.closePath();
    ctx.globalAlpha=.55; ctx.fillStyle=col; ctx.fill(); ctx.globalAlpha=1;
    ctx.lineWidth=2.5; ctx.strokeStyle=col; ctx.stroke(); });
  if(target && !relative){ ctx.strokeStyle=ring; ctx.globalAlpha=.5; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1; }
  else if(target && relative){ const tr=R*Math.min(1,target/max);   // where the ~target/wk line falls on the relative scale
    ctx.strokeStyle=ring; ctx.globalAlpha=.5; ctx.lineWidth=2; ctx.setLineDash([7,7]);
    ctx.beginPath(); ctx.arc(cx,cy,tr,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha=1; }
  if(noLabels) return;
  ctx.fillStyle=lab; ctx.font=cfont(W,"label"); ctx.textBaseline="middle";
  const gap=W*0.058;
  G.forEach((g,i)=>{ if(!showSpoke(g)) return; const a=(-90+i*360/n)*Math.PI/180, x=cx+(R+gap)*Math.cos(a), y=cy+(R+gap)*Math.sin(a), co=Math.cos(a);
    ctx.textAlign = Math.abs(co)<0.3 ? "center" : (co>0?"left":"right");
    const isParent=SUBGROUPS[g] && !musExpanded.has(g);
    fitText(ctx, (MSHORT[g]||g)+(isParent?" ›":""), x, y); });
}
// tap a rolled-up wedge (Shoulders / Back) to split it into its heads — or any head to collapse it back
(function(){ const c=$("musRadar"); if(!c) return;
  c.style.cursor="pointer";
  c.addEventListener("click", e=>{
    const G=roseGroups(musExpanded), n=G.length, r=c.getBoundingClientRect();
    const px=(e.clientX-r.left)/r.width*c.width, py=(e.clientY-r.top)/r.height*c.height;
    const cx=c.width/2, cy=c.height/2, dist=Math.hypot(px-cx,py-cy);
    if(dist > c.width*0.33+96) return;                       // tap outside the wheel/labels — ignore
    const ang=Math.atan2(py-cy,px-cx)*180/Math.PI;
    let bestI=0,bestD=999; for(let i=0;i<n;i++){ const a=-90+i*360/n, d=Math.abs(((ang-a+540)%360)-180); if(d<bestD){bestD=d;bestI=i;} }
    const g=G[bestI], parent=SUBGROUPS[g]?g:AGG[g];
    if(!parent) return;                                      // a plain group with no detail — nothing to expand
    if(musExpanded.has(parent)) musExpanded.delete(parent); else musExpanded.add(parent);
    renderMuscles();
  });
})();
// dynamic intervention: when a muscle is over/under-trained, suggest adding or trimming an exercise in the current plan
const HIGH_SET_CAP=WEEKLY_SET_TARGET*2;   // ~20 sets/wk — beyond what a muscle usefully needs
function suggestRank(name){ const h=hScore(name).s, d=difficultyFor(name);
  if(settings.objective==="strength") return d*1.2+h;                 // compound-leaning
  if(settings.objective==="fatloss"||settings.objective==="fitness") return h-d*0.4;  // simpler/efficient
  return h;                                                            // muscle / default → growth rating
}
function suggestAdd(muscle){
  const key=buildKey(muscle), inPlan=new Set();
  activePlan().workouts.forEach(w=>(w.ex||[]).forEach(e=>inPlan.add(familyKey(e.n))));
  const lvl=activePlan().level, gate = lvl==="beginner"?"beginner":"advanced";
  return (BUILD_POOL[key]||[]).filter(x=> !blockingInjury(x) && suitsExp(x,gate) && !inPlan.has(familyKey(x)))
    .sort((a,b)=>suggestRank(b)-suggestRank(a)).slice(0,3);
}
function suggestRemove(muscle){
  const out=[]; activePlan().workouts.forEach((w,wi)=>{ if(w.rotate===false) return; (w.ex||[]).forEach((e,ei)=>{ if(muscleFor(e.n)[0]===muscle) out.push({n:e.n,wi,ei,h:hScore(e.n).s}); }); });
  return out.sort((a,b)=>a.h-b.h).slice(0,3);   // least valuable first
}
async function addMoveToPlan(muscle, name){
  const key=buildKey(muscle); let best=-1, bl=99;
  activePlan().workouts.forEach((w,i)=>{ if(w.rotate===false) return; if(dayDomain(w.name).indexOf(key)>=0 && w.ex.length<bl){ bl=w.ex.length; best=i; } });
  if(best<0) best=0;
  const wk=activePlan().workouts[best]; wk.ex.push({n:name, t:"3 × 8–12", s:3});
  await sset("plans",plans); renderSeg(); renderWorkout(); renderDash(); renderMuscles(); toast("Added "+name+" to "+wk.name);
}
async function removeMoveFromPlan(wi,ei){
  const wk=activePlan().workouts[wi]; if(!wk||!wk.ex[ei]) return; const nm=wk.ex[ei].n;
  wk.ex.splice(ei,1); regroupSupersets(wk,"accessory");
  await sset("plans",plans); renderSeg(); renderWorkout(); renderDash(); renderMuscles(); toast("Removed "+nm);
}
function renderMuscleSuggestions(view){
  const box=$("musSuggest"); if(!box) return; if(!view){ box.innerHTML=""; return; }
  const scope=planScopeMuscles(activePlan()); let under=null, over=null;
  MGROUPS.forEach(g=>{ const v=view[g]||0;
    if(scope.indexOf(g)>=0 && v<WEEKLY_SET_MIN && (!under||v<under.v)) under={g,v};
    if(v>HIGH_SET_CAP && (!over||v>over.v)) over={g,v}; });
  let h="";
  if(under){ const opts=suggestAdd(under.g);
    if(opts.length) h+='<div class="ed-label">Coach suggestion</div><div class="group sgcard"><div class="pad"><p class="ovp"><b>'+esc(under.g)+'</b> is light (~'+round1(under.v)+' sets/wk). Add one to your plan — picked for your goal:</p><div class="sgopts">'+opts.map(o=>'<button class="sgbtn" data-add="'+esc(o)+'" data-mus="'+esc(under.g)+'">+ '+esc(o)+'</button>').join('')+'</div></div></div>'; }
  if(over){ const opts=suggestRemove(over.g);
    if(opts.length) h+='<div class="ed-label">Coach suggestion</div><div class="group sgcard"><div class="pad"><p class="ovp"><b>'+esc(over.g)+'</b> is high (~'+round1(over.v)+' sets/wk) — more than it needs. Trim one:</p><div class="sgopts">'+opts.map(o=>'<button class="sgbtn rm" data-rm="'+o.wi+','+o.ei+'">− '+esc(o.n)+'</button>').join('')+'</div></div></div>'; }
  box.innerHTML=h;
  box.querySelectorAll(".sgbtn[data-add]").forEach(b=> b.onclick=()=>addMoveToPlan(b.dataset.mus, b.dataset.add));
  box.querySelectorAll(".sgbtn[data-rm]").forEach(b=> b.onclick=()=>{ const p=b.dataset.rm.split(",").map(Number); removeMoveFromPlan(p[0],p[1]); });
}
// Per-muscle SUCCESS gauge for the Me dashboard. Every major target-bearing group gets an equal spoke
// whose fill = its % of the ~10-set/wk growth target (rim = target → reaching the rim = enough volume to
// grow). Unlike the rose, all groups always show as even slots, so there's no lopsided gap and you can
// read "relative success by muscle group" at a glance. The conic ring around it is the overall objective.
const GAUGE_GROUPS=["Chest","Back","Shoulders","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
// collapse delt heads / back regions into the parent (mean of its target-bearing heads), independent of the
// sheet's expand state, so the hero is always the clean 10-spoke view. `wk` is a per-week sets map.
const GAUGE_HEADS={ Shoulders:["Front Delts","Side Delts","Rear Delts"], Back:["Lats","Upper Back"] };
function gaugeVal(det, g){ const h=GAUGE_HEADS[g]; return h ? h.reduce((a,m)=>a+(det[m]||0),0)/h.length : (det[g]||0); }
// How much of the objective the user has met over `days` (0–100). Blends signals weighted by the stated
// objective: lifting-volume adherence on the muscles the plan targets, training consistency (days trained
// vs the plan's expected sessions for the window), and — for fat-loss / fitness — cardio minutes vs goal.
// All signals are normalised per-week so the % is comparable across the Week and Month views; components
// with no data (e.g. no cardio goal) drop out and the remaining weights renormalise.
function meObjectiveScore(days){
  days=days||7; const wkns=days/7;   // weeks in the window
  const wk=weeklyEquiv(muscleVolume(days,"sets").totals, days);
  const scope=planScopeMuscles(activePlan()).filter(g=>!NO_TARGET.has(g));
  const prio=scope.length?scope:MGROUPS.filter(g=>!NO_TARGET.has(g));
  const vol=prio.reduce((a,g)=>a+Math.min(1,(wk[g]||0)/WEEKLY_SET_TARGET),0)/(prio.length||1);
  const p=activePlan(), planDays=p?Math.max(1,(p.workouts||[]).filter(w=>w.rotate!==false).length):3;
  const cons=Math.min(1, trainingDays(days)/(planDays*wkns));
  const ct=cardioTargetMins(), cardio=ct?Math.min(1, (cardioMinsWeek(days)/wkns)/ct):0;
  const W={ muscle:{vol:.70,cons:.30,cardio:0}, strength:{vol:.65,cons:.35,cardio:0},
            fatloss:{vol:.40,cons:.25,cardio:.35}, fitness:{vol:.45,cons:.25,cardio:.30} }[settings.objective]
          || {vol:.65,cons:.35,cardio:0};
  const comps=[{w:W.vol,v:vol},{w:W.cons,v:cons}];
  if(W.cardio>0 && ct>0) comps.push({w:W.cardio,v:cardio});
  const tw=comps.reduce((a,c)=>a+c.w,0)||1;
  const pct=Math.round(100*comps.reduce((a,c)=>a+c.w*c.v,0)/tw);
  return { pct:Math.max(0,Math.min(100,pct)), objLabel: OBJ_LABELS[settings.objective]||"Training" };
}
// Balance SUMMARY card: a small week gauge + a one-line verdict. Full per-muscle detail is the Mus sheet (tap).
function renderMeRadar(){
  const mini=$("meMini"); if(!mini) return;
  meCache = { 7: weeklyEquiv(muscleVolume(7, "sets", "total").totals, 7) };
  drawRadar(meCache[7], "meMini", WEEKLY_SET_TARGET, true, false);   // the balance shape at a glance (no labels); full radar is the sheet
  const head=$("meBalHead"), st=$("meBalStat");
  if(!Object.keys(hist).length){ if(head) head.textContent="—"; if(st) st.textContent="No sessions yet"; return; }
  const det=expandLegacyMtot(meCache[7]||{}), underG=GAUGE_GROUPS.filter(g=>gaugeVal(det,g)<WEEKLY_SET_MIN);
  const tot=GAUGE_GROUPS.length, under=underG.length, onT=tot-under;
  const rc=onT/tot>=.7?"up":"";   // green only when most muscles are on target; otherwise plain ink, never alarm-red on the dashboard
  if(head){ head.innerHTML = '<span class="'+rc+'">'+onT+'/'+tot+'</span>'; }
  if(st) st.textContent = hsHold() ? "On hold" : under ? "muscles on target" : "all on target";
}
// Training-volume SUMMARY card: headline PR/trend + a mini sparkline of the default metric. Detail = Vol sheet.
function renderTrainingVolume(){
  const stat=$("progStat"), cap=$("progCap2"); if(!stat) return;
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  const vol=progWeeklyData("volume"), e=vol.slice(0,-3).filter(v=>v>0), r=vol.slice(-3).filter(v=>v>0);
  const dv = mean(e)>0 ? Math.round((mean(r)-mean(e))/mean(e)*100) : null;
  // The headline reads the same metric the sparkline draws. It used to count PRs over a volume line, and
  // PRs now live in the Strength sheet where they belong.
  const dir = dv==null ? "" : dv>=1 ? "up" : dv<=-1 ? "down" : "";
  stat.innerHTML = (dv!=null ? '<span class="'+dir+'">'+(dv>=0?"+":"")+dv+'%</span>' : '<span>—</span>');
  cap.textContent = dv!=null ? "over 10 weeks" : "No sessions yet";
  drawSummarySpark("progMini", vol.filter(v=>v>0));
}
// small filled sparkline for a summary card
function drawSummarySpark(id, series, opts){
  const c=$(id); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  if(!series || series.length<2){ return; }
  // opts.ref: a target drawn dashed, with the scale running from zero up to it (cardio minutes); otherwise fit the series
  const ref=(opts&&opts.ref)||0, ac=(opts&&opts.color)||accentHex(), mn=ref?0:Math.min(...series), mx=ref?Math.max(ref,...series):Math.max(...series), sp=(mx-mn)||1, n=series.length, pad=6;
  const x=i=> pad+(i/(n-1))*(W-pad*2), y=v=> (H-pad)-((v-mn)/sp)*(H-pad*2);
  if(ref){ ctx.strokeStyle=hexAlpha(ac,.45); ctx.setLineDash([5,5]); ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(pad,y(ref)); ctx.lineTo(W-pad,y(ref)); ctx.stroke(); ctx.setLineDash([]); }
  const grad=ctx.createLinearGradient(0,0,0,H); grad.addColorStop(0,hexAlpha(ac,.28)); grad.addColorStop(1,hexAlpha(ac,0));
  ctx.beginPath(); series.forEach((v,i)=>{ const px=x(i),py=y(v); i?ctx.lineTo(px,py):ctx.moveTo(px,py); });
  ctx.lineTo(x(n-1),H-pad); ctx.lineTo(x(0),H-pad); ctx.closePath(); ctx.fillStyle=grad; ctx.fill();
  ctx.strokeStyle=ac; ctx.lineWidth=2.5; ctx.lineJoin="round"; ctx.beginPath();
  series.forEach((v,i)=>{ const px=x(i),py=y(v); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); ctx.stroke();
  ctx.beginPath(); ctx.arc(x(n-1),y(series[n-1]),3.5,0,7); ctx.fillStyle=ac; ctx.fill();
}
// the week's activity rings (session-credit, hard sets, muscles hit, optional cardio) vs growth-scaled targets
function weekRings(){
  if(!(Object.keys(hist).length || cardioList().length)) return null;
  const cut=starWeekRange(starWeekId())[0]; let setsWk=0; const musWk=new Set();   // Monday to Sunday, as the home bars
  Object.keys(hist).forEach(n=>{ const gs=muscleFor(n); (hist[n]||[]).forEach(e=>{ if(e.d>=cut){ setsWk+=(e.n!=null?e.n:1)*effortOf(e); gs.forEach(g=>{ if(MGROUPS.indexOf(g)>=0) musWk.add(g); }); } }); });
  const _gt=growthRingTargets();
  const rings=[ {label:"Sessions", val:weekSessions(), target:weekSessTarget(), color:"#ff6b3d"},
                {label:"Sets", val:setsWk, target:_gt.sets, color:"#4dabf7"},
                {label:"Muscles", val:musWk.size, target:12, color:"#51cf66"} ];
  const cTgt=cardioTargetMins(); if(cTgt>0) rings.push({label:"Cardio", val:cardioDoseWeek(weekSoFar()), target:cTgt, color:"#9775fa", unit:"min"});
  return rings;   // (the closed-rings feed post is sent from the log handlers via consistPost, never from render)
}
// 16-week projected gain per muscle, keyed by group. This used to be its own bar chart in the Strength
// sheet, which ranked muscles by dose — the same ranking the balance radar already shows. It now rides on
// the per-muscle rows instead, putting each muscle's dose next to what that dose projects to.
// growthForecast() is a 500-run Monte Carlo and the window/metric toggles redraw these rows repeatedly,
// so it's memoised for the render pass and cleared by renderDash.
let _musGainCache=null;
function musProjectedGain(){
  if(_musGainCache) return _musGainCache;
  const f=(typeof growthForecast==="function")?growthForecast():null, gain={};
  if(f && f.perMuscle && f.perMuscle.pace) f.perMuscle.pace.forEach(m=>{ gain[m.g]=m.gain; });
  _musGainCache=gain; return gain;
}
function renderMuscles(){
  renderMusMap();
  const isLog=true;   // the balance sheet always reflects YOUR logged training; each plan's balance lives with that plan
  let totals, byEx;
  document.querySelectorAll("#musSeg .utab").forEach(s=> s.setAttribute("aria-pressed", s.classList.toggle("active", +s.dataset.d===musWindow)));
  document.querySelectorAll("#musMetric .utab").forEach(s=> s.setAttribute("aria-pressed", s.classList.toggle("active", s.dataset.m===musMetric)));
  document.querySelectorAll("#musVolMode .utab").forEach(s=> s.setAttribute("aria-pressed", s.classList.toggle("active", s.dataset.vm===musVolMode)));
  ({totals, byEx}=muscleVolume(musWindow||null, musMetric, musVolMode));
  const useTarget = isLog && musMetric==="sets";   // sets/week vs a weekly-volume target
  const useKg = isLog && musMetric==="vol";
  const relative = useTarget && musScale==="rel";  // scale to top muscle instead of the fixed target ring
  $("musScale").style.display = useTarget ? "" : "none";
  document.querySelectorAll("#musScale .utab").forEach(s=> s.setAttribute("aria-pressed", s.classList.toggle("active", s.dataset.sc===musScale)));
  if(isLog) $("musIntro").textContent = useTarget
    ? (relative
        ? "Your training shape over this window — each muscle scaled to your most-trained, so balance stays readable at any range (it won't shrink on longer windows). The dashed ring marks the ~"+WEEKLY_SET_TARGET+"-set weekly target."
        : "Sets per muscle per week vs a ~"+WEEKLY_SET_TARGET+"-set target (the outer ring). Reaching the ring means that muscle is getting enough weekly volume to grow; a dent means it's under-dosed.")
    : "Total load moved per muscle in this window — bigger means more volume, scaled to your top group.";
  else $("musIntro").textContent="Projected balance if you follow “"+(plans.find(p=>p.id===musSrc)||activePlan()).name+"” — planned sets across one full cycle.";
  const showVolMode = useKg;
  $("musVolMode").style.display = showVolMode ? "" : "none";
  $("musVolNote").style.display = showVolMode ? "" : "none";
  const view = useTarget ? weeklyEquiv(totals, musWindow) : totals;
  // lead headline: a plain verdict so the sheet opens with the same read as the summary card
  const lead=$("musLeadH");
  if(lead){
    if(!isLog){ lead.className="lh"; lead.textContent=(plans.find(p=>p.id===musSrc)||activePlan()).name; }
    else if(!Object.keys(hist).length){ lead.className="lh"; lead.textContent="No sessions yet"; }
    else { const det=expandLegacyMtot(view), under=GAUGE_GROUPS.filter(g=>gaugeVal(det,g)<WEEKLY_SET_MIN).length, tot=GAUGE_GROUPS.length;
      lead.className="lh "+(under?"":"good");
      lead.textContent = under ? ("You're hitting "+(tot-under)+" of "+tot+" muscle groups this week.") : ("You're hitting all "+tot+" major muscle groups this week 💪"); }
  }
  drawRadar(view, "musRadar", useTarget ? WEEKLY_SET_TARGET : null, false, relative);
  const groups=Object.keys(view).filter(g=>view[g]>0).sort((a,b)=>view[b]-view[a]);
  const max=Math.max(1, ...groups.map(g=>view[g]));
  const bars=$("musBars");
  if(!groups.length){ bars.innerHTML='<p class="freehint">'+(isLog?'No sets logged in this window yet — finish a workout to see your split.':'This plan has no exercises yet.')+'</p>'; }
  else {
    bars.innerHTML="";
    // the projection only makes sense against a weekly-sets dose, so it rides along in that view only
    const gain = (isLog && useTarget) ? musProjectedGain() : {};
    groups.forEach(g=>{
      const v=view[g];
      const pct = useTarget ? Math.min(100, Math.round(v/WEEKLY_SET_TARGET*100)) : Math.round(v/max*100);
      const valTxt = useTarget ? (round1(v)+"/wk") : (useKg ? fmtKg(v) : round1(v));
      const gp = gain[g];
      const projTxt = gp!=null ? '<small class="mproj">'+(gp>=0?"+":"")+gp.toFixed(1)+'%/16w</small>' : "";
      const row=document.createElement("div"); row.className="mrow"+(useTarget && v<WEEKLY_SET_MIN?" under":"");
      row.innerHTML='<div class="mlab">'+g+'</div>'
        +'<div class="mbarwrap"><div class="mbar" style="width:'+pct+'%;background:'+(MCOLOR[g]||"#888")+'"></div></div>'
        +'<div class="mval">'+valTxt+projTxt+'</div>';
      bars.appendChild(row);
    });
  }
  renderMuscleSuggestions(useTarget ? view : null);
  const ex=$("musByEx"), names=Object.keys(byEx).sort((a,b)=>byEx[b]-byEx[a]);
  ex.innerHTML = names.length ? "" : '<p class="freehint">—</p>';
  names.forEach(n=>{
    const g=muscleFor(n)[0];
    const val = useKg ? fmtKg(byEx[n]) : (byEx[n]+" set"+(byEx[n]===1?"":"s"));
    const row=document.createElement("div"); row.className="crow";
    row.innerHTML='<span><span class="mdot" style="background:'+(MCOLOR[g]||"#888")+'"></span>'+esc(n)+'</span><span>'+val+'</span>';
    ex.appendChild(row);
  });
  // methodology + sources for this view
  $("musMethod").innerHTML = "Each working set credits its <b>primary</b> muscle in full and each <b>secondary</b> muscle at half (the 0.5 “fractional” method that best predicts growth). "
    + (useTarget
        ? "Spokes and bars show <b>sets per muscle per week</b> against a ~"+WEEKLY_SET_TARGET+"-set target; the window is a hard cut-off (no decay), since volume is usually judged weekly."
        : (useKg ? "Bars show <b>total load</b> (weight × reps, bodyweight-aware), scaled to your biggest group."
                 : "Switch to <b>Sets</b> to compare against weekly volume targets."));
  $("musMethod").innerHTML += " The rose rolls the three delt heads into <b>Shoulders</b> and the back regions into <b>Back</b> — tap either wedge to split it into its individual muscles (the bars below always list them in full).";
  if(isLog && useTarget) $("musMethod").innerHTML += " Each row's second figure is that muscle's <b>projected 16-week gain</b> at your current pace — the same Monte Carlo behind the size projection in Strength, read per muscle so the dose sits next to what it's projected to buy. An estimate with real uncertainty, not a promise.";
  if(isLog) $("musMethod").innerHTML += " The <b>growth signal</b> above reads each muscle's recent weekly sets against a growth dose (~"+WEEKLY_SET_MIN+"–"+WEEKLY_SET_TARGET+") and a maintenance floor (~"+WEEKLY_SET_MAINT+"), then checks whether its weekly volume is trending up, flat or down — growth needs both an adequate dose and progressive overload; below maintenance, muscle is slowly lost. It estimates the training stimulus, not measured size.";
  $("musMethod").innerHTML += " " + WP_LINK;
  let keys = useTarget ? ["sch17","drr","rpvol","vigotsky","mps"] : ["sch17","drr","vigotsky"];
  if(isLog) keys = keys.concat(["sch10","plotkin","bickel","mujika"]);   // growth-signal evidence
  $("musSrcList").innerHTML = keys.map(srcLi).join('');
}

// ================= appearance (auto / light / dark) =================
function systemDark(){ try{ return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches; }catch(e){ return false; } }
function applyTheme(){
  const mode = settings.theme || "auto";
  const dark = mode==="dark" || (mode==="auto" && systemDark());
  document.documentElement.classList.toggle("dark", dark);
  try{ AV3.redraw(); }catch(e){}   // recolour the 3D body (AV3 may not exist yet on the first call)
  document.documentElement.style.background = dark ? "#121214" : "#f2f2f7";
  try{ localStorage.setItem("yallaTheme", mode); }catch(e){}
  document.querySelectorAll("#appSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.th===mode));
  applyAccent();
}
// accent picker. Orange is the default and sets no attribute; the <head> script applies the localStorage
// mirror before first paint. tile = the share tile's fade as [a, b, hold, mid] in either theme: the light --grad-fill
// (--grad-a, --grad-hold, --grad-mid) with Pink/Blue/Teal ending on --grad-read-b, which keeps the stat boxes' white
// text at 3:1 (their --grad-b is the lighter end).
const ACCENTS={
  orange:{ name:"Orange", tile:["#ee6010","#ff2f3d",0,.56] },
  pink:{ name:"Pink", tile:["#e0409a","#d0480f",.2,.7] },
  blue:{ name:"Blue", tile:["#2f6de0","#097a99",0,.5] },
  teal:{ name:"Teal", tile:["#0a8a96","#0a7f60",0,.5] },
  graphite:{ name:"Graphite", tile:["#5a5a5f","#3a4658",0,.5] }
};
const isAccent=id=>typeof id==="string" && Object.prototype.hasOwnProperty.call(ACCENTS, id);
function accentId(){ return isAccent(settings.accent) ? settings.accent : "orange"; }
function applyAccent(){
  const id=accentId(), de=document.documentElement;
  if(id==="orange") de.removeAttribute("data-accent"); else de.setAttribute("data-accent", id);
  try{ localStorage.setItem("yallaAccent", id); }catch(e){}
  document.querySelectorAll("#accSeg .accsw").forEach(b=>{ const on=b.dataset.acc===id;
    b.setAttribute("aria-checked", on?"true":"false"); b.tabIndex=on?0:-1; });
  const nm=$("accName"); if(nm) nm.textContent=ACCENTS[id].name;
}
// canvases bake in theme colours, so redraw Me + Overview (not renderAll: that would rebuild a workout in progress)
function repaintCharts(){ try{ renderDash(); renderOverview(); }catch(e){} }
document.querySelectorAll("#appSeg .s").forEach(s=>{
  s.onclick=async()=>{ settings.theme=s.dataset.th; await sset("settings",settings); applyTheme(); repaintCharts(); };
});
async function pickAccent(id){
  if(!isAccent(id) || id===accentId()) return;
  settings.accent=id; applyAccent(); repaintCharts(); haptic();
  await sset("settings",settings);
}
document.querySelectorAll("#accSeg .accsw").forEach(b=>{ b.onclick=()=>pickAccent(b.dataset.acc); });
{ const g=$("accSeg"); if(g) g.addEventListener("keydown", e=>{
  const keys=Object.keys(ACCENTS), step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];
  if(!step) return; e.preventDefault();
  const id=keys[(keys.indexOf(accentId())+step+keys.length)%keys.length];
  pickAccent(id); const b=g.querySelector('[data-acc="'+id+'"]'); if(b) b.focus();
}); }
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ()=>{ if((settings.theme||"auto")==="auto"){ applyTheme(); repaintCharts(); } }); }catch(e){}

// ================= coach-tip cadence =================
function renderTipSeg(){
  const every = settings.tipEvery==null ? 3 : settings.tipEvery;
  document.querySelectorAll("#tipSeg .s").forEach(s=> s.classList.toggle("active", +s.dataset.te===every));
}
document.querySelectorAll("#tipSeg .s").forEach(s=>{
  s.onclick=async()=>{ settings.tipEvery=+s.dataset.te; await sset("settings",settings); renderTipSeg(); };
});
function renderTipModeSeg(){
  const mode = settings.tipMode || "all";
  document.querySelectorAll("#tipModeSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.tm===mode));
}
document.querySelectorAll("#tipModeSeg .s").forEach(s=>{
  s.onclick=async()=>{ settings.tipMode=s.dataset.tm; await sset("settings",settings); renderTipModeSeg(); };
});

// ================= travel mode (global; tags sessions home / travel+gym / travel-no-gym) =================
const TRAVEL_LBL={ off:"Home", gym:"full gym access", nogym:"no gym", partial:"partial gym access" };
function renderTravelSeg(){
  const m = settings.travelMode || "off";
  document.querySelectorAll("#travelSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.tv===m));
}
// a small ✈ rides on the Workout mode button while travel mode is on (the only travel indicator — workout page only).
// Runs at boot before trainMode exists, so it reads the button's own label rather than the mode.
const TRAVEL_FAB_LBL={ gym:"full gym", nogym:"no gym", partial:"partial gym" };
function renderTravelFab(){
  const m=settings.travelMode||"off", on=m!=="off", b=$("wkModeBtn"); if(!b) return;
  b.classList.toggle("tv", on);
  b.setAttribute("aria-label", $("wkModeLbl").textContent+", change mode"+(on ? " (travel mode on, "+(TRAVEL_FAB_LBL[m]||"")+")" : ""));
}
// kept as an alias so older call sites stay valid
function renderTravelBanner(){ renderTravelFab(); }
// quick travel control — its own bottom sheet, reachable from the Workout mode menu or Settings.
function openTravel(){ renderTravel(); openSheet("Travel"); }
// ===== travel-consistency tracking =====
// We bank the real time spent in each context (home / travel+gym / travel-no-gym) so we can later
// compare training output PER WEEK across them — i.e. how strongly travel dents your consistency,
// not just per-session quality. travelStats[ctx].cred = session-equivalents logged in that context.
function travelCtx(m){ m=m||settings.travelMode||"off"; return m==="gym"?"gym":m==="nogym"?"nogym":m==="partial"?"partial":"home"; }
function travelAccrue(){   // call on every mode change + once per launch; persisted by the caller
  const now=Date.now(), tt=settings.travelTime=settings.travelTime||{home:0,gym:0,nogym:0,partial:0};
  if(settings.travelSince) tt[travelCtx()]=(tt[travelCtx()]||0)+Math.max(0, now-settings.travelSince);
  settings.travelSince=now;
}
// effective time in a context (weeks), incl. the still-open current segment — the consistency denominator
function travelWeeks(ctx){ const tt=settings.travelTime||{};
  let ms=tt[ctx]||0; if(settings.travelSince && travelCtx()===ctx) ms+=Math.max(0, Date.now()-settings.travelSince);
  return ms/(7*86400000); }
function renderTravelBreakdown(){
  const box=$("travelBreakdown"); if(!box) return;
  const ts=settings.travelStats||{};
  const order=[["home","Home"],["gym","Travel · full gym"],["partial","Travel · partial gym"],["nogym","Travel · no gym"]];
  const rows=order.filter(([k])=>ts[k]&&ts[k].n>0);
  if(rows.length<2){ box.innerHTML=""; return; }   // nothing to compare against until there's travel data
  let h='<div class="ed-label">Travel vs home</div><div class="tvbreak">';
  rows.forEach(([k,lab])=>{ const s=ts[k]; const perSets=(s.sets/s.n), perVol=Math.round(s.vol/s.n);
    const wks=travelWeeks(k), perWk = wks>=0.5 ? round1((s.cred||s.n)/wks) : null;   // sessions/wk = consistency
    h+='<div class="tvrow"><span>'+lab+'</span><span>'+(perWk!=null?'<b>'+perWk+'</b>/wk · ':'')
      +'<b>'+round1(perSets)+'</b> sets · <b>'+fmtKg(perVol)+'</b>/session</span></div>'; });
  h+='</div><p class="levelcap" style="margin:8px 0 0;">Sessions per week (your consistency) plus average sets &amp; load per session in each context — so you can see what travel really costs.</p>';
  box.innerHTML=h;
}
function renderTravel(){ renderTravelSeg(); renderTravelFab(); renderTravelBreakdown(); }
if($("openTravelBtn")) $("openTravelBtn").onclick=()=> openTravel();
// ===== Plan vs Surprise start mode =====
// Surprise mode: the app proposes a random data-picked session (a bit of a surprise) instead of you
// choosing a plan/day. It reuses the suggested-session machinery, just auto-picking rather than showing a picker.
function loadSurprise(){
  _sponLen = settings.sponLen || "standard";
  _sponDays = (typeof spontaneousDays==="function") ? spontaneousDays() : [];
  const opts=(_sponDays||[]).filter(d=>d.ex && d.ex.length);
  if(!opts.length){ toast("Log a session or two first — then I can surprise you."); settings.surprise=false; sset("settings",settings); freeMode=false; renderSeg(); renderWorkout(); return; }
  const pick=opts[Math.floor(Math.random()*opts.length)]; _sponSel=_sponDays.indexOf(pick);
  const s={}; pick.ex.forEach(e=> s[e.n]=Array.from({length:objSets(e.n)},()=>({w:"",r:""})));
  draft["free"]={ t:Date.now(), s, spon:1, name:pick.name, tpl:pick.tpl, shuffle:pick.shuffle||0, orig:Object.keys(s) }; sset("draft", draft);
  freeMode=true; swaps={}; renderSeg(); renderFree();
}
// keep the same surprise focus, just re-fit it to a new length (Quick/Standard/Full)
function relenSurprise(){
  const fd=draft["free"]; if(!fd || fd.tpl==null){ loadSurprise(); return; }
  _sponLen=settings.sponLen||"standard"; _sponPr=_sponPr||(typeof sponPriorities==="function"?sponPriorities():null);
  const day=buildSponDay(fd.tpl, _sponPr, fd.shuffle||0), s={};
  day.ex.forEach(e=> s[e.n]=Array.from({length:objSets(e.n)},()=>({w:"",r:""})));
  draft["free"]={ t:Date.now(), s, spon:1, name:day.name, tpl:fd.tpl, shuffle:fd.shuffle||0, orig:Object.keys(s) }; sset("draft", draft);
  freeMode=true; renderSeg(); renderFree();
}
function surpriseShuffle(){
  if(sessionUnderway()) confirmAsk("Start a new surprise? Your current sets will be discarded.", "New surprise", ()=>{ tmrReset(); restStop(); loadSurprise(); }, "danger");
  else loadSurprise();
}
function startMode(){ return settings.surprise ? "surprise" : (freeMode ? "free" : "plan"); }
function renderStartMode(){
  const mode=startMode();
  const seg=$("seg"); if(seg) seg.style.display = mode==="plan" ? "" : "none";   // plan-day tabs only mean something in Plan mode
  const act=$("startAction");
  if(act && mode==="surprise"){
    const L=settings.sponLen||"standard";
    // the session's own controls: its length, and a fresh pick
    act.innerHTML='<div class="surprow"><div class="utabs paneltabs" id="sponLen2">'
      +[["quick","Quick"],["standard","Standard"],["full","Full"]].map(([v,l])=>'<button class="utab'+(L===v?" active":"")+'" data-sl="'+v+'" type="button" aria-pressed="'+(L===v)+'">'+l+'</button>').join('')+'</div>'
      +'<button class="surpnew" id="surpNew" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>New surprise</button></div>';
    act.querySelectorAll("#sponLen2 .utab").forEach(b=> b.onclick=()=>{ settings.sponLen=b.dataset.sl; sset("settings",settings); relenSurprise(); });
    $("surpNew").onclick=surpriseShuffle;
  } else if(act) act.innerHTML="";
  renderWkHeader();
}
// The Workout header: today's workout is the title (the plan day, the surprise session, Free workout, Cardio or
// Activity), one short line under it, and on the right one button that names the mode and opens the mode menu.
const WK_MODE_LBL={ plan:"Plan", free:"Free", surprise:"Surprise", cardio:"Cardio", activity:"Activity" };
function wkModeKey(){ return trainMode!=="strength" ? trainMode : startMode(); }
function renderWkHeader(){
  const lt=$("ltName"), sub=$("planSub"); if(!lt || !sub) return;
  const k=wkModeKey(), fd=draft["free"]||{};
  if(k==="cardio" || k==="activity"){
    lt.textContent = k==="cardio" ? "Cardio" : "Activity";
    sub.textContent = k==="cardio" ? "Log a run, ride or swim" : "Log a sport, climb or class";
  } else if(k==="plan"){
    lt.textContent=(activePlan().workouts[curWk]||{}).name || "Workout";
    renderPlanSub();
  } else if(k==="surprise"){
    const nEx=fd.s?Object.keys(fd.s).length:0;
    lt.textContent=fd.name||"Surprise session";
    sub.textContent=(nEx?'~'+sponMins(nEx)+' min · '+nEx+' move'+(nEx>1?'s':'')+' · ':'')+'picked for you';
  } else if(fd.spon){ lt.textContent=fd.name||"Suggested session"; sub.textContent="Suggested session"; }
  else { lt.textContent="Free workout"; sub.textContent="Choose your exercises"; }
  $("wkModeLbl").textContent=WK_MODE_LBL[k];
  renderTravelFab();   // the button's label is in its aria-label, with the travel state
}
// Plan · Free · Surprise me (from the mode menu)
function setStartMode(m){
  const cur=startMode(); if(m===cur) return;
  if(m!=="surprise" && cur!=="surprise"){
    // Plan ↔ Free: each keeps its own draft, so switching loses nothing — no confirm, timers keep running
    freeMode = m==="free"; swaps={}; renderSeg();
    draft.__mode = m; sset("draft",draft);   // so a reload comes back in this mode even before a set is typed
    if(freeMode) renderFree(); else renderWorkout();
    return;
  }
  // entering or leaving Surprise replaces/clears the surprise draft, so confirm mid-session
  const apply=()=>{ settings.surprise = m==="surprise"; sset("settings",settings);
    if(m==="surprise"){ loadSurprise(); }
    else { freeMode = m==="free"; draft.__mode = m; if(draft["free"]&&draft["free"].spon) delete draft["free"]; sset("draft",draft); tmrReset(); restStop(); swaps={}; renderSeg(); if(freeMode) renderFree(); else renderWorkout(); }
    renderStartMode(); };
  if(sessionUnderway()) confirmAsk("Switch mode? Your current sets will be discarded.", "Switch", apply, "danger");
  else apply();
}
// the mode menu: Plan · Free · Surprise me | Cardio · Activity | Travel mode. The exercise ⋮ menu's popover,
// anchored under the button; a check marks the current mode. Escape closes it and puts focus back on the button.
(function(){
  const btn=$("wkModeBtn"), pop=$("wkMenu"); if(!btn || !pop) return; let open=false, builtAt=0;
  const sv=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  const IC={
    plan:sv('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    free:sv('<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>'),
    surprise:sv('<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>'),
    cardio:sv('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>'),
    activity:sv('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>'),
    travel:sv('<path d="M17.8 19.2 16 11l3.5-3.5a2.1 2.1 0 0 0-3-3L13 8 4.8 6.2a.5.5 0 0 0-.5.8l5.2 4.2-2 4-2-1-1 1 3 2 2 3 1-1-1-2 4-2 4.2 5.2a.5.5 0 0 0 .8-.4z"/>'),
    check:'<svg class="mck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  const ROWS=[["plan","Plan"],["free","Free"],["surprise","Surprise me"],null,["cardio","Cardio"],["activity","Activity"],null,["travel","Travel mode"]];
  const close=refocus=>{ if(!open) return; open=false; pop.classList.remove("show"); pop.innerHTML=""; btn.setAttribute("aria-expanded","false");
    if(refocus) btn.focus({preventScroll:true}); };
  window.closeWkMenu=close;
  function pick(k){
    if(k==="travel"){ openTravel(); const f=document.querySelector("#travelSeg .s.active") || $("travelClose"); if(f) f.focus({preventScroll:true}); return; }
    if(k==="cardio" || k==="activity"){ if(k!==trainMode) setTrainMode(k); return; }
    if(trainMode!=="strength") setTrainMode("strength");
    setStartMode(k);
  }
  function build(){
    const k=wkModeKey(), tvOn=(settings.travelMode||"off")!=="off";
    pop.innerHTML=ROWS.map(r=> !r ? '<div class="mdiv" role="separator"></div>'
      : r[0]==="travel" ? '<button type="button" class="mi" role="menuitem" data-k="travel">'+IC.travel+'<span>'+r[1]+'</span><span class="mstate">'+(tvOn?"On":"Off")+'</span></button>'
      : '<button type="button" class="mi" role="menuitemradio" aria-checked="'+(r[0]===k)+'" data-k="'+r[0]+'">'+IC[r[0]]+'<span>'+r[1]+'</span>'+(r[0]===k?IC.check:'')+'</button>').join("");
    pop.querySelectorAll(".mi").forEach(el=> el.onclick=()=>{ const v=el.dataset.k; close(v!=="travel"); if(v!==k || v==="travel") pick(v); });
    // measure off-screen, then anchor the right edge to the button
    pop.style.visibility="hidden"; pop.classList.add("show"); open=true; builtAt=Date.now(); btn.setAttribute("aria-expanded","true");
    const r=btn.getBoundingClientRect(), mw=pop.offsetWidth, mh=pop.offsetHeight;
    let top=r.bottom+6; if(top+mh > window.innerHeight-8) top=Math.max(8, r.top-mh-6);
    pop.style.left=Math.max(8, r.right-mw)+"px"; pop.style.top=top+"px"; pop.style.visibility="";
    (pop.querySelector('.mi[aria-checked="true"]') || pop.querySelector(".mi")).focus({preventScroll:true});
  }
  btn.onclick=e=>{ e.stopPropagation(); open ? close(true) : build(); };
  pop.addEventListener("keydown", e=>{
    const items=[...pop.querySelectorAll(".mi")], n=items.length, i=items.indexOf(document.activeElement);
    if(e.key==="Tab"){ e.preventDefault(); close(true); return; }
    const j = e.key==="ArrowDown" ? (i+1)%n : e.key==="ArrowUp" ? (i-1+n)%n : e.key==="Home" ? 0 : e.key==="End" ? n-1 : -1;
    if(j>=0){ e.preventDefault(); items[j].focus({preventScroll:true}); }
  });
  document.addEventListener("keydown", e=>{ if(open && e.key==="Escape"){ e.preventDefault(); close(true); } });
  document.addEventListener("click", e=>{ if(open && !e.target.closest("#wkMenu") && !e.target.closest("#wkModeBtn")) close(false); });
  // any scroll dismisses it, except the one that focusing the button can set off just as the menu opens;
  // if focus is in the menu, it goes back to the button
  document.addEventListener("scroll", ()=>{ if(open && Date.now()-builtAt>150) close(pop.contains(document.activeElement)); }, true);
})();
document.querySelectorAll("#travelSeg .s").forEach(s=>{
  s.onclick=async()=>{ if(s.dataset.tv===(settings.travelMode||"off")) return;   // no change → don't reset the clock
    travelAccrue();                       // bank the time spent in the context you're leaving
    settings.travelMode=s.dataset.tv; await sset("settings",settings); renderTravel();
    toast(settings.travelMode==="off" ? "Back home — sessions log as normal." : "Travel mode on — "+TRAVEL_LBL[settings.travelMode].toLowerCase()+"."); };
});
renderTravel();   // boot: reflect any saved travel mode on the Workout mode button immediately

// ================= free workout =================
// Alternate spellings of a movement the picker already lists under another name. They stay valid
// everywhere (muscleFor, old plans, old history) — they just don't get a second row in the Add list,
// because logging the same lift under two names splits its strength trend in two.
const DUP_ALIAS=["Band Pull-Apart","Reverse Pec-Deck","Walking Lunges","Calf Raises","Close-Grip Bench",
  "Incline Press","Shoulder Press","Rear-Delt Fly","Face Pull","Pull-Ups","Chin Tucks","Wall Slides",
  "Hollow Hold","Leg Curl"];
function exerciseLibrary(){
  const set=new Set(LIBRARY);
  Object.keys(ALTS).forEach(k=>{ set.add(k); ALTS[k].forEach(a=>set.add(a)); });
  const mine=new Set();   // anything the lifter actually uses is never hidden, whatever it's called
  plans.forEach(p=>p.workouts.forEach(w=>w.ex.forEach(e=>{ set.add(e.n); mine.add(e.n); (e.alts||[]).forEach(a=>{set.add(a); mine.add(a);}); })));
  Object.keys(hist).forEach(n=>{ set.add(n); mine.add(n); });
  DUP_ALIAS.forEach(n=>{ if(!mine.has(n)) set.delete(n); });
  return [...set].filter(Boolean).sort((a,b)=>a.localeCompare(b));
}
// one set row. Timed/hold moves (plank, wall sit, dead hang…) swap the × for a hold-timer button and log
// seconds instead of reps; weighted moves keep weight × reps. Used by both the plan and free workout views.
function buildSetRow(i, pv, name, tg){
  const timed=isTimed(name), t=tg||pv;   // t: today's target for this set (falls back to last time)
  const pvVol = (t && name) ? setVol(name, t.w, t.r) : 0;
  const pw = t&&t.w!=null?esc(t.w):'', pr = t&&t.r!=null?esc(t.r):'';
  const wPh = t&&t.w ? esc(t.w)+(tg&&tg.uw?' ↑':'') : (timed ? '+kg' : (isBW(name)?'BW':'kg'));   // weight is optional — blank logs as no extra weight
  const rPh = t&&t.r ? esc(t.r)+(tg&&tg.ur?' ↑':'') : (timed ? 'sec' : 'reps');
  const sep = timed
    ? '<button class="holdbtn" type="button" aria-label="Hold timer — tap to start, tap to stop">'+ICON.play+'</button>'
    : '<span class="x">×</span>';
  const fill = (pvVol&&(pw||pr)) ? ' fillable' : '';
  return '<div class="setrow'+(timed?' timed':'')+(pvVol?'':' novol')+'" data-pvol="'+(pvVol||'')+'" data-pw="'+pw+'" data-pr="'+pr+'"><span class="sn" role="button" title="Tap to mark warm-up">'+i+'</span>'
    +'<input class="w" type="text" inputmode="decimal" autocomplete="off" placeholder="'+wPh+'">'
    +sep
    +'<input class="r" type="number" inputmode="numeric" placeholder="'+rPh+'">'
    +'<span class="prtag">PR</span><span class="eq">=</span><span class="vol'+fill+'" title="'+(fill?'Tap to fill last time':'')+'">'+(pvVol?fmtVol(pvVol):'')+'</span><button class="setdel" type="button" aria-label="Delete set">Delete</button></div>';
}
function freeSetRow(i, pv, name){ return buildSetRow(i, pv, name); }
// Self-calibrated Epley rep denominator. The load–rep relationship w(1+r/K) uses K=30 by default, but K
// varies by person and lift. A set logged as "Max" (ef===2) is a near-true failure point, so two Max sets
// of the SAME exercise at different loads pin K: w1(1+r1/K)=w2(1+r2/K) ⇒ K=(w2·r2 − w1·r1)/(w1 − w2). We
// pool valid within-exercise pairs across the log, take the median, clamp to a sane range, and fall back to
// 30 when there isn't enough failure data. This grounds the effort model in the user's own data.
let _repDenom=null;   // memoised; invalidated on save (see saveBtn)
function effortRepDenom(){
  if(_repDenom!=null) return _repDenom;
  const ks=[];
  Object.keys(hist).forEach(name=>{
    if(isTimed(name) || isBW(name)) return;
    const mx=(hist[name]||[]).filter(e=>e.ef===2 && (parseFloat(e.w)||0)>0 && (parseInt(e.r)||0)>0)
      .map(e=>({w:parseFloat(e.w), r:parseInt(e.r)}));
    for(let i=0;i<mx.length;i++) for(let j=i+1;j<mx.length;j++){
      const a=mx[i], b=mx[j]; if(a.w===b.w) continue;
      const k=(b.w*b.r - a.w*a.r)/(a.w - b.w);
      if(k>=15 && k<=50) ks.push(k);            // discard implausible fits (bad reps, warm-up mislabels)
    }
  });
  ks.sort((x,y)=>x-y);
  _repDenom = ks.length ? Math.max(20, Math.min(40, ks[Math.floor(ks.length/2)])) : 30;
  return _repDenom;
}
// Single estimated-1RM (Epley φ) used by EVERY strength/1RM surface — the growth-signal load trend, the
// Monte Carlo trend seed, the PRs count, the effort default, and the prediction ledger — so all graphs read
// the same φ. Uses the self-calibrated denominator (whitepaper §effort), not a hardcoded 30.
function e1rm(w,r){ w=parseFloat(w)||0; r=parseInt(r)||0; return w>0&&r>0 ? w*(1+r/effortRepDenom()) : 0; }
// Estimate this session's effort (proximity to failure) from the numbers: predict how many reps this load
// should fail at, using your best set of the last twelve weeks as the anchor and a self-calibrated Epley denominator
// (effortRepDenom), then RIR ≈ predicted − done. Returns 0 Easy / 1 Hard / 2 Max, or null when there's no
// trustworthy signal (no external load, or no prior baseline yet → treated as Hard). A tap on the pill overrides it.
const ANCHOR_DAYS=84;
function inferEffort(name, g){
  if(isTimed(name) || isBW(name)) return null;                 // no external-load model for holds/bodyweight
  const K=effortRepDenom();
  const h=hist[name]||[];                         // best e1RM of the last twelve weeks before this session: it rolls, so a best from before a long break does not make today's hard set look easy
  const since=Date.now()-ANCHOR_DAYS*86400000, best={ low:0, high:0 }; h.forEach(e=>{ if(e.d<since) return; const w=parseFloat(e.w)||0, r=parseInt(e.r)||0; if(w>0&&r>0){ const x=w*(1+r/K), b=r<=EST_REPS?"low":"high"; if(x>best[b]) best[b]=x; } });
  let bw=0, br=0, be=0;                                         // this session's hardest set (highest e1RM among filled rows)
  (g?g.querySelectorAll(".setrow"):[]).forEach(row=>{
    if(row.classList.contains("warm")) return;   // warm-ups aren't the working effort
    const w=parseFloat(row.querySelector(".w").value)||0, r=parseInt(row.querySelector(".r").value)||0;
    if(w>0&&r>0){ const x=w*(1+r/K); if(x>be){ be=x; bw=w; br=r; } } });
  if(be<=0) return null;                                        // nothing logged yet → keep the current default
  const anchor = br<=EST_REPS ? best.low||best.high : best.high||best.low;   // short sets against short sets, long against long, where there are any
  if(anchor<=0) return null;                                    // first time on this lift, or back after a long break → no baseline → Hard
  const rir = K*(anchor/bw - 1) - br;                          // predicted reps-to-failure at this load, minus reps done
  if(rir <= 1) return 2;                                        // 0–1 in reserve → Max
  if(rir >= 4) return 0;                                        // ~4+ in reserve → Easy
  return 1;                                                     // Hard
}
// per-exercise effort picker — auto-estimated from your load vs your best (see inferEffort), one tap to
// override. Starts in "auto" mode (data-auto="1") and re-estimates as you type until you tap it.
// Timed/hold moves have no meaningful proximity-to-failure, so they skip it (always counted as Hard).
// "+ add set" leads the footer row; holds get it on a row of its own. The footer (.cardfoot) is always the
// card's last child: new/copied set rows insert before it, so they never land below the effort picker.
function cardFoot(name){
  const add='<a class="demo addset" role="button">'+ICON.plus+'add set</a>';
  if(isTimed(name)) return '<div class="cardfoot freeadd">'+add+'</div>';
  return '<div class="cardfoot efbar" data-ef="1" data-auto="1">'+add
    + '<button type="button" class="efchip" aria-haspopup="menu" aria-label="How hard: Hard"><span class="eflbl">Hard</span>'
    + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>';
}
let _efPop=null;
function openEffortMenu(anchor, cur, onPick, opts){   // opts: [{lbl, tip}] — the effort levels by default, or the cardio zones
  opts=opts||EFFORT_OPTS;
  if(!_efPop){ _efPop=document.createElement("div"); _efPop.className="exmenu-pop wkmenu efmenu"; _efPop.setAttribute("role","menu"); _efPop.setAttribute("aria-label","How hard?"); document.body.appendChild(_efPop);
    const close=()=>{ _efPop.classList.remove("show"); _efPop.innerHTML=""; };
    _efPop.close=close;
    document.addEventListener("click", e=>{ if(_efPop.classList.contains("show") && !e.target.closest(".efmenu")) close(); });
    document.addEventListener("keydown", e=>{ if(_efPop.classList.contains("show") && e.key==="Escape"){ close(); if(_efPop._anchor) _efPop._anchor.focus({preventScroll:true}); } });
    document.addEventListener("scroll", ()=>{ if(_efPop.classList.contains("show") && Date.now()-_efPop._at>150) close(); }, true); }
  const ck='<svg class="mck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  _efPop.innerHTML=opts.map((o,i)=>'<button type="button" class="mi" role="menuitemradio" aria-checked="'+(i===cur)+'" data-ef="'+i+'"><span>'+esc(o.lbl)+'<small>'+esc(o.tip.split(".")[0])+'</small></span>'+(i===cur?ck:'')+'</button>').join("");
  _efPop.querySelectorAll(".mi").forEach(b=> b.onclick=e=>{ e.stopPropagation(); _efPop.close(); onPick(+b.dataset.ef); anchor.focus({preventScroll:true}); });
  _efPop._anchor=anchor; _efPop._at=Date.now();
  _efPop.style.visibility="hidden"; _efPop.classList.add("show");
  const r=anchor.getBoundingClientRect(), mw=_efPop.offsetWidth, mh=_efPop.offsetHeight;
  let top=r.bottom+6; if(top+mh > window.innerHeight-8) top=Math.max(8, r.top-mh-6);
  _efPop.style.left=Math.max(8, Math.min(window.innerWidth-mw-8, r.right-mw))+"px"; _efPop.style.top=top+"px"; _efPop.style.visibility="";
  (_efPop.querySelector('.mi[aria-checked="true"]')||_efPop.querySelector(".mi")).focus({preventScroll:true});
}
function setEffortSel(bar, ef){ bar.dataset.ef=ef; const o=EFFORT_OPTS[ef]||EFFORT_OPTS[1], c=bar.querySelector(".efchip");
  if(c){ c.querySelector(".eflbl").textContent=o.lbl; c.setAttribute("aria-label","How hard: "+o.lbl); } }
// re-estimate an auto pill from the group's current set inputs; no-op once the user has tapped (manual)
function refreshAutoEffort(g){
  const bar=g&&g.querySelector(".efbar"); if(!bar || bar.dataset.auto!=="1") return;
  const inf=inferEffort(g.dataset.ex, g);
  setEffortSel(bar, inf==null?1:inf);
}
function wireEffortBar(g){
  const bar=g.querySelector(".efbar"); if(!bar) return;
  refreshAutoEffort(g);   // seed from any prefilled values
  const chip=bar.querySelector(".efchip"); if(!chip) return;
  chip.onclick=e=>{ e.stopPropagation(); openEffortMenu(chip, +bar.dataset.ef, ef=>{
    bar.dataset.auto="0";   // user took control — stop auto-estimating for this log
    setEffortSel(bar, ef); captureDraft(); }); };
}
// Rep/set target for a free or suggested-session move, from the user's GOAL: strength → low reps & more
// sets, hypertrophy → moderate, fat-loss/fitness → higher reps. Compound anchors get the lower bracket,
// accessories the higher one. Drives both the displayed target and the progressive-overload cues.
// suggested set count for a data-picked / free exercise (strength trains a touch heavier on sets)
function objSets(name){ return settings.objective==="strength" ? 4 : 3; }
function objTarget(name){
  const sch=(REPSCHEME[settings.objective]||REPSCHEME.muscle).balanced;
  const reps = roleFor(name)==="compound" ? sch.c : sch.a;
  return objSets(name)+" × "+reps;
}
function buildFreeGroup(name){
  const prev=last[name]||[];
  const g=document.createElement("div"); g.className="group"; g.dataset.ex=name;
  const nSets=objSets(name);
  // rep target from the user's objective so the range AND the progressive-overload step (load, or a rep) match
  // the goal — a strength session nudges toward load, a hypertrophy one toward reps.
  const tgt=isTimed(name)?"":objTarget(name);
  const ov=overloadPlan(name, tgt, prev), eq=equipFor(name);
  let rows=""; for(let i=0;i<nSets;i++) rows+=buildSetRow(i+1, prev[i], name, ov.sets[i]);
  const mcol=MCOLOR[muscleFor(name)[0]]||"#888888";
  const mp=[];
  if(tgt) mp.push('<span class="tg">'+esc(tgt)+'</span>');
  if(ov.chip) mp.push(ovChipHTML(ov));
  mp.push(scoreTag(name));
  const metaLine='<div class="exmeta">'+mp.join('<span class="dot">·</span>')+'</div>';
  g.innerHTML='<div class="pad" style="padding-bottom:0">'
    +'<div class="exhead"><span class="eqic tinted" style="background:'+hexAlpha(mcol,.15)+';color:'+mcol+'" title="'+esc(eq.label)+'">'+EQUIP[eq.key]+'</span><span class="nm">'+esc(name)+'</span>'
    +'<button class="lnkic menubtn" data-free="1" data-ex="'+esc(name)+'" aria-label="More actions">'+ICON.more+'</button></div>'
    +metaLine+(ov.note?'<div class="ovnote">'+esc(ov.note)+'</div>':'')+'</div>'
    +rows+cardFoot(name);
  wireEffortBar(g);
  g.querySelector(".addset").onclick=()=>{ const n=g.querySelectorAll(".setrow").length+1;
    const tmp=document.createElement("div"); tmp.innerHTML=freeSetRow(n,null,name);
    g.querySelector(".cardfoot").insertAdjacentElement("beforebegin", tmp.firstChild); captureDraft(); refreshSetFocus(g); };
  return g;
}
function renderFree(){
  if(typeof renderTravelBanner==="function") renderTravelBanner();
  const _fd=draft["free"], spon=!!(_fd && _fd.spon);
  const list=$("exlist"); list.innerHTML=""; list.classList.toggle("norise", _noRise); _noRise=false;
  const hint=document.createElement("p"); hint.className="freehint";
  hint.textContent = spon
    ? "Suggested session — picked from your recent training. Tweak anything, then log your sets."
    : "Grouped by muscle and saved to history like a plan workout.";
  list.appendChild(hint);
  const addBtn=document.createElement("button"); addBtn.className="btn tinted wide"; addBtn.id="addExBtn";
  addBtn.innerHTML=ICON.plus+"Add exercise"; addBtn.onclick=()=>openAdd("free"); list.appendChild(addBtn);   // the Add sheet opens led by its suggestions
  const fd=draft["free"];
  if(fd && fd.s && (Date.now()-(fd.t||0) <= 20*3600*1000)){
    const cdl=sessCardio();   // warm-ups lead, finishers close; freeSection slots the muscle sections between them
    cdl.forEach((c,ci)=>{ if(!c.end) list.insertBefore(buildCardioCard(c.n, ci, 0), addBtn); });
    cdl.forEach((c,ci)=>{ if(c.end) list.insertBefore(buildCardioCard(c.n, ci, 1), addBtn); });
    Object.keys(fd.s).forEach(name=>{ freeSection(sectionKeyFor(name)).appendChild(buildFreeGroup(name)); });
    applyDraft();
  } else if(fd){ delete draft["free"]; sset("draft", draft); }
  list.querySelectorAll(".group").forEach(refreshSetFocus);   // same done marks as plan sessions
  renderStartMode();
  renderSessionRose();
  updateClearBtn();
}
function freeSection(key){
  const list=$("exlist");
  let sec=list.querySelector('.secgrp[data-sec="'+key+'"]');
  if(sec) return sec;
  sec=document.createElement("div"); sec.className="secgrp"; sec.dataset.sec=key;
  sec.innerHTML='<div class="mglabel"><span class="cdot" style="background:'+(MCOLOR[key]||"#888")+'"></span>'+esc(sectionLabel(key))+'</div>';
  const order=sectionOrder(), idx=order.indexOf(key)<0?999:order.indexOf(key), addBtn=$("addExBtn");
  let placed=false;
  list.querySelectorAll(".secgrp").forEach(s=>{ const oi=order.indexOf(s.dataset.sec); if(!placed && (oi<0?999:oi)>idx){ list.insertBefore(sec,s); placed=true; } });
  const fin=list.querySelector(".cdgroup.cdend")||addBtn;   // above the finishers
  if(!placed){ if(fin) list.insertBefore(sec,fin); else list.appendChild(sec); }
  return sec;
}
function addFreeExercise(name){
  freeSection(sectionKeyFor(name)).appendChild(buildFreeGroup(name));
  closeSheet("Add"); toast("Added "+name); captureDraft();
}
function addPlanExercise(name){
  const p=activePlan(), w=p.workouts[curWk];
  w.ex.push({n:name, t:"3 × 8–12", s:3});
  sset("plans",plans);
  closeSheet("Add"); renderWorkout(); toast("Added "+name+" to "+w.name);
}
let addTarget="free", addFilter=null;
// ---- favourite exercises: a starred shortlist, pinned to the top of the Add list and floated to the
// top of a Swap. Stored as names in settings so it syncs with everything else the lifter owns. ----
const favList=()=> settings.favEx||(settings.favEx=[]);
function isFav(name){ return favList().indexOf(name)>=0; }
async function toggleFav(name){
  const f=favList(), i=f.indexOf(name);
  if(i>=0) f.splice(i,1); else f.push(name);
  await sset("settings", settings);
  // repaint whichever list is on screen so the star and the Favourites section agree
  if($("sheetAdd") && $("sheetAdd").classList.contains("show")) renderAddList($("addSearch").value);
  else if($("sheetSwap") && $("sheetSwap").classList.contains("show")) renderSwapList();
  toast(i>=0 ? ("Removed "+name+" from favourites") : ("Favourited "+name));
}
// favourites first, then whatever order the caller already chose
function favFirst(arr){ return arr.slice().sort((a,b)=> (isFav(b)?1:0)-(isFav(a)?1:0)); }
$("addClose").onclick=()=>closeSheet("Add");
$("scrimAdd").onclick=()=>closeSheet("Add");
// While a query is typed its results lead the list, so they show in the space above the keyboard; the filters above
// them are one scroll up. An empty query goes back to the top.
function scrollToResults(sheetId, listId, q){ const sh=$(sheetId), b=sh && sh.querySelector(".sheetbody"), l=$(listId); if(!b || !l) return;
  b.scrollTop = q ? Math.max(0, l.offsetTop - b.offsetTop - 8) : 0; }
// one render per frame however fast you type
let _addRaf=0;
$("addSearch").addEventListener("input", ()=>{ cancelAnimationFrame(_addRaf); _addRaf=requestAnimationFrame(()=>{
  const q=$("addSearch").value; renderAddList(q); scrollToResults("sheetAdd", "addList", q.trim()); }); });
// the keyboard's Search key puts the keyboard away, so the whole list shows
["addSearch","libSearch"].forEach(id=>{ const el=$(id); if(el) el.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); el.blur(); } }); });
function syncLevelSeg(){ document.querySelectorAll('#addLevelSeg .s, #swapLevelSeg .s').forEach(s=> s.classList.toggle('active', s.dataset.lv===equipLevel)); }
function syncSortBtns(){ document.querySelectorAll(".sortbtn").forEach(btn=>{ btn.classList.toggle("on", exSort==="score"); btn.innerHTML=ICON.sort+'<span>'+(exSort==="score"?"By hypertrophy ★":"A–Z")+'</span>'; }); }
function toggleExSort(){ exSort = exSort==="score"?"az":"score"; syncSortBtns();
  if($("sheetAdd").classList.contains("show")) renderAddList($("addSearch").value);
  if($("sheetSwap").classList.contains("show")) renderSwapList(); }
document.querySelectorAll(".sortbtn").forEach(b=> b.onclick=toggleExSort);
syncSortBtns();
document.querySelectorAll("#addLevelSeg .s").forEach(s=> s.onclick=()=>{ equipLevel=s.dataset.lv; addFilter=null; syncLevelSeg(); if(_sugg) _sugg=suggestFreeEx(3); renderAddList($("addSearch").value); });   // other equipment: other suggestions
let _sugg=null;   // the free workout's suggested exercises while the Add sheet is open: [{list (versions), at, why}]
function openAdd(target, filter, cdReplace){ addTarget=target||"free"; addFilter=filter||null; _cdReplace=cdReplace!=null ? cdReplace : null; $("addSearch").value=""; syncLevelSeg();
  _sugg = addTarget==="free" ? suggestFreeEx(3) : null; renderAddList(""); openSheet("Add"); }
// a suggested exercise's row: tap to add it, ↻ for its next version (the equipment at hand)
function suggRow(sg){ const name=sg.list[sg.at], row=buildExRow(name,{meta:sg.why+(sg.list.length>1?" · "+(sg.at+1)+" of "+sg.list.length:"")});
  row.querySelector(".info").onclick=()=>chooseAdd(name);
  if(sg.list.length>1){ const b=document.createElement("button"); b.type="button"; b.className="spswap"; b.setAttribute("aria-label","Another version of this exercise"); b.textContent="↻";
    b.onclick=ev=>{ ev.stopPropagation(); sg.at=(sg.at+1)%sg.list.length; row.replaceWith(suggRow(sg)); }; row.insertBefore(b,row.querySelector(".scoretag")); }
  return row; }
function chooseAdd(name){ if(addTarget==="plan") addPlanExercise(name); else addFreeExercise(name); }
function renderAddChips(order){
  const wrap=$("addChips"); wrap.innerHTML="";
  const mk=(key,label,color,html)=>{ const c=document.createElement("button"); c.className="chip"+((addFilter===key)?" on":"");
    c.innerHTML=(html||(color?'<span class="cdot" style="background:'+color+'"></span>':''))+esc(label);
    c.onclick=()=>{ addFilter=key; renderAddList($("addSearch").value); }; wrap.appendChild(c); };
  mk(null,"All",null);
  if(favList().length) mk("__fav","Favourites",null,'<span class="chipstar">'+ICON.heartF+'</span>');
  mk("__cardio","Cardio",CD_COL);
  order.forEach(k=> mk(k, sectionLabel(k), MCOLOR[k]||"#888"));
}
function renderAddList(filter){
  const wrap=$("addList"); wrap.innerHTML="";
  const raw=(filter||"").trim(), f=raw.toLowerCase(), lib=exerciseLibrary(), cds=cardioActs().filter(n=>n.toLowerCase().includes(f));
  if(addFilter==="__cardio"){ renderAddChips(sectionOrder());
    if(!cds.length) wrap.innerHTML='<p class="freehint">No cardio matches “'+esc(raw)+'”.</p>';
    else { const lab=document.createElement("p"); lab.className="freehint"; lab.textContent="A warm-up or finisher: logged with this workout, it counts toward your cardio goal."; wrap.appendChild(lab); }
    cds.forEach(n=>wrap.appendChild(cardioAddRow(n))); return; }
  if(_sugg && _sugg.length && !raw && !addFilter){   // a free workout: what to add next leads the list
    const lab=document.createElement("div"); lab.className="addhdr"; lab.id="addSuggHd"; lab.innerHTML=ICON.starF+'Suggested next'; wrap.appendChild(lab);
    _sugg.forEach(sg=>wrap.appendChild(suggRow(sg))); }
  if(raw && !lib.some(n=>n.toLowerCase()===f) && !cds.some(n=>n.toLowerCase()===f)){
    const row=document.createElement("div"); row.className="planrow";
    row.innerHTML='<div class="check" style="color:var(--accent)">＋</div><div class="info"><div class="nm">Add “'+esc(raw)+'”</div><div class="meta">custom exercise</div></div>';
    row.querySelector(".info").onclick=()=>chooseAdd(raw); wrap.appendChild(row);
  }
  const matches=lib.filter(n=>n.toLowerCase().includes(f) && levelAllows(n));
  const bySec={}; matches.forEach(n=>{ const k=sectionKeyFor(n); (bySec[k]=bySec[k]||[]).push(n); });
  const order=sectionOrder().filter(k=>bySec[k]); Object.keys(bySec).forEach(k=>{ if(order.indexOf(k)<0) order.push(k); });
  renderAddChips(order);
  const favs=matches.filter(isFav);
  // "Favourites" is a view of the same list, not a muscle — handle it before the section machinery
  if(addFilter==="__fav"){
    if(!favs.length) wrap.innerHTML='<p class="freehint">No favourites yet — tap the ♡ on any exercise to keep it here.</p>';
    else favs.forEach(n=>{ const row=buildExRow(n); row.querySelector(".info").onclick=()=>chooseAdd(n); wrap.appendChild(row); });
    return;
  }
  if(exSort==="score"){
    let arr = addFilter ? (bySec[addFilter]||[]) : matches.slice();
    arr = favFirst(arr.slice().sort((a,b)=> hScore(b).s-hScore(a).s || a.localeCompare(b)));
    if(!addFilter && raw) cds.forEach(n=>wrap.appendChild(cardioAddRow(n)));   // a search finds the cardio too
    arr.slice(0,90).forEach(n=>{ const row=buildExRow(n); row.querySelector(".info").onclick=()=>chooseAdd(n); wrap.appendChild(row); });
    return;
  }
  const keys = (addFilter && bySec[addFilter]) ? [addFilter] : order;
  let shown=0;
  if(!addFilter && favs.length){          // starred lifts sit above the muscle sections, and repeat within them
    const lab=document.createElement("div"); lab.className="addhdr";
    lab.innerHTML='<span class="chipstar">'+ICON.heartF+'</span>Favourites'; wrap.appendChild(lab);
    favs.forEach(n=>{ shown++; const row=buildExRow(n); row.querySelector(".info").onclick=()=>chooseAdd(n); wrap.appendChild(row); });
  }
  if(!addFilter && raw && cds.length){   // a search finds the cardio too: it leads, since its name is what was typed
    const lab=document.createElement("div"); lab.className="addhdr"; lab.innerHTML='<span class="cdot" style="background:'+CD_COL+'"></span>Cardio'; wrap.appendChild(lab);
    cds.forEach(n=>wrap.appendChild(cardioAddRow(n))); }
  keys.forEach(k=>{
    if(shown>=90) return;
    if(!addFilter){ const lab=document.createElement("div"); lab.className="addhdr";
      lab.innerHTML='<span class="cdot" style="background:'+(MCOLOR[k]||"#888")+'"></span>'+esc(sectionLabel(k)); wrap.appendChild(lab); }
    bySec[k].forEach(n=>{ if(shown>=90) return; shown++;
      const row=buildExRow(n);
      row.querySelector(".info").onclick=()=>chooseAdd(n);
      wrap.appendChild(row);
    });
  });
}
// shared rich exercise row: equipment symbol + muscle dot + name + score + inspect (+ optional check/meta)
function buildExRow(name, opts){
  opts=opts||{};
  const eq=equipFor(name), mcol=MCOLOR[muscleFor(name)[0]]||"#888888";
  const row=document.createElement("div"); row.className="planrow exrow pick"; row.dataset.ex=name;   // data-ex: press and hold to peek
  row.innerHTML='<span class="eqic sm" title="'+esc(eq.label)+'">'+EQUIP[eq.key]+'</span>'
    +'<div class="info"><div class="nm"><span class="mdot" style="background:'+mcol+'"></span>'+esc(name)+'</div>'+(opts.meta?'<div class="meta">'+esc(opts.meta)+'</div>':'')+'</div>'
    +'<span class="scoretag">'+ICON.starF+hScore(name).s+'</span>'
    +(opts.checked?'<span class="swapcheck">✓</span>':'')
    +'<a class="lnkic favbtn'+(isFav(name)?' on':'')+'" title="'+(isFav(name)?'Remove from favourites':'Add to favourites')+'" aria-label="Favourite">'+(isFav(name)?ICON.heartF:ICON.heartE)+'</a>'
    +'<a class="lnkic inspect" title="Inspect">'+ICON.info+'</a>';
  row.querySelector(".inspect").onclick=(ev)=>{ ev.stopPropagation(); openInfo(name); };
  row.querySelector(".favbtn").onclick=(ev)=>{ ev.stopPropagation(); toggleFav(name); };
  return row;
}

// ---- cardio inside a strength session: warm-ups and finishers ----
// Added from Add exercise → Cardio, as many as you like. The first goes above the lifts (a warm-up), later ones below
// them (a finisher); the card's menu moves one across, changes its activity or removes it. In a plan they belong to
// the workout day (w.cardio = [{n, end}]), the way an added lift does, so they come back every time; in Free mode
// they live in the draft (draft.free.cd). Each card: minutes (and km for runs and walks) with last time's numbers
// in grey (10 min the first time), and an effort-zone chip (Easy to start). Logging one before the first set starts
// the session clock that many minutes in, since the warm-up was part of the session; a finisher logged after the
// lifts stretches the session to that moment. On Finish each one is saved as its own cardio entry (src:"session"),
// so it counts toward the weekly cardio goal and the stars like any other cardio, and the share image and the feed
// post name it. The typed values ride in the draft (draft[sig].cd, in list order).
const CD_COL="#9775fa", CD_GYM=["Cycling","Running","Rowing","Ski Erg","Air Bike","Elliptical","Stair Climber","Walking","Jump Rope"];
// a pulse line, not a heart: in the Add list a heart is the favourite button
const CD_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.5-6 5 12 2.5-6h4"/></svg>';
const CD_ZONES=()=>CZONES.map(z=>({ lbl:z.lbl, tip:z.sub.charAt(0).toUpperCase()+z.sub.slice(1) }));
let _cdReplace=null;   // Change activity: the card whose activity the Add sheet's pick replaces
// the cardio choices, gym machines first
function cardioActs(){ const all=actsInCat("cardio").map(a=>a.n); return CD_GYM.filter(n=>all.includes(n)).concat(all.filter(n=>!CD_GYM.includes(n))); }
// a stored cardio list (the first release kept one {n} object)
function cdArr(v){ return Array.isArray(v) ? v : v && v.n ? [v] : []; }
// the cardio of the workout on screen, [{n, end}] in list order — the live array, so edits to it stick
function sessCardio(){
  if(freeMode){ const d=draft["free"]; if(!d) return []; d.cd=cdArr(d.cd); return d.cd; }
  const w=activePlan().workouts[curWk]; if(!w) return []; if(w.cardio && !Array.isArray(w.cardio)) w.cardio=cdArr(w.cardio); return w.cardio||[]; }
// "Cycling 12 min + Running 8 min, 1.6 km" (short: "20 min cardio") from [{name, mins, dist}]
function cdText(list, short){ list=(list||[]).filter(c=>c && (c.mins>0 || c.dist>0)); if(!list.length) return "";
  if(short){ const m=list.reduce((a,c)=>a+(c.mins||0),0); return m ? m+" min cardio" : list.map(c=>c.name).join(" + "); }
  return list.map(c=>c.name+(c.mins ? " "+c.mins+" min" : "")+(c.dist ? (c.mins ? ", " : " ")+c.dist+" km" : "")).join(" + "); }
// the last time this activity was logged inside a session: the grey hints and the starting zone
function cdLast(n){ let b=null; (extlog||[]).forEach(e=>{ if(e.kind==="cardio" && e.src==="session" && e.name===n && (!b || e.d>b.d)) b=e; }); return b; }
function cdRead(g){ const v=c=>{ const el=g.querySelector(c); return el ? el.value.trim() : ""; }, f=g.querySelector(".cdfoot");
  return { n:g.dataset.cd, end:g.classList.contains("cdend") ? 1 : 0, m:v(".cm"), k:v(".ck"), z:f ? f.dataset.z : "z1", za:f && f.dataset.auto==="0" ? 0 : 1 }; }
// the cards on screen in list order (data-ci), not screen order
function cdCards(){ return [...document.querySelectorAll("#exlist .cdgroup")].sort((a,b)=>+a.dataset.ci-+b.dataset.ci); }
function cdRefresh(g){ const row=g.querySelector(".cdrow"); if(!row) return; const v=cdRead(g), was=row.classList.contains("done"),
    ok=(parseFloat(v.m)||0)>0 || (parseFloat(v.k)||0)>0, sn=row.querySelector(".sn");
  row.classList.toggle("done", ok);
  if(sn){ sn.setAttribute("aria-label", ok ? "Cardio, done" : "Cardio");
    if(ok && !was && row.dataset.seen){ sn.classList.add("justdone"); sn.addEventListener("animationend", ()=> sn.classList.remove("justdone"), {once:true}); } }
  row.dataset.seen="1"; }
function cdSetZone(g, z){ const f=g.querySelector(".cdfoot"), zd=CZONES.find(x=>x.z===z)||CZONES[0]; if(!f) return;
  f.dataset.z=zd.z; const c=f.querySelector(".efchip"); c.querySelector(".eflbl").textContent=zd.lbl; c.setAttribute("aria-label","Effort: "+zd.lbl); }
function buildCardioCard(n, ci, end){
  const act=actByName(n), lt=cdLast(n), z=(lt && lt.zone) || "z1";
  const g=document.createElement("div"); g.className="group cdgroup"+(end ? " cdend" : ""); g.dataset.cd=n; g.dataset.ci=ci;
  g.innerHTML='<div class="pad" style="padding-bottom:0"><div class="exhead"><span class="eqic tinted" style="background:'+hexAlpha(CD_COL,.15)+';color:'+CD_COL+'" title="Cardio">'+CD_ICON+'</span>'
    +'<span class="nm">'+esc(n)+'</span><button class="lnkic menubtn" data-cd="1" data-ci="'+ci+'" aria-label="More actions">'+ICON.more+'</button></div></div>'
    +'<div class="cdrow"><span class="sn" aria-label="Cardio">'+CD_ICON+'</span>'
    +'<input class="cm" type="text" inputmode="numeric" autocomplete="off" placeholder="'+(lt && lt.mins ? lt.mins : 10)+'" aria-label="Minutes"><span class="unit">min</span>'
    +(act.run ? '<input class="ck" type="text" inputmode="decimal" autocomplete="off" placeholder="'+(lt && lt.dist ? lt.dist : '–')+'" aria-label="Kilometres"><span class="unit">km</span>' : '')
    +'</div><div class="cardfoot efbar cdfoot" data-z="z1" data-auto="1"><button type="button" class="efchip" aria-haspopup="menu" aria-label="Effort">'
    +'<span class="eflbl"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button></div>';
  cdSetZone(g, z);
  g.querySelectorAll(".cm,.ck").forEach(el=>{
    el.addEventListener("input", ()=>{ if(el.value.indexOf(",")>=0) el.value=el.value.replace(/,/g,"."); cdRefresh(g); captureDraft(); });
    // the grey value is today's target: tapping an empty box takes it, selected, so typing replaces it
    el.addEventListener("focus", ()=>{ if(!el.value && /^\d+(\.\d+)?$/.test(el.placeholder)){ el.value=el.placeholder; cdRefresh(g); captureDraft(); }
      setTimeout(()=>{ try{ el.select(); }catch(_){} }, 0); });
    el.addEventListener("blur", ()=>{ const m=parseFloat(g.querySelector(".cm").value)||0;
      // logged before the first set: the session clock starts already m minutes in
      if(m>0 && !timer.running && timer.elapsed===0){ timer.elapsed=Math.min(m,180)*60; tmrStart(); _lastSetEl=tmrElapsed(); _lastSetAt=Date.now(); }
      // a finisher logged after the lifts: the session ran until now
      else if(m>0 && end && timer.running){ _lastSetEl=Math.max(_lastSetEl, tmrElapsed()); _lastSetAt=Date.now(); }
      captureDraft(); });
  });
  const chip=g.querySelector(".efchip");
  chip.onclick=e=>{ e.stopPropagation(); const f=g.querySelector(".cdfoot");
    openEffortMenu(chip, Math.max(0, CZONES.findIndex(x=>x.z===f.dataset.z)), i=>{ f.dataset.auto="0"; cdSetZone(g, CZONES[i].z); captureDraft(); }, CD_ZONES()); };
  return g;
}
// put the typed values back after a render (by list position, while it still holds the same activity)
function cdApply(d){ const vs=cdArr(d && d.cd); if(!vs.length) return;
  cdCards().forEach(g=>{ const v=vs[+g.dataset.ci]; if(!v || v.n!==g.dataset.cd) return;
    const set=(c,x)=>{ const el=g.querySelector(c); if(el && x) el.value=x; };
    set(".cm", v.m); set(".ck", v.k);
    if(v.za===0 && v.z){ cdSetZone(g, v.z); g.querySelector(".cdfoot").dataset.auto="0"; }
    cdRefresh(g); }); }
// the cards as cardio log entries on Finish, in screen order (warm-ups first; each its own timestamp), [] when empty
function sessCardioEntries(){
  const t0=Date.now(), out=[];
  document.querySelectorAll("#exlist .cdgroup").forEach(g=>{
    const v=cdRead(g), act=actByName(v.n), mins=Math.round(parseFloat(v.m)||0), dist=parseFloat(v.k)||0;
    if(!(mins>0) && !(dist>0)) return;
    const zd=CZONES.find(z=>z.z===v.z)||CZONES[0], bw=bwNow();
    const e={ d:t0+out.length, kind:"cardio", name:act.n, cat:act.cat||"cardio", zone:zd.z, mins, muscles:act.muscles.slice(), src:"session" };
    e.vol = Math.round(act.run && dist ? bw*dist*(act.k||7)*zd.f : bw*mins*(act.rate||0.5)*zd.f);   // the rough load, as the Cardio log has it
    e.cf = act.cf!=null ? act.cf : 1;
    if(dist){ e.dist=round1(dist); if(mins) e.pace=round1(mins/dist); }
    if(v.end) e.end=1;
    out.push(e); });
  return out;
}
// one cardio list change, in the plan (saved) or the Free draft, with the typed values kept in step; then re-render
function cdEdit(fn){
  captureDraft();
  const sig=draftSig(), w=freeMode ? null : activePlan().workouts[curWk], L=w ? (w.cardio=cdArr(w.cardio)) : null;
  if(freeMode && !draft["free"]) draft["free"]={ t:Date.now(), s:{} };
  const d=draft[sig]; const vals = d ? (d.cd=cdArr(d.cd)) : [];
  fn(freeMode ? vals : L, vals);
  if(freeMode){ draft["free"].t=Date.now(); if(!vals.length && !Object.keys(draft["free"].s||{}).length) delete draft["free"]; }
  else { if(!L.length) delete w.cardio; sset("plans",plans); if(d && !vals.length) delete d.cd; }
  sset("draft",draft);
  if(freeMode) renderFree(); else renderWorkout();
}
// Add exercise → Cardio: a new card (a warm-up unless one is there, then a finisher), or Change activity's new pick
function chooseCardio(n){
  const ci=_cdReplace, L0=sessCardio(), wn=freeMode ? "" : activePlan().workouts[curWk].name; _cdReplace=null;
  let at=-1;
  cdEdit((L, vals)=>{
    if(ci!=null && L[ci]){ L[ci].n=n; if(vals[ci]) vals[ci].n=n; at=ci; return; }   // what was typed stays
    const end = L0.some(c=>!c.end) ? 1 : 0; L.push({ n, end }); at=L.length-1;
    if(!freeMode && vals.length && vals.length<L.length) vals.length=L.length; });
  closeSheet("Add");
  toast(ci!=null ? "Cardio: "+n : "Added "+n+(wn ? " to "+wn : ""));
  const g=document.querySelector('#exlist .cdgroup[data-ci="'+at+'"]'); if(g && g.scrollIntoView) g.scrollIntoView({ block:"center", behavior:"smooth" });
}
function moveSessCardio(ci){ cdEdit((L, vals)=>{ if(!L[ci]) return; L[ci].end = L[ci].end ? 0 : 1; if(vals[ci] && vals!==L) vals[ci].end=L[ci].end; }); }
function removeSessCardio(ci){
  const L=sessCardio(), c=L[ci]; if(!c) return;
  const w=freeMode ? null : activePlan().workouts[curWk];
  confirmAsk("Remove "+c.n+(w ? " from "+w.name : "")+"?", "Remove", ()=> cdEdit((L, vals)=>{ L.splice(ci,1); if(vals!==L) vals.splice(ci,1); }));
}
function cardioAddRow(n){
  const L=sessCardio(), rep=_cdReplace!=null && L[_cdReplace] ? L[_cdReplace].n : null;
  const row=document.createElement("div"); row.className="planrow exrow pick";
  row.innerHTML='<span class="eqic sm cd" style="color:'+CD_COL+'">'+CD_ICON+'</span><div class="info"><div class="nm">'+esc(n)+'</div><div class="meta">'
    +(rep===n ? "Current" : rep==null && L.some(c=>c.n===n) ? "In this workout · add again" : actByName(n).run ? "Minutes and km" : "Minutes")+'</div></div>';
  row.querySelector(".info").onclick=()=>chooseCardio(n);
  return row;
}

// ================= swap exercise =================
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".swap"); if(a) openSwap(+a.dataset.i); });
$("exlist").addEventListener("click", e=>{ const k=e.target.closest(".rotkeep"); if(k){ e.preventDefault(); rotKeep.add(+k.dataset.i); renderWorkout(); toast("Keeping "+activePlan().workouts[curWk].ex[+k.dataset.i].n); } });
$("exlist").addEventListener("click", e=>{ const u=e.target.closest(".rotuse"); if(u){ e.preventDefault(); rotKeep.delete(+u.dataset.i); renderWorkout(); } });
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".rem"); if(a){ e.preventDefault(); removePlanExercise(+a.dataset.i); } });
// per-exercise "···" overflow menu — one body-level popover positioned under the tapped button
(function(){
  const pop=$("exMenu"); let open=false;
  const close=()=>{ if(!open) return; open=false; pop.classList.remove("show"); pop.innerHTML=""; };
  window.closeExMenu=close;
  function build(btn){
    const xi=+btn.dataset.i, name=btn.dataset.ex, free=btn.dataset.free==="1", canSwap=free||btn.dataset.swap==="1";
    const items=[];
    if(btn.dataset.cd==="1"){ const ci=+btn.dataset.ci, end=!!(sessCardio()[ci]||{}).end;
      items.push({c:"swap", ic:ICON.swap, t:"Change activity", fn:()=>openAdd(freeMode?"free":"plan", "__cardio", ci)});
      items.push({c:"move", ic:end ? ICON.up : ICON.down, t:end ? "Move above the lifts" : "Move below the lifts", fn:()=>moveSessCardio(ci)});
      items.push({c:"rem danger", ic:ICON.trash, t:"Remove", fn:()=>removeSessCardio(ci)}); }
    else if(canSwap) items.push({c:"swap", ic:ICON.swap, t:"Swap exercise", fn:()=> free ? openSwapFree(name) : openSwap(xi)});
    if(btn.dataset.cd!=="1"){
      items.push({c:"info", ic:ICON.info, t:"Info & demo", fn:()=>openInfo(name)});
      items.push({c:"rem danger", ic:ICON.trash, t:"Remove", fn:()=> free ? removeFreeExercise(btn.closest(".group")) : removePlanExercise(xi)}); }
    pop.innerHTML=items.map((it,k)=>'<button type="button" class="mi '+it.c+'" data-k="'+k+'">'+it.ic+'<span>'+it.t+'</span></button>').join("");
    pop.querySelectorAll(".mi").forEach((el,k)=> el.onclick=()=>{ close(); items[k].fn(); });
    // measure off-screen, then anchor the right edge to the button
    pop.style.visibility="hidden"; pop.classList.add("show"); open=true;
    const r=btn.getBoundingClientRect(), mw=pop.offsetWidth, mh=pop.offsetHeight;
    let left=Math.max(8, r.right-mw);
    let top=r.bottom+6; if(top+mh > window.innerHeight-8) top=Math.max(8, r.top-mh-6);
    pop.style.left=left+"px"; pop.style.top=top+"px"; pop.style.visibility="";
  }
  $("exlist").addEventListener("click", e=>{ const b=e.target.closest(".menubtn"); if(!b) return;
    e.preventDefault(); e.stopPropagation(); open ? close() : build(b); });
  document.addEventListener("click", e=>{ if(open && !e.target.closest("#exMenu") && !e.target.closest(".menubtn")) close(); });
  document.addEventListener("scroll", close, true);   // any scroll dismisses it
})();
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".setdel"); if(a){ e.preventDefault(); removeSetRow(a.closest(".setrow")); } });
// tap the set number to toggle a WARM-UP set: it stays on screen (and in the draft) but is excluded from
// working-set count, volume, PRs, effort, and the saved top set — warm-ups shouldn't skew your logged work.
function renumberSets(g){ let n=0; g.querySelectorAll(".setrow").forEach(r=>{ const sn=r.querySelector(".sn"); if(!sn) return;
  if(r.classList.contains("warm")) sn.textContent="W"; else { n++; sn.textContent=n; } }); }
$("exlist").addEventListener("click", e=>{ const s=e.target.closest(".sn"); if(!s) return;
  const r=s.closest(".setrow"), g=s.closest(".group"); if(!r||!g) return;
  const wasDone=r.classList.contains("done"), num=s.textContent;
  r.classList.toggle("warm"); renumberSets(g); updateSetVol(r, g.dataset.ex); refreshAutoEffort(g); captureDraft();
  refreshSetFocus(g); prSetDone(r);   // a warm-up turned into a working set that beats the best is a completed PR set
  // the check disc looks tappable: say what the tap did, so "unticking" never silently makes a warm-up
  if(wasDone) toast("Set "+num+" is now a warm-up. Tap W to undo.");
  if(navigator.vibrate) try{ navigator.vibrate(10); }catch(_){} });
// Tap a set's volume number:
//  • an empty row showing a dotted previous-session value → fills last time's weight × reps (the "fillable" hint)
//  • a row you've just logged → copies its weight × reps into the next set, adding a fresh set if there isn't one
$("exlist").addEventListener("click", e=>{ const v=e.target.closest(".vol"); if(!v) return; e.preventDefault();
  const r=v.closest(".setrow"), g=v.closest(".group"); if(!r||!g) return;
  const name=g.dataset.ex, wEl=r.querySelector(".w"), rEl=r.querySelector(".r");
  const wv=wEl?wEl.value.trim():"", rv=rEl?rEl.value.trim():"";
  if(wv===""&&rv===""){                                        // empty row → pull from last session
    if(!v.classList.contains("fillable")) return;
    const pw=r.dataset.pw||"", pr=r.dataset.pr||""; if(!pw&&!pr) return;
    if(wEl) wEl.value=pw; if(rEl) rEl.value=pr;
    if(!timer.running && timer.elapsed===0) tmrStart();
    updateSetVol(r, name); refreshAutoEffort(g); refreshSetFocus(g); captureDraft();   // the set's done disc and the exercise's tally, as typing it would
  } else {                                                     // filled row → copy this set to the next one
    if(!v.classList.contains("live")) return;
    let next=r.nextElementSibling;
    while(next && !next.classList.contains("setrow")) next=next.nextElementSibling;
    if(next){ const nw=next.querySelector(".w"), nr=next.querySelector(".r");
      if((nw&&nw.value.trim())||(nr&&nr.value.trim())) next=null; }   // next already has data → append instead
    if(!next){ const n=g.querySelectorAll(".setrow").length+1;
      const tmp=document.createElement("div"); tmp.innerHTML=freeSetRow(n,null,name); next=tmp.firstChild;
      const fa=g.querySelector(".cardfoot"); if(fa) fa.insertAdjacentElement("beforebegin", next); else r.insertAdjacentElement("afterend", next); }
    const nw=next.querySelector(".w"), nr=next.querySelector(".r");
    if(nw) nw.value=wv; if(nr) nr.value=rv;
    if(!timer.running && timer.elapsed===0) tmrStart();
    restStart();   // copying a completed set means that set is done — start the rest clock
    updateSetVol(next, name); refreshAutoEffort(g); refreshSetFocus(g); captureDraft();   // the copied set shows done and the exercise its tally (all sets: finished)
    if(prSetDone(next)) return;   // its burst carries the buzz
  }
  if(navigator.vibrate) try{ navigator.vibrate(15); }catch(e){} });
// Tap a grey value to take it: an empty set row fills with today's numbers and the tapped field is selected,
// so typing replaces it. Leaving the row then counts as completing the set (rest clock, PR check), the same
// as typing it would, since a filled-in value never fires "change" by itself.
$("exlist").addEventListener("focusin", e=>{ const t=e.target; if(!t.classList||(!t.classList.contains("w")&&!t.classList.contains("r"))) return;
  const r=t.closest(".setrow"), g=t.closest(".group"); if(!r||!g) return;
  const wEl=r.querySelector(".w"), rEl=r.querySelector(".r");
  if(!r.classList.contains("warm") && !wEl.value.trim() && !rEl.value.trim() && (r.dataset.pw||r.dataset.pr)){
    wEl.value=r.dataset.pw||""; rEl.value=r.dataset.pr||""; r.dataset.af="1";
    if(!timer.running && timer.elapsed===0) tmrStart();
    updateSetVol(r, g.dataset.ex); refreshAutoEffort(g); refreshSetFocus(g); captureDraft(); }
  if(t.value) setTimeout(()=>{ try{ t.select(); }catch(_){} }, 0); });
$("exlist").addEventListener("focusout", e=>{ const r=e.target.closest && e.target.closest(".setrow"); if(!r || r.dataset.af!=="1" || r.contains(e.relatedTarget)) return;
  delete r.dataset.af; const rEl=r.querySelector(".r"); if(rEl) rEl.dispatchEvent(new Event("change", {bubbles:true})); });
// Swipe a set row left to show Delete (there's no delete button on every row); swipe back or tap elsewhere to close
(function(){ const list=$("exlist"); let row=null, x0=0, y0=0, dx=0, lock=0;
  const closeAll=keep=>list.querySelectorAll(".setrow.swiped").forEach(r=>{ if(r!==keep) r.classList.remove("swiped"); });
  list.addEventListener("touchstart", e=>{ row = e.touches.length===1 ? e.target.closest(".setrow") : null;
    if(row){ x0=e.touches[0].clientX; y0=e.touches[0].clientY; dx=0; lock=0; } }, {passive:true});
  list.addEventListener("touchmove", e=>{ if(!row) return; const x=e.touches[0].clientX-x0, y=e.touches[0].clientY-y0;
    if(!lock){ if(Math.abs(x)<8 && Math.abs(y)<8) return; lock = Math.abs(x)>Math.abs(y)*1.2 ? 1 : -1; }
    if(lock===1) dx=x; }, {passive:true});
  list.addEventListener("touchend", ()=>{ if(!row) return;
    if(lock===1){ if(dx<-40){ closeAll(row); row.classList.add("swiped"); haptic(8); } else if(dx>30) row.classList.remove("swiped"); }
    row=null; });
  document.addEventListener("touchstart", e=>{ if(!e.target.closest(".setrow.swiped")) closeAll(); }, {passive:true, capture:true});
  list.addEventListener("focusin", e=>{ if(!e.target.classList.contains("setdel")) return; const r=e.target.closest(".setrow"); closeAll(r); r.classList.add("swiped"); });
  list.addEventListener("focusout", e=>{ if(e.target.classList.contains("setdel")) e.target.closest(".setrow").classList.remove("swiped"); });
})();
function removeSetRow(r){
  if(!r) return;
  if(hold.row===r) holdStop(false);   // deleting the row mid-hold: kill the timer, don't write a partial time
  const g=r.closest(".group"); if(!g) return;
  const rows=g.querySelectorAll(".setrow");
  if(rows.length<=1){ prKeysShift(g, 0); const w=r.querySelector(".w"), rp=r.querySelector(".r");
    if(w) w.value=""; if(rp) rp.value=""; r.dataset.pvol=""; r.dataset.rested=""; updateSetVol(r, g.dataset.ex); captureDraft(); refreshSetFocus(g); return; }
  prKeysShift(g, [...rows].indexOf(r));   // the PR keys go by the set's place: the sets below move up one
  r.remove();
  renumberSets(g);
  captureDraft(); refreshSetFocus(g);
}
$("exlist").addEventListener("input", e=>{ if(!e.target.classList||(!e.target.classList.contains("w")&&!e.target.classList.contains("r"))) return;
  if(e.target.classList.contains("w")){ let v=e.target.value.replace(/,/g,".").replace(/[^0-9.]/g,""); const i=v.indexOf("."); if(i>=0) v=v.slice(0,i+1)+v.slice(i+1).replace(/\./g,""); if(v!==e.target.value) e.target.value=v; }
  if(!timer.running && timer.elapsed===0 && e.target.value.trim()!=="") tmrStart();
  const r=e.target.closest(".setrow"), g=e.target.closest(".group");
  if(r&&g){ updateSetVol(r, g.dataset.ex); refreshAutoEffort(g);
    // stamp only — the rest countdown still starts on blur, as it does today
    if(!r.dataset.rested && setRowDone(r, g.dataset.ex)){ _lastSetEl=tmrElapsed(); _lastSetAt=Date.now(); _absenceAsked=false; }
    refreshSetFocus(g); }   // done-state and the header tally update as you type, not only on blur
  captureDraft(); });
function updateSetVol(r, name){
  const wv=r.querySelector(".w").value.trim(), rv=r.querySelector(".r").value.trim(), vEl=r.querySelector(".vol");
  if(r.classList.contains("warm")){ vEl.textContent="warm-up"; vEl.classList.remove("live","fillable"); r.classList.remove("novol"); setRowPR(r,false); return; }
  if(rv===""&&wv===""){ const pv=r.dataset.pvol; vEl.textContent=pv?fmtVol(+pv):""; vEl.classList.remove("live"); vEl.classList.toggle("fillable", !!pv && !!(r.dataset.pw||r.dataset.pr)); r.classList.toggle("novol", !pv); setRowPR(r,false); return; }
  const vol=setVol(name, wv, rv);
  // a row with reps entered is a logged set even with no weight (bodyweight / empty bar) — never gray it out
  vEl.textContent = vol?fmtVol(vol):""; vEl.classList.toggle("live", vol>0); vEl.classList.remove("fillable"); r.classList.toggle("novol", !vol && rv==="");
  vEl.title = vol>0 ? "Tap to copy this set to the next" : "";
  const best=bestVol(name);
  setRowPR(r, vol>0 && best>0 && vol>best);
}
function setRowPR(r, on){
  const was=r.classList.contains("pr");
  r.classList.toggle("pr", on);
  if(on && !was) prCelebrate(r);
}
// A set that beats the best, while it is typed: the PR pill marks the row and its volume cell pops, silently (the
// PR flag flips as digits go in, so no buzz and no particles here)
function prCelebrate(r){
  if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const vEl=r.querySelector(".vol"); if(vEl) boomPop(vEl, 1);
}
// A PR set that is completed: its inputs were committed (the change event: blur, keyboard Done, the next field), a
// hold ended, or the set was copied in. The row explodes once per row, lighter than Finish (tier 1 glitter and a
// small confetti volley; no shock-wave ring, which on a row this thin reads as two lines across the screen) with
// the PR buzz. A later PR set replaces the burst. Finish (or any other burst armed or running) wins over it, and a
// set committed by the tap on Finish (its blur) is left to Finish's own moment. Returns whether it fired.
// Once per set per session: keyed by the draft, the exercise and the set's place, so a re-render (target editor,
// reorder) can't fire an already-celebrated set again. tmrReset() (Finish, discard, a new mode) clears it.
let _finTap=0;
const _prCelebrated=new Set();
// a set row at index i of group g is removed: drop its key and move the keys below it up one, in the set and the draft
function prKeysShift(g, i){
  if(i<0 || !g) return;
  const pre=draftSig()+"|"+g.dataset.ex+"|", mv=k=>{ if(!k.startsWith(pre)) return k; const n=+k.slice(pre.length);
    return n===i ? null : n>i ? pre+(n-1) : k; };
  const next=[..._prCelebrated].map(mv).filter(Boolean); _prCelebrated.clear(); next.forEach(k=>_prCelebrated.add(k));
  const dr=draft[draftSig()]; if(dr && Array.isArray(dr.prc)) dr.prc=dr.prc.map(mv).filter(Boolean);
}
$("saveBtn").addEventListener("pointerdown", ()=>{ _finTap=Date.now(); });
function prSetDone(row){
  if(!row || !row.classList.contains("pr") || Date.now()-_finTap<700) return false;
  const g=row.closest(".group"), ex=g&&g.dataset.ex; if(!setRowDone(row, ex)) return false;
  const key=draftSig()+"|"+ex+"|"+[...g.querySelectorAll(".setrow")].indexOf(row);
  if(_prCelebrated.has(key) || document.hidden) return false;   // hidden: celebrate() would skip it, so leave it to fire later
  _prCelebrated.add(key);
  const dr=draft[draftSig()]; if(dr) (dr.prc=dr.prc||[]).push(key);   // into the draft too (saved with its pending write)
  // 96 pieces thrown up and out, so the next set's fields below stay readable while they're typed into
  celebrate(1, { tile:[row, g], rings:0, cannon:9, pieces:96, up:true, minor:true, haptic:[0,55,45,90] });
  return true;
}
// Inline editor for an exercise's sets + target rep range, straight from the workout screen.
// Writes back to the active plan so the change sticks across sessions.
function openTargetEditor(xi){
  const p=activePlan(), w=p&&p.workouts[curWk], e=w&&w.ex[xi]; if(!e) return;
  const rng=parseReps(e.t), lo0=rng?rng.low:8, hi0=rng?rng.high:12;
  let sets=e.s||3;
  const ov=document.createElement("div"); ov.className="tgpop-scrim";
  ov.innerHTML=`<div class="tgpop" role="dialog" aria-label="Edit sets and reps">
    <div class="tgpop-h">${esc(e.n)}</div>
    <div class="tgpop-row"><span>Sets</span><div class="tgstep"><button type="button" class="tgs" data-d="-1" aria-label="Fewer sets">−</button><b id="tgSets">${sets}</b><button type="button" class="tgs" data-d="1" aria-label="More sets">+</button></div></div>
    <div class="tgpop-row"><span>Reps</span><div class="tgreps"><input id="tgLo" type="number" inputmode="numeric" min="1" value="${lo0}"><span>–</span><input id="tgHi" type="number" inputmode="numeric" min="1" value="${hi0}"></div></div>
    <div class="tgpop-btns"><button type="button" class="btn tinted" id="tgCancel">Cancel</button><button type="button" class="btn" id="tgSave">Save</button></div>
  </div>`;
  document.body.appendChild(ov);
  requestAnimationFrame(()=>ov.classList.add("in"));
  const setsEl=ov.querySelector("#tgSets");
  ov.querySelectorAll(".tgs").forEach(b=> b.onclick=()=>{ sets=Math.max(1,Math.min(12,sets+ +b.dataset.d)); setsEl.textContent=sets; });
  const close=()=>{ ov.classList.remove("in"); setTimeout(()=>ov.remove(),180); };
  ov.querySelector("#tgCancel").onclick=close;
  ov.onclick=ev=>{ if(ev.target===ov) close(); };
  ov.querySelector("#tgSave").onclick=async()=>{
    let lo=parseInt(ov.querySelector("#tgLo").value)||lo0, hi=parseInt(ov.querySelector("#tgHi").value)||lo;
    lo=Math.max(1,lo); hi=Math.max(1,hi); if(hi<lo){ const t=lo; lo=hi; hi=t; }
    e.s=sets; e.t=sets+" × "+(lo===hi?lo:lo+"–"+hi);
    captureDraft();                                  // keep anything already typed before we re-render
    await sset("plans",plans); close(); renderWorkout(); toast("Set "+e.n+" to "+e.t);
  };
}
function removeFreeExercise(g){
  if(!g) return; const name=g.dataset.ex;
  confirmAsk("Remove "+name+"?", "Remove", ()=>{ const sec=g.closest(".secgrp"); g.remove(); if(sec && !sec.querySelector(".group")) sec.remove();
    if(!document.querySelector("#exlist .group[data-ex], #exlist .cdgroup")){ delete draft[draftSig()]; sset("draft",draft); updateClearBtn(); } else captureDraft(); });   // captureDraft skips an empty screen, so the last card would come back
}
function removePlanExercise(xi){
  const p=activePlan(), w=p.workouts[curWk], e=w.ex[xi]; if(!e) return;
  if(w.ex.length<=1){ toast("A workout needs at least one exercise"); return; }
  confirmAsk("Remove "+e.n+" from "+w.name+"?", "Remove", ()=>{
    w.ex.splice(xi,1); delete swaps[xi];
    sset("plans",plans); renderWorkout(); captureDraft(); toast("Removed "+e.n);
  });
}
$("swapClose").onclick=()=>closeSheet("Swap");
$("scrimSwap").onclick=()=>closeSheet("Swap");
let swapScope="today";
function openSwap(xi){
  swapIdx=xi; swapFreeName=null; swapScope="today"; const e=activePlan().workouts[curWk].ex[xi];
  $("swapTitle").textContent="Swap: "+e.n;
  $("swapScope").style.display="";
  document.querySelectorAll("#swapScope .s").forEach(s=> s.classList.toggle("active", s.dataset.scope==="today"));
  syncLevelSeg(); renderSwapList(); openSheet("Swap");
}
// swap inside a free/spontaneous session — same sheet, but it renames the on-screen group
// instead of touching a plan (so there's no today/permanently scope to choose)
let swapFreeName=null;
function openSwapFree(name){
  swapFreeName=name;
  $("swapTitle").textContent="Swap: "+name;
  $("swapScope").style.display="none";
  syncLevelSeg(); renderSwapList(); openSheet("Swap");
}
function renderSwapList(){
  if(swapFreeName){
    const cur=swapFreeName, wrap=$("swapList"); wrap.innerHTML="";
    let opts=swapOptions({n:cur}).filter(o=> o===cur || levelAllows(o));
    if(exSort==="score") opts=opts.slice().sort((a,b)=> hScore(b).s-hScore(a).s || a.localeCompare(b));
    opts=favFirst(opts);
    opts.forEach(o=>{
      const row=buildExRow(o, {checked:o===cur, meta:o===cur?"current":""});
      row.querySelector(".info").onclick=()=>{
        if(o!==cur){
          const g=[...document.querySelectorAll("#exlist .group")].find(x=>x.dataset.ex===cur);
          if(g){ const sec=g.closest(".secgrp"); g.replaceWith(buildFreeGroup(o));
            if(sec && sec.dataset.sec!==sectionKeyFor(o)){                 // muscle changed → re-home the group
              const ng=[...document.querySelectorAll("#exlist .group")].find(x=>x.dataset.ex===o);
              if(ng){ freeSection(sectionKeyFor(o)).appendChild(ng); if(!sec.querySelector(".group")) sec.remove(); }
            }
            captureDraft(); }
        }
        closeSheet("Swap"); toast(o===cur?"Kept "+cur:"Swapped to "+o);
      };
      wrap.appendChild(row);
    });
    return;
  }
  const e=activePlan().workouts[curWk].ex[swapIdx]; if(!e) return;
  const cur=dispName(e,swapIdx), wrap=$("swapList"); wrap.innerHTML="";
  let opts=swapOptions(e).filter(o=> o===e.n || levelAllows(o));
  if(exSort==="score") opts=opts.slice().sort((a,b)=> hScore(b).s-hScore(a).s || a.localeCompare(b));
  opts=favFirst(opts);
  opts.forEach(o=>{
    const row=buildExRow(o, {checked:o===cur, meta:o===e.n?"original":""});
    row.querySelector(".info").onclick=async()=>{
      if(swapScope==="perm"){                                   // edit the plan itself
        const wk=activePlan().workouts[curWk];
        wk.ex[swapIdx].n=o; delete swaps[swapIdx];
        settings.planStartAt=Date.now();                        // freshening resets the 6-week clock
        await sset("plans",plans); await sset("settings",settings);
        closeSheet("Swap"); renderSeg(); renderWorkout(); renderDash(); toast("Swapped to "+o+" for good");
      } else {                                                  // just this session
        if(o===e.n) delete swaps[swapIdx]; else swaps[swapIdx]=o;
        closeSheet("Swap"); renderWorkout(); toast(o===e.n?"Back to "+e.n:"Swapped to "+o);
      }
    };
    wrap.appendChild(row);
  });
}
document.querySelectorAll("#swapScope .s").forEach(s=> s.onclick=()=>{ swapScope=s.dataset.scope;
  document.querySelectorAll("#swapScope .s").forEach(x=> x.classList.toggle("active", x===s)); });
document.querySelectorAll("#swapLevelSeg .s").forEach(s=> s.onclick=()=>{ equipLevel=s.dataset.lv; syncLevelSeg(); renderSwapList(); });

// ================= temporary injuries (work around it) =================
// A reversible overlay applied at render time; the stored plan is never touched (clearing restores it).
// mild/moderate → swap risky moves for safe same-muscle work; severe → drop the whole body part, train only unaffected areas.
const INJ_LABEL={ lowback:"lower back", knees:"knees", shoulders:"shoulders", elbows:"elbows", ankle:"ankle" };
const SEV_LABEL={ 1:"mild", 2:"moderate", 3:"severe" };
// Evidence-based self-management per injury — shown in the sheet, each linked to its guideline (keys in PROG_SRC/SRC_DOI; full ledger in EVIDENCE.md Part C).
// `tip` = load-management self-care (mild/moderate). `severe` = a red-flag note shown at the top intensity, which
// can mean a fracture or full tear — there the safe advice is rest + get assessed, NOT the "load it early" guidance.
const INJURY_ADVICE={
  ankle:{ src:"injAnkle",
    tip:"Don't rest it stiff — gentle weight-bearing and ankle circles as pain allows recover faster than immobilising. Support it (brace or tape), ice and elevate the first days, then add balance work once you can stand on it to cut re-sprain risk.",
    severe:"If you can't bear weight on it, or it's very swollen, deformed or unstable, treat it as a possible fracture — get it assessed (and imaged) before loading it again. Rest it fully meanwhile." },
  knees:{ src:"injKnee",
    tip:"Keep moving within a pain-free range. Building hip and quad strength and managing load (depth and volume) is the most effective treatment — more than resting up.",
    severe:"Locking, giving way, an inability to straighten it, or marked swelling can mean a fracture or a ligament/meniscus tear — get it assessed before loading it again. Rest it fully meanwhile." },
  lowback:{ src:"injBack",
    tip:"Stay active and avoid bed rest. Keep gentle movement and ease back to normal activity — most episodes settle within weeks, and staying mobile speeds it up.",
    severe:"Severe pain — especially with leg numbness or weakness, or any change in bladder or bowel control — needs prompt medical review. Rest and seek care before training it again." },
  shoulders:{ src:"injShoulder",
    tip:"Back off painful overhead work, then load it progressively. Guided home exercises work as well as formal physio, and injections add little — gradual loading is the lever.",
    severe:"Severe pain after a fall, a visible deformity, or being unable to lift the arm can mean a fracture or full-thickness tear — get it assessed before loading it again." },
  elbows:{ src:"injElbow",
    tip:"Load it, don't fully rest it. Pain-tolerable isometric and eccentric work plus managing your grip beat passive rest; steroid injections worsen long-term outcomes, so skip them.",
    severe:"Severe pain after trauma or a fall, or a visible deformity, can mean a fracture — get it assessed before loading it again. Rest it fully meanwhile." }
};
// weak-spot chips (Me) → the analytics-muscle build keys they prioritise
const WEAK_EXPAND={ chest:["chest"], back:["upperback","lats"], shoulders:["shoulders","sidedelts","reardelts"], arms:["biceps","triceps"], quads:["quads"], hamstrings:["hamstrings"], glutes:["glutes"], calves:["calves"], core:["core"] };
// build key → its analytics-muscle (MGROUP) name, for reading weekly volume gaps
const BUILD_MG={ chest:"Chest", lats:"Lats", upperback:"Upper Back", lowerback:"Lower Back", shoulders:"Front Delts", sidedelts:"Side Delts", reardelts:"Rear Delts", biceps:"Biceps", triceps:"Triceps", forearms:"Forearms", quads:"Quads", adductors:"Adductors", hamstrings:"Hamstrings", glutes:"Glutes", calves:"Calves", core:"Core" };
// Each injury carries its OWN severity: settings.activeInjuries is a map { key: 1|2|3 }.
function activeInjuries(){                                                                     // the flagged injury keys
  const a=settings.activeInjuries;
  if(Array.isArray(a)){ const sev=Math.max(1,Math.min(3,settings.injurySeverity||2)), m={}; a.forEach(k=>m[k]=sev); settings.activeInjuries=m; }  // migrate old global-severity array
  else if(!a || typeof a!=="object") settings.activeInjuries={};
  return Object.keys(settings.activeInjuries); }
function injSeverityFor(k){ return Math.max(1,Math.min(3, (settings.activeInjuries||{})[k]||2)); }
function maxInjSeverity(){ const ks=activeInjuries(); return ks.length ? Math.max.apply(null, ks.map(injSeverityFor)) : 2; }
// which active injury (if any) rules this exercise out — checked at that injury's own severity
function blockingInjury(name){ return activeInjuries().find(k=> injuryBlocks(name,[k],injSeverityFor(k))) || null; }
// best safe same-muscle replacement for a blocked move — skips names/families already taken so a
// workout never ends up with two of the same lift (e.g. Back Squat + Front Squat both → Leg Press)
function injurySub(e, used, usedFam){
  if(!blockingInjury(e.n)) return null;
  const lvl=exLevel(e.n);
  const free=o=> o!==e.n && !blockingInjury(o) && !(used&&used.has(o)) && !(usedFam&&usedFam.has(familyKey(o)));
  const opts=swapOptions(e).filter(free);
  return opts.find(o=> allowsAt(o,lvl)) || opts[0] || null;   // same environment first, else any safe move
}
// Resolve the current workout's display names under the active injuries, de-duplicated.
// Returns [{name, blocker, sub, drop}] aligned to w.ex — sub=true means we swapped; drop=true means the
// blocking injury is SEVERE so that body part is rested (omitted); blocker w/o sub or drop = caution.
function resolveInjuryNames(w){
  const ex=(w&&w.ex)||[], used=new Set(), usedFam=new Set();
  // effective base name = manual swap > auto-rotation pick > original (unless pinned back via rotKeep)
  const base=(e,xi)=> swaps[xi] || (rot[xi]!=null && !rotKeep.has(xi) ? rot[xi] : e.n);
  // reserve everything fixed first (manual swaps + moves that aren't blocked) so subs dodge them
  ex.forEach((e,xi)=>{ const b=base(e,xi), fixed = swaps[xi] || (!blockingInjury(b) ? b : null);
    if(fixed){ used.add(fixed); usedFam.add(familyKey(fixed)); } });
  return ex.map((e,xi)=>{
    if(swaps[xi]) return {name:swaps[xi], blocker:null, sub:false, drop:false};
    const nm=base(e,xi), rotated = nm!==e.n;   // came from the auto-rotation pool, not a manual swap
    const blocker=blockingInjury(nm);
    if(!blocker) return {name:nm, blocker:null, sub:false, drop:false, rotated, was:e.n};
    if(injSeverityFor(blocker)>=3) return {name:nm, blocker, sub:false, drop:true, rotated, was:e.n};   // severe → rest it
    const sub=injurySub({...e,n:nm}, used, usedFam);
    if(sub){ used.add(sub); usedFam.add(familyKey(sub)); return {name:sub, blocker, sub:true, drop:false}; }
    return {name:nm, blocker, sub:false, drop:false, rotated, was:e.n};   // no unique safe move left → keep, flag caution
  });
}
function renderInjuryRow(){
  const el=$("injuryRowTxt"); if(!el) return; const ks=activeInjuries();
  el.textContent = ks.length ? ks.map(k=>INJ_LABEL[k]||k).join(", ").replace(/^./,c=>c.toUpperCase()) : "None";
  const row=$("injuryRow"); if(row){ row.classList.remove("ok","s1","s2","s3"); row.classList.add(ks.length ? "s"+maxInjSeverity() : "ok"); }  // colour by the most severe
}
function renderWeakSpots(){ const w=settings.weakSpots||[];
  document.querySelectorAll("#weakChips .chip").forEach(c=> c.classList.toggle("on", w.indexOf(c.dataset.v)>=0)); }
document.querySelectorAll("#weakChips .chip").forEach(c=> c.onclick=async()=>{
  const w=(settings.weakSpots||[]).slice(), v=c.dataset.v, i=w.indexOf(v);
  if(i>=0) w.splice(i,1); else w.push(v);
  settings.weakSpots=w; await sset("settings",settings); renderWeakSpots();
});
// When an injury rests part of a session, suggest alternative moves for UNAFFECTED muscles —
// ranked by your weak spots, then training focus, then where you're light on weekly volume.
function injuryFillSuggestions(maxN){
  if(!activeInjuries().length) return [];
  const wk=weeklyEquiv(muscleVolume(28,"sets").totals, 28);                 // weekly sets per muscle (gap signal)
  const weak=new Set((settings.weakSpots||[]).flatMap(w=>WEAK_EXPAND[w]||[w]));
  const focusKeys=new Set((settings.focusAreas||[]).flatMap(f=>focusGroups(f)));
  const today=new Set(activePlan().workouts[curWk].ex.map(e=>buildKey(muscleFor(e.n)[0])));
  const score=key=>{ let s=0;
    if(weak.has(key)) s+=4;                                                  // your stated weak spots win
    if(focusKeys.has(key)) s+=2;                                             // then your training focus
    const sets=wk[BUILD_MG[key]]||0;                                         // then the biggest weekly-volume gaps
    if(sets<WEEKLY_SET_MIN) s+=2; else if(sets<WEEKLY_SET_TARGET) s+=1;
    if(today.has(key)) s-=1.5;                                               // already on today's card → deprioritise
    return s; };
  const keys=Object.keys(BUILD_POOL).filter(key=> (BUILD_POOL[key]||[]).some(x=>!blockingInjury(x)))  // still trainable under the injuries
    .sort((a,b)=> score(b)-score(a) || a.localeCompare(b));
  const out=[], usedFam=new Set();
  for(const key of keys){ if(out.length>=maxN) break;
    const cand=suggestAdd(BUILD_MG[key]).find(x=> !usedFam.has(familyKey(x)));
    if(cand){ usedFam.add(familyKey(cand)); out.push({key, name:cand}); }
  }
  return out;
}
async function addToCurrentWorkout(name){
  const wk=activePlan().workouts[curWk]; if(!wk) return;
  if(wk.ex.some(e=>e.n===name)){ toast(name+" is already in this session"); return; }
  wk.ex.push({n:name, t:"3 × 8–12", s:3});
  await sset("plans",plans); renderSeg(); renderWorkout(); renderDash(); toast("Added "+name);
}
// the persistent "you're injured" banner on the Workout page, with a live count of adjusted moves
function renderInjuryBanner(){
  const b=$("injBanner"); if(!b) return; const inj=activeInjuries();
  if(!inj.length || freeMode){ b.style.display="none"; b.innerHTML=""; return; }
  const res=resolveInjuryNames(activePlan().workouts[curWk]);
  const dropped=res.filter(r=>r.drop).length, swapped=res.filter(r=>r.sub).length, flagged=res.filter(r=>r.blocker&&!r.sub&&!r.drop).length;
  let note;
  if(dropped) note = dropped+" move"+(dropped>1?"s":"")+" rested";       // severe — body part avoided entirely
  else { note = swapped ? swapped+" move"+(swapped>1?"s":"")+" adjusted" : "nothing risky today";
    if(flagged) note += " · "+flagged+" to ease off"; }
  const verb = dropped ? "Resting your" : "Working around your";
  b.innerHTML='🩹 <b>'+verb+' '+esc(listWords(inj.map(k=>INJ_LABEL[k]||k)))+'</b> · '+note+' <span class="injmanage">Manage<span class="ovchev lnkchev">›</span></span>';
  b.style.display="";
}
async function setActiveInjuries(map){
  settings.activeInjuries = map||{};
  await sset("settings",settings);
  renderInjuryRow();
  if(freeMode) renderInjuryBanner(); else renderWorkout();   // re-apply the overlay (+ banner) on the workout page
  if(typeof renderDash==="function") renderDash();
}
// ---- injury sheet: tick what hurts, then set EACH injury's own intensity; the coloured Accept button commits ----
let _pend={};                                                // pending { key: severity } while the sheet is open
function openInjurySheet(){ _pend={}; activeInjuries().forEach(k=>_pend[k]=injSeverityFor(k)); renderInjurySheet(); openSheet("Injury"); }   // activeInjuries() also migrates any old array form
function injSegHTML(k){ const sev=_pend[k];                  // per-injury 3-way intensity picker
  return '<div class="seg appearance injsev" data-inj="'+k+'" aria-label="'+esc(INJ_LABEL[k]||k)+' intensity">'+[1,2,3].map(n=>{ const l=SEV_LABEL[n];
    return '<div class="s'+(n===sev?" active":"")+'" data-sev="'+n+'">'+l.charAt(0).toUpperCase()+l.slice(1)+'</div>'; }).join('')+'</div>'; }
function renderInjurySheet(){
  const keys=Object.keys(_pend);
  document.querySelectorAll("#injuryChips .chip").forEach(c=> c.classList.toggle("on", keys.indexOf(c.dataset.v)>=0));
  const det=$("injuryDetail");
  if(det){
    if(keys.length){ det.style.display="";
      det.innerHTML = keys.map(k=>{ const a=INJURY_ADVICE[k], sev=_pend[k], severe=sev>=3, lbl=(INJ_LABEL[k]||k), Lbl=lbl.charAt(0).toUpperCase()+lbl.slice(1);
        let adv=''; if(a){ const u=SRC_DOI[a.src], body=(severe&&a.severe)?a.severe:a.tip;   // severe could be a fracture/tear → rest & get assessed, not "load it"
          adv='<div class="injadvice'+(severe?' redflag':'')+'"><p>'+esc(body)+'</p>'
            +(u?'<a class="srclink" href="'+u+'" target="_blank" rel="noopener">'+PROG_SRC[a.src]+' <span class="srcarrow">↗</span></a>':'')+'</div>'; }
        return '<div class="injdetail"><div class="ed-label">'+esc(Lbl)+' — how bad is it?</div>'+injSegHTML(k)+adv+'</div>';
      }).join('')
      +'<p class="injdisc">Mild swaps a few risky lifts; severe rests that whole area (and, if it could be a fracture or bad tear, says to get it checked). General guidance — not a substitute for seeing a clinician about significant or lasting pain.</p>';
    } else { det.style.display="none"; det.innerHTML=""; }
  }
  const btn=$("injuryAccept"); if(btn){ const hurt=keys.length>0, mx=hurt?Math.max.apply(null,keys.map(k=>_pend[k])):0;
    btn.className = "btn wide injaccept "+(hurt ? "s"+mx : "ok");   // green when all-clear, else the most severe intensity's colour
    btn.textContent = hurt ? "Apply" : "All good ✓"; }
}
$("injuryRow").onclick=openInjurySheet;
$("injBanner").onclick=openInjurySheet;
$("injuryClose").onclick=()=>closeSheet("Injury");
$("scrimInjury").onclick=()=>closeSheet("Injury");
document.querySelectorAll("#injuryChips .chip").forEach(c=> c.onclick=()=>{
  const v=c.dataset.v; if(_pend[v]!=null) delete _pend[v]; else _pend[v]=2;   // tick on → default moderate
  renderInjurySheet();
});
$("injuryDetail").addEventListener("click", e=>{ const s=e.target.closest(".injsev .s"); if(!s) return;
  _pend[s.closest(".injsev").dataset.inj]=+s.dataset.sev; renderInjurySheet(); });
$("injuryAccept").onclick=async()=>{
  const had=activeInjuries().length, keys=Object.keys(_pend), hurt=keys.length>0;
  const area=listWords(keys.map(k=>INJ_LABEL[k]||k)), allSevere=hurt && keys.every(k=>_pend[k]>=3);
  await setActiveInjuries(Object.assign({}, _pend));
  closeSheet("Injury");
  toast(hurt ? (allSevere ? "Resting your "+area+" — affected moves dropped" : "Working around your "+area)
             : (had ? "Cleared — back to your full plan" : "All good — full plan"));
};

// ================= exercise info =================
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".tgedit"); if(a){ e.preventDefault(); e.stopPropagation(); openTargetEditor(+a.dataset.i); } });
// over-rep nudge: load the suggested heavier weight into empty rows
$("exlist").addEventListener("click", e=>{ const b=e.target.closest(".cuebtn.addw"); if(!b) return; e.preventDefault();
  const g=b.closest(".group"), wv=b.dataset.w; if(!g||!wv) return; let any=false;
  const filled=[];
  g.querySelectorAll(".setrow").forEach(r=>{ const wEl=r.querySelector(".w"); if(wEl && !wEl.value.trim()){ wEl.value=wv; updateSetVol(r, g.dataset.ex); any=true; filled.push(r); } });
  if(any){ if(!timer.running && timer.elapsed===0) tmrStart(); captureDraft(); toast("Loaded "+wv+" kg");
    filled.some(r=>prSetDone(r)); } });   // a row that already had its reps is now a completed set: the first PR among them bursts
// over-rep nudge: bump this exercise's target range up one bracket, saved to the plan
$("exlist").addEventListener("click", async e=>{ const b=e.target.closest(".cuebtn.raise"); if(!b) return; e.preventDefault();
  const xi=+b.dataset.i, p=activePlan(), w=p&&p.workouts[curWk], ex=w&&w.ex[xi]; if(!ex) return;
  const sets=ex.s||3; ex.t=sets+" × "+b.dataset.range; captureDraft();
  await sset("plans",plans); renderWorkout(); toast("Raised "+ex.n+" to "+ex.t); });
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".info"); if(a){ e.preventDefault(); openInfo(a.dataset.ex); } });
$("infoClose").onclick=()=>closeSheet("Info");
$("scrimInfo").onclick=()=>closeSheet("Info");
let infoName=null;
// ---- muscle map: the body from the front and the back, the exercise's main muscle group filled in its colour and the
// others lighter, the same colours as the muscle dots. The drawing comes from react-native-body-highlighter (paths
// trimmed to one decimal); its licence:
/* MIT License

Copyright (c) 2022 ELABBASSI Hicham

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */
const BODY={"front":{"o":"M 309.4 168.9 Q 305.8 164.3 303.3 169.7 C 298.4 180.2 308.3 200.0 314.5 208.7 C 316.3 211.3 318.0 208.9 318.5 207.2 A 0.6 0.6 57.6 0 1 319.8 207.5 C 319.0 215.0 318.6 227.4 324.3 232.4 C 327.2 235.0 326.9 235.8 326.9 239.5 Q 326.6 255.1 323.9 266.8 Q 323.8 267.3 323.4 267.7 Q 308.6 282.7 290.2 293.2 C 278.3 300.0 267.5 299.2 253.0 298.0 Q 237.4 296.7 224.7 305.2 C 208.7 315.8 190.9 335.7 189.2 355.5 Q 186.9 381.8 190.5 412.6 C 190.7 414.9 190.6 417.4 191.0 419.9 Q 191.0 420.4 190.8 420.9 C 187.8 427.6 183.9 434.8 181.9 441.2 C 177.2 455.7 176.3 470.2 176.2 486.0 Q 176.2 486.5 175.9 486.9 C 159.8 507.6 147.5 529.2 141.4 554.9 Q 140.1 560.8 138.1 574.6 Q 131.2 623.7 118.1 671.5 C 115.9 679.2 112.9 690.2 104.0 693.6 Q 90.7 698.6 79.2 707.2 C 73.1 711.8 69.4 719.9 66.1 726.6 C 62.4 733.9 47.5 737.3 49.2 746.0 C 49.7 748.9 51.8 750.1 54.7 750.0 Q 67.2 749.5 74.1 740.0 C 76.0 737.4 77.9 736.6 80.5 735.2 Q 81.0 734.9 81.2 735.4 Q 84.5 743.0 80.4 750.7 Q 71.4 767.7 62.2 784.7 Q 60.5 787.8 59.4 791.2 C 57.5 797.6 65.7 800.8 69.4 795.2 C 76.8 783.9 82.7 773.3 92.5 762.5 Q 93.0 762.0 92.8 762.6 Q 87.8 783.2 79.0 802.4 C 77.3 806.1 75.6 812.3 79.1 815.1 C 89.5 823.5 107.0 773.4 109.2 767.8 A 0.3 0.3 -30.3 0 1 109.9 768.0 C 108.5 777.4 106.4 787.1 105.2 796.1 C 104.3 803.4 103.6 808.4 104.4 814.3 C 105.4 822.0 112.7 817.1 114.0 812.7 C 118.5 798.3 120.4 781.7 125.1 766.2 A 0.5 0.5 0.0 0 1 125.9 765.8 C 131.6 768.4 126.6 796.5 133.3 803.4 A 1.3 1.3 0.0 0 0 134.1 803.9 C 138.4 804.5 139.7 797.3 140.1 793.7 Q 141.7 780.8 142.5 767.7 Q 142.8 763.4 144.0 759.3 Q 150.3 737.6 154.7 715.4 Q 156.1 708.5 155.4 697.7 Q 154.4 681.6 161.9 665.4 Q 180.5 625.4 201.2 586.5 C 213.6 563.1 218.6 541.1 220.6 514.1 C 221.2 506.1 223.2 502.5 228.4 495.8 C 237.7 483.7 242.7 464.9 246.1 450.1 Q 246.2 449.6 246.7 449.4 L 250.3 447.8 A 0.4 0.4 0.0 0 1 250.9 448.2 Q 252.7 470.1 257.4 487.0 C 259.0 492.8 264.2 498.2 265.3 505.2 C 265.9 508.8 266.9 512.4 267.1 516.0 Q 267.5 529.3 266.9 540.5 C 265.5 565.3 263.8 592.2 259.9 619.1 C 258.3 630.1 253.1 640.5 250.5 651.4 Q 245.1 673.6 242.3 696.2 C 239.6 717.5 236.5 740.0 236.0 757.7 Q 234.9 791.4 237.9 842.5 Q 239.4 867.1 244.6 891.2 Q 247.7 905.7 255.8 917.9 Q 256.1 918.3 256.0 918.7 C 254.8 926.2 257.0 933.4 255.6 940.9 Q 252.2 958.3 251.7 975.9 C 251.5 983.4 252.8 991.2 253.6 998.9 Q 253.9 1001.9 253.2 1005.0 C 239.1 1067.0 246.9 1130.6 261.7 1190.0 C 266.0 1207.0 266.4 1222.3 264.7 1240.0 C 263.8 1248.6 262.1 1260.4 264.2 1268.7 C 266.0 1275.8 267.5 1287.4 261.7 1293.2 C 256.7 1298.3 242.4 1310.5 240.7 1316.9 C 239.1 1322.8 235.0 1332.2 242.2 1333.7 Q 242.6 1333.7 243.0 1333.6 L 244.2 1333.2 Q 245.0 1333.0 244.8 1333.8 C 242.9 1340.1 249.2 1340.5 253.7 1340.8 C 256.4 1341.0 257.3 1343.6 259.3 1344.7 Q 263.1 1346.9 267.1 1344.4 Q 267.5 1344.1 267.9 1344.5 Q 271.1 1348.6 276.2 1349.0 C 278.9 1349.3 281.2 1347.3 283.6 1346.0 Q 284.1 1345.8 284.4 1346.2 Q 288.3 1351.2 294.7 1351.3 C 295.7 1351.3 297.6 1351.6 298.5 1350.7 Q 301.2 1348.3 306.5 1341.5 C 312.0 1334.7 311.1 1328.8 310.2 1320.1 C 309.4 1311.3 311.1 1303.4 313.7 1295.2 C 315.8 1288.5 313.3 1280.0 314.0 1273.1 C 314.5 1268.3 315.8 1263.6 315.0 1259.0 C 314.0 1253.4 311.9 1247.6 311.3 1242.6 Q 309.5 1229.8 309.5 1219.7 Q 309.5 1192.2 313.5 1161.9 C 315.3 1148.2 319.2 1136.0 324.1 1123.4 Q 325.6 1119.4 326.1 1115.7 C 330.1 1081.3 326.2 1048.4 320.6 1013.2 C 319.8 1008.1 319.3 1002.5 321.7 997.7 C 328.0 984.6 329.2 969.3 329.0 954.1 C 329.0 949.5 327.9 944.5 327.5 939.6 C 327.1 933.6 329.2 925.7 330.8 919.8 C 334.7 904.6 337.7 888.9 341.4 874.3 Q 348.9 844.2 355.4 813.9 C 358.5 799.4 357.7 784.7 357.7 768.0 Q 357.7 756.8 356.3 748.8 Q 356.2 748.2 356.7 748.5 L 363.7 751.9 A 1.0 1.0 0.0 0 0 364.6 751.9 L 371.5 748.5 Q 372.0 748.2 371.9 748.8 C 369.4 765.9 370.2 783.0 371.3 800.1 Q 371.8 809.5 372.7 813.5 C 378.3 839.1 384.9 864.4 390.5 890.0 Q 394.8 909.2 399.5 928.2 C 400.5 932.5 401.1 937.6 400.5 941.5 C 398.1 958.9 398.5 982.2 407.1 998.5 C 408.4 1001.0 408.7 1005.3 408.3 1008.0 C 402.8 1043.7 398.0 1079.2 402.1 1115.3 Q 402.6 1119.3 404.2 1123.4 C 410.5 1140.0 413.5 1150.6 415.2 1164.7 C 418.3 1190.2 420.5 1218.4 416.7 1244.3 C 415.5 1252.8 411.7 1258.5 413.6 1267.8 Q 415.3 1276.2 414.1 1284.7 C 413.1 1292.3 415.6 1298.6 417.3 1305.8 C 419.0 1313.3 418.1 1320.9 417.4 1328.5 C 416.7 1337.5 423.7 1344.8 430.1 1350.9 A 1.4 1.4 -18.7 0 0 430.9 1351.2 Q 439.2 1352.4 444.0 1346.0 Q 444.4 1345.5 444.8 1345.9 Q 453.3 1352.8 460.4 1344.4 Q 460.8 1344.1 461.2 1344.3 C 469.0 1349.3 469.8 1340.8 474.9 1340.7 C 479.5 1340.6 485.2 1340.0 483.5 1333.7 Q 483.3 1333.1 483.9 1333.3 C 488.2 1334.6 490.6 1331.9 490.0 1327.7 C 489.0 1321.0 487.5 1314.4 483.4 1310.3 Q 474.7 1301.5 466.0 1292.8 C 461.1 1287.9 462.2 1276.4 463.7 1270.4 C 466.2 1260.3 464.4 1248.0 463.0 1236.2 C 461.0 1220.0 463.2 1204.2 467.4 1187.0 C 481.6 1128.6 488.8 1065.2 475.2 1006.0 C 473.9 1000.3 475.0 995.0 475.7 989.3 C 477.8 973.6 475.7 958.5 473.0 942.7 C 471.7 934.5 473.6 926.5 472.2 918.7 Q 472.1 918.3 472.3 917.8 C 483.0 902.6 486.5 880.9 488.4 863.2 C 492.1 830.3 492.4 797.3 492.2 764.3 C 492.1 741.5 488.8 719.0 486.1 696.5 C 484.3 681.1 480.7 664.3 477.4 649.9 C 474.8 638.7 469.6 628.8 468.0 617.2 C 465.3 598.4 464.1 580.9 462.4 556.3 Q 460.8 535.0 461.0 522.7 Q 461.1 512.0 463.2 504.0 C 464.5 498.9 468.3 493.9 469.9 489.4 C 474.5 476.7 476.1 461.7 477.5 448.2 Q 477.6 447.7 478.1 447.9 L 481.7 449.3 A 0.7 0.7 0.0 0 1 482.1 449.8 Q 486.0 466.8 492.5 482.9 C 494.1 487.0 496.6 491.7 500.1 495.7 C 505.7 502.3 507.1 507.9 508.0 517.2 C 509.7 536.4 512.1 552.0 518.8 569.2 Q 521.6 576.1 527.5 587.2 Q 543.5 617.6 558.5 648.4 C 566.0 663.8 571.9 675.5 572.8 690.5 Q 572.9 692.5 572.5 700.8 Q 572.1 709.3 573.9 718.2 Q 577.8 736.7 582.3 752.3 C 585.1 761.9 586.3 769.3 586.7 778.5 C 586.9 783.4 587.5 803.5 593.4 804.0 C 599.4 804.6 599.7 774.6 600.3 768.0 A 1.1 1.1 0.0 0 1 600.8 767.3 Q 601.3 766.9 601.6 766.3 A 1.3 1.0 59.0 0 1 603.7 767.1 C 607.2 782.5 609.4 797.5 614.2 812.2 C 615.5 816.1 618.3 820.0 622.8 817.3 A 1.1 1.1 -8.4 0 0 623.3 816.6 Q 624.9 810.3 624.1 803.7 Q 621.8 785.8 618.2 768.6 A 0.5 0.5 0.0 0 1 619.2 768.3 C 622.7 777.0 636.0 814.2 645.2 816.0 C 650.6 817.1 652.1 811.1 650.9 807.3 C 648.5 799.7 644.4 791.5 642.0 784.6 Q 638.2 773.4 635.2 761.9 A 0.1 0.1 -73.3 0 1 635.4 761.8 Q 640.3 767.6 644.9 773.6 C 649.4 779.7 653.6 787.1 658.0 793.9 Q 660.0 797.0 661.7 797.8 C 665.5 799.6 670.6 795.7 669.0 791.2 C 666.6 784.6 661.6 776.6 659.3 772.1 Q 654.2 762.2 648.8 752.5 C 645.4 746.4 644.7 741.9 646.8 735.5 Q 647.0 735.0 647.6 735.2 C 650.5 736.5 652.3 737.4 654.4 740.2 Q 661.2 749.6 673.5 749.9 C 681.2 750.1 680.4 740.8 676.2 738.2 C 671.3 735.3 664.6 731.1 661.9 725.9 C 657.9 718.1 654.6 711.2 649.2 707.2 Q 637.4 698.6 623.7 693.4 C 619.4 691.7 615.1 686.2 613.7 682.4 Q 608.4 667.6 602.7 641.8 Q 594.9 606.6 590.8 578.9 Q 588.4 562.5 587.7 559.1 C 582.0 531.7 569.7 509.8 552.9 487.6 C 551.8 486.0 551.9 485.1 551.9 483.2 Q 552.4 466.5 548.7 449.6 C 546.2 438.7 541.8 430.3 537.4 420.8 Q 537.2 420.3 537.2 419.8 C 539.4 398.9 540.8 377.6 539.0 356.7 C 537.3 336.1 521.3 317.2 504.8 306.2 C 494.7 299.4 485.7 296.9 473.9 298.1 Q 464.4 299.1 453.6 298.4 C 438.0 297.3 418.3 280.5 407.4 270.3 C 405.8 268.8 404.5 267.5 404.1 265.3 Q 401.2 251.6 401.2 237.7 Q 401.2 233.7 404.6 232.0 Q 405.1 231.8 405.3 231.3 C 409.7 223.8 408.7 215.1 408.7 206.8 A 0.3 0.3 0.0 0 1 409.4 206.6 C 410.3 208.6 412.0 211.6 414.2 208.4 C 421.0 198.6 427.4 183.9 425.9 172.0 C 425.4 168.1 422.8 165.9 418.9 167.6","r":{"chest":["M272.9 422.8c-18.9-17.1-22-57-12.6-78.7 5.5-12.9 26.5-24.3 39.9-25.8q20.3-2.2 37.0.75c9.7 1.7 16.1 15.6 18.4 25.0 3.9 16.4 3.2 31.3 1.6 48.0q-1.3 14.3-2.0 16.8c-6.5 23.5-38.0 29.2-58.2 24.5-9.1-2.1-17.2-4.3-24.1-10.6z","M416.0 435c-15.1.11-34.4-6.7-41.3-21.4q-1.8-3.9-2.8-12.1c-2.8-24.4-5.9-53.6 8.4-74.7 4.2-6.2 10.4-7.9 18.3-8.5q11.6-.92 23.3-.35c10.5.53 18.0 2.7 26.6 7.8 12.8 7.6 19.7 14.5 22.6 29.7 4.9 25.5.24 64.1-28.2 74.9q-12.2 4.6-26.9 4.7z"],"obliques":["M438.7 444.3c-2.0-4.0-.13-6.8 3.6-8.8 10.2-5.3 16.7-11 24.2-18.0a1.7 1.7 0 012.8 1.1c.33 4.7-.81 14.3-5.5 17.2-4.6 2.8-18.7 10.0-24.3 9.1q-.57-.09-.83-.6z","M457.3 466.7c-3.7-1.0-13.2-10.2-16.5-14.4a.52.5 0 01.2-.81q10.9-3.7 21.3-9c3.9-2.0 6.3-5.9 8.5-9.5q.38-.59.5.09c.82 3.3 1.5 6.1.38 9.5-2.5 7.4-7.6 18.7-13.6 24.0a.96.9 0 01-.89.2z","M428.4 487.2c-1.0-1.7-.82-4.5-.71-6.7q.78-15.0.48-30.2-.01-.59.5-.4 1.7.59 3.0 1.6 11.5 9.3 18.8 16.9c3.8 4.0-16.2 17.4-19.5 19.4a1.8 1.8 59.6 01-2.6-.68z","M470.7 456.2a.25.2 0 01.4.13q2.0 19.6-9.8 35.2-.37.4-.6-.08c-1.3-3.2-5.8-16.1-3.5-18.9q6.3-7.4 13.4-16.3z","M452.2 478.5c1.1.49 4.2 12.4 4.7 14.3q.14.5-.23.8-1.2 1.3-2.6 2.4-10.4 8.1-21.7 14.9-1.4.9-2.9 1.3a.81.8 0 01-1.0-.71q-.73-8.6.67-17.1.08-.47.4-.8c1.7-1.6 21.9-15.7 22.3-15.5a.58.0 31 00.3.2z","M428.2 519.1q.11-.36.4-.56 15.3-9.6 28.8-21.6a.43.4-22.6 01.7.29c.51 8.2 2.2 18.6-4.4 25.4q-11.8 11.8-25.0 22.0-.43.3-.49-.2c-.75-6.8-1.9-18.9.01-25.3z","M456.5 524.5a.04.0 0 01.0.02q1.5 13.6.41 27.4-.04.4-.28.8c-4.9 8.3-18.2 19.6-27.8 22.6q-.57.1-.58-.43-.05-10.3-.27-20.5-.1-4.8 2.6-7.0c8.5-7.1 18.5-14.6 25.9-22.8z","M418.8 657.1q-1.1-1.6-.43-3.6 3.2-9.3 4.0-18.2 1.9-22.8 3.5-45.6c.16-2.3.72-6.4 2.8-7.7q14.9-9.2 27.1-21.9.41-.42.7.08 1.2 2.1 1.5 4.2 3.2 27.7 3.1 56.8a1.3 1.2-24.5 01-.33.8q-12.7 13.9-25.5 27.7c-4.8 5.1-9.0 7.8-15.7 7.9q-.61.0-.95-.5z","M264.2 435.5c-4.8-3.1-5.7-12.1-5.3-17.3q.03-.53.5-.75 1.8-.84 3.4.85 10.0 10.4 22.5 16.9c3.6 1.8 5.5 3.6 4.7 7.8q-.42 2.3-2.8 1.8-12.4-2.4-23.0-9.3z","M287.3 452.4c-4.0 4.4-10.3 11.3-16.2 14.3a.84.8 51.1 01-.9-.1c-6.2-5.1-12.5-18.9-14.2-25.0q-.91-3.3.85-8.8.12-.39.3-.05c2.4 3.6 4.5 7.7 8.6 9.7q10.1 5.0 21.2 9.0a.61.6 0 01.2.98z","M297.3 487.8c-7.3-4.2-16.6-11.3-20.5-17.5q-.32-.5.0-.92 8.7-9.0 19.8-17.8 1.4-1.1 2.8-1.6a.44.4 0 01.5.43c-.28 10.0-.4 20.4.65 30.4q.34 3.2-.68 6.1a1.9 1.9 0 01-2.7 1.0z","M257.3 456.1l13.6 16.6a1.8 1.8 22.9 01.4.9c.59 5.4-2.0 12.7-3.8 17.5q-.3.8-.84.1-11.8-15.5-9.7-35.1.04-.45.3-.1z","M271.6 494.0a1.5 1.5-61.8 01-.49-1.6l4.2-13.5a.98.9 0 011.5-.5c3.2 2.3 21.8 14.0 22.2 16.7q1.1 8.3.66 16.7a.9.9 0 01-1.3.73q-14.2-8.0-26.8-18.5z","M299.3 544.6c-7.5-6.0-16.1-13.4-24.2-21.2-6.9-6.7-6-17.1-4.8-26.0a.44.4 0 01.7-.28q13.3 11.8 28.4 21.3.43.2.6.7c2.3 6.4.95 18.3-.07 25.2q-.09.5-.55.2z","M299.0 575.5c-7.9-3.6-27.5-15.8-28.0-26.2q-.57-11.9.46-24.3a.36.3 0 01.6-.15q.84 1.3 2.1 2.5 10.5 9.4 21.6 18.3c4.3 3.4 4.3 6.4 4.1 11.7q-.3 8.8-.42 17.6-.01.7-.66.4z","M308.1 657.5c-7.3-.13-12.4-4.1-17.1-9.3q-11.8-13.2-23.9-26.3-.33-.36-.33-.85.0-23.1 1.8-46.2.53-7.1 2.4-14.4a.71.7 0 011.2-.3q11.5 12.0 25.8 21.1 3.3 2.1 3.6 5.1 2.0 23.6 3.8 47.3c.58 7.6 2.3 13.3 4.4 20.8q.47 1.6-.96 2.7-.39.3-.88.3z"],"abs":["M311.0 531.7a.23.2 0 01-.19-.21q-.39-10.4 1.9-20.7c1.2-5.6 7.6-9.9 13.1-12.9 9.0-5.0 18.9-11.1 28.5-14.9a1.2 1.2-42.6 01.9.03c3.2 1.5 4.7 3.8 4.8 7.6q.13 13.1-.15 26.3c-.08 3.8.78 8.3-.87 13.1q-.17.4-.59.7-2.6 1.6-4.2 1.8-21.0 2.2-43.2-.87z","M321 577.7c-5.1-.33-8.7-.44-10-6.2q-3.2-14.4-.59-27.8.11-.53.6-.63c7.5-1.4 13.6-2.4 22.4-4.5q11.5-2.7 23.9-1.8c3.6.26 3.3 3.4 3.4 6.2q.46 12.5-.33 26.9-.25 4.4-1.8 8.0-.21.4-.73.6-1.3.28-3.2.29-16.8.14-33.7-.96z","M347.7 429.2c7.4-3.6 10.5 6.2 10.9 11.5.48 5.0 3.4 30.6-2.7 32.9q-4.1 1.5-6.8 3.3-17.5 11.5-35.8 21.4a1.6 1.5-21.9 01-2.3-.98c-2.8-10.4-10.5-43.9 1.6-50.9 11.3-6.4 23.9-11.8 35.2-17.3z","M350.3 712.8c-29.1-9.9-37.9-100.6-39.4-126.6a.99.9 0 01.3-.8c3.5-3.2 27.6-1.4 34.6-.93 4.4.34 15.2 1.3 15.2 7.5-.05 40.7.64 82.0-1.9 122.7a1.2 1.2 0 01-1.8 1.0c-2.3-1.1-4.1-2.0-6.9-2.9z","M371.9 473.3c-5.4-2.5-2.9-24.2-2.7-29.5.25-6.8 2.4-18.6 12.6-13.8q16.2 7.6 32.3 15.7 6.1 3.1 7.1 10.0c.58 4.2 1.3 8.4 1.0 12.7q-.84 12.5-4.3 26.5-.54 2.1-1.1 3.4-.25.5-.81.3c-15.7-7.2-30.7-19.0-44.1-25.4z","M382.5 533.2c-4.1-.18-9.5-.3-13.1-2.6q-.17-.11-.24-.31c-1.8-5.5-.86-11.1-.96-15.6-.18-8.4-.78-17.3.06-25.7.29-2.8 1.8-4.4 4.1-5.7q.42-.26.9-.19 1.7.25 3.2 1.0 12.4 6.4 24.7 13.2c4.9 2.7 12.2 7.0 13.7 12.4q2.9 10.5 2.3 21.4a.77.7-1.8 01-.67.7q-16.8 2.1-34.1 1.4z","M373.7 578.6c-2.4 0-4.3.22-5-2.7-1.8-7.7-3.0-34.2-.19-38.8q.27-.43.7-.47 13.1-1.2 25.7 1.8c8.4 2.0 14.5 3.0 21.8 4.3a1.2 1.2.6 011.0 1.0q2.1 14.1-.73 28.0c-1.0 5.2-5.2 5.2-10.3 5.6q-14.2 1.0-33.1 1.0z","M416.3 584.7q1.1.41 1.0 1.6c-1.6 26.4-9.9 116.6-40.4 126.7-2.2.75-4.1 2.1-6.3 2.7q-1.1.33-1.3-.89-.86-9.2-1.0-17.7c-.83-35.6-.91-71.2-1.0-106.8q0-.5.3-.89c4.9-6.4 41.6-7.2 48.7-4.6z"],"biceps":["M189.5 492.5c-2.4.62-7.3.57-7.5-3.0-.56-16.0-.42-35.4 5.1-50.2 3.1-8.5 13.8-30.2 23.2-32.7 10.0-2.6 12.6 16.5 12.6 22.8-.22 15.9-7.5 34.7-15.0 48.7-4.2 7.9-9.9 12.3-18.4 14.5z","M526.6 486.3c-9.9-8.6-17.7-33.2-20.6-47.7-1.4-7.0-1.3-29.6 8.5-32.1 10.3-2.6 23.8 25.3 26.6 32.9q2.6 7.0 3.6 16.1 1.6 14.6 1.6 32.2c.03 11.0-16.4 1.4-19.7-1.4z"],"triceps":["M206.2 514.2c-5.4-.67-6.5-7.2-4.6-11.4 11.0-24.5 22.8-50.6 30.5-75.5 1.3-4.4 3.0-8.5 3.9-12.4q2.9-13.1 5.7-26.2.42-1.9 1.8-3.3a.52.5 0 01.8.1q1.0 1.6 1.9 4.5 4.6 14.6 5.1 24.9c.57 11.3-5.1 24.5-8.6 35.5q-7.6 23.7-20.2 45.3c-2.4 4.2-11.5 19.1-16.4 18.5z","M517.6 512.0c-20.0-22.1-28.9-51.7-38.0-79.0-3.2-9.8-3.5-19.1-1.3-29.3 1.2-5.8 2.4-13.0 5.6-18.5q.32-.57.7-.06 1.3 1.6 1.7 3.6c2.6 12.3 5.1 24.4 9.0 36.5 8.2 25.2 18.5 49.8 31.1 77.2q1.4 3.1 1.0 5.3c-.81 4.8-5.4 9.2-9.9 4.2z"],"neck":["M362.6 290.5q-1.1-1.3-1.8-3.4-5.3-15.1-12.1-29.7c-2.3-5.0-1.0-9.0-7.9-10.9q-1.0-.28.0-.47c5.9-1.0 15.2.91 21.3 2q2.3.42 4.8-.09 10.0-2.1 20.4-2.1a.37.3 0 01.0.73c-6.3 1.4-5.4 5.6-7.5 10.2q-6.1 13.1-11 26.6-1.3 3.6-2.9 6.8a1.9 1.9 0 01-3.3.3z","M354.0 315.0q-3.4-3.6-5.9-8.2c-6.4-12.3-11.0-25.4-16.1-38.7-2.9-7.6-1.9-19.4-1.6-27.6q.03-.58.4-.21c9.0 7.3 11.3 17.4 15.6 27.6 5.4 12.6 15.4 33.3 9.1 46.9a1 .99 35.5 01-1.6.27z","M345.7 316c-4.1-1.9-12.7-6.7-15.0-11.3-4.2-8.6-2.6-16.0-2.2-25.2a1 1 0 011.9-.28c4.2 12.4 10.5 24.4 15.7 36.6q.23.5-.31.3z","M372.7 314.7c-5.7-9.6 1.7-31.1 6.1-40.6 5.9-12.6 8.2-24.6 18.3-33.9a.49.4 0 01.8.35c.28 8.6.84 19.3-1.9 27.7-5.2 15.5-11.3 33.4-21.4 46.6a1.1 1.1 0 01-1.9-.11z","M398.0 278.4a.5.4 35.5 01.8-.14c2.0 2.7 1.6 11.6 1.6 15.1-.04 12.4-8.2 17.4-17.9 22.5a.35.3 0 01-.48-.46c5.5-12.0 11.8-24.4 15.9-37.1z"],"trapezius":["M285.0 307.0a.89.8 0 01-.11-1.6q19.4-9.6 35.6-24.8 1.6-1.5 3.3-.31.4.3.45.8 1.2 12.6-1.5 25.4c-.74 3.3-2.5 4.2-5.9 4.4q-16.0 1.2-31.8-3.9z","M414 311.1c-5.2-.12-7.8-.64-8.9-6.2q-2.3-12.0-1.1-23.9.06-.61.6-.89 1.6-.85 3.6.99 16.1 14.8 33.9 23.6 3.6 1.7-.27 2.8-13.8 3.9-27.8 3.5z"],"deltoids":["M274.0 311.6q3.9 2.7 4.3 8.1.04.4-.38.7c-9.9 5.8-24.3 7.4-28.8 19.7-2.3 6.3-.97 17.3-1.4 23.6q-.55 7.5-5.7 14.0-10.3 13.1-13.8 16.6c-3.4 3.5-6.8 1.7-10.6-.47-15.4-8.8-24.9-25.4-22.5-43.2 2.0-14.9 12.7-25.7 24.0-35.0 16.9-13.8 35.5-17.9 54.9-4.3z","M450.3 320.7q-.95-.52-.7-1.5c1.5-6.6 5.8-9.1 12.1-11.9 24.9-11.0 43.7 3.3 60.1 20.7 20.7 21.9 11.8 56.4-14.8 68.1-4.4 1.9-6.7-1.0-9.8-4.5-5.8-6.7-13.4-14.1-15.9-22.8-3.9-13.4 4.3-27.5-9.6-37.6q-8.2-5.9-17.9-9.0-1.8-.59-3.3-1.4z"],"adductors":["M280.2 647.4c11.6 10.7 22.1 21.0 31.0 34.3 15.8 23.7 27.5 49.7 34.0 77.5 1.3 5.7-6.1 20.3-12.6 20.2q-.52-.01-.72-.49-.67-1.5-1.2-3.1c-14.6-41.7-27.9-79.7-46.8-117.0-1.9-3.7-3.0-7.3-4.0-11.2a.27.2 0 01.4-.27z","M331.6 898.3q-.17.5-.23-.02c-2.2-25.0-8.4-50.0-14.2-74.5q-19.4-82.1-42.4-163.6-.58-2.0.33-.13c19.8 42.5 38.9 86.5 51.6 132.0 9.4 34.0 15.5 71.6 4.9 106.3z","M334.4 789.1c1.5-2.6 14.3-20.3 16.2-20.3a1.7 1.7-89.2 011.7 1.7q-1.1 34.8-7.4 68.9c-.38 2.0-1.4 4.2-2.1 6.2q-.24.6-.34-.04-3.6-25.4-8.4-50.7c-.34-1.7-.63-4 .44-5.8z","M395.4 779.4c-5.7 1.3-11.3-11.8-12.4-15.8q-.61-2.1-.02-4.6 10.1-42.6 35.0-78.8c9.4-13.7 18.8-22.3 29.8-32.5q.55-.5.4.2-1.1 5.7-3.7 10.8c-19.4 38.3-33.3 79.2-47.7 119.6a1.8 1.8-86.4 01-1.3 1.1z","M453.6 658.9q.67-1.4.23.0-26.7 93.7-48.6 189.7c-1.9 8.7-3.6 17.9-5.4 26.8q-2.1 11.0-2.7 22.4a.15.1 0 01-.3.0c-8.1-24.4-6.7-51.9-1.8-76.8 11.0-56.4 34.4-110.4 58.7-162.2z","M377.9 768.6c1.4.84 1.7 1.4 2.6 2.6q6.1 8.0 12.2 16.1c1.8 2.5 1.9 4.1 1.3 7.4q-4.5 25.2-8.4 50.5-.11.7-.4.0-1.8-4.2-2.5-8.0-5.5-32.2-6.9-65.0-.09-2 .81-3.4a.95.9 30.8 011.2-.32z"],"quadriceps":["M292.4 935.6q-.95-.52-1.5-1.4-4.1-5.7-7-13.5-7.8-20.7-13.3-42.3c-9.0-35.5-19.3-71.3-25.0-107.5-5.3-33.8 4-74.1 20.7-103.3q.35-.62.5.07c14.4 55.5 39.0 107.9 41.4 165.3 1.1 26.3.66 52.9-3.6 79.0-.63 3.8-4.7 27.8-12.1 23.7z","M275.1 942.9q-2.4-2.1-3.5-5.2c-3.9-10.6-7.6-21.0-12.8-31.3-7.8-15.7-10.7-34.5-13.2-51.4-2.1-14.6-2.3-31.4-3.9-47.1-.22-2.1-1.0-12.7.46-13.7q1.3-.92 2.0.55c1.5 3.0 3.1 6.1 3.6 9.5q8.2 52.3 26.3 102.1c2.8 7.8 9.9 30.5 1.8 36.7a.71.7-42.5 01-.9-.03z","M322.6 945.7c-3.7 6.1-10.7-2.4-12.6-5.6-3.1-5.4-2.6-14.9-1.7-20.8 4.0-28.0 5.6-52.8 3.4-80.7q-.06-.79.2-.08 15.7 32.8 14.2 68.9c-.4 9.5-2.9 22.4-2.9 34.1q.01 3.0-.73 4.2z","M437.8 933.5c-8.9 14.1-15.1-26.7-15.4-29.2q-5.2-43.0-1.1-86.0c4.9-51.8 26.9-99.3 40.3-150.9q.18-.66.5-.06c17.2 31.6 25.3 68.2 20.5 104.3q-2.2 17.0-8.7 42.7-7.5 30.2-15.2 60.4-6.1 24.2-15.0 47.6-1.8 4.7-5.8 11.1z","M451.7 942.6c-9.9-10.0 4.9-42.9 8.9-55.4q12.5-39.5 19.2-80.4c.49-2.9 2.6-12.3 5.4-13.2a.83.8 0 011.0.64q.74 4 .45 7.9c-1.9 26.5-3.3 58.9-11.0 87.7q-2.5 9.5-7.4 18.8c-4.3 8.2-6.9 16.7-10.0 25.2q-1.6 4.5-4.5 8.6a1.3 1.3 0 01-2.0.17z","M406.6 946.8c-3.2-2.7-1.4-10.6-2.0-14.7q-2.2-17.1-2.5-22.1c-1.7-25.0 3.6-49.1 13.9-71.9q.23-.51.2.0c-1.2 19.1-1.2 38.1.83 57.3q1.6 15.4 3.3 30.8c.43 3.9-.31 9.7-2.0 13.3-1.6 3.2-7.5 10.7-11.7 7.2z"],"knees":["M297.6 1008.3c-7.2 7.2-16.3 3.4-19.6-5.1q-6.1-16.1-9.5-30.6c-1.9-8.6-2.2-19.6 9.7-19.9q13.1-.24 26.0 2.1 1.7.32 3.2 1.0a1.1 1.1 4.2 01.6.72c3.1 10.2 2.5 23.3.05 33.6q-2.3 10.0-10.5 18.1z","M288.0 1059.5c-6.9-5.8 13.7-46.4 17.3-53.9q7.3-15.3 10.9-32.0c.74-3.4 2-6.3 4.1-8.6a1.3 1.3 54.7 012.2.39c3.9 9.0 1.6 13.8-1.6 24.6q-10.2 33.1-27.2 63.5-1.8 3.2-4.2 5.8a1.1 1.1-49 01-1.5.11z","M430.4 1008.3c-12.9-12.6-14.3-33.4-10.9-50.3.31-1.5 1.0-2.5 2.7-2.8q11.4-2.2 23.0-2.5c14.1-.42 17.3 5.6 14.5 18.6q-3.1 14.6-9.1 30.3c-3.4 9.0-11.6 15.2-20.3 6.7z","M438.9 1059.5q-2.2-1.8-3.8-4.6-20.1-35.9-31.0-75.6-2.1-7.6 1.9-14.1a1.1 1.1 0 011.9-.08c2.2 3.0 3.4 5.4 4.2 9.3 3.9 18.5 10.9 32.5 20.0 51.0 3.5 7.1 11.3 26.1 8.5 33.6a1.1 1.1 0 01-1.8.47z"],"tibialis":["M263.5 973.5a.6.6 0 011.0-.14q1.3 2.2 1.8 5.0c7.8 49.9 18.0 99.5 25 149.6q4.6 33.1 4.3 67.5-.04 3.4-2.1 5.7-.4.4-.75-.03-1.8-2.5-3.0-5.5c-11.6-28.6-20.4-58.1-24.2-88.6q-4.9-39.9-5.7-69.5c-.13-5.2-.17-12.5.35-18.9q1.7-20.7 2.5-41.6c.04-1.1.52-2.4.86-3.5z","M463.3 973.6a.7.7 0 011.2-.1c.27.4.64 1.3.68 1.9q1.2 20.8 2.5 41.7.66 10.8.39 19.9-1.2 40.7-7.5 82.2c-3.9 25.8-12.1 51.5-21.9 75.7q-1.1 2.7-3.2 6.1-.29.4-.71.1c-2.6-2.0-2.3-6.7-2.2-10.3.26-31.0 2.7-55.5 8.7-91.4q9.2-55.0 18.9-110.0c.8-4.5.9-10.5 3.1-16.0z"],"calves":["M252.0 1032.5c.24-3.7 2.1-22.1 4.6-24.1a1.0 1.0-17.9 011.6.85c-.45 7.8-1.2 16-1.4 23.4q-.57 18.9-.66 37.8-.02 3.6.34 6.8c2.0 18.7 5.5 37.3 9.3 55.8 3.8 18.8 9.1 37.6 13.1 56.6q2.4 11.6 2.0 17.9c-.32 5.7-3.0 20.4-8.5 23.9a.62.6 0 01-.84-.16q-1.2-1.6-.95-3.5c.92-7.2 1.4-14.1-.3-21.5q-8.2-34.7-13.6-59.0c-1.8-8.4-3.1-17.1-3.9-26.3q-3.6-44.2-.83-88.5z","M315.0 1025.1a.16.1 0 01.3.02c4.0 25.7 8.9 52.7 8.7 77.8q-.13 12.0-5.7 26.3c-7.2 18.3-8.9 38.5-15.9 56.9q-.18.4-.21-.03c-1.8-34.4-5.6-65.9-8.5-103.2q-.97-12.4 4.4-23.1 7.4-14.6 15.1-29.2c.81-1.5 1.3-3.6 1.8-5.3z","M455.5 1231.6c-7.1-5.8-9.2-24.3-8.2-31.8 1.4-10.3 4.6-23.1 7.9-36.3q9.5-37.4 15.1-75.7c2.8-19.5 1.5-40.1.75-59.8-.22-5.6-.98-12.5-1.2-18.7a.97.9 0 011.8-.4c.35.8.92 1.7 1.1 2.6q2.9 14.3 3.3 20.5 2.3 43.2-.49 84.7-1.2 17.4-5.4 35.7-6.3 27.5-12.8 54.9-2.0 8.4-.11 18.3c.36 1.9.1 3.9-.68 5.5a.79.7 0 01-1.2.2z","M412.7 1025.4a.14.1 0 01.2-.04c4.8 11.6 10.9 22.0 17.2 34.7 4.0 8.1 4.7 14.4 4.1 24.2-2.1 34.3-6.2 68.8-8.4 101.5q-.05.6-.31.0-1.4-3.6-2.2-6.7c-4.3-16.7-8.7-38.3-16.3-57.5q-1.4-3.5-2.2-10.1c-1.7-14.7-.2-31.2 2.0-45.8q3.0-20.0 5.9-40.3z"],"forearm":["M127.2 683.0c-4.0-2.1 1.2-27.0 2.2-31.5 4.9-23.0 9.1-46.1 13.9-69.2q1.5-7.4 2.1-15.1c.93-12.0.81-22.1 6.2-31.5 7.1-12.3 13.5-29.1 26.1-36.7a1.9 1.9 62.7 012.8.91c1.9 4.4 1.9 8.2 2.0 14.1.44 19.7-1.3 41.0-8.7 59.6-11 27.6-22.2 55.2-32.6 82.9-4.0 10.7-7.5 20.6-12.8 26.3q-.59.6-1.3.24z","M201.5 527.4a.84.8 0 01.6.65c3.9 17.1-2.9 39.3-10.9 54.4-4.6 8.6-13.0 20.4-18.2 31.3q-13.2 27.9-24.5 56.6-2.5 6.3-6.6 11.0a1.4 1.4 0 01-2.5-.81q-.36-3.7.84-7.1 10.3-29.1 21.5-57.9c6.3-16.1 14.5-31.6 20.6-47.8 3.6-9.8 5.3-22.3 7.3-30.6 1.4-6.2 4.1-11.0 11.7-9.5z","M207.3 540.4a.6.5-63.1 011.0-.34l5.3 6.0q.4.4.33 1.0-.52 4.1-1.2 5.8-6.9 15.6-13.6 31.3c-5.4 12.5-16.3 28.4-23.5 44.8-8.3 19.0-16.0 39.3-26.7 57.1a.36.3 0 01-.62 0l-.19-.32q-.17-.28-.06-.59 10.0-29.9 23.0-58.6 2.9-6.4 5.4-11.2c4.6-8.5 10.8-16.1 14.6-23.0q13.2-24.1 16.2-52.1z","M600.0 683.0c-5-4.1-8.9-15.4-11.2-21.5-5.8-15.2-11.3-30.5-17.5-45.7q-9.1-22.3-18.0-44.8c-5.5-14.1-7.3-31.4-7.9-46.5-.29-6.4-.68-19.4 2.6-25.0a1.7 1.7 0 012.2-.63c6.7 3.5 11.2 9.9 14.8 16.5q6.2 11.3 12.6 22.6c1.9 3.4 2.9 7.6 3.4 12.0 1.1 10.6 1.5 21.2 3.6 31.6 3.9 19.2 7.3 38.6 11.4 57.9 1.5 7.0 9.3 39.0 5.1 43.5a.91.9 0 01-1.2.08z","M586.5 681.4q-4.3-4.4-6.7-10.6-11.3-28.9-24.5-57.0c-5.7-12.1-14.3-22.8-19.9-35.1-7.1-15.3-12.9-33.3-9.2-50.3a1.4 1.4-87.1 011.2-1.1c7.4-.88 9.2 2.8 11.0 9.2 3.3 12.4 4.7 25.9 9.7 36.7 15.5 33.6 27.6 64.9 39.3 98.4 1.1 3.2 2.0 5.4 1.6 9.0a1.3 1.3 26.3 01-2.3.79z","M579.5 686.4q-3.9-5.7-6.8-12.1-8.0-17.3-19.7-44.5-2.6-6.2-6.4-13.6c-5.1-10.0-13.1-22.3-17.3-31.8q-9.5-21.6-13.6-31.3-1.0-2.5-1.3-5.8-.04-.61.3-1.0l5.2-5.8a.69.6 0 011.2.4q2.7 27.0 15.4 50.7 1.7 3.1 8.2 12.8 7.0 10.3 12.1 21.8 8.7 19.4 20.1 50.1 2.2 5.9 3.1 9.9a.36.3 0 01-.65.2z"],"hands":["M100.9 745.8c-9.0-6.6-15.7-13.1-13.3-24.5 2.6-12.2 15.0-20.6 25.3-26.2 7.7-4.2 18.2-1.6 26.1.97 7.1 2.3 11.1 6.1 11.1 13.8q-.04 18.5-4.7 36.3c-5.4 20.7-34.4 6.9-44.5-.4z","M53.8 746.3a.91.9 0 01-.74-.95c.14-2.4-.23-6.3 2.2-7.8 4.6-2.7 11.3-5.5 14.1-10.3q6.3-10.8 16.5-20.3 1.2-1.1.64.4c-1.4 3.7-2.8 7.2-3.8 11.5-2.7 11.9-14.6 30-28.9 27.3z","M87.2 745.0c1.4.46 8.1 2.6 8.6 4.5 1.2 5.1-4.4 8.5-7 12.2-7.7 11.1-15.1 23.3-24.2 33.2a1.2 1.2 0 01-2.1-.86c.11-3.9.38-7.1 2.4-10.6q10.2-17.7 19.3-36.1.32-.65 2.1-2.2.38-.35.8-.19z","M108.1 758.1a2.1 2.1 0 011.0 2.8q-10.4 22.5-19.9 45.8c-1.4 3.5-4.3 5.1-7.8 6.0a1.3 1.3-8.1 01-1.6-1.2c-.11-3.0.37-5.8 1.5-8.9q8.1-20.2 15.1-40.9c.41-1.2.6-3.3 1.6-4.8a1.2 1.2 0 01.9-.49q4.7-.21 9.0 1.7z","M134.0 799.9q-1.1-1.7-1.4-3.7-2.1-17.0-1.1-34.2.03-.6.6-.75l6.9-1.8q.68-.19.6.52-.51 10.9-.85 21.7c-.28 8.5.1 12.6-4.1 18.4a.36.3 0 01-.58-.01z","M108.1 814.6a1.4 1.4 0 01-1.6-1.4c-.02-2.8-.14-5.6.32-8.5q2.9-17.7 5.4-35.6.53-3.8 1.5-7.5a.66.6 0 01.7-.48l7.2 1.2a.97.9 0 01.7 1.1q-4.7 23.9-9.1 46.2-.9 4.6-5.3 5.0z","M591.3 755.9c-8.0-2.9-8.6-9.7-10.2-17.0q-3.2-14.4-3.1-29.3.0-4.0 1.4-6.5c4.3-7.5 18.1-9.9 25.6-10.3 8.7-.51 18.3 6.9 24.9 12.2q8.9 7.1 10.7 17.5c2.4 13.8-12.1 23.4-22.7 29.0-6.9 3.6-18.6 7.3-26.7 4.4z","M641.9 706.7q10.8 9.6 17.6 21.9c1.6 2.9 9.7 6.7 12.8 8.5 2.9 1.7 3.0 4.8 2.5 8.5q-.06.4-.48.4c-8.1 1.3-11.9-1.9-17.7-7.2-10.3-9.5-10.5-20.3-15.3-31.9q-.54-1.2.5-.36z","M638 760.0c-2.5-3.4-7.5-6.0-5.4-11.1q.18-.44.6-.63l7.4-3.3q1.2-.58 2.0.62 3.3 5.2 5.6 10.0 6.8 13.9 14.7 27.3c1.3 2.2 4.2 10.1 2.2 12.1a1.2 1.2 0 01-1.7-.08c-9.4-10.9-16.8-23.3-25.5-34.9z","M647.8 812.6c-4 .24-7.7-2.8-9.1-6.3q-9.2-23.2-19.7-45.3a2.0 2.0 0 01.9-2.7q4.5-2.2 9.6-1.7a1.0 1.0 83.8 01.8.73q7.5 23.0 16.5 45.5 1.8 4.4 1.5 9.2a.7.7 0 01-.65.6z","M596.1 761.1a.84.8 0 01.6.81c-.01 4.8.95 35.3-2.7 37.6q-.49.3-.82-.17-3.4-5.2-3.5-8.4-.45-15.6-1.1-31.2-.03-.72.6-.52l6.9 1.9z","M621.0 814.2c-4.3 1.9-5.9-3.7-6.5-6.5q-4.5-21.9-8.8-43.9a1.4 1.4 0 011.1-1.6l6.8-1.1a.92.9 0 011.0.76q2.7 16.3 5.0 32.9c.85 6.1 2.2 12.2 1.8 18.9q-.03.5-.51.7z"],"ankles":["M291.8 1208.1c5.4-1.0 11.8 5.5 13.3 10.3q2.4 7.7 1.4 16.8-.09.8-.45.0c-4.3-9.0-8-16.9-15.3-23.8a1.9 1.9 0 01.9-3.4z","M275.8 1270.9c-4.4-3.8-7.4-7.1-4.9-13.3q4.7-11.9 5.4-21.3.62-8.2 6.2-12.8c9-7.3 20.8 15 23.1 22.1 2.5 7.9 4.8 16.3 4.4 24.5-.31 7.1-2.0 17.4-6.4 23.1q-.3.3-.53-.05c-5.6-10.7-18.6-14.4-27.3-22.1z","M430.9 1209.1c2.2-1.3 10.5-2.0 6.0 2.6q-9.9 10.3-14.8 23.8a.28.2 0 01-.55-.08c-.52-10.2-.48-20.4 9.3-26.3z","M445.0 1223.2c8.4 6.5 6.4 16.6 9.3 25.5q1.7 5.4 3.4 10.8c3.8 12.2-27.7 21.4-32.2 32.4q-1.0 2.5-2.1.05c-6.9-14.8-6.7-29.3-1.7-44.5q2.8-8.5 8.0-16.0c3.0-4.3 9.6-12.7 15.3-8.3z"],"feet":["M264.5 1334.5c-3.9-.34-18.5-4.2-19.0-9.4a1.4 1.4 0 01.2-.94c9.6-13.0 20.9-25.4 28.6-39.7q.25-.47.7-.37 9.7 1.7 17.7 7.6a1.1 1.1 43 01.0 1.8c-1.3 1.1-1.6 2.6-1.0 4.3 2.9 8.5-.92 16.5-4.8 25.3-1.7 4.0-1.7 8.9-2.8 13.6a1.5 1.5 0 01-1.9 1.1q-8.3-2.6-17.7-3.4z","M291.8 1340.1c-2.2-2.6-2.0-5.9-.78-9.3q3.3-8.8 4.0-18.3.43-6.0 1.2-8.7 1.3-4.3 3.4-8.2a.66.6 53.7 011.2.19q1.9 9.2 6.2 17.3c2.5 4.8-.82 11.4-2.9 16.1a1.8 1.7-35.8 00-.16.9q.42 4.3-1.9 7.9-.22.3-.61.4l-8.7 2.0a1.0 1.0 0 01-1.0-.34z","M444.6 1337.6q-1.0-1.3-1.2-3.0c-.52-4.4-.73-8.3-2.7-12.6-3.5-7.3-7.0-16.3-4.4-23.1.77-1.9.92-3.7-.76-5.1a1.2 1.2 46.4 01.0-2.0q7.9-5.7 17.5-7.6.46-.1.6.32c7.2 13.1 17.2 24.8 26.4 36.5q1.1 1.4 2.5 3.8a1.1 1.1-51 01.0.95c-1.7 5.0-12.9 7.8-17.7 8.5q-9.8 1.3-19.5 3.8a.82.8-26.2 01-.82-.27z","M426.9 1338.5c-2.0-.34-2.9-5.4-3-7.1-.15-6.0-6.2-11.6-3.1-17.8q4.3-8.5 6.3-17.7a.78.7 0 011.4-.17c2.1 4.5 4.1 9.0 4.3 14.3q.35 10.4 3.9 20.2c1.1 3.2 1.5 5.8.39 8.7a2.3 2.3 19.3 01-2.8 1.3q-3.4-1.0-7.5-1.8z"],"head":["M 418.9 167.6 c 3.9 -1.7 6.5 0.4 7.0 4.3 c 1.4 11.9 -4.9 26.6 -11.7 36.4 c -2.2 3.1 -3.8 0.1 -4.7 -1.7 a 0.3 0.3 0 0 0 -0.7 0.1 c 0.0 8.3 1.0 17.0 -3.3 24.5 c -0.1 0.2 -4.3 4.6 -10.7 9.5 c -23.5 18.1 -41.5 16.1 -61.4 -0.7 c -4.7 -3.6 -5.9 -5.0 -8.8 -7.6 c -5.6 -5.0 -5.2 -17.3 -4.4 -24.9 c 0.0 -0.5 -0.4 -0.8 -0.9 -0.6 a 0.6 0.6 0 0 0 -0.3 0.3 c -0.5 1.6 -2.2 4.0 -4.0 1.4 c -6.2 -8.7 -16.0 -28.5 -11.1 -38.9 c 1.6 -3.6 3.7 -3.9 6.1 -0.8 a 182.8 182.8 0 0 1 3.7 23.2 a 1.0 1.0 0 0 0 1.5 0.7 c 2.7 -1.7 2.6 -18.9 2.6 -24.2 c 0.0 -4.5 1.1 -8.9 3.8 -13.1 c 4.3 -6.7 4.8 -11.5 5.5 -19.8 c 0.4 -5.5 4.3 -8.1 9.7 -8.2 c 6.3 -0.1 12.6 -0.0 19 -0.9 c 4.0 -0.5 7.4 -1.4 11.5 -0.7 c 6.7 1.1 13.4 1.6 20.2 1.6 c 4.6 -0.0 7.5 0.2 8.7 0.7 c 5.9 2.3 5.5 9.7 6.1 15.2 c 0.4 4.3 2.0 8.4 4.9 12.3 c 6.5 8.8 2.1 25.6 5.6 36.3 a 1.1 1.1 0 0 0 2.2 -0.2 c 0.8 -8.3 2.1 -16.4 3.8 -24.2 z z z z"],"hair":["M418.9 167.6q-2.5 11.7-3.8 24.2a1.1 1.1 0 01-2.2.23c-3.4-10.7.93-27.4-5.6-36.3q-4.3-5.8-4.9-12.3c-.55-5.4-.15-12.8-6.1-15.2q-1.8-.74-8.7-.72-10.1.03-20.2-1.6c-4.1-.68-7.5.2-11.5.75-6.3.86-12.6.81-19 .93-5.4.09-9.3 2.6-9.7 8.2-.71 8.3-1.2 13.0-5.5 19.8-2.6 4.1-3.7 8.5-3.8 13.1-.02 5.2.16 22.4-2.6 24.2a1.0 1.0 0 01-1.5-.77q-1.1-11.7-3.7-23.2-1.4-6.9-1.9-9.7c-2.4-15.9.13-40.1 13.5-51.1 9.3-7.7 28.5-11.6 40.3-11.5 4.2.0 8.7-.3 12.6.22 13.8 1.8 31.6 5.8 39.4 18.9 9.0 15.2 9.8 35.1 5.3 51.9z"]}},"back":{"o":"M 1028.1 166.4 Q 1021.2 166.9 1021.7 176.0 C 1022.3 187.3 1027.4 200.0 1034.7 209.5 A 0.9 0.9 0.0 0 0 1035.7 209.8 Q 1037.9 209.0 1038.4 206.7 Q 1038.4 206.4 1038.7 206.5 C 1039.5 206.9 1039.2 219.5 1039.3 221.1 C 1039.4 225.6 1041.3 230.6 1045.4 233.5 A 1.4 1.4 -79.2 0 1 1046.0 234.4 C 1047.3 239.5 1046.1 264.5 1042.5 268.2 Q 1027.3 283.5 1008.5 293.9 C 997.3 300.1 985.8 298.8 972.0 298.0 C 960.1 297.3 951.7 300.1 941.8 307.0 C 927.9 316.8 911.3 335.3 909.2 353.0 C 906.8 372.8 908.4 396.7 910.5 417.9 Q 910.7 420.0 909.9 421.9 C 907.1 428.3 903.5 435.2 901.5 441.2 Q 895.9 458.7 896.1 477.2 Q 896.1 480.5 895.8 486.1 Q 895.8 486.6 895.5 487.0 C 879.0 508.0 866.6 530.2 860.8 556.4 Q 859.7 561.4 857.6 576.1 C 853.1 607.4 846.9 639.6 837.9 670.4 C 835.3 679.3 832.8 690.1 824.3 693.3 Q 811.2 698.3 799.9 706.7 C 793.0 711.7 790.2 717.9 785.6 726.7 C 782.3 733.1 764.3 739.2 769.4 747.7 C 771.0 750.3 774.0 750.1 776.7 749.8 Q 787.2 748.5 793.1 740.8 C 795.4 737.8 797.1 736.5 800.3 735.3 A 0.6 0.6 0.0 0 1 801.1 735.6 C 803.4 741.9 802.8 745.8 799.5 751.9 Q 789.5 770.3 779.7 789.0 C 775.8 796.4 784.5 802.1 789.5 794.5 C 796.7 783.5 802.4 773.2 812.0 762.5 Q 812.6 761.9 812.4 762.7 Q 807.4 783.7 798.0 804.0 Q 795.7 808.7 797.5 813.4 C 798.3 815.6 800.8 816.8 802.9 815.9 C 807.9 813.7 812.7 805.6 815.0 800.5 Q 820.5 788.9 825.2 776.9 Q 827.3 771.5 829.0 768.2 A 0.3 0.3 0.0 0 1 829.6 768.4 C 828.6 774.9 819.9 813.8 825.8 817.6 C 829.4 820.0 832.9 815.5 833.8 812.5 Q 838.7 795.9 842.0 776.7 C 842.6 773.3 843.6 770.0 844.5 766.9 A 1.4 1.4 0.0 0 1 847.4 767.1 C 849.0 778.1 848.1 788.9 850.9 799.8 C 851.5 802.4 854.4 806.1 856.9 802.6 C 861.3 796.9 861.4 780.1 861.9 770.2 C 862.5 760.2 866.6 750.0 868.7 741.2 C 871.5 729.1 876.1 714.6 875.4 700.5 C 874.7 687.4 876.4 676.4 882.0 664.5 Q 899.8 626.3 920.5 587.2 C 928.6 572.0 933.6 558.1 937.0 542.0 Q 938.4 535.2 940.5 511.3 C 941.0 506.0 943.3 501.9 947.0 497.2 C 957.0 484.7 962.2 465.9 965.8 450.0 Q 965.9 449.5 966.4 449.3 L 969.8 447.9 Q 970.3 447.7 970.4 448.2 C 972.0 465.1 974.1 483.9 982.5 498.4 Q 985.2 503.0 985.6 509.4 C 985.7 510.5 986.4 511.7 986.4 512.5 C 986.8 517.6 987.0 525.2 986.8 531.5 Q 985.0 573.1 980.4 614.5 C 978.9 628.1 972.6 640.3 969.6 653.6 C 966.0 669.7 963.0 685.4 961.1 702.4 C 959.2 720.5 956.1 739.3 955.8 756.7 C 954.9 797.5 955.2 842.5 962.9 884.2 C 965.1 896.1 968.3 907.7 975.3 917.4 A 1.4 1.4 27.9 0 1 975.6 918.2 C 975.4 926.2 976.3 934.2 975.0 942.0 C 971.8 960.9 969.9 978.8 973.4 997.9 C 973.7 999.5 973.5 1001.8 973.2 1003.4 C 959.2 1065.2 965.7 1130.7 981.8 1191.8 C 985.5 1205.6 986.3 1220.4 984.9 1234.9 C 984.0 1244.9 982.2 1255.2 983.3 1265.3 C 984.0 1272.8 988.2 1284.1 983.1 1291.2 C 978.7 1297.2 969.4 1303.9 963.0 1312.3 C 960.1 1316.2 952.5 1335.3 964.0 1333.5 Q 964.5 1333.4 964.4 1333.9 C 962.7 1340.5 969.5 1340.5 974.3 1340.9 Q 974.8 1341.0 975.2 1341.3 C 978.6 1344.8 981.8 1347.5 986.6 1344.4 Q 987.1 1344.1 987.4 1344.5 C 992.3 1350.0 997.0 1350.2 1003.0 1346.1 Q 1003.5 1345.8 1003.9 1346.1 C 1005.3 1347.1 1006.2 1348.8 1007.5 1349.5 Q 1011.9 1351.9 1017.0 1351.2 A 1.5 1.5 0.0 0 0 1017.9 1350.8 Q 1024.2 1344.7 1027.7 1339.4 C 1032.1 1332.7 1030.1 1325.6 1029.7 1317.9 C 1029.2 1309.9 1031.2 1302.4 1033.5 1294.9 C 1034.5 1291.4 1034.0 1286.5 1033.6 1282.5 Q 1032.8 1276.4 1034.0 1270.2 C 1034.9 1265.1 1035.7 1261.3 1034.6 1257.6 Q 1029.9 1242.4 1029.5 1227.2 Q 1028.6 1193.9 1033.4 1159.7 C 1035.1 1147.3 1038.9 1136.7 1043.4 1124.4 Q 1045.1 1119.7 1045.7 1115.3 C 1050.3 1079.0 1044.6 1044.5 1039.8 1008.7 C 1038.6 999.6 1043.9 993.6 1045.5 987.5 C 1048.4 976.3 1049.8 959.1 1047.9 945.6 C 1046.8 938.0 1047.4 931.8 1049.2 924.9 C 1053.1 909.3 1056.7 892.7 1059.7 880.0 Q 1066.2 852.6 1072.6 825.2 Q 1075.9 810.5 1076.4 805.7 Q 1077.5 796.3 1077.7 775.8 Q 1077.8 764.1 1076.5 752.5 Q 1076.3 750.5 1075.9 749.6 Q 1075.4 748.0 1076.9 748.7 L 1083.3 752.0 A 1.1 1.0 44.4 0 0 1084.3 752.0 L 1091.5 748.3 A 0.2 0.2 0.0 0 1 1091.8 748.5 Q 1090.4 753.6 1090.3 758.7 C 1089.8 779.9 1089.5 802.2 1094.2 822.4 Q 1101.5 853.4 1108.9 884.4 C 1111.2 894.2 1114.6 910.1 1117.9 922.8 C 1119.1 927.3 1119.7 931.9 1120.5 936.4 C 1121.1 940.4 1119.4 945.9 1119.2 949.5 Q 1118.2 966.7 1121.3 983.6 C 1121.9 986.9 1123.2 991.5 1124.5 993.9 C 1128.1 1000.5 1128.5 1004.2 1127.3 1012.1 C 1122.3 1046.2 1118.5 1078.8 1121.4 1113.5 C 1121.7 1116.3 1122.6 1120.4 1123.9 1123.7 C 1131.4 1143.1 1134.5 1156.9 1136.4 1177.9 C 1138.3 1200.1 1139.5 1222.2 1136.3 1244.6 Q 1135.8 1247.8 1134.2 1252.6 C 1132.0 1259.6 1132.3 1264.1 1133.8 1271.9 C 1135.5 1280.9 1132.1 1288.4 1134.9 1297.6 C 1136.8 1304.3 1138.1 1310.6 1137.8 1317.8 C 1137.5 1324.4 1135.4 1332.5 1139.1 1338.3 Q 1142.7 1344.0 1149.6 1350.8 Q 1149.9 1351.1 1150.4 1351.2 Q 1158.7 1352.4 1163.6 1346.1 A 0.6 0.6 0.0 0 1 1164.5 1346.0 Q 1173.0 1352.8 1180.0 1344.6 Q 1180.3 1344.2 1180.8 1344.4 Q 1186.1 1347.4 1190.0 1343.6 Q 1192.2 1341.5 1193.2 1341.2 C 1197.8 1339.6 1204.8 1341.7 1203.2 1333.6 A 0.3 0.3 0.0 0 1 1203.8 1333.2 L 1204.8 1333.6 Q 1205.2 1333.7 1205.6 1333.7 C 1212.4 1332.6 1209.1 1324.3 1208.0 1319.8 C 1205.3 1309.6 1192.6 1299.7 1185.3 1292.3 C 1180.7 1287.6 1182.2 1274.7 1183.6 1269.0 C 1186.7 1256.3 1182.7 1239.9 1182.2 1230.5 C 1181.6 1217.8 1182.7 1204.6 1185.9 1191.3 C 1200.9 1131.3 1208.5 1067.2 1194.9 1006.2 C 1193.5 999.8 1194.8 994.3 1195.7 987.2 C 1197.4 972.8 1195.0 955.6 1192.3 940.6 C 1191.2 934.1 1192.3 927.3 1192.2 920.6 Q 1192.2 920.2 1192.0 919.8 L 1191.7 918.9 Q 1191.5 918.4 1191.9 918.0 C 1199.5 907.3 1203.4 893.3 1205.5 881.2 C 1212.1 842.4 1212.3 800.8 1211.9 761.0 C 1211.7 739.7 1208.1 718.1 1205.9 696.8 Q 1204.1 679.8 1197.8 652.9 C 1194.7 639.5 1188.5 627.3 1187.0 613.6 Q 1183.0 575.9 1181.1 542.0 Q 1180.5 530.9 1180.8 518.0 C 1180.9 512.9 1182.2 504.0 1184.5 499.5 C 1186.8 494.9 1189.8 490.7 1191.0 485.7 Q 1195.4 467.3 1197.0 448.3 A 0.5 0.5 0.0 0 1 1197.8 447.9 L 1201.2 449.4 Q 1201.7 449.6 1201.8 450.1 C 1205.4 466.0 1210.6 484.9 1221.0 497.8 C 1229.4 508.1 1227.8 523.5 1229.7 535.9 C 1232.4 553.6 1237.6 569.1 1246.2 585.5 Q 1262.4 616.3 1284.5 662.2 Q 1292.5 678.7 1292.5 695.4 Q 1292.5 695.4 1292.2 701.9 C 1291.6 713.3 1294.9 723.9 1297.3 734.8 C 1300.0 746.8 1305.1 759.3 1305.7 772.3 C 1305.9 777.2 1306.6 804.2 1313.5 804.0 A 1.2 1.2 0.0 0 0 1314.4 803.6 C 1321.4 797.0 1316.5 769.0 1321.5 766.2 A 1.2 1.1 -21.2 0 1 1323.2 766.9 C 1326.5 781.3 1329.2 795.8 1332.9 809.9 C 1334.0 814.2 1338.0 821.5 1342.8 816.8 Q 1343.2 816.5 1343.2 816.0 Q 1344.2 809.4 1343.7 805.0 Q 1341.6 786.6 1337.9 768.4 A 0.4 0.4 0.0 0 1 1338.8 768.1 C 1342.3 776.9 1355.8 815.3 1366.0 816.1 C 1370.5 816.5 1371.5 810.4 1370.4 807.0 C 1367.7 798.9 1363.6 790.6 1361.2 783.4 Q 1357.8 773.0 1355.0 762.6 A 0.2 0.2 0.0 0 1 1355.5 762.3 Q 1359.7 767.3 1363.7 772.5 C 1368.8 779.1 1373.2 787.3 1378.1 794.6 Q 1379.9 797.3 1381.6 797.9 C 1384.3 798.9 1389.1 796.5 1388.9 793.5 Q 1388.8 790.7 1386.6 786.5 Q 1378.1 770.4 1369.2 754.4 C 1365.3 747.4 1364.0 743.1 1366.6 735.6 Q 1366.8 735.2 1367.2 735.3 Q 1371.9 736.9 1372.9 738.6 Q 1379.6 749.2 1393.0 749.9 C 1401.0 750.3 1400.1 741.5 1395.3 738.1 C 1390.4 734.6 1384.5 731.3 1381.9 726.5 C 1378.0 719.3 1374.7 711.7 1368.1 706.8 Q 1357.2 698.6 1343.5 693.4 C 1335.5 690.4 1332.5 680.6 1330.2 672.5 C 1321.7 642.2 1315.1 611.4 1310.7 580.2 Q 1308.9 567.6 1308.2 563.7 C 1302.8 533.6 1289.9 510.9 1272.0 486.7 Q 1271.7 486.3 1271.7 485.8 C 1271.8 470.5 1270.8 455.3 1265.9 440.8 C 1263.9 434.9 1260.5 428.4 1257.7 422.3 Q 1256.9 420.5 1257.1 418.4 C 1258.7 398.2 1260.2 378.7 1258.8 358.3 C 1257.3 336.3 1241.0 316.9 1223.3 305.4 C 1213.3 298.8 1205.1 297.3 1193.0 298.0 C 1179.4 298.9 1169.2 299.8 1157.5 293.2 Q 1139.5 283.1 1124.5 267.5 Q 1124.1 267.1 1124.0 266.7 Q 1121.3 254.8 1121.0 242.6 C 1120.9 237.5 1120.3 234.2 1124.5 231.7 Q 1124.9 231.5 1125.2 231.0 C 1128.9 224.6 1129.0 215.4 1128.1 207.7 Q 1128.0 207.0 1128.5 206.6 Q 1128.9 206.4 1129.1 206.7 L 1130.4 209.1 A 1.8 1.7 -42.1 0 0 1133.4 209.2 C 1138.3 202.1 1153.6 172.2 1141.6 166.8 Q 1141.1 166.5 1140.6 166.8 L 1138.3 168.3","r":{"neck":["M1022.7 290.6a.62.6 25.9 01-.36-1.0q1.7-1.8 4.1-3.1c8.1-4.3 19.4-8.3 23.3-17.4q8.4-19.5 8.2-40.8-.05-4.3.57-5.7c1.9-4.3 9.6-3.6 13.8-2.9 4.3.7 4.7 3.2 4.6 7.3q-.2 24.1-.88 48.2c-.12 4.2 1.6 15.8-4.8 16.3-14.5 1.0-32.6 1.8-48.6-.68z","M1095.7 291.4c-4.3-.25-4.9-3.9-4.9-7.7q-.46-29.4-1-58.9c-.13-7.3 11.7-6.2 15.9-4.8 4.2 1.3 3.0 6.8 2.8 10.7-.28 8.8 5.1 41.1 15.3 46.7q8.6 4.8 17.2 9.5 1.9 1.0 3.2 2.3a.8.7 63.6 01-.45 1.3c-16.1 2.1-33.7 1.5-48.3.71z"],"trapezius":["M1071.0 308.9c5.6 4.9 6.9 17.8 7.4 24.8q1.5 22.3.9 44.6-1.2 46.7-5.6 94a.57.5 3.7 01-.59.5q-.68-.03-.94-1.0-4.2-15.9-9.7-25.1c-10.2-17.3-18.8-31.8-25.5-49.4-10.1-26.3-15.6-54.2-26.4-80.5q-3.0-7.4-7.6-14.0-.3-.43.2-.6 12.4-4.2 25.4-4.8c5.5-.25 12.1.86 18.3 1.4 9.7.8 16.7 3.6 24.2 10.2z","M1163.9 302.1a.43.4 0 01.2.65q-7.0 10.7-11.4 23.3c-10.5 30.6-17.8 62.9-31.3 91.0-5.1 10.6-15.1 25.2-20.1 36.2q-4.0 9.0-6.5 18.8a.77.7 0 01-1.5-.12q-4.2-45.1-5.5-90.9c-.56-20.2-.74-39.9 2.7-60.4 1.0-6.1 2.7-9.9 7.8-13.8 9.8-7.4 18.0-7.7 30.1-9.1 12.0-1.3 23.9.4 35.5 4.3z"],"deltoids":["M980.6 319.5c.19.1.55.1.65.3a.8.8 0 01-.16 1.1c-6.7 4.7-15.2 9.7-20.0 15.5-6.4 7.7-8.7 16.9-9.4 27.0-.39 5.9-1.6 9.5-5.5 13.4-10.0 10.0-19.0 16.4-31.1 20.4q-.75.2-.75-.55.1-18.4-.09-36.3-.14-9.4 1.0-14.2c4.0-16.0 22.8-33.8 39.6-35.6 9.9-1.0 17.3 2.4 25.8 8.7z","M1227.3 316.4c14.6 9.4 25.4 21.0 25.4 39.5q-.02 20.5-.01 41.3a.37.3 0 01-.51.3c-5.0-2.0-10.4-3.9-14.9-6.9-7.8-5.2-21.1-14.9-21.7-24.9-.69-10.7-2.8-20.8-9.7-29.2-4.6-5.6-12.9-10.5-19.6-15.2q-1.2-.87.0-1.7c4.6-3.1 9.9-6.7 15.2-7.9q13.5-3.0 25.8 4.8z"],"upper-back":["M987.0 381.4c-8.4-5.0-14.1-13.2-18.8-22.9q-5.3-10.9-6.4-14.0c-1.4-4.0 35.1-19.2 39.6-20.9q2.7-1.0 4.3-.72c4.3.96 6.6 9.9 7.4 13.7q5.4 23.8 14.6 55.7.78 2.7-.88 4.3c-5.3 5.5-34.6-12.0-39.8-15.1z","M1017.4 583.3q-9.1-9.5-16.9-22.0-2.2-3.6-2.9-7.2c-3.2-18.8-5.7-38.0-10.5-56.5-3.5-13.7-4.7-25.1-6.6-41.4-.85-7.3-5.6-13.3-8.2-18.7q-4.9-10.4-6.4-22.8-.33-2.7 1.8-1.1c7.2 5.2 16.3 6.1 26.9 7.5 8.8 1.1 23.4-3.1 28.9-10.7 3.3-4.5 4.7-6.5 8.8-8.7a.67.6-26.4 01.9.3q10.0 21.8 19.9 43.7c2.5 5.6 12.1 15.8 10.7 21.8-3.6 16.0-9.8 31.9-16.2 47.1-9.7 23.2-18.6 46.7-27.2 70.3q-.24.6-.88.3-1.0-.52-2.2-1.7z","M1017.7 404.7c-23.8 13.2-54.3 7.1-60.4-22.7-1.2-5.8-2.5-15.8.64-20.5 3.6-5.4 7.1 4.1 8.1 6.1 7.7 15.1 31.6 29.1 48.2 31.1q1.8.21 5.2 2.0.4.2.26.6-.86 2.6-2.0 3.3z","M1141.4 397.6a2.1 2.1-3.6 01-1.8-1.6q-.71-2.9.18-5.9 8.7-29.1 11.7-43.2c1.7-8.1 3.0-16.7 6.9-22.0 1.9-2.6 4.2-2.2 7.1-1.1q20.5 7.9 39.0 18.7a1.3 1.3 25.9 01.5 1.6c-6.0 15.4-12.9 30.8-28.4 39.4-9.4 5.2-25.8 15.1-35.4 14.2z","M1149.6 404.8q-2.0-1.1-2.4-3.5-.09-.53.4-.75c4.6-2.0 9.7-2.5 14.6-3.8 11.0-3.1 22.0-10.8 30.3-18.5q6.3-5.8 7.5-8.9c1.0-2.4 3.7-9.5 7-9.4q.52.0.87.3 2.7 3.0 2.8 7.2c.33 13.7-2.2 26.9-13.2 35.9-13.8 11.3-33.1 9.9-47.9 1.5z","M1161.1 419.9c6.1 1.5 11.6.9 17.7.06 8.3-1.2 14.8-2.7 21.3-7.2a.54.5 74.1 01.8.47q-.64 11.8-5.7 22.8c-2.4 5.2-6.6 10.8-8.0 16.6q-1.0 4.2-1.4 8.9-1.6 18.7-6.3 37.4c-4.7 18.9-7.1 38.6-10.8 57.8q-.24 1.2-2.2 4.3c-4.5 7.1-12.2 19.4-19.3 23.8a.44.4-25.6 01-.64-.22c-8.2-22.5-16.6-45.1-25.9-67.2-6.6-15.8-13.2-32.1-17.2-48.4q-1.5-6.4 2.9-12.0 5.2-6.5 8.5-14.1 9.2-21 19.0-41.6a.47.4 0 01.6-.21q6.1 3.3 9.5 9.6c2.4 4.6 12.2 7.7 17.1 9.0z"],"triceps":["M931.0 442.2c-2.0 2.5-6.5 9.7-10.1 9.1q-.52-.08-.8-.52-1.3-2.0-1.8-4.4c-2.2-10.8-3.2-22.8 1.3-33.3 5.4-12.3 18.2-23.6 29.6-31.2a.47.4 68.7 01.7.32l6.4 38.5q.09.5-.26.9c-.47.5-1.1 1.5-1.7 1.9q-9.1 6.5-18.0 13.3-2.9 2.2-5.2 5.2z","M958.1 427.1a.41.4 0 01.5.27q4.4 16.1-2.2 31.4-3.3 7.7-5.9 19.9c-1.5 7.2-8.9 12.2-11.8 18.8-2.4 5.5-2.4 12.5-3.5 16.6-2.1 8.0-8.5 14.1-13.9 20.1a.93.9 0 01-1.5-.25q-.57-1.3-.75-2.8c-1.9-16.9 2.5-33.5 5.7-49.9 2.1-11.2-1.5-24.1 9.6-34.5q9.5-8.8 19.5-17.2c1.3-1.0 2.7-1.7 4.1-2.3z","M903.5 519.6a1.8 1.8-5.4 01-1.1-.92q-3.5-6.9-3.6-15.1c-.37-21.2 3.8-42.5 9.5-63.4q.33-1.2.92-.1 4.6 8.7 8.6 18.6c2.8 7.2 4.1 12.9 1.8 20.5q-6.0 19.9-14.0 39.2-.65 1.5-2.0 1.1z","M1213.9 424.5q-2.0-1.5-3.0-3.0-.31-.46-.22-1 3.3-19.2 6.4-38.4.09-.56.5-.25 14.9 9.8 24.8 22.7c9.8 12.7 9.7 30.3 5.4 45.1a2.6 2.6 0 01-3.7 1.5c-3.2-1.7-6.2-6.7-8.6-9.6-5.2-6.4-14.7-12-21.5-17.0z","M1246.2 534.5q-.95-.3-1.7-1.2c-4.6-5.4-9.1-9.8-11.4-15.5-2.9-7.1-1.3-15.5-5.6-22.0-4.0-6.2-8.7-9.9-10.8-17.5-1.6-5.6-2.8-11.4-4.9-17.0-4.5-11.6-6.4-20.8-3.3-33.5a.59.5-74 01.7-.42q1.6.56 3.2 1.7 11.2 9.0 21.5 19.1c5.3 5.2 6.9 10.1 7.2 18.1.9 22.5 10.6 44.9 6.5 67.4a1.0 1 13.9 01-1.3.7z","M1258.4 439.9q2.0 5.3 3.1 10.6c3.5 17.3 7.1 34.7 6.8 52.6q-.11 8.3-3.9 15.6a1.6 1.6 33.4 01-2.4.5c-1.4-1.1-1.9-3.5-2.4-4.9q-9.2-23.4-13.1-38.1c-2.6-9.8 6.8-27.6 11.5-36.3q.28-.5.4.04z"],"lower-back":["M986.7 627.1c-3.1-13.1-7.3-49.7 7.2-58.0 2.4-1.3 4.8-.82 6.7 1.2 6.1 6.8 16.2 18.5 18.7 28.1a1.3 1.3 52.6 01-.11.9c-2.5 4.5-9.9 8.0-15.8 11.3q-5.4 3.0-11.3 10.5c-1.2 1.5-2.6 4.3-4.5 6.0a.59.5-28.2 01-.97-.29z","M1023.1 607.9a2.0 2.0-74.3 01-.94-1.6c-.17-10.9 5.0-24.5 8.7-34.9q15.6-42.8 36-83.5a1.1 1.1-62.5 011.5-.48c1.2.66 3.2 12.9 3.4 15.0q6.9 59.2 2.8 116.8-.62 8.6-3.1 19.3-.13.5-.59.2l-47.9-30.9z","M1090.7 581.7q.62-5.1 0-10.2.22-29.7 3.0-59.5 1.1-11.5 3.9-22.8.31-1.2.44-1.4 1.0-1.4 1.8.17 23.3 46.9 40.1 96.1c1.8 5.2 5.8 16.6 4.3 22.9a1.6 1.6 0 01-.71 1.0l-47.6 30.7q-1.1.72-1.3-.6-4.5-28-4.1-56.3z","M1151.1 603.3q-5.3-3.3-2.1-9.0 8.0-14.2 17.8-24.6c3.4-3.6 9.0.89 10.9 3.9q2.9 4.6 3.8 10.1 3.5 21.7-1.2 43.0a.96.9 0 01-1.7.28c-6.9-11.8-16.0-16.5-27.4-23.7z"],"forearm":["M878.4 534.3a.15.1 0 01.1-.13c.47.1 6.6 15.7 7.0 17.2q6.6 24.7 5.5 50.2c-.4 8.9-3.4 17.3-6.6 25.5-7.9 20.3-17.4 41.8-29.5 60.0a1.0 1.0-54.2 01-1.4.25c-.34-.26.3-1.4.47-1.8q5.5-20.8 8.9-42.0 8.6-54.1 15.5-109.3z","M893 518.9a.39.3 24.6 01.6-.25q5.9 7.8 13.1 15.2c8.0 8.4 1.4 28.7-5.8 37.1a1.0 1.0 0 01-1.6-.05c-6.0-7.9-5.4-18.7-4.9-28.4.36-8.1-.76-15.7-1.3-23.6z","M869.0 547.1c2.1.36 1.6 6.2 1.5 7.8q-2.5 38.8-9.1 77.1c-3.0 17.7-8.4 41.3-22.0 54.0a.38.3 0 01-.62-.41c14.5-40.4 19-84.2 26.8-126.3q.9-4.8 1.4-10.8.18-1.8 1.9-1.5z","M864.2 682.5q15.0-28.1 25.1-58.5c8.1-24.6 13.6-42.4 20.7-60.3q3.3-8.3 12.0-9.6c1.3-.2 3.6-.75 4.8.21q1.1.93.6 2.3-5.8 15.4-12.0 29.8c-5.7 13.3-14.9 28.6-20.3 40.1-6.1 13-28.0 59.1-31.6 56.6a.21.2 0 01.0-.36q.15-.07.3-.13.1-.04.1-.15z","M1272.9 519.4c.27-.33.3-.75.7-1.0a.32.3 0 01.5.2c-.7 7.2-1.7 14.3-1.6 21.5.13 8.9 2.1 24-5.3 31.1q-.37.3-.73 0c-7.6-7.5-14.2-28.2-6.5-36.9q6.6-7.4 13.0-15.0z","M1312.8 688.0c-4.7-6.0-7.2-10.8-11.7-19.5q-12.3-23.7-21.0-47.5c-4.8-13.3-5.2-26.1-3.8-40.1q1.1-11.5 2.6-19.5 2.7-13.9 9.5-26.7a.17.1 0 01.3.06q7.2 63.1 17.2 120.4 2.4 14.0 7.0 30.5c.22.7.74 1.3.36 2.4a.34.3 0 01-.59.1z","M1296.5 558.5c-.22-2.9-1.4-10.2 2-12.0a.62.6-18.4 01.8.44q6.2 35.6 12.2 71.0c3.8 23 8.7 46.2 16.7 68.1a.29.2 0 01-.47.3c-11.6-10.6-18.0-31.1-20.8-45.9q-7.2-38.5-10.4-81.9z","M1303.5 683.6c-2.8-.66-10.1-13.2-12.1-17.0-8.8-17.2-16.9-34.8-25.8-51.8-5.3-10.2-10.9-20.4-15.3-30.9q-5.8-13.8-11.0-27.8a1.6 1.6 79.5 011.5-2.2c13.0-.16 15.5 7.1 19.6 18.8q9.0 25.3 17.4 50.8 9.6 29.3 23.8 56.8.87 1.6 2.1 3.1.24.2-.12.2z"],"gluteal":["M1045.0 626.1q1.4.61 4.1 4.4.2.39-.19.5c-14.4 4.1-26.1 7.4-38.1 15.7q-15.3 10.7-30.5 21.6a.55.5 74.9 01-.86-.5c1.1-13.1 10.3-35.2 20.4-45.0 9.1-8.8 34.9-1.1 45.1 3.2z","M1007.9 762.8c-16.9-16.6-29.3-37.6-31.4-61-2.0-22.8 15.6-34.9 32.1-45.7 8.2-5.3 46.5-27.3 54.3-17.6 5.9 7.2 13.3 15.8 15.4 25.2q3.0 13.6 2.4 27.6-.94 22.5-6.2 44.4c-2.4 9.9-2.9 17.1-2.5 26.7.47 14.8-18.5 17.1-29.1 14.0-6.3-1.8-13.7-4.8-21.3-6.2q-7.3-1.3-13.6-7.5z","M1117.9 631.0q-.13-.03-.27-.06-.12-.02-.06-.13 2.5-4.2 7.0-5.9 12.7-4.8 26.1-5.8c12.9-.91 17.1 3.0 23.2 13.0 5.7 9.2 13.3 24.7 13.4 36.0q.01.7-.61.3-16.6-11.7-33.2-23.5c-10.0-7.1-23.7-10.5-35.7-14.0z","M1124.1 776.6c-9.2 2.7-26.7 1.2-28.8-10.8-1.0-6.0.27-14.8-1.3-23.2q-.54-2.9-2.1-9.3c-3.2-12.8-4.0-23.3-5.0-35.2-1.0-12.0-.57-22 1.6-33.1q1.1-5.6 4.1-10.4 8.7-13.5 11.8-16.5c4.9-4.7 15.8.18 21.1 2.1q19.7 7.1 40.1 21.4c9.5 6.7 19.2 14.3 22.9 25.1 4.8 14.3-.65 33.8-7.4 46.8q-7.7 14.9-21.3 28.9-6.7 6.9-15.2 8.3c-7.0 1.2-13.6 4.0-20.5 6.1z"],"adductors":["M1070.0 785.1c2.9 1.3 1.8 10.4 1.4 13.0q-3.9 33.2-14.6 64.6a.39.3 0 01-.76-.17c.9-7.0 2.3-14.2 2.1-20.9q-.68-30.1-18.7-54.5-.29-.39.1-.49c7.4-1.5 23.5-4.6 30.3-1.5z","M1127.2 787.6c-15.9 21.4-22.3 48.5-16.0 74.8a.47.4-63.2 01-.88.2q-1.9-4.6-3.6-10.2-8.2-27.7-11.6-56.5c-.65-5.7-1.1-11.7 6.8-11.9q13-.19 25.6 2.8a.31.2 41.2 01.1.5q-.12.0-.27.0-.1.0-.17.1z"],"hamstring":["M963.2 741.5a.71.7 31.7 011.1-.28q1.5 1.6 2.4 3.9c4.6 11.4 8.9 22.6 11.0 34.7 3.3 19.1 4.8 38.2 3.1 57.7q-1.6 19.0-2.9 38.1c-.51 7.5-.88 15.7.07 23.1q1.0 8.5 1.3 17.5a.52.5 0 01-.98.2q-1.0-2.0-1.8-4.6-5.1-16.9-7.2-34.4-5.0-41.4-6.8-83.1-1.0-24.7-.07-49.5.06-1.5.64-3.5z","M1030.2 791.5q.17-.36.3-.03c5.2 8.1 9.9 16.1 12.4 25.6 3.1 11.7 5.8 24.3 4.3 36.2q-.5 3.8-3.5 14.0c-10.7 35.8-12.8 74.2-18.5 111.1q-.82 5.4-2.5 10.5-.23.6-.59.0c-4.7-8.0-5.1-25.0-5.3-34.8-.7-43.6 1.9-87.8 6.3-131.2 1.4-13.7 1.9-21.1 7.0-31.5z","M998.8 761.9q14.0 14.1 20.1 33.6c.98 3.1-.78 9.6-.93 12.9q-1.3 27.6-2.3 55.2c-.55 15.3-1.5 30.2-5.1 45.2q-8.6 36.1-22.7 68.7-3.6 8.4-10.1 17.1-.45.6-.41-.14c.11-1.9.82-4.1.99-5.7q2.4-22.7 6.0-45.2c2.8-17.6 4.1-35.9 4.3-52.3.33-36.4-.75-73.3 1.4-109.6.33-5.3 1.0-16.1 4.7-20.2q.33-.36.8-.45 1.9-.37 3.1.88z","M1052.5 855.6a.04.0 0 01.0.01q1.0 9.9 2.1 19.8.33 3.0-2.3 14.1c-3.8 15.8-8.1 31.1-8.9 47.4-.99 21.6-3.1 45.6-9.9 66.3q-1.4 4.5-.87-.2 3.3-25.3 3.7-51.9c.05-3.7-.4-10.3.2-15.5 2.1-19.2 7.3-38.2 11.7-57.0 1.7-7.6 2.9-15.2 4.1-23.0z","M1183.2 947.5c2.5 14.8 4.3 31.1 6.2 46.1q.35 2.7-1.1.39c-14.6-23.6-23.3-52.1-30.5-79.3q-5.0-19.1-5.9-39.0-1.3-30.3-2.4-60.7c-.22-6.0-2.5-15.6-.55-21.5q5.8-17.3 18.9-31.0c10.7-11.2 10.1 46.5 10.1 48.9-.13 41.0-.45 74.1 1.9 110.0.57 8.7 1.8 17.5 3.3 26.1z","M1136.4 791.5q.27-.42.4.03c3.1 6.4 4.8 12.2 5.6 19.8 5.0 45.8 8.0 94.6 7.5 140.7-.13 11.8-.46 26.2-5.1 37.0a.44.4 0 01-.83-.06q-2.5-9.1-3.6-18.4-3.5-27.6-7.3-55.2c-2.4-18-5.4-35.6-11.0-52.2q-4.3-12.8-2.0-26.7c1.7-10.7 3.5-21.6 8.4-31.1q3.5-6.9 7.9-13.8z","M1115.0 856.7c2.0 18.7 7.1 37.4 11.4 55.7 2.2 9.4 3.9 19.5 3.9 30.1q.02 31.7 4.0 63.1.16 1.2-.29.0-2.7-7.1-4.1-14.6c-4.4-22.2-5.7-40.5-6.8-61.2-.24-4.2-1.1-9.6-2.2-13.9q-3.9-16.2-7.7-32.5c-2.0-9.0.08-18.6 1.6-27.6q.07-.38.3-.09.1.19.0.4-.19.2-.15.5z","M1202.6 741.0a.44.4 0 01.7.03c.52.8.9 1.8.95 2.9q.73 15.9.37 31.9-1.1 52.9-7.8 105.4-1.8 14.7-5.9 29.0-1 3.5-1.9 4.9-1.5 2.4-1.3-.37c.58-9.4 1.8-19.1 1.7-28.1-.32-24.5-4.9-49.1-3.9-72.7.69-16.5 2.5-33.5 7.5-49.3q2.9-9.4 6.6-18.6.7-1.8 3.1-5.1z"],"calves":["M982.6 1149.3c-3.0-2.2-3.9-6.2-5.2-11.0-7.1-27.1-7.8-53.1-6.6-82.7q1.0-25.2 9.2-47.4c4.7-12.8 15.3-24.7 23.7-36q.82-1.0.74.2c-1.3 22.8-2.7 45.6-3.1 68.4-.52 30.5-1.5 61.1-.42 91.6.24 6.8-2.7 16.2-10.0 18.3q-4.3 1.2-8.2-1.5z","M983.9 1163.5c7.1-5.5 16.1-.63 17 8.2q4.3 45.0 5.2 90.2c.16 8.2-.8 15.7-2.1 23.6q-.45 2.5-1.4 3.6-.95 1.1-1.2-.33c-5.0-26.7-8.2-53.4-11.8-80.3q-1.6-12.5-3.2-18.7-2.0-8.1-5.5-18.2c-1.0-3 .8-6.2 3.2-8.1z","M1013.6 1150.3c-4.8-2.6-4.6-16.1-4.3-20.7 2.3-36.4 3.4-73.9 1.0-110.4-1.0-15.5.02-31.4.62-47.0q.03-.66.2-.03c2.2 6.4 4.5 12.8 7.3 19.1 5.1 11.1 11.5 22.9 14.8 33.9q2.3 7.7 3.9 16.4 5.3 28.4 5.6 56.0c.2 18.3-7.9 40-22.6 51.7q-3.4 2.7-6.7.92z","M1014.1 1164.3c7-1.8 14.1 2.2 14.1 9.9q.06 29.0-5.6 57.4c-3.8 19.2-6.2 38.2-8.4 57.4a.37.3 0 01-.74-.01q-3.1-43.4-3.5-86.6-.15-14.1.76-28.3c.18-2.8.02-8.9 3.5-9.8z","M1172.9 1149.3c-6.0-4.5-6.9-11.4-6.8-19.4.9-52.6-.49-105.3-3.5-157.9q-.04-.72.4-.16 7.9 10.0 15.4 20.4c9.1 12.6 13.6 28.9 15.7 44.2 4.9 34.7 3.7 72.9-5.9 106.5-1.9 6.8-9.1 10.9-15.3 6.3z","M1144.4 1147.3q-17.1-17.3-20.0-40.8-.89-7.2-.13-19.9 1.1-20.0 4.6-41.3c2.3-14.1 5.8-25.2 12.4-38.6q8.1-16.5 14.3-34.1a.14.1-37.7 01.2.03q1.0 15.7 1.2 31.4c.18 11.6-1.3 24.9-1.5 36.4-.72 34.7 1.2 62.0 2.0 93.1.17 6.3-1.1 26.1-13.2 13.8z","M1173.7 1161.7c6.8-2 14.3 3.2 11.9 10.9-2.2 7.3-4.7 14.4-5.9 21.9-5.0 31.5-8.0 63.1-14.1 94.6a.72.7-61.9 01-1.2.37c-.14-.14-.35-.39-.4-.59q-3.5-13.5-3.1-28.2 1.0-44.6 5.0-87.0c.58-6.1 1.9-10.2 7.8-11.9z","M1154.3 1165a1.5 1.5-84.6 01.9 1.1c.79 4.4 1.4 8.7 1.5 13.4.9 29.1-.47 62.6-2.0 90.2q-.78 13.7-1.3 19.5a.23.2 0 01-.45 0c-2.7-21.2-5.4-41.9-9.6-63.0-3.4-17.0-4.2-34.9-4.6-52.3-.19-8.3 8.9-11.6 15.6-9z"],"ankles":["M998.2 1320.5c-4.6.24-8.1-1.0-8.7-6.2-1.6-13.8-.75-28.8-2.1-42.4q-.39-3.7.24-7.0a.69.6 0 011.2-.28c2.3 3.1 4.2 5.7 5.1 9.6 1.5 6.5 1.9 22.5 9.9 24.0q13.3 2.5 15.9-10.4c.92-4.5 1-12.3 5.0-17.2q.42-.51.4.15c.11 14.3.4 30.8-3.0 44.5-.79 3.1-3.3 4.2-6.5 4.4q-8.7.45-17.4.88z","M1149.5 1319.5c-6.9-.63-6.8-18.0-7.1-23.7q-.73-12.5-.59-25.0.01-.71.4-.15 2.7 3.4 3.2 7.1c1.6 11.2 3.2 25.3 19.7 19.9 4.8-1.5 7.0-18.5 7.8-23.2.79-4.2 2.7-7 5.2-10.1a.56.5 0 01.9.22c1.1 4.6.0 12.3-.37 17.2-.92 10.7-.32 21.4-1.5 32.3q-.7 6.2-7.0 6.1-12.1-.11-20.9-.91z"],"feet":["M962.8 1327.3q-.62-.51-.05-1.0l1.9-1.9q.39-.39.9-.41 25.6-.82 51.2 1 1.3.1 4.4 1.4.46.2.6.64 1.8 3.5 2.8 7.2c2.3 8.3-6.6 7.2-12.2 6.6q-15.3-1.5-30.5-4.5c-8.2-1.6-13.3-3.9-19.3-8.9z","M1154.3 1341.3c-12.4 1.3-13.2-3.8-8.6-13.3 1.8-3.7 12.7-3.6 16.3-3.7q19.4-.63 38.9-.44c2.4.02 3.3 1 4.6 2.7q.32.4-.09.7c-5.4 4.6-10.5 7.1-17.9 8.7q-16.4 3.4-33.1 5.2z"],"hands":["M789.4 726.8c3.9-6.7 9.8-14.6 16.5-20.1a.31.3 0 01.4.35c-4.3 11.0-5.3 21.9-14.0 30.7-5.8 5.9-10.7 9.8-19.0 8.5q-.55-.08-.59-.63c-.24-3.0-.26-7.2 3.1-8.8 4.8-2.2 10.7-5.2 13.5-10.0z","M807.2 745.3c17.6 3.4 2.7 13.5-.73 18.9q-10.0 15.8-21.8 30.3-1.5 1.9-2.5-.58a2.4 2.3-55.4 01-.16-.96q.2-5.2 2.7-9.7c6.9-12.0 13.1-24.5 19.7-36.7q.91-1.7 2.8-1.3z","M819.3 744.8c-7.7-6.0-14.5-12.4-11.8-23.3 3.0-12.8 14.6-20.7 25.1-26.3 9.5-5.1 37.6-.75 37.6 13.6q-.01 16.2-3.6 31.9c-2.3 10.2-4.4 16.4-16.8 16.3-10.7-.13-21.9-5.7-30.3-12.2z","M827.9 758.2a2.0 2.0 26.6 01.9 2.7q-10.4 22.0-19.6 45.0-2.2 5.6-8.2 6.7a1.4 1.4 84.3 01-1.7-1.4q-.1-4.2 1.5-8.3 7.3-18.3 13.8-36.9c.74-2.1 1.5-6.0 2.9-8.9q.26-.5.8-.57 5.0-.64 9.5 1.6z","M841.6 762.3a.76.7-79.1 01.6.8q-4.5 23.1-9.2 45.8c-.73 3.4-2.0 5.7-5.8 5.4q-.52-.04-.61-.56-.74-4.5-.32-7.2 2.8-18.5 5.5-37.1.38-2.6 1.6-8.2.13-.54.6-.44l7.5 1.4z","M854.7 799.5a.78.7 0 01-1.3-.02q-.91-1.7-1.1-4.2-1.6-16.5-1.2-33.2a.84.8 0 01.6-.78l7.0-1.9q.59-.16.5.45-.58 14.7-1.1 29.5c-.14 4.0-1.5 6.8-3.4 10.2z","M1336.3 751.9c-8.7 4.4-29.3 10.2-33.6-3.6q-5.6-18.6-5.8-38.2c-.06-7.5 4.0-11.7 11.0-14.0 8.8-2.9 19.0-5.3 27.5-.35 8.7 5.0 18.3 11.2 22.4 21.0 3.0 7.3 3.3 13.6-1.7 20.0-5.2 6.4-12.4 11.4-19.8 15.2z","M1374.3 737.5c-8.0-8.1-9.6-19.6-13.8-30.7a.22.2 0 01.3-.24q10.3 8.9 17.1 20.7c2.5 4.4 9.0 7.5 13.5 9.7 3.1 1.5 2.9 5.9 2.7 8.7q-.05.5-.57.5c-8.8 1.1-13.4-2.9-19.3-8.8z","M1383.7 795.4c-.59-.21-.96-.17-1.3-.68-8.8-10.3-15.8-21.5-23.4-32.4-2.8-4.0-8.8-7.6-7.4-13.1q.15-.6.7-.84l7.8-3.4q.66-.29 1.1.25 2.3 2.7 4.1 6.4 7.3 15.2 16.8 31.4c2.3 3.9 3.0 7.5 2.3 11.8a.58.5 0 01-.78.4z","M1365.7 812.6c-2.7-.28-6.4-2.6-7.4-5.3q-8.7-21.7-19.8-45.7c-2.1-4.5 6.5-5.1 9.1-5.2 1.8-.03 1.9.71 2.3 2.1q5.7 18.3 15.3 42.1c.74 1.8 4.8 12.4.49 11.9z","M1308.1 759.1l7.4 2.1q.23.0.24.3.75 16.2-.86 32.4-.3 3-1.2 5.4a.79.7 0 01-1.4.12q-3.9-6.5-3.8-13.9.1-13.0-.83-26.1-.05-.57.5-.41z","M1340.0 814.3c-2.7.8-4.9-1.1-5.5-3.7q-5.0-23.4-9.8-47.4a.77.7-10.7 01.6-.9l7.5-1.3q.59-.11.7.47c2.0 8.5 3.2 19.8 4.2 25.7q2.0 12.9 3.1 21.1.34 2.5-.33 5.4a.86.8 88.4 01-.59.6z"],"head":["M1028.1 166.4c1.0 5.0 1.3 9.6 6.4 11.5 13.0 4.9 16.7 15.5 23.5 27.4 1.3 2.4 3.8 3.6 7.4 3.5a910.0 910.0 0 0136.9-.25c6.2.09 9.2-7.5 11.4-12.3 4.3-9.2 10.3-15.8 20.2-18.9.333-.1.6-.287.8-.56 1.9-2.5 3.0-5.4 3.3-8.5l2.3-1.5a.977.9 0 01.9-.08c11.9 5.4-3.3 35.3-8.2 42.4-.761 1.1-2.4 1.0-3.0-.15l-1.2-2.3c-.133-.253-.32-.297-.56-.13-.34.2-.48.6-.42 1.1.86 7.6.75 16.8-2.9 23.3-.173.3.8.041-3.7 4.7-3.3 3.4-74.1 3.7-75.4-1.3a1.4 1.4 0 00-.55-.82c-4.1-2.9-6.0-7.9-6.1-12.3-.03-1.6.18-14.2-.53-14.6-.207-.1-.33-.037-.37.1-.3 1.5-1.1 2.5-2.6 3.1a.951.9 0 01-1.0-.32c-7.2-9.5-12.3-22.1-12.9-33.5-.34-6.0 1.7-9.2 6.4-9.5zm29.9 61.7c.173 14.1 18.9 14.7 19.1-1.3.03-4.0-.38-6.5-4.6-7.3-4.2-.75-11.8-1.4-13.8 2.9-.413.9-.603 2.8-.57 5.7zm31.7-3.3c.36 19.6 18.5 14.8 18.8 5.9.13-3.9 1.3-9.4-2.8-10.7-4.2-1.3-16.1-2.5-15.9 4.8z"],"hair":["M1138.3 168.3q-.49 4.6-3.3 8.5-.31.4-.81.5c-9.9 3.1-15.9 9.6-20.2 18.9-2.2 4.7-5.2 12.3-11.4 12.3q-18.4-.25-36.9.25-5.3.14-7.4-3.5c-6.7-11.9-10.4-22.5-23.5-27.4-5.0-1.9-5.3-6.4-6.4-11.5q-6.6-26.1 4.4-48.8c8.1-16.7 34.6-21.4 51.5-21.0 4.8.11 9.6-.11 14.4.85 18.7 3.8 33.1 8.5 39.3 28.6q6.3 20.8.47 42.3z"]}}};
// muscle group → [view, region, the region's pieces when it covers more than one group]. The drawing's "upper-back" holds
// the lats with teres major (pieces 1, 2, 4, 5) and the muscles over the shoulder blades (0, 3); "gluteal" holds glute
// medius (0, 2) and glute max (1, 3). The deltoid is one cap per view, so the side delts fill both.
const BODY_MAP={ Chest:[["front","chest"]], "Front Delts":[["front","deltoids"]], "Side Delts":[["front","deltoids"],["back","deltoids"]],
  "Rear Delts":[["back","deltoids"]], Lats:[["back","upper-back",[1,2,4,5]]], "Upper Back":[["front","trapezius"],["back","trapezius"],["back","upper-back",[0,3]]],
  "Lower Back":[["back","lower-back"]], Biceps:[["front","biceps"]], Triceps:[["front","triceps"],["back","triceps"]],
  Forearms:[["front","forearm"],["back","forearm"]], Core:[["front","abs"],["front","obliques"]], Quads:[["front","quadriceps"]],
  Hamstrings:[["back","hamstring"]], Glutes:[["back","gluteal",[1,3]]], "Glute Med":[["back","gluteal",[0,2]]],
  Adductors:[["front","adductors"],["back","adductors"]], Calves:[["front","calves"],["back","calves"]], Neck:[["front","neck"],["back","neck"]],
  Back:[["back","upper-back"],["back","trapezius"]], Shoulders:[["front","deltoids"],["back","deltoids"]] };
const BODY_EX={ "Tibialis Raise":[["front","tibialis"]] };   // where the muscle has its own region but no group of its own
const BODY_VB={ front:"40 80 644 1290", back:"764 80 644 1290" };
function bodyMapHTML(name){
  const groups=muscleFor(name).filter(g=>g!=="Other"); if(!groups.length) return "";
  const paint={};   // "view|region|piece" → [colour, main]
  const mark=(spots, col, main)=>(spots||[]).forEach(([v,r,only])=>(BODY[v].r[r]||[]).forEach((_,i)=>{
    if(only && only.indexOf(i)<0) return; const k=v+"|"+r+"|"+i; if(main || !paint[k]) paint[k]=[col, main]; }));
  groups.slice(1).forEach(g=>mark(BODY_MAP[g], MCOLOR[g]||"#888", false));
  mark(BODY_EX[name]||BODY_MAP[groups[0]], MCOLOR[groups[0]]||"#888", true);
  const view=v=>{ let h='<svg class="bm" viewBox="'+BODY_VB[v]+'" aria-hidden="true"><path class="bm-o" d="'+BODY[v].o+'"/>';
    Object.keys(BODY[v].r).forEach(r=>BODY[v].r[r].forEach((d,i)=>{ const p=paint[v+"|"+r+"|"+i];
      h+= p ? '<path d="'+d+'" fill="'+p[0]+'"'+(p[1]?'':' fill-opacity=".42"')+'/>' : '<path class="bm-b" d="'+d+'"/>'; }));
    return h+'</svg>'; };
  return '<div class="bodymap" role="img" aria-label="Muscles worked: '+esc(groups[0])+(groups.length>1?' (main), '+esc(listWords(groups.slice(1))):'')+'">'+view("front")+view("back")+'</div>';
}
// ---- peek: press and hold an exercise (a row in Add or Swap, a workout card's header) for a quick look at how it moves
// without leaving the list: its figure, or its muscle map until it has one. It stays up after you let go; tap anywhere to
// close it, or Details for the full info sheet. A press that moves (a scroll, a swipe) is not a hold. ----
(function(){
  const SEL='.exrow[data-ex], #exlist .group[data-ex] .exhead', SKIP='button, a, input, .favbtn, .inspect, .menubtn';
  const HOLD=420, SLOP=10;
  let tm=0, x0=0, y0=0, held=null, swallowUntil=0, el=null;
  const cancel=()=>{ clearTimeout(tm); tm=0; if(held){ held.classList.remove("peeking"); held=null; } };
  function build(){ el=document.createElement("div"); el.className="peek"; el.hidden=true;
    el.innerHTML='<div class="peek-card" role="dialog" aria-modal="true" aria-labelledby="peekName"><div class="peek-hd"><span class="peek-nm" id="peekName"></span><span class="peek-meta" id="peekMeta"></span></div>'
      +'<div class="exfig" id="peekFig" hidden></div><div id="peekMap"></div><button class="btn tinted wide" id="peekMore" type="button">Details</button></div>';
    document.body.appendChild(el);
    el.addEventListener("click", e=>{ if(Date.now()<swallowUntil) return; if(!e.target.closest(".peek-card")) close(); });
    el.querySelector("#peekMore").onclick=()=>{ const n=el.dataset.ex; close(true); openInfo(n); };
    document.addEventListener("keydown", e=>{ if(e.key==="Escape" && !el.hidden) close(); }); }
  function open(name){ if(!el) build(); el.dataset.ex=name;
    const groups=muscleFor(name).filter(g=>g!=="Other"), r=hScore(name);
    $("peekName").textContent=name;
    $("peekMeta").innerHTML=ICON.starF+r.s+(groups.length?' · '+groups.map(g=>'<span class="mdot" style="background:'+(MCOLOR[g]||"#888")+'"></span>'+esc(g)).join(" "):"");
    const has=FIG.has(name);
    $("peekMap").innerHTML=has?"":bodyMapHTML(name);
    if(has) FIG.show(name,$("peekFig")); else $("peekFig").hidden=true;
    el.hidden=false; requestAnimationFrame(()=>el.classList.add("show"));
    if(navigator.vibrate) try{ navigator.vibrate(8); }catch(e){} }
  function close(toInfo){ if(!el || el.hidden) return; const d3=FIG.stop(); el.classList.remove("show"); el.hidden=true; if(d3&&!toInfo&&!bvOpen) heroBody(); }   // the 3D figure borrowed the avatar: hand it back (the session card on Workout, else the Me card) (Details passes it straight on to the info sheet)
  document.addEventListener("pointerdown", e=>{ if(e.button>0) return; const t=e.target.closest(SEL); if(!t || e.target.closest(SKIP)) return;
    const row=t.closest("[data-ex]"); if(!row) return; cancel(); x0=e.clientX; y0=e.clientY; held=t; t.classList.add("peeking");
    tm=setTimeout(()=>{ tm=0; const n=row.dataset.ex; if(held){ held.classList.remove("peeking"); held=null; } swallowUntil=Date.now()+700; open(n); }, HOLD); }, {passive:true});
  document.addEventListener("pointermove", e=>{ if(tm && Math.hypot(e.clientX-x0, e.clientY-y0)>SLOP) cancel(); }, {passive:true});
  document.addEventListener("pointerup", ()=>{ if(tm) cancel(); }, {passive:true});
  document.addEventListener("pointercancel", cancel, {passive:true});
  document.addEventListener("scroll", ()=>{ if(tm) cancel(); }, {passive:true, capture:true});
  // the release after a hold must not also add the exercise or open anything underneath
  document.addEventListener("click", e=>{ if(Date.now()<swallowUntil && !(el && el.contains(e.target))){ e.preventDefault(); e.stopPropagation(); swallowUntil=0; } }, true);
  document.addEventListener("contextmenu", e=>{ const t=e.target.closest(SEL); if(t && !e.target.closest(SKIP)) e.preventDefault(); });
  window.__peek={open, close};
})();
function openInfo(name){
  infoName=name;
  $("infoTitle").textContent=name;
  const eq=equipFor(name), muscles=muscleFor(name).filter(x=>x!=="Other");
  $("infoArea").innerHTML='<span class="eqbadge">'+EQUIP[eq.key]+'<span>'+esc(eq.label)+'</span></span>'
    +(muscles.length?'<span class="eqmus">'+muscles.map(mu=>'<span class="mdot" style="background:'+(MCOLOR[mu]||"#888")+'"></span>'+esc(mu)).join(' · ')+'</span>':'')
    +(muscles.length?'<span class="muskey">Dot colour = muscle group, matched across the app.</span>':'');
  $("infoBody").innerHTML=bodyMapHTML(name);
  FIG.show(name, $("infoFig"));
  const x=explainFor(name);
  const r=hScore(name);
  const diff=difficultyFor(name);
  let dots=""; for(let i=1;i<=5;i++) dots+='<span class="ddot'+(i<=diff?' on':'')+'"></span>';
  $("infoDiff").innerHTML='<span class="dlabel">Difficulty</span><span class="ddots">'+dots+'</span><span class="dtxt">'+DIFF_LABEL[diff]+'</span>';
  $("infoRate").innerHTML='<div class="hlabel">Hypertrophy rating</div>'
    +'<div class="hrow"><span class="hstars">'+starHTML(r.s)+'</span><span class="hnum">'+r.s+'<small> / 5</small></span></div>'
    +'<div class="hwhy">'+esc(r.why)+'</div>'
    +'<div class="hmeta">An evidence-informed guide — weighing loaded stretch, full range of motion and how easily you can add load. Equipment type barely affects growth. Not a precise measurement.</div>';
  $("infoWhy").textContent=x.why;
  let cues=x.cues.slice();
  if(MORE_CUES[name]){ const seen=new Set(cues); MORE_CUES[name].forEach(c=>{ if(!seen.has(c)) cues.push(c); }); }
  $("infoCues").innerHTML=cues.map(c=>'<li>'+esc(c)+'</li>').join('');
  const donts=dontsFor(name);
  $("infoDontsLabel").style.display = donts.length?'':'none';
  $("infoDonts").innerHTML=donts.map(c=>'<li>'+esc(c)+'</li>').join('');
  $("infoDemo").href="https://www.youtube.com/results?search_query="+encodeURIComponent("how to "+name);
  openSheet("Info");
}
$("infoProg").onclick=()=>{ closeSheet("Info"); if(infoName) openChart(infoName); };

// ================= per-exercise progress chart =================
$("exlist").addEventListener("click", e=>{ const a=e.target.closest(".prog"); if(a) openChart(a.dataset.prog); });
$("chartClose").onclick=()=>closeSheet("Chart");
$("scrimChart").onclick=()=>closeSheet("Chart");
function fmtSet(d){ const w=esc(d.w), r=esc(d.r); return (d.w?w+'kg':'')+(d.w&&d.r?' × ':'')+(d.r?r+(d.w?'':' reps'):''); }
function openChart(name){
  $("chartTitle").textContent=name;
  const data=hist[name]||[];
  drawExChart(data);
  const meta=$("chartMeta"), listEl=$("chartList"); meta.innerHTML=""; listEl.innerHTML="";
  if(data.length){
    const hasW=data.some(d=>parseFloat(d.w)>0);
    let best=data[0]; data.forEach(d=>{ const a=hasW?(parseFloat(d.w)||0):(parseFloat(d.r)||0); const bb=hasW?(parseFloat(best.w)||0):(parseFloat(best.r)||0); if(a>bb) best=d; });
    const latest=data[data.length-1];
    meta.innerHTML='<div class="cmeta">'
      +'<div><span class="k">Best</span><span class="v">'+(fmtSet(best)||'—')+'</span></div>'
      +'<div><span class="k">Latest</span><span class="v">'+(fmtSet(latest)||'—')+'</span></div>'
      +'<div><span class="k">Sessions</span><span class="v">'+data.length+'</span></div></div>';
    let rows=''; data.slice(-8).reverse().forEach(d=>{ rows+='<div class="crow"><span>'+esc(new Date(d.d).toLocaleDateString())+'</span><span>'+(fmtSet(d)||'—')+'</span></div>'; });
    listEl.innerHTML='<div class="ed-label">Recent sessions</div>'+rows;
  } else {
    listEl.innerHTML='<p style="color:var(--l3);font-size:var(--t-md);padding:8px 4px;">Log this lift and your top set will plot here over time.</p>';
  }
  openSheet("Chart");
}
function drawExChart(data){
  const c=$("exChart"), ctx=c.getContext("2d"), W=c.width, H=c.height, P=48, l3=_axisColor(); ctx.clearRect(0,0,W,H);
  if(!data.length){ ctx.fillStyle=l3; ctx.font=cfont(W,"label"); ctx.textAlign="center";
    ctx.fillText("No history yet",W/2,H/2); ctx.textAlign="left"; return; }
  const hasW=data.some(d=>parseFloat(d.w)>0);
  const vals=data.map(d=> hasW?(parseFloat(d.w)||0):(parseFloat(d.r)||0));
  const unit=hasW?"kg (top set)":"reps (top set)";
  let mn=Math.min(...vals), mx=Math.max(...vals);
  if(mn===mx){ mn-=1; mx+=1; } const pad=(mx-mn)*0.18; mn-=pad; mx+=pad; if(mn<0)mn=0;
  const n=data.length, gv=[0,1,2].map(g=>mn+(mx-mn)*(g/2));
  ctx.lineWidth=1; ctx.font=cfont(W,"tick");
  const L=Math.max(P, Math.ceil(Math.max(...gv.map(v=>ctx.measureText(Math.round(v)+'').width)))+20);   // tick column + gap
  const x=i=> n<2? W/2 : L+(i/(n-1))*(W-L-20);
  const T=Math.ceil(ctx.measureText(unit).actualBoundingBoxAscent)+40;   // the unit label gets its own band above the top gridline
  const y=v=> H-P-((v-mn)/(mx-mn))*(H-P-T);
  gv.forEach(v=>{ const yy=y(v);
    ctx.strokeStyle="rgba(84,84,88,.4)"; ctx.beginPath(); ctx.moveTo(L,yy); ctx.lineTo(W-20,yy); ctx.stroke();
    ctx.fillStyle=l3; ctx.fillText(Math.round(v)+'', 8, yy+6); });
  const ac=accentHex();
  const grad=ctx.createLinearGradient(0,0,0,H); grad.addColorStop(0,hexAlpha(ac,.35)); grad.addColorStop(1,hexAlpha(ac,0));
  ctx.beginPath(); data.forEach((d,i)=>{ const px=x(i),py=y(vals[i]); i?ctx.lineTo(px,py):ctx.moveTo(px,py); });
  ctx.lineTo(x(n-1),H-P); ctx.lineTo(x(0),H-P); ctx.closePath(); ctx.fillStyle=grad; ctx.fill();
  ctx.strokeStyle=ac; ctx.lineWidth=3.5; ctx.lineJoin="round"; ctx.beginPath();
  data.forEach((d,i)=>{ const px=x(i),py=y(vals[i]); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); ctx.stroke();
  ctx.fillStyle=ac; data.forEach((d,i)=>{ ctx.beginPath(); ctx.arc(x(i),y(vals[i]),5,0,7); ctx.fill(); });
  ctx.fillStyle=l3; ctx.textAlign="right"; ctx.fillText(unit,W-20,26);
  if(n>1){ const md=t=> new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"});
    ctx.textAlign="left"; ctx.fillText(md(data[0].d), L, H-12); ctx.textAlign="right"; ctx.fillText(md(data[n-1].d), W-20, H-12); }
  ctx.textAlign="left";
}

// ===== strength progress — headline overall-strength trend + per-exercise drilldown (detail reuses openChart) =====
// Strength index: one line from all body-weight and free-weight lifts (strengthLift), whatever their loads. In each week the log
// of a lift's best estimated 1RM is the lift's own level + the line + noise; the line is the best fit over the last 26 weeks
// (generalised least squares, start = 100). The level is unknown and may drift: SI_DRIFT a week, and more the longer the lift
// is not trained (SI_BREAK), both as shares of the noise variance. So lifts can join, leave and come back with little effect
// on the line, also in a light week. Chosen by simulation (yalla-notes.md 9b). Machines and cables stay out: their numbers
// belong to the machine.
const SI_KEEP=4, SI_DRIFT=.1, SI_BREAK=.1;   // SI_KEEP: after this many weeks without a lift the page speaks of the past
function solveSym(A,B){ const n=A.length, m=B[0].length;   // A·X = B for a positive definite A; X takes B's place
  for(let i=0;i<n;i++) for(let q=i+1;q<n;q++){ const f=A[q][i]/A[i][i]; if(!f) continue; for(let c=i;c<n;c++) A[q][c]-=f*A[i][c]; for(let c=0;c<m;c++) B[q][c]-=f*B[i][c]; }
  for(let i=n-1;i>=0;i--) for(let c=0;c<m;c++){ let v=B[i][c]; for(let j=i+1;j<n;j++) v-=A[i][j]*B[j][c]; B[i][c]=v/A[i][i]; } return B; }
function strengthWeeks(){   // each lift's weeks and what they say about the line, and the window every line on the page shares
  const now=lgWeek(Date.now()), start=now-25, lifts={}, seen={};
  Object.keys(hist).filter(strengthLift).forEach(name=>{ const m=new Map(); let to=-Infinity;
    (hist[name]||[]).forEach(e=>{ const wk=lgWeek(e.d), v=liftMax(name,e); if(v>0&&wk<=now){ to=Math.max(to,wk); if(wk>=start&&v>(m.get(wk)||0)) m.set(wk,v); } });
    if(isFinite(to)) seen[name]=to;   // the last week with this lift
    if(m.size<2) return;
    const ks=[...m.keys()].sort((a,b)=>a-b), y=ks.map(w=>Math.log(m.get(w))), n=ks.length, drift=[0]; for(let i=1;i<n;i++){ const g=ks[i]-ks[i-1]; drift.push(drift[i-1]+SI_DRIFT*g+SI_BREAK*Math.max(0,g-2)**2); }
    const P=solveSym(ks.map((_,i)=>ks.map((_,j)=>drift[Math.min(i,j)]+(i===j?1:0))), ks.map((_,i)=>ks.map((_,j)=>i===j?1:0))), s=P.map(q=>q.reduce((a,b)=>a+b)), S=s.reduce((a,b)=>a+b);
    lifts[name]={ ks, y, P:P.map((q,i)=>q.map((v,j)=>v-s[i]*s[j]/S)), to }; });   // the weights once the lift's unknown level is taken out
  return { lifts, seen, now, start };
}
// the index of all lifts, or of those that `keep` lets through (one group, one muscle, one lift)
function strengthIndex(keep, W){
  W=W||strengthWeeks();
  const names=Object.keys(W.lifts).filter(n=>!keep||keep(n)); if(!names.length) return null;
  const from=Math.min(...names.map(n=>W.lifts[n].ks[0])), T=W.now-from+1, A=Array.from({length:T},()=>new Float64Array(T)), B=Array.from({length:T},()=>[0]), cnt=new Array(T).fill(0);
  names.forEach(n=>{ const l=W.lifts[n]; l.ks.forEach((w,i)=>{ cnt[w-from]++; l.ks.forEach((v,j)=>{ A[w-from][v-from]+=l.P[i][j]; B[w-from][0]+=l.P[i][j]*l.y[j]; }); }); });
  for(let i=1;i<T;i++){ A[i][i]+=1e-7; A[i-1][i-1]+=1e-7; A[i][i-1]-=1e-7; A[i-1][i]-=1e-7; }   // weeks that no lift ties together: the line stays level
  A[0][0]+=1; const x=solveSym(A,B).map(v=>v[0]);
  const out=cnt.map((n,i)=>({ wk:from+i, idx:100*Math.exp(x[i]-x[0]), n })), end=out[T-1].idx, to=Math.max(...names.map(n=>W.lifts[n].to));
  // Forecast continuation: the latest pending 4-week forecast of each lift in use, from the prediction ledger (the numbers
  // the list shows), averaged on the log scale. A lift without one projects flat. Band = 80% (LG.Z80).
  const use=names.filter(n=>W.now-W.lifts[n].to<=SI_KEEP), fc={}; ledger.forEach(r=>{ if(lgUses(r) && use.includes(r.x) && (!fc[r.x]||r.k>fc[r.x].k)) fc[r.x]=r; });
  let mu=0, sd=0, has=false; use.forEach(n=>{ const r=fc[n]; if(r&&r.st==="pending"){ mu+=r.mu/use.length; sd+=r.sd/use.length; has=true; } });
  return { series:out, weeks:T-1, lifts:names.length, last:to, forecast: has ? { weeks:LG.H, mid:end*Math.exp(mu), lo:end*Math.exp(mu-LG.Z80*sd), hi:end*Math.exp(mu+LG.Z80*sd), pct:(Math.exp(mu)-1)*100 } : null };
}
function drawStrengthIndex(si, prog){
  prog = prog==null ? 1 : prog;
  const c=$("exProgChart"); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  _figFns["exProgChart"]=(p)=>drawStrengthIndex(si,p);
  const s=si.series, vals=s.map(p=>p.idx), n=s.length, f=si.forecast;
  const l3=(getComputedStyle(document.documentElement).getPropertyValue('--l3')||'#888').trim();
  ctx.font=cfont(W,"tick");
  const ac=accentHex(), padL=Math.ceil(ctx.measureText("100").width)+12, padR=14, padT=12, padB=24;
  // y-domain includes the forecast band so the continuation fits
  let lo=Math.min(100,...vals), hi=Math.max(100,...vals);
  if(f){ lo=Math.min(lo,f.lo); hi=Math.max(hi,f.hi); }
  const sp=Math.max(2,hi-lo); lo-=sp*0.12; hi+=sp*0.12;
  // history spans weeks 0..n-1; forecast adds H week-slots on the right, so reserve that fraction
  const fw = f ? f.weeks : 0, span = (n-1) + fw;
  const x=u=> padL + (span<=0?0:(u/span)*(W-padL-padR));   // u in week-slots from the left edge
  const xNow=x(n-1);
  const y=v=> padT + (1-(v-lo)/(hi-lo))*(H-padT-padB);
  // baseline at 100 (each lift's start)
  ctx.strokeStyle=hexAlpha(l3,.5); ctx.setLineDash([4,4]); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(padL,y(100)); ctx.lineTo(W-padR,y(100)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle=l3; ctx.font=cfont(W,"tick"); ctx.textAlign="right"; ctx.fillText("100",padL-4,y(100)+4);
  ctx.save(); ctx.beginPath(); ctx.rect(0,0, padL+prog*(W-padL-padR)+6, H); ctx.clip();   // reveal the plotted line left→right; axes stay (+6 keeps the end dot whole)
  // linear trend line over the history
  const xs=s.map((_,i)=>i), sx=xs.reduce((a,b)=>a+b,0), sy=vals.reduce((a,b)=>a+b,0),
        sxy=xs.reduce((a,xx,i)=>a+xx*vals[i],0), sxx=xs.reduce((a,xx)=>a+xx*xx,0), den=n*sxx-sx*sx;
  if(den){ const m=(n*sxy-sx*sy)/den, b0=(sy-m*sx)/n;
    ctx.strokeStyle=hexAlpha(ac,.35); ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(x(0),y(b0)); ctx.lineTo(x(n-1),y(b0+m*(n-1))); ctx.stroke(); }
  // history index line + fill
  const grad=ctx.createLinearGradient(0,padT,0,H-padB); grad.addColorStop(0,hexAlpha(ac,.28)); grad.addColorStop(1,hexAlpha(ac,0));
  ctx.beginPath(); s.forEach((p,i)=>{ const px=x(i),py=y(p.idx); i?ctx.lineTo(px,py):ctx.moveTo(px,py); });
  ctx.lineTo(xNow,H-padB); ctx.lineTo(x(0),H-padB); ctx.closePath(); ctx.fillStyle=grad; ctx.fill();
  ctx.strokeStyle=ac; ctx.lineWidth=3; ctx.lineJoin="round"; ctx.beginPath();
  s.forEach((p,i)=>{ const px=x(i),py=y(p.idx); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); ctx.stroke();
  // forecast continuation: 80% band fanning from "now" to +H weeks + dashed median line
  if(f){ const xEnd=x(span), yNow=y(vals[n-1]);
    ctx.beginPath(); ctx.moveTo(xNow,yNow); ctx.lineTo(xEnd,y(f.hi)); ctx.lineTo(xEnd,y(f.lo)); ctx.closePath();
    ctx.fillStyle=hexAlpha(ac,.16); ctx.fill();
    ctx.strokeStyle=ac; ctx.lineWidth=2.5; ctx.setLineDash([5,4]); ctx.beginPath(); ctx.moveTo(xNow,yNow); ctx.lineTo(xEnd,y(f.mid)); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(xEnd,y(f.mid),4,0,7); ctx.fillStyle=ac; ctx.fill();
    // faint "now" divider
    ctx.strokeStyle=hexAlpha(l3,.4); ctx.lineWidth=1; ctx.setLineDash([2,3]); ctx.beginPath(); ctx.moveTo(xNow,padT); ctx.lineTo(xNow,H-padB); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.beginPath(); ctx.arc(xNow,y(vals[n-1]),4.5,0,7); ctx.fillStyle=ac; ctx.fill();
  ctx.restore();
  ctx.fillStyle=l3; ctx.font=cfont(W,"label"); ctx.textAlign="left"; ctx.fillText(si.weeks+"w ago",padL,H-6);
  ctx.textAlign="right"; ctx.fillText(f?"+"+f.weeks+"w":"now", W-padR, H-6);
  if(f){ ctx.textAlign="center"; ctx.fillStyle=hexAlpha(l3,.9); ctx.fillText("now", xNow, H-6); }
}
// per-exercise rows for the collapsed detail — history %change vs start, that lift's 4-week forecast (from
// the ledger, so it matches the aggregate line), a sparkline; tap → full chart.
// ===== A2: the detector — pure and read-only over hist =====
// Works in LOG space so a jump up and the matching jump back down are symmetric, and compares e1RM
// rather than raw weight: hist stores only the top set, so 50kg x12 -> 65kg x5 on the same machine is a
// 30% raw jump and is exactly what the app's own "topped the range, add weight" cue asks for.
function _gymMedian(a){ if(!a.length) return 0; const b=a.slice().sort((x,y)=>x-y), m=b.length>>1;
  return b.length%2 ? b[m] : (b[m-1]+b[m])/2; }   // true median: a lower-median would make the detector sign-asymmetric

let _gymCache=null, _gymSig="";
function histSignature(){   // hist has one append and three wholesale reassignments, and no edit/delete path
  let n=0, mx=0; Object.keys(hist).forEach(k=>{ const h=hist[k]||[]; n+=h.length; h.forEach(e=>{ if(e.d>mx) mx=e.d; }); });
  return n+"|"+mx;
}
// Theil-Sen median slope: the outlier-resistant trend of a lift in log space. A rolling-window baseline
// cannot be used here — four weeks at another gym drag the window up, so the detector goes quiet mid-trip
// and then reads the trip HOME as yet another gym. Fitting the whole lift at once removes progression
// while staying immune to a minority block of foreign sessions.
function _gymTrend(pts){
  if(pts.length<4) return null;
  const sl=[];
  for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
    const dt=pts[j].d-pts[i].d; if(dt>0) sl.push((pts[j].lv-pts[i].lv)/dt);
  }
  if(!sl.length) return null;
  const slope=_gymMedian(sl), inter=_gymMedian(pts.map(q=>q.lv-slope*q.d));
  return {slope, inter};
}
function detectGyms(){
  const sig=histSignature(); if(_gymCache && _gymSig===sig) return _gymCache;
  // 1. residual of every entry against its own lift's trend
  const resid={};   // name -> Map(d -> residual in log space)
  Object.keys(hist).forEach(name=>{
    if(!gymVariable(name) && !gymControl(name)) return;
    const pts=[];
    (hist[name]||[]).forEach(e=>{ const r=parseInt(e.r)||0; if(r>0 && r<=20){ const v=e1rm(e.w,e.r); if(v>0) pts.push({d:e.d, lv:Math.log(v)}); } });
    if(pts.length < GYM_BASEN+1) return;
    pts.sort((a,b)=>a.d-b.d);
    const fit=_gymTrend(pts); if(!fit) return;
    const m=new Map(); pts.forEach(q=>m.set(q.d, q.lv-(fit.inter+fit.slope*q.d)));
    resid[name]=m;
  });
  // 2. cluster entries into sessions. he.d is stamped per exercise inside one save, so entries from one
  //    session are milliseconds apart and sessions hours apart. Day-keying would merge a morning home
  //    session with an evening hotel one — the exact case this exists for.
  const flat=[];
  Object.keys(hist).forEach(name=>(hist[name]||[]).forEach(e=>flat.push({name, d:e.d, tv:e.tv})));
  flat.sort((a,b)=>a.d-b.d);
  const sessions=[]; let cur=null;
  flat.forEach(x=>{ if(!cur || x.d-cur.end > GYM_SESSGAP){ cur={start:x.d, end:x.d, items:[]}; sessions.push(cur); }
    cur.end=x.d; cur.items.push(x); });
  // 3. quorum on the in-scope lifts, 4. veto on the controls
  const gate=Math.log(GYM_RATIO), flagged=[];
  sessions.forEach(sess=>{
    const varR=[], ctlR=[];
    sess.items.forEach(x=>{ const m=resid[x.name]; if(!m||!m.has(x.d)) return;
      (gymVariable(x.name)?varR:ctlR).push(m.get(x.d)); });
    const up=varR.filter(x=>x>=gate).length, dn=varR.filter(x=>x<=-gate).length;
    const tv=sess.items.some(x=>x.tv);
    const quorum = tv ? 1 : GYM_QUORUM;   // a travel-tagged session is already known to be somewhere else
    let dir=0; if(up>=quorum && up>dn) dir=1; else if(dn>=quorum && dn>up) dir=-1;
    if(!dir) return;
    // the free weights are the control: a barbell weighs the same everywhere, so if THEY moved too this
    // is a deload or a bad day, not a different building. No controls at all → leave it unclassified.
    if(!ctlR.length) return;
    if(Math.abs(_gymMedian(ctlR)) >= GYM_CTRL) return;
    flagged.push({start:sess.start, end:sess.end, dir, mag:Math.abs(_gymMedian(varR.filter(x=>dir>0?x>0:x<0))), tv});
  });
  // 5. group flagged sessions by direction and rough size, so repeat visits to one second gym land in a
  //    single cluster rather than "Gym 2, Gym 3, Gym 4"
  const clusters=[];
  flagged.forEach(f=>{
    const hit=clusters.find(c=>c.dir===f.dir && Math.abs(c.mag-f.mag) < 0.35);
    if(hit){ hit.sessions.push(f); hit.mag=(hit.mag*(hit.sessions.length-1)+f.mag)/hit.sessions.length; }
    else clusters.push({dir:f.dir, mag:f.mag, tv:f.tv, sessions:[f]});
  });
  clusters.forEach((c,i)=>{ c.id=i+1; c.pct=Math.round((Math.exp(c.mag)-1)*100);
    c.name = c.tv ? "Travel gym" : ("Gym "+(i+2)); });
  _gymSig=sig; _gymCache={clusters, flagged, sessions:sessions.length};
  return _gymCache;
}
// which cluster a timestamp belongs to (0 = the primary gym)
function gymAt(ts){
  const r=detectGyms();
  for(const c of r.clusters) for(const sess of c.sessions)
    if(ts>=sess.start-1000 && ts<=sess.end+1000) return c.id;
  return 0;
}
// ===== A4: the entries comparable for progress modelling =====
// All-or-nothing per lift: never applied when filtering would push a lift below the sample gates in
// exerciseProgress — a lift must not DISAPPEAR from the By-exercise list because we split its gyms.
function histModel(name){
  const h=hist[name]||[];
  if(!settings.gymSplit || !gymVariable(name)) return h;   // free weights read the same everywhere
  const keep=h.filter(e=>!gymOf(e) && !gymAt(e.d));
  return (keep.length>=3 && (h.length-keep.length)>=2) ? keep : h;
}
// ===== A6: propose, then confirm. The ask was for automatic DETECTION, not automatic relabelling of
// logged progress — so the split stays off until the lifter says yes, and nothing logged ever changes.
function renderGymCard(){
  const box=$("gymCard"); if(!box) return;
  if(settings.gymSplit || settings.gymDismissed){ box.style.display="none"; box.innerHTML=""; return; }
  let r; try{ r=detectGyms(); }catch(e){ box.style.display="none"; return; }
  const cl=(r&&r.clusters)||[];
  if(!cl.length){ box.style.display="none"; box.innerHTML=""; return; }
  const nSess=cl.reduce((a,c)=>a+c.sessions.length,0), top=cl[0];
  const when=cl.flatMap(c=>c.sessions).map(x=>new Date(x.start).toLocaleDateString(undefined,{month:"long"}));
  const months=[...new Set(when)];
  const monthTxt = months.length===1 ? months[0] : months.slice(0,-1).join(", ")+" and "+months[months.length-1];
  box.style.display="";
  box.innerHTML='<div class="insight v-more"><div class="ititle">These numbers look like a different gym.</div>'
    +'<div class="itext">'+nSess+' session'+(nSess>1?'s':'')+' in '+esc(monthTxt)+' ran about '+Math.abs(top.pct)
    +'% '+(top.dir>0?'heavier':'lighter')+' on machines and cables, while your free-weight lifts stayed put. '
    +'If that was a different gym, I\'ll keep its numbers out of those machines\' trends so the comparison is '
    +'like-for-like. <b>Your logged sets don\'t change.</b></div>'
    +'<div class="row" style="margin-top:12px; gap:8px;">'
    +'<button class="btn sm" id="gymYes">Yes, different gym</button>'
    +'<button class="btn tinted sm" id="gymNo">Not now</button></div></div>';
  $("gymYes").onclick=async()=>{ settings.gymSplit=1;
    settings.gyms=cl.map(c=>({id:c.id, name:c.name, pct:c.pct, anchors:c.sessions.map(x=>x.start)}));
    await sset("settings",settings); renderDash();
    toast("Got it — those sessions are out of the machines' trends now."); };
  $("gymNo").onclick=async()=>{ settings.gymDismissed=1; await sset("settings",settings); renderGymCard(); };
}
function exerciseProgress(W){
  W=W||strengthWeeks();
  const fc={}; if(typeof ledger!=="undefined") ledger.forEach(r=>{ if(lgUses(r) && (!fc[r.x]||r.k>fc[r.x].k)) fc[r.x]=r; });
  const out=[];
  Object.keys(hist).forEach(name=>{
    const own=W.lifts[name]?strengthIndex(n=>n===name,W):null;
    let series, pct, last, lift=false;
    if(own){ series=own.series.filter(p=>p.wk<=own.last).map(p=>p.idx); pct=series[series.length-1]-100; last=Math.max(...hist[name].map(e=>+e.d||0)); }   // in the trend: its own line
    else { const es=histModel(name).slice().sort((a,b)=>a.d-b.d);
      if(es.length<3) return;                                   // need a little history to call a trend
      lift=strengthLift(name) && es.some(e=>liftLoad(name,e)>0); const loaded=es.some(e=>(parseFloat(e.w)||0)>0);   // weighted → e1RM, unweighted or timed → reps/secs
      const pts=[]; es.forEach(e=>{ const v=lift?liftMax(name,e):loaded?e1rm(e.w,e.r):(parseInt(e.r)||0); if(v>0) pts.push({d:e.d, v}); });
      if(pts.length<3) return;
      if((pts[pts.length-1].d - pts[0].d) < 12*86400000) return;   // need ~2 weeks of separation for a trend
      series=pts.map(p=>p.v); const k=Math.min(3, Math.floor(series.length/2)), base=Math.max(...series.slice(0,k)), recent=Math.max(...series.slice(-k));
      if(!(base>0)) return;
      pct=(recent/base-1)*100; last=pts[pts.length-1].d; }
    const counts=!!own, old=!own&&lift, at=Math.round(pct*10)/10, state = at>=1 ? "grow" : at<=-1 ? "shrink" : "hold";
    const fr=fc[name], fpct=(fr&&fr.st==="pending") ? (Math.exp(fr.mu)-1)*100 : null;
    out.push({ name, series, pct, state, fpct:counts?fpct:null, counts, old, last, g:muscleFor(name)[0]||"Other" });
  });
  return out.sort((a,b)=> b.last-a.last);                     // most recently trained first
}
function sparkline(series, col){
  const n=series.length; if(n<2) return "";
  const mn=Math.min(...series), mx=Math.max(...series), sp=(mx-mn)||1, W=64, H=20;
  const pts=series.map((v,i)=>(i/(n-1)*W).toFixed(1)+","+(H-((v-mn)/sp)*H).toFixed(1)).join(" ");
  return '<svg class="spark" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" preserveAspectRatio="none" aria-hidden="true">'
    +'<polyline points="'+pts+'" fill="none" stroke="'+col+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
if($("exProgList")) $("exProgList").addEventListener("click", e=>{ const b=e.target.closest(".exprow"); if(b) openChart(b.dataset.ex); });

// ================= other training (external + activities) =================
const MUSCLE_TARGETS={
  Push:["Chest","Front Delts","Side Delts","Triceps"], Pull:["Back","Rear Delts","Biceps"],
  Upper:["Chest","Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps"],
  Lower:["Quads","Hamstrings","Glutes","Calves"],
  "Full body":["Chest","Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"],
  Chest:["Chest"], Back:["Back"], Shoulders:["Front Delts","Side Delts","Rear Delts"], Arms:["Biceps","Triceps"],
  Legs:["Quads","Hamstrings","Glutes","Calves"], Core:["Core"] };
const INTENS={ low:0.75, med:1.0, high:1.3 }, INTLBL={ low:"low", med:"medium", high:"high" };
// cat: "cardio" (steady endurance — full weekly-minutes credit, pace/zone trends) vs "activity" (mixed sport).
// cf  = cardio fraction: how much a minute counts toward the weekly cardio goal (how aerobic it is).
// mf  = muscle fraction: how much of its estimated load feeds the muscle-balance radar (strength-y sports only).
// Each sport's numbers are evidence-grounded (see evidence.json + EVIDENCE.md):
//   • cf / rate (how aerobic) ← MET from the Compendium of Physical Activities (`compendium24`).
//     rate ≈ MET/12 (capped ~0.95) — a per-minute metabolic-load proxy, in the same band as the legacy values.
//   • muscles / mf (which muscles, how much) ← per-sport EMG / activation studies.
//   • src:{met,emg} keys resolve to those studies; the Cardio sheet shows them under the picked sport.
const ACTIVITIES=[
  // — Cardio (steady endurance — full weekly-minutes credit) —
  {n:"Running",     cat:"cardio",   cf:1,    muscles:["Quads","Hamstrings","Calves","Glutes"], run:true, k:7, met:9.8, src:{met:"compendium24", emg:"runEMG"}},
  {n:"Cycling",     cat:"cardio",   cf:1,    muscles:["Quads","Glutes","Calves"], rate:0.5, met:7.5, src:{met:"compendium24", emg:"cycleEMG"}},
  {n:"Swimming",    cat:"cardio",   cf:1,    muscles:["Back","Shoulders","Chest","Core"], rate:0.8, met:8.3, src:{met:"compendium24", emg:"swimEMG"}},
  {n:"Rowing",      cat:"cardio",   cf:1,    muscles:["Back","Quads","Glutes","Biceps"], rate:0.8, met:7.0, src:{met:"compendium24", emg:"rowEMG"}},
  {n:"Hiking",      cat:"cardio",   cf:1,    muscles:["Quads","Glutes","Calves"], rate:0.45, met:6.0, src:{met:"compendium24", emg:"hikeEMG"}},
  {n:"Walking",     cat:"cardio",   cf:1,    muscles:["Quads","Glutes","Hamstrings","Calves"], run:true, k:6, met:5.0, src:{met:"compendium24", emg:"walkSyn"}},
  {n:"Elliptical",  cat:"cardio",   cf:1,    muscles:["Quads","Hamstrings","Glutes"], rate:0.4, met:5.0, src:{met:"compendium24", emg:"ellipticalEMG"}},
  {n:"Stair Climber",cat:"cardio",  cf:1,    muscles:["Glutes","Quads","Hamstrings","Calves"], rate:0.8, met:9.3, src:{met:"compendium24", emg:"stairEMG"}},
  {n:"Jump Rope",   cat:"cardio",   cf:0.9,  muscles:["Calves","Quads"], rate:0.95, met:11.8, src:{met:"compendium24", emg:"jumpropeEMG"}},
  {n:"Skating",     cat:"cardio",   cf:1,    muscles:["Glutes","Quads"], rate:0.6, met:7.3, src:{met:"compendium24", emg:"skatingEMG"}},
  {n:"XC Skiing",   cat:"cardio",   cf:1,    muscles:["Back","Triceps","Core","Chest"], rate:0.7, met:8.5, src:{met:"compendium24", emg:"xcSkiEMG"}},
  // Ski Erg: Compendium 02082, ski ergometer double poling at slow to moderate speed. Air Bike: the Compendium has no
  // arms-and-legs fan-bike code, so 01200, stationary bicycling general; its EMG source is a linked arm-and-leg machine.
  {n:"Ski Erg",     cat:"cardio",   cf:1,    muscles:["Back","Triceps","Chest","Core"], rate:0.85, met:10.5, src:{met:"compendium24", emg:"skiErgEMG"}},
  {n:"Air Bike",    cat:"cardio",   cf:1,    muscles:["Quads","Hamstrings","Calves","Shoulders","Biceps","Triceps"], rate:0.55, met:6.8, src:{met:"compendium24", emg:"airBikeEMG"}},
  // — Activity (mixed sport): partial cardio credit by how aerobic it is; strength-y ones (mf) add a little to the radar —
  {n:"Boxing",      cat:"activity", cf:0.8,  mf:0.15, muscles:["Shoulders","Core","Back"], rate:0.9, met:9.0, src:{met:"compendium24", emg:"boxEMG"}},
  {n:"MMA",         cat:"activity", cf:0.8,  mf:0.2,  muscles:["Shoulders","Core","Back","Quads"], rate:1.0, met:10.3, src:{met:"compendium24", emg:"mmaEMG"}},
  {n:"Grappling",   cat:"activity", cf:0.7,  mf:0.2,  muscles:["Biceps","Back","Core"], rate:0.5, met:6.0, src:{met:"compendium24", emg:"judoEMG"}},
  {n:"Football",    cat:"activity", cf:0.8,  muscles:["Quads","Hamstrings","Calves"], rate:0.6, met:7.0, src:{met:"compendium24", emg:"soccerEMG"}},
  {n:"Basketball",  cat:"activity", cf:0.7,  muscles:["Quads","Calves","Shoulders"], rate:0.6, met:6.5, src:{met:"compendium24", emg:"bballEMG"}},
  {n:"Tennis",      cat:"activity", cf:0.6,  muscles:["Shoulders","Quads","Core"], rate:0.6, met:7.3, src:{met:"compendium24", emg:"tennisEMG"}},
  {n:"Padel",       cat:"activity", cf:0.7,  muscles:["Quads","Glutes","Calves","Shoulders"], rate:0.5, met:6.0, src:{met:"padelDemand", emg:"padelDemand"}},
  {n:"Squash",      cat:"activity", cf:0.85, muscles:["Quads","Glutes","Calves","Core"], rate:0.8, met:9.5, src:{met:"compendium24", emg:"racketDemand"}},
  {n:"Badminton",   cat:"activity", cf:0.7,  muscles:["Quads","Glutes","Calves","Hamstrings"], rate:0.6, met:7.0, src:{met:"compendium24", emg:"badmintonEMG"}},
  {n:"Volleyball",  cat:"activity", cf:0.55, muscles:["Quads","Glutes","Calves","Shoulders"], rate:0.5, met:6.0, src:{met:"compendium24", emg:"volleyballEMG"}},
  {n:"Table Tennis",cat:"activity", cf:0.45, muscles:["Quads","Calves","Core"], rate:0.35, met:4.0, src:{met:"compendium24", emg:"ttEMG"}},
  {n:"CrossFit",    cat:"activity", cf:0.8,  mf:0.35, muscles:["Quads","Glutes","Back","Core"], rate:0.8, met:9.5, src:{met:"crossfitMet", emg:"kbEMG"}},
  {n:"Kettlebell",  cat:"activity", cf:0.6,  mf:0.4,  muscles:["Glutes","Hamstrings","Back","Core"], rate:0.8, met:9.8, src:{met:"kbVO2", emg:"kbEMG"}},
  {n:"Climbing",    cat:"activity", cf:0.3,  mf:0.4, muscles:["Back","Biceps","Core"], rate:0.7, met:8.0, src:{met:"compendium24", emg:"climbEMG"}},
  {n:"Bouldering",  cat:"activity", cf:0.25, mf:0.4, muscles:["Back","Biceps","Core"], rate:0.6, met:7.0, src:{met:"compendium24", emg:"climbEMG"}},
  {n:"Skiing",      cat:"activity", cf:0.5,  mf:0.15, muscles:["Quads","Core","Glutes","Hamstrings"], rate:0.5, met:6.3, src:{met:"compendium24", emg:"alpineEMG"}},
  {n:"Surfing",     cat:"activity", cf:0.5,  mf:0.1,  muscles:["Back","Shoulders","Chest","Core"], rate:0.4, met:5.0, src:{met:"compendium24", emg:"surfEMG"}},
  {n:"Kayak / SUP", cat:"activity", cf:0.85, mf:0.12, muscles:["Back","Core","Shoulders"], rate:0.45, met:5.5, src:{met:"compendium24", emg:"kayakEMG"}},
  {n:"Dancing",     cat:"activity", cf:0.7,  muscles:["Quads","Hamstrings","Calves","Glutes"], rate:0.4, met:4.5, src:{met:"compendium24", emg:"danceEMG"}},
  {n:"Golf",        cat:"activity", cf:0.4,  muscles:["Core","Back","Glutes"], rate:0.35, met:4.3, src:{met:"compendium24", emg:"golfEMG"}},
  {n:"Pilates",     cat:"activity", cf:0.15, mf:0.15, muscles:["Core"], rate:0.3, met:3.7, src:{met:"pilatesMet", emg:"pilatesEMG"}},
  {n:"Yoga",        cat:"activity", cf:0.15, mf:0.1, muscles:["Core"], rate:0.3, met:3.0, src:{met:"compendium24", emg:"yogaEMG"}}
];
function actsInCat(cat){ return ACTIVITIES.filter(a=>(a.cat||"cardio")===cat); }
function cardioFracOf(e){ if(e.cf!=null) return e.cf; const a=actByName(e.name); return a&&a.cf!=null?a.cf:1; }
let otherMuscleSel=null;
function meanTargetVol(muscles){
  const set=new Set(muscles), byDay={};
  Object.keys(hist).forEach(n=>{ if(!set.has(muscleFor(n)[0])) return; (hist[n]||[]).forEach(e=>{ const d=new Date(e.d).toDateString(); byDay[d]=(byDay[d]||0)+effVolume(n,e); }); });
  const vals=Object.values(byDay).filter(v=>v>0);
  if(vals.length) return vals.reduce((a,b)=>a+b,0)/vals.length;
  return 2200*(0.7+0.45*muscles.length);   // no history yet — a labelled estimate
}
function actByName(n){ return ACTIVITIES.find(a=>a.n===n)||ACTIVITIES[0]; }
function parsePace(v){ v=(v||"").trim(); if(!v) return 0; if(v.indexOf(":")>=0){ const a=v.split(":"); return (parseInt(a[0])||0)+(parseInt(a[1])||0)/60; } return parseFloat(v)||0; }
function fmtPace(p){ if(!p||!isFinite(p)) return ""; const m=Math.floor(p), s=Math.round((p-m)*60); return (s===60?(m+1):m)+":"+((s%60)<10?"0":"")+(s%60); }
// ---- "Other training" sheet: now resistance-work-done-elsewhere only (cardio moved to the Workout tab) ----
function curInt(){ const seg=document.querySelector('.otherint[data-int="m"] .s.active'); return seg?seg.dataset.i:"med"; }
function updateOtherPreview(){
  let vol=0, ok=false;
  if(otherMuscleSel){ vol=Math.round(meanTargetVol(MUSCLE_TARGETS[otherMuscleSel])*INTENS[curInt()]); ok=true; }
  $("otherPrev").innerHTML = ok ? '≈ <b>'+vol.toLocaleString()+'</b> kg estimated volume' : '<span style="color:var(--l3)">Pick a muscle group to see the estimate.</span>';
  $("otherLog").classList.toggle("dim", !ok);
  return {vol, ok};
}
function renderOtherChips(){
  const mw=$("otherMuscleChips"); mw.innerHTML="";
  Object.keys(MUSCLE_TARGETS).forEach(k=>{ const c=document.createElement("button"); c.className="chip"+(otherMuscleSel===k?" on":"");
    const col=MCOLOR[MUSCLE_TARGETS[k][0]]||"#888";
    c.innerHTML='<span class="cdot" style="background:'+col+'"></span>'+k;
    c.onclick=()=>{ otherMuscleSel=k; renderOtherChips(); updateOtherPreview(); }; mw.appendChild(c); });
}
function renderOtherLog(){
  const wrap=$("otherLogList"); wrap.innerHTML="";
  const items=extlog.filter(e=>e.kind==="muscle").sort((a,b)=>b.d-a.d).slice(0,8);
  $("otherLogLabel").style.display=items.length?"":"none";
  items.forEach(e=>{
    const row=document.createElement("div"); row.className="planrow exrow";
    const days=Math.round((Date.now()-e.d)/86400000), when=days<=0?"today":days+"d ago";
    const sub=(INTLBL[e.intensity]||"")+" · "+when;
    row.innerHTML='<div class="info"><div class="nm">'+esc(e.name)+'</div><div class="meta">'+esc(sub)+'</div></div>'
      +'<span class="scoretag" style="color:var(--l2)">'+e.vol.toLocaleString()+' kg</span>'
      +'<a class="lnkic rem" title="Delete">'+ICON.trash+'</a>';
    row.querySelector(".rem").onclick=()=>{ confirmAsk("Delete this "+e.name+" entry?","Delete",()=>{ tombAdd(e.d); sset("settings",settings); setExtlog(extlog.filter(x=>x!==e)); sset("extlog",extlog); renderOtherLog(); renderDash(); toast("Deleted"); }); };
    wrap.appendChild(row);
  });
}
function openOther(){ renderOtherChips(); updateOtherPreview(); renderOtherLog(); openSheet("Other"); }
$("meOther").onclick=()=>{ openOther(); };
$("otherClose").onclick=()=>closeSheet("Other");
$("scrimOther").onclick=()=>closeSheet("Other");
document.querySelectorAll(".otherint .s").forEach(s=> s.onclick=()=>{ s.parentElement.querySelectorAll(".s").forEach(x=>x.classList.toggle("active",x===s)); updateOtherPreview(); });
$("otherLog").onclick=()=>{
  const pv=updateOtherPreview(); if(!pv.ok){ toast("Pick a muscle group and an intensity first"); return; }
  const entry={d:Date.now(), kind:"muscle", name:otherMuscleSel, intensity:curInt(), vol:pv.vol, muscles:MUSCLE_TARGETS[otherMuscleSel].slice()};
  extlog.push(entry); sset("extlog",extlog);
  const sr=checkStars(), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr); sset("settings",settings);
  renderOtherLog(); updateOtherPreview(); renderDash(); if($("sheetMus").classList.contains("show")) renderMuscles();
  // one toast: a star or an unlock stands in for "Logged"; a completed figure opens the Star card (a plain week star opens nothing)
  celebrateMoment(Object.assign({ achIds:fresh, shared:cp.star, logged:"Logged "+entry.name+" — "+entry.vol.toLocaleString()+" kg",
    lead:[$("otherLogList").firstElementChild, $("otherLog")] }, sm));   // the new entry's row bursts, where you just tapped
  logStarShare(sr); ringsSharedToast(cp);
};

// ================= cardio (Workout tab → Cardio) =================
// A SEPARATE training axis: logged by minutes + effort zone, never folded into the muscle-volume radar
// (see muscleVolume — kind:"cardio" is skipped there). A kg "load" is still estimated so lifetime totals and
// the achievements keep a rough sense of the work done, but it carries no hypertrophy meaning.
const CZONES=[
  {z:"z1", lbl:"Easy",   sub:"recovery, can chat",    f:0.7, w:0.7},
  {z:"z2", lbl:"Steady", sub:"aerobic base",          f:0.9, w:1.0},
  {z:"z3", lbl:"Tempo",  sub:"comfortably hard",      f:1.1, w:1.3},
  {z:"z4", lbl:"Hard",   sub:"threshold, breathless", f:1.3, w:1.7},
  {z:"z5", lbl:"Max",    sub:"all-out intervals",     f:1.5, w:2.2}
];
let trainMode="strength", cdActSel="Running", cdZone="z2";
let cdRoute=null;   // an imported GPX route awaiting logging: {name, pts, dist, ascent, mins}
let cdCat="cardio"; // which activity category the cardio panel shows: "cardio" | "activity"
function cdAct(){ return actByName(cdActSel); }
function cdZoneDef(){ return CZONES.find(z=>z.z===cdZone)||CZONES[1]; }
function cardioVol(){ const act=cdAct(), bw=bwNow(), f=cdZoneDef().f;
  if(act.run){ const d=parseFloat($("cdDist").value)||0; return Math.round(bw*d*(act.k||7)*f); }
  const m=parseFloat($("cdMin").value)||0; return Math.round(bw*m*(act.rate||0.5)*f); }
function cardioMins(){ const act=cdAct();
  if(act.run){ let t=parseFloat($("cdTime").value)||0; if(!t){ const d=parseFloat($("cdDist").value)||0, p=parsePace($("cdPace").value); if(d&&p) t=d*p; } return Math.round(t); }
  return Math.round(parseFloat($("cdMin").value)||0); }
function cdRunCalc(){
  let d=parseFloat($("cdDist").value)||0, t=parseFloat($("cdTime").value)||0, p=parsePace($("cdPace").value);
  const hasD=d>0, hasT=t>0, hasP=p>0;
  if(hasD&&hasT&&!hasP) $("cdPace").value=fmtPace(t/d);
  else if(hasD&&hasP&&!hasT) $("cdTime").value=round1(d*p);
  else if(hasT&&hasP&&!hasD) $("cdDist").value=round1(t/p);
  updateCardioPreview();
}
function updateCardioPreview(){
  const act=cdAct(), mins=cardioMins(), z=cdZoneDef();
  const dist = cdRoute ? cdRoute.dist : (act.run ? (parseFloat($("cdDist").value)||0) : 0);
  const ok = cdRoute ? cdRoute.dist>0 : (act.run ? (dist>0 || mins>0) : mins>0);
  let html;
  if(ok){ const bits=[]; if(mins) bits.push('<b>'+mins+' min</b>'); if(dist) bits.push('<b>'+round1(dist)+' km</b>');
    bits.push(z.lbl+' · Z'+z.z.slice(1)); html=bits.join(' · ');
  } else html='<span style="color:var(--l3)">Add a duration'+(act.run?' or distance':'')+', or import a route, to log it.</span>';
  $("cdPrev").innerHTML=html;
  $("cdLog").classList.toggle("dim", !ok);
  return {ok, mins, dist};
}
// "Why these numbers" for the picked sport: the MET source (how aerobic) and, where we have it, the EMG
// source (which muscles). Both link to the DOI. Sports without a `src` (e.g. Boxing) simply show nothing.
function renderActCite(){
  const el=$("cdCite"); if(!el) return;
  const act=cdAct(), src=act.src||{};
  const link=(k,label)=>{ const u=studyUrl(k), c=shortCite(k); if(!c) return "";
    const inner=esc(label)+' <span style="opacity:.7">'+esc(c)+'</span>';
    return u ? '<a class="srclink" href="'+u+'" target="_blank" rel="noopener">'+inner+' <span class="srcarrow">↗</span></a>' : inner; };
  const parts=[];
  if(src.met) parts.push('<div>'+(act.met?'<b>~'+act.met+' MET</b> · ':'')+link(src.met,"cardio cost:")+'</div>');
  if(src.emg && src.emg!==src.met) parts.push('<div>'+link(src.emg,"muscles:")+'</div>');
  if(!parts.length){ el.style.display="none"; el.innerHTML=""; return; }
  el.innerHTML='<div class="actcitehd">Why these numbers</div>'+parts.join("");
  el.style.display="";
}
function renderCardioChips(){
  const aw=$("cdActChips"); aw.innerHTML="";
  actsInCat(cdCat).forEach(a=>{ const c=document.createElement("button"); c.className="chip"+(cdActSel===a.n?" on":""); c.textContent=a.n;
    c.onclick=()=>{ cdActSel=a.n; renderCardioChips(); $("cdRun").style.display=a.run?"":"none"; $("cdDur").style.display=a.run?"none":""; updateCardioPreview(); renderActCite(); }; aw.appendChild(c); });
  const act=cdAct(); $("cdRun").style.display=act.run?"":"none"; $("cdDur").style.display=act.run?"none":"";
  // GPX routes only make sense for distance cardio; intro copy reflects the category
  const imp=$("cdImport"); if(imp) imp.style.display = cdCat==="cardio" ? "" : "none";
  if(cdCat!=="cardio" && cdRoute) clearCardioRoute();
  const intro=$("cdIntro"); if(intro) intro.innerHTML = cdCat==="cardio"
    ? "Tracked by minutes and effort zone, apart from your muscle balance."
    : "Counts toward cardio by how aerobic it is. Climbing and martial arts add some muscle work.";
  const zw=$("cdZoneChips"); zw.innerHTML="";
  CZONES.forEach(z=>{ const c=document.createElement("button"); c.className="chip"+(cdZone===z.z?" on":"");
    c.innerHTML=z.lbl+' <small class="chipsub">'+z.sub+'</small>';
    c.onclick=()=>{ cdZone=z.z; renderCardioChips(); updateCardioPreview(); }; zw.appendChild(c); });
}
function renderCardioLog(){
  const wrap=$("cdLogList"); if(!wrap) return; wrap.innerHTML="";
  const items=extlog.filter(e=>e.kind==="cardio"||e.kind==="activity").sort((a,b)=>b.d-a.d).slice(0,8);
  $("cdLogLabel").style.display=items.length?"":"none";
  items.forEach(e=>{
    const row=document.createElement("div"); row.className="planrow exrow";
    const days=Math.round((Date.now()-e.d)/86400000), when=days<=0?"today":days+"d ago";
    const z=CZONES.find(z=>z.z===e.zone);
    const parts=[]; if(e.dist) parts.push(e.dist+"km"); if(e.ascent) parts.push("↑"+e.ascent+"m"); if(e.mins) parts.push(e.mins+"min");
    parts.push(z?z.lbl:(INTLBL[e.intensity]||"")); parts.push(when);
    const thumb = e.route ? '<canvas class="rthumb" width="120" height="76" style="width:44px;height:28px;flex:0 0 auto;margin-right:10px;border-radius:5px;background:var(--sep);"></canvas>' : '';
    const title = esc(e.routeName || e.name) + (e.routeName ? ' <span style="color:var(--l3);font-weight:400;">· '+esc(e.name)+'</span>' : '');
    row.innerHTML=thumb+'<div class="info"><div class="nm">'+title+'</div><div class="meta">'+esc(parts.filter(Boolean).join(" · "))+'</div></div>'
      +'<a class="lnkic rem" title="Delete">'+ICON.trash+'</a>';
    if(e.route){ const cv=row.querySelector(".rthumb"); if(cv) drawRoutePolyline(cv, e.route); }
    row.querySelector(".rem").onclick=()=>{ confirmAsk("Delete this "+(e.routeName||e.name)+" entry?","Delete",()=>{ tombAdd(e.d); sset("settings",settings); setExtlog(extlog.filter(x=>x!==e)); sset("extlog",extlog); renderCardioLog(); renderDash(); toast("Deleted"); }); };
    wrap.appendChild(row);
  });
}
function renderCardio(){ renderCardioChips(); updateCardioPreview(); renderActCite(); renderCardioLog(); }
function setTrainMode(m){ trainMode=m;
  const strength = m==="strength";
  if(strength && cdWatch) clearWatch();
  $("strengthWrap").style.display = strength ? "" : "none";
  $("cardioPanel").style.display  = strength ? "none" : "";
  renderWkHeader();
  if(!strength){ cdCat = (m==="activity") ? "activity" : "cardio";
    if(!actsInCat(cdCat).some(a=>a.n===cdActSel)) cdActSel=actsInCat(cdCat)[0].n;   // keep the picked activity valid for the category
    renderCardio();
  }
}
["cdDist","cdTime","cdPace"].forEach(id=> $(id).addEventListener("input", cdRunCalc));
$("cdMin").addEventListener("input", updateCardioPreview);
$("cdLog").onclick=()=>{
  const pv=updateCardioPreview(); if(!pv.ok){ toast("Add a duration or distance, or import a route, first"); return; }
  const act=cdAct(); let mins=pv.mins; const dist = cdRoute ? cdRoute.dist : pv.dist;
  if(cdRoute && !mins) mins=cdRoute.mins||0;
  let d0 = cdWatch && cdWatch.start ? cdWatch.start : Date.now(); while((settings.extlogTomb||[]).indexOf(d0)>=0) d0++;   // a deleted entry's time is a tombstone
  const entry={ d: d0, kind:"cardio", name:act.n, cat:act.cat||"cardio", zone:cdZone, mins, vol:cardioVol(), muscles:act.muscles.slice(), src: cdRoute?"gpx": cdWatch?"watch":"manual" };
  entry.cf = act.cf!=null ? act.cf : 1;                       // cardio-credit fraction (frozen at log time)
  if(act.mf && entry.vol) entry.mvol = Math.round(entry.vol*act.mf);   // partial muscle-volume for strength-y activities (feeds the radar)
  if(dist){ entry.dist=round1(dist); if(mins) entry.pace=round1(mins/dist); }
  if(cdRoute){ if(cdRoute.ascent) entry.ascent=cdRoute.ascent; entry.route=decimatePts(cdRoute.pts,80); if(cdRoute.name) entry.routeName=cdRoute.name; }
  if(cdWatch){ if(cdWatch.key) entry.hk=cdWatch.key;   // the Watch workout's start minute: a second import of it is skipped
    if(!entry.dist && cdWatch.km){ entry.dist=cdWatch.km; if(mins) entry.pace=round1(mins/cdWatch.km); } }   // a ride's distance, which the form has no field for
  const hr=parseFloat($("cdHr").value)||0; if(hr) entry.avgHr=Math.round(hr);
  const rpe=parseFloat($("cdRpe").value)||0; if(rpe) entry.rpe=Math.min(10,Math.max(1,Math.round(rpe)));
  extlog.push(entry); sset("extlog",extlog);
  const sr=checkStars(), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr); sset("settings",settings);
  ["cdDist","cdTime","cdPace","cdMin","cdHr","cdRpe"].forEach(id=>{ $(id).value=""; });
  clearCardioRoute(); clearWatch();
  renderCardioLog(); updateCardioPreview(); renderDash();
  cloudTouchWorkout();
  // one toast: a star or an unlock stands in for "Logged"; a completed figure opens the Star card (a plain week star opens nothing)
  celebrateMoment(Object.assign({ achIds:fresh, shared:cp.star, logged:"Logged "+(entry.routeName||entry.name)+(mins?" — "+mins+" min":"")+(dist?" · "+round1(dist)+" km":""),
    lead:[$("cdLogList") && $("cdLogList").firstElementChild, $("cdLog")] }, sm));   // the new entry's row bursts, where you just tapped
  logStarShare(sr); ringsSharedToast(cp);
};

// ===== GPX route import — free, fully client-side. Works with exports from Strava, Komoot, Garmin,
// Maeander, etc. Parses the track, measures distance/ascent locally, and prefills a cardio log. =====
function _gpxNum(s){ const n=parseFloat(s); return isFinite(n)?n:null; }
function round5(x){ return Math.round(x*1e5)/1e5; }
function haversineKm(a,b){ const R=6371, dLat=(b.lat-a.lat)*Math.PI/180, dLon=(b.lon-a.lon)*Math.PI/180,
  la=a.lat*Math.PI/180, lb=b.lat*Math.PI/180;
  const h=Math.sin(dLat/2)**2 + Math.cos(la)*Math.cos(lb)*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h))); }
function parseGpx(text){
  let doc; try{ doc=new DOMParser().parseFromString(text,"application/xml"); }catch(e){ return null; }
  if(!doc || doc.getElementsByTagName("parsererror").length) return null;
  let nodes=[].slice.call(doc.getElementsByTagName("trkpt"));
  if(!nodes.length) nodes=[].slice.call(doc.getElementsByTagName("rtept"));
  if(!nodes.length) nodes=[].slice.call(doc.getElementsByTagName("wpt"));
  const pts=[]; nodes.forEach(n=>{ const lat=_gpxNum(n.getAttribute("lat")), lon=_gpxNum(n.getAttribute("lon")); if(lat==null||lon==null) return;
    const eleEl=n.getElementsByTagName("ele")[0], tEl=n.getElementsByTagName("time")[0];
    pts.push({lat, lon, ele: eleEl?_gpxNum(eleEl.textContent):null, t: tEl?Date.parse(tEl.textContent):null}); });
  if(pts.length<2) return null;
  let name=""; const nm=doc.getElementsByTagName("name")[0]; if(nm) name=(nm.textContent||"").trim().slice(0,60);
  let dist=0; for(let i=1;i<pts.length;i++) dist+=haversineKm(pts[i-1],pts[i]);
  // ascent: only count cumulative rises ≥3 m to cut GPS elevation noise
  let ascent=0, ref=null;
  pts.forEach(p=>{ if(p.ele==null) return; if(ref==null){ ref=p.ele; return; } const d=p.ele-ref; if(d>=3){ ascent+=d; ref=p.ele; } else if(d<0){ ref=p.ele; } });
  const ts=pts.map(p=>p.t).filter(t=>t&&isFinite(t)); let mins=0; if(ts.length>=2) mins=Math.max(0,Math.round((Math.max.apply(null,ts)-Math.min.apply(null,ts))/60000));
  return { name, pts, dist: round1(dist), ascent: Math.round(ascent), mins };
}
// decimate to ≤max points for compact storage/sync; returns [[lat,lon],…]
function decimatePts(pts, max){ max=max||80; if(pts.length<=max) return pts.map(p=>[round5(p.lat),round5(p.lon)]);
  const step=(pts.length-1)/(max-1), out=[]; for(let i=0;i<max;i++){ const p=pts[Math.round(i*step)]; out.push([round5(p.lat),round5(p.lon)]); } return out; }
function _ll(p){ return Array.isArray(p) ? {lat:p[0], lon:p[1]} : p; }
function drawRoutePolyline(c, pts){ if(!c||!pts||pts.length<2) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const P=pts.map(_ll), lats=P.map(p=>p.lat), lons=P.map(p=>p.lon);
  const minLat=Math.min.apply(null,lats), maxLat=Math.max.apply(null,lats), minLon=Math.min.apply(null,lons), maxLon=Math.max.apply(null,lons);
  const pad=8, w=W-pad*2, h=H-pad*2, midLat=(minLat+maxLat)/2*Math.PI/180;
  const spanX=Math.max(1e-6,(maxLon-minLon)*Math.cos(midLat)), spanY=Math.max(1e-6,(maxLat-minLat)), sc=Math.min(w/spanX, h/spanY);
  const offX=pad+(w-spanX*sc)/2, offY=pad+(h-spanY*sc)/2;
  const X=lon=>offX+(lon-minLon)*Math.cos(midLat)*sc, Y=lat=>offY+(maxLat-lat)*sc;
  ctx.strokeStyle="#9775fa"; ctx.lineWidth=Math.max(2,W/220); ctx.lineJoin="round"; ctx.lineCap="round"; ctx.beginPath();
  P.forEach((p,i)=>{ const x=X(p.lon), y=Y(p.lat); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.stroke();
  const f=P[0], l=P[P.length-1], r=Math.max(3,W/160);
  ctx.fillStyle="#51cf66"; ctx.beginPath(); ctx.arc(X(f.lon),Y(f.lat),r,0,7); ctx.fill();
  ctx.fillStyle="#fa5252"; ctx.beginPath(); ctx.arc(X(l.lon),Y(l.lat),r,0,7); ctx.fill();
}
function renderCardioRoutePrev(){
  const box=$("cdRoutePrev"); if(!box) return;
  if(!cdRoute){ box.style.display="none"; box.innerHTML=""; return; }
  const r=cdRoute; box.style.display="";
  box.innerHTML='<div class="group"><div class="pad">'
    +'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">'
      +'<div class="nm" style="font-weight:600;">'+esc(r.name||"Imported route")+'</div>'
      +'<a class="lnkic" id="cdRouteClear" title="Remove route">'+ICON.trash+'</a></div>'
    +'<canvas id="cdRouteCanvas" width="600" height="200" style="width:100%;height:150px;display:block;margin:8px 0 6px;"></canvas>'
    +'<div class="meta" style="color:var(--l2);font-size:var(--t-sm);"><b>'+round1(r.dist)+' km</b>'+(r.ascent?' · ↑ '+r.ascent+' m':'')+(r.mins?' · '+r.mins+' min':'')+' · pick an activity &amp; zone, then Log</div>'
  +'</div></div>';
  drawRoutePolyline($("cdRouteCanvas"), r.pts);
  $("cdRouteClear").onclick=clearCardioRoute;
}
function setCardioRoute(r){
  cdRoute=r; const act=cdAct();
  if(act.run){ $("cdDist").value=r.dist||""; if(r.mins){ $("cdTime").value=r.mins; if(r.dist) $("cdPace").value=fmtPace(r.mins/r.dist); } }
  else if(r.mins){ $("cdMin").value=r.mins; }
  renderCardioRoutePrev(); updateCardioPreview();
}
function clearCardioRoute(){ cdRoute=null; renderCardioRoutePrev(); updateCardioPreview(); }
if($("cdImport")) $("cdImport").onclick=()=>$("cdGpx").click();
if($("cdGpx")) $("cdGpx").onchange=ev=>{ const file=ev.target.files&&ev.target.files[0]; if(!file) return;
  const fr=new FileReader();
  fr.onload=()=>{ const r=parseGpx(String(fr.result||"")); ev.target.value="";
    if(!r){ toast("Couldn't read that GPX — is it a valid route file?"); return; }
    setCardioRoute(r); toast("Imported "+(r.name||"route")+" — "+round1(r.dist)+" km"); };
  fr.onerror=()=>{ toast("Couldn't read that file"); }; fr.readAsText(file); };

// ===== Apple Watch import. A Shortcut on the iPhone hands over one workout as a single line:
//   https://<yalla>/#watch?type=Running&min=32&km=5.2&hr=148&start=2026-11-09T07:30:00+01:00
// Opened as a link, it fills the Cardio form (for yalla in a browser). The home-screen app can't be opened with
// data by Shortcuts, so there the Shortcut copies the line and the "Apple Watch" button pastes it. Nothing is
// logged until Log cardio is tapped; the entry keeps the workout's own start time, and a workout whose start
// minute is already in the log is skipped. Strength workouts are left out: yalla logs lifting itself.
let cdWatch=null;   // the pending import: {start: ms or 0, key: start minute or 0, km}
const WATCH_TYPES=[[/ski\s*-?erg/,"Ski Erg"],[/air\s*bike|assault\s*bike|echo\s*bike|fan\s*bike/,"Air Bike"],[/table\s*tennis|ping\s*pong|tennis\s*de\s*table|tischtennis/,"Table Tennis"],[/cross\s*country|nordic\s*ski|\bxc\b|ski\s*de\s*fond|langlauf/,"XC Skiing"],
  [/strength|weight|core\s*training|core-training|renforcement|musculation|kraft/,null],[/stair|escalier|treppe/,"Stair Climber"],
  [/run|jog|course|laufen|\blauf/,"Running"],[/cycl|bike|biking|spin|v[ée]lo|radfahr/,"Cycling"],[/swim|natation|schwimm/,"Swimming"],
  [/rowing|\brow\b|aviron|ruder/,"Rowing"],[/hik|randonn|wander/,"Hiking"],[/walk|marche|\bgeh/,"Walking"],[/ellipt|crosstrainer/,"Elliptical"],
  [/jump\s*rope|skipping|corde|seilspring/,"Jump Rope"],[/skat|patin/,"Skating"],[/ski|snowboard/,"Skiing"],[/box/,"Boxing"],[/martial|mma|kampfsport/,"MMA"],
  [/wrestl|grappl|lutte|ringen/,"Grappling"],[/soccer|football|fu(ß|ss)ball/,"Football"],[/basketball/,"Basketball"],[/padel/,"Padel"],[/squash/,"Squash"],
  [/badminton/,"Badminton"],[/tennis|pickleball/,"Tennis"],[/volleyball/,"Volleyball"],[/kettlebell/,"Kettlebell"],
  [/hiit|high\s*intensity|cross\s*training|crossfit|mixed\s*cardio|fractionn|intervall/,"CrossFit"],[/boulder/,"Bouldering"],[/climb|escalade|kletter/,"Climbing"],
  [/surf/,"Surfing"],[/paddl|kayak|\bsup\b|cano[eë]|kanu/,"Kayak / SUP"],[/danc|danse|tanz/,"Dancing"],[/golf/,"Golf"],[/pilates/,"Pilates"],[/yoga/,"Yoga"]];
// Health's workout name → a yalla activity; {strength:true} for lifting; null when nothing matches
function watchActivity(t){
  t=String(t||"").toLowerCase(); if(!t) return null;
  for(const [re,name] of WATCH_TYPES) if(re.test(t)) return name ? (ACTIVITIES.find(a=>a.n===name)||null) : {strength:true};
  return null;
}
// minutes from "32", "32.5", "32,5", "32 min", "1 hr 5 min", "1h 5m" or "0:32:10"
function watchMinutes(v){
  v=String(v||"").trim().toLowerCase(); if(!v) return 0;
  if(/^\d+:\d{1,2}(:\d{1,2})?$/.test(v)){ const p=v.split(":").map(Number); return p.length===3 ? p[0]*60+p[1]+p[2]/60 : p[0]+p[1]/60; }
  let t=0; v.replace(/(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|std|minutes?|mins?|m|seconds?|secs?|s)\b/g, (_,n,u)=>{ n=parseFloat(n.replace(",","."));
    t += /^(h|hr|hrs|hour|hours|std)$/.test(u) ? n*60 : /^s/.test(u) ? n/60 : n; return ""; });
  if(t>0) return t;
  const n=parseFloat(v.replace(",",".")); return isFinite(n)&&n>0 ? n : 0;
}
// the start time: a "+01:00" offset arrives as " 01:00" (URLSearchParams reads + as a space), and a Shortcut may put a
// space between date and time or write the offset as +0100
function watchDate(v){
  v=String(v||"").trim(); if(!v) return NaN;
  return Date.parse(v.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d)/, "$1T$2").replace(/\s+(\d{2}:?\d{2})$/, "+$1")
    .replace(/\s+([+-]\d{2}:?\d{2})$/, "$1").replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
}
// one workout line (a link, or the same text from the clipboard) → {type, min, km, hr, start}, or null
function parseWatchLine(s){
  s=String(s||""); const i=s.search(/watch\?/i); if(i<0) return null;
  // up to the end of its line: a type like "Outdoor Run" may arrive with a plain space (URLSearchParams decodes %20 and +)
  let q; try{ q=new URLSearchParams(s.slice(i+6).split(/[\r\n]/)[0].trim()); }catch(e){ return null; }
  const num=k=>{ const v=parseFloat(String(q.get(k)||"").replace(",",".")); return isFinite(v)&&v>0 ? v : 0; };
  const min=watchMinutes(q.get("min")) || num("sec")/60, km=num("km") || num("mi")*1.609344 || num("m")/1000;
  if(!(min>0) && !(km>0)) return null;
  const st=watchDate(q.get("start"));
  return { type:(q.get("type")||"").trim(), min:Math.round(min), km:km ? round1(km) : 0, hr:Math.round(num("hr")),
    start: isFinite(st) && st<=Date.now()+5*60000 ? st : 0 };
}
// effort zone from average heart rate; null without an age. Max HR from Tanaka (208 − 0.7 × age). With a resting heart
// rate from the last six months the zone comes from the heart-rate reserve (Karvonen 1957): (HR − rest) / (max − rest),
// its edges converted from the %HRmax ones with the ACSM 2011 table (40–59 %HRR = 64–76 %HRmax, 60–89 = 77–95, so
// %HRmax ≈ 0.65 × %HRR + 38): 60/70/80/90 %HRmax become 34/49/65/80 %HRR, and each zone keeps its meaning
function restingHr(){ const m=typeof mLatest==="function"?mLatest("rhr"):null; return m && Date.now()-m.d<183*86400000 ? m.v : null; }
function zoneFromHr(hr){
  const age=+settings.age||0; if(!(hr>0) || !age || (hsAns().slow)) return null;   // medicine that slows the heart: the zone is picked by feel
  const max=208-0.7*age, rest=restingHr();
  if(rest && rest<max-30){ const r=(hr-rest)/(max-rest); return r<.34 ? "z1" : r<.49 ? "z2" : r<.65 ? "z3" : r<.80 ? "z4" : "z5"; }
  const p=hr/max; return p<.6 ? "z1" : p<.7 ? "z2" : p<.8 ? "z3" : p<.9 ? "z4" : "z5";
}
function renderWatchNote(w, unknown){
  const box=$("cdWatchNote"); if(!box) return;
  if(!w){ box.style.display="none"; box.innerHTML=""; return; }
  const when = w.start ? new Date(w.start).toLocaleString([], {weekday:"short", hour:"2-digit", minute:"2-digit"}) : "";
  const bits=[w.type||"Workout"]; if(w.min) bits.push(w.min+" min"); if(w.km) bits.push(w.km+" km"); if(w.hr) bits.push(w.hr+" bpm"); if(when) bits.push(when);
  box.style.display="";
  box.innerHTML='<div class="watchnote"><span class="watchnote-ic" aria-hidden="true">'+WATCH_ICON+'</span><div><b>From Apple Watch</b> · '+esc(bits.join(" · "))
    +'<div>'+(unknown ? 'Pick the activity, then tap Log cardio.' : 'Check it, then tap Log cardio.')+'</div></div>'
    +'<button type="button" class="lnkic" id="cdWatchClear" aria-label="Discard the Apple Watch workout">'+ICON.trash+'</button></div>';
  $("cdWatchClear").onclick=()=>{ clearWatch(); ["cdDist","cdTime","cdPace","cdMin","cdHr"].forEach(id=>{ $(id).value=""; }); updateCardioPreview(); };
}
function clearWatch(){ const back=cdWatch && cdWatch.back; cdWatch=null; renderWatchNote(null); try{ sessionStorage.removeItem("yWatch"); }catch(e){}
  if(back && trainMode!=="strength") setTimeout(()=>{ if(trainMode!=="strength") setTrainMode("strength"); }, 700); }   // after the Logged toast
// a #watch?… link: read it raw (URLSearchParams decodes it), drop it from the address bar, fill the form
function watchFromHash(delay){
  try{ if(!location.hash || !/watch\?/i.test(location.hash)) return false;
    const w=parseWatchLine(location.hash); history.replaceState(null,"", location.pathname+location.search);
    if(w) setTimeout(()=>applyWatch(w), delay||0); return true; }catch(e){ return false; }
}
// an import that was on screen when the page reloaded (an update taking over reloads once): put it back
function watchPending(delay){ let w=null; try{ w=JSON.parse(sessionStorage.getItem("yWatch")||"null"); }catch(e){}
  if(w) setTimeout(()=>applyWatch(w), delay||0); }
window.addEventListener("hashchange", ()=>watchFromHash(0));   // a link opened while yalla is already open
// fill the Cardio form from one workout; returns true when the line was handled (filled, skipped or refused)
function applyWatch(w){
  if(!w) return false;
  const m=watchActivity(w.type);
  if(m && m.strength){ toast("Strength workouts stay out: log your lifting in yalla's Workout tab."); return true; }
  const key = w.start ? Math.round(w.start/60000) : 0;
  if(key && cardioList().some(e=>e.hk===key)){ toast("This Apple Watch workout is already in your log."); return true; }
  const back = (sessionUnderway() && trainMode==="strength") || !!(cdWatch && cdWatch.back);   // mid-session: return to the lifts afterwards
  showTab("workout");
  setTrainMode(m && m.cat==="activity" ? "activity" : "cardio");
  if(m) cdActSel=m.n;
  clearCardioRoute();
  ["cdDist","cdTime","cdPace","cdMin","cdHr","cdRpe"].forEach(id=>{ $(id).value=""; });
  const z=zoneFromHr(w.hr); if(z) cdZone=z;
  renderCardio();
  if(w.km) $("cdDist").value=w.km;
  if(w.min){ $("cdTime").value=w.min; $("cdMin").value=w.min; }   // both layouts: an unknown type keeps them when you pick the activity
  if(cdAct().run) cdRunCalc();
  if(w.hr) $("cdHr").value=w.hr;
  cdWatch={ start:w.start||0, key, km:w.km||0, back };
  try{ sessionStorage.setItem("yWatch", JSON.stringify(w)); }catch(e){}
  renderWatchNote(w, !m); updateCardioPreview();
  const help=$("cdWatchHelp"); if(help) help.hidden=true;
  // bring the form up by scrolling its page only (scrollIntoView would also slide the sideways page carousel)
  setTimeout(()=>{ const pn=$("cardioPanel"), pg=pn && pn.closest(".page"); if(!pg) return;
    pg.scrollTo({ top: pg.scrollTop + pn.getBoundingClientRect().top - pg.getBoundingClientRect().top - 80, behavior:"smooth" }); }, 60);
  return true;
}
const WATCH_ICON='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="3.5"/><path d="M9 6l.6-3h4.8l.6 3M9 18l.6 3h4.8l.6-3"/></svg>';
// the button: paste the line the Shortcut copied; with nothing to paste, show how to set the Shortcut up
if($("cdWatchBtn")) $("cdWatchBtn").onclick=async()=>{
  let txt=""; try{ if(navigator.clipboard && navigator.clipboard.readText) txt=await navigator.clipboard.readText(); }catch(e){}
  const w=parseWatchLine(txt);
  if(w){ applyWatch(w); return; }
  const help=$("cdWatchHelp"); if(!help) return;
  const tpl=$("cdWatchTpl"); if(tpl) tpl.textContent=location.origin+location.pathname.replace(/[^/]*$/,"")+"#watch?type=Running&min=32&km=5.2&hr=148&start=2026-11-09T07:30";
  help.hidden=!help.hidden;
  if(!help.hidden && txt) toast("The clipboard has no Apple Watch workout. Run the Shortcut first.");
};
if($("cdWatchCopy")) $("cdWatchCopy").onclick=()=>{ const t=($("cdWatchTpl")||{}).textContent||"";
  try{ navigator.clipboard.writeText(t).then(()=>toast("Copied the example line"), ()=>toast("Couldn't copy, select it instead")); }catch(e){ toast("Couldn't copy, select it instead"); } };
if($("cdWatchPaste")){ const pasteIn=e=>{ const w=parseWatchLine(e.target.value); if(w && applyWatch(w)) e.target.value=""; };
  $("cdWatchPaste").addEventListener("input", e=>{ if(/^insertFrom/.test(e.inputType||"")) pasteIn(e); });   // typing would import a half-written line
  $("cdWatchPaste").addEventListener("change", pasteIn); }

// ===== cardio dose: weekly aerobic minutes + zone mix, a SEPARATE axis from muscle volume =====
// (also folds in pre-Phase-1 kind:"activity" logs so old runs/rides still count toward the cardio picture)
function cardioList(){ return (extlog||[]).filter(e=>e.kind==="cardio"||e.kind==="activity"); }
function cardioMinsOf(e){ return Math.round(e.mins||0); }
function cardioMinsWeek(days){ days=days||7; const cut=Date.now()-days*86400000; let m=0; cardioList().forEach(e=>{ if(e.d>=cut) m+=cardioMinsOf(e); }); return Math.round(m); }
function cardioSessionsWeek(days){ days=days||7; const cut=Date.now()-days*86400000; return cardioList().filter(e=>e.d>=cut).length; }
function cardioZoneMix(days){ days=days||7; const cut=Date.now()-days*86400000; const mix={}; CZONES.forEach(z=>mix[z.z]=0);
  cardioList().forEach(e=>{ if(e.d<cut) return; const z=mix[e.zone]!=null?e.zone:"z2"; mix[z]+=cardioMinsOf(e); }); return mix; }
// effort-adjusted "dose": minutes weighted by zone intensity, so a hard session counts for more toward
// the weekly target. z2 (steady/moderate) is the 1.0 anchor; z5 ≈ 2.2× — mirroring the public-health
// "150 min moderate OR 75 min vigorous" model where vigorous minutes count roughly double.
function cardioZoneW(z){ const d=CZONES.find(x=>x.z===z); return d?d.w:1; }   // legacy/no-zone entries → 1.0
function cardioDoseWeek(days){ days=days||7; const cut=Date.now()-days*86400000; let m=0;
  cardioList().forEach(e=>{ if(e.d>=cut) m+=cardioMinsOf(e)*cardioZoneW(e.zone)*cardioFracOf(e); }); return Math.round(m); }
// objective-aware weekly aerobic-minutes target (Phase 3 layers coaching on top of this)
// Dedicated cardio goal — a SEPARATE axis from the lifting objective; it sets the weekly-minutes target.
// Editable in the Cardio detail sheet (settings.cardioGoal). Falls back to a sensible default derived from
// the lifting objective so existing users get a reasonable target until they pick one.
const CARDIO_GOALS=[
  {k:"maintain",  lbl:"Maintain",        sub:"minimal — protect lifting gains", mins:75},
  {k:"health",    lbl:"Basic health",    sub:"the ~150 min/wk guideline",       mins:150},
  {k:"fitness",   lbl:"General fitness", sub:"a strong all-round base",          mins:200},
  {k:"fatloss",   lbl:"Fat loss",        sub:"more movement for the deficit",    mins:250},
  {k:"endurance", lbl:"Endurance",       sub:"events & long efforts",            mins:300}
];
function cardioGoalDef(){
  const g=CARDIO_GOALS.find(x=>x.k===settings.cardioGoal); if(g) return g;
  const map={ muscle:"maintain", strength:"maintain", fitness:"fitness", fatloss:"fatloss" };  // back-compat default
  let def=CARDIO_GOALS.find(x=>x.k===(map[settings.objective]||"health"));
  // A sedentary job/lifestyle nudges the default UP — the deskbound benefit most from deliberate cardio, and an
  // active job does NOT replace it (physical-activity paradox, see paPara). Never lowers below the objective default.
  const ba=baseActivityDef();
  if(ba && ba.goalDefault){ const bg=CARDIO_GOALS.find(x=>x.k===ba.goalDefault); if(bg && bg.mins>def.mins) def=bg; }
  return def;
}
// ===== base activity: habitual occupation/lifestyle level (Me → Daily activity) =====
// PAL bands from the FAO/WHO/UNU consultation (palFao); baseMin = a labelled estimate of weekly moderate-or-more
// movement the lifestyle adds beyond a desk baseline. It sets the smart cardio-goal default and shows context —
// it is NOT counted as training, because occupational activity lacks leisure exercise's benefit (paPara, opaMort).
const OCCUPATION_LEVELS=[
  {k:"sedentary", lbl:"Mostly sitting", sub:"desk, office, driving",            pal:1.45, baseMin:0,   goalDefault:"fitness"},
  {k:"light",     lbl:"Light",          sub:"standing, retail, teaching",       pal:1.60, baseMin:60,  goalDefault:"health"},
  {k:"moderate",  lbl:"On your feet",   sub:"nursing, hospitality, cleaning",   pal:1.75, baseMin:150, goalDefault:null},
  {k:"active",    lbl:"Active",         sub:"warehouse, farming, trades",       pal:1.90, baseMin:250, goalDefault:null},
  {k:"heavy",     lbl:"Heavy labour",   sub:"construction, forestry, removals", pal:2.10, baseMin:400, goalDefault:null}
];
function baseActivityDef(){ return OCCUPATION_LEVELS.find(x=>x.k===settings.baseActivity)||null; }
function setBaseActivity(k){ if(!OCCUPATION_LEVELS.some(x=>x.k===k)) return;
  settings.baseActivity = (settings.baseActivity===k) ? null : k;   // tap again to clear
  sset("settings",settings); renderBaseActivity(); renderCardioCard();
  const d=baseActivityDef();
  toast(d ? "Daily activity: "+d.lbl : "Daily activity cleared");
}
function renderBaseActivity(){
  const cw=$("baseActChips"); if(!cw) return;
  const cur=baseActivityDef();
  const sum=$("baseActSummary"); if(sum) sum.innerHTML = "Daily activity" + ' <span>· '+(cur?esc(cur.lbl):"Not set")+'</span>';
  cw.innerHTML="";
  OCCUPATION_LEVELS.forEach(o=>{ const c=document.createElement("button"); c.className="chip"+(settings.baseActivity===o.k?" on":"");
    c.innerHTML=esc(o.lbl)+' <small class="chipsub">'+esc(o.sub)+'</small>';
    c.onclick=()=>setBaseActivity(o.k); cw.appendChild(c); });
  const stat=$("baseActStat"), hint=$("baseActHint"), cite=$("baseActCite");
  if(!cur){ if(stat) stat.style.display="none";
    if(hint) hint.textContent="Pick the level that fits a normal week — it tailors your cardio target.";
    if(cite) cite.style.display="none"; return; }
  // the weekly picture: lifestyle baseline + what you've actually logged on top
  const logged=cardioMinsWeek(7);
  if(stat){ stat.style.display="";
    stat.innerHTML = cur.baseMin
      ? 'Lifestyle baseline ≈ <b>'+cur.baseMin+'</b> active min/wk'+(logged?' · you’ve logged <b>'+logged+'</b> on top':'')
      : 'A sitting week adds little movement on its own'+(logged?' — you’ve logged <b>'+logged+'</b> min of training':'.'); }
  if(hint) hint.innerHTML = cur.baseMin
    ? 'Counts as context, <b>not</b> training: an active job supports health but doesn’t build fitness the way deliberate cardio does — so it doesn’t fill your cardio ring.'
    : 'A mostly-sitting week is why your cardio target is set a little higher — deliberate movement matters most for you.';
  if(cite){ const link=(k,label)=>{ const u=studyUrl(k), c=shortCite(k); if(!c) return "";
      const inner=esc(label)+' <span style="opacity:.7">'+esc(c)+'</span>';
      return u ? '<a class="srclink" href="'+u+'" target="_blank" rel="noopener">'+inner+' <span class="srcarrow">↗</span></a>' : inner; };
    cite.innerHTML='<div class="actcitehd">Why these numbers</div>'
      +'<div>PAL ~'+cur.pal.toFixed(2)+' · '+link("palFao","activity levels:")+'</div>'
      +'<div>'+link("paPara","job activity ≠ training:")+'</div>';
    cite.style.display=""; }
}
function cardioTargetMins(){ return cardioGoalDef().mins; }
function setCardioGoal(k){ if(!CARDIO_GOALS.some(x=>x.k===k)) return; settings.cardioGoal=k; sset("settings",settings);
  renderCardioDetail(); renderCardioCard();
  if(document.querySelector('#pageFeed.active') && typeof renderOverview==="function") renderOverview();
  toast("Cardio goal: "+cardioGoalDef().lbl+" — "+cardioTargetMins()+" min/wk");
}
// 10-week effort-adjusted weekly series for the sparkline (index N-1 = this week); weighted by zone so
// the bars sit against the same target line the rings/card use (see cardioDoseWeek).
function cardioWeeklySeries(){ const wkMs=7*86400000, now=Date.now(), N=PROG_WEEKS, out=new Array(N).fill(0);
  cardioList().forEach(e=>{ const k=Math.floor((now-e.d)/wkMs), i=(k>=0&&k<N)?(N-1-k):-1; if(i>=0) out[i]+=cardioMinsOf(e)*cardioZoneW(e.zone)*cardioFracOf(e); });
  return out.map(v=>Math.round(v)); }
const CZCOL={z1:"#74c0fc", z2:"#51cf66", z3:"#fcc419", z4:"#ff922b", z5:"#fa5252"};
// objective-aware distribution nudge from the last 2 weeks of cardio (polarized base — rosenblat19;
// keep cardio moderate when chasing size/strength — wilson12). null when there's too little to judge.
function cardioCoachLine(){ if(hsHold()) return null;
  const mix=cardioZoneMix(14), tot=Object.values(mix).reduce((a,b)=>a+b,0);
  if(tot<30) return null;
  const hard=(mix.z4||0)+(mix.z5||0), easy=(mix.z1||0)+(mix.z2||0), tgt=cardioTargetMins();
  if((settings.objective==="muscle"||settings.objective==="strength") && cardioMinsWeek(7)>tgt*1.6)
    return {short:"ease off", msg:"Lots of cardio this week — while you're chasing size/strength, keep it moderate (and favour cycling) so it doesn't blunt your gains."};
  if(hard/tot>0.4) return {short:"mostly hard", msg:"A lot of your cardio is hard (Z4–Z5). Most weeks work better with ~80% easy — it builds your aerobic base with less fatigue."};
  if(easy>=tot*0.97 && cardioMinsWeek(14)>=tgt*2 && hsAccess().hard) return {short:"add intervals", msg:"Almost all easy lately — with a solid base, one weekly harder session or some intervals nudges your fitness up."};
  return null;
}
// this week's cardio verdict: a short form for the Me tile caption, the full line for the Cardio sheet.
// A distribution nudge takes priority over the volume verdict when there's enough to judge (evidence: rosenblat19/wilson12).
function cardioVerdict(){
  if(hsHold()) return {lvl:"watch", short:"on hold", msg:"On hold until a doctor has seen you."};
  const mins=cardioDoseWeek(7), tgt=cardioTargetMins(), left=Math.max(0,tgt-mins), coach=cardioCoachLine();
  if(coach) return {lvl:"watch", short:coach.short, msg:coach.msg};   // tile and sheet say the same thing
  return mins>=tgt ? {lvl:"good", short:"target met", msg:"Target met — strong aerobic week."}
    : mins>=tgt*0.5 ? {lvl:"watch", short:"good base", msg:"Good base — "+left+" min to reach your target."}
    : {lvl:"more", short:"light so far", msg:"Light so far — "+left+" min to go this week."};
}
// Me tile: effort-adjusted minutes this week against the target, the 10-week trend, sessions + the short verdict
function renderCardioCard(){
  const stat=$("cardioStat"), cap=$("cardioCap"); if(!stat) return;
  if(!cardioList().length){ stat.textContent="—"; if(cap) cap.textContent="No cardio yet"; drawSummarySpark("cardioMini", null); return; }   // tap goes to log some
  const mins=cardioDoseWeek(7), tgt=cardioTargetMins(), v=cardioVerdict();
  stat.innerHTML='<span class="'+(v.lvl==="good"?"up":"")+'">'+mins+'</span> <span class="u">min</span>';   // green only when the sheet agrees
  if(cap) cap.textContent=hsHold()?"On hold":"of "+tgt+", last 7 days";
  drawSummarySpark("cardioMini", cardioWeeklySeries(), {color:"#9775fa", ref:tgt});
}

// ===== Cardio detail sheet (Phase 4): weekly minutes, effort split, pace trend =====
let cdcPaceSel=null;
// activities with ≥2 sessions that have a computable pace (stored, or distance & minutes)
function cardioPaceActivities(){
  const by={}; cardioList().forEach(e=>{ const p=e.pace || (e.dist&&e.mins ? e.mins/e.dist : 0); if(p>0){ (by[e.name]=by[e.name]||[]).push({d:e.d, pace:p}); } });
  return Object.keys(by).filter(n=>by[n].length>=2).map(n=>({name:n, pts:by[n].sort((a,b)=>a.d-b.d)}));
}
// minutes per zone for each of the last `weeks` weeks (index weeks-1 = this week)
function cardioZoneWeekly(weeks){ weeks=weeks||8; const wkMs=7*86400000, now=Date.now();
  const out=Array.from({length:weeks},()=>{ const o={}; CZONES.forEach(z=>o[z.z]=0); return o; });
  cardioList().forEach(e=>{ const k=Math.floor((now-e.d)/wkMs), i=(k>=0&&k<weeks)?(weeks-1-k):-1; if(i<0) return; const z=out[i][e.zone]!=null?e.zone:"z2"; out[i][z]+=cardioMinsOf(e); });
  return out;
}
function openCardioDetail(){ renderCardioDetail(); openSheet("Cardio"); }
// the resting heart rate and its trend; with it, heart-rate zones use the heart-rate reserve
function cardioRestLine(){ const ser=mSeries("rhr");
  if(!ser.length) return '<p class="levelcap">Add your resting heart rate under Tape measurements and the effort zones from your watch fit your own heart.</p>';
  const l=ser[ser.length-1], f=ser[0], ch=Math.round(l.v-f.v);
  return '<div class="mmline cdrest"><b>Resting heart rate '+Math.round(l.v)+' bpm</b>'+(ser.length>1?' · '+(ch===0?'steady':(ch<0?'down ':'up ')+Math.abs(ch))+' since '+mDate(f.d):'')
    +'. '+(hsAns().slow?'Your medicine changes your pulse, so pick the effort zone by feel.':restingHr()&&(+settings.age||0)?'Effort zones from your watch use your heart-rate reserve.':(+settings.age||0)?'Measured over six months ago, so zones use your age only; measure it again.':'Add your age in Settings for heart-rate zones.')+'</div>'; }
function renderCardioDetail(){
  const raw=cardioMinsWeek(7), mins=cardioDoseWeek(7), tgt=cardioTargetMins(), dose28=cardioDoseWeek(28), cv=cardioVerdict(), coach=cardioCoachLine();
  // the verdict leads (the numbers sit just below); a coaching nudge is too long for a headline, so it gets its own row
  const lead=$("cdcLead"); if(lead){ lead.className="lh"+(cv.lvl==="good"?" good":""); lead.textContent=!cardioList().length ? "No cardio yet" : coach ? cv.short.charAt(0).toUpperCase()+cv.short.slice(1) : cv.msg; }
  $("cdcSummary").innerHTML='<div class="group"><div class="pad cdcstats">'
    +'<div><div class="ovbig"><b>'+mins+'</b></div><div class="ovk">this week</div></div>'
    +'<div><div class="ovbig"><b>'+tgt+'</b></div><div class="ovk">target</div></div>'
    +'<div><div class="ovbig"><b>'+Math.round(dose28/4)+'</b></div><div class="ovk">4-wk avg</div></div>'
    +'</div></div>'
    +(coach ? '<div class="progverd v-'+cv.lvl+'"><span class="pvdot"></span><span class="pvtxt">'+esc(cv.msg)+'</span></div>' : '')
    +'<p class="levelcap">Effort-adjusted minutes — a vigorous minute counts up to ~2× an easy one (the 150-moderate-or-75-vigorous guideline). You logged <b>'+raw+'</b> actual min this week.</p>'
    +cardioRestLine();
  // editable cardio goal — drives the weekly target (separate from the lifting objective)
  const gw=$("cdcGoalChips"); if(gw){ const cur=cardioGoalDef(); gw.innerHTML="";
    CARDIO_GOALS.filter(g=>g.k!=="fatloss"||!hsHide()).forEach(g=>{ const c=document.createElement("button"); c.className="chip"+(cur.k===g.k?" on":""); c.textContent=g.lbl+" · "+g.mins+"m";
      c.onclick=()=>setCardioGoal(g.k); gw.appendChild(c); });
    const sub=cur.k==="fatloss"&&hsHide()?"a lot of easy movement":cur.sub; $("cdcGoalHint").textContent = sub.charAt(0).toUpperCase()+sub.slice(1)+" — target ~"+cur.mins+" min/week.";
  }
  drawCardioMins("cdcMinsC"); drawZoneStack("cdcZoneC");
  $("cdcZoneLegend").innerHTML = CZONES.map(z=>'<span class="pglg"><i style="background:'+CZCOL[z.z]+'"></i>'+z.lbl+'</span>').join("");
  const acts=cardioPaceActivities();
  if(!acts.length){ $("cdcPaceWrap").style.display="none"; return; }
  $("cdcPaceWrap").style.display="";
  if(!cdcPaceSel || !acts.some(a=>a.name===cdcPaceSel)) cdcPaceSel=acts.slice().sort((a,b)=>b.pts.length-a.pts.length)[0].name;
  const chips=$("cdcPaceChips"); chips.innerHTML="";
  acts.forEach(a=>{ const c=document.createElement("button"); c.className="chip"+(cdcPaceSel===a.name?" on":""); c.textContent=a.name; c.onclick=()=>{ cdcPaceSel=a.name; renderCardioDetail(); }; chips.appendChild(c); });
  chips.style.display = acts.length>1 ? "" : "none";   // one activity: nothing to pick, name it in the label instead
  const ph=$("cdcPaceWrap").querySelector(".subhint"); if(ph) ph.textContent = acts.length>1 ? "— higher is faster" : "— "+cdcPaceSel.toLowerCase()+", higher is faster";
  drawPaceTrend("cdcPaceC", cdcPaceSel);
  const a=acts.find(x=>x.name===cdcPaceSel), pts=a.pts, best=Math.min(...pts.map(p=>p.pace)), last=pts[pts.length-1].pace, first=pts[0].pace;
  $("cdcPaceCap").textContent = pts.length+" sessions · best "+fmtPace(best)+"/km · latest "+fmtPace(last)+"/km"+(last<first-0.02?" · trending faster":last>first+0.02?" · easing off":" · holding");
}
function _axisColor(){ return (getComputedStyle(document.documentElement).getPropertyValue('--l3')||'#888').trim(); }
function drawCardioMins(id){ const c=$(id); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const data=cardioWeeklySeries(), tgt=cardioTargetMins(), hi=Math.max(1,tgt*1.15,...data), base=H-28, top=12, pad=10, n=data.length, gapX=(W-pad*2)/n, bw=gapX*0.66;
  const y=v=>base-(v/hi)*(base-top);
  ctx.strokeStyle=hexAlpha("#9775fa",.45); ctx.setLineDash([4,4]); ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(pad,y(tgt)); ctx.lineTo(W-pad,y(tgt)); ctx.stroke(); ctx.setLineDash([]);
  data.forEach((v,i)=>{ const x=pad+i*gapX+(gapX-bw)/2, h=Math.max(0,base-y(v)); ctx.fillStyle = v>=tgt ? "#9775fa" : hexAlpha("#9775fa",.4);
    if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(x,y(v),bw,h,3); ctx.fill(); } else ctx.fillRect(x,y(v),bw,h); });
  ctx.fillStyle=_axisColor(); ctx.font=cfont(W,"label"); ctx.textAlign="left"; ctx.fillText("10w ago",pad,H-5); ctx.textAlign="right"; ctx.fillText("now",W-pad,H-5);
}
function drawZoneStack(id){ const c=$(id); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const wk=cardioZoneWeekly(8), base=H-28, top=12, pad=10, n=wk.length, gapX=(W-pad*2)/n, bw=gapX*0.66;
  const tots=wk.map(o=>CZONES.reduce((s,z)=>s+o[z.z],0)), hi=Math.max(1,...tots);
  wk.forEach((o,i)=>{ let yb=base; const x=pad+i*gapX+(gapX-bw)/2;
    CZONES.forEach(z=>{ const v=o[z.z]; if(!v) return; const h=(v/hi)*(base-top); yb-=h; ctx.fillStyle=CZCOL[z.z]; ctx.fillRect(x,yb,bw,h); }); });
  ctx.fillStyle=_axisColor(); ctx.font=cfont(W,"label"); ctx.textAlign="left"; ctx.fillText("8w ago",pad,H-5); ctx.textAlign="right"; ctx.fillText("now",W-pad,H-5);
}
function drawPaceTrend(id, activity){ const c=$(id); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const a=cardioPaceActivities().find(a=>a.name===activity); if(!a) return;
  const pts=a.pts, paces=pts.map(p=>p.pace), mn=Math.min(...paces), mx=Math.max(...paces), range=(mx-mn)||1, pad=12, base=H-28, top=14, ac="#9775fa";
  const x=i=> pts.length>1 ? pad+i*((W-pad*2)/(pts.length-1)) : W/2;
  const y=v=> top + ((v-mn)/range)*(base-top);   // faster (lower pace) sits higher
  ctx.strokeStyle=ac; ctx.lineWidth=3; ctx.lineJoin="round"; ctx.lineCap="round"; ctx.beginPath();
  pts.forEach((p,i)=>{ i?ctx.lineTo(x(i),y(p.pace)):ctx.moveTo(x(i),y(p.pace)); }); ctx.stroke();
  pts.forEach((p,i)=>{ ctx.beginPath(); ctx.arc(x(i),y(p.pace), i===pts.length-1?5:3,0,7); ctx.fillStyle=i===pts.length-1?ac:hexAlpha(ac,.5); ctx.fill(); });
  ctx.fillStyle=_axisColor(); ctx.font=cfont(W,"label"); ctx.textAlign="left"; ctx.fillText("faster ↑",pad,H-5); ctx.textAlign="right"; ctx.fillText("now",W-pad,H-5);
}

// ================= achievements (gamification) =================
function lifetimeVolume(mode){ mode=mode||"total";
  let v=0; Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=> v+=effVolume(n,e,mode)));
  (extlog||[]).forEach(e=> v+=(e.vol||0));
  return v;
}
function fmtBigKg(v){ return (v>=1000000 ? (Math.round(v/10000)/100)+"M" : Math.round(v).toLocaleString())+" kg"; }
function achStats(){
  const muscles=new Set(); Object.keys(hist).forEach(n=> muscleFor(n).forEach(m=>{ if(m!=="Other") muscles.add(m); }));
  const acts=new Set(); (extlog||[]).forEach(e=>{ if(e.kind==="activity") acts.add(e.name); });
  return { sessions:settings.sessions||0, prs:settings.beatTotal||0, hours:(settings.timeTotal||0)/60,
           vol:lifetimeVolume(), muscles:muscles.size, activities:acts.size, external:(extlog||[]).length,
           stars:starCount(), comeback:starHasComeback(), deloads:settings.deloadsTaken||0 };
}
const ACHIEVEMENTS=[
  {id:"first",   icon:"🌱", grp:"t", p:["sessions",1],   t:"First Steps",        d:"Log your first workout",      test:s=>s.sessions>0},
  {id:"ten",     icon:"👟", grp:"t", p:["sessions",10],  t:"Ten Sessions",       d:"10 workouts logged",          test:s=>s.sessions>=10},
  {id:"fifty",   icon:"💪", grp:"t", p:["sessions",50],  t:"Committed",          d:"50 workouts logged",          test:s=>s.sessions>=50},
  {id:"hundred", icon:"🏆", grp:"t", p:["sessions",100], t:"Centurion",          d:"100 workouts logged",         test:s=>s.sessions>=100},
  {id:"pr10",    icon:"⚡", grp:"t", p:["prs",10],       t:"Record Breaker",     d:"Beat your best 10 times",     test:s=>s.prs>=10},
  {id:"vol100k", icon:"🏋️", grp:"t", p:["vol",1e5],      t:"Heavy Lifter",       d:"100,000 kg moved",            test:s=>s.vol>=100000},
  {id:"vol1m",   icon:"🗻", grp:"t", p:["vol",1e6],      t:"Mountain Mover",     d:"1,000,000 kg moved",          test:s=>s.vol>=1000000},
  {id:"time10",  icon:"⏱️", grp:"t", p:["hours",10],     t:"Time Under Tension", d:"10 hours trained",            test:s=>s.hours>=10},
  {id:"rounded", icon:"🎯", grp:"r", p:["muscles",8],    t:"Well Rounded",       d:"Trained every muscle group",  test:s=>s.muscles>=8},
  {id:"cross",   icon:"🤸", grp:"r",                  t:"Cross-Trainer",      d:"Log other training",          test:s=>s.external>=1},
  {id:"explorer",icon:"🧭", grp:"r", p:["activities",3], t:"Explorer",           d:"Try 3 different activities",  test:s=>s.activities>=3},
  // consistency (grp "c"): week stars. Hidden with stars switched off; drawn as an accent star, not an emoji
  {id:"star1",    icon:"✦", grp:"c", star:1,  p:["stars",1],  t:"First Star",           d:"Your first week star",      test:s=>s.stars>=1},
  {id:"star12",   icon:"✦", grp:"c", star:12, p:["stars",12], t:"Twelve Weeks",         d:"12 week stars, any order",  test:s=>s.stars>=12},
  {id:"star26",   icon:"✦", grp:"c", star:26, p:["stars",26], t:"Half a Year of Weeks", d:"26 week stars",             test:s=>s.stars>=26},
  {id:"star52",   icon:"✦", grp:"c", star:52, p:["stars",52], t:"A Year of Weeks",      d:"52 week stars",             test:s=>s.stars>=52, dd:STAR_COPY.ach52},
  {id:"comeback", icon:"✦", grp:"c", star:0,  t:"Back at It",           d:"A star after time away",    test:s=>!!s.comeback},
  {id:"recovered",icon:"✦", grp:"c", star:0,  t:"Recovered",            d:"Take a deload when it's due", test:s=>s.deloads>=1}
];
function unlockedIds(){ const s=achStats(); return ACHIEVEMENTS.filter(a=>a.test(s)).map(a=>a.id); }
// stored ids only grow: a counter that lost an increment to last-write-wins sync can't re-lock (or re-fire) a badge
function checkAchievements(){
  const have=new Set(settings.achUnlocked||[]), at=settings.achAt=settings.achAt||{};
  const fresh=unlockedIds().filter(id=>!have.has(id));
  fresh.forEach(id=>{ have.add(id); if(at[id]==null) at[id]=Date.now(); });
  settings.achUnlocked=[...have]; return fresh;
}
// 4-point accent star for the consistency tiles, with the count inside
// the waist is wide enough for a 2-digit count (12, 26, 52) to sit inside the fill
function achStarGlyph(n){ return '<span class="achstar">'+(n?'<b>'+n+'</b>':'')+'</span>'; }   // the star itself is CSS (.achstar::before)
// p: [achStats key, goal] — a locked tile with a count rule shows "7 / 12" over a bar instead of the lock
function achProg(a, s){ if(!a.p) return null; const cur=Math.max(0, +s[a.p[0]]||0), goal=a.p[1]; return { k:a.p[0], cur, goal, f:Math.min(1, cur/goal) }; }
function achNum(k, x){ return k==="vol" ? (x>=1e6 ? round1(x/1e6)+"M" : x>=1000 ? Math.floor(x/1000)+"k" : Math.floor(x)+"")
  : k==="hours" && x<10 ? round1(Math.floor(x*10)/10)+"" : Math.floor(x)+""; }
function achIcon(a, on, pr){ return on ? (a.grp==="c" ? achStarGlyph(a.star) : a.icon)
  : pr ? '<span class="achp">'+achNum(pr.k,pr.cur)+' / '+achNum(pr.k,pr.goal)+'</span><div class="achbar"><i style="width:'+Math.round(pr.f*100)+'%"></i></div>'
  : '<span class="achlock">'+ICON.lock+'</span>'; }
// grouped (Consistency · Training · Range), unlocked first in each; rendered from union(stored, live) so a badge never re-locks
function renderAchievements(){
  const wrap=$("achGrid"); if(!wrap) return;
  const s=achStats(), have=new Set([...(settings.achUnlocked||[]), ...ACHIEVEMENTS.filter(a=>a.test(s)).map(a=>a.id)]), on=starsOn();
  const v=lifetimeVolume(), lf=lifetimeVolume("lifted");
  let h="";
  [["c",STAR_COPY.grpC],["t",STAR_COPY.grpT],["r",STAR_COPY.grpR]].forEach(([g,lbl])=>{
    if(g==="c" && !on) return;
    const list=ACHIEVEMENTS.filter(a=>(a.grp||"t")===g), lit=list.filter(a=>have.has(a.id)).concat(list.filter(a=>!have.has(a.id)));
    h+='<div class="ed-label">'+esc(lbl)+'</div>'+lit.map(a=>{ const u=have.has(a.id), pr=!u && achProg(a,s);
      return '<div class="ach'+(u?' on':'')+'" data-id="'+a.id+'" role="button" tabindex="0"><div class="achi">'+achIcon(a,u,pr)+'</div><div class="acht">'+esc(a.t)+'</div><div class="achd">'+esc(a.d)+'</div></div>'; }).join('');
    if(g==="t") h+='<div class="achcap">Lifetime volume moved: <b id="achVol">'+esc(fmtBigKg(lf)+" lifted"+(v>lf?" · "+fmtBigKg(v)+" incl. bodyweight":""))+'</b></div>';
  });
  wrap.innerHTML=h;
}
function fmtStarDate(t, yr){ return new Date(t).toLocaleDateString(undefined, yr ? {day:"numeric",month:"short",year:"numeric"} : {day:"numeric",month:"short"}); }
// a tapped tile: title, description, and when it was earned (or how far along it is)
function openAchDetail(id){
  const a=ACHIEVEMENTS.find(x=>x.id===id); if(!a) return;
  const s=achStats(), on=(settings.achUnlocked||[]).includes(id) || a.test(s), at=(settings.achAt||{})[id], pr=!on && achProg(a,s);
  const st = on ? (typeof at==="number" ? starCopy("achEarned",{date:fmtStarDate(at,true)}) : STAR_COPY.achHist)
    : pr ? achNum(pr.k,pr.cur)+" / "+achNum(pr.k,pr.goal) : STAR_COPY.achLocked;
  $("achBody").innerHTML='<div class="sheetlead achd-sheet"><div class="achi">'+(on ? (a.grp==="c" ? achStarGlyph(a.star) : a.icon) : '<span class="achlock">'+ICON.lock+'</span>')+'</div>'
    +'<div class="lh">'+esc(a.t)+'</div><div class="lc">'+esc(a.d)+'</div></div>'
    +(a.dd ? '<p class="sheetintro">'+esc(a.dd)+'</p>' : '')
    +'<p class="sheetintro">'+esc(st)+'</p>'+(pr ? '<div class="achbar"><i style="width:'+Math.round(pr.f*100)+'%"></i></div>' : '');
  $("achBody").classList.add("achd-sheet");
  openSheet("Ach");
}

// ================= week stars: UI =================
// The "Stars & achievements" fold (sky card, this week, this year), the Stars sheet, the one-time intro, the
// calendar column and the Overview star. Earned stars only: no surface draws a slot for a week without one.
function starsOn(){ return !(settings.stars && settings.stars.on===false); }
function starsN(n){ return n+" star"+(n===1?"":"s"); }
function starWeekIn(){ const st=settings.stars; return !!(st && st.on!==false && st.earned && st.earned[starWeekId()]); }
// a 4-point sparkle centred on (x,y), half-size r, with concave sides (like ✦)
function sparkPath(x,y,r){ const k=r*.2, f=n=>Math.round(n*100)/100, q=(cx,cy,ex,ey)=>"Q"+f(cx)+" "+f(cy)+" "+f(ex)+" "+f(ey);
  return "M"+f(x)+" "+f(y-r)+q(x+k,y-k,x+r,y)+q(x+k,y+k,x,y+r)+q(x-k,y+k,x-r,y)+q(x-k,y-k,x,y-r)+"Z"; }
function starIcon(){ return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+sparkPath(12,12,12)+'"/></svg>'; }
// seeded PRNG, so a figure's background dots sit in the same place on every render
function starRng(seed){ let h=2166136261; for(const c of String(seed)) h=Math.imul(h^c.charCodeAt(0),16777619);
  return ()=>{ h=(h+0x6D2B79F5)|0; let t=Math.imul(h^h>>>15,1|h); t=(t+Math.imul(t^t>>>7,61|t))^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// One figure as inline SVG. lit = stars earned in figure order; lines join lit stars only; the rest are faint dots
// (stars to come, never dated). o: {w,h, box:[x,y,w,h], r, bg: background dots, bgH: their band's height, dots:false,
// halo:false, newest, anim, field}
let _skyUid=0;
function drawConstellation(fig, lit, o){
  o=o||{}; const W=o.w||340, H=o.h||200, b=o.box||[24,56,W-48,H-72], r=o.r||7, uid="sky"+(++_skyUid), rnd=starRng(fig?fig.id:"field");
  const f=n=>n.toFixed(1);
  let h='<svg class="skyc'+(o.anim?' anim':'')+'" viewBox="0 0 '+W+' '+H+'" aria-hidden="true">'
    +(o.halo===false?'':'<defs><radialGradient id="'+uid+'"><stop offset="0" class="h0"/><stop offset=".45" class="hm"/><stop offset="1" class="h1"/></radialGradient></defs>');
  for(let i=0;i<(o.bg||0);i++) h+='<circle class="bg" cx="'+f(rnd()*W)+'" cy="'+f(rnd()*(o.bgH||H))+'" r="'+(.5+rnd()*.3).toFixed(2)+'" opacity="'+(.15+rnd()*.2).toFixed(2)+'"/>';
  let P;
  if(fig){ const xs=fig.pts.map(p=>p[0]), ys=fig.pts.map(p=>p[1]), x0=Math.min(...xs), y0=Math.min(...ys);
    const bw=Math.max(.05,Math.max(...xs)-x0), bh=Math.max(.05,Math.max(...ys)-y0), k=Math.min(b[2]/bw, b[3]/bh);
    const ox=b[0]+(b[2]-bw*k)/2, oy=b[1]+(b[3]-bh*k)/2;
    P=fig.pts.map(p=>[ox+(p[0]-x0)*k, oy+(p[1]-y0)*k]);
    fig.edges.forEach(([a,c])=>{ if(a<lit && c<lit) h+='<path class="ln" pathLength="1" d="M'+f(P[a][0])+' '+f(P[a][1])+'L'+f(P[c][0])+' '+f(P[c][1])+'"/>'; });
  } else { P=[]; for(let i=0;i<Math.min(o.field||0,160);i++) P.push([b[0]+rnd()*b[2], b[1]+rnd()*b[3]]); lit=P.length; }   // past 104: the all-time field
  const step = fig ? 60 : Math.min(60, 900/Math.max(1,lit));   // the field's pop-in is done in about a second, however many stars
  P.forEach((p,i)=>{
    if(i>=lit){ if(o.dots!==false) h+='<circle class="dot" cx="'+f(p[0])+'" cy="'+f(p[1])+'" r="2"/>'; return; }
    const R = fig ? r*(o.newest && i===lit-1 ? 1.4 : .88+(i%3)*.08) : r*(.35+rnd()*.35);
    h+='<g class="stg"'+(o.anim?' style="animation-delay:'+Math.round(i*step)+'ms"':'')+(fig?'':' opacity="'+(.45+rnd()*.55).toFixed(2)+'"')+'>'   // the field: no halos, varied brightness
      +(o.halo===false || !fig ?'':'<circle cx="'+f(p[0])+'" cy="'+f(p[1])+'" r="'+f(R*2.2)+'" fill="url(#'+uid+')"/>')
      +'<path class="st" d="'+sparkPath(p[0],p[1],R)+'"/></g>';
  });
  return h+'</svg>';
}
// sorted earned week ids — the lifetime order the figures fill in
function starKeys(){ return Object.keys(((settings.stars||{}).earned)||{}).sort(); }
function starMonth(id, long){ const p=String(id).split("-").map(Number); return new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{month:long?"long":"short",year:"numeric"}); }
// the sky panel. kind: card (Me) · sheet · intro · done (a completed figure, o.fig). [viewBox w, h, figure box, star r,
// background dots]. The captions sit in flow above the SVG, so no star can land under them at any width.
const SKY_SIZE={ card:[340,104,[28,4,284,82],7,22], sheet:[340,186,[28,16,284,148],8,30],
  intro:[340,140,[28,14,284,108],7,20], done:[340,170,[28,14,284,136],8,24] };
function skyBox(kind, o){
  o=o||{}; const n=starCount(), pg=skyProgress(n), ks=starKeys(), Z=SKY_SIZE[kind];
  let fig, lit, name, count=n, sub="", note="";
  if(o.fig){ fig=o.fig; lit=fig.pts.length; name=fig.name; count=0; sub=o.sub||""; }
  else if(!pg.fig){ fig=null; lit=0; name="All-time sky"; }
  else if(!pg.lit && pg.done.length){ fig=pg.done[pg.done.length-1]; lit=fig.pts.length;   // just finished: keep it lit until the next figure's first star
    name=starCopy("skyCap",{name:fig.name, lit, total:lit}); sub=starCopy("skyNext",{name:pg.fig.name}); }
  else { fig=pg.fig; lit=pg.lit; name = n ? starCopy("skyCap",{name:fig.name, lit, total:pg.total}) : fig.name; }
  if(kind==="sheet" && n) sub=(sub?sub+" · ":"")+starCopy("since",{month:starMonth(ks[0],true)});
  const empty = !o.fig && n===0;
  if(empty && kind==="card"){ const any=Object.keys(hist).some(k=>(hist[k]||[]).length) || (extlog||[]).length;
    const T=starBaseTarget(); note=starCopy(any?"emptyHist":"emptyNew",{s: T===1 ? "one session" : T+" sessions"}); }
  const box = note ? [Z[2][0], Z[2][1]-8, Z[2][2], Z[2][3]-28] : Z[2];
  return '<div class="starsky sk-'+kind+(fig && fig.sky===2?' sky2':'')+'">'
    +'<div class="skycap"><span class="skyname">'+esc(name)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'
      +(count ? '<span class="skyn"><b>'+count+'</b>'+(count===1?'star':'stars')+'</span>' : '')+'</div>'
    +drawConstellation(fig, lit, { w:Z[0], h:Z[1], box, r:Z[3], bg:Z[4], bgH: note ? box[1]+box[3] : 0, field:fig?0:n, newest:!o.fig, anim:o.anim })   // no texture under the note
    +(note ? '<div class="skynote">'+esc(note)+'</div>' : '')+'</div>';
}
// this week as the fold reads it: credit W toward target T (light weeks: 1), and whether its star is in
function starWeekNow(){ const id=starWeekId(), r=starWeekRange(id), map=starDayMap(r[0],r[1]), t=starTargetFor(id,map), w=weekStarCredit(id,map,t.why==="injury");
  return { id, T:t.T, light:t.mode==="l", W:w.W, earned:!!(((settings.stars||{}).earned||{})[id]) }; }
// the micro-session toast's neutral clause: "1.6 of 2 this week" (nothing once the star is in, or with stars off)
function starWeekClause(){ if(!starsOn()) return ""; const w=starWeekNow(); return w.earned || !(w.W>0) ? "" : starCopy("microWeek",{W:starW1(w.W), T:w.T}); }
// W for display, floored to a tenth: 1.97 reads "1.9 of 2", never "2 of 2" without the star
function starW1(W){ return Math.floor(W*10+1e-6)/10; }
// this week's line (Me sky card, Overview stars card). short: the Overview's one-line form once the star is in
function starWeekHTML(short){ const w=starWeekNow();
  if(w.earned){ const rest = readiness(0)==="overreached" || (settings.sinceDeload||0)>=DELOAD_AT;
    return '<span class="stglyph">'+starIcon()+'</span><span>'+esc(short ? STAR_COPY.spotlight : STAR_COPY[rest?"weekInRest":"weekIn"])+'</span>'; }
  if(w.W>0) return '<span class="swbar"><i style="width:'+Math.round(Math.min(1,w.W/w.T)*100)+'%"></i></span><span><b>'+esc(starCopy("weekPart",{W:starW1(w.W), T:w.T}))+'</b></span>';
  return '<span>'+esc(w.light ? STAR_COPY.weekZeroLight : w.T===1 ? STAR_COPY.weekZeroOne : starCopy("weekZero",{T:w.T}))+'</span>';
}
// the Overview's compact stars card, right after Today: the figure being filled, the count, and this week's line
function ovStarsHTML(){
  if(!starsOn()) return "";
  const n=starCount(), pg=skyProgress(n), just=pg.fig && !pg.lit && pg.done.length;   // just finished: keep it lit until the next figure starts
  const fig = just ? pg.done[pg.done.length-1] : pg.fig, lit = just ? fig.pts.length : pg.lit;
  const cap = !fig ? starCopy("skyField",{n}) : !n ? fig.name : starCopy("skyCap",{name:fig.name, lit, total:fig.pts.length});
  return '<div class="ed-label">'+esc(STAR_COPY.ovLabel)+'</div><div class="group ovtap" id="ovStars" role="button" tabindex="0" aria-label="'+esc(STAR_COPY.skyOpen)+'"><div class="pad ovstars">'
    +'<span class="starsky glyph'+(fig && fig.sky===2?' sky2':'')+'">'+drawConstellation(fig, lit, {w:72,h:56,box:[8,8,56,40],r:2.6,halo:false,bg:5,field:fig?0:n})+'</span>'
    +'<div class="tsum-main"><div class="tsum-stat">'+(n ? n+'<span class="u">'+(n===1?'star':'stars')+'</span>' : esc(STAR_COPY.ovEmpty))+'</div>'
    +'<div class="tsum-cap">'+esc(cap)+'</div><div class="starweek">'+starWeekHTML(true)+'</div></div><span class="tsum-chev"></span></div></div>';
}
// "2026 · 38 stars" + one small star per earned week of that year; earlier years behind "‹ 2025" (only if they have stars)
let _starYr=null;
function renderStarYear(){
  const el=$("starYear"); if(!el) return; const by={};
  starKeys().forEach(k=>{ (by[k.slice(0,4)]=by[k.slice(0,4)]||[]).push(k); });
  const ys=Object.keys(by).sort(), cy=String(new Date().getFullYear());
  if(!ys.length){ el.hidden=true; return; }
  const y = _starYr && by[_starYr] ? _starYr : by[cy] ? cy : ys[ys.length-1], i=ys.indexOf(y), prev=ys[i-1], next=ys[i+1];
  el.hidden=false;
  el.innerHTML='<div class="syhd">'+(prev?'<button type="button" class="synav" data-y="'+prev+'">‹ '+prev+'</button>':'')
    +'<span class="syl">'+esc(starCopy("year",{year:y, stars:starsN(by[y].length)}))+'</span>'
    +(next?'<button type="button" class="synav" data-y="'+next+'">'+next+' ›</button>':'')+'</div>'
    +'<div class="syrow">'+by[y].map(()=>starIcon()).join('')+'</div>';
  el.querySelectorAll(".synav").forEach(b=> b.onclick=e=>{ e.stopPropagation(); _starYr=b.dataset.y; renderStarYear(); });
}
function renderStars(){
  const top=$("starTop"); if(!top) return; const on=starsOn();
  const t=$("starFoldT"); if(t) t.textContent=on?STAR_COPY.fold:STAR_COPY.foldOff;
  top.hidden=!on; const off=$("starOff"); if(off) off.hidden=on; const me=$("meSky"); if(me) me.hidden=!on; const mz=$("meSkyZone"); if(mz) mz.textContent=on?"Stars and history":"History";
  if(!on) return;
  $("starSky").innerHTML=skyBox("card");
  renderStarYear(); top.hidden=$("starYear").hidden;
}
function renderStarsEverywhere(){
  renderStars(); renderAchievements(); renderCalendar();
  if($("sheetStars") && $("sheetStars").classList.contains("show")) renderStarsSheet();
  const pg=document.querySelector(".page.active"); if(pg && pg.dataset.tab==="overview") renderOverview();
}
// a settings change from the Stars sheet: re-check this + last week (it's a user action, so it may celebrate).
// quiet (the intro sheet, which has no particles): record a star the change earns, with no burst, toast or post
function starsChanged(quiet){
  if(quiet){ checkStars({silent:true}); sset("settings",settings); renderStarsEverywhere(); return; }
  const sr=checkStars(), sm=starMoment(sr), fresh=checkAchievements(), cp=consistPost(sr, {rings:false}); sset("settings",settings);
  if(fresh.length || sm.star || sm.constellation) celebrateMoment(Object.assign({ achIds:fresh, shared:cp.star }, sm));
  renderStarsEverywhere();
}
// 1 · 2 · 3 · 4 · Match plan; a change applies from this week (earned stars are never re-scored)
function starTargetHTML(){
  const st=settings.stars||{}, cur = st.target==="plan" ? "plan" : String(starBaseTarget()), p=activePlan(), d=p ? Math.round(planSessionsPerWeek(p)) : 0, T=starBaseTarget();
  return '<div class="seg appearance sttarget" role="radiogroup" aria-label="'+esc(STAR_COPY.yourWeek)+'">'+["1","2","3","4","plan"].map(v=>
      '<div class="s'+(v===cur?' active':'')+'" data-t="'+v+'" role="radio" tabindex="0" aria-checked="'+(v===cur)+'">'+(v==="plan"?esc(STAR_COPY.matchPlan):v)+'</div>').join('')+'</div>'
    +'<p class="levelcap">'+esc(STAR_COPY.picker)+'</p>'
    +(d>T && T>=2 ? '<p class="levelcap">'+esc(starCopy("planCtx",{d, T}))+'</p>' : '');
}
function wireStarTarget(host, after, quiet){
  host.querySelectorAll(".sttarget .s").forEach(el=> el.onclick=()=>{ if(!settings.stars) seedStars(); const st=settings.stars, wk=starWeekId();
    if(st.tWk!==wk){ st.tPrev=starBaseTarget(); st.tWk=wk; }   // last week keeps the target it ended under
    st.target = el.dataset.t==="plan" ? "plan" : +el.dataset.t; haptic(8); starsChanged(quiet); if(after) after(); });
}
// the light reason a mode or the log sets for this week right now (the manual switch can't clear these)
function starLiveWhy(id){ const r=starWeekRange(id);
  if(id===starWeekId()){ if(activeInjuries().length) return "injury"; if(settings.travelMode && settings.travelMode!=="off") return "travel"; if(starDeloadWk()===id) return "deload"; }
  if(settings.deloadAt>=r[0] && settings.deloadAt<r[1]) return "deload";
  return weekStarCredit(id, starDayMap(r[0],r[1])).tv ? "travel" : null; }
function swRow(id, label, on, dis){ return '<label class="swrow'+(dis?' dis':'')+'"><span>'+esc(label)+'</span><input type="checkbox" class="livesw" id="'+id+'"'+(on?' checked':'')+(dis?' disabled':'')+' role="switch"><span class="liveswui acc" aria-hidden="true"></span></label>'; }
const STAR_EV=[["weekendwarrior","evWeekend"],["maintain","evMaintain"],["comeback","evComeback"],["deload","evDeload"]];
let _stDone=null;   // the completed figure opened in the sheet
function skyAnimDue(n){ let seen=-1; try{ seen=+(localStorage.getItem("yallaSkyDrawn")||-1); }catch(e){} return n>seen; }
function skyAnimSeen(n){ try{ localStorage.setItem("yallaSkyDrawn", String(n)); }catch(e){} }
function openStarsSheet(){
  const pg=skyProgress(), done=pg.done;
  _stDone=null;
  // first open after a completion: draw the newest finished figure in, once — at the top while it's still the one
  // shown there (no star of the next figure yet), otherwise opened from the Completed row
  const anim = starsOn() && done.length && skyAnimDue(done.length);
  if(anim){ if(pg.lit) _stDone=done[done.length-1].id; skyAnimSeen(done.length); }
  renderStarsSheet(anim); openSheet("Stars"); requestAnimationFrame(stDoneInView);   // laid out only once the sheet shows
}
function renderStarsSheet(anim){
  const body=$("starsBody"); if(!body) return;
  body.classList.add("stsheet");
  const st=settings.stars||{}, on=starsOn(), pg=skyProgress(), ks=starKeys();
  let h="";
  if(on){
    h+=skyBox("sheet",{anim: anim && !_stDone});
    if(pg.done.length){
      let at=0; const done=pg.done.map(f=>{ const s0=at; at+=f.pts.length; return { f, s0, wk:ks.slice(s0, at) }; });
      h+='<div class="ed-label">'+esc(STAR_COPY.done)+'</div><div class="stdone">'+done.map(d=>'<button type="button" data-f="'+d.f.id+'"'+(_stDone===d.f.id?' class="on"':'')+'>'
        +'<span class="starsky glyph'+(d.f.sky===2?' sky2':'')+'">'+drawConstellation(d.f, d.f.pts.length, {w:72,h:56,box:[8,8,56,40],r:2.6,halo:false,bg:5})+'</span>'
        +'<span class="nm">'+esc(d.f.name)+'</span><span class="mo">'+esc(starMonth(d.wk[d.wk.length-1]))+'</span></button>').join('')+'</div>';
      const d=done.find(x=>x.f.id===_stDone);
      if(d){ const r0=starWeekRange(d.wk[0])[0], r1=starWeekRange(d.wk[d.wk.length-1])[1], map=starDayMap(r0,r1), E=st.earned||{};
        h+='<div class="stwks">'+skyBox("done",{fig:d.f, sub:starMonth(d.wk[d.wk.length-1]), anim})
          +'<div class="group" style="margin-top:var(--gap-card);"><div class="pad">'+d.wk.map(id=>{ const n=weekStarCredit(id,map).days, p=id.split("-").map(Number);
            return '<div class="stwk"><span>'+esc(starCopy("weekDetail",{date:fmtStarDate(new Date(p[0],p[1]-1,p[2])), s:n+" session"+(n===1?"":"s")}))+'</span>'
              +(/l/.test(E[id]||"")?'<span>'+esc(STAR_COPY.lightWeek)+'</span>':'')+'</div>'; }).join('')+'</div></div>'
          +'<button type="button" class="btn tinted wide" id="stShareFig" style="margin-top:var(--gap-card);">'+esc(STAR_COPY.shareFig)+'</button></div>'; }
    }
    h+='<div class="ed-label">'+esc(STAR_COPY.yourWeek)+'</div>'+starTargetHTML();
    const cur=starWeekId(), why=(st.light||{})[cur], live=starLiveWhy(cur);
    h+='<div class="ed-label">'+esc(STAR_COPY.light)+'</div><div class="group"><div class="pad">'+swRow("stLight", STAR_COPY.lightSw, !!why || !!live, !!live)
      +((why||live) ? '<div class="chips wrap one">'+Object.keys(STAR_LIGHT).map(k=>'<button type="button" class="chip'+(k===(live||why)?' on':'')+'" data-why="'+k+'"'+(live?' disabled':'')+'>'+esc(STAR_LIGHT[k])+'</button>').join('')+'</div>' : '')
      +'<p class="levelcap">'+esc(live ? starCopy("lightAuto",{why:STAR_LIGHT[live].toLowerCase()}) : STAR_COPY.lightHelp)+'</p></div></div>';
  }
  h+='<div class="ed-label">'+esc(STAR_COPY.howTitle)+'</div><div class="group"><div class="pad"><p class="ovp">'+esc(STAR_COPY.how)+'</p><div class="chips wrap">'
    +STAR_EV.map(([id,k])=>{ const a=(EVIDENCE.advice||[]).find(x=>x.id===id); if(!a) return "";
      const u=TIP_DOI[id], inner=esc(STAR_COPY[k])+' <small>'+(a.tone==="linked"?esc(STAR_COPY.evLinked)+' · ':'')+esc(shortCite(a.study))+'</small>';
      return u ? '<a class="chip evc" href="'+esc(u)+'" target="_blank" rel="noopener">'+inner+' <span class="srcarrow">↗</span></a>' : '<span class="chip evc">'+inner+'</span>'; }).join('')
    +'</div></div></div>';
  const canPost = on && cloudReady() && (settings.shareLevel||0)>=1;
  h+='<div class="group"><div class="pad">'+swRow("stOn", STAR_COPY.showStars, on)
    +(canPost ? swRow("stPost", STAR_COPY.post, st.post!==false)+'<p class="levelcap">'+esc(STAR_COPY.postHelp)+'</p>' : '')+'</div></div>';
  // "Share your sky": the sky card (renderStarTile), once there is a star to show
  if(on && ks.length) h+='<button type="button" class="btn tinted wide" id="stShare">'+esc(STAR_COPY.share)+'</button>';
  body.innerHTML=h;
  wireStarTarget(body);
  body.querySelectorAll(".stdone button").forEach(b=> b.onclick=()=>{ _stDone = _stDone===b.dataset.f ? null : b.dataset.f; renderStarsSheet(); });
  // a manual change stamps the week (stars.lightSet), so switching it off survives a sync with a device that still has it on
  const lightSet=()=>{ const st=settings.stars, cur=starWeekId(), prev=starWeekId(starWeekRange(cur)[0]-1), S={};
    Object.keys(st.lightSet||{}).forEach(k=>{ if(k>=prev) S[k]=st.lightSet[k]; }); S[cur]=Date.now(); st.lightSet=S; };
  const lt=$("stLight"); if(lt) lt.onchange=()=>{ if(!settings.stars) seedStars(); const L=settings.stars.light=settings.stars.light||{}, cur=starWeekId();
    if(lt.checked) L[cur]=L[cur]||"busy"; else delete L[cur]; lightSet(); starsChanged(); };
  body.querySelectorAll(".chip[data-why]").forEach(c=> c.onclick=()=>{ if(c.disabled) return; settings.stars.light=settings.stars.light||{}; settings.stars.light[starWeekId()]=c.dataset.why; lightSet(); starsChanged(); });
  $("stOn").onchange=e=>{ if(!settings.stars) seedStars(); settings.stars.on=e.target.checked; starsChanged(); };
  const sp=$("stPost"); if(sp) sp.onchange=e=>{ settings.stars.post=e.target.checked; sset("settings",settings); };
  const sh=$("stShare"); if(sh) sh.onclick=()=>shareStarCard("sky");
  const sf=$("stShareFig"); if(sf) sf.onclick=()=>{ const f=SKY.find(x=>x.id===_stDone); if(f) shareStarCard("const", f); };
  stDoneInView();
}
// the open figure's tile in view: the Completed row scrolls sideways only, never the sheet
function stDoneInView(){ const row=document.querySelector("#starsBody .stdone"), sel=row && row.querySelector("button.on"); if(!sel) return;
  const a=row.getBoundingClientRect(), b=sel.getBoundingClientRect(); if(b.right>a.right || b.left<a.left) row.scrollLeft += b.right>a.right ? b.right-a.right : b.left-a.left; }
// shown once, on the next open of Overview or Me after the first count of your history (no particles)
// openedAt: when the tab was opened — the count must predate it, so the launch that seeds never pops the sheet
function maybeStarIntro(openedAt){
  const st=settings.stars; if(!st || st.introSeen!==false || !starsOn() || !(st.seededAt<openedAt) || (cloudUser && !_reconciled)) return;   // a sync may still bring the sky in
  if(!starCount()){ st.introSeen=true; starSave(); return; }   // nothing counted yet: the empty sky explains itself
  if(document.querySelector(".sheet.show") || document.querySelector("#onboardWrap.show") || sessionUnderway()) return;
  const pg=document.querySelector(".page.active"); if(!pg || (pg.dataset.tab!=="overview" && pg.dataset.tab!=="me")) return;
  st.introSeen=true; starSave();
  const render=()=>{ const b=$("starIntroBody"); b.classList.add("stsheet");
    const n=starCount(), nb=Object.values(settings.stars.earned||{}).filter(m=>String(m).charAt(0)==="b").length;   // "from your history" only when every star is back-filled
    b.innerHTML='<p class="sheetintro">'+esc(starCopy(nb===n ? "intro" : "introAll",{stars:starsN(n)}))+'</p>'+skyBox("intro")+'<div class="ed-label">'+esc(STAR_COPY.yourWeek)+'</div>'+starTargetHTML()
      +'<button type="button" class="btn wide" id="starIntroOk" style="margin-top:var(--gap-section);">'+esc(STAR_COPY.ok)+'</button>';
    wireStarTarget(b, render, true); $("starIntroOk").onclick=()=>closeSheet("StarIntro"); };
  render(); openSheet("StarIntro");
}
if($("meSky")){ const o=()=>openStarsSheet(); $("meSky").onclick=o; $("starSky").onkeydown=e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); o(); } }; }
if($("starOff")) $("starOff").onclick=()=>openStarsSheet();
if($("achGrid")){ const go=e=>{ const t=e.target.closest(".ach[data-id]"); if(t) openAchDetail(t.dataset.id); };
  $("achGrid").onclick=go; $("achGrid").onkeydown=e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); go(e); } }; }
[["Stars","starsClose"],["StarIntro","starIntroClose"],["Ach","achClose"]].forEach(([s,b])=>{ if($(b)) $(b).onclick=()=>closeSheet(s); if($("scrim"+s)) $("scrim"+s).onclick=()=>closeSheet(s); });

// ================= progress diagnostic (nutrition vs training) =================
function bwSlopePctWk(days){
  const cut=Date.now()-days*86400000;
  const pts=(bw||[]).filter(p=>p.d>=cut).slice().sort((a,b)=>a.d-b.d);
  if(pts.length<2) return null;
  const a=pts[0], b=pts[pts.length-1], wks=(b.d-a.d)/(7*86400000), ka=parseFloat(a.kg), kb=parseFloat(b.kg);
  if(wks<1 || !ka) return null;
  return ((kb-ka)/ka)*100/wks;
}
const OBJ_LABELS={ muscle:"Build muscle", strength:"Get stronger", fatloss:"Lose fat", fitness:"Stay fit" };
// what the scale should do for each objective (drives the "on track" read)
function objectiveDir(){ const o=settings.objective; return o==="fatloss"?"lose":o==="muscle"?"gain":"maintain"; }
async function setObjective(o){
  const nm=$("obName"), ob=$("onboardWrap");                       // capture the forename when this comes from onboarding
  if(nm && ob && ob.classList.contains("show") && nm.value.trim()) settings.name=nm.value.trim().slice(0,24);
  settings.objective=o; await sset("settings",settings);
  renderObjective();
  if(ob) ob.classList.remove("show");
  renderDash(); if(typeof renderOverview==="function") renderOverview();
}
function renderObjective(){ document.querySelectorAll("#objChips .chip").forEach(c=>{ c.classList.toggle("on", c.dataset.v===settings.objective); c.classList.remove("pending"); });
  const fa=settings.focusAreas||["balanced"]; document.querySelectorAll("#focusChips .chip").forEach(c=>{ c.classList.toggle("on", fa.indexOf(c.dataset.v)>=0); c.classList.remove("pending"); });
  $("objV").textContent=settings.objective?"· "+OBJ_LABELS[settings.objective]:"· Not set"; $("focusV").textContent="· "+[...document.querySelectorAll("#focusChips .chip.on")].map(c=>c.textContent).join(", ");
  renderInjuryRow(); renderWeakSpots(); placeGoalBlock(); }
// training focus — pending until confirmed; up to two, Balanced + an area = a light lean
document.querySelectorAll("#focusChips .chip").forEach(c=> c.onclick=()=>{
  let sel=(_pendFocus||settings.focusAreas||[]).slice();
  const v=c.dataset.v, i=sel.indexOf(v);
  if(i>=0) sel.splice(i,1); else { sel.push(v); if(sel.length>2) sel.shift(); }
  if(!sel.length) sel=["balanced"];
  _pendFocus=sel;
  document.querySelectorAll("#focusChips .chip").forEach(x=>{ const on=sel.indexOf(x.dataset.v)>=0; x.classList.toggle("on",on); x.classList.toggle("pending",on); });
  showInlineConfirm("focusConfirm", "Update your training focus?", async()=>{ const f=_pendFocus; _pendFocus=null; settings.focusAreas=f; await sset("settings",settings); renderObjective(); });
});
function progressInsight(){
  const sessions=settings.sessions||0, slope=bwSlopePctWk(28), perWk=trainingDays(28)/4;
  const obj=settings.objective, gs=+settings.goalStart, gt=+settings.goalTarget, hide=hsHide();
  const dir = hide ? null : obj ? objectiveDir() : ((gt>gs+0.5)?"gain":(gt<gs-0.5)?"lose":"maintain");
  if(hide && sessions<3) return { v:"more", title:"Keep logging to unlock this", text:"After a few sessions this shows what holds your training back.", src:[] };
  if(!hide && (slope===null || sessions<3))
    return { v:"more", title:"Keep logging to unlock this", text:"Once you've logged weigh-ins across 2–3 weeks and a few sessions, this will weigh your weight trend against your training and flag whether nutrition or training is the more likely brake on progress.", src:[] };
  if(perWk<1.5)
    return { v:"training", title:"Training consistency is the brake", text:"You've averaged under ~1.5 sessions a week this month. "+(hide?"The":"Before touching nutrition, the")+" biggest lever is simply training regularly — consistent progressive overload is what drives the adaptation.", src:["sch16","sch17"] };
  // You're training often enough — but are the muscles actually getting enough weekly volume to grow?
  const wk28=weeklyEquiv(muscleVolume(28,"sets").totals, 28);
  const trained=MGROUPS.filter(g=>(wk28[g]||0)>0), under=trained.filter(g=> !NO_TARGET.has(g) && wk28[g]<WEEKLY_SET_MIN);
  if(trained.length>=4 && under.length>=Math.ceil(trained.length/2))
    return { v:"training", title:"Training volume is the brake", text:"You're training regularly, but over the last month "+under.length+" of "+trained.length+" muscle groups are getting fewer than ~"+WEEKLY_SET_MIN+" hard sets a week — under the volume most people need to grow. Adding sets to the under-dosed groups (open Muscle balance to see which) is the most direct lever"+(hide?"":" before changing nutrition")+".", src:["sch17","drr"] };
  if(hide) return { v:"ontrack", title:"On track", text:"You train regularly and most muscles get enough sets. Keep adding a rep or a little load over time.", src:["sch17","sch16"] };
  if(dir==="gain"){
    if(slope<0.1) return { v:"nutrition", title:"Likely nutrition", text:"You're training consistently, but your weight has stayed roughly flat over the last month. Building muscle generally needs a small, steady energy surplus — flat weight on a gain goal most often means you're eating a little too little to support growth.", src:["slater","garthe","morton"] };
    if(slope>1.2) return { v:"nutrition", title:"Likely nutrition — ease the surplus", text:"You're gaining fairly fast (over ~1.2%/week). Past roughly 0.25–0.5%/week, the extra tends to be mostly fat rather than muscle. Easing the surplus a little keeps your gains leaner.", src:["garthe","slater"] };
    return { v:"ontrack", title:"Nutrition and training look aligned", text:"You're training consistently and gaining at a sensible pace (~0.1–1.2%/week) — about what supports muscle growth. Keep the progressive overload going and stay patient.", src:["garthe","sch17"] };
  }
  if(dir==="lose"){
    if(slope>-0.1) return { v:"nutrition", title:"Likely nutrition", text:"You're training consistently but your weight isn't trending down. Fat loss comes from a modest energy deficit — training can't outrun intake. Keeping protein high while you lift protects muscle as you lose.", src:["helms","morton"] };
    if(slope<-1.5) return { v:"nutrition", title:"Likely nutrition — slow it down", text:"You're losing quite fast (over ~1.5%/week). Aggressive deficits tend to cost muscle and performance; around 0.5–1%/week with high protein preserves more of what you've built.", src:["helms","garthe"] };
    return { v:"ontrack", title:"On track", text:"You're losing at a sustainable rate while still training — the sweet spot for keeping muscle through a cut. Keep lifting heavy and protein high.", src:["helms"] };
  }
  if(obj==="strength")
    return { v:"ontrack", title:"On track for strength", text:"Strength comes from progressive overload, not the scale — and your weight's about steady, which is fine. Keep adding a rep or a little load over time and stay consistent.", src:["sch17","sch16"] };
  if(obj==="fitness")
    return { v:"ontrack", title:"On track", text:"For general fitness the win is simply showing up — your weight's steady and you're training regularly. Keep the rhythm going.", src:["sch16"] };
  return { v:"training", title:"Training is the lever now", text:"Your weight's near maintenance, so progress now comes from training quality — progressive overload, enough weekly volume per muscle, and recovery.", src:["sch17","sch16"] };
}
function renderInsight(){
  const box=$("progInsight"); if(!box) return;
  const r=progressInsight();
  const none=!Object.keys(hist).length&&!cardioList().length; if(none) Object.assign(r,{ v:"more", title:"Nothing logged yet", text:"Your strength, balance, volume and cardio show here after your first session.", src:[] });
  const z=$("insightZone"), was=z.classList.contains("none"); z.className="insight mefold v-"+r.v; z.classList.toggle("none",none); if(none!==was) z.open=none; $("progInsightT").textContent=r.title; $("progInsightK").hidden=none||r.v==="more"||r.v==="ontrack"; box.textContent=r.text;
  const sb=$("progSrcBox"), sl=$("progSrc");
  if(r.src && r.src.length){ sb.style.display=""; sl.innerHTML=r.src.map(srcLi).join(''); }
  else sb.style.display="none";
}
// ===== plan forecast — projects expected growth from the plan's weekly volume per muscle =====
// Weekly sets per muscle from the rotation workouts (rotate:false alternates excluded), scaled by how many
// sessions/week you actually run vs how many distinct workouts the rotation has.
function planWeeklySets(plan){
  const rot=(plan.workouts||[]).filter(w=>w.rotate!==false);
  const totals={};
  rot.forEach(w=>(w.ex||[]).forEach(e=>{ if(!e.n) return; const groups=muscleFor(e.n), n=Math.max(1,parseInt(e.s)||3);
    groups.forEach((g,i)=> totals[g]=(totals[g]||0)+(i===0?n:n*0.5)); }));
  // scale per-rotation volume to per-week by how often you actually run it; cap at 1.2× so an ambitious
  // declared frequency on a short rotation doesn't over-promise weekly sets.
  const nW=rot.length||1, perWk=planSessionsPerWeek(plan)||nW, scale=Math.min(1.2, perWk/nW);
  const wk={}; Object.keys(totals).forEach(g=> wk[g]=totals[g]*scale);
  return wk;
}
// Evidence-based outlook (sch17 dose-response; drr volume weighting; rpvol MEV/MAV landmarks ~10→20 sets).
// Honest by design: no promised cm/kg — it reports the dose vs the growth window and what to fix.
function planForecast(plan){
  plan = plan || activePlan();
  const wk = planWeeklySets(plan);
  const major=["Chest","Lats","Upper Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
  const trained=major.filter(m=>(wk[m]||0) >= 1);
  if(trained.length < 3)
    return { v:"more", title:"Pick a plan to see its outlook", text:"Choose or build a training plan and this projects, muscle by muscle, whether its weekly volume is set to grow you, hold you, or fall short.", src:[] };
  const grow=[], under=[], over=[];
  trained.forEach(m=>{ const s=wk[m]||0;
    if(s < WEEKLY_SET_MAINT) under.push(m);          // below maintenance
    else if(s >= WEEKLY_SET_MIN && s <= 20) grow.push(m);   // productive growth window
    else if(s > 20) over.push(m);                    // past the productive range
    /* else WEEKLY_SET_MAINT..WEEKLY_SET_MIN = maintenance dose */ });
  const hyp=planScores(plan).hyp, perWk=planSessionsPerWeek(plan), novice=(settings.sessions||0)<30, obj=settings.objective;
  const sh=g=>MSHORT[g]||g, listm=arr=>listWords(arr.slice(0,3).map(sh))+(arr.length>3?", and more":"");
  let v, title, text;
  if(perWk < 2){
    v="training"; title="Forecast: train a little more often";
    text="As written this plan runs about "+perWk+" session"+(perWk===1?"":"s")+" a week. Most muscles grow best trained ~2× a week, so frequency is the biggest lever here before anything else.";
  } else {
    const growN=grow.length, t=trained.length;
    const qual = hyp>=4 ? " on high-quality, stretch-loaded moves" : hyp>=3.3 ? " on solid exercise picks" : "";
    const horizon = novice ? "As a newer lifter, expect noticeable gains over the first 8–12 weeks" : "Expect steady gains over 8–12 weeks";
    if(under.length >= Math.ceil(t/2)){
      v="training"; title="Forecast: under-dosed to grow";
      text = under.length+" of "+t+" trained muscles get under ~"+WEEKLY_SET_MAINT+" hard sets a week — below what holds size, let alone builds it. Add sets to "+listm(under)+" to turn this into a growth plan.";
    } else if(growN >= Math.round(t*0.6)){
      v="grow"; title="Forecast: strong growth potential";
      text = growN+" of "+t+" trained muscles get a growth dose (≈"+WEEKLY_SET_MIN+"–20 hard sets/week)"+qual+". "+horizon+" if you add a rep or a little load most weeks.";
    } else if(growN >= Math.max(1, Math.round(t*0.3))){
      v="ontrack"; title="Forecast: steady, room to push";
      text = growN+" of "+t+" muscles get a growth dose; the rest sit around maintenance. "+horizon+" — fastest in the well-dosed groups. Nudge a few more past ~"+WEEKLY_SET_MIN+" sets to grow across the board.";
    } else {
      v="maintenance"; title="Forecast: maintenance-level volume";
      text = "Most muscles get a maintenance dose (~"+WEEKLY_SET_MAINT+"–"+WEEKLY_SET_MIN+" sets/week)"+qual+" — enough to hold size and keep building strength through progressive overload, but under the ~"+WEEKLY_SET_MIN+"–20 sets that drive much new growth. Add a set or two to the muscles you most want to grow.";
    }
    if(under.length && !(under.length >= Math.ceil(t/2))) text += " "+(under.length===1?sh(under[0])+" is":listm(under)+" are")+" under ~"+WEEKLY_SET_MAINT+" sets — too little to hold; add a couple if they matter to you.";
    if(over.length) text += " "+(over.length===1?sh(over[0])+" sits":listm(over)+" sit")+" above ~20 sets — past the productive range for most, so more won't help.";
  }
  if(obj==="strength") text += " For strength, keep the main lifts heavy and add load before reps.";
  else if(obj==="fatloss" && !hsHide()) text += " In a deficit this volume is about protecting the muscle you have — keep the loads up.";
  const src=["sch17","drr","rpvol"]; if(perWk<2) src.unshift("sch16");
  return { v, title, text, src };
}
// Per-muscle plan outlook: classify each muscle the plan prescribes by its weekly sets vs the landmarks.
function planMuscleStates(plan){
  const wk=planWeeklySets(plan||activePlan());
  const major=["Chest","Lats","Upper Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
  const out=[];
  major.forEach(g=>{ const s=wk[g]||0; if(s<1 || NO_TARGET.has(g)) return;
    let st = s<WEEKLY_SET_MAINT ? "shrink" : s>HIGH_SET_CAP ? "over" : s>=WEEKLY_SET_MIN ? "grow" : "hold";
    out.push({g, sets:s, state:st}); });
  const rank={shrink:0, hold:1, over:2, grow:3};
  out.sort((a,b)=> rank[a.state]-rank[b.state] || b.sets-a.sets);
  return out;
}
const PLAN_ARROW={grow:"↑", hold:"→", shrink:"↓", over:"≈"};
// Plan outlook block for the About-this-plan sheet: verdict + per-muscle chips + sources.
function planOutlookHTML(plan){
  plan=plan||activePlan();
  const r=planForecast(plan);
  let h='<div class="ed-label">Your plan’s outlook</div>';
  h+='<div class="insight v-'+r.v+'" style="margin:0;"><div class="ititle">'+esc(r.title)+'</div><div class="itext">'+esc(r.text)+'</div>';
  const pm=planMuscleStates(plan);
  if(pm.length){
    h+='<div class="pmgrid">'+pm.map(p=>'<span class="gchip '+p.state+'" title="'+esc(p.g+" · ~"+round1(p.sets)+" sets/wk in this plan")+'">'+esc(MSHORT[p.g]||p.g)+' <span class="garrow">'+PLAN_ARROW[p.state]+'</span></span>').join('')+'</div>'
      +'<p class="pmcap">By muscle, from the plan’s weekly sets · ↑ growth dose · → maintenance · ↓ under-dosed · ≈ past the productive range.</p>';
  }
  h+='</div>';
  h+='<p class="fcnote" style="margin-top:8px;">'+WP_LINK+'</p>';   // plan forecast = white paper §plan forecast
  if(r.src&&r.src.length) h+='<details class="hsrc" style="margin-top:8px;"><summary>Sources</summary><ul>'+r.src.map(srcLi).join('')+'</ul></details>';
  return h;
}
// Muscle-size projection — now drawn inside the Strength detail sheet (see renderStrength). Sets _fcF so
// the strength summary can show a size-outlook line and the By-muscle toggle can redraw.
function renderGrowthForecast(){
  if(!$("fcChart")) return;
  const f=(typeof growthForecast==="function")?growthForecast():null;
  _fcF=f; if(!f) return;
  drawForecast(f); drawForecastSens(f);
}
let _fcF=null;   // last computed forecast, reused by the strength summary line
// ===== customisable Me tiles — reorder (drag in edit mode) and show/hide, persisted per user =====
const TILE_ICON = { eye:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeoff:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M1 1l22 22M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>' };
const tileHidden=()=> settings.meTileHidden||[];
// Apply user visibility: a hidden tile gets .tile-off (CSS hides it, or dims it while editing so it can be
// re-enabled). A class — not inline display — so it never fights the forecast/ledger tiles' own data-driven show/hide.
function applyTileVisibility(){
  const c=$("meTiles"); if(!c) return; const hid=new Set(tileHidden());
  c.querySelectorAll(".metile").forEach(el=>{ const off=hid.has(el.dataset.tile);
    el.classList.toggle("tile-off", off); el.classList.remove("wide");
    const b=el.querySelector(".tilehide"); if(b){ b.innerHTML=off?TILE_ICON.eyeoff:TILE_ICON.eye; b.title=off?"Show tile":"Hide tile"; } });
  const on=[...c.querySelectorAll(".metile:not(.tile-off)")]; if(on.length%2) on[on.length-1].classList.add("wide");   // an odd last tile takes the row
  const none=!Object.keys(hist).length&&!cardioList().length; c.hidden=$("meProgZone").querySelector(".tilebtns").hidden=none;   // nothing logged: one line says so (renderInsight)
}
const TILE_DEFAULT = ["strength","balance","progress","cardio"];   // forecast merged into strength; data-tile ids match the summary cards
function applyTileOrder(){
  const c=$("meTiles"); if(!c) return;
  const present=new Set([...c.querySelectorAll(".metile")].map(el=>el.dataset.tile));
  const order=(settings.meTileOrder||[]).filter(t=>present.has(t));
  // Insert any present tile missing from the saved order at its DEFAULT slot (next to its default
  // neighbour) rather than blindly at the end — so a newly added/reprioritised tile lands where it
  // belongs even for a user who already has a saved order. Truly-unknown tiles fall through to the end.
  TILE_DEFAULT.forEach((t,i)=>{ if(present.has(t) && !order.includes(t)){
    let pos=order.length;
    for(let j=i-1;j>=0;j--){ const p=order.indexOf(TILE_DEFAULT[j]); if(p>=0){ pos=p+1; break; } }
    order.splice(pos,0,t);
  }});
  present.forEach(t=>{ if(!order.includes(t)) order.push(t); });
  order.forEach(t=>{ const el=c.querySelector('.metile[data-tile="'+t+'"]'); if(el) c.appendChild(el); });
  applyTileVisibility();
}
async function saveTileOrder(){
  const c=$("meTiles"); if(!c) return;
  settings.meTileOrder=[...c.querySelectorAll(".metile")].map(t=>t.dataset.tile);
  await sset("settings",settings);
}
(function initTileReorder(){
  const c=$("meTiles"); if(!c) return;
  // one show/hide button per tile, dropped into its header (revealed only in edit mode)
  c.querySelectorAll(".metile").forEach(el=>{ const hd=el.querySelector(".panelhd");
    if(hd && !hd.querySelector(".tilehide")){
      const b=document.createElement("button"); b.type="button"; b.className="tilehide"; b.setAttribute("aria-label","Show or hide this tile");
      hd.appendChild(b);
      b.addEventListener("pointerdown", e=>e.stopPropagation());   // don't start a drag from the toggle
      b.addEventListener("click", e=>{ e.stopPropagation(); e.preventDefault();
        const id=el.dataset.tile, s=new Set(tileHidden()); if(s.has(id)) s.delete(id); else s.add(id);
        settings.meTileHidden=[...s]; sset("settings",settings); applyTileVisibility(); haptic(8); });
    } });
  // edit-mode toggle: reveals grips + hide buttons and turns on drag-to-reorder
  const eb=$("tileEdit"), rb=$("tileReset");
  function setEdit(on){ c.classList.toggle("editing", on); if(eb) eb.textContent=on?"Done":"Edit"; if(rb) rb.style.display=on?"":"none"; if(!on) saveTileOrder(); }
  if(eb) eb.onclick=()=> setEdit(!c.classList.contains("editing"));
  if(rb) rb.onclick=()=>{ settings.meTileOrder=null; settings.meTileHidden=[]; sset("settings",settings);
    TILE_DEFAULT.forEach(t=>{ const el=c.querySelector('.metile[data-tile="'+t+'"]'); if(el) c.appendChild(el); });
    applyTileVisibility(); toast&&toast("Tiles reset"); };
  // drag-to-reorder (edit mode): the whole tile lifts and follows the finger, a dashed placeholder shows
  // where it will drop, so it's obvious what's grabbed and where it's going.
  let drag=null, ph=null, dx=0, dy=0, ox=0, oy=0;
  c.addEventListener("pointerdown", e=>{
    if(!c.classList.contains("editing")) return;
    const el=e.target.closest(".metile"); if(!el || el.classList.contains("tile-off") || e.target.closest(".tilehide")) return;
    e.preventDefault(); drag=el;
    const r=el.getBoundingClientRect(); dx=e.clientX-r.left; dy=e.clientY-r.top;
    ph=document.createElement("div"); ph.className="tileph"; ph.style.height=r.height+"px";
    el.parentNode.insertBefore(ph, el);
    // a transformed #track is the containing block for position:fixed, so offset by it
    const t=c.closest("#track"), cb=t&&getComputedStyle(t).transform!=="none"?t.getBoundingClientRect():{left:0,top:0}; ox=cb.left; oy=cb.top;
    el.style.width=r.width+"px"; el.style.left=(r.left-ox)+"px"; el.style.top=(r.top-oy)+"px"; el.classList.add("dragging");
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
    haptic(12);
  });
  c.addEventListener("pointermove", e=>{ if(!drag) return; e.preventDefault();
    drag.style.top=(e.clientY-dy-oy)+"px"; drag.style.left=(e.clientX-dx-ox)+"px";
    const sibs=[...c.querySelectorAll(".metile:not(.dragging)")]; let placed=false;
    for(const s of sibs){ const r=s.getBoundingClientRect(); if(e.clientY<r.top || (e.clientY<r.bottom && e.clientX<r.left+r.width/2)){ if(ph.nextSibling!==s) c.insertBefore(ph,s); placed=true; break; } }
    if(!placed) c.appendChild(ph);
  });
  const end=e=>{ if(!drag) return;
    c.insertBefore(drag, ph); ph.remove(); ph=null;
    drag.classList.remove("dragging"); drag.style.width=drag.style.left=drag.style.top="";
    try{ drag.releasePointerCapture(e.pointerId); }catch(_){}
    drag=null; saveTileOrder(); haptic(8);
  };
  c.addEventListener("pointerup", end);
  c.addEventListener("pointercancel", end);
})();
// ===== Part II: prediction ledger — predict → observe → re-parameterize =====
// Mirrors research/ledger-core.mjs (the reference implementation; keep the two in sync). The protocol
// is fixed ex ante in CALIBRATION-PLAN.md: at most one forecast per exercise per epoch week, emitted
// BEFORE the outcome exists with the posterior then in force frozen into the record; scoring writes
// only the outcome block and never touches a prediction; the per-user response multiplier is updated
// from scored errors by a conjugate Normal–Normal step on the log scale, relinearized at the posterior
// mean. Retrodictions (retro:true) never feed calibration. Outcomes are scored with the Epley K frozen
// at emission so a later K recalibration can't move the goalposts of an existing prediction.
const LG={WK:7*86400000, H:4, R0:0.0075, V:3, RMAX:30, THV:0.1225, MUSV:0.0225, SIG2U:0.000625, SIG2F:0.000025,
  SIGOBS:0.02, MINW:3, MINOUT:1, MUSN:6, REEST:8, Z80:1.2815515655446004, CLAMP:[Math.log(0.2),Math.log(3)],
  PSC:1/6,        // effective-info per record: 1/H from overlapping outcome windows, /1.5 more for residual dependence (SBC-calibrated)
  TAUS:5/Math.log(5),                 // strength dose-response scale (plan §12a): 80% attained by ~5 sets/wk, not 10 (≈3.107)
  BRHO:0.3, BSIGH:0.55, BSIGS:0.35, BMIN:10};   // strength→hypertrophy bridge (plan §12b): correlation, log-sd of each multiplier, activation gate
const lgWeek=d=>Math.floor(d/LG.WK);
// Strength dose-response (plan §12a): strength saturates with volume faster than hypertrophy
// (Pelland 2026), so the ledger uses its own curve rather than the hypertrophy doseStimulus().
const lgDoseStr=s=> s>0 ? 1-Math.exp(-s/LG.TAUS) : 0;
// Strength→hypertrophy bridge (plan §12b): the conditional distribution of the hypertrophy log-multiplier
// θ_H given the learned strength posterior θ_S~N(m,v), integrating over it. Mirrors bridgeThetaH in
// research/ledger-core.mjs. β=ρ·σ_H/σ_S; at ρ=0 it returns the unconditional draw N(0,σ_H).
const lgBridgeThetaH=(m,v)=>{ const b=LG.BRHO*LG.BSIGH/LG.BSIGS;
  return { m:b*m, sd:Math.sqrt(LG.BSIGH*LG.BSIGH*(1-LG.BRHO*LG.BRHO) + b*b*v) }; };
// Since version 3 a forecast is read from body-weight and free-weight lifts alone (plan, changelog v3): machines and cables
// enter neither the baseline, the trend, the sets nor what is learned. A body-weight lift counts with the body in its load;
// before, only the added weight counted, so those older records are no use. Records that are out stay in the ledger.
const lgUses=r=>!r.retro && strengthLift(r.x) && (r.v>=3 || !isBW(r.x));
function lgFreshCalib(){ return {v:3, th:{m:0,v:LG.THV}, mus:{}, sig2u:LG.SIG2U, nsc:0, ss:0, so2s:0, mv2s:0}; }
function lgNormCdf(z){ const t=1/(1+0.3275911*Math.abs(z)/Math.SQRT2);
  const e=1-t*(0.254829592+t*(-0.284496736+t*(1.421413741+t*(-1.453152027+t*1.061405429))))*Math.exp(-z*z/2);
  return z>=0 ? 0.5*(1+e) : 0.5*(1-e); }
function lgCrps(y,mu,sd){ if(!(sd>0)) return Math.abs(y-mu); const z=(y-mu)/sd;
  return sd*( z*(2*lgNormCdf(z)-1) + 2*Math.exp(-z*z/2)/Math.sqrt(2*Math.PI) - 1/Math.sqrt(Math.PI) ); }
// Weekly per-exercise peaks/entries and per-muscle effective sets & peaks, on ABSOLUTE epoch weeks
// (fixed buckets — "the outcome of week k" must not depend on when it is computed).
function lgWeekly(K){ const byEx={}, musSets={}, musPeak={};
  Object.keys(hist).filter(freeLift).forEach(name=>{ const gs=muscleFor(name), lift=strengthLift(name);
    const ex=byEx[name]={peak:{}, n:{}, reps:{}, effs:{}, g:gs[0]||null};
    (hist[name]||[]).forEach(e=>{ const k=lgWeek(e.d), eff=effortOf(e), ns=e.n!=null?+e.n:1;
      gs.forEach((g,gi)=>{ const m=musSets[g]=musSets[g]||{}; m[k]=(m[k]||0)+ns*eff*(gi===0?1:0.5); });
      const w=lift?liftLoad(name,e):0, r=parseInt(e.r)||0;
      if(w>0&&r>0){ const p=w*(1+r/K);
        if(p>(ex.peak[k]||0)){ ex.peak[k]=p; ex.reps[k]=r; } ex.n[k]=(ex.n[k]||0)+1; (ex.effs[k]=ex.effs[k]||[]).push(eff);
        if(gs[0]){ const mp=musPeak[gs[0]]=musPeak[gs[0]]||{}; if(p>(mp[k]||0)) mp[k]=p; } } }); });
  return {byEx,musSets,musPeak}; }
const lgWinMean=(m,a,b)=>{ let s=0; for(let k=a;k<=b;k++) s+=m[k]||0; return s/(b-a+1); };
const lgWinMeanPos=(m,a,b)=>{ let s=0,n=0; for(let k=a;k<=b;k++){ const v=m[k]||0; if(v>0){ s+=v; n++; } } return n?s/n:null; };
const lgWinMax =(m,a,b)=>{ let x=0; for(let k=a;k<=b;k++){ const v=m[k]||0; if(v>x) x=v; } return x; };
// Recent dose & overload trend for a muscle at as-of week k (3-week windows on absolute weeks). Since forecast version 2
// each lift is compared with itself and a missed week is no change of sets (plan, changelog v2.1).
// Dose means keep untrained weeks as zeros (the dose really was zero); the load trend averages trained
// weeks only — zeros in a PEAK series read "didn't train" as "got weaker" and bias the calibration.
function lgMuscleState(wk,g,k){ const S=wk.musSets[g]||{}, arr=[5,4,3,2,1,0].map(i=>S[k-i]||0), D=lgWinMean(S,k-2,k), v=setTrend(arr); let s=0,n=0;
  Object.keys(wk.byEx).forEach(x=>{ const ex=wk.byEx[x]; if(ex.g!==g) return; const e=lgWinMeanPos(ex.peak,k-5,k-3), r=lgWinMeanPos(ex.peak,k-2,k); if(e!=null&&r!=null){ s+=Math.log(r/e); n++; } });
  const tS=v?v.r:null, tL=n?Math.exp(s/n):null, trend=(tS==null&&tL==null)?null:Math.max(tS!=null?tS:0, tL!=null?tL:0);
  return {D,trend,rho:[2,1,0].reduce((q,i)=>q+lgDoseStr(S[k-i]||0),0)/3}; }   // the mean of the weeks' stimuli: the curve flattens, so at the mean dose a skipped week would read as nearly a full one
const lgOverload=t=> (t==null||t>=0.97) ? 1 : (t>=0.75 ? 0.5 : 0.15);
// Robust measurement sd of an exercise's weekly log-peak: successive diffs, median-detrended, MAD→sd, /√2.
function lgObsSigma(ex){ const ks=Object.keys(ex.peak).map(Number).sort((a,b)=>a-b); const d=[];
  for(let i=1;i<ks.length;i++) d.push(Math.log(ex.peak[ks[i]]/ex.peak[ks[i-1]]));
  if(d.length<4) return LG.SIGOBS;
  const med=a=>{ const s=[...a].sort((x,y)=>x-y); return s[Math.floor(s.length/2)]; };
  const m0=med(d); return Math.max(0.005, 1.4826*med(d.map(x=>Math.abs(x-m0)))/Math.SQRT2); }
// Emit forecasts for every exercise trained in the as-of week (gates per plan §6); freezes inputs + posterior.
function lgEmit(now){ const K=effortRepDenom(), k=lgWeek(now), wk=lgWeekly(K), out=[];
  const have=new Set(ledger.map(r=>r.x+"|"+r.k));
  Object.keys(wk.byEx).forEach(x=>{ const ex=wk.byEx[x];
    if(!ex.g || have.has(x+"|"+k) || !(ex.n[k]>0)) return;
    let prior=0; Object.keys(ex.n).forEach(w=>{ if(+w<=k) prior++; }); if(prior<LG.MINW) return;
    const base=lgWinMax(ex.peak,k-1,k); if(!(base>0) || lgWinMax(ex.reps,k-1,k)>LG.RMAX) return;   // a best set of more than 30 reps is endurance
    const st=lgMuscleState(wk,ex.g,k);
    const effs=[].concat(ex.effs[k-2]||[], ex.effs[k-1]||[], ex.effs[k]||[]);
    const eta=effs.length? effs.reduce((a,b)=>a+b,0)/effs.length : 1;
    const rho=st.rho, o=lgOverload(st.trend), mu0=LG.H*LG.R0*rho*eta*o;   // strength dose-response (plan §12a)
    const mus=calib.mus[ex.g], musM=(mus&&mus.n>=LG.MUSN)?mus.m:0, musV=(mus&&mus.n>=LG.MUSN)?mus.v:LG.MUSV;
    const th=calib.th.m+musM, thv=calib.th.v+musV, mu=mu0*Math.exp(th), so2=Math.pow(lgObsSigma(ex),2);
    let sd=Math.sqrt(mu*mu*thv + calib.sig2u + 2*so2); if(st.trend==null) sd*=1.25;
    out.push({ id:x+"|"+k, v:LG.V, t:now, k, x, g:ex.g, h:LG.H, mu, sd,
      in:Object.assign({ D:st.D, rho, eff:eta, trend:st.trend, o, base, mu0, so2, K, thm:th, thv },
        isBW(x)&&bwAt(now)==null ? { kg:bwNow() } : {}),   // no weigh-in yet: the assumed body weight stays with the record, so a first weigh-in is no jump in strength
      retro:false, st:"pending" }); });
  return out; }
// Score matured records (outcome window complete). Writes ONLY the out block; predictions stay frozen.
// Outcome is endpoint-to-endpoint with SYMMETRIC 2-week windows (best peak of weeks k+H-1..k+H vs the
// 2-week baseline) — asymmetric max windows carry an order-statistics bias that skews calibration.
function lgScore(now){ const wNow=lgWeek(now), scored=[];
  ledger.forEach(rec=>{ if(rec.st!=="pending" || wNow<=rec.k+rec.h) return;
    const K=(rec.in&&rec.in.K)||30; let nOut=0, ahead=0;
    (hist[rec.x]||[]).forEach(e=>{ const w=lgWeek(e.d); if(w<rec.k+rec.h-1||w>rec.k+rec.h) return;
      const wt=rec.v>=3?liftLoad(rec.x,e,rec.in.kg):parseFloat(e.w)||0, r=parseInt(e.r)||0; if(!(wt>0&&r>0)) return;
      nOut++; const p=wt*(1+r/K); if(p>ahead) ahead=p; });
    if(nOut<LG.MINOUT || !(ahead>0)){ rec.st="unscorable"; rec.out={scoredAt:now}; return; }
    const y=Math.log(ahead/rec.in.base), z=(y-rec.mu)/rec.sd;
    rec.st="scored"; rec.out={ y, pit:lgNormCdf(z), crps:lgCrps(y,rec.mu,rec.sd), hit80:Math.abs(z)<=LG.Z80?1:0, scoredAt:now };
    scored.push(rec); });
  return scored; }
// Conjugate posterior update from one scored record (plan §5) — relinearized at the current mean.
function lgUpdate(rec){ if(!lgUses(rec) || rec.st!=="scored") return;
  const mu0=rec.in.mu0, so2=rec.in.so2, y=rec.out.y; if(!(mu0>0)) return;
  const s2=calib.sig2u+2*so2;
  const muU=mu0*Math.exp(calib.th.m), thObs=calib.th.m+(y-muU)/muU, prec=LG.PSC*muU*muU/s2;
  const p0=1/calib.th.v, p1=p0+prec;
  calib.th.m=Math.min(LG.CLAMP[1], Math.max(LG.CLAMP[0], (p0*calib.th.m+prec*thObs)/p1)); calib.th.v=1/p1;
  const mus=calib.mus[rec.g]=calib.mus[rec.g]||{m:0,v:LG.MUSV,n:0};
  const muG=mu0*Math.exp(calib.th.m+mus.m), dObs=mus.m+(y-muG)/muG, gp=LG.PSC*muG*muG/s2, q0=1/mus.v, q1=q0+gp;
  mus.m=(q0*mus.m+gp*dObs)/q1; mus.v=1/q1; mus.n++;
  calib.nsc++; calib.ss+=Math.pow(y-rec.mu,2); calib.so2s+=2*so2; calib.mv2s+=rec.mu*rec.mu*rec.in.thv;
  if(calib.nsc%LG.REEST===0) calib.sig2u=Math.max(LG.SIG2F, (calib.ss-calib.so2s-calib.mv2s)/calib.nsc); }
// What was learned before version 3 came from machines too: learn it again from the scored records that still count, in the
// order they were scored. Runs once, and again if a device with an older version sends its state.
function lgReady(){ if(calib && calib.v>=3) return false; setCalib(lgFreshCalib());
  ledger.filter(r=>r.st==="scored"&&lgUses(r)).sort((a,b)=>a.out.scoredAt-b.out.scoredAt||a.k-b.k).forEach(lgUpdate); return true; }
// Aggregate metrics over the scored records that count (plan §8): coverage, CRPS, skill vs fixed baselines.
function lgMetrics(){ const recs=ledger.filter(r=>lgUses(r)&&r.st==="scored").sort((a,b)=>a.k-b.k);
  const n=recs.length, uns=ledger.filter(r=>lgUses(r)&&r.st==="unscorable").length;
  if(!n) return {n:0, unscorable:uns};
  let hits=0, crps=0, b0=0, b1=0, sdS=0; const trail=[];
  recs.forEach(r=>{ hits+=r.out.hit80; crps+=r.out.crps; sdS+=r.sd;
    b0+=lgCrps(r.out.y,0,r.sd);
    const drift=trail.length? trail.reduce((a,b)=>a+b,0)/trail.length : 0;
    b1+=lgCrps(r.out.y,drift,r.sd); trail.push(r.out.y); });
  return { n, unscorable:uns, coverage80:hits/n, meanCRPS:crps/n, sharpness:sdS/n,
    skillVsNoChange:1-crps/b0, skillVsDrift:1-crps/b1 }; }
// The tick: score what matured → update the posterior → (on workout save) emit this week's forecasts.
async function ledgerTick(emit){
  const now=Date.now(); let dirty=lgReady();
  const scored=lgScore(now); if(scored.length){ scored.forEach(lgUpdate); dirty=true; }
  if(emit){ const recs=lgEmit(now); if(recs.length){ ledger.push(...recs); dirty=true; } }
  if(dirty){ await sset("predledger",ledger); await sset("calib",calib); }
  return dirty; }
// Me-page card: pending forecasts + calibration status. Numbers are shown only once ≥10 forecasts
// are scored (plan §11.4); before that the card says it is calibrating, not pretending.
// "The adjusted model, learning": the response multiplier the model actually used for each forecast
// (exp of the frozen posterior mean), averaged per emission week with its 95% band — watch it converge.
function drawLedgerMultiplier(recs){
  const c=$("slML"); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const byWk={}; recs.forEach(r=>{ if(r.retro||!r.in||r.in.thm==null) return; (byWk[r.k]=byWk[r.k]||[]).push(r); });
  const wks=Object.keys(byWk).map(Number).sort((a,b)=>a-b);
  if(wks.length<2){ return; }
  const pts=wks.map(k=>{ const a=byWk[k]; const m=a.reduce((s,r)=>s+r.in.thm,0)/a.length, v=a.reduce((s,r)=>s+r.in.thv,0)/a.length;
    return { mult:Math.exp(m), lo:Math.exp(m-1.96*Math.sqrt(v)), hi:Math.exp(m+1.96*Math.sqrt(v)) }; });
  const l3=(getComputedStyle(document.documentElement).getPropertyValue('--l3')||'#888').trim(), ac=accentHex();
  ctx.font=cfont(W,"tick");
  const padL=Math.ceil(ctx.measureText("×1").width)+9, padR=12, padT=10, padB=20, n=pts.length;
  let lo=Math.min(1,...pts.map(p=>p.lo)), hi=Math.max(1,...pts.map(p=>p.hi)); const sp=Math.max(0.3,hi-lo); lo-=sp*0.1; hi+=sp*0.1;
  const x=i=> padL+(n<2?0:(i/(n-1))*(W-padL-padR)), y=v=> padT+(1-(v-lo)/(hi-lo))*(H-padT-padB);
  ctx.strokeStyle=hexAlpha(l3,.5); ctx.setLineDash([4,4]); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(padL,y(1)); ctx.lineTo(W-padR,y(1)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle=l3; ctx.font=cfont(W,"tick"); ctx.textAlign="right"; ctx.fillText("×1",padL-3,y(1)+4);
  // 95% band
  ctx.beginPath(); pts.forEach((p,i)=>{ const xx=x(i),yy=y(p.hi); i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy); });
  for(let i=n-1;i>=0;i--){ ctx.lineTo(x(i),y(pts[i].lo)); } ctx.closePath(); ctx.fillStyle=hexAlpha(ac,.14); ctx.fill();
  // multiplier line
  ctx.strokeStyle=ac; ctx.lineWidth=2.5; ctx.lineJoin="round"; ctx.beginPath(); pts.forEach((p,i)=>{ const xx=x(i),yy=y(p.mult); i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy); }); ctx.stroke();
  ctx.beginPath(); ctx.arc(x(n-1),y(pts[n-1].mult),4,0,7); ctx.fillStyle=ac; ctx.fill();
}
// "The forecast, graded": each scored prediction as (predicted %, actual %); the diagonal is a perfect call,
// dots on it = accurate. Green if the outcome landed inside the forecast's 80% band.
function drawLedgerPredActual(scored){
  const c=$("slPA"); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  if(scored.length<1) return;
  const pr=scored.map(r=>(Math.exp(r.mu)-1)*100), ac2=scored.map(r=>(Math.exp(r.out.y)-1)*100);
  const l3=(getComputedStyle(document.documentElement).getPropertyValue('--l3')||'#888').trim(), ac=accentHex();
  ctx.font=cfont(W,"tick"); const asc=Math.ceil(ctx.measureText("actual →").actualBoundingBoxAscent);
  const pad=Math.max(26, asc+18); let lim=Math.max(3,...pr.map(Math.abs),...ac2.map(Math.abs))*1.1;
  const x=v=> pad+((v+lim)/(2*lim))*(W-pad*2), y=v=> (H-pad)-((v+lim)/(2*lim))*(H-pad*2);
  // zero axes + y=x diagonal
  ctx.strokeStyle=hexAlpha(l3,.35); ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(x(0),pad); ctx.lineTo(x(0),H-pad); ctx.moveTo(pad,y(0)); ctx.lineTo(W-pad,y(0)); ctx.stroke();
  ctx.strokeStyle=hexAlpha(l3,.6); ctx.setLineDash([5,4]); ctx.beginPath(); ctx.moveTo(x(-lim),y(-lim)); ctx.lineTo(x(lim),y(lim)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle=l3; ctx.font=cfont(W,"tick"); ctx.textAlign="center"; ctx.fillText("predicted →",W/2,H-6); ctx.save(); ctx.translate(asc+8,H/2); ctx.rotate(-Math.PI/2); ctx.fillText("actual →",0,0); ctx.restore();
  scored.forEach((r,i)=>{ const hit=r.out.hit80; ctx.beginPath(); ctx.arc(x(pr[i]),y(ac2[i]),4,0,7);
    ctx.fillStyle=hit?ac:hexAlpha(l3,.55); ctx.fill(); });
}
// what the strength page shows: "" for all lifts, or one group (liftGroup in data.js)
const SL_GROUPS={ push:{ name:"push", eg:"push-ups, a bench press or an overhead press" }, pull:{ name:"pull", eg:"pull-ups, a dumbbell row or curls" }, legs:{ name:"leg", eg:"squats, lunges or a deadlift" } };
let _slG="";
document.querySelectorAll("#slSeg .s").forEach(o=> o.onclick=()=>{ _slG=o.dataset.g; renderStrength(); });
// One merged strength tile: overall-strength trend + 4-week forecast (headline + chart), a calibration line,
// a per-exercise breakdown (history + each lift's forecast), and the calibration-tracking plots.
function renderStrength(){
  const card=$("slCard"); if(!card) return; lgReady();
  const W=strengthWeeks(), si=strengthIndex(null,W), rows=exerciseProgress(W), hasLedger=ledger.some(lgUses), f=_fcF, none=Object.keys(hist).some(strengthLift)?"Needs a second week":Object.keys(hist).length?"Free or body weight only":"No sessions yet";
  card.style.display="";
  const r1=v=>Math.round(v*10)/10+0, s1=v=>(r1(v)>=0?"+":"")+r1(v).toFixed(1)+"%", cls=v=>r1(v)>=1?"grow":r1(v)<=-1?"shrink":"hold", ar=v=>r1(v)>=1?"↑":r1(v)<=-1?"↓":"→";
  const up=v=>r1(v)>=1?"up":r1(v)<=-1?"down":"";
  // SUMMARY card (Me tab): one glanceable line — overall strength, the 4-week forecast, and the size outlook
  const stat=$("slStat"), capL=$("slCapLine");
  if(si){ const pct=si.series[si.series.length-1].idx-100;
    if(stat) stat.innerHTML='<span class="'+up(pct)+'">'+s1(pct)+'</span>';   // colour carries the direction, as on Volume
    const idle=W.now-Math.max(...Object.values(W.seen)); if(capL) capL.textContent=idle>SI_KEEP?"until "+idle+" weeks ago":"over "+si.weeks+" week"+(si.weeks===1?"":"s");
    drawSummarySpark("slMini", si.series.map(p=>p.idx));
  } else if(f && f.base!=null){
    if(stat) stat.innerHTML='<span class="'+up(f.base)+'">'+(f.base>=0?"+":"")+f.base.toFixed(1)+'%</span> <span class="u">size</span>';
    if(capL) capL.textContent="projected, 16 weeks";
  } else { if(stat) stat.textContent="—"; if(capL) capL.textContent=none; }
  // DETAIL sheet: the switch between all lifts, push, pull and legs (each with its own change), then headline and chart of the choice
  if(!si) _slG="";   // nothing to switch between
  const seg=$("slSeg"), one=_slG?SL_GROUPS[_slG]:null, inG=n=>liftGroup(n)===_slG, sel=one?strengthIndex(inG,W):si;
  seg.hidden=!si;
  seg.querySelectorAll(".s").forEach(o=>{ const g=o.dataset.g, x=g?strengthIndex(n=>liftGroup(n)===g,W):si, p=x?x.series[x.series.length-1].idx-100:null;
    o.classList.toggle("active",g===_slG); const b=o.querySelector("b"); b.textContent=p==null?"–":s1(p); b.className=p==null?"":up(p); });
  const sum=$("exProgSum"), chart=$("exProgChart"), who=one?one.name+" strength":"strength"; sum.style.display="";
  const lastOf=Math.max(...Object.keys(W.seen).filter(n=>!one||inG(n)).map(n=>W.seen[n])), idle=W.now-lastOf, ago=n=>n===1?"last week":n+" weeks ago";
  if(sel){ const pct=r1(sel.series[sel.series.length-1].idx-100), gone=idle>SI_KEEP, wks=sel.weeks>1?sel.weeks+" weeks":"week", num='<span class="extr '+cls(pct)+'">'+s1(pct)+'</span>';
    let head = gone ? "Your "+who+(pct>=1?" rose — "+num:pct<=-1?" fell — "+num:" held steady")+" until "+ago(idle)
      : Math.abs(pct)>=1 ? (one?"Your "+who+(pct>0?" is rising":" has dipped"):pct>0?"You're getting stronger":"Your strength has dipped")+" — "+num+(one?"":" overall")+" over the last "+wks
      : "Your "+who+" is holding steady over the last "+wks;
    if(sel.forecast) head+=' <span class="exprogsub">Forecast: <span class="extr '+cls(sel.forecast.pct)+'">'+ar(sel.forecast.pct)+' '+s1(sel.forecast.pct)+'</span> over the next '+sel.forecast.weeks+' weeks.</span>';
    else head+=' <span class="exprogsub">'+(gone?"Nothing with free weights or body weight since then, so the line stays level.":"From "+sel.lifts+" lift"+(sel.lifts>1?"s, each":",")+" compared with itself.")+'</span>';
    sum.innerHTML=head; if(chart){ chart.style.display=""; drawStrengthIndex(sel); }
  } else { const eg="Do the same one twice, at least a week apart, for example "+(one?one.eg:"squats, push-ups or a dumbbell press")+".", none=isFinite(lastOf)&&idle>SI_KEEP;
    sum.innerHTML=(none?"No current "+(one?one.name:"strength")+" trend":one?"No "+one.name+" trend yet":"Your strength trend starts with a body-weight or free-weight lift")+' <span class="exprogsub">'+(none?"The last lift was "+ago(idle)+". ":"")+eg+'</span>'; if(chart) chart.style.display="none"; }
  $("slFcNote").hidden=!(sel&&sel.forecast);
  // calibration one-liner
  const m=lgMetrics(), cal=$("slCal");
  if(cal){
    if(m.n>=10){ const mu=Math.exp(calib.th.m), lo=Math.exp(calib.th.m-1.96*Math.sqrt(calib.th.v)), hi=Math.exp(calib.th.m+1.96*Math.sqrt(calib.th.v));
      cal.style.display=""; cal.textContent="Calibrated on "+m.n+" scored forecasts — 80% intervals hit "+Math.round(100*m.coverage80)+"% · skill vs drift "+s1(100*m.skillVsDrift)+" · your response ×"+mu.toFixed(2)+" (95%: ×"+lo.toFixed(2)+"–×"+hi.toFixed(2)+")"+(m.unscorable?" · "+m.unscorable+" unscorable":"");
    } else if(hasLedger){ cal.style.display=""; cal.textContent="Calibrating — "+m.n+" of 10 forecasts scored. Each prediction is recorded before the outcome exists, then graded against what you actually lift."; }
    else cal.style.display="none";
  }
  // by-exercise: history %change + each lift's 4-week forecast, tap → full chart
  const arrow={grow:"↑",hold:"→",shrink:"↓"};
  const row=r=>{ const col=MCOLOR[r.g]||"#888";
    const fc = r.fpct!=null ? ' <span class="exfc '+cls(r.fpct)+'">4w '+ar(r.fpct)+' '+s1(r.fpct)+'</span>' : '';
    return '<button type="button" class="exprow" data-ex="'+esc(r.name)+'">'
      +'<span class="exdot" style="background:'+col+'"></span>'
      +'<span class="exnm">'+esc(r.name)+'</span>'
      +sparkline(r.series, col)
      +'<span class="extr '+r.state+'">'+arrow[r.state]+' '+s1(r.pct)+'</span>'+fc+'</button>'; }, others=rows.filter(r=>!r.counts&&!r.old&&(!one||inG(r.name))), older=rows.filter(r=>r.old&&(!one||inG(r.name)));
  // in a group the lifts stand under their main muscle, which has a line of its own once two of its lifts have a trend
  const shown=rows.filter(r=>r.counts&&(!one||inG(r.name))), byMus=()=>[...new Set(shown.map(r=>r.g))].sort((a,b)=>MGROUPS.indexOf(a)-MGROUPS.indexOf(b)).map(g=>{ const rs=shown.filter(r=>r.g===g), x=rs.length>1?strengthIndex(n=>inG(n)&&muscleFor(n)[0]===g,W):null, p=x?x.series[x.series.length-1].idx-100:0;
    return '<div class="slmus"><span>'+esc(g)+'</span>'+(x?'<span class="extr '+cls(p)+'">'+ar(p)+' '+s1(p)+'</span>'+(x.forecast?'<span class="exfc '+cls(x.forecast.pct)+'">4w '+ar(x.forecast.pct)+' '+s1(x.forecast.pct)+'</span>':''):'')+'</div>'+rs.map(row).join(""); }).join("");
  $("slBy").textContent=one?"By muscle and exercise":"By exercise"; $("slAllNote").hidden=$("slGrpNote").hidden=!one;
  $("exProgList").innerHTML = (one?byMus():shown.map(row).join("")) + (others.length ? '<div class="ed-label">Not in the trend or forecast</div><p class="fcnote">Machines and cables, whose numbers differ from one machine to the next, and moves without a one-rep max, such as holds and crunches. Each is compared with itself.</p>'+others.map(row).join("") : "") + (older.length ? '<div class="ed-label">Not trained lately</div>'+older.map(row).join("") : "");
  // "How it's tracking" — the adjusted model (learning curve) + the forecast graded (predicted vs actual).
  const scored=ledger.filter(r=>lgUses(r) && r.st==="scored").sort((a,b)=>a.k-b.k);
  const emitted=ledger.filter(r=>lgUses(r) && r.in && r.in.thm!=null);
  const track=$("slTrack");
  if(track){
    if(emitted.length>=3 || scored.length>=1){
      track.style.display="";
      drawLedgerMultiplier(emitted);
      const cur=Math.exp(calib.th.m);
      $("slMLcap").textContent = "The multiplier scales the literature base rate to you: ×"+cur.toFixed(2)+" now"
        +(cur>1.05?" — you respond faster than average.":cur<0.95?" — you respond slower than average.":" — about average.")
        +" The band narrows as more forecasts are graded.";
      drawLedgerPredActual(scored);
      $("slPAcap").textContent = scored.length
        ? scored.length+" graded — dots on the dashed line were spot on; green landed inside the 80% band ("+Math.round(100*(m.coverage80||0))+"% did)."
        : "Predictions will plot here against what you actually lift, once the first 4-week window completes.";
    } else track.style.display="none";
  }
}
// ===== Monte Carlo growth forecast =====
// A probabilistic projection of muscle gain over 16 weeks, so the output is a distribution, not a false
// point estimate. Each of K runs draws literature-backed parameters and accumulates a weekly fractional gain
//   Δ_t = baseRate · indiv · ρ(D) · effort · overload · e^(−t/32)
// where ρ(D) is the dose–response (Schoenfeld 2017; Pelland 2026), effort scales with proximity to failure
// (Refalo 2023), overload is ~1 while progressing and drops without it (Plotkin 2022), and `indiv` is the
// inter-individual response multiplier — the dominant uncertainty — drawn lognormal to span the ±range Hubal
// 2005 observed (CSA change ≈ −2% … +59%). baseRate is training-age dependent (Damas 2016), the one
// literature-informed rather than tightly-pinned parameter; the wide bands own that uncertainty. Two paired
// scenarios (same draws): keep to the plan with its recommended progression, or hold the current pace and
// the lifter's own recent rate of load progress. It forecasts a plausible RANGE of gain, not a promise.
function growthForecast(){
  const AHEAD=16, N=PROG_WEEKS, K=500; lgReady();
  const setsS=progMuscleWeekly("sets"), lifts=progLifts();
  const muscles=MGROUPS.filter(g=>!NO_TARGET.has(g) && setsS[g].some(v=>v>0));
  if(muscles.length<2) return null;                 // need a little history to seed the projection
  const planWk=planWeeklySets(activePlan());
  const mean3=a=>{ const s=a.slice(-3); return s.length ? s.reduce((x,y)=>x+y,0)/s.length : 0; };
  const planDose={}, paceDose={};
  muscles.forEach(g=>{ planDose[g]=planWk[g]||0; paceDose[g]=mean3(setsS[g]); });
  // effort efficacy from logged proximity-to-failure (avg effort factor → 0.6..1)
  let ef=0, en=0; Object.keys(hist).forEach(n=>(hist[n]||[]).forEach(e=>{ ef+=effortOf(e); en++; }));
  const effort = en ? Math.min(1, 0.6+0.4*(ef/en)) : 0.85;
  // Overload factor a muscle earns from its own trend, the same the growth chips read: as sure as it is that its lifts are
  // rising (92% and more → full, as likely as not → maintenance, surely falling → none); full while the sets are rising.
  const paceOv=g=>{ const l=loadTrend(lifts[g]), v=setTrend(setsS[g]); if(v&&v.up) return 1; if(!l) return 0.5; return Math.max(0, Math.min(1, 0.5+(l.pUp-0.5)*0.5/(TREND.P-0.5))); };
  // base weekly rate (%/wk at full stimulus). Prefer the lifter's stated experience; otherwise infer it
  // from lifetime logged sessions (newer lifters gain faster — Damas 2016).
  const sess=settings.sessions||0;
  const baseRate = settings.exp==="beginner" ? 0.9 : settings.exp==="intermediate" ? 0.5 : settings.exp==="advanced" ? 0.28
    : sess<40 ? 0.9 : sess<150 ? 0.9-(sess-40)/110*0.5 : Math.max(0.25, 0.4-(sess-150)/500*0.15);
  // age and sex factors. Age: hypertrophy attenuates with age (Peterson 2011), ~1.0 to ~30 then declining.
  // Sex: relative hypertrophy is comparable between sexes (Roberts 2020), so the %-gain factor is ~1 for both
  // (sex is collected mainly for absolute-mass context). Both feed the same MC as multipliers.
  const age=+settings.age||0;
  const ageF = age>30 ? Math.max(0.5, 1-(age-30)*0.008) : 1;
  const sexF = 1;   // ≈ equal relative gains; kept as an explicit lever
  // seeded PRNG so the bands are stable across re-renders; paired draws for a fair plan-vs-pace comparison
  let s=987654321>>>0; const u=()=>((s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff);
  const nrm=(m,sd)=>{ const a=Math.max(1e-9,u()); return m+sd*Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*u()); };
  // Strength → hypertrophy bridge (plan §12b): once the ledger has learned this lifter's strength
  // response (≥10 scored forecasts, posterior tighter than the prior), condition the hypertrophy
  // multiplier on it. ρ is low on purpose — strength is a weak, neural-biased proxy for size — so this
  // shifts the muscle forecast modestly and barely narrows the band. Otherwise draw unconditionally.
  const bridged = !!(calib && calib.nsc>=LG.BMIN && calib.th && calib.th.v < LG.THV);
  const thH = bridged ? lgBridgeThetaH(calib.th.m, calib.th.v) : { m:0, sd:LG.BSIGH };
  const draws=[]; for(let k=0;k<K;k++) draws.push({ indiv:Math.exp(nrm(thH.m, thH.sd)) });
  const q=(arr,p)=>{ const a=arr.slice().sort((x,y)=>x-y); return a[Math.floor(p*(a.length-1))]; };
  // One weekly increment per muscle: hypertrophy above maintenance, atrophy below it (starved → negative).
  const inc=(d,rho,indiv,ov,aF,eff,bR,t)=> d>=WEEKLY_SET_MAINT
    ? bR*indiv*aF*sexF*rho*eff*ov*Math.exp(-t/32)          // hypertrophy
    : -0.4*indiv*(1-d/WEEKLY_SET_MAINT);                    // atrophy below maintenance (~0.4%/wk, Mujika)
  // Whole-body forecast = mean of the per-muscle trajectories, so the chart and the per-muscle bars agree.
  // ovOf(g) is the per-muscle overload factor (plan: full; pace: each muscle's own trend).
  function bands(doseMap,o){
    const ovOf=o.ovOf, eff=o.effort, aF=o.ageF, bR=o.baseRate;
    const rho={}, ov={}; muscles.forEach(g=>{ rho[g]=doseStimulus(doseMap[g]); ov[g]=ovOf(g); });
    const traj=Array.from({length:AHEAD+1},()=>[]);
    draws.forEach(dr=>{ let C=0; traj[0].push(0);
      for(let t=1;t<=AHEAD;t++){ let wk=0;
        muscles.forEach(g=>{ wk+=inc(doseMap[g],rho[g],dr.indiv,ov[g],aF,eff,bR,t); });
        C+=wk/muscles.length; traj[t].push(C);
      } });
    return { p10:traj.map(a=>q(a,0.1)), p50:traj.map(a=>q(a,0.5)), p90:traj.map(a=>q(a,0.9)) };
  }
  const full=()=>1.0, maint=()=>0.5;
  const baseOpts={ ovOf:full, effort, ageF, baseRate };
  const plan=bands(planDose,baseOpts), pace=bands(paceDose,{ ...baseOpts, ovOf:paceOv });
  // sensitivity: week-16 median gain when each key parameter is swung low↔high around the plan baseline
  const w16=b=>b.p50[AHEAD], ageFor=a=>a>30?Math.max(0.5,1-(a-30)*0.008):1, a0=age||30;
  const scaled=(dm,delta)=>{ const o={}; muscles.forEach(g=>o[g]=Math.max(0,dm[g]+delta)); return o; };
  const sens=[
    {label:"effort",       lo:w16(bands(planDose,{...baseOpts,effort:0.6})),        hi:w16(bands(planDose,{...baseOpts,effort:1.0}))},
    {label:"progression",  lo:w16(bands(planDose,{...baseOpts,ovOf:maint})),        hi:w16(bands(planDose,{...baseOpts,ovOf:full}))},
    {label:"volume ±3",    lo:w16(bands(scaled(planDose,-3),baseOpts)),             hi:w16(bands(scaled(planDose,3),baseOpts))},
    {label:"age ±15y",     lo:w16(bands(planDose,{...baseOpts,ageF:ageFor(a0+15)})),hi:w16(bands(planDose,{...baseOpts,ageF:ageFor(Math.max(18,a0-15))}))},
    {label:"experience",   lo:w16(bands(planDose,{...baseOpts,baseRate:0.28})),     hi:w16(bands(planDose,{...baseOpts,baseRate:0.9}))},
  ];
  // per-muscle projected gain — the median run of the SAME per-muscle model the chart averages, so a
  // muscle's bar and the whole-body line stay consistent. The median individual is exp(thH.m): 1 without
  // the bridge, or the strength-personalised centre once the bridge is active (lognormal median).
  const medIndiv=Math.exp(thH.m);
  const permusc=(doseMap, ovOf)=> muscles.map(g=>{
    const d=doseMap[g], rho=doseStimulus(d), ov=ovOf(g); let C=0;
    for(let t=1;t<=AHEAD;t++) C+=inc(d,rho,medIndiv,ov,ageF,effort,baseRate,t);
    return { g, gain:C };
  }).sort((a,b)=>b.gain-a.gain);
  const perMuscle = { plan:permusc(planDose,full), pace:permusc(paceDose,paceOv) };
  return { plan, pace, ahead:AHEAD, n:muscles.length, base:w16(plan), sens, perMuscle, bridged };
}
function drawForecast(f, prog){
  prog = prog==null ? 1 : prog;
  const c=$("fcChart"); if(!c||!f) return;
  _figFns["fcChart"]=(p)=>drawForecast(f,p);
  const sub=$("fcSub"); if(sub) sub.textContent="projected muscle gain over the next "+f.ahead+" weeks · "+f.n+" muscles"+(f.bridged?" · personalised from your strength data":"");
  const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const cs=getComputedStyle(document.documentElement);
  const l3=(cs.getPropertyValue('--l3')||'#888').trim();
  const accent=accentHex(), blue=(cs.getPropertyValue('--series2')||'#4dabf7').trim();   // "current pace": grey under the Blue accent
  const x1=f.ahead, padT=14, padB=32;
  const hi=Math.max(f.plan.p90[x1], f.pace.p90[x1]);
  const lo=Math.min(0, f.plan.p10[x1], f.pace.p10[x1], ...f.plan.p10, ...f.pace.p10);  // allow negative (loss)
  const ymax=Math.max(2, Math.ceil(hi*1.1/2)*2), ymin=Math.min(0, Math.floor(lo*1.1/2)*2);
  const step=(ymax-ymin)>10?4:2, ticks=[];   // whole-number ticks (5 even steps gave 0, 2, 3, 5 …)
  for(let v=Math.ceil(ymin/step)*step; v<=ymax+1e-6; v+=step) ticks.push(v);
  const sgn=v=>(v>=0?"+":"")+v.toFixed(1)+"%";
  ctx.font=cfont(W,"tick"); const padL=Math.ceil(Math.max(...ticks.map(v=>ctx.measureText(v+"%").width)))+14;
  ctx.font=cfont(W,"label"); const lpx=parseInt(ctx.font.split(" ")[1],10)||12, dotR=Math.max(2,lpx*.26);
  const padR=Math.ceil(Math.max(ctx.measureText(sgn(f.plan.p50[x1])).width, ctx.measureText(sgn(f.pace.p50[x1])).width)+dotR*2+lpx*.35)+13;
  const X=w=> padL + (w/x1)*(W-padL-padR);
  const Y=v=> padT + (1-(v-ymin)/(ymax-ymin))*(H-padT-padB);
  ctx.font=cfont(W,"tick"); ctx.textAlign="right";
  ticks.forEach(v=>{ const y=Y(v), zero=Math.abs(v)<1e-6;
    ctx.strokeStyle=hexAlpha(l3, zero?.5:.18); ctx.lineWidth=zero?1.2:1; ctx.beginPath(); ctx.moveTo(padL,y); ctx.lineTo(W-padR,y); ctx.stroke();
    ctx.fillStyle=l3; ctx.fillText(v+"%", padL-6, y+4); });
  // x labels sit inside the plot ends so "now" clears the y-tick column
  ctx.fillStyle=l3; ctx.textAlign="left"; ctx.fillText("now", X(0), H-padB+22); ctx.textAlign="right"; ctx.fillText("+"+x1+"w", X(x1), H-padB+22);
  ctx.save(); ctx.beginPath(); ctx.rect(0,0, padL+prog*(W-padL-padR)+2, H); ctx.clip();   // reveal the bands/lines left→right; axes stay
  const band=(b,hex)=>{ ctx.fillStyle=hexAlpha(hex,.15); ctx.beginPath();
    b.p90.forEach((v,i)=>{ const x=X(i), y=Y(v); i?ctx.lineTo(x,y):ctx.moveTo(x,y); });
    for(let i=b.p10.length-1;i>=0;i--){ ctx.lineTo(X(i), Y(b.p10[i])); }
    ctx.closePath(); ctx.fill(); };
  const line=(pts,color)=>{ ctx.strokeStyle=color; ctx.lineWidth=2.5; ctx.lineJoin="round"; ctx.lineCap="round"; ctx.beginPath(); pts.forEach((v,i)=>{ const x=X(i), y=Y(v); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }); ctx.stroke(); };
  band(f.pace, blue); band(f.plan, accent);
  line(f.pace.p50, blue); line(f.plan.p50, accent);
  ctx.restore();
  // end values sit in the right margin, outside the reveal clip, once the lines have arrived
  if(prog>=1){
    let yp=Y(f.plan.p50[x1]), yc=Y(f.pace.p50[x1]); if(Math.abs(yp-yc)<13){ const m=(yp+yc)/2; yp=m-7; yc=m+7; }
    ctx.font=cfont(W,"label"); ctx.textAlign="left";
    // ink numbers, each led by a dot in its line's colour (the colour stays on the mark, not the text)
    const ink=(cs.getPropertyValue('--ink')||'#1c1c1e').trim();
    const tag=(v,y,col)=>{ ctx.fillStyle=col; ctx.beginPath(); ctx.arc(X(x1)+5+dotR, y+4-lpx*.36, dotR, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle=ink; ctx.fillText(sgn(v), X(x1)+5+dotR*2+lpx*.35, y+4); };
    tag(f.plan.p50[x1], yp, accent); tag(f.pace.p50[x1], yc, blue);
  }
  const lg=$("fcLegend"); if(lg) lg.innerHTML='<span class="fclg"><i style="background:'+accent+'"></i>this plan</span><span class="fclg"><i style="background:'+blue+'"></i>current pace</span><span class="fclg"><i class="fcbandi"></i>10–90% range</span>';
}
// tornado: how much the 16-week median gain swings as each key parameter goes low↔high (around the plan)
function drawForecastSens(f, prog){
  prog = prog==null ? 1 : prog;
  const c=$("fcTornado"); if(!c||!f||!f.sens) return;
  _figFns["fcTornado"]=(p)=>drawForecastSens(f,p);
  // intuitive: rank the levers by how much they move your gain; each bar grows from the left, biggest first
  const rows=f.sens.map(s=>({label:s.label.replace(" ±3",""), impact:Math.abs(s.hi-s.lo)})).sort((a,b)=>b.impact-a.impact);
  if(!rows.length) return;
  c.height = Math.max(150, rows.length*40);          // same row rhythm as the by-muscle chart above
  const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const cs=getComputedStyle(document.documentElement);
  const l3=(cs.getPropertyValue('--l3')||'#888').trim(), ink=(cs.getPropertyValue('--ink')||'#000').trim();
  const accent=accentHex();
  const maxI=Math.max(0.5, ...rows.map(r=>r.impact));
  const val=r=>"±"+r.impact.toFixed(1)+"%";
  ctx.font=cfont(W,"label"); const padL=Math.ceil(Math.max(...rows.map(r=>ctx.measureText(r.label).width)))+18;   // label + 12 gap + 6 edge
  ctx.font=cfont(W,"value"); const padR=Math.ceil(Math.max(...rows.map(r=>ctx.measureText(val(r)).width)))+24;   // bar → value gap 16
  const padT=8, padB=8, rowH=(H-padT-padB)/rows.length;
  const trackX=padL, trackW=W-padL-padR;
  ctx.textBaseline="middle";
  rows.forEach((r,i)=>{ const cy=padT+i*rowH+rowH/2, bw=Math.max(3,trackW*(r.impact/maxI))*prog, bh=Math.min(15,rowH*0.42), rr=bh/2;
    ctx.fillStyle=hexAlpha(accent,.13); if(ctx.roundRect){ctx.beginPath();ctx.roundRect(trackX,cy-bh/2,trackW,bh,rr);ctx.fill();} else ctx.fillRect(trackX,cy-bh/2,trackW,bh);
    ctx.fillStyle=hexAlpha(accent,.9); if(bw>0.6){ if(ctx.roundRect){ctx.beginPath();ctx.roundRect(trackX,cy-bh/2,bw,bh,rr);ctx.fill();} else ctx.fillRect(trackX,cy-bh/2,bw,bh); }
    ctx.fillStyle=l3; ctx.textAlign="right"; ctx.font=cfont(W,"label"); ctx.fillText(r.label, padL-12, cy);
    ctx.fillStyle=ink; ctx.textAlign="right"; ctx.font=cfont(W,"value"); ctx.fillText(val(r), W-8, cy);
  });
  // actionable read-out: the biggest swing among the levers the lifter can actually change
  if(prog<1) return;
  const ACT={ effort:"push a little closer to failure on your hard sets",
              progression:"add a rep or a bit of load most weeks",
              "volume ±3":"add ~2–3 weekly sets to your lagging muscles" };
  const top=f.sens.map(s=>({label:s.label, sw:Math.abs(s.hi-s.lo), act:ACT[s.label]}))
                  .filter(s=>s.act).sort((a,b)=>b.sw-a.sw)[0];
  const cap=$("fcSensCap");
  if(cap) cap.textContent = top
    ? "Longer bar = bigger effect on your "+f.ahead+"-week gain; the % is how much that one thing could move it. Your biggest lever: "+top.label.replace(" ±3","")+" — "+top.act+"."
    : "Longer bar = bigger effect on your "+f.ahead+"-week gain; the % is how much that one thing could move it.";
}
// ================= automatic plan builder =================
const BUILD_POOL={
  chest:["Barbell Bench Press","Incline Barbell Press","Incline DB Press","Machine Chest Press","Weighted Dip","Dumbbell Bench Press","Cable Fly","Incline Dumbbell Fly","Low-to-High Cable Fly","Dumbbell Fly","Cable Crossover","Pec Deck","Machine Chest Fly","Push-Ups","Decline Push-Ups","Diamond Push-Ups","Incline Push-Ups","Kettlebell Floor Press","Dip","Dumbbell Floor Press","High-to-Low Cable Fly","Incline Cable Fly","Decline Cable Fly","Flat Bench Cable Fly","Single-Arm Cable Fly","Seated Cable Fly","Cable Chest Press","Decline Dumbbell Fly","Incline Machine Press","Iso-Lateral Chest Press","Smith Machine Bench Press","Smith Machine Incline Press"],
  lats:["Weighted Pull-Up","Pull-Up","Lat Pulldown","Chin-Up","Straight-Arm Pulldown","Dumbbell Pullover","One-Arm DB Row","Wide-Grip Pull-Up","Neutral-Grip Pull-Up","Neutral-Grip Lat Pulldown","Single-Arm Lat Pulldown","Machine Pullover","Iso-Lateral Pulldown"],
  upperback:["Chest-Supported Row","Bent-Over Row","Seated Row","One-Arm DB Row","T-Bar Row","Meadows Row","Face Pulls","Inverted / Backpack Row","Kettlebell Row","Pendlay Row","Seal Row","Machine High Row","Barbell Shrug","Dumbbell Shrug","Iso-Lateral Row","Low Row Machine","Machine Shrug","Cable Shrug"],
  lowerback:["Back Extension","Good Morning","Rack Pull","Superman","Romanian Deadlift","Reverse Hyperextension","Stiff-Leg Deadlift"],
  forearms:["Wrist Curl","Reverse Wrist Curl","Hammer Curl","Reverse Curl","Farmer's Carry","Dead Hang","Zottman Curl"],
  adductors:["Hip Adduction","Cable Adduction (inner)","Cossack Squat","Copenhagen Plank"],
  "glute med":["Hip Abduction","Cable Abduction","Banded Side Steps","Side-Lying Leg Raise","Clamshell"],
  shoulders:["Overhead Press","Seated DB Press","Machine Shoulder Press","Arnold Press","Pike Push-Ups","Kettlebell Overhead Press","Kettlebell Push Press","Kettlebell Clean & Press","Cable Front Raise","Smith Machine Overhead Press"],
  sidedelts:["Lateral Raise","Cable Lateral Raise","Dumbbell Lateral Raise","Machine Lateral Raise","Upright Row","Kettlebell High Pull","Leaning Cable Lateral Raise"],
  reardelts:["Rear Delt Fly","Face Pulls","Reverse Pec Deck","Cable Rear Delt Fly","Bent-Over Lateral Raise","Band Pull-Aparts","Prone Y-Raise","Cable Y-Raise"],
  triceps:["Overhead Triceps Extension","Triceps Pushdown","Close-Grip Bench Press","Skull Crusher","Diamond Push-Ups","Machine Triceps Extension","Bench Dip","Rope Pushdown","Rope Overhead Triceps Extension","Machine Dip"],
  biceps:["EZ-Bar Curl","Incline DB Curl","Hammer Curl","Cable Curl","Preacher Curl","Chin-Up","Machine Preacher Curl","Zottman Curl","Machine Biceps Curl","Bayesian Cable Curl"],
  quads:["Back Squat","Hack Squat","Leg Press","Front Squat","Goblet Squat","Leg Extension","Bulgarian Split Squat","Walking Lunge","Reverse Lunge","Step-Up","Sissy Squat","Wall Sit","Kettlebell Front Squat","Kettlebell Reverse Lunge","Kettlebell Bulgarian Split Squat","Belt Squat","Smith Machine Squat","Split Squat","Box Squat","Pendulum Squat","V-Squat","Seated Leg Press","Smith Machine Split Squat"],
  hamstrings:["Romanian Deadlift","Seated Leg Curl","Lying Leg Curl","Single-Leg RDL","Nordic Curl","Kettlebell Romanian Deadlift","Two-Hand Kettlebell Swing","Glute-Ham Raise","Stiff-Leg Deadlift","Standing Leg Curl"],
  glutes:["Hip Thrust","Bulgarian Split Squat","Cable Pull-Through","Glute Bridge","Single-Leg Glute Bridge","Reverse Lunge","Two-Hand Kettlebell Swing","One-Arm Kettlebell Swing","Kettlebell Snatch","Sumo Deadlift","Smith Machine Hip Thrust"],
  calves:["Standing Calf Raise","Seated Calf Raise","Leg-Press Calf Raise","Single-Leg Calf Raise","Donkey Calf Raise","Smith Machine Calf Raise"],
  core:["Cable Crunch","Hanging Leg Raise","Hanging Knee Raise","Toes-to-Bar","Ab Wheel Rollout","Pallof Press","Cable Woodchopper","Landmine Rotation","Russian Twist","Plank","Reverse Plank","Hollow Hold (sec)","L-Sit","Side Plank","Bicycle Crunch","Reverse Crunch","V-Up","Decline Sit-Up","Flutter Kicks","Dead Bug","Kettlebell Windmill","Dumbbell Side Bend","Rotary Torso"]
};
const FB_GROUPS=["quads","chest","upperback","lats","shoulders","sidedelts","hamstrings","glutes","core"];
// Kettlebell-only mode: a dedicated per-muscle pool (rep-based moves only — carries & get-ups stay
// manual/library picks since they're timed, not "3 × reps"). Drives access==="kb" in buildPlan.
const KB_POOL={
  chest:["Kettlebell Floor Press"],
  lats:["Kettlebell Row"],
  upperback:["Kettlebell Row","Kettlebell High Pull"],
  lowerback:["Kettlebell Romanian Deadlift","Two-Hand Kettlebell Swing"],
  forearms:[],   // no rep-based KB forearm isolation — carries are timed/manual
  adductors:["Goblet Squat"],
  shoulders:["Kettlebell Overhead Press","Kettlebell Push Press","Kettlebell Clean & Press"],
  sidedelts:["Kettlebell High Pull","Kettlebell Halo"],
  reardelts:["Kettlebell High Pull","Kettlebell Row"],
  triceps:["Kettlebell Overhead Press","Kettlebell Floor Press"],
  biceps:["Kettlebell Row","Kettlebell Clean"],
  quads:["Kettlebell Front Squat","Goblet Squat","Kettlebell Reverse Lunge","Kettlebell Bulgarian Split Squat"],
  hamstrings:["Kettlebell Romanian Deadlift","Two-Hand Kettlebell Swing"],
  glutes:["Two-Hand Kettlebell Swing","One-Arm Kettlebell Swing","Kettlebell Snatch","Kettlebell Reverse Lunge"],
  calves:[],   // no kettlebell calf isolation — KB plans honestly skip it
  core:["Kettlebell Windmill","Kettlebell Halo"]
};
// kettlebell favours full-body days / complexes over barbell U/L/PPL splits (no isolation machines)
function kbSplit(freq){
  const V=[
    {g:["quads","glutes","shoulders","upperback","core"]},
    {g:["hamstrings","glutes","upperback","sidedelts","core"]},
    {g:["quads","hamstrings","shoulders","biceps","core"]},
  ];
  const days=[]; for(let i=0;i<freq;i++) days.push({name:"Full Body "+String.fromCharCode(65+i), g:V[i%3].g.slice()});
  return days;
}
function allowsAt(name, level){ const l=exLevel(name);
  if(level==="gym") return true;
  if(level==="park") return l!=="gym";
  return l==="none"; }
// cap exercise technicality by experience — beginners shouldn't be handed advanced lifts (weighted pull-ups, heavy hinges, OHP…)
function maxDiffFor(exp){ return exp==="beginner" ? 3 : exp==="advanced" ? 5 : 4; }
function suitsExp(name, exp){
  if(difficultyFor(name) > maxDiffFor(exp)) return false;
  // simple technique but a real strength prerequisite — pull-ups/chin-ups/dips are intermediate, not beginner moves
  if(exp==="beginner" && /pull-?up|chin-?up|\bdip\b|pistol|muscle-up/.test(name.toLowerCase())) return false;
  return true;
}
const COMPOUND_GROUPS=["chest","upperback","lats","quads","hamstrings","shoulders"];
// the emphasis radar's spokes — identical to the app-wide analytics groups
const BUILD_GROUPS=MGROUPS;
function buildKey(m){ return ({"Front Delts":"shoulders","Side Delts":"sidedelts","Rear Delts":"reardelts","Upper Back":"upperback","Lower Back":"lowerback"}[m]) || m.toLowerCase(); }
// "Back" in a focus/preset now means the whole back wall — lats + upper back
const BACK_M=["Lats","Upper Back"];
// auxiliary detail groups (NO_TARGET). They never get auto-programmed regardless of emphasis (they're not
// in any split or day domain, and the coverage pass skips NO_TARGET), so "Balanced" can show them equal to
// everything else — a balanced intent reads as a uniform wheel rather than punishing lower back / forearms.
const AUX_EMPH=["Lower Back","Forearms","Adductors","Neck","Glute Med"];
function baseEmphasis(){ const e={}; BUILD_GROUPS.forEach(m=>e[m]=0.5); return e; }
let build={ exp:"intermediate", obj:"muscle", focus:["balanced"], bias:"balanced", time:60, freq:4, split:"auto", injuries:[], access:"gym", supersets:"on", vary:"on", kb:"off",
  emphasis:baseEmphasis() };
function emphasisPreset(focus){
  const e=baseEmphasis();
  const set=(arr,v)=>arr.forEach(m=>e[m]=v);
  const DELTS=["Front Delts","Side Delts","Rear Delts"], UPPER=["Chest"].concat(BACK_M,["Front Delts","Side Delts","Rear Delts","Biceps","Triceps"]), LOWER=["Quads","Hamstrings","Glutes","Calves"];
  if(focus==="upper"){ set(UPPER,0.8); set(LOWER,0.32); }
  else if(focus==="lower"){ set(LOWER,0.85); set(UPPER,0.32); }
  else if(focus==="glutes"){ e.Glutes=1; e.Hamstrings=0.8; e.Quads=0.65; set(["Chest","Biceps","Triceps","Calves","Core"].concat(BACK_M,DELTS),0.4); }
  else if(focus==="arms"){ e.Biceps=1; e.Triceps=1; set(DELTS,0.6); set(["Chest","Quads","Hamstrings","Glutes","Calves","Core"].concat(BACK_M),0.4); }
  else if(focus==="shoulders"){ set(DELTS,1); e["Side Delts"]=1; e["Rear Delts"]=0.95; e["Front Delts"]=0.7; set(["Chest","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"].concat(BACK_M),0.4); }
  else if(focus==="chest"){ e.Chest=1; e["Front Delts"]=0.65; e.Triceps=0.6; set(BACK_M.concat(["Biceps","Side Delts","Rear Delts","Quads","Hamstrings","Glutes","Calves"]),0.4); }
  else if(focus==="back"){ set(BACK_M,1); e.Biceps=0.65; e["Rear Delts"]=0.7; set(["Chest","Front Delts","Side Delts","Triceps","Quads","Hamstrings","Glutes","Calves"],0.4); }
  else if(focus==="posture"){ e["Rear Delts"]=1; e["Upper Back"]=0.85; e.Lats=0.6; e.Core=0.65; e["Side Delts"]=0.55; e.Glutes=0.55; set(["Chest","Front Delts","Biceps","Triceps","Quads","Hamstrings","Calves"],0.42); }
  return e;
}
// Contraindicated movements per injury, tiered by severity (1 mild → 3 severe). Tiers are cumulative:
// a move is out if it matches any tier from 1 up to the active severity. Higher severity = stronger limits —
// e.g. a moderate ankle keeps leg press & hip thrust, but a severe (painful) one rules them out too.
// Tiers are cumulative. T1 (mild) already pulls the clearly-risky moves; T2 (moderate) pulls most loaded
// patterns, leaving only gentle isolation to substitute to; T3 (severe) is reinforced by INJURY_REGION below,
// which rests the whole body part. Mild/moderate intentionally bite hard — a niggle still deserves real caution.
const INJURY_TIERS={
  lowback:[ /deadlift|good morning|bent-over row|barbell row|t-bar|clean|snatch|swing|high pull|windmill|hyperextension|back extension/,
            /\bsquat\b|romanian|\brdl\b|hip hinge|overhead press|push press|hip thrust|leg press|sit-up|landmine|standing.*press/,
            /\brow\b|pulldown|pull-?up|chin-?up|crunch|leg raise/ ],
  knees:[   /sissy|pistol|\bjump\b|plyo|\bhop\b|\blunge\b|bulgarian|step-up|deep squat/,
            /\bsquat\b|leg press|hack squat|wall sit/,
            /leg extension|leg curl/ ],
  shoulders:[ /overhead press|behind|upright row|arnold|push press|snatch|high pull|pike|lateral raise|\bdip\b/,
              /^(?!.*\bleg\b).*\bpress\b|\bfly\b|pec deck|pulldown|pull-?up|\brow\b|front raise|chin-?up|halo/,   // leg-excluded so "leg press" / "calf raise" don't false-match
              /push-?up|pullover/ ],
  elbows:[  /skull|close-grip|\bdip\b|overhead.*extension|kickback|pushdown/,
            /triceps|chin-?up|pull-?up|^(?!.*\b(?:leg|nordic)\b).*\bcurl\b/,   // arm curls only — not leg/nordic curl
            /^(?!.*\bleg\b).*\bpress\b|bench|push-?up|\brow\b|pulldown|\bfly\b/ ],
  // ankle: T1 impact/balance + standing & single-leg calf + all lunges; T2 all squats, leg press, hip thrust, hinges; T3 whole leg (region)
  ankle:[   /pistol|sissy|\bjump\b|plyo|\bhop\b|skater|single-leg calf|standing calf|leg-press calf|\blunge\b|bulgarian|split squat|step-up|wall sit/,
            /back squat|front squat|goblet squat|hack squat|overhead squat|box squat|\bsquat\b|leg press|hip thrust|glute bridge|\bbridge\b|pull-through|deadlift|romanian|\brdl\b|good morning/,
            /calf raise|leg extension|leg curl/ ]
};
// At SEVERE, the whole body part is off-limits — every muscle here is avoided entirely, leaving only unaffected areas.
const INJURY_REGION={
  ankle:["Quads","Hamstrings","Glutes","Calves"],   // whole lower body — everything is weight-bearing on the ankle
  knees:["Quads","Hamstrings","Glutes"],            // seated calf work spares the knee
  lowback:["Lats","Upper Back","Lower Back"],
  shoulders:["Front Delts","Side Delts","Rear Delts"],
  elbows:["Biceps","Triceps"]
};
// severity defaults to 2 (moderate) for build-time "areas to protect"; active injuries pass each injury's own severity
function injuryBlocks(name, injuries, severity){
  if(!injuries||!injuries.length) return false;
  const n=name.toLowerCase(), sev=Math.max(1,Math.min(3, severity||2)); let muscles=null;
  return injuries.some(k=>{ const tiers=INJURY_TIERS[k]; if(!tiers) return false;
    for(let i=0;i<sev && i<tiers.length;i++) if(tiers[i].test(n)) return true;
    if(sev>=3){ const reg=INJURY_REGION[k]; if(reg){ muscles=muscles||muscleFor(name); if(muscles.some(m=>reg.indexOf(m)>=0)) return true; } }
    return false; });
}
const FOCUS_LABEL={ balanced:"balanced", upper:"upper body", lower:"lower body", glutes:"glutes & legs", arms:"arms", shoulders:"shoulders", chest:"chest", back:"back", posture:"posture" };
function focusGroups(focus){ return ({ upper:["chest","upperback","lats","shoulders"], lower:["quads","hamstrings","glutes"],
  glutes:["glutes","hamstrings"], arms:["biceps","triceps"], chest:["chest"], back:["upperback","lats"], balanced:[] }[focus])||[]; }
function buildSplit(freq, exp){
  const P=["chest","shoulders","sidedelts","triceps"], U=["chest","upperback","lats","shoulders","sidedelts","reardelts","biceps","triceps"], L=["quads","hamstrings","glutes","glute med","adductors","calves"], PL=["upperback","lats","reardelts","biceps"];
  if(freq<=2) return [{name:"Full Body A",g:["quads","chest","upperback","shoulders","core"]},{name:"Full Body B",g:["hamstrings","lats","chest","glutes","sidedelts","core"]}];
  if(freq===3){ if(exp==="beginner") return [{name:"Full Body A",g:["quads","chest","upperback","core"]},{name:"Full Body B",g:["hamstrings","shoulders","lats","glutes"]},{name:"Full Body C",g:["quads","chest","upperback","biceps","triceps"]}];
    return [{name:"Push",g:P},{name:"Pull",g:PL},{name:"Legs",g:L}]; }
  if(freq===4) return [{name:"Upper A",g:U},{name:"Lower A",g:L},{name:"Upper B",g:U},{name:"Lower B",g:L}];
  if(freq===5) return [{name:"Push",g:P},{name:"Pull",g:PL},{name:"Legs",g:L},{name:"Upper",g:U},{name:"Lower",g:L}];
  return [{name:"Push A",g:P},{name:"Pull A",g:PL},{name:"Legs A",g:L},{name:"Push B",g:P},{name:"Pull B",g:PL},{name:"Legs B",g:L}];
}
// Powerlifting (squat/bench/deadlift) split: each day carries an `anchor` — the competition lift it is built
// around (trained heavy, first in the session) — plus the helper muscles its accessories come from.
function sbdSplit(freq, exp){
  const SQ={name:"Squat",sub:"Back squat + leg support",anchor:"Back Squat",g:["quads","hamstrings","glutes","core"]};
  const BN={name:"Bench",sub:"Bench press + pressing support",anchor:"Barbell Bench Press",g:["chest","triceps","shoulders","upperback"]};
  const DL={name:"Deadlift",sub:"Deadlift + posterior support",anchor:"Deadlift",g:["hamstrings","glutes","lowerback","lats","core"]};
  const PR={name:"Press",sub:"Overhead press + upper support",anchor:"Overhead Press",g:["shoulders","sidedelts","triceps","chest"]};
  const SQ2={name:"Squat (variation)",sub:"Front squat + leg support",anchor:"Front Squat",g:["quads","glutes","hamstrings","core"]};
  const BN2={name:"Bench (variation)",sub:"Close-grip bench + pressing support",anchor:"Close-Grip Bench Press",g:["chest","triceps","shoulders","upperback"]};
  if(freq<=2) return [Object.assign({},SQ,{name:"Full Body A",sub:"Squat-focused full body",g:["quads","glutes","chest","upperback","core"]}),
                      Object.assign({},DL,{name:"Full Body B",sub:"Deadlift-focused full body",g:["hamstrings","glutes","chest","shoulders","core"]})];
  if(freq===3) return [SQ,BN,DL];
  if(freq===4) return [SQ,BN,DL,PR];
  if(freq===5) return [SQ,BN,DL,PR,SQ2];
  return [SQ,BN,DL,SQ2,BN2,PR];
}
// ===== user-selectable standard splits =====
// The builder normally chooses a split for you (buildSplit). These let you override that with a named
// classic split. Each generator returns the per-day muscle templates for a given frequency — the same
// {name, g} shape buildSplit produces, fed straight into buildPlan. Powerlifting (sbdSplit) and
// kettlebell-only (kbSplit) keep their own fixed structures and ignore this picker.
const SPLIT_M={
  push:["chest","shoulders","sidedelts","triceps"],
  pull:["upperback","lats","reardelts","biceps"],
  legs:["quads","hamstrings","glutes","calves","core"],
  upper:["chest","upperback","lats","shoulders","sidedelts","reardelts","biceps","triceps"],
  chestback:["chest","lats","upperback","reardelts"],
  shoArms:["shoulders","sidedelts","biceps","triceps"]
};
const AZ=i=>String.fromCharCode(65+i);
// suffix A/B/C only to day names that repeat (Upper, Upper → Upper A, Upper B; a lone Legs stays "Legs")
function suffixRepeats(seq){
  const total={}; seq.forEach(d=>total[d.name]=(total[d.name]||0)+1); const seen={};
  seq.forEach(d=>{ if(total[d.name]>1){ seen[d.name]=(seen[d.name]||0)+1; d.name=d.name+" "+AZ(seen[d.name]-1); } });
  return seq;
}
// cycle a fixed list of day templates out to `freq` days
function cycleDays(freq, tmpls){ const out=[]; for(let i=0;i<freq;i++){ const t=tmpls[i%tmpls.length]; out.push({name:t.name, g:t.g.slice()}); } return suffixRepeats(out); }
const STANDARD_SPLITS=[
  { id:"fullbody", label:"Full Body", freqs:[1,2,3,4,5,6], days:(f)=>cycleDays(f,[
      {name:"Full Body",g:["quads","chest","upperback","shoulders","core"]},
      {name:"Full Body",g:["hamstrings","lats","glutes","sidedelts","biceps","core"]},
      {name:"Full Body",g:["quads","chest","upperback","triceps","glutes","core"]}]) },
  { id:"upperlower", label:"Upper / Lower", freqs:[2,4,6], days:(f)=>{
      const seq=[]; for(let i=0;i<f;i++) seq.push(i%2===0?{name:"Upper",g:SPLIT_M.upper.slice()}:{name:"Lower",g:SPLIT_M.legs.slice()});
      return suffixRepeats(seq); } },
  { id:"ppl", label:"Push / Pull / Legs", freqs:[3,6], days:(f)=>cycleDays(f,[
      {name:"Push",g:SPLIT_M.push.slice().concat(["core"])},{name:"Pull",g:SPLIT_M.pull.slice()},{name:"Legs",g:SPLIT_M.legs.slice()}]) },
  // 2-way push/pull — legs split anatomically: knee-extension (quads/calves) on push, hip-hinge (hams/glutes) on pull
  { id:"pushpull", label:"Push / Pull", freqs:[2,4,6], days:(f)=>{
      const seq=[]; for(let i=0;i<f;i++) seq.push(i%2===0
        ? {name:"Push",g:["chest","shoulders","sidedelts","triceps","quads","calves","core"]}
        : {name:"Pull",g:["lats","upperback","reardelts","biceps","hamstrings","glutes","core"]});
      return suffixRepeats(seq); } },
  { id:"arnold", label:"Arnold", freqs:[3,6], days:(f)=>cycleDays(f,[
      {name:"Chest & Back",g:SPLIT_M.chestback.slice()},{name:"Shoulders & Arms",g:SPLIT_M.shoArms.slice().concat(["core"])},{name:"Legs",g:SPLIT_M.legs.slice()}]) },
  { id:"bro", label:"Body-Part", freqs:[4,5,6], days:(f)=>{
      if(f<=4) return suffixRepeats([{name:"Chest & Triceps",g:["chest","triceps"]},{name:"Back & Biceps",g:["lats","upperback","biceps"]},
        {name:"Shoulders & Core",g:["shoulders","sidedelts","reardelts","core"]},{name:"Legs",g:SPLIT_M.legs.slice()}]);
      const all=[{name:"Chest",g:["chest","triceps"]},{name:"Back",g:["lats","upperback","biceps"]},
        {name:"Shoulders",g:["shoulders","sidedelts","reardelts","core"]},{name:"Legs",g:SPLIT_M.legs.slice()},{name:"Arms",g:["biceps","triceps","forearms"]}];
      return f===5 ? all : all.concat([{name:"Legs & Core",g:["hamstrings","glutes","calves","core"]}]); } }
];
const SPLIT_LABEL={}; STANDARD_SPLITS.forEach(s=>SPLIT_LABEL[s.id]=s.label);
// the splits offered at a given day count — "Recommended" (auto → buildSplit) always leads
function availableSplits(freq){ const list=[{id:"auto",label:"Recommended"}];
  STANDARD_SPLITS.forEach(s=>{ if(s.freqs.indexOf(freq)>=0) list.push({id:s.id,label:s.label}); }); return list; }
// resolve the day templates for a build: an explicit valid split wins, else fall back to the auto pick
function splitDays(b){
  const sel=b.split||"auto";
  if(sel!=="auto"){ const def=STANDARD_SPLITS.find(s=>s.id===sel);
    if(def && def.freqs.indexOf(b.freq)>=0){ const d=def.days(b.freq, b.exp); if(d && d.length) return d; } }
  return buildSplit(b.freq, b.exp);
}
// Concise three-way muscle-mass outlook for the builder preview: from this plan's weekly volume per
// muscle, is it set to increase, hold, or risk losing the size you already carry? Same evidence-based
// landmarks as planForecast (≥WEEKLY_SET_MIN = growth window; <WEEKLY_SET_MAINT = below maintenance).
function buildOutlook(plan){
  const wk=planWeeklySets(plan);
  const major=["Chest","Lats","Upper Back","Front Delts","Side Delts","Rear Delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
  const trained=major.filter(m=>(wk[m]||0)>=1), t=trained.length, perWk=planSessionsPerWeek(plan)||0;
  if(t<3) return {v:"maintain", label:"Add a few days", detail:"Pick your days and split to project muscle growth."};
  let grow=0, under=0;
  trained.forEach(m=>{ const s=wk[m]||0; if(s<WEEKLY_SET_MAINT) under++; else if(s>=WEEKLY_SET_MIN) grow++; });
  if(under>=Math.ceil(t/2))
    return {v:"reduce", label:"May reduce muscle", detail:under+" of "+t+" trained muscles get under ~"+WEEKLY_SET_MAINT+" hard sets/week — below what holds size. Add days or sets to grow."};
  if(grow>=Math.round(t*0.5))
    return {v:"grow", label:"Builds muscle", detail:grow+" of "+t+" muscles land in the ~"+WEEKLY_SET_MIN+"+ set growth window"+(perWk<2?" — but ~"+perWk+"×/week limits it; most muscles grow best trained 2×":". Expect gains with steady progressive overload")+"."};
  return {v:"maintain", label:"Maintains muscle", detail:"Volume sits near maintenance — enough to hold size and build strength, short of the ~"+WEEKLY_SET_MIN+"+ sets that drive much new growth."};
}
function exCount(time){ return time<=30?4 : time<=45?5 : time<=60?6 : 8; }
const BUILD_REPS={ strength:{c:"4–6",a:"6–10"}, muscle:{c:"6–10",a:"8–12"}, fatloss:{c:"8–12",a:"12–15"}, fitness:{c:"8–12",a:"10–15"} };
// Evidence-based rep targets by goal × training style. Compounds use lower reps than isolation;
// "intensity" = heavier load / lower reps (not more sets); "volume" = higher reps. (ACSM / Schoenfeld 2021 rep-range guidance.)
const REPSCHEME={
  strength:{ intensity:{c:"1–5",a:"4–6"},  balanced:{c:"3–5",a:"5–8"},  volume:{c:"5–6",a:"6–10"} },
  muscle:{   intensity:{c:"5–6",a:"6–10"},  balanced:{c:"6–10",a:"8–12"}, volume:{c:"8–12",a:"12–20"} },
  fatloss:{  intensity:{c:"6–8",a:"10–12"}, balanced:{c:"8–12",a:"12–15"},volume:{c:"12–15",a:"15–20"} },
  fitness:{  intensity:{c:"5–8",a:"8–12"},  balanced:{c:"8–12",a:"10–15"},volume:{c:"10–15",a:"12–20"} }
};
const BIAS_CAP={ intensity:"Heavier loads, lower reps, and fewer but harder sets with longer rests — strength-leaning.",
  balanced:"A balanced mix of load and reps at 2–3 sets per move — the evidence-based default.",
  volume:"Lighter loads and higher reps for more total work per muscle.",
  power:"Pure powerlifting: a squat / bench / deadlift split, each day built around the big lift trained heavy at 1–5 reps, with accessories to support it. Needs a barbell." };
const UPPER_M=["chest","lats","upperback","shoulders","sidedelts","reardelts","biceps","triceps"], LOWER_M=["quads","hamstrings","glutes","calves"];
function dayDomain(name){ const n=name.toLowerCase();
  if(/full body/.test(n)) return UPPER_M.concat(LOWER_M,["core"]);
  if(/lower|legs/.test(n)) return LOWER_M.concat(["core"]);
  if(/upper/.test(n)) return UPPER_M.concat(["core"]);
  if(/push/.test(n)) return ["chest","shoulders","sidedelts","triceps","core"];
  if(/pull/.test(n)) return ["upperback","lats","reardelts","biceps","core"];
  return UPPER_M.concat(LOWER_M,["core"]); }
// movement family — variants of the same lift share a key, so a workout won't stack e.g. pull-up + weighted pull-up
function familyKey(name){
  const n=String(name).toLowerCase();
  // kettlebell families — keep variants from stacking and let same-family rotation work
  if(/swing/.test(n)) return "swing";
  if(/snatch/.test(n)) return "snatch";
  if(/\bclean\b/.test(n)) return "clean";       // clean & clean-and-press share a family
  if(/high pull/.test(n)) return "highpull";
  if(/get-?up/.test(n)) return "getup";
  if(/windmill/.test(n)) return "windmill";
  if(/halo/.test(n)) return "halo";
  if(/carry/.test(n)) return "carry";
  if(/pull-?up|chin-?up|pulldown|lat pull/.test(n)) return "vpull";
  if(/push-?up/.test(n)) return "pushup";
  if(/(rear[ -]?delt|reverse pec|face pull|bent-?over lateral|pull-?apart|prone y|reverse snow)/.test(n)) return "reardelt";
  if(/upright row/.test(n)) return "upright";
  if(/lateral raise/.test(n)) return "latraise";
  if(/calf raise/.test(n)) return "calf";
  if(/leg curl|nordic/.test(n)) return "legcurl";
  if(/leg extension/.test(n)) return "legext";
  if(/leg press/.test(n)) return "legpress";
  if(/hip thrust|glute bridge/.test(n)) return "hipthrust";
  if(/pull-through/.test(n)) return "pullthrough";
  if(/(romanian|\brdl\b|good morning|deadlift)/.test(n)) return "hinge";
  if(/incline.*(press|bench)/.test(n)) return "inclinepress";
  if(/(bench press|chest press|floor press|\bdip\b)/.test(n)) return "horizpress";
  if(/(overhead press|shoulder press|arnold|push press|pike|handstand)/.test(n)) return "ohp";
  if(/(split squat|bulgarian|\blunge\b|step-up)/.test(n)) return "lunge";
  if(/squat/.test(n)) return "squat";
  if(/\brow\b/.test(n)) return "row";
  if(/(triceps|pushdown|skull|close-grip)/.test(n)) return "tricep";
  if(/wrist curl/.test(n)) return "wristcurl";
  if(/adduction|adductor|cossack|copenhagen/.test(n)) return "adductor";
  if(/curl/.test(n)) return "curl";
  if(/(fly|flye|pec deck|crossover)/.test(n)) return "chestfly";
  if(/abduction|banded side step|clamshell|monster walk|lateral band walk|side.?lying leg|hip abductor|fire.?hydrant/.test(n)) return "abduction";
  if(/superman|back extension|hyperextension/.test(n)) return "backext";
  if(/(crunch|leg raise|plank|hollow|sit-up|ab wheel|dead bug|bicycle|russian twist|mountain climber|bird dog|hold)/.test(n)) return "core";
  return n.replace(/[^a-z]/g,'');
}
// movement role — compound (multi-joint, the day's anchor) vs isolation (single-joint accessory). Explicit,
// so it's right where muscle-array length misleads: Close-Grip Bench is a compound even though triceps is its
// primary. Drives press+fly pairing within a muscle and the powerlifting anchors. A press/row/squat word wins
// even if an isolation word also appears (e.g. "close-grip bench press").
const COMP_RE=/(squat|deadlift|press|\brow\b|pull-?up|chin-?up|pulldown|\bdip\b|lunge|step-up|hip thrust|thruster|good morning|push-?up|clean|snatch|swing)/;
const ISO_RE=/(fly|flye|pec deck|raise|lateral|\bcurl\b|extension|pushdown|skull|crossover|pull-?apart|pull-?through|reverse pec|kickback|shrug|face pull|crunch|leg raise|pullover|adduction|abduction)/;
function roleFor(name){
  const n=String(name).toLowerCase();
  if(COMP_RE.test(n)) return "compound";
  if(ISO_RE.test(n)) return "isolation";
  return "compound";
}
// kettlebell ballistics (swing/snatch/clean/high-pull) are power & conditioning moves — keep them off heavy,
// low-rep days. Grinds always pass. Used to gate the general builder by objective × training style.
function fitsGoal(name, obj, bias){
  if(!KB_BALLISTIC.test(String(name).toLowerCase())) return true;
  if(bias==="intensity" || bias==="power" || obj==="strength") return false;
  return true;
}
// ballistics get power/conditioning rep ranges instead of the plan's hypertrophy scheme (returns null for everything else)
function kbRepOverride(name){
  const n=String(name).toLowerCase();
  if(/two-hand kettlebell swing/.test(n)) return "12–20";
  if(/swing|high pull/.test(n)) return "10–15";   // one-arm — treat as per side
  if(/snatch|\bclean\b/.test(n)) return "8–12";   // per side
  return null;
}
// Cables fatigue less per rep (constant tension, no sticking point) and reward higher rep work — so a
// cable move targets one rep-bracket above its equivalent free-weight accessory.
const REP_LADDER=["3–5","5–8","6–10","8–12","10–12","10–15","12–15","12–20","15–20","15–25"];
function bumpRange(rr){
  if(!rr) return rr;
  const i=REP_LADDER.indexOf(rr);
  if(i>=0 && i<REP_LADDER.length-1) return REP_LADDER[i+1];
  const m=String(rr).match(/(\d+)\s*[–\-]\s*(\d+)/);   // off-ladder range → nudge both ends up
  return m ? (+m[1]+2)+"–"+(+m[2]+4) : rr;
}
function cableRepBump(name, rr){ return (rr && equipFor(name).key==="cable") ? bumpRange(rr) : rr; }
// allocate each day's exercise slots in proportion to the emphasis weights (with contrast), so dragging a spoke really changes volume
function pickWorkoutWeighted(groups, n, injuries, level, W, offset, exp, obj, bias, pool){
  offset=offset||0; pool=pool||BUILD_POOL;
  const avail={}, usable=[];
  // Favour the moves you actually train: bias each muscle's candidate order toward exercises you log often
  // and recently, so suggestions learn from your habits. Ties keep the curated pool order; the shuffle
  // offset still rotates through the rest for variety, and a brand-new user (no history) is unaffected.
  const favScore=name=>{ const h=hist[name]; if(!h||!h.length) return 0; let last=0; h.forEach(e=>{ if(e.d>last) last=e.d; });
    return h.length + ((Date.now()-last)/86400000 < 21 ? 2.5 : 0); };
  groups.forEach(g=>{ const a=(pool[g]||[]).filter(x=>!injuryBlocks(x,injuries)&&allowsAt(x,level)&&suitsExp(x,exp)&&fitsGoal(x,obj,bias));
    a.sort((x,y)=>favScore(y)-favScore(x));   // stable: favourites first, pool order within equal scores
    avail[g]=a; if(a.length) usable.push(g); });
  if(!usable.length) return [];
  // Strength tilts slot allocation toward the big compound groups (chest/back/quads/hams/shoulders),
  // so the day is built around heavy lifts rather than isolation.
  const compBoost = (obj==="strength"||bias==="power") ? 1.6 : 1;
  const wt=g=>Math.pow(Math.max(0.06, W[g]!=null?W[g]:0.5), 1.8) * (COMPOUND_GROUPS.indexOf(g)>=0?compBoost:1), cap=g=>Math.min(avail[g].length,3);
  const wsum=usable.reduce((s,g)=>s+wt(g),0), raw={}, target={}; let assigned=0;
  usable.forEach(g=>{ raw[g]=n*wt(g)/wsum; target[g]=Math.min(cap(g), Math.floor(raw[g])); assigned+=target[g]; });
  let rem=n-assigned, guard=0;
  while(rem>0 && guard++<200){ let best=null, bestR=-1;
    usable.forEach(g=>{ if(target[g]>=cap(g)) return; const r=raw[g]-target[g]; if(r>bestR){ bestR=r; best=g; } });
    if(best===null) break; target[best]++; rem--; }
  // guarantee any emphasised muscle at least one exercise (steal a slot from the largest non-emphasised group)
  usable.forEach(g=>{ if((W[g]!=null?W[g]:0.5)>=0.55 && target[g]===0 && cap(g)>0){
    let donor=null, dbest=-1; usable.forEach(d=>{ if((W[d]!=null?W[d]:0.5)>=0.55) return; if(target[d]>1 && target[d]>dbest){ dbest=target[d]; donor=d; } });
    if(donor){ target[donor]--; target[g]=1; }
  }});
  const idx={}; usable.forEach(g=> idx[g]= Math.min(offset, Math.max(0,avail[g].length-1)) );
  const used=new Set(), usedFam=new Set(), compPrimary=new Set(), chosen=[], compDone=new Set(), left=Object.assign({},target), gcount={}; usable.forEach(g=>gcount[g]=0); let progress=true;
  // For a compound muscle, anchor it with a real compound (first pick), then prefer an isolation for any extra
  // slot — so e.g. a chest day becomes bench (compound) + a fly (isolation), not two presses. Sequential idx
  // scan is kept so the offset still rotates which exercises a repeated-signature day draws.
  // Also refuse a SECOND compound whose primary muscle already has one (across groups too): stops "two squats"
  // — Back Squat then Leg Press / a quad-primary Bulgarian — so the day spreads across different muscles.
  const take=(g)=>{ const arr=avail[g]; const roleAware=COMPOUND_GROUPS.indexOf(g)>=0, wantIso=roleAware && gcount[g]>0;
    let i=idx[g], pick=-1, fallback=-1;
    for(; i<arr.length; i++){ const nm=arr[i]; if(used.has(nm)||usedFam.has(familyKey(nm))) continue;
      if(fallback<0) fallback=i;
      const iso=roleFor(nm)==="isolation";
      if(!iso && compPrimary.has(muscleFor(nm)[0])) continue;    // that muscle already has a compound → seek variety
      if(!roleAware){ pick=i; break; }
      if(wantIso===iso){ pick=i; break; } }
    if(pick<0) pick=fallback;
    if(pick<0){ idx[g]=arr.length; return false; }
    idx[g]=pick+1;
    const nm=arr[pick]; used.add(nm); usedFam.add(familyKey(nm)); gcount[g]++;
    if(roleFor(nm)==="compound") compPrimary.add(muscleFor(nm)[0]);
    const isComp=roleAware && roleFor(nm)==="compound" && !compDone.has(g); if(isComp) compDone.add(g);
    chosen.push({n:nm, comp:isComp}); return true; };
  while(chosen.length<n && progress){ progress=false;
    usable.forEach(g=>{ if(left[g]<=0 || chosen.length>=n) return; if(take(g)){ left[g]--; progress=true; } else left[g]=0; }); }
  // if family/dup skips left the day short, top up from the highest-weighted groups (on a posture day this adds a row, etc.)
  const byW=usable.slice().sort((a,bb)=>wt(bb)-wt(a)); let pass=0;
  while(chosen.length<n && pass++<4){ let any=false; byW.forEach(g=>{ if(chosen.length>=n || gcount[g]>=cap(g)) return; if(take(g)) any=true; }); if(!any) break; }
  return chosen;
}
function buildPlan(b){
  const access=b.access||"gym";
  const isKB = access==="kb";
  const bias=b.bias||"balanced";
  const isPower = bias==="power";             // pure powerlifting: SBD split, big-three anchored heavy
  const POOL = isKB ? KB_POOL : BUILD_POOL;   // kettlebell-only draws from its own pool
  // KB count as gym equipment: the dedicated mode builds at the "gym" level so KB_POOL isn't venue-filtered out
  const primary = isKB ? "gym" : (access==="home"||access==="mostly_home") ? "none" : access==="park" ? "park" : "gym";
  const secondary = access==="mostly_gym" ? "none" : access==="mostly_home" ? "gym" : null;  // the "replacement" environment
  const chosenSplit = (b.split||"auto")!=="auto";
  // power → SBD; kettlebell → KB full-body; home/park with no explicit split → full-body fallback; else the
  // resolved split (an explicit pick overrides, otherwise buildSplit's recommendation).
  const baseDays = isKB ? kbSplit(b.freq)
    : isPower ? sbdSplit(b.freq, b.exp)
    : (primary==="none" && !chosenSplit) ? null
    : splitDays(b);
  // Strength goal = heavy low-rep lifting: one fewer move per day so the session is built around the
  // main compounds, not padded with isolation. (REPSCHEME.strength already drops the rep brackets.) Powerlifting
  // is the purest form of this — its days are anchored on the squat/bench/deadlift below.
  const isStrength = b.obj==="strength" || isPower;
  const base=Math.max(3, exCount(b.time) - (isStrength?1:0));
  const T=b.time, ssMode = (b.supersets==="off"||isPower) ? "off" : (T<=45 ? "aggressive" : "accessory");
  // Powerlifting overrides the objective's rep brackets: accessories support the lift, the anchor is set below.
  const sch=isPower ? {c:"3–5",a:"6–10"} : ((REPSCHEME[b.obj]||REPSCHEME.muscle)[bias]||(REPSCHEME[b.obj]||REPSCHEME.muscle).balanced);
  const reps={c:sch.c, a:sch.a};
  const anchorReps="1–5", anchorSets=5;   // the day's competition lift: heavy, more sets than the other compounds
  // sets stay in the productive 3–4 range; "intensity" works heavier (lower reps), "volume" adds one accessory set
  // 2–3 working sets per exercise is the efficient range. Default 3; drop to 2 for short sessions or heavy "intensity" work.
  // Strength: more work on the heavy compounds (4 sets, or 3 when time/intensity is tight) and only 2 on accessories.
  const lowSets = (T<=45) || (bias==="intensity");
  const compSets = isStrength ? (lowSets?3:4) : (lowSets ? 2 : 3), accSets = isStrength ? 2 : (lowSets ? 2 : 3);
  const seen={};
  const emph=b.emphasis||{}, W={}; BUILD_GROUPS.forEach(m=> W[buildKey(m)] = (emph[m]!=null?emph[m]:0.5));
  const emphG=new Set(); BUILD_GROUPS.forEach(m=>{ if((emph[m]!=null?emph[m]:0.5)>=0.55) emphG.add(m); });
  // day plan: the routine runs entirely in the primary environment; a different environment becomes a non-rotating replacement
  const dayDefs=[];
  for(let di=0; di<b.freq; di++){
    if(baseDays) dayDefs.push({groups:baseDays[di].g.slice(), name:baseDays[di].name, sub:baseDays[di].sub, anchor:baseDays[di].anchor, lvl:primary, rot:true});
    else dayDefs.push({groups:FB_GROUPS.slice(), name:"Full Body "+String.fromCharCode(65+di), lvl:primary, rot:true});
  }
  if(secondary){
    const repName = secondary==="none" ? "Home session" : secondary==="gym" ? "Gym session" : "Park session";
    const repSub  = secondary==="none" ? "Backup — bodyweight, anywhere" : secondary==="gym" ? "When you can get to the gym" : "Backup — at the park";
    dayDefs.push({groups:FB_GROUPS.slice(), name:repName, sub:repSub, lvl:secondary, rot:false});
  }
  // optional dedicated kettlebell day — a full-body KB session drawn from KB_POOL, added on top of the week
  const kbDay = (b.kb==="day" && !isKB);
  if(kbDay) dayDefs.push({groups:["quads","hamstrings","glutes","upperback","shoulders","core"], name:"Kettlebells",
    sub:"Full-body kettlebell session", lvl:"gym", rot:false, pool:KB_POOL});
  // round-robin accessories across muscles within each gym area, so a superset pairs DIFFERENT muscles at one station
  const interleave=(accs)=>{ const byArea={}; accs.forEach(p=>{ const a=exArea(p.n); (byArea[a]=byArea[a]||[]).push(p); });
    const out=[]; Object.keys(byArea).forEach(a=>{ const byM={}; byArea[a].forEach(p=>{ const m=muscleFor(p.n)[0]; (byM[m]=byM[m]||[]).push(p); });
      const ms=Object.keys(byM); let go=true; while(go){ go=false; ms.forEach(m=>{ if(byM[m].length){ out.push(byM[m].shift()); go=true; } }); } });
    return out; };
  // trim lowest-emphasis accessories only if a day runs over its time budget (count is set by the realistic pick below)
  const trimDay=(wk, meta, protect)=>{
    regroupSupersets(wk, ssMode); let guard=0;
    while(workoutMinutes(wk) > T && wk.ex.length>3 && guard++<18){
      let idx=-1, low=Infinity;
      for(let k=0;k<wk.ex.length;k++){ if(meta[k].comp) continue; const g=meta[k].grp;
        if(protect.has(g) && meta.filter(m=>m.grp===g).length<=1) continue;
        const ww=(emph[g]!=null?emph[g]:0.5); if(ww<low){ low=ww; idx=k; } }
      if(idx<0){ if(meta.filter(m=>m.comp).length>2){ for(let k=wk.ex.length-1;k>=0;k--){ if(meta[k].comp){ idx=k; break; } } } if(idx<0) break; }
      wk.ex.splice(idx,1); meta.splice(idx,1); regroupSupersets(wk, ssMode);
    }
  };
  // build one workout for a day at a given selection offset; fixedComps (optional) keeps the same compounds and only re-picks accessories
  const buildVariant=(d, offset, name, fixedComps)=>{
    const dPool = d.pool || POOL;   // a KB day overrides the pool for that day only
    let groups=d.groups.slice(); const dom=dayDomain(d.name);
    Object.keys(W).forEach(g=>{ if(W[g]>=0.55 && dom.indexOf(g)>=0 && groups.indexOf(g)<0 && dPool[g] && dPool[g].length) groups.push(g); });
    // Powerlifting day: reserve the first slot for the competition lift, fill the rest with supporting accessories.
    const anchor = d.anchor || null, need = anchor ? Math.max(1, base-1) : base;
    let picks=pickWorkoutWeighted(groups, need, b.injuries, d.lvl, W, offset, b.exp, b.obj, bias, dPool);
    if(anchor){ const af=familyKey(anchor);
      picks=picks.filter(p=>familyKey(p.n)!==af && p.n!==anchor).slice(0, need);   // never duplicate the anchor's lift family
      picks.unshift({n:anchor, comp:true, anchor:true});
    }
    if(fixedComps) picks=fixedComps.concat(picks.filter(p=>!p.comp));   // keep A's compounds, take this offset's accessories
    const comps=picks.filter(p=>p.comp), accs=interleave(picks.filter(p=>!p.comp));
    const ordered=comps.concat(accs);
    const wk={ name, ex: ordered.map(p=>{ const s=p.anchor?anchorSets:(p.comp?compSets:accSets), rr=p.anchor?anchorReps:cableRepBump(p.n, kbRepOverride(p.n)||(p.comp?reps.c:reps.a)); return {n:p.n, t:s+" × "+rr, s}; }) };
    if(d.sub) wk.sub=d.sub; wk.rotate=d.rot;
    wk._meta=ordered.map(p=>({ comp:p.comp, grp:muscleFor(p.n)[0] }));
    wk._lvl=d.lvl;
    trimDay(wk, wk._meta, emphG);
    return {wk, comps};
  };
  const vary = b.vary==="on";
  const aWorkouts=[], bWorkouts=[], fixedWorkouts=[];
  dayDefs.forEach((d)=>{
    const sig=d.groups.slice().sort().join(",")+"|"+d.lvl, offset=seen[sig]||0;
    if(d.rot!==false){
      seen[sig]=offset+1;
      const built=buildVariant(d, offset, d.name);
      // Variety: one template per slot, with each accessory tagged with a same-muscle rotation pool
      // so the session view cycles it automatically (compounds stay fixed for progression) — instead
      // of doubling into A/B templates. See planSessionsPerWeek / applyRotation.
      if(vary && !isKB) built.wk.ex.forEach((e,i)=>{   // KB-only stays pure — no rotating into bodyweight/free-weight moves
        const m=built.wk._meta[i]; if(!m || m.comp) return;
        const others=built.wk.ex.filter((_,j)=>j!==i);   // don't rotate into a move (or family) already in this session
        const taken={ names:new Set(others.map(x=>x.n)), fams:new Set(others.map(x=>familyKey(x.n))) };
        const pool=rotationPool(e.n, built.wk._lvl, b.injuries, b.exp, taken);
        if(pool.length>1) e.rot=pool;
      });
      aWorkouts.push(built.wk);
    } else {
      fixedWorkouts.push(buildVariant(d, offset, d.name).wk);   // non-rotating replacement → keep last
    }
  });
  // rotating days first, then any non-rotating replacement day last (bWorkouts is unused now that
  // Variety rotates accessories in place rather than emitting separate B templates).
  const workouts=aWorkouts.concat(bWorkouts, fixedWorkouts);
  // coverage: any muscle the user hasn't dialled to zero should get at least some work somewhere in the plan.
  // (Skipped for powerlifting — an SBD program is meant to under-cover some muscles, not chase full balance.)
  if(!isPower) BUILD_GROUPS.forEach(m=>{
    if(NO_TARGET.has(m) || (emph[m]!=null?emph[m]:0.5) < 0.2) return;   // exempt (Neck) or dragged to the centre = excluded
    if((planVolume({workouts}).totals[m]||0) > 0) return;          // already hit (primary or secondary)
    const key=buildKey(m); let bestI=-1, bestLen=99;
    workouts.forEach((wk,i)=>{ if(dayDomain(wk.name).indexOf(key)>=0 && wk.ex.length<bestLen){ bestLen=wk.ex.length; bestI=i; } });
    if(bestI<0) return;
    const cand=(POOL[key]||[]).find(x=>!injuryBlocks(x,b.injuries)&&allowsAt(x,workouts[bestI]._lvl)&&suitsExp(x,b.exp)&&fitsGoal(x,b.obj,bias)&&!workouts[bestI].ex.some(e=>e.n===x||familyKey(e.n)===familyKey(x)));
    if(!cand) return;
    workouts[bestI].ex.push({n:cand, t:accSets+" × "+cableRepBump(cand, kbRepOverride(cand)||reps.a), s:accSets}); workouts[bestI]._meta.push({comp:false, grp:m});
    const protect=new Set(emphG); protect.add(m);                 // keep the new move; trim a lower-priority one to stay near the limit
    trimDay(workouts[bestI], workouts[bestI]._meta, protect);
  });
  // "A little" kettlebell: force a KB move into the days that have none, until a small target is met.
  // An explicit override, so it ignores the gym-only venue rule (the user is saying they have a bell).
  if(b.kb==="some" && !isKB){
    const kbCount = ()=> workouts.reduce((c,wk)=> c + wk.ex.filter(e=>equipFor(e.n).key==="kb").length, 0);
    const target = Math.max(1, Math.min(3, Math.round(b.freq/2)));
    const usedKb=new Set(); let guard=0;
    while(kbCount() < target && guard++ < 12){
      // target the rotating day with the fewest KB moves (then the shortest), skipping fixed/replacement days
      let bestI=-1, bestKb=99, bestLen=99;
      workouts.forEach((wk,i)=>{ if(wk.rotate===false) return;
        const kc=wk.ex.filter(e=>equipFor(e.n).key==="kb").length;
        if(kc<bestKb || (kc===bestKb && wk.ex.length<bestLen)){ bestKb=kc; bestLen=wk.ex.length; bestI=i; } });
      if(bestI<0) break;
      const wk=workouts[bestI], dom=dayDomain(wk.name); let cand=null, fallback=null;
      // prefer a KB move not already used elsewhere in the plan, so days don't all get the same one
      for(const g of dom){ for(const x of (KB_POOL[g]||[])){
        if(injuryBlocks(x,b.injuries)||!suitsExp(x,b.exp)||!fitsGoal(x,b.obj,bias)) continue;
        if(wk.ex.some(e=>e.n===x||familyKey(e.n)===familyKey(x))) continue;
        if(!usedKb.has(x)){ cand=x; break; } if(!fallback) fallback=x;
      } if(cand) break; }
      cand = cand || fallback;
      if(!cand) break;
      usedKb.add(cand);
      wk.ex.push({n:cand, t:accSets+" × "+cableRepBump(cand, kbRepOverride(cand)||reps.a), s:accSets}); wk._meta.push({comp:false, grp:muscleFor(cand)[0]});
      const protect=new Set(emphG); protect.add(muscleFor(cand)[0]);   // keep the forced KB move; trim a lower-priority one for time
      trimDay(wk, wk._meta, protect);
    }
  }
  // Guarantee at least one rotational / anti-rotation core move across the week (transverse-plane work).
  // If the picks left none in, slot one into the rotating day with the most room and trim for time.
  if(!isKB && !isPower && !workouts.some(wk=>wk.ex.some(e=>isRotational(e.n)))){
    const cands=(BUILD_POOL.core||[]).filter(isRotational);
    let bestI=-1, bestLen=99;
    workouts.forEach((wk,i)=>{ if(wk.rotate===false) return; if(dayDomain(wk.name).indexOf("core")<0) return; if(wk.ex.length<bestLen){ bestLen=wk.ex.length; bestI=i; } });
    if(bestI>=0){
      const wk=workouts[bestI];
      const cand=cands.find(x=>!injuryBlocks(x,b.injuries)&&allowsAt(x,wk._lvl)&&suitsExp(x,b.exp)&&!wk.ex.some(e=>e.n===x||familyKey(e.n)===familyKey(x)));
      if(cand){
        wk.ex.push({n:cand, t:accSets+" × "+cableRepBump(cand, reps.a), s:accSets}); wk._meta.push({comp:false, grp:"core"});
        const protect=new Set(emphG); protect.add("core");   // keep the rotational move; trim a lower-priority one for time
        trimDay(wk, wk._meta, protect);
      }
    }
  }
  workouts.forEach(wk=>{ delete wk._meta; delete wk._lvl; });
  const objLbl=isPower ? "Powerlifting" : ({muscle:"Hypertrophy",strength:"Strength",fatloss:"Fat-loss",fitness:"Fitness"}[b.obj]||"Custom");
  const accLbl={gym:"",park:" · park",home:" · home",mostly_gym:" · gym+home",mostly_home:" · home+gym",kb:" · kettlebell"}[access]||"";
  const splitLbl = (!isPower && !isKB && (b.split||"auto")!=="auto" && SPLIT_LABEL[b.split]) ? " · "+SPLIT_LABEL[b.split] : "";
  return { id:"custom-"+Date.now(), name:objLbl+splitLbl+accLbl, level:b.exp, daysPerWeek:b.freq+(kbDay?1:0), workouts };
}
document.querySelectorAll("#sheetBuild .bopt").forEach(seg=>{ const k=seg.dataset.k; seg.querySelectorAll(".s").forEach(s=> s.onclick=()=>{
  seg.querySelectorAll(".s").forEach(x=>x.classList.toggle("active",x===s)); const v=s.dataset.v; build[k]=isNaN(+v)?v:+v; updateBuildPreview(); }); });
document.querySelectorAll('#sheetBuild .bchips:not(.multi):not([data-k="focus"])').forEach(grp=>{ const k=grp.dataset.k; grp.querySelectorAll(".chip").forEach(c=> c.onclick=()=>{
  grp.querySelectorAll(".chip").forEach(x=>x.classList.toggle("on",x===c)); build[k]=c.dataset.v; updateBuildPreview(); }); });
// focus: pick up to TWO areas — emphasis becomes the union (per-muscle max) of their presets; "Balanced" is exclusive
function emphasisFromFocuses(focuses){
  const list=(focuses||[]).filter(Boolean), hasBal=list.indexOf("balanced")>=0, foci=list.filter(f=>f!=="balanced");
  if(!foci.length) return emphasisPreset("balanced");
  const e={}; BUILD_GROUPS.forEach(m=>e[m]=0);
  foci.forEach(f=>{ const p=emphasisPreset(f); BUILD_GROUPS.forEach(m=> e[m]=Math.max(e[m], p[m]!=null?p[m]:0)); });
  if(hasBal) BUILD_GROUPS.forEach(m=>{ e[m]=0.5+(e[m]-0.5)*0.4; });   // "Balanced + X" = a light lean, not a full focus
  return e;
}
document.querySelectorAll('#sheetBuild .bchips[data-k="focus"] .chip').forEach(c=> c.onclick=()=>{
  const v=c.dataset.v; let sel=Array.isArray(build.focus)?build.focus.slice():[];
  const i=sel.indexOf(v);                                              // plain multi-select, cap 2 — Balanced can pair with one area for a light lean
  if(i>=0) sel.splice(i,1); else { sel.push(v); if(sel.length>2) sel.shift(); }
  if(!sel.length) sel=["balanced"];
  build.focus=sel; build.emphasis=emphasisFromFocuses(sel); syncEmphasisChips(); updateBuildPreview();
});
document.querySelectorAll("#sheetBuild .bchips.multi").forEach(grp=>{ const k=grp.dataset.k; grp.querySelectorAll(".chip").forEach(c=> c.onclick=()=>{
  c.classList.toggle("on"); build[k]=[].map.call(grp.querySelectorAll(".chip.on"),x=>x.dataset.v); updateBuildPreview(); }); });
function syncEmphasisChips(){ const sel=Array.isArray(build.focus)?build.focus:(build.focus?[build.focus]:[]);
  document.querySelectorAll('#sheetBuild .bchips[data-k="focus"] .chip').forEach(c=> c.classList.toggle("on", sel.indexOf(c.dataset.v)>=0)); }
// The builder rose uses the same average-normalized curve as the feed/share roses (ROSE_MID/GAMMA).
// Because the render normalizes to the average worked muscle, changing any wedge rescales the others —
// "drag one, the rest move proportionally". The drag logic lives in the pointer handlers below.
let buildExpanded=new Set();   // which rolled-up wedges are split open on the planner's emphasis radar
// emphasis to plot for a display spoke: a collapsed parent shows the mean of its heads, EXCLUDING de-emphasised
// auxiliary heads (e.g. Lower Back) — otherwise a "Balanced" plan reads uneven because Back is dragged down by
// the low default on the erectors. Plain spokes read straight through.
function emphMainSubs(g){ const subs=SUBGROUPS[g].filter(m=>AUX_EMPH.indexOf(m)<0); return subs.length?subs:SUBGROUPS[g]; }
function emphVal(g){
  if(SUBGROUPS[g] && !buildExpanded.has(g)){ const s=emphMainSubs(g).map(m=>build.emphasis[m]!=null?build.emphasis[m]:0.5); return s.reduce((a,b)=>a+b,0)/s.length; }
  return build.emphasis[g]!=null?build.emphasis[g]:0.5;
}
function drawEmphasisRadar(){
  const c=$("buildRadar"); if(!c) return; const ctx=c.getContext("2d"), W=c.width, H=c.height; ctx.clearRect(0,0,W,H);
  const G=roseGroups(buildExpanded), cx=W/2, cy=H/2, R=W*0.30, n=G.length;
  const cs=getComputedStyle(document.documentElement), accent=(cs.getPropertyValue("--accent")||"#0a84ff").trim(), lab=(cs.getPropertyValue("--l3")||"#888").trim();
  const pt=(i,rr)=>{ const a=(-90+i*360/n)*Math.PI/180; return [cx+rr*Math.cos(a), cy+rr*Math.sin(a)]; };
  // Sums-to-1 distribution; radius is a gentle curve of each muscle's share (shared roseRadii / ROSE_GAMMA).
  const em={}; G.forEach(g=> em[g]=emphVal(g));
  const frac=roseRadii(G, em);
  ctx.strokeStyle="rgba(128,128,128,.22)"; ctx.lineWidth=1.5;
  [0.5,1].forEach(f=>{ ctx.beginPath(); ctx.arc(cx,cy,R*f,0,Math.PI*2); ctx.stroke(); });
  const half=Math.PI/n - 0.05;
  G.forEach((g,i)=>{ const a=(-90+i*360/n)*Math.PI/180, rr=R*frac[i], col=MCOLOR[g]||accent;
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,rr,a-half,a+half); ctx.closePath();
    ctx.fillStyle=col; ctx.globalAlpha=.28; ctx.fill(); ctx.globalAlpha=1; ctx.lineWidth=2.5; ctx.strokeStyle=col; ctx.stroke(); });
  // grab handle at each wedge tip
  G.forEach((g,i)=>{ const [x,y]=pt(i,R*frac[i]); ctx.beginPath(); ctx.arc(x,y,14,0,Math.PI*2); ctx.fillStyle=MCOLOR[g]||accent; ctx.fill(); ctx.lineWidth=3; ctx.strokeStyle="#fff"; ctx.stroke(); });
  ctx.fillStyle=lab; ctx.font=cfont(W,"label"); ctx.textBaseline="middle";
  G.forEach((g,i)=>{ const [x,y]=pt(i,R+50), co=Math.cos((-90+i*360/n)*Math.PI/180); ctx.textAlign=Math.abs(co)<0.3?"center":(co>0?"left":"right");
    const isParent=SUBGROUPS[g] && !buildExpanded.has(g); fitText(ctx, (MSHORT[g]||g)+(isParent?" ›":""), x, y); });
}
// the standard-split picker — repopulated on every preview update so it tracks the chosen day count
// (and steps aside for the power/kettlebell modes, which carry their own fixed structure)
function renderSplitChips(){
  const box=$("buildSplitChips"); if(!box) return;
  const locked = build.bias==="power" ? "Powerlifting uses a fixed Squat · Bench · Deadlift split."
    : build.access==="kb" ? "Kettlebell-only mode runs full-body kettlebell days." : null;
  if(locked){ box.innerHTML='<p class="levelcap" style="margin:2px 0 0;">'+locked+'</p>'; return; }
  const opts=availableSplits(build.freq);
  if(!opts.some(o=>o.id===(build.split||"auto"))) build.split="auto";   // current pick invalid at this day count → revert to recommended
  box.innerHTML=opts.map(o=>'<button class="chip'+((build.split||"auto")===o.id?" on":"")+'" data-split="'+o.id+'">'+esc(o.label)+'</button>').join('');
  box.querySelectorAll(".chip").forEach(c=> c.onclick=()=>{ build.split=c.dataset.split; updateBuildPreview(); });
}
function renderBuildOutlook(plan){
  const box=$("buildOutlook"); if(!box) return;
  const o=buildOutlook(plan);
  box.className="progverd v-"+o.v;
  box.innerHTML='<span class="pvdot"></span><span><b>'+esc(o.label)+'</b> — '+esc(o.detail)+'</span>';
}
function updateBuildPreview(){
  syncEmphasisChips(); drawEmphasisRadar(); renderSplitChips();
  const bc=$("biasCap"); if(bc) bc.textContent=BIAS_CAP[build.bias||"balanced"]||"";
  const plan=buildPlan(build), sc=planScores(plan);
  $("buildPrevScores").innerHTML='<span class="psc"><b>Balance</b> '+sc.balance+'<small>/5</small></span><span class="psc"><b>Hypertrophy</b> '+sc.hyp+'<small>/5</small></span>';
  renderBuildOutlook(plan);
}
(function(){ const c=$("buildRadar"); if(!c) return; let dragging=false, downX=0, downY=0, moved=false;
  const curG=()=>roseGroups(buildExpanded);
  const nearestSpoke=(ev)=>{ const r=c.getBoundingClientRect(); const px=(ev.clientX-r.left)/r.width*c.width, py=(ev.clientY-r.top)/r.height*c.height;
    const G=curG(), n=G.length, cx=c.width/2, cy=c.height/2, ang=Math.atan2(py-cy,px-cx)*180/Math.PI;
    let bestI=0,bestD=999; for(let i=0;i<n;i++){ const a=-90+i*360/n, d=Math.abs(((ang-a+540)%360)-180); if(d<bestD){bestD=d;bestI=i;} } return bestI; };
  // Render is average-normalized: radius ≈ ROSE_MID·(e/mean). setFromFrac sets the spoke so its wedge
  // tracks the finger — at the rim it sits well above the field; at ROSE_MID it matches the average.
  // (Using the OTHER display spokes' mean as the reference; changing one wedge rescales the rest.)
  const meanOther=(g)=>{ const o=curG().filter(m=>m!==g).map(emphVal);
    return Math.max(0.0001, o.reduce((a,b)=>a+b,0)/Math.max(1,o.length)); };
  // a collapsed parent writes its value to all of its heads; a head or plain group writes itself
  const setEmph=(g,e)=>{ e=Math.max(0.04,e); if(SUBGROUPS[g] && !buildExpanded.has(g)) emphMainSubs(g).forEach(s=>build.emphasis[s]=e); else build.emphasis[g]=e; };
  const setFromFrac=(g, frac)=>{ frac=Math.max(0.05, Math.min(1, frac)); const mo=meanOther(g);
    const e = mo*Math.pow(Math.max(0.001,frac)/ROSE_MID, 1/ROSE_GAMMA);   // invert radius=ROSE_MID·(e/mean)
    setEmph(g, e); build.focus=[]; syncEmphasisChips(); updateBuildPreview(); };
  const applyDrag=(ev)=>{ const r=c.getBoundingClientRect(); const px=(ev.clientX-r.left)/r.width*c.width, py=(ev.clientY-r.top)/r.height*c.height;
    const cx=c.width/2, cy=c.height/2, R=c.width*0.30, i=nearestSpoke(ev);
    setFromFrac(curG()[i], Math.hypot(px-cx,py-cy)/R); };
  c.addEventListener("pointerdown", e=>{ dragging=true; downX=e.clientX; downY=e.clientY; moved=false; try{ c.setPointerCapture(e.pointerId); }catch(_){} e.preventDefault(); });
  c.addEventListener("pointermove", e=>{ if(!dragging) return; if(Math.hypot(e.clientX-downX,e.clientY-downY)>7){ moved=true; applyDrag(e); } });
  c.addEventListener("pointerup", e=>{ if(dragging && !moved){
      const g=curG()[nearestSpoke(e)], parent=SUBGROUPS[g]?g:AGG[g];
      if(parent){ if(buildExpanded.has(parent)) buildExpanded.delete(parent); else buildExpanded.add(parent); drawEmphasisRadar(); }   // tap a roll-up (or head) to split/collapse
      else { const mo=meanOther(g); setEmph(g, emphVal(g) > mo*1.25 ? mo : mo*1.8); build.focus=[]; syncEmphasisChips(); updateBuildPreview(); } }   // tap a plain muscle to toggle a boost
    dragging=false; });
  c.addEventListener("pointercancel", ()=>{ dragging=false; });
})();
$("buildPlan").onclick=()=>{ closeSheet("Plans");
  build.focus=(settings.focusAreas||["balanced"]).slice();        // recommend the focus you stated in Me (you can change it)
  build.emphasis=emphasisFromFocuses(build.focus);
  openSheet("Build"); updateBuildPreview(); coach("build","Tap a focus or drag the radar to emphasise muscles — your plan rebuilds around them. Pick your days and time and we choose the split."); };
$("buildClose").onclick=()=>closeSheet("Build");
$("scrimBuild").onclick=()=>closeSheet("Build");
$("buildGo").onclick=async()=>{
  const plan=buildPlan(build);
  plans.push(plan); settings.activePlanId=plan.id; settings.pointers[plan.id]=0; freeMode=false;
  await sset("plans",plans); await sset("settings",settings);
  curWk=nextRotateIndex(plan); if(curWk<0) curWk=0;
  closeSheet("Build"); renderAll();
  toast("Your plan is ready — first workout loaded.", true);
  // if this plan's focus diverges from your stated focus, offer to update it (never forced)
  const bf=(Array.isArray(build.focus)?build.focus:[]).filter(Boolean).slice().sort().join(",");
  const sf=(settings.focusAreas||["balanced"]).slice().sort().join(",");
  if(bf && bf!=="balanced" && bf!==sf){
    const human=listWords((Array.isArray(build.focus)?build.focus:[]).map(f=>FOCUS_LABEL[f]||f));
    confirmAsk("This plan leans toward "+human+", different from your stated focus. Make that your overall focus?","Update focus",async()=>{
      settings.focusAreas=(build.focus||[]).slice(); await sset("settings",settings); renderObjective(); toast("Focus updated to match.");
    });
  }
};

// ================= utils =================
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function hexAlpha(hex,a){ const h=hex.replace('#',''); return 'rgba('+parseInt(h.slice(0,2),16)+','+parseInt(h.slice(2,4),16)+','+parseInt(h.slice(4,6),16)+','+a+')'; }
function accentHex(){ return (getComputedStyle(document.documentElement).getPropertyValue('--accent')||'#c96810').trim(); }
// ===== backup / restore =====
// Backup covers exactly the synced keys (CLOUD_KEYS) — draft stays device-only in both layers.
// Binary base64 codecs (ArrayBuffer ⇄ base64) — distinct from the string b64e/b64d used for plan
// codes above. Kept under separate names so the two never collide in this shared script scope.
function bufToB64(buf){ return btoa(String.fromCharCode.apply(null,new Uint8Array(buf))); }
function b64ToBuf(str){ const bin=atob(str), a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i); return a; }
// New backups stretch harder. The count MUST travel with each backup: raising it in place would make
// every existing file undecryptable, and the app would report that as "wrong passphrase" — sending you
// hunting for a typo that never happened. Old backups carry no count and are read at the old 150k.
const PBKDF2_ITERS=600000, PBKDF2_LEGACY=150000;
async function deriveKey(pass,salt,iters){
  const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:iters||PBKDF2_LEGACY,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
// A 5-word phrase from a 60-word list is ~29 bits; paired with 600k PBKDF2 that is far past anything a
// GPU chews through, and it is easier to write down correctly than a string of symbols.
const PASS_WORDS=("anchor amber badge barley beacon birch bramble cedar cinder clover cobalt copper coral crest dapple delta "
 +"drift ember fathom fennel ferry flint garnet gable harbor hazel heron ivory jasper kettle lantern larch linen marble meadow "
 +"mellow mosaic nectar nimbus oaken onyx orchard pebble pewter plum quarry quiver ridge rowan saffron sable sorrel spruce "
 +"thistle timber umber vellum verdant willow zephyr").split(/\s+/).filter(Boolean);
function genPassphrase(){
  const n=5, out=[], r=new Uint32Array(n); crypto.getRandomValues(r);
  for(let i=0;i<n;i++) out.push(PASS_WORDS[r[i]%PASS_WORDS.length]);
  return out.join("-");
}
const PASS_MIN=12;
// Replaces window.prompt(), which no password manager can see. Resolves to the passphrase, or null.
let _passResolve=null;
function askPassphrase(opts){
  opts=opts||{};
  return new Promise(res=>{
    const wrap=$("passWrap"); if(!wrap){ res(null); return; }
    _passResolve=res;
    $("pTitle").textContent=opts.title||"Passphrase";
    $("pNote").textContent=opts.note||"";
    $("pWarn").textContent="";
    const inp=$("passInput");
    inp.value=""; inp.placeholder=opts.placeholder||"Passphrase";
    inp.setAttribute("autocomplete", opts.existing ? "current-password" : "new-password");
    $("passUser").value=(cloudUser&&cloudUser.email)||settings.displayName||"yalla";
    $("passGen").style.display=opts.existing?"none":"";
    $("pYes").textContent=opts.action||(opts.existing?"Unlock":"Save");
    wrap.classList.add("show");
    setTimeout(()=>{ try{ inp.focus(); }catch(e){} },60);
  });
}
function closePass(val){
  const wrap=$("passWrap"); if(wrap) wrap.classList.remove("show");
  const r=_passResolve; _passResolve=null; if(r) r(val);
}
if($("passForm")){
  $("passForm").onsubmit=(e)=>{
    e.preventDefault();
    const v=$("passInput").value||"";
    const existing=$("passInput").getAttribute("autocomplete")==="current-password";
    if(!existing && v.length<PASS_MIN){ $("pWarn").textContent="Use at least "+PASS_MIN+" characters — or tap Suggest."; return; }
    if(!v){ $("pWarn").textContent="Enter your passphrase."; return; }
    closePass(v);
  };
  $("pNo").onclick=()=>closePass(null);
  $("pScrim").onclick=()=>closePass(null);
  $("passGen").onclick=()=>{ const g=genPassphrase(); const i=$("passInput"); i.type="text"; i.value=g;
    $("pWarn").textContent="Write this down — nobody can recover it for you."; };
}
async function gatherData(){ const o={app:"yalla",v:1,exportedAt:Date.now(),data:{}}; for(const k of CLOUD_KEYS){ o.data[k]=await sget(k); } return o; }
// the file the person saves also holds the device-only health record; the sync layer's snapshots (gatherData) do not
async function backupData(){ const o=await gatherData(); if(health) o.data.health=health; return o; }
async function shareOrDownload(blob,fname){
  try{ const file=new File([blob],fname,{type:blob.type||"application/octet-stream"});
    if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:"Yalla"}); return; }
  }catch(e){ if(e&&e.name==="AbortError") return; }
  const url=URL.createObjectURL(blob), a=document.createElement("a"); a.href=url; a.download=fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function doExport(){
  const payload=await backupData(), json=JSON.stringify(payload); let blob, enc=false, pass="";
  pass = await askPassphrase({
    title:"Encrypt this backup?",
    note:"This file holds your whole training log"+(health?" and your health answers":"")+". A passphrase encrypts it — your password manager can save it. Cancel to download it unencrypted instead.",
    action:"Encrypt"
  }) || "";
  if(pass && crypto && crypto.subtle){
    try{
      const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
      const key=await deriveKey(pass,salt,PBKDF2_ITERS), ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(json));
      // `iter` travels with the file: without it, any future change to the count makes this backup
      // undecryptable and the app would blame the passphrase
      blob=new Blob([JSON.stringify({app:"yalla",v:1,enc:true,iter:PBKDF2_ITERS,exportedAt:payload.exportedAt,salt:bufToB64(salt),iv:bufToB64(iv),data:bufToB64(ct)})],{type:"application/json"}); enc=true;
    }catch(e){ toast("Couldn't encrypt — export cancelled. Your data was not written unencrypted."); return; }
  } else if(pass){ toast("Encryption unavailable here — export cancelled to keep your passphrase meaningful."); return; }
  if(!blob) blob=new Blob([json],{type:"application/json"});
  await shareOrDownload(blob,"yalla-backup-"+new Date().toISOString().slice(0,10)+(enc?".enc":"")+".json");
  settings.lastBackupAt = Date.now(); await sset("settings", settings);
  toast(enc?"Encrypted backup ready — keep it safe.":"Backup ready — save it to Files or iCloud.");
}
async function applyRestore(obj){
  let data = obj && obj.data;
  if(obj && obj.enc){
    const pass=await askPassphrase({ title:"Unlock this backup", note:"Enter the passphrase this file was encrypted with.", existing:true, action:"Unlock" });
    if(!pass){ toast("Restore cancelled."); return; }
    try{ const key=await deriveKey(pass,b64ToBuf(obj.salt),obj.iter||PBKDF2_LEGACY),
      pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64ToBuf(obj.iv)},key,b64ToBuf(obj.data));
      data=JSON.parse(new TextDecoder().decode(pt)).data;
    }catch(e){ toast("Wrong passphrase or corrupt file."); return; }
  }
  if(!data || typeof data!=="object" || !("settings" in data || "history" in data || "plans" in data)){ toast("That doesn't look like a Yalla backup."); return; }
  // sset() marks and pushes, so a restore does NOT stop at this device: the restored data is stamped
  // with now(), beats every other device at the next reconcile, and is adopted everywhere. Say so.
  const reach = cloudReady()
    ? "Restore replaces all current data on this device, in your account, and on your other devices. Continue?"
    : "Restore replaces all current data on this device with the backup. Continue?";
  confirmAsk(reach,"Restore",async()=>{
    // keep an escape hatch: nothing else snapshots the pre-restore state, and there is no undo
    try{ const pre=await gatherData(); if(pre) await _localSet("_preRestore", {t:Date.now(), data:pre}); }catch(e){}
    const prevAccent=isAccent(settings.accent) ? settings.accent : null, preS=settings;
    // the restored target is a target change made now: last week keeps the target it was judged at (stars spec 2.3)
    const wk=starWeekId(), pwk=starWeekId(starWeekRange(wk)[0]-1), pst=preS.stars, preT=pst ? starBaseTarget() : null,
      preTP = !pst ? null : pst.tAt && pst.tAt[pwk]!=null ? pst.tAt[pwk] : pst.tWk && pwk<pst.tWk ? (pst.tPrev||2) : preT;
    for(const k of CLOUD_KEYS){ if(data[k]!=null) await sset(k,data[k]); }
    if(data.health!=null){ health=data.health; await sset("health",health); }
    // stars, badges and deloads only grow: an older backup keeps what was earned since; every other field is the backup's
    setSettings(mergeGrowingSettings(preS, Object.assign({}, (await sget("settings"))||{})));
    if(pst && settings.stars){ const st=settings.stars=Object.assign({}, settings.stars);
      st.tAt=Object.assign({}, st.tAt, { [pwk]:preTP }); st.tWk=wk; st.tPrev=preT; }
    // a backup from before the accent picker has no accent: keep this device's, as cloud adopt does
    if(prevAccent && !isAccent(settings.accent)) settings.accent=prevAccent;
    setPlans((await sget("plans"))||[]); setLast((await sget("lastsets"))||{}); setBw((await sget("bodyweight"))||[]); setHist((await sget("history"))||{}); setExtlog((await sget("extlog"))||[]);
    setLedger((await sget("predledger"))||[]); setCalib((await sget("calib"))||lgFreshCalib()); measures=(await sget("measures"))||[];
    if(!plans.length) setPlans(DEFAULT_PLANS.map(p=>JSON.parse(JSON.stringify(p))));
    if(!plans.find(p=>p.id===settings.activePlanId)) settings.activePlanId=plans[0].id;
    starLateBackfill(); if(!settings.stars) seedStars(); else checkStars({silent:true});   // count the restored history; adds only
    await sset("settings",settings);
    curWk=0; freeMode=false; swaps={}; draft={}; await sset("draft", draft);
    applyTheme(); renderAll();
    toast("Backup restored — welcome back.",true);
  });
}
$("exportBtn").onclick=doExport;
$("importBtn").onclick=()=>$("importFile").click();
if($("acctLoginBtn")) $("acctLoginBtn").onclick=()=>{ const e=($("acctEmail").value||"").trim(); if(!e||e.indexOf("@")<0){ toast("Enter your email address."); return; } cloudLogin(e); };
if($("acctVerifyBtn")) $("acctVerifyBtn").onclick=()=>{ const e=($("acctEmail").value||"").trim(); cloudVerify(e, $("acctCode").value); };
if($("acctLogoutBtn")) $("acctLogoutBtn").onclick=cloudLogout;
if($("acctName")) $("acctName").onchange=async()=>{ const v=$("acctName").value.trim().slice(0,24);
  settings.displayName=v; if(!settings.name) settings.name=v; await sset("settings",settings);
  if(cloudReady()){ try{ await sb.from("profiles").upsert({ user_id:cloudUser.id, display_name:v||cloudUser.email.split("@")[0] }); }catch(e){} }
  if($("ovGreet")) $("ovGreet").textContent=ovGreeting(); toast("I'll call you "+(v||"by your email")+"."); };
if($("acctPush")) $("acctPush").onclick=cloudForcePush;
if($("nameSave")) $("nameSave").onclick=saveDisplayName;
if($("acctDelete")) $("acctDelete").onclick=cloudDeleteData;
// Sharing intensity: 0 off · 1 summary · 2 detail (sets×reps) · 3 full (incl. weights).
// This level governs only what YOU publish; you always see friends' posts at the level they chose.
const SHARE_HINTS=[
  "Off — you don't publish anything. You can still see friends' workouts.",
  "Summary — accepted friends see your counts, volume and a muscle map.",
  "Detail — friends also see each exercise with sets & reps (no weights).",
  "Full — friends see everything, including the weights you lifted." ];
function renderShareSeg(){
  const lvl=settings.shareLevel||0;
  document.querySelectorAll("#shareSeg .s").forEach(s=> s.classList.toggle("active", (+s.dataset.lvl)===lvl));
  const hint=$("shareSegHint");
  if(hint) hint.textContent = (SHARE_HINTS[lvl]||"")
    + (!dbHardened && lvl>=2 ? " (Publishing summary-only until the friends features are enabled.)" : "");
}
document.querySelectorAll("#shareSeg .s").forEach(s=>{
  s.onclick=async()=>{ const lvl=+s.dataset.lvl; settings.shareLevel=lvl; settings.shareActivity=lvl>0;
    await sset("settings",settings); renderShareSeg();
    toast(lvl===0?"Sharing off — you won't publish anything." : "Sharing on — "+["","summaries","detail (sets & reps)","full detail incl. weights"][lvl]+"."); };
});

// ---- Friends (visibility, share code, requests, following) ----
// Whole surface depends on the friends-only schema being live (dbHardened); built dynamically.
const VIS_HINTS={ private:"Private — only friends you accept can follow you and see your workouts.",
                  public:"Public — anyone can follow you without approval and see what you share." };
let _myCode="";
// reflect the incoming-request count on the presence rail's "All" tile + the Settings "Manage friends" row
function setFriendsBadge(n){
  const rb=$("railBadge");
  if(rb){ rb.textContent=n>0?String(n):""; rb.hidden=!(n>0); }
  const sub=$("manageFriendsSub");
  if(sub) sub.textContent = n>0 ? (n+" request"+(n>1?"s":"")) : "";
}

// ---- avatars: friends read as people. A user's chosen colour+emoji (from their profile) wins;
// otherwise a deterministic monogram. Per-user prefs are cached as we load them from RPCs/profiles.
const _avatarCache={};   // uid -> { color, emoji, icon, style }
// Only a literal hex or hsl() colour may reach a style attribute. Validated on the way IN so one gate
// covers all 13 render sites. hsl() must stay allowed: avatarColor() below mints hsl(...) and saveAvatar
// stores it, so a hex-only rule would blank the avatar of every user who never picked a swatch.
const AV_COLOR_RE=/^(#[0-9a-f]{3}([0-9a-f]{3})?|hsl\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*\))$/i;
function safeAvColor(c){ c=String(c==null?"":c).trim(); return AV_COLOR_RE.test(c) ? c : null; }
function recordAvatars(rows){ (rows||[]).forEach(r=>{ if(r && r.user_id && ("avatar_color" in r || "avatar_emoji" in r || "avatar_icon" in r || "avatar_style" in r))
  _avatarCache[r.user_id]={ color:safeAvColor(r.avatar_color), emoji:r.avatar_emoji||null, icon:r.avatar_icon||null, style:r.avatar_style||null }; }); }
function avatarColor(seed){ let h=0; const s=String(seed||"?"); for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))>>>0; return "hsl("+(h%360)+",55%,50%)"; }
function initials(name){ const p=String(name||"").trim().split(/\s+/).filter(Boolean); if(!p.length) return "🙂"; return (p[0][0]+(p[1]?p[1][0]:"")).toUpperCase(); }
// background per style — solid colour, a deeper gradient, a hue-shifted duotone, or solid (ring adds a class)
function avatarBg(color, style){
  if(style==="gradient") return "linear-gradient(135deg,"+color+", color-mix(in srgb,"+color+" 60%, #000))";
  if(style==="duotone")  return "linear-gradient(135deg,"+color+", color-mix(in srgb,"+color+" 45%, var(--brand)))";   // brand, not the viewer's accent: an avatar looks the same to everyone
  return color;
}
// ---- generative art avatars: a seeded PRNG paints abstract, deterministic art (colour blends,
// diagonal bands, or facets). Same seed → same art for everyone, so friends see what you picked. ----
function _seedHash(s){ let h=2166136261>>>0; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function _rng(seed){ let a=_seedHash(seed)||1; return function(){ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function genAvatarSVG(seed){
  const r=_rng(seed), rnd=(a,b)=>a+(b-a)*r(), ri=(a,b)=>Math.floor(rnd(a,b+1));
  const baseHue=ri(0,359), sat=ri(62,86), lig=ri(46,60);
  const hue=o=>'hsl('+(((baseHue+o)%360+360)%360)+','+sat+'%,'+lig+'%)';
  const pal=[hue(0),hue(ri(20,55)),hue(ri(-55,-20)),hue(ri(120,210))];
  const v=ri(0,2); let s='<rect width="100" height="100" fill="'+pal[0]+'"/>';
  if(v===0){ for(let i=0;i<4;i++) s+='<circle cx="'+ri(8,92)+'" cy="'+ri(8,92)+'" r="'+ri(26,54)+'" fill="'+pal[1+(i%3)]+'" fill-opacity="0.55"/>'; }
  else if(v===1){ s+='<g transform="rotate('+ri(-42,42)+' 50 50)">'; let x=-40,i=0; while(x<140){ const w=ri(9,24); s+='<rect x="'+x+'" y="-40" width="'+w+'" height="180" fill="'+pal[1+(i%3)]+'" fill-opacity="0.85"/>'; x+=w; i++; } s+='</g>'; }
  else { for(let i=0;i<5;i++){ const p=[[ri(0,100),ri(0,100)],[ri(0,100),ri(0,100)],[ri(0,100),ri(0,100)]]; s+='<polygon points="'+p.map(q=>q.join(',')).join(' ')+'" fill="'+pal[1+(i%3)]+'" fill-opacity="0.72"/>'; } }
  return s;
}
function avatarHTML(name, opts){ opts=opts||{}; const sz=opts.size||40, uid=opts.uid, pref=(uid&&_avatarCache[uid])||{};
  const icon  = opts.icon!==undefined ? opts.icon : pref.icon;
  const emoji = opts.emoji!==undefined ? opts.emoji : pref.emoji;
  const style = opts.style!==undefined ? opts.style : pref.style;
  let inner, bg;
  if(icon){ inner='<svg viewBox="0 0 100 100" width="'+sz+'" height="'+sz+'" preserveAspectRatio="xMidYMid slice" style="display:block">'+genAvatarSVG(icon)+'</svg>'; bg='transparent'; }
  else { const color = safeAvColor(opts.color) || safeAvColor(pref.color) || avatarColor(opts.seed||uid||name||"?");
    inner = emoji ? esc(emoji) : esc(initials(name)); bg=esc(avatarBg(color,style)); }
  return '<span class="avatar'+(opts.live?" live":"")+(style==="ring"&&!icon?" r-ring":"")+'" style="width:'+sz+'px;height:'+sz+'px;font-size:'+Math.round(sz*(emoji?0.52:0.4))+'px;background:'+bg+';">'+inner+'</span>'; }
// keep my own cached avatar in sync with my saved prefs (so it shows on my feed posts / Me card)
function syncSelfAvatar(){ if(cloudUser) _avatarCache[cloudUser.id]={ color:safeAvColor(settings.avatarColor), emoji:settings.avatarEmoji||null, icon:settings.avatarIcon||null, style:settings.avatarStyle||null }; }

// palette + symbol options for the editor
const AV_COLORS=["#e8551c","#ff3b30","#ff9500","#ffcc00","#34c759","#00c7be","#30b0c7","#007aff","#5856d6","#af52de","#ff2d55","#8e8e93"];
const AV_EMOJIS=["🔥","💪","⚡","🏋️","🤸","🧠","🦁","🐺","🦅","😈","☠️","🎯","🚀","🥇","⭐","❤️","🌶️","🍑"];
// one-tap "characters" — a complete look (emoji + colour + style)
const AV_PRESETS=[
  {emoji:"🦁",color:"#ff9500",style:"gradient"}, {emoji:"🐺",color:"#30b0c7",style:"duotone"},
  {emoji:"🔥",color:"#ff3b30",style:"gradient"}, {emoji:"🦅",color:"#5856d6",style:"solid"},
  {emoji:"🐉",color:"#34c759",style:"duotone"},  {emoji:"🦄",color:"#af52de",style:"gradient"},
  {emoji:"🏋️",color:"#007aff",style:"ring"},     {emoji:"🥇",color:"#ffcc00",style:"solid"} ];
let _avEditColor=null, _avEditEmoji=null, _avEditStyle="solid", _avEditIcon=null, _avArtSeeds=[];
function freshArtSeeds(){ _avArtSeeds=Array.from({length:12},()=> Math.random().toString(36).slice(2,9)); }
function renderAvatarEditor(){
  const nm=settings.displayName||settings.name||"You";
  const prev=$("avPreview"); if(prev) prev.innerHTML=avatarHTML(nm,{size:92,color:_avEditColor,emoji:_avEditEmoji||undefined,style:_avEditStyle,icon:_avEditIcon});
  // generated art — current pick first, then the shuffled set
  const ag=$("avArt");
  if(ag){ const seeds=[]; if(_avEditIcon) seeds.push(_avEditIcon); _avArtSeeds.forEach(s=>{ if(seeds.indexOf(s)<0) seeds.push(s); });
    ag.innerHTML=seeds.slice(0,12).map(s=>'<button class="artbtn'+(s===_avEditIcon?" sel":"")+'" data-s="'+esc(s)+'">'+avatarHTML("",{size:46,icon:s})+'</button>').join('');
    ag.querySelectorAll(".artbtn").forEach(b=> b.onclick=()=>{ _avEditIcon=b.dataset.s; saveAvatar(); }); }
  const ps=$("avPresets");
  if(ps){ ps.innerHTML=AV_PRESETS.map((p,i)=>'<button class="emojibtn" data-i="'+i+'" style="background:'+avatarBg(p.color,p.style)+';">'+p.emoji+'</button>').join('');
    ps.querySelectorAll(".emojibtn").forEach(b=> b.onclick=()=>{ const p=AV_PRESETS[+b.dataset.i]; _avEditColor=p.color; _avEditEmoji=p.emoji; _avEditStyle=p.style; _avEditIcon=null; saveAvatar(); }); }
  document.querySelectorAll("#avStyleSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.st===_avEditStyle && !_avEditIcon));
  const sw=$("avSwatches");
  if(sw){ sw.innerHTML=AV_COLORS.map(c=>'<span class="swatch'+(c===_avEditColor && !_avEditIcon?" sel":"")+'" data-c="'+c+'" style="background:'+c+';"></span>').join('');
    sw.querySelectorAll(".swatch").forEach(s=> s.onclick=()=>{ _avEditColor=s.dataset.c; _avEditIcon=null; saveAvatar(); }); }
  const eg=$("avEmojis");
  if(eg){ eg.innerHTML=AV_EMOJIS.map(e=>'<button class="emojibtn'+(e===_avEditEmoji && !_avEditIcon?" sel":"")+'" data-e="'+e+'">'+e+'</button>').join('');
    eg.querySelectorAll(".emojibtn").forEach(b=> b.onclick=()=>{ _avEditEmoji=b.dataset.e; _avEditIcon=null; saveAvatar(); }); }
}
function openAvatarEditor(){
  _avEditColor = settings.avatarColor || avatarColor((cloudUser&&cloudUser.id)||settings.displayName||"you");
  _avEditEmoji = settings.avatarEmoji || null;
  _avEditStyle = settings.avatarStyle || "solid";
  _avEditIcon  = settings.avatarIcon || null;
  if(!_avArtSeeds.length) freshArtSeeds();
  renderAvatarEditor(); openSheet("Avatar");
}
async function saveAvatar(){
  settings.avatarColor=_avEditColor||null; settings.avatarEmoji=_avEditEmoji||null; settings.avatarStyle=_avEditStyle||"solid"; settings.avatarIcon=_avEditIcon||null;
  await sset("settings",settings); syncSelfAvatar(); renderAvatarEditor();
  if(cloudReady()){
    // full write; if the DB is only partially migrated (missing icon/style cols), fall back to the legacy pair
    try{ const { error } = await sb.from("profiles").upsert({ user_id:cloudUser.id, avatar_color:settings.avatarColor, avatar_emoji:settings.avatarEmoji, avatar_icon:settings.avatarIcon, avatar_style:settings.avatarStyle }); if(error) throw error; }
    catch(e){ try{ await sb.from("profiles").upsert({ user_id:cloudUser.id, avatar_color:settings.avatarColor, avatar_emoji:settings.avatarEmoji }); }catch(e2){} }
  }
  renderMeProfile(); renderPresenceRail();
  if($("sheetFriends") && $("sheetFriends").classList.contains("show")) renderFriends();
}
document.querySelectorAll("#avStyleSeg .s").forEach(s=> s.onclick=()=>{ _avEditStyle=s.dataset.st; _avEditIcon=null; saveAvatar(); });
if($("avShuffle")) $("avShuffle").onclick=()=>{ freshArtSeeds(); renderAvatarEditor(); };
// ---- presence: am I/are they online? heartbeat keeps my last_seen fresh while the app is visible ----
function isOnline(ts){ try{ return !!(ts && (Date.now()-Date.parse(ts))<2*60*1000); }catch(e){ return false; } }
function statusAvatar(name, opts, online){ return '<span class="av-st">'+avatarHTML(name,opts)+(online?'<span class="pr-dot online"></span>':'')+'</span>'; }
let _presenceTimer=null;
async function touchPresence(){ if(!cloudReady()) return; try{ await sb.from("profiles").update({ last_seen:new Date().toISOString() }).eq("user_id", cloudUser.id); }catch(e){} }
function startPresence(){ if(_presenceTimer) clearInterval(_presenceTimer); if(!cloudReady()) return; touchPresence();
  _presenceTimer=setInterval(()=>{ if(document.visibilityState==="visible") touchPresence(); }, 60000); }
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") touchPresence(); });
const RAIL_USERS_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c0-3 2.5-4.6 5.5-4.6s5.5 1.6 5.5 4.6"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6"/><path d="M17.5 14.6c2.4.4 4 1.9 4 4.4"/></svg>';

// ---- Overview presence rail: friends as faces, live ones ringed; tap to watch or open a profile ----
async function renderPresenceRail(){
  const rail=$("presenceRail"); if(!rail) return;
  const ovm=$("ovMessages"); if(ovm) ovm.style.display=(cloudReady() && dbHardened)?"":"none";   // chat shortcut visible only when messaging is live
  if(!(cloudReady() && dbHardened)){ rail.style.display="none"; rail.innerHTML=""; return; }
  let following=[], live={}, reqN=0;
  try{ const { data } = await sb.rpc("my_following"); following=(data||[]).filter(u=>u.status==="accepted"); recordAvatars(following); }catch(e){}
  try{ const { data } = await sb.from("live_sessions").select("user_id,updated_at").eq("active",true);
    (data||[]).forEach(r=>{ if(r.user_id!==cloudUser.id && (Date.now()-Date.parse(r.updated_at))<15*60*1000) live[r.user_id]=true; }); }catch(e){}
  try{ const { data } = await sb.rpc("incoming_requests"); reqN=(data||[]).length; }catch(e){}
  rail.style.display="";
  const badge='<span class="pr-badge" id="railBadge"'+(reqN>0?"":" hidden")+'>'+(reqN>0?reqN:"")+'</span>';
  // no friends yet → a single slim entry into the hub
  if(!following.length){
    rail.innerHTML='<div class="railcta" id="railAll">Find your friends <span class="ovchev">›</span>'+badge+'</div>';
    $("railAll").onclick=openFriends; return;
  }
  // presence-first: live, then online, then the rest; surface the around-now count in the header
  const stat=u=> live[u.user_id]?2 : (isOnline(u.last_seen)?1:0);
  following.sort((a,b)=> stat(b)-stat(a) || (a.display_name||"").localeCompare(b.display_name||""));
  const aroundN=following.filter(u=>stat(u)>0).length;
  const faces=following.slice(0,12).map(u=>{ const nm=u.display_name||"Friend", s=stat(u); _nameCache[u.user_id]=nm;
    const sub = s===2 ? '<span class="pr-live">Live</span>' : '<span class="pr-name">'+esc(nm.split(" ")[0])+'</span>';
    const dot = s===1 ? '<span class="pr-dot online"></span>' : '';
    return '<div class="pr-item" data-uid="'+esc(u.user_id)+'" data-nm="'+esc(nm)+'" data-live="'+(s===2?1:0)+'"><span class="pr-av">'
      +avatarHTML(nm,{size:56,live:s===2,uid:u.user_id})+dot+'</span>'+sub+'</div>'; }).join('');
  rail.innerHTML='<div class="railhdr"><span class="ed-label" style="margin:0;">'+(aroundN?"Around now":"Friends")+'</span>'
    +'<span class="railall" id="railAll">All <span class="ovchev">›</span>'+badge+'</span></div>'
    +'<div class="prail">'+faces+'</div>';
  rail.querySelectorAll(".pr-item[data-uid]").forEach(el=>{
    if(el.dataset.live==="1") el.onclick=()=>openLiveView(el.dataset.uid, el.dataset.nm);   // live friend → straight to their session
    else bindFriendTap(el, el.dataset.uid, el.dataset.nm);                                  // else tap → profile, long-press → chat
  });
  const all=$("railAll"); if(all) all.onclick=openFriends;
}

// ---- friend profile: tap an avatar anywhere → their card, follow state, and recent workouts ----
async function openProfile(uid, name){
  if(!uid || (cloudUser && uid===cloudUser.id)) return;
  const body=$("profBody"); if(!body) return;
  name = name || _nameCache[uid] || "Lifter";
  $("profTitle").textContent=name;
  body.innerHTML='<div class="profhdr"><span id="profAv">'+avatarHTML(name,{size:84,uid:uid})+'</span><div class="pname">'+esc(name)+'</div><div class="profmeta" id="profMeta">…</div></div>'
    +'<div id="profAction" style="margin:14px 0 6px;"></div><div id="profActivity"></div>';
  openSheet("Profile");
  // pull their chosen avatar + last_seen (degrades to monogram / no-dot if the columns aren't there yet)
  let online=false;
  try{ const { data, error } = await sb.from("profiles").select("user_id,avatar_color,avatar_emoji,avatar_icon,avatar_style,last_seen").eq("user_id",uid).maybeSingle();
    if(error) throw error;
    if(data){ recordAvatars([data]); online=isOnline(data.last_seen); const pa=$("profAv"); if(pa) pa.innerHTML=statusAvatar(name,{size:84,uid:uid},online); } }
  catch(e){ try{ const { data } = await sb.from("profiles").select("user_id,avatar_color,avatar_emoji").eq("user_id",uid).maybeSingle();
    if(data){ recordAvatars([data]); const pa=$("profAv"); if(pa) pa.innerHTML=avatarHTML(name,{size:84,uid:uid}); } }catch(e2){} }
  let rel=null, live=false;
  try{ const { data } = await sb.rpc("my_following"); rel=(data||[]).find(u=>u.user_id===uid)||null; recordAvatars(data); }catch(e){}
  try{ const { data } = await sb.from("live_sessions").select("active,updated_at").eq("user_id",uid).maybeSingle();
    live = !!(data && data.active!==false && (Date.now()-Date.parse(data.updated_at))<15*60*1000); }catch(e){}
  const relTxt = rel ? (rel.status==="pending"?"Request pending":"You're friends") : "You're not following yet";
  const meta=$("profMeta"); if(meta){ meta.innerHTML = live ? '🔴 Training live' : (online ? '<span style="color:#34c759;">● Online now</span> · '+esc(relTxt) : esc(relTxt)); }
  const act=$("profAction");
  if(act){
    if(live){ act.innerHTML='<button class="btn wide" id="profWatch">🔴 Watch live now</button>';
      $("profWatch").onclick=()=>{ closeSheet("Profile"); openLiveView(uid, name); }; }
    else if(rel && rel.status==="accepted"){ act.innerHTML='<button class="btn wide" id="profMsg">'+ICON.chat+'Message</button>';
      // "Remove friend" intentionally lives in the Friends hub ("Your friends" → Remove), not here — keeps the profile message-first.
      $("profMsg").onclick=()=>{ closeSheet("Profile"); openChat(uid, name); }; }
    else if(rel && rel.status==="pending"){ act.innerHTML='<button class="btn tinted wide" disabled>Request sent</button>'; }
    else { act.innerHTML='<button class="btn wide" id="profFollow">Follow</button>';
      $("profFollow").onclick=async()=>{ await followUser(uid,name); openProfile(uid,name); }; }
  }
  const av=$("profActivity"); if(!av) return;
  let rows=[];
  try{ const { data } = await sb.from("activity").select("id,user_id,created_at,summary").eq("user_id",uid).order("created_at",{ascending:false}).limit(6); rows=data||[]; }catch(e){}
  if(!rows.length){ av.innerHTML='<div class="ed-label">Recent workouts</div><p class="levelcap" style="margin:0;">Nothing shared yet.</p>'; return; }
  av.innerHTML='<div class="ed-label">Recent workouts</div>'+rows.map(r=>{ const s=r.summary||{}, lvl=s.lvl||1, can=(lvl>=2&&s.ex&&s.ex.length);
    if(s.stars!=null) return '<div class="profwo profstar" data-id="'+esc(r.id)+'"><div><div style="font-weight:600;">'+esc(s.name||"")+'</div>'
      +'<div class="levelcap" style="margin-top:3px;">'+esc(agoStr(Date.parse(r.created_at)))+'</div></div>'+feedSkyHTML(s)+'</div>';
    const stats=[ s.exN?s.exN+" ex":null, s.sets!=null?s.sets+" sets":null, s.vol?fmtKg(s.vol):null, s.mins?Math.round(s.mins)+" min":null ].filter(Boolean).join(" · ");
    return '<div class="profwo" data-id="'+esc(r.id)+'" style="padding:10px 4px; border-bottom:.5px solid var(--line); cursor:'+(can?"pointer":"default")+';">'
      +'<div style="font-weight:600;">'+esc(s.name||"Workout")+(can?' <span class="levelcap" style="font-weight:500;">· tap<span class="ovchev lnkchev">›</span></span>':'')+'</div>'
      +'<div class="levelcap" style="margin-top:3px;">'+esc(stats)+' · '+esc(agoStr(Date.parse(r.created_at)))+'</div>'
      +(cdText(s.cd)?'<div class="levelcap" style="margin-top:2px;">'+esc("Cardio · "+cdText(s.cd))+'</div>':'')+'</div>'; }).join('');
  av.querySelectorAll(".profwo").forEach(el=>{ const r=rows.find(x=>String(x.id)===el.dataset.id); if(!r) return; const s=r.summary||{}, lvl=s.lvl||1;
    if(lvl>=2 && s.ex && s.ex.length) el.onclick=()=>openWorkoutDetail(r, name, lvl); });
}

// ---- Me: your own profile card (avatar + name + follower/following counts) ----
const PENCIL_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5l5 5M4 20l1-4L16 5l3 3L8 19z"/></svg>';
async function renderMeProfile(){
  const card=$("meProfile"); if(!card) return;
  const nm=settings.displayName||settings.name||"";
  const plain=!cloudConfigured() && !nm; $("meTitle").hidden=!plain; card.style.display=plain?"none":""; if(plain) return;
  syncSelfAvatar();
  const av='<button class="avwrap" id="meAvatar" type="button" aria-label="Change your picture">'+avatarHTML(nm||"Me",{size:48,uid:(cloudUser&&cloudUser.id),seed:nm||"you"})+'<span class="avedit">'+PENCIL_SVG+'</span></button>', head='<h1 class="pcname">'+esc(nm||"Me")+'</h1>';
  if(cloudReady() && dbHardened){
    let fr=0, fo=0;
    try{ const { data } = await sb.rpc("my_following"); fo=(data||[]).filter(u=>u.status==="accepted").length; }catch(e){}
    try{ const { data } = await sb.rpc("my_followers"); fr=(data||[]).length; }catch(e){}
    card.innerHTML=av+'<button class="pctext" type="button">'+head
      +'<div class="pccounts"><span class="pccount"><b>'+fr+'</b><span>followers</span></span>'
      +'<span class="pccount"><b>'+fo+'</b><span>following</span></span></div></button>';
    card.querySelector(".pctext").onclick=openFriends;
  } else {
    card.innerHTML=av+'<button class="pctext" type="button">'+head
      +'<div class="pchint">'+(cloudReady()?"Friends features warming up…":"Sign in to add friends<span class=\"ovchev lnkchev\">›</span>")+'</div></button>';
    card.querySelector(".pctext").onclick=()=>cloudReady()?openFriends():goAccount();
  }
  const avEl=$("meAvatar"); if(avEl) avEl.onclick=(e)=>{ e.stopPropagation(); openAvatarEditor(); };
}

async function renderFriends(){
  renderPresenceRail(); renderMeProfile();
  const on = cloudReady() && dbHardened;
  const box=$("friendsBox"), people=$("friendsPeople"), cta=$("friendsCTA");
  if(box) box.style.display = on ? "" : "none";
  if(people) people.style.display = on ? "" : "none";
  if(cta) cta.style.display = on ? "none" : "";
  if(!on){ setFriendsBadge(0); return; }
  const bsub=$("msgBackupSub"); if(bsub){ e2eBackupExists().then(bk=> bsub.textContent = bk ? "backed up — tap to change passphrase" : "protect your chat history"); }
  // profile visibility + my follow code + my saved avatar (avatar cols degrade if not migrated yet)
  let vis="private";
  try{ const { data, error } = await sb.from("profiles").select("visibility,follow_code,avatar_color,avatar_emoji,avatar_icon,avatar_style").eq("user_id",cloudUser.id).maybeSingle();
    if(error) throw error;
    if(data){ vis=data.visibility||"private"; _myCode=data.follow_code||"";
      if(data.avatar_color!=null) settings.avatarColor=data.avatar_color;
      if(data.avatar_emoji!=null) settings.avatarEmoji=data.avatar_emoji;
      if(data.avatar_icon!=null)  settings.avatarIcon=data.avatar_icon;
      if(data.avatar_style!=null) settings.avatarStyle=data.avatar_style; syncSelfAvatar(); } }
  catch(e){ try{ const { data } = await sb.from("profiles").select("visibility,follow_code").eq("user_id",cloudUser.id).maybeSingle();
    if(data){ vis=data.visibility||"private"; _myCode=data.follow_code||""; } }catch(e2){} }
  document.querySelectorAll("#visSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.vis===vis));
  const vh=$("visHint"); if(vh) vh.textContent=VIS_HINTS[vis]||"";
  const mc=$("myCode"); if(mc) mc.textContent=_myCode||"—";
  // incoming requests + following + suggestions (each carries the person's chosen avatar)
  let reqs=[], following=[], sugg=[];
  try{ const { data } = await sb.rpc("incoming_requests"); reqs=data||[]; recordAvatars(reqs); }catch(e){}
  try{ const { data } = await sb.rpc("my_following"); following=data||[]; recordAvatars(following); }catch(e){}
  try{ const { data } = await sb.rpc("suggested_follows"); sugg=data||[]; recordAvatars(sugg); }catch(e){}
  setFriendsBadge(reqs.length);
  const emptyHint=$("friendsEmpty"); if(emptyHint) emptyHint.style.display=(!reqs.length && !following.length)?"":"none";
  // LIVE NOW — friends training right now, as ringed avatars at the top of the hub
  const liveBox=$("liveNowRow");
  if(liveBox){
    let liveRows=[];
    try{ const { data } = await sb.from("live_sessions").select("user_id,updated_at").eq("active",true);
      liveRows=(data||[]).filter(r=> r.user_id!==cloudUser.id && (Date.now()-Date.parse(r.updated_at))<15*60*1000); }catch(e){}
    const ln={}; following.forEach(u=>{ ln[u.user_id]=u.display_name; });
    liveBox.innerHTML = liveRows.length
      ? '<div class="ed-label">Live now</div><div class="prail" style="padding-bottom:8px;">'
        + liveRows.map(r=>{ const nm=ln[r.user_id]||_nameCache[r.user_id]||"A friend";
            return '<div class="pr-item" data-uid="'+esc(r.user_id)+'" data-nm="'+esc(nm)+'">'+avatarHTML(nm,{size:56,live:true,uid:r.user_id})+'<span class="pr-live">Live</span></div>'; }).join('')
        + '</div>'
      : "";
    liveBox.querySelectorAll(".pr-item[data-uid]").forEach(el=> el.onclick=()=>openLiveView(el.dataset.uid, el.dataset.nm));
  }
  const reqBox=$("reqList");
  if(reqBox){
    reqBox.innerHTML = reqs.length
      ? '<div class="ed-label">Requests</div><div class="flist">'+reqs.map(u=>
          '<div class="fitem" data-uid="'+esc(u.user_id)+'">'+avatarHTML(u.display_name,{size:44,uid:u.user_id})
          +'<div class="fmain"><div class="fnm">'+esc(u.display_name||"A lifter")+'</div><div class="fsub">wants to follow you</div></div>'
          +'<div class="factions"><button class="btn pill reqYes">Accept</button><button class="btn tinted pill reqNo">Decline</button></div></div>').join('')+'</div>'
      : "";
    reqBox.querySelectorAll(".reqYes").forEach(b=> b.onclick=()=>acceptFollow(b.closest("[data-uid]").dataset.uid));
    reqBox.querySelectorAll(".reqNo").forEach(b=> b.onclick=()=>removeFollow(b.closest("[data-uid]").dataset.uid, "follower"));
  }
  const folBox=$("followList");
  if(folBox){
    folBox.innerHTML = following.length
      ? '<div class="ed-label">Your friends</div><div class="flist">'+following.map(u=>{
          const on=isOnline(u.last_seen), sub=u.status==="pending"?'<div class="fsub">pending</div>':(on?'<div class="fsub on">online</div>':'');
          return '<div class="fitem tap folopen" data-uid="'+esc(u.user_id)+'" data-nm="'+esc(u.display_name||"")+'">'+statusAvatar(u.display_name,{size:44,uid:u.user_id},on)
            +'<div class="fmain"><div class="fnm">'+esc(u.display_name||"A lifter")+'</div>'+sub+'</div>'
            +'<div class="factions"><button class="btn tinted pill unfol">Remove</button></div></div>'; }).join('')+'</div>'
      : "";
    folBox.querySelectorAll(".unfol").forEach(b=> b.onclick=(e)=>{ e.stopPropagation(); removeFollow(b.closest("[data-uid]").dataset.uid, "followee"); });
    folBox.querySelectorAll(".folopen").forEach(el=> bindFriendTap(el, el.dataset.uid, el.dataset.nm));   // tap → profile, long-press → chat
  }
  // live-watch grants: which of your accepted followers may watch you train in real time
  const grantBox=$("liveGrantList");
  if(grantBox){
    let followers=[]; try{ const { data } = await sb.rpc("my_followers"); followers=data||[]; recordAvatars(followers); }catch(e){}
    grantBox.innerHTML = followers.length
      ? '<div class="ed-label">Allow to watch me live</div>'
        +'<p class="levelcap" style="margin:0 0 8px; line-height:1.4;">Pick who can watch your workout in real time and cheer you on.</p>'
        +'<div class="flist">'+ followers.map(u=>
          '<label class="fitem" data-uid="'+esc(u.user_id)+'">'+avatarHTML(u.display_name,{size:44,uid:u.user_id})
          +'<div class="fmain"><div class="fnm">'+esc(u.display_name||"A lifter")+'</div></div>'
          +'<input type="checkbox" class="livegrant" style="flex:0 0 auto; width:22px; height:22px; accent-color:var(--red);"'+(u.live?" checked":"")+'></label>').join('')+'</div>'
      : "";
    grantBox.querySelectorAll(".livegrant").forEach(cb=> cb.onchange=()=>{ const row=cb.closest("[data-uid]"); grantLive(row.dataset.uid, cb.checked, cb); });
  }
  const sugBox=$("suggList");
  if(sugBox){
    sugBox.innerHTML = sugg.length
      ? '<div class="ed-label">Suggested</div><div class="flist">'+sugg.map(u=>{
          const label = u.mutuals>0 ? ("followed by "+u.mutuals+" "+(u.mutuals>1?"friends":"friend"))
                       : u.follows_you ? "follows you"
                       : (u.visibility==="public" ? "public profile" : "");
          return '<div class="fitem tap" data-uid="'+esc(u.user_id)+'" data-nm="'+esc(u.display_name||"")+'">'+avatarHTML(u.display_name,{size:44,uid:u.user_id})
            +'<div class="fmain"><div class="fnm">'+esc(u.display_name||"A lifter")+'</div>'+(label?'<div class="fsub">'+esc(label)+'</div>':'')+'</div>'
            +'<div class="factions"><button class="btn pill sugFollow">Follow</button></div></div>';
        }).join('')+'</div>'
      : "";
    sugBox.querySelectorAll(".sugFollow").forEach(b=> b.onclick=(e)=>{ e.stopPropagation(); const row=b.closest("[data-uid]"); followUser(row.dataset.uid, row.dataset.nm); });
    sugBox.querySelectorAll(".fitem.tap").forEach(el=> el.onclick=()=>openProfile(el.dataset.uid, el.dataset.nm));
  }
}
// follow a suggested person directly by id (the insert RLS allows follower = me; the
// trigger auto-accepts if they're public, otherwise it's a pending request)
async function followUser(uid, name){
  if(!cloudReady() || !uid) return;
  try{ await sb.from("follows").insert({ follower:cloudUser.id, followee:uid }); }catch(e){}
  notifyFollow(uid, "follow");
  toast("Added "+(name||"friend")+" — instant if public, otherwise once they accept.");
  renderFriends(); renderFeed();
}
async function acceptFollow(uid){
  if(!cloudReady()) return;
  try{ await sb.from("follows").update({status:"accepted"}).eq("follower",uid).eq("followee",cloudUser.id); }catch(e){}
  notifyFollow(uid, "follow_accept");   // tell them you accepted
  toast("Friend accepted."); renderFriends(); renderFeed();
}
// fire a follow / accept push to the other person (best-effort; no-op if the function isn't deployed)
async function notifyFollow(target, kind){ try{ if(sb && sb.functions && target) await sb.functions.invoke("social-notify",{ body:{ target, kind } }); }catch(e){} }
// dir 'follower' = decline/remove an incoming follower; 'followee' = unfollow someone you follow
async function removeFollow(uid, dir){
  if(!cloudReady()) return;
  try{ const q=sb.from("follows").delete();
    if(dir==="follower"){ await q.eq("follower",uid).eq("followee",cloudUser.id); }
    else { await q.eq("follower",cloudUser.id).eq("followee",uid); }
  }catch(e){}
  renderFriends(); renderFeed();
}
document.querySelectorAll("#visSeg .s").forEach(s=>{
  s.onclick=async()=>{ if(!cloudReady()) return; const vis=s.dataset.vis;
    document.querySelectorAll("#visSeg .s").forEach(x=> x.classList.toggle("active", x===s));
    const vh=$("visHint"); if(vh) vh.textContent=VIS_HINTS[vis]||"";
    try{ await sb.from("profiles").upsert({ user_id:cloudUser.id, visibility:vis }); }catch(e){}
    toast(vis==="public"?"Profile public — anyone can follow you.":"Profile private — you approve followers."); };
});
if($("copyCode")) $("copyCode").onclick=async()=>{ if(!_myCode) return;
  try{ await navigator.clipboard.writeText(_myCode); toast("Friend code copied."); }catch(e){ toast("Your code: "+_myCode); } };
if($("addFriendBtn")) $("addFriendBtn").onclick=async()=>{
  const inp=$("addCode"); const code=((inp&&inp.value)||"").trim(); if(!code) return;
  if(inp) inp.value="";
  await followByCode(code);
};
// shared follow path — used by the manual code box and by tap-to-follow invite links
async function followByCode(code){
  if(!cloudReady()){ setPendingAddCode((code||"").trim().toUpperCase()); toast("Sign in to follow your friend."); goAccount&&goAccount(); return; }
  let res={}; try{ const { data } = await sb.rpc("request_follow",{ code }); res=data||{}; }catch(e){ toast("Couldn't add — try again."); return; }
  if(res.status==="not_found") toast("That code didn't match anyone.");
  else if(res.status==="self") toast("That's your own code 🙂");
  else { notifyFollow(res.id, "follow");
    toast(res.status==="following" ? "Now following "+res.name+" 🎉" : "Request sent to "+res.name+" — they'll get a heads-up to accept.");
    renderFriends(); renderFeed(); }
}
// a tap-to-follow link: friend opens it, signs in if needed, and follows you in one tap
function inviteLink(){ return location.origin + location.pathname + "?add=" + encodeURIComponent(_myCode||""); }
if($("inviteBtn")) $("inviteBtn").onclick=async()=>{
  if(!_myCode){ toast("Your code isn't ready yet — reopen this screen."); return; }
  const url=inviteLink(), who=(settings.displayName||settings.name||"A friend");
  // Include the follow code in the message body: tapping the link opens the browser (iOS
  // can't deep-link an installed PWA), but anyone with the app can just enter the code.
  const text=who+" invited you to follow them on Yalla 💪 Open the app and enter code "+(_myCode||"")+" — or tap the link.";
  try{ if(navigator.share){ await navigator.share({ title:"Yalla", text, url }); return; } }catch(e){ if(e&&e.name==="AbortError") return; }
  try{ await navigator.clipboard.writeText(text+"\n"+url); toast("Invite copied — paste it to a friend."); }catch(e){ toast(text+"\n"+url); }
};
// Me-tab share buttons — same mechanics as inviteBtn but surfaced where new users see them first
if($("meInviteBtn")) $("meInviteBtn").onclick=async()=>{
  if(!_myCode){ toast("Your code isn't ready yet — reopen this screen."); return; }
  const url=inviteLink(), who=(settings.displayName||settings.name||"A friend");
  const text=who+" invited you to follow them on Yalla 💪 Open the app and enter code "+(_myCode||"")+" — or tap the link.";
  try{ if(navigator.share){ await navigator.share({ title:"Yalla", text, url }); return; } }catch(e){ if(e&&e.name==="AbortError") return; }
  try{ await navigator.clipboard.writeText(text+"\n"+url); toast("Invite link copied — paste it to a friend."); }catch(e){ toast(url); }
};
if($("meShareAppBtn")) $("meShareAppBtn").onclick=async()=>{
  const url=location.href.split("?")[0], text="I've been logging my workouts on Yalla — it's free and private. Try it:";
  try{ if(navigator.share){ await navigator.share({ title:"Yalla", text, url }); return; } }catch(e){ if(e&&e.name==="AbortError") return; }
  try{ await navigator.clipboard.writeText(url); toast("App link copied — share it with anyone."); }catch(e){ toast(url); }
};
// process an ?add=CODE invite once we're signed in and the friends schema is live
async function processPendingAdd(){
  if(!pendingAddCode || !cloudReady() || !dbHardened) return;
  const code=pendingAddCode; setPendingAddCode(null);
  // A confirmation (not a silent auto-follow) so the invite flow feels intentional —
  // especially when the link opened in the browser rather than the installed app.
  confirmAsk("A friend invited you to follow them on Yalla 💪 Follow them now?",
             "Follow", ()=>followByCode(code), "go");
}
if($("remindToggle")) $("remindToggle").onchange=async(e)=>{
  if(e.target.checked){ const ok=await pushSubscribe(); e.target.checked=ok; settings.remindersOn=ok; if(ok) toast("Reminders on — we’ll nudge you after 2 quiet days."); }
  else { await pushDisable(); settings.remindersOn=false; toast("Reminders off."); }
  await sset("settings",settings);
};
renderAccount();
$("importFile").onchange=(e)=>{ const f=e.target.files&&e.target.files[0]; if(!f) return;
  const r=new FileReader(); r.onload=()=>{ let obj; try{ obj=JSON.parse(r.result); }catch(_){ toast("Couldn't read that file."); return; } applyRestore(obj); e.target.value=""; };
  r.onerror=()=>toast("Couldn't read that file."); r.readAsText(f); };

// ===== per-workout share tile =====
function fmtKgShort(v){ v=Math.round(v); return v>=1000 ? (v/1000).toFixed(v>=10000?0:1).replace(/\.0$/,"")+"k kg" : v+" kg"; }
function rrect(x,X,Y,w,h,r){ x.beginPath(); x.moveTo(X+r,Y); x.arcTo(X+w,Y,X+w,Y+h,r); x.arcTo(X+w,Y+h,X,Y+h,r); x.arcTo(X,Y+h,X,Y,r); x.arcTo(X,Y,X+w,Y,r); x.closePath(); }
// app URL shown on the share tile — derived from the live location so it stays right under any
// host (GitHub Pages subpath or a custom domain), minus protocol, trailing file, and trailing slash.
const SHARE_URL=(()=>{ try{ const p=location.pathname.replace(/\/[^/]*\.[^/]*$/,"/").replace(/\/$/,""); return (location.host+p)||"o-frings.github.io/yalla"; }catch(_){ return "o-frings.github.io/yalla"; } })();
// The workout share image, 1080×1350 (4:5). On the accent's fade: the wordmark and date; the workout's name with
// the muscles it hit most, beside a small rose of the session's muscle split; four stat tiles (time, volume, sets,
// PRs); then a white card listing what was done, in order — warm-up cardio, each lift with its sets and best set
// (a PR pill on the lifts that beat their best), finisher cardio — so the image says what the workout was, not
// only how big. A long session's list ends with "+N more".
function tileBest(name, sets){
  if(isTimed(name)){ let b=null; sets.forEach(t=>{ if(!b || (parseInt(t.r)||0)>(parseInt(b.r)||0)) b=t; });
    const w=parseFloat(b&&b.w)||0; return (w>0 ? "+"+w+" kg · " : "")+(parseInt(b&&b.r)||0)+" s"; }
  const b=topSet(sets)||{}, w=parseFloat(b.w)||0, r=parseInt(b.r)||0;
  if(isBW(name)){ if(w>0) return "+"+w+" kg × "+r; let m=0; sets.forEach(t=>{ m=Math.max(m, parseInt(t.r)||0); }); return m+" reps"; }
  return w>0 ? w+" kg × "+r : r+" reps";
}
function tileFit(x, t, maxW){ if(x.measureText(t).width<=maxW) return t;
  while(t.length>1 && x.measureText(t+"…").width>maxW) t=t.slice(0,-1); return t.trimEnd()+"…"; }
function renderShareTile(s){
  const W=1080,H=1350,c=document.createElement("canvas"); c.width=W; c.height=H; const x=c.getContext("2d"), F=" -apple-system,system-ui,sans-serif", M=64;
  // the accent's tile fade (ACCENTS tile; Orange: #ee6010 → #ff2f3d), diagonal top-left → bottom-right; canvas has no
  // colour hint, so the 50/50 blend is a stop at the hint
  const ts=ACCENTS[accentId()].tile, g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,ts[0]); g.addColorStop(ts[2],ts[0]);
  g.addColorStop(ts[3],mixHex(ts[0],ts[1],.5)); g.addColorStop(1,ts[1]); x.fillStyle=g; x.fillRect(0,0,W,H);
  // a soft light from the top left, so the fade has depth behind the card
  const lg=x.createRadialGradient(180,120,0,180,120,760); lg.addColorStop(0,"rgba(255,255,255,.16)"); lg.addColorStop(1,"rgba(255,255,255,0)"); x.fillStyle=lg; x.fillRect(0,0,W,H);
  x.textBaseline="alphabetic";
  x.fillStyle="#fff"; x.font="800 48px"+F; x.textAlign="left"; x.fillText("yalla", M, 112); const ww=x.measureText("yalla").width; x.fillStyle="rgba(255,255,255,.7)"; x.fillText(".", M+2+ww, 112);
  x.font="600 30px"+F; x.textAlign="right"; x.fillStyle="rgba(255,255,255,.85)";
  x.fillText(new Date(s.date||Date.now()).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"}), W-M, 112);
  // the muscle rose, small, on a frosted disc to the right of the title
  const RC={x:W-M-96, y:236}, RR=84, tot=roseTotals(s.mtot||{});
  x.fillStyle="rgba(255,255,255,.14)"; x.beginPath(); x.arc(RC.x, RC.y, RR+12, 0, Math.PI*2); x.fill();
  drawRose(x, RC.x, RC.y, RR, roseGroups(), tot, { color:gr=>MCOLOR[gr]||"#f08020", alpha:.95, stroke:"rgba(255,255,255,.9)", strokeW:2, gap:.1, rings:[1], grid:"rgba(255,255,255,.28)", gridW:2, labels:false });
  // title, shrunk to fit beside the rose; under it the three muscles worked most
  const tw=RC.x-RR-36-M; let fs=74; x.textAlign="left"; x.fillStyle="#fff";
  do{ x.font="800 "+fs+"px"+F; } while(x.measureText(s.name).width>tw && (fs-=4)>=50);
  x.fillText(tileFit(x, s.name, tw), M, 232);
  const top=roseGroups().filter(k=>(tot[k]||0)>0).sort((a,b)=>tot[b]-tot[a]).slice(0,3).map(k=>k==="Shoulders" ? "Delts" : k);
  x.font="600 32px"+F; x.fillStyle="rgba(255,255,255,.88)"; x.fillText(tileFit(x, top.length ? top.join(" · ") : s.sub, tw), M, 286);
  // stat tiles
  const stats=[["TIME",(s.mins||0)+" min"],["VOLUME",fmtKgShort(s.totalVol)],["SETS",""+s.sets],["PRS",""+(s.beaten||0)]];
  const gap=18, bw=(W-2*M-3*gap)/4, by=356, bh=128;
  stats.forEach((st,i)=>{ const bx=M+i*(bw+gap); rrect(x,bx,by,bw,bh,26); x.fillStyle = i===3 && s.beaten ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.16)"; x.fill();
    x.textAlign="center"; x.fillStyle="#fff"; x.font="800 46px"+F; x.fillText(st[1], bx+bw/2, by+66);
    x.font="700 21px"+F; x.fillStyle="rgba(255,255,255,.9)"; x.fillText(st[0], bx+bw/2, by+104); });
  // the list card
  const cdl=(s.cardio||[]).filter(cd=>cd && (cd.mins>0 || cd.dist>0));
  const rows=[].concat(cdl.filter(cd=>!cd.end).map(cd=>({cd})), (s.exercises||[]).map(e=>({e})), cdl.filter(cd=>cd.end).map(cd=>({cd})));
  const cy0=520, cx0=M, cx1=W-M, pad=30, avail=1196-cy0-2*pad, rh0=Math.min(100, avail/Math.max(1,rows.length));
  let rh=rh0, shown=rows.length; if(rh0<66){ rh=66; shown=Math.floor(avail/rh)-1; }   // too many: a "+N more" row closes the list
  const cy1=cy0+2*pad+rh*(shown<rows.length ? shown+1 : shown);   // a short list: the card ends with it
  x.save(); x.shadowColor="rgba(0,0,0,.18)"; x.shadowBlur=40; x.shadowOffsetY=12; rrect(x,cx0,cy0,cx1-cx0,cy1-cy0,40); x.fillStyle="#fff"; x.fill(); x.restore();
  const L=cx0+46, R=cx1-40, INK="#1c1c1e", GREY="#8a8a8e";
  rows.slice(0,shown).forEach((row,i)=>{
    const yc=cy0+pad+i*rh+rh/2;
    if(i){ x.fillStyle="rgba(0,0,0,.07)"; x.fillRect(L+30, cy0+pad+i*rh-1, R-L-30, 2); }
    let name, best, meta, col, pr=false;
    if(row.cd){ const cd=row.cd; name=cd.name; best=cd.mins ? cd.mins+" min" : cd.dist+" km"; meta = cd.mins && cd.dist ? cd.dist+" km" : cd.end ? "finisher" : "warm-up"; col=CD_COL; }
    else { const e=row.e, m=muscleFor(e.name)[0]; name=e.name; best=tileBest(e.name, e.sets||[]); meta=(e.sets||[]).length+" set"+((e.sets||[]).length===1?"":"s"); col=MCOLOR[AGG[m]||m]||"#888"; pr=!!e.pr; }
    // marker: the muscle's dot, or the cardio pulse line
    if(row.cd){ x.strokeStyle=col; x.lineWidth=4; x.lineCap="round"; x.lineJoin="round"; x.beginPath();
      const px=L-6, py=yc; x.moveTo(px,py); x.lineTo(px+6,py); x.lineTo(px+10,py-9); x.lineTo(px+17,py+9); x.lineTo(px+21,py); x.lineTo(px+26,py); x.stroke(); }
    else { x.fillStyle=col; x.beginPath(); x.arc(L+8, yc, 9, 0, Math.PI*2); x.fill(); }
    x.textBaseline="middle";
    x.font="700 34px"+F; x.textAlign="right"; x.fillStyle=INK; x.fillText(best, R, yc+1); const bwid=x.measureText(best).width;
    x.font="500 26px"+F; x.fillStyle=GREY; x.fillText(meta, R-bwid-18, yc+2); const mwid=x.measureText(meta).width;
    const pillW=pr ? 66 : 0, nameMax=R-bwid-18-mwid-28-(L+34)-(pr ? pillW+14 : 0);
    x.font="600 33px"+F; x.textAlign="left"; x.fillStyle=INK; const nt=tileFit(x, name, nameMax); x.fillText(nt, L+34, yc+1);
    if(pr){ const px=L+34+x.measureText(nt).width+14, ph=34, pg=x.createLinearGradient(px,0,px+pillW,0); pg.addColorStop(0,ts[0]); pg.addColorStop(1,ts[1]);
      rrect(x,px,yc-ph/2,pillW,ph,ph/2); x.fillStyle=pg; x.fill(); x.fillStyle="#fff"; x.font="800 20px"+F; x.textAlign="center"; x.fillText("PR", px+pillW/2, yc+1); }
    x.textBaseline="alphabetic";
  });
  if(shown<rows.length){ const yc=cy0+pad+shown*rh+rh/2; x.fillStyle="rgba(0,0,0,.07)"; x.fillRect(L+30, yc-rh/2-1, R-L-30, 2);
    x.textBaseline="middle"; x.font="600 28px"+F; x.textAlign="left"; x.fillStyle=GREY; x.fillText("+"+(rows.length-shown)+" more", L+34, yc+1); x.textBaseline="alphabetic"; }
  tileFooter(x, W);
  return c;
}
// footer: a join call-to-action + the app URL drawn as a pill, so anyone who sees the shared image can grab the app
function tileFooter(x, W){
  x.textAlign="center"; x.fillStyle="rgba(255,255,255,.82)"; x.font="600 26px -apple-system,system-ui,sans-serif"; x.fillText("Tracked with yalla — join me 💪", W/2, 1262);
  const url=SHARE_URL; x.font="700 28px -apple-system,system-ui,sans-serif"; const uw=x.measureText(url).width, pw=uw+56, ph=56, px=(W-pw)/2, py=1284;
  rrect(x,px,py,pw,ph,28); x.fillStyle="rgba(255,255,255,.18)"; x.fill();
  x.fillStyle="#fff"; x.textBaseline="middle"; x.fillText(url, W/2, py+ph/2+1); x.textBaseline="alphabetic";
}
// ===== star share cards (stars spec §6.3–6.4), 1080×1350 like the workout tile. Counts, figure names, weeks/months and
// "since" dates only: never weights, volume, body data, exercise names, gym, time of day, target, a light week's reason
// or your name. kind: "week" (this week's star on the figure in progress), "const" (o.fig, a completed figure) or "sky"
// (the collection). o.week: the star's week id; o.sessions: the week card's session count (the sheet's switch). The
// accent comes from --accent-hi (the accent tuned for dark surfaces); a PRNG seeded by the week or figure id keeps a
// re-render identical. =====
function canvasSpark(x, X, Y, r){ const k=r*.2; x.beginPath(); x.moveTo(X,Y-r); x.quadraticCurveTo(X+k,Y-k,X+r,Y); x.quadraticCurveTo(X+k,Y+k,X,Y+r);
  x.quadraticCurveTo(X-k,Y+k,X-r,Y); x.quadraticCurveTo(X-k,Y-k,X,Y-r); x.closePath(); }
// one figure fitted into box [x,y,w,h] (aspect kept): lines join lit stars, the rest are faint dots when o.dots
function canvasFigure(x, fig, lit, box, o){
  const xs=fig.pts.map(p=>p[0]), ys=fig.pts.map(p=>p[1]), x0=Math.min(...xs), y0=Math.min(...ys);
  const bw=Math.max(.05,Math.max(...xs)-x0), bh=Math.max(.05,Math.max(...ys)-y0), k=Math.min(box[2]/bw, box[3]/bh);
  const ox=box[0]+(box[2]-bw*k)/2, oy=box[1]+(box[3]-bh*k)/2, P=fig.pts.map(p=>[ox+(p[0]-x0)*k, oy+(p[1]-y0)*k]);
  x.strokeStyle="rgba(255,255,255,.35)"; x.lineWidth=o.lw; x.lineCap="round";
  fig.edges.forEach(([a,b])=>{ if(a<lit && b<lit){ x.beginPath(); x.moveTo(P[a][0],P[a][1]); x.lineTo(P[b][0],P[b][1]); x.stroke(); } });
  P.forEach((p,i)=>{
    if(i>=lit){ if(o.dots){ x.fillStyle="rgba(255,255,255,.2)"; x.beginPath(); x.arc(p[0],p[1],4,0,Math.PI*2); x.fill(); } return; }
    const nw = o.newest && i===lit-1, R = nw ? o.r*1.7 : o.r*(.88+(i%3)*.12);
    if(nw){ const g=x.createRadialGradient(p[0],p[1],0,p[0],p[1],R*3.4); g.addColorStop(0,hexAlpha(o.acc,.55)); g.addColorStop(.45,hexAlpha(mixHex(o.acc,o.acc2||o.acc,.45),.26)); g.addColorStop(1,hexAlpha(o.acc,0));
      x.fillStyle=g; x.beginPath(); x.arc(p[0],p[1],R*3.4,0,Math.PI*2); x.fill(); }
    x.save(); x.shadowColor=o.acc; x.shadowBlur=o.blur; x.fillStyle="#fff"; canvasSpark(x,p[0],p[1],R); x.fill(); x.restore();
  });
}
function renderStarTile(kind, o){
  o=o||{};
  const W=1080, H=1350, c=document.createElement("canvas"); c.width=W; c.height=H; const x=c.getContext("2d");
  const cs=getComputedStyle(document.documentElement), hi=cs.getPropertyValue("--accent-hi").trim(), hib=cs.getPropertyValue("--accent-hi-b").trim();
  const acc=/^#[0-9a-f]{6}$/i.test(hi) ? hi : accentHex(), acc2=/^#[0-9a-f]{6}$/i.test(hib) ? hib : acc;
  const ks=starKeys(), n=ks.length, pg=skyProgress(n), ends={}; let at=0; SKY.forEach(f=>{ at+=f.pts.length; ends[f.id]=at; });
  const week=o.week||starWeekId(), F="-apple-system,system-ui,sans-serif";
  let fig=null, lit=0, dots=false, newest=false, title, sub, seed;
  if(kind==="const" && o.fig){ fig=o.fig; lit=fig.pts.length; seed="c:"+fig.id;
    const first=ks[ends[fig.id]-fig.pts.length];
    title=starCopy("tileConstT",{name:fig.name}); sub=starCopy("tileConst",{n:fig.pts.length, date:first ? fmtStarDate(starWeekRange(first)[0]) : ""}); }
  else if(kind==="week"){ seed=week; newest=true; title=STAR_COPY.tileWeekT;
    if(pg.fig && pg.lit){ fig=pg.fig; lit=pg.lit; dots=true; } else if(pg.done.length && !pg.field){ fig=pg.done[pg.done.length-1]; lit=fig.pts.length; }   // this star finished a figure
    sub=starCopy("tileWeek",{n, month:ks.length ? starMonth(ks[0], true) : ""}); }
  else { seed="sky"; title=STAR_COPY.tileSkyT; sub=starCopy("tileSky",{stars:starsN(n), c:pg.done.length+" constellation"+(pg.done.length===1?"":"s")});
    // the newest completed figure, large (a partial one reads as loose stars without its dots); none yet: the one being filled
    if(pg.done.length && !pg.field){ fig=pg.done[pg.done.length-1]; lit=fig.pts.length; } else if(pg.fig && pg.lit){ fig=pg.fig; lit=pg.lit; } }
  const sky2=fig && fig.sky===2, rnd=starRng(seed), glow = sky2 ? mixHex(acc,"#8ab4ff",.55) : acc, glow2 = sky2 ? mixHex(acc2,"#8ab4ff",.55) : acc2;   // the second sky: cooler, as in the app
  // night sky: accent-tinted ink fading to near-black, an accent glow behind the figure and a fainter one in the second hue, seeded background dots
  const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,mixHex(acc,"#0a0a12",.78)); g.addColorStop(1,"#07070c"); x.fillStyle=g; x.fillRect(0,0,W,H);
  const gl=x.createRadialGradient(540,560,0,540,560,520); gl.addColorStop(0,hexAlpha(glow,.22)); gl.addColorStop(1,hexAlpha(glow,0)); x.fillStyle=gl; x.fillRect(0,0,W,H);
  const gl2=x.createRadialGradient(230,330,0,230,330,460); gl2.addColorStop(0,hexAlpha(glow2,.2)); gl2.addColorStop(1,hexAlpha(glow2,0)); x.fillStyle=gl2; x.fillRect(0,0,W,H);
  for(let i=0;i<120;i++){ x.fillStyle="rgba(255,255,255,"+(.15+rnd()*.3).toFixed(2)+")"; x.beginPath(); x.arc(rnd()*W, rnd()*H, .5+rnd()*.75, 0, Math.PI*2); x.fill(); }
  // Pink: static glitter flecks (seeded hexagons in --glit-*) in the lower third
  if(accentId()==="pink"){ const gc=[1,2,3,4,5,6].map(i=>cs.getPropertyValue("--glit-"+i).trim()).filter(v=>/^#[0-9a-f]{6}$/i.test(v)).concat(/^#[0-9a-f]{6}$/i.test(acc)?[acc]:[]);
    const gb = kind==="sky" ? 1048+Math.ceil(pg.done.length/6)*90 : 0;   // the sky card's row(s) of figures
    const clear=(X,Y)=>(X>190 && X<890 && Y<1100) || (X>310 && X<770 && Y>1222) || (X>90 && X<990 && Y<gb);   // keep text, figures and the footer readable
    for(let i=0, k=0;i<40 && gc.length && k<400;k++){ const X=rnd()*W, Y=900+rnd()*(H-900), r=3+rnd()*3, rot=rnd()*Math.PI; if(clear(X,Y)) continue; i++;
      x.fillStyle=hexAlpha(gc[Math.floor(rnd()*gc.length)], (.5+rnd()*.4).toFixed(2)); x.beginPath();
      for(let j=0;j<6;j++){ const a=rot+j*Math.PI/3; j ? x.lineTo(X+Math.cos(a)*r, Y+Math.sin(a)*r) : x.moveTo(X+Math.cos(a)*r, Y+Math.sin(a)*r); }
      x.closePath(); x.fill(); } }
  // top row: the wordmark (as on the workout tile) and the date
  x.fillStyle="#fff"; x.font="800 50px "+F; x.textAlign="left"; x.textBaseline="alphabetic";
  x.fillText("yalla", 70, 122); const ww=x.measureText("yalla").width; x.fillStyle="rgba(255,255,255,.7)"; x.fillText(".", 72+ww, 122);
  x.font="600 34px "+F; x.textAlign="right"; x.fillStyle="rgba(255,255,255,.8)"; x.fillText(fmtStarDate(Date.now(), true), W-70, 122);
  // the figure (y 260–860, 760 wide); past 104 stars, the all-time field
  if(fig) canvasFigure(x, fig, lit, [160,260,760,600], { r:16, lw:3, blur:24, acc:glow, acc2:glow2, dots, newest });
  else { const fr=starRng("field"); for(let i=0;i<Math.min(n-ends[SKY[SKY.length-1].id],160);i++){ const X=160+fr()*760, Y=260+fr()*600;
    x.save(); x.globalAlpha=.45+fr()*.55; x.shadowColor=acc; x.shadowBlur=12; x.fillStyle="#fff"; canvasSpark(x,X,Y,4+fr()*6); x.fill(); x.restore(); } }
  x.textAlign="center"; x.fillStyle="#fff"; x.font="800 72px "+F; x.fillText(title, W/2, 950);
  x.font="500 40px "+F; x.fillStyle="rgba(255,255,255,.75)"; x.fillText(sub, W/2, 1012);
  if(kind==="week" && o.sessions){ const r=starWeekRange(week), d=weekStarCredit(week, starDayMap(r[0],r[1])).days;
    const s=d+" session"+(d===1?"":"s"), now=week===starWeekId();   // last week's star, earned late: name its week
    if(d){ x.font="600 32px "+F; x.fillStyle="rgba(255,255,255,.6)"; x.fillText(now ? starCopy("tileSess",{s}) : starCopy("tileSessPast",{s, date:fmtStarDate(r[0])}), W/2, 1066); } }
  // the sky card: a row of the completed figures (two rows past six)
  if(kind==="sky" && pg.done.length){ const D=pg.done, per=6, gw=128, gh=78, gap=16;
    D.forEach((f,i)=>{ const row=Math.floor(i/per), cnt=Math.min(per, D.length-row*per), col=i%per, x0=(W-(cnt*gw+(cnt-1)*gap))/2;
      canvasFigure(x, f, f.pts.length, [x0+col*(gw+gap)+10, 1048+row*(gh+12)+8, gw-20, gh-16], { r:5, lw:1.5, blur:8, acc: f.sky===2 ? mixHex(acc,"#8ab4ff",.55) : acc }); }); }
  tileFooter(x, W);
  return c;
}
// The share sheet holds one card at a time. A finish that also earned the week's star gets a Workout | Star segment
// (Star leads when a figure or milestone landed); a star card on its own hides it. Each card renders when first shown.
let _shareCanvas=null, _shareName="", _shareSt=null;
function openShareTile(session, star){
  try{ _shareSt={ session, star:star||null, k: star && star.lead ? "star" : "workout", sess:true, tiles:{} }; showShareCard(); openSheet("Share"); }
  catch(e){ /* never block the save flow on a render hiccup */ }
}
// star: {kind:"week"|"const"|"sky", fig, week}
function openStarShare(star){
  try{ _shareSt={ session:null, star, k:"star", sess:true, tiles:{} }; showShareCard(); openSheet("Share"); }catch(e){}
}
function shareStarCard(kind, fig){ if(!starCount()) return; openStarShare(kind==="const" ? {kind, fig} : kind==="week" ? {kind, week:starWeekId()} : {kind:"sky"}); }
// a cardio or other log that completed a figure opens its card; a plain week star from a log opens nothing
function logStarShare(sr){ const sk=starShareOf(sr); if(sk && sk.kind==="const") setTimeout(()=>openStarShare(sk), 400); }
function showShareCard(){
  const S=_shareSt; if(!S) return; const star=S.k==="star" && S.star, key=star ? "s"+(S.star.kind==="week" && S.sess ? "+" : "") : "w";
  const c=S.tiles[key]||(S.tiles[key] = star ? renderStarTile(S.star.kind, {fig:S.star.fig, week:S.star.week, sessions:S.sess}) : renderShareTile(S.session));
  _shareCanvas=c; _shareName=(star ? (S.star.kind==="sky" ? "yalla-sky-" : "yalla-star-") : "yalla-")+starDayKey(Date.now())+".png";
  const box=$("sharePreview"); box.innerHTML=""; box.appendChild(c);
  const seg=$("shareKind"), sr=$("shareSessRow"), t=$("shareT"); if(!seg || !sr || !t) return;   // a stale cached index.html
  seg.hidden=!(S.session && S.star);
  seg.querySelectorAll(".s").forEach(el=>{ const on=el.dataset.k===S.k; el.classList.toggle("active",on); el.setAttribute("aria-checked",String(on)); el.tabIndex=on?0:-1; });
  sr.hidden=!(star && S.star.kind==="week"); $("shareSess").checked=S.sess;
  t.textContent = star ? (S.star.kind==="sky" ? STAR_COPY.tileSkyT : S.star.kind==="const" ? starCopy("tileConstT",{name:S.star.fig.name}) : STAR_COPY.tileWeekT)
    : S.session ? "Workout complete" : "";   // the title names the card being shown
  updateHealthBtn();
}
if($("shareKind")) $("shareKind").querySelectorAll(".s").forEach(el=>{ const go=()=>{ if(!_shareSt || _shareSt.k===el.dataset.k) return; _shareSt.k=el.dataset.k; haptic(8); showShareCard(); };
  el.onclick=go; });   // Space / Enter / arrows: the shared picker helper (segSync)
if($("shareSess")) $("shareSess").onchange=e=>{ if(_shareSt){ _shareSt.sess=e.target.checked; showShareCard(); } };
function shareImage(save){
  if(!_shareCanvas) return;
  _shareCanvas.toBlob(async(blob)=>{ if(!blob){ toast("Couldn't render the image."); return; }
    const fname=_shareName||"yalla-"+starDayKey(Date.now())+".png";
    if(save){ const url=URL.createObjectURL(blob),a=document.createElement("a"); a.href=url; a.download=fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500); toast("Image saved."); }
    else await shareOrDownload(blob,fname);
  }, "image/png");
}
$("shareImgBtn").onclick=()=>shareImage(false);
// ===== Apple Health export. A web app can't write to Health, so "Add to Apple Health" hands the finished session to
// the Shortcut "yalla to Health" as JSON (start, end and minutes only) and the Shortcut logs a strength workout.
// The first tap shows how to set the Shortcut up; settings.healthShortcut remembers it's done. Each session goes once.
const HEALTH_SHORTCUT="yalla to Health";
const canHealth=()=>/iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>1);   // iPadOS reports a Mac
const _healthSent=new Set();   // session dates already handed over
let _healthPending=null;        // the session being handed over, until Shortcuts opens
// local time with its offset ("2026-11-09T18:30:00+01:00"), which Shortcuts reads as a date
function isoLocal(ms){ const d=new Date(ms), p=n=>String(Math.abs(n)).padStart(2,"0"), o=-d.getTimezoneOffset();
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes())+":"+p(d.getSeconds())+(o<0?"-":"+")+p(Math.floor(Math.abs(o)/60))+":"+p(Math.abs(o)%60); }
function healthPayload(s){ const end=s.end||s.date||Date.now(), minutes=Math.max(1, Math.round(s.mins||0));
  return JSON.stringify({ type:"Traditional Strength Training", start:isoLocal(end-minutes*60000), end:isoLocal(end), minutes }); }
function openShortcut(url){ location.href=url; }
function updateHealthBtn(){
  const b=$("shareHealthBtn"), S=_shareSt; if(!b) return;
  const show=canHealth() && !!(S && S.session) && S.k!=="star"; b.hidden=!show;
  if(!show){ const h=$("shareHealthHelp"); if(h) h.hidden=true; return; }
  const sent=_healthSent.has(S.session.date), pend=_healthPending===S.session.date; b.disabled=sent||pend;
  $("shareHealthLbl").textContent = sent ? "Sent to Apple Health" : pend ? "Opening Shortcuts…" : "Add to Apple Health";
}
// It counts as sent once Shortcuts takes over (the page hides). iOS may first ask "Open in Shortcuts?", so allow time
// for that; a cancelled or failed launch leaves the page on screen and brings the setup steps back.
function sendToHealth(){
  const S=_shareSt, s=S && S.session; if(!s || _healthSent.has(s.date) || _healthPending) return;
  _healthPending=s.date; updateHealthBtn();
  const done=ok=>{ document.removeEventListener("visibilitychange", away); clearTimeout(wait); _healthPending=null;
    if(ok){ _healthSent.add(s.date); if(!settings.healthShortcut){ settings.healthShortcut=true; sset("settings",settings); } }
    else { toast("Shortcuts didn't open. Check that the \""+HEALTH_SHORTCUT+"\" Shortcut is set up."); const h=$("shareHealthHelp"); if(h) h.hidden=false; }
    updateHealthBtn(); };
  const away=()=>{ if(document.visibilityState==="hidden") done(true); };
  document.addEventListener("visibilitychange", away);
  const wait=setTimeout(()=>done(false), 15000);
  const h=$("shareHealthHelp"); if(h) h.hidden=true;
  openShortcut("shortcuts://run-shortcut?name="+encodeURIComponent(HEALTH_SHORTCUT)+"&input=text&text="+encodeURIComponent(healthPayload(s)));
}
if($("shareHealthBtn")) $("shareHealthBtn").onclick=()=>{
  if(settings.healthShortcut) return sendToHealth();
  const h=$("shareHealthHelp"); if(h) h.hidden=!h.hidden;   // first time: how to set the Shortcut up
};
if($("shareHealthGo")) $("shareHealthGo").onclick=sendToHealth;
$("saveImgBtn").onclick=()=>shareImage(true);
$("shareClose").onclick=()=>closeSheet("Share");
$("scrimShare").onclick=()=>closeSheet("Share");

// cel = a celebration toast (gets the static ✦ under reduced motion). Re-adding .big restarts its pop (and Pink's sheen).
// top: show it at the top of the screen (a sheet is opening over its usual spot)
let tT; function toast(m,big,cel,top){ const t=$("toast");
  if(cel && /^★ /.test(m) && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) m=m.slice(2);   // the static ✦ prefix stands in for it
  t.textContent=m;
  t.classList.remove("big"); if(big){ void t.offsetWidth; t.classList.add("big"); }
  t.classList.toggle("cel",!!cel); t.classList.toggle("top",!!top); t.classList.add("show"); clearTimeout(tT); tT=setTimeout(()=>t.classList.remove("show"), big?2800:2300); }
// first-open coachmark: show a hint once per id (spreads the "how to use" across the app over time)
function coach(id, msg){
  if(!settings.seenTips) settings.seenTips={};
  if(settings.seenTips[id] || $("coach").classList.contains("show")) return;   // once per id; one at a time
  settings.seenTips[id]=1; sset("settings",settings);
  $("coachTxt").textContent=msg; $("coach").classList.add("show");
}
$("coachX").onclick=()=>$("coach").classList.remove("show");

// Fade out the launch splash. Called when init() finishes; the timeout is a backstop so a thrown
// init() (or an unexpectedly slow load) can never leave the splash stuck over the app.
let splashHidden=false;
function hideSplash(){
  if(splashHidden) return; splashHidden=true;
  const el=document.getElementById("splash"); if(!el) return;
  el.classList.add("gone");
  setTimeout(()=>{ el.remove(); }, 480);   // remove after the fade transition completes
}
setTimeout(hideSplash, 4000);

init();

// Kick off cloud sync if the SDK is already present (it may also self-trigger via its onload).
if(window.supabase && window.__cloudInit) window.__cloudInit();

// iOS standalone PWA cold-launch "blank strip" — fixed in CSS by using 100vh for #shell (see its rule).
// No JS height management: the old --appH override drove the shell from window.innerHeight, which is the
// DYNAMIC viewport and reports ~62px short on a cold launch (not initialized until a geometry change), so it
// REINTRODUCED the very bug it tried to fix. 100vh is the static large viewport and is correct from cold
// start in standalone mode. Removing the JS lets 100vh actually apply.

// ---- segmented pickers: one radiogroup for every .seg / .sexseg row ----
// role=radiogroup on the row, role=radio and a roving tabindex on each option, aria-checked mirrored from .active.
// A MutationObserver keeps that in step, so every existing classList.toggle("active") and every generated row
// (injury severity, the star target, the Learn filter) is covered. Arrows / Home / End move AND select by clicking
// the option, and Space / Enter click it, so each row's own onclick stays its one handler.
const SEG_ROW=".seg, .sexseg";
let _segLbl=0;
function segSync(row){
  if(!row.hasAttribute("role")) row.setAttribute("role","radiogroup");
  if(!row.hasAttribute("aria-label") && !row.hasAttribute("aria-labelledby")){   // no name of its own: the label just above it
    let l=null;
    if(row.parentElement && row.parentElement.classList.contains("merow")) l=row.parentElement.querySelector(":scope > label");
    for(let p=row.previousElementSibling; !l && p; p=p.previousElementSibling){
      if(p.matches(".ed-label, label")) l=p; else if(!p.matches("p")) break; }   // past an intro line, never past another control
    if(l){ if(!l.id) l.id="seglbl"+(++_segLbl); row.setAttribute("aria-labelledby", l.id); } }
  const opts=[...row.children].filter(o=>o.classList.contains("s")), act=opts.find(o=>o.classList.contains("active"));
  opts.forEach(o=>{ const on=o===act, ti=(on || (!act && o===opts[0])) ? 0 : -1;
    if(o.getAttribute("role")!=="radio") o.setAttribute("role","radio");
    if(o.getAttribute("aria-checked")!==String(on)) o.setAttribute("aria-checked", String(on));
    if(o.getAttribute("tabindex")!==String(ti)) o.setAttribute("tabindex", String(ti)); });   // the attribute: a bare <div> already reports tabIndex -1
}
document.querySelectorAll(SEG_ROW).forEach(segSync);
new MutationObserver(recs=>{ const rows=new Set();
  for(const r of recs){
    if(r.type==="attributes"){ const t=r.target; if(t.classList.contains("s") && t.parentElement && t.parentElement.matches(SEG_ROW)) rows.add(t.parentElement); continue; }
    if(r.target.matches && r.target.matches(SEG_ROW)) rows.add(r.target);
    r.addedNodes.forEach(n=>{ if(n.nodeType!==1) return; if(n.matches(SEG_ROW)) rows.add(n);
      if(n.firstElementChild) n.querySelectorAll(SEG_ROW).forEach(x=>rows.add(x)); });
  }
  rows.forEach(segSync);
}).observe(document.body, { subtree:true, childList:true, attributes:true, attributeFilter:["class"] });
// click an option and keep focus on it. A row may be re-rendered by its own click (the Learn filter refills it; injury
// severity and the star target are rebuilt with their sheet), so remember where it was: its id, its injury key, or its
// place on the page
function segPick(row, tgt){
  const k=[...row.children].indexOf(tgt), at=[...document.querySelectorAll(SEG_ROW)].indexOf(row), id=row.id, inj=row.dataset.inj;
  tgt.click();
  const r2 = row.isConnected ? row : (id && document.getElementById(id)) || (inj && document.querySelector('.injsev[data-inj="'+inj+'"]'))
    || document.querySelectorAll(SEG_ROW)[at] || null;
  if(!r2) return;
  segSync(r2);   // now, not on the observer's next tick, so the option is focusable before it is focused
  if($("confirmWrap").classList.contains("show")){ $("cYes").focus(); return; }   // the pick asked first: the question has focus
  const now = tgt.isConnected ? tgt : r2.children[k]; if(now) now.focus();
}
document.addEventListener("keydown", e=>{
  const o=e.target; if(!o.classList || !o.classList.contains("s")) return;
  const row=o.parentElement; if(!row || !row.matches(SEG_ROW)) return;
  if(e.key===" " || e.key==="Enter"){ e.preventDefault(); segPick(row, o); return; }
  const opts=[...row.children].filter(x=>x.classList.contains("s") && !x.hidden), i=opts.indexOf(o), n=opts.length;
  const j = e.key==="ArrowRight"||e.key==="ArrowDown" ? (i+1)%n : e.key==="ArrowLeft"||e.key==="ArrowUp" ? (i-1+n)%n
    : e.key==="Home" ? 0 : e.key==="End" ? n-1 : -1;
  if(j<0 || j===i) return;
  e.preventDefault(); const tgt=opts[j];
  if(tgt.classList.contains("active")){ segSync(row); tgt.focus(); return; }   // never re-click a picked option
  segPick(row, tgt);
});

// Offline support: register the service worker when served over HTTPS (e.g. GitHub Pages).
// Skipped silently on file:// so opening the raw file still works.
// Footer build label = the service worker's cache name (yalla-vNNN), bumped on every deploy, so the label can never
// go stale (a hand-kept constant sat at v181 for weeks). Old caches are deleted when a new worker activates, so the
// highest one is the build in use. No cache yet (first visit, or plain http) → no label.
(async function(){ const el=document.getElementById("appVer"); if(!el) return;
  try{ const ks=(await caches.keys()).map(k=>(/^yalla-v(\d+)$/.exec(k)||[])[1]).filter(Boolean).map(Number);
    el.textContent = ks.length ? "v"+Math.max(...ks) : ""; }catch(e){ el.textContent=""; }
  const w=document.getElementById("appVerWrap"); if(w) w.style.display = el.textContent ? "" : "none"; })();
if("serviceWorker" in navigator && location.protocol==="https:"){
  // Reload once when a new worker takes over so the new code actually runs. We listen on BOTH
  // controllerchange AND the new worker reaching "activated" — iOS standalone PWAs don't always fire
  // controllerchange, so the statechange path is the belt-and-suspenders that gets the reload to happen.
  let _swReloaded=false;
  const reloadOnce=()=>{ if(_swReloaded) return; _swReloaded=true; location.reload(); };
  navigator.serviceWorker.addEventListener("controllerchange", reloadOnce);
  window.addEventListener("load", ()=>{
    navigator.serviceWorker.register("sw.js").then(reg=>{
      reg.addEventListener("updatefound", ()=>{ const nw=reg.installing; if(nw) nw.addEventListener("statechange", ()=>{
        if(nw.state==="activated" && navigator.serviceWorker.controller) reloadOnce(); }); });
      const check=()=>reg.update().catch(()=>{});    // rejects offline; nothing to do until the next check
      check();                                        // check for a newer worker on every launch
      setInterval(check, 60*60*1000);                 // and hourly while open
    }).catch(()=>{});
  });
  // an installed PWA resumes without re-firing "load"; re-check for a new version when it regains focus
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible")
    navigator.serviceWorker.getRegistration().then(reg=>reg&&reg.update()).catch(()=>{}); });
}

// setters for the variables other files change (an imported variable can be read, not assigned)
function set_PresenceTimer(v){ return _presenceTimer=v; }
function setMeasures(v){ return measures=v; }
function setHealth(v){ return health=v; }

// what the other files use from this one
export {
  CD_COL, MSHORT, PBKDF2_ITERS, PBKDF2_LEGACY, SKY, _booting, _confirmYes, _presenceTimer, activePlan, applyTheme,
  askPassphrase, avatarBody, avatarHTML, b64ToBuf, bufToB64, bwNow, cdText, checkStars, closeSheet, coach,
  confirmAsk, confirmClose, curWk, deriveKey, drawConstellation, equipLevel, esc, exerciseLibrary, fmtKg, freeMode,
  gatherData, goAccount, isOnline, lastWorkoutTs, lgFreshCalib, openProfile, openSheet, ovGreeting,
  processPendingAdd, recordAvatars, acquireWake, beep, health, hsAct, hsBtn, hsData, hsSave, mDate, mSeries, openMeasure, releaseWake, saveMeasure, setHealth, sparkline, srcLi, renderAll, renderFriends, renderMeProfile, renderPresenceRail, renderShareSeg,
  renderStarsEverywhere, rot, rotKeep, seedStars, setMeasures, set_PresenceTimer, skyProgress, starCopy,
  starLateBackfill, starOwnBackfill, starSeedWk, starWeekId, startPresence, statusAvatar, swaps, syncSelfAvatar,
  tmrElapsed, toast, topSet, weekRings
};

// test and console hooks: the names the test suites use from the page, reachable on window as before (variables
// live, through accessors; assigning one goes through its setter)
Object.defineProperties(window, {
  $: { get: () => $, configurable: true },
  ALTS: { get: () => ALTS, configurable: true },
  AV3: { get: () => AV3, configurable: true },
  BODY_BONE: { get: () => BODY_BONE, configurable: true },
  BODY_FACE: { get: () => BODY_FACE, configurable: true },
  BODY_MUS: { get: () => BODY_MUS, configurable: true },
  bvItem: { get: () => bvItem, configurable: true },
  BV_ALL: { get: () => BV_ALL, configurable: true },
  renderBodyAdj: { get: () => renderBodyAdj, configurable: true },
  liftDips: { get: () => liftDips, configurable: true },
  growthStatus: { get: () => growthStatus, configurable: true },
  exerciseProgress: { get: () => exerciseProgress, configurable: true },
  freeLift: { get: () => freeLift, configurable: true },
  ledgerTick: { get: () => ledgerTick, configurable: true },
  renderStrength: { get: () => renderStrength, configurable: true },
  strengthIndex: { get: () => strengthIndex, configurable: true },
  strengthLift: { get: () => strengthLift, configurable: true },
  liftGroup: { get: () => liftGroup, configurable: true },
  sget: { get: () => sget, configurable: true },
  calib: { get: () => calib, configurable: true },
  inferEffort: { get: () => inferEffort, configurable: true },
  dayRows: { get: () => dayRows, configurable: true },
  daySets: { get: () => daySets, configurable: true },
  easyWeek: { get: () => easyWeek, configurable: true },
  feelToday: { get: () => feelToday, configurable: true },
  ovSteps: { get: () => ovSteps, configurable: true },
  ovToday: { get: () => ovToday, configurable: true },
  renderOverview: { get: () => renderOverview, configurable: true },
  setFeel: { get: () => setFeel, configurable: true },
  setShort: { get: () => setShort, configurable: true },
  shortOn: { get: () => shortOn, configurable: true },
  weekCardio: { get: () => weekCardio, configurable: true },
  weekSessions: { get: () => weekSessions, configurable: true },
  weekSessTarget: { get: () => weekSessTarget, configurable: true },
  weekRings: { get: () => weekRings, configurable: true },
  openRingsDetail: { get: () => openRingsDetail, configurable: true },
  startEasyWeek: { get: () => startEasyWeek, configurable: true },
  overloadPlan: { get: () => overloadPlan, configurable: true },
  topSet: { get: () => topSet, configurable: true },
  starDayKey: { get: () => starDayKey, configurable: true },
  starWeekRange: { get: () => starWeekRange, configurable: true },
  starWeekId: { get: () => starWeekId, configurable: true },
  sessTints: { get: () => sessTints, configurable: true },
  BV_FACE: { get: () => BV_FACE, configurable: true },
  MGROUPS: { get: () => MGROUPS, configurable: true },
  readiness: { get: () => readiness, configurable: true },
  suggestion: { get: () => suggestion, configurable: true },
  trainingDays: { get: () => trainingDays, configurable: true },
  FAT_DEPOTS: { get: () => FAT_DEPOTS, configurable: true },
  fatStd: { get: () => fatStd, configurable: true },
  fatEnd: { get: () => fatEnd, configurable: true },
  fatShares: { get: () => fatShares, configurable: true },
  fatShift: { get: () => fatShift, configurable: true },
  renderBodyTabs: { get: () => renderBodyTabs, configurable: true },
  DEFAULT_PLANS: { get: () => DEFAULT_PLANS, configurable: true },
  DIFF: { get: () => DIFF, configurable: true },
  DONTS: { get: () => DONTS, configurable: true },
  EX: { get: () => EX, configurable: true },
  EXPLAIN: { get: () => EXPLAIN, configurable: true },
  FIG: { get: () => FIG, configurable: true },
  HOME_MOVES: { get: () => HOME_MOVES, configurable: true },
  HSCORE: { get: () => HSCORE, configurable: true },
  LIBRARY: { get: () => LIBRARY, configurable: true },
  MCOLOR: { get: () => MCOLOR, configurable: true },
  MUSCLES: { get: () => MUSCLES, configurable: true },
  VENUE_GYM: { get: () => VENUE_GYM, configurable: true },
  VENUE_HOME: { get: () => VENUE_HOME, configurable: true },
  _pend: { get: () => _pend, configurable: true },
  activePlan: { get: () => activePlan, configurable: true },
  addPlanExercise: { get: () => addPlanExercise, configurable: true },
  av3Failed: { get: () => av3Failed, set: v => { av3Failed = v; }, configurable: true },
  avatarBody: { get: () => avatarBody, configurable: true },
  bodyAdj: { get: () => bodyAdj, configurable: true },
  build: { get: () => build, configurable: true },
  bvDraw: { get: () => bvDraw, configurable: true },
  bvLight: { get: () => bvLight, configurable: true },
  bvHead: { get: () => bvHead, configurable: true },
  bvOpen: { get: () => bvOpen, configurable: true },
  bvSel: { get: () => bvSel, set: v => { bvSel = v; }, configurable: true },
  bw: { get: () => bw, configurable: true },
  bwLoadFrac: { get: () => bwLoadFrac, configurable: true },
  cardioDoseWeek: { get: () => cardioDoseWeek, configurable: true },
  cardioTargetMins: { get: () => cardioTargetMins, configurable: true },
  closeBodyView: { get: () => closeBodyView, configurable: true },
  closeSheet: { get: () => closeSheet, configurable: true },
  curWk: { get: () => curWk, configurable: true },
  equipFor: { get: () => equipFor, configurable: true },
  extlog: { get: () => extlog, configurable: true },
  gatherData: { get: () => gatherData, configurable: true },
  gymVariable: { get: () => gymVariable, configurable: true },
  hist: { get: () => hist, configurable: true },
  hold: { get: () => hold, configurable: true },
  isRotational: { get: () => isRotational, configurable: true },
  isTimed: { get: () => isTimed, configurable: true },
  last: { get: () => last, configurable: true },
  ledger: { get: () => ledger, configurable: true },
  measures: { get: () => measures, set: v => { measures = v; }, configurable: true },
  navyBodyFat: { get: () => navyBodyFat, configurable: true },
  openAdd: { get: () => openAdd, configurable: true },
  setStartMode: { get: () => setStartMode, configurable: true },
  muscleFor: { get: () => muscleFor, configurable: true },
  levelAllows: { get: () => levelAllows, configurable: true },
  openBodyView: { get: () => openBodyView, configurable: true },
  openCardioDetail: { get: () => openCardioDetail, configurable: true },
  openInfo: { get: () => openInfo, configurable: true },
  openMuscles: { get: () => openMuscles, configurable: true },
  plans: { get: () => plans, configurable: true },
  renderAvatar: { get: () => renderAvatar, configurable: true },
  renderSessionRose: { get: () => renderSessionRose, configurable: true },
  renderWorkout: { get: () => renderWorkout, configurable: true },
  renderBodyMus: { get: () => renderBodyMus, configurable: true },
  renderCardioChips: { get: () => renderCardioChips, configurable: true },
  renderDash: { get: () => renderDash, configurable: true },
  renderMeasure: { get: () => renderMeasure, configurable: true },
  renderMeasureRow: { get: () => renderMeasureRow, configurable: true },
  rest: { get: () => rest, configurable: true },
  rot: { get: () => rot, configurable: true },
  saveMeasure: { get: () => saveMeasure, configurable: true },
  sb: { get: () => sb, set: v => { setSb(v); }, configurable: true },
  setVol: { get: () => setVol, configurable: true },
  settings: { get: () => settings, configurable: true },
  showTab: { get: () => showTab, configurable: true },
  sset: { get: () => sset, configurable: true },
  timer: { get: () => timer, configurable: true },
  toast: { get: () => toast, configurable: true },
  health: { get: () => health, set: v => { health = v; }, configurable: true },
  hsData: { get: () => hsData, configurable: true },
  backupData: { get: () => backupData, configurable: true },
  goCardio: { get: () => goCardio, configurable: true },
  planOutlookHTML: { get: () => planOutlookHTML, configurable: true },
  setTrainMode: { get: () => setTrainMode, configurable: true },
  ovAct: { get: () => ovAct, configurable: true },
  hsHold: { get: () => hsHold, configurable: true },
  hsHide: { get: () => hsHide, configurable: true },
  setObjective: { get: () => setObjective, configurable: true },
  openLibrary: { get: () => openLibrary, configurable: true },
  openHealth: { get: () => openHealth, configurable: true },
  waistToHeight: { get: () => waistToHeight, configurable: true },
  zoneFromHr: { get: () => zoneFromHr, configurable: true }
});
