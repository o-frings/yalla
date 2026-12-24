import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const theme=process.argv[3]||'light';
// part k/n (run.mjs gives it): the exercises' sheets shared out over n runs side by side; the first also does all the rest
const [part,parts]=(process.argv[4]||'1/1').split('/').map(Number);
const s=await boot(process.argv[2],{theme});
// 1) the rules, measured on the app's engine across 41 frames of each rep
if(part===1){
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam, MID=FIG._mid, D=Math.PI/180, deg=v=>v/D;
  const ang=(a,b)=>deg(Math.atan2(b.x-a.x,-(b.y-a.y))), inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return deg(Math.acos((u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y)));};
  const T=[...Array(41)].map((_,i)=>i/40), out={};
  const sq=T.map(t=>F.squat.pose(t,0,false)), sb=sq[40];
  out.squatBarOnMidfoot=Math.max(...sq.map(p=>Math.abs(p.Wr.x-MID))); out.squatHipBelowKnee=sb.H.y-sb.K.y; out.squatTorso=[sq[0].tb,sb.tb];
  out.squatFaultBar=Math.max(...T.map(t=>Math.abs(F.squat.pose(t,2,true).Wr.x-MID))); out.squatFaultTorsoMax=Math.max(...T.map(t=>F.squat.pose(t,2,true).tb));
  const hg=T.map(t=>F.hinge.pose(t,0,false)), hb=hg[40];
  out.hingeBarOnMidfoot=Math.max(...hg.map(p=>Math.abs(p.Wr.x-MID))); out.hingeKneeFlex=[180-inc(hg[12].A,hg[12].K,hg[12].H),180-inc(hb.A,hb.K,hb.H)]; out.hingeTorsoBottom=hb.tb; out.hingeBarAboveKnee=hb.K.y-hb.Wr.y; out.hingeBarAheadOfKnee=Math.min(...hg.map(p=>p.Wr.x-p.K.x));
  // physics: the centre of mass of lifter and load over the foot (heel -6.5 … toes 20.5) in every frame
  const C=FIG._com, span=(fam,ph,bad,L)=>{const xs=T.map(t=>C(F[fam].pose(t,ph,bad),L).x);return [Math.min(...xs),Math.max(...xs)];};
  out.comSquat=[.5,1,1.5].map(L=>span('squat',0,false,L)).concat([.5,1,1.5].map(L=>span('squat',2,true,L)));
  out.comRdl=[.8,1,1.2].map(L=>span('hinge',0,false,L)); out.comRdlFault=[.5,.8,1.2].map(L=>span('hinge',0,true,L));
  out.comCurl=[span('curl',0,false,.2),span('curl',0,true,.2)];
  const rw=T.map(t=>F.cablerow.pose(t,0,false)), W0=rw[0].Wr, W1=rw[40].Wr, L=Math.hypot(W1.x-W0.x,W1.y-W0.y);
  out.rowPathDev=Math.max(...rw.map(p=>Math.abs((W1.x-W0.x)*(W0.y-p.Wr.y)-(W0.x-p.Wr.x)*(W1.y-W0.y))/L)); out.rowArmAtReach=inc(rw[0].S,rw[0].E,rw[0].Wr); out.rowTorso=[rw[0].tb,rw[40].tb];
  const cu=T.map(t=>F.curl.pose(t,0,false)); out.curlElbowMove=Math.max(...cu.map(p=>Math.hypot(p.E.x-cu[0].E.x,p.E.y-cu[0].E.y))); out.curlElbowFlex=[180-inc(cu[0].S,cu[0].E,cu[0].Wr),180-inc(cu[40].S,cu[40].E,cu[40].Wr)];
  return out; });
const near=(v,a,b)=>v>=a&&v<=b, MIDX=7, HEEL=-5, TOES=19;   // the foot with 1.5 to spare at each end
ok('squat: bar over mid-foot every frame', r.squatBarOnMidfoot<0.05, r.squatBarOnMidfoot);
ok('squat: hips finish below the knee', r.squatHipBelowKnee>3, r.squatHipBelowKnee);
ok('squat: torso 5–15° at the top, 25–45° at the bottom', near(r.squatTorso[0],5,15)&&near(r.squatTorso[1],25,45), r.squatTorso);
ok('squat mistake: bar stays balanced, torso tips past 40°', r.squatFaultBar<0.05&&r.squatFaultTorsoMax>40, [r.squatFaultBar,r.squatFaultTorsoMax]);
ok('RDL: bar over mid-foot every frame', r.hingeBarOnMidfoot<0.05, r.hingeBarOnMidfoot);
ok('RDL: knees unlock to 15–25° early, 20–35° at the bottom', near(r.hingeKneeFlex[0],15,25)&&near(r.hingeKneeFlex[1],20,35), r.hingeKneeFlex);
ok('RDL: torso 45–75° at the bottom, bar at the knees or above, always in front of them', near(r.hingeTorsoBottom,45,75)&&near(r.hingeBarAboveKnee,-1,20)&&r.hingeBarAheadOfKnee>0, [r.hingeTorsoBottom,r.hingeBarAboveKnee,r.hingeBarAheadOfKnee]);
const inFoot=(sp,lo,hi)=>sp.every(([a,b])=>a>=lo&&b<=hi);
ok('physics: squat (and its mistake) stays balanced over the foot with a bar of 0.5–1.5× bodyweight', inFoot(r.comSquat,HEEL,TOES), r.comSquat.map(x=>x.map(v=>+v.toFixed(1))));
ok('physics: RDL stays balanced over the foot, toward the heels, with a working bar of 0.8–1.2× bodyweight', inFoot(r.comRdl,HEEL,TOES), r.comRdl.map(x=>x.map(v=>+v.toFixed(1))));
ok('physics: the RDL mistake rocks toward the toes without passing them', inFoot(r.comRdlFault,HEEL,TOES) && r.comRdlFault[1][1]>MIDX+2, r.comRdlFault.map(x=>x.map(v=>+v.toFixed(1))));
ok('physics: curl stays balanced with dumbbells of 0.2× bodyweight', inFoot(r.comCurl,HEEL,TOES), r.comCurl.map(x=>x.map(v=>+v.toFixed(1))));
ok('row: handle path straight, arm nearly straight at reach, torso 0–15°', r.rowPathDev<0.5&&r.rowArmAtReach>160&&near(r.rowTorso[0],0,15)&&near(r.rowTorso[1],-2,2), [r.rowPathDev,r.rowArmAtReach,r.rowTorso]);
ok('curl: elbow still, bend 0–10° to 140–155°', r.curlElbowMove<0.05&&near(r.curlElbowFlex[0],0,10)&&near(r.curlElbowFlex[1],140,155), [r.curlElbowMove,r.curlElbowFlex]);
// 3) the body is the map-style one: an outline ring, grey regions, and the exercise's muscle groups in their colours
const body=await s.pg.evaluate(()=>{ const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.innerHTML=FIG._frame('Romanian Deadlift',1,1,false);
  const fills=[...svg.querySelectorAll('path')].map(p=>p.getAttribute('fill')); return {outline:fills.filter(f=>f==='var(--fig-outline)').length, base:fills.filter(f=>f==='var(--fig-base)').length,
  ham:fills.filter(f=>f===MCOLOR.Hamstrings).length, glute:fills.filter(f=>f===MCOLOR.Glutes).length, low:fills.filter(f=>f===MCOLOR['Lower Back']).length}; });
ok('body: map style with outline, regions, and the RDL groups painted (hamstrings, glutes, lower back)', body.outline>=8 && body.base>20 && body.ham>0 && body.glute>0 && body.low>0, body);
// 4) the second batch: each family's rules, measured across 41 frames of the rep
const r2=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,MID=FIG._mid,SURF=FIG._surf,D=Math.PI/180,deg=v=>v/D,T=[...Array(41)].map((_,i)=>i/40);
  const inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return deg(Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y)))));};
  const P=(n,t,ph,bad)=>F[O[n].f].pose(t,ph||0,!!bad,O[n]), all=(n,fn,bad)=>T.map(t=>fn(P(n,t,0,bad),t)), mx=a=>Math.max(...a), mn=a=>Math.min(...a), out={};
  for(const n of ["Barbell Bench Press","Dumbbell Bench Press","Close-Grip Bench Press","Incline Bench Press","Incline DB Press"]){const j0=P(n,0),j1=P(n,1);
    out[n]={lock:Math.abs(j0.Wr.x-j0.S.x), forearm:mx(all(n,j=>Math.abs(j.E.x-j.Wr.x))), barX:[mn(all(n,j=>j.Wr.x-j.S.x)),mx(all(n,j=>j.Wr.x-j.S.x))], hips:mx(all(n,j=>Math.abs(j.H.y-j0.H.y))),
      lift:mx(T.map(t=>j0.H.y-P(n,t,2,true).H.y)), elbow:-j1.E.y};}
  for(const n of ["Pull-Up","Weighted Pull-Up","Wide-Grip Pull-Up"]){const L=O[n].load||0,top=P(n,1);
    out[n]={com:mx(all(n,j=>Math.abs(C(j,L,j.L).x-j.Wr.x))), hang:inc(P(n,0).S,P(n,0).E,P(n,0).Wr), chin:top.Wr.y-mx(FIG._head(top).filter((p,i)=>i>=15&&i<=17).map(p=>p.y)),
      feet:mn(all(n,j=>-Math.max(j.Ak.y,j.toe.y))), fault:inc(P(n,0,0,1).S,P(n,0,0,1).E,P(n,0,0,1).Wr)};}
  for(const n of ["Lat Pulldown","Underhand Lat Pulldown"]){const b0=P(n,0).Wr;out[n]={vertical:mx(all(n,j=>Math.abs(j.Wr.x-b0.x))), torso:mx(all(n,j=>Math.abs(j.tb+12))), swing:mn(all(n,j=>j.tb,true)), reach:inc(P(n,0).S,P(n,0).E,P(n,0).Wr)};}
  for(const n of ["Push-Ups","Close-Grip Push-Up","Wide Push-Up","Knee Push-Up","Diamond Push-Ups","Incline Push-Ups","Decline Push-Ups"]){const j0=P(n,0),j1=P(n,1);
    const off=j=>{const [a,b]=j.line,L=Math.hypot(b.x-a.x,b.y-a.y);return Math.abs((b.x-a.x)*(a.y-j.H.y)-(a.x-j.H.x)*(b.y-a.y))/L;};
    const chest=j=>{const u={x:(j.S.x-j.H.x)/52,y:(j.S.y-j.H.y)/52},fw={x:-u.y,y:u.x},d=SURF.torso.f(.78)+1.7;return -(j.H.y+(j.S.y-j.H.y)*.78+fw.y*d)-(O[n].hands||0);};
    out[n]={hands:mx(all(n,j=>Math.hypot(j.Wr.x-j0.Wr.x,j.Wr.y-j0.Wr.y))), straight:mx(all(n,off)), sag:mx(all(n,off,true)), top:Math.abs(j0.S.x-j0.Wr.x)-(O[n].under||0), chest:chest(j1), com:all(n,j=>{const c=C(j,0).x;return c>j.piv.x&&c<j.Wr.x;}).every(Boolean)};}
  for(const n of ["Dip","Weighted Dip","Ring Dip"]){const L=O[n].load||0,j0=P(n,0),j1=P(n,1);
    out[n]={com:mx(all(n,j=>Math.abs(C(j,L,j.L).x-j.Wr.x))), lock:inc(j0.S,j0.E,j0.Wr), level:Math.abs(j1.S.y-j1.E.y), torso:[mn(all(n,j=>j.tb)),mx(all(n,j=>j.tb))], feet:mn(all(n,j=>-Math.max(j.Ak.y,j.toe.y))), deep:P(n,1,0,1).S.y-P(n,1,0,1).E.y};}
  {const n="Overhead Press",j1=P(n,1),dist=j=>mn(FIG._head(j).map(p=>Math.hypot(p.x-j.Wr.x,p.y-j.Wr.y)));
    out[n]={bar:mx(all(n,j=>Math.abs(j.Wr.x-MID))), lock:Math.abs(j1.Wr.x-j1.S.x), arm:inc(j1.S,j1.E,j1.Wr), face:mn(all(n,dist)), lean:[mn(all(n,j=>j.tb)),mx(all(n,j=>j.tb))], fault:mn(all(n,j=>j.tb,true)),
      com:[.5,.8].map(L=>[mn(all(n,j=>C(j,L).x)),mx(all(n,j=>C(j,L).x))]).concat([[mn(all(n,j=>C(j,.5).x,true)),mx(all(n,j=>C(j,.5).x,true))]])};}
  {const n="Seated DB Press";out[n]={forearm:mx(all(n,j=>Math.abs(j.E.x-j.Wr.x))), lock:Math.abs(P(n,1).Wr.x-P(n,1).S.x), torso:mx(all(n,j=>Math.abs(j.tb+8))), fault:mn(all(n,j=>j.tb,true))};}
  for(const n of ["Split Squat","Bulgarian Split Squat","Kettlebell Bulgarian Split Squat"]){const L=O[n].load||0,j0=P(n,0),j1=P(n,1),bul=!!O[n].bench;
    out[n]={bul, com:[mn(all(n,j=>C(j,L).x)),mx(all(n,j=>C(j,L).x))], torso:[mn(all(n,j=>j.tb)),mx(all(n,j=>j.tb))], backKnee:-j1.K2.y, thigh:j1.K.y-j1.H.y, shin:deg(Math.atan2(j1.K.x-j1.A.x,-(j1.K.y-j1.A.y))),
      hang:mx(all(n,j=>Math.abs(j.Wr.x-j.S.x)+Math.abs(j.E.x-j.S.x))), back:mx(all(n,j=>Math.hypot(j.A2.x-j0.A2.x,j.A2.y-j0.A2.y))), heel:mx(T.map(t=>-(P(n,t,0,true).Ak||{y:-7}).y))};}
  return out; });
const R2=(n,c,x)=>ok(n,c,x);
for(const n of ["Barbell Bench Press","Dumbbell Bench Press","Close-Grip Bench Press","Incline Bench Press","Incline DB Press"]){const v=r2[n];
  R2(n+': bar locks out over the shoulder, forearms vertical, bar over the chest or shoulders, hips on the bench; the mistake lifts them', v.lock<.5&&v.forearm<.5&&v.barX[0]>-1&&v.barX[1]<18&&v.hips<.01&&v.lift>6, v);}
R2('bench: elbows below the bench top at the bottom (flat)', r2["Barbell Bench Press"].elbow<44, r2["Barbell Bench Press"].elbow);
for(const n of ["Pull-Up","Weighted Pull-Up","Wide-Grip Pull-Up"]){const v=r2[n];
  R2(n+': hangs true (centre of mass under the bar every frame), dead hang, chin clears the bar, feet off the floor; the mistake never straightens', v.com<.05&&v.hang>170&&v.chin>2.4&&v.feet>5&&v.fault<150, v);}
for(const n of ["Lat Pulldown","Underhand Lat Pulldown"]){const v=r2[n];
  R2(n+': bar straight down under the pulley, torso still, arms nearly straight at the top; the mistake swings back past 30°', v.vertical<.05&&v.torso<.01&&v.reach>150&&v.swing<-30, v);}
for(const n of ["Push-Ups","Close-Grip Push-Up","Wide Push-Up","Knee Push-Up","Diamond Push-Ups","Incline Push-Ups","Decline Push-Ups"]){const v=r2[n];
  R2(n+': hands still, body one straight line, arms vertical at the top, chest a fist off the floor, balanced between toes and hands; the mistake sags', v.hands<.01&&v.straight<.5&&v.top<1&&v.chest>5&&v.chest<(n==='Decline Push-Ups'?21:12.5)&&v.com&&v.sag>4, v);}
for(const n of ["Dip","Weighted Dip","Ring Dip"]){const v=r2[n];
  R2(n+': centre of mass over the hands every frame, arms locked at the top, upper arms level at the bottom, torso 0–40°, feet off the floor; the mistake sinks past parallel', v.com<.05&&v.lock>170&&v.level<4.5&&v.torso[0]>-5&&v.torso[1]<40&&v.feet>5&&v.deep>5, v);}
{const v=r2["Overhead Press"];
  R2('Overhead Press: bar over mid-foot every frame, lockout over the shoulder with straight arms, the bar clears the face, lean 10° at most; the mistake leans past 20°', v.bar<.05&&v.lock<.5&&v.arm>175&&v.face>1.4&&v.lean[0]>=-10.5&&v.lean[1]<=1&&v.fault<-20, v);
  R2('physics: overhead press (and its mistake) balanced over the foot with a bar of 0.5–0.8× bodyweight', v.com.every(([a,b])=>a>=HEEL&&b<=TOES), v.com);}
{const v=r2["Seated DB Press"];R2('Seated DB Press: forearms vertical, lockout over the shoulder, back on the pad; the mistake arches off it', v.forearm<.5&&v.lock<4&&v.torso<.01&&v.fault<-18, v);}
for(const n of ["Split Squat","Bulgarian Split Squat","Kettlebell Bulgarian Split Squat"]){const v=r2[n],b=v.bul;
  R2(n+': balanced between the feet (front foot takes most), torso '+(b?'0–40°':'0–15°')+', front thigh about level, '+(b?'front shin within 10° of vertical':'back knee 4–12 off the floor')+', weights hang straight, back foot still; the mistake lifts the front heel',
    v.com[1]-v.com[0]<.1&&v.torso[0]>=0&&v.torso[1]<=(b?40:15)&&Math.abs(v.thigh)<8&&(b?Math.abs(v.shin)<10:v.backKnee>4&&v.backKnee<12)&&v.hang<.01&&v.back<.01&&v.heel>8.5, v);}
// 5) batch A: squat, deadlift, hinge and curl variants
const rA=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,MID=FIG._mid,T=[...Array(41)].map((_,i)=>i/40),mx=a=>Math.max(...a),mn=a=>Math.min(...a);
  const P=(n,t,bad)=>F[O[n].f].pose(t,0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad))),out={};
  const heavy={"Goblet Squat":.25,"Kettlebell Front Squat":.25,"Zercher Squat":.8,"Landmine Squat":.35,"Heel-Elevated Squat":.25,"Bodyweight Squat":0};
  for(const n of ["Front Squat","Box Squat"]) out[n]={bar:mx(all(n,j=>Math.abs((j.L||j.Wr).x-MID))),hip:P(n,1).H.y-P(n,1).K.y};
  for(const n of Object.keys(heavy)) out[n]={com:mx(all(n,j=>Math.abs(C(j,heavy[n],j.L||j.Wr).x-MID))),lean:[mn(all(n,j=>j.tb)),mx(all(n,j=>j.tb))]};
  for(const n of ["Deadlift","Deficit Deadlift","Trap-Bar Deadlift","Rack Pull"]){const j0=P(n,0),j1=P(n,1);out[n]={bar:mx(all(n,j=>Math.abs(j.Wr.x-MID))),arms:mx(all(n,j=>Math.abs(j.E.x-j.S.x-(j.Wr.x-j.S.x)*FIG._seg.ua/Math.hypot(j.Wr.x-j.S.x,j.Wr.y-j.S.y)))),
    hipsBehind:mn(all(n,j=>j.Wr.x-j.H.x)),lock:j1.tb,start:j0.tb,com:mx(all(n,j=>Math.abs(C(j,1).x-MID))),hipsFirst:P(n,.35,true).Wr.y-P(n,0,true).Wr.y};}
  for(const n of ["Stiff-Leg Deadlift","Kickstand RDL"]) out[n]={bar:mx(all(n,j=>Math.abs(j.Wr.x-MID))),torso:P(n,1).tb,knee:180-Math.acos(((P(n,1).A.x-P(n,1).K.x)*(P(n,1).H.x-P(n,1).K.x)+(P(n,1).A.y-P(n,1).K.y)*(P(n,1).H.y-P(n,1).K.y))/FIG._seg.shin/FIG._seg.thigh)*180/Math.PI};
  out["Good Morning"]={bar:mx(all("Good Morning",j=>Math.abs(j.Wr.x-MID))),torso:P("Good Morning",1).tb};
  out["Single-Leg RDL"]={com:mx(all("Single-Leg RDL",j=>Math.abs(C(j,.15).x-MID))),torso:P("Single-Leg RDL",1).tb,legInLine:mx(all("Single-Leg RDL",j=>{const a=Math.atan2(j.S.x-j.H.x,-(j.S.y-j.H.y)),b=Math.atan2(j.H.x-j.A2.x,-(j.H.y-j.A2.y));return Math.abs(a-b)*180/Math.PI;}))};
  for(const n of ["Incline DB Curl","Preacher Curl","Spider Curl","Concentration Curl"]){const e0=P(n,0).E;out[n]={elbowStill:mx(all(n,j=>Math.hypot(j.E.x-e0.x,j.E.y-e0.y))),bend:[0,1].map(t=>{const j=P(n,t);const u={x:j.S.x-j.E.x,y:j.S.y-j.E.y},v={x:j.Wr.x-j.E.x,y:j.Wr.y-j.E.y};return 180-Math.acos((u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))*180/Math.PI;})};}
  {const n="Drag Curl",x0=P(n,0).Wr.x;out[n]={path:mx(all(n,j=>Math.abs(j.Wr.x-x0))),elbowBack:P(n,1).E.x<P(n,1).S.x};}
  out.text=Object.keys(O).filter(n=>!FIG._bad(n)||!(FIG._cues(n).c||[]).length);
  return out; });
for(const n of ["Front Squat","Box Squat"]) ok(n+': the bar over mid-foot every frame, depth reached', rA[n].bar<.05&&rA[n].hip>(n==="Box Squat"?-4:3), rA[n]);
for(const n of ["Goblet Squat","Kettlebell Front Squat","Zercher Squat","Landmine Squat","Heel-Elevated Squat","Bodyweight Squat"]) ok(n+': lifter and load balanced over mid-foot every frame, torso up to 45° (a Zercher bar leans the shoulders back up to 15°)', rA[n].com<.05&&rA[n].lean[0]>(n==="Zercher Squat"?-15:-6)&&rA[n].lean[1]<45, rA[n]);
for(const n of ["Deadlift","Deficit Deadlift","Trap-Bar Deadlift","Rack Pull"]) ok(n+': bar straight up over mid-foot, arms straight, hips behind the bar, balanced, upright at lockout; the mistake lifts the hips first', rA[n].bar<.05&&rA[n].arms<.05&&rA[n].hipsBehind>0&&rA[n].com<MIDX-HEEL&&Math.abs(rA[n].lock)<10&&rA[n].hipsFirst<1, rA[n]);
for(const n of ["Stiff-Leg Deadlift","Kickstand RDL"]) ok(n+': bar over mid-foot, hinge to 40–75°, knees soft', rA[n].bar<.05&&rA[n].torso>40&&rA[n].torso<75&&rA[n].knee<30, rA[n]);
ok('Good Morning: the bar on the back stays over mid-foot, torso hinges past 55°', rA["Good Morning"].bar<.05&&rA["Good Morning"].torso>55, rA["Good Morning"]);
ok('Single-Leg RDL: balanced over the standing foot with the dumbbell, back leg in line with the torso, hinge past 60°', rA["Single-Leg RDL"].com<.05&&rA["Single-Leg RDL"].legInLine<1&&rA["Single-Leg RDL"].torso>60, rA["Single-Leg RDL"]);
for(const n of ["Incline DB Curl","Preacher Curl","Spider Curl","Concentration Curl"]) ok(n+': the elbow stays put, bend from near straight to past 100°', rA[n].elbowStill<.05&&rA[n].bend[0]<20&&rA[n].bend[1]>100, rA[n]);
ok('Drag Curl: the bar slides straight up the body and the elbows travel back', rA["Drag Curl"].path<.05&&rA["Drag Curl"].elbowBack, rA["Drag Curl"]);
ok('every mapped exercise has cues and a mistake (its own or its family\'s)', rA.text.length===0, rA.text);
// the mistake button never plays the good form in red: these eight have only the mistake's text
const same=await s.pg.evaluate(()=>Object.keys(FIG._of).filter(n=>!FIG._showsBad(n)).sort());
ok('all but eight exercises show their mistake as a movement', same.join()===["Dead Hang","Donkey Calf Raise","Heel Touches","Mountain Climbers","Seated Calf Raise","Seated Dumbbell Calf Raise","Step-Up","Tibialis Raise"].join(), same);
}
// 2) the sheet, for each mapped exercise
const names=await s.pg.evaluate(()=>Object.keys(FIG._of));
for(const n of names.filter((_,i)=>i%parts===part-1)){
  await s.pg.evaluate(n=>{ closeSheet('Info'); openInfo(n); }, n); await s.pg.waitForTimeout(1400);
  const st=await s.pg.evaluate(()=>{ const h=document.getElementById('infoFig'); return {hidden:h.hidden, paths:h.querySelectorAll('svg g *').length, cap:h.querySelector('.exfig-cap').textContent, bad:!!h.querySelector('.exfig-bad')}; });
  const mis=await s.pg.evaluate(n=>FIG._showsBad(n), n);
  ok(n+': figure, caption, and the mistake toggle where the mistake moves differently', !st.hidden && st.paths>8 && st.bad===mis, st);
}
if(part===1){
await s.pg.evaluate(()=>{ closeSheet('Info'); openInfo('Romanian Deadlift'); }); await s.pg.waitForTimeout(300);
await s.pg.locator('#infoFig .exfig-bad').tap(); await s.pg.waitForTimeout(1500);
const bad=await s.pg.evaluate(()=>({cap:document.querySelector('#infoFig .exfig-cap').textContent, red:document.querySelector('#infoFig .exfig-cap').classList.contains('bad'), pressed:document.querySelector('#infoFig .exfig-bad').getAttribute('aria-pressed')}));
ok('mistake toggle: red caption from the mistakes list', bad.red && /rounding/.test(bad.cap) && bad.pressed==='true', bad);
await s.pg.screenshot({path:'fig-rdl-bad-'+theme+'.png'});
await s.pg.evaluate(()=>{ closeSheet('Info'); openInfo('Wrist Roller'); }); await s.pg.waitForTimeout(300);
{const cov=await s.pg.evaluate(()=>{const all=Object.keys(MUSCLES);return {n:all.length,miss:all.filter(k=>!FIG.has(k)),shown:!document.getElementById('infoFig').hidden};});
ok('every exercise has a figure (the last one assessed shows in its info sheet)', cov.n>300&&cov.miss.length===0&&cov.shown, cov);}
await s.pg.evaluate(()=>{ closeSheet('Info'); openInfo('Back Squat'); }); await s.pg.waitForTimeout(2600);
await s.pg.screenshot({path:'fig-squat-'+theme+'.png'});
await s.pg.evaluate(()=>closeSheet('Info')); await s.pg.waitForTimeout(100);
const a=await s.pg.evaluate(()=>document.querySelector('#infoFig g').innerHTML); await s.pg.waitForTimeout(400);
const b=await s.pg.evaluate(()=>document.querySelector('#infoFig g').innerHTML);
ok('closing the sheet stops the animation', a===b);
// cable: the stack rises exactly as far as the handle moves away from the pulley
const st=await s.pg.evaluate(()=>{ const F=FIG._fam, out=[]; for(const t of [0,.5,1]){ const j=F.cablerow.pose(t,0,false), j0=F.cablerow.pose(0,0,false), d=Math.hypot(j.Wr.x-j.pul.x,j.Wr.y-j.pul.y)-Math.hypot(j0.Wr.x-j0.pul.x,j0.Wr.y-j0.pul.y);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.innerHTML=FIG._frame('Seated Row',t,1,false); const r=svg.querySelector('.figstack'); out.push([+d.toFixed(1), +r.getAttribute('data-rise'), +r.getAttribute('y')]); } return out; });
ok('cable: the weight stack rises by the handle travel (rope length kept)', st.every(([d,rise,y])=>Math.abs(d-rise)<0.15 && Math.abs(y-(-17-rise))<0.15) && st[2][1]>30, st);
// peek: press and hold a row in the Add list. The finger lifts once the preview is up, however slow the machine draws
const hold=async(x,y)=>{ await s.pg.mouse.move(x,y); await s.pg.mouse.down(); await s.pg.waitForFunction(()=>{ const p=document.querySelector('.peek'); return p&&!p.hidden; },null,{timeout:15000}).catch(()=>{}); await s.pg.mouse.up(); await s.pg.waitForTimeout(400); };
await s.pg.evaluate(()=>{ closeSheet('Info'); showTab('workout'); openAdd('plan'); }); await s.pg.waitForTimeout(500);
await s.pg.locator('#addSearch').fill('romanian'); await s.pg.waitForTimeout(250);
const row=s.pg.locator('#addList .exrow[data-ex="Romanian Deadlift"] .info'); const bb=await row.boundingBox();
const before=await s.pg.evaluate(()=>activePlan().workouts[curWk].ex.length);
await hold(bb.x+40,bb.y+bb.height/2);
const pk=await s.pg.evaluate(()=>{ const p=document.querySelector('.peek'); return {open:!!p&&!p.hidden, name:p&&p.querySelector('#peekName').textContent, fig:p&&!p.querySelector('#peekFig').hidden}; });
const after=await s.pg.evaluate(()=>activePlan().workouts[curWk].ex.length);
ok('peek: holding a row opens the preview with the figure, and does not add the exercise', pk.open && pk.name==='Romanian Deadlift' && pk.fig && after===before, {pk,before,after});
await s.pg.screenshot({path:'peek-'+theme+'.png'});
await s.pg.mouse.click(10,10); await s.pg.waitForTimeout(300);
ok('peek: a tap outside closes it', await s.pg.evaluate(()=>document.querySelector('.peek').hidden));
const bb2=await s.pg.locator('#addList .exrow[data-ex="Romanian Deadlift"] .info').boundingBox();
// (the page itself moves the finger 100 ms after the press: a move sent from outside can reach a busy page after the hold time)
const mv=await s.pg.evaluate(async([x,y])=>{ const t=document.elementFromPoint(x,y),ev=(k,dy)=>t.dispatchEvent(new PointerEvent(k,{bubbles:true,cancelable:true,clientX:x,clientY:y+dy,button:k==='pointermove'?-1:0,pointerType:'touch'}));
  ev('pointerdown',0); const held=!!document.querySelector('.peeking'); await new Promise(r=>setTimeout(r,100)); ev('pointermove',30); await new Promise(r=>setTimeout(r,700)); const hidden=document.querySelector('.peek').hidden; ev('pointerup',30); return {held,hidden}; },[bb2.x+40,bb2.y+bb2.height/2]);
ok('peek: a press that moves (a scroll) is not a hold', mv.held&&mv.hidden, mv);
await s.pg.evaluate(()=>{ closeSheet('Add'); }); await s.pg.waitForTimeout(300);
const hb=await s.pg.locator('#exlist .group[data-ex] .exhead .nm').first().boundingBox();
await hold(hb.x+10,hb.y+hb.height/2);
const pk2=await s.pg.evaluate(()=>{ const p=document.querySelector('.peek'); return {open:!p.hidden, name:p.querySelector('#peekName').textContent, map:!!p.querySelector('#peekMap .bodymap'), fig:!p.querySelector('#peekFig').hidden}; });
ok('peek: holding a workout card header works too (muscle map when there is no figure yet)', pk2.open && (pk2.fig || pk2.map), pk2);
await s.pg.screenshot({path:'peek2-'+theme+'.png'});
await s.pg.locator('#peekMore').click(); await s.pg.waitForTimeout(500);
ok('peek: Details opens the info sheet', await s.pg.evaluate(()=>document.getElementById('sheetInfo').classList.contains('show') && document.querySelector('.peek').hidden));
}
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
