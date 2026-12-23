import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,CP=FIG._cop,SEGs=FIG._seg,SURF=FIG._surf,MID=FIG._mid,BK=FIG._bk,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const elbow=j=>inc(j.Sa||j.S,j.E,j.Wr), heel=-SEGs.heel+1.5, toe=SEGs.toe-1.5;
  // signed clearance of a point outside a limb's drawn surface (outline included); null when it is off the limb's length
  const clear=(a,b,limb,p)=>{const sf=SURF[limb],L=dist(a,b),T={x:(b.x-a.x)/L,y:(b.y-a.y)/L},n={x:-T.y,y:T.x},sv=((p.x-a.x)*T.x+(p.y-a.y)*T.y)/L;if(sv<0||sv>1) return null;const v=(p.x-a.x)*n.x+(p.y-a.y)*n.y;return v>=0?v-(sf.f(sv)+1.9):-v-(sf.b(sv)+1.9);};
  const body=(j,p)=>{const c=[clear(j.H,j.St||j.S,"torso",p),clear(j.K,j.H,"thigh",p)].filter(v=>v!=null);return c.length?mn(c):99;};
  const head=(j,p)=>mn(FIG._head(j).map(q=>dist(p,q)));
  const segDist=(p,a,b)=>{const L2=(b.x-a.x)**2+(b.y-a.y)**2,t=Math.max(0,Math.min(1,((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/L2));return dist(p,{x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});};
  const rise=(n,Pp,t0)=>{const j0=P(n,t0||0);return mn(all(n,j=>dist(j.Wr,Pp)-dist(j0.Wr,Pp)));};
  const forceTo=(Pp,k)=>j=>{const d={x:Pp.x-j.Wr.x,y:Pp.y-j.Wr.y},l=Math.hypot(d.x,d.y);return {x:d.x/l*k,y:d.y/l*k,at:j.Wr};};
  const still=(n,key)=>{const j0=P(n,0);return f(mx(all(n,j=>dist(j[key],j0[key]))));};
  const out={};
  for(const n of ["Triceps Pushdown","Rope Pushdown","Single-Arm Cable Pushdown","Reverse-Grip Pushdown"]){const m=F.pushdown.M[O[n].mode],Pp=F.pushdown.P,cops=all(n,j=>CP(j,0,forceTo(Pp,m.f)(j))),j0=P(n,0),j1=P(n,1);
    out[n]={cop:[f(mn(cops)),f(mx(cops))],elbow:still(n,"E"),rise:f(rise(n,Pp)),face:f(mn(all(n,j=>mn(FIG._head(j).map(q=>segDist(q,j.Wr,Pp)))))),above:f(j0.E.y-j0.Wr.y),lock:f(elbow(j1)),clear:f(mn(all(n,j=>body(j,j.Wr)))),bad:f(mx(all(n,j=>dist(j.E,j0.E),true)))};}
  {const n="Overhead Triceps Extension",j0=P(n,0),j1=P(n,1);out[n]={elbow:still(n,"E"),head:f(mn(all(n,j=>head(j,j.Wr)))),lock:f(elbow(j0)),deep:f(elbow(j1)),bad:f(mx(all(n,j=>dist(j.E,j0.E),true)))};}
  {const n="Rope Overhead Triceps Extension",Pp=F.ohext.P,cops=all(n,j=>CP(j,0,forceTo(Pp,.15)(j))),j0=P(n,0),j1=P(n,1),b=F.ohext.base();
    const back=j=>{const u={x:(j.S.x-j.H.x)/SEGs.torso,y:(j.S.y-j.H.y)/SEGs.torso},bk={x:u.y,y:-u.x};let g=1e9;for(let sv=.3;sv<=1;sv+=.02){const q={x:j.H.x+(j.S.x-j.H.x)*sv+bk.x*(SURF.torso.b(sv)+1.9),y:j.H.y+(j.S.y-j.H.y)*sv+bk.y*(SURF.torso.b(sv)+1.9)};g=Math.min(g,segDist(q,j.Wr,Pp));}return g;};
    out[n]={cop:[f(mn(cops)),f(mx(cops))],base:b.map(f),elbow:still(n,"E"),head:f(mn(all(n,j=>head(j,j.Wr)))),cable:f(mn(all(n,back))),rise:f(rise(n,Pp,1)),lock:f(elbow(j0)),lean:f(j0.tb)};}
  for(const n of ["Skull Crusher","Lying Dumbbell Triceps Extension","JM Press"]){const j0=P(n,0),j1=P(n,1);
    out[n]={elbow:n==="JM Press"?null:still(n,"E"),head:f(mn(all(n,j=>head(j,j.Wr)))),chest:f(mn(all(n,j=>body(j,j.Wr)))),lock:f(elbow(j0)),deep:f(elbow(j1)),toFeet:f(j1.E.x-j1.S.x),
      straight:n==="JM Press"?f(mx(all(n,j=>segDist(j.Wr,j0.Wr,j1.Wr)))):null,badHead:f(mn(all(n,j=>head(j,j.Wr),true)))};}
  {const n="Triceps Kickback",j0=P(n,0),j1=P(n,1),sup=[j0.A2.x-12,j0.Wr2.x+8];out[n]={elbow:still(n,"E"),hang:f(Math.abs(j0.Wr.x-j0.E.x)),lock:f(elbow(j1)),level:f(Math.abs(j0.E.y-j0.S.y)),com:[f(mn(all(n,j=>C(j,.1).x))),f(mx(all(n,j=>C(j,.1).x)))],sup:sup.map(f),low:f(mx(all(n,j=>j.Wr.y)))};}
  {const n="Cable Triceps Kickback",Pp=F.kickback.P,cops=all(n,j=>CP(j,0,forceTo(Pp,.08)(j))),j0=P(n,0),j1=P(n,1);out[n]={cop:[f(mn(cops)),f(mx(cops))],elbow:still(n,"E"),hang:f(Math.abs(j0.Wr.x-j0.E.x)),lock:f(elbow(j1)),rise:f(rise(n,Pp))};}
  for(const n of ["Bench Dip","Chair Dips"]){const j0=P(n,0),j1=P(n,1),edge=F.benchdip.W.x+2,feet=j=>j.Ak||j.A;
    out[n]={vert:f(mx(all(n,j=>Math.abs(j.S.x-j0.S.x)))),hands:still(n,"Wr"),feet:f(mx(all(n,j=>dist(feet(j),feet(j0))))),com:all(n,j=>{const c=C(j,0).x;return c>j.Wr.x&&c<feet(j).x;}).every(Boolean),
      glute:f(mn(all(n,j=>j.H.y>-47-16?j.H.x-15*BK.s*BK.hips-edge:99))),level:f(j1.E.y-j1.S.y),deep:f(elbow(j1)),lock:f(elbow(j0)),elbowBack:f(j1.E.x-j1.S.x),bad:f(P(n,1,true).S.y-P(n,1,true).E.y)};}
  {const n="Machine Dip",H={x:0,y:-42-15*BK.s},S0=P(n,0).S,lv=F.mdip.path(S0),j0=P(n,0),j1=P(n,1);out[n]={arc:f(mx(all(n,j=>Math.abs(dist(j.Wr,lv.pivot)-lv.R)))),start:f(elbow(j0)),back:f(j0.E.x-j0.S.x),lock:f(elbow(j1))};}
  {const n="Machine Triceps Extension",j0=P(n,0),j1=P(n,1);out[n]={elbow:still(n,"E"),face:f(mn(all(n,j=>head(j,j.Wr)))),lock:f(elbow(j1))};}
  for(const n of ["Front Raise","Cable Front Raise"]){const o=O[n],v=o.cable?all(n,j=>CP(j,0,forceTo(F.frontraise.P,.1)(j))):all(n,j=>C(j,.15).x),j1=P(n,1);
    out[n]={bal:[f(mn(v)),f(mx(v))],top:f(j1.Wr.y-j1.S.y),high:f(mn(all(n,j=>j.Wr.y-j.S.y))),lean:f(mn(all(n,j=>j.tb))),rise:o.cable?f(rise(n,F.frontraise.P)):0};}
  {const n="Prone Y-Raise",j0=P(n,0),j1=P(n,1),ang=Math.atan2(j1.Wr.x-j1.S.x,-(j1.Wr.y-j1.S.y))/D;out[n]={body:still(n,"H"),hang:f(Math.abs(j0.Wr.x-j0.S.x)),inline:f(Math.abs(ang-j1.tb)),low:f(mx(all(n,j=>j.Wr.y)))};}
  for(const n of ["Barbell Shrug","Dumbbell Shrug","Machine Shrug","Cable Shrug"]){const L={bar:.6,db:.5,machine:.6,cable:.4}[O[n].mode],j0=P(n,0),j1=P(n,1),h0=FIG._head(j0)[0],c=all(n,j=>C(j,L).x);
    out[n]={com:[f(mn(c)),f(mx(c))],head:f(mx(all(n,j=>dist(FIG._head(j)[0],h0)))),trunk:still(n,"St"),up:f(j0.S.y-j1.S.y),vert:f(mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)))),with:f(mx(all(n,j=>Math.abs((j0.Wr.y-j.Wr.y)-(j0.S.y-j.S.y))))),
      hang:f(elbow(j1)),clear:O[n].mode==="bar"?f(mn(all(n,j=>body(j,j.Wr)))):null,bad:f(elbow(P(n,1,true)))};}
  {const n="Kelso Shrug",j0=P(n,0),j1=P(n,1);out[n]={body:still(n,"S"),move:f(dist(j1.Sa,j0.Sa)),hangX:f(mx(all(n,j=>Math.abs(j.Wr.x-j.Sa.x)))),hang:f(elbow(j1))};}
  const C1=["Triceps Pushdown","Rope Pushdown","Single-Arm Cable Pushdown","Reverse-Grip Pushdown","Overhead Triceps Extension","Rope Overhead Triceps Extension","Skull Crusher","Lying Dumbbell Triceps Extension","JM Press","Triceps Kickback","Cable Triceps Kickback","Bench Dip","Chair Dips","Machine Dip","Machine Triceps Extension","Front Raise","Cable Front Raise","Prone Y-Raise","Barbell Shrug","Dumbbell Shrug","Machine Shrug","Cable Shrug","Kelso Shrug"];
  out._names=C1.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);
  return out; });
const R=r, between=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Triceps Pushdown","Rope Pushdown","Single-Arm Cable Pushdown","Reverse-Grip Pushdown"]){const v=R[n];
  ok(n+': with the cable counted, the centre of pressure stays on the foot; the upper arm stays still; forearm from above level to lockout, in front of the body; the cable only lengthens and clears the face; the mistake moves the elbow', between(v.cop,-5,19)&&v.face>2&&v.elbow<.05&&v.above>0&&v.lock>168&&v.clear>.5&&v.rise>-.05&&v.bad>8, v);}
{const v=R["Overhead Triceps Extension"];ok('Overhead extension (seated): the elbows stay up and still; the weight passes behind the head, clear of it; full lockout and a deep bend; the mistake lets the elbows drift', v.elbow<.05&&v.head>8&&v.lock>170&&v.deep<50&&v.bad>8, v);}
{const v=R["Rope Overhead Triceps Extension"];ok('Rope overhead extension: the centre of pressure between the feet with the cable counted; the elbows still; the rope clear of the head; the cable clear of the back; the cable only lengthens', v.cop[0]>v.base[0]&&v.cop[1]<v.base[1]&&v.elbow<.05&&v.head>8&&v.cable>3&&v.rise>-.05&&v.lock>170, v);}
for(const n of ["Skull Crusher","Lying Dumbbell Triceps Extension"]){const v=R[n];ok(n+': the upper arms stay still, tipped back; the weight (plates included) stays clear of the head and the chest; lockout and a deep bend', v.elbow<.05&&v.head>(n==='Skull Crusher'?16:12)&&v.chest>.5&&v.lock>170&&v.deep<100, v);}
{const v=R["JM Press"];ok('JM press: the bar comes down in a straight line toward the chin, the elbows travel toward the feet, the bar stops clear of the face and throat; the mistake drops it closer to the face', v.straight<.05&&v.toFeet>5&&v.head>8&&v.chest>.5&&v.lock>165&&v.badHead<v.head-3, v);}
{const v=R["Triceps Kickback"];ok('Kickback: the upper arm level and still; the forearm hangs straight down at the start and straightens fully; the body balanced on its three points; the weight off the floor', v.elbow<.05&&v.level<4&&v.hang<.5&&v.lock>170&&v.com[0]>v.sup[0]&&v.com[1]<v.sup[1]&&v.low<-6, v);}
{const v=R["Cable Triceps Kickback"];ok('Cable kickback: the centre of pressure on the foot with the cable counted; the upper arm still; the cable only lengthens', between(v.cop,-5,19)&&v.elbow<.05&&v.hang<.5&&v.lock>170&&v.rise>-.05, v);}
for(const n of ["Bench Dip","Chair Dips"]){const v=R[n];ok(n+': the shoulders travel straight down; hands and feet stay put with the centre of mass between them; the hips clear the bench; the elbows at 90° at the bottom, the upper arm less than 30° below level, the elbows bending back; the mistake sinks the shoulders below the elbows', v.vert<.05&&v.hands<.05&&v.feet<.05&&v.com&&v.glute>0&&v.level>0&&v.level<16.75&&Math.abs(v.deep-90)<1&&v.lock>165&&v.elbowBack<0&&v.bad>8, v);}
{const v=R["Machine Dip"];ok('Machine dip: the handles follow the lever\'s circle from elbows bent about 90° (pointing back) to straight arms', v.arc<.05&&Math.abs(v.start-90)<6&&v.back<0&&v.lock>165, v);}
{const v=R["Machine Triceps Extension"];ok('Machine triceps extension: the elbow stays on the pad; the handle stays clear of the face; full lockout', v.elbow<.05&&v.face>8&&v.lock>170, v);}
for(const n of ["Front Raise","Cable Front Raise"]){const v=R[n];ok(n+': body and weight balanced over the foot in every frame'+(n.includes("Cable")?' (the cable counted, and it only lengthens)':'')+'; the arms rise to shoulder height and no higher; a small lean', between(v.bal,-5,19)&&Math.abs(v.top)<6&&v.high>-6&&v.lean>-8&&v.rise>-.05, v);}
{const v=R["Prone Y-Raise"];ok('Prone Y-raise: the body stays on the pad; the arms start hanging and finish in line with the trunk; the weights off the floor', v.body<.05&&v.hang<.6&&v.inline<4&&v.low<-6, v);}
for(const n of ["Barbell Shrug","Dumbbell Shrug","Machine Shrug","Cable Shrug"]){const v=R[n];ok(n+': the shoulders rise 7 cm straight up while trunk and head stay put; the weight moves straight up with them on straight arms; balanced over the foot; the mistake bends the elbows', between(v.com,-5,19)&&v.head<.05&&v.trunk<.05&&Math.abs(v.up-7)<.1&&v.vert<.05&&v.with<.05&&v.hang>165&&(v.clear==null||v.clear>.5)&&v.bad<150, v);}
{const v=R["Kelso Shrug"];ok('Kelso shrug: the body stays on the pad, the shoulder blades move back 4 cm, the arms hang straight under them', v.body<.05&&Math.abs(v.move-4)<.1&&v.hangX<.05&&v.hang>165, v);}
ok('every batch-C1 exercise has a figure, cues and a mistake', r._names.length===23&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
