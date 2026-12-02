import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SG=FIG._seg,V=FIG._fv,D=Math.PI/180,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn)=>T.map(t=>fn(P(n,t),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100,d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
  const reach=j=>d(j.Sa||j.S,j.Wr)<=SG.ua+SG.fa+SG.grip+.05;
  // signed distance from a point to the head's outline (negative inside)
  const headGap=(j,p)=>{const H=FIG._head(j);let dmin=1e9,inside=false;for(let i=0,k=H.length-1;i<H.length;k=i++){const a=H[k],b=H[i];
      if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)) inside=!inside;
      const ex=b.x-a.x,ey=b.y-a.y,u=Math.max(0,Math.min(1,((p.x-a.x)*ex+(p.y-a.y)*ey)/(ex*ex+ey*ey||1)));dmin=Math.min(dmin,Math.hypot(p.x-a.x-u*ex,p.y-a.y-u*ey));}
    return inside?-dmin:dmin;};
  const headC=j=>{const pts=FIG._head(j);return {x:pts.reduce((a,p)=>a+p.x,0)/pts.length,y:pts.reduce((a,p)=>a+p.y,0)/pts.length,r:Math.max(...pts.map(p=>Math.hypot(p.x-pts.reduce((a,q)=>a+q.x,0)/pts.length,p.y-pts.reduce((a,q)=>a+q.y,0)/pts.length)))};};
  const ang=(a,b,c)=>{const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/Math.hypot(u.x,u.y)/Math.hypot(v.x,v.y))))/D;};
  const out={};
  for(const n of ["Push Press","Kettlebell Push Press"]){const j0=P(n,0),q=all(n,j=>j),press=q.filter((j,i)=>T[i]>.45);
    out[n]={feet:f(mx(q.map(j=>d(j.A,j0.A)))),knee:f(mn(q.map(j=>ang(j.H,j.K,j.A)))),vert:f(mx(press.map(j=>Math.abs(j.Wr.x-press[0].Wr.x)))),up:f(press[0].Wr.y-P(n,1).Wr.y),reach:q.every(reach)};}
  for(const n of ["Kettlebell Overhead Press","Band Overhead Press"]){const j0=P(n,0);out[n]={vert:f(mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)))),reach:all(n,reach).every(Boolean),up:f(j0.Wr.y-P(n,1).Wr.y)};}
  for(const n of ["Shoulder Press","Arnold Press","Smith Machine Overhead Press"]){const j0=P(n,0),j1=P(n,1);out[n]={reach:all(n,reach).every(Boolean),lock:f(Math.abs(j1.Wr.x-j1.S.x)),up:f(j0.Wr.y-j1.Wr.y),elbowFwd:f(j0.E.x-j0.S.x),vert:f(mx(all(n,j=>Math.abs(j.Wr.x-j0.Wr.x)))),hips:f(mx(all(n,j=>d(j.H,j0.H))))};}
  for(const n of ["Behind-the-Neck Press","Bradford Press"]){const j0=P(n,0),q=all(n,j=>j);out[n]={start:f(j0.Wr.x-j0.S.x),end:f(P(n,1).Wr.x-P(n,1).S.x),clear:f(mn(q.map(j=>headGap(j,j.Wr)))),reach:q.every(reach)};}
  {const n="Assisted Pull-Up",j0=P(n,0);out[n]={grips:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x)))),shin:f(mx(all(n,j=>Math.abs(Math.atan2(j.Ak.y-j.K.y,Math.abs(j.Ak.x-j.K.x))/D)))),up:f(j0.S.y-P(n,1).S.y)};}
  {const n="Negative Pull-Up",tp=O[n].tempo;out[n]={tempo:tp,under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x))))};}
  {const n="Scapular Pull-Up",j0=P(n,0),j1=P(n,1);out[n]={grips:f(mx(all(n,j=>d(j.Wr,j0.Wr)))),root:f(mx(all(n,j=>d(j.S,j0.S)))),arms:f(mn(all(n,j=>ang(j.S,j.E,j.Wr)))),rise:f(j0.St.y-j1.St.y),under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x))))};}
  {const n="Iso-Lateral Pulldown",fp=F.pulldown.isoPath(),Pv=fp.pivot,R0=d(fp(0),Pv);out[n]={arc:f(mx(all(n,j=>Math.abs(d(j.Wr,Pv)-R0)))),reach:all(n,reach).every(Boolean),down:f(P(n,1).Wr.y-P(n,0).Wr.y)};}
  {const n="Bayesian Cable Curl",Pp=F.curl.bayesP,j0=P(n,0),cp=all(n,j=>FIG._cop(j,0,j.force(j)));out[n]={behind:f(mx(all(n,j=>j.E.x-j.S.x))),elbow:f(mx(all(n,j=>Math.hypot((j.E.x-j.S.x)-(j0.E.x-j0.S.x),(j.E.y-j.S.y)-(j0.E.y-j0.S.y))))),cop:[f(mn(cp)),f(mx(cp))],mid:f(FIG._mid),rise:f(mn(all(n,j=>d(j.Wr,Pp)-d(j0.Wr,Pp)))),fa:f(mx(all(n,j=>Math.abs(d(j.E,j.Wr)-SG.fa-SG.grip))))};}
  {const n="Overhead Cable Curl",fm=F.ohcurl,j0=P(n,0);out[n]={level:f(mx(all(n,j=>Math.max(Math.abs(j.el[0].y-j.sh[0].y),Math.abs(j.el[1].y-j.sh[1].y))))),elbows:f(mx(all(n,j=>d(j.el[0],j0.el[0])+d(j.el[1],j0.el[1])))),
    fa:f(mx(all(n,j=>Math.abs(d(j.el[0],j.wr[0])-SG.fa-SG.grip)))),head:f(mn(all(n,j=>Math.min(Math.abs(j.wr[0].x),Math.abs(j.wr[1].x))))),rise:f(mn(all(n,j=>Math.min(d(j.wr[0],fm.P(j,0))-d(j0.wr[0],fm.P(j0,0)),d(j.wr[1],fm.P(j,1))-d(j0.wr[1],fm.P(j0,1)))))),sym:f(mx(all(n,j=>Math.abs(j.wr[0].x+j.wr[1].x))))};}
  const L=["Shoulder Press","Push Press","Kettlebell Push Press","Kettlebell Overhead Press","Band Overhead Press","Arnold Press","Smith Machine Overhead Press","Behind-the-Neck Press","Bradford Press","Assisted Pull-Up","Negative Pull-Up","Scapular Pull-Up","Single-Arm Lat Pulldown","Iso-Lateral Pulldown","Bayesian Cable Curl","Overhead Cable Curl"];
  const bend=(S,E,W)=>{const Lx=Math.hypot(E.x-S.x,E.y-S.y)||1,Tt={x:(E.x-S.x)/Lx,y:(E.y-S.y)/Lx},nn={x:Tt.y,y:-Tt.x},l2=Math.hypot(W.x-E.x,W.y-E.y)||1,dx=(W.x-E.x)/l2,dy=(W.y-E.y)/l2;return {side:dx*nn.x+dy*nn.y,a:Math.acos(Math.max(-1,Math.min(1,dx*Tt.x+dy*Tt.y)))/D};};
  // excepted as projections (as in earlier batches): pulldowns (arms overhead) and bars behind the neck (elbows out to the sides)
  out._bends=L.filter(k=>O[k].f!=="ohcurl"&&O[k].f!=="pulldown"&&!O[k].btn&&!O[k].bradford).map(k=>{let w=0;T.forEach(t=>{const j=P(k,t);if(j.E&&j.S&&j.Wr){const b=bend(j.Sa||j.S,j.E,j.Wr);if(b.a>8&&b.side<0) w=Math.max(w,b.a);}});return [k,Math.round(w)];}).filter(x=>x[1]>0);
  out._names=L.map(k=>[k,!!O[k],!!FIG._bad(k),FIG._cues(k).c.length]);return out;});
const R=r;
for(const n of ["Push Press","Kettlebell Push Press"]){const v=R[n];ok(n+': feet fixed; the knees dip (below 170°) and drive; then the bar presses straight up', v.feet<.05&&v.knee<170&&v.vert<1&&v.up>25&&v.reach, v);}
for(const n of ["Kettlebell Overhead Press","Band Overhead Press"]){const v=R[n];ok(n+': the weight goes straight up over mid-foot to lockout', v.vert<.6&&v.up>25&&v.reach, v);}
for(const n of ["Shoulder Press","Arnold Press","Smith Machine Overhead Press"]){const v=R[n];ok(n+': seated, hips still; pressed to lockout over the shoulders; arms never longer than they are'+(n==="Arnold Press"?'; the elbows start in front':'')+(n.startsWith("Smith")?'; the bar straight up its rails':''), v.hips<.05&&v.reach&&v.up>25&&(n.startsWith("Smith")?v.vert<.05&&v.lock<12:v.lock<4)&&(n!=="Arnold Press"||v.elbowFwd>4), v);}
{const v=R["Behind-the-Neck Press"];ok('Behind-the-neck press: starts behind the head, locks out over the shoulders, the bar never through the head', v.start<-3&&Math.abs(v.end)<2&&v.clear>0&&v.reach, v);}
{const v=R["Bradford Press"];ok('Bradford press: from in front to behind the head over the top, never through it', v.start>3&&v.end<-3&&v.clear>0&&v.reach, v);}
{const v=R["Assisted Pull-Up"];ok('Assisted pull-up: hands fixed, centre of mass under the bar, shins along the pad (near level), the body rises', v.grips<.05&&v.under<.5&&v.shin<25&&v.up>20, v);}
{const v=R["Negative Pull-Up"];ok('Negative pull-up: the lowering takes several times as long as getting up; hanging true', v.tempo[2]>=4*v.tempo[0]&&v.under<.5, v);}
{const v=R["Scapular Pull-Up"];ok('Scapular pull-up: hands and arm roots fixed, arms straight, the trunk rises a few cm, hanging true', v.grips<.05&&v.root<.05&&v.arms>165&&v.rise>3&&v.under<.6, v);}
{const v=R["Iso-Lateral Pulldown"];ok('Iso-lateral pulldown: the handle rides its lever (constant radius) down to the chest', v.arc<.05&&v.reach&&v.down>25, v);}
{const v=R["Bayesian Cable Curl"];ok('Bayesian curl: the elbow held still behind the trunk (relative to it); with the cable counted the centre of pressure stays on mid-foot; the cable only lengthens', v.behind<0&&v.elbow<.05&&Math.abs(v.cop[0]-v.mid)<.5&&Math.abs(v.cop[1]-v.mid)<.5&&v.rise>-.05&&v.fa<.05, v);}
{const v=R["Overhead Cable Curl"];ok('Overhead cable curl: elbows fixed at shoulder height, forearms their length, hands never into the head, the pulls equal and both cables only lengthen', v.level<.05&&v.elbows<.05&&v.fa<.05&&v.head>12&&v.rise>-.05&&v.sym<.05, v);}
ok('every batch-F2 elbow bends the natural way', r._bends.length===0, r._bends);
ok('every batch-F2 exercise has a figure, cues and a mistake', r._names.length===16&&r._names.every(x=>x[1]&&x[2]&&x[3]>=3), r._names.filter(x=>!x[1]||!x[2]||x[3]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
