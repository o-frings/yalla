import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SEGs=FIG._seg,MID=FIG._mid,BK=FIG._bk,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const line=(a,b,c)=>180-inc(a,b,c),still=(n,k)=>{const j0=P(n,0);return f(mx(all(n,j=>d(j[k],j0[k]))));},foot=j=>j.A||j.Ak,out={};
  for(const n of ["Crunch","Decline Crunch","Weighted Decline Crunch","Stability Ball Crunch"]){const j0=P(n,0),j1=P(n,1);out[n]={hips:still(n,"H"),base:f(mx(all(n,j=>d(j.ctrl,j0.ctrl)))),lift:f(j1.tb-j0.tb),feet:f(mx(all(n,j=>d(foot(j),foot(j0)))))};}
  for(const n of ["Sit-Up","Decline Sit-Up"]){const j1=P(n,1),j0=P(n,0);out[n]={hips:still(n,"H"),feet:f(mx(all(n,j=>d(foot(j),foot(j0))))),up:f(j0.S.y-j1.S.y),sit:f(Math.abs(j1.tb-(O[n].mode==="dsit"?-15:10)))};}
  {const n="Reverse Crunch",j0=P(n,0),j1=P(n,1);out[n]={back:still(n,"S"),rise:f(j0.H.y-j1.H.y)};}
  for(const n of ["Jackknife Sit-Up","V-Up"]){const off=j=>j.S.y<-24&&Math.max(j.Ak.y,j.toe.y)<-12;   // balanced on the seat once the back and the feet are both off the floor
    const seg2=(p,a,b)=>{const L2=(b.x-a.x)**2+(b.y-a.y)**2,u=Math.max(0,Math.min(1,((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/L2));return Math.hypot(p.x-a.x-u*(b.x-a.x),p.y-a.y-u*(b.y-a.y));};
    out[n]={grounded:T.map(t=>P(n,t)).filter(j=>!off(j)).every(j=>{const c=C(j,0).x;return c>Math.min(j.ctrl.x,j.H.x-14)-2&&c<j.Ak.x+20;}),seat:f(mx(T.map(t=>P(n,t)).filter(off).map(j=>Math.abs(C(j,0).x-(j.H.x-6))).concat([0]))),airborne:T.map(t=>P(n,t)).filter(off).length,hips:still(n,"H"),reach:f(seg2(P(n,1).Wr,P(n,1).K,P(n,1).Ak))};}
  {const n="Cable Crunch",Pp={x:34*BK.s,y:-205},j0=P(n,0);out[n]={knees:still(n,"K"),hips:still(n,"H"),rise:f(mn(all(n,j=>d(j.Wr,Pp)-d(j0.Wr,Pp))))};}
  {const n="Ab-Machine Crunch";out[n]={hips:still(n,"H"),curl:f(P(n,1).tb-P(n,0).tb)};}
  for(const n of ["Lying Leg Raise","Leg Raises","Hollow Hold + Leg Raises"]){const j1=P(n,1);out[n]={hips:still(n,"H"),straight:f(mx(all(n,j=>line(j.H,j.K,j.Ak)))),up:f(Math.abs(Math.atan2(j1.Ak.x-j1.H.x,-(j1.Ak.y-j1.H.y))/D)),floor:f(mx(all(n,j=>Math.max(j.Ak.y,j.toe.y))))};}
  {const n="Flutter Kicks";out[n]={off:f(mx(all(n,j=>Math.max(j.Ak.y,j.A2.y)))),cross:f(P(n,0).Ak.y-P(n,0).A2.y)};}
  for(const n of ["Hollow Hold","Hollow Hold (sec)"]){const j1=P(n,1);out[n]={legs:f(-(j1.Ak.y)),shoulders:f(-(j1.S.y)+P(n,0).S.y),hips:still(n,"H")};}
  for(const n of ["Hanging Leg Raise","Hanging Knee Raise","Toes-to-Bar"]){out[n]={under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x)))),grip:still(n,"Wr"),arm:f(mn(all(n,j=>inc(j.S,j.E,j.Wr))))};}
  {const n="Captain's Chair Raise";out[n]={trunk:f(still(n,"H")+still(n,"S")),knee:f(inc(P(n,1).H,P(n,1).K,P(n,1).Ak))};}
  {const n="Dragon Flag";out[n]={shoulder:still(n,"S"),straight:f(mx(all(n,j=>line(j.S,j.H,j.Ak)))),low:f(Math.atan2(-(P(n,1).Ak.y-P(n,1).S.y),P(n,1).Ak.x-P(n,1).S.x)/D)};}
  {const n="L-Sit";out[n]={over:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x)))),level:f(Math.abs(P(n,1).Ak.y-P(n,1).H.y)),rest:f(P(n,0).Ak.y)};}
  for(const n of ["Plank","Weighted Plank"]){const j1=P(n,1);out[n]={line:f(line(j1.S,j1.H,j1.Ak)),elbow:f(mx(all(n,j=>Math.abs(j.E.x-j.S.x)))),com:all(n,j=>{const c=C(j,0).x;return c>j.Ak.x-15&&c<j.Wr.x;}).every(Boolean),kneel:f(-P(n,0).K.y)};}
  {const n="Plank Shoulder Taps";out[n]={hips:f(mx(all(n,j=>d(j.H,P(n,0).H)))),support:f(mx(all(n,j=>d(j.Wr2,P(n,0).Wr2))))};}
  {const n="Body Saw";out[n]={elbow:still(n,"E"),straight:f(mx(all(n,j=>line(j.S,j.H,j.Ak))))};}
  {const n="Mountain Climbers";out[n]={hands:still(n,"Wr"),foot:f(mx(T.filter(t=>t>.05).map(t=>P(n,t).Ak.y))),back:still(n,"A2")};}
  {const n="Ab Wheel Rollout",j1=P(n,1);out[n]={knees:still(n,"K"),wheel:f(mx(all(n,j=>Math.abs(j.Wr.y+j.wheel)))),com:all(n,j=>{const c=C(j,0).x;return c>j.K.x&&c<j.Wr.x;}).every(Boolean),flat:f(Math.atan2(-(j1.S.y-j1.K.y),j1.S.x-j1.K.x)/D)};}
  {const n="Bird Dog",j1=P(n,1);out[n]={support:f(still(n,"Wr2")+still(n,"K")),arm:f(Math.abs(j1.Wr.y-j1.S.y)),leg:f(Math.abs(j1.A2.y-j1.H.y)),com:all(n,j=>{const c=C(Object.assign({},j,{E:j.E2,Wr:j.Wr2}),0).x;return c>j.K.x-3&&c<j.Wr2.x+3;}).every(Boolean)};}
  {const n="Dead Bug",j1=P(n,1);out[n]={trunk:f(still(n,"H")+still(n,"S")),armOff:f(j1.Wr2.y),legOff:f(j1.A2.y)};}
  {const n="Cat-Cow";out[n]={hands:still(n,"Wr"),knees:still(n,"K"),range:f(P(n,1).curve-P(n,0).curve)};}
  const L=Object.keys(O).filter(k=>["crunch","legraise","plank"].includes(O[k].f));out._names=L.map(k=>[k,!!FIG._bad(k),FIG._cues(k).c.length]);
  const wrong=[];L.filter(k=>!/Hanging|Toes-to-Bar/.test(k)).forEach(n=>{for(const bad of [false,true]) for(let i=0;i<=20;i++){const j=P(n,i/20,bad);
    const arm=(S,E,W,pl)=>{if(!S||!E||!W||pl!==undefined) return;const Lu=d(E,S),Tt={x:(E.x-S.x)/Lu,y:(E.y-S.y)/Lu},nn={x:Tt.y,y:-Tt.x},l2=d(W,E),fx=(W.x-E.x)/l2,fy=(W.y-E.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,fx*Tt.x+fy*Tt.y)))/D>8&&fx*nn.x+fy*nn.y<0) wrong.push(n+(bad?' (mistake)':'')+' elbow');};
    const leg=(H,K,A)=>{if(!H||!K||!A) return;const Lt=d(H,K),Tt={x:(H.x-K.x)/Lt,y:(H.y-K.y)/Lt},nf={x:-Tt.y,y:Tt.x},l2=d(A,K),sx=(A.x-K.x)/l2,sy=(A.y-K.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,-(sx*Tt.x+sy*Tt.y))))/D>8&&sx*nf.x+sy*nf.y>0) wrong.push(n+(bad?' (mistake)':'')+' knee');};
    arm(j.S,j.E,j.Wr,j.palm);arm(j.S,j.E2,j.Wr2,j.palm2);leg(j.H,j.K,j.A||j.Ak);leg(j.H,j.K2,j.A2);}});
  out._bends=[...new Set(wrong)];return out;});
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Crunch","Decline Crunch","Weighted Decline Crunch","Stability Ball Crunch"]){const v=R[n];ok(n+': hips and feet still; the low back stays put while the upper trunk curls up', v.hips<.05&&v.base<.05&&v.lift>25&&v.feet<.05, v);}
for(const n of ["Sit-Up","Decline Sit-Up"]){const v=R[n];ok(n+': hips and feet still; the trunk curls all the way up to sitting', v.hips<.05&&v.feet<.05&&v.up>30&&v.sit<20, v);}
ok('Reverse crunch: the upper back stays down while the hips curl up', R["Reverse Crunch"].back<.05&&R["Reverse Crunch"].rise>8, R["Reverse Crunch"]);
for(const n of ["Jackknife Sit-Up","V-Up"]){const v=R[n];ok(n+': while the legs rest the centre of mass is between seat and heels; once back and feet leave the floor, balanced on the seat; the hands reach the shins', v.seat<1&&v.airborne>3&&v.grounded&&v.hips<.05&&v.reach<14, v);}
ok('Cable crunch: knees and hips still; the cable only lengthens as the spine curls down', R["Cable Crunch"].knees<.05&&R["Cable Crunch"].hips<.05&&R["Cable Crunch"].rise>-.05, R["Cable Crunch"]);
ok('Machine crunch: hips still on the seat while the trunk curls', R["Ab-Machine Crunch"].hips<.05&&R["Ab-Machine Crunch"].curl>40, R["Ab-Machine Crunch"]);
for(const n of ["Lying Leg Raise","Leg Raises","Hollow Hold + Leg Raises"]){const v=R[n];ok(n+': hips still; the legs straight, rising toward vertical; the feet off the floor', v.hips<.05&&v.straight<1&&v.up<15&&v.floor<0, v);}
ok('Flutter kicks: both legs off the floor, scissoring', R["Flutter Kicks"].off<-5&&Math.abs(R["Flutter Kicks"].cross)>3, R["Flutter Kicks"]);
for(const n of ["Hollow Hold","Hollow Hold (sec)"]){const v=R[n];ok(n+': hips down; legs and shoulders lifted off the floor', v.hips<.05&&v.legs>15&&v.shoulders>3, v);}
for(const n of ["Hanging Leg Raise","Hanging Knee Raise","Toes-to-Bar"]){const v=R[n];ok(n+': the grip fixed and the arms straight; the body turns so its centre of mass stays straight under the bar', v.under<.5&&v.grip<.05&&v.arm>150, v);}
ok("Captain's chair: the trunk still on the pad; the knees fold up", R["Captain's Chair Raise"].trunk<.05&&R["Captain's Chair Raise"].knee<100, R["Captain's Chair Raise"]);
ok('Dragon flag: the shoulders pivot in place; the body straight from shoulders to toes as it lowers near level', R["Dragon Flag"].shoulder<.05&&R["Dragon Flag"].straight<1&&R["Dragon Flag"].low<20, R["Dragon Flag"]);
ok('L-sit: the centre of mass over the hands in every frame; legs from resting to level', R["L-Sit"].over<.5&&R["L-Sit"].level<3&&R["L-Sit"].rest>-14, R["L-Sit"]);
for(const n of ["Plank","Weighted Plank"]){const v=R[n];ok(n+': from the knees to a straight line from shoulder to ankle; elbows under the shoulders; the centre of mass between forearms and feet', v.line<2&&v.elbow<.5&&v.com&&v.kneel<10, v);}
ok('Shoulder taps: the hips stay put while one hand taps; the other hand stays planted', R["Plank Shoulder Taps"].hips<.05&&R["Plank Shoulder Taps"].support<.05, R["Plank Shoulder Taps"]);
ok('Body saw: the elbows planted; the body stays straight as it rocks', R["Body Saw"].elbow<.05&&R["Body Saw"].straight<1, R["Body Saw"]);
ok('Mountain climbers: hands planted; the driving foot stays off the floor; the other foot stays back', R["Mountain Climbers"].hands<.05&&R["Mountain Climbers"].foot<-4&&R["Mountain Climbers"].back<.05, R["Mountain Climbers"]);
ok('Ab-wheel rollout: knees fixed, the wheel on the floor; the centre of mass between knees and wheel; out to nearly flat', R["Ab Wheel Rollout"].knees<.05&&R["Ab Wheel Rollout"].wheel<.05&&R["Ab Wheel Rollout"].com&&R["Ab Wheel Rollout"].flat<30, R["Ab Wheel Rollout"]);
ok('Bird dog: the supporting hand and knee fixed; the arm and the other leg reach level; balanced between hand and knee', R["Bird Dog"].support<.05&&R["Bird Dog"].arm<4&&R["Bird Dog"].leg<6&&R["Bird Dog"].com, R["Bird Dog"]);
ok('Dead bug: the trunk stays down; the lowering arm and leg stay off the floor', R["Dead Bug"].trunk<.05&&R["Dead Bug"].armOff<-3&&R["Dead Bug"].legOff<-3, R["Dead Bug"]);
ok('Cat-cow: hands and knees fixed; the spine moves from hollow to round', R["Cat-Cow"].hands<.05&&R["Cat-Cow"].knees<.05&&R["Cat-Cow"].range>12, R["Cat-Cow"]);
ok('every batch-E1 exercise has a figure, cues and a mistake', r._names.length===32&&r._names.every(x=>x[1]&&x[2]>=3), r._names.filter(x=>!x[1]||x[2]<3));
ok('every batch-E1 figure bends elbows and knees the way they bend', r._bends.length===0, r._bends);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
