import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SG=FIG._seg,V=FIG._fv,D=Math.PI/180,T=[...Array(61)].map((_,i)=>i/60);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn)=>T.map(t=>fn(P(n,t),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100,d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
  const reach=j=>d(j.S,j.Wr)<=SG.ua+SG.fa+SG.grip+.05,mid=FIG._mid,out={};
  for(const n of ["Two-Hand Kettlebell Swing","Kettlebell Snatch","Kettlebell Clean","Kettlebell High Pull","Kettlebell Clean & Press"]){const j0=P(n,0),j1=P(n,1),L=F.kbswing.LOAD;
    out[n]={com:[f(mn(all(n,j=>C(j,L,j.L).x))),f(mx(all(n,j=>C(j,L,j.L).x)))],feet:f(mx(all(n,j=>d(j.A,j0.A)))),reach:all(n,reach).every(Boolean),floor:f(mx(all(n,j=>j.L.y+10))),
      bottom:{x:f(j0.L.x-j0.H.x),y:f(j0.L.y)},top:{dx:f(j1.Wr.x-j1.S.x),dy:f(j1.Wr.y-j1.S.y),ang:f(Math.atan2(j1.Wr.x-j1.S.x,j1.Wr.y-j1.S.y)/D)},hinge0:f(j0.tb),stand1:f(j1.tb)};}
  {const n="Kettlebell Windmill",j0=P(n,0),L=F.windmill.LOAD;out[n]={feet:f(mx(all(n,j=>d(j.an[0],j0.an[0])+d(j.an[1],j0.an[1])))),com:all(n,j=>{const c=V.com3(j,[{m:L,p:j.W}]).x,a=Math.min(j.an[0].x,j.an[1].x),b=Math.max(j.an[0].x,j.an[1].x);return c>a+3&&c<b-3;}).every(Boolean),
    vert:f(mx(all(n,j=>Math.abs(j.W.x-j.sh[j.up].x)+Math.abs(j.W.z-j.sh[j.up].z)))),bend:f(P(n,1).Sc.y-j0.Sc.y)};}
  {const n="Kettlebell Halo",j0=P(n,0);out[n]={hips:f(mx(all(n,j=>d(j.Hc,j0.Hc)))),clear:f(mn(all(n,j=>d(j.W,V.headC(j))))),hands:f(mx(all(n,j=>d(j.wr[0],j.wr[1])))),reach:all(n,j=>d(j.sh[0],j.wr[0])<=SG.ua+SG.fa+SG.grip+.05&&d(j.sh[1],j.wr[1])<=SG.ua+SG.fa+SG.grip+.05).every(Boolean)};}
  {const n="Turkish Get-Up",k=F.tgu.keys(),KT=F.tgu.KT,q=all(n,(j,t)=>({j,t})),within=(a,b)=>q.filter(x=>x.t>=a-1e-9&&x.t<=b+1e-9);
    out[n]={bell:f(mx(q.map(({j})=>Math.abs(j.Wr.x-j.S.x)))),foot:f(mx(q.map(({j})=>d(j.A,k.Ap)))),hand:f(mx(within(KT[2],KT[4]).map(({j})=>d(j.Wr2,k.Ph)))),heel:f(mx(within(0,KT[3]).map(({j})=>d(j.A2,k.A2f)))),
      knee:f(mx(within(KT[4],KT[5]).map(({j})=>d(j.K2,k.Kf)))),floor:f(mx(q.map(({j})=>Math.max(j.A.y,j.K.y,j.H.y,j.S.y,j.K2.y,j.A2.y,j.Wr2.y,j.E2.y)))),
      legs:f(mx(q.map(({j})=>Math.max(Math.abs(d(j.A,j.K)-SG.shin),Math.abs(d(j.K,j.H)-SG.thigh),Math.abs(d(j.K2,j.H)-SG.thigh))))),
      arm2:f(mx(q.map(({j})=>Math.abs(d(j.S,j.E2)-SG.ua)))),reach2:q.every(({j})=>d(j.S,j.Wr2)<=SG.ua+SG.fa+.05),stand:f(P(n,1).tb),lie:f(P(n,0).tb)};}
  {const n="Thruster",q=all(n,(j,t)=>({j,t})),press=q.filter(x=>x.t>.6);out[n]={vert:f(mx(press.map(({j})=>Math.abs(j.Wr.x-mid)))),reach:q.every(({j})=>reach(j)),top:f(P(n,1).S.y-P(n,1).Wr.y),deep:f(P(n,0).H.y-P(n,1).H.y)};}
  const L=["Two-Hand Kettlebell Swing","One-Arm Kettlebell Swing","Kettlebell Snatch","Kettlebell Clean","Kettlebell High Pull","Kettlebell Clean & Press","Kettlebell Windmill","Kettlebell Halo","Turkish Get-Up","Thruster"];
  const bend=(S,E,W)=>{const Lx=Math.hypot(E.x-S.x,E.y-S.y)||1,Tt={x:(E.x-S.x)/Lx,y:(E.y-S.y)/Lx},nn={x:Tt.y,y:-Tt.x},l2=Math.hypot(W.x-E.x,W.y-E.y)||1,dx=(W.x-E.x)/l2,dy=(W.y-E.y)/l2;return {side:dx*nn.x+dy*nn.y,a:Math.acos(Math.max(-1,Math.min(1,dx*Tt.x+dy*Tt.y)))/D};};
  // the get-up's support arm while lying and on the elbow is out at 45° on the floor (a projection from the side);
  // the high pull is excepted (as the upright row): its elbows flare out to the sides, which the side view only projects
  out._bends=L.filter(k=>["kbswing","tgu","thruster"].includes(O[k].f)&&O[k].mode!=="highpull").map(k=>{let w=0;T.forEach(t=>{const j=P(k,t),arms=[[j.S,j.E,j.Wr]];if(!(O[k].f==="tgu"&&t<F.tgu.KT[2])) arms.push([j.S,j.E2,j.Wr2]);arms.forEach(([S,E,W])=>{if(S&&E&&W){const b=bend(S,E,W);if(b.a>8&&b.side<0) w=Math.max(w,b.a);}});});return [k,Math.round(w)];}).filter(x=>x[1]>0);
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);out._mid=mid;return out;});
const R=r,mid=r._mid;
for(const n of ["Two-Hand Kettlebell Swing","Kettlebell Snatch","Kettlebell Clean","Kettlebell High Pull","Kettlebell Clean & Press"]){const v=R[n];
  ok(n+': lifter and bell balanced over the middle of the foot (within 2.5 cm: a bell on its way carries itself for a moment), feet fixed, arms never longer than they are, the bell off the floor; the bottom a hinge with the bell back between the legs', Math.abs(v.com[0]-mid)<2.5&&Math.abs(v.com[1]-mid)<2.5&&v.feet<.05&&v.reach&&v.floor<0&&v.hinge0>40&&v.bottom.x<12, v);}
ok('Swing: at the top the arms are level (about 90° from hanging) and the body stands tall', Math.abs(R["Two-Hand Kettlebell Swing"].top.ang-92)<6&&Math.abs(R["Two-Hand Kettlebell Swing"].stand1)<1, R["Two-Hand Kettlebell Swing"].top);
ok('Snatch and clean & press: locked out over the shoulder', Math.abs(R["Kettlebell Snatch"].top.dx)<3&&R["Kettlebell Snatch"].top.dy<-55&&Math.abs(R["Kettlebell Clean & Press"].top.dx)<3&&R["Kettlebell Clean & Press"].top.dy<-55, [R["Kettlebell Snatch"].top,R["Kettlebell Clean & Press"].top]);
ok('Clean: the bell lands in the rack at the chest, in front of the shoulder', R["Kettlebell Clean"].top.dx>2&&R["Kettlebell Clean"].top.dx<18&&Math.abs(R["Kettlebell Clean"].top.dy)<=6, R["Kettlebell Clean"].top);
{const v=R["Kettlebell Windmill"];ok('Windmill: feet planted; the bell arm straight up over its shoulder; the hinge goes down; lifter and bell balanced between the feet', v.feet<.05&&v.vert<.05&&v.com&&v.bend<-30, v);}
{const v=R["Kettlebell Halo"];ok('Halo: hips still; the bell circles clear of the head, both hands on it', v.hips<.05&&v.clear>9&&v.hands<8&&v.reach, v);}
{const v=R["Turkish Get-Up"];ok('Turkish get-up: the bell arm vertical throughout; the near foot planted; the hand planted from placing to lifting; the far heel planted to the bridge; the knee planted while kneeling', v.bell<.05&&v.foot<.05&&v.hand<.05&&v.heel<.05&&v.knee<1.5, v);}
{const v=R["Turkish Get-Up"];ok('Turkish get-up: nothing through the floor; legs and the support arm their own lengths; from lying flat to standing', v.floor<=.5&&v.legs<.6&&v.arm2<.05&&v.reach2&&Math.abs(v.lie+90)<1&&Math.abs(v.stand)<1, v);}
{const v=R["Thruster"];ok('Thruster: from a deep front squat the bar is pressed straight up over mid-foot to lockout', v.vert<.6&&v.reach&&v.top>55&&v.deep>25, v);}
ok('every batch-F3a elbow bends the natural way', r._bends.length===0, r._bends);
ok('every batch-F3a exercise has a figure, cues and a mistake', r._names.length===10&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
