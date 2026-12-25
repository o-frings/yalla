// growth-core.mjs — a pure, DOM-free mirror of Yalla's training-stimulus model.
//
// This is the reference implementation used by the rigor scripts in this folder
// (known-answer tests, sensitivity analysis, predictive-coherence backtest). It mirrors the
// logic in ../app.js (growthStatus, doseStimulus, inferEffort, effortRepDenom) and the equations
// in the white paper. Keep it in sync with app.js when the model changes.

export const MV = 2, MEV = 6, TARGET = 10, MAV = 20;   // volume landmarks (effective sets/muscle/week)
export const N = 10;                                    // rolling weeks
export const EFFORT_FACTOR = [0.5, 1, 1];               // Easy / Hard / Max
export const TAU = TARGET / Math.log(5);                // dose-response scale, calibrated so sigma(TARGET)=0.8

export const doseStimulus = (s) => (s > 0 ? 1 - Math.exp(-s / TAU) : 0);
export const effortOf = (e) => {
  const f = e && e.ef != null ? e.ef : 1;
  return EFFORT_FACTOR[f] != null ? EFFORT_FACTOR[f] : 1;
};

// ---- trend model: the same text as in ../app.js (the test compares them) ----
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
export { TREND, trendSlope, loadTrend, setTrend, muscleState };

// Classify one muscle from its weekly effective-set series S and L: the weekly best estimated 1RMs of its lifts (one
// series, or one per lift). thr lets the sensitivity script move the thresholds.
export function classifyMuscle(S, L, thr = {}) {
  const lifts = L.length && Array.isArray(L[0]) ? L : [L];
  const m = muscleState(S, lifts, { mv: MV, mev: MEV, ...thr });
  return { ...m, trend: m.load ? Math.exp(3 * m.load.b) : null, stim: doseStimulus(m.sets) };
}

// Overall verdict from a list of per-muscle states (tauAll = the whole body's effective sets, last three weeks against
// the three before by setTrend, or null).
export function overallVerdict(states, tauAll = null, activeWeeks = 10) {
  const m = states.length;
  const c = (s) => states.filter((x) => x === s).length;
  const nGrow = c("grow"), nShrink = c("shrink");
  if (activeWeeks < 3 || m === 0) return "more";
  if (nShrink > nGrow && nShrink >= Math.ceil(m / 3)) return "shrink";
  if (nGrow >= Math.max(1, Math.round(0.4 * m)) && (tauAll == null || tauAll >= TREND.EASE)) return "grow";
  return "hold";
}

// Self-calibrated Epley denominator from Max-tagged sets (ef===2). hist: {exercise: [{w,r,ef}]}.
export function effortRepDenom(hist) {
  const ks = [];
  for (const name of Object.keys(hist)) {
    const mx = (hist[name] || [])
      .filter((e) => e.ef === 2 && +e.w > 0 && +e.r > 0)
      .map((e) => ({ w: +e.w, r: +e.r }));
    for (let i = 0; i < mx.length; i++)
      for (let j = i + 1; j < mx.length; j++) {
        const a = mx[i], b = mx[j];
        if (a.w === b.w) continue;
        const k = (b.w * b.r - a.w * a.r) / (a.w - b.w);
        if (k >= 15 && k <= 50) ks.push(k);
      }
  }
  ks.sort((x, y) => x - y);
  return ks.length ? Math.max(20, Math.min(40, ks[Math.floor(ks.length / 2)])) : 30;
}

// The anchor of the effort estimate: the best set of the last ANCHOR_DAYS before now. It rolls: a best from before a long
// break says nothing about what is hard today, so after one there is no anchor until new sets are logged.
export const ANCHOR_DAYS = 84;
export const rollingAnchor = (entries, now, K = 30) =>
  entries.reduce((m, e) => (now - e.d <= ANCHOR_DAYS * 86400000 && +e.w > 0 && +e.r > 0 ? Math.max(m, +e.w * (1 + +e.r / K)) : m), 0);

// Effort inference for a single session's top set against a prior anchor e1RM, with denominator K.
export function inferEffort({ anchorE1RM, w, r, K = 30 }) {
  if (!(anchorE1RM > 0) || !(w > 0) || !(r > 0)) return null;
  const rir = K * (anchorE1RM / w - 1) - r;
  if (rir <= 1) return 2;
  if (rir >= 4) return 0;
  return 1;
}

export const flat = (v) => new Array(N).fill(v);
export const ramp = (from, to) => Array.from({ length: N }, (_, i) => from + ((to - from) * i) / (N - 1));
