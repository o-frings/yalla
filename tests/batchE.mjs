import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SEGs=FIG._seg,MID=FIG._mid,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const knee=j=>inc(j.H,j.K,j.A||j.Ak),still=(n,k)=>{const j0=P(n,0);return f(mx(all(n,j=>d(j[k],j0[k]))));},foot=j=>j.A||j.Ak;
  const out={};
  for(const n of ["Leg Press","Seated Leg Press","Single-Leg Leg Press"]){const m=F.legpress.M[O[n].mode],dv={x:Math.cos(m.rail*D),y:-Math.sin(m.rail*D)},j0=P(n,0),j1=P(n,1);
    out[n]={hip:still(n,"H"),rail:f(mx(all(n,j=>Math.abs((j.Ak.x-j.H.x)*dv.y-(j.Ak.y-j.H.y)*dv.x)))),plate:f(mx(all(n,j=>Math.abs((j.plate.x-j0.plate.x)*dv.y-(j.plate.y-j0.plate.y)*dv.x)))),top:f(knee(j0)),bottom:f(knee(j1)),bad:f(d(P(n,1,true).H,j0.H))};}
  {const n="Leg-Press Calf Raise",m=F.legpress.M.calf,dv={x:Math.cos(m.rail*D),y:-Math.sin(m.rail*D)},j0=P(n,0),j1=P(n,1);out[n]={legs:f(still(n,"H")+still(n,"K")+still(n,"Ak")),plate:f(mx(all(n,j=>Math.abs((j.plate.x-j0.plate.x)*dv.y-(j.plate.y-j0.plate.y)*dv.x)))),travel:f((j1.plate.x-j0.plate.x)*dv.x+(j1.plate.y-j0.plate.y)*dv.y)};}
  {const n="Hack Squat",m=F.machsquat.M.hack,e={x:Math.sin(m.rail*D),y:Math.cos(m.rail*D)},j0=P(n,0),j1=P(n,1);out[n]={line:f(mx(all(n,j=>Math.abs((j.H.x-j0.H.x)*e.y-(j.H.y-j0.H.y)*e.x)))),tb:f(mx(all(n,j=>Math.abs(j.tb-j0.tb)))),feet:f(mx(all(n,j=>d(foot(j),foot(j0))))),bottom:f(knee(j1)),top:f(knee(j0))};}
  for(const n of ["Pendulum Squat","V-Squat"]){const m=F.machsquat.M[O[n].mode],j0=P(n,0),j1=P(n,1),Pa=F.machsquat.path(m,{x:0,y:-SEGs.ankle});out[n]={arc:f(mx(all(n,j=>Math.abs(d(j.H,Pa.pivot)-Pa.r)))),feet:f(mx(all(n,j=>d(foot(j),foot(j0))))),bottom:f(knee(j1)),drop:f(j1.H.y-j0.H.y)};}
  {const n="Belt Squat",j1=P(n,1);out[n]={com:[f(mn(all(n,j=>C(j,.8,j.L).x))),f(mx(all(n,j=>C(j,.8,j.L).x)))],hang:f(mx(all(n,j=>Math.abs(j.L.x-j.H.x)))),bottom:f(knee(j1))};}
  {const n="Smith Machine Squat",j0=P(n,0),j1=P(n,1);out[n]={rail:f(mx(all(n,j=>Math.abs(j.L.x-j0.L.x)))),feet:f(mx(all(n,j=>d(foot(j),foot(j0))))),ahead:f(MID-j0.L.x),deep:f(j1.H.y-j1.K.y)};}
  for(const n of ["Leg Extension","Single-Leg Leg Extension"]){const j0=P(n,0),j1=P(n,1),p0=F.legext.pad(j0);out[n]={knee:still(n,"K"),pad:f(mx(all(n,j=>Math.abs(d(F.legext.pad(j),j.K)-d(p0,j0.K))))),start:f(knee(j0)),end:f(knee(j1))};}
  for(const n of ["Lying Leg Curl","Leg Curl","Seated Leg Curl","Standing Leg Curl"]){const j0=P(n,0),j1=P(n,1),p0=F.legcurl.pad(j0),st=O[n].mode==="standing";
    out[n]={knee:st?null:still(n,"K"),pad:f(mx(all(n,j=>Math.abs(d(F.legcurl.pad(j),j.K)-d(p0,j0.K))))),start:f(knee(j0)),end:f(knee(j1)),
      com:st?[f(mn(all(n,j=>C(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0).x))),f(mx(all(n,j=>C(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0).x)))]:null};}
  for(const n of ["Standing Calf Raise","Calf Raises","Single-Leg Calf Raise","Smith Machine Calf Raise","Seated Calf Raise","Seated Dumbbell Calf Raise","Donkey Calf Raise"]){const m=F.calf.M[O[n].mode],B={x:MID,y:-F.calf.step*FIG._bk.s};
    const ball=j=>{const r=Math.atan2(j.toe.y-j.Ak.y,j.toe.x-j.Ak.x),t={x:Math.cos(r),y:Math.sin(r)},up={x:t.y,y:-t.x};return {x:j.Ak.x+t.x*14.5-up.x*SEGs.ankle,y:j.Ak.y+t.y*14.5-up.y*SEGs.ankle};};
    const heel=j=>{const r=Math.atan2(j.toe.y-j.Ak.y,j.toe.x-j.Ak.x),t={x:Math.cos(r),y:Math.sin(r)},up={x:t.y,y:-t.x};return j.Ak.y-t.y*5.4-up.y*SEGs.ankle;};
    const stand=!m.seat&&!m.donkey,L=m.load||0;out[n]={ball:f(mx(all(n,j=>d(ball(j),B)))),low:f(heel(P(n,0))-B.y),high:f(B.y-heel(P(n,1))),com:stand?[f(mn(all(n,j=>C(j,L,j.L).x-B.x))),f(mx(all(n,j=>C(j,L,j.L).x-B.x)))]:null};}
  {const n="Tibialis Raise",j0=P(n,0),j1=P(n,1);out[n]={lift:f(Math.atan2(j1.toe.y-j1.Ak.y,j1.toe.x-j1.Ak.x)/D)};}
  for(const n of ["Hip Thrust","Single-Leg Hip Thrust","Hip Thrust Machine","Glute Bridge","Single-Leg Glute Bridge","Smith Machine Hip Thrust"]){const m=F.hipthrust.M[O[n].mode],j0=P(n,0),j1=P(n,1);
    out[n]={shoulder:m.smith?f(mx(all(n,j=>Math.abs(j.S.y-j0.S.y)))):still(n,"S"),feet:still(n,"A"),line:f(180-inc(j1.S,j1.H,j1.K)),shin:f(Math.abs(j1.A.x-j1.K.x)),bar:f(mx(all(n,j=>Math.abs(d(j.L,j.H)-d(j0.L,j0.H))))),smith:m.smith?f(mx(all(n,j=>Math.abs(j.L.x-j0.L.x)))):null,rise:f(j0.H.y-j1.H.y),bad:f(j1.H.y-P(n,1,true).H.y)};}
  {const n="Sumo Deadlift";out[n]={bar:f(mx(all(n,j=>Math.abs(j.Wr.x-MID)))),com:[f(mn(all(n,j=>C(j,1).x))),f(mx(all(n,j=>C(j,1).x)))]};}
  const L=["Leg Press","Seated Leg Press","Single-Leg Leg Press","Leg-Press Calf Raise","Hack Squat","Pendulum Squat","V-Squat","Belt Squat","Smith Machine Squat","Leg Extension","Single-Leg Leg Extension","Lying Leg Curl","Leg Curl","Seated Leg Curl","Standing Leg Curl","Standing Calf Raise","Calf Raises","Single-Leg Calf Raise","Smith Machine Calf Raise","Seated Calf Raise","Seated Dumbbell Calf Raise","Donkey Calf Raise","Tibialis Raise","Hip Thrust","Single-Leg Hip Thrust","Smith Machine Hip Thrust","Hip Thrust Machine","Glute Bridge","Single-Leg Glute Bridge","Sumo Deadlift"];
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);
  // natural bends: an elbow folds the forearm toward the front of the upper arm, a knee folds the shank toward the back
  // of the thigh (bar-on-back grips excepted: there the arm angles out toward the viewer)
  const wrong=[];L.filter(k=>!/Smith Machine (Squat|Calf)/.test(k)).forEach(n=>{for(const bad of [false,true]) for(let i=0;i<=20;i++){const j=P(n,i/20,bad);
    const arm=(S,E,W)=>{if(!S||!E||!W) return;const Lu=d(E,S),T={x:(E.x-S.x)/Lu,y:(E.y-S.y)/Lu},nn={x:T.y,y:-T.x},l2=d(W,E),fx=(W.x-E.x)/l2,fy=(W.y-E.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,fx*T.x+fy*T.y)))/D>8&&fx*nn.x+fy*nn.y<0) wrong.push(n+(bad?' (mistake)':'')+' elbow t='+i/20);};
    const leg=(H,K,A)=>{if(!H||!K||!A) return;const Lt=d(H,K),T={x:(H.x-K.x)/Lt,y:(H.y-K.y)/Lt},nf={x:-T.y,y:T.x},l2=d(A,K),sx=(A.x-K.x)/l2,sy=(A.y-K.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,-(sx*T.x+sy*T.y))))/D>8&&sx*nf.x+sy*nf.y>0) wrong.push(n+(bad?' (mistake)':'')+' knee t='+i/20);};
    arm(j.Sa||j.S,j.E,j.Wr);arm(j.Sa||j.S,j.E2,j.Wr2);leg(j.H,j.K,j.A||j.Ak);leg(j.H,j.K2,j.A2);}});
  out._bends=[...new Set(wrong.map(x=>x.replace(/ t=.*/,'')))];return out;});
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Leg Press","Seated Leg Press","Single-Leg Leg Press"]){const v=R[n];ok(n+': hips still on the seat; the feet ride the rail\'s line and the platform moves only along it; knees from about 165° (not locked) to about 85°; the mistake lifts the hips', v.hip<.05&&v.rail<.05&&v.plate<.05&&v.top>160&&v.top<170&&Math.abs(v.bottom-85)<3&&v.bad>4, v);}
{const v=R["Leg-Press Calf Raise"];ok('Leg-press calf raise: the legs still, the ankles push the platform up its rail', v.legs<.05&&v.plate<.05&&v.travel>4, v);}
{const v=R["Hack Squat"];ok('Hack squat: hips on the sled\'s straight line, the trunk at the pad\'s angle, feet fixed; knees from nearly straight to 75°', v.line<.05&&v.tb<.05&&v.feet<.05&&Math.abs(v.bottom-75)<1&&v.top>160, v);}
for(const n of ["Pendulum Squat","V-Squat"]){const v=R[n];ok(n+': the hips on the lever\'s arc, feet fixed, sinking to knees at 75°', v.arc<.05&&v.feet<.05&&Math.abs(v.bottom-75)<1&&v.drop>15, v);}
{const v=R["Belt Squat"];ok('Belt squat: the load hangs straight below the hips; lifter and load over mid-foot in every frame; deep knees', in_(v.com,MIDv(7)-.5,MIDv(7)+.5)&&v.hang<.05&&v.bottom<90, v);}
function MIDv(x){return x;}
{const v=R["Smith Machine Squat"];ok('Smith squat: the bar on its vertical rail, the feet forward of it and fixed; hips to below the knees', v.rail<.05&&v.feet<.05&&v.ahead>10&&v.deep>0, v);}
for(const n of ["Leg Extension","Single-Leg Leg Extension"]){const v=R[n];ok(n+': the knee on the machine\'s axis; the pad turns about it on the shin; from 85° of bend to straight', v.knee<.05&&v.pad<.05&&Math.abs(v.start-85)<2&&v.end>174, v);}
for(const n of ["Lying Leg Curl","Leg Curl","Seated Leg Curl","Standing Leg Curl"]){const v=R[n];ok(n+': '+(v.knee!=null?'the knee on the axis; ':'balanced over the standing foot as the leg curls; ')+'the pad turns about the knee; from a straight leg to a deep curl', (v.knee==null||v.knee<.05)&&v.pad<.05&&v.start>170&&v.end<100&&(!v.com||in_(v.com,6.5,7.5)), v);}
for(const n of ["Standing Calf Raise","Calf Raises","Single-Leg Calf Raise","Smith Machine Calf Raise","Seated Calf Raise","Seated Dumbbell Calf Raise","Donkey Calf Raise"]){const v=R[n];ok(n+': the ball of the foot stays on the step\'s edge; the heel drops below it for the stretch and rises well above'+(v.com?'; body and load stay over the ball of the foot':''), v.ball<.05&&v.low>0&&v.high>5&&(!v.com||in_(v.com,-.5,.5)), v);}
ok('Tibialis raise: the toes lift about 28°', Math.abs(R["Tibialis Raise"].lift+28)<1, R["Tibialis Raise"]);
for(const n of ["Hip Thrust","Single-Leg Hip Thrust","Hip Thrust Machine","Glute Bridge","Single-Leg Glute Bridge","Smith Machine Hip Thrust"]){const v=R[n];ok(n+': '+(v.smith!=null?'the bar on its vertical rail, the back sliding on the bench\'s edge':'the shoulders pivot in place')+'; feet fixed; at the top shoulder, hip and knee in line with the shins upright; the load rides on the hips; the mistake arches past the line', v.shoulder<.05&&v.feet<.05&&v.line<3&&v.shin<2.5&&v.bar<.05&&(v.smith==null||v.smith<.05)&&v.rise>15&&v.bad>3, v);}
ok('Sumo deadlift: the bar straight up over mid-foot; lifter and bar balanced over the foot', R["Sumo Deadlift"].bar<.05&&in_(R["Sumo Deadlift"].com,-5,19), R["Sumo Deadlift"]);
ok('every batch-D1 exercise has a figure, cues and a mistake', r._names.length===30&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('every batch-D1 figure bends elbows and knees the way they bend', r._bends.length===0, r._bends);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
