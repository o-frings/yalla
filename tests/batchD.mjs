import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,V=FIG._fv,SEGs=FIG._seg,MID=FIG._mid,T=[...Array(41)].map((_,i)=>i/40);
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn,bad)=>T.map(t=>fn(P(n,t,bad),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  const S_=(j,i)=>(j.sa||j.sh)[i],arms=j=>[0,1].filter(i=>j.wr&&j.wr[i]);
  const sphere=n=>{const j0=P(n,0);return f(mx(all(n,j=>mx(arms(j).map(i=>Math.abs(d(j.wr[i],S_(j,i))-d(j0.wr[i],S_(j0,i))))))));};
  const stillBody=n=>{const j0=P(n,0);return f(mx(all(n,j=>d(j.Hc,j0.Hc)+d(j.Sc,j0.Sc))));};
  const elev=(j,i)=>Math.acos(Math.max(-1,Math.min(1,dot(sub(j.wr[i],S_(j,i)),{x:-j.u.x,y:-j.u.y,z:-j.u.z})/d(j.wr[i],S_(j,i)))))*180/Math.PI;   // 0 = hanging along the trunk
  const rise=(n,i,Pp,t0)=>{const j0=P(n,t0||0);return f(mn(all(n,j=>d(j.wr[i],Pp)-d(j0.wr[i],Pp))));};
  const out={},Z={x:0,y:0,z:1},X={x:1,y:0,z:0};
  // lateral raises
  for(const n of ["Lateral Raise","Dumbbell Lateral Raise"]){const j0=P(n,0),j1=P(n,1),L=j=>[{m:.08,p:j.wr[0]},{m:.08,p:j.wr[1]}];
    const sag=all(n,j=>V.cop3(j,Z,L(j),[])),lat=all(n,j=>V.cop3(j,X,L(j),[])),thigh=mn([0,1].map(i=>Math.abs(j0.wr[i].x)-Math.abs(j0.hip[i].x)-(FIG._surf["thF"].f(.6)+1.9)-10));
    out[n]={sphere:sphere(n),plane:f(mx(all(n,j=>Math.abs(j.wr[0].z-j0.wr[0].z)))),top:f(j1.wr[0].y-j1.sh[0].y),high:f(mx(all(n,j=>j.wr[0].y-j.sh[0].y))),clear:f(thigh),
      lat:[f(mn(lat)),f(mx(lat))],sag:[f(mn(sag)),f(mx(sag))],foot:[f(j0.an[0].z-SEGs.heel),f(j0.an[0].z+SEGs.toe)],bad:f(P(n,1,true).wr[0].y-P(n,1,true).sh[0].y)};}
  {const n="Cable Lateral Raise",m=F.lateral.M.cable,Pp=V.v3(m.P[0],m.P[1],m.P[2]),j0=P(n,0),j1=P(n,1),lat=all(n,j=>V.cop3(j,X,[],[V.pull(j.wr[0],Pp,m.k)]));
    out[n]={sphere:sphere(n),lat:[f(mn(lat)),f(mx(lat))],base:[f(j0.an[0].x-5.4),f(j0.an[1].x+5.4)],rise:rise(n,0,Pp),top:f(j1.wr[0].y-j1.sh[0].y),hip:f(mx(all(n,j=>d(j.wr[1],j0.wr[1]))))};}
  {const n="Leaning Cable Lateral Raise",m=F.lateral.M.lean,Pp=V.v3(m.P[0],m.P[1],m.P[2]),j0=P(n,0),j1=P(n,1);
    const need=all(n,j=>{const W=1,N=W-V.pull(j.wr[0],Pp,m.k).F.y,p0=V.cop3(j,X,[],[V.pull(j.wr[0],Pp,m.k)]),mid=(j.an[0].x+j.an[1].x)/2;return (mid*N-p0*N)/j.grip.y;});
    out[n]={sphere:sphere(n),body:stillBody(n),grip:f(mx(all(n,j=>d(j.grip,j0.grip)))),pull:[f(mn(need)),f(mx(need))],rise:rise(n,0,Pp),lean:f(Math.atan2(-j0.u.x,j0.u.y)*180/Math.PI),top:f(mx(all(n,j=>dot(sub(j.wr[0],j.sa[0]),j.u))))};}
  {const n="Machine Lateral Raise",j1=P(n,1);out[n]={elbow:f(mx(all(n,j=>Math.abs(d(j.el[0],j.sa[0])-SEGs.ua)+Math.abs(j.el[0].z-j.sa[0].z)))),fore:f(mx(all(n,j=>Math.abs(j.wr[0].z-j.el[0].z-(SEGs.fa+SEGs.grip))+Math.abs(j.wr[0].y-j.el[0].y)))),top:f(j1.el[0].y-j1.sa[0].y)};}
  {const n="Lying Lateral Raise",j0=P(n,0),j1=P(n,1);out[n]={sphere:sphere(n),body:stillBody(n),vert:f(Math.abs(j1.wr[1].x-j1.sa[1].x)),above:f(j1.wr[1].y-j1.sa[1].y),start:f(elev(j0,1)),incline:f(Math.atan2(j0.u.y,-j0.u.x)*180/Math.PI)};}
  {const n="Cable Y-Raise",PR=V.v3(-46,12,6),PL=V.v3(46,12,6),j0=P(n,0),j1=P(n,1),sag=all(n,j=>V.cop3(j,Z,[],[V.pull(j.wr[0],PL,.06),V.pull(j.wr[1],PR,.06)]));
    out[n]={sphere:sphere(n),sag:[f(mn(sag)),f(mx(sag))],foot:[f(j0.an[0].z-SEGs.heel),f(j0.an[0].z+SEGs.toe)],cross:f(j0.wr[0].x-j0.wr[1].x),front:f(mn([0,1].map(i=>j0.wr[i].z-j0.sh[i].z))),y:f(elev(j1,0)),rise:[rise(n,0,PL),rise(n,1,PR)]};}
  // standing cable flies
  for(const n of ["Cable Fly","Cable Crossover","High-to-Low Cable Fly","Low-to-High Cable Fly","Single-Arm Cable Fly","Cable Rear Delt Fly"]){const m=F.cablefly.M[O[n].mode],a=m.rear?{x:0,y:0,z:-1}:Z,j0=P(n,0),j1=P(n,1);
    const cops=all(n,j=>V.cop3(j,a,[],F.cablefly.forces(j,m))),base=m.rear?[f(-dot(j0.an[0],{x:0,y:0,z:1})-SEGs.heel),f(-dot(j0.an[0],{x:0,y:0,z:1})+SEGs.toe)]:[f(-16-SEGs.heel),f(16+SEGs.toe)];
    const hs=arms(j1).filter(i=>!(m.one&&i));out[n]={sphere:sphere(n),cop:[f(mn(cops)),f(mx(cops))],base,rise:hs.map(i=>rise(n,i,F.cablefly.P(m,i))),lean:f(F.cablefly.lean(m)),
      meet:m.rear?null:(m.one?f(Math.abs(j1.wr[0].x)):f(j1.wr[1].x-j1.wr[0].x)),front:m.rear?f(mx([0,1].map(i=>j0.wr[i].z-j0.sh[i].z))):f(mn(hs.map(i=>j1.wr[i].z-j1.sh[i].z))),
      out:m.rear?f(mx([0,1].map(i=>Math.abs(j1.wr[i].z-j1.sa[i].z)+Math.abs(j1.wr[i].y-j1.sa[i].y)))):null,bad:f(d(P(n,1,true).wr[0],P(n,1,true).sa[0])/d(j1.wr[0],j1.sa[0]))};}
  // seated flies
  {const n="Pec Deck",j1=P(n,1);out[n]={circle:f(mx(all(n,j=>[0,1].reduce((s,i)=>s+Math.abs(j.el[i].y-j.sa[i].y)+Math.abs(d(j.el[i],j.sa[i])-SEGs.ua),0)))),fore:f(mx(all(n,j=>Math.abs(j.wr[0].x-j.el[0].x)+Math.abs(j.wr[0].z-j.el[0].z)))),meet:f(j1.el[1].x-j1.el[0].x),bad:f(P(n,1,true).el[0].y-P(n,1,true).sa[0].y)};}
  for(const n of ["Machine Chest Fly","Seated Cable Fly","Reverse Pec Deck","Reverse Pec-Deck"]){const m=F.machfly.M[O[n].mode],j0=P(n,0),j1=P(n,1),jm=m.rev?j0:j1,jo=m.rev?j1:j0;
    out[n]={sphere:sphere(n),level:f(mx(all(n,j=>Math.abs(j.wr[0].y-j.sa[0].y-m.dh)))),meet:f(Math.abs(jm.wr[1].x-jm.wr[0].x)),open:f(mx([0,1].map(i=>(jo.wr[i].z-jo.sa[i].z)*(m.rev?-1:1)))),
      rise:m.cable?[0,1].map(i=>rise(n,i,V.v3((i?1:-1)*F.machfly.PX,j0.sa[i].y+m.dh,-4))):null};}
  // lying flies
  for(const n of ["Dumbbell Fly","Incline Dumbbell Fly","Decline Dumbbell Fly","Flat Bench Cable Fly","Incline Cable Fly","Decline Cable Fly"]){const m=F.lyingfly.M[O[n].mode],j0=P(n,0),j1=P(n,1);
    out[n]={sphere:sphere(n),over:f(mx([0,1].map(i=>Math.abs(j0.wr[i].x)))),up:f(mn([0,1].map(i=>j0.wr[i].z-j0.sh[i].z))),level:f(mn([0,1].map(i=>dot(sub(j1.el[i],j1.sh[i]),j1.f)))),
      out:f(mn([0,1].map(i=>Math.abs(j1.wr[i].x)-Math.abs(j1.sh[i].x)))),rise:m.cable?[0,1].map(i=>rise(n,i,V.v3((i?1:-1)*58,j0.sh[i].y,-50),1)):null,bad:f(d(P(n,1,true).wr[0],P(n,1,true).sh[0])/d(j1.wr[0],j1.sh[0]))};}
  // rear-delt flies from above
  for(const n of ["Rear Delt Fly","Rear-Delt Fly","Bent-Over Lateral Raise","Prone T-Raise"]){const j0=P(n,0),j1=P(n,1),prone=O[n].mode==="prone",Y={x:0,y:1,z:0};
    const c=all(n,j=>V.com3(j,[{m:j.load/2,p:j.wr[0]},{m:j.load/2,p:j.wr[1]}]).y);
    out[n]={sphere:sphere(n),hang:f(mx([0,1].map(i=>Math.hypot(j0.wr[i].x-j0.sh[i].x,j0.wr[i].y-j0.sh[i].y)))),levelZ:f(mx([0,1].map(i=>Math.abs(j1.wr[i].z-j1.sh[i].z)))),square:f(mx([0,1].map(i=>Math.abs(dot(sub(j1.wr[i],j1.sh[i]),j1.u))))),
      com:prone?null:[f(mn(c)),f(mx(c))],foot:prone?null:[f(j0.an[0].y-SEGs.heel),f(j0.an[0].y+SEGs.toe)],floor:f(mn(all(n,j=>mn([0,1].map(i=>j.wr[i].z)))))};}
  const C2=Object.keys(O).filter(k=>["lateral","cablefly","machfly","lyingfly","revfly"].includes(O[k].f));out._names=C2.map(k=>[k,!!FIG._bad(k),FIG._cues(k).c.length]);
  out._floor=FIG._fv?1:0;return out; });
const R=r,in_=(v,a,b)=>v[0]>=a&&v[1]<=b;
for(const n of ["Lateral Raise","Dumbbell Lateral Raise"]){const v=R[n];ok(n+': each hand on a sphere about its shoulder (elbow bend fixed), in the body\'s plane; up to shoulder height and no higher; the weights clear the thighs; centred side to side and over the foot; the mistake goes higher', v.sphere<.05&&v.plane<.05&&v.top<=1&&v.top>-8&&v.high<=1&&v.clear>0&&Math.abs(v.lat[0])<.5&&Math.abs(v.lat[1])<.5&&in_(v.sag,v.foot[0],v.foot[1])&&v.bad>8, v);}
{const v=R["Cable Lateral Raise"];ok('Cable lateral raise: with the cable counted, the centre of pressure stays between the feet; the hand on its sphere; the cable only lengthens; no higher than the shoulder; the free hand stays on the hip', in_(v.lat,v.base[0],v.base[1])&&v.sphere<.05&&v.rise>-.05&&v.top<=1&&v.hip<.05, v);}
{const v=R["Leaning Cable Lateral Raise"];ok('Leaning cable lateral raise: the body leans about 14° as one piece and holds still; the hand on the post stays put and must pull (a modest pull) to hold the lean against the cable; the cable only lengthens; the arm stops at shoulder level', v.body<.05&&v.grip<.05&&v.pull[0]>0&&v.pull[1]<.35&&v.rise>-.05&&Math.abs(v.lean-14)<.5&&v.top<=1&&v.sphere<.05, v);}
{const v=R["Machine Lateral Raise"];ok('Machine lateral raise: the elbows swing on a circle about the shoulders in the body\'s plane, the forearms level and forward; to shoulder height', v.elbow<.05&&v.fore<.05&&v.top<=1&&v.top>-8, v);}
{const v=R["Lying Lateral Raise"];ok('Lying lateral raise: the body still on a 30° bench; the top arm from along the body up to vertical', v.sphere<.05&&v.body<.05&&v.vert<4&&v.above>40&&v.start<20&&Math.abs(v.incline-30)<.5, v);}
{const v=R["Cable Y-Raise"];ok('Cable Y-raise: hands on their spheres from in front of the thighs, level with the shoulders, to a Y overhead (about 135°); cables crossed and only lengthening; over the foot with both pulls counted', v.sphere<.05&&v.cross>-30&&v.front>10&&Math.abs(v.y-135)<8&&v.rise.every(x=>x>-.05)&&in_(v.sag,v.foot[0],v.foot[1]), v);}
for(const n of ["Cable Fly","Cable Crossover","High-to-Low Cable Fly","Low-to-High Cable Fly","Single-Arm Cable Fly","Cable Rear Delt Fly"]){const v=R[n],rear=n.includes("Rear");
  ok(n+': hands on spheres about the shoulders (elbows fixed); with the cables counted the centre of pressure stays inside the stance; cables only lengthen; '+(rear?'the hands open from crossed in front to straight out at shoulder height':'the hands meet in front of the body')+'; the mistake bends the elbows',
    v.sphere<.05&&in_(v.cop,v.base[0],v.base[1])&&v.rise.every(x=>x>-.05)&&(rear?(v.front<-10&&v.out<6):(v.front>10&&(n.includes("Single")?v.meet<6:n.includes("Crossover")||n.includes("High-to-Low")?v.meet<0:v.meet>0&&v.meet<12)))&&v.bad<.8, v);}
{const v=R["Pec Deck"];ok('Pec deck: the elbows on level circles about the shoulders, forearms upright, until the pads between the elbows meet; the mistake drops the elbows', v.circle<.05&&v.fore<.05&&v.meet<20&&v.meet>0&&v.bad<-5, v);}
for(const n of ["Machine Chest Fly","Seated Cable Fly","Reverse Pec Deck","Reverse Pec-Deck"]){const v=R[n];ok(n+': hands on level circles about the shoulders (elbows fixed) between meeting in front and open to the sides'+(v.rise?'; the cables only lengthen':''), v.sphere<.05&&v.level<.05&&v.meet<10&&v.open<6&&(!v.rise||v.rise.every(x=>x>-.05)), v);}
for(const n of ["Dumbbell Fly","Incline Dumbbell Fly","Decline Dumbbell Fly","Flat Bench Cable Fly","Incline Cable Fly","Decline Cable Fly"]){const v=R[n];ok(n+': hands on spheres about the shoulders; over the chest at the top; out to the sides until the upper arms are level with the trunk, no lower'+(v.rise?'; cables only lengthen':'')+'; the mistake bends the elbows', v.sphere<.05&&v.over<8&&v.up>40&&v.level>-8&&v.level<4&&v.out>20&&(!v.rise||v.rise.every(x=>x>-.05))&&v.bad<.8, v);}
for(const n of ["Rear Delt Fly","Rear-Delt Fly","Bent-Over Lateral Raise","Prone T-Raise"]){const v=R[n];ok(n+': the arms start hanging straight under the shoulders and open to level with them, square to the trunk; hands on spheres'+(v.com?'; body and weights over the feet':'')+'; the weights stay off the floor', v.sphere<.05&&v.hang<1&&v.levelZ<1.5&&v.square<3&&(!v.com||in_(v.com,v.foot[0],v.foot[1]))&&v.floor>-130, v);}
ok('every batch-C2 exercise has a figure, cues and a mistake', r._names.length===28&&r._names.every(x=>x[1]&&x[2]>=3), r._names.filter(x=>!x[1]||x[2]<3));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
