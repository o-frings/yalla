import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SG=FIG._seg,SF=FIG._surf,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn)=>T.map(t=>fn(P(n,t),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100,d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const reach=(j,ua)=>d(j.S,j.Wr)<=(ua||SG.ua)+(j.palm!==undefined?SG.fa:SG.fa+SG.grip)+.05;
  const out={};
  for(const n of ["Machine Chest Press","Incline Machine Press","Decline Machine Press","Iso-Lateral Chest Press"]){const fm=F.mpress,path=fm.path(O[n]),Pv=path.pivot,R0=d(path(0),Pv),j0=P(n,0);
    out[n]={arc:f(mx(all(n,j=>Math.abs(d(j.Wr,Pv)-R0)))),hips:f(mx(all(n,j=>d(j.H,j0.H)))),reach:all(n,j=>reach(j)).every(Boolean),out:f(P(n,1).Wr.x-j0.Wr.x),rise:f(P(n,1).Wr.y-j0.Wr.y)};}
  {const n="Machine Shoulder Press",j0=P(n,0),j1=P(n,1);out[n]={line:f(mx(all(n,j=>Math.abs((j.Wr.x-j0.Wr.x)-(j1.Wr.x-j0.Wr.x)*(j.Wr.y-j0.Wr.y)/(j1.Wr.y-j0.Wr.y))))),up:f(j0.Wr.y-j1.Wr.y),over:f(Math.abs(j1.Wr.x-j1.S.x)),reach:all(n,j=>reach(j)).every(Boolean)};}
  for(const n of ["Smith Machine Bench Press","Smith Machine Incline Press","Smith Machine Close-Grip Press"]){const j0=P(n,0);out[n]={vert:f(mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)))),reach:all(n,j=>reach(j)).every(Boolean),travel:f(P(n,1).Wr.y-j0.Wr.y)};}
  for(const n of ["Barbell Floor Press","Dumbbell Floor Press","Kettlebell Floor Press"]){out[n]={elbow:f(mx(all(n,j=>j.E.y))),lowest:f(P(n,1).E.y),back:f(mx(all(n,j=>Math.max(j.S.y,j.H.y)))),reach:all(n,j=>reach(j)).every(Boolean)};}
  {const n="Decline Bench Press",j=P(n,0);out[n]={headDown:f(j.S.y-j.H.y),knee:f(j.K.y-j.H.y),feetOff:f(mx(all(n,j=>j.Ak.y)))};}
  {const n="Tate Press",j0=P(n,0),j1=P(n,1);out[n]={elbow:f(mx(all(n,j=>d(j.E,j0.E)))),drop:f(j1.Wr.y-j0.Wr.y),clear:f(mx(all(n,j=>j.Wr.y+10-(j.S.y-SF.torso.f(.8)))))};}
  {const n="Cable Chest Press",m=F.standpress.M.cable,force=F.standpress.force(m),cp=all(n,j=>FIG._cop(j,0,force(j))),j0=P(n,0);
    out[n]={cop:[f(mn(cp)),f(mx(cp))],feet:[f(j0.A2.x),f(j0.A.x+20)],level:f(mx(all(n,j=>Math.abs(j.Wr.y-j0.Wr.y)))),rise:f(mn(all(n,j=>d(j.Wr,m.P)-d(j0.Wr,m.P)))),reach:all(n,j=>reach(j)).every(Boolean)};}
  {const n="Svend Press",c=all(n,j=>C(j,.12,j.L).x),j0=P(n,0);out[n]={com:[f(mn(c)),f(mx(c))],mid:f(FIG._mid),level:f(mx(all(n,j=>Math.abs(j.Wr.y-j0.Wr.y)))),out:f(P(n,1).Wr.x-j0.Wr.x)};}
  {const n="Landmine Press",Pv=F.landmine?null:F.standpress.M.landmine.pivot,j0=P(n,0),R0=d(j0.Wr,Pv),c=all(n,j=>C(j,.1,j.L).x);out[n]={arc:f(mx(all(n,j=>Math.abs(d(j.Wr,Pv)-R0)))),com:[f(mn(c)),f(mx(c))],feet:[f(j0.A2.x),f(j0.A.x+20)],up:f(j0.Wr.y-P(n,1).Wr.y)};}
  {const n="Wall Push-Up",j0=P(n,0);out[n]={hands:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),feet:f(mx(all(n,j=>d(j.Ak,j0.Ak)))),line:f(mx(all(n,j=>{const u={x:j.S.x-j.Ak.x,y:j.S.y-j.Ak.y},L=Math.hypot(u.x,u.y);return Math.abs((j.H.x-j.Ak.x)*u.y-(j.H.y-j.Ak.y)*u.x)/L;}))),
    com:all(n,j=>{const c=C(j,0).x;return c>j.Ak.x&&c<j.Wr.x;}).every(Boolean),gap:f(mn(all(n,j=>j.wall-(j.S.x+SF.torso.f(.8))))),reach:all(n,j=>reach(j,SG.ua*.85)).every(Boolean)};}
  {const n="Ring Push-Up";out[n]={reach:all(n,j=>reach(j)).every(Boolean),hands:f(mx(all(n,j=>d(j.Wr,P(n,0).Wr))))};}
  {const n="Deficit Push-Up",j1=P(n,1),hb=O[n].hands;out[n]={chestUp:f(-(j1.S.y+SF.torso.f(.78))-2.4),block:hb,reach:all(n,j=>reach(j,SG.ua*.95)).every(Boolean)};}
  {const n="Pike Push-Ups",j0=P(n,0);out[n]={hands:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),toes:f(mx(all(n,j=>d(j.Ak,j0.Ak)))),legs:f(mx(all(n,j=>Math.abs(d(j.Ak,j.H)-(SG.shin+SG.thigh))))),torso:f(mx(all(n,j=>Math.abs(d(j.H,j.S)-SG.torso)))),
    com:all(n,j=>{const c=C(j,0).x;return c>j.Ak.x&&c<j.Wr.x+8;}).every(Boolean),head:f(mx(all(n,j=>mx(FIG._head(j).map(p=>p.y))))),reach:all(n,j=>reach(j,SG.ua*.95)).every(Boolean),dip:f(P(n,1).S.y-j0.S.y)};}
  for(const n of ["Handstand Push-Up","Wall Handstand Hold"]){const j0=P(n,0),c=all(n,j=>C(j,0).x);out[n]={com:[f(mn(c)),f(mx(c))],hand:f(j0.Wr.x),heel:f(mx(all(n,j=>Math.abs(j.Ak.x-(j.wall-6))))),head:f(mx(all(n,j=>mx(FIG._head(j).map(p=>p.y))))),hands:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),reach:all(n,j=>reach(j,SG.ua*.95)).every(Boolean),dip:f(P(n,1).S.y-j0.S.y)};}
  const L=["Machine Chest Press","Chest Press","Incline Machine Press","Decline Machine Press","Iso-Lateral Chest Press","Machine Shoulder Press","Close-Grip Bench","Reverse-Grip Bench Press","Incline Barbell Press","Decline Bench Press","Smith Machine Bench Press","Smith Machine Incline Press","Smith Machine Close-Grip Press","Dumbbell Hex Press","Barbell Floor Press","Dumbbell Floor Press","Kettlebell Floor Press","Tate Press","Cable Chest Press","Svend Press","Landmine Press","Wall Push-Up","Ring Push-Up","Archer Push-Up","Deficit Push-Up","Pike Push-Ups","Handstand Push-Up","Wall Handstand Hold"];
  // natural bends: elbows toward the front of the upper arm, knees toward the back of the thigh (the Tate press is
  // excepted: its elbows bend out to the side, which the side view can only show as a projection)
  const bend=(S,E,W)=>{const Lx=Math.hypot(E.x-S.x,E.y-S.y)||1,Tt={x:(E.x-S.x)/Lx,y:(E.y-S.y)/Lx},n={x:Tt.y,y:-Tt.x},l2=Math.hypot(W.x-E.x,W.y-E.y)||1,dx=(W.x-E.x)/l2,dy=(W.y-E.y)/l2;return {side:dx*n.x+dy*n.y,ang:Math.acos(Math.max(-1,Math.min(1,dx*Tt.x+dy*Tt.y))) /D};};
  out._bends=L.filter(k=>k!=="Tate Press").map(k=>{let w=0;T.forEach(t=>{const j=P(k,t);if(j.E&&j.S&&j.Wr){const b=bend(j.Sa||j.S,j.E,j.Wr);if(b.ang>8&&b.side<0) w=Math.max(w,b.ang);}});return [k,Math.round(w)];}).filter(x=>x[1]>0);
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);return out;});
const R=r;
for(const n of ["Machine Chest Press","Incline Machine Press","Decline Machine Press","Iso-Lateral Chest Press"]){const v=R[n];ok(n+': the handle swings on its lever (constant radius about the pivot) out to long arms; the hips stay on the seat', v.arc<.05&&v.hips<.05&&v.reach&&v.out>15, v);}
ok('Machine shoulder press: the handles run straight up the guide to lockout over the shoulders', R["Machine Shoulder Press"].line<.05&&R["Machine Shoulder Press"].up>25&&R["Machine Shoulder Press"].over<8&&R["Machine Shoulder Press"].reach, R["Machine Shoulder Press"]);
for(const n of ["Smith Machine Bench Press","Smith Machine Incline Press","Smith Machine Close-Grip Press"]){const v=R[n];ok(n+': the bar runs straight up and down on the rails; arms never longer than they are', v.vert<.05&&v.reach&&v.travel>15, v);}
for(const n of ["Barbell Floor Press","Dumbbell Floor Press","Kettlebell Floor Press"]){const v=R[n];ok(n+': lying on the floor; the press stops when the elbows reach the floor, never through it', v.elbow<=-3&&v.lowest>-9.5&&v.back<0&&v.reach, v);}
ok('Decline bench: head lower than the hips, knees hooked up, feet off the floor', R["Decline Bench Press"].headDown>8&&R["Decline Bench Press"].knee<-10&&R["Decline Bench Press"].feetOff<-20, R["Decline Bench Press"]);
ok('Tate press: the elbows stay put; the dumbbells tip down to the chest without passing into it', R["Tate Press"].elbow<.05&&R["Tate Press"].drop>15&&R["Tate Press"].clear<2, R["Tate Press"]);
{const v=R["Cable Chest Press"];ok('Cable chest press: with the cables counted, the centre of pressure stays between the feet; the hands press straight out at one height; the cables only lengthen', v.cop[0]>v.feet[0]&&v.cop[1]<v.feet[1]&&v.level<.05&&v.rise>-.05&&v.reach, v);}
{const v=R["Svend Press"];ok('Svend press: body and plate balanced over mid-foot in every frame (the lean shifts as the plate moves out); the plate stays within 2 cm of chest height', Math.abs(v.com[0]-v.mid)<.5&&Math.abs(v.com[1]-v.mid)<.5&&v.level<2&&v.out>20, v);}
{const v=R["Landmine Press"];ok('Landmine press: the bar end moves on its arc about the floor pivot, up and forward; balanced between the feet', v.arc<.05&&v.up>15&&v.com[0]>v.feet[0]&&v.com[1]<v.feet[1], v);}
{const v=R["Wall Push-Up"];ok('Wall push-up: hands fixed on the wall, feet fixed, the body one straight line, the centre of mass between feet and hands, the chest never into the wall', v.hands<.05&&v.feet<.05&&v.line<.3&&v.com&&v.gap>2&&v.reach, v);}
ok('Ring push-up: the hands stay on the rings; arms never longer than they are', R["Ring Push-Up"].hands<.05&&R["Ring Push-Up"].reach, R["Ring Push-Up"]);
ok('Deficit push-up: at the bottom the chest sinks below the top of the blocks and stays off the floor', R["Deficit Push-Up"].chestUp<R["Deficit Push-Up"].block+3&&R["Deficit Push-Up"].chestUp>3&&R["Deficit Push-Up"].reach, R["Deficit Push-Up"]);
{const v=R["Pike Push-Ups"];ok('Pike push-up: hands and toes fixed, legs and trunk their own lengths, the centre of mass between toes and hands, the head lowering but staying off the floor', v.hands<.05&&v.toes<.05&&v.legs<.05&&v.torso<.05&&v.com&&v.head<0&&v.dip>10&&v.reach, v);}
for(const n of ["Handstand Push-Up","Wall Handstand Hold"]){const v=R[n];ok(n+': upside down, the centre of mass straight over the hands (within 9 cm, over the palm), heels on the wall, hands fixed, the head off the floor', v.com[0]>v.hand-9&&v.com[1]<v.hand+9&&v.heel<.5&&v.hands<.05&&v.head<0&&v.reach&&(n==="Wall Handstand Hold"?v.dip===0:v.dip>15), v);}
ok('every batch-F1 exercise has a figure, cues and a mistake', r._names.length===28&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('every batch-F1 elbow bends the natural way (toward the front of the upper arm)', r._bends.length===0, r._bends);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
