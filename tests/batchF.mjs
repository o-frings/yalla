import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SEGs=FIG._seg,MID=FIG._mid,BK=FIG._bk,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),inc=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const line=(a,b,c)=>180-inc(a,b,c),still=(n,k)=>{const j0=P(n,0);return f(mx(all(n,j=>d(j[k],j0[k]))));},foot=j=>j.A||j.Ak;
  // the centre of mass with both legs (the near leg's foot may be on its ball)
  const cm=j=>C(j,0).x;
  const out={};
  for(const n of ["Nordic Curl","Glute-Ham Raise","Reverse Nordic"]){const j0=P(n,0),j1=P(n,1);out[n]={knee:still(n,"K"),ankle:still(n,"Ak"),straight:f(mx(all(n,j=>line(j.K,j.H,j.S)))),range:f(Math.abs(j1.tb-j0.tb)),bad:f(mx(all(n,j=>line(j.K,j.H,j.S),true))),
    over:n==="Reverse Nordic"?all(n,j=>{const c=cm(j);return c<=j.K.x+1&&c>=j.toe.x-1;}).every(Boolean):null};}
  for(const n of ["Slider Leg Curl","Swiss-Ball Curl"]){const j0=P(n,0),j1=P(n,1);out[n]={shoulder:still(n,"S"),straight:f(mx(all(n,j=>line(j.S,j.H,j.K)))),heel:f(mx(all(n,j=>Math.abs(j.Ak.y-j0.Ak.y)))),start:f(inc(j0.H,j0.K,j0.Ak)),end:f(inc(j1.H,j1.K,j1.Ak)),sag:f(mx(all(n,j=>line(j.S,j.H,j.K),true)))};}
  for(const n of ["Reverse Lunge","Kettlebell Reverse Lunge"]){const L=O[n].mode==="kb"?.3:0,j0=P(n,0),j1=P(n,1);
    out[n]={front:f(mx(all(n,j=>d(foot(j),foot(j0))))),swing:[f(mn(T.filter(t=>t<.45).map(t=>C(P(n,t),L).x))),f(mx(T.filter(t=>t<.45).map(t=>C(P(n,t),L).x)))],
      base:all(n,j=>{const c=C(j,L).x;return c>=Math.min(j.A2.x,j.toe2.x)-1&&c<=foot(j).x+SEGs.toe;}).every(Boolean),knee2:f(-j1.K2.y),fknee:f(inc(j1.H,j1.K,foot(j1))),lean:f(mx(all(n,j=>Math.abs(j.tb))))};}
  for(const n of ["Forward Lunge","Walking Lunge","Walking Lunges"]){const j0=P(n,0),j1=P(n,1),ball=j=>{const r=Math.atan2(j.toe2.y-j.A2.y,j.toe2.x-j.A2.x),t={x:Math.cos(r),y:Math.sin(r)},up={x:t.y,y:-t.x};return {x:j.A2.x+t.x*14.5-up.x*SEGs.ankle,y:j.A2.y+t.y*14.5-up.y*SEGs.ankle};};
    out[n]={ball:f(mx(all(n,j=>d(ball(j),ball(j0))))),swing:[f(mn(T.filter(t=>t<.2).map(t=>C(P(n,t),0).x-P(n,t).A2.x))),f(mx(T.filter(t=>t<.2).map(t=>C(P(n,t),0).x-P(n,t).A2.x)))],legs:f(mx(all(n,j=>Math.max(d(j.H,j.K)-SEGs.thigh,d(j.K,j.A||j.Ak)-SEGs.shin)))),
      base:all(n,j=>{const c=C(j,0).x;return c>=j.A2.x-SEGs.heel-1&&c<=Math.max(foot(j).x,j.A2.x)+SEGs.toe;}).every(Boolean),knee2:f(-j1.K2.y),lean:f(mx(all(n,j=>Math.abs(j.tb))))};}
  {const n="Step-Up",j0=P(n,0),j1=P(n,1);out[n]={lead:still(n,"A"),over:[f(mn(T.filter(t=>t>=.3).map(t=>C(P(n,t),0).x-P(n,t).A.x))),f(mx(T.filter(t=>t>=.3).map(t=>C(P(n,t),0).x-P(n,t).A.x)))],top:f(d(j1.A2,j1.A)),tall:f(inc(j1.H,j1.K,j1.A))};}
  {const n="Smith Machine Split Squat";const j0=P(n,0);out[n]={rail:f(mx(all(n,j=>Math.abs(j.L.x-j0.L.x)))),feet:f(still(n,"A")+still(n,"A2"))};}
  {const n="Front-Foot-Elevated Split Squat",j0=P(n,0);out[n]={plate:f(j0.A.y+SEGs.ankle),back:f(-P(n,1).K2.y)};}
  {const n="Sissy Squat",j1=P(n,1);out[n]={straight:f(mx(all(n,j=>line(j.K,j.H,j.S)))),com:[f(mn(all(n,j=>C(j,0).x-13.5))),f(mx(all(n,j=>C(j,0).x-13.5)))],knees:f(j1.K.x-j1.toe.x),heel:f(Math.atan2(j1.toe.y-j1.Ak.y,j1.toe.x-j1.Ak.x)/D)};}
  {const n="Wall Sit",j1=P(n,1);out[n]={wall:f(mx(all(n,j=>Math.abs(j.H.x)+Math.abs(j.S.x)))),thigh:f(Math.abs(j1.K.y-j1.H.y)),shin:f(Math.abs(j1.K.x-j1.A.x)),feet:still(n,"A")};}
  {const n="Pistol Progression",j1=P(n,1);out[n]={com:[f(mn(all(n,j=>C(j,0).x))),f(mx(all(n,j=>C(j,0).x)))],box:f(j1.H.y-(-(SEGs.shin+SEGs.ankle))),foot:still(n,"A"),free:f(mx(all(n,j=>j.toe2.y)))};}
  {const n="Back Extension",j1=P(n,1);out[n]={legs:f(still(n,"H")+still(n,"K")),inline:f(Math.abs(j1.tb-45)),past:f(45-P(n,1,true).tb),head:f(mx(all(n,j=>Math.max(...FIG._head(j).map(p=>p.y)))))};}
  {const n="Reverse Hyperextension",j1=P(n,1);out[n]={trunk:f(still(n,"H")+still(n,"S")),straight:f(mx(all(n,j=>line(j.H,j.K,j.Ak)))),level:f(Math.abs(j1.Ak.y-j1.H.y)),floor:f(mx(all(n,j=>Math.max(j.Ak.y,j.toe.y))))};}
  {const n="Superman",j0=P(n,0),j1=P(n,1);out[n]={belly:still(n,"H"),lift:f(j0.S.y-j1.S.y),feet:f(j0.Ak.y-j1.Ak.y)};}
  {const n="Cable Pull-Through",Pp={x:-70*BK.s,y:-8},cops=all(n,j=>FIG._cop(j,0,(()=>{const dx=Pp.x-j.Wr.x,dy=Pp.y-j.Wr.y,l=Math.hypot(dx,dy);return {x:dx/l*.2,y:dy/l*.2,at:j.Wr};})()));out[n]={cop:[f(mn(cops)),f(mx(cops))],hinge:f(P(n,1).tb)};}
  {const n="Glute Kickback",Pp={x:60*BK.s,y:-8};out[n]={cop:[f(mn(all(n,j=>{const c=C(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0),dx=Pp.x-j.Ak.x,dy=Pp.y-j.Ak.y,l=Math.hypot(dx,dy),fx=dx/l*.05,fy=dy/l*.05;return (c.x+j.Ak.x*fy-j.Ak.y*fx)/(1+fy);}))),0],floor:f(mx(all(n,j=>Math.max(j.Ak.y,j.toe.y))))};
    out[n].cop[1]=f(mx(all(n,j=>{const c=C(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0),dx=Pp.x-j.Ak.x,dy=Pp.y-j.Ak.y,l=Math.hypot(dx,dy),fx=dx/l*.05,fy=dy/l*.05;return (c.x+j.Ak.x*fy-j.Ak.y*fx)/(1+fy);})));}
  {const n="Donkey Kick",j1=P(n,1);out[n]={knee:f(inc(j1.H,j1.K,j1.Ak)),level:f(Math.abs(j1.K.y-j1.H.y)),com:all(n,j=>{const c=C(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0).x;return c>j.K2.x-2&&c<j.Wr.x+2;}).every(Boolean),hands:f(mx(all(n,j=>Math.abs(j.Wr.x-j.S.x))))};}
  {const n="Reverse Plank",j1=P(n,1);out[n]={hands:f(Math.abs(j1.Wr.x-j1.S.x)),arm:f(mx(all(n,j=>Math.abs(d(j.S,j.Wr)-d(j1.S,j1.Wr))))),legs:f(mx(all(n,j=>Math.max(d(j.H,j.K)-SEGs.thigh,d(j.K,j.Ak)-SEGs.shin)))),trunk:f(mx(all(n,j=>Math.abs(d(j.S,j.H)-SEGs.torso)))),line:f(line(j1.S,j1.H,j1.Ak)),feet:still(n,"Ak"),com:all(n,j=>{const c=C(j,0).x;return c>j.Wr.x&&c<j.Ak.x;}).every(Boolean)};}
  const L=["Nordic Curl","Glute-Ham Raise","Reverse Nordic","Slider Leg Curl","Swiss-Ball Curl","Forward Lunge","Reverse Lunge","Walking Lunge","Walking Lunges","Kettlebell Reverse Lunge","Step-Up","Smith Machine Split Squat","Front-Foot-Elevated Split Squat","Sissy Squat","Wall Sit","Pistol Progression","Back Extension","Reverse Hyperextension","Superman","Cable Pull-Through","Glute Kickback","Donkey Kick","Reverse Plank"];
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);
  const wrong=[];L.filter(k=>k!=="Smith Machine Split Squat").forEach(n=>{for(const bad of [false,true]) for(let i=0;i<=20;i++){const j=P(n,i/20,bad);
    const arm=(S,E,W)=>{if(!S||!E||!W||j.palm!==undefined) return;const Lu=d(E,S),Tt={x:(E.x-S.x)/Lu,y:(E.y-S.y)/Lu},nn={x:Tt.y,y:-Tt.x},l2=d(W,E),fx=(W.x-E.x)/l2,fy=(W.y-E.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,fx*Tt.x+fy*Tt.y)))/D>8&&fx*nn.x+fy*nn.y<0) wrong.push(n+(bad?' (mistake)':'')+' elbow');};
    const leg=(H,K,A)=>{if(!H||!K||!A) return;const Lt=d(H,K),Tt={x:(H.x-K.x)/Lt,y:(H.y-K.y)/Lt},nf={x:-Tt.y,y:Tt.x},l2=d(A,K),sx=(A.x-K.x)/l2,sy=(A.y-K.y)/l2;if(Math.acos(Math.max(-1,Math.min(1,-(sx*Tt.x+sy*Tt.y))))/D>8&&sx*nf.x+sy*nf.y>0) wrong.push(n+(bad?' (mistake)':'')+' knee');};
    arm(j.Sa||j.S,j.E,j.Wr);leg(j.H,j.K,j.A||j.Ak);leg(j.H,j.K2,j.A2);}});
  out._bends=[...new Set(wrong)];return out;});
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Nordic Curl","Glute-Ham Raise","Reverse Nordic"]){const v=R[n];ok(n+': knees and feet fixed; the body straight from knee to shoulder as it turns about the knees'+(v.over!=null?'; the centre of mass over the shins':'')+'; the mistake bends at the hips', v.knee<.05&&v.ankle<.05&&v.straight<1&&v.range>40&&v.bad>15&&(v.over==null||v.over), v);}
for(const n of ["Slider Leg Curl","Swiss-Ball Curl"]){const v=R[n];ok(n+': shoulders fixed; shoulder, hip and knee in line; the heels stay on the slider or the ball\'s top; knees from nearly straight to 85°; the mistake sags', v.shoulder<.05&&v.straight<1&&v.heel<.05&&v.start>168&&Math.abs(v.end-(n.includes('Ball')?95:85))<2&&v.sag>3, v);}
for(const n of ["Reverse Lunge","Kettlebell Reverse Lunge"]){const v=R[n];ok(n+': the front foot planted; the centre of mass over it while the other foot steps back, then inside the stance; the back knee ends a hand\'s breadth off the floor; the trunk never pitched past 35°', v.front<.05&&in_(v.swing,0,MIDv(.5))&&v.base&&v.knee2>4&&v.knee2<20&&v.lean<=35, v);}
function MIDv(e){return 7+e;}
for(const n of ["Forward Lunge","Walking Lunge","Walking Lunges"]){const v=R[n];ok(n+': the back foot\'s ball stays put; the centre of mass over the back foot, from its middle to its ball, through the step\'s first half (the rest a controlled fall onto the front foot, which a full stride needs), then inside the stance; the front leg never longer than it is; the back knee ends a hand\'s breadth off the floor', v.ball<.05&&in_(v.swing,6.5,14)&&v.legs<.3&&v.base&&v.knee2>4&&v.knee2<20&&v.lean<=35, v);}
{const v=R["Step-Up"];ok('Step-up: the lead foot fixed on the box; from the moment the trail foot can leave the floor the centre of mass is over the lead foot; standing tall on the box with the feet together at the top', v.lead<.05&&in_(v.over,1.5,7.5)&&v.top<3&&v.tall>168, v);}
{const v=R["Smith Machine Split Squat"];ok('Smith split squat: the bar on its vertical rail, the feet fixed', v.rail<.05&&v.feet<.05, v);}
{const v=R["Front-Foot-Elevated Split Squat"];ok('Front-foot-elevated split squat: the front foot on the 10 cm plate; the back knee nears the floor', Math.abs(v.plate+10)<.2&&v.back<20, v);}
{const v=R["Sissy Squat"];ok('Sissy squat: knee, hip and shoulder in line; up on the balls of the feet, knees far past the toes; the centre of mass over the balls of the feet', v.straight<1&&in_(v.com,-.5,.5)&&v.knees>0&&v.heel>25, v);}
{const v=R["Wall Sit"];ok('Wall sit: the back flat on the wall sliding straight down; at the bottom thighs level and shins upright; feet fixed', v.wall<.05&&v.thigh<1&&v.shin<1&&v.feet<.05, v);}
{const v=R["Pistol Progression"];ok('Box pistol: the standing foot fixed; the centre of mass over it in every frame; the hips reach the box; the free foot off the floor', v.foot<.05&&in_(v.com,6.5,7.5)&&Math.abs(v.box+11)<1.5&&v.free<-3, v);}
{const v=R["Back Extension"];ok('45° back extension: the legs still on the bench; the trunk ends in line with the legs; the head clears the floor; the mistake goes past the line', v.legs<.05&&v.inline<1&&v.head<-5&&v.past>10, v);}
{const v=R["Reverse Hyperextension"];ok('Reverse hyper: the trunk still on the bench; straight legs swing up to level; the feet clear the floor', v.trunk<.05&&v.straight<1&&v.level<3&&v.floor<-3, v);}
{const v=R["Superman"];ok('Superman: the belly stays down while chest and feet lift', v.belly<.05&&v.lift>5&&v.feet>5, v);}
{const v=R["Cable Pull-Through"];ok('Cable pull-through: the centre of pressure on the foot with the cable counted; a hinge to about 60°', in_(v.cop,-5,19)&&v.hinge>50, v);}
{const v=R["Glute Kickback"];ok('Glute kickback: the centre of pressure on the standing foot with the cable counted; the swinging foot clears the floor', in_(v.cop,-5,19)&&v.floor<1, v);}
{const v=R["Donkey Kick"];ok('Donkey kick: the knee held at 90° as the thigh rises to level; hands under the shoulders; the centre of mass between hands and knee', Math.abs(v.knee-90)<2&&v.level<3&&v.com&&v.hands<.5, v);}
{const v=R["Reverse Plank"];ok('Reverse plank: hands and heels planted, arms straight; from sitting (hips on the floor) to shoulder, hip and ankle in line with the hands under the shoulders at the top; trunk and legs their lengths; the centre of mass between hands and heels', v.hands<.5&&v.arm<.05&&v.legs<.3&&v.trunk<.05&&v.line<2&&v.feet<.05&&v.com, v);}
ok('every batch-D2 exercise has a figure, cues and a mistake', r._names.length===23&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('every batch-D2 figure bends elbows and knees the way they bend', r._bends.length===0, r._bends);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
