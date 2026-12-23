import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,CP=FIG._cop,SEGs=FIG._seg,SURF=FIG._surf,MID=FIG._mid,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const elbow=j=>inc(j.S,j.E,j.Wr), heel=-SEGs.heel+1.5, toe=SEGs.toe-1.5;
  const front=(j,s)=>{const u={x:(j.S.x-j.H.x)/SEGs.torso,y:(j.S.y-j.H.y)/SEGs.torso},fw={x:-u.y,y:u.x},d=SURF.torso.f(s)+1.9;return {x:j.H.x+(j.S.x-j.H.x)*s+fw.x*d,y:j.H.y+(j.S.y-j.H.y)*s+fw.y*d,fw};};
  const torsoGap=(j,p)=>{let g=1e9;for(let s=.2;s<=.95;s+=.01){const q=front(j,s);g=Math.min(g,Math.hypot(p.x-q.x,p.y-q.y));}return g;};
  const out={};
  const rowLoad={"Bent-Over Row":.6,"Pendlay Row":.6,"Yates Row":.7,"Smith Machine Row":.6,"Backpack Bent-Over Row":.15,"T-Bar Row":.5,"Rear Delt Row":.2};
  for(const [n,L] of Object.entries(rowLoad)){const j0=P(n,0),j1=P(n,1),vert=mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)));
    out[n]={com:[f(mn(all(n,j=>C(j,L).x))),f(mx(all(n,j=>C(j,L).x)))],vert:f(vert),hang:f(elbow(j0)),touch:f(torsoGap(j1,j1.Wr)),low:f(mx(all(n,j=>j.Wr.y)))};}
  for(const n of ["One-Arm DB Row","Kettlebell Row","Kroc Row","Meadows Row"]){const j0=P(n,0),sup=n.includes("Kroc")||n.includes("Meadows")?[P(n,0).A.x-SEGs.heel,P(n,0).A2.x+SEGs.toe]:[P(n,0).A2.x-12,P(n,0).Wr2.x+8];
    out[n]={hangX:f(Math.abs(j0.Wr.x-j0.S.x)),hang:f(elbow(j0)),com:[f(mn(all(n,j=>C(j,.2).x))),f(mx(all(n,j=>C(j,.2).x)))],sup:sup.map(f),low:f(mx(all(n,j=>j.Wr.y)))};}
  for(const n of ["Chest-Supported Row","Helms Row","Seal Row"]){const j0=P(n,0),j1=P(n,1);out[n]={hangX:f(Math.abs(j0.Wr.x-j0.S.x)),hang:f(elbow(j0)),low:f(mx(all(n,j=>j.Wr.y))),still:f(mx(all(n,j=>Math.hypot(j.H.x-j0.H.x,j.H.y-j0.H.y)))),top:f(j1.Wr.y)};}
  for(const n of ["Iso-Lateral Row","Low Row Machine","Machine High Row"]){const o=O[n],H={x:0,y:-42-15*FIG._bk.s},S0=P(n,0).S,lv=F.rowsup.mpath(P(n,0).H,S0,o.mode);
    out[n]={arc:f(mx(all(n,j=>Math.abs(Math.hypot(j.Wr.x-lv.pivot.x,j.Wr.y-lv.pivot.y)-lv.R)))),reach:f(elbow(P(n,0))),endBeside:f(P(n,1).Wr.x-P(n,1).S.x)};}
  for(const n of ["Inverted Row","Inverted / Backpack Row","Towel Row"]){const j0=P(n,0),j1=P(n,1),o=O[n];
    const off=j=>{const [a,b]=j.line,L=Math.hypot(b.x-a.x,b.y-a.y);return Math.abs((b.x-a.x)*(a.y-j.H.y)-(a.x-j.H.x)*(b.y-a.y))/L;};
    out[n]={straight:f(mx(all(n,off))),heels:f(mx(all(n,j=>Math.hypot(j.Ak.x-j0.Ak.x,j.Ak.y-j0.Ak.y)))),hang:f(elbow(j0)),
      hands:o.towel?null:f(mx(all(n,j=>Math.hypot(j.Wr.x-j0.Wr.x,j.Wr.y-j0.Wr.y)))),chest:o.towel?null:f(torsoGap(j1,j1.Wr)),
      between:o.towel?true:all(n,j=>{const c=C(j,0).x;return c<j.Ak.x&&c>j.Wr.x-2;}).every(Boolean),sag:f(mx(all(n,off,true)))};}
  for(const n of ["Face Pull","Band Row","Kneeling High Cable Row"]){const o=O[n],m=F.cablestand.M[o.mode],force=F.cablestand.force(m,o);
    const cops=all(n,j=>CP(j,0,force(j))),j0=P(n,0),j1=P(n,1),Pn=F.cablestand.anchor(o),rise=all(n,j=>Math.hypot(j.Wr.x-Pn.x,j.Wr.y-Pn.y)-Math.hypot(j0.Wr.x-Pn.x,j0.Wr.y-Pn.y));
    out[n]={cop:[f(mn(cops)),f(mx(cops))],base:o.mode==="kneel"?[f(j0.toe.x),f(j0.K.x+4)]:[heel,toe],lean:f(j0.tb),rise:f(mn(rise)),reach:f(elbow(j0)),
      faceEnd:o.mode==="face"?f(j1.S.y-j1.Wr.y):null};}
  for(const n of ["Upright Row","Cable Upright Row"]){const o=O[n],j0=P(n,0),j1=P(n,1),vert=mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)));
    const bal=o.cable?all(n,j=>CP(j,0,(()=>{const Pp={x:j0.Wr.x+28,y:-8},d={x:Pp.x-j.Wr.x,y:Pp.y-j.Wr.y},l=Math.hypot(d.x,d.y);return {x:d.x/l*.3,y:d.y/l*.3,at:j.Wr};})())):all(n,j=>C(j,.3).x);
    out[n]={vert:f(vert),bal:[f(mn(bal)),f(mx(bal))],hang:f(elbow(j0)),elbowOver:f(j1.Wr.y-j1.E.y),elbowAtShoulder:f(Math.abs(j1.E.y-j1.S.y)),clear:f(mn(all(n,j=>torsoGap(j,j.Wr)))),chin:f(P(n,1,true).Wr.y-j1.Wr.y)};}
  {const n="Dumbbell Pullover",j0=P(n,0),r0=Math.hypot(j0.Wr.x-j0.S.x,j0.Wr.y-j0.S.y);
    out[n]={arc:f(mx(all(n,j=>Math.abs(Math.hypot(j.Wr.x-j.S.x,j.Wr.y-j.S.y)-r0)))),face:f(mn(all(n,j=>mn(FIG._head(j).map(p=>Math.hypot(p.x-j.Wr.x,p.y-j.Wr.y)))))),low:f(mx(all(n,j=>j.Wr.y))),end:f(P(n,1).Wr.x-P(n,1).S.x)};}
  {const n="Machine Pullover";out[n]={arm:f(mx(all(n,j=>Math.abs(Math.hypot(j.E.x-j.S.x,j.E.y-j.S.y)-SEGs.ua))))};}
  {const n="Straight-Arm Pulldown",B=F.pullover.straightBody(),j0=P(n,0),r0=Math.hypot(j0.Wr.x-j0.S.x,j0.Wr.y-j0.S.y);
    const cops=all(n,j=>CP(j,0,(()=>{const d={x:B.P.x-j.Wr.x,y:B.P.y-j.Wr.y},l=Math.hypot(d.x,d.y);return {x:d.x/l*.2,y:d.y/l*.2,at:j.Wr};})()));
    out[n]={arc:f(mx(all(n,j=>Math.abs(Math.hypot(j.Wr.x-j.S.x,j.Wr.y-j.S.y)-r0)))),cop:[f(mn(cops)),f(mx(cops))],rise:f(mn(all(n,j=>Math.hypot(j.Wr.x-B.P.x,j.Wr.y-B.P.y)-Math.hypot(j0.Wr.x-B.P.x,j0.Wr.y-B.P.y))))};}
  {const n="Renegade Row",j0=P(n,0);out[n]={still:f(mx(all(n,j=>Math.hypot(j.S.x-j0.S.x,j.S.y-j0.S.y)+Math.hypot(j.H.x-j0.H.x,j.H.y-j0.H.y)))),far:f(mx(all(n,j=>Math.hypot(j.Wr2.x-j0.Wr2.x,j.Wr2.y-j0.Wr2.y)))),
    com:all(n,j=>{const c=C(j,0).x;return c>j.toe.x&&c<j.Wr2.x;}).every(Boolean),hang:f(elbow(j0))};}
  out._names=Object.keys(O).filter(k=>/Row|Pull|Pulldown|Pullover/.test(k)).filter(k=>!["Seated Row","Single-Arm Cable Row","Lat Pulldown","Underhand Lat Pulldown","Neutral-Grip Lat Pulldown"].includes(k)).map(k=>[k,!!FIG._bad(k),FIG._cues(k).c.length]);
  return out; });
const R=r, between=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Bent-Over Row","Pendlay Row","Yates Row","Smith Machine Row","Backpack Bent-Over Row","T-Bar Row","Rear Delt Row"]){const v=R[n],arc=n==="T-Bar Row";
  ok(n+': lifter and load balanced over the foot, the load '+(arc?'on its arc':'straight up')+', hanging from straight arms, touching the body at the top, off the floor', between(v.com,-5,19)&&(arc||v.vert<.05)&&v.hang>160&&(n==="Rear Delt Row"||v.touch<(arc?9:4.5))&&v.low<=(n==="Pendlay Row"?-21.5:-10), v);}
ok('Pendlay row: every rep starts from the floor (plates resting on it)', Math.abs(R["Pendlay Row"].low+22)<.6, R["Pendlay Row"].low);
for(const n of ["One-Arm DB Row","Kettlebell Row","Kroc Row","Meadows Row"]){const v=R[n];ok(n+': the weight hangs straight under the shoulder from a straight arm, stays off the floor, and the body is balanced on its supports', v.hangX<.6&&v.hang>160&&v.low<-6&&v.com[0]>v.sup[0]&&v.com[1]<v.sup[1], v);}
for(const n of ["Chest-Supported Row","Helms Row","Seal Row"]){const v=R[n];ok(n+': the body stays on the pad, the weight hangs straight down from straight arms and stays off the floor', v.still<.05&&v.hangX<.6&&v.hang>160&&v.low<-8, v);}
ok('Seal row: the bar rises to the underside of the bench', R["Seal Row"].top>-84&&R["Seal Row"].top<=-79, R["Seal Row"].top);
for(const n of ["Iso-Lateral Row","Low Row Machine","Machine High Row"]){const v=R[n];ok(n+': the handle swings on the lever\'s circle from a full reach to beside the body', v.arc<.05&&v.reach>155&&Math.abs(v.endBeside)<20, v);}
for(const n of ["Inverted Row","Inverted / Backpack Row","Towel Row"]){const v=R[n];ok(n+': a straight body pivoting on fixed heels'+(v.hands==null?'':', hands fixed on the bar, the chest reaching it, the centre of mass between heels and hands')+'; the mistake sags', v.straight<.05&&v.heels<.05&&v.hang>160&&(v.hands==null||(v.hands<.05&&v.chest<4.5&&v.between))&&v.sag>4, v);}
for(const n of ["Face Pull","Band Row","Kneeling High Cable Row"]){const v=R[n];ok(n+': with the pull counted, the centre of pressure stays on the '+(n.includes("Kneeling")?'knees and shins':'foot')+'; a small lean back; the cable or band only lengthens', v.cop[0]>v.base[0]&&v.cop[1]<v.base[1]&&v.lean<=2&&v.lean>-30&&v.rise>-.05&&v.reach>155, v);}
ok('Face pull: the hands finish beside the head, above the shoulders', R["Face Pull"].faceEnd>12, R["Face Pull"].faceEnd);
for(const n of ["Upright Row","Cable Upright Row"]){const v=R[n];ok(n+': the bar rises straight up, clear of the body; balanced over the foot; the elbows lead to about shoulder height; the mistake pulls it higher', v.vert<.05&&v.clear>.5&&between(v.bal,-5,19)&&v.hang>150&&v.elbowOver>0&&v.elbowAtShoulder<10&&v.chin<-3, v);}
ok('Dumbbell pullover: the weight sweeps a circle about the shoulder, behind the head, never near the face, off the floor', R["Dumbbell Pullover"].arc<.05&&R["Dumbbell Pullover"].face>10&&R["Dumbbell Pullover"].low<-20&&R["Dumbbell Pullover"].end<-40, R["Dumbbell Pullover"]);
ok('Machine pullover: the elbow turns about the shoulder', R["Machine Pullover"].arm<.05, R["Machine Pullover"]);
ok('Straight-arm pulldown: arms long on a circle about the shoulder; the centre of pressure on the foot with the cable counted; the cable only lengthens', R["Straight-Arm Pulldown"].arc<.05&&between(R["Straight-Arm Pulldown"].cop,-5,19)&&R["Straight-Arm Pulldown"].rise>-.05, R["Straight-Arm Pulldown"]);
ok('Renegade row: the body and the supporting hand stay still; the centre of mass between toes and that hand', R["Renegade Row"].still<.05&&R["Renegade Row"].far<.05&&R["Renegade Row"].com, R["Renegade Row"]);
ok('every batch-B exercise has a figure, cues and a mistake', r._names.length>=30&&r._names.every(x=>x[1]&&x[2]>=3), r._names.filter(x=>!x[1]||x[2]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
