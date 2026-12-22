import { boot } from './lib.mjs';
// Equipment and the person's own limbs never pass through the body: every different exercise is posed at four moments of
// its rep, and points on each piece of equipment, and just off the skin of each arm, leg and the head, are tested for
// lying inside the body's skin (how many times the skin is wound round the point) and how deep. Soft contact is allowed:
// a cushion or a bar pressed into flesh, the calf folded on the thigh, the thigh on the belly in a deep squat.
const DEEP=6.5, FOLD=9;   // cm: a limb or a piece of equipment in the body; soft parts pressed on each other (a joint's fold, the thighs on the belly and on each other at full hip flexion)
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,1200)));
const s=await boot(process.argv[2],{});
const res=await s.pg.evaluate(async fr=>{openInfo('Back Squat');await new Promise(r=>setTimeout(r,200));const cv=document.querySelector('#infoFig canvas');const R={},seen=new Set();
 // (exercises that share a figure are posed once)
 const names=Object.keys(FIG._of).filter(n=>{const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0),q=FIG.pose3(n,T*.3,false),k=JSON.stringify([q.J.sh,q.J.L.wr,q.J.R.wr,q.J.L.leg.an,q.J.R.leg.an,q.props.length]);if(seen.has(k)) return false;seen.add(k);return true;});
 const sb=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  rot=(q,v)=>{const u=[q[0],q[1],q[2]],t=cr(u,v).map(x=>2*x),c=cr(u,t);return v.map((x,i)=>x+q[3]*t[i]+c[i]);};

 const I0=()=>AV3._info();let part=null,tri=null,nV=0,W=null;
 const REG=b=>b==='pelvis'?'pelvis':/^spine_0[12]$/.test(b)?'belly':b==='spine_03'||/^clavicle/.test(b)?'chest':b==='Head'||b==='neck_01'?'head':/^(thigh|calf|upperarm|lowerarm)_[lr]$/.test(b)?b:/^(foot|ball)_/.test(b)?'foot'+b.slice(-2):/_(l|r)$/.test(b)?'hand'+b.slice(-2):'head';
 const NEAR={pelvis:['belly','thigh_l','thigh_r'],belly:['pelvis','chest'],chest:['belly','head','upperarm_l','upperarm_r'],head:['chest']};['l','r'].forEach(d=>{NEAR['thigh_'+d]=['pelvis','calf_'+d];NEAR['calf_'+d]=['thigh_'+d,'foot_'+d];NEAR['foot_'+d]=['calf_'+d];NEAR['upperarm_'+d]=['chest','lowerarm_'+d];NEAR['lowerarm_'+d]=['upperarm_'+d,'hand_'+d];NEAR['hand_'+d]=['lowerarm_'+d];});
 let tpart=null;const setup=()=>{const I=I0();nV=I.n;tri=I.tri;part=new Array(nV);for(let v=0;v<nV;v++) part[v]=REG(I.skel[I.wi[4*v]]);tpart=[];for(let q=0;q<tri.length;q+=3) tpart.push(part[tri[q]]===part[tri[q+1]]&&part[tri[q]]===part[tri[q+2]]?part[tri[q]]:'');};
 const C=2.5;
 for(const n of names){let F=null;try{await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:1,at:()=>F,sample:c=>FIG.pose3(n,c,false)}});if(!part) setup();
  const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0),hits={};
  for(let i=0;i<fr;i++){const t=T*i/fr;F=FIG.pose3(n,t,false);const Z=AV3._skinP(0),P=Z.P,G=AV3._fig(0);
   let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,yl=1e9,yh=-1e9;for(let v=0;v<nV;v++){const x=P[3*v],y=P[3*v+1],z=P[3*v+2];if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;if(y<yl)yl=y;if(y>yh)yh=y;}
   const nx=Math.ceil((x1-x0)/C)+1,nz=Math.ceil((z1-z0)/C)+1,grid=new Array(nx*nz),N=new Float32Array(3*nV);
   for(let q=0;q<tri.length;q+=3){const a=3*tri[q],b=3*tri[q+1],c=3*tri[q+2],ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],X=uy*vz-uz*vy,Y=uz*vx-ux*vz,Zz=ux*vy-uy*vx;[a,b,c].forEach(k=>{N[k]+=X;N[k+1]+=Y;N[k+2]+=Zz;});
    const i0=Math.floor((Math.min(P[a],P[b],P[c])-x0)/C),i1=Math.floor((Math.max(P[a],P[b],P[c])-x0)/C),k0=Math.floor((Math.min(P[a+2],P[b+2],P[c+2])-z0)/C),k1=Math.floor((Math.max(P[a+2],P[b+2],P[c+2])-z0)/C);
    for(let ii=i0;ii<=i1;ii++) for(let kk=k0;kk<=k1;kk++){const g=ii*nz+kk;(grid[g]||(grid[g]=[])).push(q);}}
   // how many times the skin is wound round a point: crossings of the ray straight up, out +1, in -1
   const wind=(x,y,z,own)=>{if(x<=x0||x>=x1||z<=z0||z>=z1||y<yl||y>yh) return 0;x+=1.3e-4;z+=2.1e-4;const L=grid[Math.floor((x-x0)/C)*nz+Math.floor((z-z0)/C)];if(!L) return 0;let w=0,wd=0;for(let j=0;j<L.length;j++){const q=L[j];if(own&&tpart[q/3]===own) continue;const a=3*tri[q],b=3*tri[q+1],c=3*tri[q+2],ax=P[a]-x,az=P[a+2]-z,bx=P[b]-x,bz=P[b+2]-z,cx=P[c]-x,cz=P[c+2]-z,A=bx*cz-bz*cx,B=cx*az-cz*ax,D=ax*bz-az*bx;if((A>0&&B>0&&D>0)||(A<0&&B<0&&D<0)){const s=A+B+D,yy=(A*P[a+1]+B*P[b+1]+D*P[c+1])/s;if(yy>y) w+=s<0?1:-1;else wd-=s<0?1:-1;}}return Math.min(w,wd);};
   const sgn=W==null?(W=wind((P[0]+0),0,0),1):1;
   const byPart={};for(let v=0;v<nV;v++) (byPart[part[v]]=byPart[part[v]]||[]).push(v);
   const nearest=(p,skip)=>{let m=1e9,g=null;for(const k in byPart){if(skip&&skip.has(k)) continue;const L=byPart[k];for(let j=0;j<L.length;j++){const v=3*L[j],dx=P[v]-p[0],dy=P[v+1]-p[1],dz=P[v+2]-p[2],d=dx*dx+dy*dy+dz*dz;if(d<m){m=d;g=k;}}}return [Math.sqrt(m),g];};
   const put=(key,d,p)=>{if(d>(hits[key]?hits[key][0]:0)) hits[key]=[+d.toFixed(1),+t.toFixed(2),p.map(x=>Math.round(x))];};
   const sh=g=>g.replace(/_[lr]$/,'');
   (G.props||[]).forEach(p=>{const nm3=(p.col||'?')+(p.k==='sph'?'ball':p.k==='cyl'?'':'box');const pts=[];
     if(p.k==='cyl'){const d=sb(p.b,p.a),L=Math.hypot(...d),m=Math.max(1,Math.ceil(L/1.2)),u=nm(d),a1=nm(cr(u,Math.abs(u[1])<.9?[0,1,0]:[1,0,0])),a2=cr(u,a1),rs=p.r>4?[p.r*.98,p.r*.6]:[p.r*.95],na=p.r>4?16:8;for(let j=0;j<=m;j++) for(const rr of rs) for(let q=0;q<na;q++){const c=Math.cos(q*2*Math.PI/na)*rr,s=Math.sin(q*2*Math.PI/na)*rr;pts.push(p.a.map((x,z)=>x+d[z]*j/m+a1[z]*c+a2[z]*s));}}
     else if(p.k==='sph'){for(let j=0;j<120;j++){const y=1-2*(j+.5)/120,r=Math.sqrt(1-y*y),f=j*2.39996;pts.push([p.c[0]+p.r*r*Math.cos(f),p.c[1]+p.r*y,p.c[2]+p.r*r*Math.sin(f)]);}}
     else if(p.k==='obox'){const Q=p.h.map(h=>Math.max(1,Math.min(14,Math.ceil(h/1.5))));for(let a=-Q[0];a<=Q[0];a++) for(let b=-Q[1];b<=Q[1];b++) for(let c=-Q[2];c<=Q[2];c++){if(Math.abs(a)!==Q[0]&&Math.abs(b)!==Q[1]&&Math.abs(c)!==Q[2]) continue;pts.push(p.c.map((x,z)=>x+p.u[z]*p.h[0]*a/Q[0]+p.v[z]*p.h[1]*b/Q[1]+p.w[z]*p.h[2]*c/Q[2]));}}
     else if(p.k==='prism'){const A=p.A,B=p.B,m=A.length,cA=[0,1,2].map(z=>A.reduce((q,x)=>q+x[z],0)/m),cB=[0,1,2].map(z=>B.reduce((q,x)=>q+x[z],0)/m);for(let j=0;j<m;j++){const a2=A[(j+1)%m],b2=B[(j+1)%m];for(let e=0;e<1;e+=.1) for(let w=0;w<=1;w+=.0625){const pa=A[j].map((x,z)=>x+(a2[z]-x)*e),pb=B[j].map((x,z)=>x+(b2[z]-x)*e);pts.push(pa.map((x,z)=>x+(pb[z]-x)*w));}for(let e=.2;e<1;e+=.2){pts.push(cA.map((x,z)=>x+(A[j][z]-x)*e),cB.map((x,z)=>x+(B[j][z]-x)*e));}}}
     let ins=pts.filter(q=>wind(q[0],q[1],q[2])>0&&wind(q[0]+.07,q[1],q[2]+.05)>0&&wind(q[0]-.06,q[1],q[2]+.08)>0);if(ins.length>60){const st=ins.length/60;ins=ins.filter((_,j)=>Math.floor(j/st)!==Math.floor((j-1)/st));}
     ins.forEach(q=>{const [d,g]=nearest(q);if((p.grip||p.kind||p.col==='rub'||p.col==='band')&&/^hand/.test(g)) return;put(nm3+(p.grip?'*':'')+' in '+sh(g),d,q);});});
   // the body's own parts: a point just off the skin of one part that lies inside the body is inside another part
   for(const g in byPart){if(!/arm|hand|calf|foot|thigh|head/.test(g)) continue;const skip=new Set([g]),L=byPart[g],st=L.length>900?2:1;let cnt=0;const cand=[];for(let j=0;j<L.length;j+=st){const v=3*L[j],l=Math.hypot(N[v],N[v+1],N[v+2])||1,e=.5;const p=[P[v]+N[v]/l*e,P[v+1]+N[v+1]/l*e,P[v+2]+N[v+2]/l*e];if(wind(p[0],p[1],p[2])>0&&wind(p[0],p[1],p[2],g)>0) cand.push(p);}
     // the part's own skin left out, the winding is taken as the whole solid angle (the cut at the joint counts little); deepest points first
     const Q=cand.map(p=>[p,nearest(p,skip)]).filter(([p,[d,g2]])=>d>(NEAR[g].includes(g2)?2.5:1)).sort((x,y)=>y[1][0]-x[1][0]),done={};
     for(const [p,[d,g2]] of Q){const c=done[g2]||(done[g2]={n:0,ok:0});if(c.ok||c.n>=6) continue;c.n++;let w=0;for(let q=0;q<tri.length;q+=3){if(tpart[q/3]===g) continue;const a=3*tri[q],b=3*tri[q+1],e=3*tri[q+2],ax=P[a]-p[0],ay=P[a+1]-p[1],az=P[a+2]-p[2],bx=P[b]-p[0],by=P[b+1]-p[1],bz=P[b+2]-p[2],cx=P[e]-p[0],cy=P[e+1]-p[1],cz=P[e+2]-p[2],la=Math.sqrt(ax*ax+ay*ay+az*az),lb=Math.sqrt(bx*bx+by*by+bz*bz),lc=Math.sqrt(cx*cx+cy*cy+cz*cz),det=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);w+=Math.atan2(det,la*lb*lc+(ax*bx+ay*by+az*bz)*lc+(bx*cx+by*cy+bz*cz)*la+(cx*ax+cy*ay+cz*az)*lb);}
      if(Math.abs(w)/(2*Math.PI)<.6) continue;c.ok=1;put(NEAR[g].includes(g2)?sh(g)+' folds into '+sh(g2):sh(g)+' in '+(g2.slice(-2)===g.slice(-2)?'own ':'')+sh(g2),d,p);}}
  }
  R[n]=hits;}catch(e){R[n]={err:String(e&&e.stack||e).slice(0,300)};}}
 return R;},4);
const errs=Object.entries(res).filter(([,v])=>v.err),deep=[];
for(const n in res){ if(res[n].err) continue; for(const [k,v] of Object.entries(res[n])) if(v[0]>(/folds|^thigh in (own )?(belly|thigh)$/.test(k)?FOLD:DEEP)) deep.push(n+': '+k+' '+v[0]+' cm @'+v[1]); }
ok('every exercise could be checked ('+Object.keys(res).length+')', errs.length===0, errs.slice(0,3));
ok('no equipment and no limb deeper than '+DEEP+' cm in the body, no soft fold deeper than '+FOLD, deep.length===0, deep.slice(0,14));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
