import { boot } from './lib.mjs';
// Every exercise in 3D keeps its joints within their ranges (av3.js JOINT_RANGE: how far each bone may bend and turn
// against the one it hangs from), read at five moments of each rep. The spine, neck, elbows and knees always; nothing is
// wrung round (no turn past 150°); and the few joints still past their range (wrists turned past 30° where the forearm
// is at its own limit, feet and hips in a few drills) may not grow in number.
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,700)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,200)); const cv=document.querySelector('#infoFig canvas'); let P=null;
  const R=AV3._range(), strict=["spine_01","neck_01","Head","lowerarm_l","lowerarm_r","calf_l","calf_r"], bad=[], wrung=[], over=new Set();
  for(const n of Object.keys(FIG._of)){ const v=FIG._view3(n); await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:1,at:()=>P}});
    const o=FIG._of[n], T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0);
    for(const f of [0,.12,.25,.37,.5]){ P=FIG.pose3(n,T*f,false); const J=AV3._joints(0);
      for(const k in J){ const [sw,tw]=J[k],[ms,mt]=R[k];
        if(Math.abs(tw)>150) wrung.push(n+' '+k+' '+tw);
        if(sw>ms+1||Math.abs(tw)>mt+1){ over.add(n); if(strict.includes(k)) bad.push(n+'@'+f+' '+k+' '+sw+'/'+tw); } } } }
  return {bad, wrung, over:over.size}; });
ok('the spine, neck, elbows and knees stay within their ranges in every exercise', r.bad.length===0, r.bad.slice(0,8));
ok('no joint is wrung round (turned past 150°)', r.wrung.length===0, r.wrung.slice(0,8));
ok('exercises with any joint past its range: no more than 58', r.over<=58, r.over);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
