import { boot } from './lib.mjs';
// Every exercise in 3D keeps its joints within their ranges (av3.js JOINT_RANGE: how far each bone may bend and turn
// against the one it hangs from), read at five moments of each rep. The spine, neck, elbows and knees always; nothing is
// wrung round (no turn past 150°); and the few joints still past their range (wrists turned past 30° where the forearm
// is at its own limit, feet and hips in a few drills) may not grow in number. The upper arm's turn about its length is
// read from the hanging arm, and for an arm raised overhead or out to the side that reading passes a half turn with the
// shoulder in a natural place; so instead of a range on it the elbow is checked: bent 30° or more, the forearm folds
// within 30° of the elbow's hinge (never sideways or backward on the upper arm), in all but a few exercises.
const HINGE_MAX=1;
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,700)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,200)); const cv=document.querySelector('#infoFig canvas'); let P=null;
  const R=AV3._range(), strict=["spine_01","neck_01","Head","lowerarm_l","lowerarm_r","calf_l","calf_r"], bad=[], wrung=[], over=new Set(), hinge=new Set(), UA=/^upperarm_/;
  for(const n of Object.keys(FIG._of)){ const v=FIG._view3(n); await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
    const o=FIG._of[n], T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0);
    for(const f of [0,.12,.25,.37,.5]){ P=FIG.pose3(n,T*f,false); const J=AV3._joints(0),E=AV3._elbows(0);
      for(const s of ['l','r']) if(E[s].bend>=30&&E[s].off>30) hinge.add(n+' '+s+' '+E[s].bend+'/'+E[s].off);
      for(const k in J){ const [sw,tw]=J[k],[ms,mt]=R[k],t2=UA.test(k)?0:tw;
        if(Math.abs(t2)>150) wrung.push(n+' '+k+' '+tw);
        if(sw>ms+1||Math.abs(t2)>mt+1){ over.add(n); if(strict.includes(k)) bad.push(n+'@'+f+' '+k+' '+sw+'/'+tw); } } } }
  return {bad, wrung, over:over.size, hinge:[...new Set([...hinge].map(x=>x.split(' ').slice(0,-2).join(' ')))], hingeAll:[...hinge]}; });
ok('the spine, neck, elbows and knees stay within their ranges in every exercise', r.bad.length===0, r.bad.slice(0,8));
ok('no joint is wrung round (turned past 150°)', r.wrung.length===0, r.wrung.slice(0,8));
ok('exercises with any joint past its range: no more than 37', r.over<=37, r.over);
ok('elbows fold on their hinge: bent 30° or more, the forearm within 30° of it, in all but '+HINGE_MAX+' exercises', r.hinge.length<=HINGE_MAX, {n:r.hinge.length,list:r.hingeAll.slice(0,12)});
ok('no page errors', s.errs.length===0, s.errs); await s.close();
