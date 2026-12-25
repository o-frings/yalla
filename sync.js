// Yalla: storage, cloud sync (Supabase), push reminders, live workout sharing, training together, encrypted messages.
import { ALTS, DEFAULT_PLANS, ICON, MCOLOR, muscleFor, setVol } from "./data.js";
import {
  CD_COL, MSHORT, PBKDF2_ITERS, PBKDF2_LEGACY, SKY, _booting, _confirmYes, _presenceTimer, activePlan, applyTheme,
  askPassphrase, avatarHTML, b64ToBuf, bufToB64, cdText, checkStars, closeSheet, coach, confirmAsk, confirmClose,
  curWk, deriveKey, drawConstellation, esc, exerciseLibrary, fmtKg, freeMode, gatherData, goAccount, isOnline,
  lastWorkoutTs, lgFreshCalib, openProfile, openSheet, ovGreeting, processPendingAdd, recordAvatars, renderAll,
  renderFriends, renderMeProfile, renderPresenceRail, renderShareSeg, renderStarsEverywhere, rot, rotKeep, seedStars,
  setMeasures, setHealth, set_PresenceTimer, skyProgress, starCopy, starLateBackfill, starOwnBackfill, starSeedWk, starWeekId,
  startPresence, statusAvatar, swaps, syncSelfAvatar, tmrElapsed, toast, topSet, weekRings
} from "./app.js";
// ================= storage (Claude window.storage, else localStorage, else memory) =================
const _mem={};
function hasWS(){ try{ return !!(window.storage && window.storage.get); }catch(e){ return false; } }
function hasLS(){ try{ return !!window.localStorage; }catch(e){ return false; } }
async function sget(k){
  if(k in _mem) return _mem[k];   // a value the browser refused to store (storage full) is newer than the stored one
  if(hasWS()){ try{ const r=await window.storage.get(k); return r?JSON.parse(r.value):null; }catch(e){ return null; } }
  if(hasLS()){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):null; }catch(e){ return null; } }
  return null;
}
async function sset(k,v){
  if(_booting) return ssetQuiet(k,v);   // init's migrations and clocks are bookkeeping, not edits (see ssetQuiet)
  await _localSet(k,v);
  cloudMark(k,v);   // no-op unless signed in and k is a synced key
}
// Local-only write — used by sset and by the sync layer when adopting cloud data (so it doesn't echo back).
async function _localSet(k,v){
  if(hasWS()){ try{ await window.storage.set(k, JSON.stringify(v), false); delete _mem[k]; return; }catch(e){} }
  if(hasLS()){ try{ localStorage.setItem(k, JSON.stringify(v)); delete _mem[k]; return; }catch(e){ storageFull(); } }
  _mem[k]=v;
}
// The browser refused a write: its storage for yalla is full. The change lives in memory until the app closes, so say
// so once (signed in, the cloud copy still gets it).
let _storeFull=false;
function storageFull(){ if(_storeFull) return; _storeFull=true;
  setTimeout(()=>toast(cloudUser ? "Yalla's storage on this phone is full. New changes still reach your cloud copy."
    : "Yalla's storage on this phone is full, so new changes may be lost when the app closes. Sign in to keep a cloud copy.", true), 0); }

// ================= cloud sync (Supabase) =================
// Feature-flagged: with blank keys the whole layer stays dormant and the app is 100% local.
// Model: localStorage is the live store (instant, offline-first); Supabase syncs on top,
// last-write-wins per key via an updated_at timestamp.
const SUPA = {
  url: "https://sukuuhoglitaeidplhns.supabase.co",
  key: "sb_publishable_ccEFXkJ3cl8-PNLSzeiOAA_aZo7tc9O",
  // VAPID *public* key (safe to embed). The matching private key goes in Supabase secrets — see PUSH-SETUP.md
  vapidPublic: "BI6G-Tfh8TMp9wK5N4vFc1w_z9zkGNUekzNo31HM8J9zofn25ZVp7f3bVqd_m2LhwIl89Azb7FjSNjdDGiBYUG4"
};
const CLOUD_KEYS = ["plans","lastsets","bodyweight","history","extlog","settings","predledger","calib","measures"]; // draft stays device-only; measures sync like bodyweight (the newest copy wins)
let sb=null, cloudUser=null, _syncMeta={}, _pushTimers={};
// Before a sign-in's first successful reconcile, no write goes up on its own: a blind push would lay this device's
// stale row over a newer one (another device's stars, badges, deloads). cloudMark still stamps the key, so the
// reconcile sees it as local-newer and folds the server row in before it pushes; _held lists the keys to push once
// it has run. A failed reconcile (offline launch) is retried when the signal or the app comes back (cloudRetry).
let _authSeen=false, _reconciled=false, _reconcileP=null, _reconcileUid=null, _recTried=0, _retryTimer=null;
const _held=new Set();
// True once the friends-only hardening migration (supabase/schema-hardening.sql) is live —
// detected by probing the `follows` table. Until then the activity table is world-readable, so
// the client publishes SUMMARY ONLY (never exercises/weights) and hides the friends/visibility UI.
let dbHardened=false;
// A tap-to-follow invite link (?add=CODE) stashes the code here until we're signed in + hardened.
// A live-watch push (?live=UID) stashes the broadcaster id and opens their live view once ready.
let pendingAddCode=null, pendingLiveView=null, pendingDM=null;
try{ const _p=new URLSearchParams(location.search);
  if(_p.has("add")) pendingAddCode=(_p.get("add")||"").trim().toUpperCase();
  if(_p.has("live")) pendingLiveView=(_p.get("live")||"").trim();
  if(_p.has("dm")) pendingDM=(_p.get("dm")||"").trim();   // a "new message" push (?dm=senderId)
  if(_p.has("add")||_p.has("live")||_p.has("dm")){
    _p.delete("add"); _p.delete("live"); _p.delete("dm"); const _qs=_p.toString();
    history.replaceState(null,"", location.pathname+(_qs?"?"+_qs:"")+location.hash); }
}catch(e){}
async function detectHardened(){
  if(!cloudReady()){ dbHardened=false; return; }
  try{ const { error } = await sb.from("follows").select("follower").limit(1); dbHardened = !error; }
  catch(e){ dbHardened=false; }
}

function cloudConfigured(){ return !!(SUPA.url && SUPA.key); }
function cloudReady(){ return !!(sb && cloudUser); }
function cloudAvailable(){ return !!sb; }   // cloud sync is enabled on this build/session (signed in or not)
async function _persistMeta(){ await _localSet("_syncMeta", _syncMeta); }

// Called once the SDK script has loaded (or right after the main script, whichever is later).
window.__cloudInit = async function(){
  if(sb || !cloudConfigured() || !window.supabase) return;
  try{
    sb = window.supabase.createClient(SUPA.url, SUPA.key, {
      auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
  }catch(e){ sb=null; return; }
  _syncMeta = (await sget("_syncMeta")) || {};
  sb.auth.onAuthStateChange((_evt, session)=>{ handleAuth(session && session.user ? session.user : null); });
  try{ const { data } = await sb.auth.getSession(); await handleAuth(data && data.session ? data.session.user : null); }
  catch(e){ await handleAuth(null); }
};

async function handleAuth(user){
  const was = cloudUser && cloudUser.id;
  cloudUser = user || null; _authSeen=true;
  renderAccount();
  if(cloudUser && cloudUser.id !== was){
    _reconciled=false; _recTried=0; _held.clear();
    for(const k in _pushTimers) clearTimeout(_pushTimers[k]);   // a push queued for the previous account never lands in this one
    try{
    await ensureProfile();
    await detectHardened();        // does this project have the friends-only schema yet?
    renderAccount(); renderFriends(); updateLiveRow();
    if(dbHardened) startPresence();   // heartbeat so friends see me as online
    if(dbHardened) gymRestore();      // reflect an active gym check-in, if any
    if(dbHardened) await e2eInit();   // publish my message key + subscribe to incoming DMs
    processPendingAdd();           // act on a tap-to-follow invite link, if any
    if(pendingLiveView && dbHardened){ const id=pendingLiveView; pendingLiveView=null; openLiveView(id); }  // a "watch me live" push
    if(pendingDM && dbHardened){ const id=pendingDM; pendingDM=null; openDMFromLink(id); }                  // a "new message" push
    }catch(e){}                    // the reconcile must still run: until it does, nothing is pushed
    await cloudReconcile();
    if(!settings.displayName) askDisplayName();   // first thing after signing in: how should I address you?
  } else if(!cloudUser){ dbHardened=false; teardownLive(); teardownMessages(); teardownGym();
    if(_presenceTimer){ clearInterval(_presenceTimer); set_PresenceTimer(null); }
    starOwnBackfill();             // signed out after all: no reconcile is coming, so count the history now
    if(pendingAddCode){ toast("Sign in to follow your friend."); goAccount(); }
  }
}
function askDisplayName(){
  const w=$("nameWrap"), i=$("nameInput2"); if(!w||!i) return;
  i.value=settings.displayName||settings.name||""; w.classList.add("show"); setTimeout(()=>i.focus(),60);
}
async function saveDisplayName(){
  const v=($("nameInput2").value||"").trim().slice(0,24);
  settings.displayName=v; if(!settings.name) settings.name=v; await sset("settings",settings);
  if(cloudReady()){ try{ await sb.from("profiles").upsert({ user_id:cloudUser.id, display_name:v||(cloudUser.email||"Lifter").split("@")[0] }); }catch(e){} }
  $("nameWrap").classList.remove("show");
  if($("ovGreet")) $("ovGreet").textContent=ovGreeting();
  if(typeof renderAccount==="function") renderAccount();
}

// Auth actions (magic-link / passwordless).
let _lastOtpSend=0;
async function cloudLogin(email){
  if(!sb){ await window.__cloudInit(); }
  if(!sb){ toast("Couldn't reach the cloud — check your connection and try again."); return; }
  const wait=Math.ceil((60000-(Date.now()-_lastOtpSend))/1000);
  if(wait>0){ toast("Hold on "+wait+"s before requesting another code."); return; }
  try{
    // Code (not link): a magic link always opens Safari and never reaches an installed PWA.
    const { error } = await sb.auth.signInWithOtp({ email, options:{ shouldCreateUser:true } });
    if(error) throw error;
    _lastOtpSend=Date.now();
    const cr=$("acctCodeRow"); if(cr){ cr.style.display=""; const ci=$("acctCode"); if(ci){ ci.value=""; ci.focus(); } }
    toast("Check your email for a 6-digit code.", true);
  }catch(e){ toast("Sign-in failed: "+((e&&e.message)||e)); }
}
async function cloudVerify(email, code){
  if(!sb){ toast("Couldn't reach the cloud — try again."); return; }
  code=(code||"").replace(/\D/g,"");
  if(code.length<6){ toast("Enter the 6-digit code from your email."); return; }
  try{
    const { error } = await sb.auth.verifyOtp({ email, token:code, type:"email" });
    if(error) throw error;
    const cr=$("acctCodeRow"); if(cr) cr.style.display="none";
    // onAuthStateChange handles the signed-in state from here
  }catch(e){ toast("That code didn't work — check it or send a new one."); }
}
async function cloudLogout(){
  if(sb){ try{ await sb.auth.signOut(); }catch(e){} }
  cloudUser=null;
  // drop per-account derived state so the next account can't reuse this one's shared secrets or keys
  // _e2ePubCache/_e2eSecretCache are const — clear in place, don't reassign
  try{ _e2eKeys=null; Object.keys(_e2ePubCache).forEach(k=>delete _e2ePubCache[k]);
       Object.keys(_e2eSecretCache).forEach(k=>delete _e2eSecretCache[k]); }catch(e){}
  renderAccount();
  toast("Signed out. Your data stays on this device.");
}
// Make THIS device the source of truth: push every local key up with a fresh timestamp, overwriting the cloud.
async function cloudForcePush(){
  if(!cloudReady()){ toast("Sign in first to save to your account."); return; }
  const now=Date.now(); let n=0;
  for(const k of CLOUD_KEYS){
    const v=await sget(k);
    if(v!=null){ _syncMeta[k]=now; await cloudPush(k, v, now); n++; }
  }
  await _persistMeta();
  toast(n?"Saved this device's data to your account.":"Nothing to save yet.", true);
}
// GDPR: delete the account and everything the server holds for it.
// This used to delete three tables client-side (activity, user_data, profiles) and leave ten behind —
// messages, the passphrase-wrapped private key, push endpoints, follows, the last live workout. Those
// have no client DELETE policy, so the attempts silently affected zero rows. Deleting the auth user is
// the only complete answer: every table cascades from it. That needs the service role, hence the
// edge function. If it isn't deployed yet we say so instead of doing a partial wipe and claiming success.
async function cloudDeleteData(){
  if(!cloudReady()) return;
  confirmAsk("Delete your account and everything on the server? That's your synced log, feed posts, profile, messages, message key, follows and push settings. You'll be signed out. The copy on this device stays until you delete it there too. This can't be undone.","Delete",async()=>{
    let ok=false, msg="";
    try{
      const { data, error } = await sb.functions.invoke("delete-account");
      if(error) throw error;
      ok = !!(data && data.ok);
      if(!ok) msg = (data && data.error) || "the server didn't confirm";
    }catch(e){ msg = (e && e.message) || String(e); }
    if(!ok){
      toast("Couldn't delete your account: "+msg+". Nothing was removed — try again, or check the delete-account function is deployed.");
      return;
    }
    _syncMeta={}; await _persistMeta();
    try{ await sb.auth.signOut(); }catch(e){}
    cloudUser=null; renderAccount();
    toast("Your account and all server data were deleted. The copy on this device is untouched.", true);
  });
}

async function ensureProfile(){
  if(!cloudReady()) return;
  try{
    let row=null;
    // pull my saved avatar from the canonical profile row (degrades if columns aren't migrated yet)
    try{ const { data, error } = await sb.from("profiles").select("user_id,avatar_color,avatar_emoji,avatar_icon,avatar_style").eq("user_id", cloudUser.id).maybeSingle(); if(error) throw error; row=data; }
    catch(e){ const { data } = await sb.from("profiles").select("user_id").eq("user_id", cloudUser.id).maybeSingle(); row=data; }
    if(!row){
      const name = settings.displayName || (cloudUser.email||"Lifter").split("@")[0];
      await sb.from("profiles").upsert({ user_id: cloudUser.id, display_name: name });
    } else {
      if(row.avatar_color!=null) settings.avatarColor=row.avatar_color;
      if(row.avatar_emoji!=null) settings.avatarEmoji=row.avatar_emoji;
      if(row.avatar_icon!=null)  settings.avatarIcon=row.avatar_icon;
      if(row.avatar_style!=null) settings.avatarStyle=row.avatar_style;
      if(typeof syncSelfAvatar==="function") syncSelfAvatar();
    }
  }catch(e){}
}

// Mark a key dirty and debounce-push it to the cloud. Called on every sset. Before the first reconcile: stamped, held.
function cloudMark(k,v){
  if(k==="_syncMeta" || k==="__owner" || !cloudReady() || CLOUD_KEYS.indexOf(k)<0) return;
  _syncMeta[k]=Date.now(); _persistMeta();
  clearTimeout(_pushTimers[k]);
  if(!_reconciled){ _held.add(k); cloudRetry(); return; }
  const ts=_syncMeta[k];
  _pushTimers[k]=setTimeout(()=>cloudPush(k, v, ts), 1200);
}
// bookkeeping writes (the star close-out, the tip and travel clocks): before the reconcile they stay local and
// unstamped, after it they go up one tick past the row, so housekeeping never outranks another device's real edit
async function ssetQuiet(k,v){
  await _localSet(k,v);
  if(!cloudReady() || CLOUD_KEYS.indexOf(k)<0) return;
  if(!_reconciled){ _held.add(k); return; }
  const ts=_syncMeta[k]=(_syncMeta[k]||0)+1; _persistMeta();   // one tick past the row: never outranks a real edit elsewhere
  clearTimeout(_pushTimers[k]); _pushTimers[k]=setTimeout(()=>cloudPush(k, v, ts), 1200);
}
// a reconcile that failed (no signal) runs again on 'online', on return to the app, and — throttled — on a held write
function cloudRetry(now){
  if(!cloudReady() || _reconciled || !_recTried || _reconcileP) return;
  const wait=15000-(Date.now()-_recTried);
  if(now || wait<=0){ clearTimeout(_retryTimer); _retryTimer=null; cloudReconcile(); }
  else if(!_retryTimer) _retryTimer=setTimeout(()=>{ _retryTimer=null; cloudRetry(true); }, wait);
}
window.addEventListener("online", ()=>cloudRetry(true));
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") cloudRetry(true); });
async function cloudPush(k, v, ts){
  if(!cloudReady()) return;
  try{
    await sb.from("user_data").upsert(
      { user_id: cloudUser.id, key:k, value:v, updated_at:new Date(ts).toISOString() },
      { onConflict:"user_id,key" }
    );
  }catch(e){ /* left dirty; next change or reconcile retries */ }
}

// history is {exerciseName:[{d,...}]} and has exactly one append and no delete path anywhere, so a union
// keyed on the entry timestamp can only ever ADD back something a device was missing. Deliberately NOT
// applied to extlog, which does have delete paths (a union there would resurrect deleted entries).
// extlog DOES have delete paths, so a plain union would resurrect deleted entries. Every entry carries
// d:Date.now() from its single creation point, so a deletion is recorded as that timestamp and the union
// then subtracts them. Append-only and capped — you never un-delete, so losing one is the old behaviour,
// never worse.
const TOMB_MAX=500;
function tombAdd(d){
  if(!d) return;
  const t=settings.extlogTomb=settings.extlogTomb||[];
  if(t.indexOf(d)<0){ t.push(d); if(t.length>TOMB_MAX) t.splice(0, t.length-TOMB_MAX); }
}
function mergeExtlog(localE, serverE, tomb){
  const dead=new Set(tomb||[]);
  const a=Array.isArray(localE)?localE:[], b=Array.isArray(serverE)?serverE:[];
  const seen=new Set(), out=[];
  for(const e of [...a, ...b]){
    if(!e || dead.has(e.d)) continue;
    const k=String(e.d); if(seen.has(k)) continue;
    seen.add(k); out.push(e);
  }
  out.sort((x,y)=>(x.d||0)-(y.d||0));
  return out;
}
function mergeHistory(localH, serverH){
  if(!localH || typeof localH!=="object") return serverH;
  if(!serverH || typeof serverH!=="object") return localH;
  const out={};
  for(const name of new Set([...Object.keys(localH), ...Object.keys(serverH)])){
    const seen=new Set(), merged=[];
    for(const e of [...(localH[name]||[]), ...(serverH[name]||[])]){
      const k=String(e && e.d); if(e && !seen.has(k)){ seen.add(k); merged.push(e); }
    }
    merged.sort((a,b)=>(a.d||0)-(b.d||0));
    out[name]=merged;
  }
  return out;
}
// Stars, badges and deloads only ever grow, so settings' last-write-wins must not drop what the older side
// earned. sv is the newer (adopted) row: its plain fields win; these are unioned (stars spec §7.5).
// Every conflict resolves the same way whichever side is local, and keys/arrays keep the newer side's order, so two
// devices converge on one row instead of pushing their own version back on every launch.
const STAR_MODE_RANK={ n:3, l:2, bl:1, b:0 }, STAR_LIGHT_ORDER=["injury","deload","travel","busy"];   // injury: the one reason with its own credit rule
function mergeGrowingSettings(lv, sv){
  if(!lv || !sv || typeof lv!=="object" || typeof sv!=="object") return sv;
  const out=Object.assign({}, sv), uni=(a,b)=>[...new Set([...(Array.isArray(a)?a:[]), ...(Array.isArray(b)?b:[])])];
  const ls=lv.stars, ss=sv.stars;
  if(ls && ss){
    const st=Object.assign({}, ss), le=ls.earned||{}, se=ss.earned||{}, e={}, ll=ls.light||{}, sl=ss.light||{}, L={};
    for(const k in ls) if(!(k in st)) st[k]=ls[k];
    const pick=(a,b,rank)=> a==null ? b : b==null || a===b ? a : rank(a)!==rank(b) ? (rank(a)>rank(b) ? a : b) : String(a)<String(b) ? a : b;
    const mr=m=>STAR_MODE_RANK[m]!=null ? STAR_MODE_RANK[m] : -1, lr=x=>{ const i=STAR_LIGHT_ORDER.indexOf(x); return i<0 ? -1 : STAR_LIGHT_ORDER.length-i; };
    new Set([...Object.keys(se), ...Object.keys(le)]).forEach(k=>{ e[k]=pick(se[k], le[k], mr); });   // conflict: n > l > bl > b
    new Set([...Object.keys(sl), ...Object.keys(ll)]).forEach(k=>{ L[k]=pick(sl[k], ll[k], lr); });   // injury > deload > travel > busy > others
    st.earned=e; st.light=L; st.posted=uni(ss.posted, ls.posted);
    // the Light week switch stamps its week (lightSet): the later stamp's value stands, absence included, so "off" sticks
    const la=ls.lightSet||{}, sa=ss.lightSet||{}, LS=st.lightSet={};
    new Set([...Object.keys(la), ...Object.keys(sa)]).forEach(id=>{ const w=(+sa[id]||0)>(+la[id]||0) ? ss : ls; LS[id]=Math.max(+la[id]||0, +sa[id]||0);
      if(w.light && id in w.light) st.light[id]=w.light[id]; else delete st.light[id]; });
    if(ls.celWk || ss.celWk) st.celWk=[ls.celWk||"", ss.celWk||""].sort().pop();   // one star moment a week, across devices
    st.postDue=uni(ss.postDue, ls.postDue).filter(id=>st.posted.indexOf(id)<0);
    if(!(ls.seededEmpty && ss.seededEmpty)) delete st.seededEmpty;   // the other side counted real history
    if(ls.liveFrom || ss.liveFrom) st.liveFrom=[ls.liveFrom, ss.liveFrom].filter(Boolean).sort()[0];   // live judging began at the earlier empty seed
    if(ls.deloadDueWk && ss.deloadDueWk) st.deloadDueWk=[ls.deloadDueWk, ss.deloadDueWk].sort()[0];   // one due deload, one light week
    const sw=[starSeedWk(ls), starSeedWk(ss)].filter(Boolean).sort()[0]; if(sw) st.seedWk=sw;   // the late back-fill's cut-off: the earliest seed
    out.stars=st;
  } else if(ls) out.stars=ls;   // a pre-stars device pushed without them
  if(lv.achUnlocked || sv.achUnlocked) out.achUnlocked=uni(sv.achUnlocked, lv.achUnlocked);
  if(lv.achAt || sv.achAt){ const a=Object.assign({}, sv.achAt||{});
    for(const k in (lv.achAt||{})){ const x=a[k], y=lv.achAt[k];   // the earlier timestamp; a number beats "h"
      a[k] = x==null ? y : y==null ? x : typeof x!=="number" ? (typeof y==="number" ? y : x) : typeof y!=="number" ? x : Math.min(x,y); }
    out.achAt=a; }
  ["deloadAt","deloadsTaken"].forEach(k=>{ if(lv[k]!=null || sv[k]!=null) out[k]=Math.max(+lv[k]||0, +sv[k]||0); });
  if(lv.consistPostWk || sv.consistPostWk) out.consistPostWk=[lv.consistPostWk||"", sv.consistPostWk||""].sort().pop();
  return out;
}
// settings rows are compared by content, not key order: two devices that build the same record in a different
// order must not keep pushing it back and forth
function syncSame(k, a, b){
  if(k!=="settings") return JSON.stringify(a)===JSON.stringify(b);
  const canon=v=>Array.isArray(v) ? v.map(canon) : v && typeof v==="object" ? Object.keys(v).sort().reduce((o,x)=>(o[x]=canon(v[x]), o), {}) : v;
  return JSON.stringify(canon(a))===JSON.stringify(canon(b));
}
// fold the server row into a local value that is about to go up (history/extlog: union; settings: growing fields)
function syncFold(k, lv, sv, tomb){
  if(sv==null || lv==null) return lv;
  return k==="history" ? mergeHistory(lv, sv) : k==="extlog" ? mergeExtlog(lv, sv, tomb)
    : k==="settings" ? mergeGrowingSettings(sv, Object.assign({}, lv, { extlogTomb:[...new Set([...(lv.extlogTomb||[]), ...(sv.extlogTomb||[])])] })) : lv;
}
// On login / launch: pull cloud rows, adopt any that are newer than local, push any local that are newer/missing.
// One at a time: a retry joins the reconcile already running for this account.
function cloudReconcile(){
  if(!cloudReady()) return Promise.resolve();
  if(_reconcileP && _reconcileUid===cloudUser.id) return _reconcileP;
  const run=()=>_cloudReconcile().finally(()=>{ if(_reconcileP===p) _reconcileP=null; if(_held.size) cloudRetry(); });
  const p = _reconcileP ? _reconcileP.then(run) : run();
  _reconcileP=p; _reconcileUid=cloudUser.id;
  return p;
}
async function _cloudReconcile(){
  if(!cloudReady()) return;
  _recTried=Date.now();
  let rows=[];
  try{ const { data, error } = await sb.from("user_data").select("key,value,updated_at"); if(error) throw error; rows=data||[]; }
  catch(e){ cloudRetry(); return; }   // no signal: the held writes wait for the next try
  const server={}; rows.forEach(r=>{ server[r.key]={ v:r.value, ts:Date.parse(r.updated_at) }; });

  // A different account signing in on this device must never have the previous owner's data pushed into
  // its rows, and must never adopt across the boundary. Start that account clean instead.
  const prevOwner=_syncMeta.__owner||null, foreign = prevOwner && prevOwner!==cloudUser.id;
  if(foreign){
    try{ const pre=await gatherData(); if(pre) await _localSet("_preSync", {t:Date.now(), owner:prevOwner, data:pre}); }catch(e){}
    for(const k of CLOUD_KEYS) await _localSet(k, null);
    setMeasures([]); setHealth(null); await _localSet("health", null);   // device-only, so it is not in CLOUD_KEYS
    for(const k of Object.keys(settings)) delete settings[k]; Object.assign(settings, JSON.parse(SETTINGS_DEFAULT));   // the old owner's record stays out of memory too (same object: pending pushes hold it)
    _syncMeta={};
    toast("Signed in as a different account — this device now shows that account's data.", true);
  }

  let adopted=false, snapped=false; const wrote={};   // wrote: what this pass left in storage per key (a later write differs)
  for(const k of CLOUD_KEYS){
    const localTs=_syncMeta[k]||0, s=server[k];
    if(s && s.ts>localTs){
      // Nothing else snapshots the pre-adopt state and there is no undo, so take one the first time this
      // reconcile is about to replace anything. Cheap, and it makes every loss path recoverable.
      if(!snapped){ snapped=true; try{ const pre=await gatherData(); if(pre) await _localSet("_preSync", {t:Date.now(), owner:prevOwner, data:pre}); }catch(e){} }
      let adopt=s.v;
      if(k==="history" || k==="extlog" || k==="settings"){
        const lv=await sget(k);
        if(k==="history") adopt=mergeHistory(s.v, lv);   // server first: same key order (and entry) as the row, so an unchanged union is not pushed back
        else if(k==="settings"){
          // settings stays last-write-wins, EXCEPT the tombstone list, which is append-only and must
          // survive from both sides or a delete made on one device comes back from the other
          adopt=s.v;
          const union=[...new Set([...((s.v&&s.v.extlogTomb)||[]), ...((lv&&lv.extlogTomb)||[])])];
          if(union.length) adopt=Object.assign({}, s.v, {extlogTomb:union});
          // a device on a pre-accent build pushes rows with no accent — keep ours rather than drop it
          if(lv && lv.accent && !(adopt && adopt.accent)) adopt=Object.assign({}, adopt, {accent:lv.accent});
          adopt=mergeGrowingSettings(lv, adopt);   // stars, badges, deloads: union, so a second device never wipes them
        }
        else {
          const tomb=[...new Set([...((settings&&settings.extlogTomb)||[]), ...(((server.settings&&server.settings.v)||{}).extlogTomb||[])])];
          adopt=mergeExtlog(lv, s.v, tomb);
        }
        // the union may be a superset of the server row — push it straight back so both sides agree
        if(lv && !syncSame(k, adopt, s.v)){ await cloudPush(k, adopt, s.ts+1); s.ts=s.ts+1; }
      }
      await _localSet(k, adopt); _syncMeta[k]=s.ts; adopted=true; wrote[k]=JSON.stringify(adopt);
    }
    else { let lv=await sget(k);
      if(lv!=null && (!s || localTs>s.ts)){
        // local is newer, but the server row may hold what only the other device has: fold it in before pushing
        if(s && s.v!=null && (k==="history" || k==="extlog" || k==="settings")){
          const tomb=[...new Set([...((settings&&settings.extlogTomb)||[]), ...(((server.settings&&server.settings.v)||{}).extlogTomb||[])])];
          const m=syncFold(k, lv, s.v, tomb);
          if(!syncSame(k, m, lv)){ lv=m; await _localSet(k, lv); adopted=true; }
        }
        const pts=localTs||Date.now(); await cloudPush(k, lv, pts); _syncMeta[k]=pts; wrote[k]=JSON.stringify(lv);
      } }
  }
  _syncMeta.__owner=cloudUser.id;
  await _persistMeta();
  _reconciled=true;
  // held writes this pass did not already carry up (a quiet write on an unchanged row, or a write made while it ran):
  // fold the server row in, as above, then push what storage holds now
  const held=[..._held]; _held.clear();
  for(const k of held){ let v=await sget(k); if(v==null || wrote[k]===JSON.stringify(v)) continue;
    const s=server[k];
    if(s && s.v!=null){ const m=syncFold(k, v, s.v, [...new Set([...((settings&&settings.extlogTomb)||[]), ...(((server.settings&&server.settings.v)||{}).extlogTomb||[])])]); if(!syncSame(k, m, v)){ v=m; await _localSet(k, v); adopted=true; } }
    _syncMeta[k]=Math.max(_syncMeta[k]||0, s ? s.ts : 0)+1; await cloudPush(k, v, _syncMeta[k]); }
  if(held.length) await _persistMeta();
  if(adopted || foreign) await reloadFromStore();
  else if(settings.stars && settings.stars.seededEmpty){ starLateBackfill(); checkStars({silent:true}); renderStarsEverywhere(); }
}
// Re-hydrate the in-memory globals from storage after the sync layer changed them, then repaint.
async function reloadFromStore(){
  settings = Object.assign(settings, (await sget("settings"))||{});
  const sp=await sget("plans"); if(sp) plans=sp;
  last=(await sget("lastsets"))||{}; bw=(await sget("bodyweight"))||[]; hist=(await sget("history"))||{}; extlog=(await sget("extlog"))||[];
  ledger=(await sget("predledger"))||[]; calib=(await sget("calib"))||lgFreshCalib(); setMeasures((await sget("measures"))||[]);
  if(!plans.length) plans=DEFAULT_PLANS.map(p=>JSON.parse(JSON.stringify(p)));
  if(!plans.find(p=>p.id===settings.activePlanId)) settings.activePlanId=plans[0].id;
  starLateBackfill();
  if(!settings.stars) seedStars(); else checkStars({silent:true});   // re-derive this + last week from the merged logs; a synced star was celebrated where it was earned
  applyTheme(); renderAll();
  // adopted settings can include avatar/display prefs synced from another device — refresh those surfaces
  if(typeof syncSelfAvatar==="function") syncSelfAvatar();
  if(typeof renderMeProfile==="function") renderMeProfile();
  if(typeof renderPresenceRail==="function") renderPresenceRail();
}

function renderAccount(){
  const card=$("acctCard"), box=$("acctBox"), sub=$("acctCardSub");
  const cta=$("feedCTA"), list=$("feedList"), flbl=$("ovFeedLabel");
  const setFeed=(signedIn)=>{ if(cta) cta.style.display = signedIn ? "none" : ""; if(list) list.style.display = signedIn ? "" : "none"; };
  if(flbl) flbl.style.display = cloudConfigured() ? "" : "none";
  renderPresenceRail(); renderMeProfile();   // refresh the social surfaces regardless of sign-in state
  if(!box) return;
  if(!cloudConfigured()){ if(card) card.style.display="none"; box.style.display="none"; setFeed(false); return; }
  if(card) card.style.display=""; box.style.display="";
  const inB=$("acctIn"), outB=$("acctOut");
  if(cloudUser){
    outB.style.display="none"; inB.style.display="";
    $("acctWho").textContent=cloudUser.email||"Signed in";
    if(sub) sub.textContent = " — "+(cloudUser.email||"signed in");
    const an=$("acctName"); if(an && document.activeElement!==an) an.value=settings.displayName||settings.name||"";
    renderShareSeg();
    renderFriends();
    const rtog=$("remindToggle"); if(rtog) rtog.checked = settings.remindersOn===true;
    setFeed(true);
    renderFeed();
  } else {
    outB.style.display=""; inB.style.display="none";
    if(sub) sub.textContent=" — sign in to sync";
    setFeed(false);
    renderFriends();   // applies the signed-out state to the Friends sheet + clears the badge
  }
}

// Post a workout summary to the shared feed — shape + counts only, never raw weights.
async function cloudPublish(session){
  const lvl=settings.shareLevel||0;
  if(!cloudReady() || lvl<1) return;
  const ex=session.exercises||[];
  // Detail rises with the sharer's chosen level — weights are shared ONLY at level 3 (Full).
  // SAFETY: until the friends-only RLS is live (dbHardened), the activity table is world-readable,
  // so we cap the published detail at Summary regardless of the chosen level. No exercises/weights
  // ever reach a world-readable table; once hardened, the full chosen level is published.
  const eff = dbHardened ? lvl : 1;
  const summary={ name:session.name, sub:session.sub, sets:session.sets, mins:session.mins||0,
    prs:session.beaten||0, mtot:session.mtot||{}, vol:Math.round(session.totalVol||0), exN:ex.length, lvl:eff };
  if(session.top) summary.top = eff>=3 ? {name:session.top.name, w:session.top.w, r:session.top.r} : {name:session.top.name};
  if(session.cardio && session.cardio.length) summary.cd = session.cardio;   // [{name, mins, dist, end}] — activity and minutes, at every level
  if(eff>=2) summary.ex = ex.map(e=>({ name:e.name, sets:(e.sets||[]).map(s=> eff>=3 ? {w:s.w, r:s.r} : {r:s.r}) }));
  const row={ user_id:cloudUser.id, kind:"workout", summary };
  if(dbHardened) row.level=eff;     // the level column only exists post-migration
  try{ await sb.from("activity").insert(row); }catch(e){}
}
// auto-post when all three weekly rings are closed (needs sign-in + sharing on). Called from consistPost, i.e. only
// from action handlers; the caller saves settings and shows the toast (ringsSharedToast).
function weekKey(d){ d=d?new Date(d):new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return d.toDateString(); }
function shareRingsClosed(sets){
  if(!cloudReady() || (settings.shareLevel||0)<1) return false;
  if(settings.consistPostWk===starWeekId() || settings.ringsSharedWk===weekKey()) return false;   // one consistency post a week
  settings.consistPostWk=starWeekId(); settings.ringsSharedWk=weekKey();   // ringsSharedWk: still read by older builds
  const row={ user_id:cloudUser.id, kind:"rings",
    summary:{ name:"Closed all 3 rings this week 🎯", sets:Math.round(sets)||0, mins:0, prs:0, mtot:{}, lvl:1 } };
  if(dbHardened) row.level=1;
  activityInsert(row);
  return true;
}
function activityInsert(row){ (async()=>{ try{ await sb.from("activity").insert(row); }catch(e){} })(); }   // best-effort, never awaited by the save flow
// The friends feed's consistency posts (stars spec §6.5), sent only from action handlers, never from render. Stars
// post a completed constellation or a star milestone (12/26/52/104), never a plain week, and only when signed in,
// sharing at level ≥ 1 and "post completed constellations" is on. One consistency post a week (consistPostWk): a
// star post wins over the closed rings; one that meets an earlier rings post that week waits in stars.postDue for
// the next week. A completion that can't be posted is marked posted, so switching sharing on later never back-posts.
// A completion whose moment starMoment held back (sr.quiet, an overreached week) waits in postDue too, and so does
// everything due for the rest of that week (stars.postHold), so the feed never shows a star the user wasn't shown.
// Returns { star, rings }: what was posted. The caller saves settings. o.rings:false (a setting, the deload button): no rings post.
function consistPost(sr, o){
  const out={ star:false, rings:false }, st=settings.stars, wk=starWeekId();
  const can = cloudReady() && (settings.shareLevel||0)>=1;
  if(st){
    if(sr && sr.quiet) st.postHold=wk;
    const P=new Set(st.posted||[]), live=[];
    if(sr && !sr.silent){ if(sr.constellation) live.push("c:"+sr.constellation.id); if(sr.milestone) live.push("m:"+sr.milestone); }
    const ids=[...new Set([...(st.postDue||[]), ...live])].filter(id=>!P.has(id));
    if(ids.length){
      if(!can || st.on===false || st.post===false){ st.posted=[...P, ...ids]; st.postDue=[]; }
      else if(st.postHold===wk || settings.consistPostWk===wk || settings.ringsSharedWk===weekKey()) st.postDue=ids;
      else {
        // the newest figure names the post; its star count is the count at completion (a deferred post keeps it)
        let at=0; const ends={}; SKY.forEach(f=>{ at+=f.pts.length; ends[f.id]=at; });
        const figs=ids.filter(id=>id[0]==="c").map(id=>SKY.find(f=>"c:"+f.id===id)).filter(Boolean).sort((a,b)=>ends[a.id]-ends[b.id]);
        const fig=figs[figs.length-1], m=Math.max(0, ...ids.filter(id=>id[0]==="m").map(id=>+id.slice(2)));
        const n = fig ? ends[fig.id] : m;
        const summary={ name: fig ? starCopy("feedConst",{name:fig.name, n}) : starCopy("feedMilestone",{n}), stars:n, mins:0, prs:0, mtot:{}, lvl:1 };
        if(fig) summary.cst=fig.id;
        const row={ user_id:cloudUser.id, kind:"stars", summary }; if(dbHardened) row.level=1;
        activityInsert(row);
        st.posted=[...P, ...ids]; st.postDue=[]; settings.consistPostWk=wk; settings.ringsSharedWk=weekKey();
        out.star = live.some(id=>ids.includes(id));   // the toast says "shared" only for what landed just now
        return out;
      }
    }
  }
  if(can && !(o && o.rings===false)){ const r=weekRings(); if(r && r.every(x=>x.val>=x.target)) out.rings=shareRingsClosed(r[1].val); }   // rings post: log handlers only
  return out;
}
// the rings post's toast: after the moment's own toast, so a finish still shows one toast at a time
function ringsSharedToast(cp){ if(!cp || !cp.rings) return;
  const busy=$("toast").classList.contains("show"); setTimeout(()=>toast("All rings closed — shared with your crew! 🎯", true), busy?3000:0); }

// ---- push reminders (signed-in only; a server cron sends the actual push — see PUSH-SETUP.md) ----
function urlB64ToUint8(b64){ const pad="=".repeat((4-b64.length%4)%4); const s=(b64+pad).replace(/-/g,"+").replace(/_/g,"/"); const raw=atob(s); const a=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++) a[i]=raw.charCodeAt(i); return a; }
async function pushSubscribe(){
  if(!cloudReady()){ toast("Sign in first to get reminders."); return false; }
  if(!SUPA.vapidPublic){ toast("Reminders aren’t set up on the server yet."); return false; }
  const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone===true;
  if(!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)){
    toast(standalone ? "Reminders aren’t supported on this browser." : "On iPhone, add Yalla to your Home Screen first — notifications only work from the installed app.");
    return false;
  }
  try{
    if(await Notification.requestPermission()!=="granted"){ toast("Allow notifications to get reminders."); return false; }
    const reg=await swReady(); if(!reg) return false;
    let sub=await reg.pushManager.getSubscription();
    if(!sub) sub=await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:urlB64ToUint8(SUPA.vapidPublic) });
    await sb.from("push_subscriptions").upsert({ user_id:cloudUser.id, subscription:sub.toJSON(), reminders_on:true,
      last_workout_at:new Date(lastWorkoutTs()||Date.now()).toISOString(), updated_at:new Date().toISOString() });
    return true;
  }catch(e){ toast("Couldn’t enable reminders."); return false; }
}
async function pushDisable(){ try{ if(cloudReady()) await sb.from("push_subscriptions").update({ reminders_on:false, updated_at:new Date().toISOString() }).eq("user_id", cloudUser.id); }catch(e){} }
// Ensure a Web Push subscription exists for this device (shared by reminders + every social push,
// incl. messages). opts.prompt=true may ask for permission; opts.forMessages keeps workout reminders
// OFF for a brand-new subscriber who only opted into message pings (an existing preference is never
// flipped). Returns true if a subscription is in place.
async function pushEnsure(opts){
  opts=opts||{};
  if(!cloudReady() || !SUPA.vapidPublic) return false;
  if(!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
  let perm=Notification.permission;
  if(perm==="default" && opts.prompt){ try{ perm=await Notification.requestPermission(); }catch(e){ return false; } }
  if(perm!=="granted") return false;
  try{
    const reg=await swReady(); if(!reg) return false;
    let sub=await reg.pushManager.getSubscription();
    if(!sub) sub=await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:urlB64ToUint8(SUPA.vapidPublic) });
    let exists=false; try{ const { data } = await sb.from("push_subscriptions").select("user_id").eq("user_id",cloudUser.id).maybeSingle(); exists=!!data; }catch(e){}
    const row={ user_id:cloudUser.id, subscription:sub.toJSON(), updated_at:new Date().toISOString() };
    if(!exists) row.reminders_on = opts.forMessages ? false : true;   // don't auto-enable nudges for a DM-only opt-in
    await sb.from("push_subscriptions").upsert(row);
    return true;
  }catch(e){ return false; }
}
// keep the server's "last workout" fresh so the 2-day timer is accurate
async function cloudTouchWorkout(){ try{ if(cloudReady()) await sb.from("push_subscriptions").update({ last_workout_at:new Date().toISOString(), last_reminded_at:null }).eq("user_id", cloudUser.id); }catch(e){} }

// ================= live workout sharing =================
// Broadcaster writes a row to live_sessions (RLS-gated to granted followers); watchers read it over
// Realtime. Going live pushes the granted followers (social-notify kind "live"). Watchers cheer /
// comment into live_reactions, streamed back to the broadcaster. See supabase/LIVE-SHARING.md.
let liveOn=false, _liveTimer=null, _liveLast=0, _liveRecvChan=null, _liveFeedChan=null, _liveFeedT=null, _liveViewChan=null, _liveViewOwner=null, _liveViewers=[], _liveAudienceCustom=false;
const _nameCache={};
function liveAvailable(){ return cloudReady() && dbHardened; }
async function liveName(uid){
  if(_nameCache[uid]) return _nameCache[uid];
  let n="A friend";
  try{ const { data } = await sb.from("profiles").select("display_name").eq("user_id",uid).maybeSingle(); if(data&&data.display_name) n=data.display_name; }catch(e){}
  _nameCache[uid]=n; return n;
}
// snapshot the workout currently on screen into the shape stored in live_sessions.state
function buildLiveState(){
  const groups=[...document.querySelectorAll("#exlist .group")];
  const ex=[], mtot={}; let vol=0, sets=0, top=null, curName="";
  const p=activePlan(), w=freeMode?null:(p&&p.workouts[curWk]);
  const name=freeMode?"Free workout":(w?w.name:"Workout");
  groups.forEach(g=>{
    const nm=g.dataset.ex; if(!nm) return;
    const ssets=[];
    g.querySelectorAll(".setrow").forEach(r=>{ const wel=r.querySelector(".w"), rel=r.querySelector(".r");
      const rv=rel?rel.value.trim():""; if(rv!==""){ ssets.push({ w:wel?wel.value.trim():"", r:rv }); } });
    if(ssets.length){
      curName=nm;
      const v=ssets.reduce((a,s)=>a+setVol(nm,s.w,s.r),0); vol+=v; sets+=ssets.length;
      const nt=topSet(ssets), tw=parseFloat(nt.w)||0, tr=parseInt(nt.r)||0;
      if(!top || tw>top.w) top={ name:nm, w:tw, r:tr };
      muscleFor(nm).forEach((grp,gi)=> mtot[grp]=(mtot[grp]||0)+v*(gi===0?1:0.5));
      ex.push({ name:nm, sets:ssets });
    }
  });
  const totalSets=groups.reduce((a,g)=>a+g.querySelectorAll(".setrow").length,0);
  if(!curName && groups.length) curName=groups[0].dataset.ex||"";
  return { name, exName:curName, doneSets:sets, totalSets, mins:Math.round(tmrElapsed()/60), vol:Math.round(vol), mtot, top, ex };
}
// the single two-people icon shows when either feature is available, and tints by state
function updateSocialWrap(){
  const wrap=$("socialWrap"); if(!wrap) return;
  const live = typeof liveAvailable==="function" && liveAvailable();
  const gym  = typeof gymAvailable==="function"  && gymAvailable();
  wrap.style.display = (live||gym) ? "" : "none";
  const btn=$("socialBtn"); if(btn){ btn.classList.toggle("live", !!liveOn); btn.classList.toggle("gym", !!_gymCode && !liveOn); }
}
function updateLiveRow(){
  const item=$("liveMenuItem"); if(item){ item.style.display = liveAvailable() ? "" : "none"; item.classList.toggle("on", liveOn); }
  const tog=$("liveToggle"); if(tog) tog.checked=liveOn;
  const _lt = liveOn ? "Sharing live" : "Share live";   // the label exists in two places
  [$("liveLbl"), $("livePanelLbl")].forEach(el=>{ if(el) el.textContent=_lt; });
  updateSocialWrap();
  if(liveAvailable() && _liveFollowers===null) loadLivePicks();   // know the audience up front
}
// Inline per-session picker: tick friends to share THIS session with, independently of the start
// toggle. Always-on grantees (Settings → Friends) are shown locked-on — they always see you live.
let _liveFollowers=null;
function toggleLivePick(){
  const box=$("livePanel"); if(!box) return;   // the live panel: broadcast toggle + choose-who
  const open=box.hasAttribute("hidden");
  box.toggleAttribute("hidden", !open);
  if(open && _liveFollowers===null) loadLivePicks();
}
async function loadLivePicks(){
  const box=$("livePick"); if(!box) return;
  box.innerHTML='<span class="levelcap" style="padding:2px 4px;">Loading…</span>';
  let followers=[]; try{ if(cloudReady()){ const { data } = await sb.rpc("my_followers"); followers=data||[]; } }catch(e){}
  _liveFollowers=followers; recordAvatars(followers);
  // mirror the default: everyone's ticked until you narrow it
  if(!_liveAudienceCustom && !_liveViewers.length) _liveViewers = followers.map(u=>u.user_id);
  renderLivePicks();
}
function renderLivePicks(){
  const box=$("livePick"); if(!box || _liveFollowers===null) return;
  if(!_liveFollowers.length){ box.innerHTML='<span class="levelcap" style="padding:2px 4px; line-height:1.4;">No friends yet — add some in Settings → Friends.</span>'; return; }
  box.innerHTML=_liveFollowers.map(u=>{
    const always=!!u.live, sel=_liveViewers.indexOf(u.user_id)>=0;
    const cls = always ? "livechip always" : ("livechip"+(sel?" on":""));
    return '<button type="button" class="'+cls+'" data-uid="'+esc(u.user_id)+'"'+(always?' disabled':'')+'>'+avatarHTML(u.display_name,{size:22,uid:u.user_id})+'<span class="lcname">'+esc(u.display_name||"A lifter")+'</span>'+(always?' ✓':'')+'</button>';
  }).join('');
  box.querySelectorAll('.livechip:not(.always)').forEach(c=> c.onclick=()=>{
    _liveAudienceCustom=true;   // you've taken control of the audience
    const uid=c.dataset.uid, i=_liveViewers.indexOf(uid);
    if(i>=0) _liveViewers.splice(i,1); else _liveViewers.push(uid);
    c.classList.toggle("on", i<0);
    if(liveOn) pushLiveViewers();   // already broadcasting → update who can watch + ping the new picks
  });
}
async function pushLiveViewers(){
  if(!liveOn || !cloudReady()) return;
  try{ await sb.from("live_sessions").update({ viewers:_liveViewers, updated_at:new Date().toISOString() }).eq("user_id",cloudUser.id); }catch(e){}
  notifyLive(_liveViewers);   // the edge function's 10-min mute dedupes anyone already pinged
}
async function goLive(viewers){
  if(!liveAvailable()){ toast("Sign in to share your workout live."); return false; }
  if(Array.isArray(viewers)){ _liveViewers = viewers.filter(Boolean); _liveAudienceCustom=true; }   // else keep the inline tick selection
  // default audience: everyone who follows you, unless you've narrowed it in the picker. Without this,
  // going live with no pre-granted/ticked friends would reach nobody.
  if(!_liveAudienceCustom){
    let fols=_liveFollowers;
    if(fols===null){ try{ const { data } = await sb.rpc("my_followers"); fols=data||[]; }catch(e){ fols=[]; } }
    _liveViewers = (fols||[]).map(u=>u.user_id);
  }
  liveOn=true; updateLiveRow();
  try{ await sb.from("live_sessions").upsert({ user_id:cloudUser.id, active:true, viewers:_liveViewers,
        started_at:new Date().toISOString(), updated_at:new Date().toISOString(), state:buildLiveState() }); }
  catch(e){ liveOn=false; updateLiveRow(); toast("Couldn't go live — is live sharing set up on the server?"); return false; }
  subscribeLiveReactions();
  notifyLive(_liveViewers);   // push the always-on grantees + this session's picked viewers
  toast("You're live — your friends just got a heads-up.", true);
  return true;
}
function liveTick(){
  if(!liveOn || !cloudReady()) return;
  const now=Date.now();
  if(now-_liveLast < 3500){ clearTimeout(_liveTimer); _liveTimer=setTimeout(liveTick, 1500); return; }   // throttle realtime writes
  _liveLast=now;
  try{ sb.from("live_sessions").upsert({ user_id:cloudUser.id, active:true, updated_at:new Date().toISOString(), state:buildLiveState() }); }catch(e){}
}
// navigator.serviceWorker.ready never rejects and never times out — with no registration (http, or a
// registration that failed) it simply hangs forever, leaving every awaiting caller pending.
// $ is getElementById, which returns the FIRST match — a duplicated id silently binds every handler to
// the wrong element and the feature just stops working, with nothing logged. Three had crept in.
function assertUniqueIds(){
  try{
    const seen=new Set(), dup=[];
    document.querySelectorAll("[id]").forEach(el=>{ if(seen.has(el.id)) dup.push(el.id); else seen.add(el.id); });
    if(dup.length) console.warn("[yalla] duplicate element ids:", [...new Set(dup)].join(", "));
  }catch(e){}
}
function swReady(ms){
  try{
    if(!("serviceWorker" in navigator)) return Promise.resolve(null);
    return Promise.race([navigator.serviceWorker.ready, new Promise(r=>setTimeout(()=>r(null), ms||5000))]);
  }catch(e){ return Promise.resolve(null); }
}
async function endLive(silent){
  if(!liveOn) return; liveOn=false; _liveViewers=[]; _liveAudienceCustom=false; clearTimeout(_liveTimer); updateLiveRow(); renderLivePicks();
  // clear the payload, not just the flag: the read policy has no `active` test, so a retained state
  // row stays readable by anyone with follows.live or a seat in the last session's viewers list
  try{ if(cloudReady()) await sb.from("live_sessions").update({ active:false, state:{}, viewers:[], updated_at:new Date().toISOString() }).eq("user_id",cloudUser.id); }catch(e){}
  if(_liveRecvChan){ try{ sb.removeChannel(_liveRecvChan); }catch(e){} _liveRecvChan=null; }
  if(!silent) toast("Live session ended.");
}
async function notifyLive(viewers){ try{ if(sb && sb.functions) await sb.functions.invoke("social-notify",{ body:{ kind:"live", viewers:viewers||[] } }); }catch(e){} }
// broadcaster: surface cheers/comments as they arrive
function subscribeLiveReactions(){
  if(!cloudReady() || _liveRecvChan) return;
  _liveRecvChan = sb.channel("live-mine-"+cloudUser.id)
    .on("postgres_changes",{ event:"INSERT", schema:"public", table:"live_reactions", filter:"owner=eq."+cloudUser.id }, async (p)=>{
      const r=p.new||{}, nm=await liveName(r.actor);
      toast(r.kind==="comment" ? ("💬 "+nm+": "+(r.body||"")) : ("👏 "+nm+" cheered you!"), true);
    }).subscribe();
}
// grant a follower live-watch access (owner-only update on the follows edge)
async function grantLive(uid, on, cb){
  if(!cloudReady()) return;
  try{ await sb.from("follows").update({ live:on }).eq("follower",uid).eq("followee",cloudUser.id); }
  catch(e){ if(cb) cb.checked=!on; toast("Couldn't update — is live sharing set up?"); return; }
  toast(on ? "They can now watch you live." : "Removed their live access.");
}

// ================= train together (gym check-in) =================
// Check in with a short code; friends with an accepted edge on the SAME code (set within the
// server's 4h window) appear here, so people at the same gym find each other. State lives on
// profiles.gym_code / gym_since; see supabase/schema-gym.sql. Feature is off until that's migrated.
let _gymCode=null, _gymBuddies=[], _gymTimer=null;
function gymAvailable(){ return cloudReady() && dbHardened; }
function randGymCode(){ const a="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s=""; for(let i=0;i<4;i++) s+=a[Math.floor(Math.random()*a.length)]; return s; }  // no ambiguous 0/O/1/I
async function loadGymBuddies(){
  if(!gymAvailable() || !_gymCode){ _gymBuddies=[]; return; }
  try{ const { data } = await sb.rpc("gym_buddies"); _gymBuddies=data||[]; recordAvatars(_gymBuddies); }catch(e){ _gymBuddies=[]; }
  updateGymRow();
}
async function gymCheckIn(code){
  code=(code||"").toUpperCase().replace(/\s+/g,"");
  if(!gymAvailable()){ toast("Sign in to train together with friends."); return; }
  if(!code){ toast("Enter a gym code first."); return; }
  try{ const { error } = await sb.rpc("set_gym_checkin",{ p_code:code }); if(error) throw error; }
  catch(e){ toast("Couldn't check in — is train-together set up on the server?"); return; }
  _gymCode=code; const p=$("gymPanel"); if(p) p.hidden=true;
  updateGymRow(); loadGymBuddies(); startGymPoll();
  toast("Checked in to "+code+" — friends here will see you.");
}
async function gymCheckOut(silent){
  const had=_gymCode; _gymCode=null; _gymBuddies=[]; stopGymPoll();
  if(gymAvailable() && had){ try{ await sb.rpc("set_gym_checkin",{ p_code:"" }); }catch(e){} }
  updateGymRow(); if(!silent && had) toast("Checked out.");
}
function startGymPoll(){ stopGymPoll(); if(!_gymCode) return; _gymTimer=setInterval(()=>{ if(document.visibilityState==="visible") loadGymBuddies(); }, 45000); }
function stopGymPoll(){ if(_gymTimer){ clearInterval(_gymTimer); _gymTimer=null; } }
function updateGymRow(){
  const item=$("gymMenuItem"); if(item){ item.style.display = gymAvailable() ? "" : "none"; }
  updateSocialWrap();
  if(!gymAvailable()) return;
  const on=!!_gymCode; if(item) item.classList.toggle("on", on);
  const lbl=$("gymLbl"), faces=$("gymFaces");   // menu label carries the state; the bar icon shows the face-pile
  if(lbl) lbl.textContent = on ? ("Leave "+_gymCode) : "Train together";
  if(faces){
    if(on && _gymBuddies.length){
      faces.innerHTML=_gymBuddies.slice(0,2).map(u=>'<span class="gymface" data-uid="'+esc(u.user_id)+'" data-nm="'+esc(u.display_name||"Friend")+'">'+avatarHTML(u.display_name,{size:18,uid:u.user_id})+'</span>').join('');
      faces.querySelectorAll(".gymface").forEach(el=> bindFriendTap(el, el.dataset.uid, el.dataset.nm));   // tap → profile, long-press → chat
    } else faces.innerHTML="";
  }
}
// restore an active check-in on launch (within the server's 4h window) so the row reflects it
async function gymRestore(){
  if(!gymAvailable()){ updateGymRow(); return; }
  try{ const { data } = await sb.from("profiles").select("gym_code,gym_since").eq("user_id",cloudUser.id).maybeSingle();
    if(data && data.gym_code && data.gym_since && (Date.now()-Date.parse(data.gym_since))<4*3600*1000){ _gymCode=data.gym_code; loadGymBuddies(); startGymPoll(); }
    else _gymCode=null;
  }catch(e){}
  updateGymRow();
}
function teardownGym(){ stopGymPoll(); _gymCode=null; _gymBuddies=[]; updateGymRow(); }

// ---- viewer: live cards in the feed ----
async function renderLiveCards(){
  const strip=$("liveStrip"); if(!strip || !cloudReady()){ if(strip) strip.innerHTML=""; return; }
  let rows=[];
  try{ const { data } = await sb.from("live_sessions").select("user_id,state,updated_at").eq("active",true); rows=data||[]; }
  catch(e){ strip.innerHTML=""; return; }
  // RLS already limits this to friends who granted us access — also drop self + stale sessions (cron closes them later)
  const fresh=rows.filter(r=> r.user_id!==cloudUser.id && (Date.now()-Date.parse(r.updated_at)) < 15*60*1000);
  if(!fresh.length){ strip.innerHTML=""; return; }
  let names={};
  { const ids=fresh.map(r=>r.user_id); let profs=[];
    try{ const { data, error } = await sb.from("profiles").select("user_id,display_name,avatar_color,avatar_emoji,avatar_icon,avatar_style,last_seen").in("user_id",ids); if(error) throw error; profs=data||[]; }
    catch(e){ try{ const { data } = await sb.from("profiles").select("user_id,display_name").in("user_id",ids); profs=data||[]; }catch(e2){} }
    profs.forEach(p=>{ names[p.user_id]=p.display_name; _nameCache[p.user_id]=p.display_name; }); recordAvatars(profs);
  }
  strip.innerHTML='<div class="ed-label">Live now</div>';
  fresh.forEach(r=>{
    const s=r.state||{}, who=names[r.user_id]||"A friend";
    const card=document.createElement("div"); card.className="livecard";
    card.innerHTML=avatarHTML(who,{size:44,live:true,uid:r.user_id})+'<div style="flex:1; min-width:0;"><div style="font-weight:700;">'+esc(who)+' is training live</div>'
      +'<div class="levelcap" style="margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">'+esc(s.name||"Workout")+(s.exName?' · '+esc(s.exName):'')+' · '+(parseInt(s.doneSets)||0)+' sets</div></div><span class="livego">Watch<span class="ovchev lnkchev">›</span></span>';
    card.onclick=()=>openLiveView(r.user_id, who);
    strip.appendChild(card);
  });
}
function subscribeLiveFeed(){
  if(!cloudReady() || _liveFeedChan) return;
  _liveFeedChan = sb.channel("live-feed")
    .on("postgres_changes",{ event:"*", schema:"public", table:"live_sessions" }, ()=>{ clearTimeout(_liveFeedT); _liveFeedT=setTimeout(()=>{ renderLiveCards(); renderPresenceRail(); }, 400); })
    .subscribe();
}
// the live-view sheet: a friend's session in real time + cheer/comment
async function openLiveView(ownerId, who){
  if(!cloudReady() || !ownerId) return;
  _liveViewOwner=ownerId;
  who = who || await liveName(ownerId);
  $("liveWho").textContent = who+" — live";
  $("liveBody").innerHTML='<div id="liveStats"><div class="levelcap">Connecting…</div></div>'
    +'<div class="feedbar" id="liveActions" style="margin-top:12px; display:none;"><button class="cheerbtn" id="liveCheer">'+ICON.flame+'<span class="cheerc">Cheer</span></button></div>'
    +'<div id="liveReactions" class="commlist" style="margin-top:8px;"></div>'
    +'<div class="commadd" id="liveCommAdd" style="display:none;"><input class="comminput" id="liveCommInput" placeholder="Say something nice…" maxlength="240"><button class="btn sm" id="liveCommSend">Send</button></div>';
  openSheet("Live");
  $("liveCheer").onclick=()=>sendLiveReaction("cheer");
  $("liveCommSend").onclick=()=>{ const inp=$("liveCommInput"), v=(inp.value||"").trim(); if(!v) return; inp.value=""; sendLiveReaction("comment", v); };
  let st=null, active=true;
  try{ const { data } = await sb.from("live_sessions").select("state,active").eq("user_id",ownerId).maybeSingle(); if(data){ st=data.state; active=data.active!==false; } }catch(e){}
  if(!st){ $("liveStats").innerHTML='<div class="levelcap">This live session isn\'t available right now.</div>'; return; }
  renderLiveStats(st, active, who);
  loadLiveReactions(ownerId);
  if(_liveViewChan){ try{ sb.removeChannel(_liveViewChan); }catch(e){} }
  _liveViewChan = sb.channel("live-view-"+ownerId)
    .on("postgres_changes",{ event:"*", schema:"public", table:"live_sessions", filter:"user_id=eq."+ownerId }, (p)=>{ const row=p.new||{}; renderLiveStats(row.state||st, row.active!==false, who); })
    .on("postgres_changes",{ event:"INSERT", schema:"public", table:"live_reactions", filter:"owner=eq."+ownerId }, ()=> loadLiveReactions(ownerId))
    .subscribe();
}
function renderLiveStats(s, active, who){
  const box=$("liveStats"); if(!box) return; s=s||{};
  const acts=$("liveActions"), add=$("liveCommAdd");
  if(!active){
    box.innerHTML='<div class="ovbig">'+esc(who||"They")+' finished 🎉</div><p class="levelcap" style="margin-top:6px;">This live session ended — their workout is in the feed below.</p>';
    if(acts) acts.style.display="none"; if(add) add.style.display="none"; return;
  }
  if(acts) acts.style.display=""; if(add) add.style.display="";
  const chips=[["Exercise", s.exName||"—"],["Sets",(s.doneSets||0)+(s.totalSets?"/"+s.totalSets:"")],["Volume", s.vol?fmtKg(s.vol):"—"],["Time",(s.mins||0)+" min"]];
  let h='<div class="ovbig">'+esc(s.name||"Workout")+'</div>';
  h+='<div style="text-align:center; margin:12px 0 2px;"><canvas id="liveRadar" width="320" height="320" style="width:170px;height:170px;"></canvas></div>';
  h+='<div class="row" style="gap:8px; margin:10px 0;">'+chips.map(c=>'<div style="flex:1; background:var(--row); border-radius:14px; padding:10px 4px; text-align:center;"><div style="font-weight:700; font-size:var(--t-lg);">'+esc(c[1])+'</div><div class="levelcap" style="margin-top:2px;">'+esc(c[0])+'</div></div>').join('')+'</div>';
  if(s.ex && s.ex.length){
    h+='<div class="ed-label">So far</div>'+s.ex.map(e=>{ const txt=(e.sets||[]).map(x=> (x.w!=null&&x.w!=="")? x.w+"kg×"+(x.r||0) : (x.r||0)+" reps").join(" · ");
      return '<div style="padding:8px 4px; border-bottom:.5px solid var(--line);"><div style="font-weight:600;">'+esc(e.name)+'</div><div class="levelcap" style="margin-top:2px;">'+esc(txt)+'</div></div>'; }).join('');
  }
  box.innerHTML=h; const cv=$("liveRadar"); if(cv) miniRadar(cv, s.mtot||{});
}
async function sendLiveReaction(kind, body){
  if(!cloudReady() || !_liveViewOwner) return;
  try{ await sb.from("live_reactions").insert({ owner:_liveViewOwner, actor:cloudUser.id, kind, body: kind==="comment"?body:null }); }
  catch(e){ toast("Couldn't send — are you allowed to watch this session?"); return; }
  if(kind==="cheer") toast("Cheer sent 👏");
  loadLiveReactions(_liveViewOwner);
}
async function loadLiveReactions(ownerId){
  const box=$("liveReactions"); if(!box || !ownerId) return;
  let rows=[];
  try{ const { data } = await sb.from("live_reactions").select("actor,kind,body,created_at").eq("owner",ownerId).order("created_at",{ascending:true}).limit(60); rows=data||[]; }catch(e){ return; }
  let names={};
  try{ const ids=[...new Set(rows.map(r=>r.actor))]; if(ids.length){ const { data } = await sb.from("profiles").select("user_id,display_name").in("user_id",ids); (data||[]).forEach(p=>names[p.user_id]=p.display_name); } }catch(e){}
  box.innerHTML = rows.map(r=>{ const nm=r.actor===cloudUser.id?"You":(names[r.actor]||"Friend");
    return '<div class="commrow">'+(r.kind==="cheer" ? ('👏 <b>'+esc(nm)+'</b> cheered') : ('<b>'+esc(nm)+'</b> '+esc(r.body||"")))+'</div>'; }).join('');
}
function teardownLive(){
  liveOn=false; clearTimeout(_liveTimer);
  [_liveRecvChan,_liveFeedChan,_liveViewChan].forEach(ch=>{ if(ch){ try{ sb && sb.removeChannel(ch); }catch(e){} } });
  _liveRecvChan=_liveFeedChan=_liveViewChan=_liveViewOwner=null;
  updateLiveRow();
}
// ================= end-to-end encrypted direct messages =================
// 1-on-1 only. Plaintext never leaves the device; Supabase stores ciphertext + IVs + public keys.
// Crypto: ECDH P-256 identity keys → static shared secret → HKDF-SHA256 per message → AES-256-GCM.
// Private key lives in IndexedDB (device-local) + an optional passphrase-wrapped cloud backup.
// Full design + tradeoffs: supabase/MESSAGING.md. Schema: supabase/schema-messages.sql.
const E2E_DB="yalla-e2e", E2E_STORE="keys", E2E_REC="idkey";
let _e2eKeys=null;                 // { priv, pub, jwk, pubB64 } once loaded/generated
const _e2ePubCache={};             // uid -> friend's public CryptoKey
const _e2eSecretCache={};          // uid -> raw ECDH shared bits (ArrayBuffer)
let _e2eNeedsRestore=false;        // a cloud backup exists but this device has no key yet
let _msgChan=null, _msgThreadChan=null, _msgThreadUid=null, _msgUnread=0;

// --- tiny IndexedDB store for the identity private key (never synced, never localStorage) ---
function _e2eOpen(){
  return new Promise((res,rej)=>{ let r; try{ r=indexedDB.open(E2E_DB,1); }catch(e){ return rej(e); }
    r.onupgradeneeded=()=>{ try{ r.result.createObjectStore(E2E_STORE); }catch(e){} };
    r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
}
async function _e2eIdbGet(k){ const db=await _e2eOpen(); return new Promise((res,rej)=>{ const rq=db.transaction(E2E_STORE,"readonly").objectStore(E2E_STORE).get(k); rq.onsuccess=()=>res(rq.result); rq.onerror=()=>rej(rq.error); }); }
async function _e2eIdbSet(k,v){ const db=await _e2eOpen(); return new Promise((res,rej)=>{ const rq=db.transaction(E2E_STORE,"readwrite").objectStore(E2E_STORE).put(v,k); rq.onsuccess=()=>res(); rq.onerror=()=>rej(rq.error); }); }

// load the device identity keypair, generating + persisting one on first use
async function e2eGetKeys(){
  if(_e2eKeys) return _e2eKeys;
  let rec=null; try{ rec=await _e2eIdbGet(E2E_REC); }catch(e){}
  let jwk = rec ? (rec.jwk || rec) : null;          // {jwk,uid} envelope, or a legacy bare JWK
  if(jwk && !(rec && rec.jwk) && cloudReady()){      // migrate a legacy record in place, stamping its owner
    try{ await _e2eIdbSet(E2E_REC, {jwk, uid:cloudUser.id}); }catch(e){}
  }
  if(jwk){
    try{
      const priv=await crypto.subtle.importKey("jwk",jwk,{name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
      const pub=await crypto.subtle.importKey("jwk",{crv:jwk.crv,kty:jwk.kty,x:jwk.x,y:jwk.y,ext:true},{name:"ECDH",namedCurve:"P-256"},true,[]);
      _e2eKeys={priv,pub,jwk}; return _e2eKeys;
    }catch(e){ jwk=null; }
  }
  const kp=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
  const privJwk=await crypto.subtle.exportKey("jwk",kp.privateKey);
  await _e2eIdbSet(E2E_REC, {jwk:privJwk, uid: cloudReady()?cloudUser.id:null});
  _e2eKeys={priv:kp.privateKey,pub:kp.publicKey,jwk:privJwk};
  return _e2eKeys;
}
async function e2ePublicB64(){ const k=await e2eGetKeys(); if(!k.pubB64) k.pubB64=bufToB64(await crypto.subtle.exportKey("raw",k.pub)); return k.pubB64; }
// publish my public key so friends can encrypt to me (upsert only when it changed)
async function e2ePublish(){
  try{ const pub=await e2ePublicB64();
    let cur=null; try{ const { data } = await sb.from("e2e_keys").select("public_key").eq("user_id",cloudUser.id).maybeSingle(); cur=data&&data.public_key; }catch(e){}
    if(cur!==pub) await sb.from("e2e_keys").upsert({ user_id:cloudUser.id, public_key:pub, updated_at:new Date().toISOString() });
  }catch(e){}
}
// per-friend keys → shared secret → per-message AES key (HKDF with the message's own salt)
async function e2eFriendPub(uid){
  if(_e2ePubCache[uid]) return _e2ePubCache[uid];
  let b64=null; try{ const { data } = await sb.from("e2e_keys").select("public_key").eq("user_id",uid).maybeSingle(); b64=data&&data.public_key; }catch(e){}
  if(!b64) return null;
  try{ const key=await crypto.subtle.importKey("raw",b64ToBuf(b64),{name:"ECDH",namedCurve:"P-256"},false,[]); _e2ePubCache[uid]=key; return key; }catch(e){ return null; }
}
async function e2eShared(uid){
  if(_e2eSecretCache[uid]) return _e2eSecretCache[uid];
  const keys=await e2eGetKeys(), pub=await e2eFriendPub(uid); if(!pub) return null;
  const bits=await crypto.subtle.deriveBits({name:"ECDH",public:pub},keys.priv,256);
  _e2eSecretCache[uid]=bits; return bits;
}
async function e2eMsgKey(uid,salt){
  const bits=await e2eShared(uid); if(!bits) return null;
  const hk=await crypto.subtle.importKey("raw",bits,"HKDF",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt,info:new TextEncoder().encode("yalla-dm-v1")},hk,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function e2eEncrypt(uid,text){
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await e2eMsgKey(uid,salt); if(!key) return null;
  const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(text));
  return { ciphertext:bufToB64(ct), iv:bufToB64(iv), salt:bufToB64(salt) };
}
async function e2eDecrypt(uid,row){   // returns null if undecryptable (key rotated / not ours)
  try{ const key=await e2eMsgKey(uid,b64ToBuf(row.salt)); if(!key) return null;
    const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64ToBuf(row.iv)},key,b64ToBuf(row.ciphertext));
    return new TextDecoder().decode(pt);
  }catch(e){ return null; }
}

// --- optional passphrase-wrapped backup of the private key (so a new device keeps history) ---
async function e2eBackupExists(){ if(!cloudReady()) return false; try{ const { data } = await sb.from("key_backups").select("user_id").eq("user_id",cloudUser.id).maybeSingle(); return !!data; }catch(e){ return false; } }
async function e2eBackup(pass){
  if(!cloudReady() || !pass) return false;
  try{ const keys=await e2eGetKeys();
    const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await deriveKey(pass,salt,PBKDF2_ITERS), ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify(keys.jwk)));
    await sb.from("key_backups").upsert({ user_id:cloudUser.id, salt:bufToB64(salt), iv:bufToB64(iv), wrapped:bufToB64(ct), iterations:PBKDF2_ITERS, updated_at:new Date().toISOString() });
    return true;
  }catch(e){ return false; }
}
async function e2eRestore(pass){
  if(!cloudReady() || !pass) return false;
  let row=null;
  try{ const { data } = await sb.from("key_backups").select("salt,iv,wrapped,iterations").eq("user_id",cloudUser.id).maybeSingle(); row=data; }
  catch(e){ try{ const { data } = await sb.from("key_backups").select("salt,iv,wrapped").eq("user_id",cloudUser.id).maybeSingle(); row=data; }catch(e2){} }
  if(!row) return false;
  try{
    const key=await deriveKey(pass,b64ToBuf(row.salt),row.iterations||PBKDF2_LEGACY);
    const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64ToBuf(row.iv)},key,b64ToBuf(row.wrapped));
    const jwk=JSON.parse(new TextDecoder().decode(pt));
    await crypto.subtle.importKey("jwk",jwk,{name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);   // validate
    await _e2eIdbSet(E2E_REC, {jwk, uid: cloudReady()?cloudUser.id:null});   // restored key belongs to this account
    _e2eKeys=null; _e2eNeedsRestore=false;
    for(const k in _e2eSecretCache) delete _e2eSecretCache[k];
    await e2eGetKeys(); await e2ePublish();
    return true;
  }catch(e){ return false; }   // wrong passphrase / corrupt
}

// --- transport + state ---
async function e2eInit(){
  if(!cloudReady()) return;
  let rec=null; try{ rec=await _e2eIdbGet(E2E_REC); }catch(e){}
  // records written before this change are a bare JWK with no owner — treat those as mine (there was
  // only ever one account per device then), and stamp the owner on the way past.
  const recUid = (rec && rec.uid) ? rec.uid : null;
  const jwk = rec ? (rec.jwk || rec) : null;
  if(jwk && recUid && recUid!==cloudUser.id){
    // another account's key is sitting here. Do NOT publish it, and do NOT delete it — without a
    // passphrase backup, deleting it would destroy that account's own message history on its own device.
    _e2eKeys=null;
    _e2eNeedsRestore = await e2eBackupExists() === true;
    subscribeMessages(); refreshUnread(); return;
  }
  if(jwk){ try{ await e2eGetKeys(); await e2ePublish(); }catch(e){} _e2eNeedsRestore=false; }
  else if(await e2eBackupExists()){ _e2eNeedsRestore=true; }   // defer: let the user restore before we mint a new key
  else { try{ await e2eGetKeys(); await e2ePublish(); }catch(e){} }   // brand-new user → fresh key
  subscribeMessages();
  refreshUnread();
  // If notifications are already permitted, make sure a push subscription exists so the user gets
  // message pings (they may have a key but never have toggled reminders). Silent — never prompts.
  try{ if(window.Notification && Notification.permission==="granted") pushEnsure({ forMessages:true }); }catch(e){}
}
function subscribeMessages(){
  if(!cloudReady() || _msgChan) return;
  _msgChan=sb.channel("dm-"+cloudUser.id)
    .on("postgres_changes",{ event:"INSERT", schema:"public", table:"direct_messages", filter:"recipient=eq."+cloudUser.id }, async (p)=>{
      const r=p.new||{};
      const sheetOpen=$("sheetMessages")&&$("sheetMessages").classList.contains("show");
      if(_msgThreadUid && r.sender===_msgThreadUid){ await renderThread(_msgThreadUid); markRead(_msgThreadUid); return; }
      _msgUnread++; setMsgBadge(_msgUnread);
      if(sheetOpen && !_msgThreadUid){ renderConversations(); }
      else { const nm=await liveName(r.sender), txt=await e2eDecrypt(r.sender,r); showMsgNotif(r.sender, nm, txt||"sent you a message"); }
    }).subscribe();
}
// sleek in-app banner for an incoming message — avatar + name + preview, tap to open the chat
let _notifT=null;
function showMsgNotif(uid, name, text){
  const n=$("msgNotif"); if(!n) return;
  n.innerHTML=avatarHTML(name,{size:40,uid:uid})+'<div class="notif-main"><div class="notif-nm">'+esc(name||"Friend")+'</div><div class="notif-tx">'+esc(text||"")+'</div></div>';
  n.onclick=()=>{ hideMsgNotif(); openChat(uid, name); };
  n.classList.add("show"); haptic(10);
  clearTimeout(_notifT); _notifT=setTimeout(hideMsgNotif, 4200);
}
function hideMsgNotif(){ const n=$("msgNotif"); if(n) n.classList.remove("show"); clearTimeout(_notifT); }
function teardownMessages(){
  [_msgChan,_msgThreadChan].forEach(ch=>{ if(ch){ try{ sb&&sb.removeChannel(ch); }catch(e){} } });
  _msgChan=_msgThreadChan=_msgThreadUid=null; _e2eKeys=null; _e2eNeedsRestore=false;
  for(const k in _e2ePubCache) delete _e2ePubCache[k];
  for(const k in _e2eSecretCache) delete _e2eSecretCache[k];
  _msgUnread=0; setMsgBadge(0);
}
function setMsgBadge(n){
  const b=$("msgRailBadge"); if(b){ b.textContent=n>9?"9+":String(n); b.style.display=n>0?"":"none"; }
  const ic=$("ovMessages"); if(ic) ic.classList.toggle("has-unread", n>0);   // a hook for unread styling; the count badge is the cue today
}
async function refreshUnread(){
  if(!cloudReady()){ setMsgBadge(0); return; }
  try{ const { count } = await sb.from("direct_messages").select("id",{count:"exact",head:true}).eq("recipient",cloudUser.id).is("read_at",null); _msgUnread=count||0; }
  catch(e){ _msgUnread=0; }
  setMsgBadge(_msgUnread);
}
async function sendMessage(uid,text){
  text=(text||"").trim(); if(!text || !cloudReady()) return false;
  if(text.length>4000) text=text.slice(0,4000);
  const enc=await e2eEncrypt(uid,text);
  if(!enc){ toast("Can't encrypt yet — your friend hasn't opened messaging."); return false; }
  try{ await sb.from("direct_messages").insert({ sender:cloudUser.id, recipient:uid, ciphertext:enc.ciphertext, iv:enc.iv, salt:enc.salt }); }
  catch(e){ toast("Couldn't send — are you still friends?"); return false; }
  notifyMessage(uid);   // best-effort push to the recipient (generic — the body stays E2E)
  return true;
}
// best-effort push to the recipient (social-notify "message" kind). Generic body only — the server
// can't see the plaintext, so the notification never carries message content. No-op if not deployed.
async function notifyMessage(uid){ try{ if(sb && sb.functions && uid) await sb.functions.invoke("social-notify",{ body:{ kind:"message", target:uid } }); }catch(e){} }
async function loadThread(uid){
  if(!cloudReady()) return [];
  const filt="and(sender.eq."+cloudUser.id+",recipient.eq."+uid+"),and(sender.eq."+uid+",recipient.eq."+cloudUser.id+")";
  let rows=[];
  // edited_at may not exist yet (migration is a separate step) — degrade to the core columns if so,
  // so loading never silently fails and messages don't vanish.
  try{ const { data, error } = await sb.from("direct_messages").select("id,sender,recipient,ciphertext,iv,salt,created_at,read_at,edited_at").or(filt).order("created_at",{ascending:true}).limit(500);
    if(error) throw error; rows=data||[]; }
  catch(e){ try{ const { data } = await sb.from("direct_messages").select("id,sender,recipient,ciphertext,iv,salt,created_at,read_at").or(filt).order("created_at",{ascending:true}).limit(500); rows=data||[]; }catch(e2){} }
  const out=[];
  for(const r of rows){ const other=r.sender===cloudUser.id?r.recipient:r.sender;
    out.push({ id:r.id, mine:r.sender===cloudUser.id, text:await e2eDecrypt(other,r), at:r.created_at, read:!!r.read_at, edited:!!r.edited_at }); }
  return out;
}
async function loadConversations(){
  if(!cloudReady()) return [];
  let rows=[];
  try{ const { data } = await sb.from("direct_messages").select("id,sender,recipient,ciphertext,iv,salt,created_at,read_at")
      .or("sender.eq."+cloudUser.id+",recipient.eq."+cloudUser.id).order("created_at",{ascending:false}).limit(400); rows=data||[]; }catch(e){}
  const byUid={};
  for(const r of rows){ const other=r.sender===cloudUser.id?r.recipient:r.sender;
    if(!byUid[other]) byUid[other]={ uid:other, last:r, unread:0 };
    if(r.recipient===cloudUser.id && !r.read_at) byUid[other].unread++;
  }
  const list=Object.values(byUid);   // already recency-ordered (rows were desc)
  const ids=list.map(c=>c.uid);
  if(ids.length){ try{ const { data } = await sb.from("profiles").select("user_id,display_name,avatar_color,avatar_emoji,avatar_icon,avatar_style,last_seen").in("user_id",ids); recordAvatars(data);
    (data||[]).forEach(p=>{ _nameCache[p.user_id]=p.display_name; const c=list.find(x=>x.uid===p.user_id); if(c){ c.name=p.display_name; c.last_seen=p.last_seen; } }); }catch(e){} }
  for(const c of list) c.preview=await e2eDecrypt(c.uid,c.last);
  return list;
}
async function markRead(uid){
  if(!cloudReady()) return;
  // Via an RPC, not a direct UPDATE. The old "mark read dm" policy granted UPDATE on the whole ROW —
  // Postgres RLS has no column scope — so a recipient could rewrite the sender's ciphertext, and since
  // both parties hold the same static ECDH secret the GCM tag proved nothing. The policy is dropped;
  // dm_mark_read is a security-definer function that can only ever touch read_at.
  try{ const { error } = await sb.rpc("dm_mark_read", { p_sender: uid }); if(error) throw error; }
  catch(e){ /* read receipts are cosmetic — never block opening a thread */ }
  refreshUnread();
}

// --- messaging UI (a single sheet that swaps between the conversation list and an open thread) ---
// open a 1-on-1 chat directly (tapped a friend's avatar, or a "new message" push ?dm=senderId)
async function openChat(uid, name){
  if(!cloudReady() || !dbHardened || !uid){ toast("Sign in to message your friends."); return; }
  openSheet("Messages");
  if(_e2eNeedsRestore){ renderRestoreGate(); return; }
  try{ await e2eGetKeys(); }catch(e){}
  openThread(uid, name || await liveName(uid));
}
function openDMFromLink(uid){ return openChat(uid); }   // push deep-link entry
// friend gesture: short tap → their profile (activity log), long-press → chat. Skips taps that land
// on an action button (Remove/Follow). Used on friend rows + avatars.
function bindFriendTap(el, uid, name){
  let timer=null, fired=false, armed=false, dx=0, dy=0;
  el.addEventListener("pointerdown", e=>{
    if(e.target.closest(".factions, button, input, label")){ armed=false; return; }
    armed=true; fired=false; dx=e.clientX; dy=e.clientY;
    clearTimeout(timer); timer=setTimeout(()=>{ fired=true; haptic(10); openChat(uid, name); }, 320);
  });
  el.addEventListener("pointermove", e=>{ if(armed && (Math.abs(e.clientX-dx)>10 || Math.abs(e.clientY-dy)>10)) clearTimeout(timer); });
  el.addEventListener("pointercancel", ()=>{ clearTimeout(timer); armed=false; });
  el.addEventListener("pointerup", ()=>{ clearTimeout(timer); if(!armed) return; armed=false; if(fired) return; openProfile(uid, name); });
}
async function openMessages(){
  if(!cloudReady() || !dbHardened){ toast("Sign in to message your friends."); return; }
  _msgThreadUid=null;
  if(_msgThreadChan){ try{ sb.removeChannel(_msgThreadChan); }catch(e){} _msgThreadChan=null; }
  openSheet("Messages");
  if(_e2eNeedsRestore){ renderRestoreGate(); return; }
  try{ await e2eGetKeys(); }catch(e){}
  renderConversations();
}
function renderRestoreGate(){
  const b=$("msgBody"); if(!b) return;
  $("msgTitle").textContent="Messages"; $("msgBack").style.display="none";
  b.innerHTML='<div class="msg-empty"><div class="msg-empty-ic">'+ICON.lock+'</div>'
    +'<p>Your encrypted messages are locked on this device. Enter your message passphrase to unlock your history.</p>'
    +'<input class="comminput" id="msgRestorePass" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Message passphrase" style="margin:12px 0; width:100%;">'
    +'<button class="btn wide" id="msgRestoreBtn">Unlock my messages</button>'
    +'<button class="btn tinted wide" id="msgFreshBtn" style="margin-top:8px;">Start fresh on this device</button>'
    +'<p class="levelcap" style="margin-top:12px; line-height:1.45;">Starting fresh makes a new key — older messages stay locked, and friends will message your new key from now on.</p></div>';
  $("msgRestoreBtn").onclick=async()=>{ const v=$("msgRestorePass").value||""; if(!v) return; const ok=await e2eRestore(v);
    if(ok){ toast("Messages unlocked"); renderConversations(); } else toast("Wrong passphrase — try again."); };
  $("msgFreshBtn").onclick=async()=>{ if(!confirm("Start fresh? Older messages will stay locked on this device.")) return;
    _e2eNeedsRestore=false; try{ await e2eGetKeys(); await e2ePublish(); }catch(e){} renderConversations(); };
}
async function renderConversations(){
  _msgThreadUid=null; closeReactUI();
  if(_msgThreadChan){ try{ sb.removeChannel(_msgThreadChan); }catch(e){} _msgThreadChan=null; }
  const ttl=$("msgTitle"); ttl.textContent="Messages"; ttl.classList.remove("tappable"); ttl.onclick=null; $("msgBack").style.display="none";
  const b=$("msgBody"); if(!b) return;
  b.innerHTML='<div class="levelcap" style="margin:10px 0;">Loading…</div>';
  const convos=await loadConversations();
  let friends=[]; try{ const { data } = await sb.rpc("my_following"); friends=(data||[]).filter(u=>u.status==="accepted"); recordAvatars(friends); }catch(e){}
  const have=new Set(convos.map(c=>c.uid));
  const fresh=friends.filter(f=>!have.has(f.user_id));
  let h="";
  if(convos.length){
    h+=convos.map(c=>{ const nm=c.name||_nameCache[c.uid]||"Friend";
      const locked=c.preview==null, prevTxt=locked?"can't decrypt":((c.last.sender===cloudUser.id?"You: ":"")+c.preview);
      const prevHTML=(locked?ICON.lock+" ":"")+esc(prevTxt.length>56?prevTxt.slice(0,56)+"…":prevTxt);
      return '<div class="msg-convo" data-uid="'+esc(c.uid)+'" data-nm="'+esc(nm)+'">'+statusAvatar(nm,{size:46,uid:c.uid},isOnline(c.last_seen))
        +'<div class="msg-convo-main"><div class="msg-convo-top"><span class="msg-convo-nm">'+esc(nm)+'</span><span class="msg-convo-time">'+esc(agoStr(Date.parse(c.last.created_at)))+'</span></div>'
        +'<div class="msg-convo-prev'+(c.unread?' unread':'')+'">'+prevHTML+'</div></div>'
        +(c.unread?'<span class="msg-dot"></span>':'')+'</div>'; }).join('');
  }
  if(fresh.length){
    h+='<div class="ed-label">Start a chat</div>'+fresh.map(f=>{ const nm=f.display_name||"Friend";
      return '<div class="msg-convo" data-uid="'+esc(f.user_id)+'" data-nm="'+esc(nm)+'">'+statusAvatar(nm,{size:46,uid:f.user_id},isOnline(f.last_seen))
        +'<div class="msg-convo-main"><div class="msg-convo-nm">'+esc(nm)+'</div><div class="msg-convo-prev">Tap to message</div></div></div>'; }).join('');
  }
  if(!convos.length && !fresh.length){ h='<div class="msg-empty"><div class="msg-empty-ic">'+ICON.chat+'</div><p>No friends to message yet. Add friends in the Friends hub, then come back.</p></div>'; }
  // A single, dismissible nudge at the top — notifications first, otherwise a one-time offer to back up
  // the key. Backup stays permanently reachable from the Friends hub, so dismissing loses nothing.
  const canNotif = !!(window.Notification && SUPA.vapidPublic && ("PushManager" in window));
  let banner="";
  if(canNotif && Notification.permission==="default" && !settings.msgNotifDismissed){
    banner='<div class="msg-notif" id="msgNotifBanner"><span>'+ICON.bell+' Get a ping when a friend messages you?</span>'
      +'<span class="msg-notif-act"><button class="btn sm" id="msgNotifOn">Turn on</button><button class="msg-notif-x" id="msgNotifNo" aria-label="Not now">×</button></span></div>';
  } else if(!settings.msgBackupDismissed && !(await e2eBackupExists())){
    banner='<div class="msg-notif" id="msgBackupBanner"><span>'+ICON.lock+' Back up your message key to keep history on new devices</span>'
      +'<span class="msg-notif-act"><button class="btn sm" id="msgBackupOn">Back up</button><button class="msg-notif-x" id="msgBackupNo" aria-label="Not now">×</button></span></div>';
  }
  b.innerHTML=banner+h;
  b.querySelectorAll(".msg-convo[data-uid]").forEach(el=> el.onclick=()=>openThread(el.dataset.uid, el.dataset.nm));
  const non=$("msgNotifOn"); if(non) non.onclick=async()=>{ const ok=await pushEnsure({ prompt:true, forMessages:true });
    toast(ok?"Notifications on — we'll ping you about new messages.":"Couldn't turn on notifications."); renderConversations(); };
  const nno=$("msgNotifNo"); if(nno) nno.onclick=async()=>{ settings.msgNotifDismissed=true; await sset("settings",settings); const el=$("msgNotifBanner"); if(el) el.remove(); };
  const bon=$("msgBackupOn"); if(bon) bon.onclick=promptBackup;
  const bno=$("msgBackupNo"); if(bno) bno.onclick=async()=>{ settings.msgBackupDismissed=true; await sset("settings",settings); const el=$("msgBackupBanner"); if(el) el.remove(); };
}
async function promptBackup(){
  const p=await askPassphrase({
    title:"Back up your message key",
    note:"On a new device you'll enter this to unlock your message history. Forget it with no other device signed in and that history is gone for good \u2014 so let your password manager save it.",
    action:"Back up"
  });
  if(!p) return;
  const ok=await e2eBackup(p);
  toast(ok?"Message key backed up":"Couldn't back up — is messaging set up on the server?");
  if(ok) renderConversations();
}
async function openThread(uid,name){
  if(!uid) return;
  _msgThreadUid=uid; name=name||_nameCache[uid]||"Friend";
  const ttl=$("msgTitle"); ttl.textContent=name; ttl.classList.add("tappable"); ttl.onclick=()=>openProfile(uid, name);   // name → their profile (workouts, live, remove)
  $("msgBack").style.display="";
  const b=$("msgBody");
  _editingMid=null;
  b.innerHTML='<div class="msg-thread" id="msgThread"></div>'   // no "Loading…" flash; the thread fades in when ready
    +'<div class="msg-compose"><input class="comminput" id="msgInput" placeholder="Message…" maxlength="4000"><button class="btn sm" id="msgSend">Send</button></div>';
  const send=()=>{ const inp=$("msgInput"), v=(inp.value||"").trim(); if(!v) return;
    if(_editingMid){ const mid=_editingMid; cancelEdit(); editMessage(mid, uid, v).then(ok=>{ if(ok) renderThread(uid); }); }
    else { inp.value=""; haptic(8); sendMessage(uid,v).then(ok=>{ if(ok) renderThread(uid); }); } };
  $("msgSend").onclick=send;
  $("msgInput").addEventListener("keydown",e=>{ if(e.key==="Enter" && !e.shiftKey){ e.preventDefault(); send(); } });
  const fpub=await e2eFriendPub(uid);
  if(!fpub){ $("msgThread").innerHTML='<div class="msg-empty"><div class="msg-empty-ic">'+ICON.key+'</div><p>'+esc(name)+" hasn't opened messaging yet, so there's no key to encrypt to. Once they open Messages once, you can chat.</p></div>"; return; }
  await renderThread(uid);
  markRead(uid);
  coach("dmThread","Long-press a message to react, edit or delete · double-tap to ❤️.");   // one-time hint
  // live updates from this friend (RLS only delivers rows we share): their reactions, and their
  // edits/deletes/sends to the thread.
  if(_msgThreadChan){ try{ sb.removeChannel(_msgThreadChan); }catch(e){} }
  _msgThreadChan=sb.channel("dm-thread-"+uid)
    .on("postgres_changes",{ event:"*", schema:"public", table:"dm_reactions", filter:"actor=eq."+uid }, ()=> refreshThreadReactions(uid))
    .on("postgres_changes",{ event:"*", schema:"public", table:"direct_messages", filter:"sender=eq."+uid }, ()=>{ if(_msgThreadUid===uid){ renderThread(uid); markRead(uid); } })
    .subscribe();
}
let _threadReactions={}, _threadMids=[], _threadMsgs={};
const QUICK_REACT=["👍","❤️","😂","😮","😢","🙏"];
function haptic(ms){
  try{ if(navigator.vibrate){ navigator.vibrate(ms||8); return; } }catch(_){}
  // iOS best-effort: toggling an <input switch> buzzes (only in a gesture context). Toggling it also focuses it, which
  // used to steal the keyboard from the set field being tapped (a PR buzz fires as you leave the last field), so while
  // a field has or is getting the keyboard, buzz once the focus has landed and hand it straight back.
  const l=document.getElementById("hapticL"); if(!l) return;
  const a=document.activeElement, typing = a && (a.matches("input,textarea,select") || (a===document.body && document.body.classList.contains("kb")));
  if(!typing){ try{ l.click(); }catch(_){} return; }
  setTimeout(()=>{ const f=document.activeElement; try{ l.click(); }catch(_){} if(f && f!==document.body && f.focus) f.focus({preventScroll:true}); }, 0);
}
async function renderThread(uid){
  const box=$("msgThread"); if(!box) return;
  const msgs=await loadThread(uid);
  if(!msgs.length){ box.innerHTML='<div class="msg-empty"><p>No messages yet — say hi 👋</p></div>'; return; }
  _threadMids=msgs.map(m=>m.id); _threadMsgs={};
  await loadThreadReactions(_threadMids, uid);
  box.innerHTML=msgs.map(m=>{ _threadMsgs[m.id]={ mine:m.mine, text:m.text };
    const t=m.text==null?'<span class="msg-locked">'+ICON.lock+' can\'t decrypt (key changed)</span>':esc(m.text);
    const meta=new Date(Date.parse(m.at)).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+(m.edited?" · edited":"")+(m.mine&&m.read?" · read":"");
    return '<div class="msg-row '+(m.mine?"mine":"theirs")+'"><div class="msg-bubble" data-mid="'+m.id+'">'+t+'<span class="msg-time">'+esc(meta)+'</span></div>'
      +'<div class="react-chips" data-chips="'+m.id+'"></div></div>'; }).join('');
  _threadMids.forEach(renderReactionsFor);
  attachReactions(box, uid);
  box.scrollTop=box.scrollHeight;
}
// --- reactions: encrypted emoji, one per person per message (double-tap ❤️, long-press for the bar) ---
async function loadThreadReactions(mids, friendUid){
  _threadReactions={}; if(!mids || !mids.length) return;
  let rows=[]; try{ const { data } = await sb.from("dm_reactions").select("message_id,actor,ciphertext,iv,salt").in("message_id",mids); rows=data||[]; }catch(e){}
  for(const r of rows){ const em=await e2eDecrypt(friendUid,r);
    // a reaction is an emoji, never markup — reject anything else rather than trusting the sender
    if(isReactionEmoji(em)){ (_threadReactions[r.message_id]=_threadReactions[r.message_id]||{})[r.actor]=em; } }
}
async function refreshThreadReactions(friendUid){
  if(!_msgThreadUid || _msgThreadUid!==friendUid) return;
  await loadThreadReactions(_threadMids, friendUid);
  _threadMids.forEach(renderReactionsFor);
}
// Every entry in EMOJI_GROUPS and QUICK_REACT is at most 4 code points; 8 leaves room for a future ZWJ
// sequence while still refusing anything that could carry markup.
function isReactionEmoji(e){
  if(!e || typeof e!=="string") return false;
  const cps=[...e];
  return cps.length>0 && cps.length<=8 && /\p{Extended_Pictographic}/u.test(e) && !/[<>"'&]/.test(e);
}
function renderReactionsFor(mid){
  const host=document.querySelector('[data-chips="'+mid+'"]'); if(!host) return;
  const map=_threadReactions[mid]||{}, emojis=Object.values(map);
  if(!emojis.length){ host.innerHTML=""; return; }
  const counts={}; emojis.forEach(e=> counts[e]=(counts[e]||0)+1);
  const mine=map[cloudUser.id];
  host.innerHTML=Object.keys(counts).map(e=>'<span class="react-chip'+(mine===e?' mine':'')+'" data-e="'+esc(e)+'">'+esc(e)+(counts[e]>1?' '+counts[e]:'')+'</span>').join('');
  host.querySelectorAll(".react-chip.mine").forEach(c=> c.onclick=()=>removeReaction(mid));   // tap own chip → remove it
}
async function setReaction(mid, friendUid, emoji, toggle){
  if(!cloudReady()) return;
  const mine=(_threadReactions[mid]||{})[cloudUser.id];
  if(toggle && mine===emoji){ return removeReaction(mid); }
  const enc=await e2eEncrypt(friendUid, emoji); if(!enc) return;
  (_threadReactions[mid]=_threadReactions[mid]||{})[cloudUser.id]=emoji; renderReactionsFor(mid);   // optimistic
  try{ await sb.from("dm_reactions").upsert({ message_id:mid, actor:cloudUser.id, ciphertext:enc.ciphertext, iv:enc.iv, salt:enc.salt, created_at:new Date().toISOString() }); }catch(e){}
}
async function removeReaction(mid){
  if(_threadReactions[mid]) delete _threadReactions[mid][cloudUser.id];
  renderReactionsFor(mid);
  try{ await sb.from("dm_reactions").delete().eq("message_id",mid).eq("actor",cloudUser.id); }catch(e){}
}
// the quick row adapts to you: your most-used reactions first, then the defaults fill any gaps
function bumpEmoji(e){ settings.emojiFreq=settings.emojiFreq||{}; settings.emojiFreq[e]=(settings.emojiFreq[e]||0)+1; sset("settings",settings); }
function quickEmojis(){
  const freq=settings.emojiFreq||{};
  const top=Object.keys(freq).sort((a,b)=>freq[b]-freq[a]).slice(0,6);
  const out=top.slice();
  for(const e of QUICK_REACT){ if(out.length>=6) break; if(out.indexOf(e)<0) out.push(e); }
  return out.slice(0,6);
}
function pickReaction(mid, friendUid, e){ haptic(8); setReaction(mid, friendUid, e); bumpEmoji(e); closeReactUI(); }
function closeReactBar(){ const b=$("reactBar"); if(b) b.remove(); }
function closeEmojiPicker(){ const p=$("emojiPicker"); if(p) p.remove(); }
function closeReactUI(){ closeReactBar(); closeEmojiPicker(); }
function showReactBar(bubble, mid, friendUid){
  closeReactUI();
  const info=_threadMsgs[mid]||{}, mine=info.mine, text=info.text;
  const bar=document.createElement("div"); bar.className="react-bar"; bar.id="reactBar";
  let acts='<button class="ract" data-act="copy">Copy</button>';
  if(mine){ acts+='<button class="ract" data-act="edit">Edit</button><button class="ract del" data-act="delete">Delete</button>'; }
  bar.innerHTML='<div class="react-row">'
      +quickEmojis().map(e=>'<button class="react-pick" data-e="'+esc(e)+'">'+esc(e)+'</button>').join('')
      +'<button class="react-pick react-more" id="reactMore" aria-label="More emojis">'+ICON.plus+'</button></div>'
    +'<div class="react-menu">'+acts+'</div>';
  document.body.appendChild(bar);
  const r=bubble.getBoundingClientRect(), bw=bar.offsetWidth, bh=bar.offsetHeight, vw=window.innerWidth, vh=window.innerHeight;
  let top=r.top-bh-8; if(top<8) top=r.bottom+8;              // prefer above the bubble, else below
  top=Math.max(8, Math.min(top, vh-bh-8));                   // keep on-screen vertically
  bar.style.left=Math.max(8, Math.min(r.left, vw-bw-8))+"px";
  bar.style.top=top+"px";
  bar.querySelectorAll(".react-pick[data-e]").forEach(b=> b.onclick=()=>pickReaction(mid, friendUid, b.dataset.e));
  bar.querySelector("#reactMore").onclick=()=> openEmojiPicker(mid, friendUid);
  bar.querySelectorAll(".ract").forEach(b=> b.onclick=()=>{ const a=b.dataset.act; closeReactUI();
    if(a==="copy" && text!=null){ try{ navigator.clipboard.writeText(text); toast("Copied"); }catch(_){} }
    else if(a==="edit"){ startEdit(mid, friendUid, text); }
    else if(a==="delete"){ deleteMessage(mid); } });
  setTimeout(()=> document.addEventListener("pointerdown", function _o(e){ if(!e.target.closest(".react-bar") && !e.target.closest(".emoji-picker")){ closeReactUI(); document.removeEventListener("pointerdown",_o); } }), 0);
}
// edit / delete your own messages (RLS: sender may update; sender or recipient may delete)
let _editingMid=null, _editFriend=null;
function startEdit(mid, friendUid, text){
  if(text==null) return; _editingMid=mid; _editFriend=friendUid;
  const inp=$("msgInput"); if(inp){ inp.value=text; inp.focus(); try{ inp.setSelectionRange(text.length,text.length); }catch(_){} }
  const send=$("msgSend"); if(send) send.textContent="Save";
  showEditBanner(true);
}
function cancelEdit(){ _editingMid=null; _editFriend=null; const inp=$("msgInput"); if(inp) inp.value=""; const send=$("msgSend"); if(send) send.textContent="Send"; showEditBanner(false); }
function showEditBanner(on){
  let b=$("msgEditBar");
  if(!on){ if(b) b.remove(); return; }
  if(!b){ b=document.createElement("div"); b.className="msg-editbar"; b.id="msgEditBar";
    b.innerHTML='<span>Editing message</span><span class="msg-link" id="msgEditCancel">Cancel</span>';
    const c=$("msgBody").querySelector(".msg-compose"); if(c) c.parentNode.insertBefore(b, c);
    $("msgEditCancel").onclick=cancelEdit; }
}
async function editMessage(mid, friendUid, text){
  text=(text||"").trim(); if(!text || !cloudReady()) return false;
  const enc=await e2eEncrypt(friendUid, text); if(!enc) return false;
  const body={ ciphertext:enc.ciphertext, iv:enc.iv, salt:enc.salt };
  let { error } = await sb.from("direct_messages").update({ ...body, edited_at:new Date().toISOString() }).eq("id",mid).eq("sender",cloudUser.id);
  if(error){ const r=await sb.from("direct_messages").update(body).eq("id",mid).eq("sender",cloudUser.id); error=r.error; }   // degrade if edited_at/policy not migrated
  if(error){ toast("Couldn't save the edit — re-run the messages SQL to enable editing."); return false; }
  return true;
}
async function deleteMessage(mid){
  if(!cloudReady()) return;
  let ok=true; try{ ok=window.confirm("Delete this message? It'll be removed for both of you."); }catch(e){ ok=true; }
  if(!ok) return;   // guard against an accidental tap losing a message
  if(_editingMid===mid) cancelEdit();
  haptic(12);
  const row=document.querySelector('.msg-bubble[data-mid="'+mid+'"]'); if(row){ const r=row.closest(".msg-row"); if(r) r.remove(); }   // optimistic
  try{ await sb.from("direct_messages").delete().eq("id",mid); }catch(e){}
}
// full emoji picker (the "+" on the reaction bar) — a scrollable, categorised grid
const EMOJI_GROUPS=[
  { label:"Smileys", emojis:["😀","😃","😄","😁","😆","😅","😂","🤣","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😋","😛","😜","🤪","😎","🥳","😏","🤔","🤨","😐","😴","😬","🙄","😮","😯","😲","🥺","😢","😭","😤","😠","😡","🤯","😳","🥵","🥶","😱","😨","😅","😓","🤗","🤭","🤫","😶"] },
  { label:"Gestures", emojis:["👍","👎","👌","🤌","✌️","🤞","🤟","🤘","🤙","👏","🙌","👐","🤲","🙏","💪","🦾","🤝","👊","✊","🫶","👀","🫡","🫥","🤷","🤦"] },
  { label:"Hearts & symbols", emojis:["❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❤️‍🔥","💕","💞","💓","💗","💖","💘","💝","💯","🔥","⭐","✨","🎉","🎊","✅","❌","💢","💥","💫","🙌"] },
  { label:"Active", emojis:["🏋️","🤸","🏃","🚴","🧗","🤾","🚀","⚽","🏀","🏈","⚾","🎾","🥊","🥇","🏆","🎯","💧","😈","👑","🐐","☕","🍺","🥤","🍎","🥗","🍗"] },
];
function openEmojiPicker(mid, friendUid){
  closeEmojiPicker();
  const p=document.createElement("div"); p.className="emoji-picker"; p.id="emojiPicker";
  p.innerHTML=EMOJI_GROUPS.map(g=>'<div class="emoji-cat">'+g.label+'</div><div class="emoji-grid">'
    +g.emojis.map(e=>'<button class="emoji-cell" data-e="'+e+'">'+e+'</button>').join('')+'</div>').join('');
  document.body.appendChild(p);
  p.querySelectorAll(".emoji-cell").forEach(b=> b.onclick=()=>pickReaction(mid, friendUid, b.dataset.e));
  setTimeout(()=> document.addEventListener("pointerdown", function _o(e){ if(!e.target.closest(".emoji-picker") && !e.target.closest(".react-bar")){ closeReactUI(); document.removeEventListener("pointerdown",_o); } }), 0);
}
function attachReactions(box, friendUid){
  let lastTap=0, lastMid=0, lpTimer=null, lpFired=false, dx=0, dy=0;
  box.querySelectorAll(".msg-bubble[data-mid]").forEach(bubble=>{
    const mid=+bubble.dataset.mid;
    bubble.addEventListener("pointerdown",e=>{ lpFired=false; dx=e.clientX; dy=e.clientY;
      clearTimeout(lpTimer); lpTimer=setTimeout(()=>{ lpFired=true; haptic(12); showReactBar(bubble, mid, friendUid); }, 320); });
    bubble.addEventListener("pointermove",e=>{ if(Math.abs(e.clientX-dx)>10 || Math.abs(e.clientY-dy)>10) clearTimeout(lpTimer); });
    bubble.addEventListener("pointercancel",()=> clearTimeout(lpTimer));
    bubble.addEventListener("pointerup",()=>{ clearTimeout(lpTimer); if(lpFired) return;   // long-press already handled
      const now=Date.now();
      if(lastMid===mid && now-lastTap<300){ lastTap=0; lastMid=0; haptic(8); setReaction(mid, friendUid, "❤️", true); }   // double-tap → ❤️ toggle
      else { lastTap=now; lastMid=mid; } });
  });
}

// NB: the live-sheet wiring (liveToggle/liveClose/scrimLive) lives just after `const $` is defined,
// further down — binding it here would run before `$` exists and abort the whole script on load.

function agoStr(ts){ const s=Math.max(0,(Date.now()-ts)/1000);
  if(s<90) return "just now"; const m=s/60; if(m<60) return Math.round(m)+"m ago";
  const h=m/60; if(h<24) return Math.round(h)+"h ago"; const d=h/24; return d<7?Math.round(d)+"d ago":new Date(ts).toLocaleDateString(undefined,{month:"short",day:"numeric"}); }

// Rose / coxcomb chart of a muscle split. Normalized to the AVERAGE worked muscle: a perfectly
// balanced split is a uniform mid-size rosette (radius ROSE_MID) — not a maxed-out circle you could
// never actually create — while above-average muscles grow toward the rim and below-average ones
// shrink (never below ROSE_FLOOR, so they stay readable). Untrained muscles stay empty.
const ROSE_MID=0.62, ROSE_GAMMA=1.0, ROSE_FLOOR=0.30;
function roseRadii(G, tot){
  let sum=0, k=0; G.forEach(g=>{ const v=tot[g]||0; if(v>0){ sum+=v; k++; } });
  if(!k) return G.map(()=>0);
  const mean=sum/k;
  return G.map(g=>{ const v=tot[g]||0; return v>0 ? Math.max(ROSE_FLOOR, Math.min(1, ROSE_MID*Math.pow(v/mean, ROSE_GAMMA))) : 0; });
}
// sessions logged before muscles were split stored their totals under the old coarse keys
// ("Back", "Shoulders"). Split them into the detailed groups so those wedges don't silently vanish
// from old share tiles / feed cards. Fresh data has no such keys, so this is a no-op there.
function expandLegacyMtot(tot){
  if(!tot || (tot.Back==null && tot.Shoulders==null)) return tot||{};
  const t=Object.assign({}, tot);
  if(t.Back!=null){ const v=t.Back/3; ["Lats","Upper Back","Lower Back"].forEach(m=>t[m]=(t[m]||0)+v); delete t.Back; }
  if(t.Shoulders!=null){ const v=t.Shoulders/3; ["Front Delts","Side Delts","Rear Delts"].forEach(m=>t[m]=(t[m]||0)+v); delete t.Shoulders; }
  return t;
}
// --- chart aggregation -------------------------------------------------------------------------------
// The analytics groups are detailed (3 delt heads, 3 back regions) so volume/targets stay precise, but a
// rose with 17 spokes reads as noise. So every chart renders a COARSE ~13-spoke view by default — the delt
// heads roll up into "Shoulders" and the back regions into "Back" — and the two large interactive radars
// (muscle-balance + planner) let you tap a rolled-up wedge to expand it into its detailed heads.
const SUBGROUPS={ Shoulders:["Front Delts","Side Delts","Rear Delts"], Back:["Lats","Upper Back","Lower Back"] };
const AGG={}; Object.keys(SUBGROUPS).forEach(p=> SUBGROUPS[p].forEach(s=> AGG[s]=p));   // sub-group → parent
const DISPLAY_GROUPS=["Chest","Back","Shoulders","Biceps","Triceps","Forearms","Quads","Adductors","Hamstrings","Glutes","Glute Med","Calves","Core","Neck"];
// the spoke list for a chart: parents stay collapsed unless their name is in `expanded`, then they split
function roseGroups(expanded){ const out=[];
  DISPLAY_GROUPS.forEach(g=>{ if(SUBGROUPS[g] && expanded && expanded.has(g)) Array.prototype.push.apply(out, SUBGROUPS[g]); else out.push(g); });
  return out; }
// roll detailed totals up onto the spoke list (legacy keys expanded first); opened parents keep their heads
function roseTotals(tot, expanded){ const t=expandLegacyMtot(tot||{}), out={};
  Object.keys(t).forEach(k=>{ const p=AGG[k]||k, keep=(SUBGROUPS[p] && expanded && expanded.has(p)); const key=keep?k:p; out[key]=(out[key]||0)+(t[k]||0); });
  return out; }
// One typography scale for every canvas chart. Charts render at very different internal widths but all
// display at roughly the same on-screen column width, so sizing the font as a fraction of the canvas
// width makes the ON-SCREEN size the same across every graph (fontPx = k·W → displayed = k·W·(D/W) = k·D).
// At the 358px sheet column: tick ≈10.7px, label/value ≈11.5px on screen. Pads that hold text come from measureText.
const CHART_FONT={ tick:0.03, label:0.032, value:0.032, big:0.045 };
// fillText that keeps the label inside the canvas (8px margin) for its current textAlign — radar labels near the edges
function fitText(ctx, t, x, y){ const w=ctx.measureText(t).width, W=ctx.canvas.width, m=8, al=ctx.textAlign;
  const lo=al==="right"?w+m:al==="center"?w/2+m:m, hi=al==="right"?W-m:al==="center"?W-w/2-m:W-w-m;
  ctx.fillText(t, Math.max(lo,Math.min(hi,x)), y); }
function cfont(W, role, weight){ const px=Math.max(9, Math.round(W*(CHART_FONT[role]||CHART_FONT.label))); return (weight||"600")+" "+px+"px -apple-system,system-ui,sans-serif"; }
function drawRose(x, cx, cy, R, G, tot, o){
  // tot is already display-prepared by roseTotals() (legacy keys expanded, heads rolled into Back/Shoulders).
  // Don't expandLegacyMtot here — it would re-split the rolled-up "Back"/"Shoulders" keys and blank those spokes.
  o=o||{}; const n=G.length, frac=o.radii||roseRadii(G,tot);
  x.strokeStyle=o.grid||"rgba(127,127,127,.30)"; x.lineWidth=o.gridW||1;
  (o.rings||[1]).forEach(f=>{ x.beginPath(); x.arc(cx,cy,R*f,0,Math.PI*2); x.stroke(); });
  const half=Math.PI/n - (o.gap!=null?o.gap:0.06)/2;
  for(let i=0;i<n;i++){
    const rr=R*frac[i]; if(rr<=0.5) continue;
    const a=(-90+i*360/n)*Math.PI/180;
    x.beginPath(); x.moveTo(cx,cy); x.arc(cx,cy,rr,a-half,a+half); x.closePath();
    const col=o.color ? (typeof o.color==="function"?o.color(G[i],i):o.color) : "#f08020";
    x.fillStyle=col; x.globalAlpha=o.alpha!=null?o.alpha:0.85; x.fill(); x.globalAlpha=1;
    if(o.stroke){ x.lineWidth=o.strokeW||1; x.strokeStyle=o.stroke; x.stroke(); }
  }
  // optional muscle labels — only for muscles actually trained (a wedge present), so the ring stays readable
  if(o.labels){
    const gap=o.labelGap!=null?o.labelGap:14;
    x.font=o.labelFont||"600 12px -apple-system,system-ui,sans-serif"; x.textBaseline="middle";
    if(o.labelShadow){ x.shadowColor="rgba(0,0,0,.30)"; x.shadowBlur=6; x.shadowOffsetY=1; }
    for(let i=0;i<n;i++){ if(frac[i]<=0) continue;
      const a=(-90+i*360/n)*Math.PI/180, px=cx+(R+gap)*Math.cos(a), py=cy+(R+gap)*Math.sin(a), co=Math.cos(a);
      x.textAlign=Math.abs(co)<0.3?"center":(co>0?"left":"right");
      x.fillStyle=typeof o.labelColor==="function"?o.labelColor(G[i],i):(o.labelColor||"#888");
      fitText(x, MSHORT[G[i]]||G[i], px, py);
    }
    x.shadowColor="transparent"; x.shadowBlur=0; x.shadowOffsetY=0;
  }
}
// Small rose for a feed card (no on-canvas labels — colours map to the wedge legend rendered alongside).
function miniRadar(cv, tot){
  const W=cv.width, H=cv.height, x=cv.getContext("2d"), cx=W/2, cy=H/2, R=Math.min(W,H)/2-4;
  x.clearRect(0,0,W,H);
  drawRose(x, cx, cy, R, roseGroups(), roseTotals(tot), { color:g=>MCOLOR[g]||"#f08020", alpha:.72, rings:[0.5,1], grid:"rgba(127,127,127,.28)" });
}
// a stars feed post's picture: a 60px night-sky glyph of the completed figure (or the last one done at a milestone)
function feedSkyHTML(s){ const f=SKY.find(x=>x.id===s.cst) || skyProgress(Math.max(0,+s.stars||0)).done.slice(-1)[0] || SKY[0];
  return '<span class="starsky glyph feedsky'+(f.sky===2?' sky2':'')+'" aria-hidden="true">'+drawConstellation(f, f.pts.length, {w:60,h:60,box:[8,8,44,44],r:2.6,halo:false,bg:5})+'</span>'; }
// Color-dot legend mapping rose wedges → trained muscles (sorted by share). `max` caps the count
// (feed cards stay to a line; the detail sheet shows them all). Returns "" when nothing was trained.
function muscleLegend(mt, max){
  const t=roseTotals(mt);   // match the aggregated mini rose — coarse groups, not individual delt/back heads
  const items=roseGroups().filter(g=>(t[g]||0)>0).sort((a,b)=>(t[b]||0)-(t[a]||0));
  if(!items.length) return "";
  const top=(max&&items.length>max)?items.slice(0,max):items;
  const more=(max&&items.length>max)?(' <span class="rl-more">+'+(items.length-max)+'</span>'):'';
  return '<div class="roselegend">'+top.map(g=>'<span class="rl-item"><i class="rl-dot" style="background:'+(MCOLOR[g]||"#f08020")+'"></i>'+esc(MSHORT[g]||g)+'</span>').join('')+more+'</div>';
}

async function renderFeed(){
  const list=$("feedList"); if(!list || !cloudReady()) return;
  renderLiveCards(); setTimeout(subscribeLiveFeed, 800);   // friends training live — defer the realtime channel off the open path so the home paints first
  // Liberal viewing: you see friends' posts even if you share nothing yourself. Each post shows at
  // the level its author published (s.lvl); your own level only governs what you publish.
  list.innerHTML='<div class="levelcap" style="margin:0;">Loading…</div>';
  let rows=[];
  try{
    const { data, error } = await sb.from("activity").select("id,user_id,created_at,summary").order("created_at",{ascending:false}).limit(30);
    if(error) throw error; rows=data||[];
  }catch(e){ list.innerHTML='<div class="levelcap" style="margin:0;">Couldn\'t load the feed.</div>'; return; }
  if(!rows.length){ list.innerHTML='<div class="levelcap" style="margin:0;">No activity yet. Finish a workout to be the first.</div>'; return; }
  let names={};
  { const ids=[...new Set(rows.map(r=>r.user_id))]; let profs=[];
    try{ const { data, error } = await sb.from("profiles").select("user_id,display_name,avatar_color,avatar_emoji,avatar_icon,avatar_style,last_seen").in("user_id",ids); if(error) throw error; profs=data||[]; }
    catch(e){ try{ const { data } = await sb.from("profiles").select("user_id,display_name").in("user_id",ids); profs=data||[]; }catch(e2){} }
    profs.forEach(p=>{ names[p.user_id]=p.display_name; }); recordAvatars(profs);
  }
  // batch-load cheers + comment counts for the visible activities (degrades gracefully if those tables aren't set up)
  const aids=rows.map(r=>r.id).filter(Boolean), cheerN={}, cheered={}, commN={};
  if(aids.length){
    try{ const { data } = await sb.from("cheers").select("activity_id,user_id").in("activity_id",aids);
      (data||[]).forEach(c=>{ cheerN[c.activity_id]=(cheerN[c.activity_id]||0)+1; if(c.user_id===cloudUser.id) cheered[c.activity_id]=true; }); }catch(e){}
    try{ const { data } = await sb.from("comments").select("activity_id").in("activity_id",aids);
      (data||[]).forEach(c=>{ commN[c.activity_id]=(commN[c.activity_id]||0)+1; }); }catch(e){}
  }
  list.innerHTML="";
  rows.forEach(r=>{
    const s=r.summary||{}, mine=r.user_id===cloudUser.id;
    const who = mine ? "You" : (names[r.user_id] || "A friend");
    const viewLvl=s.lvl||1;   // you see the post at the level its author chose to share
    const card=document.createElement("div"); card.style.cssText="padding:12px 4px; border-bottom:.5px solid var(--line);";
    const top=document.createElement("div"); top.style.cssText="display:flex; gap:12px; align-items:center;";
    const txt=document.createElement("div"); txt.style.cssText="flex:1; min-width:0;";
    const isStars=s.stars!=null;   // a completed constellation / star milestone: a mini sky, no stats line
    const stats=isStars ? "" : [ s.exN?s.exN+" ex":null, s.sets!=null?s.sets+" sets":null, s.vol?fmtKg(s.vol):null,
      s.mins?Math.round(s.mins)+" min":null, s.prs?s.prs+" PR"+(s.prs>1?"s":""):null ].filter(Boolean).join(" · ");
    const t=s.top, topLine = t&&t.name ? ("Top · "+t.name + (viewLvl>=3 && t.w>0 ? " · "+t.w+"kg×"+t.r : "")) : "", cdLine=cdText(s.cd);
    const mt=s.mtot||{}, hl=muscleLegend(mt, 3);
    const canOpen = viewLvl>=2 && s.ex && s.ex.length;
    txt.innerHTML='<div style="font-weight:600;">'+esc(who)+' · '+esc(s.name||"Workout")+'</div>'+
      (stats?'<div class="levelcap" style="margin:4px 0 0;">'+esc(stats)+'</div>':'')+
      (cdLine?'<div class="levelcap" style="margin:2px 0 0;">'+esc("Cardio · "+cdLine)+'</div>':'')+
      (topLine?'<div class="levelcap" style="margin:2px 0 0;">'+esc(topLine)+'</div>':'')+
      (hl?'<div class="levelcap" style="margin:3px 0 0; opacity:.9;">'+hl+'</div>':'')+
      '<div class="levelcap" style="margin:2px 0 0; opacity:.7;">'+esc(agoStr(Date.parse(r.created_at)))+(canOpen?' · tap for detail<span class="ovchev lnkchev">›</span>':'')+'</div>';
    let cv=null, art;
    if(isStars){ const w=document.createElement("div"); w.innerHTML=feedSkyHTML(s); art=w.firstChild; }
    else { cv=art=document.createElement("canvas"); cv.width=72; cv.height=72; cv.style.cssText="flex:0 0 auto; width:60px; height:60px;"; }
    const avt=document.createElement("div"); avt.style.cssText="flex:0 0 auto;"+(mine?"":" cursor:pointer;"); avt.innerHTML=avatarHTML(who,{size:44,uid:r.user_id});
    if(!mine) bindFriendTap(avt, r.user_id, who);   // tap → profile, long-press → chat
    top.appendChild(avt); top.appendChild(txt); top.appendChild(art); card.appendChild(top);
    if(canOpen){ top.style.cursor="pointer"; top.onclick=()=>openWorkoutDetail(r, who, viewLvl); }
    // social actions (cheer + comment) — own posts can't be cheered
    if(r.id){
      const bar=document.createElement("div"); bar.className="feedbar";
      bar.innerHTML='<button class="cheerbtn'+(cheered[r.id]?" on":"")+'"'+(mine?" disabled":"")+'>'+ICON.flame+'<span class="cheerc">'+(cheerN[r.id]||0)+'</span></button>'
        +'<button class="commbtn">'+ICON.chat+'<span class="commc">'+(commN[r.id]||0)+'</span></button>';
      const panel=document.createElement("div"); panel.className="commpanel"; panel.style.display="none";
      card.appendChild(bar); card.appendChild(panel);
      const cb=bar.querySelector(".cheerbtn");
      if(!mine) cb.onclick=()=>toggleCheer(r, cb);
      bar.querySelector(".commbtn").onclick=()=>toggleComments(r, panel, bar.querySelector(".commc"));
    }
    list.appendChild(card);
    if(cv) miniRadar(cv, s.mtot||{});
  });
  // urgency: a friend who trained in the last day gets surfaced at the top of the overview
  const host=$("ovBody"); if(host){ host.querySelectorAll(".ovfriend").forEach(el=>el.remove());
    const fresh=rows.find(r=> r.user_id!==cloudUser.id && !(r.summary||{}).stars && (Date.now()-Date.parse(r.created_at)) < 24*3600*1000);   // star posts never nudge: no comparing
    if(fresh){ const who=names[fresh.user_id]||"A friend", s=fresh.summary||{};
      const c=document.createElement("div"); c.className="group ovnudge ovfriend";
      c.innerHTML='<div class="pad"><div class="ovbig sm">'+esc(who)+' just trained 🔥</div><p class="ovp" style="margin-top:8px;">'+esc(s.name||"A workout")+' · '+esc(agoStr(Date.parse(fresh.created_at)))+' — your move?</p></div>';
      host.insertBefore(c, host.firstChild);
      const lbl=document.createElement("div"); lbl.className="ed-label ovfriend"; lbl.textContent="Friend update"; host.insertBefore(lbl, c);
    }
  }
}

// Full-workout view for a feed post. `viewLvl` is the level the author published: 2 shows
// exercises + sets×reps, 3 also shows the weights lifted.
function openWorkoutDetail(r, who, viewLvl){
  const s=r.summary||{}, body=$("woBody"); if(!body) return;
  $("woWho").textContent = who||"Workout";
  let when=""; try{ when=new Date(Date.parse(r.created_at)).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}); }catch(e){}
  const mt=s.mtot||{};
  let h='<div class="ovbig">'+esc(s.name||"Workout")+'</div>';
  if(when) h+='<div class="levelcap" style="margin:3px 0 16px;">'+esc(when)+'</div>';
  // headline numbers up top
  const chips=[["Volume", s.vol?fmtKg(s.vol):"—"],["Sets", ""+(s.sets||0)],["Time", (s.mins||0)+" min"],["PRs", ""+(s.prs||0)]];
  h+='<div class="wo-stats">'+chips.map(c=>'<div class="wo-stat"><b>'+esc(c[1])+'</b><span>'+esc(c[0])+'</span></div>').join('')+'</div>';
  // muscle split as horizontal bars — clean and never clips (a single session is too lopsided for a radar)
  const at=roseTotals(mt), mg=roseGroups().filter(g=>(at[g]||0)>0).sort((a,b)=>(at[b]||0)-(at[a]||0)), mmax=Math.max(1,...mg.map(g=>at[g]));
  if(mg.length){
    h+='<div class="ed-label">Muscles worked</div><div class="wo-mus">';
    h+=mg.map(g=>{ const pct=Math.max(8,Math.round(at[g]/mmax*100)), col=MCOLOR[g]||"#888";
      return '<div class="wo-mrow"><span class="wo-mlab"><i class="wo-mdot" style="background:'+col+'"></i>'+esc(MSHORT[g]||g)+'</span><span class="wo-mtrack"><i class="wo-mbar" style="width:'+pct+'%;background:'+col+'"></i></span></div>'; }).join('');
    h+='</div>';
  }
  const cdl=(s.cd||[]).filter(c=>c && (c.mins>0 || c.dist>0));
  if(cdl.length){   // warm-ups and finishers, at every share level: activity, minutes, km
    h+='<div class="ed-label">Cardio</div><div class="wo-exlist">'+cdl.map(c=>'<div class="wo-ex"><span class="wo-exdot" style="background:'+CD_COL+'"></span><div><div class="wo-exn">'+esc(c.name)+'</div>'
      +'<div class="wo-exs">'+esc([c.mins ? c.mins+" min" : "", c.dist ? c.dist+" km" : "", c.end ? "finisher" : "warm-up"].filter(Boolean).join(" · "))+'</div></div></div>').join('')+'</div>'; }
  if(viewLvl>=2 && s.ex && s.ex.length){
    h+='<div class="ed-label">Exercises</div><div class="wo-exlist">';
    h+=s.ex.map(e=>{
      const setsTxt=(e.sets||[]).map(st=>{ const hasW=viewLvl>=3 && st.w!=null && st.w!=="";
        return (hasW ? st.w+"kg×"+(st.r||0) : (st.r||0)+" reps"); }).join(" · ");
      const m=muscleFor(e.name)[0], col=MCOLOR[AGG[m]||m]||"#888";
      return '<div class="wo-ex"><span class="wo-exdot" style="background:'+col+'"></span><div><div class="wo-exn">'+esc(e.name)+'</div><div class="wo-exs">'+esc(setsTxt)+'</div></div></div>';
    }).join('')+'</div>';
    if(viewLvl<3) h+='<p class="levelcap" style="margin:12px 0 0; opacity:.75;">'+esc(who)+' shared sets &amp; reps but not the weights.</p>';
  }
  body.innerHTML=h;
  openSheet("WO");
}

// best-effort push to the post's owner when you cheer/comment (the social-notify Edge Function does the sending; no-op if not deployed)
async function socialNotify(activityId, kind, text){ try{ if(sb && sb.functions) await sb.functions.invoke("social-notify",{ body:{ activityId, kind, text:text||"" } }); }catch(e){} }
async function toggleCheer(r, btn){
  if(!cloudReady()) return; const on=btn.classList.contains("on"), cspan=btn.querySelector(".cheerc");
  btn.classList.toggle("on", !on); cspan.textContent=Math.max(0,(parseInt(cspan.textContent)||0)+(on?-1:1));   // optimistic
  try{
    if(on){ await sb.from("cheers").delete().eq("activity_id",r.id).eq("user_id",cloudUser.id); }
    else { await sb.from("cheers").insert({ activity_id:r.id, user_id:cloudUser.id }); socialNotify(r.id,"cheer"); }
  }catch(e){ btn.classList.toggle("on", on); cspan.textContent=Math.max(0,(parseInt(cspan.textContent)||0)+(on?1:-1)); toast("Couldn't save that — is the social table set up?"); }
}
async function toggleComments(r, panel, cspan){
  if(panel.style.display!=="none"){ panel.style.display="none"; return; }
  panel.style.display=""; await loadComments(r, panel, cspan);
}
async function loadComments(r, panel, cspan){
  panel.innerHTML='<div class="levelcap" style="margin:8px 0;">Loading…</div>';
  let rows=[];
  try{ const { data } = await sb.from("comments").select("user_id,body,created_at").eq("activity_id",r.id).order("created_at",{ascending:true}); rows=data||[]; }
  catch(e){ panel.innerHTML='<div class="levelcap" style="margin:8px 0;">Comments aren\'t set up yet.</div>'; return; }
  let names={}; try{ const ids=[...new Set(rows.map(c=>c.user_id))]; if(ids.length){ const { data } = await sb.from("profiles").select("user_id,display_name").in("user_id",ids); (data||[]).forEach(p=>names[p.user_id]=p.display_name); } }catch(e){}
  const listHtml = rows.map(c=>'<div class="commrow"><b>'+esc(c.user_id===cloudUser.id?"You":(names[c.user_id]||"Friend"))+'</b> '+esc(c.body)+'</div>').join('') || '<div class="levelcap" style="margin:4px 0;">No comments yet — say something nice.</div>';
  panel.innerHTML='<div class="commlist">'+listHtml+'</div><div class="commadd"><input class="comminput" placeholder="Add a comment…" maxlength="240"><button class="btn sm commsend">Send</button></div>';
  const inp=panel.querySelector(".comminput");
  panel.querySelector(".commsend").onclick=async()=>{
    const body=inp.value.trim(); if(!body) return; inp.value="";
    try{ await sb.from("comments").insert({ activity_id:r.id, user_id:cloudUser.id, body });
      if(r.user_id!==cloudUser.id) socialNotify(r.id,"comment",body);
      if(cspan) cspan.textContent=(parseInt(cspan.textContent)||0)+1;
      await loadComments(r, panel, cspan);
    }catch(e){ toast("Couldn't post that comment."); }
  };
}
let plans=[], last={}, bw=[], hist={}, extlog=[];
let ledger=[], calib=null;   // Part II prediction ledger + per-user calibration state (CALIBRATION-PLAN.md)
let timer={ elapsed:0, startedAt:null, running:false, iv:null };
const ABSENT_MS   = 30*60*1000;    // no completed set for this long → offer to finish
const DRAFT_TTL   = 20*3600*1000;  // how long a mid-session draft stays restorable (matches applyDraft)
let rest={ elapsed:0, target:180, startedAt:null, alerted:false, iv:null };
function swapOptions(e){ const set=[]; const add=n=>{ if(n&&!set.includes(n)) set.push(n); };
  add(e.n); (e.alts||[]).forEach(add); (ALTS[e.n]||[]).forEach(add);   // suggested picks first
  const primary=muscleFor(e.n)[0];
  exerciseLibrary().forEach(n=>{ if((muscleFor(n)[0]||"")===primary) add(n); });   // every fitting exercise
  return set; }
function dispName(e,xi){ return swaps[xi] || (rot[xi]!=null && !rotKeep.has(xi) ? rot[xi] : e.n); }
let settings={ activePlanId:null, name:"", displayName:"", pointers:{}, sessions:0, sinceDeload:0, beatTotal:0, goalStart:null, goalTarget:null, heightCm:null, bodyfatPct:null, sex:null, age:null, exp:null, sponLen:null, meTileOrder:null, meTileHidden:null, theme:"auto", accent:"orange", restSec:180, shareActivity:false, shareLevel:null, planStartAt:null, discRead:{}, focusAreas:["balanced"], activeInjuries:{}, injurySeverity:2, weakSpots:[], slotDone:{}, baseActivity:null, favEx:[], gyms:[], gymSplit:0, extlogTomb:[] };
const SETTINGS_DEFAULT=JSON.stringify(settings);   // a different account signing in starts from these (cloudReconcile)

const $=id=>document.getElementById(id);
// live-sheet wiring — must come after `$` is defined (moved here from the live block above, where it
// ran before `const $` and crashed boot with "Cannot access '$' before initialization").
// flip on → broadcast to allowed friends + anyone ticked below; flip off → stop. The "Choose who can
// watch" list ticks friends independently of the toggle (loaded lazily on first expand).
if($("liveToggle")) $("liveToggle").onchange=async(e)=>{ if(e.target.checked){ const ok=await goLive(); e.target.checked=ok; updateLiveRow(); } else endLive(false); };
// social dropdown: the two-people icon opens a menu to choose Share live or Train together
function closeSocialMenu(){ const m=$("socialMenu"); if(m) m.hidden=true; }
function gymOpenPanel(){
  if(_gymCode){ gymCheckOut(); return; }                  // checked in → tapping leaves
  const p=$("gymPanel"); if(!p) return;
  if(!p.hidden){ p.hidden=true; return; }                 // re-collapsable: toggle it shut
  const lp=$("livePanel"); if(lp) lp.hidden=true;          // only one panel open at a time
  p.hidden=false;
  const inp=$("gymCodeInput"); if(inp){ if(!inp.value) inp.value=randGymCode(); inp.focus(); try{ inp.select(); }catch(e){} } }
// tapping the icon toggles the whole social UI: if anything is open (menu or a panel), collapse it all; else open the menu
if($("socialBtn")) $("socialBtn").onclick=(e)=>{ e.stopPropagation();
  const m=$("socialMenu"), lp=$("livePanel"), gp=$("gymPanel");
  const anyOpen=(m&&!m.hidden)||(lp&&!lp.hidden)||(gp&&!gp.hidden);
  if(anyOpen){ if(m) m.hidden=true; if(lp) lp.hidden=true; if(gp) gp.hidden=true; }
  else if(m) m.hidden=false; };
if($("liveMenuItem")) $("liveMenuItem").onclick=()=>{ closeSocialMenu(); const g=$("gymPanel"); if(g) g.hidden=true; toggleLivePick(); };
if($("gymMenuItem")) $("gymMenuItem").onclick=()=>{ closeSocialMenu(); gymOpenPanel(); };
if($("gymPanelX")) $("gymPanelX").onclick=()=>{ const p=$("gymPanel"); if(p) p.hidden=true; };
if($("livePanelX")) $("livePanelX").onclick=()=>{ const p=$("livePanel"); if(p) p.hidden=true; };
document.addEventListener("click",(e)=>{ const w=$("socialWrap"), m=$("socialMenu"); if(w&&m&&!m.hidden&&!w.contains(e.target)) m.hidden=true; });
// Foldable model/detail sections. These used to be native <details>, but some iOS/PWA webviews wouldn't
// collapse them after opening; they're now plain buttons + a .fcfold wrapper whose open/closed state is a
// class we toggle here — no native <details> semantics, so open AND close always work.
document.addEventListener("click",(e)=>{ const h=e.target.closest&&e.target.closest(".fcfoldhd"); if(!h) return;
  const f=h.parentElement; if(f&&f.classList.contains("fcfold")) f.classList.toggle("open"); });
// Open the white-paper PDF in an in-app viewer with a Done button. A standalone PWA navigating to a PDF
// has no back/close chrome, so it looked like it "couldn't be closed". Intercept same-origin .pdf links
// (the white paper); external study links (http…) keep opening normally. Skip the fallback link inside
// the viewer itself so it can still escape to the browser.
const WP_PAGES=17;   // white-paper page count (regenerate wp/page-NN.jpg + bump this when the paper changes)
function openWhitepaper(){
  const box=$("pdfPages");
  if(box && !box.dataset.loaded){
    let h="";
    for(let i=1;i<=WP_PAGES;i++){ const n=(i<10?"0":"")+i; h+='<img class="pdfpg" loading="lazy" src="wp/page-'+n+'.jpg" alt="Page '+i+'">'; }
    h+='<p class="fcnote pdffallback">Prefer the file? <a class="srclink" href="growth-model-whitepaper.pdf" target="_blank" rel="noopener">open the PDF ↗</a></p>';
    box.innerHTML=h; box.dataset.loaded="1";
  }
  if(box) box.scrollTop=0;
  openSheet("PDF");
}
document.addEventListener("click",(e)=>{
  const a=e.target.closest&&e.target.closest('a[href$=".pdf"]'); if(!a) return;
  if(a.closest(".pdffallback")) return;                       // the escape-hatch link opens the real file externally
  e.preventDefault(); openWhitepaper();
});
if($("pdfClose")) $("pdfClose").onclick=()=>closeSheet("PDF");
if($("scrimPDF")) $("scrimPDF").onclick=()=>closeSheet("PDF");
if($("gymNew")) $("gymNew").onclick=()=>{ const inp=$("gymCodeInput"); if(inp){ inp.value=randGymCode(); inp.focus(); } };
if($("gymGo")) $("gymGo").onclick=()=>{ const inp=$("gymCodeInput"); gymCheckIn(inp?inp.value:""); };
if($("gymCodeInput")) $("gymCodeInput").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); gymCheckIn(e.target.value); } });
if($("liveClose")) $("liveClose").onclick=()=>{ if(_liveViewChan){ try{ sb.removeChannel(_liveViewChan); }catch(e){} _liveViewChan=null; } _liveViewOwner=null; closeSheet("Live"); };
if($("scrimLive")) $("scrimLive").onclick=()=>{ if($("liveClose")) $("liveClose").onclick(); };
$("cNo").onclick=confirmClose;
$("cScrim").onclick=confirmClose;
$("cYes").onclick=()=>{ const fn=_confirmYes; confirmClose(); if(fn) fn(); };

// setters for the variables other files change (an imported variable can be read, not assigned)
function setSettings(v){ return settings=v; }
function setPlans(v){ return plans=v; }
function setLast(v){ return last=v; }
function setBw(v){ return bw=v; }
function setHist(v){ return hist=v; }
function setExtlog(v){ return extlog=v; }
function setLedger(v){ return ledger=v; }
function setCalib(v){ return calib=v; }
function set_MsgThreadUid(v){ return _msgThreadUid=v; }
function set_MsgThreadChan(v){ return _msgThreadChan=v; }
function setPendingAddCode(v){ return pendingAddCode=v; }
function setSb(v){ return sb=v; }

// what the other files use from this one
export {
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
};
