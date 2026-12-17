import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,V=FIG._fv,SEGs=FIG._seg,MID=FIG._mid,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),ang=(a,b,c)=>{const u=sub(a,b),v=sub(c,b);return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y+u.z*v.z)/Math.hypot(u.x,u.y,u.z)/Math.hypot(v.x,v.y,v.z))))/D;};
  const X={x:1,y:0,z:0},Z={x:0,y:0,z:1},out={};
  for(const n of ["Hip Abduction","Hip Adduction"]){const j0=P(n,0),j1=P(n,1);out[n]={circle:f(mx(all(n,j=>[0,1].reduce((s,i)=>s+Math.abs(d(j.kn[i],j.hip[i])-SEGs.thigh)+Math.abs(j.kn[i].y-j0.kn[i].y),0)))),shin:f(mx(all(n,j=>[0,1].reduce((s,i)=>s+Math.abs(j.an[i].x-j.kn[i].x)+Math.abs(j.an[i].z-j.kn[i].z),0)))),
    spread:[f(j0.kn[1].x-j0.kn[0].x),f(j1.kn[1].x-j1.kn[0].x)],sym:f(mx(all(n,j=>Math.abs(j.kn[0].x+j.kn[1].x))))};}
  for(const n of ["Cable Abduction","Cable Adduction (inner)"]){const m=F.cablehip.M[O[n].mode],Pp=V.v3(m.P[0],m.P[1],m.P[2]),j0=P(n,0),L=(SEGs.shin+SEGs.thigh)*.995;
    const cops=all(n,j=>V.cop3(j,X,[],[V.pull(j.an[0],Pp,.05)])-j.an[1].x);out[n]={stance:f(mx(all(n,j=>d(j.an[1],j0.an[1])))),straight:f(mx(all(n,j=>Math.abs(d(j.an[0],j.hip[0])-L)))),cop:[f(mn(cops)),f(mx(cops))],rise:f(mn(all(n,j=>d(j.an[0],Pp)-d(j0.an[0],Pp)))),grip:f(mx(all(n,j=>d(j.grip,j0.grip))))};}
  for(const n of ["Lateral Lunge","Cossack Squat"]){const j0=P(n,0),j1=P(n,1),L=(SEGs.shin+SEGs.thigh)*.99;out[n]={feet:f(mx(all(n,j=>d(j.an[0],j0.an[0])+d(j.an[1],j0.an[1])))),straight:f(mx(all(n,j=>Math.abs(d(j.hip[1],j.an[1])-L)))),
    sag:[f(mn(all(n,j=>V.com3(j).z))),f(mx(all(n,j=>V.com3(j).z)))],lat:all(n,j=>{const c=V.com3(j).x;return c>j.an[0].x-5&&c<j.an[1].x+5;}).every(Boolean),track:f(mx(all(n,j=>Math.abs(j.kn[0].x-j.an[0].x)))),deep:f(ang(j1.hip[0],j1.kn[0],j1.an[0]))};}
  {const n="Curtsy Lunge",j0=P(n,0),j1=P(n,1),sw=T.filter(t=>t<.45).map(t=>{const j=P(n,t),c=V.com3(j);return [c.x-j.an[1].x,c.z];});
    out[n]={front:f(mx(all(n,j=>d(j.an[1],j0.an[1])))),swing:[f(mx(sw.map(v=>Math.abs(v[0])))),f(mx(sw.map(v=>Math.abs(v[1]))))],cross:f(j1.an[0].x-j1.an[1].x),behind:f(j1.an[1].z-j1.an[0].z),down:f(j0.Hc.y-j1.Hc.y)};}
  for(const n of ["Side-Lying Leg Raise","Side-Lying Hip Adduction","Clamshell"]){const j0=P(n,0),j1=P(n,1),mode=O[n].mode,floor=j=>Math.min(j.Hc.y-(FIG._surf.trF.f(0)+1.2)*1,j.Sc.y-(FIG._surf.trF.f(.9)+1.2));
    out[n]={floor:[f(mn(all(n,j=>floor(j)))),f(mx(all(n,j=>floor(j))))],
      leg:mode==="raise"?f(Math.acos(Math.max(-1,Math.min(1,-(j1.u.x*(j1.an[1].x-j1.hip[1].x)+j1.u.y*(j1.an[1].y-j1.hip[1].y)+j1.u.z*(j1.an[1].z-j1.hip[1].z))/d(j1.an[1],j1.hip[1]))))/D):mode==="sadd"?f(j1.an[0].y-j0.an[0].y):null,
      clam:mode==="clam"?f(mx(all(n,j=>Math.abs(d(j.kn[1],j.hip[1])-SEGs.thigh)+Math.abs(d(j.kn[1],j.an[1])-SEGs.shin)+d(j.an[1],j0.an[1])))):null,open:mode==="clam"?f(j1.kn[1].y-j0.kn[1].y):null};}
  {const n="Fire Hydrant",W=t=>F.hydrant.world(t,false),j1=W(1);out[n]={knee:f(mx(T.map(t=>{const j=W(t);return Math.abs(ang(j.hip[0],j.kn[0],j.an[0])-90);}))),lift:f(ang({x:j1.hip[0].x,y:0,z:j1.hip[0].z},j1.hip[0],j1.kn[0])),
    hands:f(mx(T.map(t=>{const j=W(t);return Math.hypot(j.wr[0].x-j.sh[0].x,j.wr[0].z-j.sh[0].z);}))),com:T.every(t=>{const j=W(t),c=V.com3(j);return c.z<j.kn[1].z+2&&c.z>j.wr[0].z-2;})};}
  for(const n of ["Banded Side Steps","Monster Walk"]){const k=O[n].mode==="monster"?"an":"kn",j0=P(n,0);
    // (while a foot is in the air: j.air, 0 the right foot (an[0]) stepping, 1 the left; between steps the weight moves
    // from foot to foot with both feet down)
    out[n]={single:f(mx(T.map(t=>P(n,t)).filter(j=>j.air>=0).map(j=>{const c=V.com3(j),st=j.an[1-j.air];return Math.abs(c.x-st.x);}))),band:f(mn(all(n,j=>d(j[k][0],j[k][1])-d(j0[k][0],j0[k][1])+.01)))};}
  {const n="Copenhagen Plank",j0=P(n,0),j1=P(n,1),top=j=>j.hip[1].y>j.hip[0].y?1:0;out[n]={elbow:f(mx(all(n,j=>d(j.el[1-top(j)],j0.el[1-top(j0)])))),line:f(180-ang(j1.Sc,j1.Hc,j1.an[top(j1)])),
    com:all(n,j=>{const c=V.com3(j).x;return c>j.el[1-top(j)].x&&c<j.bench.x+20;}).every(Boolean),rise:f(j1.Hc.y-j0.Hc.y)};}
  const L=["Hip Abduction","Hip Adduction","Cable Abduction","Cable Adduction (inner)","Lateral Lunge","Cossack Squat","Curtsy Lunge","Side-Lying Leg Raise","Side-Lying Hip Adduction","Clamshell","Fire Hydrant","Banded Side Steps","Monster Walk","Copenhagen Plank"];
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);return out;});
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
{const v=R["Hip Abduction"];ok('Hip abduction machine: the knees on level circles about the hips, the shins hanging straight below, spreading apart, both sides alike', v.circle<.05&&v.shin<.05&&v.spread[1]>v.spread[0]+30&&v.sym<.05, v);}
{const v=R["Hip Adduction"];ok('Hip adduction machine: the knees on level circles about the hips, closing together', v.circle<.05&&v.shin<.05&&v.spread[1]<v.spread[0]-30&&v.sym<.05, v);}
for(const n of ["Cable Abduction","Cable Adduction (inner)"]){const v=R[n];ok(n+': the standing foot fixed; the working leg straight; with the cable counted the centre of pressure stays under the standing foot; the cable only lengthens; the hand on the tower stays put', v.stance<.05&&v.straight<.05&&in_(v.cop,-5,5)&&v.rise>-.05&&v.grip<.05, v);}
for(const n of ["Lateral Lunge","Cossack Squat"]){const v=R[n];ok(n+': feet fixed; the other leg straight throughout; balanced over mid-foot from the side and between the feet; the bent knee tracks over its foot (at full Cossack depth as far out as the joint allows)', v.feet<.05&&v.straight<.05&&in_(v.sag,-.5,.5)&&v.lat&&v.track<(n.includes('Cossack')?16:12)&&v.deep<110, v);}
{const v=R["Curtsy Lunge"];ok('Curtsy lunge: the front foot fixed; the centre of mass over it while the other foot steps; that foot lands behind and across; the hips sink', v.front<.05&&v.swing[0]<1&&v.swing[1]<1&&v.cross>0&&v.behind>30&&v.down>20, v);}
for(const n of ["Side-Lying Leg Raise","Side-Lying Hip Adduction","Clamshell"]){const v=R[n];ok(n+': the lower side on the floor'+(v.leg!=null?(n.includes("Raise")?'; the top leg rises to about 40°':'; the bottom leg lifts off the floor'):'')+(v.clam!=null?'; hip and feet stay put while the top knee opens upward':''),
  in_(v.floor,-1,6)&&(v.leg==null||(n.includes("Raise")?v.leg>35&&v.leg<45:v.leg>8))&&(v.clam==null||(v.clam<.05&&v.open>10)), v);}
{const v=R["Fire Hydrant"];ok('Fire hydrant: the knee holds 90°; the thigh swings out about 50°; hands under the shoulders; the centre of mass between hands and knees', v.knee<1&&v.lift>45&&v.hands<.5&&v.com, v);}
for(const n of ["Banded Side Steps","Monster Walk"]){const v=R[n];ok(n+': while a foot is in the air the centre of mass is over the standing foot; the band never slackens below its starting stretch', v.single<1&&v.band>=0, v);}
{const v=R["Copenhagen Plank"];ok('Copenhagen plank: the elbow fixed on the floor; shoulder, hip and foot in line at the top (within the offset of the hip joint); the centre of mass between elbow and bench; the hips rise', v.elbow<.05&&v.line<7&&v.com&&v.rise>5, v);}
ok('every batch-D3 exercise has a figure, cues and a mistake', r._names.length===14&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
