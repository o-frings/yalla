import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,V=FIG._fv,C=FIG._com,SEGs=FIG._seg,MID=FIG._mid,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0)),sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:(a.z||0)-(b.z||0)}),ang=(a,b,c)=>{const u=sub(a,b),v=sub(c,b);return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y+u.z*v.z)/Math.hypot(u.x,u.y,u.z)/Math.hypot(v.x,v.y,v.z))))/D;};
  const X={x:1,y:0,z:0},Z={x:0,y:0,z:1},out={};
  {const n="Side Plank",j0=P(n,0),j1=P(n,1);out[n]={elbow:f(mx(all(n,j=>d(j.el[0],j0.el[0])))),floor:f(j0.el[0].y),over:f(mx(all(n,j=>Math.abs(j.sh[0].x-j.el[0].x)))),line:f(180-ang(j1.Sc,j1.Hc,{x:(j1.an[0].x+j1.an[1].x)/2,y:(j1.an[0].y+j1.an[1].y)/2,z:(j1.an[0].z+j1.an[1].z)/2})),
    com:all(n,j=>{const c=V.com3(j).x;return c>j.el[0].x&&c<j.an[0].x;}).every(Boolean),rise:f(j1.Hc.y-j0.Hc.y)};}
  for(const n of ["Russian Twist","Rotary Torso"]){const j0=P(n,0),j1=P(n,1);out[n]={hips:f(mx(all(n,j=>d(j.hip[0],j0.hip[0])+d(j.hip[1],j0.hip[1])))),turn:f(j1.twist-j0.twist),hands:f(mx(all(n,j=>d(j.wr[0],j.wr[1])))),
    base:all(n,j=>{const c=V.com3(j);return c.z>j.Hc.z-14&&c.z<Math.max(j.an[0].z,j.an[1].z)+20;}).every(Boolean)};}
  for(const n of ["Cable Woodchopper","Cable Rotation","Medicine Ball Rotational Throw","Landmine Rotation"]){const m=F.chop.M[O[n].mode],j0=P(n,0);
    out[n]={hips:f(mx(all(n,j=>d(j.hip[0],j0.hip[0])+d(j.hip[1],j0.hip[1])))),hands:f(mx(all(n,j=>d(j.wr[0],j.wr[1])))),reach:f(mx(all(n,j=>Math.max(d(j.wr[0],j.sh[0]),d(j.wr[1],j.sh[1]))))),
      cop:m.P?(()=>{const Pp=V.v3(m.P[0],m.P[1],m.P[2]),c=all(n,j=>V.cop3(j,X,[],[V.pull(V.v3((j.wr[0].x+j.wr[1].x)/2,(j.wr[0].y+j.wr[1].y)/2,(j.wr[0].z+j.wr[1].z)/2),Pp,m.k)]));return [f(mn(c)),f(mx(c)),f(j0.an[0].x-5),f(j0.an[1].x+5)];})():null,
      rise:m.P?f(mn(all(n,j=>{const Pp=V.v3(m.P[0],m.P[1],m.P[2]),w=V.v3((j.wr[0].x+j.wr[1].x)/2,(j.wr[0].y+j.wr[1].y)/2,(j.wr[0].z+j.wr[1].z)/2),w0=V.v3((j0.wr[0].x+j0.wr[1].x)/2,(j0.wr[0].y+j0.wr[1].y)/2,(j0.wr[0].z+j0.wr[1].z)/2);return d(w,Pp)-d(w0,Pp);}))):null};}
  {const n="Pallof Press",j0=P(n,0),Pp={x:j0.S.x,y:j0.S.y+8};out[n]={feet:f(mx(all(n,j=>d(j.A,j0.A)))),level:f(mx(all(n,j=>Math.abs(j.Wr.y-j0.Wr.y-(P(n,1).Wr.y-j0.Wr.y)*((j.Wr.x-j0.Wr.x)/(P(n,1).Wr.x-j0.Wr.x||1)))))),out:f(P(n,1).Wr.x-j0.Wr.x),com:[f(mn(all(n,j=>C(j,0).x))),f(mx(all(n,j=>C(j,0).x)))],rise:f(mn(all(n,j=>d(j.Wr,Pp)-d(j0.Wr,Pp))))};}
  for(const n of ["Dumbbell Side Bend","Cable Side Bend"]){const m=F.sidebend.M[O[n].mode],j0=P(n,0),j1=P(n,1),bend=j=>Math.atan2(j.sh[1].y-j.sh[0].y,j.sh[1].x-j.sh[0].x)/D;
    out[n]={hips:f(mx(all(n,j=>d(j.Hc,j0.Hc)))),range:f(Math.abs(bend(j1)-bend(j0))),hang:O[n].mode==="db"?f(mx(all(n,j=>Math.abs(j.wr[0].x-j.sh[0].x)))):null,rise:m.P?f(mn(all(n,j=>d(j.wr[0],V.v3(m.P[0],m.P[1],m.P[2]))-d(j0.wr[0],V.v3(m.P[0],m.P[1],m.P[2]))))):null};}
  {const n="Heel Touches",j0=P(n,0),j1=P(n,1);out[n]={hips:f(mx(all(n,j=>d(j.Hc,j0.Hc)))),feet:f(mx(all(n,j=>d(j.an[0],j0.an[0])))),sway:f(Math.abs(j1.Sc.x-j0.Sc.x))};}
  {const n="Bicycle Crunch",j0=P(n,0),j1=P(n,1);out[n]={hips:f(mx(all(n,j=>d(j.H,j0.H)))),curl:f(mn(all(n,j=>j.tb+93))),swap:f((j0.K.y-j0.K2.y)*(j1.K.y-j1.K2.y)),floor:f(mx(all(n,j=>Math.max(j.Ak.y,j.A2.y))))};}
  {const n="Oblique Crunch";out[n]={hips:f(mx(all(n,j=>d(j.H,P(n,0).H)))),curl:f(P(n,1).tb-P(n,0).tb)};}
  for(const n of ["Hanging Oblique Knee Raise","Hanging Windshield Wipers"]){const j0=P(n,0);out[n]={grips:f(mx(all(n,j=>d(j.wr[0],j0.wr[0])+d(j.wr[1],j0.wr[1])))),under:f(mx(all(n,j=>Math.abs(V.com3(j).x-(j.wr[0].x+j.wr[1].x)/2)))),arms:f(mn(all(n,j=>Math.min(ang(j.sh[0],j.el[0],j.wr[0]),ang(j.sh[1],j.el[1],j.wr[1])))))};}
  const L=["Side Plank","Russian Twist","Rotary Torso","Cable Woodchopper","Cable Rotation","Medicine Ball Rotational Throw","Landmine Rotation","Pallof Press","Dumbbell Side Bend","Cable Side Bend","Heel Touches","Bicycle Crunch","Oblique Crunch","Hanging Oblique Knee Raise","Hanging Windshield Wipers"];
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);return out;});
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
{const v=R["Side Plank"];ok('Side plank: the forearm planted on the floor under the shoulder; the hips rise to a line from shoulder to feet within 6°; the centre of mass between elbow and feet', v.elbow<.05&&v.floor<5&&v.over<1&&v.line<6&&v.com&&v.rise>5, v);}
for(const n of ["Russian Twist","Rotary Torso"]){const v=R[n];ok(n+': the hips stay square while the shoulders turn through about 80°; the hands together; balanced between seat and feet', v.hips<.05&&v.turn>60&&v.hands<8&&v.base, v);}
for(const n of ["Cable Woodchopper","Cable Rotation","Medicine Ball Rotational Throw","Landmine Rotation"]){const v=R[n];ok(n+': the hips square; the hands together on the handle (either side of the ball), arms never longer than they are'+(v.cop?'; with the cable counted the centre of pressure stays between the feet; the cable only lengthens':''), v.hips<.05&&v.hands<(n.includes('Medicine')?21:11)&&v.reach<=(SEGv()+.01)&&(!v.cop||(v.cop[0]>v.cop[2]&&v.cop[1]<v.cop[3]))&&(v.rise==null||v.rise>-.05), v);}
function SEGv(){return (33.5+33.5)*.98;}
{const v=R["Pallof Press"];ok('Pallof press: feet fixed and balanced over the foot; the hands press straight out at one height; the cable only lengthens', v.feet<.05&&v.level<.5&&v.out>20&&in_(v.com,-5,19)&&v.rise>-.05, v);}
for(const n of ["Dumbbell Side Bend","Cable Side Bend"]){const v=R[n];ok(n+': the hips still; the shoulders tilt through more than 20° as the trunk bends sideways'+(v.hang!=null?'; the hand hangs below the shoulder or, where the hip is in the way, slides down the outside of the thigh':'')+(v.rise!=null?'; the cable only lengthens':''), v.hips<.05&&v.range>20&&(v.hang==null||v.hang<22)&&(v.rise==null||v.rise>-.05), v);}
ok('Heel touches: hips and feet still; the shoulders sway side to side', R["Heel Touches"].hips<.05&&R["Heel Touches"].feet<.05&&R["Heel Touches"].sway>10, R["Heel Touches"]);
ok('Bicycle crunch: hips still, shoulders curled up throughout; the legs swap; the feet stay off the floor', R["Bicycle Crunch"].hips<.05&&R["Bicycle Crunch"].curl>20&&R["Bicycle Crunch"].swap<0&&R["Bicycle Crunch"].floor<-2, R["Bicycle Crunch"]);
ok('Oblique crunch: hips still while the shoulders curl', R["Oblique Crunch"].hips<.05&&R["Oblique Crunch"].curl>20, R["Oblique Crunch"]);
for(const n of ["Hanging Oblique Knee Raise","Hanging Windshield Wipers"]){const v=R[n];ok(n+': the hands fixed on the bar; the body rolls so its centre of mass stays under the hands; arms nearly straight', v.grips<.05&&v.under<.5&&v.arms>150, v);}
ok('every batch-E2 exercise has a figure, cues and a mistake', r._names.length===15&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
