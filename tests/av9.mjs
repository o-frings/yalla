import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,800)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{const out={},P=(n,sec,bad)=>FIG.pose3(n,sec,bad);
  // the mistake's faulty part travels to the 3D view (the flat figure's red part as muscle groups)
  out.fault={curl:[...new Set([0,.4,.8,1.2].flatMap(t=>P("Dumbbell Curl",t,true).fault))],good:[0,.4,.8].flatMap(t=>P("Dumbbell Curl",t,false).fault).length,tuck:[...new Set([0,.5,1,1.5].flatMap(t=>P("Chin Tuck",t,true).fault))]};
  // a one-arm exercise: the free (far) arm hangs at the side, below its shoulder; one bell
  const sw=P("One-Arm Kettlebell Swing",.5,false);out.one={free:Math.min(sw.J.L.wr[1],sw.J.R.wr[1])<sw.J.sh[1]-40,bells:sw.props.filter(p=>p.k==="sph").length};
  const tw=P("Two-Hand Kettlebell Swing",.5,false);out.two={bells:tw.props.filter(p=>p.k==="sph").length,handles:tw.props.filter(p=>p.grip).length};
  // a landmine: a plate on the bar's end, no barbell across the body
  const lm=P("Landmine Press",.5,false);out.mine={across:lm.props.filter(p=>p.k==="cyl"&&Math.abs(p.a[0]-p.b[0])>100).length,plates:lm.props.filter(p=>p.col==="plate").length};
  // a Swiss ball is a ball
  out.ball=P("Swiss-Ball Curl",.5,false).props.some(p=>p.k==="sph"&&p.r>=15);
  return out;});
ok('a mistake reports its faulty part for the 3D view (the curl\'s upper arm, the chin tuck\'s neck), the good form none', r.fault.curl.includes("Biceps")&&r.fault.tuck.includes("Neck")&&r.fault.good===0, r.fault);
ok('one-arm exercises: the free arm hangs and there is one bell; the two-hand swing holds one bell by one handle', r.one.free&&r.one.bells===1&&r.two.bells===1&&r.two.handles===1, {one:r.one,two:r.two});
ok('a landmine plate sits on its bar, with no barbell across the body', r.mine.across===0&&r.mine.plates===1, r.mine);
ok('a Swiss ball is a ball', r.ball, r);
// head and neck skin clear of the bars passing them (at most 0.5 cm of contact, a bar touching the skin)
const hc=await s.pg.evaluate(async()=>{const out={};openInfo('Back Squat');await new Promise(r=>setTimeout(r,200));const cv=document.querySelector('#infoFig canvas');
  for(const n of ["Pull-Up","Chin-Up","Muscle-Up","Overhead Press","Lat Pulldown","Back Squat"]){let P=null;const v=FIG._view3(n);await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
    const o=FIG._of[n],tm=o.tempo||FIG._fam[o.f].tempo,T=tm.reduce((a,b)=>a+b,0);let mn=1e9;
    for(let i=0;i<40;i++){P=FIG.pose3(n,T*i/40,false);const f=AV3._fig(0),bar=f.props.find(p=>p.col==="bar"&&p.grip&&Math.abs(p.a[0]-p.b[0])>40);if(!bar) continue;mn=Math.min(mn,AV3._clear(0,bar.a,bar.b)-bar.r);}
    out[n]=Math.round(mn*10)/10;}return out;});
ok('the head and neck stay clear of bars passing them (no more than 0.5 cm of contact)', Object.values(hc).every(v=>v>=-.5), hc);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
