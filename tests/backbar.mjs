import { boot } from './lib.mjs';
// A bar on the back (squats, good mornings, calf raises): seen from the side the elbows stay under the bar, in line with
// the trunk and never out in front of it; both sides alike, the elbow folded no more than a lifter's is, and no jumps
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,900)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ measures.length=0; settings.bodyfatPct=0; settings.bodyAdj={}; openInfo('Back Squat'); await new Promise(r=>setTimeout(r,200)); const cv=document.querySelector('#infoFig canvas'),out=[]; AV3._freeze(true);
  for(const n of Object.keys(FIG._of)){ const p0=FIG.pose3(n,0,false); if(!p0||!p0.J.backBar) continue;
    for(const sex of ['male','female']){ settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:1,at:t=>FIG.pose3(n,t,false),sample:c=>FIG.pose3(n,c,false)}});
      const o={n,sex,fwd:-99,back:99,bend:0,odd:0,jump:0}; let last=null;
      for(let t=0;t<p0.T;t+=.1){ const F=FIG.pose3(n,t,false).J.f,A=AV3._armPts(t),E=AV3._elbows(t),d=q=>A[q][1].map((x,i)=>x-A[q][2][i]),l=d('l'),rr=d('r'),f=l.reduce((a,x,i)=>a+x*F[i],0);
        o.fwd=Math.max(o.fwd,f); o.back=Math.min(o.back,f); o.bend=Math.max(o.bend,E.l.bend,E.r.bend); o.odd=Math.max(o.odd,Math.abs(l[0]+rr[0]),Math.abs(l[1]-rr[1]),Math.abs(l[2]-rr[2])); if(last) o.jump=Math.max(o.jump,Math.hypot(...l.map((x,i)=>x-last[i]))); last=l; }
      out.push(o); } }
  return out; });
const list=f=>r.filter(f).map(o=>[o.n,o.sex,+o.fwd.toFixed(1),+o.back.toFixed(1),o.bend,+o.odd.toFixed(1),+o.jump.toFixed(1)]);
ok('there are lifts with a bar on the back to look at', r.length>=10, r.length);
ok('squats and calf raises: the elbow stays within 9 cm of the trunk\'s line through the hand, never well in front of the bar', !list(o=>!/Good Morning/.test(o.n)&&(o.fwd>9||o.back<-9)).length, list(o=>o.fwd>9||o.back<-9));
ok('good mornings: within 15 cm', !list(o=>/Good Morning/.test(o.n)&&(o.fwd>15||o.back<-9)).length, list(o=>/Good Morning/.test(o.n)));
ok('the elbow folds to 146° at most', !list(o=>o.bend>146).length, list(o=>o.bend>146));
ok('left and right alike', !list(o=>o.odd>1.5).length, list(o=>o.odd>1.5));
ok('no jumps from one tenth of a second to the next', !list(o=>o.jump>4).length, list(o=>o.jump>4));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
