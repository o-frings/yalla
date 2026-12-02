import { boot } from './lib.mjs';
// Each muscle can be sized on its own (Adjust → Muscle sizes, −1 … +1): the change shows in that part's girth, about a
// tenth either way, leaves the rest alone, and a smaller muscle never pushes the arms out from the body
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,500)); const cv=document.querySelector('#infoFig canvas');
  const at=async m=>{ const b=avatarBody(); b.msz=m; await AV3.show(cv,b,{},()=>{},()=>{},{}); return Object.assign({armx:AV3._armx()},AV3._measure()); };
  const o=await at({}), out={o};
  for(const [g,k] of [["Biceps","arm"],["Chest","chest"],["Quads","thigh"],["Calves","calf"]]){ const up=await at({[g]:1}), dn=await at({[g]:-1}); out[g]={k, up:up[k]/o[k], dn:dn[k]/o[k], other:Math.abs(up[k==="chest"?"arm":"chest"]-o[k==="chest"?"arm":"chest"]), armx:Math.max(dn.armx,(await at({[g]:-1})).armx)}; }
  return out; });
const parts=["Biceps","Chest","Quads","Calves"];
ok('a bigger or smaller muscle shows in its girth (2–17% either way; a tape goes round the outside, so a dent and a bulge differ)', parts.every(g=>r[g].up>1.02&&r[g].up<1.17&&r[g].dn<.98&&r[g].dn>.83), parts.map(g=>[g,r[g].up.toFixed(3),r[g].dn.toFixed(3)]));
ok('sizing one muscle leaves the others alone', parts.every(g=>r[g].other<.3), parts.map(g=>[g,r[g].other.toFixed(2)]));
ok('a smaller muscle never pushes the arms out', parts.every(g=>r[g].armx<=r.o.armx+1e-6), parts.map(g=>[g,r[g].armx]));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
