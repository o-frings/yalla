import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SG=FIG._seg,V=FIG._fv,D=Math.PI/180,N=80,T=[...Array(N+1)].map((_,i)=>i/N);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn)=>T.map(t=>fn(P(n,t),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100,d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
  const ease=t=>.5-.5*Math.cos(Math.PI*t),out={},mid=FIG._mid;
  // a planted foot moves back at the ground's speed: compare its travel with the gait phase's (p from the eased time)
  const slip=(n,foot,speed)=>{let w=0;for(let i=0;i<N;i++){const t0=i/N,t1=(i+1)/N,a=P(n,ease(t0)),b=P(n,ease(t1)),fa=foot(a),fb=foot(b);if(!fa||!fb||!fa.st||!fb.st) continue;const dp=b.p-a.p;if(dp<=0||dp>.1) continue;w=Math.max(w,Math.abs((fb.x-fa.x)-(-speed*dp)));}return f(w);};
  for(const n of ["Farmer's Carry","Overhead Carry"]){const Ls=F.carry.STRIDE*FIG._bk.kl;
    out[n]={slip:slip(n,j=>j.f1&&{x:(j.A||j.Ak).x,st:j.f1.stance},Ls/.6),swing:f(mx(all(n,j=>j.f1.stance?-99:(j.Ak||j.A).y))),legs:f(mx(all(n,j=>Math.max(Math.abs(d(j.A||j.Ak,j.K)-SG.shin),Math.abs(d(j.K,j.H)-SG.thigh),Math.abs(d(j.A2,j.K2)-SG.shin),Math.abs(d(j.K2,j.H)-SG.thigh))))),
      arm:f(mx(all(n,j=>Math.abs(d(j.S,j.Wr)-(SG.ua+SG.fa+SG.grip)*.985)))),vert:f(mx(all(n,j=>Math.abs(j.Wr.x-j.S.x))))};}
  for(const n of ["Suitcase Carry","Kettlebell Suitcase Carry"]){out[n]={upright:f(mx(all(n,j=>Math.abs(j.u.x)))),between:all(n,j=>{const c=V.com3(j,[{m:.3,p:j.W}]).x;return c>Math.min(j.an[0].x,j.an[1].x)&&c<Math.max(j.an[0].x,j.an[1].x);}).every(Boolean),toward:all(n,j=>{const c=V.com3(j,[{m:.3,p:j.W}]).x,m=(j.an[0].x+j.an[1].x)/2;return (c-m)*(j.an[j.stance].x-m)>0;}).every(Boolean)};}
  {const n="Dead Hang",j0=P(n,0);out[n]={still:f(mx(all(n,j=>d(j.S,j0.S)+d(j.H,j0.H)))),under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x))))};}
  {const n="Muscle-Up",j0=P(n,0),j1=P(n,1);out[n]={grips:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),off:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x)))),start:f(j0.S.y-j0.Wr.y),end:f(j1.Wr.y-j1.S.y),arms:f(d(j1.S,j1.Wr)/(SG.ua+SG.fa+SG.grip)),reach:all(n,j=>d(j.S,j.Wr)<=SG.ua+SG.fa+SG.grip+.05).every(Boolean)};}
  {const n="Rope Climb",j0=P(n,0);out[n]={hands:f(mx(all(n,j=>d(j.Wr,j0.Wr)+d(j.Wr2,j0.Wr2)))),clamp:f(mx(all(n,j=>d(j.Ak,j0.Ak)))),rise:f(j0.H.y-P(n,1).H.y),reach:all(n,j=>d(j.S,j.Wr)<=SG.ua+SG.fa+SG.grip+.05&&d(j.S,j.Wr2)<=SG.ua+SG.fa+SG.grip+.05).every(Boolean),legs:f(mx(all(n,j=>Math.max(Math.abs(d(j.Ak,j.K)-SG.shin),Math.abs(d(j.K,j.H)-SG.thigh)))))};}
  {const n="Bear Crawl",Ls=24*FIG._bk.kl;out[n]={knees:f(mx(all(n,j=>Math.max(j.K.y,j.K2.y)))),hips:f(mn(all(n,j=>j.H.y))),slipH:slip(n,j=>({x:j.Wr.x,st:j.st[2].stance}),Ls/.5),slipF:slip(n,j=>({x:j.Ak.x,st:j.st[0].stance}),Ls/.5),
    pairs:all(n,j=>j.st[0].stance===j.st[3].stance&&j.st[1].stance===j.st[2].stance).every(Boolean),legs:f(mx(all(n,j=>Math.max(Math.abs(d(j.Ak,j.K)-SG.shin),Math.abs(d(j.K,j.H)-SG.thigh)))))};}
  {const n="Medicine Ball Slam",j1=P(n,1);out[n]={com:[f(mn(all(n,j=>C(j,.08,j.L).x))),f(mx(all(n,j=>C(j,.08,j.L).x)))],arm:f(mx(all(n,j=>d(j.S,j.Wr)-(SG.ua+SG.fa+SG.grip)))),floor:f(j1.Wr.y),feet:f(mx(all(n,j=>d(j.A,P(n,0).A))))};}
  {const n="Battle Ropes";out[n]={com:[f(mn(all(n,j=>C(j,0).x))),f(mx(all(n,j=>C(j,0).x)))],alt:f((P(n,0).Wr.y-P(n,0).Wr2.y)*(P(n,1).Wr.y-P(n,1).Wr2.y)),feet:f(mx(all(n,j=>d(j.A,P(n,0).A)))),reach:all(n,j=>d(j.S,j.Wr)<=SG.ua+SG.fa+SG.grip+.05).every(Boolean)};}
  {const n="Burpee",k=F.burpee.keys(),q=T.map(t=>{const j=P(n,ease(t));return {j,st:j.stage};});
    out[n]={hands:f(mx(q.filter(x=>x.st>=1&&x.st<5).map(x=>d(x.j.Wr,k.Hn)))),plank:f(mx(q.filter(x=>x.st===2||x.st===3).map(x=>d(x.j.Ak,k.Ap)))),squat:f(mx(q.filter(x=>x.st===0).map(x=>d(x.j.Ak,k.A0)))),
      legs:f(mx(q.map(x=>Math.max(Math.abs(d(x.j.Ak,x.j.K)-SG.shin),Math.abs(d(x.j.K,x.j.H)-SG.thigh))))),air:f(mn(q.filter(x=>x.st===5||x.st===6).map(x=>x.j.Ak.y))),floor:f(mx(q.map(x=>Math.max(x.j.Ak.y,x.j.K.y,x.j.H.y,x.j.S.y,x.j.E.y))))};}
  {const n="Sled Push",Ls=44*FIG._bk.kl;out[n]={lean:f(mn(all(n,j=>j.tb))),slip:slip(n,j=>j.f1&&{x:(j.A||j.Ak).x,st:j.f1.stance},Ls/.6),arm:f(mx(all(n,j=>Math.abs(d(j.S,j.Wr)-(SG.ua+SG.fa+SG.grip)*.98)))),legs:f(mx(all(n,j=>Math.max(Math.abs(d(j.A||j.Ak,j.K)-SG.shin),Math.abs(d(j.K,j.H)-SG.thigh)))))};}
  const L=["Farmer's Carry","Kettlebell Farmer's Carry","Suitcase Carry","Kettlebell Suitcase Carry","Overhead Carry","Dead Hang","Muscle-Up","Rope Climb","Bear Crawl","Medicine Ball Slam","Battle Ropes","Burpee","Sled Push"];
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);out._mid=mid;return out;});
const R=r,mid=r._mid;
for(const n of ["Farmer's Carry","Overhead Carry"]){const v=R[n];ok(n+': a planted foot moves back at exactly the ground’s speed (no slide), the swinging foot clears the floor, the legs keep their lengths, the arms long'+(n==="Overhead Carry"?' and straight up':' and hanging straight'), v.slip<.15&&v.swing<-SGa()&&v.legs<.05&&v.arm<.05&&v.vert<(n==="Overhead Carry"?1.5:2), v);}
function SGa(){return 1;}
for(const n of ["Suitcase Carry","Kettlebell Suitcase Carry"]){const v=R[n];ok(n+': the trunk stays upright against the one-sided load; the centre of mass, the weight’s included, stays between the feet and sways toward the foot that stands', v.upright<.02&&v.between&&v.toward, v);}
ok('Dead hang: still, hanging true under the bar', R["Dead Hang"].still<.05&&R["Dead Hang"].under<.5, R["Dead Hang"]);
// within 10 cm where it passes the bar: the body rolls over it continuously (carried by momentum), where the turn solved
// afresh each frame jumped 45 cm across the bar to stay within 6
{const v=R["Muscle-Up"];ok('Muscle-up: hands fixed on the bar; from a hang below to support above with locked arms; the centre of mass over or under the hands (within 21 cm where it passes the bar, about the depth of the body)', v.grips<.05&&v.off<21&&v.start>50&&v.end>55&&v.arms>.95&&v.reach, v);}
{const v=R["Rope Climb"];ok('Rope climb: hands and the foot clamp fixed on the rope while the body rises; legs their lengths; arms never longer', v.hands<.05&&v.clamp<.05&&v.rise>25&&v.legs<.05&&v.reach, v);}
{const v=R["Bear Crawl"];ok('Bear crawl: knees off the floor, hips low; opposite hand and foot move together; planted hands and feet move back at the floor’s speed', v.knees<-2&&v.hips>-75&&v.pairs&&v.slipH<.15&&v.slipF<.15&&v.legs<.05, v);}
{const v=R["Medicine Ball Slam"];ok('Medicine-ball slam: lifter and ball balanced over mid-foot; arms never longer than they are; the ball reaches the floor in front of the feet', Math.abs(v.com[0]-mid)<.5&&Math.abs(v.com[1]-mid)<.5&&v.arm<=.05&&v.floor>-20&&v.feet<.05, v);}
{const v=R["Battle Ropes"];ok('Battle ropes: balanced over mid-foot; the hands move in turn (one up as the other goes down); feet fixed', Math.abs(v.com[0]-mid)<.5&&Math.abs(v.com[1]-mid)<.5&&v.alt<0&&v.feet<.05&&v.reach, v);}
{const v=R["Burpee"];ok('Burpee: the hands planted while down, the feet put in the plank and the squat, airborne in the jump; legs their lengths; nothing through the floor', v.hands<.05&&v.plank<.05&&v.squat<.05&&v.air<-SGb()&&v.legs<.05&&v.floor<.5, v);}
function SGb(){return 10;}
{const v=R["Sled Push"];ok('Sled push: leaning in (35° or more), arms long, a planted foot moving back at the ground’s speed', v.lean>=35&&v.arm<.05&&v.slip<.15&&v.legs<.05, v);}
ok('every batch-F3b exercise has a figure, cues and a mistake', r._names.length===13&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
