// Yalla: FIG, the exercise figures (side, front and top views) and their 3D poses for AV3. Self-contained.
import { DONTS, MCOLOR, explainFor, muscleFor } from "./data.js";
import { AV3 } from "./av3.js";
import { avatarBody, esc } from "./app.js";
// ---- exercise figures: a side-view figure that loops one rep in the info sheet, lowering slower than it lifts. Each
// family was assessed before it was modelled: its rules (bar over mid-foot, depth, joint ranges) are built into the pose
// and checked across every frame by the test suite. The figure points at what matters as it happens: guides (a line or
// trace for the position or path), a caption from the exercise's own cues at the moment each applies, a glow on the
// working muscle where it is longest under load, and, where the exercise has a matching mistake, a toggle that plays
// that fault in red. The body is drawn once, in the muscle map's style and with measured proportions; a family only
// supplies where the joints are at each moment of the rep, so every exercise in it reuses the same body. Units are about
// a centimetre on a 180 cm lifter; x grows forward, y down, the floor at 0. ----
const FIG=(function(){
  const R=Math.PI/180;
  const seg=(p,len,a)=>({x:p.x+len*Math.sin(a*R),y:p.y-len*Math.cos(a*R)});   // a: degrees from vertical, + forward
  const lerp=(a,b,t)=>a+(b-a)*t, clamp=v=>Math.max(0,Math.min(1,v)), ease=t=>.5-.5*Math.cos(Math.PI*t);
  const asd=v=>Math.asin(Math.max(-1,Math.min(1,v)))/R, f1=v=>v.toFixed(1);
  const BAD="var(--red)", GUIDE="var(--accent)";
  // proportions of a 180 cm adult (Winter's anthropometric tables): ankle joint 7 above the floor, shank 44, thigh 44,
  // trunk (hip joint to shoulder joint) 52, upper arm 33.5, forearm 26.5 to the wrist and 7 more to the middle of the
  // grip; the foot 27 long, its heel 6.5 behind the ankle joint and its middle 7 in front of it
  const SEG={ankle:7,shin:44,thigh:44,torso:52,ua:33.5,fa:26.5,grip:7,heel:6.5,toe:20.5,fs:.95};   // fs: the upper arm drawn a little short where it turns out of the page (a push-up); 1 for the 3D body
  let MID=7, ARM=SEG.fa+SEG.grip;
  // the drawn body: s height (180 cm = 1), ka arm and kl leg length against the reference, and depth factors per region
  // (1 = the reference man); setBody fills them from a person's measurements, or from the women's medians
  const BK={s:1,ka:1,kl:1,head:1,neck:1,chest:1,waist:1,hips:1,thigh:1,calf:1,arm:1};
  function ik(s,h,a,b,sign){const dx=h.x-s.x,dy=h.y-s.y;let d=Math.hypot(dx,dy);d=Math.max(Math.abs(a-b)+.01,Math.min(a+b-.01,d));
    const phi=Math.atan2(dy,dx),al=Math.acos((a*a+d*d-b*b)/(2*a*d)),g=phi+sign*al,e={x:s.x+a*Math.cos(g),y:s.y+a*Math.sin(g)};
    const ex=h.x-e.x,ey=h.y-e.y,el=Math.hypot(ex,ey)||1;return {e,w:{x:e.x+b*ex/el,y:e.y+b*ey/el}};}
  // the elbow for a hand at w that bends the way an elbow can: the forearm folds toward the front of the upper arm
  // two-bone elbow with the given lengths, the elbow on the side sg points to along x (-1: back toward the feet or the wall)
  // a smooth path through points (Catmull–Rom), at u from 0 to 1 by equal steps between points
  function crPath(P,u){const n=P.length-1,x=Math.max(0,Math.min(n-1e-6,u*n)),i=Math.floor(x),f=x-i,p0=P[Math.max(0,i-1)],p1=P[i],p2=P[i+1],p3=P[Math.min(n,i+2)];
    return [0,1].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*f+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*f*f+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*f*f*f));}
  const HFL=3.6;   // a flat hand's wrist joint this high over the floor: the heel of the hand rests on it, not in it
  function elbowOf2(s,w,l1,l2,sg){const c=[1,-1].map(g=>ik(s,w,l1,l2,g).e);return (c[0].x-c[1].x)*sg>=0?c[0]:c[1];}
  // the same with the natural bend (the forearm toward the front of the upper arm), as elbowOf
  function elbowNat(s,w,l1,l2){const c=[1,-1].map(g=>ik(s,w,l1,l2,g).e).map(e=>{const L=Math.hypot(e.x-s.x,e.y-s.y)||1,T={x:(e.x-s.x)/L,y:(e.y-s.y)/L};return {e,k:(w.x-e.x)*T.y-(w.y-e.y)*T.x};});return (c[0].k>=c[1].k?c[0]:c[1]).e;}
  // the elbow under the hand (the forearm upright, as in a press or a pulldown) while the upper arm reaches it; past that,
  // of the two places the arm can bend, the one nearer that point: choosing by another rule there (one bend direction, or
  // elbowOf's), the elbow jumped from below the hand to above it (a pulldown's, 41 cm) as the arm ran out of reach
  // the trunk's lean (from the hip H, length T) nearest tb at which a hand can reach P (arm length ra), or, where none
  // can, the lean that comes nearest: the two meet as P comes within reach, so a lean faded toward it never jumps
  function leanReach(H,T,tb,P,ra){const dist=a=>{const S=seg(H,T,a);return Math.hypot(S.x-P.x,S.y-P.y);};if(dist(tb)<=ra) return tb;let best=tb,bd=1e9,bf=null;
    for(let dd=-80;dd<=80;dd+=.5){const dv=dist(tb+dd);if(dv<=ra){if(bf===null||Math.abs(dd)<Math.abs(bf)) bf=dd;}else if(dv<bd){bd=dv;best=tb+dd;}}return bf!==null?tb+bf:best;}
  function elbowUnder(s,w){const E0={x:w.x,y:w.y+ARM*.955};if(Math.hypot(E0.x-s.x,E0.y-s.y)<=SEG.ua) return E0;const c=[1,-1].map(g=>ik(s,w,SEG.ua,ARM,g).e),d=e=>Math.hypot(e.x-E0.x,e.y-E0.y);return d(c[0])<=d(c[1])?c[0]:c[1];}
  function elbowOf(s,w){const c=[1,-1].map(g=>ik(s,w,SEG.ua,ARM,g).e).map(e=>{const L=Math.hypot(e.x-s.x,e.y-s.y)||1,T={x:(e.x-s.x)/L,y:(e.y-s.y)/L},n={x:T.y,y:-T.x};return {e,k:(w.x-e.x)*n.x+(w.y-e.y)*n.y};});return (c[0].k>=c[1].k?c[0]:c[1]).e;}
  // the knee for a foot at a and hip at h that bends the way a knee can: the shank folds toward the back of the thigh
  function kneeOf(a,h){const c=[1,-1].map(g=>ik(a,h,SEG.shin,SEG.thigh,g).e).map(k=>{const L=Math.hypot(h.x-k.x,h.y-k.y)||1,T={x:(h.x-k.x)/L,y:(h.y-k.y)/L},nf={x:-T.y,y:T.x};return {k,s:(a.x-k.x)*nf.x+(a.y-k.y)*nf.y};});return (c[0].s<=c[1].s?c[0]:c[1]).k;}
  const rot=(p,c,a)=>{const dx=p.x-c.x,dy=p.y-c.y,cs=Math.cos(a),sn=Math.sin(a);return {x:c.x+dx*cs-dy*sn,y:c.y+dx*sn+dy*cs};};
  const smooth01=v=>{v=clamp(v);return v*v*(3-2*v);};
  // one smooth curve through the values Y at the moments T: at rest at both ends, no stop at the points between, never past
  // them (Fritsch and Carlson's slopes). Pieces eased one by one came to rest at every point of the way.
  const thru=(T,Y,x)=>{const n=T.length-1;x=Math.max(T[0],Math.min(T[n],x));let i=0;while(i<n-1&&x>T[i+1]) i++;const d=k=>(Y[k+1]-Y[k])/(T[k+1]-T[k]),m=k=>{if(k<=0||k>=n) return 0;const a=d(k-1),b=d(k);if(a*b<=0) return 0;const h=T[k]-T[k-1],g=T[k+1]-T[k];return 3*(h+g)/((2*g+h)/a+(g+2*h)/b);},h=T[i+1]-T[i],u=(x-T[i])/h;return Y[i]+(Y[i+1]-Y[i])*u*u*(3-2*u)+h*u*(1-u)*((1-u)*m(i)-u*m(i+1));};
  // REC: while the 3D view reads a scene (pose3), the equipment helpers report what they draw, in the figure's frame, so
  // the same equipment can be built in 3D; null the rest of the time. mute runs a helper without its inner reports.
  let REC=null;const mute=f=>{if(!REC) return f();const r=REC;REC=null;try{return f();}finally{REC=r;}};
  const EQUIP_C=new Set(["var(--l3)","var(--fill)","url(#figGear)"]);
  const ln=(a,b,w,c,x)=>{if(REC&&!x&&EQUIP_C.has(c)) REC.push({t:"line",a,b,w,c});return '<line x1="'+f1(a.x)+'" y1="'+f1(a.y)+'" x2="'+f1(b.x)+'" y2="'+f1(b.y)+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"'+(x||"")+'/>';};
  const dash=(a,b,op,col)=>ln(a,b,2.2,col||GUIDE,' stroke-dasharray="4 4" stroke-opacity="'+op.toFixed(2)+'"');
  const trace=(pts,op,col)=>'<polyline points="'+pts.map(p=>f1(p.x)+","+f1(p.y)).join(" ")+'" fill="none" stroke="'+(col||GUIDE)+'" stroke-width="2.2" stroke-dasharray="4 4" stroke-linecap="round" stroke-opacity="'+op.toFixed(2)+'"/>';
  // a weight stack fed by a cable from pulley p: the cable's length is fixed, so the plates rise exactly as far as the
  // handle has moved away from the pulley since the start (w0)
  const stack=(x,p,w,w0)=>stackR(x,p,Math.max(0,Math.hypot(w.x-p.x,w.y-p.y)-Math.hypot(w0.x-p.x,w0.y-p.y)));
  const stackR=(x,p,rise)=>{const y=-17-rise;if(REC) REC.push({t:"stack",x,p,rise});
    return mute(()=>'<!--q--><rect x="'+f1(x)+'" y="-124" width="18" height="124" rx="3" fill="var(--fill)" fill-opacity=".6"/>'+ln(p,{x:x+9,y:p.y},2,"var(--l3)")+ln({x:x+9,y:p.y},{x:x+9,y:y},2,"var(--l3)")
      +'<rect class="figstack" x="'+f1(x+2)+'" y="'+f1(y)+'" width="14" height="16" rx="2" fill="var(--fill)" data-rise="'+f1(rise)+'"/><!--/q-->');};
  const ground=(x0,x1)=>'<line x1="'+x0+'" y1="1" x2="'+x1+'" y2="1" stroke="var(--sep)" stroke-width="2"/>';
  // a muscle band along one side of a limb  // equipment, seen from the side: a plate end-on, a dumbbell end-on, a kettlebell hanging from its handle, a cable handle
  // while the 3D view reads a scene, what the helpers draw is wrapped in <!--q--> marks: it is built from their reports,
  // so the readers of the drawn shapes skip it
  const recd=x=>REC?'<!--q-->'+x+'<!--/q-->':x;
  const disc=(c,r)=>{const q=!!REC;if(REC) REC.push({t:"disc",c,r});const x='<circle cx="'+f1(c.x)+'" cy="'+f1(c.y)+'" r="'+r+'" fill="url(#figGear)"/><circle cx="'+f1(c.x)+'" cy="'+f1(c.y)+'" r="'+f1(r*.22)+'" fill="#fff" fill-opacity=".55"/>';return q?'<!--q-->'+x+'<!--/q-->':x;};
  const PROP={ bar:w=>disc(w,22), backbar:w=>disc(w,19), curlbar:w=>disc(w,14), db:w=>disc(w,10),
    kb:w=>'<path d="M'+f1(w.x-5)+' '+f1(w.y+4)+'Q'+f1(w.x)+' '+f1(w.y-5)+' '+f1(w.x+5)+' '+f1(w.y+4)+'" fill="none" stroke="url(#figGear)" stroke-width="3"/><circle cx="'+f1(w.x)+'" cy="'+f1(w.y+13)+'" r="10" fill="url(#figGear)"/>',
    handle:w=>'<rect x="'+f1(w.x-3)+'" y="'+f1(w.y-7)+'" width="6" height="14" rx="3" fill="url(#figGear)"/>',
    // a dumbbell side-on, its handle along the angle a (radians on the page)
    dbAx:(w,a)=>{const c=Math.cos(a),s=Math.sin(a),P=(u,v)=>f1(w.x+c*u-s*v)+','+f1(w.y+s*u+c*v),plate=u=>'<polygon points="'+[P(u-2.4,-9),P(u+2.4,-9),P(u+2.4,9),P(u-2.4,9)].join(' ')+'" fill="url(#figGear)" stroke="url(#figGear)" stroke-width="1.5" stroke-linejoin="round"/>';
      return ln({x:w.x-c*8,y:w.y-s*8},{x:w.x+c*8,y:w.y+s*8},3,'var(--l3)')+plate(-8)+plate(8);},
    bag:w=>'<path d="M'+f1(w.x-3)+' '+f1(w.y)+'Q'+f1(w.x)+' '+f1(w.y-4)+' '+f1(w.x+3)+' '+f1(w.y)+'" fill="none" stroke="url(#figGear)" stroke-width="2"/><rect x="'+f1(w.x-10)+'" y="'+f1(w.y+1)+'" width="20" height="26" rx="6" fill="url(#figGear)"/>' };
  Object.keys(PROP).forEach(k=>{const f=PROP[k];PROP[k]=(w,a)=>{if(!REC) return f(w,a);REC.push({t:k,w,a});return recd(mute(()=>f(w,a)));};});
  // ---- map style: the body drawn like the muscle map, seen from the side the way an anatomy atlas draws the lateral
  // view. Every limb runs joint to joint along its bone axis, with a front and a back surface whose distances follow
  // ANSUR II (US Army men, medians scaled to 180 cm), measured at the middle of the outline ring, which sits 1.2 outside
  // the drawn surface: chest 25.6 deep, waist 20.2, buttock 23.9, thigh under the buttock 19.2, calf 12.7, ankle 7.3,
  // neck under the chin 12.8, upper arm 10.4, forearm 9.2; the trunk's back surface carries the
  // spine's S-curve (the lower back hollow, the upper back rounded) and the shank's front is the shin bone under the skin.
  // Each muscle is its own tapered shape between lateral positions v (−1 back surface … +1 front surface) that may shift
  // along its length (a fan, a diagonal), kept apart by seams; tendons and bony landmarks are paler, as in an atlas. One
  // outline runs round the body and one round the arm in front of it, as on the muscle map. A worked muscle takes the
  // map's colour: the main group full, the others at 42%. ----
  const BASE="var(--fig-base)", TEND="var(--fig-tendon)", LINE="var(--fig-outline)", BG="var(--sheetbg)", GAP=.7, RIM=1;
  const bump=(s,a,c,w)=>a*Math.exp(-(((s-c)/w)**2));
  // fs: which side of the joint-to-joint direction is the anatomical front; span: how far the shape runs past the joints
  let FLATB=0;
  const SURF0={
    thigh:{fs:1,span:[-.05,1.06],f:s=>lerp(4,7.2,s)+bump(s,1.6,.6,.3),b:s=>lerp(4.8,7.4,s)+bump(s,1.6,.55,.3)+bump(s,2.2,.8,.16)},
    shin:{fs:1,span:[-.03,1.06],f:s=>lerp(1.35,2.5,s)+bump(s,1.2,1,.1),b:s=>lerp(3.2,4.6,s)+bump(s,4.2,.64,.26)+bump(s,.5,.4,.16)},
    torso:{fs:1,span:[-.04,1],f:s=>lerp(8.3,9.6,s)+bump(s,1.2,.27,.17)+bump(s,2.9,.78,.1)+bump(s,.6,.6,.1)-bump(s,3.6,1.04,.08),b:s=>9.2-bump(s,1.2,.3,.13)+bump(s,2.3*(1-.65*FLATB),.74,.2)},
    ua:{fs:-1,span:[.03,1.04],f:s=>lerp(3.3,2.6,s)+bump(s,1.3,.55,.2)+bump(s,.9,.05,.14),b:s=>lerp(3.6,3,s)+bump(s,1,.4,.25)+bump(s,1,.05,.14)},
    fa:{fs:-1,span:[-.05,1.02],f:s=>lerp(2.6,1.1,s)+bump(s,1,.22,.26),b:s=>lerp(2.8,1,s)+bump(s,1.1,.2,.26)},
    neck:{fs:1,span:[0,1],f:s=>lerp(5.6,5,s),b:s=>lerp(5.4,5.2,s)}
  };
  const kz=(limb,v)=>BK.s*(limb==="thigh"?BK.thigh:limb==="shin"?BK.calf:limb==="ua"||limb==="fa"?BK.arm:limb==="torso"?lerp(BK.waist,BK.chest,smooth01((v-.35)/.35)):BK.neck);
  const SURF={};Object.keys(SURF0).forEach(k=>{const b=SURF0[k];SURF[k]={fs:b.fs,span:b.span,f:v=>(b.f(v)+1.2)*kz(k,v)-1.2,b:v=>(b.b(v)+1.2)*kz(k,v)-1.2};});
  // [id, start, end along the limb, back edge v and front edge v at the start, the same at the end, t = tendon or bone]
  const REG={
    thigh:[["pat",-.05,.13,.45,1,.45,1,1],["rf",.12,.9,.6,1,.58,1],["vl",.06,.82,.16,.6,.2,.58],["itb",.04,.86,-.3,.16,-.26,.2,1],
      ["bf",.04,.78,-1,-.3,-1,-.28],["tfl",.8,1.04,.18,.6,.2,.74]],
    shin:[["ach",-.04,.24,-1,-.45,-1,-.5,1],["sol",.1,.6,-1,-.28,-1,-.3],["gas",.44,.99,-1,-.28,-1,-.26],["per",.26,.92,-.28,.1,-.26,.1],
      ["edl",.12,.86,.1,.36,.1,.3],["tib",.18,.94,.36,1,.3,1]],
    torso:[["glmed",.02,.2,-.42,.46,-.5,.36],["erec",.16,.52,-1,-.4,-1,-.5],["lat",.44,.84,-.98,0,-.5,.14],["infra",.7,.9,-.62,-.1,-.58,-.04],["trap",.82,1,-1,-.4,-1,-.12],
      ["eob",.08,.55,-.12,.7,0,.7],["ser1",.52,.6,.2,.6,.26,.64],["ser2",.58,.66,.16,.56,.22,.6],["ser3",.64,.72,.12,.52,.18,.56],
      ["rect1",.08,.2,.7,1,.7,1],["rect2",.22,.34,.7,1,.7,1],["rect3",.36,.48,.7,1,.7,1],["rect4",.5,.62,.7,1,.7,1],["pec",.66,.98,.3,1,.16,.92]],
    ua:[["olec",.93,1.05,-1,-.42,-.9,-.42,1],["trilong",.3,.92,-1,-.62,-1,-.4],["tril",.28,.74,-.62,-.1,-.56,-.12],["brach",.58,.96,-.12,.3,-.1,.34],
      ["bic",.34,.9,.14,1,.1,.74],["dpost",.03,.36,-1,-.3,-.45,-.05],["dlat",.03,.4,-.32,.3,-.12,.12],["dant",.03,.36,.22,1,.05,.45]],
    fa:[["wt",.76,1,-.8,.8,-.7,.7,1],["ext",.08,.78,-1,-.32,-1,-.36],["ecr",.04,.62,-.32,.08,-.22,.2],["brad",0,.66,.08,1,.3,.9]],
    neck:[["trapn",0,.72,-1,-.4,-1,-.75],["scm",.02,.98,.35,1,-.85,-.2]]
  };
  const GROUP_REG={Quads:["thigh.vl","thigh.rf"],Hamstrings:["thigh.bf"],Glutes:["glute.max"],"Glute Med":["torso.glmed","thigh.tfl"],Calves:["shin.gas","shin.sol"],
    Core:["torso.rect1","torso.rect2","torso.rect3","torso.rect4","torso.eob","torso.ser1","torso.ser2","torso.ser3"],Chest:["torso.pec"],Lats:["torso.lat"],
    "Upper Back":["torso.trap","torso.infra","neck.trap"],"Lower Back":["torso.erec"],Biceps:["ua.bic","ua.brach"],Triceps:["ua.tril","ua.trilong"],
    "Front Delts":["ua.dant"],"Side Delts":["ua.dlat"],"Rear Delts":["ua.dpost"],Forearms:["fa.brad","fa.ecr","fa.ext"],Neck:["neck.scm"],Back:["torso.lat","torso.trap","torso.infra"],Shoulders:["ua.dant","ua.dlat","ua.dpost"]};
  // neck and the top of the trapezius, in the shoulder's frame (forward, up; the shoulder joint at the origin): 12.8 deep
  // under the chin (ANSUR neck circumference 40.5 cm) and 13.8 at the seventh vertebra; the nape curves in under the skull
  // and the trapezius fills out the base, the throat runs down to the notch of the breastbone 6.5 in front of the shoulder.
  // The sternocleidomastoid runs from behind the ear to the breastbone.
  const NECK=[[-9.8,-2.4],[-9,2.6],[-7.4,6],[-5.5,8.6],[-4.5,11.8],[-4.4,15.2],[-5,18.4],[-1,19],[3,14],[4.2,11.4],[5.2,8.4],[5.2,4.2],[5.8,.8],[5.6,-2.6],[0,-4]];
  const NECK_MUS=[["trap",[[-9.8,-2.4],[-9,2.6],[-7.4,6],[-5.5,8.6],[-4.5,11.8],[-4.4,15],[-2.9,14.4],[-3.1,10.6],[-4.8,6],[-6.6,1.2],[-6.8,-2.6]]],
    ["scm",[[-2,17.2],[.6,17.8],[5.4,3.2],[3,1.8]]]];
  function axis(a,b,c){const L=Math.hypot(b.x-a.x,b.y-a.y)||1;
    if(!c){const t={x:(b.x-a.x)/L,y:(b.y-a.y)/L};return {L,P:s=>({x:a.x+(b.x-a.x)*s,y:a.y+(b.y-a.y)*s}),T:()=>t};}
    const Bz=s=>({x:(1-s)*(1-s)*a.x+2*(1-s)*s*c.x+s*s*b.x,y:(1-s)*(1-s)*a.y+2*(1-s)*s*c.y+s*s*b.y});
    const Tn=s=>{const dx=2*(1-s)*(c.x-a.x)+2*s*(b.x-c.x),dy=2*(1-s)*(c.y-a.y)+2*s*(b.y-c.y),l=Math.hypot(dx,dy)||1;return {x:dx/l,y:dy/l};};
    return {L,P:s=>{if(s<0){const t=Tn(0);return {x:a.x+t.x*s*L,y:a.y+t.y*s*L};}if(s>1){const t=Tn(1);return {x:b.x+t.x*(s-1)*L,y:b.y+t.y*(s-1)*L};}return Bz(s);},T:s=>Tn(Math.max(0,Math.min(1,s)))};}
  function at(ax,sf,s,v,grow){const P=ax.P(s),T=ax.T(s),n={x:-T.y*sf.fs,y:T.x*sf.fs},d=v>=0?v*(sf.f(s)+grow):v*(sf.b(s)+grow);return {x:P.x+n.x*d,y:P.y+n.y*d};}
  // a closed curve through points, every corner rounded (quadratic segments between midpoints)
  function smooth(pts){const n=pts.length,m=i=>{const a=pts[i%n],b=pts[(i+1)%n];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};};
    let d="M"+f1(m(0).x)+" "+f1(m(0).y);for(let i=1;i<=n;i++){const p=pts[i%n],q=m(i);d+="Q"+f1(p.x)+" "+f1(p.y)+" "+f1(q.x)+" "+f1(q.y);}return d+"Z";}
  function silhouette(ax,sf,grow){const [s0,s1]=sf.span,N=18,F=[],Bk=[];
    for(let i=0;i<=N;i++){const sv=s0+(s1-s0)*i/N;F.push(at(ax,sf,sv,1,grow));Bk.push(at(ax,sf,sv,-1,grow));}
    const cap=(sv,dir)=>{const out=[],P=ax.P(sv),T=ax.T(sv),n={x:-T.y*sf.fs,y:T.x*sf.fs},w=(sf.f(sv)+sf.b(sv))/2+grow;
      for(let k=1;k<4;k++){const th=Math.PI*k/4,v=Math.cos(th),d=v>=0?v*(sf.f(sv)+grow):v*(sf.b(sv)+grow);out.push({x:P.x+n.x*d+T.x*dir*Math.sin(th)*w*.5,y:P.y+n.y*d+T.y*dir*Math.sin(th)*w*.5});}return out;};
    return F.concat(cap(s1,1),Bk.reverse(),cap(s0,-1).reverse());}
  // one muscle or tendon: its lateral edges move linearly along it and taper toward its ends; seams keep it clear of its
  // neighbours (the skin edge needs none: the outline is there)
  function muscle(ax,sf,r){const [,s0,s1,a0,b0,a1,b1]=r,N=16,lo=[],hi=[];
    for(let i=0;i<=N;i++){const q=i/N,sv=s0+(s1-s0)*q,va=lerp(a0,a1,q),vb=lerp(b0,b1,q),c=(va+vb)/2,k=Math.pow(Math.min(1,Math.sin(Math.PI*(.02+.96*q))/.45),.55);
      lo.push(at(ax,sf,sv,c-(c-va)*k,0));hi.push(at(ax,sf,sv,c+(vb-c)*k,0));}
    return lo.concat(hi.reverse());}
  const pathOf=(pts,fill,op,extra)=>'<path d="'+smooth(pts)+'" fill="'+fill+'"'+(op<1?' fill-opacity="'+op+'"':'')+(extra||'')+'/>';
  // a shape given in its own frame (x forward along dir, y up), placed at o and grown outward from its centre c
  const place=(pts,o,dir,grow,c,sc)=>{const t={x:Math.cos(dir),y:Math.sin(dir)},up={x:t.y,y:-t.x};c=c||{x:0,y:0};
    const sx=sc==null?1:sc.length?sc[0]:sc,sy=sc==null?1:sc.length?sc[1]:sc;c={x:c.x*sx,y:c.y*sy};
    return pts.map(([x0,y0])=>{const x=x0*sx,y=y0*sy,dx=x-c.x,dy=y-c.y,l=Math.hypot(dx,dy)||1,gx=x+dx/l*grow,gy=y+dy/l*grow;return {x:o.x+t.x*gx+up.x*gy,y:o.y+t.y*gx+up.y*gy};});};
  // head in lateral profile (cm, centre of the skull at the origin, facing +x): cranium, brow, nose, lips, chin, jaw
  const HEAD=[[-9.8,1.6],[-9.4,5.8],[-7.3,9.4],[-3.6,11.1],[0,11.3],[5,10],[7.8,7],[9.2,3.2],[8.7,1.6],[11.2,-3.3],[9.2,-4.5],[9.3,-6.2],[8.9,-7.2],[9,-7.9],[8.3,-8.7],[8.7,-9.4],[7.4,-9.8],[3.6,-8.8],[-.4,-5.8],[-5,-4],[-8.6,-1.6]];
  const HAIR=[[-9.8,1.6],[-9.4,5.8],[-7.3,9.4],[-3.6,11.1],[0,11.3],[5,10],[6.3,8.4],[3.8,7.6],[-.6,7.6],[-5.6,4.8],[-7.6,.4]];
  const EAR=[[-1.4,2.8],[.5,1.4],[.6,-2.2],[-.6,-4.4],[-2.4,-3.6],[-3,.4]];
  // foot (cm, ankle joint at the origin, forward +x, floor at y −7): heel, sole, ball, toes, instep; the outer ankle bone
  const FOOT=[[-6.5,-5.2],[-6.6,-1.4],[-5.4,-7],[4,-7],[16.8,-7],[20.5,-6],[19.6,-4],[13,-2.8],[5.4,.4],[2.6,3],[-3.4,3]];
  const MALL=[[-1.6,1.2],[1.4,1],[1.6,-1.4],[-1.4,-1.6]];
  // a closed fist round the grip (cm, wrist at the origin, along the forearm): knuckles, fingers curled under, thumb on top
  const FIST=[[-.6,2],[3.8,2.8],[7.4,2.6],[9.2,.8],[9.2,-2.4],[7.4,-3.6],[3.2,-3.2],[-.6,-2]];
  const THUMB=[[2,1.6],[6,2.6],[7.8,1.2],[5,.2]];
  const HAND=[[-1,2],[4,2.6],[10,2.1],[16.5,1.2],[18.6,0],[17.6,-1.2],[10,-1.5],[3,-1.6],[-1,-1.6]];   // a flat hand on the floor, wrist at the origin
  function group(items,paint,glow){let line="",clear="",mus="";
    items.forEach(it=>{
      if(it.pts){line+=pathOf(it.pts(GAP+RIM),LINE,1);clear+=pathOf(it.pts(GAP),BG,1);mus+=it.inner(paint,glow);return;}
      const ax=it.ax,sf=SURF[it.limb];line+=pathOf(silhouette(ax,sf,GAP+RIM),LINE,1);clear+=pathOf(silhouette(ax,sf,GAP),BG,1);
      mus+=pathOf(silhouette(ax,sf,0),BASE,1);
      const seam=' stroke="'+BG+'" stroke-width="'+GAP+'" stroke-linejoin="round"';
      const lb=it.limb.replace("~","");REG[lb].forEach(r=>{const id=lb+"."+r[0],tendon=!!r[7],p=tendon?null:(it.fault?[BAD,1]:paint[id]),g=tendon?0:(glow[id]||0),pts=muscle(ax,sf,r);
        if(p&&g>.02) mus+=pathOf(pts,p[0],.001,' stroke="'+p[0]+'" stroke-opacity="'+(.3*g).toFixed(2)+'" stroke-width="'+f1(2+3*g)+'" stroke-linejoin="round"');
        if(p&&p[1]<1) mus+=pathOf(pts,BG,1);   // a lighter colour sits on white, as on the map
        mus+=pathOf(pts,p?p[0]:(tendon?TEND:BASE),p?p[1]:1,seam);});});
    return line+clear+mus;}
  // FLATB: how flat the upper back is drawn (0 standing … 1): a straight trunk tipped forward (a hinge, a row, a plank)
  // keeps the chest up, so the upper back's standing curve flattens; a trunk the figure curls on purpose keeps it
  function anat(j,bands){FLATB=j.curve||j.ctrl?0:Math.max(0,Math.min(1,(Math.abs(j.tb)-20)/30));const u={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},bk={x:u.y,y:-u.x},fw={x:-u.y,y:u.x},paint={},glow={};
    bands.forEach(b=>{(GROUP_REG[b.m]||[]).forEach(id=>{const main=!(b.op<1);if(main||!paint[id]) paint[id]=[MCOLOR[b.m]||"#888",b.alpha!=null?b.alpha:main?1:.42];if(b.g) glow[id]=Math.max(glow[id]||0,main?b.g:b.g*.6);});});
    // a shrug raises the shoulder girdle (j.S, where the arm and the neck's base sit) above the top of the trunk (j.St),
    // which stays put with the head on it, so the neck shortens; j.Sa moves only the arm's root (shoulder blades squeezed)
    const St=j.St||j.S,Sa=j.Sa||j.S,sh=j.St?Math.hypot(j.S.x-St.x,j.S.y-St.y):0;
    // ctrl: the trunk's curve set directly (a curling spine); tp: the pelvis's own tilt when the trunk curls
    const ctrl=j.ctrl||(j.curve?{x:(j.H.x+St.x)/2+bk.x*j.curve,y:(j.H.y+St.y)/2+bk.y*j.curve}:null);
    // the head sits on the neck, its centre 20.5 above and 1 in front of the shoulder, so the ear canal is over the shoulder; it tips with the trunk
    // nk: the neck bent forward by that many degrees (lying on the back, the head stays on the floor while the trunk rises)
    const nk=(j.nk||0)*R,hu={x:u.x*Math.cos(nk)+fw.x*Math.sin(nk),y:u.y*Math.cos(nk)+fw.y*Math.sin(nk)},hf={x:fw.x*Math.cos(nk)-u.x*Math.sin(nk),y:fw.y*Math.cos(nk)-u.y*Math.sin(nk)};
    const hb=j.hb||0,hc={x:St.x+(hu.x*20.5+hf.x*(1-hb))*BK.s,y:St.y+(hu.y*20.5+hf.y*(1-hb))*BK.s},hdir=Math.atan2(hf.y,hf.x);   // hb: the head drawn back, as when a bar passes the face
    const sframe=(pts,g)=>place(pts,j.S,hdir,g,{x:-1.5,y:7},[BK.s*BK.neck,BK.s-sh/19]);
    const seam=' stroke="'+BG+'" stroke-width="'+GAP+'" stroke-linejoin="round"';
    const tint=(id,pts,pl,gl)=>{const p=pl[id];if(!p) return pathOf(pts,BASE,1,seam);return (p[1]<1?pathOf(pts,BG,1):"")+pathOf(pts,p[0],p[1],seam);};
    const neck={pts:g=>sframe(NECK,g),inner:(pl)=>pathOf(sframe(NECK,0),BASE,1)+NECK_MUS.map(([id,pts])=>j.nc?pathOf(sframe(pts,0),BAD,1,seam):tint("neck."+id,sframe(pts,0),pl)).join("")};   // nc: the neck at fault
    // gluteus maximus: one large oval on the pelvis behind the hip joint, its back edge a smooth convex curve from the
    // sacrum (12 above the joint) to the gluteal fold (12.5 down the thigh), fullest 15 behind the joint and 3 below it
    // (ANSUR buttock depth 25.2 cm at 90.8 cm); its front edge runs down into the IT band. It bridges trunk and thigh, so it
    // stays round as the hip bends.
    const dT={x:(j.K.x-j.H.x)/SEG.thigh,y:(j.K.y-j.H.y)/SEG.thigh},tB={x:-dT.y,y:dT.x},tF={x:dT.y,y:-dT.x};   // the thigh's back and front
    const tp=j.tp!=null?j.tp:j.tb,pu={x:Math.sin(tp*R),y:-Math.cos(tp*R)},pbk={x:pu.y,y:-pu.x};
    const mixv=(a,b)=>{const x=a.x+b.x,y=a.y+b.y,l=Math.hypot(x,y)||1;return {x:x/l,y:y/l};},bB=mixv(pbk,tB);
    const GS=BK.s*BK.hips,P=(...terms)=>terms.reduce((o,[v,k])=>({x:o.x+v.x*k*GS,y:o.y+v.y*k*GS}),{x:j.H.x,y:j.H.y});
    const glutePts=g=>{const o=[P([pu,9.4],[pbk,2]),P([pu,11.8],[pbk,7.6]),P([pu,6.4],[mixv(pbk,bB),12.2]),P([dT,.6],[bB,14.4]),P([dT,6.8],[mixv(tB,bB),14]),P([dT,12],[tB,10.4]),P([dT,12.9],[tB,5.2]),P([dT,9.2],[tB,1.4]),P([dT,2.6],[tF,.6]),P([pu,4.4],[pbk,.4])];
      if(!g) return o;const c=P([bB,6]);return o.map(q=>{const dx=q.x-c.x,dy=q.y-c.y,l=Math.hypot(dx,dy)||1;return {x:q.x+dx/l*g,y:q.y+dy/l*g};});};
    const glute={pts:glutePts,inner:(pl)=>tint("glute.max",glutePts(0),pl)};
    const headPts=g=>place(HEAD,hc,hdir,g,null,BK.head);
    const headInner=()=>pathOf(headPts(0),BASE,1)+pathOf(place(HAIR,hc,hdir,0,null,BK.head),BASE,1,' stroke="'+TEND+'" stroke-width="'+GAP*1.4+'"')+pathOf(place(EAR,hc,hdir,0,null,BK.head),TEND,1);
    const body=[];
    const foot=(A,dir)=>({pts:g=>place(FOOT,A,dir,g,{x:7,y:-3},BK.s),inner:()=>pathOf(place(FOOT,A,dir,0,{x:7,y:-3},BK.s),BASE,1)+pathOf(place(MALL,A,dir,0,null,BK.s),TEND,1)});
    if(j.A){ body.push(foot(j.A,0)); body.push({ax:axis(j.A,j.K),limb:"shin"}); }
    if(j.Ak){ const dir=Math.atan2(j.toe.y-j.Ak.y,j.toe.x-j.Ak.x); body.push(foot(j.Ak,dir)); body.push({ax:axis(j.Ak,j.K),limb:"shin"}); }
    body.push({ax:axis(j.K,j.H),limb:"thigh"});
    body.push({ax:axis(j.H,St,ctrl),limb:"torso",fault:!!j.tc});
    body.push(glute);
    body.push(neck);
    body.push({pts:headPts,inner:headInner});
    // the arm: upper arm, forearm to the wrist, then the fist round the grip
    // hd: the hand's own direction when the wrist bends (radians on the page), the grip a grip's length from the wrist
    // along it; hf: the palm turned up (the fist mirrored); fc: the forearm at fault
    const flat=j.palm!==undefined,hdn=!flat&&j.hd!=null,wr=flat?j.Wr:hdn?{x:j.Wr.x-SEG.grip*Math.cos(j.hd),y:j.Wr.y-SEG.grip*Math.sin(j.hd)}:{x:j.E.x+(j.Wr.x-j.E.x)*SEG.fa/ARM,y:j.E.y+(j.Wr.y-j.E.y)*SEG.fa/ARM},fdir=hdn?j.hd:Math.atan2(j.Wr.y-j.E.y,j.Wr.x-j.E.x);
    const mirY=pts=>pts.map(([x,y])=>[x,-y]),FS=j.hf?mirY(FIST):FIST,TS=j.hf?mirY(THUMB):THUMB,fcn={x:4.6,y:j.hf?.4:-.4};
    const hs=BK.s*BK.ka,fist=flat?{pts:g=>place(HAND,wr,j.palm,g,{x:8,y:.2},hs),inner:()=>pathOf(place(HAND,wr,j.palm,0,{x:8,y:.2},hs),BASE,1)}
      :{pts:g=>place(FS,wr,fdir,g,fcn,hs),inner:()=>pathOf(place(FS,wr,fdir,0,fcn,hs),BASE,1)+pathOf(place(TS,wr,fdir,0,null,hs),TEND,1)};
    const arm=[{ax:axis(Sa,j.E),limb:"ua",fault:!!j.uc},{ax:axis(j.E,wr),limb:"fa",fault:!!j.fc},fist];
    // the far leg (a split stance), drawn behind the body with its own outline
    const far=j.K2?group([foot(j.A2,Math.atan2(j.toe2.y-j.A2.y,j.toe2.x-j.A2.x)),{ax:axis(j.A2,j.K2),limb:"shin"},{ax:axis(j.K2,j.H),limb:"thigh"}],paint,glow):"";
    // the far arm (braced on a bench or a knee, or holding the body up), drawn behind the body with its own outline
    let farArm="";if(j.E2){const fl2=j.palm2!==undefined,h2n=!fl2&&j.hd2!=null,wr2=fl2?j.Wr2:h2n?{x:j.Wr2.x-SEG.grip*Math.cos(j.hd2),y:j.Wr2.y-SEG.grip*Math.sin(j.hd2)}:{x:j.E2.x+(j.Wr2.x-j.E2.x)*SEG.fa/ARM,y:j.E2.y+(j.Wr2.y-j.E2.y)*SEG.fa/ARM},fd2=h2n?j.hd2:Math.atan2(j.Wr2.y-j.E2.y,j.Wr2.x-j.E2.x);
      const h2=fl2?{pts:g=>place(HAND,wr2,j.palm2,g,{x:8,y:.2},hs),inner:()=>pathOf(place(HAND,wr2,j.palm2,0,{x:8,y:.2},hs),BASE,1)}:{pts:g=>place(FIST,wr2,fd2,g,{x:4.6,y:-.4},hs),inner:()=>pathOf(place(FIST,wr2,fd2,0,{x:4.6,y:-.4},hs),BASE,1)};
      farArm=group([{ax:axis(Sa,j.E2),limb:"ua"},{ax:axis(j.E2,wr2),limb:"fa"},h2],paint,glow);}
    const out=far+farArm+group(body,paint,glow)+group(arm,paint,glow);FLATB=0;return out;}
  // the head's outline (outer edge) for a pose, for the checks that a bar clears the face or the chin clears the bar
  function headAt(j){const u0={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},f0={x:-u0.y,y:u0.x},hb=j.hb||0,nk=(j.nk||0)*R,c=Math.cos(nk),sn=Math.sin(nk);
    const u={x:u0.x*c+f0.x*sn,y:u0.y*c+f0.y*sn},fw={x:f0.x*c-u0.x*sn,y:f0.y*c-u0.y*sn};
    const St=j.St||j.S;return place(HEAD,{x:St.x+(u.x*20.5+fw.x*(1-hb))*BK.s,y:St.y+(u.y*20.5+fw.y*(1-hb))*BK.s},Math.atan2(fw.y,fw.x),GAP+RIM,null,BK.head);}
  // ---- front, back and top views. Raises, flies and rear-delt flies swing the arm out of the side view's plane (from the
  // side the arm would only shrink toward the viewer), so these figures are posed in 3D in the viewer's frame (x right,
  // y up, z toward the viewer) and drawn in the same style: every limb joint to joint along its bone axis with an
  // outline ring, its muscles as tapered shapes between lateral positions v (−1 medial … +1 lateral; on the trunk −1
  // and +1 its two sides) with pale seams. Breadths are ANSUR II men's medians scaled to 180 cm, measured at the middle
  // of the outline ring: hips 35.7, waist 31.3, chest 33.3, shoulder joints 37 apart, hip joints 17.6 apart, upper arm
  // 10.6 at the deltoid, elbow 7, thigh 16 high up, knee 10.4, calf 10.6, ankle 6.6. A limb pointing toward the viewer
  // shows foreshortened, as it would. ----
  const v3=(x,y,z)=>({x,y,z}),va=(a,b)=>v3(a.x+b.x,a.y+b.y,a.z+b.z),vs=(a,b)=>v3(a.x-b.x,a.y-b.y,a.z-b.z),vm=(a,k)=>v3(a.x*k,a.y*k,a.z*k);
  const vl=a=>Math.hypot(a.x,a.y,a.z),vu=a=>vm(a,1/(vl(a)||1)),vd=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,vx=(a,b)=>v3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
  const vlerp=(a,b,t)=>v3(lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.z,b.z,t));
  // the unit direction a fraction t of the way from a to b along the great circle (a hand on a sphere about the shoulder)
  const slerp=(a,b,t)=>{a=vu(a);b=vu(b);const c=Math.max(-1,Math.min(1,vd(a,b))),w=Math.acos(c);if(w<1e-4) return a;const s=Math.sin(w);return va(vm(a,Math.sin((1-t)*w)/s),vm(b,Math.sin(t*w)/s));};
  // two-bone reach in 3D: the elbow (or knee) for a hand at w, bending toward the pole direction
  function ik3(s,w,a,b,pole){const d0=vs(w,s);let d=vl(d0);d=Math.max(Math.abs(a-b)+.01,Math.min(a+b-.01,d));const n=vu(d0),al=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-al*al));
    const p=vu(vs(pole,vm(n,vd(pole,n))));return va(va(s,vm(n,al)),vm(p,h));}
  const PJ=p=>({x:p.x,y:-p.y});   // onto the page (its y runs down)
  const pw=(s,P)=>{if(s<=P[0][0]) return P[0][1];for(let i=1;i<P.length;i++) if(s<=P[i][0]){const q=(s-P[i-1][0])/(P[i][0]-P[i-1][0]);return lerp(P[i-1][1],P[i][1],smooth01(q));}return P[P.length-1][1];};
  const kT=s=>s<.15?BK.hips:s<.45?lerp(BK.hips,BK.waist,smooth01((s-.15)/.2)):lerp(BK.waist,BK.chest,smooth01((s-.45)/.25));
  // half-breadths (f lateral, b medial); the trunk from the hip joints (0) to the shoulder joints (1); thigh and shank
  // from the lower joint up, the arm from the shoulder down
  const FW={tr:{span:[-.16,1.03],f:s=>pw(s,[[-.16,13.6],[-.06,16.4],[.08,15.6],[.34,14],[.52,14.6],[.72,15.4],[.88,15.6],[1.03,14.2]]),k:kT},
    ua:{span:[-.06,1.04],f:s=>lerp(4.2,2.4,s)+bump(s,1.3,.1,.16),b:s=>lerp(3,2.2,s)+bump(s,.6,.4,.2),k:()=>BK.arm},
    fa:{span:[-.05,1.02],f:s=>lerp(3,1.4,s)+bump(s,.8,.2,.22),b:s=>lerp(2.8,1.4,s)+bump(s,.6,.18,.2),k:()=>BK.arm},
    th:{span:[-.05,1.02],f:s=>lerp(4.4,7.6,s)+bump(s,.8,.62,.25),b:s=>lerp(3.6,6,s)+bump(s,.6,.3,.2),k:()=>BK.thigh},
    sh:{span:[-.03,1.05],f:s=>lerp(2,3.2,s)+bump(s,1,.72,.2),b:s=>lerp(2.2,3.4,s)+bump(s,1.3,.74,.18),k:()=>BK.calf}};
  // the trunk's and limbs' muscles seen from the front (F) and the back (B): [id, start, end, edges at the start, at the end, tendon]
  const mir=r=>[r[0].replace(/R$/,"L"),r[1],r[2],-r[4],-r[3],-r[6],-r[5],r[7]],pair=rs=>rs.concat(rs.map(mir));
  const FREG={
    trF:pair([["gmedR",-.06,.16,-1,-.8,-1,-.84],["pecR",.66,.97,-.92,-.08,-.96,-.06],["eobR",.1,.6,-.9,-.38,-.82,-.4],["serR",.58,.68,-.9,-.66,-.92,-.7],
      ["rect1R",.1,.22,-.3,-.03,-.3,-.03],["rect2R",.24,.35,-.31,-.03,-.31,-.03],["rect3R",.37,.48,-.32,-.03,-.32,-.03],["rect4R",.5,.62,-.33,-.03,-.33,-.03]]),
    trB:pair([["gmedR",.06,.22,-1,-.55,-.96,-.6],["gluteR",-.15,.14,-.96,-.03,-.9,-.03],["erecR",.04,.5,-.26,-.04,-.22,-.04],["latR",.3,.8,-.42,-.06,-.98,-.48],["infraR",.74,.92,-.86,-.4,-.86,-.4]]).concat([["trap",.5,1.02,-.06,.06,-.72,.72]]),
    uaF:[["dant",-.04,.3,-.7,.25,-.3,.2],["dlat",-.04,.34,.25,1,.3,1],["bic",.32,.9,-.62,.5,-.5,.42],["tril",.36,.8,.52,1,.48,1],["brach",.74,.95,-.9,-.5,-.8,-.4]],
    uaB:[["dpost",-.04,.32,-.3,.8,-.2,.5],["dlat",-.04,.34,.8,1,.5,1],["trilong",.3,.92,-.9,-.05,-.8,-.05],["tril",.3,.8,0,.95,0,.9],["olec",.92,1.04,-.5,.5,-.4,.4,1]],
    faF:[["brad",.02,.66,.1,1,.3,.9],["flex",.06,.72,-1,.08,-.8,.28],["wt",.78,1,-.8,.8,-.7,.7,1]],
    faB:[["ext",.06,.76,-.9,.7,-.8,.6],["wt",.78,1,-.8,.8,-.7,.7,1]],
    thF:[["pat",-.06,.12,-.5,.5,-.45,.45,1],["vm",.06,.38,-1,-.1,-.9,-.3],["rf",.14,.92,-.4,.4,-.35,.35],["vl",.08,.86,.35,1,.4,1],["add",.55,1,-1,-.4,-1,-.5]],
    thB:[["semi",.06,.84,-1,-.05,-1,-.05],["bf",.06,.84,.05,1,.05,1]],
    shF:[["tib",.2,.92,-.25,.5,-.2,.4],["gasm",.52,.96,-1,-.5,-1,-.45],["per",.3,.9,.55,1,.5,1]],
    shB:[["ach",-.04,.2,-.4,.4,-.5,.5,1],["sol",.14,.55,-.9,.9,-.95,.95],["gasm",.48,.97,-1,-.05,-1,-.05],["gasl",.5,.95,.05,1,.05,1]]};
  // TWK: how wide the chest shows when the trunk is twisted (1 square to the viewer); the hips stay square
  let TWK=1;const twk=s=>lerp(1,TWK,smooth01((s-.15)/.6));
  ["F","B"].forEach(fb=>{SURF["tr"+fb]={fs:1,span:FW.tr.span,f:s=>(FW.tr.f(s)+1.2)*FW.tr.k(s)*BK.s*twk(s)-1.2,b:s=>(FW.tr.f(s)+1.2)*FW.tr.k(s)*BK.s*twk(s)-1.2};REG["tr"+fb]=FREG["tr"+fb];
    ["ua","fa","th","sh"].forEach(l=>{const w=FW[l],sf=fs=>({fs,span:w.span,f:s=>(w.f(s)+1.2)*w.k()*BK.s-1.2,b:s=>(w.b(s)+1.2)*w.k()*BK.s-1.2});
      SURF[l+fb]=sf(1);SURF[l+fb+"~"]=sf(-1);REG[l+fb]=REG[l+fb+"~"]=FREG[l+fb];});});
  const FGROUP={Chest:["trF.pecR","trF.pecL"],Core:["R","L"].flatMap(x=>["trF.eob"+x,"trF.ser"+x,"trF.rect1"+x,"trF.rect2"+x,"trF.rect3"+x,"trF.rect4"+x]),
    Lats:["trB.latR","trB.latL"],"Upper Back":["trB.trap","trB.infraR","trB.infraL","nkF.trapR","nkF.trapL","nkB.trap"],"Lower Back":["trB.erecR","trB.erecL"],
    Glutes:["trB.gluteR","trB.gluteL"],Biceps:["uaF.bic","uaF.brach"],Triceps:["uaF.tril","uaB.trilong","uaB.tril"],"Front Delts":["uaF.dant"],"Side Delts":["uaF.dlat","uaB.dlat"],
    "Rear Delts":["uaB.dpost"],Forearms:["faF.brad","faF.flex","faB.ext"],Quads:["thF.rf","thF.vl","thF.vm"],Hamstrings:["thB.semi","thB.bf"],Calves:["shF.gasm","shB.gasm","shB.gasl","shB.sol"],
    Neck:["nkF.scmR","nkF.scmL"]};
  FGROUP["Glute Med"]=["trF.gmedR","trF.gmedL","trB.gmedR","trB.gmedL"];FGROUP.Adductors=["thF.add"];
  FGROUP.Back=FGROUP.Lats.concat(FGROUP["Upper Back"]);FGROUP.Shoulders=["uaF.dant","uaF.dlat","uaB.dlat","uaB.dpost"];
  // shapes in the trunk's frame (x across, y up from the shoulder joints' midpoint): the neck with the slope of the
  // trapezius out to the shoulders; the head from the front (breadth 15.6, chin to crown 22.6) with the ears; a foot
  // from the front; a fist along the forearm
  const NECKF=[[-19.5,1],[-17,4],[-12,6.5],[-7,9],[-6,14],[6,14],[7,9],[12,6.5],[17,4],[19.5,1],[14,-2],[0,-3],[-14,-2]];
  const NECKF_MUS=[["trapR",[[-18,2.2],[-12,5.4],[-7.4,7.8],[-6.6,6],[-12,3.6],[-17,1]]],["scmR",[[-5.6,13],[-4.4,13.4],[-1,4.6],[-2.4,4]]]].flatMap(([id,p])=>[[id,p],[id.replace(/R$/,"L"),p.map(([x,y])=>[-x,y])]]);
  const NECKB_MUS=[["trap",[[-19,1.5],[-12,6],[-6.4,9.2],[-5.4,13.6],[5.4,13.6],[6.4,9.2],[12,6],[19,1.5],[10,-1],[0,-2],[-10,-1]]]];
  const HEADF=[[0,11.4],[5,10.2],[7.6,6.5],[8,1.5],[7.4,-3.5],[5.8,-7.4],[3.4,-10.2],[0,-11.2],[-3.4,-10.2],[-5.8,-7.4],[-7.4,-3.5],[-8,1.5],[-7.6,6.5],[-5,10.2]];
  const EARF=[[7.2,2.6],[9.2,3],[9.6,-.6],[8.8,-3.8],[7.2,-3.4]];
  const HAIRF=[[-7.8,4],[-7.4,7],[-5,10.2],[0,11.4],[5,10.2],[7.4,7],[7.8,4],[6.4,5.6],[3,7.4],[0,7.8],[-3,7.4],[-6.4,5.6]];
  const HAIRB=[[-7.9,1],[-7.6,6.5],[-5,10.2],[0,11.4],[5,10.2],[7.6,6.5],[7.9,1],[6.8,-3.6],[0,-5],[-6.8,-3.6]];
  const FOOTF=[[-3.6,1.5],[3.6,1.5],[4.6,-3],[5.4,-6.2],[4.4,-7],[-4,-7],[-5,-6.2],[-4.4,-3]];
  const FOOTT=[[-4,6.5],[4,6.5],[5,-2],[5.4,-14],[4.2,-20.5],[-4.2,-20.5],[-5.4,-14],[-5,-2]];   // a foot seen from above, heel toward the head
  const FISTF=[[0,-2.6],[3,-3.6],[8,-3.8],[10,-2.6],[10.4,0],[10,2.6],[8,3.8],[3,3.6],[0,2.6]];
  // a body in the viewer's frame: hip joints' midpoint Hc, trunk direction u, chest facing f; the person's left is u × f
  function body3(Hc,u,f){u=vu(u);f=vu(f);const l=vx(u,f),Sc=va(Hc,vm(u,SEG.torso)),w=18.5*BK.s*(BK.sh||1),hw=8.8*BK.s*BK.hips;
    return {v3:1,Hc,Sc,u,f,l,sh:[vs(Sc,vm(l,w)),va(Sc,vm(l,w))],hip:[vs(Hc,vm(l,hw)),va(Hc,vm(l,hw))],face:f.z>=0?"F":"B"};}
  // move or turn every point (and direction) of a 3D pose
  function xf(j,P,Dv){["Hc","Sc","grip"].forEach(k=>{if(j[k]) j[k]=P(j[k]);});["sh","sa","hip","kn","an","el","wr"].forEach(k=>{if(j[k]) j[k]=j[k].map(P);});["u","f","l","legf"].forEach(k=>{if(j[k]) j[k]=Dv(j[k]);});j.face=j.f.z>=0?"F":"B";return j;}
  const headC=j=>va(va(j.Sc,vm(j.u,20.5*BK.s)),vm(j.f,1*BK.s));
  // standing legs: the feet hip-width apart, the body over mid-foot
  function legs3(j,spread){[0,1].forEach(i=>{const H=j.hip[i],A=v3(H.x+(H.x-j.Hc.x)*(spread||.14),SEG.ankle,j.Hc.z-MID*(j.f.z>=0?1:-1));(j.an=j.an||[])[i]=A;
    (j.kn=j.kn||[])[i]=ik3(A,H,SEG.shin,SEG.thigh,va(vm(j.f,1),v3(0,0,0)));});return j;}
  // centre of mass (Winter's segment masses, as in the side view) and the centre of pressure along a floor direction a
  // with external forces [{F, at}] in bodyweights (F up = +y)
  function com3(j,loads){const P=[],m=(w,a,b,k)=>P.push([w,vlerp(a,b,k)]);m(.497,j.Hc,j.Sc,.5);P.push([.081,headC(j)]);
    [0,1].forEach(i=>{if(j.kn&&j.kn[i]){m(.1,j.hip[i],j.kn[i],.433);m(.0465,j.kn[i],j.an[i],.433);P.push([.0145,va(j.an[i],vm(j.legf||j.f,4))]);}
      if(j.el&&j.el[i]){const S=(j.sa||j.sh)[i];m(.028,S,j.el[i],.436);m(.016,j.el[i],j.wr[i],.4);P.push([.006,j.wr[i]]);}});
    (loads||[]).forEach(L=>P.push([L.m,L.p]));let M=0,c=v3(0,0,0);P.forEach(([w,p])=>{M+=w;c=va(c,vm(p,w));});return vm(c,1/M);}
  function cop3(j,a,loads,forces){const W=1+(loads||[]).reduce((s,L)=>s+L.m,0),c=com3(j,loads);let n=vd(c,a)*W,N=W;
    (forces||[]).forEach(({F,at})=>{n+=-vd(at,a)*F.y+at.y*vd(F,a);N-=F.y;});return n/N;}
  // a cable from hand w to pulley p, pulling with k bodyweights
  const pull=(w,p,k)=>({F:vm(vu(vs(p,w)),k),at:w});
  // an arm: shoulder S, hand W, elbow bent toward pole; arms index 0 = the person's right
  function arm3(j,i,W,pole,ua){const S=(j.sa||j.sh)[i];(j.el=j.el||[])[i]=ik3(S,W,ua||SEG.ua,ARM,pole);(j.wr=j.wr||[])[i]=W;return j;}
  function fview(j,bands){const paint={},glow={};
    bands.forEach(b=>{(FGROUP[b.m]||[]).forEach(id=>{const main=!(b.op<1);if(main||!paint[id]) paint[id]=[MCOLOR[b.m]||"#888",b.alpha!=null?b.alpha:main?1:.42];if(b.g) glow[id]=Math.max(glow[id]||0,main?b.g:b.g*.6);});});
    const F=j.face==="F",fb=F?"F":"B",Hc=PJ(j.Hc),St=PJ(j.Sc),c2=j.ctrl3?PJ(j.ctrl3):null,L3=SEG.torso,L2=Math.hypot(St.x-Hc.x,St.y-Hc.y)||1,u2={x:(St.x-Hc.x)/L2,y:(St.y-Hc.y)/L2},k=L2/L3;
    // the neck and head follow the trunk's end: its chord, or the curve's last tangent when it bends sideways
    const te=c2?(()=>{const dx=St.x-c2.x,dy=St.y-c2.y,l=Math.hypot(dx,dy)||1;return {x:dx/l,y:dy/l};})():u2,dir=Math.atan2(te.x,-te.y);TWK=j.twist?Math.max(.62,Math.abs(Math.cos(j.twist*R))):1;
    const seam=' stroke="'+BG+'" stroke-width="'+GAP+'" stroke-linejoin="round"',tint=(id,pts)=>{const p=paint[id];if(!p) return pathOf(pts,BASE,1,seam);return (p[1]<1?pathOf(pts,BG,1):"")+pathOf(pts,p[0],p[1],seam);};
    const side=(p,c)=>(p.x-c.x)*(-u2.y)+(p.y-c.y)*u2.x>=0?1:-1;   // which side of the trunk's axis on the page
    const body=[];
    const legsNear=j.kn&&(j.kn[0].z+j.kn[1].z)/2>(j.Hc.z+j.Sc.z)/2+10,legs=legsNear?[]:body;   // seated knees come toward the viewer: their own outline in front
    if(j.kn&&!j.noLegs) [0,1].forEach(i=>{const H=PJ(j.hip[i]),K=PJ(j.kn[i]),A=PJ(j.an[i]),sg=side(H,Hc)*(u2.y<=0?1:-1);
      const FT=j.footTop?FOOTT:FOOTF;if(j.feet!==false) legs.push({pts:g=>place(FT,A,dir,g,{x:0,y:-3},BK.s),inner:()=>pathOf(place(FT,A,dir,0,{x:0,y:-3},BK.s),BASE,1)});
      legs.push({ax:axis(A,K),limb:"sh"+fb+(sg>0?"":"~")});legs.push({ax:axis(K,H),limb:"th"+fb+(sg>0?"":"~")});});
    body.push({ax:axis(Hc,St,c2),limb:"tr"+fb,fault:!!j.tc});
    const nk=(pts,g)=>place(pts,St,dir,g,{x:0,y:4},[BK.s*BK.neck,BK.s*k]);
    body.push({pts:g=>nk(NECKF,g),inner:()=>pathOf(nk(NECKF,0),BASE,1)+(F?NECKF_MUS:NECKB_MUS).map(([id,p])=>tint("nk"+fb+"."+id,nk(p,0))).join("")});
    const hc=PJ(headC(j)),hd=(pts,g)=>place(pts,hc,dir,g,null,BK.head);
    [-1,1].forEach(sx=>body.push({pts:g=>hd(EARF.map(([x,y])=>[x*sx,y]),g),inner:()=>pathOf(hd(EARF.map(([x,y])=>[x*sx,y]),0),TEND,1)}));
    body.push({pts:g=>hd(HEADF,g),inner:()=>pathOf(hd(HEADF,0),BASE,1)+pathOf(hd(F?HAIRF:HAIRB,0),BASE,1,' stroke="'+TEND+'" stroke-width="'+GAP*1.4+'"')});
    let far="",near="";const zt=(j.Hc.z+j.Sc.z)/2;
    [0,1].forEach(i=>{if(!j.el||!j.el[i]) return;const S3=(j.sa||j.sh)[i],S=PJ(S3),E=PJ(j.el[i]),W3=j.wr[i],wr3=vlerp(j.el[i],W3,SEG.fa/ARM),wr=PJ(wr3),Wp=PJ(W3);
      const sg=side(S,St)*(u2.y<=0?1:-1),fdir=Math.atan2(Wp.y-E.y,Wp.x-E.x),hs=BK.s*BK.ka;
      const g=group([{ax:axis(S,E),limb:"ua"+fb+(sg>0?"~":""),fault:!!j.uc},{ax:axis(E,wr),limb:"fa"+fb+(sg>0?"~":"")},
        {pts:gg=>place(FISTF,wr,fdir,gg,{x:5,y:0},hs),inner:()=>pathOf(place(FISTF,wr,fdir,0,{x:5,y:0},hs),BASE,1)}],paint,glow);
      if((j.el[i].z+W3.z)/2<zt-4) far+=g;else near+=g;});
    const out=far+group(body,paint,glow)+(legsNear?group(legs,paint,glow):"")+near;TWK=1;return out;}
  // ---- the families: each supplies only the joints for a moment of the rep (t 0 = start, 1 = the far end; ph 0 first
  // move, 1 hold, 2 return, 3 hold), its tempo, which muscles it stretches, and its guides and equipment ----
  const FAM={
    // Back squat, high bar. The bar sits on the upper traps, 2 above and 6 behind the shoulder joint, and stays over
    // mid-foot in every frame: the torso angle is solved from that (10° at the top, 33° at the bottom), so the lean is
    // the result of balance; with a bar of 0.5–1.5× bodyweight the centre of mass of lifter and bar stays over the foot
    // in every frame. Knees travel past the toes, heels stay down, the hips finish about 6 below the knee. The depth
    // line sits at the top of the knee and lights up once the hip crease is below it. The mistake straightens the knees
    // first while the hips stay back; the bar stays balanced, so the torso tips forward.
    // Variants by where the load sits, each balanced the same way (the load over mid-foot, the torso solved from it):
    // front rack on the front delts 8 in front of the shoulder (more upright), goblet at the chest (16 in front, 16 down),
    // Zercher in the elbows at the belly, landmine at the chest; bodyweight holds the arms forward and balances the body
    // itself. Box: sits back to a box at parallel with the shins nearly vertical. Heel-elevated: heels on a 2.5 cm wedge,
    // so the knees travel further forward and the torso stays more upright.
    squat:{vb:"-95 -205 200 215", tempo:[2,.7,1.4,.9], glow:t=>t, stretch:["Quads","Glutes"], caps:[0,1,2,-1],
      cues:["Brace, chest tall, and sit down between your heels.","Reach at least parallel with the heels down.","Drive up through mid-foot."], badText:"Don’t rise hips-first into a good-morning.",
      rack:{back:[2,6],front:[1,-8],goblet:[-9,-17],zercher:[-18,-24],landmine:[-12,-14]}, heavy:{goblet:.25,zercher:.8,landmine:.35},   // load as a share of bodyweight where the body's own mass counts in the balance
      pose(t,ph,bad,o){o=o||{};const rk=o.rack||"back",wedge=o.heel?2.5*BK.s:0,A={x:0,y:-SEG.ankle-wedge},sm=o.box?20:o.heel?42:36,tm=o.box?-92:-98;let s,th;
        if(bad&&ph===2){const u=1-t;if(u<.5){const v=ease(u/.5);s=lerp(sm,8,v);th=lerp(tm,-52,v);}else{const v=ease((u-.5)/.5);s=lerp(8,0,v);th=lerp(-52,4,v);}}
        else{const kf=this.heavy[rk]||rk==="none"||o.heel;s=kf?sm*(1-(1-t)*(1-t)):lerp(0,sm,t);th=lerp(4,tm,t);}   // a load held in front: the knees travel forward early and the hips drop more straight down
        const K=seg(A,SEG.shin,s),H=seg(K,SEG.thigh,th),feet=wedge?{Ak:A,toe:{x:A.x+15*Math.cos(.12),y:A.y+15*Math.sin(.12)}}:{A};
        if(rk==="none"){   // bodyweight: arms held forward, the torso leans until the body's own centre of mass is over mid-foot
          const build=tb=>{const S=seg(H,SEG.torso,tb),E={x:S.x+SEG.ua,y:S.y},Wr={x:E.x+ARM,y:S.y};return Object.assign({K,H,S,tb,E,Wr,tc:bad&&ph===2&&t<.85?BAD:0},feet);};
          return balance(build,MID,-10,80,0);}
        const r=this.rack[rk],up=r[0]*BK.s,back=r[1]*BK.s;
        const make=tb=>{const S=seg(H,SEG.torso,tb),u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},bk={x:u.y,y:-u.x},fw={x:-u.y,y:u.x},B={x:S.x+u.x*up+bk.x*back,y:S.y+u.y*up+bk.y*back},at=(a,b)=>({x:S.x+fw.x*a*BK.s+u.x*b*BK.s,y:S.y+fw.y*a*BK.s+u.y*b*BK.s});
          const E=rk==="back"?seg(S,SEG.ua*.92,tb+200):rk==="front"?at(22,-4):rk==="zercher"?B:at(6,-27),Wr=rk==="zercher"?at(33,1):B;
          return Object.assign({K,H,S,tb,E,Wr,L:B,tc:bad&&ph===2&&t<.85?BAD:0},feet);};
        // a barbell on the back or front rack is heavy enough that the bar itself sits over mid-foot; a lighter load held
        // in front leaves the body's own mass in play, so lifter and load together balance over mid-foot
        if(this.heavy[rk]) return balance(make,MID,-30,80,this.heavy[rk]);
        const rr=Math.hypot(SEG.torso+up,back);return make(Math.atan2(back,SEG.torso+up)/R+asd((MID-H.x)/rr));},
      scene(j,t,ph,bad,o){const kt=j.K.y-SURF.thigh.f(0)-GAP-RIM,deep=clamp((t-.5)/.4),hit=j.H.y-SURF.thigh.f(1)-1.2>=kt+.5,rk=o.rack||"back",B=j.L||j.Wr;
        let back=ground(-70,80);
        if(o.box){const b=this.pose(1,0,false,o),top=b.H.y+15*BK.s;back+='<rect x="'+f1(b.H.x-22)+'" y="'+f1(top)+'" width="30" height="'+f1(-top)+'" rx="4" fill="var(--fill)"/>';}
        if(o.heel) back+='<polygon points="-9,0 18,0 -9,'+f1(-2.6*BK.s)+'" fill="var(--fill)"/>';
        const load=rk==="none"?"":rk==="landmine"?ln(B,{x:104,y:B.y*(1-(104-B.x)/160)},3,"var(--l3)")+'<circle cx="'+f1(B.x)+'" cy="'+f1(B.y)+'" r="3.5" fill="url(#figGear)"/>'
          :PROP[o.prop||(rk==="goblet"?"db":"backbar")](B);
        return {back, front:load+dash({x:j.H.x-6,y:kt},{x:j.K.x+14,y:kt},deep*(hit?1:.45),hit?GUIDE:"var(--l3)")+dash({x:MID,y:-3},{x:MID,y:(rk==="none"?j.S.y:B.y)-30},ph===2||bad?.95:.4)};}},
    // Deadlift from the floor. Assessed: bar over mid-foot (7 in front of the ankle joint), shins touching it, the
    // shoulders just in front of it with straight vertical arms, hips above the knees and a flat back. The bar rises in a
    // vertical line: the knees straighten while hips and shoulders rise together until the bar passes the knees, then the
    // hips drive forward to lockout with the bar at the top of the thighs. The arms stay vertical, so the shoulders stay
    // over the bar and lifter and bar stay balanced over the foot. Deficit: the lifter stands on a 5 cm plate. Trap bar:
    // handles at the sides, so the shins tip further and the torso stays more upright. Rack pull: from pins just above
    // the knee. Sumo: feet wide and knees out, so from the side the legs look shorter (they point out toward the viewer),
    // the shins stay near vertical and the trunk is more upright. The mistake lets the hips shoot up first while the bar
    // stays down, then the rounded back lifts it.
    deadlift:{vb:"-95 -205 200 215", tempo:[1.4,.6,1.8,.9], glow:t=>1-t, stretch:["Hamstrings","Glutes"], caps:[0,1,2,-1],
      cues:["Push the floor away, the bar close to your legs.","Stand tall: hips through, shoulders back.","Lower along the legs, hips back first."], badText:"Don’t let your hips shoot up before the bar moves.",
      top(o,A){const H=A.y-(o.sumo?SEG.shin*.97+SEG.thigh*.92:SEG.shin+SEG.thigh);return {x:MID,y:H-Math.sqrt(SEG.torso*SEG.torso-MID*MID)};},
      pose(t,ph,bad,o){o=o||{};const def=o.deficit?5*BK.s:0,A={x:0,y:-SEG.ankle-def},L=(SEG.ua+ARM)*.995,St=this.top(o,A);
        const y0=o.rack?A.y-SEG.shin-3*BK.s:-22.5,s0=o.rack?0:o.trap?11:o.sumo?1:8,yT=St.y+L,ks=o.sumo?.97:1;
        let yb,sh,d,curve=0;
        if(bad&&t<.4){const v=t/.4;yb=y0;sh=s0*(1-v);d=3*BK.s;curve=10*v;}else{const v=bad?(t-.4)/.6:t;yb=lerp(y0,yT,v);sh=s0*(1-smooth01(v/.55));d=(o.trap?1:3)*BK.s*(1-v);curve=bad?10*(1-v):0;}
        const B={x:MID,y:yb},S={x:MID+d,y:yb-L},K=seg(A,SEG.shin*ks,sh),H=ik(K,S,SEG.thigh*(o.sumo?lerp(.74,.92,smooth01((y0-yb)/Math.max(1,y0-yT))):1),SEG.torso,-1).e,tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R;
        const E={x:S.x+(B.x-S.x)*SEG.ua/L,y:S.y+(B.y-S.y)*SEG.ua/L};
        return {A,K,H,S,tb,E,Wr:B,curve,tc:bad&&curve>2?BAD:0};},
      scene(j,t,ph,bad,o){const top=this.pose(1,0,false,o).Wr,y0=this.pose(0,0,false,o).Wr.y;let back=ground(-70,80);
        if(o.deficit) back+='<rect x="-12" y="'+f1(-5*BK.s)+'" width="38" height="'+f1(5*BK.s)+'" rx="2" fill="var(--fill)"/>';
        if(o.rack) back+='<rect x="'+f1(MID-34)+'" y="'+f1(y0+1.5)+'" width="68" height="3" rx="1.5" fill="var(--l3)"/><rect x="'+f1(MID+30)+'" y="'+f1(y0+4)+'" width="4" height="'+f1(-y0-4)+'" fill="var(--fill)"/>';
        return {back, front:PROP[o.prop||"bar"](j.Wr)+dash({x:MID,y:-3},{x:MID,y:top.y-34},bad?.45:ph<2?.95:.4)};}},
    // Romanian deadlift. The bar travels straight down over mid-foot, against the thighs, arms vertical. The knees
    // unlock early (about 18°, then 25° at the bottom) and hold; the shins tip back 11° so the bar passes in front of the
    // knees, and the hips travel back with a flat back until the torso is at 52° and the bar at the knees. The depth is
    // set by balance: with a working bar (0.8× bodyweight or more) the centre of mass of lifter and bar stays over the
    // foot in every frame, toward the heels as in a real RDL. The mistake rounds the back, keeps the hips forward and
    // lets the bar drift onto the balls of the feet (still balanced, as a lifter rocks onto the toes).
    // Variants: stiff-leg keeps the knees almost straight (8°) and tips the shins back further, so the bar reaches
    // mid-shin; kickstand puts the back foot's toes on the floor behind for balance while the front leg works. Good
    // morning carries the bar on the upper back: the hips travel back until the torso is near 70° and the bar stays over
    // mid-foot. Single-leg: the torso tips toward horizontal while the free leg rises behind in line with it, and the
    // standing shin is solved so that the centre of mass of body and dumbbell stays over the standing foot.
    hinge:{vb:"-95 -205 200 215", tempo:[2,.7,1.4,.9], glow:t=>t, stretch:["Hamstrings","Glutes"], caps:[0,1,2,-1],
      cues:["Soft knees, push the hips back.","Feel the hamstrings stretch, back flat.","Drive the hips forward to stand tall."], badText:"Don’t chase range by rounding your back.",
      pose(t,ph,bad,o){o=o||{};const A={x:0,y:-SEG.ankle};let s,th,bx;
        if(o.single) return this.single(t,bad,A);
        if(bad){s=lerp(0,6,t);th=lerp(0,-22,t);bx=lerp(MID,16,t);}
        else if(o.stiff){const flex=8*Math.min(1,t/.3)+2*t;s=-16*t;th=s-flex;bx=MID;}
        else if(o.gm){const flex=20*Math.min(1,t/.3)+10*t;s=-15*t;th=s-flex;bx=MID;}
        else{const flex=18*Math.min(1,t/.3)+7*t;s=-11*t;th=s-flex;bx=MID;}
        const K=seg(A,SEG.shin,s),H=seg(K,SEG.thigh,th);
        if(o.gm){const up=2*BK.s,back=6*BK.s,rr=Math.hypot(SEG.torso+up,back),tb=Math.atan2(back,SEG.torso+up)/R+asd((bx-H.x)/rr),S=seg(H,SEG.torso,tb);
          const u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},bk={x:u.y,y:-u.x},B={x:S.x+u.x*up+bk.x*back,y:S.y+u.y*up+bk.y*back};
          return {A,K,H,S,tb,E:seg(S,SEG.ua*.92,tb+200),Wr:B,curve:bad?16*t:0,tc:bad&&t>.25?BAD:0};}
        const tb=asd((bx-H.x)/SEG.torso),S=seg(H,SEG.torso,tb),j={A,K,H,S,tb,E:{x:S.x,y:S.y+SEG.ua},Wr:{x:S.x,y:S.y+SEG.ua+ARM},curve:bad?16*t:0,tc:bad&&t>.25?BAD:0};
        if(o.kick){j.A2={x:-26*BK.s,y:-9*BK.s};j.toe2={x:j.A2.x+12,y:j.A2.y+9};j.K2=ik(H,j.A2,SEG.thigh,SEG.shin,-1).e;}
        return j;},
      single(t,bad,A){const tbz=lerp(0,bad?62:78,t),flex=12*Math.min(1,t/.3);
        const build=sh=>{const K=seg(A,SEG.shin,sh),H=seg(K,SEG.thigh,sh-flex),tb=tbz,u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},S={x:H.x+u.x*SEG.torso,y:H.y+u.y*SEG.torso};
          const K2={x:H.x-u.x*SEG.thigh,y:H.y-u.y*SEG.thigh},A2={x:K2.x-u.x*SEG.shin,y:K2.y-u.y*SEG.shin},toe2={x:A2.x-u.y*12,y:A2.y+u.x*12};
          return {A,K,H,S,tb,K2,A2,toe2,E:{x:S.x,y:S.y+SEG.ua},Wr:{x:S.x,y:S.y+SEG.ua+ARM},curve:bad?14*t:0,tc:bad&&t>.25?BAD:0};};
        return balance(build,MID,-40,40,.15);},
      scene(j,t,ph,bad,o){const top=this.pose(0,0,false,o).Wr;let g=dash({x:MID,y:-3},{x:MID,y:top.y-34},bad?.45:ph<2?.95:.4);
        if(bad&&!o.single&&!o.gm){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,true,o).Wr);g+=trace(pts,1,BAD);}
        return {back:ground(-70,80), front:PROP[o.prop||(o.gm?"backbar":o.single?"db":"bar")](j.Wr)+g};}},
    // Seated cable row. Knees soft, feet on the platform, a low pulley at foot height. The handle travels in a straight
    // line from full reach (arms nearly straight) to the lower ribs; the torso moves only from 12° forward to upright.
    // The shoulder joint slides 4 forward of the torso line at the reach (shoulder blades apart) and 2 behind it at the
    // finish (squeezed); the elbows finish behind the torso, their path drawn over the body. The mistake swings the
    // torso from 34° forward to 24° back.
    cablerow:{vb:"-45 -205 200 215", tempo:[1.2,.8,2,.8], glow:t=>1-t, stretch:["Upper Back","Lats"],
      pose(t,ph,bad){const H={x:0,y:-38-8*BK.s},K=seg(H,SEG.thigh,72),Ak=seg(K,SEG.shin,112),toe=seg(Ak,SEG.toe,10),t0=bad?34:12,t1=bad?-24:0,tb=lerp(t0,t1,t);
        const pul={x:toe.x+21,y:-50},sh=(a,d)=>{const q=seg(H,SEG.torso,a);return {x:q.x+Math.cos(a*R)*d,y:q.y+Math.sin(a*R)*d};};
        const S=sh(tb,bad?0:lerp(4,-2,t)),S0=sh(t0,bad?0:4),d0={x:pul.x-S0.x,y:pul.y-S0.y},n0=Math.hypot(d0.x,d0.y),reach=(SEG.ua+ARM)*.99,W0={x:S0.x+d0.x/n0*reach,y:S0.y+d0.y/n0*reach};
        const c1=seg(H,SEG.torso*.5,t1),W1={x:c1.x+Math.cos(t1*R)*13*BK.s,y:c1.y+Math.sin(t1*R)*13*BK.s};
        const a=ik(S,{x:lerp(W0.x,W1.x,t),y:lerp(W0.y,W1.y,t)},SEG.ua,ARM,1);return {H,K,Ak,toe,pul,S,tb,E:a.e,Wr:a.w,tc:bad?BAD:0};},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,bad).E);const pl=j.toe.x+5,pul=j.pul;
        const rig='<rect x="-24" y="-38" width="48" height="38" rx="6" fill="var(--fill)"/><rect x="'+f1(pl-3)+'" y="-60" width="7" height="54" rx="3" fill="var(--fill)"/>'
          +stack(pul.x+5,pul,j.Wr,this.pose(0,0,bad).Wr)+'<circle cx="'+f1(pul.x)+'" cy="'+pul.y+'" r="7" fill="var(--fill)"/>';
        return {back:ground(-40,150)+rig+ln(j.Wr,pul,2,"var(--l3)"), front:trace(pts,ph===0?.9:.35)+PROP.handle(j.Wr)};}},
    // Standing curl. The upper arm hangs vertical and stays put (the ring); the elbow bends from about 6° with the arm
    // straight to 150° with the weight at the shoulder; the body stays upright and still. The mistake lets the elbow
    // drift 38° forward and the body lean back 9°. A cable curl adds the cable to a low pulley in front of the feet and
    // its weight stack. With dumbbells of 0.2× bodyweight the centre of mass stays over the foot in every frame.
    curl:{vb:"-95 -205 200 215", tempo:[1.2,.7,2,.8], glow:t=>1-t, stretch:["Biceps"], caps:[0,1,2,-1],
      cues:["Elbows by your sides, palms forward.","Squeeze at the top.","Lower to a straight arm."], badText:"Don’t let the elbows drift forward or the body swing.",
      // Bayesian curl: facing away from a low pulley, the upper arm held back behind the body (the shoulder extended about
      // 22°) so the biceps start long; the forearm curls up from hanging along it. The cable pulls the hand back and
      // down, so the lifter leans forward from the ankles until the centre of pressure (gravity and the pull) is on mid-foot.
      bayesP:{x:-72,y:-14},
      bayes(t,bad){const P=this.bayesP,mk=lam=>{const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,lam*.5),H=seg(K,SEG.thigh,lam*.5),S=seg(H,SEG.torso,lam),ea=bad?lerp(202,165,t):202,E=seg(S,SEG.ua,ea),W=seg(E,ARM,lerp(ea-6,ea-146,t));return {A,K,H,S,tb:lam,E,Wr:W};};
        const f=j=>{const d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*.06,y:d.y/l*.06,at:j.Wr};},lam=balanceF(mk,MID,-15,30,0,f),j=mk(lam);j.force=f;if(bad&&t>.2) j.uc=BAD;return j;},
      pose(t,ph,bad,o){o=o||{};if(o.bayes) return this.bayes(t,bad);const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,0),H=seg(K,SEG.thigh,0),tb=bad?lerp(0,-9,t):0,S=seg(H,SEG.torso,tb);
        if(o.drag&&!bad){   // drag curl: the bar slides straight up the front of the body, so the elbows travel back
          const x=S.x+SURF.torso.f(.55)+GAP+RIM+1.6,y=lerp(S.y+(SEG.ua+ARM)*.97,S.y+12*BK.s,t),Wr={x,y},E=ik(S,Wr,SEG.ua,ARM,1).e;return {A,K,H,S,tb,E,Wr};}
        const E=seg(S,SEG.ua,bad?lerp(178,140,t):178),Wr=seg(E,ARM,lerp(172,bad?40:o.over?48:28,t));   // (overhand the forearm folds less far)
        return {A,K,H,S,tb,E,Wr,uc:bad&&t>.2?BAD:0};},
      scene(j,t,ph,bad,o){if(o.bayes){const P=this.bayesP,W0=this.pose(0,0,false,o).Wr,rise=Math.max(0,Math.hypot(j.Wr.x-P.x,j.Wr.y-P.y)-Math.hypot(W0.x-P.x,W0.y-P.y));
          return {back:ground(-95,80)+'<rect x="'+f1(P.x-12)+'" y="-205" width="4" height="205" fill="var(--fill)"/>'+stackR(P.x-32,P,rise)+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)"), front:PROP.handle(j.Wr)};}
        const pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);const e0=this.pose(0,0,false,o).E;
        if(o.drag) return {back:ground(-70,80)+(bad?"":trace(pts,.6)), front:PROP[o.prop||"curlbar"](j.Wr)};
        const ring='<circle cx="'+f1(e0.x)+'" cy="'+f1(e0.y)+'" r="7.5" fill="none" stroke="'+(bad?BAD:GUIDE)+'" stroke-width="2.2" stroke-opacity="'+(ph===0||bad?.95:.45)+'"/>';
        const pul={x:40,y:-8},cable=o.prop==="cable"?stack(46,pul,j.Wr,this.pose(0,0,bad).Wr)+'<circle cx="40" cy="-8" r="6" fill="var(--fill)"/>'+ln(j.Wr,pul,2,"var(--l3)"):"";
        return {back:ground(-70,80)+cable+(bad?"":trace(pts,.35)), front:(o.prop==="cable"?PROP.handle(j.Wr):PROP[o.prop||"db"](j.Wr))+ring};}},
    // Curls with the upper arm held still by a bench or the thigh. Incline: lying back on a 45° bench, the arms hang
    // straight down behind the body, so the biceps start long. Spider: chest on a 45° bench, the arms hang straight down
    // in front of it. Preacher: the upper arm rests on a pad sloping 40° forward-down; the curl stops with the forearm
    // near vertical. Concentration: seated, leaning forward with the elbow braced against the inner thigh near the knee.
    // The lifter is supported, so balance is not at stake; the elbow stays where the pad or thigh holds it. The mistake
    // cuts the range short at the bottom.
    curlseat:{vb:"-95 -205 200 215", tempo:[1.2,.7,2,.8], glow:t=>1-t, stretch:["Biceps"], caps:[0,1,2,-1],
      cues:["Upper arm still against the support.","Squeeze at the top.","Lower all the way to a straight arm."], badText:"Don’t stop short of a straight arm.",
      pose(t,ph,bad,o){o=o||{};const m=o.mode||"incline",q=bad?lerp(.35,1,t):t;
        if(m==="spider"){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,4),H=seg(K,SEG.thigh,4),tb=45,S=seg(H,SEG.torso,tb),E={x:S.x,y:S.y+SEG.ua},Wr=seg(E,ARM,lerp(178,40,q));return {A,K,H,S,tb,E,Wr,uc:bad?BAD:0};}
        const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e;
        if(m==="incline"){const tb=-42,S=seg(H,SEG.torso,tb),E={x:S.x,y:S.y+SEG.ua},Wr=seg(E,ARM,lerp(178,30,q));return {A,K,H,S,tb,E,Wr,uc:bad?BAD:0};}
        if(m==="preacher"){const tb=6,S=seg(H,SEG.torso,tb),E=seg(S,SEG.ua,124),Wr=seg(E,ARM,lerp(144,22,q));return {A,K,H,S,tb,E,Wr,uc:bad?BAD:0};}
        const tb=asd(30/SEG.torso)*1.3,S=seg(H,SEG.torso,tb),E={x:S.x,y:S.y+SEG.ua},Wr=seg(E,ARM,lerp(176,36,q));return {A,K,H,S,tb,E,Wr,uc:bad?BAD:0};},
      scene(j,t,ph,bad,o){const m=o.mode||"incline",pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);let rig="";
        const seat='<rect x="-16" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-14" y="-40" width="4" height="40" fill="var(--fill)"/>';
        if(m==="incline"){const H=j.H,u={x:Math.sin(-42*R),y:-Math.cos(-42*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H.x+bk.x*a+u.x*b)+','+f1(H.y+bk.y*a+u.y*b);
          rig=seat+'<polygon points="'+q(13.4,-6)+' '+q(13.4,72)+' '+q(19.4,72)+' '+q(19.4,-6)+'" fill="var(--fill)"/>';}
        else if(m==="spider"){const H=j.H,u={x:Math.sin(45*R),y:-Math.cos(45*R)},fw={x:-u.y,y:u.x},q=(a,b)=>f1(H.x+fw.x*a+u.x*b)+','+f1(H.y+fw.y*a+u.y*b);
          rig='<polygon points="'+q(13.6,3)+' '+q(13.6,50)+' '+q(19.6,50)+' '+q(19.6,3)+'" fill="var(--fill)"/>'+'<rect x="'+f1(j.H.x+24)+'" y="'+f1(j.H.y+1)+'" width="5" height="'+f1(-j.H.y-1)+'" fill="var(--fill)"/>';}
        else if(m==="preacher"){const S=j.S,E=seg(S,SEG.ua,124),d={x:(E.x-S.x)/SEG.ua,y:(E.y-S.y)/SEG.ua},n={x:d.y,y:-d.x},q=(a,b)=>f1(S.x+d.x*a+n.x*b)+','+f1(S.y+d.y*a+n.y*b);
          rig=seat+'<polygon points="'+q(12,-5.5)+' '+q(SEG.ua+6,-5.5)+' '+q(SEG.ua+6,-11.5)+' '+q(12,-11.5)+'" fill="var(--fill)"/><rect x="'+f1(E.x-2)+'" y="'+f1(E.y+8)+'" width="4" height="'+f1(-E.y-8)+'" fill="var(--fill)"/>';}
        else rig=seat;
        return {back:ground(-70,80)+rig+(bad?"":trace(pts,.35)), front:PROP[o.prop||"db"](j.Wr)};}},
    // Bench press, lying on a flat bench (or an incline one), head to the left. Assessed: the upper back and the
    // buttocks rest on the pad with the lower back arched off it, feet flat with the knees bent about 90°. The bar locks
    // out over the shoulder joints with the arms vertical, is lowered to the chest at the nipple line (about 15 toward the
    // feet; on an incline, the upper chest) and pressed back up and toward the face, a J: the last part of the descent
    // is vertical so the forearms stay vertical under the bar, the elbows below the bench top at the bottom (the upper
    // arm out at about 45°, so it looks short from the side). The lifter rests on the bench, so balance is not at stake;
    // the bar always stays over the chest or the shoulders. The mistake lifts the hips off the bench to press.
    // Floor press: lying on the floor, knees bent and feet flat; the bar stops when the upper arms (out at about 45°)
    // touch the floor, a few centimetres above the chest. Smith machine: the bar runs on rails, so it travels straight
    // up and down over the touch point (lockout is then over the chest, a little in front of the shoulders). Decline:
    // the bench tips the head down about 15°, the knees hooked over a pad and the ankles under a roller.
    bench:{vb:"-104 -178 182 184", tempo:[1.6,.5,1.2,.8], glow:t=>t, stretch:["Chest"],
      cues:["Shoulder blades pinched, feet planted.","Lower the bar to the chest under control.","Press up and back over the shoulders."], badText:"Don’t lift the hips off the bench to press.",
      hy(o){return o&&o.floor?-(2+14*BK.hips)*BK.s:-44-13*BK.s;},
      pose(t,ph,bad,o){o=o||{};const inc=(o.incline||0)*R,lift=bad&&ph===2?10*Math.sin(Math.PI*(1-t)):0;
        const T=SEG.torso,hy=this.hy(o),S={x:-T*Math.cos(inc),y:hy-T*Math.sin(inc)},a=inc-Math.asin(lift/T);
        const H={x:S.x+T*Math.cos(a),y:S.y+T*Math.sin(a)};let legs;
        if(inc<0){const K=seg(H,SEG.thigh,52),Ak=seg(K,SEG.shin,168),toe=seg(Ak,15,78);legs={K,Ak,toe};}
        else{const A={x:37.5*BK.kl,y:-SEG.ankle};legs={A,K:ik(A,H,SEG.shin,SEG.thigh,1).e};}
        const u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},tb=Math.atan2(u.x,-u.y)/R,fw={x:-u.y,y:u.x};
        const path=this.path(o),B=path(t);const E=elbowUnder(S,B);
        return Object.assign({H,S,tb,E,Wr:B,tc:lift>1?BAD:0},legs);},
      // the bar's J: lockout over the shoulder, touch on the chest, vertical near the bottom
      path(o){o=o||{};const inc=(o.incline||0)*R,T=SEG.torso,hy=this.hy(o),H={x:0,y:hy},S={x:-T*Math.cos(inc),y:hy-T*Math.sin(inc)};
        const u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},fw={x:-u.y,y:u.x},s=o.touch||(inc>0?.86:.72),d=SURF.torso.f(s)+GAP+RIM+1.4-(o.deep||0);
        let B0={x:S.x,y:S.y-(SEG.ua+ARM)*.97},B1={x:H.x+(S.x-H.x)*s+fw.x*d,y:H.y+(S.y-H.y)*s+fw.y*d};
        // on the floor the elbows reach the floor first: the bar stops a forearm above them
        if(o.floor) B1={x:B1.x,y:Math.min(B1.y,-7*BK.s-ARM*.98)};
        if(o.smith){const L=(SEG.ua+ARM)*.97,dx=B1.x-S.x;B0={x:B1.x,y:S.y-Math.sqrt(Math.max(0,L*L-dx*dx))};const b0=B0,b1=B1;return t=>({x:b1.x,y:lerp(b0.y,b1.y,t)});}
        const C={x:B1.x,y:(B0.y+B1.y)/2};
        return t=>({x:(1-t)*(1-t)*B0.x+2*(1-t)*t*C.x+t*t*B1.x,y:(1-t)*(1-t)*B0.y+2*(1-t)*t*C.y+t*t*B1.y});},
      scene(j,t,ph,bad,o){const inc=o.incline||0,path=this.path(o),pts=[];for(let i=0;i<=12;i++) pts.push(path(i/12));
        if(o.floor) return {back:ground(-100,80), front:trace(pts,ph===0||ph===2?.9:.35)+(o.prop==="db"?PROP.db(j.Wr):o.prop==="kb"?PROP.kb(j.Wr):disc(j.Wr,16))};
        const rails=o.smith?'<rect x="'+f1(path(0).x+8)+'" y="-205" width="3" height="205" fill="var(--fill)"/><rect x="'+f1(path(0).x-12)+'" y="-205" width="3" height="205" fill="var(--fill)"/>':"";
        const hook=inc<0?'<circle cx="'+f1(j.K.x-3)+'" cy="'+f1(j.K.y+8)+'" r="5" fill="var(--fill)"/><circle cx="'+f1(j.Ak.x+8)+'" cy="'+f1(j.Ak.y+2)+'" r="5" fill="var(--fill)"/><rect x="'+f1(j.Ak.x+6)+'" y="'+f1(j.Ak.y+2)+'" width="4" height="'+f1(-j.Ak.y-2)+'" fill="var(--fill)"/>':"";
        const pad=hook+rails+(inc?'<rect x="-16" y="-44" width="38" height="6" rx="3" fill="var(--fill)"/><rect x="-92" y="-46" width="88" height="6" rx="3" fill="var(--fill)" transform="rotate('+inc+' -4 -46)"/>'
          :'<rect x="-92" y="-44" width="114" height="6" rx="3" fill="var(--fill)"/>');
        const legs='<rect x="-74" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="8" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/>';
        return {back:ground(-100,80)+legs+pad, front:trace(pts,ph===0||ph===2?.9:.35)+(o.prop==="db"?PROP.db(j.Wr):disc(j.Wr,16))};}},
    // Pull-up. The hands hang from a fixed bar, so the centre of mass of the body (and any belt weight) stays straight
    // below the hands in every frame: the pose is built in the grip's frame and then turned about the bar until it hangs
    // true, so the lean you see is the result of gravity. Dead hang at the bottom (arms straight, shoulder joints 64 below
    // the bar); the forearms stay vertical under the bar while the shoulders rise and the torso leans back about 24°
    // relative to the arms until the chin clears the bar. The upper arms point out to the sides, so they look short from
    // the side. Knees bent about 35°, feet relaxed. The head draws back up to 3 cm (5 in a chin-up) as the face passes the bar, so it
    // clears it, and comes forward again above it. The mistake stops short of the dead hang (half reps).
    pullup:{vb:"-90 -278 180 284", tempo:[1.2,.6,1.8,.8], glow:t=>1-t, stretch:["Lats"],
      // Assisted: kneeling on a pad that a counterweight pushes up, thighs hanging straight, shins back along the pad.
      // Scapular pull-up: arms straight from the dead hang (shoulders up by the ears); the shoulder blades pull down,
      // lifting the body a few centimetres while the hands and the arms' roots stay where they are.
      pose(t,ph,bad,o){o=o||{};
        if(o.scap){const j=this.pose(0,0,false,{}),e=6*BK.s*(1-t)+(bad?3*BK.s*t:0),mv=q=>q&&{x:q.x,y:q.y+e};["H","K","Ak","toe","L"].forEach(k=>{ if(j[k]) j[k]=mv(j[k]); });j.St=mv(j.S);if(bad&&t>.2) j.uc=BAD;return j;}
        // the dead hang holds the bottom (the mistake: a swing)
        const p=o.hold?0:bad?lerp(.42,1,t):t,G={x:0,y:-232};
        // chin-up (palms toward the face, hands shoulder-width): the upper arms swing down in front of the trunk, in the
        // side view's plane, so they show their full length; at the top the chest comes up close under the bar, the elbows in front of the ribs and the forearms slanting back to the bar; the trunk leans back
        // less (12°). It hangs true about the bar the same way.
        const S=o.chin?{x:G.x-12*BK.s*Math.pow(p,1.2),y:G.y+lerp((SEG.ua+ARM)*.955,8*BK.s,p)}:{x:G.x-11*BK.s*Math.pow(p,1.5),y:G.y+lerp((SEG.ua+ARM)*.955,8*BK.s,p)};
        const E=o.chin?elbowOf2(S,G,SEG.ua,ARM,1):{x:G.x+4*BK.s*Math.sin(Math.PI*p),y:G.y+ARM*.955};
        const tb=lerp(0,o.chin?-12:-24,p),u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},H={x:S.x-u.x*SEG.torso,y:S.y-u.y*SEG.torso};
        const build=kb=>{const ath=tb+180-(o.assist?0:5),ash=ath+kb,K=seg(H,SEG.thigh,ath),Ak=seg(K,SEG.shin,ash),toe=seg(Ak,15,ash-60);
          const j={S,E,Wr:G,H,K,Ak,toe,tb,uc:bad?BAD:0,hb:(o.chin?5:3)*BK.s*Math.sin(Math.PI*clamp((p-.35)/.65))};if(o.load) j.L={x:H.x-u.y*7*BK.s,y:H.y+24*BK.s};return hang(j,G,o.load||0);};
        if(o.assist) return build(92);
        let j=build(20);for(let kb=30;kb<=90&&Math.max(j.Ak.y,j.toe.y)>-8;kb+=10) j=build(kb);   // knees 20°, more if the feet would reach the floor
        return j;},
      scene(j,t,ph,bad,o){const G=j.Wr,pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).S);
        const top=dash({x:G.x-28,y:G.y},{x:G.x+30,y:G.y},ph===1?.95:.4);
        const belt=j.L?ln(j.H,j.L,1.6,"var(--l3)")+disc(j.L,11):"",pad=o.assist?'<rect x="'+f1(j.K.x-30)+'" y="'+f1(j.K.y+5)+'" width="36" height="6" rx="3" fill="var(--fill)"/>'+ln({x:j.K.x-12,y:j.K.y+11},{x:j.K.x-40,y:-14},4,"var(--fill)"):"";
        return {back:ground(-80,80)+'<rect x="-66" y="-278" width="6" height="279" fill="var(--fill)"/><rect x="-60" y="'+f1(G.y-2)+'" width="'+f1(G.x+60)+'" height="4" fill="var(--fill)"/>',
          front:pad+(o.scap?"":trace(pts,ph===0?.8:.3))+top+belt+'<circle cx="'+f1(G.x)+'" cy="'+f1(G.y)+'" r="2.4" fill="var(--l3)"/>'};}},
    // Lat pulldown, seated, thighs under the pad. The torso stays still at about 12° back; the bar travels in a vertical
    // line under the top pulley from straight arms overhead to the top of the chest, forearms vertical under it. The
    // cable stays vertical and the stack rises exactly as far as the bar comes down. The mistake swings the torso back to
    // about 38° to heave the weight down.
    pulldown:{vb:"-62 -238 180 244", tempo:[1.2,.6,1.8,.8], glow:t=>1-t, stretch:["Lats"],
      pose(t,ph,bad,o){o=o||{};const H={x:0,y:-42-15*BK.s},A={x:44*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e;
        const tb=bad?lerp(-12,-38,t):-12,S=seg(H,SEG.torso,tb),B=o.iso?this.isoPath()(t):this.bar(t);const E=elbowUnder(S,B);
        return {A,K,H,S,tb,E,Wr:B,tc:bad?BAD:0};},
      // iso-lateral (plate-loaded): each handle rides a lever swinging from a pivot in front, high, so the hands come down
      // on an arc from overhead and a little forward to beside the chest
      isoPath(){const H={x:0,y:-42-15*BK.s},S=seg(H,SEG.torso,-12),r=(SEG.ua+ARM)*.955,B0=seg(S,r,12),B1=this.bar(1);return FAM.rowsup.lever(B0,B1,true);},
      bar(t){const H={x:0,y:-42-15*BK.s},S=seg(H,SEG.torso,-12),u={x:Math.sin(-12*R),y:-Math.cos(-12*R)},fw={x:-u.y,y:u.x},s=.93,d=SURF.torso.f(s)+GAP+RIM+2;
        const B1={x:H.x+(S.x-H.x)*s+fw.x*d,y:H.y+(S.y-H.y)*s+fw.y*d},L=(SEG.ua+ARM)*.955,B0={x:B1.x,y:S.y-Math.sqrt(L*L-(B1.x-S.x)*(B1.x-S.x))};
        return {x:B1.x,y:lerp(B0.y,B1.y,t)};},
      scene(j,t,ph,bad,o){if(o.iso){const f=this.isoPath(),Pv=f.pivot,pts=[];for(let i=0;i<=10;i++) pts.push(f(i/10));
          return {back:ground(-60,110)+'<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/><circle cx="'+f1(j.K.x-4)+'" cy="'+f1(j.K.y-12)+'" r="5.5" fill="var(--fill)"/>'+ln(Pv,{x:Pv.x,y:0},4,"var(--fill)"),
            front:ln(Pv,j.Wr,3,"var(--l3)")+'<circle cx="'+f1(Pv.x)+'" cy="'+f1(Pv.y)+'" r="4" fill="var(--l3)"/>'+trace(pts,ph===0?.8:.3)+PROP.handle(j.Wr)};}
        const B=j.Wr,P1={x:B.x,y:-226},xs=j.A.x+34,P2={x:xs+9,y:-226};
        const pad='<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/>'
          +'<circle cx="'+f1(j.K.x-4)+'" cy="'+f1(j.K.y-12)+'" r="5.5" fill="var(--fill)"/>';
        const b0=this.bar(0),b1=this.bar(1);
        return {back:ground(-60,110)+pad+stack(xs,P2,{x:B.x,y:B.y+(P2.y-P1.y)},{x:b0.x,y:b0.y})+ln(P1,P2,2,"var(--l3)")+ln(B,P1,2,"var(--l3)")+'<circle cx="'+f1(P1.x)+'" cy="'+P1.y+'" r="5" fill="var(--fill)"/>',
          front:dash(b0,b1,ph===0?.95:.4)+'<circle cx="'+f1(B.x)+'" cy="'+f1(B.y)+'" r="2.6" fill="url(#figGear)"/>'};}},
    // Push-up, face down, head to the right. The body is one straight plank from the ankles to the shoulders, pivoting
    // on the toes; the hands stay where they are, under the shoulders at the top with the arms vertical. At the bottom the
    // chest is a fist (about 8) off the floor, the shoulders have moved about 8 past the hands and the elbows point back
    // toward the feet at about 45° from the body. The centre of mass lies on the plank between the toes and the hands, so
    // the push-up is always balanced. Knee push-ups pivot on the knees; incline and decline put the hands or the feet on
    // a bench. The mistake lets the hips sag below the line.
    pushup:{tilt(piv,bot,len){const th=Math.asin((piv.y-bot)/len);return -Math.sin(th)*SEG.torso*.22;},   // a sloping body: the chest sits higher or lower than the shoulders
      vb:"-28 -124 222 130", tempo:[1.4,.4,1,.6], glow:t=>t, stretch:["Chest"], badText:"Don’t let the hips sag or twist.",
      // Renegade row: the top of a push-up on two dumbbells, feet wide; one arm rows its dumbbell from the floor to the
      // hip while the far hand and the toes hold the body (the centre of mass between them), the body still and level.
      pose(t,ph,bad,o){o=o||{};if(o.renegade){const b=this.pose(0,0,bad,Object.assign({},o,{renegade:0,hands:6*BK.s,held:1})),u={x:(b.S.x-b.H.x)/SEG.torso,y:(b.S.y-b.H.y)/SEG.torso},
          W0=b.Wr,W1={x:b.H.x+(b.S.x-b.H.x)*.42,y:b.H.y+(b.S.y-b.H.y)*.42},C={x:W0.x,y:W1.y},W={x:(1-t)*(1-t)*W0.x+2*(1-t)*t*C.x+t*t*W1.x,y:(1-t)*(1-t)*W0.y+2*(1-t)*t*C.y+t*t*W1.y};
          const j=Object.assign({},b,{E2:b.E,Wr2:b.Wr,E:ik(b.S,W,SEG.ua,ARM,1).e,Wr:W,reneg:1});delete j.palm;return j;}
        if(o.wall) return this.wallPose(t,bad);
        if(o.pike) return this.pikePose(t,bad);
        if(o.hspu) return this.hspuPose(o.hold?0:t,bad,o);
        // a deficit: the hands on blocks, the chest still going down to a fist off the floor, below the hands
        const knee=!!o.knees,hb=o.hands||0,fb=o.feet||0,len=knee?SEG.thigh+SEG.torso:SEG.shin+SEG.thigh+SEG.torso;
        const piv=knee?{x:0,y:-6*BK.s}:{x:0,y:-15*BK.s-fb},gp=!!(o.rings||o.held),fr=gp?ARM:SEG.fa,Ht=-HFL*BK.s-hb,top=Ht-(o.rings?(fr+SEG.ua)*.995:fr+SEG.ua*SEG.fs),bot=-(11+SURF.torso.f(.78)+GAP+RIM)-(o.deficit?hb*.1:hb)-(fb?9*BK.s:0);
        const th0=Math.asin((piv.y-top)/len),xs=len*Math.cos(th0),W={x:xs-(o.under||0),y:Ht};
        const h=lerp(top,bot+this.tilt(piv,bot,len),t),th=Math.asin((piv.y-h)/len),c={x:Math.cos(th),y:-Math.sin(th)},at=d=>({x:piv.x+c.x*d,y:piv.y+c.y*d});
        const sag=bad?lerp(5,11,t):0;let K,H,A,Ak,toe;
        if(knee){K=piv;H=at(SEG.thigh);Ak=seg(K,SEG.shin,-55);toe=seg(Ak,15,-55-48);}else{A=piv;K=at(SEG.shin);H=at(SEG.shin+SEG.thigh);Ak=A;toe={x:A.x+1.5,y:A.y+14};}
        if(sag){H={x:H.x-c.y*sag,y:H.y+c.x*sag};if(!knee) K={x:K.x-c.y*sag*.5,y:K.y+c.x*sag*.5};}
        const S=at(len),tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,E=ik(S,W,SEG.ua*(o.ua||(gp?1:.85)),fr,1).e;
        return {K,H,S,tb,E,Wr:W,palm:gp?undefined:0,Ak,toe,tc:bad?BAD:0,piv,line:[knee?K:A,S]};},
      // Wall push-up: standing, leaning into a wall, the body one straight line pivoting on the ankles (feet flat), the
      // hands on the wall at shoulder height; the chest comes to a few centimetres from the wall.
      wallPose(t,bad){const A={x:0,y:-SEG.ankle},len=SEG.shin+SEG.thigh+SEG.torso,r=(SEG.ua*.85+SEG.fa)*.98,th0=72*R,S0={x:len*Math.cos(th0),y:A.y-len*Math.sin(th0)},W={x:S0.x+r*Math.cos(-12*R),y:S0.y-r*Math.sin(-12*R)};
        const sx=W.x-24*BK.s,th1=Math.acos(sx/len),th=lerp(th0,th1,t),c={x:Math.cos(th),y:-Math.sin(th)},at=d=>({x:A.x+c.x*d,y:A.y+c.y*d}),sag=bad?lerp(4,10,t):0;
        let K=at(SEG.shin),H=at(SEG.shin+SEG.thigh);if(sag){H={x:H.x-c.y*sag,y:H.y+c.x*sag};K={x:K.x-c.y*sag*.5,y:K.y+c.x*sag*.5};}
        const S=at(len),tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,E=elbowNat(S,W,SEG.ua*.85,SEG.fa);
        return {A,K,H,S,tb,E,Wr:W,palm:-Math.PI/2,toe:{x:A.x+15*BK.s,y:-1.5},Ak:A,tc:bad?BAD:0,wall:W.x,line:[A,S]};},
      // Pike push-up: hips high, the body an upside-down V on the toes and the hands; the head lowers toward the floor
      // just in front of the hands while the hips travel forward a little (the legs pivot on the toes), the elbows bending
      // back toward the feet. The centre of mass stays between toes and hands.
      pikePose(t,bad){const A={x:0,y:-15*BK.s},LL=SEG.shin+SEG.thigh,T=SEG.torso,rt=(SEG.ua*SEG.fs+SEG.fa)*.98,Ht=-HFL*BK.s,ph0=58*R,H0={x:A.x+LL*Math.cos(ph0),y:A.y-LL*Math.sin(ph0)};
        const cb=Math.min(1,(Ht-H0.y)/(T+rt)),b0=Math.acos(cb),W={x:H0.x+(T+rt)*Math.sin(b0),y:Ht},S0={x:H0.x+T*Math.sin(b0),y:H0.y+T*Math.cos(b0)},S1={x:W.x-9*BK.s,y:-37*BK.s};
        const S={x:lerp(S0.x,S1.x,t),y:lerp(S0.y,S1.y,t)},dx=S.x-A.x,dy=S.y-A.y,D=Math.hypot(dx,dy),a=(LL*LL-T*T+D*D)/(2*D),h=Math.sqrt(Math.max(0,LL*LL-a*a)),m={x:A.x+dx/D*a,y:A.y+dy/D*a};
        const c1={x:m.x-dy/D*h,y:m.y+dx/D*h},c2={x:m.x+dy/D*h,y:m.y-dx/D*h};let H=c1.y<c2.y?c1:c2;if(bad) H={x:H.x-6*t,y:H.y+10*t};
        const K={x:A.x+(H.x-A.x)*SEG.shin/LL,y:A.y+(H.y-A.y)*SEG.shin/LL},tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,E=elbowOf2(S,W,SEG.ua*SEG.fs,SEG.fa,-1);
        return {K,H,S,tb,E,Wr:W,palm:0,Ak:A,toe:{x:A.x+2,y:A.y+14},tc:bad?BAD:0,line:[A,H]};},
      // Handstand push-up against a wall: upside down on the hands, heels resting on the wall behind; the hands bear the
      // weight, so the body's lean is solved to keep its centre of mass straight over them. The head lowers to just off
      // the floor in front of the hands, the elbows bending back toward the wall; the hold stays at the top. The mistake
      // arches the lower back (a banana).
      hspuPose(t,bad,o){const W={x:0,y:-HFL*BK.s},wallX=-(o.hold?25:27)*BK.s,T=SEG.torso,LL=SEG.thigh+SEG.shin,ht=(SEG.ua*SEG.fs+SEG.fa)*.98,hb=32*BK.s,h=lerp(ht,hb,t),S={x:lerp(0,-6,t)*BK.s,y:W.y-h};
        const build=lam=>{const H={x:S.x-T*Math.sin(lam*R)+(bad?9*smooth01(t+.3):0),y:S.y-T*Math.cos(lam*R)},Akx=wallX+6,sa=Math.max(-1,Math.min(1,(H.x-Akx)/LL)),ca=Math.sqrt(1-sa*sa),Ak={x:H.x-LL*sa,y:H.y-LL*ca},K={x:H.x+(Ak.x-H.x)*SEG.thigh/LL,y:H.y+(Ak.y-H.y)*SEG.thigh/LL};
          const tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,Ea=elbowOf2(S,W,SEG.ua*SEG.fs,SEG.fa,-1),Eb=elbowOf2(S,W,SEG.ua*SEG.fs,SEG.fa,1);return {S,H,K,Ak,toe:{x:Ak.x+14,y:Ak.y-5},tb,Wr:W,palm:Math.PI,E:Ea.x>Eb.x?Ea:Eb};};
        const j=build(Math.asin(Math.min(.6,(S.x-(wallX+6))/(T+LL)))/R);if(bad) j.tc=BAD;
        // the figure faces away from the wall, so the wall is on its back's side: the pose is worked out with the wall on the left and mirrored
        const X=q=>({x:-q.x,y:q.y});["S","H","K","Ak","toe","Wr","E"].forEach(n=>{j[n]=X(j[n]);});j.tb=-j.tb;j.palm=0;j.wall=-wallX;j.line=[j.S,j.Ak];return j;},
      scene(j,t,ph,bad,o){if(o.wall) return {back:ground(-26,150)+'<rect x="'+f1(j.wall+3)+'" y="-198" width="10" height="198" fill="var(--fill)"/>', front:dash(j.line[0],j.line[1],bad?.95:.45,bad?BAD:GUIDE)};
        if(o.pike) return {back:ground(-26,178), front:dash(j.line[0],j.line[1],bad?.95:.45,bad?BAD:GUIDE)};
        if(o.hspu) return {back:ground(-88,88)+'<rect x="'+f1(j.wall)+'" y="-233" width="10" height="233" fill="var(--fill)"/>', front:dash(j.line[0],j.line[1],bad?.95:.45,bad?BAD:GUIDE)};
        if(o.renegade){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);
          return {back:ground(-26,178)+PROP.db(j.Wr2), front:PROP.db(j.Wr)+trace(pts,ph<2?.9:.4)+dash(j.line[0],j.line[1],bad?.95:.45,bad?BAD:GUIDE)};}
        const hb=o.hands||0,fb=o.feet||0,[a,b]=j.line;
        let rig="";if(hb&&o.rings) rig+=ln({x:j.Wr.x+2,y:-148},{x:j.Wr.x+2,y:j.Wr.y-10},1.6,"var(--l3)")+'<circle cx="'+f1(j.Wr.x+2)+'" cy="'+f1(j.Wr.y-3)+'" r="7" fill="none" stroke="var(--l3)" stroke-width="2.4"/>';
        else if(hb) rig+='<rect x="'+f1(j.Wr.x-(o.deficit?8:14))+'" y="'+f1(-hb)+'" width="'+(o.deficit?20:34)+'" height="'+hb+'" rx="'+(o.deficit?2:4)+'" fill="var(--fill)"/>';
        if(fb) rig+='<rect x="-18" y="'+f1(-fb)+'" width="34" height="'+fb+'" rx="4" fill="var(--fill)"/>';
        return {back:ground(-26,178)+rig, front:dash(a,b,bad?.95:.45,bad?BAD:GUIDE)};}},
    // Dip on parallel bars. The hands are the only support, so the centre of mass stays straight above them in every
    // frame: the torso lean is solved from that (a little forward at the top, more at the bottom). Arms locked at the top,
    // shoulders 62 above the hands; the forearms stay vertical over the hands while the elbows travel back, down to the
    // upper arms parallel to the floor. Knees bent about 90°, feet behind and off the floor. The mistake sinks past
    // parallel, the shoulders dropping below the elbows.
    dip:{vb:"-92 -222 184 228", tempo:[1.6,.5,1.2,.8], glow:t=>t, stretch:["Chest","Triceps"],
      pose(t,ph,bad,o){o=o||{};const q=(SEG.ua+ARM)/67,W={x:0,y:-118},deep=bad?10*t*BK.s:0;
        const S={x:W.x+q*lerp(2,22,Math.pow(t,1.1)),y:W.y-q*lerp(62,33,t)+deep},E={x:W.x-q*8*t,y:W.y-q*lerp(31,29,t)};
        const build=tb=>{const u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},H={x:S.x-u.x*SEG.torso,y:S.y-u.y*SEG.torso},ath=tb+180-12,ash=ath+90;
          const K=seg(H,SEG.thigh,ath),Ak=seg(K,SEG.shin,ash),toe=seg(Ak,15,ash-60),j={S,E,Wr:W,H,K,Ak,toe,tb,uc:deep>1?BAD:0};if(o.load) j.L={x:H.x-u.y*7*BK.s,y:H.y+22*BK.s};return j;};
        return balance(build,W.x,-25,70,o.load||0);},
      scene(j,t,ph,bad,o){const W=j.Wr,ring=o.prop==="rings";
        const rig=ring?ln({x:W.x,y:-222},{x:W.x,y:W.y-6},1.6,"var(--l3)"):'<rect x="-46" y="'+f1(W.y-1)+'" width="92" height="4" rx="2" fill="var(--l3)"/><rect x="-40" y="'+f1(W.y+3)+'" width="4" height="'+f1(-W.y-3)+'" fill="var(--fill)"/><rect x="36" y="'+f1(W.y+3)+'" width="4" height="'+f1(-W.y-3)+'" fill="var(--fill)"/>';
        const lvl=dash({x:j.E.x-14,y:j.E.y},{x:j.E.x+40,y:j.E.y},t>.6?(bad?.95:.8):.25,bad?BAD:GUIDE),belt=j.L?ln(j.H,j.L,1.6,"var(--l3)")+disc(j.L,11):"";
        return {back:ground(-80,80)+rig, front:belt+lvl+(ring?'<circle cx="'+f1(W.x)+'" cy="'+f1(W.y-3)+'" r="6" fill="none" stroke="var(--l3)" stroke-width="2.4"/>':"")};}},
    // Overhead press, standing. The bar travels in a vertical line over mid-foot from the front of the shoulders to
    // lockout over the shoulder joints, arms vertical, and the centre of mass of lifter and bar stays over the foot.
    // To let the bar pass the face the lifter leans back about 10° from the ankles and draws the head back; once the
    // bar clears the forehead the torso comes forward under it so bar, shoulder, hip and mid-foot stack at lockout.
    // Forearms vertical under the bar throughout, knees locked. Seated with dumbbells the back rests on an upright
    // bench and the weights travel beside the head. The mistake leans back about 25° to press.
    ohp:{vb:"-95 -260 200 266", tempo:[1.2,.6,1.8,.8], glow:t=>t*.6, stretch:["Front Delts","Triceps"],
      // Push press: a dip of the knees (hips straight down, trunk upright) and a drive that starts the bar, then the press.
      // Arnold press (seated): the dumbbells start in front of the shoulders at chin height, palms in and elbows forward,
      // and turn out as they rise, the elbows swinging to the sides (the upper arm looks short half-way). Smith (seated):
      // the bar runs straight up its rails in front of the face. Behind the neck: the bar starts on the upper back behind
      // the head and rises straight to lockout over the shoulders. Bradford: the bar passes from the front of the
      // shoulders over the head, just clearing it, to behind the neck and back, never locking out. Band: standing on the
      // band, its pull growing as it stretches.
      pose(t,ph,bad,o){o=o||{};
        if(o.push){const q=smooth01((t-.34)/.66),j=this.pose(q,ph,bad,Object.assign({},o,{push:0})),dd=thru([0,.24,.5],[0,8*BK.s,0],t);
          if(dd>0){const mv=p=>({x:p.x,y:p.y+dd});j.H=mv(j.H);j.S=mv(j.S);j.E=mv(j.E);j.Wr=mv(j.Wr);j.K=ik(j.A,j.H,SEG.shin,SEG.thigh,1).e;}return j;}
        if(o.btn||o.bradford){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,0),H=seg(K,SEG.thigh,0),lean=bad?-14*smooth01(t):0,S=seg(H,SEG.torso,lean),L=(SEG.ua+ARM)*.97;
          // the bar's path, through points (cm from the shoulder joint, + forward and up) chosen to pass clear of the skull:
          // behind the neck it rises close behind the head and moves over the shoulders only above it; the Bradford goes
          // up in front of the face, over the top of the head and down behind it
          const pts=o.btn?[[-8,5],[-12,20],[-10,36],[-1,L/BK.s]]:[[8,2],[17,22],[13,39],[0,45],[-13,39],[-13,20],[-7,6]],B0=crPath(pts,t);
          const B={x:S.x+B0[0]*BK.s,y:S.y-B0[1]*BK.s};
          const E=elbowUnder(S,B);return {A,K,H,S,tb:lean,E,Wr:B,tc:bad&&t>.2?BAD:0};}
        if(o.seated){const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=bad?lerp(-8,-24,t):-8,S=seg(H,SEG.torso,tb),L=(SEG.ua+ARM)*.97;
          if(o.smith){const dx=9*BK.s,B={x:S.x+dx,y:lerp(S.y-2*BK.s,S.y-Math.sqrt(L*L-dx*dx),t)};const E=elbowUnder(S,B);return {A,K,H,S,tb,E,Wr:B,tc:bad&&t>.2?BAD:0};}
          if(o.arnold){const B={x:S.x+lerp(10,1.5,t)*BK.s,y:S.y-lerp(6*BK.s,L,t)},E=elbowNat(S,B,SEG.ua*(1-.38*Math.sin(Math.PI*t)),ARM);return {A,K,H,S,tb,E,Wr:B,tc:bad&&t>.2?BAD:0};}
          const B={x:S.x+lerp(5,1.5,t)*BK.s,y:S.y-lerp(5*BK.s,L,t)};return {A,K,H,S,tb,E:{x:B.x,y:B.y+ARM*.955},Wr:B,tc:bad&&t>.2?BAD:0};}
        const A={x:0,y:-SEG.ankle},lean=bad?-25:-10,y0=this.rack(lean,o),rise=lerp(0,(SEG.ua+ARM)*.97+(o.prop==="kb"?5:-3)*BK.s,t),through=o.prop==="kb"?smooth01((rise-12*BK.s)/(38*BK.s)):smooth01((rise-26*BK.s)/(22*BK.s));   // (bells beside the head need no gap for the chin: the trunk comes under them gradually)
        const tb=bad?lean:lerp(lean,0,through),d=lerp(y0.d,0,bad?0:through),hb=bad?0:5.5*Math.pow(BK.head/BK.s,2)*(1-through)*smooth01(rise/(8*BK.s));
        const Sx=MID-d,la=Math.asin((Sx-SEG.torso*Math.sin(tb*R))/(SEG.shin+SEG.thigh)),K=seg(A,SEG.shin,la/R),H=seg(K,SEG.thigh,la/R),S=seg(H,SEG.torso,tb);
        const lock=S.y-(SEG.ua+ARM)*.97,B={x:MID,y:Math.max(lock,y0.y(S)-rise)};const E=elbowUnder(S,B);
        return {A,K,H,S,tb,E,Wr:B,hb,tc:bad&&t>.15?BAD:0};},
      // the rack: the bar on the front of the shoulders, 7.6 in front of the shoulder joint and 2.9 above it; a kettlebell's
      // lower, the hand at the top of the chest with the elbow tucked in front of the ribs, 13 in front and 7 below (at
      // the bar's rack the hand sat on the shoulder, the arm folded shut)
      rack(lean,o){const u={x:Math.sin(lean*R),y:-Math.cos(lean*R)},fw={x:-u.y,y:u.x},[f,v]=o&&o.prop==="kb"?[13,-7]:[8,1.5];return {d:(f*fw.x+v*u.x)*BK.s,y:S=>S.y+(f*fw.y+v*u.y)*BK.s};},
      scene(j,t,ph,bad,o){if(o.btn||o.bradford){const pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);return {back:ground(-70,80), front:trace(pts,ph===0||ph===2?.85:.35)+disc(j.Wr,22)};}
        if(o.seated&&o.smith){const x=j.Wr.x;return {back:ground(-70,80)+'<rect x="-16" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-14" y="-40" width="4" height="40" fill="var(--fill)"/><rect x="'+f1(x+9)+'" y="-245" width="3" height="245" fill="var(--fill)"/><rect x="'+f1(x-13)+'" y="-245" width="3" height="245" fill="var(--fill)"/>', front:disc(j.Wr,22)};}
        if(o.seated){const H={x:0,y:-57},u={x:Math.sin(-8*R),y:-Math.cos(-8*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H.x+bk.x*a+u.x*b)+','+f1(H.y+bk.y*a+u.y*b);   // the back pad along the upright bench
          return {back:ground(-70,80)+'<rect x="-16" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-14" y="-40" width="4" height="40" fill="var(--fill)"/><polygon points="'+q(13.4,-6)+' '+q(13.4,60)+' '+q(19.4,60)+' '+q(19.4,-6)+'" fill="var(--fill)"/>',front:PROP.db(j.Wr)};}
        const band=o.band?ln({x:MID+2,y:-2},j.Wr,lerp(2,3.6,Math.min(1,(-j.Wr.y-120)/90)),"var(--accent)"):"";
        return {back:ground(-70,80)+band, front:PROP[o.prop||"bar"](j.Wr)+dash({x:MID,y:-3},{x:MID,y:-236},ph===0||bad?.95:.4)};}},
    // Split squat, feet a long stride apart, front foot flat, back foot on its ball. The hips go straight down until
    // the back knee is a hand's breadth off the floor; the front thigh ends about level, the front shin leaning 15–20°.
    // Two supports carry the weight here, so the torso lean is solved to keep the centre of mass at the front two-thirds
    // between the back toes and the front mid-foot. Bulgarian: the back foot's laces rest on a bench and the hips sit
    // further back so the front shin stays near vertical; the back foot only steadies, so the centre of mass stays over
    // the front foot and the torso leans forward to put it there. Weights hang straight down at the sides. The mistake
    // lets the front heel lift and the knee shoot forward.
    split:{vb:"-122 -205 200 212", tempo:[1.6,.5,1.2,.8], glow:t=>t, stretch:["Quads","Glutes"],
      pose(t,ph,bad,o){o=o||{};const bul=!!o.bench,A1={x:0,y:-SEG.ankle};
        const A2=bul?{x:-86*BK.kl,y:-45-7*BK.s}:{x:-75*BK.kl,y:-13*BK.s},toe2=bul?{x:A2.x-15,y:A2.y}:{x:A2.x+11.5,y:A2.y+7.1};
        const Hx=(bul?lerp(-32,-40,t):-26)*BK.kl,yb=(bul?-56:-52)*BK.kl,yt=(bul?-88:-86.3)*BK.kl,H={x:Hx+(bad?6*t:0),y:lerp(yt,yb,t)};
        let A=A1,Ak=null,toe=null;if(bad){const f=t*24*R;Ak={x:BK.s*(13.5-13.5*Math.cos(f)+7*Math.sin(f)),y:-BK.s*(13.5*Math.sin(f)+7*Math.cos(f))};toe={x:Ak.x+15*Math.cos(f),y:Ak.y+15*Math.sin(f)};A=null;}
        const K=ik(A||Ak,H,SEG.shin,SEG.thigh,1).e,K2=ik(H,A2,SEG.thigh,SEG.shin,-1).e;
        const build=tb=>{const S=seg(H,SEG.torso,tb),E={x:S.x,y:S.y+SEG.ua},Wr={x:S.x,y:S.y+SEG.ua+ARM};
          const j={H,K,K2,A2,toe2,S,E,Wr,tb};if(bul) j.toe23={x:A2.x-10.6,y:A2.y+10.6};if(A) j.A=A;else {j.Ak=Ak;j.toe=toe;}return j;};
        const back=bul?A2.x-4*BK.s:A2.x+7.8*BK.s,wb=bul?.33:.35,target=3*BK.s*(1-wb)+back*wb;   // back: where the back foot bears (the ball, or the laces on the bench); wb its share of the weight
        return balance(build,target,-5,45,o.load||0,'Wr');},
      scene(j,t,ph,bad,o){const bul=!!o.bench;
        const rig=bul?'<rect x="-112" y="-45" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-104" y="-39" width="4" height="39" fill="var(--fill)"/><rect x="-76" y="-39" width="4" height="39" fill="var(--fill)"/>':"";
        const v=dash({x:j.H.x,y:j.H.y-6},{x:j.H.x,y:-34},ph===0||ph===2?.6:.3);
        return {back:ground(-112,70)+rig, front:(o.prop?PROP[o.prop](j.Wr):PROP.db(j.Wr))+v};}},
    // ===== batch B: rows, pulls and pullovers. Every rule here is checked per frame in the tests. =====
    // Bent-over rows, standing. Assessed: knees soft (about 25°), back flat at the variant's angle (45° bent-over and
    // Smith, about 80° Pendlay, 30° Yates, 70° rear-delt), the load hanging at arm's length. The bar travels in a vertical
    // line to the torso's front at the variant's touch point (lower ribs; lower belly for Yates), so lifter and bar are
    // solved to balance over mid-foot: the shins tip until the centre of mass of body and load is over it (the bar then
    // sits a little in front of the shoulders, the arms just off vertical). Pendlay starts every rep from the floor, the
    // plates resting on it, so the knee bend is solved too. T-bar: the handle is the end of a bar pivoting on the floor
    // behind, so it rises on that arc until it meets the chest. Rear-delt: elbows flared out, so the upper arm points
    // toward the camera and looks short; the hands rise only to below the shoulders. The mistake heaves the torso up.
    row:{vb:"-95 -205 200 215", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Lats","Upper Back"], caps:[0,1,2,-1],
      cues:["Pull to the lower ribs, elbows back.","Squeeze the shoulder blades together.","Lower to straight arms, back flat."], badText:"Don’t heave the torso up to move the weight.",
      M:{bar:{tb:45,kf:25,s:.6,load:.6},pendlay:{tb:80,s:.66,load:.6,floor:1},yates:{tb:30,kf:20,s:.4,load:.7},smith:{tb:45,kf:25,s:.6,load:.6},
         bag:{tb:45,kf:25,s:.6,load:.15},tbar:{tb:45,kf:28,s:.58,load:.5,tbar:1},rear:{tb:70,kf:35,load:.2,rear:1}},
      legs(sh,kf,tb){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,sh),H=seg(K,SEG.thigh,sh-kf),S=seg(H,SEG.torso,tb);return {A,K,H,S,tb};},
      front(j,s,extra){const u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},fw={x:-u.y,y:u.x},d=SURF.torso.f(s)+GAP+RIM+(extra||0);return {x:j.H.x+(j.S.x-j.H.x)*s+fw.x*d,y:j.H.y+(j.S.y-j.H.y)*s+fw.y*d};},
      path(j,m){const r=(SEG.ua+ARM)*.995;
        if(m.rear){const x=j.S.x,y0=j.S.y+r,y1=j.S.y+ARM*.95;return t=>({x,y:lerp(y0,y1,t)});}
        const T=this.front(j,m.s,m.tbar?9:1.5),x=T.x,y0=j.S.y+Math.sqrt(Math.max(0,r*r-(x-j.S.x)*(x-j.S.x)));
        if(m.tbar){const Lb=175,Pv={x:x-Math.sqrt(Lb*Lb-(y0+3)*(y0+3)),y:-3},at=y=>({x:Pv.x+Math.sqrt(Math.max(0,Lb*Lb-(y-Pv.y)*(y-Pv.y))),y});
          const u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},fw={x:-u.y,y:u.x},F=this.front(j,m.s,9);let y1=y0;
          for(let y=y0;y>y0-90;y-=.25){const p=at(y);y1=y;if((p.x-F.x)*fw.x+(p.y-F.y)*fw.y<=0) break;}   // up the arc until it meets the chest
          const f=t=>at(lerp(y0,y1,t));f.pivot=Pv;return f;}
        return t=>({x,y:lerp(y0,T.y,t)});},
      body(o){const m=this.M[o.mode||"bar"],self=this;
        const mk=(sh,kf)=>{const j=self.legs(sh,kf,m.tb),P=self.path(j,m),W=P(0);j.Wr=W;j.E=ik(j.S,W,SEG.ua,ARM,1).e;return {j,P};};
        const solve=kf=>{let a=-30,b=40;const f=sh=>com(mk(sh,kf).j,m.load).x-MID;let fa=f(a);for(let i=0;i<40;i++){const md=(a+b)/2,fm=f(md);if((fm<0)===(fa<0)){a=md;fa=fm;}else b=md;}return (a+b)/2;};
        let kf=m.kf||25,sh=solve(kf);
        if(m.floor){let lo=5,hi=95;for(let i=0;i<28;i++){kf=(lo+hi)/2;sh=solve(kf);if(mk(sh,kf).P(0).y< -22) lo=kf;else hi=kf;}}   // Pendlay: plates on the floor at the start
        const r=mk(sh,kf);return {sh,kf,j:r.j,P:r.P,m};},
      pose(t,ph,bad,o){o=o||{};const B=this.body(o),m=B.m,tb=bad?m.tb-24*smooth01(t):m.tb,j=this.legs(B.sh,B.kf,tb),W=B.P(t);
        const E=ik(j.S,W,m.rear?SEG.ua*lerp(1,.35,t):SEG.ua,ARM,1).e;return Object.assign(j,{E,Wr:W,tc:bad&&t>.15?BAD:0});},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"bar"],B=this.body(o),W0=B.P(0),W1=B.P(1);let back=ground(-90,100),front="";
        if(o.mode==="smith") back+='<rect x="'+f1(W0.x-24)+'" y="-205" width="3" height="205" fill="var(--fill)"/><rect x="'+f1(W0.x+21)+'" y="-205" width="3" height="205" fill="var(--fill)"/>';
        if(m.tbar){const Pv=B.P.pivot,d={x:j.Wr.x-Pv.x,y:j.Wr.y-Pv.y},k=(-93-j.Wr.x)/d.x;back+=ln(j.Wr,{x:-93,y:j.Wr.y+d.y*k},3,"var(--l3)");front=disc(j.Wr,22);}
        else front=o.prop?PROP[o.prop](j.Wr):m.rear?PROP.db(j.Wr):o.mode==="bag"?PROP.bag(j.Wr):disc(j.Wr,22);
        const pts=[];for(let i=0;i<=10;i++) pts.push(B.P(i/10));
        return {back, front:front+trace(pts,bad?.3:ph<2?.9:.4)};}},
    // One-arm rows. One-arm (dumbbell or kettlebell): the free knee and hand on a flat bench, the other foot on the floor,
    // the back flat and nearly level; three points carry the body, so the centre of mass sits inside them. Kroc: standing,
    // feet staggered, the free hand braced on a bench, a little body English (the torso rises about 12° as the weight
    // comes up). Meadows: a landmine sleeve gripped side-on, staggered stance, the free forearm on the front knee; the bar
    // runs toward the camera, so it shows only as a line to the floor. The weight starts hanging straight under the
    // shoulder and rows up and back toward the hip (the elbow drives back past the body). The mistake jerks the torso up.
    row1:{vb:"-95 -205 200 215", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Lats","Upper Back"], caps:[0,1,2,-1],
      cues:["Row the weight toward your hip.","Squeeze the shoulder blade back.","Lower until the arm hangs straight."], badText:"Don’t jerk the torso up to lift the weight.",
      pose(t,ph,bad,o){o=o||{};const m=o.mode||"onearm",r=(SEG.ua+ARM)*.995;let j;
        if(m==="onearm"){const BT=-46,K2={x:0,y:BT-4*BK.s},H=seg(K2,SEG.thigh,-12),tb=80-(bad?18*smooth01(t):0),S=seg(H,SEG.torso,tb),S0=seg(H,SEG.torso,80);
          const A2={x:K2.x-SEG.shin,y:K2.y+1},toe2={x:A2.x-11,y:A2.y+3},A={x:H.x+10,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,Wr2={x:S0.x+3,y:BT-1.5};
          j={A,K,H,S,tb,K2,A2,toe2,E2:ik(S,Wr2,SEG.ua,SEG.fa,1).e,Wr2,palm2:0,bench:{x0:A2.x-8,x1:Wr2.x+12,y:BT}};}
        else{const A={x:-24*BK.kl,y:-SEG.ankle},A2={x:22*BK.kl,y:-SEG.ankle},toe2={x:A2.x+12,y:A2.y},H={x:-4*BK.kl,y:-82*BK.kl},K=ik(A,H,SEG.shin,SEG.thigh,1).e,K2=ik(H,A2,SEG.thigh,SEG.shin,-1).e;
          const tb0=m==="kroc"?62:55,tb=tb0-(m==="kroc"?12*t:0)-(bad?20*smooth01(t):0),S=seg(H,SEG.torso,tb),S0=seg(H,SEG.torso,tb0);
          j={A,K,H,S,tb,K2,A2,toe2};
          if(m==="kroc"){const Wr2={x:S0.x+12,y:-55};j.E2=ik(S,Wr2,SEG.ua,SEG.fa,1).e;j.Wr2=Wr2;j.palm2=0;j.bench={x0:Wr2.x-16,x1:Wr2.x+16,y:-55};}
          else{const Wr2={x:K2.x+4,y:K2.y-5};j.E2=ik(S,Wr2,SEG.ua,ARM,1).e;j.Wr2=Wr2;}}
        const u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},W0={x:j.S.x,y:j.S.y+r},s1=m==="meadows"?.62:.42,lo=m==="meadows"?8:21,W1={x:j.H.x+(j.S.x-j.H.x)*s1+(-u.y)*lo*BK.s,y:j.H.y+(j.S.y-j.H.y)*s1+u.x*lo*BK.s},C={x:W0.x,y:W1.y};
        const W={x:(1-t)*(1-t)*W0.x+2*(1-t)*t*C.x+t*t*W1.x,y:(1-t)*(1-t)*W0.y+2*(1-t)*t*C.y+t*t*W1.y};
        return Object.assign(j,{E:ik(j.S,W,SEG.ua,ARM,1).e,Wr:W,tc:bad&&t>.15?BAD:0});},
      scene(j,t,ph,bad,o){const m=o.mode||"onearm",pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);let back=ground(-90,100);
        if(j.bench){const b=j.bench;back+='<rect x="'+f1(b.x0)+'" y="'+b.y+'" width="'+f1(b.x1-b.x0)+'" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(b.x0+6)+'" y="'+(b.y+6)+'" width="4" height="'+(-b.y-6)+'" fill="var(--fill)"/><rect x="'+f1(b.x1-10)+'" y="'+(b.y+6)+'" width="4" height="'+(-b.y-6)+'" fill="var(--fill)"/>';}
        let load=m==="meadows"?disc(j.Wr,16):PROP[o.prop||"db"](j.Wr);   // the landmine bar runs toward the camera, so only its plates show
        return {back, front:load+trace(pts,bad?.3:ph<2?.9:.4)};}},
    // Supported rows. Chest-supported: lying face down on a bench inclined 40°, the chest on the pad, feet on the floor
    // behind; the dumbbells hang straight down and row up and back to the lower ribs. Helms: standing, only the chest on
    // the top edge of an incline bench, elbows out about 45° (the upper arm looks a little short). Seal: face down on a
    // high flat bench, legs along it; the bar hangs under the shoulders and rises straight up to the underside of the
    // bench. Machines (seated, chest on a pad): the handles swing on a lever about a fixed pivot, so the hands follow a
    // circle — forward at chest height (iso-lateral), low (low row) or high (high row) to beside the ribs or chest. The
    // body is held by the bench or the pad, so balance is not at stake. The mistake lifts the chest off the pad.
    rowsup:{vb:"-95 -205 200 215", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Lats","Upper Back"], caps:[0,1,2,-1],
      cues:["Pull the elbows back past the body.","Squeeze, chest on the pad.","Lower to straight arms."], badText:"Don’t lift the chest off the pad to finish the pull.",
      // the handles swing on a lever from a pivot above them (iso-lateral, low row) or low in front (high row), clear of the body
      lever(W0,W1,up){const c={x:W1.x-W0.x,y:W1.y-W0.y},L=Math.hypot(c.x,c.y)||1,Rr=Math.max(70,L/2+8),h=Math.sqrt(Rr*Rr-L*L/4);let n={x:-c.y/L,y:c.x/L};if((up&&n.y>0)||(!up&&n.y<0)) n={x:-n.x,y:-n.y};
        const Pv={x:(W0.x+W1.x)/2+n.x*h,y:(W0.y+W1.y)/2+n.y*h},a0=Math.atan2(W0.y-Pv.y,W0.x-Pv.x);let a1=Math.atan2(W1.y-Pv.y,W1.x-Pv.x);if(a1-a0>Math.PI) a1-=2*Math.PI;if(a0-a1>Math.PI) a1+=2*Math.PI;
        const f=t=>{const a=lerp(a0,a1,t);return {x:Pv.x+Rr*Math.cos(a),y:Pv.y+Rr*Math.sin(a)};};f.pivot=Pv;f.R=Rr;return f;},
      pose(t,ph,bad,o){o=o||{};const m=o.mode||"incline",r=(SEG.ua+ARM)*.995,lift=bad?6*smooth01(t):0;let j,W,ua=SEG.ua;
        if(m==="incline"||m==="helms"){let H,S,tb;
          if(m==="incline"){const a=40*R,d={x:Math.cos(a),y:-Math.sin(a)},n={x:-Math.sin(a),y:-Math.cos(a)},off=SURF.torso.f(.6)+GAP+RIM+3+lift,P0={x:0,y:-46};
            H={x:P0.x+n.x*off-d.x*4,y:P0.y+n.y*off-d.y*4};S={x:H.x+d.x*SEG.torso,y:H.y+d.y*SEG.torso};tb=50;}
          else{H={x:0,y:-88*BK.kl-lift};tb=55;S=seg(H,SEG.torso,tb);ua=SEG.ua*lerp(1,.8,t);}
          const Ly=m==="incline"?-SEG.ankle-8*BK.s:-SEG.ankle,A={x:H.x-(m==="incline"?Math.sqrt(Math.pow((SEG.shin+SEG.thigh)*.975,2)-Math.pow(H.y-Ly,2)):8*BK.kl),y:Ly},K=ik(A,H,SEG.shin,SEG.thigh,1).e;j=m==="incline"?{Ak:A,toe:{x:A.x+10*BK.s,y:-3},K,H,S,tb}:{A,K,H,S,tb};
          const u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},W0={x:S.x,y:S.y+r},W1={x:H.x+(S.x-H.x)*.5-u.y*8*BK.s,y:H.y+(S.y-H.y)*.5+u.x*8*BK.s},C={x:W0.x,y:W1.y};
          W={x:(1-t)*(1-t)*W0.x+2*(1-t)*t*C.x+t*t*W1.x,y:(1-t)*(1-t)*W0.y+2*(1-t)*t*C.y+t*t*W1.y};}
        else if(m==="seal"){const pt=-90,ay=pt-(SURF.torso.f(.6)+GAP+RIM)-lift,S={x:24,y:ay},H={x:S.x-SEG.torso,y:ay},ty=pt-(SURF.thigh.f(.5)+GAP+RIM),K={x:H.x-SEG.thigh,y:ty},A={x:K.x-Math.sqrt(SEG.shin*SEG.shin-1),y:ty+1};
          j={Ak:A,toe:{x:A.x-4,y:A.y+13},K,H,S,tb:90};W={x:S.x,y:lerp(S.y+r,pt+10,t)};}
        else{const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=(m==="high"?0:6)-(bad?14*smooth01(t):0),S=seg(H,SEG.torso,tb),S0=seg(H,SEG.torso,m==="high"?0:6);
          j={A,K,H,S,tb};W=this.mpath(H,S0,m)(t);}
        return Object.assign(j,{E:ik(j.S,W,ua,ARM,1).e,Wr:W,tc:bad&&t>.15?BAD:0});},
      mpath(H,S,m){const r=(SEG.ua+ARM)*.995,phi={iso:95,low:125,high:40}[m],s1={iso:.62,low:.42,high:.84}[m],fd={iso:9,low:9,high:14}[m]*BK.s,W0=seg(S,r,phi),u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},W1={x:H.x+(S.x-H.x)*s1-u.y*fd,y:H.y+(S.y-H.y)*s1+u.x*fd};return this.lever(W0,W1,m!=="high");},
      scene(j,t,ph,bad,o){const m=o.mode||"incline";let back=ground(-90,100),front="";const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);
        const post=(x,y)=>'<rect x="'+f1(x-2)+'" y="'+f1(y)+'" width="4" height="'+f1(-y)+'" fill="var(--fill)"/>';
        if(m==="incline"){const a=40*R,d={x:Math.cos(a),y:-Math.sin(a)},nn={x:Math.sin(a),y:Math.cos(a)},P0={x:0,y:-46},q=(l,k)=>f1(P0.x+d.x*l+nn.x*k)+','+f1(P0.y+d.y*l+nn.y*k);
          back+='<polygon points="'+q(-6,0)+' '+q(66,0)+' '+q(66,6)+' '+q(-6,6)+'" fill="var(--fill)"/>'+post(P0.x+4,P0.y+4)+post(P0.x+d.x*50+4,P0.y+d.y*50+4);}
        else if(m==="helms"){const j0=this.pose(0,0,false,o),u={x:(j0.S.x-j0.H.x)/SEG.torso,y:(j0.S.y-j0.H.y)/SEG.torso},fw={x:-u.y,y:u.x},d=SURF.torso.f(.82)+GAP+RIM,C={x:j0.H.x+(j0.S.x-j0.H.x)*.82+fw.x*d,y:j0.H.y+(j0.S.y-j0.H.y)*.82+fw.y*d};
          const a=40*R,dd={x:Math.cos(a),y:Math.sin(a)},q=(l,k)=>f1(C.x+dd.x*l+dd.y*k)+','+f1(C.y+dd.y*l-dd.x*k);
          back+='<polygon points="'+q(0,0)+' '+q(56,0)+' '+q(56,-6)+' '+q(0,-6)+'" fill="var(--fill)"/>'+post(C.x+dd.x*40,C.y+dd.y*40+3);}
        else if(m==="seal"){const x0=j.Ak.x-6,x1=j.S.x+4;back+='<rect x="'+f1(x0)+'" y="-90" width="'+f1(x1-x0)+'" height="6" rx="3" fill="var(--fill)"/>'+post(x0+12,-84)+post(x1-10,-84);}
        else{const H={x:0,y:-42-15*BK.s},S0=seg(H,SEG.torso,m==="high"?0:6),P=this.mpath(H,S0,m),Pv=P.pivot,u={x:(S0.x-H.x)/SEG.torso,y:(S0.y-H.y)/SEG.torso},fw={x:-u.y,y:u.x};
          const cp=s=>{const d=SURF.torso.f(s)+GAP+RIM;return {x:H.x+(S0.x-H.x)*s+fw.x*(d+1),y:H.y+(S0.y-H.y)*s+fw.y*(d+1)};},a=cp(.5),b=cp(.95);
          back+='<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/>'+post(2,-36)+ln(a,b,7,"var(--fill)")+ln({x:(a.x+b.x)/2+5,y:(a.y+b.y)/2},{x:Pv.x,y:(a.y+b.y)/2},3,"var(--fill)")
            +post(Pv.x,Pv.y)+'<circle cx="'+f1(Pv.x)+'" cy="'+f1(Pv.y)+'" r="4" fill="var(--l3)"/>';
          back+=ln(Pv,j.Wr,4,"var(--l3)");front=PROP.handle(j.Wr);   // the lever is beside the body, so it is drawn behind it
          return {back, front:front+trace(pts,ph<2?.9:.4)};}
        front=m==="seal"?disc(j.Wr,22):PROP[o.prop||"db"](j.Wr);
        return {back, front:front+trace(pts,bad?.3:ph<2?.9:.4)};}},
    // Inverted rows, face up under a bar at hip height (or a table edge), heels on the floor: the body is one straight
    // line pivoting on the heels, the hands fixed on the bar over the upper belly, arms straight at the bottom; it rises
    // until the chest meets the bar. Two supports (heels and hands) carry it, so the centre of mass lies between them. Towel row: a towel looped
    // round a door handle, the body leaning back from the heels and pulling itself toward the door; the towel stays taut
    // in line with the forearms. The mistake lets the hips sag.
    invrow:{vb:"-202 -150 234 156", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Lats","Upper Back"], caps:[0,1,2,-1],
      cues:["Pull the chest to the bar, body straight.","Squeeze the shoulder blades.","Lower to straight arms."], badText:"Don’t let the hips sag; keep the body straight.",
      geom(o){const A={x:0,y:-SEG.ankle},L=SEG.shin+SEG.thigh+SEG.torso,r=(SEG.ua+ARM)*.995,at=th=>{const c={x:-Math.cos(th),y:-Math.sin(th)};return {c,K:{x:A.x+c.x*SEG.shin,y:A.y+c.y*SEG.shin},H:{x:A.x+c.x*(SEG.shin+SEG.thigh),y:A.y+c.y*(SEG.shin+SEG.thigh)},S:{x:A.x+c.x*L,y:A.y+c.y*L}};};
        if(o.towel){const T=30,th0=45*R,S0=at(th0).S,an={x:S0.x+Math.sqrt(Math.max(0,(r+T)*(r+T)-(S0.y+112)*(S0.y+112))),y:-112};let lo=th0,hi=85*R;
          for(let i=0;i<40;i++){const md=(lo+hi)/2,d=Math.hypot(at(md).S.x-an.x,at(md).S.y-an.y);if(d>T+31) lo=md;else hi=md;}return {A,at,th0,th1:(lo+hi)/2,an,T};}
        // the bar over the upper belly at the bottom (on a body pivoting on the heels the contact travels about 20 cm up
        // the trunk, so it lands on the chest at the top), arms straight (so the centre of mass sits between heels and hands);
        // the body then rises until the chest meets the bar, the contact moving up the chest as it pivots on the heels
        const cp=(th,sv)=>{const p=at(th),u=p.c,fw={x:-u.y,y:u.x},d=SURF.torso.f(sv)+GAP+RIM;return {x:p.H.x+(p.S.x-p.H.x)*sv+fw.x*d,y:p.H.y+(p.S.y-p.H.y)*sv+fw.y*d,fw,u};};
        let lo=1*R,hi=70*R;for(let i=0;i<40;i++){const md=(lo+hi)/2,S=at(md).S,gx=cp(md,.46).x;if(Math.hypot(S.x-gx,S.y+100)>r) lo=md;else hi=md;}
        const th0=(lo+hi)/2,G={x:cp(th0,.46).x,y:-100};
        const h=th=>{let best=1e9,g=0;for(let sv=.5;sv<=.98;sv+=.01){const c=cp(th,sv),dx=G.x-c.x,dy=G.y-c.y,al=Math.abs(dx*c.u.x+dy*c.u.y);if(al<best){best=al;g=dx*c.fw.x+dy*c.fw.y;}}return g;};   // the bar's height above the chest point it is over
        lo=th0;hi=85*R;for(let i=0;i<40;i++){const md=(lo+hi)/2;if(h(md)>1.5) lo=md;else hi=md;}return {A,at,th0,th1:(lo+hi)/2,G};},
      pose(t,ph,bad,o){o=o||{};const g=this.geom(o),th=lerp(g.th0,g.th1,t),p=g.at(th);let H=p.H,K=p.K;
        if(bad){const sag=9*smooth01(.3+.7*t),fw={x:Math.sin(th),y:-Math.cos(th)};H={x:H.x-fw.x*sag,y:H.y-fw.y*sag};K={x:K.x-fw.x*sag*.5,y:K.y-fw.y*sag*.5};}   // the hips drop away from the chest
        const S=p.S,tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,toe={x:g.A.x+13*Math.sin(th)*.9+5,y:g.A.y-13*Math.cos(th)};
        const W=o.towel?{x:g.an.x+(S.x-g.an.x)*g.T/Math.hypot(S.x-g.an.x,S.y-g.an.y),y:g.an.y+(S.y-g.an.y)*g.T/Math.hypot(S.x-g.an.x,S.y-g.an.y)}:g.G;
        return {Ak:g.A,toe,K,H,S,tb,E:ik(S,W,SEG.ua,ARM,1).e,Wr:W,tc:bad?BAD:0,line:[g.A,S]};},
      scene(j,t,ph,bad,o){const g=this.geom(o);let back=ground(o.towel?-130:-165,o.towel?35:30);
        if(o.towel){const an=g.an;back+='<rect x="'+f1(an.x+3)+'" y="-212" width="5" height="212" fill="var(--fill)"/><rect x="'+f1(an.x-1)+'" y="'+f1(an.y-2)+'" width="6" height="4" rx="2" fill="var(--l3)"/>';
          return {back, front:ln(an,j.Wr,3,"var(--accent)")+dash(j.line[0],j.line[1],bad?.95:.4,bad?BAD:GUIDE)};}
        const G=g.G;back+='<rect x="'+f1(G.x+6)+'" y="'+f1(G.y-8)+'" width="5" height="'+f1(-G.y+8)+'" fill="var(--fill)"/>';
        return {back, front:'<circle cx="'+f1(G.x)+'" cy="'+f1(G.y)+'" r="2.8" fill="url(#figGear)"/>'+dash(j.line[0],j.line[1],bad?.95:.4,bad?BAD:GUIDE)};}},
    // Standing and kneeling cable or band pulls. The pull at the hands tips the body toward the anchor, so the lifter
    // leans back from the ankles (or the knees) until the floor's centre of pressure — gravity and the pull together —
    // sits on mid-foot (kneeling: between knees and toes); the body then holds still through the rep. Face pull: a rope
    // at face height, pulled toward the eyes, the hands finishing beside the ears with the upper arms out to the sides
    // (short from the side). Band row: a band anchored at waist height, rowed to the ribs; its pull grows as it stretches.
    // Kneeling high row: a high pulley, pulled down and back to the upper chest, the handle finishing against the front of
    // the chest about 20 cm below the shoulder (finished on the trunk's line 10 cm below it, the hand sat closer to the
    // shoulder than a folded arm reaches, and the 3D elbow chattered between frames). Cables stay taut and the stack rises exactly
    // as far as the handle moves away from the pulley. The mistake leans further back to pull.
    cablestand:{vb:"-95 -230 225 236", tempo:[1,.6,1.6,.6], glow:t=>1-t, stretch:["Rear Delts","Upper Back"], caps:[0,1,2,-1],
      cues:["Pull toward you, chest tall.","Squeeze the shoulder blades.","Let the arms reach forward again."], badText:"Don’t lean back to pull the weight.",
      M:{face:{f:.12,stack:1},band:{f:.05,band:1},kneel:{f:.15,stack:1,kneel:1}},
      build(m,lam,o){const mode=o.mode||"face";
        if(m.kneel){const K={x:0,y:-5*BK.s},Ak={x:-SEG.shin,y:-5*BK.s},toe={x:Ak.x-12,y:Ak.y+3},H=seg(K,SEG.thigh,-lam*.5),tb=-lam,S=seg(H,SEG.torso,tb);return {K,Ak,toe,H,S,tb};}
        const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam+3),H=seg(K,SEG.thigh,-lam-3),tb=-lam,S=seg(H,SEG.torso,tb);return {A,K,H,S,tb};},
      anchor(o){const mode=o.mode||"face",top=-SEG.ankle-SEG.shin-SEG.thigh-SEG.torso;return mode==="face"?{x:95,y:top-16*BK.s}:mode==="band"?{x:85,y:-100}:{x:60,y:-205};},
      hands(j,o,t){const mode=o.mode||"face",P=this.anchor(o),r=(SEG.ua+ARM)*.995,d={x:P.x-j.S.x,y:P.y-j.S.y},l=Math.hypot(d.x,d.y)||1,W0={x:j.S.x+d.x/l*r,y:j.S.y+d.y/l*r};
        const u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},ax=s=>({x:j.H.x+(j.S.x-j.H.x)*s-u.y*2,y:j.H.y+(j.S.y-j.H.y)*s+u.x*2});
        const W1=mode==="face"?{x:j.S.x-2*BK.s,y:j.S.y-22*BK.s}:mode==="band"?ax(.55):(f=>({x:j.H.x+(j.S.x-j.H.x)*.62-u.y*f,y:j.H.y+(j.S.y-j.H.y)*.62+u.x*f}))(SURF.torso.f(.62)+GAP);return {x:lerp(W0.x,W1.x,t),y:lerp(W0.y,W1.y,t),W0};},
      force(m,o){const self=this;return j=>{const P=self.anchor(o),W=j.Wr,W0=j.W0||W,d={x:P.x-W.x,y:P.y-W.y},l=Math.hypot(d.x,d.y)||1,st=Math.max(0,l-Math.hypot(P.x-W0.x,P.y-W0.y)),f=m.band?m.f+.0022*st:m.f;
        return {x:d.x/l*f,y:d.y/l*f,at:W};};},
      lean(o){const m=this.M[o.mode||"face"],self=this,build=lam=>{const j=self.build(m,lam,o),h=self.hands(j,o,.6);j.Wr={x:h.x,y:h.y};j.W0=h.W0;j.E=j.S;return j;};
        return balanceF(build,m.kneel?-10:MID,-12,35,0,this.force(m,o));},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"face"],lam=this.lean(o)+(bad?16*smooth01(t):0),j=this.build(m,lam,o),h=this.hands(j,o,t),face=(o.mode||"face")==="face";
        const W={x:h.x,y:h.y},E=ik(j.S,W,face?SEG.ua*lerp(1,.35,t):SEG.ua,face?ARM*lerp(1,.8,t):ARM,face?-1:1).e;return Object.assign(j,{E,Wr:W,W0:h.W0,tc:bad&&t>.15?BAD:0});},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"face"],P=this.anchor(o),j0=this.pose(0,0,bad,o);let back=ground(-90,128);
        if(m.stack) back+=stack(P.x+8,P,j.Wr,j0.Wr)+'<rect x="'+f1(P.x+3)+'" y="-228" width="4" height="228" fill="var(--fill)"/><circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>';
        else back+='<rect x="'+f1(P.x+2)+'" y="-140" width="5" height="140" fill="var(--fill)"/>';
        return {back:back+ln(j.Wr,P,m.band?3:2,m.band?"var(--accent)":"var(--l3)"), front:PROP.handle(j.Wr)};}},
    // Upright row, standing. The bar starts hanging at arm's length in front of the thighs and rises in a vertical line
    // close to the body to the lower chest; the elbows lead, out to the sides and up to about shoulder height, so the upper
    // arm and the forearm both look short from the side and the elbow sits above the bar. The lifter leans back a touch so the centre of mass
    // of body and bar stays over mid-foot; with a cable from a floor pulley in front, the pull counts in that balance. The
    // mistake pulls the bar up to the chin with the elbows above the shoulders.
    upright:{vb:"-95 -205 225 215", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Side Delts"], caps:[0,1,2,-1],
      cues:["Lead with the elbows, the bar close.","Stop at the lower chest.","Lower with control."], badText:"Don’t pull the bar to the chin with the elbows above the shoulders.",
      build(lam){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam+2),H=seg(K,SEG.thigh,-lam-2),tb=-lam,S=seg(H,SEG.torso,tb);return {A,K,H,S,tb};},
      path(j,bad){const r=(SEG.ua+ARM)*.995,u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},fw={x:-u.y,y:u.x},fr=s=>{const d=SURF.torso.f(s)+GAP+RIM;return {x:j.H.x+(j.S.x-j.H.x)*s+fw.x*d,y:j.H.y+(j.S.y-j.H.y)*s+fw.y*d};};
        let x=-1e9;for(let s=.12;s<=.86;s+=.04) x=Math.max(x,fr(s).x);const tu={x:(j.H.x-j.K.x)/SEG.thigh,y:(j.H.y-j.K.y)/SEG.thigh},tf={x:-tu.y,y:tu.x};
        for(let s=.5;s<=1;s+=.1) x=Math.max(x,j.K.x+(j.H.x-j.K.x)*s+tf.x*(SURF.thigh.f(s)+GAP+RIM));x+=2.5;
        const y0=j.S.y+Math.sqrt(Math.max(0,r*r-(x-j.S.x)*(x-j.S.x))),y1=bad?fr(.98).y-6:fr(.8).y;return t=>({x,y:lerp(y0,y1,t)});},
      lean(o){const self=this,build=lam=>{const j=self.build(lam),W=self.path(j,false)(.5);j.Wr=W;j.E=j.S;return j;};
        if(!o.cable) return balanceF(build,MID,-10,20,.3,j=>({x:0,y:0,at:j.Wr}));
        return balanceF(build,MID,-10,25,0,j=>{const P={x:j.Wr.x+28,y:-8},d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y);return {x:d.x/l*.3,y:d.y/l*.3,at:j.Wr};});},
      pose(t,ph,bad,o){o=o||{};const j=this.build(this.lean(o)),W=this.path(j,bad)(t),E=ik(j.S,W,SEG.ua*lerp(1,bad?.32:.42,t),ARM*lerp(1,.45,t),-1).e;return Object.assign(j,{E,Wr:W,uc:bad&&t>.5?BAD:0});},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);let back=ground(-90,128),front;
        if(o.cable){const P={x:pts[0].x+28,y:-8};back+=stack(P.x+10,P,j.Wr,pts[0])+'<circle cx="'+f1(P.x)+'" cy="-8" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else front=disc(j.Wr,16);
        return {back, front:front+dash({x:pts[0].x,y:pts[0].y+4},{x:pts[0].x,y:pts[10].y-4},ph<2?.8:.35)};}},
    // Pullovers: the arms stay long (a slight, fixed bend) and sweep an arc about the shoulder, so the lats work through a
    // long range. Dumbbell: lying along a flat bench, the weight held over the chest, lowered behind the head until the
    // arms are a little below the bench and brought back over the chest; it never passes near the face. Machine: seated,
    // elbows on pads that turn about the shoulder, from overhead to the front of the body. Straight-arm pulldown:
    // standing, hips hinged about 30°, a bar on a high pulley swept from head height down to the thighs; the cable's pull
    // counts in the balance, so the body leans in a little as the pull's direction turns. The mistake bends the elbows, turning it into a press or a pulldown.
    pullover:{vb:"-104 -205 210 211", tempo:[1.6,.5,1.2,.6], glow:t=>t, stretch:["Lats"], caps:[0,1,2,-1],
      cues:["Arms long, sweep through the arc.","Feel the lats at the end.","Return slowly, arms still long."], badText:"Don’t bend the elbows to turn it into a press.",
      // straight-arm pulldown: where the pulley is, and how far the shins lean: a little forward as the arms pass level, where the
      // cable takes the most weight off the front of the foot. The pressure stays on the foot and the hands clear of the machine
      // (solved anew at every moment for pressure over mid-foot, the body jumped between two stances and swung 30° to and fro)
      straightBody(t){return {P:{x:100*BK.s,y:-215},sh:thru([0,.45,1],[-4,2,0],t==null?.5:t)};},
      pose(t,ph,bad,o){o=o||{};const m=o.mode||"db",r=(SEG.ua+ARM)*.95;
        if(m==="db"){const b=FAM.bench.pose(0,0,false,{}),ph_=lerp(0,-100,t)*R,W={x:b.S.x+r*Math.sin(ph_),y:b.S.y-r*Math.cos(ph_)},E=ik(b.S,W,SEG.ua,ARM*(bad?.8:1),-1).e;
          return {A:b.A,K:b.K,H:b.H,S:b.S,tb:b.tb,E,Wr:W,uc:bad&&t>.3?BAD:0};}
        if(m==="machine"){const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=-6,S=seg(H,SEG.torso,tb),al=lerp(-20,124,t),E=seg(S,SEG.ua,al),W=seg(E,ARM*.95,al+(bad?70:25));
          return {A,K,H,S,tb,E,Wr:W,uc:bad&&t>.3?BAD:0};}
        const B=this.straightBody(t),A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,B.sh),H=seg(K,SEG.thigh,B.sh-15),tb=30,S=seg(H,SEG.torso,tb),a=lerp(55,180,t);
        if(bad){const W=seg(S,(SEG.ua+ARM)*lerp(.97,.7,Math.sin(Math.PI*t)),a);return {A,K,H,S,tb,E:ik(S,W,SEG.ua,ARM,1).e,Wr:W,uc:BAD};}
        const W=seg(S,(SEG.ua+ARM)*.995,a);return {A,K,H,S,tb,E:seg(S,SEG.ua,a),Wr:W};},
      scene(j,t,ph,bad,o){const m=o.mode||"db",pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);
        if(m==="db") return {back:ground(-100,80)+'<rect x="-74" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="8" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="-92" y="-44" width="114" height="6" rx="3" fill="var(--fill)"/>',
          front:trace(pts,ph<2?.9:.4)+PROP.db(j.Wr)};
        if(m==="machine"){const S=j.S;return {back:ground(-70,90)+'<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/>'
          +'<rect x="'+f1(S.x-14)+'" y="'+f1(S.y-8)+'" width="5" height="'+f1(-S.y+8)+'" fill="var(--fill)"/><circle cx="'+f1(S.x-6)+'" cy="'+f1(S.y)+'" r="4" fill="var(--l3)"/>',
          front:ln({x:S.x-6,y:S.y},j.E,4,"var(--l3)")+'<circle cx="'+f1(j.E.x)+'" cy="'+f1(j.E.y)+'" r="4.5" fill="url(#figGear)"/>'+trace(pts,ph<2?.9:.4)};}
        const P=this.straightBody().P,w0=this.pose(0,0,false,o).Wr;
        return {back:ground(-90,143)+stack(P.x+8,P,j.Wr,w0)+'<rect x="'+f1(P.x+3)+'" y="-228" width="4" height="228" fill="var(--fill)"/><circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)"),
          front:trace(pts,ph<2?.9:.4)+'<circle cx="'+f1(j.Wr.x)+'" cy="'+f1(j.Wr.y)+'" r="2.6" fill="url(#figGear)"/>'};}},
    // ===== batch C1: triceps, front raises and shrugs (movements in the side view's plane). Every rule here is checked
    // per frame in the tests. =====
    // Pushdowns, standing at a high pulley. Assessed: knees soft, hips hinged about 12°, the upper arms hang by the sides
    // and stay still; only the elbows move, from the forearm a little above level to a full lockout by the thighs (the
    // rope ends pulled a little back past the thighs). The cable pulls the hands up and forward, so the lean is solved
    // with that pull counted until the floor's centre of pressure sits on mid-foot. The cable stays taut and the stack
    // rises exactly as far as the handle moves away from the pulley. The mistake lets the elbows drift forward and pushes
    // with the shoulders.
    pushdown:{vb:"-95 -230 225 236", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Triceps"], caps:[0,1,2,-1],
      cues:["Elbows pinned at your sides.","Lock out and squeeze.","Let the forearms rise to just above level."], badText:"Don’t let the elbows drift forward to push with the shoulders.",
      M:{bar:{f:.25,a0:72},rope:{f:.25,a0:72,a1:181},single:{f:.14,a0:66},rev:{f:.18,a0:72}},
      P:{x:58,y:-212},
      body(lam){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,lam+8),H=seg(K,SEG.thigh,lam-8),tb=lam+12,S=seg(H,SEG.torso,tb);return {A,K,H,S,tb};},
      arm(j,m,t,bad){const ua=bad?lerp(148,176,t):176,E=seg(j.S,SEG.ua,ua),W=seg(E,ARM,lerp(bad?40:m.a0,m.a1||176,t));return {E,W};},
      force(m){const P=this.P;return j=>{const d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*m.f,y:d.y/l*m.f,at:j.Wr};};},
      // the pull's moment changes as the hands travel, so the lean centres the rep's two ends on mid-foot
      lean(m){if(m.lam!=null) return m.lam;const self=this,F=this.force(m),c=(lam,t)=>{const j=self.body(lam),a=self.arm(j,m,t,false);j.E=a.E;j.Wr=a.W;return cop(j,0,F(j));};
        let a=-10,b=30;const e=l=>(c(l,0)+c(l,1))/2-MID,fa=e(a);for(let i=0;i<40;i++){const md=(a+b)/2;if((e(md)<0)===(fa<0)) a=md;else b=md;}return m.lam=(a+b)/2;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"bar"],j=this.body(this.lean(m)),a=this.arm(j,m,t,bad);return Object.assign(j,{E:a.E,Wr:a.W,uc:bad?BAD:0});},
      scene(j,t,ph,bad,o){const m=o.mode||"bar",P=this.P,W0=this.pose(0,0,bad,o).Wr,pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);
        const back=ground(-90,128)+stack(P.x+8,P,j.Wr,W0)+'<rect x="'+f1(P.x+3)+'" y="-228" width="4" height="228" fill="var(--fill)"/><circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");
        const grip=m==="rope"?ln(j.Wr,{x:j.Wr.x-1,y:j.Wr.y+7},3.4,"var(--l3)"):PROP.handle(j.Wr);
        return {back:back+(bad?"":trace(pts,ph<2?.6:.3)), front:grip};}},
    // Overhead triceps extensions. Seated (one dumbbell in both hands): upright on a flat bench, the upper arms pointing
    // up beside the head and staying there; the elbows bend until the weight sits behind the head, clear of it, then
    // straighten overhead. Rope: facing away from a low pulley in a split stance, leaning forward with the upper arms
    // beside the head along the trunk's line; the rope starts behind the head and the arms straighten forward and up.
    // The cable pulls the hands back and down, so the lean is solved with that pull counted until the centre of pressure
    // sits between the feet; the cable runs over the upper back, clear of it, and the stack rises as the hands move away
    // from the pulley. The mistake lets the elbows drift forward as the weight comes down.
    ohext:{vb:"-95 -260 200 266", tempo:[1.6,.5,1.2,.6], glow:t=>t, stretch:["Triceps"], caps:[0,1,2,-1],
      cues:["Elbows up beside the head.","Feel the stretch behind the head.","Press to a full lockout."], badText:"Don’t let the elbows drift forward as the weight comes down.",
      P:{x:-80,y:-118},
      arm(S,a,t,bad){const ua=a+(bad?34*t:0),E=seg(S,SEG.ua,ua),W=seg(E,ARM,ua-140*t);return {E,W};},
      rope(tb){const A={x:24*BK.kl,y:-SEG.ankle},A2={x:-26*BK.kl,y:-SEG.ankle},H={x:0,y:-84*BK.kl},S=seg(H,SEG.torso,tb);
        return {A,K:ik(A,H,SEG.shin,SEG.thigh,1).e,K2:ik(H,A2,SEG.thigh,SEG.shin,-1).e,A2,toe2:{x:A2.x+12,y:A2.y},H,S,tb};},
      force(){const P=this.P;return j=>{const d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*.15,y:d.y/l*.15,at:j.Wr};};},
      base(){return [-26*BK.kl-SEG.heel,24*BK.kl+SEG.toe];},
      lean(){return 32;},
      pose(t,ph,bad,o){o=o||{};
        if(o.mode==="rope"){const tb=this.lean(),j=this.rope(tb),a=this.arm(j.S,tb+12,t,bad);return Object.assign(j,{E:a.E,Wr:a.W,uc:bad&&t>.2?BAD:0});}
        const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=-3,S=seg(H,SEG.torso,tb),a=this.arm(S,6,t,bad);
        return {A,K,H,S,tb,E:a.E,Wr:a.W,uc:bad&&t>.2?BAD:0};},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);
        if(o.mode==="rope"){const P=this.P,W0=this.pose(1,0,bad,o).Wr;   // the stack rests where the hands are nearest the pulley, behind the head
          return {back:ground(-112,112)+stack(P.x-26,P,j.Wr,W0)+'<rect x="'+f1(P.x-7)+'" y="-228" width="4" height="228" fill="var(--fill)"/><circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)"),
            front:ln(j.Wr,{x:j.Wr.x+1,y:j.Wr.y+7},3.4,"var(--l3)")+(bad?"":trace(pts,ph<2?.6:.3))};}
        return {back:ground(-70,80)+'<rect x="-16" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-14" y="-40" width="4" height="40" fill="var(--fill)"/>', front:PROP.db(j.Wr)+(bad?"":trace(pts,ph<2?.6:.3))};}},
    // Lying triceps extensions on a flat bench, head to the left (the bench press's setup). Skull crusher (EZ bar) and
    // lying dumbbell extension: the upper arms tip slightly back past vertical toward the head and stay there; the elbows
    // bend until the bar is just past the top of the head (the dumbbells lower beside it), always clear of the face, then
    // straighten. JM press: a close grip; the bar comes down in a straight line from over the shoulders toward the chin
    // while the elbows travel toward the feet, stopping a few centimetres short of the throat. The lifter rests on the
    // bench, so balance is not at stake. The mistake lets the upper arms swing (the JM press: the bar drops toward the face).
    lyingext:{vb:"-140 -180 210 186", tempo:[1.6,.5,1.2,.6], glow:t=>t, stretch:["Triceps"], caps:[0,1,2,-1],
      cues:["Upper arms tipped slightly back, still.","Lower the weight past the top of the head.","Straighten the elbows fully."], badText:"Don’t let the upper arms swing; only the elbows move.",
      // Tate press: dumbbells over the chest, the elbows flared out to the sides (the upper arms look short from the side)
      // and still; the forearms tip in toward the chest until the dumbbells touch it, then press back up.
      M:{bar:{ua:-10,fa:-95,prop:"curlbar"},db:{ua:-15,fa:-115,prop:"db"},jm:{jm:1,prop:"curlbar"},tate:{tate:1,prop:"db"}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"bar"],b=FAM.bench.pose(0,0,false,{}),S=b.S,j={A:b.A,K:b.K,H:b.H,S,tb:b.tb};
        if(m.tate){const a=bad?lerp(6,40,t):6,E=seg(S,SEG.ua*.78,a),W=seg(E,ARM*.86,lerp(a,96,t));return Object.assign(j,{E,Wr:W,uc:bad&&t>.2?BAD:0});}
        if(m.jm){const B0={x:S.x+2*BK.s,y:S.y-(SEG.ua+ARM)*.995},B1=bad?{x:S.x-15*BK.s,y:S.y-9*BK.s}:{x:S.x-3*BK.s,y:S.y-24*BK.s},W={x:lerp(B0.x,B1.x,t),y:lerp(B0.y,B1.y,t)};
          const e1=ik(S,W,SEG.ua,ARM,1).e,e2=ik(S,W,SEG.ua,ARM,-1).e;return Object.assign(j,{E:e1.x>e2.x?e1:e2,Wr:W,uc:bad&&t>.3?BAD:0});}   // the elbows toward the feet
        const a=bad?m.ua+40*t:m.ua,E=seg(S,SEG.ua,a),W=seg(E,ARM,a+(m.fa-m.ua)*t);return Object.assign(j,{E,Wr:W,uc:bad&&t>.2?BAD:0});},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"bar"],pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);
        return {back:ground(-130,80)+'<rect x="-74" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="8" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="-92" y="-44" width="114" height="6" rx="3" fill="var(--fill)"/>',
          front:(bad?"":trace(pts,ph<2?.7:.35))+(m.jm?disc(j.Wr,12):PROP[m.prop](j.Wr))};}},
    // Triceps kickbacks. Dumbbell: one knee and hand on a flat bench (the one-arm row's three-point base), the upper arm
    // held level with the floor along the body; the forearm hangs straight down at the start and swings back until the
    // arm is straight. Cable: standing, hinged forward about 60° with soft knees, a low pulley in front; the cable pulls the
    // hand forward and down, so the lean is solved with that pull counted, and the stack rises as the hand moves away. The
    // mistake lets the upper arm drop and swing the weight.
    kickback:{vb:"-95 -205 210 215", tempo:[1,.6,1.6,.6], glow:t=>1-t, stretch:["Triceps"], caps:[0,1,2,-1],
      cues:["Upper arm level and still.","Straighten the arm fully behind you.","Let the forearm hang again."], badText:"Don’t let the upper arm drop and swing the weight.",
      P:{x:62,y:-8},
      arm(S,t,bad){const ua=bad?lerp(215,268,t):268,E=seg(S,SEG.ua,ua),W=seg(E,ARM,lerp(180,ua,t));return {E,W};},
      cbody(sh){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,sh),H=seg(K,SEG.thigh,sh-22),tb=60,S=seg(H,SEG.torso,tb);return {A,K,H,S,tb};},
      force(){const P=this.P;return j=>{const d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*.08,y:d.y/l*.08,at:j.Wr};};},
      lean(){const self=this,build=sh=>{const j=self.cbody(sh),a=self.arm(j.S,.5,false);j.E=a.E;j.Wr=a.W;return j;};return balanceF(build,MID,-30,40,0,this.force());},
      pose(t,ph,bad,o){o=o||{};let j;
        if(o.mode==="cable") j=this.cbody(this.lean());
        else{const r=FAM.row1.pose(0,0,false,{mode:"onearm"});j={A:r.A,K:r.K,H:r.H,S:r.S,tb:r.tb,K2:r.K2,A2:r.A2,toe2:r.toe2,E2:r.E2,Wr2:r.Wr2,palm2:r.palm2,bench:r.bench};}
        const a=this.arm(j.S,t,bad);return Object.assign(j,{E:a.E,Wr:a.W,uc:bad&&t>.2?BAD:0});},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);let back=ground(-90,110),front;
        if(j.bench){const b=j.bench;back+='<rect x="'+f1(b.x0)+'" y="'+b.y+'" width="'+f1(b.x1-b.x0)+'" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(b.x0+6)+'" y="'+(b.y+6)+'" width="4" height="'+(-b.y-6)+'" fill="var(--fill)"/><rect x="'+f1(b.x1-10)+'" y="'+(b.y+6)+'" width="4" height="'+(-b.y-6)+'" fill="var(--fill)"/>';}
        if(o.mode==="cable"){const P=this.P,W0=this.pose(0,0,bad,o).Wr;back+=stack(P.x+10,P,j.Wr,W0)+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else front=PROP.db(j.Wr);
        return {back:back+(bad?"":trace(pts,ph<2?.6:.3)), front};}},
    // Bench and chair dips: the hands grip the front edge of a bench behind the hips, the trunk upright. Assessed: the
    // shoulders travel straight down just in front of the hands while the elbows bend back, to 90° (the upper arm then
    // about 25° below level, as the shoulders stay close to the bench), the hips sliding down clear of the bench's edge. Bench dip: legs long, heels on the floor; chair
    // dips: knees bent, feet flat. Hands and feet carry the body, so its centre of mass lies between them in every frame.
    // The mistake sinks much deeper, the shoulders dropping far below the elbows.
    benchdip:{vb:"-70 -172 210 178", tempo:[1.4,.4,1.2,.6], glow:t=>t, stretch:["Chest","Front Delts"], caps:[0,1,2,-1],
      cues:["Shoulders down, chest up.","Lower until the upper arms are about level.","Press back to straight arms."], badText:"Don’t sink so deep that the shoulders drop below the elbows.",
      W:{x:4,y:-49},
      at(t,bad){const W=this.W,dx=13*BK.s,ang=lerp(178,bad?35:90,t)*R,d=Math.sqrt(SEG.ua*SEG.ua+ARM*ARM-2*SEG.ua*ARM*Math.cos(ang)),S={x:W.x+dx,y:W.y-Math.sqrt(Math.max(0,d*d-dx*dx))};
        const e1=ik(S,W,SEG.ua,ARM,1).e,e2=ik(S,W,SEG.ua,ARM,-1).e,tb=-6,u={x:Math.sin(tb*R),y:-Math.cos(tb*R)};return {S,E:e1.x<e2.x?e1:e2,Wr:W,tb,H:{x:S.x-u.x*SEG.torso,y:S.y-u.y*SEG.torso}};},   // the elbows bend back
      pose(t,ph,bad,o){o=o||{};const p=this.at(t,bad),top=this.at(0,false),j={S:p.S,E:p.E,Wr:p.Wr,H:p.H,tb:p.tb,uc:bad&&t>.6?BAD:0};
        if(o.chair){const A={x:top.H.x+44*BK.kl,y:-SEG.ankle},k1=ik(A,p.H,SEG.shin,SEG.thigh,1).e,k2=ik(A,p.H,SEG.shin,SEG.thigh,-1).e;return Object.assign(j,{A,K:k1.y<k2.y?k1:k2});}
        const dy=top.H.y+SEG.ankle,Ak={x:top.H.x+Math.sqrt(Math.pow((SEG.shin+SEG.thigh)*.985,2)-dy*dy),y:-SEG.ankle},k1=ik(Ak,p.H,SEG.shin,SEG.thigh,1).e,k2=ik(Ak,p.H,SEG.shin,SEG.thigh,-1).e;
        return Object.assign(j,{Ak,toe:{x:Ak.x+6,y:Ak.y-12},K:k1.y<k2.y?k1:k2});},
      scene(j,t,ph,bad,o){const W=this.W,x1=W.x+2;
        return {back:ground(-66,o.chair?80:126)+'<rect x="-56" y="-47" width="'+f1(x1+56)+'" height="6" rx="3" fill="var(--fill)"/><rect x="-50" y="-41" width="4" height="41" fill="var(--fill)"/><rect x="'+f1(x1-10)+'" y="-41" width="4" height="41" fill="var(--fill)"/>',
          front:dash({x:j.E.x-10,y:j.E.y},{x:j.S.x+16,y:j.E.y},t>.6?(bad?.95:.8):.25,bad?BAD:GUIDE)};}},
    // Machine dip, seated: the back on an upright pad, the handles beside the body on a lever pivoting in front, so they
    // follow its circle from beside the lower ribs (elbows bent about 90°, pointing back) down to straight arms beside the
    // hips. The seat carries the body, so balance is not at stake. The mistake leans forward and lets the shoulders roll in.
    mdip:{vb:"-70 -205 200 211", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Chest","Triceps"], caps:[0,1,2,-1],
      cues:["Shoulders down, chest up.","Press to straight arms.","Let the elbows bend to about 90°."], badText:"Don’t lean forward and let the shoulders roll in.",
      path(S){const d=Math.hypot(SEG.ua,ARM),W0={x:S.x+8*BK.s,y:S.y+Math.sqrt(Math.max(0,d*d-64*BK.s*BK.s))},W1={x:S.x+6*BK.s,y:S.y+(SEG.ua+ARM)*.995};return FAM.rowsup.lever(W0,W1);},
      pose(t,ph,bad,o){const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,S0=seg(H,SEG.torso,-4),tb=bad?lerp(-4,18,1-t):-4,S=seg(H,SEG.torso,tb);
        const W=this.path(S0)(t),e1=ik(S,W,SEG.ua,ARM,1).e,e2=ik(S,W,SEG.ua,ARM,-1).e;return {A,K,H,S,tb,E:e1.x<e2.x?e1:e2,Wr:W,tc:bad&&t<.8?BAD:0};},
      scene(j,t,ph,bad,o){const H={x:0,y:-42-15*BK.s},S0=seg(H,SEG.torso,-4),P=this.path(S0),Pv=P.pivot,u={x:Math.sin(-4*R),y:-Math.cos(-4*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H.x+bk.x*a+u.x*b)+','+f1(H.y+bk.y*a+u.y*b);
        return {back:ground(-70,90)+'<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/><polygon points="'+q(13.4,-6)+' '+q(13.4,60)+' '+q(19.4,60)+' '+q(19.4,-6)+'" fill="var(--fill)"/>'
          +'<rect x="'+f1(Pv.x-2)+'" y="'+f1(Pv.y)+'" width="4" height="'+f1(-Pv.y)+'" fill="var(--fill)"/><circle cx="'+f1(Pv.x)+'" cy="'+f1(Pv.y)+'" r="4" fill="var(--l3)"/>'+ln(Pv,j.Wr,4,"var(--l3)"),
          front:PROP.handle(j.Wr)};}},
    // Machine triceps extension, seated: the upper arms rest on a pad sloping forward and down, so the elbows stay still
    // on the machine's axis; the forearm pushes the handle on its lever round the elbow, from pointing up (clear of the
    // face) to the arm straight along the pad. The seat carries the body. The mistake lifts the elbows off the pad.
    mtri:{vb:"-70 -205 200 211", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Triceps"], caps:[0,1,2,-1],
      cues:["Elbows on the pad, upper arms still.","Straighten the arms fully.","Let the handles come back up to the face."], badText:"Don’t lift the elbows off the pad.",
      pose(t,ph,bad,o){const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=4,S=seg(H,SEG.torso,tb),ua=bad?lerp(92,120,t):120,E=seg(S,SEG.ua,ua),W=seg(E,ARM,lerp(0,120,t));
        return {A,K,H,S,tb,E,Wr:W,uc:bad&&t<.8?BAD:0};},
      scene(j,t,ph,bad,o){const S=seg({x:0,y:-42-15*BK.s},SEG.torso,4),E=seg(S,SEG.ua,120),d={x:(E.x-S.x)/SEG.ua,y:(E.y-S.y)/SEG.ua},n={x:d.y,y:-d.x},q=(a,b)=>f1(S.x+d.x*a+n.x*b)+','+f1(S.y+d.y*a+n.y*b);
        return {back:ground(-70,90)+'<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/><rect x="'+f1(E.x-2)+'" y="'+f1(E.y+10)+'" width="4" height="'+f1(-E.y-10)+'" fill="var(--fill)"/>',
          front:'<polygon points="'+q(6,-6.5)+' '+q(SEG.ua+4,-6.5)+' '+q(SEG.ua+4,-12)+' '+q(6,-12)+'" fill="var(--fill)"/>'+ln(E,j.Wr,4,"var(--l3)")+'<circle cx="'+f1(E.x)+'" cy="'+f1(E.y)+'" r="3.5" fill="var(--l3)"/>'+PROP.handle(j.Wr)};}},
    // Front raises, standing. The arms stay long (elbows soft) and swing about the shoulders from hanging in front of the
    // thighs to shoulder height, no higher. As the weights move forward the lifter's centre of mass would move with them,
    // so the body leans back from the ankles by just enough, frame by frame, to keep body and weights over mid-foot.
    // Cable: facing away from a low pulley, the cable running between the legs; its pull counts in that balance, and the
    // stack rises as the handle moves away. The mistake swings the body back to heave the weight up.
    frontraise:{vb:"-95 -205 210 215", tempo:[1.2,.5,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Raise to shoulder height, elbows soft.","Pause with the arms level.","Lower slowly to the thighs."], badText:"Don’t swing the body back to heave the weight up.",
      P:{x:-30,y:-8},
      build(lam,t){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam),H=seg(K,SEG.thigh,-lam),S=seg(H,SEG.torso,-lam),a=lerp(172,90,t),E=seg(S,SEG.ua,a),W=seg(E,ARM,a-10);return {A,K,H,S,tb:-lam,E,Wr:W};},
      force(){const P=this.P;return j=>{const d={x:P.x-j.Wr.x,y:P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*.1,y:d.y/l*.1,at:j.Wr};};},
      lam(t,o){const self=this,b=lam=>self.build(lam,t);return o.cable?balanceF(b,MID,-10,20,0,this.force()):balanceF(b,MID,-10,20,.15,j=>({x:0,y:0,at:j.Wr}));},
      pose(t,ph,bad,o){o=o||{};const j=this.build(this.lam(t,o)+(bad?12*smooth01(t):0),t);if(bad&&t>.15) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(this.pose(i/10,0,false,o).Wr);let back=ground(-90,110),front;
        if(o.cable){const P=this.P,W0=this.pose(0,0,bad,o).Wr;back+=stack(P.x-26,P,j.Wr,W0)+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else front=PROP.db(j.Wr);
        return {back:back+(bad?"":trace(pts,ph<2?.6:.3)), front};}},
    // Prone Y-raise: chest on a bench inclined 40° (the chest-supported row's setup), light dumbbells hanging. The arms
    // stay straight and rise forward and up until they are in line with the trunk, out about 30° to each side in a Y,
    // so from the side they look a little shorter at the top. The body rests on the pad. The mistake lifts the chest off it.
    proneraise:{vb:"-95 -205 210 215", tempo:[1.2,.6,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Thumbs up, arms long.","Reach up in a Y, in line with the body.","Lower under control."], badText:"Don’t lift the chest off the pad to raise the arms.",
      pose(t,ph,bad,o){const r=FAM.rowsup.pose(t,ph,bad,{mode:"incline"}),k=lerp(1,.87,t),a=lerp(180,r.tb+2,t),E=seg(r.S,SEG.ua*k,a),W=seg(E,ARM*k,a);return {Ak:r.Ak,toe:r.toe,K:r.K,H:r.H,S:r.S,tb:r.tb,E,Wr:W,tc:r.tc};},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);
        return {back:FAM.rowsup.scene(j,t,ph,bad,{mode:"incline"}).back, front:(bad?"":trace(pts,ph<2?.6:.3))+PROP.db(j.Wr)};}},
    // Shrugs. Standing: the arms hang straight and the shoulder girdle rises straight up about 7 cm toward the ears; the
    // trunk and the head stay put, so the neck shortens. The weight moves exactly with the hands, straight up. A barbell
    // hangs just in front of the thighs, dumbbells (or a machine's handles) at the sides; with cables from floor pulleys
    // under the hands the pull is straight down, like a weight, and the stack rises with the handles. The lifter leans
    // back a little so the centre of mass of body and load is over mid-foot. Kelso: chest on an incline bench, arms
    // hanging; the shoulder blades squeeze back and the arms go with them. The mistake bends the elbows to pull.
    shrug:{vb:"-95 -205 220 215", tempo:[.8,.8,1.2,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Shrug straight up toward the ears.","Hold the squeeze for a second.","Lower to a full stretch, arms straight."], badText:"Don’t bend the elbows to pull the weight up.",
      M:{bar:{load:.6,front:1},db:{load:.5},machine:{load:.6},cable:{load:.4},kelso:{kelso:1}},
      build(lam,m,t,bad){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam),H=seg(K,SEG.thigh,-lam),St=seg(H,SEG.torso,-lam),e=7*BK.s*t,S={x:St.x,y:St.y-e},r=(SEG.ua+ARM)*.995,j={A,K,H,St,S,tb:-lam};
        let x=S.x;if(m.front){const p=FAM.upright.path({A,K,H,S:St,tb:-lam},false);x=p(0).x;}
        const W={x,y:S.y+Math.sqrt(Math.max(0,r*r-(x-S.x)*(x-S.x)))-(bad?14*smooth01(t):0)},e1=ik(S,W,SEG.ua,ARM,1).e,e2=ik(S,W,SEG.ua,ARM,-1).e;
        return Object.assign(j,{E:e1.x<e2.x?e1:e2,Wr:W,uc:bad&&t>.2?BAD:0});},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"bar"];
        if(m.kelso){const j=FAM.rowsup.pose(0,0,false,{mode:"incline"}),u={x:(j.S.x-j.H.x)/SEG.torso,y:(j.S.y-j.H.y)/SEG.torso},bk={x:u.y,y:-u.x},e=4*BK.s*t,Sa={x:j.S.x+bk.x*e,y:j.S.y+bk.y*e},r=(SEG.ua+ARM)*.995;
          const W={x:Sa.x,y:Sa.y+r-(bad?14*smooth01(t):0)},e1=ik(Sa,W,SEG.ua,ARM,1).e,e2=ik(Sa,W,SEG.ua,ARM,-1).e;return {Ak:j.Ak,toe:j.toe,K:j.K,H:j.H,S:j.S,tb:j.tb,Sa,E:e1.x<e2.x?e1:e2,Wr:W,uc:bad&&t>.2?BAD:0};}
        const self=this,lam=balance(l=>self.build(l,m,.5,false),MID,-10,15,m.load).tb*-1;return this.build(lam,m,t,bad);},
      scene(j,t,ph,bad,o){const mode=o.mode||"bar",W0=this.pose(0,0,false,o).Wr,W1=this.pose(1,0,false,o).Wr;let back=mode==="kelso"?FAM.rowsup.scene(j,t,ph,bad,{mode:"incline"}).back:ground(-90,110),front;
        if(mode==="bar") front=disc(j.Wr,22);
        else if(mode==="machine"){back+='<rect x="'+f1(W0.x-24)+'" y="-190" width="4" height="190" fill="var(--fill)"/>'+ln({x:W0.x-22,y:j.Wr.y},j.Wr,4,"var(--l3)");front=PROP.handle(j.Wr);}
        else if(mode==="cable"){const P={x:W0.x+34,y:-8};back+=stack(W0.x+58,P,j.Wr,W0)+'<circle cx="'+f1(P.x)+'" cy="-8" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else front=PROP.db(j.Wr);
        // a level line at the top of the shoulders at rest, so the rise shows against it
        const j0=this.pose(0,0,false,o),top=mode==="kelso"?null:{x:j0.S.x,y:j0.S.y-6*BK.s};
        return {back, front:front+(top?dash({x:top.x-14,y:top.y},{x:top.x+12,y:top.y},ph===1||bad?.95:.45,bad?BAD:GUIDE):"")};}},
    // ===== batch C2: raises, flies and rear-delt flies, seen from the front, the back or above (posed in 3D). =====
    // Lateral raises, seen from the front. The arms swing out to the sides about the shoulders in the body's frontal
    // plane, elbows soft (a fixed 15° bend, so each hand stays on a sphere about its shoulder), from beside the thighs
    // to shoulder height, no higher. Dumbbells: both arms, so the body stays centred over the feet. Cable: one arm, the
    // cable from a low pulley on the other side crossing in front of the body, the free hand on the hip; the pull counts
    // in the side-to-side balance, the cable stays taut and the stack rises as the hand moves away. Leaning: the free
    // hand holds the post and the body leans away about 14° as one piece from the feet, so the pull at that hand and the
    // cable balance the lean; the arm then starts lower across the body. Machine: seated, pads on the outside of the
    // upper arms turning about the shoulders, elbows bent 90° with the forearms pointing forward. Lying: on the side on a
    // bench inclined 30°, the top arm rising from along the body to vertical. Cable Y-raise: two low pulleys, the cables
    // crossed, the hands rising from crossed in front of the hips to a Y overhead, a little forward of the body in the
    // shoulder blades' plane. The mistake shrugs the shoulders and swings the weights above them.
    lateral:{vb:"-106 -242 212 248", tempo:[1.2,.5,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Lead with the elbows, a slight bend.","Stop with the hands at shoulder height.","Lower slowly."], badText:"Don’t shrug or swing the weights above the shoulders.",
      M:{db:{a0:10,a1:88,load:.08},cable:{one:1,a0:4,a1:88,P:[46,12,6],k:.08},lean:{one:1,lean:14,a0:-10,a1:88,P:[42,12,6],k:.08},machine:{seat:1,a0:10,a1:85},lying:{lying:1,a0:8,a1:120,load:.05},y:{y:1,a0:-7,a1:135,k:.06}},
      reach(b){return Math.sqrt(SEG.ua*SEG.ua+ARM*ARM+2*SEG.ua*ARM*Math.cos(b*R));},
      dir(j,i,a,fz){const li=i?j.l:vm(j.l,-1);return vu(va(va(vm(li,Math.sin(a*R)),vm(j.u,-Math.cos(a*R))),vm(j.f,fz)));},
      stand(){const hw=8.8*BK.s*BK.hips;return SEG.ankle+Math.sqrt(Math.pow(SEG.shin+SEG.thigh-.05,2)-MID*MID-Math.pow(.14*hw,2));},
      pose(t,ph,bad,o){o=o||{};const mode=o.mode||"db",m=this.M[mode],a=lerp(m.a0,bad?m.a1+24:m.a1,t),sh=bad?4*BK.s*smooth01(t):0;let j;
        if(m.seat){const Hc=v3(0,42+15*BK.s,0);j=body3(Hc,v3(0,1,0),v3(0,0,1));const dy=Hc.y-SEG.ankle-SEG.shin;j.kn=[];j.an=[];
          [0,1].forEach(i=>{const H=j.hip[i];j.kn[i]=v3(H.x*1.15,H.y-dy,Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-dy*dy)));j.an[i]=v3(j.kn[i].x,SEG.ankle,j.kn[i].z);});}
        else{j=legs3(body3(v3(0,this.stand(),0),v3(0,1,0),v3(0,0,1)));if(m.lying) j.an.forEach((A,i)=>{j.an[i]=v3(j.hip[i].x+(i?3.5:0)*BK.s,A.y,A.z);j.kn[i]=ik3(j.an[i],j.hip[i],SEG.shin,SEG.thigh,j.f);});}
        if(m.lean){const O=v3(0,SEG.ankle,j.an[0].z),c=Math.cos(m.lean*R),s=Math.sin(m.lean*R),rp=p=>{const d=vs(p,O);return va(O,v3(d.x*c-d.y*s,d.x*s+d.y*c,d.z));},rv=d=>v3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);
          j.Hc=rp(j.Hc);j.Sc=rp(j.Sc);j.u=rv(j.u);j.l=rv(j.l);j.sh=j.sh.map(rp);j.hip=j.hip.map(rp);j.kn=j.an.map((A,i)=>ik3(A,j.hip[i],SEG.shin,SEG.thigh,j.f));}
        j.sa=j.sh.map(S=>va(S,vm(j.u,sh)));const r=this.reach(15),pole=vm(j.f,-1);
        if(m.seat) [0,1].forEach(i=>{const d=this.dir(j,i,a,0),E=va(j.sa[i],vm(d,SEG.ua));(j.el=j.el||[])[i]=E;(j.wr=j.wr||[])[i]=va(E,vm(j.f,ARM));});
        else if(m.y) [0,1].forEach(i=>arm3(j,i,va(j.sa[i],vm(this.dir(j,i,a,.36*Math.abs(Math.sin(a*R))+.6*Math.max(0,Math.cos(a*R))),r)),pole));
        else if(m.lying){arm3(j,1,va(j.sa[1],vm(this.dir(j,1,a,.06),r)),pole);arm3(j,0,va(j.sa[0],vm(vu(va(this.dir(j,0,168,0),vm(j.f,-.2))),r*.98)),vm(j.u,1));}
        else{arm3(j,0,va(j.sa[0],vm(this.dir(j,0,a,m.one?.25:.12),r)),pole);
          if(!m.one) arm3(j,1,va(j.sa[1],vm(this.dir(j,1,a,.12),r)),pole);
          else if(m.lean){const S=j.sa[1],P=v3(m.P[0],0,4),dx=P.x-S.x,yy=S.y-Math.sqrt(Math.max(0,Math.pow(r*.97,2)-dx*dx-Math.pow(P.z-S.z,2)));arm3(j,1,v3(P.x,yy,P.z),vm(j.u,-1));j.grip=j.wr[1];}
          else arm3(j,1,va(j.Hc,va(vm(j.l,20*BK.s),v3(0,14*BK.s,4))),vu(va(j.l,vm(j.f,-1))));}
        if(m.lying) this.lie(j);
        if(bad){j.uc=t>.5?BAD:0;}return j;},
      // side-lying on a 30° bench: the whole body turned 60° (the head to the left, the right side down on the bench)
      // and set down so the bench's lower end rests on the floor
      lie(j){const c=Math.cos(60*R),s=Math.sin(60*R),rv=d=>v3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);
        const pts=["Hc","Sc"],arr=["sh","sa","hip","kn","an","el","wr"];pts.forEach(k=>j[k]=rv(j[k]));arr.forEach(k=>{if(j[k]) j[k]=j[k].map(rv);});j.u=rv(j.u);j.l=rv(j.l);
        const off=18.4*BK.s,dn=vm(j.l,-1),L=SEG.shin+SEG.thigh+14,B=sv=>va(va(j.Hc,vm(j.u,sv)),vm(dn,off));let lo=1e9;for(let sv=-L;sv<=SEG.torso+34;sv+=2) lo=Math.min(lo,B(sv).y-6);
        const sh=v3(40,2-lo,0),mv=p=>va(p,sh);pts.forEach(k=>j[k]=mv(j[k]));arr.forEach(k=>{if(j[k]) j[k]=j[k].map(mv);});j.board={a:B(-L),b:B(SEG.torso+34),dn,sh};j.legf=j.u;return j;},
      scene(j,t,ph,bad,o){const mode=o.mode||"db",m=this.M[mode],pts=[];for(let i=0;i<=10;i++){const q=this.pose(i/10,0,false,o);pts.push(PJ(q.wr[mode==="lying"?1:0]));}
        let back=mode==="lying"?"":ground(-90,90),front="";const P=m.P?v3(m.P[0],m.P[1],m.P[2]):null;
        const tower=(x,Pp,rise)=>'<rect x="'+f1(x-6)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(x,PJ(Pp),rise)+'<circle cx="'+f1(Pp.x)+'" cy="'+f1(-Pp.y)+'" r="5" fill="var(--fill)"/>';
        if(m.seat){const Sc=PJ(j.Sc);back+='<rect x="-24" y="-42" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-2" y="-36" width="4" height="36" fill="var(--fill)"/><rect x="-15" y="'+f1(Sc.y-8)+'" width="30" height="'+f1(-42-Sc.y+8)+'" rx="4" fill="var(--fill)"/>';
          [0,1].forEach(i=>{const S=PJ(j.sa[i]),E=PJ(j.el[i]),d={x:E.x-S.x,y:E.y-S.y},L=Math.hypot(d.x,d.y)||1,n={x:-d.y/L,y:d.x/L},sg=(E.x-S.x)*(i?1:-1)>=0?1:-1,o2=(i?1:-1)*(n.x>=0?1:-1)*7*BK.s;
            const a=PJ(vlerp(j.sa[i],j.el[i],.55)),b=PJ(vlerp(j.sa[i],j.el[i],1.02));front+=ln({x:a.x+n.x*o2,y:a.y+n.y*o2},{x:b.x+n.x*o2,y:b.y+n.y*o2},7,"var(--l3)");back+=ln(S,{x:a.x+n.x*o2,y:a.y+n.y*o2},3,"var(--fill)");});
          front+=PROP.handle(PJ(j.wr[0]))+PROP.handle(PJ(j.wr[1]));}
        else if(m.lying){const b=j.board,A=PJ(b.a),B=PJ(b.b),dn=b.dn,q=(p,k)=>PJ(va(p,vm(dn,k)));back+='<polygon points="'+[q(b.a,0),q(b.b,0),q(b.b,5),q(b.a,5)].map(p=>f1(p.x)+","+f1(p.y)).join(" ")+'" fill="var(--fill)"/>';
          const up=PJ(vlerp(b.a,b.b,.62));back+='<rect x="'+f1(up.x-2)+'" y="'+f1(up.y)+'" width="4" height="'+f1(-up.y)+'" fill="var(--fill)"/>'+ground(Math.min(A.x,B.x)-20,Math.max(A.x,B.x)+20);front=PROP.db(PJ(j.wr[1]));}
        else if(m.y){const PR=v3(-46,12,6),PL=v3(46,12,6),j0=this.pose(0,0,false,o),rise=(W,W0,Pp)=>Math.max(0,vl(vs(W,Pp))-vl(vs(W0,Pp)));
          back+=tower(-64,PR,rise(j.wr[1],j0.wr[1],PR))+tower(46,PL,rise(j.wr[0],j0.wr[0],PL));front=ln(PJ(j.wr[0]),PJ(PL),2,"var(--l3)")+ln(PJ(j.wr[1]),PJ(PR),2,"var(--l3)")+PROP.handle(PJ(j.wr[0]))+PROP.handle(PJ(j.wr[1]));}
        else if(m.one){const j0=this.pose(0,0,false,o);back+=tower(P.x+4,P,Math.max(0,vl(vs(j.wr[0],P))-vl(vs(j0.wr[0],P))));if(m.lean) back+='<rect x="'+f1(P.x-2)+'" y="-228" width="4" height="228" fill="var(--fill)"/>';
          front=ln(PJ(j.wr[0]),PJ(P),2,"var(--l3)")+PROP.handle(PJ(j.wr[0]));}
        else front=PROP.db(PJ(j.wr[0]))+PROP.db(PJ(j.wr[1]));
        return {back:back+(bad?"":trace(pts,ph<2?.6:.3)), front};}},
    // Standing cable flies, seen from the front, between two towers. Elbows soft (a fixed 20° bend, so each hand moves on
    // a sphere about its shoulder) from wide at the sides to meeting in front of the body: at the lower chest from high
    // pulleys, crossing in front of the hips (crossover, high to low), at the upper chest from low pulleys (low to high);
    // one arm from a pulley at shoulder height. From a low or a shoulder-height pulley the arm starts pointing at it. A split stance, and the trunk leans forward from the hips until the
    // floor's centre of pressure, with both cables' pull counted, sits in the middle of the stance over the rep. Rear-delt
    // fly: seen from behind, the cables crossed at shoulder height, the hands opening from crossed in front of the body to
    // straight out to the sides; the trunk then leans back against the pull. Cables stay taut; each stack rises as far as
    // its handle moves away from the pulley. The mistake bends the elbows to press the handles together.
    cablefly:{vb:"-100 -232 200 238", tempo:[1.2,.6,1.6,.6], glow:t=>1-t, stretch:["Chest"], caps:[0,1,2,-1],
      cues:["Soft elbows, chest up.","Bring the hands together and squeeze.","Open the arms wide under control."], badText:"Don’t bend the elbows to press the handles together.",
      M:{high:{Py:190,su:.2,end:[4,-30],k:.07},cross:{Py:190,su:.2,end:[-3,-40],k:.07},low:{Py:14,toP:1,end:[4,-6],k:.07},single:{Py:140,toP:1,end:[1,-10],k:.08,one:1},rear:{Py:150,rear:1,k:.06}},
      PX:56,
      body(m,lam){const B=m.rear,f=v3(0,0,B?-1:1),u=vu(va(vm(v3(0,1,0),Math.cos(lam*R)),vm(f,Math.sin(lam*R)))),hw=8.8*BK.s*BK.hips,hy=SEG.ankle+Math.sqrt(Math.pow(SEG.shin+SEG.thigh-.05,2)-(B?MID*MID:256)-Math.pow(.14*hw,2)),j=body3(v3(0,hy,0),u,f);
        legs3(j);if(!B){j.an[0]=v3(j.an[0].x,j.an[0].y,16);j.an[1]=v3(j.an[1].x,j.an[1].y,-16);}j.kn=j.an.map((A,i)=>ik3(A,j.hip[i],SEG.shin,SEG.thigh,j.f));return j;},
      hands(j,m,t,bad){const r=FAM.lateral.reach(20),out=[];
        [0,1].forEach(i=>{if(m.one&&i) return;const S=j.sa[i],li=i?j.l:vm(j.l,-1);let d0,d1;
          if(m.rear){const T0=v3(li.x>0?-6:6,S.y-4,0),dx=T0.x-S.x,dy=T0.y-S.y;T0.z=S.z+j.f.z*Math.sqrt(Math.max(0,r*r-dx*dx-dy*dy));d0=vs(T0,S);d1=va(li,vm(j.u,-.06));}
          else{const s=li.x>0?1:-1,T1=v3(s*m.end[0],S.y+m.end[1],0),dx=T1.x-S.x,dy=T1.y-S.y;T1.z=S.z+Math.sqrt(Math.max(0,r*r-dx*dx-dy*dy));d0=m.toP?vs(this.P(m,i),S):va(va(li,vm(j.u,m.su)),vm(j.f,-.12));d1=vs(T1,S);}   // toP: the arm starts pointing at its pulley, the cable's shortest
          out[i]=va(S,vm(slerp(d0,d1,t),r*(bad?lerp(1,.72,smooth01(t)):1)));});return out;},
      forces(j,m){const F=[];[0,1].forEach(i=>{if(j.wr&&j.wr[i]&&!(m.one&&i)) F.push(pull(j.wr[i],this.P(m,i),m.k));});return F;},
      // each arm's pulley: on its own side from the front; crossed from behind (the right arm is then on the page's right)
      P(m,i){return v3((i?1:-1)*this.PX,m.Py,-4);},
      build(m,lam,t,bad){const j=this.body(m,lam);j.sa=j.sh.map(S=>va(S,vm(j.u,bad&&m.rear?4*BK.s*smooth01(t):0)));const W=this.hands(j,m,t,bad);
        [0,1].forEach(i=>{if(W[i]){const li=i?j.l:vm(j.l,-1);arm3(j,i,W[i],vu(va(li,va(vm(j.u,.3),vm(j.f,-.4)))));}});
        if(m.one) arm3(j,1,va(j.Hc,va(vm(j.l,17*BK.s),v3(0,14*BK.s,0))),vu(va(j.l,vm(j.f,-1))));return j;},
      // the lean (degrees forward, negative back) that centres the rep's two ends on the middle of the stance
      lean(m){if(m.lam!=null) return m.lam;const a=v3(0,0,m.rear?-1:1),tg=m.rear?0:MID,c=(lam,t)=>{const j=this.build(m,lam,t,false);return cop3(j,a,[],this.forces(j,m));};
        let lo=-30,hi=25;const e=l=>(c(l,0)+c(l,1))/2-tg,fa=e(lo);for(let k=0;k<40;k++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}return m.lam=(lo+hi)/2;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"high"],j=this.build(m,this.lean(m),t,bad);if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"high"],j0=this.pose(0,0,false,o),pts=[[],[]];for(let k=0;k<=10;k++){const q=this.pose(k/10,0,false,o);[0,1].forEach(i=>{if(q.wr[i]&&!(m.one&&i)) pts[i].push(PJ(q.wr[i]));});}
        let back=ground(-90,90),cab="";
        [0,1].forEach(i=>{if(m.one&&i) return;const P=this.P(m,i),W=j.wr[i],x=P.x>0?P.x+2:P.x-20;
          back+='<rect x="'+f1(P.x>0?P.x+20:P.x-24)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(x,PJ(P),Math.max(0,vl(vs(W,P))-vl(vs(j0.wr[i],P))))+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/>';
          cab+=ln(PJ(W),PJ(P),2,"var(--l3)");});
        const hs=[0,1].filter(i=>!(m.one&&i)).map(i=>PROP.handle(PJ(j.wr[i]))).join("");
        return m.rear?{back:back+cab+hs, front:bad?"":pts.map(p=>p.length?trace(p,ph<2?.6:.3):"").join("")}:{back, front:cab+hs+(bad?"":pts.map(p=>p.length?trace(p,ph<2?.6:.3):"").join(""))};}},
    // Seated flies, seen from the front (the reverse pec deck from behind). The machine's arms turn about upright axes
    // through the shoulders, so the hands (pec deck: the elbows) move on level circles at chest height. Pec deck: upper
    // arms level, elbows bent 90°, forearms upright on the pads, from out to the sides until the elbows meet. Machine fly
    // and the seated cable fly: elbows soft, handles at chest height, from out to the sides until the hands meet (cable:
    // from pulleys at that height, the stacks rising as the handles move away). Reverse pec deck: facing the pad, the
    // straight arms open from together in front to out to the sides. The seat and pad carry the body.
    machfly:{vb:"-102 -170 204 176", tempo:[1,.6,1.6,.6], glow:t=>1-t, stretch:["Chest"], caps:[0,1,2,-1],
      cues:["Chest up, shoulders back.","Bring the arms together and squeeze.","Open slowly to a stretch."], badText:"Don’t let the elbows drop below the shoulders.",
      M:{deck:{deck:1},mfly:{bend:15,dh:-4},seated:{bend:15,dh:-4,cable:1,k:.06},rev:{rev:1,bend:8,dh:-2}},
      PX:56,
      seat(rev){const Hc=v3(0,42+15*BK.s,0),j=body3(Hc,v3(0,1,0),v3(0,0,rev?-1:1)),dy=Hc.y-SEG.ankle-SEG.shin;j.kn=[];j.an=[];
        [0,1].forEach(i=>{const H=j.hip[i];j.kn[i]=va(v3(H.x*1.15,H.y-dy,H.z),vm(j.f,Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-dy*dy))));j.an[i]=v3(j.kn[i].x,SEG.ankle,j.kn[i].z);});return j;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"deck"],j=this.seat(m.rev),q=m.rev?1-t:t;j.sa=j.sh.map(S=>va(S,vm(j.u,bad&&m.rev?4*BK.s*smooth01(t):0)));
        [0,1].forEach(i=>{const S=j.sa[i],li=i?j.l:vm(j.l,-1),h=ph_=>vu(va(vm(li,Math.cos(ph_*R)),vm(j.f,Math.sin(ph_*R)))),lx=li.x;
          if(m.deck){const p1=Math.acos(Math.max(-1,Math.min(1,(lx*9-S.x)/(lx*SEG.ua))))/R,drop=bad?18*smooth01(t):0,d=vu(va(h(lerp(-6,p1,q)),vm(j.u,-Math.tan(drop*R)))),E=va(S,vm(d,SEG.ua));
            (j.el=j.el||[])[i]=E;(j.wr=j.wr||[])[i]=va(E,vm(j.u,ARM));return;}
          const r=FAM.lateral.reach(m.bend)*(bad?lerp(1,.72,smooth01(t)):1),dh=m.dh,c=(r*r-dh*dh>0)?Math.sqrt(r*r-dh*dh):r,p1=Math.acos(Math.max(-1,Math.min(1,(lx*4-S.x)/(lx*c))))/R;
          const ph1=m.rev?-4:-8,ang=lerp(ph1,p1,q),W=va(va(S,vm(h(ang),c)),vm(j.u,dh));arm3(j,i,W,vu(va(li,va(vm(j.u,.4),vm(j.f,-.4)))));});
        if(bad&&!m.rev) j.uc=t>.3?BAD:0;if(bad&&m.rev&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"deck"],Sc=PJ(j.Sc),j0=this.pose(m.rev?1:0,0,false,o),pts=[[],[]];
        for(let k=0;k<=10;k++){const q=this.pose(k/10,0,false,o);[0,1].forEach(i=>pts[i].push(PJ(m.deck?q.el[i]:q.wr[i])));}
        let back=ground(-90,90)+'<rect x="-24" y="-42" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-2" y="-36" width="4" height="36" fill="var(--fill)"/>',front="";
        if(!m.rev) back+='<rect x="-15" y="'+f1(Sc.y-8)+'" width="30" height="'+f1(-42-Sc.y+8)+'" rx="4" fill="var(--fill)"/>';
        if(m.cable) [0,1].forEach(i=>{const W=j.wr[i],P=v3((i?1:-1)*this.PX,j.sa[i].y+m.dh,-4),x=P.x>0?P.x+2:P.x-20;
          back+='<rect x="'+f1(P.x>0?P.x+20:P.x-24)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(x,PJ(P),Math.max(0,vl(vs(W,P))-vl(vs(j0.wr[i],P))))+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/>';
          front+=ln(PJ(W),PJ(P),2,"var(--l3)");});
        else{const top=Sc.y-44;back+='<rect x="-50" y="'+f1(top-4)+'" width="100" height="5" rx="2.5" fill="var(--fill)"/>';
          [0,1].forEach(i=>{const S=PJ(j.sa[i]),W=PJ(m.deck?j.el[i]:j.wr[i]);back+=ln({x:S.x,y:top},{x:S.x,y:W.y},3,"var(--l3)");back+=ln({x:S.x,y:W.y},W,3,"var(--l3)");
            if(m.deck){const a=PJ(j.el[i]),b=PJ(j.wr[i]);back+=ln({x:a.x+(i?-4:4),y:a.y-4},{x:b.x+(i?-4:4),y:b.y+2},7,"var(--fill)");}});}
        const hs=m.deck?"":[0,1].map(i=>PROP.handle(PJ(j.wr[i]))).join("");
        return {back:back+(m.rev?hs:""), front:front+(m.rev?"":hs)+(bad?"":pts.map(p=>trace(p,ph<2?.6:.3)).join(""))};}},
    // Lying flies on a bench, seen from above (the head at the top). Elbows soft (a fixed 20° bend, so each hand moves on
    // a sphere about its shoulder) from over the chest out to the sides until the upper arms are level with the trunk,
    // a little toward the feet, then back. Incline (30°) and decline (−20°) benches tip the trunk, which shortens it
    // from above. Dumbbells are held in a neutral grip, so from above they show side-on along the body. Cables come from
    // pulleys on the floor beside the bench at shoulder level, and stay taut. The bench carries the body; the knees are
    // bent, the feet flat on the floor. The mistake bends the elbows, turning the fly into a press.
    lyingfly:{vb:"-100 -66 200 172", tempo:[1.6,.5,1.2,.6], glow:t=>t, stretch:["Chest"], caps:[0,1,2,-1],
      cues:["Soft elbows, the weights over the chest.","Open until the upper arms are level with the body.","Hug back up over the chest."], badText:"Don’t bend the elbows, turning the fly into a press.",
      M:{db:{inc:0},inc:{inc:30},dec:{inc:-20},cable:{inc:0,cable:1},cinc:{inc:30,cable:1},cdec:{inc:-20,cable:1}},
      body(m){const i=m.inc*R,u=v3(0,Math.cos(i),Math.sin(i)),f=v3(0,-Math.sin(i),Math.cos(i)),j=body3(v3(0,-30,0),u,f);j.kn=[];j.an=[];
        [0,1].forEach(k=>{const H=j.hip[k],K=v3(H.x*1.6,H.y-Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-16-Math.pow(H.x*.6,2))),H.z-4);j.kn[k]=K;j.an[k]=v3(K.x,K.y,K.z-SEG.shin);});
        j.footTop=1;j.legf=v3(0,-1,0);return j;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"db"],j=this.body(m),r=FAM.lateral.reach(20);
        [0,1].forEach(i=>{const S=j.sh[i],li=i?j.l:vm(j.l,-1),s=li.x>0?1:-1,T0=va(va(j.Sc,vm(j.u,m.inc>0?-4:-8)),v3(s*5,0,0)),dd=vs(T0,S),h=Math.sqrt(Math.max(0,r*r-dd.x*dd.x-dd.y*dd.y))-dd.z;
          const d0=va(vs(T0,S),v3(0,0,h)),d1=va(va(li,vm(j.u,-.12)),vm(j.f,-.08)),W=va(S,vm(slerp(d0,d1,t),r*(bad?lerp(1,.7,smooth01(t)):1)));arm3(j,i,W,vu(va(li,va(vm(j.u,-.3),vm(j.f,-.3)))));});
        if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"db"],pts=[[],[]];for(let k=0;k<=10;k++){const q=this.pose(k/10,0,false,o);[0,1].forEach(i=>pts[i].push(PJ(q.wr[i])));}
        const Hc=PJ(j.Hc),Sc=PJ(j.Sc),top=Sc.y-28*Math.cos(m.inc*R);let back='<rect x="-14" y="'+f1(top)+'" width="28" height="'+f1(Hc.y+16-top)+'" rx="4" fill="var(--fill)"/>',front="";
        if(m.inc) back+='<rect x="-14" y="'+f1(Hc.y-2)+'" width="28" height="22" rx="4" fill="var(--fill)"/>';
        if(m.cable) [0,1].forEach(i=>{const P=v3((i?1:-1)*58,j.sh[i].y,-50),pp=PJ(P);back+='<rect x="'+f1(pp.x-7)+'" y="'+f1(pp.y-7)+'" width="14" height="14" rx="3" fill="var(--fill)"/><circle cx="'+f1(pp.x)+'" cy="'+f1(pp.y)+'" r="4" fill="var(--l3)"/>';
          front+=ln(PJ(j.wr[i]),pp,2,"var(--l3)")+PROP.handle(PJ(j.wr[i]));});
        else front=[0,1].map(i=>PROP.dbAx(PJ(j.wr[i]),Math.PI/2)).join("");
        return {back, front:front+(bad?"":pts.map(p=>trace(p,ph<2?.6:.3)).join(""))};}},
    // Rear-delt flies and the prone T-raise, seen from above (the head at the top, the back toward the viewer). Bent over:
    // the bent-over rear-delt row's stance (knees soft, trunk 70° forward, balanced over mid-foot with the weights);
    // prone T-raise: chest on a bench inclined 40°. The arms start hanging straight down under the shoulders (end-on from
    // above) and swing out to the sides, elbows soft, until they are level with the shoulders and square to the trunk,
    // no higher. The dumbbells are in a neutral grip, side-on from above. The arms move only sideways, so the centre of
    // mass stays over the feet as in the side view. The mistake bends the elbows, turning it into a row.
    revfly:{vb:"-106 -70 212 116", tempo:[1,.6,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Arms long, elbows soft.","Open out to the sides to shoulder level.","Lower under control."], badText:"Don’t bend the elbows, turning it into a row.",
      // the side view's pose (x forward, y down the page) seen from above: forward is up the page, height toward the viewer
      side(o){if(o.mode==="prone"){const p=FAM.rowsup.pose(0,0,false,{mode:"incline"});return {A:p.Ak,K:p.K,H:p.H,S:p.S,load:.04,toe:p.toe};}const B=FAM.row.body({mode:"rear"});return {A:B.j.A,K:B.j.K,H:B.j.H,S:B.j.S,load:.2};},
      pose(t,ph,bad,o){o=o||{};const sd=this.side(o),mp=p=>v3(0,p.x,-p.y),Hc=mp(sd.H),u=vu(vs(mp(sd.S),Hc)),f=vu(vx(u,v3(1,0,0))),j=body3(Hc,u,vm(f,f.z>0?-1:1)),r=FAM.lateral.reach(15);
        j.kn=[];j.an=[];[0,1].forEach(i=>{const s=i?1:-1;j.kn[i]=va(mp(sd.K),v3(s*9.4*BK.s,0,0));j.an[i]=va(mp(sd.A),v3(s*10*BK.s,0,0));});j.noLegs=1;j.legf=v3(0,1,0);if(sd.toe){j.toe3=v3(0,sd.toe.x-sd.A.x,sd.A.y-sd.toe.y);j.tk3=0;}j.load=sd.load;
        [0,1].forEach(i=>{const S=j.sh[i],li=i?j.l:vm(j.l,-1),W=va(S,vm(slerp(v3(0,0,-1),li,t),r*(bad?lerp(1,.72,smooth01(t)):1)));arm3(j,i,W,vu(va(vm(j.u,-1),v3(0,0,1))));});
        if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[[],[]];for(let k=0;k<=10;k++){const q=this.pose(k/10,0,false,o);[0,1].forEach(i=>pts[i].push(PJ(q.wr[i])));}let back="";
        if(o.mode==="prone"){const Hc=PJ(j.Hc),Sc=PJ(j.Sc);back='<rect x="-15" y="'+f1(Sc.y-4)+'" width="30" height="'+f1(Hc.y-Sc.y+30)+'" rx="4" fill="var(--fill)"/>';}
        const zt=(j.Hc.z+j.Sc.z)/2,low=i=>j.wr[i].z<zt-10;   // a weight hanging under the body is beneath it from above
        return {back:back+[0,1].filter(low).map(i=>PROP.dbAx(PJ(j.wr[i]),Math.PI/2)).join(""), front:[0,1].filter(i=>!low(i)).map(i=>PROP.dbAx(PJ(j.wr[i]),Math.PI/2)).join("")+(bad?"":pts.map(p=>trace(p,ph<2?.6:.3)).join(""))};}},
    // ===== batch D1: leg machines, calf raises, hip thrusts. =====
    // Leg presses. 45° sled: reclined on the seat with the back pad 60° back, the feet flat on a platform that slides
    // on a 45° rail; hip and ankle stay on the rail's line, so the platform moves only along the rail. The knees bend
    // from 165° (not locked) to 85°, the hips staying down on the seat. Horizontal (seated) press: the same with a level
    // rail and a more upright back. Single-leg: the free foot rests on the floor. Calf raise on the press: legs straight
    // and still, the balls of the feet on the platform's lower edge; the ankles push it up the rail by the foot's lever.
    // The machine carries the body, so balance is not at stake. The mistake lets the hips curl off the seat at the bottom.
    legpress:{vb:"-90 -170 200 176", tempo:[1.6,.5,1.2,.6], glow:t=>t, stretch:["Quads","Glutes"], caps:[0,1,2,-1],
      cues:["Back and hips flat on the pad.","Lower until the knees near the chest.","Press without locking the knees."], badText:"Don’t let the hips curl off the seat at the bottom.",
      M:{sled:{rail:45,tb:-60,hy:-48},seated:{rail:0,tb:-22,hy:-56},single:{rail:45,tb:-60,hy:-48,one:1},calf:{rail:45,tb:-60,hy:-48,calf:1}},
      len(th){return Math.sqrt(SEG.thigh*SEG.thigh+SEG.shin*SEG.shin-2*SEG.thigh*SEG.shin*Math.cos(th*R));},
      foot(A,d){const p={x:-d.y,y:d.x};return p.y>0||p.x>0&&p.y===0?{x:-p.x,y:-p.y}:p;},   // along the platform, toes away from the floor
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"sled"],d={x:Math.cos(m.rail*R),y:-Math.sin(m.rail*R)},lift=bad?6*smooth01((t-.5)/.5):0;
        const H0={x:0,y:m.hy},S0=seg(H0,SEG.torso,m.tb),u={x:(S0.x-H0.x)/SEG.torso,y:(S0.y-H0.y)/SEG.torso},fw={x:-u.y,y:u.x},H={x:H0.x+fw.x*lift,y:H0.y+fw.y*lift},tb=m.tb+(bad?10*smooth01((t-.5)/.5):0),S=seg(H,SEG.torso,tb);
        let A,pf=0;if(m.calf){A={x:H0.x+d.x*this.len(172),y:H0.y+d.y*this.len(172)};pf=lerp(-14,26,t);}else{const L=this.len(lerp(165,85,t));A={x:H0.x+d.x*L,y:H0.y+d.y*L};}
        const p=this.foot(A,d),c=Math.cos(pf*R),s=Math.sin(pf*R),q={x:p.x*c-p.y*s,y:p.x*s+p.y*c},K=ik(A,H,SEG.shin,SEG.thigh,d.y<0?-1:1);
        const k1=ik(A,H,SEG.shin,SEG.thigh,1).e,k2=ik(A,H,SEG.shin,SEG.thigh,-1).e,Kup=k1.y<k2.y?k1:k2;
        const Wr={x:H0.x+8*BK.s,y:H0.y+2*BK.s},E=elbowOf(S,Wr),j={Ak:A,toe:{x:A.x+q.x*15,y:A.y+q.y*15},K:Kup,H,S,tb,E,Wr,tc:lift>1?BAD:0,plate:this.plate(A,q,d,m)};
        if(m.one){const A2={x:H0.x+36*BK.kl,y:-SEG.ankle},k3=ik(H,A2,SEG.thigh,SEG.shin,-1).e,k4=ik(H,A2,SEG.thigh,SEG.shin,1).e;Object.assign(j,{A2,K2:k3.y<k4.y?k3:k4,toe2:{x:A2.x+12,y:A2.y}});}
        return j;},
      // the platform: its face through the ball of the foot (calf raise) or under the sole, square to the rail
      plate(A,q,d,m){const n={x:-d.x,y:-d.y},sole={x:A.x-n.x*SEG.ankle,y:A.y-n.y*SEG.ankle};if(!m.calf) return sole;const H0={x:0,y:m.hy},ball={x:A.x+q.x*14.5*BK.s-n.x*SEG.ankle,y:A.y+q.y*14.5*BK.s-n.y*SEG.ankle},k=(ball.x-H0.x)*d.x+(ball.y-H0.y)*d.y;return {x:H0.x+d.x*k,y:H0.y+d.y*k};},   // on the rail's line, as far up it as the ball of the foot pushes
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"sled"],d={x:Math.cos(m.rail*R),y:-Math.sin(m.rail*R)},n={x:-d.y,y:d.x},P=j.plate,pts=[];for(let i=0;i<=8;i++) pts.push(this.pose(i/8,0,false,o).plate);
        const q=(a,b)=>f1(P.x+n.x*a+d.x*b)+','+f1(P.y+n.y*a+d.y*b),H0={x:0,y:m.hy},S0=seg(H0,SEG.torso,m.tb),bu={x:(S0.x-H0.x)/SEG.torso,y:(S0.y-H0.y)/SEG.torso},bk={x:bu.y,y:-bu.x};
        const pad=(a,b)=>f1(H0.x+bk.x*a+bu.x*b)+','+f1(H0.y+bk.y*a+bu.y*b),seat='<polygon points="'+pad(12.2,-14)+' '+pad(12.2,60)+' '+pad(18.2,60)+' '+pad(18.2,-14)+'" fill="var(--fill)"/><rect x="-22" y="'+f1(m.hy+13)+'" width="34" height="6" rx="3" fill="var(--fill)"/><rect x="-8" y="'+f1(m.hy+19)+'" width="4" height="'+f1(-m.hy-19)+'" fill="var(--fill)"/>';
        const rail=ln({x:pts[0].x+d.x*8-n.x*14,y:pts[0].y+d.y*8-n.y*14},{x:pts[8].x-d.x*20-n.x*14,y:pts[8].y-d.y*20-n.y*14},3,"var(--fill)");
        return {back:ground(-90,110)+seat+rail, front:'<polygon points="'+q(-22,0)+' '+q(22,0)+' '+q(22,5)+' '+q(-22,5)+'" fill="url(#figGear)"/>'+(bad?"":dash(pts[0],pts[8],ph<2?.6:.3))};}},
    // Machine squats. Hack squat: the back on a pad sliding down a 45° rail, so the hips travel in a straight line down
    // and forward along it while the trunk keeps the pad's angle; feet flat on the platform ahead. Pendulum: the pad
    // hangs from a pivot behind, so the hips swing down on its arc and the trunk turns with it. V-squat: shoulder pads on
    // a lever pivoting in front, the shoulders on its arc, the hips sitting back to just below the knees. Belt squat: the load
    // hangs from a belt at the hips, straight down between the feet; the hands on the rail take most of its pull backward, so
    // the hips sit back to just below parallel under a trunk leaning about 25 degrees. Smith squat: the bar rides a vertical rail, so the feet stand
    // forward of it and the trunk is solved to keep the bar on its rail. Knees from straight to about 75°. The mistake
    // lets the heels lift.
    machsquat:{vb:"-120 -222 200 228", tempo:[2,.6,1.4,.8], glow:t=>t, stretch:["Quads","Glutes"], caps:[0,1,2,-1],
      cues:["Feet flat, back on the pad.","Sink until the thighs pass parallel.","Drive up through the whole foot."], badText:"Don’t let the heels lift off the platform.",
      M:{hack:{rail:45,tb:-45},pendulum:{pend:1,tb:-20},vsquat:{lever:1,tb:6},belt:{belt:1},smith:{smith:1}},
      foot(bad,t,base){const y=base||0,f=bad?24*smooth01(t)*R:0;if(!f) return {A:{x:0,y:-SEG.ankle+y}};
        const Ak={x:BK.s*(13.5-13.5*Math.cos(f)+7*Math.sin(f)),y:y-BK.s*(13.5*Math.sin(f)+7*Math.cos(f))};return {Ak,toe:{x:Ak.x+15*Math.cos(f),y:Ak.y+15*Math.sin(f)}};},
      kneeAng(A,H){const d=Math.hypot(H.x-A.x,H.y-A.y);return Math.acos(Math.max(-1,Math.min(1,(SEG.shin*SEG.shin+SEG.thigh*SEG.thigh-d*d)/(2*SEG.shin*SEG.thigh))))/R;},
      // the hip's path for a moment of the rep: a straight rail, an arc about a pivot, or solved (belt, Smith)
      path(m,A){const L0=(SEG.shin+SEG.thigh)*.985;
        if(m.rail!=null){const e={x:Math.sin(m.rail*R),y:Math.cos(m.rail*R)},H0={x:A.x-e.x*L0,y:A.y-e.y*L0};let lo=0,hi=90;
          for(let i=0;i<40;i++){const md=(lo+hi)/2;if(this.kneeAng(A,{x:H0.x+e.x*md,y:H0.y+e.y*md})>75) lo=md;else hi=md;}const D=(lo+hi)/2;return {at:t=>({x:H0.x+e.x*D*t,y:H0.y+e.y*D*t}),turn:()=>0,line:[H0,{x:H0.x+e.x*D,y:H0.y+e.y*D}]};}
        // a V-squat: the shoulders ride the lever, so its pivot is where one arc runs through the shoulders standing and at the bottom
        if(m.lever){const S0=this.vleg(A,0,m.tb).S,S1=this.vleg(A,1,28).S,dx=S1.x-S0.x,dy=S1.y-S0.y,l=Math.hypot(dx,dy),pivot={x:(S0.x+S1.x)/2+dy/l*75*BK.s,y:(S0.y+S1.y)/2-dx/l*75*BK.s};return {pivot,r:Math.hypot(S0.x-pivot.x,S0.y-pivot.y)};}
        const H0={x:A.x-12*BK.s,y:A.y-Math.sqrt(L0*L0-Math.pow(12*BK.s,2))},Pv={x:H0.x-90*BK.s,y:H0.y-14*BK.s},rr=Math.hypot(H0.x-Pv.x,H0.y-Pv.y),a0=Math.atan2(H0.y-Pv.y,H0.x-Pv.x),sg=1;
        let lo=0,hi=1.4;const at=da=>({x:Pv.x+rr*Math.cos(a0+sg*da),y:Pv.y+rr*Math.sin(a0+sg*da)});for(let i=0;i<40;i++){const md=(lo+hi)/2;if(this.kneeAng(A,at(md))>75) lo=md;else hi=md;}const D=(lo+hi)/2;
        return {at:t=>at(D*t),turn:t=>D*t/R,pivot:Pv,r:rr};},
      vleg(A,t,tb){const K=seg(A,SEG.shin,lerp(2,30,t)),H=seg(K,SEG.thigh,lerp(4,-96,t));return {K,H,S:seg(H,SEG.torso,tb)};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"hack"],base=m.belt?-20*BK.s:m.rail!=null?-8*BK.s:0,ft=this.foot(bad,t,base),A0={x:0,y:-SEG.ankle+base},A=ft.A||ft.Ak;
        if(m.belt){const build=hx=>{const yH=lerp(A0.y-(SEG.shin+SEG.thigh)*.985,A0.y-SEG.shin*.77,t),H={x:hx,y:yH},K=ik(A,H,SEG.shin,SEG.thigh,1).e,tb=lerp(4,26,t),S=seg(H,SEG.torso,tb),Wr={x:MID+36*BK.s,y:-118*BK.s},E=ik(S,Wr,SEG.ua,ARM,1).e;
            return Object.assign({K,H,S,tb,E,Wr,L:{x:H.x,y:H.y+16*BK.s}},ft);};
          let lo=-40,hi=30;const e=hx=>com(build(hx),.2,build(hx).L).x-MID+3*BK.s,fa=e(lo);for(let i=0;i<40;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}return build((lo+hi)/2);}
        if(m.smith){const Bx=-8*BK.s,sm=lerp(0,18,t),th=lerp(4,-96,t),K=seg(A,SEG.shin,sm),H=seg(K,SEG.thigh,th),rr=Math.hypot(SEG.torso+2*BK.s,6*BK.s),tb=Math.atan2(6*BK.s,SEG.torso+2*BK.s)/R+asd((Bx-H.x)/rr);
          const S=seg(H,SEG.torso,tb),u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},bk={x:u.y,y:-u.x},B={x:S.x+u.x*2*BK.s+bk.x*6*BK.s,y:S.y+u.y*2*BK.s+bk.y*6*BK.s};return Object.assign({K,H,S,tb,E:seg(S,SEG.ua*.92,tb+200),Wr:B,L:B},ft);}
        if(m.lever){const P=this.path(m,A0);let lo=-5,hi=60;for(let i=0;i<30;i++){const md=(lo+hi)/2,s=this.vleg(A,t,md).S;if(Math.hypot(s.x-P.pivot.x,s.y-P.pivot.y)>P.r) lo=md;else hi=md;}
          const tb=(lo+hi)/2,g=this.vleg(A,t,tb),u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},fw={x:-u.y,y:u.x},Wr={x:g.S.x+fw.x*9*BK.s+u.x*3*BK.s,y:g.S.y+fw.y*9*BK.s+u.y*3*BK.s};return Object.assign(g,{tb,E:elbowOf(g.S,Wr),Wr},ft);}
        const P=this.path(m,A0),H=P.at(t),tb=m.tb+P.turn(t),S=seg(H,SEG.torso,tb),k1=ik(A,H,SEG.shin,SEG.thigh,1).e,k2=ik(A,H,SEG.shin,SEG.thigh,-1).e,K=k1.x>k2.x?k1:k2;
        const u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},fw={x:-u.y,y:u.x},Wr={x:S.x+fw.x*9*BK.s+u.x*3*BK.s,y:S.y+fw.y*9*BK.s+u.y*3*BK.s},E=elbowOf(S,Wr);return Object.assign({K,H,S,tb,E,Wr},ft);},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"hack"],base=m.belt?-20*BK.s:m.rail!=null?-8*BK.s:0;let back=ground(-105,110),front="";
        if(base) back+='<rect x="-14" y="'+f1(base)+'" width="'+(m.belt?34:42)+'" height="'+f1(-base)+'" rx="2" fill="var(--fill)"/>';
        const pts=[];for(let i=0;i<=8;i++) pts.push(this.pose(i/8,0,false,o).H);
        if(m.rail!=null||m.pend||m.lever){const u={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(j.H.x+bk.x*a+u.x*b)+','+f1(j.H.y+bk.y*a+u.y*b);
          if(!m.lever) back+='<polygon points="'+q(12.2,-8)+' '+q(12.2,62)+' '+q(18.2,62)+' '+q(18.2,-8)+'" fill="var(--fill)"/>';
          if(m.rail!=null){const P=this.path(m,{x:0,y:-SEG.ankle+base});back+=ln({x:P.line[0].x+bk.x*22-u.x*20,y:P.line[0].y+bk.y*22-u.y*20},{x:P.line[1].x+bk.x*22+u.x*80,y:P.line[1].y+bk.y*22+u.y*80},4,"var(--fill)");}
          else{const P=this.path(m,{x:0,y:-SEG.ankle}),Pv=P.pivot;back+='<circle cx="'+f1(Pv.x)+'" cy="'+f1(Pv.y)+'" r="4.5" fill="var(--l3)"/>'+ln(Pv,m.lever?j.S:j.H,4,"var(--l3)")+'<rect x="'+f1(Pv.x-2)+'" y="'+f1(Pv.y)+'" width="4" height="'+f1(-Pv.y)+'" fill="var(--fill)"/>';}
          front=trace(pts,ph<2?.6:.3);}
        else if(m.belt) front='<rect x="'+f1(j.Wr.x-1.5)+'" y="'+f1(j.Wr.y)+'" width="3" height="'+f1(-j.Wr.y)+'" fill="var(--fill)"/><circle cx="'+f1(j.Wr.x)+'" cy="'+f1(j.Wr.y)+'" r="3" fill="var(--l3)"/>'+ln(j.H,j.L,2,"var(--l3)")+disc(j.L,14)+dash({x:MID,y:-3},{x:MID,y:-160},ph<2?.6:.3);
        else{const B=j.L;back+='<rect x="'+f1(B.x-2)+'" y="-215" width="4" height="215" fill="var(--fill)"/>';front=PROP.backbar(B)+dash({x:B.x,y:-3},{x:B.x,y:-205},ph<2?.6:.3);}
        return {back, front};}},
    // Leg extension, seated: the thigh level on the seat (63 cm up, so the feet hang clear of the floor, at right angles
    // to the shin), the knee at its edge on the machine's axis, the back on a pad tilted 12°. The pad sits on the front of the shin just above the ankle and turns about the knee with it, from 85°
    // of bend to straight. Single-leg: the free leg hangs. The seat carries the body. The mistake swings the hips up off
    // the seat and leans back to kick the weight.
    legext:{vb:"-55 -180 175 186", tempo:[1,.6,1.8,.6], glow:t=>1-t, stretch:["Quads"], caps:[0,1,2,-1],
      cues:["Knees on the machine's axis, back on the pad.","Straighten fully and squeeze.","Lower slowly into a deep bend."], badText:"Don’t swing the hips up to kick the weight.",
      pose(t,ph,bad,o){o=o||{};const lift=bad?5*Math.sin(Math.PI*t):0,H={x:0,y:-63*BK.s-lift},K0=seg({x:0,y:-63*BK.s},SEG.thigh,95),K=K0,tb=-12-(bad?16*Math.sin(Math.PI*t):0),S=seg(H,SEG.torso,tb);
        const psi=lerp(190,98,t),A=seg(K,SEG.shin,psi),E=seg(S,SEG.ua,170),Wr=seg(E,ARM,175);
        const j={Ak:A,toe:seg(A,15,psi-90),K,H,S,tb,E,Wr,tc:lift>1?BAD:0};if(o.one){const A2=seg(K,SEG.shin,186);Object.assign(j,{K2:K,A2,toe2:seg(A2,15,106)});}return j;},
      scene(j,t,ph,bad,o){const K=j.K,pad=this.pad(j),pts=[];for(let i=0;i<=8;i++) pts.push(this.pad(this.pose(i/8,0,false,o)));
        const H0={x:0,y:-63*BK.s},u={x:Math.sin(-12*R),y:-Math.cos(-12*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H0.x+bk.x*a+u.x*b)+','+f1(H0.y+bk.y*a+u.y*b);
        return {back:ground(-50,120)+'<rect x="-20" y="'+f1(H0.y+12*BK.s)+'" width="'+f1(K.x+20)+'" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="'+f1(H0.y+18*BK.s)+'" width="4" height="'+f1(-H0.y-18*BK.s)+'" fill="var(--fill)"/>'
          +'<polygon points="'+q(12.2,-4)+' '+q(12.2,58)+' '+q(18.2,58)+' '+q(18.2,-4)+'" fill="var(--fill)"/>'+ln(K,pad,4,"var(--l3)")+'<circle cx="'+f1(K.x)+'" cy="'+f1(K.y)+'" r="4" fill="var(--l3)"/>',
          front:'<circle cx="'+f1(pad.x)+'" cy="'+f1(pad.y)+'" r="'+f1(4.6*BK.s)+'" fill="url(#figGear)"/>'+(bad?"":trace(pts,ph<2?.6:.3))};},
      pad(j){const d={x:(j.Ak.x-j.K.x)/SEG.shin,y:(j.Ak.y-j.K.y)/SEG.shin},fw={x:d.y,y:-d.x},o=SURF.shin.f(.1)+GAP+RIM+4.6*BK.s;return {x:j.K.x+d.x*SEG.shin*.88+fw.x*o,y:j.K.y+d.y*SEG.shin*.88+fw.y*o};}},
    // Leg curls: the knee on the machine's axis, a pad behind the lower leg just above the heel turning about it.
    // Lying: face down on a bench with the hips on its hump, the thighs along the pad, hands on the grips; the lower leg
    // curls from straight to about 80°. Seated: the thighs level under a pad, the lower leg from straight out in front
    // to tucked under the seat. Standing: on one leg with the working thigh against a pad, the lower leg curling up
    // behind; the body is solved over the standing foot as the leg lifts. The mistake lifts the hips (lying) or swings
    // the body (seated and standing).
    legcurl:{vb:"-110 -175 225 181", tempo:[1,.6,1.8,.6], glow:t=>1-t, stretch:["Hamstrings"], caps:[0,1,2,-1],
      cues:["Hips down, knees on the axis.","Curl all the way and squeeze.","Straighten slowly."], badText:"Don’t lift the hips or swing to move the weight.",
      pose(t,ph,bad,o){o=o||{};const m=o.mode||"lying",sw=bad?Math.sin(Math.PI*t):0;
        if(m==="lying"){const H={x:0,y:-61*BK.s-8*sw},K={x:-SEG.thigh*Math.cos(3*R),y:-59*BK.s},S={x:H.x+SEG.torso,y:-63*BK.s},tb=90+asd((S.y-H.y)/SEG.torso)*-1;
            const psi=lerp(268,380,t),A=seg(K,SEG.shin,psi),W={x:S.x+22*BK.s,y:-38},E=ik(S,W,SEG.ua,ARM,1).e;
            return {Ak:A,toe:seg(A,15,psi-90),K,H,S:seg(H,SEG.torso,tb),tb,E,Wr:W,tc:sw>.2?BAD:0};}
        if(m==="seated"){const H={x:0,y:-57*BK.s},tb=-15-(bad?14*sw:0),S=seg(H,SEG.torso,tb),K=seg(H,SEG.thigh,92),psi=lerp(95,198,t),A=seg(K,SEG.shin,psi),E=seg(S,SEG.ua,165),Wr=seg(E,ARM,110);
            return {Ak:A,toe:seg(A,15,psi-80),K,H,S,tb,E,Wr,tc:sw>.2?BAD:0};}
        const self=this,build=hx=>{const H={x:hx,y:-SEG.ankle-(SEG.shin+SEG.thigh)*.99},tb=12+(bad?14*sw:0),S=seg(H,SEG.torso,tb),K=seg(H,SEG.thigh,176),psi=lerp(180,282,t),A=seg(K,SEG.shin,psi),A2={x:0,y:-SEG.ankle},K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;
          const Wr={x:K.x+16,y:K.y-60},E=elbowOf(S,Wr);return {Ak:A,toe:seg(A,15,psi-80),K,H,S,tb,E,Wr,A2,K2,toe2:{x:A2.x+12,y:A2.y},tc:sw>.2?BAD:0};};
        // both legs count in the balance; the standing one carries it
        let lo=-30,hi=30;const e=hx=>{const j=build(hx);return com(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0).x-MID;},fa=e(lo);for(let i=0;i<40;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}
        const j=build((lo+hi)/2);return j;},
      pad(j){const d={x:(j.Ak.x-j.K.x)/SEG.shin,y:(j.Ak.y-j.K.y)/SEG.shin},bk={x:-d.y,y:d.x},o=SURF.shin.b(.15)+GAP+RIM+4.6*BK.s;return {x:j.K.x+d.x*SEG.shin*.85+bk.x*o,y:j.K.y+d.y*SEG.shin*.85+bk.y*o};},
      scene(j,t,ph,bad,o){const m=o.mode||"lying",K=j.K,pad=this.pad(j),pts=[];for(let i=0;i<=8;i++) pts.push(this.pad(this.pose(i/8,0,false,o)));let back=ground(-105,120);
        if(m==="lying") back+='<rect x="'+f1(K.x+4)+'" y="'+f1(-50*BK.s)+'" width="'+f1(-K.x+70)+'" height="6" rx="3" fill="var(--fill)"/><rect x="-10" y="'+f1(-44*BK.s)+'" width="4" height="'+f1(44*BK.s)+'" fill="var(--fill)"/><rect x="50" y="'+f1(-44*BK.s)+'" width="4" height="'+f1(44*BK.s)+'" fill="var(--fill)"/>';
        else if(m==="seated"){const H0={x:0,y:-57*BK.s},u={x:Math.sin(-15*R),y:-Math.cos(-15*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H0.x+bk.x*a+u.x*b)+','+f1(H0.y+bk.y*a+u.y*b);
          back+='<rect x="-20" y="'+f1(H0.y+12*BK.s)+'" width="'+f1(K.x+20)+'" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="'+f1(H0.y+18*BK.s)+'" width="4" height="'+f1(-H0.y-18*BK.s)+'" fill="var(--fill)"/><polygon points="'+q(12.2,-4)+' '+q(12.2,58)+' '+q(18.2,58)+' '+q(18.2,-4)+'" fill="var(--fill)"/>'
            +'<rect x="'+f1(K.x-24)+'" y="'+f1(K.y-SURF.thigh.f(.1)-GAP-RIM-7)+'" width="26" height="7" rx="3.5" fill="var(--fill)"/>';}
        else back+='<rect x="'+f1(K.x+8)+'" y="'+f1(K.y-14)+'" width="7" height="22" rx="3.5" fill="var(--fill)"/><rect x="'+f1(K.x+14)+'" y="'+f1(K.y-60)+'" width="4" height="'+f1(-K.y+60)+'" fill="var(--fill)"/>';
        back+=ln(K,pad,4,"var(--l3)")+'<circle cx="'+f1(K.x)+'" cy="'+f1(K.y)+'" r="4" fill="var(--l3)"/>';
        return {back, front:'<circle cx="'+f1(pad.x)+'" cy="'+f1(pad.y)+'" r="'+f1(4.6*BK.s)+'" fill="url(#figGear)"/>'+(bad?"":trace(pts,ph<2?.6:.3))};}},
    // Calf raises. The ball of the foot rests on the edge of a step and stays put; the foot turns about it, from the
    // heel 14° below level (a full stretch) to 26° above. Standing: the body stays straight and leans just enough, frame
    // by frame, that the centre of mass of body and load is over the ball of the foot, the only support (machine: pads
    // on the shoulders; Smith: a bar on the back; single-leg: the other foot hooked behind). Seated: the knees bent 90°
    // under a pad (or dumbbells on them), so the ankle lifts the knee. Donkey: hips bent 90°, forearms on a pad, legs
    // straight. Tibialis raise: the back against a wall, heels on the floor ahead; the toes lift by turning about the
    // heel. The mistake bends the knees to bounce.
    calf:{vb:"-80 -215 175 221", tempo:[.9,.8,1.6,.7], glow:t=>1-t, stretch:["Calves"], caps:[0,1,2,-1],
      cues:["Balls of the feet on the edge.","Rise all the way onto the toes.","Lower slowly into a deep stretch."], badText:"Don’t bend the knees to bounce the weight up.",
      M:{bw:{load:0},machine:{load:.8,pads:1},smith:{load:.6,bar:1},single:{load:0,one:1},seated:{seat:1},sdb:{seat:1,db:1},donkey:{donkey:1},tib:{tib:1}},
      step:10,
      // the ankle for a foot turned by a (degrees, + heel up) about its ball at B
      ankle(B,a){const r=a*R,t={x:Math.cos(r),y:Math.sin(r)},up={x:t.y,y:-t.x};const A={x:B.x-t.x*14.5*BK.s+up.x*SEG.ankle,y:B.y-t.y*14.5*BK.s+up.y*SEG.ankle};return {A,toe:{x:A.x+t.x*15,y:A.y+t.y*15}};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"bw"],B={x:MID,y:-this.step*BK.s},a=lerp(-14,26,t),kb=bad?24*Math.sin(Math.PI*t):0;
        if(m.tib){const Hp={x:0,y:0},r=-lerp(0,28,t)*R,tt={x:Math.cos(r),y:Math.sin(r)},up={x:tt.y,y:-tt.x},A={x:Hp.x+tt.x*5.4*BK.s+up.x*SEG.ankle,y:Hp.y+tt.y*5.4*BK.s+up.y*SEG.ankle},toe={x:A.x+tt.x*15,y:A.y+tt.y*15};
          const lean=-16,K=seg(A,SEG.shin,lean),H=seg(K,SEG.thigh,lean),S=seg(H,SEG.torso,lean),E=seg(S,SEG.ua,182),Wr=seg(E,ARM,180);return {Ak:A,toe,K,H,S,tb:lean,E,Wr};}
        const f=this.ankle(B,a);
        if(m.seat){const H={x:MID-SEG.thigh*.98,y:-57*BK.s},K=ik(f.A,H,SEG.shin,SEG.thigh,1).e,S=seg(H,SEG.torso,6),E=seg(S,SEG.ua,170),Wr=m.db?{x:K.x-4,y:K.y-14*BK.s}:seg(E,ARM,150);
          return {Ak:f.A,toe:f.toe,K,H,S,tb:6,E,Wr};}
        if(m.donkey){const H={x:f.A.x+Math.sin(4*R)*(SEG.shin+SEG.thigh),y:f.A.y-Math.cos(4*R)*(SEG.shin+SEG.thigh)},K={x:(f.A.x+H.x)/2,y:(f.A.y+H.y)/2},S=seg(H,SEG.torso,84),E={x:S.x,y:S.y+SEG.ua},Wr={x:E.x+ARM,y:E.y};
          return {Ak:f.A,toe:f.toe,K,H,S,tb:84,E,Wr,rest:E.y};}
        const build=lean=>{const K=seg(f.A,SEG.shin,lean+kb*.5),H=seg(K,SEG.thigh,lean-kb*.5),S=seg(H,SEG.torso,lean),j={Ak:f.A,toe:f.toe,K,H,S,tb:lean};
          // machine: the pads on the shoulders, the hands on their handles
          if(m.bar){j.E=seg(S,SEG.ua*.92,lean+200);j.Wr={x:S.x-6*BK.s,y:S.y-2*BK.s};j.L=j.Wr;}
          else if(m.pads){j.L={x:S.x,y:S.y-3*BK.s};j.Wr={x:S.x+9*BK.s,y:S.y+3*BK.s};j.E=elbowOf(S,j.Wr);}else{j.E=seg(S,SEG.ua,176);j.Wr=seg(j.E,ARM,174);}
          if(m.one){j.K2=seg(H,SEG.thigh,lean+186);j.A2=seg(j.K2,SEG.shin,lean+262);j.toe2=seg(j.A2,14,lean+170);const P={x:MID+30*BK.s,y:-112*BK.s};j.Wr=P;j.E=elbowOf(S,P);}if(bad&&t>.15) j.uc=0;return j;};
        return balance(build,B.x,-15,m.one?5:15,m.load);},
      tk(o){return this.M[o.mode||"bw"].tib?null:this.step*BK.s;},   // the block's height under the balls of the feet
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"bw"],h=this.step*BK.s;let back=ground(-75,100),front="";
        if(m.tib) back+='<rect x="-60" y="-215" width="6" height="215" fill="var(--fill)"/>';
        else back+='<rect x="'+f1(MID-5)+'" y="'+f1(-h)+'" width="26" height="'+f1(h)+'" rx="2" fill="var(--fill)"/>';
        if(m.seat){back+='<rect x="'+f1(j.H.x-20)+'" y="'+f1(-45*BK.s)+'" width="36" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(j.H.x-4)+'" y="'+f1(-39*BK.s)+'" width="4" height="'+f1(39*BK.s)+'" fill="var(--fill)"/>';
          front=m.db?PROP.db(j.Wr):'<rect x="'+f1(j.K.x-16)+'" y="'+f1(j.K.y-SURF.thigh.f(0)-GAP-RIM-2.5)+'" width="24" height="6" rx="3" fill="url(#figGear)"/>';}
        else if(m.donkey) back+='<rect x="'+f1(j.E.x-6)+'" y="'+f1(j.rest+5)+'" width="'+f1(ARM+14)+'" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(j.E.x+ARM*.5)+'" y="'+f1(j.rest+11)+'" width="4" height="'+f1(-j.rest-11)+'" fill="var(--fill)"/>';
        else if(m.pads) front='<rect x="'+f1(j.L.x-10)+'" y="'+f1(j.L.y-6)+'" width="20" height="7" rx="3.5" fill="url(#figGear)"/>';
        else if(m.bar){back+='<rect x="'+f1(j.Wr.x-2)+'" y="-215" width="4" height="215" fill="var(--fill)"/>';front=PROP.backbar(j.Wr);}
        else if(m.one) back+='<rect x="'+f1(MID+30*BK.s-2)+'" y="'+f1(-112*BK.s-4)+'" width="4" height="'+f1(112*BK.s+4)+'" fill="var(--fill)"/>';
        return {back, front:front+(m.tib?"":dash({x:MID,y:-h-3},{x:MID,y:-200},ph<2?.5:.25))};}},
    // Hip thrusts and glute bridges. Hip thrust: the upper back on a bench's edge (the shoulders pivot there), feet flat;
    // the hips rise on a circle about the shoulders until shoulder, hip and knee line up level with the shins upright,
    // and the bar on the hip crease rides with them. Smith: the bar on a vertical rail, so the hips rise straight up and
    // the back slides on the bench's edge. Machine: a pad over the hips. Glute bridge: the shoulders on the floor, the
    // hips rising until shoulder, hip and knee line up. Single-leg: the free leg held in line with its thigh. The feet
    // and the shoulders carry the body. The mistake arches the lower back past that line.
    hipthrust:{vb:"-56 -114 190 132", tempo:[1,.8,1.4,.6], glow:t=>1-t, stretch:["Glutes"], caps:[0,1,2,-1],
      cues:["Upper back on the bench, chin tucked.","Drive through the heels to a straight line.","Lower under control."], badText:"Don’t arch the lower back; finish with the glutes.",
      M:{bar:{bench:1,load:1},single:{bench:1,one:1},smith:{bench:1,load:1,smith:1},machine:{bench:1,pad:1},bridge:{},sbridge:{one:1}},
      geom(m){if(m.bench){const S={x:0,y:-SEG.ankle-SEG.shin},H1={x:SEG.torso,y:S.y},K1={x:H1.x+Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-Math.pow(-SEG.ankle-SEG.shin-H1.y,2))),y:-SEG.ankle-SEG.shin},A={x:K1.x,y:-SEG.ankle};return {S,A,H1,low:-18*BK.s};}
        const S={x:0,y:-(10+3*BK.chest)*BK.s},L=SEG.torso+SEG.thigh,dy=-SEG.ankle-SEG.shin-S.y,c=Math.sqrt(L*L-dy*dy),K1={x:S.x+c,y:S.y+dy},H1={x:S.x+c*SEG.torso/L,y:S.y+dy*SEG.torso/L},A={x:K1.x,y:-SEG.ankle};return {S,A,H1,low:-(9+4*BK.hips)*BK.s};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"bar"],g=this.geom(m);let S=g.S,H;
        if(m.smith){const y=lerp(g.low,g.H1.y,t);H={x:g.H1.x,y:y-(bad?6*smooth01((t-.6)/.4):0)};S={x:H.x-Math.sqrt(Math.max(0,SEG.torso*SEG.torso-Math.pow(H.y-S.y,2))),y:S.y};}
        else{const a1=Math.atan2(g.H1.y-S.y,g.H1.x-S.x),a0=Math.asin(Math.max(-1,Math.min(1,(g.low-S.y)/SEG.torso))),a=lerp(a0,a1,t)-(bad?14*R*smooth01((t-.6)/.4):0);H={x:S.x+SEG.torso*Math.cos(a),y:S.y+SEG.torso*Math.sin(a)};}
        const k1=ik(g.A,H,SEG.shin,SEG.thigh,1).e,k2=ik(g.A,H,SEG.shin,SEG.thigh,-1).e,K=k1.y<k2.y?k1:k2,tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R;
        const u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},fw=m.smith?{x:0,y:-1}:{x:-u.y,y:u.x},B={x:H.x+fw.x*(SURF.torso.f(.05)+GAP+RIM+(m.pad?3:9)*BK.s),y:H.y+fw.y*(SURF.torso.f(.05)+GAP+RIM+(m.pad?3:9)*BK.s)};   // Smith: the bar straight above the hips
        // hands on the bar, the pad or the hips: the elbows bend down beside the trunk; on the floor the arms lie long
        const fl=!m.bench&&!m.load,Wr=m.load||m.bench?B:(()=>{const q={x:(SEG.ua+ARM)*.96,y:-3.5*BK.s-S.y},l=Math.hypot(q.x,q.y),r=(SEG.ua+ARM)*.995;return {x:S.x+q.x/l*r,y:S.y+q.y/l*r};})(),E=fl?elbowOf(S,Wr):(()=>{const e1=ik(S,Wr,SEG.ua,ARM,1).e,e2=ik(S,Wr,SEG.ua,ARM,-1).e;return e1.y>e2.y?e1:e2;})(),j={A:g.A,K,H,S,tb,E,Wr,L:B,curve:bad?-7*smooth01((t-.6)/.4):0,tc:bad&&t>.7?BAD:0};
        if(!m.bench){let lo=0,hi=70;for(let i=0;i<30;i++){const md=(lo+hi)/2;j.nk=md;if(Math.max(...headAt(j).map(p=>p.y))>.5) lo=md;else hi=md;}j.nk=hi;}   // the back of the head on the floor
        if(m.one){const th={x:(K.x-H.x)/SEG.thigh,y:(K.y-H.y)/SEG.thigh},K2={x:H.x+th.x*SEG.thigh*.98,y:H.y+th.y*SEG.thigh*.98-2},A2={x:K2.x+th.x*SEG.shin,y:K2.y+th.y*SEG.shin};Object.assign(j,{K2,A2,toe2:{x:A2.x+th.y*13+th.x*4,y:A2.y-th.x*13+th.y*4}});}   // the toes up, toward the shin

        return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"bar"],g=this.geom(m),pts=[];for(let i=0;i<=8;i++) pts.push(this.pose(i/8,0,false,o).H);let back=ground(-50,120),front="";
        if(m.bench) back+='<rect x="-50" y="'+f1(g.S.y+6*BK.s)+'" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-42" y="'+f1(g.S.y+12*BK.s)+'" width="4" height="'+f1(-g.S.y-12*BK.s)+'" fill="var(--fill)"/><rect x="-12" y="'+f1(g.S.y+12*BK.s)+'" width="4" height="'+f1(-g.S.y-12*BK.s)+'" fill="var(--fill)"/>';
        if(m.smith){back+='<rect x="'+f1(j.L.x-2)+'" y="-105" width="4" height="105" fill="var(--fill)"/>';front=disc(j.L,20);}
        else if(m.pad) front='<rect x="'+f1(j.L.x-14)+'" y="'+f1(j.L.y-4)+'" width="28" height="8" rx="4" fill="url(#figGear)"/>'+ln(j.L,{x:j.L.x+40,y:-6},3,"var(--l3)");
        else if(m.load) front=disc(j.L,20);
        const ln3=dash(j.S,{x:j.S.x+(j.K.x-j.S.x)*1.06,y:j.S.y+(j.K.y-j.S.y)*1.06},t>.8?(bad?.95:.8):.25,bad?BAD:GUIDE);
        return {back, front:front+ln3};}},
    // ===== batch D2: bodyweight legs and hips. =====
    // Kneeling knee work, the body straight from knee to head (hips locked) turning about the knees. Nordic curl: knees on
    // a pad, shins flat behind with the heels hooked; the body lowers forward to 65° (the hook holds the shins down once
    // the centre of mass passes in front of the knees). Glute-ham raise: on the GHD, shins level behind with the feet on
    // the plate, knees just behind the thigh pad; the body rises about the knees from level to upright. Reverse Nordic:
    // kneeling tall, the body leans back to 45°, its centre of mass staying over the shins. The mistake bends at the hips.
    kneel:{vb:"-60 -200 180 206", tempo:[2.2,.4,1.2,.8], glow:t=>t, stretch:["Hamstrings"], caps:[0,1,2,-1],
      cues:["Hips locked, body straight from the knees.","Lower as slowly as you can.","Pull back up with the hamstrings."], badText:"Don’t bend at the hips to shorten the lever.",
      M:{nordic:{a0:0,a1:65,h:0},ghr:{a0:90,a1:0,h:92},rev:{a0:0,a1:-45,h:0}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"nordic"],h=m.h*BK.s,K={x:0,y:-h-(m.h?6:9.5)*BK.s},A={x:-SEG.shin,y:K.y+1*BK.s},th=lerp(m.a0,m.a1,t),pk=bad?(m.a1<0?-1:1)*30*smooth01(Math.sin(Math.PI*Math.min(1,t*1.4))):0;
        const H=seg(K,SEG.thigh,th),tb=th+pk,S=seg(H,SEG.torso,tb),u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},fw={x:-u.y,y:u.x},Wr={x:S.x+fw.x*16*BK.s-u.x*12*BK.s,y:S.y+fw.y*16*BK.s-u.y*12*BK.s};
        const toe=m.h?{x:A.x-4,y:A.y+14}:o.mode==="rev"?{x:A.x-15,y:A.y+3}:{x:A.x-13,y:A.y+5};
        return {Ak:A,toe,K,H,S,tb,E:elbowOf(S,Wr),Wr,tc:Math.abs(pk)>3?BAD:0};},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"nordic"],K=j.K,A=j.Ak;let back=ground(-55,120);
        if(m.h) back+='<rect x="'+f1(K.x+2)+'" y="'+f1(K.y+7*BK.s)+'" width="16" height="8" rx="4" fill="var(--fill)"/><rect x="'+f1(K.x+6)+'" y="'+f1(K.y+15*BK.s)+'" width="4" height="'+f1(-K.y-15*BK.s)+'" fill="var(--fill)"/>'
          +'<rect x="'+f1(A.x-14)+'" y="'+f1(A.y+8)+'" width="6" height="'+f1(-A.y-8)+'" fill="var(--fill)"/><rect x="'+f1(A.x-16)+'" y="'+f1(A.y-4)+'" width="10" height="16" rx="3" fill="var(--fill)"/>';
        else back+='<rect x="'+f1(8-SEG.shin)+'" y="-4" width="'+f1(SEG.shin+8)+'" height="4" rx="2" fill="var(--fill)"/>'+(o.mode==="nordic"?'<rect x="'+f1(A.x-9)+'" y="'+f1(A.y-10)+'" width="12" height="7" rx="3.5" fill="var(--l3)"/>':"");
        const pts=[];for(let i=0;i<=8;i++) pts.push(this.pose(i/8,0,false,o).S);
        return {back, front:bad?"":trace(pts,ph<2?.6:.3)};}},
    // Hamstring curls from a bridge, lying on the back: the shoulders on the floor, the hips held up so shoulder, hip and
    // knee stay in one line, the heels on sliders (or on a Swiss ball, whose top they ride as it rolls). The knees bend
    // from nearly straight to 85° as the heels draw in and the hips rise with them. The neck bends so the head stays on
    // the floor. The mistake lets the hips sag.
    bridgecurl:{vb:"-40 -118 220 124", tempo:[1.2,.5,1.6,.6], glow:t=>1-t, stretch:["Hamstrings"], caps:[0,1,2,-1],
      cues:["Bridge the hips up first.","Pull the heels in, hips high.","Slide back out slowly."], badText:"Don’t let the hips sag as the heels move.",
      M:{slider:{},ball:{ball:1}},
      at(m,al){const S={x:0,y:-(10+3*BK.chest)*BK.s},d={x:Math.cos(al),y:-Math.sin(al)},H={x:S.x+d.x*SEG.torso,y:S.y+d.y*SEG.torso},K={x:S.x+d.x*(SEG.torso+SEG.thigh),y:S.y+d.y*(SEG.torso+SEG.thigh)};
        const ay=m.ball?-(46+6)*BK.s:-SEG.ankle-1,dy=ay-K.y,A={x:K.x+Math.sqrt(Math.max(0,SEG.shin*SEG.shin-dy*dy)),y:ay},ka=Math.acos(Math.max(-1,Math.min(1,((H.x-K.x)*(A.x-K.x)+(H.y-K.y)*(A.y-K.y))/SEG.thigh/SEG.shin)))/R;return {S,H,K,A,ka};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"slider"],goal=lerp(172,m.ball?95:85,t),S0y=-(10+3*BK.chest)*BK.s,ay=m.ball?-(46+6)*BK.s:-SEG.ankle-1;let lo=Math.asin(Math.max(-1,Math.min(1,(S0y-ay)/(SEG.torso+SEG.thigh+SEG.shin)))),hi=1.2;for(let i=0;i<40;i++){const md=(lo+hi)/2;if(this.at(m,md).ka>goal) lo=md;else hi=md;}
        const g=this.at(m,(lo+hi)/2),sag=bad?8*Math.sin(Math.PI*t):0,H={x:g.H.x,y:g.H.y+sag},S=g.S,tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R;
        const q={x:(SEG.ua+ARM)*.96,y:-3.5*BK.s-S.y},l=Math.hypot(q.x,q.y),r=(SEG.ua+ARM)*.995,Wr={x:S.x+q.x/l*r,y:S.y+q.y/l*r};
        const j={Ak:g.A,toe:{x:g.A.x+5,y:g.A.y-13},K:kneeOf(g.A,H),H,S,tb,E:elbowOf(S,Wr),Wr,tc:sag>2?BAD:0};
        let a=0,b=70;for(let i=0;i<30;i++){const md=(a+b)/2;j.nk=md;if(Math.max(...headAt(j).map(p=>p.y))>.5) a=md;else b=md;}j.nk=b;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"slider"],A=j.Ak,R0=23*BK.s;let front="";
        if(m.ball) front='<circle cx="'+f1(A.x+2)+'" cy="'+f1(-R0)+'" r="'+f1(R0)+'" fill="var(--fill)" stroke="var(--l3)" stroke-width="1.5"/>';
        else front='<rect x="'+f1(A.x-9)+'" y="-2" width="16" height="2" rx="1" fill="var(--l3)"/>';
        const line=dash(j.S,{x:j.S.x+(j.K.x-j.S.x)*1.08,y:j.S.y+(j.K.y-j.S.y)*1.08},ph<2?.6:.3,bad?BAD:GUIDE);
        return {back:ground(-50,135)+(m.ball?front:""), front:(m.ball?"":front)+line};}},
    // Lunges and step-ups, one leg at a time. Reverse lunge: the front foot stays planted and the other steps back onto
    // its ball, then the hips sink until the back knee is a hand's breadth off the floor; the centre of mass stays over
    // the front foot as the step happens, then settles between the feet. Forward (and walking) lunge: the back foot stays
    // planted and the other steps forward; the centre of mass stays over the back foot until the front foot lands, then
    // moves forward as the hips sink and the back heel rolls up. Step-up: the lead foot on a 40 cm box; the body comes
    // over it (hips forward first) before the trail foot leaves the floor, then rises straight over it. Smith split squat: the bar rides a
    // vertical rail, the hips straight down. Front-foot-elevated: the front foot on a 10 cm plate, a deeper bottom. The
    // mistake lets the front heel lift.
    lunge:{vb:"-130 -205 200 211", tempo:[1.6,.5,1.4,.7], glow:t=>t, stretch:["Quads","Glutes"], caps:[0,1,2,-1],
      cues:["Long step, chest tall.","Back knee a hand's breadth off the floor.","Drive through the front foot."], badText:"Don’t let the front heel lift.",
      M:{rev:{},fwd:{fwd:1},kb:{load:.3},step:{step:1},smith:{smith:1,load:.6},ffe:{ffe:1}},
      // the back foot on its ball, as in the split squat; the front foot flat (or with its heel lifting, the mistake)
      back(){const A2={x:-75*BK.kl,y:-13*BK.s};return {A2,toe2:{x:A2.x+11.5,y:A2.y+7.1}};},
      front(bad,t,y){const f=bad?24*smooth01(t)*R:0,base=y||0;if(!f) return {A:{x:0,y:-SEG.ankle+base}};const Ak={x:BK.s*(13.5-13.5*Math.cos(f)+7*Math.sin(f)),y:base-BK.s*(13.5*Math.sin(f)+7*Math.cos(f))};return {Ak,toe:{x:Ak.x+15*Math.cos(f),y:Ak.y+15*Math.sin(f)}};},
      // a foot rolled about its ball from flat (0) to on the ball (1), the ball resting at b
      roll(b,q){const f=q*31.7*R,c=Math.cos(f),s=Math.sin(f);
        const t={x:c,y:s},up={x:t.y,y:-t.x},Ak={x:b.x-t.x*14.5*BK.s+up.x*SEG.ankle,y:b.y-t.y*14.5*BK.s+up.y*SEG.ankle};return {A2:Ak,toe2:{x:Ak.x+t.x*15,y:Ak.y+t.y*15}};},
      solve(build,target,load){return balance(build,target,-4,13,load||0);},   // the trunk stays near upright, a little forward
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"rev"],yb=(m.ffe?-51:-52)*BK.kl,yt=-86.3*BK.kl,ft=this.front(bad,t,m.ffe?-10*BK.s:0),A=ft.A||ft.Ak,wb=.35,mixT=3*BK.s*(1-wb)+(-75*BK.kl+7.8*BK.s)*wb,tall=-SEG.ankle-(SEG.shin+SEG.thigh)*.99;   // tall: the hips' height standing, before the step
        const arms=(S,tb)=>{if(m.smith){const u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},bk={x:u.y,y:-u.x},B={x:S.x+u.x*2*BK.s+bk.x*6*BK.s,y:S.y+u.y*2*BK.s+bk.y*6*BK.s};return {E:seg(S,SEG.ua*.92,tb+200),Wr:B,L:B};}const E={x:S.x,y:S.y+SEG.ua};return {E,Wr:{x:S.x,y:S.y+SEG.ua+ARM}};};
        if(m.step){const F={x:10*BK.s,y:-40*BK.s-SEG.ankle},T0={x:-34*BK.kl,y:-SEG.ankle},H0={x:-14*BK.kl,y:-84*BK.kl},H1={x:F.x-1,y:F.y-(SEG.shin+SEG.thigh)*.997},H={x:lerp(H0.x,H1.x,smooth01(t/.4)),y:lerp(H0.y,H1.y,ease(Math.max(0,Math.min(1,(t-.1)/.75))))};   // over the box first, then up
          const lift=smooth01((t-.3)/.7),T1={x:lerp(T0.x,F.x-1,lift),y:lerp(T0.y,F.y,lift)-12*Math.sin(Math.PI*lift)},Lr=(SEG.thigh+SEG.shin)*.985,dT=Math.hypot(T1.x-H.x,T1.y-H.y);
          const T=dT>Lr?{x:H.x+(T1.x-H.x)*Lr/dT,y:H.y+(T1.y-H.y)*Lr/dT}:T1;   // the trailing foot leaves the floor rather than the leg stretching
          const build=tb=>{const S=seg(H,SEG.torso,tb),a=arms(S,tb);return Object.assign({A:F,K:kneeOf(F,H),H,S,tb,K2:kneeOf(T,H),A2:T,toe2:{x:T.x+15,y:T.y+(lift>0&&lift<1?4:0)}},a);};
          return this.solve(build,lerp((F.x+MID+T0.x+MID)/2,F.x+MID,smooth01(t/.3)));}
        if(m.fwd){const B=this.back(),bf={x:B.A2.x+14.5*BK.s,y:-1},bk0=this.roll(bf,0).A2,land=.45,q=smooth01((t-land)/(1-land)),sw=Math.min(1,t/land);
          const fx=lerp(bf.x-14.5*BK.s,A.x,ease(sw)),Fa=t<land?{x:fx,y:-SEG.ankle-6*Math.sin(Math.PI*sw)}:A,bk=this.roll(bf,q);
          // a full stride can't be reached with the hips still over the back foot: in the step's second half they travel
          // forward (a controlled fall onto the front foot) until the front leg meets the floor at its own length
          const h0=B.A2.x+4*BK.s,hy=yt+4,hl=A.x-Math.sqrt(Math.max(0,Math.pow((SEG.thigh+SEG.shin)*.985,2)-Math.pow(hy-A.y,2))),fall=smooth01((sw-.45)/.55);
          const H={x:thru([0,.14,land,1],[h0,h0+.04*(Math.max(h0,hl)-h0),Math.max(h0,hl),-26*BK.kl],t),y:thru([0,land,1],[tall,yt+4,yb],t)};
          const build=tb=>{const S=seg(H,SEG.torso,tb),a=arms(S,tb),j=Object.assign({K:kneeOf(t<land?Fa:A,H),H,S,tb,K2:kneeOf(bk.A2,H),A2:bk.A2,toe2:bk.toe2},a);if(t<land) j.A=Fa;else Object.assign(j,ft);return j;};
          return this.solve(build,lerp(bk0.x+MID,mixT,(H.x-h0)/(-26*BK.kl-h0)),m.load);}   // (the balance goes forward with the hips)
        const B=this.back(),land=m.smith||m.ffe?0:.45,q=land?smooth01((t-land)/(1-land)):t,sw=land?Math.min(1,t/land):1;
        const sf=smooth01(sw*1.5)*31.7*R,air=4*Math.sin(Math.PI*sw),A2=land&&t<land?{x:lerp(0,B.A2.x,ease(sw)),y:-BK.s*14.5*Math.sin(sf)-SEG.ankle*Math.cos(sf)-air-(13*BK.s-14.5*BK.s*Math.sin(31.7*R)-SEG.ankle*Math.cos(31.7*R))*smooth01(sw*1.5)}:B.A2,toe2=land&&t<land?{x:A2.x+15*Math.cos(sf),y:A2.y+15*Math.sin(sf)}:B.toe2;
        // the front leg sinks as the back foot reaches back, so the reaching leg never needs to be longer than it is; the hips
        // go down in one way, from standing to where the foot lands and on to the bottom
        const Lr=(SEG.thigh+SEG.shin)*.985,reach=(a,x)=>a.y-Math.sqrt(Math.max(0,Lr*Lr-(a.x-x)*(a.x-x))),x1=-3*BK.kl,yL=land?reach(B.A2,x1):0,g=smooth01(t);
        const H={x:land?(t<land?lerp(2*BK.kl,x1,smooth01(sw)):lerp(x1,-26*BK.kl,ease(q))):-24*BK.kl,y:land?lerp(tall,yb,g)+(yL-lerp(tall,yb,smooth01(land)))*(t<land?smooth01(sw):1-q):lerp(yt,yb,q)};
        H.y=Math.max(H.y,reach(A2,H.x));
        const build=tb=>{const S=seg(H,SEG.torso,tb),a=arms(S,tb);return Object.assign({K:kneeOf(A,H),H,S,tb,K2:kneeOf(A2,H),A2,toe2},land?{ball2:t<land?air:0}:{},ft,a);};
        if(m.smith){const Bx=H.x+4*BK.s,rr=Math.hypot(SEG.torso+2*BK.s,6*BK.s),tb=Math.atan2(6*BK.s,SEG.torso+2*BK.s)/R+asd((Bx-H.x)/rr);return build(tb);}
        return this.solve(build,land&&t<land?MID:lerp(MID,mixT,q),m.load);},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"rev"];let back=ground(-125,70),front="";
        if(m.step) back+='<rect x="-6" y="'+f1(-40*BK.s)+'" width="48" height="'+f1(40*BK.s)+'" rx="3" fill="var(--fill)"/>';
        if(m.ffe) back+='<rect x="-9" y="'+f1(-10*BK.s)+'" width="34" height="'+f1(10*BK.s)+'" rx="2" fill="var(--fill)"/>';
        if(m.smith){back+='<rect x="'+f1(j.L.x-2)+'" y="-205" width="4" height="205" fill="var(--fill)"/>';front=PROP.backbar(j.L);}
        else if(m.load) front=PROP.kb(j.Wr);
        return {back, front:front+dash({x:j.H.x,y:j.H.y-6},{x:j.H.x,y:-34},ph===0||ph===2?.6:.3)};}},
    // Knee-forward squats. Sissy squat: up on the balls of the feet, the knees travel far forward and down while knee,
    // hip and shoulder stay in one line leaning back, the arms reaching forward; that line's lean is solved frame by frame
    // so the centre of mass stays over the balls of the feet. Wall sit: the back flat on the wall, sliding straight down
    // until the thighs are level and the shins upright, then held. Box pistol: on one leg with the other held out in
    // front, the hips sit back to a box at knee height; the trunk and arms lean forward so the centre of mass stays over
    // the standing foot. The mistake lets the hips bend (sissy), the heels lift (wall sit) or the trunk collapse (pistol).
    sissy:{vb:"-70 -205 190 211", tempo:[2,.6,1.4,.8], glow:t=>t, stretch:["Quads"], caps:[0,1,2,-1],
      cues:["Knees forward, hips straight.","Lower as far as you control.","Drive the knees back to stand."], badText:"Don’t bend at the hips; keep knee, hip and shoulder in line.",
      M:{sissy:{},wall:{wall:1},pistol:{pistol:1}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"sissy"];
        if(m.wall){const H1x=0,A={x:H1x+SEG.thigh,y:-SEG.ankle},H1={x:H1x,y:A.y-SEG.shin},H0={x:H1x,y:A.y-Math.sqrt(Math.pow((SEG.shin+SEG.thigh)*.99,2)-SEG.thigh*SEG.thigh)},H={x:H1x,y:lerp(H0.y,H1.y,t)};
          const fb=FAM.lunge.front(bad,t,0),mv=p=>({x:p.x+A.x,y:p.y}),ft=fb.A?{A}:{Ak:mv(fb.Ak),toe:mv(fb.toe)},S={x:H.x,y:H.y-SEG.torso},Af=ft.A||ft.Ak,E={x:S.x+2,y:S.y+SEG.ua},Wr={x:S.x+3,y:S.y+SEG.ua+ARM};
          return Object.assign({K:kneeOf(Af,H),H,S,tb:0,E,Wr},ft);}
        if(m.pistol){const A={x:0,y:-SEG.ankle},boxTop=-(SEG.shin+SEG.ankle)*BK.s/BK.s,H={x:lerp(-2,-24,ease(t))*BK.kl,y:lerp(-SEG.ankle-(SEG.shin+SEG.thigh)*.99,boxTop-11*BK.s,ease(t))};
          const fl=lerp(150,95,ease(t)),K2=seg(H,SEG.thigh,fl),A2=seg(K2,SEG.shin,fl),toe2=seg(A2,15,fl-90);
          const build=tb=>{const S=seg(H,SEG.torso,tb+(bad?20*Math.sin(Math.PI*t):0)),E=seg(S,SEG.ua,90),Wr=seg(E,ARM,90);return {A,K:kneeOf(A,H),H,S,tb,E,Wr,K2,A2,toe2,tc:bad&&t>.2?BAD:0};};
          return balance(build,MID,-10,70,0);}
        const B={x:13.5*BK.s+0,y:0},f=FAM.calf.ankle(B,lerp(0,32,t)),sh=lerp(4,64,t);
        const build=lean=>{const K=seg(f.A,SEG.shin,sh),hb=bad?28*Math.sin(Math.PI*t):0,H=seg(K,SEG.thigh,-lean),S=seg(H,SEG.torso,-lean+hb),E=seg(S,SEG.ua,90-lean*.3),Wr=seg(E,ARM,90-lean*.3);return {Ak:f.A,toe:f.toe,K,H,S,tb:-lean+hb,E,Wr,tc:hb>3?BAD:0};};
        return balance(build,B.x,-20,80,0);},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"sissy"];let back=ground(-65,120),front="";
        if(m.wall){const x=-SURF.torso.b(.5)-GAP-RIM-1;back+='<rect x="'+f1(x-6)+'" y="-205" width="6" height="205" fill="var(--fill)"/>';}
        else if(m.pistol){const top=-(SEG.shin+SEG.ankle);back+='<rect x="'+f1(-24*BK.kl-20)+'" y="'+f1(top)+'" width="30" height="'+f1(-top)+'" rx="3" fill="var(--fill)"/>';}
        else front=dash({x:13.5*BK.s,y:-3},{x:13.5*BK.s,y:-190},ph<2?.5:.25);
        return {back, front};}},
    // Hip extensions. 45° back extension: the legs straight along the bench, feet on the plate, the pad just below the
    // hips; the trunk rises about the hips from hanging straight down to in line with the legs, no further. Reverse
    // hyperextension: chest on a high bench, hips at its edge, the straight legs swing from hanging to level. Superman:
    // face down, arms overhead; chest and legs lift off the floor together, the belly staying down. Cable pull-through:
    // facing away from a low pulley, the rope between the legs; a hip hinge, the lean solved with the cable's pull counted.
    // Glute kickback: on one leg, an ankle strap from a low pulley ahead, the leg (knee soft) sweeping back from just
    // behind the standing foot, so it never scrapes the floor; the body solved
    // over the standing foot with the pull counted. Donkey kick: on hands and knees, one knee bent 90°, the thigh rising to
    // level with the back. Reverse plank: hands behind under the shoulders, heels down, the hips rising until shoulder,
    // hip and ankle line up. The mistake arches past the line.
    hipext:{vb:"-95 -175 210 181", tempo:[1.2,.6,1.6,.6], glow:t=>1-t, stretch:["Glutes","Hamstrings"], caps:[0,1,2,-1],
      cues:["Hinge at the hips, back flat.","Squeeze the glutes to the top.","Lower under control."], badText:"Don’t arch the lower back past a straight line.",
      M:{hyper:{},revhyper:{},superman:{},pull:{k:.2},kick:{k:.05},donkey:{},plank:{}},
      pose(t,ph,bad,o){o=o||{};const mode=o.mode||"hyper",ov=bad?smooth01((t-.6)/.4):0;
        if(mode==="hyper"){const d={x:Math.sin(45*R),y:-Math.cos(45*R)},A={x:-46*BK.s,y:-40*BK.s},K={x:A.x+d.x*SEG.shin,y:A.y+d.y*SEG.shin},H={x:K.x+d.x*SEG.thigh,y:K.y+d.y*SEG.thigh},tb=lerp(122,45,t)-22*ov,S=seg(H,SEG.torso,tb);
          const u={x:Math.sin(tb*R),y:-Math.cos(tb*R)},fw={x:-u.y,y:u.x},Wr={x:S.x+fw.x*14*BK.s-u.x*14*BK.s,y:S.y+fw.y*14*BK.s-u.y*14*BK.s};
          return {Ak:A,toe:{x:A.x+12,y:A.y+8},K,H,S,tb,E:elbowOf(S,Wr),Wr,curve:-8*ov,tc:ov>.2?BAD:0,d};}
        if(mode==="revhyper"){const top=-100*BK.s,H={x:0,y:top-SURF.torso.f(.1)-GAP-RIM},S={x:SEG.torso,y:H.y},phi=lerp(182,270,t)+22*ov,K=seg(H,SEG.thigh,phi),A=seg(K,SEG.shin,phi),Wr={x:S.x+30*BK.s,y:top+22*BK.s};
          return {Ak:A,toe:seg(A,15,phi-90),K,H,S,tb:90,E:elbowOf(S,Wr),Wr,curve:-8*ov,tc:ov>.2?BAD:0,top};}
        if(mode==="superman"){let fm=0;for(let q=0;q<=1;q+=.02) fm=Math.max(fm,SURF.torso.f(q));const lift=lerp(0,10,t)+8*ov,H={x:0,y:-fm-GAP-RIM},tb=90-lift,S=seg(H,SEG.torso,tb),lt=270+lift*.9,K=seg(H,SEG.thigh,lt),A=seg(K,SEG.shin,lt),E=seg(S,SEG.ua,tb-4),Wr=seg(E,ARM,tb-4);
          return {Ak:A,toe:seg(A,15,lt+10),K,H,S,tb,E,Wr,curve:-lift*.5,tc:ov>.2?BAD:0};}
        if(mode==="donkey"){const H={x:0,y:-6*BK.s-SEG.thigh},S={x:0,y:0},sh=-(SEG.ua+SEG.fa)*.99-HFL*BK.s;let Sx=Math.sqrt(Math.max(0,SEG.torso*SEG.torso-Math.pow(sh-H.y,2)));const Sp={x:Sx,y:sh},tb=Math.atan2(Sp.x-H.x,-(Sp.y-H.y))/R;
          const K2={x:H.x,y:-6*BK.s},A2={x:H.x-SEG.shin,y:-5*BK.s},th=lerp(178,272,t)+18*ov,K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th+90),Wr={x:Sp.x,y:-HFL*BK.s};
          return {Ak:A,toe:seg(A,15,lerp(th+90,th,t)),K,H,S:Sp,tb,E:{x:Sp.x+(Wr.x-Sp.x)*SEG.ua/(SEG.ua+SEG.fa),y:Sp.y+(Wr.y-Sp.y)*SEG.ua/(SEG.ua+SEG.fa)},Wr,palm:0,K2,A2,toe2:{x:A2.x-12,y:A2.y+3},curve:-8*ov,tc:ov>.2?BAD:0};}
        if(mode==="plank"){const Wr={x:0,y:-HFL*BK.s};let S={x:0,y:-(SEG.ua+SEG.fa)*.99-HFL*BK.s};const L=SEG.torso+SEG.thigh+SEG.shin,A={x:S.x+Math.sqrt(L*L-Math.pow(-SEG.ankle-S.y,2)),y:-SEG.ankle},dl={x:(A.x-S.x)/L,y:(A.y-S.y)/L};
          const top={x:S.x+dl.x*SEG.torso,y:S.y+dl.y*SEG.torso},Lg=(SEG.thigh+SEG.shin)*.995,low={x:A.x-Math.sqrt(Lg*Lg-Math.pow(A.y+12*BK.s,2)),y:-12*BK.s},H={x:lerp(low.x,top.x,ease(t)),y:lerp(low.y,top.y,ease(t))-6*ov};
          // the hands and heels stay planted: the shoulder sits a straight arm from the hands and a trunk's length from the hips
          const ra=Math.hypot(S.x-Wr.x,S.y-Wr.y),dd=Math.hypot(H.x-Wr.x,H.y-Wr.y),aa=(ra*ra-SEG.torso*SEG.torso+dd*dd)/(2*dd),hh=Math.sqrt(Math.max(0,ra*ra-aa*aa)),ux=(H.x-Wr.x)/dd,uy=(H.y-Wr.y)/dd;
          S={x:Wr.x+ux*aa+uy*hh,y:Wr.y+uy*aa-ux*hh};if(S.y>Wr.y-10) S={x:Wr.x+ux*aa-uy*hh,y:Wr.y+uy*aa+ux*hh};const tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R;
          const k1=ik(A,H,SEG.shin,SEG.thigh,1).e,k2=ik(A,H,SEG.shin,SEG.thigh,-1).e,K=k1.y<k2.y?k1:k2;
          return {Ak:A,toe:{x:A.x+5,y:A.y-13},K,H,S,tb,E:{x:S.x+(Wr.x-S.x)*SEG.ua/(SEG.ua+SEG.fa),y:S.y+(Wr.y-S.y)*SEG.ua/(SEG.ua+SEG.fa)},Wr,palm:0,curve:6*ov,tc:ov>.2?BAD:0,line:[S,A]};}
        if(mode==="pull"){const P={x:-70*BK.s,y:-8},self=this,mk=(sh,q)=>{const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,sh),H=seg(K,SEG.thigh,sh-16),tb=lerp(4,62,q),S=seg(H,SEG.torso,tb),r=(SEG.ua+ARM)*.97,W=seg(S,r,lerp(172,212,q));return {A,K,H,S,tb,E:elbowOf(S,W),Wr:W};};
          const F=j=>{const dx=P.x-j.Wr.x,dy=P.y-j.Wr.y,l=Math.hypot(dx,dy);return {x:dx/l*.2,y:dy/l*.2,at:j.Wr};},sh=balanceF(v=>mk(v,t),MID,-25,35,0,F),j=mk(sh,t);if(bad){j.curve=-6*ov;j.tc=ov>.2?BAD:0;}j.P=P;return j;}
        const P={x:60*BK.s,y:-8},self=this,mk=hx=>{const A2={x:0,y:-SEG.ankle},H={x:hx,y:-SEG.ankle-(SEG.shin+SEG.thigh)*.99},tb=16,S=seg(H,SEG.torso,tb),ang=lerp(190,216,t)+18*ov,K=seg(H,SEG.thigh,ang),A=seg(K,SEG.shin,ang+10),
            Wr={x:S.x+30*BK.s,y:S.y+12*BK.s};return {Ak:A,toe:seg(A,15,ang-80),K,H,S,tb,E:elbowOf(S,Wr),Wr,K2:kneeOf(A2,H),A2,toe2:{x:A2.x+12,y:A2.y},curve:-6*ov,tc:ov>.2?BAD:0};};
        const cp=hx=>{const j=mk(hx),c=com(Object.assign({},j,{A:j.A2,K:j.K2,Ak:null,toe:null,K2:j.K,A2:j.Ak,toe2:j.toe}),0),dx=P.x-j.Ak.x,dy=P.y-j.Ak.y,l=Math.hypot(dx,dy),fx=dx/l*.05,fy=dy/l*.05;return (c.x+j.Ak.x*fy-j.Ak.y*fx)/(1+fy);};
        let lo=-30,hi=30;const fa=cp(lo)-MID;for(let i=0;i<40;i++){const md=(lo+hi)/2;if((cp(md)-MID<0)===(fa<0)) lo=md;else hi=md;}const j=mk((lo+hi)/2);j.P=P;return j;},
      scene(j,t,ph,bad,o){const mode=o.mode||"hyper";let back=ground(-90,120),front="";
        if(mode==="hyper"){const pad={x:j.H.x-j.d.x*6+j.d.y*-1*(SURF.thigh.f(1)+GAP+RIM+4),y:j.H.y-j.d.y*6+j.d.x*(SURF.thigh.f(1)+GAP+RIM+4)};
          back+=ln({x:j.Ak.x-8,y:j.Ak.y+10},{x:pad.x,y:pad.y+6},6,"var(--fill)")+'<rect x="'+f1(pad.x-2)+'" y="'+f1(pad.y)+'" width="4" height="'+f1(-pad.y)+'" fill="var(--fill)"/><circle cx="'+f1(pad.x)+'" cy="'+f1(pad.y)+'" r="6" fill="var(--fill)"/>';}
        else if(mode==="revhyper") back+='<rect x="-8" y="'+f1(j.top)+'" width="74" height="6" rx="3" fill="var(--fill)"/><rect x="50" y="'+f1(j.top+6)+'" width="4" height="'+f1(-j.top-6)+'" fill="var(--fill)"/>';
        else if(mode==="pull"){back+=stack(j.P.x-26,j.P,j.Wr,this.pose(0,0,false,o).Wr)+'<circle cx="'+f1(j.P.x)+'" cy="'+f1(j.P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,j.P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else if(mode==="kick"){back+=stack(j.P.x+8,j.P,j.Ak,this.pose(0,0,false,o).Ak)+'<circle cx="'+f1(j.P.x)+'" cy="'+f1(j.P.y)+'" r="5" fill="var(--fill)"/><rect x="'+f1(j.Wr.x-2)+'" y="'+f1(j.Wr.y)+'" width="4" height="'+f1(-j.Wr.y)+'" fill="var(--fill)"/>'+ln(j.Ak,j.P,2,"var(--l3)");}
        else if(mode==="plank") front=dash(j.line[0],j.line[1],t>.8?(bad?.95:.8):.25,bad?BAD:GUIDE);
        return {back, front};}},
    // ===== batch D3: hip work out to the side, seen from the front (or from behind and above). =====
    // Hip abduction and adduction machines, seated: the thighs point forward on the pads, so from the front the knees
    // show end-on; they swing apart (abduction, pads outside the knees) or together (adduction, pads inside) on level
    // circles about the hips, the shins hanging straight below them on the footrests. The seat carries the body. The
    // mistake rocks the trunk forward to move the pads.
    hipmach:{vb:"-75 -170 150 176", tempo:[1,.6,1.6,.6], glow:t=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Sit tall, back on the pad.","Push the knees out against the pads.","Return slowly."], badText:"Don’t rock the trunk forward to move the pads.",
      pose(t,ph,bad,o){o=o||{};const add=o.mode==="add",a=lerp(add?40:4,add?4:40,t),lam=bad?18*Math.sin(Math.PI*t):0,Hc=v3(0,42+15*BK.s,0),j=body3(Hc,v3(0,Math.cos(lam*R),Math.sin(lam*R)),v3(0,-Math.sin(lam*R),Math.cos(lam*R)));
        const dy=Hc.y-SEG.ankle-SEG.shin,h=Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-dy*dy));j.kn=[];j.an=[];
        [0,1].forEach(i=>{const H=j.hip[i],sg=i?1:-1;j.kn[i]=v3(H.x+sg*h*Math.sin(a*R),H.y-dy,H.z+h*Math.cos(a*R));j.an[i]=v3(j.kn[i].x,SEG.ankle,j.kn[i].z);
          arm3(j,i,v3(H.x+sg*8*BK.s,H.y+6*BK.s,H.z+6*BK.s),vu(v3(sg,0,-1)));});
        if(bad&&t>.15) j.tc=BAD;j.add=add;return j;},
      scene(j,t,ph,bad,o){const Sc=PJ(j.Sc);let back=ground(-75,75)+'<rect x="-24" y="-42" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-2" y="-36" width="4" height="36" fill="var(--fill)"/><rect x="-15" y="'+f1(Sc.y-8)+'" width="30" height="'+f1(-42-Sc.y+8)+'" rx="4" fill="var(--fill)"/>',front="";
        [0,1].forEach(i=>{const K=PJ(j.kn[i]),sg=i?1:-1,o2=(FW.th.f(0)+1.2)*BK.thigh*BK.s+4,x=K.x+sg*(j.add?-o2:o2);front+='<rect x="'+f1(x-3.5)+'" y="'+f1(K.y-9)+'" width="7" height="18" rx="3.5" fill="url(#figGear)"/>';back+=ln({x,y:K.y},{x,y:-2},3,"var(--l3)");});
        return {back, front};}},
    // Standing cable hip work, an ankle strap on one leg, the other leg standing. Abduction: the straight working leg
    // sweeps out to the side to about 40°, the cable from a low pulley on the far side; adduction: from out to the side
    // across in front of the standing leg, the pulley on its own side. The free hand holds the tower. The body leans as
    // one piece over the standing foot so the floor's centre of pressure, the cable's pull counted, stays under it; the
    // cable stays taut and the stack rises with the ankle. The mistake leans the trunk to swing the leg higher.
    cablehip:{vb:"-95 -230 190 236", tempo:[1,.6,1.6,.6], glow:t=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Tall on the standing leg, hips level.","Sweep the leg out, toes forward.","Return under control."], badText:"Don’t lean the trunk to swing the leg higher.",
      M:{abd:{g0:3,g1:40,P:[48,10,4]},add:{g0:28,g1:-16,P:[-48,10,4]}},
      build(m,t,del,bad){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),O=j.an[1],c=Math.cos(del*R),s=Math.sin(del*R),rp=p=>{const d=vs(p,O);return va(O,v3(d.x*c-d.y*s,d.x*s+d.y*c,d.z));},rv=d=>v3(d.x*c-d.y*s,d.x*s+d.y*c,d.z);
        j.Hc=rp(j.Hc);j.Sc=rp(j.Sc);j.u=rv(j.u);j.l=rv(j.l);j.sh=j.sh.map(rp);j.hip=j.hip.map(rp);j.kn[1]=ik3(j.an[1],j.hip[1],SEG.shin,SEG.thigh,j.f);
        const g=lerp(m.g0,m.g1,t)+(bad?18*smooth01(t):0),cross=m.g1<0?Math.max(0,-g)/16:0,L=(SEG.shin+SEG.thigh)*.995,dv=vu(v3(-Math.sin(g*R),-Math.cos(g*R),.25*cross+.04)),H=j.hip[0];
        j.an[0]=va(H,vm(dv,L));j.kn[0]=va(H,vm(dv,SEG.thigh));j.legf=j.f;
        const Pp=v3(m.P[0],m.P[1],m.P[2]),post=v3(Pp.x+(Pp.x>0?-4:4),0,4),gi=Pp.x>0?1:0,S0=(gi?1:-1)*18.5*BK.s*(BK.sh||1),Sy=FAM.lateral.stand()+SEG.torso,dx=post.x-S0,W=v3(post.x,Sy-Math.sqrt(Math.max(0,Math.pow((SEG.ua+ARM)*.95,2)-dx*dx-16)),post.z);   // the grip stays put on the post
        arm3(j,gi,W,vm(j.u,-1));arm3(j,1-gi,va(j.Hc,va(vm(j.l,(gi?-17:17)*BK.s),v3(0,14*BK.s,4))),vu(va(vm(j.l,gi?-1:1),vm(j.f,-1))));j.grip=W;j.P=Pp;if(bad&&t>.2) j.tc=BAD;return j;},
      lean(m,t,bad){let lo=-15,hi=15;const e=dl=>{const j=this.build(m,t,dl,bad);return cop3(j,v3(1,0,0),[],[pull(j.an[0],j.P,.05)])-j.an[1].x;},fa=e(lo);
        for(let i=0;i<36;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}return (lo+hi)/2;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"abd"];return this.build(m,t,this.lean(m,t,bad),bad);},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"abd"],P=j.P,j0=this.pose(0,0,false,o),x=P.x>0?P.x+4:P.x-22,rise=Math.max(0,vl(vs(j.an[0],P))-vl(vs(j0.an[0],P)));
        return {back:ground(-90,90)+'<rect x="'+f1(P.x>0?P.x+22:P.x-26)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(x,PJ(P),rise)+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/><rect x="'+f1(PJ(j.grip).x-2)+'" y="'+f1(PJ(j.grip).y-4)+'" width="4" height="'+f1(-PJ(j.grip).y+4)+'" fill="var(--fill)"/>',
          front:ln(PJ(j.an[0]),PJ(P),2,"var(--l3)")+'<rect x="'+f1(PJ(j.an[0]).x-5)+'" y="'+f1(PJ(j.an[0]).y-3)+'" width="10" height="6" rx="3" fill="url(#figGear)"/>'};}},
    // Side lunges, seen from the front, the feet planted wide. The working leg bends with the knee tracking over the toes
    // while the other leg stays straight, so the hips travel on a circle about that straight leg's ankle, down and over
    // the bent leg, sitting back; the trunk leans forward and the hips sit back just enough that the centre of mass stays
    // over mid-foot from the side, and side to side it stays between the feet. Lateral lunge: to about level; Cossack: as
    // deep as the hips allow. The mistake lets the bent knee cave inward.
    latlunge:{vb:"-110 -205 220 211", tempo:[1.6,.5,1.4,.7], glow:t=>t, stretch:["Glutes","Quads"], caps:[0,1,2,-1],
      cues:["Feet wide, toes forward.","Sit back into one hip, the other leg straight.","Push back to the middle."], badText:"Don’t let the bent knee cave inward.",
      M:{lat:{w:44,deep:.55},cossack:{w:52,deep:.78}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"lat"],hw=8.8*BK.s*BK.hips,L=(SEG.shin+SEG.thigh)*.99,AR=v3(-m.w*BK.kl,SEG.ankle,-MID),AL=v3(m.w*BK.kl,SEG.ankle,-MID);
        const y0=SEG.ankle+Math.sqrt(Math.max(0,L*L-Math.pow(m.w*BK.kl-hw,2)-MID*MID)),yb=lerp(y0,SEG.ankle+SEG.shin*.6,m.deep/.78),y=lerp(y0,yb,ease(t)),lam=lerp(4,32,ease(t));
        const make=zb=>{const Lp=Math.sqrt(Math.max(1,L*L-Math.pow(zb+MID,2))),dyl=y-SEG.ankle,dx=Math.sqrt(Math.max(0,Lp*Lp-dyl*dyl)),hipL=v3(AL.x-dx,y,zb),Hc=v3(hipL.x-hw,y,zb);
          const j=body3(Hc,v3(0,Math.cos(lam*R),Math.sin(lam*R)),v3(0,-Math.sin(lam*R),Math.cos(lam*R)));j.an=[AR,AL];
          let lo=-6,hi=6;const kl=lerp(.12,1.3,ease(t));lo=-kl;hi=kl;for(let k=0;k<34;k++){const md=(lo+hi)/2;if(ik3(AR,j.hip[0],SEG.shin,SEG.thigh,vu(v3(md,0,1))).x<AR.x) lo=md;else hi=md;}const cave=bad?smooth01(t)*.9:0;
          j.kn=[ik3(AR,j.hip[0],SEG.shin,SEG.thigh,vu(v3((lo+hi)/2+cave,0,1))),ik3(AL,j.hip[1],SEG.shin,SEG.thigh,vu(v3(0,o.mode==="cossack"?ease(t)*1.4:0,1)))];   // the bent knee over its foot
          if(o.mode==="cossack"){const w=ease(t);j.toes3=[v3(-.25,0,1),vu(v3(.25+.1*w,1.5*w,1))];}else j.toes3=[v3(-.12,0,1),v3(.12,0,1)];   // a Cossack squat's straight leg turns up onto its heel
          [0,1].forEach(i=>arm3(j,i,va(va(j.Sc,vm(j.f,30*BK.s)),v3((i?1:-1)*4,-22*BK.s,0)),vu(v3(i?1:-1,-1,0))));if(bad&&t>.3) j.kc=1;return j;};
        let lo=-35,hi=5;const e=zb=>com3(make(zb)).z,fa=e(lo);for(let i=0;i<36;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}return make((lo+hi)/2);},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o).Hc));return {back:ground(-105,105), front:bad?"":trace(pts,ph<2?.6:.3)};}},
    // Curtsy lunge, seen from the front: the front foot stays planted; the other foot steps back and across behind it
    // onto its ball, then the hips sink straight down. While that foot is in the air the centre of mass stays over the
    // front foot, side to side and front to back; then it settles between the feet. The mistake lets the front knee
    // cave inward.
    curtsy:{vb:"-90 -205 180 211", tempo:[1.6,.5,1.4,.7], glow:t=>t, stretch:["Glutes"], caps:[0,1,2,-1],
      cues:["Step back and across, behind the front heel.","Sink straight down, hips square.","Drive up through the front foot."], badText:"Don’t let the front knee cave inward.",
      pose(t,ph,bad,o){const hw=8.8*BK.s*BK.hips,AL=v3(10*BK.s,SEG.ankle,-MID),land=.45,sw=Math.min(1,t/land),q=smooth01((t-land)/(1-land)),yT=FAM.lateral.stand(),yB=yT-32*BK.kl;
        const Bz=-47*BK.kl,Bx=21*BK.s,sf=smooth01(sw*1.5)*31.7*R,air=t<land?4*Math.sin(Math.PI*sw):0,AR=v3(lerp(-10*BK.s,Bx,ease(sw)),BK.s*14.5*Math.sin(sf)+SEG.ankle*Math.cos(sf)+air,lerp(-MID,Bz,ease(sw))),y=lerp(yT,yB,ease(t)),lean=9*ease(t)*R;
        const make=(hx,hz)=>{const j=body3(v3(hx,y,hz),v3(0,Math.cos(lean),Math.sin(lean)),v3(0,-Math.sin(lean),Math.cos(lean)));j.an=[AR,AL];j.toes3=[v3(0,-Math.sin(sf),Math.cos(sf)),v3(.1,0,1)];j.tks3=[air,undefined];j.kn=[ik3(AR,j.hip[0],SEG.shin,SEG.thigh,vu(v3(.12,0,1))),ik3(AL,j.hip[1],SEG.shin,SEG.thigh,vu(v3(bad?-.6*q:0,0,1)))];
          [0,1].forEach(i=>arm3(j,i,va(va(j.Sc,vm(j.f,30*BK.s)),v3((i?1:-1)*4,-22*BK.s,0)),vu(v3(i?1:-1,-1,0))));if(bad&&t>.5) j.kc=1;return j;};
        const tx=t<land?AL.x:lerp(AL.x,(AL.x*.7+AR.x*.3),q),tz=t<land?0:lerp(0,(Bz+MID)*.3,q);
        let hx=0,hz=0;for(let k=0;k<3;k++){let lo=-30,hi=30;const ex=v=>com3(make(v,hz)).x-tx,fx=ex(lo);for(let i=0;i<30;i++){const md=(lo+hi)/2;if((ex(md)<0)===(fx<0)) lo=md;else hi=md;}hx=(lo+hi)/2;
          lo=-30;hi=20;const ez=v=>com3(make(hx,v)).z-tz,fz=ez(lo);for(let i=0;i<30;i++){const md=(lo+hi)/2;if((ez(md)<0)===(fz<0)) lo=md;else hi=md;}hz=(lo+hi)/2;}
        return make(hx,hz);},
      scene(j,t,ph,bad,o){return {back:ground(-85,85), front:dash({x:PJ(j.Hc).x,y:PJ(j.Hc).y+8},{x:PJ(j.Hc).x,y:-40},ph===0||ph===2?.6:.3)};}},
    // Lying on the side on the floor, seen from the front, the head propped on the lower hand. Side-lying leg raise: the top leg
    // straight, rising to about 40° and no higher. Side-lying adduction: the top leg bent with its foot planted in front,
    // the bottom leg straight, lifting off the floor. Clamshell: hips bent 45° and knees 90°, the feet together; the top
    // knee opens upward while hip and feet stay put (it turns about the line from hip to foot). The hip and shoulder on the
    // floor carry the body. The mistake rolls the pelvis back to lift higher.
    sidelie:{vb:"-120 -124 240 136", tempo:[1,.6,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Hips stacked, body in a line.","Lift without rolling back.","Lower slowly."], badText:"Don’t roll the pelvis back to lift higher.",
      pose(t,ph,bad,o){o=o||{};const mode=o.mode||"raise",sa=Math.asin(Math.max(0,Math.min(.3,((18.5*(BK.sh||1)+6.5-(FW.tr.f(0)+1.2)*BK.hips)*BK.s)/SEG.torso))),j=legs3(body3(v3(0,100,0),v3(Math.sin(sa),Math.cos(sa),0),v3(0,0,1))),hip=j.hip,L=(SEG.shin+SEG.thigh)*.995,roll=bad?14*smooth01(t):0;
        const legAt=(i,abd,fz)=>{const sg=i?1:-1,d=vu(v3(sg*Math.sin(abd*R),-Math.cos(abd*R),fz||0));j.an[i]=va(hip[i],vm(d,L));j.kn[i]=va(hip[i],vm(d,SEG.thigh));};
        if(mode==="raise"){legAt(0,0);legAt(1,lerp(2,36,t)+roll);}
        else if(mode==="sadd"){legAt(0,-lerp(0,20,t));// the top foot flat on the floor in front of the lower knee, its own knee pointing up and forward
          const fl=j.Hc.x-(FW.tr.f(0)+1.2)*BK.s*BK.hips-1.5,A=v3(fl+SEG.ankle,hip[1].y-SEG.thigh*.88,hip[1].z+25*BK.s);j.an[1]=A;j.kn[1]=ik3(A,hip[1],SEG.shin,SEG.thigh,vu(v3(1,.15,.75)));}
        else{const fl=45*R,kn=i=>va(hip[i],v3(0,-SEG.thigh*Math.cos(fl),SEG.thigh*Math.sin(fl))),an=i=>va(kn(i),vm(vu(v3(0,-Math.sin(fl)*1,-Math.cos(fl))),SEG.shin*.98));
          j.kn=[kn(0),kn(1)];j.an=[an(0),an(1)];j.an[1]=v3(j.an[1].x-(hip[1].x-hip[0].x)*.38,j.an[1].y,j.an[1].z);const H=hip[1],A=j.an[1],ax=vu(vs(A,H)),K0=ik3(A,H,SEG.shin,SEG.thigh,v3(0,0,1)),w=-(lerp(0,42,t)*R+roll*R*.5);
          const rel=vs(K0,H),par=vm(ax,vd(rel,ax)),perp=vs(rel,par),b=vx(ax,perp);j.kn[1]=va(H,va(par,va(vm(perp,Math.cos(w)),vm(b,Math.sin(w)))));j.kn[0]=ik3(j.an[0],hip[0],SEG.shin,SEG.thigh,v3(0,0,1));}
        // the lower arm under the head, the upper hand resting on the floor in front
        {const E=va(j.sh[0],vm(vu(va(va(vm(j.u,.3),vm(j.f,.95)),vm(j.l,.02))),SEG.ua)),H=va(va(headC(j),vm(j.l,-9.5*BK.s)),vm(j.f,2*BK.s));j.el=[E];j.wr=[va(E,vm(vu(vs(H,E)),ARM))];}   // the upper arm forward along the floor, the forearm back under the head
        arm3(j,1,va(j.Hc,v3(-(FW.tr.f(0)+1.2)*BK.s*BK.hips+6.4*BK.s,36*BK.s,25*BK.s)),vu(v3(1,-.4,.3)));j.toe3=vm(j.f,1);
        // turn the body onto its right side (the head to the left), roll the pelvis back for the mistake, and set the
        // lower hip and shoulder on the floor
        const c=Math.cos(90*R),s=Math.sin(90*R),rz=p=>v3(p.x*c-p.y*s,p.x*s+p.y*c,p.z),cr=Math.cos(roll*R),sr=Math.sin(roll*R),rr=p=>v3(p.x,p.y*cr-p.z*sr,p.y*sr+p.z*cr);
        xf(j,p=>rz(p),d=>rz(d));xf(j,p=>rr(p),d=>rr(d));const low=Math.min(va(j.Hc,vm(j.l,-(FW.tr.f(0)+1.2)*BK.s*BK.hips)).y,va(j.Sc,vm(j.l,-(FW.tr.f(.9)+1.2)*BK.s*BK.chest)).y,j.el[0].y-4.4*BK.s*BK.arm,j.sh[0].y-6*BK.s);
        const hd=headC(j).x-12*BK.s,ft=Math.max(j.an[0].x,j.an[1].x)+8*BK.s,mid=(hd+ft)/2;   // centred on the body's length
        xf(j,p=>v3(p.x-mid,p.y-low+1.5,p.z),d=>d);j.legf=j.u;j.toe3=j.f;if(mode==="sadd") j.toes3=[j.f,vu(va(vm(j.u,-.75),j.f))];if(bad&&t>.2) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o)[(o.mode||"raise")==="sadd"?"an":(o.mode==="clam"?"kn":"an")][(o.mode||"raise")==="sadd"?0:1]));
        return {back:ground(-118,118), front:bad?"":trace(pts,ph<2?.6:.3)};}},
    // Fire hydrant, on hands and knees, seen from behind and a little above: hands under the shoulders, knees under the
    // hips; the working knee keeps its 90° bend and swings out to the side, the thigh rising to about 50° from vertical,
    // the back level. Hands and the other knee carry the body, the centre of mass between them. The mistake tips the
    // trunk toward the standing knee to lift the leg higher.
    hydrant:{vb:"-45 -70 120 110", tempo:[1,.6,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Hands under shoulders, knees under hips.","Lift the knee out to the side, back level.","Lower slowly."], badText:"Don’t tip the trunk to lift the leg higher.",
      world(t,bad){const kh=6*BK.s,Hy=kh+SEG.thigh,Sy=(SEG.ua+SEG.fa)*.99+HFL*BK.s,dz=Math.sqrt(Math.max(0,SEG.torso*SEG.torso-Math.pow(Sy-Hy,2))),tip=bad?12*smooth01(t):0;
        const Hc=v3(0,Hy,0),Sc=v3(0,Sy,-dz),u=vu(vs(Sc,Hc)),j=body3(Hc,u,vu(vx(u,v3(1,0,0))));if(j.f.y>0) {j.f=vm(j.f,-1);j.l=vx(j.u,j.f);j.sh=[vs(j.Sc,vm(j.l,18.5*BK.s*(BK.sh||1))),va(j.Sc,vm(j.l,18.5*BK.s*(BK.sh||1)))];j.hip=[vs(Hc,vm(j.l,8.8*BK.s*BK.hips)),va(Hc,vm(j.l,8.8*BK.s*BK.hips))];}
        const ab=lerp(0,50,t)+tip;j.kn=[];j.an=[];[0,1].forEach(i=>{const H=j.hip[i],side=vs(H,Hc),sg=Math.sign(side.x)||1,a=i===0?ab:0;j.kn[i]=va(H,v3(sg*SEG.thigh*Math.sin(a*R),-SEG.thigh*Math.cos(a*R),0));
          j.an[i]=va(j.kn[i],v3(0,i===0?0:-1,SEG.shin));if(i===1) j.an[i]=v3(j.kn[i].x,kh+1,j.kn[i].z+SEG.shin);});
        j.an[0]=va(j.kn[0],v3(0,0,SEG.shin));[0,1].forEach(i=>{const S=j.sh[i];j.wr=j.wr||[];j.el=j.el||[];j.wr[i]=v3(S.x,HFL*BK.s,S.z);j.el[i]=vlerp(S,j.wr[i],SEG.ua/(SEG.ua+SEG.fa));});j.palmF=1;j.legf=v3(0,0,1);return j;},
      pose(t,ph,bad,o){const j=this.world(t,bad),p=32*R,c=Math.cos(p),s=Math.sin(p),rx=v=>v3(v.x,v.y*c+v.z*s,-v.y*s+v.z*c);   // the viewer behind and 32° above
        j.w0=j.wr.slice();j.k0=j.kn[1];xf(j,rx,rx);j.face=j.f.z>=0?"F":"B";if(bad&&t>.2) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o).kn[0]));return {back:"", front:bad?"":trace(pts,ph<2?.6:.3)};}},
    // Banded side steps and monster walks, seen from the front, in a half squat with a band round the knees (side steps)
    // or the ankles (monster walk). One foot steps out to the side, then the other follows in; while a foot is off the
    // floor the hips shift over the standing foot so the centre of mass stays over it. The band stays stretched. The
    // mistake lets the knees cave in as the band pulls.
    sidestep:{vb:"-95 -205 190 211", wave:1, tempo:[3,.2,3,.2], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Half squat, chest up.","Step out against the band.","Bring the other foot in, keep the tension."], badText:"Don’t let the knees cave in as the band pulls.",
      pose(t,ph,bad,o){t=FAM.carry.lin(t);o=o||{};const hw=8.8*BK.s*BK.hips,ft=(x,lift)=>v3(x,SEG.ankle+lift,-MID),w0=14*BK.s,w1=34*BK.s,a0=Math.min(1,t/.5),b0=Math.max(0,(t-.5)/.5);
        // each step: the weight moves over the standing foot, the other foot lifts, steps and lands, then the weight comes
        // back between the feet (the weight jumped from foot to foot in a frame as a step ended)
        const inA=a0>0&&a0<1,inB=b0>0&&b0<1,ww=x=>smooth01(x/.3)*(1-smooth01((x-.7)/.3)),fs=x=>Math.max(0,Math.min(1,(x-.3)/.4)),a=fs(a0),b=fs(b0);
        const AR=ft(lerp(-w0,-w1,ease(a)),a>0&&a<1?6*Math.sin(Math.PI*a):0),AL=ft(lerp(w0,w0-(w1-w0),ease(b)),b>0&&b<1?6*Math.sin(Math.PI*b):0),y=FAM.lateral.stand()-12*BK.s;
        const lifted=a>0&&a<1?0:b>0&&b<1?1:-1,md=(AR.x+AL.x)/2,tx=inA?lerp(md,AL.x,ww(a0)):inB?lerp(md,AR.x,ww(b0)):md,cave=bad?.35*smooth01(t):0;
        const make=hx=>{const j=body3(v3(hx,y,-6*BK.s),v3(0,Math.cos(14*R),Math.sin(14*R)),v3(0,-Math.sin(14*R),Math.cos(14*R)));j.an=[AR,AL];
          j.kn=[ik3(AR,j.hip[0],SEG.shin,SEG.thigh,vu(v3(cave,0,1))),ik3(AL,j.hip[1],SEG.shin,SEG.thigh,vu(v3(-cave,0,1)))];
          [0,1].forEach(i=>arm3(j,i,va(j.hip[i],v3((i?1:-1)*4*BK.s,10*BK.s,12*BK.s)),vu(v3(i?1:-1,0,-1))));return j;};
        let lo=-40,hi=40;const e=hx=>com3(make(hx)).x-tx,fa=e(lo);for(let i=0;i<36;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}const j=make((lo+hi)/2);j.air=lifted;j.band=o.mode==="monster"?"an":"kn";if(bad&&t>.2) j.kc=1;return j;},
      scene(j,t,ph,bad,o){const k=j.band,a=PJ(j[k][0]),b=PJ(j[k][1]),dy=k==="kn"?6:4;return {back:ground(-90,90), front:ln({x:a.x,y:a.y+dy},{x:b.x,y:b.y+dy},3,bad?BAD:"var(--accent)")};}},
    // Copenhagen plank, seen from the front: a side plank on the lower forearm (elbow under the shoulder) with the top
    // leg's inner knee on a bench; the hips rise from sagging to a straight line from shoulder to feet while the lower
    // leg lifts to meet the bench. Forearm and bench carry the body, its centre of mass between them. The mistake lets
    // the hips drop.
    copen:{vb:"-110 -120 220 126", tempo:[1.2,2.4,1,.8], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Elbow under the shoulder, top knee on the bench.","Lift the hips to a straight line.","Hold, then lower slowly."], badText:"Don’t let the hips drop.",
      raw(t,bad){const bh=44*BK.s,Sy=(SEG.ua)*.98+3+18*BK.s*(BK.sh||1),S0=v3(-58*BK.s,Sy,0),Lb=SEG.torso+SEG.thigh,kneeTop=v3(S0.x+Math.sqrt(Math.max(0,Lb*Lb-Math.pow(bh+5-Sy,2))),bh+5,0),line=vu(vs(kneeTop,S0));
        const sag=(bad?1:1-ease(t))*14*BK.s,Hc0=va(S0,vm(line,SEG.torso)),Hc=v3(Hc0.x,Hc0.y-sag,Hc0.z),u=vu(vs(S0,Hc)),f=v3(0,0,1);
        const j=body3(Hc,u,f);const dS=vs(S0,j.Sc);xf(j,p=>va(p,v3(0,0,0)),d=>d);j.Sc=S0;j.sh=j.sh.map(p=>va(p,dS));
        // top leg (the person's left, uppermost) along to the bench, the lower leg lifting toward it
        const top=j.hip[1].y>j.hip[0].y?1:0,bot=1-top,KT=va(j.hip[top],vm(vu(vs(kneeTop,j.hip[top])),SEG.thigh));j.kn=[];j.an=[];j.kn[top]=KT;j.an[top]=va(KT,vm(vu(vs(KT,j.hip[top])),SEG.shin));
        const lift=lerp(-10,0,ease(t))*R,dv=vu(va(vs(KT,j.hip[top]),v3(0,Math.sin(lift)*SEG.thigh,0)));j.kn[bot]=va(j.hip[bot],vm(dv,SEG.thigh));j.an[bot]=va(j.kn[bot],vm(dv,SEG.shin));
        const sb=j.sh[bot],E=v3(sb.x,3.8*BK.s,sb.z),W=v3(E.x,2.5*BK.s,E.z+SEG.fa);j.el=[];j.wr=[];j.el[bot]=E;j.wr[bot]=va(E,v3(0,1.6*BK.s,ARM));arm3(j,top,va(j.Hc,v3(0,12*BK.s,10*BK.s)),v3(0,1,-1));
        j.legf=j.u;j.toe3=j.f;j.fore3=bot;j.bench={x:kneeTop.x,y:bh};j.bot=bot;if(bad&&t>.2) j.tc=BAD;return j;},
      // the lower shoulder (and the forearm under it) stays planted: each moment is shifted to put it where it is at the top
      pose(t,ph,bad,o){const j=this.raw(t,bad),a=this.raw(1,false).sh[j.bot],dl=vs(a,j.sh[j.bot]);xf(j,p=>va(p,dl),d=>d);const S=j.sh[j.bot],E=v3(S.x,3.8*BK.s,S.z);j.el[j.bot]=E;j.wr[j.bot]=va(E,v3(0,0,ARM));return j;},
      scene(j,t,ph,bad,o){const b=j.bench;return {back:ground(-108,108)+'<rect x="'+f1(b.x-14)+'" y="'+f1(-b.y)+'" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(b.x+10)+'" y="'+f1(-b.y+6)+'" width="4" height="'+f1(b.y-6)+'" fill="var(--fill)"/>',
        front:dash(PJ(j.Sc),PJ(j.an[j.hip[1].y>j.hip[0].y?1:0]),t>.8?(bad?.95:.8):.25,bad?BAD:GUIDE)};}},
    // ===== batch E1: core work in the side view. =====
    // Trunk flexion. The spine curls from the head end: the lower trunk stays down (the low back on the floor) while the
    // upper trunk lifts, the curve drawn through a control point where the still part ends; only in a full sit-up does
    // the pelvis follow. Crunch: knees bent, feet flat, the shoulders lift about 32°. Sit-up: up to sitting, feet
    // anchored. Decline sit-up and crunches: the same on a bench tipped 25°, the knees hooked over its pad. Stability-ball
    // crunch: lying back over the ball from a stretch to a curl. Reverse crunch: the upper back stays down and the pelvis
    // curls up, knees toward the chest. Jackknife and V-up: arms overhead and legs long; the trunk rises with the legs resting
    // until it is high enough (about 40°) to balance them, then both rise until the hands reach
    // the shins, balanced on the seat (the centre of mass solved over the sacrum, just behind the hip joints). Cable crunch: kneeling, the rope by the head,
    // the hips still while the spine curls down; the stack rises with the hands. Machine crunch: seated, the same curl
    // against the pad. The mistake yanks the head forward with the neck.
    crunch:{vb:"-140 -130 250 136", tempo:[1,.5,1.4,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Ribs toward the hips.","Pause at the top.","Lower slowly, one vertebra at a time."], badText:"Don’t yank the head forward with the neck.",
      M:{crunch:{phi:32,a:.5},situp:{phi:100,a:.3,full:1},dsit:{phi:105,a:.3,full:1,dec:25},dcrunch:{phi:40,a:.5,dec:25},wdcrunch:{phi:40,a:.5,dec:25,plate:1},ball:{ball:1},jack:{jack:1},rev:{rev:1},cable:{cable:1},machine:{machine:1}},
      // a curled trunk from H: its first part along d0, the rest turned by phi; the curve runs through their joint
      curl(H,a0,phi,frac){const T=SEG.torso,a=frac*T,d0={x:Math.sin(a0*R),y:-Math.cos(a0*R)},a1=a0+phi,d1={x:Math.sin(a1*R),y:-Math.cos(a1*R)},C={x:H.x+d0.x*a,y:H.y+d0.y*a},S={x:C.x+d1.x*(T-a),y:C.y+d1.y*(T-a)};return {S,ctrl:C,tb:a1,tp:a0};},
      lie(j){let a=0,b=70;for(let i=0;i<30;i++){const md=(a+b)/2;j.nk=md;if(Math.max(...headAt(j).map(p=>p.y))>.5) a=md;else b=md;}j.nk=Math.max(...headAt(Object.assign({},j,{nk:0})).map(p=>p.y))>.5?b:0;return j;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"crunch"],hy=-(2+14*BK.hips)*BK.s;
        if(m.cable||m.machine){const K={x:0,y:m.cable?-6*BK.s:-57*BK.s+SEG.thigh*0},H=m.cable?{x:0,y:K.y-SEG.thigh}:{x:0,y:-57*BK.s},c=this.curl(H,m.cable?14:-6,lerp(0,m.cable?68:58,t),.32),u={x:Math.sin(c.tb*R),y:-Math.cos(c.tb*R)},fw={x:-u.y,y:u.x};
          const W={x:c.S.x+fw.x*8*BK.s+u.x*16*BK.s,y:c.S.y+fw.y*8*BK.s+u.y*16*BK.s};let j;
          if(m.cable) j={Ak:{x:-SEG.shin,y:-5*BK.s},toe:{x:-SEG.shin-13,y:-1},K,H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,W),Wr:W};
          else{const Kk=seg(H,SEG.thigh,92),A=seg(Kk,SEG.shin,178);j={A:{x:A.x,y:-SEG.ankle},K:kneeOf({x:A.x,y:-SEG.ankle},H),H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,W),Wr:W};}
          if(bad) j.nk=30*Math.sin(Math.PI*t);if(bad&&t>.2) j.tc=BAD;return j;}
        if(m.rev){const S={x:-SEG.torso,y:hy+3*BK.s},c0=this.curl(S,90,-lerp(0,52,t),.55),H=c0.S,tp=c0.tb+180,th=tp+90+lerp(0,22,t),K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th+90),W={x:S.x+(SEG.ua+ARM)*.97,y:-3*BK.s};
          const j={Ak:A,toe:seg(A,14,th),K,H,S,ctrl:c0.ctrl,tb:-90,tp,E:elbowOf(S,W),Wr:W};this.lie(j);if(bad){j.nk=30*Math.sin(Math.PI*t);j.tc=t>.2?BAD:0;}return j;}
        if(m.jack){const H={x:0,y:hy},ph1=lerp(0,58,t),c=this.curl(H,-93+ph1*.75,ph1*.25,.5),self=this,mk=lg=>{const K=seg(H,SEG.thigh,90-lg),A=seg(K,SEG.shin,90-lg);const u={x:Math.sin(c.tb*R),y:-Math.cos(c.tb*R)};
            const sh={x:(K.x+A.x)/2,y:(K.y+A.y)/2},toK=Math.atan2(sh.x-c.S.x,-(sh.y-c.S.y))/R,Wt=seg(c.S,(SEG.ua+ARM)*.97,lerp(c.tb,toK,smooth01(t*2.2)));   // from overhead to reaching for the shins
            return {Ak:A,toe:seg(A,14,0-lg),K,H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,Wt),Wr:Wt};};
          // the legs rest until the trunk is high enough to balance them (blended in from 34° to 46° of trunk: switched on
          // at 40°, the feet leapt 41 cm in a frame)
          const lg0=-Math.asin(Math.max(-1,Math.min(1,(-hy-SEG.ankle-1)/(SEG.thigh+SEG.shin))))/R;let lo=lg0,hi=88,lg=lg0;const wl=smooth01((ph1-34)/12);if(wl>0){const e=v=>com(mk(v),0).x-(H.x-6*BK.s),fa=e(lo),fb=e(hi);if((fa<0)===(fb<0)){if(Math.abs(fa)<Math.abs(fb)) hi=lo;else lo=hi;}for(let i=0;i<34;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}lg=lerp(lg0,(lo+hi)/2,wl);}const j=mk(lg);if(t<.3) this.lie(j);if(bad){j.nk=30*Math.sin(Math.PI*t);j.tc=t>.2?BAD:0;}return j;}
        if(m.ball){const B={x:-14*BK.s,y:-32.5*BK.s},H={x:0,y:-62*BK.s},A={x:38*BK.kl,y:-SEG.ankle},c=this.curl(H,-104,lerp(-6,36,t),.4),Wr=null,u={x:Math.sin(c.tb*R),y:-Math.cos(c.tb*R)},fw={x:-u.y,y:u.x},W={x:c.S.x+fw.x*1+u.x*15*BK.s,y:c.S.y+fw.y*1+u.y*15*BK.s};
          const j={A,K:kneeOf(A,H),H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,W),Wr:W,ball:B};if(bad){j.nk=30*Math.sin(Math.PI*t);j.tc=t>.2?BAD:0;}return j;}
        // floor and decline: built flat (head to the left), the decline bench then tips it 25° about the hips
        const H={x:0,y:hy},phi=lerp(0,m.phi,ease(t)),a0=m.full?-93+Math.max(0,phi-30)*.95:-93,c=this.curl(H,a0,phi-(a0+93),m.a);
        const u={x:Math.sin(c.tb*R),y:-Math.cos(c.tb*R)},fw={x:-u.y,y:u.x};let A,K,Ak=null,toe=null,W;
        if(m.dec){K=seg(H,SEG.thigh,90);Ak=seg(K,SEG.shin,180);toe=seg(Ak,14,90);}else{A={x:37*BK.kl,y:-SEG.ankle};K=kneeOf(A,H);}
        const toK=Math.atan2(K.x-c.S.x,-(K.y-c.S.y))/R;W=m.full?seg(c.S,(SEG.ua+ARM)*.96,toK):m.plate?{x:c.S.x+fw.x*(SURF.torso.f(.75)+5)-u.x*12*BK.s,y:c.S.y+fw.y*(SURF.torso.f(.75)+5)-u.y*12*BK.s}:{x:c.S.x+u.x*15*BK.s+fw.x*1,y:c.S.y+u.y*15*BK.s+fw.y*1};
        let j=Object.assign({K,H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,W),Wr:W},A?{A}:{Ak,toe});
        if(!m.dec&&t<.35) this.lie(j);if(bad){j.nk=Math.max(j.nk||0,30*Math.sin(Math.PI*t));j.tc=t>.2?BAD:0;}
        if(m.dec){const d=-m.dec*R,cs=Math.cos(d),sn=Math.sin(d),rot0=p=>p&&typeof p.x==="number"?{x:H.x+(p.x-H.x)*cs-(p.y-H.y)*sn,y:H.y-62*BK.s+11*BK.s+(p.x-H.x)*sn+(p.y-H.y)*cs}:p;
          const k2={};for(const kk in j) k2[kk]=rot0(j[kk]);k2.tb=j.tb-m.dec;k2.tp=j.tp-m.dec;k2.bench=1;j=k2;}
        return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"crunch"];let back=ground(-138,108),front="";
        if(m.dec){const H=j.H,d=-m.dec*R,q=(x,y)=>({x:H.x+x*Math.cos(d)-y*Math.sin(d),y:H.y+x*Math.sin(d)+y*Math.cos(d)}),a=q(-70,12*BK.s),b=q(42,12*BK.s);
          back+='<polygon points="'+[a,b,{x:b.x,y:b.y+6},{x:a.x,y:a.y+6}].map(p=>f1(p.x)+','+f1(p.y)).join(' ')+'" fill="var(--fill)"/><rect x="'+f1(b.x-2)+'" y="'+f1(b.y)+'" width="4" height="'+f1(-b.y)+'" fill="var(--fill)"/><rect x="'+f1(a.x)+'" y="'+f1(a.y)+'" width="4" height="'+f1(-a.y)+'" fill="var(--fill)"/>'
            +'<circle cx="'+f1(j.Ak.x+6)+'" cy="'+f1(j.Ak.y-2)+'" r="4.5" fill="var(--fill)"/>';if(m.plate) front=disc(j.Wr,12);}
        else if(m.ball) back+='<circle cx="'+f1(j.ball.x)+'" cy="'+f1(j.ball.y)+'" r="'+f1(32.5*BK.s)+'" fill="var(--fill)" stroke="var(--l3)" stroke-width="1.5"/>';
        else if(m.cable){const P={x:70*BK.s,y:-205},W0=this.pose(0,0,false,o).Wr;back+=stack(P.x+8,P,j.Wr,W0)+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=ln(j.Wr,{x:j.Wr.x+2,y:j.Wr.y+6},3.4,"var(--l3)");}
        else if(m.machine){const H=j.H;back+='<rect x="-20" y="'+f1(H.y+12*BK.s)+'" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-2" y="'+f1(H.y+18*BK.s)+'" width="4" height="'+f1(-H.y-18*BK.s)+'" fill="var(--fill)"/><rect x="-24" y="-150" width="5" height="150" fill="var(--fill)"/><circle cx="-21" cy="'+f1(H.y-24*BK.s)+'" r="4" fill="var(--l3)"/>'+ln({x:-21,y:H.y-24*BK.s},j.Wr,4,"var(--l3)");front=PROP.handle(j.Wr);}
        return {back, front};}},
    // Leg raises. Lying: the low back stays down as the straight legs rise from just off the floor to vertical. Flutter
    // kicks: the shoulders curled up a little, the straight legs scissoring low. Hollow hold: arms overhead, shoulders and
    // legs lifted, the low back pressed down, then held (or the legs rising from there). Hanging: from a bar, the body
    // turning about the grip so its centre of mass stays straight under it as the legs come up — straight to level,
    // knees to the chest, or the toes to the bar. Captain's chair: the back on the pad, forearms on the rests, knees up.
    // Dragon flag: the shoulders on a bench, hands gripping it behind the head; the body straight from shoulders to toes
    // lowering about the shoulders. L-sit: on parallettes, arms straight, the legs held level, the trunk leaning just
    // enough that the centre of mass sits over the hands. The mistake swings or arches the low back.
    legraise:{vb:"-140 -130 250 136", tempo:[1.2,.5,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Low back pressed down.","Legs up with control.","Lower slowly, don’t let the back arch."], badText:"Don’t let the low back arch off the floor.",
      M:{lying:{},flutter:{flutter:1},hollow:{hollow:1},hraise:{hollow:1,raise:1},hang:{hang:1,leg:"straight"},hangknee:{hang:1,leg:"knee"},t2b:{hang:1,leg:"t2b"},captain:{captain:1},dragon:{dragon:1},lsit:{lsit:1}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"lying"],hy=-(2+14*BK.hips)*BK.s,arch=bad?1:0;
        if(m.hang){const G={x:0,y:-235},r=(SEG.ua+ARM)*.995,S={x:G.x,y:G.y+r},H={x:S.x,y:S.y+SEG.torso},q=ease(t);let th,kn;
          if(m.leg==="straight"){th=lerp(176,90,q);kn=0;}else if(m.leg==="knee"){th=lerp(176,62,q);kn=lerp(0,110,q);}else{th=lerp(176,20,q);kn=lerp(0,10,q);}
          const tbh=m.leg==="t2b"?lerp(0,-28,q):0,S2=S,H2=seg(S2,SEG.torso,tbh+180),K=seg(H2,SEG.thigh,th+tbh),A=seg(K,SEG.shin,th+tbh+kn);
          const j={Ak:A,toe:seg(A,14,th+tbh+kn-90),K,H:H2,S:S2,tb:tbh,E:{x:S.x,y:S.y-SEG.ua},Wr:G,curve:bad?6*Math.sin(Math.PI*t):0};const h=hang(j,G,0);h.Wr=G;h.E=ik(h.S,G,SEG.ua,ARM,1).e;h.E=elbowOf(h.S,G);if(bad&&t>.2) h.tc=BAD;return h;}
        if(m.captain){const H={x:0,y:-108*BK.s},S=seg(H,SEG.torso,-4),E={x:S.x+1,y:S.y+SEG.ua},Wr={x:E.x+ARM,y:E.y},q=ease(t),th=lerp(176,70,q),K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th+lerp(0,95,q));
          return {Ak:A,toe:seg(A,14,th+lerp(0,95,q)-90),K,H,S,tb:-4,E,Wr,curve:bad?-6:0,tc:bad&&t>.2?BAD:0};}
        if(m.dragon){const S={x:0,y:-48*BK.s},L=SEG.torso+SEG.thigh+SEG.shin,a0=lerp(12,56,1-ease(t)),a=a0*R,d={x:Math.cos(a),y:-Math.sin(a)},H={x:S.x+d.x*SEG.torso,y:S.y+d.y*SEG.torso-(bad?7*Math.sin(Math.PI*t):0)},A0={x:S.x+d.x*L,y:S.y+d.y*L},lA=Math.hypot(A0.x-H.x,A0.y-H.y),e={x:(A0.x-H.x)/lA,y:(A0.y-H.y)/lA},K={x:H.x+e.x*SEG.thigh,y:H.y+e.y*SEG.thigh},A={x:H.x+e.x*(SEG.thigh+SEG.shin),y:H.y+e.y*(SEG.thigh+SEG.shin)};   // (the legs straight from wherever the hips are)

          const tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R,W={x:S.x-21*BK.s,y:S.y+6*BK.s};return {nk:Math.min(48,a0-4),Ak:A,toe:{x:A.x+e.x*11+e.y*6,y:A.y+e.y*11-e.x*6},K,H,S,tb,E:elbowOf(S,W),Wr:W,tc:bad&&t>.2?BAD:0,line:[S,A]};}
        // L-sit: the legs rise from the heels resting on the floor to level
        if(m.lsit){const Wr={x:0,y:-22*BK.s},q=ease(t),mk=tb=>{const S={x:Wr.x,y:Wr.y-(SEG.ua+ARM)*.985},H=seg(S,SEG.torso,180+tb),rest=180-Math.acos(Math.max(-1,Math.min(1,(-H.y-SEG.ankle-3)/(SEG.thigh+SEG.shin))))/R,th=lerp(rest,90,q),K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th);return {Ak:A,toe:seg(A,14,th-90),K,H,S,tb,E:{x:S.x+(Wr.x-S.x)*SEG.ua/(SEG.ua+ARM),y:S.y+(Wr.y-S.y)*SEG.ua/(SEG.ua+ARM)},Wr};};
          let lo=-30,hi=30;const e=tb=>com(mk(tb),0).x-Wr.x,fa=e(lo);for(let i=0;i<34;i++){const md=(lo+hi)/2;if((e(md)<0)===(fa<0)) lo=md;else hi=md;}const j=mk((lo+hi)/2);if(bad){j.curve=8;j.tc=t>.2?BAD:0;}return j;}
        // lying on the back, the head to the left
        const H={x:0,y:hy},lift=m.flutter?18:m.hollow?lerp(0,22,m.raise?1:ease(t)):0,c=FAM.crunch.curl(H,-93,lift,.55),tp=-93-(arch?-8*Math.sin(Math.PI*t):0);
        let th,th2=null;if(m.flutter){th=lerp(80,70,t);th2=lerp(70,80,t);}else if(m.hollow&&!m.raise){th=lerp(90,68,ease(t));}else if(m.raise){th=lerp(68,10,ease(t));}else th=lerp(88,4,ease(t));
        const K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th),over=m.hollow||m.flutter,fl=(()=>{const q={x:H.x-6-c.S.x,y:-5*BK.s-c.S.y},l=Math.hypot(q.x,q.y),r=(SEG.ua+ARM)*.995;return {x:c.S.x+q.x/l*r,y:c.S.y+q.y/l*r};})(),W=over?seg(seg(c.S,SEG.ua,c.tb),ARM,c.tb):fl;
        const j={Ak:A,toe:seg(A,14,th-90),K,H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp,E:over?seg(c.S,SEG.ua,c.tb):elbowOf(c.S,W),Wr:W,curve:0};
        if(th2!=null){j.K2=seg(H,SEG.thigh,th2);j.A2=seg(j.K2,SEG.shin,th2);j.toe2=seg(j.A2,14,th2-90);}
        if(!lift) FAM.crunch.lie(j);if(bad&&t>.2){j.ctrl={x:(H.x+c.S.x)/2,y:H.y-7*Math.sin(Math.PI*t)};j.tc=BAD;}return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"lying"];let back=ground(-138,108),front="";
        if(m.hang) back+='<rect x="-40" y="-237" width="80" height="4" rx="2" fill="var(--l3)"/>';
        else if(m.captain){const S=j.S,H=j.H;back+='<rect x="'+f1(S.x-18*BK.s)+'" y="'+f1(S.y-10)+'" width="6" height="'+f1(H.y-S.y+30)+'" rx="3" fill="var(--fill)"/><rect x="'+f1(j.E.x-4)+'" y="'+f1(j.E.y+4)+'" width="'+f1(ARM+10)+'" height="6" rx="3" fill="var(--fill)"/><rect x="'+f1(S.x-20)+'" y="'+f1(j.E.y+10)+'" width="4" height="'+f1(-j.E.y-10)+'" fill="var(--fill)"/>';}
        else if(m.dragon){back+='<rect x="-60" y="'+f1(-48*BK.s+10*BK.s)+'" width="90" height="6" rx="3" fill="var(--fill)"/><rect x="-54" y="'+f1(-38*BK.s+6)+'" width="4" height="'+f1(38*BK.s-6)+'" fill="var(--fill)"/><rect x="18" y="'+f1(-38*BK.s+6)+'" width="4" height="'+f1(38*BK.s-6)+'" fill="var(--fill)"/>';front=dash(j.line[0],j.line[1],t<.2?(bad?.95:.8):.3,bad?BAD:GUIDE);}
        else if(m.lsit) back+='<rect x="-10" y="'+f1(j.Wr.y+2)+'" width="20" height="4" rx="2" fill="var(--l3)"/><rect x="-8" y="'+f1(j.Wr.y+6)+'" width="3" height="'+f1(-j.Wr.y-6)+'" fill="var(--l3)"/><rect x="5" y="'+f1(j.Wr.y+6)+'" width="3" height="'+f1(-j.Wr.y-6)+'" fill="var(--l3)"/>';
        return {back, front};}},
    // Planks and floor holds. Plank: on the forearms, from the knees up to a straight line from shoulders to heels, held
    // (weighted: a plate on the upper back). Shoulder taps: a high plank, one hand lifting to the other shoulder while the
    // hips stay level over the other hand and the feet. Body saw: a forearm plank on sliders, the body rocking forward and
    // back over the elbows, still straight. Mountain climbers: a high plank, one knee driving to the chest. Ab-wheel
    // rollout: kneeling, the wheel rolls out until the body is nearly flat and straight from knees to shoulders, then back;
    // knees and wheel carry it, its centre of mass between them. Bird dog: on hands and knees, one arm and the opposite
    // leg reach out level. Dead bug: on the back, arms up and knees over the hips, one arm and the opposite leg lowering
    // toward the floor while the low back stays down. Cat-cow: on hands and knees, the spine rounding up, then hollowing.
    // The mistake lets the hips sag.
    plank:{vb:"-176 -112 240 118", tempo:[1,2.2,1,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Elbows under the shoulders.","Squeeze the glutes, body in one line.","Breathe and hold."], badText:"Don’t let the hips sag.",
      M:{plank:{},wplank:{plate:1},taps:{high:1,taps:1},saw:{saw:1},climb:{high:1,climb:1},wheel:{wheel:1},birddog:{bird:1},deadbug:{bug:1},catcow:{cat:1}},
      line(Wr,Ss,A0,fore){const S=Ss,L=SEG.torso+SEG.thigh+SEG.shin,dx=Math.sqrt(Math.max(0,L*L-Math.pow(S.y+SEG.ankle+3,2)));return {A:{x:S.x-dx,y:-SEG.ankle-3},L};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"plank"],q=ease(t),sag=bad?9*Math.sin(Math.PI*Math.min(1,t*1.2)):0;
        const quad=(tb0)=>{const kh=6*BK.s,H={x:0,y:-kh-SEG.thigh},Sy=-(SEG.ua+SEG.fa)*.99-HFL*BK.s,Sx=Math.sqrt(Math.max(0,SEG.torso*SEG.torso-Math.pow(Sy-H.y,2))),S={x:Sx,y:Sy},tb=Math.atan2(S.x-H.x,-(S.y-H.y))/R;
          return {H,S,tb,K:{x:0,y:-kh},A:{x:-SEG.shin,y:-5*BK.s}};};
        if(m.bird||m.cat){const b=quad(),Wr={x:b.S.x,y:-HFL*BK.s},E={x:b.S.x+(Wr.x-b.S.x)*SEG.ua/(SEG.ua+SEG.fa),y:b.S.y+(Wr.y-b.S.y)*SEG.ua/(SEG.ua+SEG.fa)},j={Ak:b.A,toe:{x:b.A.x-12,y:b.A.y+3},K:b.K,H:b.H,S:b.S,tb:b.tb,E,Wr,palm:0};
          if(m.cat){if(bad){j.curve=0;j.nk=lerp(-30,30,q);j.tc=t>.2?BAD:0;}else{j.curve=lerp(-8,10,q);j.nk=lerp(-20,25,q);}return j;}
          const ar=lerp(180,90,q),le=lerp(180,272,q),E2=E,W2=Wr;j.E2=E2;j.Wr2=W2;j.palm2=0;if(q>0){const L0=(SEG.ua+SEG.fa)*.99,ca=Math.cos((180-ar)*R),rr=Math.min(L0,ca>.05?(-b.S.y-HFL*BK.s-lerp(0,9,Math.min(1,q/.2)))/ca:L0);j.Wr=seg(b.S,rr,ar);j.E=ik(b.S,j.Wr,SEG.ua,SEG.fa,-1).e;if(j.E.x>lerp(b.S.x,j.Wr.x,.5)) j.E=ik(b.S,j.Wr,SEG.ua,SEG.fa,1).e;j.lift3=1;}
          j.K2=seg(b.H,SEG.thigh,le);j.A2=seg(j.K2,SEG.shin,le+(1-q)*90);j.toe2=seg(j.A2,14,lerp(266,228,q));if(bad){j.curve=-7*q;j.tc=t>.2?BAD:0;}return j;}
        if(m.bug){const H={x:0,y:-(2+14*BK.hips)*BK.s},S={x:-SEG.torso,y:H.y+3*BK.s},ar=lerp(0,-80,q),th=0,le=lerp(0,72,q);const j={K:seg(H,SEG.thigh,0),H,S,tb:-90,E:seg(S,SEG.ua,0),Wr:seg(seg(S,SEG.ua,0),ARM,0)};
          j.Ak=seg(j.K,SEG.shin,90);j.toe=seg(j.Ak,14,0);j.E2=seg(S,SEG.ua,ar);j.Wr2=seg(j.E2,ARM,ar);j.K2=seg(H,SEG.thigh,le);j.A2=seg(j.K2,SEG.shin,lerp(90,le,q));j.toe2=seg(j.A2,14,lerp(0,le-90,q));
          FAM.crunch.lie(j);if(bad){j.ctrl={x:(H.x+S.x)/2,y:H.y-7*Math.sin(Math.PI*t)};j.tc=t>.2?BAD:0;}return j;}
        if(m.wheel){const K={x:0,y:-6*BK.s},A={x:-SEG.shin,y:-5*BK.s},R0=9*BK.s,a=lerp(88,18,q)*R,H={x:K.x+SEG.thigh*Math.cos(a)*0+SEG.thigh*Math.sin(lerp(0,64,q)*R),y:K.y-SEG.thigh*Math.cos(lerp(0,64,q)*R)};
          const tb=lerp(52,74,q),S=seg(H,SEG.torso,tb),r=(SEG.ua+ARM)*.97,Wy=-R0,dy=Wy-S.y,Wx=S.x+Math.sqrt(Math.max(0,r*r-dy*dy)),Wr={x:Wx,y:Wy};
          const j={Ak:A,toe:{x:A.x-12,y:A.y+3},K,H:{x:H.x,y:H.y+sag},S,tb,E:elbowOf(S,Wr),Wr,wheel:R0,tc:sag>2?BAD:0};return j;}
        // planks: on the forearms (or hands), the body rising from the knees to a straight line
        const high=m.high,Sy=high?-(SEG.ua+SEG.fa)*.99-HFL*BK.s:-(SEG.ua*.97+3.8*BK.s),Wr=high?{x:0,y:-HFL*BK.s}:{x:SEG.fa+3,y:-3*BK.s},S={x:0,y:Sy},L=SEG.torso+SEG.thigh+SEG.shin;
        // on the balls of the feet, the toes flat on the floor
        const ft=FAM.calf.ankle({x:0,y:-3*BK.s},76),ay=ft.A.y;let Ax=-Math.sqrt(Math.max(0,L*L-Math.pow(Sy-ay,2))),off=0;if(m.saw) off=lerp(-12,12,q)*BK.s;
        const S2={x:S.x+off,y:Sy},A={x:Ax+off,y:ay},toeOn={x:A.x+(ft.toe.x-ft.A.x),y:A.y+(ft.toe.y-ft.A.y)},d={x:(S2.x-A.x)/L,y:(S2.y-A.y)/L},knees=(o.mode==='plank'||o.mode==='wplank')?.33*(1-q):0;   // (from soft knees just off the floor to the straight line)
        let K={x:A.x+d.x*SEG.shin,y:A.y+d.y*SEG.shin},H={x:A.x+d.x*(SEG.shin+SEG.thigh),y:A.y+d.y*(SEG.shin+SEG.thigh)+sag},Ak=A;
        // the kneeling start: a straight line from the shoulders through the hips to the knees, the shins on the floor;
        // lifting the knees turns the hips about the shoulders (the trunk keeps its length) into the full plank's line
        if(knees>0){const ky=-6*BK.s,Kf={x:S2.x-Math.sqrt(Math.pow(SEG.torso+SEG.thigh,2)-Math.pow(S2.y-ky,2)),y:ky},Af={x:Kf.x-Math.sqrt(Math.max(0,SEG.shin*SEG.shin-Math.pow(ay-ky,2))),y:ay};
          const Hk={x:S2.x+(Kf.x-S2.x)*SEG.torso/(SEG.torso+SEG.thigh),y:S2.y+(Kf.y-S2.y)*SEG.torso/(SEG.torso+SEG.thigh)},aP=Math.atan2(H.y-S2.y,H.x-S2.x),aK=Math.atan2(Hk.y-S2.y,Hk.x-S2.x),a=lerp(aP,aK,knees);
          H={x:S2.x+Math.cos(a)*SEG.torso,y:S2.y+Math.sin(a)*SEG.torso+sag};Ak={x:lerp(A.x,Af.x,knees),y:lerp(A.y,Af.y,knees)};}
        K=kneeOf(Ak,H);   // every knee (kneeling, sagging) bends the natural way
        const tb=Math.atan2(S2.x-H.x,-(S2.y-H.y))/R,j={Ak,toe:{x:Ak.x+(ft.toe.x-ft.A.x),y:Ak.y+(ft.toe.y-ft.A.y)},K,H,S:S2,tb,tc:sag>2?BAD:0,line:[S2,A]};
        if(high){j.Wr={x:S2.x,y:-HFL*BK.s};j.E={x:S2.x+(j.Wr.x-S2.x)*SEG.ua/(SEG.ua+SEG.fa),y:S2.y+(j.Wr.y-S2.y)*SEG.ua/(SEG.ua+SEG.fa)};j.palm=0;}
        else{j.E={x:S2.x-off*0,y:-3*BK.s};j.E={x:S.x+0,y:-4.3*BK.s};j.Wr={x:j.E.x+SEG.fa+3,y:-HFL*BK.s};j.palm=0;if(m.saw){j.E={x:S.x,y:-4.3*BK.s};j.Wr={x:j.E.x+SEG.fa+3,y:-HFL*BK.s};}j.fore=1;}
        if(m.taps){j.E2=j.E;j.Wr2=j.Wr;j.palm2=0;const tap={x:S2.x+4*BK.s,y:S2.y+6*BK.s},lift=(1-Math.cos(2*Math.PI*q))/2;j.tapLift=q>.02?lift:0;if(q>.02){j.Wr={x:lerp(S2.x,tap.x,lift),y:lerp(-HFL*BK.s,tap.y,lift)};j.palmN=1-smooth01(lift/.4);if(j.palmN<=0){delete j.palm;delete j.palmN;}{const eb=elbowOf(S2,j.Wr),v=smooth01(lift/.12);j.E={x:lerp(j.E.x,eb.x,v),y:lerp(j.E.y,eb.y,v)};}}}
        if(m.climb){j.K2=j.K;j.A2=j.Ak;j.toe2=j.toe;// (the feet a little nearer the hands than in a plank, the hips level with the shoulders: the knee passes under them clear of the floor)
          const Hy=-56*BK.s,Hx=S2.x-Math.sqrt(Math.max(0,SEG.torso*SEG.torso-(Hy-S2.y)*(Hy-S2.y))),Lg=(SEG.shin+SEG.thigh)*.997,nA={x:Hx-Math.sqrt(Math.max(0,Lg*Lg-(Hy-j.A2.y)*(Hy-j.A2.y))),y:j.A2.y};H={x:Hx,y:Hy};j.H=H;j.A2=j.Ak=nA;j.toe2={x:nA.x+(ft.toe.x-ft.A.x),y:nA.y+(ft.toe.y-ft.A.y)};j.K2=kneeOf(nA,H);
          const A1={x:H.x-17.5*BK.s,y:-20.5*BK.s},Af={x:lerp(j.Ak.x,A1.x,q),y:lerp(j.Ak.y,A1.y,q)-15*BK.s*Math.sin(Math.PI*q)};
          j.Ak=Af;j.K=kneeOf(Af,j.H);j.toe={x:Af.x+lerp(ft.toe.x-ft.A.x,3,q),y:Af.y+lerp(ft.toe.y-ft.A.y,14,q)};j.tb=Math.atan2(S2.x-j.H.x,-(S2.y-j.H.y))/R;}
        return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"plank"];let back=ground(-175,118),front="";
        if(m.wheel) front='<circle cx="'+f1(j.Wr.x)+'" cy="'+f1(j.Wr.y)+'" r="'+f1(j.wheel)+'" fill="url(#figGear)"/><circle cx="'+f1(j.Wr.x)+'" cy="'+f1(j.Wr.y)+'" r="'+f1(j.wheel*.25)+'" fill="#fff" fill-opacity=".55"/>';
        if(m.plate){const u={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},bk={x:u.y,y:-u.x},c={x:j.H.x+(j.S.x-j.H.x)*.38+bk.x*(SURF.torso.b(.38)+GAP+RIM+3),y:j.H.y+(j.S.y-j.H.y)*.38+bk.y*(SURF.torso.b(.38)+GAP+RIM+3)};front='<rect x="'+f1(c.x-16)+'" y="'+f1(c.y-3)+'" width="32" height="6" rx="3" fill="url(#figGear)"/>';}
        if(m.saw) back+='<rect x="'+f1(j.Ak.x-6)+'" y="-2" width="16" height="2" rx="1" fill="var(--l3)"/>';
        if(j.line&&!m.taps&&!m.climb) front+=dash(j.line[0],j.line[1],t>.8?(bad?.95:.6):.25,bad?BAD:GUIDE);
        return {back, front};}},
    // ===== batch E2: twists and side bends, seen from the front (the Pallof press from the side). =====
    // Side plank, seen from the front: on the lower forearm (the elbow under the shoulder) with the feet stacked; the
    // hips rise from the floor until shoulder, hip and feet line up, then hold. Forearm and feet carry the body, its
    // centre of mass between them. The mistake lets the hips drop.
    sideplank:{vb:"-130 -100 260 106", tempo:[1,2.2,1,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Elbow under the shoulder, feet stacked.","Lift the hips to a straight line.","Hold and breathe."], badText:"Don’t let the hips drop.",
      raw(t,bad){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1)),.001),ys=SEG.ua*.97+3*BK.s,ya=9*BK.s;
        // turned onto the right side (head to the left), tipped so the lower shoulder sits over the forearm and the lower foot on the floor
        const rot=(p,a)=>v3(p.x*Math.cos(a)-p.y*Math.sin(a),p.x*Math.sin(a)+p.y*Math.cos(a),p.z);let lo=60*R,hi=89*R;
        for(let i=0;i<34;i++){const md=(lo+hi)/2,dy=rot(j.sh[0],md).y-rot(j.an[0],md).y;if(dy>ys-ya) lo=md;else hi=md;}const a=(lo+hi)/2;
        xf(j,p=>rot(p,a),d=>rot(d,a));const dl=ya-j.an[0].y;xf(j,p=>v3(p.x,p.y+dl,p.z),d=>d);
        const sag=(bad?1:1-ease(t))*Math.max(0,j.Hc.y-(FW.tr.f(0)+1.2)*BK.s*BK.hips-2),Hc=v3(j.Hc.x,j.Hc.y-sag,j.Hc.z);j.Hc=Hc;j.u=vu(vs(j.Sc,Hc));
        const hw=8.8*BK.s*BK.hips;j.hip=[vs(Hc,vm(j.l,hw)),va(Hc,vm(j.l,hw))];
        // the legs stay straight while the hips are down: the feet are a little further out then
        j.an=j.an.map((A,i)=>{const y=j.an[0].y+(i?11.5*BK.s:0),H=j.hip[i],Lg=(SEG.shin+SEG.thigh)*.997;return v3(H.x+Math.sqrt(Math.max(0,Lg*Lg-Math.pow(H.y-y,2))),y,A.z);});j.kn=j.an.map((A,i)=>vlerp(A,j.hip[i],SEG.shin/(SEG.shin+SEG.thigh)));
        const S0=j.sh[0],E=v3(S0.x,3.8*BK.s,S0.z);j.el=[E];j.wr=[va(E,v3(0,1.6*BK.s,ARM))];arm3(j,1,va(j.hip[1],va(va(vm(j.u,9*BK.s),vm(j.l,8*BK.s)),v3(0,0,6*BK.s))),vu(va(j.l,v3(0,0,-.6))));
        j.legf=j.u;j.toe3=j.f;j.fore3=0;if(bad&&t>.2) j.tc=BAD;return j;},
      pose(t,ph,bad,o){const j=this.raw(t,bad),k=[SEG.torso,SEG.ua,SEG.thigh,BK.s,BK.hips].join();if(this._ck!==k){const e=this.raw(1,0);this._c=(e.Sc.x+e.an[0].x)/2-e.sh[0].x;this._ck=k;}const c=j.sh[0].x+this._c;return xf(j,p=>v3(p.x-c,p.y,p.z),d=>d);},
      scene(j,t,ph,bad,o){return {back:ground(-108,108), front:dash(PJ(j.Sc),PJ(j.an[0]),t>.8?(bad?.95:.8):.25,bad?BAD:GUIDE)};}},
    // Trunk rotation, seated. Russian twist: sitting on the floor leaning back about 40°, knees bent and feet down, the
    // hands together holding a plate; the chest and shoulders turn from one side to the other while the hips stay square.
    // Rotary torso machine: sitting upright, the chest against the pad, the same turn. Seat and feet carry the body. The
    // mistake swings the arms alone without turning the trunk.
    twist:{vb:"-64 -122 128 128", tempo:[1,.4,1,.4], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Lean back, chest tall.","Turn the shoulders to one side.","Turn through to the other side."], badText:"Don’t swing the arms without turning the trunk.",
      rotA(v,ax,a){const c=Math.cos(a),s=Math.sin(a),k=vu(ax);return va(va(vm(v,c),vm(vx(k,v),s)),vm(k,vd(k,v)*(1-c)));},
      pose(t,ph,bad,o){o=o||{};const mach=o.mode==="machine",yaw=lerp(-40,40,ease(t))*(bad?.15:1),lean=mach?0:40,Hc=v3(0,mach?42+15*BK.s:13*BK.s,0),u=v3(0,Math.cos(lean*R),-Math.sin(lean*R)),f=v3(0,Math.sin(lean*R),Math.cos(lean*R));
        const j=body3(Hc,u,f);j.kn=[];j.an=[];
        [0,1].forEach(i=>{const H=j.hip[i];if(mach){const dy=Hc.y-SEG.ankle-SEG.shin;j.kn[i]=v3(H.x*1.15,H.y-dy,Math.sqrt(Math.max(0,SEG.thigh*SEG.thigh-dy*dy)));j.an[i]=v3(j.kn[i].x,SEG.ankle,j.kn[i].z);}
          else{const A=v3(H.x*1.2,SEG.ankle,52*BK.kl);j.an[i]=A;j.kn[i]=ik3(A,H,SEG.shin,SEG.thigh,v3(0,1,0));}});
        const lt=this.rotA(j.l,j.u,yaw*R),w=18.5*BK.s*(BK.sh||1);j.sh=[vs(j.Sc,vm(lt,w)),va(j.Sc,vm(lt,w))];j.pf=j.f;j.f=this.rotA(j.f,j.u,yaw*R);j.l=lt;j.twist=yaw;
        const sway=bad?lerp(-40,40,ease(t))*.85*R:0,fw=this.rotA(j.f,j.u,sway),W=va(va(j.Sc,vm(fw,(mach?22:30)*BK.s)),vm(j.u,-(mach?6:14)*BK.s));
        [0,1].forEach(i=>arm3(j,i,va(W,vm(lt,(i?3:-3)*BK.s)),vu(va(vm(i?lt:vm(lt,-1),1),vm(j.u,-1)))));if(bad&&t>.2) j.uc=BAD;j.legf=v3(0,0,1);return j;},
      scene(j,t,ph,bad,o){const W=PJ(vlerp(j.wr[0],j.wr[1],.5));let back=ground(-75,75);
        if(o.mode==="machine") back+='<rect x="-24" y="'+f1(-42*BK.s)+'" width="48" height="6" rx="3" fill="var(--fill)"/><rect x="-2" y="'+f1(-36*BK.s)+'" width="4" height="'+f1(36*BK.s)+'" fill="var(--fill)"/>';
        return {back, front:o.mode==="machine"?PROP.handle(W):'<rect x="'+f1(W.x-12)+'" y="'+f1(W.y-12)+'" width="24" height="24" rx="12" fill="url(#figGear)"/><circle cx="'+f1(W.x)+'" cy="'+f1(W.y)+'" r="3" fill="#fff" fill-opacity=".55"/>'};}},
    // Standing rotations, seen from the front, feet wide. The hands stay together on the handle (or ball, or bar end),
    // arms long, and the chest turns to follow them while the hips stay square. Woodchopper: from high beside the head,
    // where the cable comes from, down across to the far hip. Cable rotation: at chest height from the cable's side round
    // to the front. Rotational throw: the same, ending further round as the ball leaves. Landmine rotation: the bar's end
    // swung from one hip, up over the head and down to the other hip. The cable's pull counts in the side-to-side
    // balance, which stays between the feet; the cable stays taut. The mistake bends the elbows to pull with the arms.
    chop:{vb:"-100 -232 216 238", tempo:[1,.5,1.4,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Arms long, hips square.","Turn the chest to drive the hands across.","Return under control."], badText:"Don’t bend the elbows to pull with the arms.",
      // each hold: the hands' turn from straight ahead and their height, in degrees from the breastbone, and how long the arms are
      M:{chop:{P:[84,200,-4],a:[60,30],b:[-34,-46],k:.07},rot:{P:[84,132,-4],a:[62,-8],b:[-32,-8],k:.07},throw:{a:[58,-52],b:[-26,-4],r:[.8,.96],ball:1},mine:{mine:1}},
      // the landmine: the hands move on the bar's circle about its end on the floor, 2.1 m ahead, from hip height over at chin height to the other hip
      A3(){return v3(0,2*BK.s,210*BK.s);},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"chop"],j=legs3(body3(v3(0,FAM.lateral.stand()-3*BK.s,0),v3(0,1,0),v3(0,0,1)),.55);
        let W;if(m.mine){const a=lerp(-1,1,ease(t))*Math.PI*.42,c2=Math.cos(a)*Math.cos(a),A=this.A3(),x=Math.sin(a)*36*BK.s/Math.sin(Math.PI*.42),y=lerp(92,137,c2)*BK.s,L2=Math.pow(36*BK.s,2)+Math.pow(90*BK.s,2)+Math.pow(A.z-32*BK.s,2);W=v3(x,y,A.z-Math.sqrt(L2-x*x-(y-A.y)*(y-A.y)));}
        else{const q=ease(t),ya=lerp(m.a[0],m.b[0],q)*R,el=lerp(m.a[1],m.b[1],q)*R,L=(SEG.ua+ARM)*(m.r?lerp(m.r[0],m.r[1],q):.96),hw=15*BK.s*(BK.sh||1),rr=Math.sqrt(Math.max(0,L*L-hw*hw));W=va(j.Sc,vm(v3(Math.sin(ya)*Math.cos(el),Math.sin(el),Math.cos(ya)*Math.cos(el)),rr));}
        const yaw=Math.atan2(W.x,Math.max(8,W.z))/R*.8,lt=FAM.twist.rotA(j.l,j.u,yaw*R),w=18.5*BK.s*(BK.sh||1);j.sh=[vs(j.Sc,vm(lt,w)),va(j.Sc,vm(lt,w))];j.pf=FAM.twist.rotA(j.f,j.u,yaw*R*.45);j.f=FAM.twist.rotA(j.f,j.u,yaw*R);j.l=lt;j.twist=yaw;   // the hips follow a little under half of the turn, the trunk does the rest
        const pull=bad?lerp(1,.72,Math.sin(Math.PI*t)):1;[0,1].forEach(i=>{const S=j.sh[i],T=va(W,vm(lt,(i?1:-1)*(m.ball?10:3)*BK.s)),d=vs(T,S),L=vl(d),r=Math.min(L,(SEG.ua+ARM)*.98)*pull;arm3(j,i,va(S,vm(vu(d),r)),vu(va(vm(i?lt:vm(lt,-1),.5),vm(j.u,-1))));});
        j.W=W;j.P=m.P?vm(v3(m.P[0],m.P[1],m.P[2]),1):null;if(bad&&t>.2) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"chop"],Wm=PJ(vlerp(j.wr[0],j.wr[1],.5));let back=ground(-95,95),front="";
        if(j.P){const P=j.P,j0=this.pose(0,0,false,o),W0=vlerp(j0.wr[0],j0.wr[1],.5),Wc=vlerp(j.wr[0],j.wr[1],.5),rise=Math.max(0,vl(vs(Wc,P))-vl(vs(W0,P)));
          back+='<rect x="'+f1(P.x+20)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(P.x+2,PJ(P),rise)+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/>';front=ln(Wm,PJ(P),2,"var(--l3)")+PROP.handle(Wm);}
        else if(m.mine){const piv=this.A3(),pp=PJ(piv);front=ln(pp,Wm,4,"var(--l3)")+disc(Wm,11);back+='<circle cx="'+f1(pp.x)+'" cy="'+f1(pp.y)+'" r="4" fill="var(--l3)"/>';}
        else front='<circle cx="'+f1(Wm.x)+'" cy="'+f1(Wm.y)+'" r="11" fill="url(#figGear)"/>';
        return {back, front};}},
    // Pallof press, from the side: standing tall side-on to a cable at chest height, the hands press straight out from
    // the chest and back while the trunk refuses to turn toward the pulley; the cable runs back toward it (behind the
    // body) and stays taut. Feet under the hips, the body balanced over mid-foot. The mistake lets the trunk turn
    // toward the cable.
    pallof:{vb:"-95 -205 200 211", tempo:[1,1.2,1,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Side-on to the cable, chest tall.","Press straight out and hold.","Bring the hands back to the chest."], badText:"Don’t let the trunk turn toward the cable.",
      pose(t,ph,bad,o){const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,4),H=seg(K,SEG.thigh,-2),tb=0,S=seg(H,SEG.torso,tb),r=(SEG.ua+ARM)*.97,W0={x:S.x+SURF.torso.f(.8)+GAP+RIM+11,y:S.y+12*BK.s},W1={x:S.x+r*.98,y:S.y+6*BK.s},q=ease(t);
        const W={x:lerp(W0.x,W1.x,q)-(bad?14*Math.sin(Math.PI*t):0),y:lerp(W0.y,W1.y,q)};return {A,K,H,S,tb,E:elbowOf(S,W),Wr:W,tc:bad&&t>.2?BAD:0};},
      scene(j,t,ph,bad,o){const P={x:j.S.x,y:j.S.y+8*BK.s};return {back:ground(-90,110)+'<rect x="'+f1(P.x-12)+'" y="-205" width="4" height="205" fill="var(--fill)"/><circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(P,j.Wr,2,"var(--l3)"), front:PROP.handle(j.Wr)};}},
    // Side bends, seen from the front: standing, the trunk bends sideways and back up (curving, the hips square over the
    // feet). Dumbbell: the weight hangs straight from the bending side's hand. Cable: the handle in the hand nearest a low
    // pulley, the bend away from it, the cable taut. Heel touches: lying on the back seen from above, the shoulders lifted,
    // the trunk bending side to side as each hand reaches along the floor toward its heel. The mistake twists or leans
    // forward instead of bending sideways.
    sidebend:{vb:"-95 -232 190 238", tempo:[1.2,.4,1.2,.4], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Stand tall, hips still.","Bend straight to the side.","Come back up past the middle."], badText:"Don’t twist or lean forward; bend straight sideways.",
      M:{db:{b0:4,b1:-24},cable:{b0:20,b1:-20,P:[-44,12,4]},heel:{heel:1}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"db"];
        if(m.heel){const j=body3(v3(0,-30,0),v3(0,1,0),v3(0,0,1)),b=lerp(-24,24,ease(t))*R;j.kn=[];j.an=[];
          [0,1].forEach(i=>{const H=j.hip[i];j.kn[i]=v3(H.x*1.5,H.y-SEG.thigh*.34,H.z+SEG.thigh*.94);j.an[i]=v3(j.kn[i].x,j.kn[i].y-6,j.kn[i].z-SEG.shin);});
          const T=SEG.torso,c3=va(j.Hc,vm(j.u,T*.45)),dE=v3(Math.sin(b),Math.cos(b)*.96,.28),Sc=va(c3,vm(vu(dE),T*.55));j.Sc=Sc;j.ctrl3=c3;const lt=v3(Math.cos(b),-Math.sin(b),0),w=18.5*BK.s*(BK.sh||1);j.sh=[vs(Sc,vm(lt,w)),va(Sc,vm(lt,w))];
          // the elbows point out to the sides and a little toward the floor (arms along the body, palms down); pointed at the
          // ceiling they needed the upper arm turned about 127° inward, past what a shoulder turns
          // Each hand's distance from its shoulder grows with the bend toward its side, from 92% of the arm’s length to 99.5%,
          // so the arm straightens over the whole reach (a target pushed past arm's length snapped the arm straight in 0.1 s)
          [0,1].forEach(i=>{const S=j.sh[i],sg=i?1:-1,L=SEG.ua+ARM,q=Math.max(0,Math.min(1,(sg*b/(24*R)+1)/2)),dr=vu(v3(sg*6,-L*.93,-11.5));arm3(j,i,va(S,vm(dr,L*(.92+.05*q))),v3(sg,0,-.25));});
          j.footTop=1;j.legf=v3(0,-1,0);if(bad&&t>.2) j.tc=BAD;return j;}
        const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),b=lerp(m.b0,m.b1,ease(t))*R,T=SEG.torso,c3=va(j.Hc,vm(j.u,T*.4)),fwd=bad?.35*Math.sin(Math.PI*t):0,dE=vu(v3(-Math.sin(b),Math.cos(b),fwd));
        j.Sc=va(c3,vm(dE,T*.6));j.ctrl3=c3;const lt=v3(Math.cos(b),Math.sin(b),0),w=18.5*BK.s*(BK.sh||1);j.sh=[vs(j.Sc,vm(lt,w)),va(j.Sc,vm(lt,w))];j.l=lt;
        const S0=j.sh[0],r=(SEG.ua+ARM)*.98;{const hx=j.hip[0].x-(o.mode==="cable"?14:16)*BK.s,x=Math.min(S0.x,hx),d=x-S0.x;arm3(j,0,v3(x,S0.y-Math.sqrt(Math.max(1,r*r-d*d-9)),S0.z+3),v3(-1,0,-.4));}arm3(j,1,va(headC(j),v3(6*BK.s,1,-11.2)),v3(1,.3,-.35));
        if(m.P) j.P=v3(m.P[0],m.P[1],m.P[2]);if(bad&&t>.2) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"db"];let back=m.heel?"":ground(-90,90),front="";
        if(m.heel){const Hc=PJ(j.Hc);back='<rect x="-24" y="'+f1(Hc.y-90)+'" width="48" height="140" rx="6" fill="var(--fill)" fill-opacity=".5"/>';}
        else if(j.P){const P=j.P,j0=this.pose(0,0,false,o),rise=Math.max(0,vl(vs(j.wr[0],P))-vl(vs(j0.wr[0],P)));back+=stackR(P.x-22,PJ(P),rise)+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/>';front=ln(PJ(j.wr[0]),PJ(P),2,"var(--l3)")+PROP.handle(PJ(j.wr[0]));}
        else front=PROP.db(PJ(j.wr[0]));
        return {back, front};}},
    // Bicycle and oblique crunches, from the side, lying on the back. Bicycle: the shoulders curled up, hands by the
    // head, one knee drawing in toward the chest while the other leg reaches long and low, then switching. Oblique
    // crunch: the knees dropped to one side, the shoulders curling up. The low back stays down. The mistake yanks the head.
    bicycle:{vb:"-140 -110 250 116", tempo:[.9,.2,.9,.2], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Shoulders up, hands by the head.","Elbow toward the opposite knee.","Switch sides smoothly."], badText:"Don’t yank the head forward with the hands.",
      pose(t,ph,bad,o){o=o||{};const obl=o.mode==="oblique",hy=-(2+14*BK.hips)*BK.s,H={x:0,y:hy},c=FAM.crunch.curl(H,-93,obl?lerp(0,30,ease(t)):lerp(26,32,Math.sin(Math.PI*t)),.5),u={x:Math.sin(c.tb*R),y:-Math.cos(c.tb*R)},fw={x:-u.y,y:u.x};
        const Wh={x:c.S.x+u.x*16*BK.s-fw.x*4,y:c.S.y+u.y*16*BK.s-fw.y*4},j={H,S:c.S,ctrl:c.ctrl,tb:c.tb,tp:c.tp,E:elbowOf(c.S,Wh),Wr:Wh};
        if(obl){const K={x:H.x+SEG.thigh*.95,y:-9*BK.s},A={x:K.x-SEG.shin*.9,y:-7*BK.s};Object.assign(j,{K,Ak:A,toe:{x:A.x-12,y:A.y+2}});}
        else{const q=t,nearIn=lerp(82,8,q),farIn=lerp(8,82,q),leg=th=>{const k=95*smooth01((82-th)/54),K=seg(H,SEG.thigh,th),A=seg(K,SEG.shin,th+k);return {K,A,toe:seg(A,14,th+k-90)};},a=leg(nearIn),b=leg(farIn);
          Object.assign(j,{K:a.K,Ak:a.A,toe:a.toe,K2:b.K,A2:b.A,toe2:b.toe});}
        if(bad){j.nk=30*Math.sin(Math.PI*t);j.tc=t>.2?BAD:0;}return j;},
      scene(j,t,ph,bad,o){return {back:ground(-138,108), front:""};}},
    // Hanging rotations, seen from the front: hands on the bar, the body below. Oblique knee raise: the knees come up and
    // across to one side. Windshield wipers: the legs held up toward the bar, sweeping from one side to the other. The
    // whole body rolls under the bar so its centre of mass stays straight below the hands. The mistake swings.
    hangrot:{vb:"-90 -250 180 256", tempo:[1.2,.5,1.2,.5], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Hang still, shoulders engaged.","Bring the legs up and to the side.","Lower under control, no swing."], badText:"Don’t swing to get the legs across.",
      pose(t,ph,bad,o){o=o||{};const wipe=o.mode==="wipers",G=v3(0,235,0),gx=22*BK.s,r=(SEG.ua+ARM)*.985,Sy=G.y-Math.sqrt(Math.max(0,r*r-Math.pow(gx-18.5*BK.s,2))),Hc0=v3(0,Sy-SEG.torso,0);
        const j=body3(Hc0,v3(0,1,0),v3(0,0,1));const q=ease(t),side=wipe?lerp(-1,1,q):lerp(0,1,q);j.kn=[];j.an=[];
        [0,1].forEach(i=>{const H=j.hip[i];let d1,d2;
          if(wipe){const a=side*40*R+(i?1:-1)*.11;d1=vu(v3(Math.sin(a),Math.cos(a)*.7,.75));d2=d1;(j.toes3=j.toes3||[])[i]=vu(va(vm(d1,.8),vm(vu(vx(d1,v3(1,0,0))),.6)));}
          else{const lift=lerp(0,105,q),ax=side*.55;d1=vu(v3(-ax*Math.sin(lift*R),-Math.cos(lift*R),Math.sin(lift*R)));d2=vu(va(d1,v3(0,-1.4*Math.sin(lift*R),-.3*Math.sin(lift*R))));}
          j.kn[i]=va(H,vm(d1,SEG.thigh));j.an[i]=va(j.kn[i],vm(d2,SEG.shin));});
        // the body slides sideways under the bar, the arms swinging together like a parallelogram, until its centre of mass
        // sits straight below the hands (a roll would bend one elbow); the mistake adds a swing about the bar
        const grips=[v3(-gx,G.y,0),v3(gx,G.y,0)];j.wr=grips.slice();
        for(let k=0;k<3;k++){j.el=[0,1].map(i=>vlerp(j.sh[i],grips[i],.5));const dx=G.x-com3(j).x,mv=p=>v3(p.x+dx,p.y,p.z);["Hc","Sc"].forEach(k=>j[k]=mv(j[k]));["sh","hip","kn","an"].forEach(k=>j[k]=j[k].map(mv));}
        const a=bad?.25*Math.sin(Math.PI*t):0;
        const rz=p=>{const d=vs(p,G);return va(G,v3(d.x*Math.cos(a)-d.y*Math.sin(a),d.x*Math.sin(a)+d.y*Math.cos(a),d.z));},rd=d=>v3(d.x*Math.cos(a)-d.y*Math.sin(a),d.x*Math.sin(a)+d.y*Math.cos(a),d.z);
        ["Hc","Sc"].forEach(k=>j[k]=rz(j[k]));["sh","hip","kn","an"].forEach(k=>j[k]=j[k].map(rz));j.u=rd(j.u);j.l=rd(j.l);j.f=rd(j.f);
        // the roll moves one shoulder away from its hand: lift the body straight up until that arm is just long enough, so neither arm overstretches
        const Lm=(SEG.ua+ARM)*.99,dy=Math.max(...[0,1].map(i=>{const h=Math.hypot(grips[i].x-j.sh[i].x,grips[i].z-j.sh[i].z);return G.y-Math.sqrt(Math.max(0,Lm*Lm-h*h))-j.sh[i].y;})),up=p=>v3(p.x,p.y+dy,p.z);
        ["Hc","Sc"].forEach(k=>j[k]=up(j[k]));["sh","hip","kn","an"].forEach(k=>j[k]=j[k].map(up));
        [0,1].forEach(i=>arm3(j,i,grips[i],v3(i?1:-1,0,0)));j.legf=v3(0,0,1);if(bad&&t>.2) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:'<rect x="-50" y="-237" width="100" height="4" rx="2" fill="var(--l3)"/>', front:""};}},
    // Seated machine presses, from the side: sitting on the seat, the back against a pad reclined a little, feet on the
    // floor. The handles ride on levers that swing from a pivot overhead, so the hands follow an arc from beside the
    // chest out to straight arms: forward at chest height (chest press, iso-lateral), forward and up (incline), forward
    // and down (decline). The shoulder press runs on a guide, straight up from beside the shoulders to lockout over
    // them. Forearms stay in line with the push; the stack rises as far as the handle travels. Seat and pad hold the
    // body, so balance is not at stake. The mistake lets the shoulders roll forward off the pad at the end.
    mpress:{vb:"-80 -215 230 221", tempo:[1,.5,1.6,.6], glow:t=>t, stretch:["Chest"], caps:[0,1,2,-1],
      cues:["Back flat on the pad, shoulders down.","Press until the arms are long.","Return slowly until the hands are by the chest."], badText:"Don’t let the shoulders roll forward off the pad.",
      M:{chest:{tb:-8,dir:0},iso:{tb:-8,dir:4},incline:{tb:-16,dir:-34},decline:{tb:-6,dir:24},shoulder:{tb:-10,up:1}},
      // the rest of the body and where the handles start and end
      base(m){const H={x:0,y:-42-15*BK.s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,S=seg(H,SEG.torso,m.tb),u={x:(S.x-H.x)/SEG.torso,y:(S.y-H.y)/SEG.torso},fw={x:-u.y,y:u.x},r=(SEG.ua+ARM)*.96;
        let W0,d;if(m.up){W0={x:S.x+3*BK.s,y:S.y-4*BK.s};d={x:0,y:-1};}else{const s=.8;W0={x:H.x+(S.x-H.x)*s+fw.x*(SURF.torso.f(s)+GAP+RIM+5),y:H.y+(S.y-H.y)*s+fw.y*(SURF.torso.f(s)+GAP+RIM+5)};d={x:Math.cos(m.dir*R),y:Math.sin(m.dir*R)};}
        const dl=Math.hypot(d.x,d.y);d={x:d.x/dl,y:d.y/dl};const q={x:W0.x-S.x,y:W0.y-S.y},b=q.x*d.x+q.y*d.y,c=q.x*q.x+q.y*q.y-r*r,L=-b+Math.sqrt(Math.max(0,b*b-c)),W1={x:W0.x+d.x*L,y:W0.y+d.y*L};
        return {A,K,H,S,W0,W1};},
      path(o){const m=this.M[o.mode||"chest"],b=this.base(m);if(m.up) return t=>({x:lerp(b.W0.x,b.W1.x,t),y:lerp(b.W0.y,b.W1.y,t)});const f=FAM.rowsup.lever(b.W0,b.W1,true);return f;},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"chest"],b=this.base(m),roll=bad?14*smooth01((t-.5)/.5):0,tb=m.tb+roll,S=seg(b.H,SEG.torso,tb),W=this.path(o)(t);
        return {A:b.A,K:b.K,H:b.H,S,tb,E:elbowOf(S,W),Wr:W,tc:bad&&t>.5?BAD:0};},
      scene(j,t,ph,bad,o){const m=this.M[o.mode||"chest"],path=this.path(o),W0=path(0),H=j.H,u={x:Math.sin(m.tb*R),y:-Math.cos(m.tb*R)},bk={x:u.y,y:-u.x},q=(a,b)=>f1(H.x+bk.x*a+u.x*b)+','+f1(H.y+bk.y*a+u.y*b);
        let back=ground(-75,150)+'<rect x="-18" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="0" y="-36" width="4" height="36" fill="var(--fill)"/><polygon points="'+q(13.4,-6)+' '+q(13.4,66)+' '+q(19.4,66)+' '+q(19.4,-6)+'" fill="var(--fill)"/>';
        const trav=Math.hypot(j.Wr.x-W0.x,j.Wr.y-W0.y);back+='<rect x="-58" y="-212" width="4" height="212" fill="var(--fill)"/>'+stackR(-50,{x:-52,y:-200},trav*.8);
        let front="";if(path.pivot){const P=path.pivot;back+=ln({x:-56,y:P.y},P,4,"var(--fill)");front=ln(P,j.Wr,3,"var(--l3)")+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="4" fill="var(--l3)"/>';}
        else back+=ln({x:j.Wr.x+6,y:-200},{x:j.Wr.x+6,y:-60},3,"var(--fill)");
        return {back, front:front+PROP.handle(j.Wr)};}},
    // Standing presses, from the side. Cable chest press: a split stance facing away from two cables at shoulder height;
    // the handles press straight forward from beside the chest. The cables pull the hands back, so the lifter leans
    // forward until the centre of pressure (gravity and the pull together) sits between the feet; the cables stay taut
    // and the stacks rise as the hands move away. Svend press: feet together, a plate squeezed flat between the palms
    // at the chest, pressed straight out and back; the lifter leans back a touch so body and plate balance over mid-foot.
    // Landmine press: a split stance facing the bar's pivot on the floor ahead; the bar's end starts at the front of the
    // shoulder and is pressed up and forward along the arc it makes about that pivot, the hand carrying part of its
    // weight. The mistake leans back and pushes with the lower back.
    standpress:{vb:"-110 -210 275 216", tempo:[1,.5,1.4,.6], glow:t=>t, stretch:["Chest"], caps:[0,1,2,-1],
      cues:["Brace, ribs down.","Press straight out until the arms are long.","Bring the hands back to the chest."], badText:"Don’t lean back and push with the lower back.",
      M:{cable:{split:1,P:{x:-80,y:-150},k:.12},svend:{load:.12},landmine:{split:1,pivot:{x:178,y:0},load:.1}},
      build(m,lam,o){if(m.split){const A={x:0,y:-SEG.ankle},A2={x:-48*BK.kl,y:-13*BK.s},toe2={x:A2.x+11.5,y:A2.y+7.1},H={x:-18*BK.kl,y:-(SEG.shin+SEG.thigh)*.95-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,K2=ik(H,A2,SEG.thigh,SEG.shin,-1).e,tb=lam,S=seg(H,SEG.torso,tb);return {A,K,H,K2,A2,toe2,S,tb};}
        const j=FAM.upright.build(lam);return j;},
      hands(m,j,t,o){const S=j.S,u={x:(S.x-j.H.x)/SEG.torso,y:(S.y-j.H.y)/SEG.torso},fw={x:-u.y,y:u.x},r=(SEG.ua+ARM)*.96;
        if(m.pivot){const W0={x:S.x+fw.x*17*BK.s+u.x*3,y:S.y+fw.y*17*BK.s+u.y*3},P=m.pivot,Rb=Math.hypot(W0.x-P.x,W0.y-P.y),dx=S.x-P.x,dy=S.y-P.y,D=Math.hypot(dx,dy),a=(Rb*Rb-r*r+D*D)/(2*D),h=Math.sqrt(Math.max(0,Rb*Rb-a*a)),M0={x:P.x+dx/D*a,y:P.y+dy/D*a};
          const c1={x:M0.x-dy/D*h,y:M0.y+dx/D*h},c2={x:M0.x+dy/D*h,y:M0.y-dx/D*h},W1=c1.y<c2.y?c1:c2,a0=Math.atan2(W0.y-P.y,W0.x-P.x),a1=Math.atan2(W1.y-P.y,W1.x-P.x),aa=lerp(a0,a1,t);return {x:P.x+Rb*Math.cos(aa),y:P.y+Rb*Math.sin(aa)};}
        const s=.82,W0={x:j.H.x+(S.x-j.H.x)*s+fw.x*(SURF.torso.f(s)+GAP+RIM+4),y:j.H.y+(S.y-j.H.y)*s+fw.y*(SURF.torso.f(s)+GAP+RIM+4)},dy=W0.y-S.y,W1={x:S.x+Math.sqrt(Math.max(0,r*r-dy*dy)),y:W0.y};return {x:lerp(W0.x,W1.x,t),y:W0.y};},
      force(m){return j=>{if(!m.P) return {x:0,y:0,at:j.Wr};const d={x:m.P.x-j.Wr.x,y:m.P.y-j.Wr.y},l=Math.hypot(d.x,d.y)||1;return {x:d.x/l*m.k,y:d.y/l*m.k,at:j.Wr};};},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"cable"],self=this,mk=lam=>{const j=self.build(m,lam,o),W=self.hands(m,j,t,o);j.Wr=W;j.E=elbowOf(j.S,W);if(m.load) j.L=W;return j;};
        // split stance: lam is the trunk's lean forward; feet together (the upright row's build): lam leans back from the ankles
        let lam;if(m.split){const mid=lam=>{const j=self.build(m,lam,o),W=self.hands(m,j,.5,o);j.Wr=W;j.E=elbowOf(j.S,W);if(m.load) j.L=W;return j;};lam=Math.min(m.pivot?8:10,balanceF(mid,-16*BK.kl,-20,40,m.load||0,this.force(m)));}   // (a lean the front foot takes; no more, or the chest faces the floor)
        else lam=-balance(mk,MID,-20,20,m.load).tb;
        if(bad) lam+=(m.split?-14:14)*smooth01(t);const j=mk(lam),E=elbowOf(j.S,j.Wr);return Object.assign(j,{E,tc:bad&&t>.15?BAD:0});},
      scene(j,t,ph,bad,o){const mode=o.mode||"cable",m=this.M[mode];let back=ground(-105,150),front="";
        if(mode==="cable"){const P=m.P,j0=this.pose(0,0,false,o);back+='<rect x="'+f1(P.x-12)+'" y="-205" width="4" height="205" fill="var(--fill)"/>'+stackR(P.x-30,P,Math.max(0,Math.hypot(j.Wr.x-P.x,j.Wr.y-P.y)-Math.hypot(j0.Wr.x-P.x,j0.Wr.y-P.y)))+'<circle cx="'+f1(P.x)+'" cy="'+f1(P.y)+'" r="5" fill="var(--fill)"/>'+ln(j.Wr,P,2,"var(--l3)");front=PROP.handle(j.Wr);}
        else if(mode==="svend") front='<circle cx="'+f1(j.Wr.x+2)+'" cy="'+f1(j.Wr.y)+'" r="12" fill="url(#figGear)"/><circle cx="'+f1(j.Wr.x+2)+'" cy="'+f1(j.Wr.y)+'" r="2.5" fill="#fff" fill-opacity=".55"/>';
        else{const P=m.pivot,d={x:j.Wr.x-P.x,y:j.Wr.y-P.y},l=Math.hypot(d.x,d.y),pl={x:j.Wr.x-d.x/l*16,y:j.Wr.y-d.y/l*16};back+='<circle cx="'+f1(P.x)+'" cy="'+f1(P.y-3)+'" r="5" fill="var(--l3)"/>';front=ln(P,j.Wr,4,"var(--l3)")+disc(pl,15);}
        return {back, front};}},
    // Overhead cable curl, seen from the front: standing between two towers, a handle in each hand from pulleys a little
    // above shoulder height, the upper arms held out level to the sides; the elbows bend and the hands come in toward the
    // ears, then go back out. The two cables pull equally to each side, so the pulls cancel side to side; they stay taut
    // and both stacks rise as the hands move away from the pulleys. The mistake lets the elbows drop.
    ohcurl:{vb:"-144 -232 288 238", tempo:[1,.6,1.6,.6], glow:t=>1-t, stretch:["Biceps"], caps:[0,1,2,-1],
      cues:["Arms out level, elbows high.","Curl the hands toward the ears.","Straighten the arms slowly."], badText:"Don’t let the elbows drop.",
      P(j,i){const sx=i?1:-1;return v3(sx*105*BK.s,j.sh[i].y,0);},
      pose(t,ph,bad,o){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1)),.55);j.el=[];j.wr=[];
        [0,1].forEach(i=>{const sx=i?1:-1,S=j.sh[i],dr=(bad?24*t:0)*R,E=v3(S.x+sx*SEG.ua*Math.cos(dr),S.y-SEG.ua*Math.sin(dr),S.z),ph2=lerp(4,128,t)*R+dr,W=v3(E.x+sx*ARM*Math.cos(ph2),E.y+ARM*Math.sin(ph2)-ARM*0,E.z);
          j.el[i]=E;j.wr[i]=W;});if(bad&&t>.2) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const j0=this.pose(0,0,false,o);let back=ground(-125,125),front="";
        [0,1].forEach(i=>{const P=this.P(j,i),Pp=PJ(P),rise=Math.max(0,vl(vs(j.wr[i],P))-vl(vs(j0.wr[i],P))),sx=i?1:-1;
          back+='<rect x="'+f1(Pp.x+sx*8-2)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(Pp.x+(i?6:-24),Pp,rise)+'<circle cx="'+f1(Pp.x)+'" cy="'+f1(Pp.y)+'" r="5" fill="var(--fill)"/>';
          front+=ln(PJ(j.wr[i]),Pp,2,"var(--l3)")+PROP.handle(PJ(j.wr[i]));});
        return {back, front};}},
    // Kettlebell swings and their relatives, from the side. The body hinges: from the bottom (hips back, the trunk
    // leaning about 50°, knees soft, the bell back between the legs) the hips snap forward to standing tall, and the bell
    // floats up on straight arms to chest height (a pendulum from the shoulders). The thigh angle is solved so lifter and
    // bell together balance over mid-foot in every frame. The bell hangs beyond the hand along the arm while it swings;
    // for the rack (clean) and overhead (snatch, press) it turns over onto the back of the forearm. Snatch: the swing
    // goes on into a high pull and the hand punches through to lockout over the shoulder. Clean: the bell is drawn in
    // close and lands in the rack at the chest, the elbow by the ribs. High pull: the elbow pulls high and back. Clean
    // and press: the clean, then a strict press from the rack. The mistake squats the swing and lifts with the arms.
    kbswing:{vb:"-110 -235 230 241", wave:1, tempo:[.8,.1,.8,.15], glow:t=>1-t, stretch:["Hamstrings","Glutes"], caps:[0,1,2,-1],
      cues:["Hinge: hips back, flat back, bell between the legs.","Snap the hips forward; the bell floats up.","Let it fall back between the legs and hinge again."], badText:"Don’t squat the swing or lift the bell with the arms.",
      M:{swing:{},snatch:{snatch:1},clean:{clean:1},highpull:{hp:1},cleanpress:{clean:1,press:1}},
      LOAD:.25,RACK:{x:-.3,y:.954},
      // the hand, its elbow and the bell's centre at time t for the body j
      hand(m,t,j){const S=j.S,r=(SEG.ua+ARM)*.99,arm=a=>({x:S.x+r*Math.sin(a*R),y:S.y+r*Math.cos(a*R)});
        // the hand goes about the shoulder in one go, by its angle (0 hanging, 90 level, 180 overhead) and how far out it is
        // (far: the arm's length as 1, or cm): straight while the bell swings, drawn in as it is pulled, no stop on the way
        const path=(q,T,an,far)=>{const a=thru(T,an,q)*R,d=thru(T,far.map(f=>f<=1?f*r:f*BK.s),q);return {x:S.x+d*Math.sin(a),y:S.y+d*Math.cos(a)};},RK=this.RACK;
        let W,E=null,dir,flip=0;
        if(m.snatch){ W=path(t,[0,.2,.38,.52,.68,.84,1],[-24,12,48,80,130,165,178.3],[1,1,1,1,34,46,.98]); flip=smooth01((t-.62)/.3); }
        else if(m.clean){ const tc=m.press?Math.min(1,t/.6):t; W=path(tc,[0,.28,.5,.75,1],[-24,10,38,56,70.6],[1,1,1,30,18]); flip=smooth01((tc-.55)/.35);
          if(m.press&&t>.6){const u=smooth01((t-.6)/.4),R0={x:S.x+17*BK.s,y:S.y+6*BK.s};W={x:lerp(R0.x,S.x+1.5*BK.s,u),y:lerp(R0.y,S.y-r*.98,u)};flip=1;} }
        else if(m.hp){ W=path(t,[0,.25,.52,1],[-24,16,56,82],[1,1,1,28.3]); if(t>.52){const e1=ik(S,W,SEG.ua,ARM,1).e,e2=ik(S,W,SEG.ua,ARM,-1).e;E=e1.y<e2.y?e1:e2;} }
        else W=arm(lerp(-24,92,t));
        // (the elbow comes out of the straight arm over the first bit of the bend)
        {const d=Math.hypot(W.x-S.x,W.y-S.y),k=smooth01((r*.998-d)/(r*.05)),E0={x:S.x+(W.x-S.x)*SEG.ua/r,y:S.y+(W.y-S.y)*SEG.ua/r},E1=E||(k>0?elbowNat(S,W,SEG.ua,ARM):E0);E={x:lerp(E0.x,E1.x,k),y:lerp(E0.y,E1.y,k)};}
        // (over the front of the hand, by its angle: the two directions are nearly opposite)
        const da=lerp(Math.atan2(W.x-S.x,W.y-S.y),Math.atan2(RK.x,RK.y),flip);dir={x:Math.sin(da),y:Math.cos(da)};
        return {W,E,dir,bell:{x:W.x+dir.x*12*BK.s,y:W.y+dir.y*12*BK.s}};},
      // the body at hinge s (0 bottom, 1 standing), the thigh angle solved for balance over mid-foot, bell included
      body(m,t,s,bad){const A={x:0,y:-SEG.ankle},self=this,ss=x=>smooth01(x/(m.snatch||m.clean||m.hp?.5:.55));
        const mk=(ta,t,s)=>{const tb=bad?lerp(22,0,s):lerp(56,0,s),sa=bad?lerp(30,0,s):lerp(12,0,s),K=seg(A,SEG.shin,Math.max(sa,ta)),H=seg(K,SEG.thigh,ta),S=seg(H,SEG.torso,tb),j={A,K,H,S,tb},h=self.hand(m,t,j);j.Wr=h.W;j.E=h.E;j.L=h.bell;j.dir=h.dir;return j;};
        // (balanced over the moments around this one: a bell on its way carries itself for that long, and the body does not jerk after it)
        let ta=0;[1,2,3,2,1].forEach((w,i)=>{const x=clamp(t+(i-2)*(m.press?.042:.07)),q=balance(a=>mk(a,x,ss(x)),MID,-75,25,this.LOAD);ta+=w/9*Math.atan2(q.H.x-q.K.x,q.K.y-q.H.y)/R;});return mk(ta,t,s);},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"swing"],s=m.snatch||m.clean||m.hp?smooth01(t/.5):smooth01(t/.55),j=this.body(m,t,s,bad);if(bad&&t>.15) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=16;i++) pts.push(this.pose(i/16,0,false,o).L);const d=j.dir,n={x:-d.y,y:d.x},W=j.Wr,B=j.L;
        const handle='<path d="M'+f1(W.x+n.x*5)+' '+f1(W.y+n.y*5)+'Q'+f1(W.x-d.x*4)+' '+f1(W.y-d.y*4)+' '+f1(W.x-n.x*5)+' '+f1(W.y-n.y*5)+'" fill="none" stroke="url(#figGear)" stroke-width="3"/>';
        if(REC) REC.push({t:"kb2",w:W,c:B});   // for the 3D view: the bell hangs from the handle along the swing
        return {back:ground(-105,120), front:trace(pts,ph===0||ph===2?.6:.3)+handle+'<circle cx="'+f1(B.x)+'" cy="'+f1(B.y)+'" r="'+f1(10*BK.s)+'" fill="url(#figGear)"/>'};}},
    // Kettlebell windmill, seen from the front: feet wide and planted, the bell locked out overhead in one hand (eyes
    // on it); the hips push out toward the bell side and the trunk hinges down toward the other side until that hand
    // reaches the front foot, the bell arm staying vertical over its shoulder. The hips' sideways shift is solved so
    // the centre of mass, the bell's included, stays between the feet. The mistake lets the bell arm bend and drift.
    windmill:{vb:"-120 -240 240 246", tempo:[1.8,.6,1.6,.6], glow:t=>t, stretch:["Hamstrings","Core"], caps:[0,1,2,-1],
      cues:["Bell locked out overhead, eyes on it.","Push the hips out; hinge down toward the front foot.","Stand back up, the bell straight above the shoulder."], badText:"Don’t bend the bell arm or let it drift.",
      LOAD:.2,
      pose(t,ph,bad,o){const f=v3(0,0,1),j0=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),f),.55),a=lerp(0,66,t)*R,psi=lerp(12,46,t)*R,LL=(SEG.shin+SEG.thigh)*.992,an=j0.an.map((A,i)=>v3((i?1:-1)*31*BK.s,SEG.ankle,(i?-7:7)*BK.s)),r=(SEG.ua+ARM)*.98,self=this;
        // the feet wide and turned away from the bell, the hips turned with them, so going down is mostly a fold at the hips;
        // the chest turns open the other way until the shoulders are stacked under the bell
        const mk=sh=>{const u=v3(-Math.sin(a),Math.cos(a),0),j=body3(v3(sh,0,-sh*.35),u,f),pf=FAM.twist.rotA(f,u,-psi),pl=FAM.twist.rotA(j.l,u,-psi),hw=8.8*BK.s*BK.hips;j.hip=[vs(j.Hc,vm(pl,hw)),va(j.Hc,vm(pl,hw))];const dy=Math.min(...an.map((A,i)=>{const dx=j.hip[i].x-A.x,dz=j.hip[i].z-A.z;return A.y+Math.sqrt(Math.max(0,LL*LL-dx*dx-dz*dz))-j.hip[i].y;}));
          xf(j,q=>v3(q.x,q.y+dy,q.z),d=>d);j.pf=pf;j.toe3=v3(-.55,0,.84);j.an=an.slice();j.kn=[0,1].map(i=>ik3(an[i],j.hip[i],SEG.shin,SEG.thigh,j.toe3));
          const up=j.sh[0].y>j.sh[1].y?0:1,dn=1-up,drift=bad?18*smooth01(t)*BK.s:0;j.el=[];j.wr=[];
          j.wr[up]=v3(j.sh[up].x-drift,j.sh[up].y+r*(bad?.9:1),j.sh[up].z);j.el[up]=bad?ik3(j.sh[up],j.wr[up],SEG.ua,ARM,v3(1,0,.4)):vlerp(j.sh[up],j.wr[up],SEG.ua/(SEG.ua+ARM));
          {const q=(1-smooth01(t*1.6))*BK.s,w=v3(j.sh[dn].x+(dn?1:-1)*15*q,j.sh[dn].y-r,j.sh[dn].z+4+3*q),d=vs(w,j.sh[dn]);j.wr[dn]=va(j.sh[dn],vm(vu(d),r));}j.el[dn]=vlerp(j.sh[dn],j.wr[dn],SEG.ua/(SEG.ua+ARM));j.up=up;j.W=j.wr[up];return j;};
        let lo=-25,hi=35;for(let i=0;i<22;i++){const m=(lo+hi)/2,c=com3(mk(m),[{m:self.LOAD,p:mk(m).W}]).x;if(c>0) hi=m;else lo=m;}
        const j=mk((lo+hi)/2);if(bad&&t>.2) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:ground(-115,115), front:PROP.kb(PJ(j.W))};}},
    // Kettlebell halo, seen from the front: standing tall, the bell held upside down by the horns at chin height, circled
    // round the head close to it (in front, past one ear, behind the head, past the other ear), then the other way. The
    // body stays still; behind the head the bell is hidden by it.
    halo:{vb:"-90 -232 180 238", tempo:[3.2,.2,3.2,.2], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Bell upside down by the horns, at the chin.","Circle it close round the head.","Keep the ribs down; go the other way."], badText:"Don’t lean or arch to get the bell round.",
      // (the bell's circle at the temples' height: at the chin, passing beside the head the near hand came within 12 cm of
      // its shoulder, the arm folded past what it can)
      // Beside the head the hands are higher, so the far arm passes over the crown; its elbow goes from the front over the
      // top to the back (pole: which way it points as the bell goes round, starting in front and going to its own side)
      LIFT:26,POLE:[[.7,-.4,.5],[.9,-.4,.3],[1,-.3,-.1],[.9,0,-.5],[.6,.35,-.7],[.4,.8,-.55],[.3,1,.05],[.3,.6,.75]],
      // the bell tips back as it passes the ears, square to both forearms there (kept upright, the near wrist bent 86°)
      tip(t){const b=62*R*(1-Math.cos(2*Math.PI*t)**4);return [0,Math.cos(b),-Math.sin(b)];},
      pole(t,e){const u=(((t*e)%1)+1)%1*8,i=Math.floor(u)%8,f=u-Math.floor(u),P=this.POLE,q=k=>P[(k+8)%8];return [0,1,2].map(k=>{const a=q(i-1)[k],b=q(i)[k],c=q(i+1)[k],d=q(i+2)[k];return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));});},
      pose(t,ph,bad,o){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1)),.3),h=headC(j),th=2*Math.PI*t,R0=(bad?28:23)*BK.s,C=va(h,v3(0,2*BK.s,0)),W=va(C,v3(R0*Math.sin(th),this.LIFT*BK.s*(1-Math.cos(th)**4),R0*Math.cos(th)));
        [0,1].forEach(i=>arm3(j,i,va(W,v3((i?3:-3)*BK.s,-3*BK.s,0)),(q=>v3((i?1:-1)*q[0],q[1],q[2]))(this.pole(t,i?1:-1))));j.W=W;j.front=W.z>h.z-2;if(bad&&t>.2) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const B=PJ(j.W),bell='<circle cx="'+f1(B.x)+'" cy="'+f1(B.y-6)+'" r="'+f1(10*BK.s)+'" fill="url(#figGear)"/>';return {back:ground(-85,85)+(j.front?"":bell), front:j.front?bell:""};}},
    // Thruster: a front squat that flows straight into an overhead press: from the bottom of the squat (the bar in the
    // front rack) the lifter drives up, and as the hips reach full extension the bar keeps going to lockout over the
    // shoulders, over mid-foot. The squat half is the front squat's (balanced over mid-foot); the press runs straight up.
    thruster:{vb:"-95 -260 200 266", tempo:[1.6,.4,1.6,.6], glow:t=>1-t, stretch:["Quads","Glutes"], caps:[0,1,2,-1],
      cues:["Bar in the front rack, squat deep.","Drive up and push the bar on overhead.","Bring it back to the rack as you sit down."], badText:"Don’t press before the legs have finished driving.",
      pose(t,ph,bad,o){const s=1-smooth01(t/.6),q=smooth01((t-(bad?.2:.5))/.5),j=FAM.squat.pose(s,0,false,{rack:"front"}),S=j.S,R0=j.Wr,L=(SEG.ua+ARM)*.97,dx=MID-S.x,top={x:MID,y:S.y-Math.sqrt(Math.max(0,L*L-dx*dx))};
        if(q<=0) return Object.assign(j,{tc:0});const W={x:lerp(R0.x,top.x,q),y:lerp(R0.y,top.y,q)-(bad?0:0)},E1=elbowUnder(S,W);
        // the elbow swings from the rack (high and forward) to under the bar over the first part of the drive, about the
        // shoulder: it went there in one frame as the bar left the shoulders
        const wb=smooth01(q/.35),a0=Math.atan2(j.E.y-S.y,j.E.x-S.x),a1=Math.atan2(E1.y-S.y,E1.x-S.x),da=Math.atan2(Math.sin(a1-a0),Math.cos(a1-a0)),r=lerp(Math.hypot(j.E.x-S.x,j.E.y-S.y),Math.hypot(E1.x-S.x,E1.y-S.y),wb),E={x:S.x+r*Math.cos(a0+da*wb),y:S.y+r*Math.sin(a0+da*wb)};
        const out=Object.assign({},j,{E,Wr:W,L:W});if(bad&&t>.3&&t<.7) out.tc=BAD;return out;},
      scene(j,t,ph,bad,o){return {back:ground(-70,80), front:disc(j.Wr,22)+dash({x:MID,y:-3},{x:MID,y:-250},ph===0?.8:.35)};}},
    // Turkish get-up, from the side, getting up (and back down in reverse). The bell stays locked out straight above
    // its shoulder the whole way. Stages: lying on the back, the bell-side knee bent with the foot flat, the other leg
    // straight; roll up onto the far elbow; up onto the far hand; the high bridge (hips lifted, on the hand, the near foot
    // and the far heel, the far leg straight); the far leg sweeps under to kneel on that knee; the trunk comes upright
    // and the hand leaves the floor; the lunge up; the back foot steps up beside the front. Every contact that bears
    // weight stays put while it does (the near foot throughout, the far heel to the bridge, the hand from planting to
    // lifting, the knee while kneeling); the legs and the support arm reach them by inverse kinematics.
    tgu:{vb:"-120 -248 250 254", tempo:[8,1,8,1], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Bell locked out, eyes on it, the near knee bent.","Elbow, hand, bridge, sweep the leg under, stand.","Reverse every step to lie back down."], badText:"Don’t let the bell arm bend or drift off vertical.",
      KT:[0,.12,.23,.35,.53,.7,.86,1],
      keys(){const ks=[BK.s,SEG.ua,SEG.ankle,SEG.torso,SEG.fs,BK.sh].join();if(this._k&&this._ks===ks) return this._k;const T=SEG.torso,LL=SEG.shin+SEG.thigh,ank=SEG.ankle,hy=-(2+14*BK.hips)*BK.s,rs=(SEG.ua+SEG.fa)*.97,H0={x:0,y:hy};
        const Ap={x:38*BK.kl,y:-ank},A2f={x:Math.sqrt(LL*LL-(hy+ank)*(hy+ank))*.995,y:-ank},V=SEG.fs===1,ro=V?[0,50,62,72,84,0,0,0]:[0,0,0,0,0,0,0,0],rp=V?[0,12,22,48,56,0,0,0]:ro,
          // rolling up onto the elbow and the hand, the chest turns to the side and the shoulders come one above the other (ro: the
          // chest's turn, rp: the pelvis's); so the lean is a fold and a side bend at the hips. In 3D only: the side view cannot
          // show it, and leaning straight back there the kneeling hip was bent 90 degrees backward
          low=(S,tb,ps)=>{const q=18.5*BK.s*(BK.sh||1)*Math.sin(ps*R);return {x:S.x-q*Math.cos(tb*R),y:S.y-q*Math.sin(tb*R)};},
          lean=(tb,ps)=>{const y=seg(H0,T,tb).y;let lo=tb,hi=-5;for(let n=0;n<24;n++){const m=(lo+hi)/2;if(low(seg(H0,T,m),m,ps).y>y) lo=m;else hi=m;}return V?lo:tb;},
          tb1=lean(-62,ro[1]),tb2=lean(-44,ro[2]),S1=low(seg(H0,T,tb1),tb1,ro[1]),S2=low(seg(H0,T,tb2),tb2,ro[2]),Ph={x:S2.x-(V?3:8)*BK.s,y:-HFL*BK.s};
        const h3y=-40*BK.s,H3={x:A2f.x-Math.sqrt(Math.max(0,LL*LL-(h3y+ank)*(h3y+ank))),y:h3y},Kf={x:Ph.x+34*BK.s,y:-6*BK.s},H4={x:Kf.x+3*BK.s,y:Kf.y-SEG.thigh*.99};
        const tbFor=(H,P,lo,hi,ps)=>{let a=lo,b=hi;for(let i=0;i<30;i++){const m=(a+b)/2,q=low(seg(H,T,m),m,ps);if(Math.hypot(q.x-P.x,q.y-P.y)>rs*.98) b=m;else a=m;}return a;};
        const tb3=tbFor(H3,Ph,-80,-20,ro[3]),hw=V?12.5*BK.s*BK.hips:0,tb4=tbFor({x:H4.x,y:H4.y-hw*Math.sin(rp[4]*R)},Ph,-60,0,ro[4]),A2k={x:Kf.x-SEG.shin*.97,y:-ank*.7},rb=Math.hypot(14,ank*.74),dl=Math.atan2(ank*.74,14),f0=-65*R,f1=5*R,f2=42*R,
          // the back foot: the ankle over the ball of the foot (Bl) with the sole at the angle fo from straight down; kneeling, on the shin from the knee K
          onBall=(fo,B)=>({x:B.x-rb*Math.sin(fo-dl),y:B.y-rb*Math.cos(fo-dl)}),tuck=(fo,K,ex)=>{const y=-Math.max(ank*.7,ank*.26+rb*Math.cos(fo-dl))-(ex||0);return {x:K.x-Math.sqrt(Math.max(1,SEG.shin*SEG.shin-(y-K.y)*(y-K.y))),y};},TA=tuck(f1,Kf),Bl={x:TA.x+rb*Math.sin(f1-dl),y:-ank*.26},
          H6x=lerp(Kf.x,Ap.x,.42),A6=onBall(f2,Bl),H6={x:H6x,y:-Math.min(LL*.9+ank,-A6.y+Math.sqrt(Math.max(1,LL*LL*.98-(H6x-A6.x)*(H6x-A6.x))))},H7={x:Ap.x-2*BK.s,y:-(SEG.shin+SEG.thigh)*.99-ank};
        this._ks=ks;return this._k={T,LL,rs,H0,Ap,A2f,Ph,Kf,A2k,S1,H:[H0,H0,H0,H3,H4,H4,H6,H7],hw,ro,rp,low,tb:[-90,tb1,tb2,tb3,tb4,0,4,0],toe:{f0,f1,f2,Bl,tuck,onBall}};},
      pose(t,ph,bad,o){const k=this.keys(),KT=this.KT;let i=0;while(i<KT.length-2&&t>KT[i+1]) i++;const u=smooth01((t-KT[i])/(KT[i+1]-KT[i]));
        const pp=lerp(k.rp[i],k.rp[i+1],u),H={x:lerp(k.H[i].x,k.H[i+1].x,u),y:lerp(k.H[i].y,k.H[i+1].y,u)-(i===3?smooth01(u*1.3):i===4?1:0)*k.hw*Math.sin(pp*R)};let tb=lerp(k.tb[i],k.tb[i+1],u);const ps=lerp(k.ro[i],k.ro[i+1],u);   // (the pelvis turned on its side, the kneeling leg's hip is the lower one: the hips' middle sits that much higher)
        // while the hand is planted the trunk stays within its reach (it leans toward the hand as far as it must)
        if(i===2||i===3){const ra=(SEG.ua+SEG.fa)*.985,far=a=>{const q=k.low(seg(H,k.T,a),a,ps);return Math.hypot(q.x-k.Ph.x,q.y-k.Ph.y)>ra;};if(far(tb)) for(let dd=1;dd<=70;dd++){ if(!far(tb-dd)){ tb-=dd; break; } if(!far(tb+dd)){ tb+=dd; break; } }}
        // the hand leaving the floor, the lean it needed fades out as it lifts (dropped at once, the shoulders jumped 24 cm)
        else if(i===4){const ra=(SEG.ua+SEG.fa)*.985,far=a=>{const q=k.low(seg(H,k.T,a),a,ps);return Math.hypot(q.x-k.Ph.x,q.y-k.Ph.y)>ra;};let t2=tb;if(far(tb)) for(let dd=1;dd<=70;dd++){ if(!far(tb-dd)){ t2=tb-dd; break; } if(!far(tb+dd)){ t2=tb+dd; break; } }tb=lerp(t2,tb,smooth01(u*1.4));}
        const S=seg(H,k.T,tb),r=(SEG.ua+ARM)*.98,mid=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}),dirv=(a,b)=>{const l=Math.hypot(b.x-a.x,b.y-a.y)||1;return {x:(b.x-a.x)/l,y:(b.y-a.y)/l};};
        // the bell arm, straight up over the shoulder (the mistake lets it drift back)
        const drift=bad?14*Math.sin(Math.PI*t)*BK.s:0,Wr={x:S.x-drift,y:S.y-r*(bad?.92:1)},E=bad?elbowNat(S,Wr,SEG.ua,ARM):mid(S,Wr,SEG.ua/(SEG.ua+ARM));
        // the near (bent) leg: its foot planted, until it is the front foot of the lunge and stays
        const K=ik(k.Ap,H,SEG.shin,SEG.thigh,1).e;
        // the far leg
        let K2,A2,toe2;const kneeOn=Kf=>({x:H.x+(Kf.x-H.x)*SEG.thigh/Math.max(1e-6,Math.hypot(Kf.x-H.x,Kf.y-H.y)),y:H.y+(Kf.y-H.y)*SEG.thigh/Math.max(1e-6,Math.hypot(Kf.x-H.x,Kf.y-H.y))});
        if(t<=KT[3]){A2=k.A2f;K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;toe2={x:A2.x+3,y:A2.y-14};}
        else if(t<=KT[4]){
          // the leg sweeps through: the foot slides back along the floor (a little off it midway) from where it was to where
          // the kneeling shin puts it, the knee where the thigh and shin meet (sweeping the shin's angle instead, it
          // pointed into the floor midway and the foot jumped from in front of the knee to behind it, 90 cm in a frame)
          const Ke=kneeOn(k.Kf),de=dirv(k.Kf,k.A2k),Ae={x:Ke.x+de.x*SEG.shin,y:Ke.y+de.y*SEG.shin},f=smooth01(u),LLr=(SEG.shin+SEG.thigh)*.995;
          A2={x:lerp(k.A2f.x,Ae.x,f),y:lerp(k.A2f.y,Ae.y,f)-9*Math.sin(Math.PI*u)*BK.s};const dA=Math.hypot(A2.x-H.x,A2.y-H.y);if(dA>LLr) A2={x:H.x+(A2.x-H.x)*LLr/dA,y:H.y+(A2.y-H.y)*LLr/dA};
          K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;const dk=dirv(K2,A2),th=lerp(-14,63,f)*R,c=Math.cos(th),sn=Math.sin(th);toe2={x:A2.x+13.5*(dk.y*c+dk.x*sn),y:A2.y+13.5*(-dk.x*c+dk.y*sn)};}
        else{
          // from the laces the toes tuck under as the trunk comes up (the shin pivots on the knee, the ankle rising just enough
          // for the toes to clear the floor), then the ball of the foot stays where it is while the body stands up off it, and
          // the foot steps up to the front one. (fo: the foot's angle from straight down, back is minus)
          const {f0,f1,f2,Bl,tuck,onBall}=k.toe,Lf=14,LLr=(SEG.shin+SEG.thigh)*.995;let fo;
          if(i===4){fo=lerp(f0,f1,u);K2=kneeOn(k.Kf);A2=tuck(fo,K2,16*BK.s*Math.pow(Math.sin(Math.PI*Math.pow(u,.6)),2));}   // (the toes, straight until they bend under, clear the floor on the way)
          else{
            // (where the leg would come short, the heel rises over the ball of the foot)
            const far=q=>{const p=onBall(q,Bl);return Math.hypot(p.x-H.x,p.y-H.y)-LLr;};fo=i===5?lerp(f1,f2,u):f2;if(far(fo)>0){let lo=1*R,hi=fo;if(far(lo)<0) for(let n=0;n<24;n++){const m=(lo+hi)/2;if(far(m)>0) hi=m;else lo=m;}fo=lo;}A2=onBall(fo,Bl);
            if(i===6){const B={x:k.Ap.x-3*BK.s,y:-SEG.ankle};fo=lerp(fo,Math.PI/2,u);A2={x:lerp(A2.x,B.x,u),y:lerp(A2.y,B.y,u)-6*Math.sin(Math.PI*u)*BK.s};}
            const dA=Math.hypot(A2.x-H.x,A2.y-H.y);if(dA>LLr) A2={x:H.x+(A2.x-H.x)*LLr/dA,y:H.y+(A2.y-H.y)*LLr/dA};K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;}
          toe2={x:A2.x+Lf*Math.sin(fo),y:A2.y+Lf*Math.cos(fo)};}
        // the far (support) arm
        const Sf=k.low(S,tb,ps);let E2,Wr2,palm2,palmW;const ra=(SEG.ua+SEG.fa)*.985,hangW={x:Sf.x+2*BK.s,y:Sf.y+ra},reachT=W=>{const dd=Math.hypot(W.x-Sf.x,W.y-Sf.y);return dd>ra?{x:Sf.x+(W.x-Sf.x)*ra/dd,y:Sf.y+(W.y-Sf.y)*ra/dd}:W;};
        // lying, the arm rests straight along the floor toward the hip (a little out from the side)
        const W0={x:Sf.x+Math.sqrt(Math.max(0,ra*ra*.96-(Sf.y+HFL*BK.s)*(Sf.y+HFL*BK.s))),y:-HFL*BK.s},W1={x:k.S1.x+3*BK.s+SEG.fa*.9,y:-HFL*BK.s};
        if(i===0){Wr2=reachT(mid(W0,W1,u));palm2=0;}
        else if(i===1){Wr2=reachT(mid(W1,k.Ph,u));palm2=lerp(0,Math.PI,u);}
        else if(i<4){Wr2=k.Ph;palm2=Math.PI;}
        else if(i===4){Wr2=reachT(mid(k.Ph,hangW,smooth01(u*1.4)));palm2=Math.PI;palmW=1-smooth01(u/.85);}
        else{Wr2=hangW;}
        // the elbow by inverse kinematics: low down (lying, rolling up to the elbow, the hand planted) one bend all the
        // way, the elbow down on the floor as the body comes up on it; then the natural one. (The higher of the two
        // bends, as it was, swapped sides where they passed the same height, the elbow jumping 22 cm)
        // (where that bend would dip under the floor, the planted hand slides along it away from the shoulder, the arm
        // straightening, until the elbow rests on it: switching to the other bend there flipped the arm 36 cm with some
        // proportions; only where no slide will do, the higher one)
        if(i<4){const EF=-4.6*BK.s;let e1=ik(Sf,Wr2,SEG.ua,SEG.fa,1).e;if(e1.y>EF){const W0=Wr2,rr=(SEG.ua+SEG.fa)*.995,dy0=Sf.y-Wr2.y,Se={x:Sf.x+Math.sign(Wr2.x-Sf.x||1)*Math.sqrt(Math.max(0,rr*rr-dy0*dy0)),y:Wr2.y},at=f=>({x:W0.x+(Se.x-W0.x)*f,y:W0.y}),ey=f=>ik(Sf,at(f),SEG.ua,SEG.fa,1).e.y;if(ey(1)<=EF){let lo=0,hi=1;for(let q=0;q<24;q++){const m=(lo+hi)/2;if(ey(m)>EF) lo=m;else hi=m;}Wr2=at(hi);e1=ik(Sf,Wr2,SEG.ua,SEG.fa,1).e;}else{const e2=ik(Sf,Wr2,SEG.ua,SEG.fa,-1).e;if(e2.y<e1.y) e1=e2;}}E2=e1;} else E2=elbowNat(Sf,Wr2,SEG.ua,SEG.fa);
        const j={A:k.Ap,K,H,S,tb,E,Wr,K2,A2,toe2,E2,Wr2,W:Wr};if(palm2!==undefined&&palmW!==0) j.palm2=palm2;if(palmW>0) j.palmW=palmW;j.swiv=1;if(ps){j.roll=ps;j.rollP=pp;}if(i===3) j.noTuck=1;if(bad&&t>.1) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:ground(-115,130), front:PROP.kb(j.Wr)+dash({x:j.S.x,y:j.S.y},{x:j.S.x,y:j.S.y-80},.35)};}},
    // Loaded carries, walking. The ground moves back under the body (its marks scroll at the walking speed), so a foot
    // in stance moves back at exactly the ground's speed (it never slides) while the other swings through, lifted;
    // the hips rise and fall a little over each step. Farmer's carry: a weight hanging straight at each side;
    // overhead carry: the weight locked out overhead. Seen from the side; the suitcase carry (one weight) is seen from
    // the front, the trunk held upright against the one-sided load and the hips shifting so the centre of mass, the
    // weight's included, sits over the foot that stands. The mistake leans the trunk (toward the load in the suitcase
    // carry) or lets the arms bend. A cycle repeats seamlessly: the time is unwrapped to run at an even pace.
    carry:{vb:"-110 -235 220 241", wave:1, tempo:[2.2,.001,.001,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Stand tall, shoulders down and back.","Walk with short, even steps.","Brace; don't let the weight pull you over."], badText:"Don’t lean or let the shoulders round.",
      STRIDE:50,
      lin:t=>Math.acos(Math.max(-1,Math.min(1,1-2*t)))/Math.PI,
      // one leg at gait phase q (0..1): stance for the first 60% (the foot moving back at ground speed), then swing
      foot(q,Ls,ank){q=((q%1)+1)%1;if(q<.6) return {x:lerp(Ls/2,-Ls/2,q/.6),y:-ank,stance:1,ang:0};const u=(q-.6)/.4,e=u*u*(3-2*u);return {x:lerp(-Ls/2,Ls/2,e),y:-ank-6*BK.s*Math.sin(Math.PI*u),stance:0,ang:-.35*Math.sin(Math.PI*u)};},
      side(t,bad,o){const p=this.lin(t),Ls=this.STRIDE*BK.kl,ank=SEG.ankle,LL=SEG.shin+SEG.thigh,bob=1.2*BK.s*Math.cos(4*Math.PI*p),H={x:0,y:-(LL*.95+ank)+bob},tb=bad?-10:3,S=seg(H,SEG.torso,tb);
        const f1=this.foot(p,Ls,ank),f2=this.foot(p+.5,Ls,ank),A=f1,K=ik(A,H,SEG.shin,SEG.thigh,1).e,A2=f2,K2=ik(A2,H,SEG.shin,SEG.thigh,1).e,r=(SEG.ua+ARM)*.985;
        const j={A:{x:A.x,y:A.y},K,H,S,tb,A2:{x:A2.x,y:A2.y},K2,toe2:{x:A2.x+14*Math.cos(f2.ang),y:A2.y+14*Math.sin(f2.ang)},p,f1,f2,Ls};
        if(f1.stance) j.A=A;else{j.Ak={x:A.x,y:A.y};j.toe={x:A.x+14*Math.cos(f1.ang),y:A.y+14*Math.sin(f1.ang)};delete j.A;}
        if(o.overhead){j.Wr={x:S.x+(bad?-8:1)*BK.s,y:S.y-r*(bad?.9:1)};j.E=bad?elbowNat(S,j.Wr,SEG.ua,ARM):{x:S.x+(j.Wr.x-S.x)*SEG.ua/r,y:S.y+(j.Wr.y-S.y)*SEG.ua/r};}
        else{const W={x:S.x+1.5*BK.s,y:S.y+r};j.Wr=W;j.E={x:S.x+(W.x-S.x)*SEG.ua/r,y:S.y+(W.y-S.y)*SEG.ua/r};j.E2=j.E;j.Wr2=j.Wr;}
        if(bad) j.tc=BAD;return j;},
      front(t,bad,o){const p=this.lin(t),st=FAM.lateral.stand(),f=v3(0,0,1),j0=legs3(body3(v3(0,st,0),v3(0,1,0),f),.12),r=(SEG.ua+ARM)*.985,L=.3,self=this;
        // stepping (seen from the front the feet keep their width; the swing foot lifts and comes through)
        const lift=[p,p+.5].map(q=>{q=((q%1)+1)%1;return q<.6?0:6*BK.s*Math.sin(Math.PI*(q-.6)/.4);}),stance=lift[0]===0?0:1;
        const mk=(sh,lean)=>{const Hc=v3(sh,st+1.2*BK.s*Math.cos(4*Math.PI*p),0),j=body3(Hc,v3(Math.sin(lean*R),Math.cos(lean*R),0),f);j.an=[0,1].map(i=>v3(j0.an[i].x,j0.an[i].y+lift[i],j0.an[i].z+lift[i]*.6));
          j.kn=[0,1].map(i=>ik3(j.an[i],j.hip[i],SEG.shin,SEG.thigh,f));j.el=[];j.wr=[];[0,1].forEach(i=>{j.wr[i]=v3(j.sh[i].x+(i?1:-1)*2*BK.s,j.sh[i].y-r,j.sh[i].z+2);j.el[i]=vlerp(j.sh[i],j.wr[i],SEG.ua/(SEG.ua+ARM));});j.W=j.wr[1];return j;};
        // walking, the centre of mass sways part way toward the foot that stands (it stays between the feet), as a wave
        // over the stride: furthest over each foot at its mid-stance, centred as the feet change (switched at the change,
        // it jumped 11 cm)
        const lean=bad?-9:0,mdx=(j0.an[0].x+j0.an[1].x)/2,tgt=mdx+(j0.an[0].x-mdx)*.5*Math.cos(2*Math.PI*(p-.3));let lo=-12,hi=12;for(let i=0;i<30;i++){const m=(lo+hi)/2,c=com3(mk(m,lean),[{m:L,p:mk(m,lean).W}]).x;if(c>tgt) hi=m;else lo=m;}
        const j=mk((lo+hi)/2,lean);j.p=p;j.stance=Math.cos(2*Math.PI*(p-.3))>=0?0:1;if(bad) j.uc=BAD;return j;},   // the foot the weight is toward
      pose(t,ph,bad,o){o=o||{};return o.suitcase?this.front(t,bad,o):this.side(t,bad,o);},
      scene(j,t,ph,bad,o){if(o.suitcase) return {back:ground(-105,105), front:PROP[o.prop||"db"](PJ(j.W))};
        const sp=20*BK.s,off=((j.p*j.Ls/.6)%sp+sp)%sp;let tick="";for(let x=-100+(sp-off);x<110;x+=sp) tick+='<line x1="'+f1(x)+'" y1="3" x2="'+f1(x-4)+'" y2="7" stroke="var(--sep)" stroke-width="1.6"/>';
        const w=o.overhead?PROP[o.prop||"kb"](j.Wr):PROP[o.prop||"db"](j.Wr);return {back:ground(-105,105)+tick, front:w};}},
    // Muscle-up on a bar, from the side: from the dead hang the pull brings the chest to the bar, the transition rolls
    // the shoulders over it (the trunk leaning forward over the bar, elbows deep), and the press-out ends in support,
    // arms locked, hips at the bar. The hands only turn on the bar. The body is turned about the bar in every frame so
    // its centre of mass lies straight below or above the hands (the only support). The mistake kips with a big swing.
    muscleup:{vb:"-110 -350 220 356", tempo:[1.8,.6,1.4,.6], glow:t=>1-t, stretch:["Lats"], caps:[0,1,2,-1],
      cues:["Dead hang, then pull hard to the lower chest.","Roll the shoulders over the bar.","Press out to straight arms above it."], badText:"Don’t swing the legs to kip through.",
      // the turn about the bar over the rep, worked out once (for this body and the mistake or not) from the dead hang
      // up, each step searching near the last: solved afresh each frame, the transition's two solutions (just behind
      // the bar, just over it) traded places from one frame to the next and the body jumped 45 cm across the bar
      turn(t,bad,o){const key=[BK.s,SEG.ua,SEG.fa,SEG.torso,SEG.thigh,bad?1:0].join("|"),N=120;
        if(this._tk!==key){this._tk=key;this._tt=[];let prev=null;for(let i=0;i<=N;i++){const fx=this.pose(i/N,0,!!bad,o,true);
            let g=0,gv=fx(0);for(let a=-.6;a<=.60001;a+=.01){const v=fx(a);if(v<gv-.05||(Math.abs(v-gv)<=.05&&Math.abs(a)<Math.abs(g))){gv=Math.min(gv,v);g=a;}}   // the best turn on its own
            let best;if(prev==null) best=g;
            else{best=prev;let bv=fx(prev);for(let a=prev-.06;a<=prev+.06;a+=.005){const v=fx(a);if(v<bv){bv=v;best=a;}}
              if(bv-gv>2) best=prev+Math.max(-.05,Math.min(.05,g-prev));}   // a clearly better turn elsewhere: go toward it, a little each step
            let lo=best-.005,hi=best+.005;for(let k=0;k<16;k++){const m1=lo+(hi-lo)/3,m2=hi-(hi-lo)/3;if(fx(m1)<fx(m2)) hi=m2;else lo=m1;}
            prev=Math.max(-.61,Math.min(.61,(lo+hi)/2));this._tt.push(prev);}
          // (evened out: about the bar the body swings through on its momentum, it does not follow every step of the search)
          for(let k=0;k<3;k++) this._tt=this._tt.map((v,i,A)=>{const w=Math.min(7,i,N-i);let q=0;for(let d=-w;d<=w;d++) q+=A[i+d];return q/(2*w+1);});}
        const x=Math.max(0,Math.min(1,t))*N,i=Math.min(N-1,Math.floor(x));return lerp(this._tt[i],this._tt[i+1],x-i);},
      pose(t,ph,bad,o,probe){const G={x:0,y:-232},L=(SEG.ua+ARM)*.97,pts=[[-2,L*.97],[-13,30],[-20,9],[-19,-7],[-1,-24],[6,-L*.99]],tbs=[-4,-20,-12,14,34,16],KT=[0,.2,.4,.56,.76,1];
        const S0={x:G.x+thru(KT,pts.map(p=>p[0]*BK.s),t),y:G.y+thru(KT,pts.map(p=>p[1]*(p[1]>31?1:BK.s)),t)},tb=thru(KT,tbs,t)+(bad?18*Math.sin(Math.PI*t):0);
        const build=a=>{const rot=p=>{const dx=p.x-G.x,dy=p.y-G.y;return {x:G.x+dx*Math.cos(a)-dy*Math.sin(a),y:G.y+dx*Math.sin(a)+dy*Math.cos(a)};},S=rot(S0),tb2=tb+a/R,u2={x:Math.sin(tb2*R),y:-Math.cos(tb2*R)},H={x:S.x-u2.x*SEG.torso,y:S.y-u2.y*SEG.torso};
          const K=seg(H,SEG.thigh,tb2+180-(bad?-25*Math.sin(Math.PI*t):6+15*smooth01((t-.6)/.4))),Ak=seg(K,SEG.shin,tb2+180+18),toe=seg(Ak,15,tb2+180+18-70);return {S,H,K,Ak,toe,tb:tb2,E:elbowNat(S,G,SEG.ua,ARM),Wr:G};};
        // turn the body about the bar until its centre of mass is straight below (or above) the hands; where it passes
        // the bar's height (the transition, carried by momentum) the smallest turn that brings it nearest, within ±35°
        if(probe) return a=>Math.abs(com(build(a),0).x-G.x);   // (for turn: how far the centre of mass is off the hands)
        const j=build(this.turn(t,bad,o));
        if(bad&&t>.2) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const G=j.Wr;return {back:ground(-95,95)+'<rect x="-80" y="-300" width="6" height="300" fill="var(--fill)"/><rect x="-74" y="'+f1(G.y-2)+'" width="'+f1(G.x+76)+'" height="4" fill="var(--fill)"/>', front:'<circle cx="'+f1(G.x)+'" cy="'+f1(G.y)+'" r="2.6" fill="var(--l3)"/>'};}},
    // Rope climb, from the side: the rope hangs straight; the feet clamp it (one foot on the rope, the other pressing it
    // from above). Knees pulled up, arms long overhead; then the legs stand up on the clamp while the arms pull, so the
    // body rises with both hands and the clamp fixed on the rope; then the hands reach up again and the knees come up
    // to a new clamp. The trunk leans back a little so the shoulders hang about 15 cm behind the rope, the chest just
    // touching it (leaning toward it, the rope ran through the shoulders and the head). The mistake climbs with the
    // arms alone, legs hanging.
    rope:{vb:"-100 -300 200 306", tempo:[1.4,.5,1.4,.5], glow:t=>1-t, stretch:["Lats"], caps:[0,1,2,-1],
      cues:["Arms long, knees up, clamp the rope with the feet.","Stand up on the clamp and pull with the arms.","Reach higher, bring the knees up, clamp again."], badText:"Don’t climb with the arms alone, legs hanging.",
      pose(t,ph,bad,o){const F={x:2*BK.s,y:-62*BK.s},LL=SEG.shin+SEG.thigh,r=(SEG.ua+ARM)*.97,H0={x:-9*BK.s,y:F.y-LL*.42},H1={x:-7*BK.s,y:F.y-LL*.95},TB=-8,S0=seg(H0,SEG.torso,TB),W1={x:0,y:S0.y-Math.sqrt(Math.max(0,r*r*.98*.98-S0.x*S0.x))},W2={x:0,y:W1.y+18*BK.s};
        const q=bad?0:t,H={x:lerp(H0.x,H1.x,q),y:lerp(H0.y,H1.y,q)-(bad?40*t*BK.s:0)},S=seg(H,SEG.torso,TB),A=bad?{x:H.x+4,y:H.y+LL*.97}:F,K=bad?seg(H,SEG.thigh,176):ik(A,H,SEG.shin,SEG.thigh,1).e,Ak=bad?seg(K,SEG.shin,182):A;
        const reach=W=>Math.hypot(W.x-S.x,W.y-S.y)<=r*1.005;
        const j={H,K,Ak,toe:{x:Ak.x+14,y:Ak.y+2},S,tb:TB,Wr:W1,E:reach(W1)?elbowNat(S,W1,SEG.ua,ARM):{x:S.x+(W1.x-S.x)*SEG.ua/r,y:S.y+(W1.y-S.y)*SEG.ua/r},Wr2:W2,E2:elbowNat(S,W2,SEG.ua,ARM),A2:bad?Ak:{x:F.x-3,y:F.y-4},K2:bad?K:ik({x:F.x-3,y:F.y-4},H,SEG.shin,SEG.thigh,1).e,toe2:bad?{x:Ak.x+14,y:Ak.y+2}:{x:F.x+11,y:F.y-6},F,W1,W2};
        if(bad) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:ground(-95,95)+'<rect x="-60" y="-300" width="120" height="4" fill="var(--fill)"/>'+ln({x:0,y:-298},{x:0,y:-2},3.2,"var(--l3)"), front:""};}},
    // Bear crawl, from the side: on hands and toes, knees hovering a few centimetres off the floor under the hips, back
    // flat; a hand and the opposite foot step forward together while the other pair holds, then they swap. As in the
    // carries the floor moves back under the body, so a planted hand or foot moves back at exactly the floor's speed.
    // The mistake lets the hips rise high.
    bear:{vb:"-120 -120 240 126", wave:1, tempo:[1.6,.001,.001,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Hands under shoulders, knees an inch off the floor.","Move opposite hand and foot together.","Keep the back flat and the hips low."], badText:"Don’t let the hips rise high.",
      step(q,Ls,y0){q=((q%1)+1)%1;if(q<.5) return {x:lerp(Ls/2,-Ls/2,q/.5),y:y0,stance:1};const u=(q-.5)/.5,e=u*u*(3-2*u);return {x:lerp(-Ls/2,Ls/2,e),y:y0-3*BK.s*Math.sin(Math.PI*u),stance:0};},
      pose(t,ph,bad,o){const p=FAM.carry.lin(t),Ls=24*BK.kl,ky=-8*BK.s,H={x:0,y:ky-SEG.thigh*.97-(bad?14*BK.s:0)},tb=bad?70:88,S=seg(H,SEG.torso,tb),toeY=-1;
        // the near foot and the far hand together, the far foot and the near hand together
        const fN=this.step(p,Ls,-15*BK.s),fF=this.step(p+.5,Ls,-15*BK.s),hN=this.step(p+.5,Ls,-HFL*BK.s),hF=this.step(p,Ls,-HFL*BK.s);
        const A={x:H.x-SEG.shin*.95+fN.x,y:fN.y},A2={x:H.x-SEG.shin*.95+fF.x,y:fF.y},W={x:S.x+3*BK.s+hN.x,y:hN.y},W2={x:S.x+3*BK.s+hF.x,y:hF.y};
        const K=ik(A,H,SEG.shin,SEG.thigh,1).e,K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;
        const j={Ak:A,toe:{x:A.x+3,y:A.y+14},K,H,S,tb,A2,K2,toe2:{x:A2.x+3,y:A2.y+14},tkN:-15*BK.s-A.y,tkF:-15*BK.s-A2.y,E:elbowNat(S,W,SEG.ua*SEG.fs,SEG.fa),Wr:W,palm:0,E2:elbowNat(S,W2,SEG.ua*SEG.fs,SEG.fa),Wr2:W2,palm2:0,p,Ls,st:[fN,fF,hN,hF]};
        if(bad) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const sp=20*BK.s,off=((j.p*j.Ls/.5)%sp+sp)%sp;let tick="";for(let x=-115+(sp-off);x<120;x+=sp) tick+='<line x1="'+f1(x)+'" y1="3" x2="'+f1(x-4)+'" y2="7" stroke="var(--sep)" stroke-width="1.6"/>';return {back:ground(-115,115)+tick, front:""};}},
    // Medicine-ball slam, from the side: up on the toes is not needed; standing tall, the ball held straight overhead,
    // the lifter hinges and bends the knees to drive it down onto the floor just in front of the feet, arms long the
    // whole way; then lifts it back overhead. Lifter and ball balance over mid-foot in every frame (the thigh angle is
    // solved). The mistake rounds the back and slams with the arms alone.
    slam:{vb:"-95 -260 210 266", tempo:[.9,.4,1.3,.4], glow:t=>t, stretch:["Lats","Core"], caps:[0,1,2,-1],
      cues:["Ball straight overhead, stand tall.","Hinge and drive the ball into the floor.","Pick it up with a flat back and reach overhead."], badText:"Don’t round the back or slam with the arms alone.",
      pose(t,ph,bad,o){const r=(SEG.ua+ARM)*.98,A={x:0,y:-SEG.ankle},u=smooth01(t),sa=lerp(0,28,u),ta=lerp(0,-82,u),Tg={x:33*BK.s,y:-17*BK.s};
        // the hands travel from straight overhead round to the spot on the floor just in front of the feet where the ball
        // lands; the squat deepens with them and the trunk's lean is solved so lifter and ball balance over mid-foot (the
        // mistake: a rounded back, too far forward, the knees barely bent)
        const mk=tb=>{const K=seg(A,SEG.shin,bad?sa*.3:sa),H=seg(K,SEG.thigh,bad?ta*.3:ta),S=seg(H,SEG.torso,tb),dT=Math.hypot(Tg.x-S.x,Tg.y-S.y),a1=Math.atan2(Tg.x-S.x,-(Tg.y-S.y))/R,a=lerp(-4,a1,u),rr=lerp(r,Math.min(r,dT),u),W=seg(S,rr,a);
          return {A,K,H,S,tb,E:rr>=r*.999?{x:S.x+(W.x-S.x)*SEG.ua/r,y:S.y+(W.y-S.y)*SEG.ua/r}:elbowNat(S,W,SEG.ua,ARM),Wr:W,L:W};};
        const j=bad?mk(lerp(-6,85,u)):(()=>{let lo=-15,hi=85;const fx=v=>com(mk(v),.08,mk(v).L).x-MID;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(fx(m)>0) hi=m;else lo=m;}return mk((lo+hi)/2);})();
        if(bad&&t>.3) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const d={x:j.Wr.x-j.S.x,y:j.Wr.y-j.S.y},l=Math.hypot(d.x,d.y)||1,B={x:j.Wr.x+d.x/l*6*BK.s,y:j.Wr.y+d.y/l*6*BK.s};return {back:ground(-90,115), front:'<circle cx="'+f1(B.x)+'" cy="'+f1(B.y)+'" r="'+f1(11*BK.s)+'" fill="url(#figGear)"/>'};}},
    // Battle ropes (alternating waves), from the side: an athletic half squat, hips back, chest up, the rope ends in the
    // hands in front of the hips; the hands drive up and down in turn (one up while the other goes down), sending waves
    // along the ropes to the anchor. Lifter balanced over mid-foot (the thigh angle solved). The mistake stands up tall
    // and swings from the shoulders with straight legs.
    ropes:{vb:"-95 -205 300 211", tempo:[.35,.001,.35,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Half squat, chest up, core tight.","Drive the hands up and down in turn.","Keep the waves going to the anchor."], badText:"Don’t stand up straight-legged and swing from the shoulders.",
      ANC:{x:190,y:-12},
      pose(t,ph,bad,o){const A={x:0,y:-SEG.ankle},sa=bad?4:22,tb=bad?4:24,hiY=-18*BK.s,loY=12*BK.s,dx=34*BK.s;
        const r=(SEG.ua+ARM)*.98,inReach=(S,W)=>{const dd=Math.hypot(W.x-S.x,W.y-S.y);return dd>r?{x:S.x+(W.x-S.x)*r/dd,y:S.y+(W.y-S.y)*r/dd}:W;};
        const mk=ta=>{const K=seg(A,SEG.shin,sa),H=seg(K,SEG.thigh,ta),S=seg(H,SEG.torso,tb),W=inReach(S,{x:S.x+dx,y:H.y+lerp(loY,hiY,t)}),W2=inReach(S,{x:S.x+dx,y:H.y+lerp(hiY,loY,t)});
          return {A,K,H,S,tb,E:elbowNat(S,W,SEG.ua,ARM),Wr:W,E2:elbowNat(S,W2,SEG.ua,ARM),Wr2:W2};};
        const j=balance(mk,MID,-70,10,0);if(bad) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const P=this.ANC,wave=(W,amp,phs)=>{let d='M'+f1(W.x)+' '+f1(W.y);const n=18;for(let i=1;i<=n;i++){const u=i/n,x=lerp(W.x,P.x,u),y=lerp(W.y,P.y,u)+amp*Math.sin(u*Math.PI*3+phs)*(1-u);d+='L'+f1(x)+' '+f1(y);}return '<path d="'+d+'" fill="none" stroke="var(--l3)" stroke-width="3" stroke-linecap="round"/>';};
        return {back:ground(-90,200)+'<rect x="'+f1(P.x-4)+'" y="'+f1(P.y-6)+'" width="10" height="'+f1(-P.y+6)+'" fill="var(--fill)"/>'+wave(j.Wr2,10*BK.s,Math.PI*t+Math.PI), front:wave(j.Wr,10*BK.s,Math.PI*t)};}},
    // Burpee, from the side, one whole repetition: from standing, squat and plant the hands; jump the feet back to a
    // plank; a push-up; jump the feet back in; jump up with the arms overhead; land. The hands stay planted from placing
    // to leaving (the trunk leans to keep them within reach), the feet stay put except in the jumps, the legs keep their
    // lengths (inverse kinematics to the feet). It starts and ends standing, so the repetitions run on seamlessly. The
    // mistake lets the hips sag in the plank.
    burpee:{vb:"-130 -250 290 256", wave:1, tempo:[5.15,.001,.001,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Squat and plant the hands.","Jump back to a plank, do a push-up, jump in.","Jump up with the arms overhead, land soft."], badText:"Don’t let the hips sag in the plank.",
      KT:[0,.194,.301,.437,.553,.66,.816,1],
      keys(){const ks=[BK.s,SEG.ua,SEG.ankle,SEG.torso].join();if(this._k&&this._ks===ks) return this._k;const ank=SEG.ankle,LL=SEG.shin+SEG.thigh,r=(SEG.ua+ARM)*.98,Hn={x:34*BK.s,y:-HFL*BK.s},A0={x:0,y:-ank},Hs={x:0,y:-(LL*.99+ank)},Hq={x:-14*BK.s,y:-(ank+38*BK.s)};
        const p0=FAM.pushup.pose(0,0,false,{}),p1=FAM.pushup.pose(1,0,false,{}),dx=Hn.x-p0.Wr.x,mv=p=>({x:p.x+dx,y:p.y});
        const Ap={x:p0.Ak.x+dx,y:p0.Ak.y},Hp0=mv(p0.H),Hp1=mv(p1.H),tbp0=p0.tb,tbp1=p1.tb,air=16*BK.s;
        this._ks=ks;return this._k={ank,LL,r,Hn,A0,Ap,air,H:[Hs,Hq,Hp0,Hp1,Hp0,Hq,{x:0,y:Hs.y-air},Hs],tb:[2,48,tbp0,tbp1,tbp0,48,0,2]};},
      pose(t,ph,bad,o){t=FAM.carry.lin(t);const k=this.keys(),KT=this.KT;let i=0;while(i<KT.length-2&&t>KT[i+1]) i++;const u=smooth01((t-KT[i])/(KT[i+1]-KT[i])),mid=(a,b,f)=>({x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f)});
        let H=mid(k.H[i],k.H[i+1],u),tb=lerp(k.tb[i],k.tb[i+1],u);if(bad&&(i===2||i===3)){const sg=6*BK.s*Math.sin(Math.PI*u);H={x:H.x,y:H.y+sg};}
        // the feet: planted, or in a jump (an arc, off the floor)
        const tuck=Math.atan2(14,1.5),A=i===0||i===5?{...k.A0}:i===1?{...mid(k.A0,k.Ap,u),y:lerp(k.A0.y,k.Ap.y,u)-10*BK.s*Math.sin(Math.PI*u)}:i<4?k.Ap:i===4?{...mid(k.Ap,k.A0,u),y:lerp(k.Ap.y,k.A0.y,u)-10*BK.s*Math.sin(Math.PI*u)}:{x:0,y:k.A0.y-k.air*Math.sin(Math.PI*(i===5?u*.5:.5+u*.5))*(i===5?1:1)};
        // the jump: the legs drive the hips up until they are long, then the body flies as high as that speed takes it and falls with
        // 9.81 m/s², and the knees take up the landing
        if(i>=5){const g=981,T=this.tempo[0],f=Math.sqrt(2*k.air/g),v=g*f,D=(KT[i+1]-KT[i])*T,w=(t-KT[i])*T,y1=k.H[7].y,fly=up=>{H.y=y1-up;A.y=k.A0.y-up;};
          if(i===5){const P=D-f;if(w<P){const q=w/P,q2=q*q,q3=q2*q;H.y=k.H[5].y*(2*q3-3*q2+1)+y1*(3*q2-2*q3)-v*P*(q3-q2);A.y=k.A0.y;}else fly(v*(w-P)-g*(w-P)*(w-P)/2);}
          else if(w<f) fly(k.air-g*w*w/2);else{fly(0);const c=w-f;H.y+=v*c*Math.pow(1-c/(D-f),3);}}
        const fa=i===1?lerp(0,tuck,u):i===4?lerp(tuck,0,u):i>1&&i<4?tuck:0;
        // (through the jump out and in, the hips rise and the feet come up enough for the knees and toes to clear the floor)
        if(i===1||i===4){const v=Math.sin(Math.PI*u);H={x:H.x,y:H.y-13*BK.s*v};A.y=Math.min(A.y,-(14*Math.sin(fa)+9*v+1+2.6*Math.min(1,v*5))*BK.s);}
        // the hands: planted from the squat to the jump in; else hanging, then reaching overhead for the jump
        const planted=i>=1&&i<5,free=W=>W;let S=seg(H,SEG.torso,tb),W;
        // reaching down to plant the hands, the trunk leans as far as it must for them to reach the floor, as it does
        // once they are planted (leaning only from then on, the hands snapped 26 cm down to the floor in a frame)
        // (toward the nearest lean that reaches, or before any does, the lean that comes nearest: the two meet as the
        // floor comes within reach, so the trunk never jumps to a lean)
        // and jumping in, the hands leaving the floor, the lean they needed fades out the same way
        if(i===0||i===5){const ra=(SEG.ua*SEG.fs+SEG.fa)*.985;tb=lerp(tb,leanReach(H,SEG.torso,tb,k.Hn,ra),i===0?smooth01(u):1-smooth01(u));S=seg(H,SEG.torso,tb);}
        if(planted){const ra=(SEG.ua*SEG.fs+SEG.fa)*.985,far=a=>Math.hypot(seg(H,SEG.torso,a).x-k.Hn.x,seg(H,SEG.torso,a).y-k.Hn.y)>ra;if(far(tb)) for(let dd=1;dd<=80;dd++){ const sg=!far(tb+dd)?1:!far(tb-dd)?-1:0;if(sg){let a=dd-1,b=dd;for(let q=0;q<12;q++){const m=(a+b)/2;if(far(tb+sg*m)) a=m;else b=m;}tb+=sg*b;break;} }S=seg(H,SEG.torso,tb);W=k.Hn;}
        else{const hang={x:S.x+1.5*BK.s,y:S.y+k.r},up={x:S.x+1*BK.s,y:S.y-k.r},down={x:k.Hn.x,y:k.Hn.y};const arc=(a,b,f)=>{ const a0=Math.atan2(a.y-S.y,a.x-S.x),a1=Math.atan2(b.y-S.y,b.x-S.x),r0=Math.hypot(a.x-S.x,a.y-S.y),r1=Math.hypot(b.x-S.x,b.y-S.y),an=lerp(a0,a1,f),rr=lerp(r0,r1,f); return {x:S.x+rr*Math.cos(an),y:S.y+rr*Math.sin(an)}; };
          // up to overhead and back down the hands swing on an arc about the shoulder, through the front at arm's length:
          // on a straight line between, the hand passed through the shoulder and the elbow flipped from below to above
          W=i===0?mid(hang,down,u):i===5?arc(down,up,u):i===6?arc(up,hang,u):hang;const dd=Math.hypot(W.x-S.x,W.y-S.y);if(dd>k.r) W={x:S.x+(W.x-S.x)*k.r/dd,y:S.y+(W.y-S.y)*k.r/dd};}
        const LLr=(SEG.shin+SEG.thigh)*.995,dHA=Math.hypot(H.x-A.x,H.y-A.y);let Af=A;if(dHA>LLr){ if(i===1||i===4||i===5||i===6) Af={x:H.x+(A.x-H.x)*LLr/dHA,y:H.y+(A.y-H.y)*LLr/dHA}; }
        const hw=planted?1:i===0?smooth01((u-.1)/.85):i===5?1-smooth01(u/.8):0,ua=SEG.ua*lerp(1,SEG.fs,hw),E=elbowNat(S,W,ua,lerp(ARM,SEG.fa,hw)),K=ik(Af,H,SEG.shin,SEG.thigh,1).e,A2={x:Af.x-1.5*BK.s,y:Af.y},K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;
        const toe={x:Af.x+14*Math.cos(fa),y:Af.y+14*Math.sin(fa)},j={Ak:Af,toe,K,H,S,tb,E,Wr:W,A2,K2,toe2:{x:A2.x+14*Math.cos(fa),y:A2.y+14*Math.sin(fa)},E2:E,Wr2:W,stage:i};
        if((i===1&&u<.85)||(i===4&&u>.15)) j.noTuck=1;if(planted){j.palm=0;j.palm2=0;}else if(hw>0){j.palm=0;j.palm2=0;j.palmW=hw;}if(bad&&(i===2||i===3)) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:ground(-125,155), front:""};}},
    // Sled push, from the side: leaning hard into the sled's posts (the trunk about 45° forward), arms long, the legs
    // driving one after the other: a foot lands under the hips and pushes back while the other swings through. The
    // ground moves back under the body (its marks scroll), so a planted foot moves back at exactly the ground's speed;
    // the sled moves with the lifter. The mistake stands up tall with bent arms.
    sled:{vb:"-150 -195 345 201", wave:1, tempo:[1.4,.001,.001,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Lean in, arms long on the posts.","Drive the feet back one after the other.","Keep the hips low and the back flat."], badText:"Don’t stand up tall and push with bent arms.",
      pose(t,ph,bad,o){const p=FAM.carry.lin(t),Ls=44*BK.kl,ank=SEG.ankle,LL=SEG.shin+SEG.thigh,H={x:0,y:-(LL*(bad?.9:.8)+ank)+1.2*BK.s*Math.cos(4*Math.PI*p)},tb=bad?22:46,S=seg(H,SEG.torso,tb),r=(SEG.ua+ARM)*.98;
        const off=-26*BK.kl,f1=FAM.carry.foot(p,Ls,ank),f2=FAM.carry.foot(p+.5,Ls,ank),A={x:f1.x+off,y:f1.y},A2={x:f2.x+off,y:f2.y},K=ik(A,H,SEG.shin,SEG.thigh,1).e,K2=ik(A2,H,SEG.shin,SEG.thigh,1).e;
        const W=bad?{x:S.x+30*BK.s,y:S.y+16*BK.s}:seg(S,r,98),E=bad?elbowNat(S,W,SEG.ua,ARM):{x:S.x+(W.x-S.x)*SEG.ua/r,y:S.y+(W.y-S.y)*SEG.ua/r};
        const j={K,H,S,tb,E,Wr:W,E2:E,Wr2:W,K2,A2,toe2:{x:A2.x+14*Math.cos(f2.ang),y:A2.y+14*Math.sin(f2.ang)},p,Ls,f1,f2,post:{x:W.x+4*BK.s,y:W.y}};
        if(f1.stance) j.A=A;else{j.Ak=A;j.toe={x:A.x+14*Math.cos(f1.ang),y:A.y+14*Math.sin(f1.ang)};}if(bad) j.tc=BAD;return j;},
      scene(j,t,ph,bad,o){const sp=20*BK.s,off=((j.p*j.Ls/.6)%sp+sp)%sp;let tick="";for(let x=-145+(sp-off);x<140;x+=sp) tick+='<line x1="'+f1(x)+'" y1="3" x2="'+f1(x-4)+'" y2="7" stroke="var(--sep)" stroke-width="1.6"/>';
        const P=j.post;return {back:ground(-145,140)+tick+'<rect x="'+f1(P.x+2)+'" y="-24" width="70" height="20" rx="3" fill="var(--fill)"/><rect x="'+f1(P.x-2)+'" y="'+f1(P.y-6)+'" width="6" height="'+f1(-P.y-6)+'" rx="2" fill="var(--l3)"/>', front:""};}},
    // ===== batch F4: shoulder health, neck, wrist and grip. =====
    // Band pull-aparts, seen from the front: standing tall, the arms out in front at shoulder height (elbows soft, a
    // fixed 10° bend, so each hand stays on a sphere about its shoulder), the hands shoulder-width apart on the band; the
    // arms open out to the sides in the horizontal plane until the band, running straight between the hands, meets the
    // chest. The body is symmetric, so the centre of mass stays over the middle of the feet. The mistake bends the elbows
    // and shrugs.
    pullapart:{vb:"-106 -232 212 238", tempo:[1,.8,1.4,.5], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Arms straight out in front at shoulder height.","Pull the band apart until it meets the chest.","Return slowly, keeping it tight."], badText:"Don’t bend the elbows or shrug to pull the band apart.",
      pose(t,ph,bad,o){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),q=bad?smooth01(t):0,r=FAM.lateral.reach(lerp(10,75,q));
        j.sa=j.sh.map(S=>va(S,vm(j.u,4*BK.s*q)));
        [0,1].forEach(i=>{const side=i?j.l:vm(j.l,-1),d0=vu(va(j.f,vm(j.u,-.06))),d1=vu(va(va(side,vm(j.f,.24)),vm(j.u,-.06))),W=va(j.sa[i],vm(slerp(d0,d1,t),r));arm3(j,i,W,vm(j.u,-1));});
        if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o).wr[0]));
        return {back:ground(-90,90)+(bad?"":trace(pts,ph<2?.6:.3)), front:ln(PJ(j.wr[0]),PJ(j.wr[1]),3.5,"var(--l3)")};}},
    // Wall slides and wall angels, seen from the front: standing with the back, the head and the arms against a wall,
    // the upper arms and forearms in the wall's plane (6 behind the shoulder joints). Wall slide: from a goalpost (upper
    // arms level, elbows bent 90°, forearms up) the arms slide up the wall to a Y overhead, the elbows straightening;
    // wall angels start lower, the elbows down by the sides and the hands beside the head, and reach further overhead.
    // The upper arm and forearm keep their lengths; the body is symmetric over the feet. The mistake lets the arms come
    // off the wall and the low back arch.
    walls:{vb:"-100 -258 200 264", tempo:[1.4,.4,1.4,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Back, head and arms flat against the wall.","Slide the arms up, keeping contact.","Slide down, squeezing the shoulder blades."], badText:"Don’t let the arms come off the wall or the low back arch.",
      M:{slide:{a0:85,a1:148,e0:92,e1:14},angel:{a0:38,a1:160,e0:132,e1:8}},
      pose(t,ph,bad,o){o=o||{};const m=this.M[o.mode||"slide"],j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),a=lerp(m.a0,m.a1,t)*R,b=a+lerp(m.e0,m.e1,t)*R,off=bad?14*BK.s*smooth01(t):0;
        j.el=[];j.wr=[];
        [0,1].forEach(i=>{const side=i?j.l:vm(j.l,-1),dir=x=>va(vm(side,Math.sin(x)),vm(j.u,-Math.cos(x))),k1=-6*BK.s+off,k2=off*.6;
          const E=va(j.sh[i],va(vm(dir(a),Math.sqrt(SEG.ua*SEG.ua-k1*k1)),vm(j.f,k1)));j.el[i]=E;j.wr[i]=va(E,va(vm(dir(b),Math.sqrt(ARM*ARM-k2*k2)),vm(j.f,k2)));});
        if(bad&&t>.3){j.uc=BAD;j.tc=BAD;}return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o).wr[0]));
        return {back:'<rect x="-92" y="-250" width="184" height="250" fill="var(--fill)" fill-opacity=".35"/>'+ground(-92,92)+(bad?"":trace(pts,ph<2?.6:.3)), front:""};}},
    // Prone Y-T-W, seen from above: lying face down on the floor, the forehead on a towel, legs long. The arms lift off
    // the floor a few centimetres (turning about the shoulders, lengths kept) in three shapes in turn, each set down
    // before the next: a Y (straight arms overhead, 45° out from the head), a T (straight out to the sides), a W (elbows
    // bent 90° and drawn down toward the ribs, the hands out level with the head). Between lifts the arms slide along the
    // floor to the next shape. The body rests on the floor, so balance is not at stake. One cycle repeats seamlessly. The
    // mistake shrugs the shoulders up toward the ears.
    ytw:{vb:"-100 -72 200 242", wave:1, tempo:[7.5,.001,.001,.001], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Face down, thumbs up, shoulders down.","Lift into a Y, then a T, then a W.","Lower each one under control."], badText:"Don’t shrug toward the ears or lift with the low back.",
      lin:t=>Math.acos(Math.max(-1,Math.min(1,1-2*t)))/Math.PI,
      // the arm's two directions (upper arm, forearm) in a shape, in the body's frame: side (out), u (toward the head)
      shape(k,side,u){const d=(a,b)=>vu(va(vm(side,a),vm(u,b)));if(k===0) return [d(.7071,.7071),d(.7071,.7071)];if(k===1) return [side,side];return [d(.7071,-.7071),d(.7071,.7071)];},
      pose(t,ph,bad,o){const p=this.lin(t)*3,k=Math.min(2,Math.floor(p)),w=p-k,j=body3(v3(0,-46,0),v3(0,1,0),v3(0,0,-1)),Z=v3(0,0,1);j.kn=[];j.an=[];j.thumbUp=1;
        [0,1].forEach(i=>{const H=j.hip[i];j.kn[i]=v3(H.x*1.15,H.y-SEG.thigh,H.z-2);j.an[i]=v3(j.kn[i].x,j.kn[i].y-SEG.shin,j.kn[i].z-1);});j.footTop=1;j.legf=v3(0,-1,0);
        const slide=smooth01(w/.2),lift=w<.2?0:w<.85?Math.sin(Math.PI*(w-.2)/.65):0,lam=lerp(-asd(6.6*BK.s/(SEG.ua+ARM)),18,lift)*R,sh=bad?4*BK.s*lift:0;
        j.sa=j.sh.map(S=>va(S,vm(j.u,sh)));j.el=[];j.wr=[];
        [0,1].forEach(i=>{const side=i?j.l:vm(j.l,-1),A=this.shape((k+2)%3,side,j.u),B=this.shape(k,side,j.u),up=d=>vu(va(vm(d,Math.cos(lam)),vm(Z,Math.sin(lam))));
          const du=up(slerp(A[0],B[0],slide)),df=up(slerp(A[1],B[1],slide)),E=va(j.sa[i],vm(du,SEG.ua));j.el[i]=E;j.wr[i]=va(E,vm(df,ARM));});
        j.k=k;j.lift=lift;if(bad&&lift>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const Hc=PJ(j.Hc);return {back:'<rect x="-92" y="'+f1(Hc.y-110)+'" width="184" height="230" rx="8" fill="var(--fill)" fill-opacity=".45"/>', front:""};}},
    // Chin tucks, from the side: standing tall, the head glides straight back over the trunk into a double chin (about
    // 5 cm, from a head held forward to the ear over the shoulder) and returns. The neck stays upright: the renderer turns
    // the head about the neck's base, so a nod would carry the head forward. The trunk stays still, the body balanced
    // over mid-foot. The dashed line rises from the shoulder joint. The mistake nods the head down instead of drawing it back.
    chintuck:{vb:"-75 -222 150 132", tempo:[1,1.6,1,.8], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Stand tall, eyes level.","Glide the head straight back into a double chin.","Hold, then relax forward."], badText:"Don’t nod the head down; glide it straight back.",
      // standing tall, leaning lam back from the ankles, the arms hanging (a: the upper arm's angle forward of straight down)
      std(lam,a){a=a||0;const A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam),H=seg(K,SEG.thigh,-lam),S=seg(H,SEG.torso,-lam),E=seg(S,SEG.ua,180-a),Wr=seg(E,ARM,178-a);return {A,K,H,S,tb:-lam,E,Wr};},
      pose(t,ph,bad,o){const self=this,j=balance(l=>self.std(l),MID,-10,10,0);j.hb=bad?-3:lerp(-3,2,t);j.nk=bad?lerp(0,28,t):lerp(0,2,t);if(bad&&t>.25) j.nc=BAD;return j;},
      scene(j,t,ph,bad,o){return {back:ground(-90,110), front:dash({x:j.S.x,y:j.S.y+2},{x:j.S.x,y:j.S.y-32*BK.s},ph===1?.9:.45)};}},
    // Neck curl and neck extension, from the side, on a flat bench with the head off its end. Curl: lying on the back,
    // the shoulders at the end, feet on the floor, a plate held flat on the forehead with both hands (the elbows out to
    // the sides, so the arms look short); the head turns about the neck from dropped back (28° below level) to the chin
    // on the chest. Extension: lying face down, the upper chest at the end, legs long on the pad, the plate on the back
    // of the head; from the chin tucked down to looking ahead (20° above level). The plate rides on the head. The body
    // rests on the pad, its centre of mass over it. The mistake drops the head past a comfortable stretch.
    neck:{vb:"-150 -150 250 156", tempo:[1.2,.6,1.6,.6], glow:t=>1-t, stretch:["Neck"], caps:[0,1,2,-1],
      cues:["Head off the end of the bench, plate held on it.","Move the head slowly through a comfortable range.","Keep the shoulders on the bench."], badText:"Don’t let the head drop past a comfortable stretch or jerk it.",
      pose(t,ph,bad,o){o=o||{};const ext=o.mode==="ext",T=SEG.torso,hy=FAM.bench.hy(),s=BK.s,H={x:0,y:hy};let j;
        if(!ext){const S={x:-T,y:hy},A={x:37.5*BK.kl,y:-SEG.ankle};j={H,S,tb:-90,A,K:ik(A,H,SEG.shin,SEG.thigh,1).e,nk:lerp(bad?-62:-28,42,t)};if(bad&&t<.3) j.nc=BAD;}
        else{const S={x:T,y:hy},d1=3.5*s,K={x:-Math.sqrt(SEG.thigh*SEG.thigh-d1*d1),y:hy+d1},Ak={x:K.x-Math.sqrt(SEG.shin*SEG.shin-d1*d1),y:K.y+d1};
          j={H,S,tb:90,K,Ak,toe:{x:Ak.x-14*Math.cos(.2),y:Ak.y+14*Math.sin(.2)},nk:lerp(40,bad?-52:-20,t)};if(bad&&t>.7) j.nc=BAD;}
        // the head's frame as the renderer builds it, and the plate on the forehead (curl) or the back of the head
        const u0={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},f0={x:-u0.y,y:u0.x},n=j.nk*R,hu={x:u0.x*Math.cos(n)+f0.x*Math.sin(n),y:u0.y*Math.cos(n)+f0.y*Math.sin(n)},hf={x:f0.x*Math.cos(n)-u0.x*Math.sin(n),y:f0.y*Math.cos(n)-u0.y*Math.sin(n)};
        const hc={x:j.S.x+(hu.x*20.5+hf.x)*s,y:j.S.y+(hu.y*20.5+hf.y)*s},kh=BK.head,fx=(ext?-10:9.6)*kh+(ext?-1:1)*(GAP+RIM+1.5),fy=(ext?3.5:4.6)*kh;
        const Pc={x:hc.x+hf.x*fx+hu.x*fy,y:hc.y+hf.y*fx+hu.y*fy};j.Pc=Pc;j.hu=hu;j.hf=hf;j.L=Pc;
        j.Wr={x:Pc.x+hf.x*(ext?-1.5:1.5),y:Pc.y+hf.y*(ext?-1.5:1.5)};j.E=elbowNat(j.S,j.Wr,SEG.ua*.55,ARM*.85);return j;},
      scene(j,t,ph,bad,o){const ext=(o.mode==="ext"),P=j.Pc,hu=j.hu,hf=j.hf,q=(a,b)=>f1(P.x+hu.x*a+hf.x*b)+','+f1(P.y+hu.y*a+hf.y*b);
        const plate='<polygon points="'+[q(-12,-1.5),q(12,-1.5),q(12,1.5),q(-12,1.5)].join(' ')+'" fill="url(#figGear)" stroke="url(#figGear)" stroke-width="1.5" stroke-linejoin="round"/>';
        const x0=ext?j.Ak.x-12:j.S.x-9*BK.s,x1=ext?j.S.x+2:28,legs='<rect x="'+f1(x0+10)+'" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/><rect x="'+f1(x1-14)+'" y="-38" width="4" height="38" rx="2" fill="var(--fill)"/>';
        return {back:ground(-150,100)+legs+'<rect x="'+f1(x0)+'" y="-44" width="'+f1(x1-x0)+'" height="6" rx="3" fill="var(--fill)"/>'+plate, front:""};}},
    // Wrist curls, from the side: seated on a bench, leaning forward until the forearms lie along the thighs (the upper
    // arm's length fixes the lean), the wrists just past the knees and the hands over the edge. Only the wrists move:
    // palms up, the hand bends back to 62° below the forearm and curls up to 48° above it; reverse (palms down), from
    // 50° down to 38° up. Seated on the bench with the feet flat, the centre of mass stays over the seat and feet.
    // The mistake lifts the forearms off the thighs to swing the weight.
    wrist:{vb:"-80 -170 170 176", tempo:[1,.5,1.6,.6], glow:t=>1-t, stretch:["Forearms"], caps:[0,1,2,-1],
      cues:["Forearms on the thighs, wrists just past the knees.","Curl the weight up with the wrists only.","Lower slowly to a full stretch."], badText:"Don’t lift the forearms off the thighs to swing the weight.",
      // (the wrists hang off the knees, 10 cm past them, the elbows on the thighs short of the knees: with the wrists just
      // past the knees the elbows came back near the hips and the arms folded shut over them)
      pose(t,ph,bad,o){o=o||{};const s=BK.s,H={x:0,y:-42-15*s},A={x:40*BK.kl,y:-SEG.ankle},K=ik(A,H,SEG.shin,SEG.thigh,1).e,dT={x:(K.x-H.x)/SEG.thigh,y:(K.y-H.y)/SEG.thigh},n={x:dT.y,y:-dT.x};
        const at=(a,b)=>({x:K.x+dT.x*a+n.x*b,y:K.y+dT.y*a+n.y*b}),W0=at(10*s,7.5*s),E0=at(10*s-SEG.fa,11*s),l=Math.hypot(W0.x-E0.x,W0.y-E0.y),fd0={x:(W0.x-E0.x)/l,y:(W0.y-E0.y)/l},E={x:W0.x-fd0.x*SEG.fa,y:W0.y-fd0.y*SEG.fa};
        const lift=bad?-22*R*smooth01(t):0,fd={x:fd0.x*Math.cos(lift)-fd0.y*Math.sin(lift),y:fd0.x*Math.sin(lift)+fd0.y*Math.cos(lift)},Ws={x:E.x+fd.x*SEG.fa,y:E.y+fd.y*SEG.fa};
        // the trunk's lean that puts the shoulder an upper arm's length from the elbow
        let lo=0,hi=75;for(let i=0;i<40;i++){const m=(lo+hi)/2,S=seg(H,SEG.torso,m);if(Math.hypot(S.x-E.x,S.y-E.y)>SEG.ua) lo=m;else hi=m;}
        const tb=(lo+hi)/2,S=seg(H,SEG.torso,tb),w=(o.rev?lerp(50,-38,bad?t*.6:t):lerp(62,-48,bad?t*.6:t))*R,hd=Math.atan2(fd.y,fd.x)+w;
        return {A,K,H,S,tb,E,Wr:{x:Ws.x+SEG.grip*Math.cos(hd),y:Ws.y+SEG.grip*Math.sin(hd)},Ws,hd,hf:o.rev?0:1,fc:bad&&t>.3?BAD:0};},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=12;i++) pts.push(this.pose(i/12,0,false,o).Wr);
        return {back:ground(-70,80)+'<rect x="-16" y="-42" width="40" height="6" rx="3" fill="var(--fill)"/><rect x="-14" y="-40" width="4" height="40" fill="var(--fill)"/>'+(bad?"":trace(pts,.35)), front:PROP.db(j.Wr)};}},
    // Wrist roller, from the side: standing, the arms straight out in front at shoulder height holding the roller, a cord
    // from it to a plate. The bar stays put while the wrists take turns rolling it (one flexing forward as the other
    // goes back to re-grip), so each wrist circles the bar and the elbows give a little; the cord winds on, so the plate,
    // hanging straight below the bar, rises from the floor to just under it. Arms and the load in front are balanced by
    // a slight lean back, the centre of mass over mid-foot. The mistake lets the arms sink.
    roller:{vb:"-95 -205 200 215", tempo:[3.2,.4,3.2,.4], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Arms straight out in front at shoulder height.","Roll the cord up with the wrists, hand over hand.","Roll back down under control."], badText:"Don’t let the arms sink; keep them level.",
      ROLLS:3,LOAD:.06,PR:11,
      build(lam,t,bad){const j=FAM.chintuck.std(lam),a=92+(bad?34*smooth01(t):0),Bc=seg(j.S,(SEG.ua+SEG.fa)*.96+SEG.grip,a),w=32*R*Math.sin(2*Math.PI*this.ROLLS*t),base=(a-90)*R;
        const one=hd=>{const Ws={x:Bc.x-SEG.grip*Math.cos(hd),y:Bc.y-SEG.grip*Math.sin(hd)};return {E:elbowNat(j.S,Ws,SEG.ua,SEG.fa),Ws};},n1=one(base+w),n2=one(base-w);
        const Wc={x:Bc.x,y:lerp(-this.PR-1,Bc.y+this.PR+8,t)};
        return Object.assign(j,{E:n1.E,Wr:Bc,hd:base+w,E2:n2.E,Wr2:Bc,hd2:base-w,Ws:n1.Ws,Ws2:n2.Ws,Bc,Wc,L:Wc,uc:bad&&t>.3?BAD:0});},
      pose(t,ph,bad,o){const self=this;return balance(l=>self.build(l,t,bad),MID,-15,10,this.LOAD);},
      scene(j,t,ph,bad,o){const B=j.Bc,W=j.Wc,th=(B.y+this.PR+8-W.y)/3,spoke={x:B.x+3*Math.cos(th),y:B.y+3*Math.sin(th)};
        return {back:ground(-90,110)+ln(B,{x:W.x,y:W.y-this.PR},1.5,"var(--l3)")+disc(W,this.PR), front:'<circle cx="'+f1(B.x)+'" cy="'+f1(B.y)+'" r="3.4" fill="url(#figGear)"/>'+ln(B,spoke,1.2,"var(--sheetbg)")};}},
    // Plate pinch, from the side: standing tall, a pair of plates (smooth sides out) pinched between fingers and thumb
    // in each hand, the arms hanging straight; the plates hang straight below the grip, held at their rim. A hold: the
    // body stays still, the plates' weight balanced by the body over mid-foot. The mistake shrugs and bends the elbows.
    pinch:{vb:"-95 -205 200 215", tempo:[1.2,3,1.2,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Two plates, smooth sides out, pinched at the rim.","Stand tall, arms hanging long.","Hold for time, then set them down."], badText:"Don’t shrug or bend the elbows; let the arms hang long.",
      PR:12,LOAD:.2,
      build(lam,t,bad){const q=bad?smooth01(t):0,A={x:0,y:-SEG.ankle},K=seg(A,SEG.shin,-lam),H=seg(K,SEG.thigh,-lam),St=seg(H,SEG.torso,-lam),S={x:St.x,y:St.y-5*BK.s*q},E=seg(S,SEG.ua,180),Wr=seg(E,ARM,180-30*q);
        const Pc={x:Wr.x,y:Wr.y+1.5+this.PR};return {A,K,H,St,S,tb:-lam,E,Wr,E2:E,Wr2:Wr,Pc,L:Pc,uc:q>.3?BAD:0};},
      pose(t,ph,bad,o){const self=this;return balance(l=>self.build(l,t,bad),MID,-10,10,this.LOAD);},
      scene(j,t,ph,bad,o){return {back:ground(-90,110), front:disc(j.Pc,this.PR)};}},
    // Hand gripper, from the side: standing tall, the upper arm hanging and the elbow bent 90°, the forearm level in front;
    // the gripper sits in the hand, its spring above the thumb and its handles down through the fist, and the fingers
    // squeeze the front handle back until it meets the one in the palm, then open slowly. The body stays balanced over
    // mid-foot. The mistake stops short of closing it.
    gripper:{vb:"-95 -205 200 215", tempo:[.8,.6,1.4,.4], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Set the gripper deep in the hand.","Squeeze until the handles touch.","Open slowly."], badText:"Don’t stop short; squeeze until the handles touch.",
      build(lam){const j=FAM.chintuck.std(lam,2),E=j.E,Ws=seg(E,SEG.fa,92);j.Wr=seg(Ws,SEG.grip,92);j.Ws=Ws;return j;},
      pose(t,ph,bad,o){const self=this,j=balance(l=>self.build(l),MID,-10,10,0);j.gap=lerp(6,bad?3.6:.8,t)*BK.s;if(bad&&t>.6) j.fc=BAD;return j;},
      scene(j,t,ph,bad,o){const W=j.Ws,d={x:(j.Wr.x-W.x)/SEG.grip,y:(j.Wr.y-W.y)/SEG.grip},up={x:d.y,y:-d.x},s=BK.s*BK.ka,P=(a,b)=>({x:W.x+d.x*a*s+up.x*b*s,y:W.y+d.y*a*s+up.y*b*s});
        const C=P(5,6.5),h1=P(2.6,-13),h2={x:h1.x+d.x*j.gap,y:h1.y+d.y*j.gap};
        return {back:ground(-90,110)+ln(C,h1,2.6,"url(#figGear)")+ln(C,h2,2.6,"url(#figGear)")+'<circle cx="'+f1(C.x)+'" cy="'+f1(C.y)+'" r="2.6" fill="none" stroke="url(#figGear)" stroke-width="1.6"/>', front:""};}},
    // Cable external rotation, seen from the front: standing side-on to a pulley at elbow height on the left, the right
    // elbow tucked at the side and bent 90°; the forearm turns out about the upper arm in the horizontal plane, from
    // across the belly to out past the side, and back. The cable crosses in front of the body, stays taut, and the stack
    // rises as the handle moves away; the free hand rests on the hip. The centre of pressure, the cable's pull counted,
    // stays between the feet. The mistake lets the elbow drift away from the side.
    extrot:{vb:"-100 -232 200 238", tempo:[1,.5,1.6,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Elbow tucked at the side, bent 90°.","Turn the forearm out, keeping the elbow in.","Return slowly across the body."], badText:"Don’t let the elbow drift away from the side.",
      K:.04,
      pose(t,ph,bad,o){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),S=j.sh[0],side=vm(j.l,-1),ab=(bad?24*smooth01(t)+9:9)*R,du=vu(va(vm(j.u,-Math.cos(ab)),vm(side,Math.sin(ab)))),E=va(S,vm(du,SEG.ua));
        const g=lerp(-36,55,t)*R,f0=va(vm(side,Math.sin(g)),vm(j.f,Math.cos(g))),fd=vu(vs(f0,vm(du,vd(f0,du))));j.el=[E];j.wr=[va(E,vm(fd,ARM))];
        arm3(j,1,va(j.Hc,va(vm(j.l,20*BK.s),v3(0,14*BK.s,4))),vu(va(j.l,vm(j.f,-1))));j.P=v3(60,E.y,16);if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const P=j.P,j0=this.pose(0,0,false,o),rise=Math.max(0,vl(vs(j.wr[0],P))-vl(vs(j0.wr[0],P))),pts=[];for(let i=0;i<=10;i++) pts.push(PJ(this.pose(i/10,0,false,o).wr[0]));
        return {back:ground(-90,90)+'<rect x="'+f1(P.x+20)+'" y="-228" width="4" height="228" fill="var(--fill)"/>'+stackR(P.x+2,PJ(P),rise)+'<circle cx="'+f1(P.x)+'" cy="'+f1(-P.y)+'" r="5" fill="var(--fill)"/>'+(bad?"":trace(pts,ph<2?.6:.3)),
          front:ln(PJ(j.wr[0]),PJ(P),2,"var(--l3)")+PROP.handle(PJ(j.wr[0]))};}},
    // Cuban press, seen from the front, light dumbbells: three moves in one rep. An upright row (the elbows rise out to
    // the sides to shoulder height, the forearms hanging), then the forearms turn up about the level upper arms (through
    // pointing at the viewer) to a goalpost, then a press to straight arms overhead; the rep returns the same way.
    // Upper arm and forearm keep their lengths; the body is symmetric over the feet. The mistake shrugs and lets the
    // elbows drop below the shoulders before turning.
    cuban:{vb:"-100 -262 200 268", tempo:[2.4,.4,2.4,.6], glow:()=>0, stretch:[], caps:[0,1,2,-1],
      cues:["Upright row until the elbows are at shoulder height.","Rotate the forearms up, elbows fixed.","Press overhead, then reverse each step."], badText:"Don’t shrug or let the elbows drop before rotating.",
      pose(t,ph,bad,o){const j=legs3(body3(v3(0,FAM.lateral.stand(),0),v3(0,1,0),v3(0,0,1))),r1=smooth01(t/.36),r2=smooth01((t-.34)/.3),r3=smooth01((t-.66)/.34);
        j.sa=j.sh.map(S=>va(S,vm(j.u,bad?4*BK.s*r1:0)));j.el=[];j.wr=[];
        [0,1].forEach(i=>{const side=i?j.l:vm(j.l,-1),S=j.sa[i],a=lerp(12,bad?70:88,r1)*R,du=vu(va(va(vm(side,Math.sin(a)),vm(j.u,-Math.cos(a))),vm(j.f,.12)));let E=va(S,vm(du,SEG.ua)),W;
          const d0=vu(va(vm(j.u,-1),vm(j.f,.2)));W=va(E,vm(r2>0?slerp(d0,j.u,r2):d0,ARM));
          if(r3>0){const Wg=va(E,vm(j.u,ARM)),Wt=va(S,vm(vu(va(vm(j.u,Math.cos(10*R)),vm(side,Math.sin(10*R)))),FAM.lateral.reach(6))),Wp=vlerp(Wg,Wt,r3);W=Wp;E=ik3(S,Wp,SEG.ua,ARM,du);}
          j.el[i]=E;j.wr[i]=W;});
        if(bad&&t>.3) j.uc=BAD;return j;},
      scene(j,t,ph,bad,o){const pts=[];for(let i=0;i<=16;i++) pts.push(PJ(this.pose(i/16,0,false,o).wr[0]));
        return {back:ground(-90,90)+(bad?"":trace(pts,ph<2?.6:.3)), front:PROP.db(PJ(j.wr[0]))+PROP.db(PJ(j.wr[1]))};}}
  };
  // exercise → family, equipment, which cue (by index into its cues) to show in each phase (first move, hold, return,
  // hold; -1 for none), and which of its common mistakes the family's fault shows
  const OF={
    "Back Squat":{f:"squat",caps:[0,1,2,-1],bad:2},
    "Romanian Deadlift":{f:"hinge",caps:[0,1,2,-1],bad:1},
    "Kettlebell Romanian Deadlift":{f:"hinge",prop:"kb",caps:[0,1,2,-1],bad:1},
    "Seated Row":{f:"cablerow",caps:[1,-1,2,0],bad:0},
    "Single-Arm Cable Row":{f:"cablerow",caps:[1,2,0,-1],bad:0},
    "Dumbbell Curl":{f:"curl",caps:[0,1,2,-1],bad:0},
    "Hammer Curl":{f:"curl",caps:[0,1,2,-1],bad:0},
    "Barbell Curl":{f:"curl",prop:"curlbar",caps:[0,1,2,-1],bad:0},
    "EZ-Bar Curl":{f:"curl",prop:"curlbar",caps:[0,1,2,-1],bad:0},
    "Zottman Curl":{f:"curl",caps:[0,1,2,-1],bad:1},
    "Cable Curl":{f:"curl",prop:"cable",caps:[1,-1,2,0],bad:0},
    "Barbell Bench Press":{f:"bench",caps:[1,-1,2,0],bad:2},
    "Dumbbell Bench Press":{f:"bench",prop:"db",deep:4,caps:[1,-1,2,0],bad:2},
    "Close-Grip Bench Press":{f:"bench",touch:.66,caps:[1,-1,2,0],bad:2},
    "Incline Bench Press":{f:"bench",incline:30,caps:[1,-1,2,0],bad:2},
    "Incline Press":{f:"bench",incline:30,caps:[1,-1,2,0],bad:2},
    "Incline DB Press":{f:"bench",incline:30,prop:"db",deep:4,caps:[1,-1,2,0],bad:2},
    "Pull-Up":{f:"pullup",caps:[1,-1,2,0],bad:1},
    "Pull-Ups":{f:"pullup",caps:[1,-1,2,0],bad:1},
    "Weighted Pull-Up":{f:"pullup",load:.25,caps:[1,-1,2,0],bad:1},
    "Wide-Grip Pull-Up":{f:"pullup",caps:[1,-1,2,0],bad:1},
    "Neutral-Grip Pull-Up":{f:"pullup",caps:[1,-1,2,0],bad:1},
    "Chin-Up":{f:"pullup",chin:1,caps:[1,-1,2,0],bad:1,cues:["Palms toward you, hands shoulder-width.","Pull the elbows down in front until the chin clears the bar.","Lower to straight arms."],badText:"Don’t stop short of straight arms at the bottom."},
    "Lat Pulldown":{f:"pulldown",caps:[1,-1,2,0],bad:0},
    "Underhand Lat Pulldown":{f:"pulldown",caps:[1,-1,2,0],bad:0},
    "Neutral-Grip Lat Pulldown":{f:"pulldown",caps:[1,-1,2,0],bad:0},
    "Push-Ups":{f:"pushup",caps:[1,-1,2,0],bad:0},
    "Close-Grip Push-Up":{f:"pushup",ua:.95,caps:[1,-1,2,0],bad:0},
    "Wide Push-Up":{f:"pushup",ua:.75,caps:[2,-1,1,0],bad:0},
    "Knee Push-Up":{f:"pushup",knees:1,vb:"-58 -124 222 130",caps:[1,-1,2,0],bad:0},
    "Diamond Push-Ups":{f:"pushup",ua:.95,under:10,caps:[1,-1,2,0],bad:0},
    "Incline Push-Ups":{f:"pushup",hands:45,vb:"-28 -150 222 156",caps:[1,-1,2,0],bad:0},
    "Decline Push-Ups":{f:"pushup",feet:45,caps:[1,-1,2,0],bad:0},
    "Dip":{f:"dip",caps:[1,-1,2,0],bad:0},
    "Weighted Dip":{f:"dip",load:.2,caps:[0,-1,2,1],bad:0},
    "Ring Dip":{f:"dip",prop:"rings",caps:[1,-1,2,0],bad:0},
    "Overhead Press":{f:"ohp",caps:[1,2,-1,0],bad:0},
    "Seated DB Press":{f:"ohp",seated:1,grip3:1.75,caps:[1,-1,2,0],bad:0},
    "Split Squat":{f:"split",load:.3,caps:[1,-1,2,0],bad:0},
    "Bulgarian Split Squat":{f:"split",bench:1,load:.3,caps:[1,-1,2,0],bad:3},
    "Kettlebell Bulgarian Split Squat":{f:"split",bench:1,prop:"kb",load:.3,caps:[1,-1,2,0],bad:0},
    "Front Squat":{f:"squat",rack:"front",caps:[2,-1,1,0],bad:2},
    "Goblet Squat":{f:"squat",rack:"goblet",bad:-1},
    "Kettlebell Front Squat":{f:"squat",rack:"goblet",prop:"kb",bad:-1},
    "Zercher Squat":{f:"squat",rack:"zercher",bad:-1},
    "Landmine Squat":{f:"squat",rack:"landmine",bad:-1},
    "Bodyweight Squat":{f:"squat",rack:"none",bad:-1},
    "Box Squat":{f:"squat",box:1,bad:-1},
    "Heel-Elevated Squat":{f:"squat",rack:"goblet",heel:1,bad:-1},
    "Deadlift":{f:"deadlift",caps:[1,-1,2,0],bad:2},
    "Deficit Deadlift":{f:"deadlift",deficit:1,bad:-1},
    "Trap-Bar Deadlift":{f:"deadlift",trap:1,bad:-1},
    "Rack Pull":{f:"deadlift",rack:1,bad:-1},
    "Stiff-Leg Deadlift":{f:"hinge",stiff:1,bad:-1},
    "Good Morning":{f:"hinge",gm:1,bad:1},
    "Single-Leg RDL":{f:"hinge",single:1,vb:"-126 -205 230 215",bad:1},
    "Kickstand RDL":{f:"hinge",kick:1,bad:-1},
    "Cable Hammer Curl":{f:"curl",prop:"cable",bad:-1},
    "Cross-Body Hammer Curl":{f:"curl",bad:-1},
    "Reverse Curl":{f:"curl",prop:"curlbar",over:1,bad:-1},
    "Drag Curl":{f:"curl",drag:1,bad:-1},
    "Incline DB Curl":{f:"curlseat",mode:"incline",caps:[1,-1,2,0],bad:-1},
    "Incline Hammer Curl":{f:"curlseat",mode:"incline",bad:-1},
    "Preacher Curl":{f:"curlseat",mode:"preacher",prop:"curlbar",bad:-1},
    "Machine Preacher Curl":{f:"curlseat",mode:"preacher",prop:"handle",bad:-1},
    "Preacher Hammer Curl":{f:"curlseat",mode:"preacher",bad:-1},
    "Machine Biceps Curl":{f:"curlseat",mode:"preacher",prop:"handle",bad:-1},
    "Spider Curl":{f:"curlseat",mode:"spider",prop:"curlbar",bad:-1},
    "Concentration Curl":{f:"curlseat",mode:"conc",bad:-1},
    "Bent-Over Row":{f:"row",mode:"bar",bad:0},
    "Pendlay Row":{f:"row",mode:"pendlay",bad:-1},
    "Yates Row":{f:"row",mode:"yates",bad:-1},
    "Smith Machine Row":{f:"row",mode:"smith",bad:-1},
    "Backpack Bent-Over Row":{f:"row",mode:"bag",bad:-1},
    "T-Bar Row":{f:"row",mode:"tbar",bad:-1},
    "Rear Delt Row":{f:"row",mode:"rear",bad:-1},
    "One-Arm DB Row":{f:"row1",mode:"onearm",bad:-1},
    "Kettlebell Row":{f:"row1",mode:"onearm",prop:"kb",bad:-1},
    "Kroc Row":{f:"row1",mode:"kroc",bad:-1},
    "Meadows Row":{f:"row1",mode:"meadows",bad:-1},
    "Chest-Supported Row":{f:"rowsup",mode:"incline",bad:-1},
    "Helms Row":{f:"rowsup",mode:"helms",bad:-1},
    "Seal Row":{f:"rowsup",mode:"seal",vb:"-162 -160 228 166",bad:-1},
    "Iso-Lateral Row":{f:"rowsup",mode:"iso",vb:"-70 -205 210 211",bad:-1},
    "Low Row Machine":{f:"rowsup",mode:"low",vb:"-70 -205 210 211",bad:-1},
    "Machine High Row":{f:"rowsup",mode:"high",grip3:1.6,vb:"-70 -205 210 211",bad:-1},
    "Inverted Row":{f:"invrow",bad:-1},
    "Inverted / Backpack Row":{f:"invrow",bad:-1},
    "Towel Row":{f:"invrow",towel:1,vb:"-152 -218 192 224",bad:-1},
    "Face Pull":{f:"cablestand",mode:"face",bad:-1},
    "Face Pulls":{f:"cablestand",mode:"face",bad:-1},
    "Band Row":{f:"cablestand",mode:"band",bad:-1},
    "Kneeling High Cable Row":{f:"cablestand",mode:"kneel",bad:-1},
    "Upright Row":{f:"upright",bad:-1},
    "Cable Upright Row":{f:"upright",cable:1,bad:-1},
    "Dumbbell Pullover":{f:"pullover",mode:"db",vb:"-140 -180 210 186",bad:-1},
    "Machine Pullover":{f:"pullover",mode:"machine",vb:"-70 -230 200 236",bad:-1},
    "Straight-Arm Pulldown":{f:"pullover",mode:"straight",vb:"-95 -230 250 236",bad:-1},
    "Renegade Row":{f:"pushup",renegade:1,bad:-1},
    "Triceps Pushdown":{f:"pushdown",mode:"bar",bad:-1},
    "Rope Pushdown":{f:"pushdown",mode:"rope",bad:-1},
    "Single-Arm Cable Pushdown":{f:"pushdown",mode:"single",bad:-1},
    "Reverse-Grip Pushdown":{f:"pushdown",mode:"rev",caps:[2,-1,1,0],bad:-1},
    "Overhead Triceps Extension":{f:"ohext",bad:-1},
    "Rope Overhead Triceps Extension":{f:"ohext",mode:"rope",vb:"-112 -230 224 236",bad:-1},
    "Skull Crusher":{f:"lyingext",mode:"bar",bad:-1},
    "Lying Dumbbell Triceps Extension":{f:"lyingext",mode:"db",bad:-1},
    "JM Press":{f:"lyingext",mode:"jm",bad:1},
    "Triceps Kickback":{f:"kickback",bad:-1},
    "Cable Triceps Kickback":{f:"kickback",mode:"cable",bad:-1},
    "Bench Dip":{f:"benchdip",bad:-1},
    "Chair Dips":{f:"benchdip",chair:1,bad:-1},
    "Machine Dip":{f:"mdip",bad:-1},
    "Machine Triceps Extension":{f:"mtri",bad:-1},
    "Front Raise":{f:"frontraise",bad:-1},
    "Cable Front Raise":{f:"frontraise",cable:1,bad:-1},
    "Prone Y-Raise":{f:"proneraise",bad:-1},
    "Barbell Shrug":{f:"shrug",mode:"bar",bad:-1},
    "Dumbbell Shrug":{f:"shrug",mode:"db",bad:-1},
    "Machine Shrug":{f:"shrug",mode:"machine",bad:-1},
    "Cable Shrug":{f:"shrug",mode:"cable",bad:-1},
    "Kelso Shrug":{f:"shrug",mode:"kelso",bad:-1},
    "Lateral Raise":{f:"lateral",mode:"db",bad:-1},
    "Dumbbell Lateral Raise":{f:"lateral",mode:"db",bad:-1},
    "Cable Lateral Raise":{f:"lateral",mode:"cable",bad:-1},
    "Leaning Cable Lateral Raise":{f:"lateral",mode:"lean",vb:"-137 -232 205 238",bad:-1},
    "Machine Lateral Raise":{f:"lateral",mode:"machine",vb:"-102 -170 204 176",bad:-1},
    "Lying Lateral Raise":{f:"lateral",mode:"lying",vb:"-190 -214 245 220",bad:-1},
    "Cable Y-Raise":{f:"lateral",mode:"y",bad:-1,cues:["Thumbs up, arms long.","Rise into a Y, a little in front of the body.","Lower until the hands meet in front of the thighs."],badText:"Don’t shrug or let the arms swing past the Y."},
    "Cable Fly":{f:"cablefly",mode:"high",bad:-1},
    "Cable Crossover":{f:"cablefly",mode:"cross",bad:-1},
    "High-to-Low Cable Fly":{f:"cablefly",mode:"cross",bad:-1},
    "Low-to-High Cable Fly":{f:"cablefly",mode:"low",bad:-1},
    "Single-Arm Cable Fly":{f:"cablefly",mode:"single",bad:-1},
    "Cable Rear Delt Fly":{f:"cablefly",mode:"rear",bad:-1,cues:["Arms long, the cables crossed.","Open out to the sides at shoulder height.","Let the hands cross again slowly."],badText:"Don’t shrug or bend the elbows to pull."},
    "Pec Deck":{f:"machfly",mode:"deck",bad:-1},
    "Machine Chest Fly":{f:"machfly",mode:"mfly",bad:-1,badText:"Don’t bend the elbows to press the handles together."},
    "Seated Cable Fly":{f:"machfly",mode:"seated",vb:"-102 -232 204 238",bad:-1,badText:"Don’t bend the elbows to press the handles together."},
    "Reverse Pec Deck":{f:"machfly",mode:"rev",bad:-1,cues:["Chest on the pad, arms long.","Open out to the sides at shoulder height.","Return slowly until the hands meet."],badText:"Don’t shrug or bend the elbows to pull."},
    "Reverse Pec-Deck":{f:"machfly",mode:"rev",bad:-1,cues:["Chest on the pad, arms long.","Open out to the sides at shoulder height.","Return slowly until the hands meet."],badText:"Don’t shrug or bend the elbows to pull."},
    "Dumbbell Fly":{f:"lyingfly",mode:"db",bad:-1},
    "Incline Dumbbell Fly":{f:"lyingfly",mode:"inc",bad:-1},
    "Decline Dumbbell Fly":{f:"lyingfly",mode:"dec",bad:-1},
    "Flat Bench Cable Fly":{f:"lyingfly",mode:"cable",bad:-1},
    "Incline Cable Fly":{f:"lyingfly",mode:"cinc",bad:-1},
    "Decline Cable Fly":{f:"lyingfly",mode:"cdec",bad:-1},
    "Rear Delt Fly":{f:"revfly",mode:"bent",bad:-1},
    "Rear-Delt Fly":{f:"revfly",mode:"bent",bad:-1},
    "Bent-Over Lateral Raise":{f:"revfly",mode:"bent",bad:-1},
    "Prone T-Raise":{f:"revfly",mode:"prone",bad:-1},
    "Leg Press":{f:"legpress",mode:"sled",bad:-1},
    "Seated Leg Press":{f:"legpress",mode:"seated",bad:-1},
    "Single-Leg Leg Press":{f:"legpress",mode:"single",bad:-1},
    "Leg-Press Calf Raise":{f:"legpress",mode:"calf",bad:-1,stretch:["Calves"],cues:["Balls of the feet on the platform's lower edge.","Push the platform up with the ankles.","Lower into a deep stretch."],badText:"Don’t bend the knees to move the platform."},
    "Hack Squat":{f:"machsquat",mode:"hack",vb:"-140 -162 176 168",bad:-1},
    "Pendulum Squat":{f:"machsquat",mode:"pendulum",bad:-1},
    "V-Squat":{f:"machsquat",mode:"vsquat",bad:-1},
    "Belt Squat":{f:"machsquat",mode:"belt",bad:-1},
    "Smith Machine Squat":{f:"machsquat",mode:"smith",bad:-1},
    "Leg Extension":{f:"legext",bad:-1},
    "Single-Leg Leg Extension":{f:"legext",bad:-1,one:1},
    "Lying Leg Curl":{f:"legcurl",mode:"lying",bad:-1},
    "Leg Curl":{f:"legcurl",mode:"lying",bad:-1},
    "Seated Leg Curl":{f:"legcurl",mode:"seated",bad:-1},
    "Standing Leg Curl":{f:"legcurl",mode:"standing",vb:"-62 -200 124 206",bad:-1},
    "Standing Calf Raise":{f:"calf",mode:"machine",bad:-1},
    "Calf Raises":{f:"calf",mode:"bw",bad:-1},
    "Single-Leg Calf Raise":{f:"calf",mode:"single",bad:-1},
    "Smith Machine Calf Raise":{f:"calf",mode:"smith",bad:-1},
    "Seated Calf Raise":{f:"calf",mode:"seated",bad:-1},
    "Seated Dumbbell Calf Raise":{f:"calf",mode:"sdb",bad:-1},
    "Donkey Calf Raise":{f:"calf",mode:"donkey",vb:"-30 -205 140 211",bad:-1},
    "Tibialis Raise":{f:"calf",mode:"tib",bad:-1,cues:["Back on the wall, heels a foot out.","Pull the toes up as high as they go.","Lower slowly."],badText:"Don’t rock the body to lift the toes."},
    "Hip Thrust":{f:"hipthrust",mode:"bar",bad:0},
    "Single-Leg Hip Thrust":{f:"hipthrust",mode:"single",vb:"-56 -114 226 132",bad:-1},
    "Smith Machine Hip Thrust":{f:"hipthrust",mode:"smith",bad:-1},
    "Hip Thrust Machine":{f:"hipthrust",mode:"machine",bad:-1},
    "Glute Bridge":{f:"hipthrust",mode:"bridge",bad:-1},
    "Single-Leg Glute Bridge":{f:"hipthrust",mode:"sbridge",vb:"-56 -114 226 132",bad:-1},
    "Sumo Deadlift":{f:"deadlift",sumo:1,bad:-1},
    "Nordic Curl":{vb:"-76 -155 210 161",f:"kneel",mode:"nordic",bad:-1},
    "Glute-Ham Raise":{vb:"-68 -252 212 258",f:"kneel",mode:"ghr",bad:-1},
    "Reverse Nordic":{vb:"-108 -155 156 161",f:"kneel",mode:"rev",bad:-1},
    "Slider Leg Curl":{f:"bridgecurl",mode:"slider",bad:-1},
    "Swiss-Ball Curl":{f:"bridgecurl",mode:"ball",bad:-1},
    "Forward Lunge":{f:"lunge",mode:"fwd",bad:-1},
    "Reverse Lunge":{f:"lunge",mode:"rev",bad:-1},
    "Walking Lunge":{f:"lunge",mode:"fwd",bad:-1},
    "Walking Lunges":{f:"lunge",mode:"fwd",bad:-1},
    "Kettlebell Reverse Lunge":{f:"lunge",mode:"kb",bad:-1},
    "Step-Up":{vb:"-130 -240 200 246",f:"lunge",mode:"step",bad:-1,cues:["Whole lead foot on the box.","Drive up through the lead leg to stand tall.","Step down under control."]},
    "Smith Machine Split Squat":{f:"lunge",mode:"smith",bad:-1},
    "Front-Foot-Elevated Split Squat":{f:"lunge",mode:"ffe",bad:-1},
    "Sissy Squat":{f:"sissy",mode:"sissy",bad:-1},
    "Wall Sit":{f:"sissy",mode:"wall",bad:-1,tempo:[1.4,3.5,1.4,.8],badText:"Don’t let the heels lift; keep the back on the wall."},
    "Pistol Progression":{f:"sissy",mode:"pistol",bad:-1,cues:["One leg out in front, arms forward.","Sit back to the box under control.","Stand up on the one leg."],badText:"Don’t let the trunk collapse forward."},
    "Back Extension":{vb:"-64 -202 178 208",f:"hipext",mode:"hyper",bad:-1},
    "Reverse Hyperextension":{vb:"-110 -168 206 174",f:"hipext",mode:"revhyper",bad:-1},
    "Superman":{vb:"-122 -70 262 76",f:"hipext",mode:"superman",bad:-1,cues:["Face down, arms long overhead.","Lift chest and legs together.","Lower slowly."]},
    "Cable Pull-Through":{vb:"-106 -198 186 204",f:"hipext",mode:"pull",bad:-1},
    "Glute Kickback":{vb:"-88 -198 183 204",f:"hipext",mode:"kick",bad:-1,cues:["Tall on one leg, hands on the machine.","Sweep the leg back and squeeze the glute.","Return slowly."]},
    "Donkey Kick":{f:"hipext",mode:"donkey",bad:-1},
    "Reverse Plank":{vb:"-40 -104 200 110",f:"hipext",mode:"plank",bad:-1,tempo:[1.2,2.5,1,.8]},
    "Hip Abduction":{f:"hipmach",bad:-1},
    "Hip Adduction":{f:"hipmach",mode:"add",bad:-1,cues:["Sit tall, back on the pad.","Squeeze the knees together against the pads.","Open slowly."]},
    "Cable Abduction":{f:"cablehip",mode:"abd",bad:-1},
    "Cable Adduction (inner)":{f:"cablehip",mode:"add",bad:-1,cues:["Tall on the standing leg, hips level.","Sweep the leg across in front of the other.","Return under control."]},
    "Lateral Lunge":{f:"latlunge",mode:"lat",bad:-1},
    "Cossack Squat":{f:"latlunge",mode:"cossack",bad:-1},
    "Curtsy Lunge":{f:"curtsy",bad:-1},
    "Side-Lying Leg Raise":{f:"sidelie",mode:"raise",bad:-1},
    "Side-Lying Hip Adduction":{f:"sidelie",mode:"sadd",bad:-1},
    "Clamshell":{f:"sidelie",mode:"clam",bad:-1,cues:["Knees bent, feet together, hips stacked.","Open the top knee, feet touching.","Close slowly."]},
    "Fire Hydrant":{f:"hydrant",bad:-1},
    "Banded Side Steps":{f:"sidestep",bad:-1},
    "Monster Walk":{f:"sidestep",mode:"monster",bad:-1},
    "Copenhagen Plank":{f:"copen",bad:-1},
    "Crunch":{f:"crunch",mode:"crunch",bad:-1},
    "Sit-Up":{f:"crunch",mode:"situp",bad:-1},
    "Decline Sit-Up":{f:"crunch",mode:"dsit",bad:-1,vb:"-110 -165 220 171"},
    "Decline Crunch":{f:"crunch",mode:"dcrunch",bad:-1,vb:"-110 -165 220 171"},
    "Weighted Decline Crunch":{f:"crunch",mode:"wdcrunch",bad:-1,vb:"-110 -165 220 171"},
    "Reverse Crunch":{f:"crunch",mode:"rev",bad:-1,cues:["On the back, knees bent over the hips.","Curl the hips up off the floor.","Lower slowly."]},
    "Stability Ball Crunch":{f:"crunch",mode:"ball",bad:-1,vb:"-110 -140 220 146"},
    "Jackknife Sit-Up":{f:"crunch",mode:"jack",bad:-1},
    "V-Up":{f:"crunch",mode:"jack",bad:-1},
    "Cable Crunch":{f:"crunch",mode:"cable",bad:-1,vb:"-90 -215 190 221"},
    "Ab-Machine Crunch":{f:"crunch",mode:"machine",bad:-1,vb:"-60 -175 150 181"},
    "Lying Leg Raise":{f:"legraise",mode:"lying",bad:-1},
    "Leg Raises":{f:"legraise",mode:"lying",bad:-1},
    "Flutter Kicks":{f:"legraise",mode:"flutter",bad:-1,tempo:[.5,.1,.5,.1]},
    "Hollow Hold":{f:"legraise",mode:"hollow",bad:-1,tempo:[1,3,1,.6]},
    "Hollow Hold (sec)":{f:"legraise",mode:"hollow",bad:-1,tempo:[1,3,1,.6]},
    "Hollow Hold + Leg Raises":{f:"legraise",mode:"hraise",bad:-1},
    "Hanging Leg Raise":{f:"legraise",mode:"hang",bad:-1,vb:"-80 -250 180 256",badText:"Don’t swing to get the legs up."},
    "Hanging Knee Raise":{f:"legraise",mode:"hangknee",bad:-1,vb:"-80 -250 180 256",badText:"Don’t swing to get the knees up."},
    "Toes-to-Bar":{f:"legraise",mode:"t2b",bad:-1,vb:"-80 -250 180 256",badText:"Don’t kip and swing to reach the bar."},
    "Captain's Chair Raise":{f:"legraise",mode:"captain",bad:-1,vb:"-60 -215 150 221",cues:["Back on the pad, forearms on the rests.","Bring the knees up to the chest.","Lower slowly, no swing."],badText:"Don’t arch the back to swing the legs."},
    "Dragon Flag":{f:"legraise",mode:"dragon",bad:0,vb:"-70 -210 230 216"},
    "L-Sit":{f:"legraise",mode:"lsit",bad:-1,vb:"-50 -130 140 136",tempo:[1,3,1,.8],badText:"Don’t let the back round as the legs tire."},
    "Plank":{f:"plank",mode:"plank",bad:-1},
    "Weighted Plank":{f:"plank",mode:"wplank",bad:-1},
    "Plank Shoulder Taps":{f:"plank",mode:"taps",bad:-1,tempo:[1.15,.3,1.15,.3]},
    "Body Saw":{f:"plank",mode:"saw",bad:-1,tempo:[1.2,.3,1.2,.3]},
    "Mountain Climbers":{f:"plank",mode:"climb",bad:-1,tempo:[.4,.1,.4,.1],cues:["High plank, hands under shoulders.","Drive one knee toward the chest.","Switch legs, hips level."]},
    "Ab Wheel Rollout":{f:"plank",mode:"wheel",bad:-1,vb:"-80 -125 260 131",tempo:[1.8,.4,1.4,.6]},
    "Bird Dog":{f:"plank",mode:"birddog",bad:-1,vb:"-126 -100 262 106",tempo:[1,1,1,.6],cues:["Hands under shoulders, knees under hips.","Reach one arm and the other leg out level.","Return without rocking."],badText:"Don’t arch the back as the leg reaches."},
    "Dead Bug":{f:"plank",mode:"deadbug",bad:-1,vb:"-140 -115 250 121",tempo:[1.2,.5,1.2,.6],cues:["On the back, arms up, knees over the hips.","Lower one arm and the other leg toward the floor.","Keep the low back pressed down."],badText:"Don’t let the low back arch off the floor."},
    "Cat-Cow":{f:"plank",mode:"catcow",bad:-1,vb:"-80 -100 180 106",tempo:[1.5,.6,1.5,.6],cues:["Hands under shoulders, knees under hips.","Round the back up, chin to chest.","Then let it sink, chest forward."],badText:"Don’t just nod the head; move the whole spine."},
    "Side Plank":{f:"sideplank",bad:-1},
    "Russian Twist":{f:"twist",bad:-1},
    "Rotary Torso":{f:"twist",mode:"machine",vb:"-80 -170 160 176",cues:["Sit tall, chest on the pad.","Turn the shoulders, hips square.","Return slowly."],bad:-1},
    "Cable Woodchopper":{f:"chop",mode:"chop",bad:-1},
    "Cable Rotation":{f:"chop",mode:"rot",bad:-1},
    "Medicine Ball Rotational Throw":{f:"chop",mode:"throw",cues:["Side-on to the wall, ball at the hip.","Turn the hips and chest to throw.","Catch and reset."],bad:-1},
    "Landmine Rotation":{f:"chop",mode:"mine",cues:["Arms long, the bar end at one hip.","Swing it over the head to the other hip.","Turn through the trunk, hips steady."],bad:-1},
    "Pallof Press":{f:"pallof",bad:-1},
    "Dumbbell Side Bend":{f:"sidebend",mode:"db",bad:-1},
    "Cable Side Bend":{f:"sidebend",mode:"cable",bad:-1},
    "Heel Touches":{f:"sidebend",mode:"heel",vb:"-100 -100 200 196",bad:-1},
    "Bicycle Crunch":{f:"bicycle",bad:-1},
    "Oblique Crunch":{f:"bicycle",mode:"oblique",bad:-1},
    "Hanging Oblique Knee Raise":{f:"hangrot",bad:-1},
    "Hanging Windshield Wipers":{f:"hangrot",mode:"wipers",bad:-1},
    "Machine Chest Press":{f:"mpress",mode:"chest",bad:-1},"Chest Press":{f:"mpress",mode:"chest",bad:-1},
    "Incline Machine Press":{f:"mpress",mode:"incline",bad:-1},"Decline Machine Press":{f:"mpress",mode:"decline",bad:-1},
    "Iso-Lateral Chest Press":{f:"mpress",mode:"iso",bad:-1},
    "Machine Shoulder Press":{f:"mpress",mode:"shoulder",grip3:1.75,bad:-1,vb:"-80 -245 230 251",cues:["Back on the pad, handles by the shoulders.","Press straight up to long arms.","Lower until the hands are by the ears."]},
    "Close-Grip Bench":{f:"bench",touch:.66,bad:-1},"Reverse-Grip Bench Press":{f:"bench",touch:.6,bad:-1},"Incline Barbell Press":{f:"bench",incline:30,bad:-1},
    "Decline Bench Press":{f:"bench",incline:-15,touch:.62,bad:-1,vb:"-104 -178 182 184"},
    "Smith Machine Bench Press":{f:"bench",smith:1,bad:-1,vb:"-104 -210 182 216"},"Smith Machine Incline Press":{f:"bench",incline:30,smith:1,bad:-1,vb:"-104 -210 182 216"},
    "Smith Machine Close-Grip Press":{f:"bench",smith:1,touch:.66,bad:-1,vb:"-104 -210 182 216"},
    "Dumbbell Hex Press":{f:"bench",prop:"db",deep:4,touch:.68,bad:-1,cues:["Press the dumbbells together hard.","Lower them as one to the chest.","Press up, still squeezing."]},
    "Barbell Floor Press":{f:"bench",floor:1,badText:"Don’t bounce the elbows off the floor.",bad:-1,vb:"-104 -120 182 126",cues:["Lie on the floor, knees bent, feet flat.","Lower until the upper arms touch the floor.","Pause, then press to lockout."]},
    "Dumbbell Floor Press":{f:"bench",floor:1,badText:"Don’t bounce the elbows off the floor.",prop:"db",bad:-1,vb:"-104 -120 182 126",cues:["Lie on the floor, knees bent, feet flat.","Lower until the upper arms touch the floor.","Pause, then press to lockout."]},
    "Kettlebell Floor Press":{f:"bench",floor:1,badText:"Don’t bounce the elbows off the floor.",prop:"kb",bad:-1,vb:"-104 -120 182 126",cues:["Bell resting on the forearm, wrist straight.","Lower until the upper arm touches the floor.","Pause, then press to lockout."]},
    "Tate Press":{f:"lyingext",mode:"tate",bad:-1,cues:["Dumbbells over the chest, elbows out.","Tip the dumbbells in to touch the chest.","Press back up with the triceps."],badText:"Don’t let the upper arms move; only the elbows bend."},
    "Cable Chest Press":{f:"standpress",mode:"cable",bad:-1},
    "Svend Press":{f:"standpress",mode:"svend",bad:-1,cues:["Squeeze the plate between flat palms.","Press it straight out from the chest.","Bring it back, still squeezing."]},
    "Landmine Press":{f:"standpress",mode:"landmine",vb:"-80 -230 280 236",bad:-1,cues:["Bar end at the front of the shoulder.","Press up and forward along the bar's arc.","Lower back to the shoulder."]},
    "Wall Push-Up":{f:"pushup",wall:1,bad:-1,vb:"-28 -200 180 206",cues:["Hands on the wall at shoulder height.","Body straight, lower the chest to the wall.","Push back to straight arms."]},
    "Ring Push-Up":{f:"pushup",rings:1,hands:14,bad:-1,vb:"-28 -150 222 156",cues:["Hold the rings steady under the shoulders.","Lower the chest to ring height.","Press up and turn the rings out at the top."]},
    "Archer Push-Up":{f:"pushup",ua:.75,bad:-1,cues:["Hands wide, one arm straight to the side.","Lower toward the bending arm.","Press back up, then switch sides."]},
    "Deficit Push-Up":{f:"pushup",hands:10,deficit:1,bad:-1,cues:["Hands on blocks, body straight.","Lower the chest below the hands.","Press back up to straight arms."]},
    "Pike Push-Ups":{f:"pushup",pike:1,bad:-1,vb:"-28 -150 222 156",cues:["Hips high, the body an upside-down V.","Lower the head just in front of the hands.","Press back up to straight arms."],badText:"Don’t let the hips drop into a push-up."},
    "Handstand Push-Up":{f:"pushup",hspu:1,bad:-1,vb:"-90 -235 180 241",cues:["Hands a hand's length from the wall, heels on it.","Lower the head to just off the floor.","Press back up to straight arms."],badText:"Don’t arch the lower back."},
    "Wall Handstand Hold":{f:"pushup",hspu:1,hold:1,bad:-1,vb:"-90 -235 180 241",tempo:[2,2,2,2],cues:["Kick up, heels light on the wall.","Arms straight, ribs down.","Push the floor away and breathe."],badText:"Don’t arch the lower back."},
    "Shoulder Press":{f:"ohp",seated:1,prop:"db",grip3:1.75,bad:-1,cues:["Back against the pad, dumbbells at the shoulders.","Press straight up to long arms.","Lower to ear height."],badText:"Don’t arch the back to press."},
    "Push Press":{f:"ohp",push:1,bad:-1,tempo:[1.8,.6,1.6,.8],cues:["Bar on the front of the shoulders.","Dip the knees, then drive the bar up.","Lock out overhead, lower to the shoulders."],badText:"Don’t press before the legs have driven."},
    "Kettlebell Push Press":{f:"ohp",push:1,prop:"kb",grip3:1.25,bad:-1,tempo:[1.8,.6,1.6,.8],cues:["Bell racked on the forearm.","Dip, then drive it up with the legs.","Lock out overhead, lower to the rack."],badText:"Don’t press before the legs have driven."},
    "Kettlebell Overhead Press":{f:"ohp",prop:"kb",grip3:1.25,bad:-1,cues:["Bell racked, wrist straight.","Press straight up beside the head.","Lower back to the rack."],badText:"Don’t lean back to press."},
    "Band Overhead Press":{f:"ohp",band:1,prop:"handle",grip3:1.75,bad:-1,cues:["Stand on the band, handles at the shoulders.","Press straight up to long arms.","Lower slowly against the band."],badText:"Don’t lean back to press."},
    "Arnold Press":{f:"ohp",seated:1,arnold:1,prop:"db",bad:-1,cues:["Dumbbells in front, palms facing you.","Turn the palms out as you press up.","Reverse the turn on the way down."],badText:"Don’t arch the back to press."},
    "Smith Machine Overhead Press":{f:"ohp",seated:1,smith:1,bad:-1,cues:["Seated, the bar just in front of the face.","Press straight up the rails.","Lower to the top of the chest."],badText:"Don’t arch the back off the pad."},
    "Behind-the-Neck Press":{f:"ohp",btn:1,grip3:1.7,bad:-1,cues:["Bar on the upper back, grip wide.","Press straight up behind the head.","Lower under control to the base of the neck."],badText:"Don’t push the head forward or arch the back."},
    "Bradford Press":{f:"ohp",bradford:1,grip3:1.6,bad:-1,tempo:[1,.2,1,.2],cues:["Bar on the front of the shoulders.","Press it just over the head to behind the neck.","Bring it back over to the front."],badText:"Don’t arch the back to get the bar over."},
    "Assisted Pull-Up":{f:"pullup",assist:1,bad:-1,cues:["Knees on the pad, hands on the bar.","Pull the chest up to the bar.","Lower to straight arms."],badText:"Don’t stop short of straight arms."},
    "Negative Pull-Up":{f:"pullup",bad:-1,tempo:[.6,.8,3.6,.8],cues:["Jump or step to the top, chin over the bar.","Lower as slowly as you can.","Reach straight arms, then step up again."],badText:"Don’t drop; control the whole way down."},
    "Scapular Pull-Up":{f:"pullup",scap:1,bad:-1,vb:"-90 -278 180 284",tempo:[.8,.8,1,.6],cues:["Dead hang, arms straight.","Pull the shoulder blades down; the body rises.","Let the shoulders rise to the ears again."],badText:"Don’t bend the elbows; only the shoulder blades move."},
    "Single-Arm Lat Pulldown":{f:"pulldown",bad:-1,cues:["One handle, arm straight overhead.","Pull the elbow down to the side.","Let the arm rise all the way."],badText:"Don’t lean back to pull."},
    "Iso-Lateral Pulldown":{f:"pulldown",iso:1,bad:-1,vb:"-72 -238 190 244",cues:["Thighs under the pad, arms long.","Drive the elbows down and back.","Let the handles rise all the way."],badText:"Don’t lean back to pull."},
    "Bayesian Cable Curl":{f:"curl",bayes:1,bad:-1,vb:"-110 -210 215 220",cues:["Facing away from the low pulley, arm back.","Curl without letting the elbow drift forward.","Lower to a full stretch."],badText:"Don’t let the elbow drift forward."},
    "Overhead Cable Curl":{f:"ohcurl",bad:-1},
    "Two-Hand Kettlebell Swing":{f:"kbswing",mode:"swing",bad:-1},
    "One-Arm Kettlebell Swing":{f:"kbswing",mode:"swing",bad:-1,cues:["One hand on the bell, hips back, flat back.","Snap the hips; the bell floats to chest height.","Guide it back between the legs and hinge."]},
    "Kettlebell Snatch":{f:"kbswing",mode:"snatch",bad:-1,tempo:[1.2,.4,1.2,.3],cues:["Hike the bell back, hips loaded.","Snap the hips, pull high, punch through overhead.","Lock out, then let it fall back into the swing."],badText:"Don’t let the bell flip over and bang the wrist."},
    "Kettlebell Clean":{f:"kbswing",mode:"clean",bad:-1,tempo:[1.1,.5,1.1,.3],cues:["Hike the bell back, hips loaded.","Snap the hips, keep the bell close, tuck the elbow.","Catch it soft in the rack at the chest."],badText:"Don’t let the bell crash onto the forearm."},
    "Kettlebell High Pull":{f:"kbswing",mode:"highpull",bad:-1,cues:["Hike the bell back, hips loaded.","Snap the hips, then pull the elbow high and back.","Let the arm straighten as it swings back."],badText:"Don’t pull with the arm before the hips have snapped."},
    "Kettlebell Clean & Press":{f:"kbswing",mode:"cleanpress",bad:-1,tempo:[2.2,.5,2,.3],cues:["Clean the bell to the rack.","Press it straight up to lockout.","Lower to the rack, then back into the swing."],badText:"Don’t lean back to press."},
    "Kettlebell Windmill":{f:"windmill",bad:-1},
    "Kettlebell Halo":{f:"halo",bad:-1},
    "Turkish Get-Up":{f:"tgu",bad:-1},
    "Thruster":{f:"thruster",grip3:1.25,bad:-1},
    "Farmer's Carry":{f:"carry",prop:"db",bad:-1},
    "Kettlebell Farmer's Carry":{f:"carry",prop:"kb",bad:-1},
    "Suitcase Carry":{f:"carry",suitcase:1,prop:"db",bad:-1,cues:["One weight at your side, stand tall.","Walk without leaning toward it.","Brace the side opposite the weight."],badText:"Don’t lean toward the weight."},
    "Kettlebell Suitcase Carry":{f:"carry",suitcase:1,prop:"kb",bad:-1,cues:["One bell at your side, stand tall.","Walk without leaning toward it.","Brace the side opposite the bell."],badText:"Don’t lean toward the weight."},
    "Overhead Carry":{f:"carry",overhead:1,prop:"kb",bad:-1,vb:"-110 -270 220 276",cues:["Lock the weight out overhead.","Walk tall, ribs down.","Keep the arm straight over the shoulder."],badText:"Don’t let the arm bend or drift back."},
    "Dead Hang":{f:"pullup",hold:1,bad:-1,tempo:[2,2,2,2],cues:["Hang from the bar, arms straight.","Breathe; keep a light brace.","Hold, then step down."],badText:"Don’t swing; hang still."},
    "Muscle-Up":{f:"muscleup",bad:-1},
    "Rope Climb":{f:"rope",bad:-1},
    "Bear Crawl":{f:"bear",bad:-1},
    "Medicine Ball Slam":{f:"slam",bad:-1},
    "Battle Ropes":{f:"ropes",bad:-1},
    "Burpee":{f:"burpee",bad:-1},
    "Sled Push":{f:"sled",bad:-1},
    "Band Pull-Apart":{f:"pullapart",bad:-1},
    "Band Pull-Aparts":{f:"pullapart",bad:-1},
    "Chin Tuck":{f:"chintuck",bad:-1},
    "Chin Tucks":{f:"chintuck",bad:-1},
    "Wall Slide":{f:"walls",mode:"slide",bad:-1},
    "Wall Slides":{f:"walls",mode:"slide",bad:-1},
    "Scapular Wall Slide":{f:"walls",mode:"slide",bad:-1},
    "Wall Angels":{f:"walls",mode:"angel",bad:-1,cues:["Back, head and arms flat against the wall.","Slide from elbows-down to arms overhead.","Slide back down, keeping contact."]},
    "Prone Y-T-W":{f:"ytw",bad:-1},
    "Wrist Curl":{f:"wrist",bad:-1},
    "Reverse Wrist Curl":{f:"wrist",rev:1,bad:-1,cues:["Palms down, forearms on the thighs.","Lift the backs of the hands with the wrists only.","Lower slowly."]},
    "Neck Curl":{f:"neck",bad:-1,cues:["On your back, head off the end, plate on the forehead.","Bring the chin toward the chest.","Lower slowly to a comfortable stretch."]},
    "Neck Extension":{f:"neck",mode:"ext",bad:-1,cues:["Face down, head off the end, plate on the back of the head.","Lift the head to look ahead.","Lower slowly, chin toward the chest."]},
    "Cable External Rotation":{f:"extrot",bad:-1},
    "Cuban Press":{f:"cuban",bad:-1},
    "Wrist Roller":{f:"roller",bad:-1},
    "Plate Pinch":{f:"pinch",bad:-1},
    "Hand Gripper":{f:"gripper",bad:-1}
  };
  // centre of mass of body and load, in the side view (both limbs together). Segment masses and centres from Winter's
  // anthropometric tables: trunk .497 of body mass at its middle, head and neck .081, both thighs .200 (43% down from the
  // hip), both shanks .093 (43% down from the knee), both feet .029, both upper arms .056 (44% from the shoulder), both
  // forearms .032 (40% from the elbow), both hands .012. load: the weight as a share of bodyweight, held at its point.
  function com(j,load,at){const P=[],m=(w,a,b,f)=>P.push([w,{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}]);
    const u={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)};
    const St=j.St||j.S,Sa=j.Sa||j.S;m(.497,j.H,St,.5);P.push([.081,{x:St.x+u.x*21*BK.s,y:St.y+u.y*21*BK.s}]);
    // the legs: a flat foot (A), a foot pointing toward toe (Ak), and a second leg in a split stance (K2, A2), each leg then half the mass
    const legs=[[j.K,j.A||j.Ak,j.A?null:j.toe]];if(j.K2) legs.push([j.K2,j.A2,j.toe2]);const k=1/legs.length;
    legs.forEach(([K,A,toe])=>{if(!K||!A) return;m(.2*k,j.H,K,.433);m(.093*k,K,A,.433);
      if(!toe){P.push([.029*k,{x:A.x+7*BK.s,y:A.y+3.5*BK.s}]);return;}const l=(Math.hypot(toe.x-A.x,toe.y-A.y)||1)/BK.s;P.push([.029*k,{x:A.x+(toe.x-A.x)/l*6.5,y:A.y+(toe.y-A.y)/l*6.5}]);});
    if(j.E2){m(.028,Sa,j.E,.436);m(.028,Sa,j.E2,.436);m(.016,j.E,j.Wr,.4);m(.016,j.E2,j.Wr2,.4);P.push([.006,j.Wr],[.006,j.Wr2]);}   // each arm on its own
    else{m(.056,Sa,j.E,.436);m(.032,j.E,j.Wr,.4);P.push([.012,j.Wr]);}if(load) P.push([load,at||j.Wr]);
    let M=0,x=0,y=0;P.forEach(([w,p])=>{M+=w;x+=w*p.x;y+=w*p.y;});return {x:x/M,y:y/M};}
  // a hanging body (from a bar or rings) turns about its grip until its centre of mass is straight below it
  function hang(j,G,load){const c=com(j,load,j.L),a=Math.atan2(c.x-G.x,c.y-G.y),o={};
    for(const k in j){const v=j[k];o[k]=v&&typeof v==="object"&&typeof v.x==="number"?rot(v,G,a):v;}o.tb=j.tb+a/R;return o;}
  // a body on one support solves its torso lean (between lo and hi degrees) so its centre of mass sits over target
  function balance(build,target,lo,hi,load){let a=lo,b=hi,fa=com(build(a),load,build(a).L).x-target;const jb=build(b),fb=com(jb,load,jb.L).x-target;
    if((fa<0)===(fb<0)) return Math.abs(fa)<=Math.abs(fb)?build(a):jb;   // (out of reach either way: the end nearer to balance; bisecting always ran to the far end, and a lunge's trunk snapped 17° forward mid-step)
    for(let i=0;i<40;i++){const m=(a+b)/2,jm=build(m),fm=com(jm,load,jm.L).x-target;if((fm<0)===(fa<0)){a=m;fa=fm;}else b=m;}
    return build((a+b)/2);}
  // with a cable or band pulling at the hands, the floor carries the body where gravity and that pull balance: the
  // centre of pressure under the feet. force(j): {x, y, at} in bodyweights (screen axes, y down), acting at the point at.
  // Moments about the floor: N·px = W·comx + at.x·fy − at.y·fx, with N = W + fy pressing on the floor.
  function cop(j,load,f){const c=com(j,load,j.L),W=1+(load||0),N=W+f.y;return (c.x*W+f.at.x*f.y-f.at.y*f.x)/N;}
  // solves a parameter (a lean) so the centre of pressure lands on target, the pull included
  // the stance in balance: every value across the range weighted by how near balance it comes (a soft minimum of the
  // balance error in cm, with a slight pull toward the middle of the range), so that where two stances balance about as
  // well the answer moves between them as they trade places. (Bisecting the range assumed its ends lay either side; on
  // the near-flat stretch of a straight-arm pulldown the stance it found hopped 33 cm from one frame to the next)
  function balanceF(build,target,lo,hi,load,force){const e=v=>{const j=build(v);return cop(j,load,force(j))-target;},md=(lo+hi)/2,N=96,cs=[],vs=[];let cm=1e9;
    for(let i=0;i<=N;i++){const v=lo+(hi-lo)*i/N,c=Math.abs(e(v))+.03*Math.abs(v-md);vs.push(v);cs.push(c);if(c<cm) cm=c;}
    let sw=0,sv=0;for(let i=0;i<=N;i++){const w=Math.exp(-(cs[i]-cm)/.8);sw+=w;sv+=w*vs[i];}return sv/sw;}
  const phase=(tempo,s,wave)=>{const [a,b,c,d]=tempo;s=s%(a+b+c+d);
    // a rep starts and stops the way a hand or a hip does: the least jerk over the way (Flash and Hogan 1985), so no force sets in at once
    // (wave: a pendulum's swing, or a run of steps that undoes this easing with carry.lin)
    const go=wave?ease:u=>Math.min(1,u*u*u*(10+u*(6*u-15))); return s<a?{t:go(s/a),ph:0}:s<a+b?{t:1,ph:1}:s<a+b+c?{t:1-go((s-a-b)/c),ph:2}:{t:0,ph:3};};
  // the exercise's muscle groups paint their regions, the main one in full and the rest lighter, as on the muscle map;
  // the family's stretched muscles glow; the mistake keeps only the main group, and the faulty part turns red
  function frameSVG(name,t,ph,bad){const o=OF[name],F=FAM[o.f],j=F.pose(t,ph,bad,o),sc=F.scene(j,t,ph,bad,o),g=bad?0:F.glow(t);
    const bands=muscleFor(name).filter(m=>m!=="Other").filter((m,i)=>!bad||i===0).map((m,i)=>({m,op:i?.55:1,g:F.stretch.indexOf(m)>=0?g:0}));
    return sc.back+(j.v3?fview(j,bands):anat(j,bands))+sc.front;}
  // ---- the same moment for the 3D avatar (AV3): FIG's joints in the avatar's frame (x the person's left, y up, z
  // forward, cm, the floor at 0). A side view moves in its own plane, so its near limbs become the left ones, set out to
  // the side by the body's own breadths, and the far ones mirror them unless the figure poses them itself (E2, K2);
  // hands on a bar sit at the grip's width. Front and back views are already in 3D; a top view (lying, seen from above)
  // turns so its viewer's axis becomes up. The equipment is what the flat figure draws, read while its scene is drawn
  // (REC) and built in 3D: bars, plates, dumbbells, kettlebells and handles where the flat figure has them, cables
  // between the same points, weight stacks, and the pads, posts and frames (the flat shapes) given the depth such
  // things have: a pad or a seat about 28 cm across, a post or a frame member 6. ----
  // (per exercise, grip3 overrides it: dumbbells and band handles pressed overhead sit beside the shoulders, the elbows
  // out under them, 1.75: at the barbell's 1.25 the hand was over the shoulder and the elbow straight under it, folded
  // past what an arm can, and the 3D arm hunted from one bend to the other)
  const GRIP3={ohp:1.32,bench:2.1,squat:2,pullup:1.9,deadlift:1.32,hinge:1.32,shrug:1.4,row:1.3,pulldown:2,muscleup:1.6,kbswing:.3,rope:.12};
  // one hand works, the other is free (a side view can't show which: the far arm then hangs relaxed instead of copying)
  const ONE3=/one-arm|single-arm|one arm|suitcase|snatch|kettlebell clean|high pull|concentration|cross-body/i;   // hands' spread on a bar, in shoulder half-widths
  // top views (seen from above, the viewer's axis up): how high the figure's z = 0 sits above the floor. Lying on a bench
  // 56 (the body's middle), on the floor 12; the bent-over rear-delt fly measures from the floor itself (0)
  const TOP3={lyingfly:57.8,revfly:0},isTop=(j,o)=>!!j.footTop||o.f==="revfly",topOff=o=>TOP3[o.f]!=null?TOP3[o.f]:12;
  const HANG3=new Set(["pullup","muscleup","hangrot","legraise","rope"]);   // the body hangs from what the hands hold: it is fixed, the body moves to it
  // how a hand holds: over (thumbs toward the body's middle), under (thumbs out: curls, chin-ups) or neutral (thumbs forward)
  function gripType(name,o){const n=name.toLowerCase();if(/hammer|neutral|farmer|suitcase|zottman/.test(n)||["lateral","cablefly","machfly","revfly","kickback","row1","proneraise","sidebend"].indexOf(o.f)>=0||/hex press|helms|chest-supported|trap-bar|rope (push|over)|renegade/.test(n)||o.f==="cablerow"||o.rack==="goblet"||(o.f==="cablestand"&&o.mode==="row1")) return "neutral";
    if(/reverse curl|reverse wrist/.test(n)) return "over";if(/chin-up|underhand|curl|supinat|reverse-grip|yates/.test(n)||o.chin) return "under";
    if(["carry","shrug","lunge","split","calf","hinge","kneel","latlunge","curtsy","sidestep","lyingfly"].indexOf(o.f)>=0&&!/barbell|bar\b|smith|trap/.test(n)) return "neutral";return "over";}
  // a barbell (grp "bb": the bar and its plates move together); a fixed bar (fixed: the body moves to it instead)
  const hang3=o=>HANG3.has(o.f)&&(o.f!=="legraise"||/^(hang|hangknee|t2b)$/.test(o.mode||""));   // a body hanging from a bar (a captain's chair, an L-sit and a dragon flag are held otherwise)
  const bar3=(y,z,half,pl,fixed)=>{const h=half||110,o=[{k:"cyl",a:[-h,y,z],b:[h,y,z],r:1.4,col:"bar",grp:"bb",grip:1,fixed:!!fixed}];
    if(pl) [-1,1].forEach(sd=>o.push({k:"cyl",a:[sd*(h-38),y,z],b:[sd*(h-28),y,z],r:pl,col:"plate",grp:"bb"}));return o;};
  // the flat figure's own shapes in its SVG: pads, posts, frames (fill var(--fill)); the stacks' drawing is skipped (marked)
  function shapes2(svg){const out=[],at=(a,k)=>{const r=new RegExp('\\b'+k+'="([^"]*)"').exec(a);return r?r[1]:null;};svg=svg.replace(/<!--q-->[\s\S]*?<!--\/q-->/g,"");
    svg.replace(/<rect([^>]*)\/>/g,(m,a)=>{const l3=/fill="var\(--l3\)"/.test(a);if(!l3&&!/fill="var\(--fill\)"/.test(a)||+(at(a,"fill-opacity")||1)<.55) return;const tr=at(a,"transform"),rt=tr&&/rotate\(([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\)/.exec(tr);
      out.push({t:"rect",x:+at(a,"x"),y:+at(a,"y"),w:+at(a,"width"),h:+at(a,"height"),rot:rt?[+rt[1],+rt[2],+rt[3]]:null,l3});});
    svg.replace(/<polygon([^>]*)\/>/g,(m,a)=>{if(!/fill="var\(--fill\)"/.test(a)) return;out.push({t:"poly",pts:at(a,"points").trim().split(/\s+/).map(q=>q.split(",").map(Number))});});
    svg.replace(/<circle([^>]*)\/>/g,(m,a)=>{if(/fill="none"/.test(a)&&/stroke="var\(--l3\)"/.test(a)){out.push({t:"ring",x:+at(a,"cx"),y:+at(a,"cy"),r:+at(a,"r")});return;}const l3=/fill="var\(--l3\)"/.test(a)||(/fill="url\(#figGear\)"/.test(a)&&+at(a,"r")<4);if(!l3&&!/fill="var\(--fill\)"/.test(a)) return;out.push({t:"circ",x:+at(a,"cx"),y:+at(a,"cy"),r:+at(a,"r"),l3});});return out;}
  // how far apart the hands are, in shoulder half-widths, by exercise (t: where in the rep): the width a coach sets for it
  function grip3of(name,o,t){const n=name.toLowerCase(),is=r=>r.test(n);if(o.grip3) return o.grip3;
    if(o.f==="pullup") return o.chin?1.05:is(/neutral/)?1.32:is(/wide/)?2.4:1.65;
    if(o.f==="pulldown") return is(/underhand/)?1.2:is(/neutral/)?.5:is(/single/)?1.15:o.iso?1.6:1.95;
    if(o.f==="bench") return is(/hex/)?.42:is(/close/)?1.1:is(/reverse/)?1.3:is(/tate/)?1:is(/jm/)?1.05:o.prop==="db"||o.prop==="kb"?lerp(1.25,2.05,t):1.9;   // dumbbells come together over the chest
    if(o.f==="pushup") return is(/diamond/)?.24:is(/close/)?.95:is(/archer/)?2.5:is(/wide/)?1.95:o.pike||o.hspu?1.4:is(/renegade/)?1.05:1.35;
    if(o.f==="deadlift") return o.sumo?.75:o.trap||is(/trap/)?1.5:1.34;
    if(o.f==="squat"&&o.rack==="goblet") return .3;
    if(o.f==="cablerow") return .5;if(o.towel) return .45;if(o.f==="plank"&&o.mode==="wheel") return .75;if(o.f==="legraise"&&o.mode==="dragon") return .8;if(o.f==="lyingext") return .85;if(o.f==="slam") return .44;if(o.f==="pallof") return .22;if(o.f==="standpress"&&o.mode==="svend") return .22;
    if(o.f==="crunch"&&/^(crunch|dcrunch|ball)$/.test(o.mode||"crunch")) return .78;if(o.f==="crunch"&&o.mode==="wdcrunch") return .5;if(o.f==="crunch"&&/^(situp|jack)$/.test(o.mode)) return 1.36;if(o.f==="bicycle") return .75;
    if(is(/pull-through/)) return .34;if(is(/rope pushdown/)) return lerp(.45,1.4,t);if(["carry","lunge","split","calf","curl","shrug","sidebend","pinch","stepup"].indexOf(o.f)>=0&&!is(/zercher|goblet|smith|barbell lunge/)) return 1.4;if(o.f==="curlseat"&&o.mode==="incline") return 1.6;if(o.f==="curlseat"&&o.mode==="conc") return .3;if(o.f==="hipmach") return 1.45;if(o.f==="legpress"&&o.mode==="seated") return 1.6;if(is(/rope overhead/)) return .35;if(o.f==="proneraise") return lerp(1.05,2.3,t);
    return null;}
  // the 3D view's pose is the flat figure's solved for the avatar's own arms and trunk (the drawing keeps its standard
  // body): the avatar's arms are shorter for its legs than the figure's, and with the figure's a deadlift's bar hung off
  // the floor and a curl's elbow swung out to reach the hand. The legs match already (the 3D scales by them)
  function pose3(name,s,bad){const ar=typeof AV3!=="undefined"&&AV3.armRatio&&AV3.armRatio();if(!ar) return pose3_(name,s,bad);
    const keep={ua:SEG.ua,fa:SEG.fa,torso:SEG.torso,ankle:SEG.ankle,ARM},lg=SEG.thigh+SEG.shin;SEG.fs=1;if(ar.ankle) SEG.ankle=ar.ankle*lg;SEG.ua=ar.ua*lg;SEG.fa=ar.fa*lg;SEG.torso=ar.torso*lg;ARM=SEG.fa+SEG.grip;
    try{return pose3_(name,s,bad);}finally{SEG.ua=keep.ua;SEG.fa=keep.fa;SEG.torso=keep.torso;SEG.ankle=keep.ankle;SEG.fs=.95;ARM=keep.ARM;}}
  // how a lifter stands: half the distance between the ankles (cm on the 180 cm figure) and the toes' turn out (degrees), by
  // family; a squat takes them a little wider than the hips so the hips go down between the knees, a pull from the floor
  // hip-width, a sumo pull wide. The knees go out over the toes. Two legs working as one only (a lunge keeps its rails)
  const STAND3={squat:[20,22],deadlift:[12.5,9],hinge:[13,7],row:[14,9],kbswing:[27,22],thruster:[20,20],slam:[29,28],ropes:[23,18],machsquat:[18,15],legpress:[17,12],hipthrust:[17,13],bench:[27,16],lyingext:[27,16],pullover:[24,14],
    curlseat:[16,9],pulldown:[17,9],mpress:[17,9],mdip:[17,9],mtri:[17,9],wrist:[15,6],rowsup:[14,8],curl:[12.5,9],ohp:[14,10],ohext:[14,9],upright:[12.5,9],frontraise:[12.5,9],shrug:[12.5,9],pushdown:[12.5,9],cablestand:[14,9],sissy:[13,8],calf:[11,5],crunch:[14,6],pinch:[12.5,9],roller:[12.5,9],gripper:[12.5,9],chintuck:[12.5,9],neck:[16,9],hipext:[10,0]};
  function stand3(name,o){if(/sumo/i.test(name)) return [40,38];if(o.f==="squat") return o.wedge||/heel/i.test(name)?[15,13]:/goblet|bodyweight|kettlebell|landmine/i.test(name)?[23,26]:/box/i.test(name)?[25,26]:[20,22];
    if(/belt squat/i.test(name)) return [23,22];if(/concentration/i.test(name)) return [26,24];if(/pull-through/i.test(name)) return [28,23];if(o.f==="hipthrust"||/bridge/i.test(name)) return [15,10];if(o.f==="ohp"&&/seated|machine|shoulder press|arnold|smith/i.test(name)) return [17,9];
    return STAND3[o.f]||[SEG.hip3||9.7,0];}
  // where the elbows point, for every movement with a rule for it, as a coach would say it: out to the side, up the trunk,
  // forward of it. What counts is the part square to the line from shoulder to hand, so one direction serves a whole rep:
  // pulling down or up overhand the elbows go out and down beside the body, underhand or neutral in front of it; pressing
  // overhead they stay under the hands, a little in front; in a fly or a reverse fly the soft elbow points away from the
  // hug; in a raise back, palms down; in a triceps or a biceps movement away from the forearm's fold
  const POLE3={lateral:[0,-.2,-1],cablefly:[.8,-.3,-.8],machfly:[.8,-.3,-.8],lyingfly:[.8,-.3,-.8],revfly:[.8,-.2,-.8],pullover:[1,-.4,-.35],frontraise:[1,-.4,-.5],proneraise:[1,-.3,-.4],ytw:[1,-.3,-.4],
    lyingext:[.12,-1,.4],ohext:[.25,.2,1],ohcurl:[.1,-1,-.1],pushdown:[.12,-.2,-1],kickback:[.1,.2,-1],curl:[.12,-.3,-1],upright:[1,.55,-.1],pullapart:[.8,-.3,-.8],thruster:[.5,-1,.6],mpress:null};
  function pole3(name,o,gt,g){if(o.f==="pullup"||o.f==="pulldown") return gt==="over"&&g>1.3?[1,-.35,.25]:gt==="under"?[.1,-1,.55]:[.3,-1,.55];
    if(o.f==="bench") return /reverse/i.test(name)?[.05,-1,-.5]:/close|hex|jm/i.test(name)?[.4,-1,-1]:/tate/i.test(name)?[1,-.1,-.6]:[1,-.55,-1];
    if(o.rack==="goblet") return [.3,-1,.1];if(o.rack==="landmine") return [.75,-1,.25];if(o.hspu) return [1,0,.75];if(o.rings&&o.f==="pushup") return [.6,-1,-.5];if(o.renegade) return [.45,-1,-1];
    if(o.f==="ohp") return o.btn||o.bradford?[1,-1,0]:g>1.5?[.9,-1,.5]:[.5,-1,.6];
    if(o.f==="curl"&&!o.drag&&!o.bayes) return [.12,-1,-.35];if(o.f==="kbswing"&&o.mode&&o.mode!=="swing") return o.mode==="highpull"?[1,-.1,-.7]:[.35,-1,.1];
    if(o.f==="mpress"&&o.mode==="shoulder") return [1.6,-1,.25];if(o.f==="machfly"&&(o.mode||"deck")==="deck") return [0,-1,0];if(o.f==="chop"||o.f==="twist") return [.5,-1,-.1];if(o.f==="standpress") return o.mode==="landmine"?[.35,-1,-.2]:o.mode==="svend"?[.6,-1,0]:[1,-.7,-.6];
    if(o.f==="muscleup") return [.35,0,0,1];if(o.f==="windmill") return [1,-1,-.3];if(o.f==="machsquat"&&o.mode==="belt") return [.35,-1,-.4];
    if(o.f==="curlseat") return o.mode==="incline"?[.1,-.3,-1]:[.05,-1,.1];
    if(o.f==="cablestand") return o.mode==="face"?[1,-.1,-.25]:/raise/i.test(name)?[1,-.4,-.4]:[.5,-.45,-1];
    if(o.f==="row"||o.f==="cablerow"||o.f==="rowsup"||o.f==="invrow") return o.mode==="rear"||o.mode==="high"?[1,-.4,-.8]:[.5,-.45,-1];
    if(o.f==="crunch"&&/^(crunch|dcrunch|ball)$/.test(o.mode||"crunch")||o.f==="bicycle") return [1,.35,.35];
    return POLE3[o.f]||null;}
  // lying on the floor (the body is set down on its own back or chest)
  const LIE3=o=>{const m=o.mode;return (o.f==="crunch"&&(!m||/^(crunch|situp|jack|rev)$/.test(m)))||o.f==="bicycle"||(o.f==="legraise"&&(!m||/^(lying|flutter|hollow|hraise)$/.test(m)))||(o.f==="hipthrust"&&/bridge/.test(m||""))||o.f==="bridgecurl"||(o.f==="sidebend"&&m==="heel")||(o.f==="plank"&&m==="deadbug")||(o.f==="hipext"&&m==="superman")||o.f==="ytw"||o.f==="sidelie"||(o.f==="bench"&&!!o.floor)||(o.f==="twist"&&m!=="machine");};
  const SWAP3={};   // per exercise (and fault): whether its figure faces the other way (see the side swap in pose3_)
  function pose3_(name,s,bad){const o=OF[name];if(!o) return null;const F=FAM[o.f],p=still()?{t:1,ph:1}:phase(o.tempo||F.tempo,s,F.wave),j=F.pose(p.t,p.ph,!!bad,o),J={leg:SEG.thigh+SEG.shin+SEG.ankle,leg2:SEG.thigh+SEG.shin};
    const sw=18.5*BK.s*(BK.sh||1),hw=8.8*BK.s*BK.hips,gt=gripType(name,o);const gob=o.rack==="goblet",two1=(o.f==="pullover"&&o.mode==="db")||(o.f==="ohext"&&!o.mode);   // one weight held in both hands, the hands together
    const mine=o.rack==="landmine"||(o.f==="standpress"&&o.mode==="landmine"),tbar=o.f==="row"&&o.mode==="tbar";
    let g=grip3of(name,o,p.t)||(mine?.3:two1?.2:o.rack==="front"?1.25:o.rack==="zercher"?1.05:GRIP3[o.f])||1.15,backBar=false;if(o.f==="kbswing"&&o.mode&&o.mode!=="swing"&&j.H) g=lerp(.3,1.3,smooth01((j.H.y+12-j.Wr.y)/42));   // a front rack: hands just outside the shoulders
    REC=[];let sc;try{sc=F.scene(j,p.t,p.ph,!!bad,o);}finally{var rec=REC;REC=null;}
    // a figure drawn from a tipped viewpoint (the fire hydrant, seen from behind and above) has its world upright: the
    // 3D body takes that, with the floor level (the drawing's equipment, if any, is still read from the drawn scene)
    if(F.world){const w=F.world(p.t,!!bad);Object.keys(w).forEach(k=>{j[k]=w[k];});}
    const top=j.v3&&isTop(j,o),props=[],dist2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),hands=[];   // hands: {q (on the page), at (3D grip point), sd, fa (forearm direction)}
    const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],vn=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    // the handle's line across the palm: across the forearm, along the body's left-right (over, under) or forward (neutral)
    // (in a raise to the side or a fly the thumbs keep one way the whole rep: forward in a standing raise, toward the head
    // in a fly; a pull-apart's hands turn with the arms, palms down. Taken from the page's own axes they changed over
    // partway and the dumbbell spun in the hand)
    const upT=()=>vn(vsub(J.sh,J.hip)),hax3=o.f==="lateral"&&!top?()=>[0,0,1]:["cablefly","machfly","lyingfly","revfly"].indexOf(o.f)>=0||(o.f==="lateral"&&top)?upT:o.f==="ohcurl"?()=>[0,0,-1]:o.f==="proneraise"?fa=>[0,fa[2],-fa[1]]:o.f==="pullapart"?fa=>{const u=upT();return [fa[1]*u[2]-fa[2]*u[1],fa[2]*u[0]-fa[0]*u[2],fa[0]*u[1]-fa[1]*u[0]];}:null;
    const handleAx=fa=>{if(hax3){const a=hax3(fa),v=vsub(a,fa.map(x=>x*dt(a,fa)));if(Math.hypot(...v)>.2) return vn(v);}const pick=gt==="neutral"?[0,0,1]:[1,0,0],alt=gt==="neutral"?[0,1,0]:[0,0,1];if(gt==="neutral"&&Math.hypot(fa[1],fa[2])>.35) return vn([0,fa[2],-fa[1]]);let v=vsub(pick,fa.map(x=>x*dt(pick,fa)));if(Math.hypot(...v)<.35) v=vsub(alt,fa.map(x=>x*dt(alt,fa)));return vn(v);};
    // a grip that turns through the rep, in degrees from thumb up (-80 palms up or toward you, 40 palms down or forward): an
    // Arnold press turns out as it goes up; a Zottman curl goes up palms up, turns at the top and comes down palms down
    const rollOf=()=>{if(o.arnold) return lerp(-80,42,smooth01(p.t*1.25));if(/zottman/i.test(name)){const T=o.tempo||F.tempo,c=((s%(T[0]+T[1]+T[2]+T[3]))+(T[0]+T[1]+T[2]+T[3]))%(T[0]+T[1]+T[2]+T[3]),a=smooth01((c-T[0])/T[1]),b=smooth01((c-T[0]-T[1]-T[2])/T[3]);return lerp(-80,60,a-b);}return null;},roll3=rollOf();
    const rollAx=(fa,sd,r)=>{const e=sd==="L"?1:-1,l=Math.hypot(fa[1],fa[2])||1,t0=[0,fa[2]/l,-fa[1]/l],c=Math.cos(r*R),sn=Math.sin(-r*R),q=[e*sn,t0[1]*c,t0[2]*c];return vn(vsub(q,fa.map(x=>x*dt(q,fa))));};
    // how a kettlebell is held: which way the thumb points along the handle (ax) and which way the bell lies from it (dn).
    // Hanging, the thumbs point in (or forward, in a neutral grip) and the bell swings below the hand; racked, the palm
    // faces the body's middle, the thumb back at the chest and the bell on the outside of the forearm; overhead the palm
    // faces forward and the bell lies on the back of the forearm. On its way up it goes round the outside of the hand
    const kbHold=(fa,at,dn,sd)=>{const e=sd==="R"?-1:1,f=Array.isArray(J.f)?J.f:[0,0,1],u=vn(vsub(J.sh,J.hip)),X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=vn(X(u,f)),sq=v=>vsub(v,fa.map(x=>x*dt(v,fa)));
      const w=smooth01((fa[1]-.05)/.6),rk=smooth01((u[1]-.5)/.3)*(1-smooth01((at[1]-J.sh[1]-6)/26)),med=sq(l.map(x=>-e*x)),bk=sq(f.map(x=>-x));
      const T0=gt==="neutral"?handleAx(fa):gt==="under"?med.map(x=>-x):med,T1=med.map((x,k)=>x*(1-rk)+(bk[k]+med[k]*.25)*rk),T=vn(T0.map((x,k)=>x*(1-w)+T1[k]*w));
      const pn=X(fa,T).map(x=>x*e),bd=pn.map((x,k)=>-x*.94-fa[k]*.34),ow=1.2*w*(1-w);let d=dn.map((x,k)=>x*(1-w)+bd[k]*w+l[k]*e*ow);d=vn(vsub(d,T.map(x=>x*dt(d,T))));return {ax:T,dn:d};};
    let P3,lat=null,rollE=null;
    if(j.v3){// a direction (dir) and a point (c) from the figure's frame; a top view turns its viewer's axis up
      const off=topOff(o),dir=top?q=>[q.x,q.z,-q.y]:q=>[q.x,q.y,q.z],c=q=>{const v=dir(q);if(top) v[1]+=off;return v;};
      P3=(q,z)=>top?[q.x,off-12,q.y]:[q.x,-q.y,z||0];
      J.hip=c(j.Hc);J.sh=c(j.Sc);J.f=dir(j.f);if(j.pf) J.pf=dir(j.pf);   // pf: where the pelvis faces, when the chest has turned from it
      if(j.ctrl3) J.ctrl=c(j.ctrl3);
      // the feet point along legf (from above) or, standing, along the body's front made level
      const fw=j.legf||j.f,lf=j.toe3?vn(dir(j.toe3)):vn(top?dir(j.legf||{x:0,y:-1,z:0}):[fw.x,0,fw.z]);
      [["L",1],["R",0]].forEach(([sd,i])=>{const S=(j.sa||j.sh)[i],E=j.el&&j.el[i]?j.el[i]:{x:S.x,y:S.y-SEG.ua,z:S.z},W=j.wr&&j.wr[i]?j.wr[i]:{x:S.x,y:S.y-SEG.ua-ARM,z:S.z+2},wr={x:E.x+(W.x-E.x)*SEG.fa/ARM,y:E.y+(W.y-E.y)*SEG.fa/ARM,z:E.z+(W.z-E.z)*SEG.fa/ARM};
        const A=j.an[i],a3=c(A);J[sd]={sh:c(S),el:c(E),wr:j.palmF?c(W):c(wr),flat:j.palmF?{F:vn([dir(j.u)[0],0,dir(j.u)[2]]),N:[0,-1,0]}:j.thumbUp?(()=>{const F=vn(dir(vs(W,E))),u=dir(j.u),d=vsub(u,F.map(x=>x*dt(u,F)));return {F,N:vn(d),free:1,edge:1};})():null,fore:j.fore3===i?1:0,leg:{an:a3,toe:a3.map((v,k)=>v+(j.toes3&&j.toes3[i]?vn(dir(j.toes3[i])):lf)[k]*15),kn:j.kn&&j.kn[i]?c(j.kn[i]):null,tk:j.tks3?j.tks3[i]:j.tk3!=null?j.tk3:undefined}};
        hands.push({q:PJ(W),at:c(W),sd,fa:vn(vsub(c(W),c(E)))});});
      // a standing figure facing the other way (the bent-over rear-delt fly, seen from above with the head up the page):
      // its left side is then toward −x, so the sides swap (the figure's left leg and arm were set toward +x, mirrored
      // against the body, and the knees came in across)
      // (decided once for the exercise, at the start of the rep, by the left ankle lying well over on the right of the
      // hip (6 cm: a curtsy's hips start shifted over the left foot, 2 cm past it, and its sides were swapped), and kept: decided
      // afresh each frame, a foot stepping across (a curtsy lunge, a side step) or the hips pushed out (a windmill)
      // swapped both sides for part of the rep, the arms and legs jumping across the body)
      // The arms are judged apart from the legs, by the left elbow's side (1 swap, 0 keep, −1 within 6 cm of the middle:
      // as the legs): a figure seen from above with its head up the page has mirrored legs but its arms already on their
      // sides, and swapping them with the legs crossed both arms over the body (a rear-delt fly's hands reached for the
      // far side's dumbbell)
      // A body that is not upright (on all fours, lying, bent level) takes its left from the trunk (head way crossed with
      // the chest's), the left limb against the right: its toes can point back (kneeling), and the left taken from them
      // crossed a fire hydrant's arms under it
      {const fw=[lf[0],0,lf[2]],lft=[fw[2],0,-fw[0]],a=J.L.leg.an,h=J.hip,lat=p=>(p[0]-h[0])*lft[0]+(p[2]-h[2])*lft[2];let ok=Math.hypot(fw[0],fw[2])>.7,raw=ok&&lat(a)<-6,ea=lat(J.L.el),rawA=!ok?0:ea<-6?1:ea>6?0:-1;
       const ut=vn(vsub(J.sh,J.hip)),fv=Array.isArray(J.f)?J.f:null;
       if(ut[1]<.7&&fv){const lt=[ut[1]*fv[2]-ut[2]*fv[1],ut[2]*fv[0]-ut[0]*fv[2],ut[0]*fv[1]-ut[1]*fv[0]],ll=Math.hypot(...lt);
         if(ll>.5){const lat3=p=>((p[0]-h[0])*lt[0]+(p[1]-h[1])*lt[1]+(p[2]-h[2])*lt[2])/ll,dl=lat3(a)-lat3(J.R.leg.an),de=lat3(J.L.el)-lat3(J.R.el);ok=true;raw=dl<-8;rawA=de<-8?1:de>8?0:-1;}}
       J.rawSwap=raw;J.rawArm=rawA;
       const key=name+"|"+(bad?1:0);let sw=SWAP3[key],swA=SWAP3[key+"|a"];if(sw===undefined){if(SWAP3.busy){sw=raw;swA=rawA;}else{SWAP3.busy=true;try{const P0=pose3_(name,0,bad);sw=!!(P0&&P0.J&&P0.J.rawSwap);swA=P0&&P0.J&&P0.J.rawArm!==undefined?P0.J.rawArm:-1;}finally{SWAP3.busy=false;}SWAP3[key]=sw;SWAP3[key+"|a"]=swA;}}
       const swArm=swA===-1?sw:!!swA;
       if(swArm){const t=J.L;J.L=J.R;J.R=t;hands.forEach(h=>{h.sd=h.sd==="L"?"R":"L";});}
       if(sw!==swArm){const t=J.L.leg;J.L=Object.assign({},J.L,{leg:J.R.leg});J.R=Object.assign({},J.R,{leg:t});}}
      // the hip machine's knee pads (drawn in the accent colour): a pad against the outside of each knee (abduction) or
      // the inside (adduction), on a post down to the pivot by the seat, moving with the knees
      if(o.f==="hipmach") [0,1].forEach(i=>{const K=c(j.kn[i]),sg=i?1:-1,o2=(FW.th.f(0)+1.2)*BK.thigh*BK.s+4,x=K[0]+sg*(j.add?-o2:o2);
        props.push({k:"obox",c:[x,K[1],K[2]-7],u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[2.5,8,7],col:"plate"},{k:"cyl",a:[x,K[1]-8,K[2]-7],b:[x,2,K[2]-7],r:1.5,col:"bar"});});
      // the halo's kettlebell (drawn as a plain circle): held upside down by the horns, the bell above the hands
      if(o.f==="halo"&&hands.length===2){const m=hands[0].at.map((v,k)=>(v+hands[1].at[k])/2),ax=vn(vsub(hands[0].at,hands[1].at));
        props.push({k:"cyl",a:m.map((v,k)=>v-ax[k]*6.5),b:m.map((v,k)=>v+ax[k]*6.5),r:1.3,col:"bar",grp:"hB",grip:1,mode:"neutral",side:"B"},{k:"sph",c:F.tip(p.t).map((a,k)=>m[k]+12*a),r:10,col:"plate",grp:"hB"});}}
    else{const P=(q,x)=>[x,-q.y,q.x],St=j.St||j.S,dx=St.x-j.H.x,dy=St.y-j.H.y,l=Math.hypot(dx,dy)||1;P3=(q,x)=>P(q,x||0);
      // a barbell on the upper back (a good morning, a back squat) is held wide, whatever the family's usual grip (a good
      // morning in every frame: bent over, its drawn bar can sit too far from the shoulders to be read as on the back)
      if(o.gm||rec.some(r=>(r.t==="backbar"||r.t==="bar"||(r.t==="disc"&&r.r>=14))&&dist2(r.w||r.c,St)<16&&(r.w||r.c).x<St.x-2&&o.f!=="ohp")){ g=o.gm?2.05:1.85;backBar=true; }   // bent over (a good morning) the hands need a little more room   // behind the shoulders only (a front rack is not on the back)
      J.hip=P(j.H,0);J.sh=P(St,0);if(j.St&&j.S) J.armS=P(j.S,0);else if(j.Sa) J.armS=P(j.Sa,0);J.f=[0,-dx/l,-dy/l];   // the trunk's front: square to it, toward the face
      // a curling trunk: the curve's control point (ctrl, or curve: how far it bows toward the back), as the flat body draws it
      const u2={x:Math.sin(j.tb*R),y:-Math.cos(j.tb*R)},ct=j.ctrl||(j.curve?{x:(j.H.x+St.x)/2+u2.y*j.curve,y:(j.H.y+St.y)/2-u2.x*j.curve}:null);if(ct) J.ctrl=P(ct,0);
      const mix2=(a,b,f)=>({x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f)}),wrist=(E,W,hd,flat)=>flat?W:hd!=null?{x:W.x-SEG.grip*Math.cos(hd),y:W.y-SEG.grip*Math.sin(hd)}:{x:E.x+(W.x-E.x)*SEG.fa/ARM,y:E.y+(W.y-E.y)*SEG.fa/ARM};
      // a flat hand (palm: its angle on the page): the fingers along it, the palm toward what it rests on
      const flatDir=(a,w)=>a==null?null:Object.assign({F:[0,-Math.sin(a),Math.cos(a)],N:Math.cos(a)<-.01?[0,Math.cos(a),Math.sin(a)]:[0,-Math.cos(a),-Math.sin(a)]},w!=null?{w,free:1}:null);
      const arm=(E,W,hd,flat,sd,pa,pw=j.palmW)=>({el:P(E,sd*sw*lerp(1,g,.7)),wr:P(flat&&pw!=null&&pw<1?mix2(wrist(E,W,hd,0),W,pw):wrist(E,W,hd,flat),sd*sw*g),flat:!flat?null:j.swiv?{F:[sd*Math.sin(pa),0,Math.cos(pa)],N:[0,-1,0],...(pw!=null?{w:pw,free:1}:{})}:flatDir(pa,pw)});
      const st3=!j.K2&&stand3(name,o),sx3=st3?st3[0]*BK.s*(st3[0]>10?1:BK.hips):hw*1.1,to3=st3?st3[1]*R:0;
      // (tk: the toes stay flat on the floor, the heel lifted from it)
      // the knee, seen from the front: on the line from hip to ankle, and out from it the toes' way by as much as it is bent
      // (set straight over the ankle, a wide stance's straight knee stood out to the side of the leg and the hip turned 70°)
      const kneeX=(A,K)=>{const dy=j.H.y-A.y,f=Math.abs(dy)>5?Math.max(0,Math.min(1,(K.y-A.y)/dy)):.5,fw=K.x-(A.x+(j.H.x-A.x)*f);return lerp(sx3,hw,f)+Math.max(0,fw)*Math.tan(to3);};
      const foot=(A,toe,sd,K)=>{const T=toe||{x:A.x+15,y:A.y},dx=T.x-A.x,c=Math.cos(to3);return {an:P(A,sd*sx3),toe:P({x:A.x+dx*c,y:T.y},sd*(sx3+Math.abs(dx)*Math.sin(to3))),kn:K?P(K,sd*kneeX(A,K)):null,tk:toe&&!j.noTuck&&T.x>A.x&&-T.y<11&&-A.y<24&&T.y-A.y>1?0:undefined};};
      const near={...arm(j.E,j.Wr,j.hd,j.palm!==undefined,1,j.palm,j.palmN!=null?j.palmN:j.palmW),leg:foot(j.A||j.Ak,j.A?null:j.toe,1,j.K)};
      const far=sd=>({...(j.E2?arm(j.E2,j.Wr2,j.hd2,j.palm2!==undefined,sd,j.palm2):arm(j.E,j.Wr,j.hd,j.palm!==undefined,sd,j.palm)),leg:j.K2?Object.assign(foot(j.A2,j.toe23||j.toe2,sd,j.K2),j.ball2!=null?{tk:j.ball2}:{}):foot(j.A||j.Ak,j.A?null:j.toe,sd,j.K)});
      J.L=near;J.R=far(-1);J.nk=j.nk||0;J.side=1;if(j.fore) J.L.fore=J.R.fore=1;if(j.lift3) J.L.flat=Object.assign({},J.L.flat,{free:1,land:1});if(j.tkN!=null){J.L.leg.tk=j.tkN;J.R.leg.tk=j.tkF;}else if(F.tk){const h=F.tk(o);if(h!=null){J.L.leg.tk=h;if(!j.A2) J.R.leg.tk=h;}}
      // a trunk rolled about its own length (a get-up's lean onto the hand): the near shoulder comes up and forward, its arm
      // with it, the far one down and back, and the chest faces the far side
      if(j.roll){const u=vn(vsub(J.sh,J.hip)),f=J.f,q=a=>{const c=Math.cos(a*R),s=Math.sin(a*R);return {l:[c,f[1]*s,f[2]*s],f:[-s,f[1]*c,f[2]*c]};},Q=q(j.roll),e=Q.l.map((v,k)=>(v-(k?0:1))*sw),add=v=>v.map((x,k)=>x+e[k]);
        J.f=Q.f;J.pf=q(j.rollP).f;rollE=e;J.L=Object.assign({},J.L,{sh:J.sh.map((v,k)=>v+Q.l[k]*sw),el:add(J.L.el),wr:add(J.L.wr)});const sR=J.sh.map((v,k)=>v-Q.l[k]*sw),w=J.R.wr;J.R=Object.assign({},J.R,{sh:sR,el:[(sR[0]+w[0])/2-4,J.R.el[1],J.R.el[2]]});}
      // a shoulder tap's hand crosses under the chest to the front of the other shoulder (the side view draws it at its own
      // shoulder, closer than the arm folds, and the elbow chattered at its fold limit); the elbow points out and down,
      // turning there from the side view's as the hand lifts (switched at the lift, it jumped 18 cm)
      if(j.tapLift){const L=j.tapLift,W=P(j.Wr,lerp(sw*g,-sw*.62,L)).map((v,k)=>v+J.f[k]*6.5*L),S=P(St,sw),E=ik3(v3(...S),v3(...W),SEG.ua,ARM,v3(1,-1,0)),e0=J.L.el,u=Math.min(1,L/.35),k=u*u*(3-2*u),k2=smooth01((L-.12)/.8);J.L=Object.assign({},J.L,{el:[lerp(e0[0],E.x,k),lerp(e0[1],E.y,k),lerp(e0[2],E.z,k)],wr:W,flat:{F:vn([lerp(0,-.75,k2)-.001,lerp(0,.5,k2),lerp(1,.35,k2)]),N:[-Math.sin(Math.PI*.85*k2),-Math.cos(Math.PI*.85*k2),0],free:1}});}
      // the oblique crunch's knees dropped to one side (the side view shows them folded flat): in 3D the legs are bent as
      // they really are, the thighs 50° up from the floor and the knees at 90°, rolled 60° to the person's left
      if(o.f==="bicycle"&&o.mode==="oblique"){const hy=J.hip[1],hz=J.hip[2],c=Math.cos(50*R),sn=Math.sin(50*R),roll=q=>{const x=q[0],y=q[1]-hy,a=56*R;return [x*Math.cos(a)+y*Math.sin(a),hy-x*Math.sin(a)+y*Math.cos(a),q[2]];};
        [J.L,J.R].forEach((Lg,i)=>{const hx=(i?-1:1)*5,K=[hx,hy+SEG.thigh*sn,hz+SEG.thigh*c],A=[hx,K[1]-SEG.shin*c,K[2]+SEG.shin*sn];Lg.leg=Object.assign({},Lg.leg,{kn:roll(K),an:roll(A),toe:roll([A[0],A[1]-2,A[2]+14])});});}J.sw=sw;J.backBar=backBar;   // backBar: a bar resting on the upper back (its contact is the point)   // a side view: its widths across the body are set from the figure's shoulders (sw)
      if(!j.E2&&ONE3.test(name)){const Sf={x:St.x,y:St.y};J.R={el:P({x:Sf.x+1,y:Sf.y+SEG.ua*.99},-sw*1.2),wr:P({x:Sf.x+4,y:Sf.y+(SEG.ua+SEG.fa)*.985},-sw*1.42),flat:null,leg:J.R.leg};}
      // an archer push-up: the body goes down toward one hand, over it at the bottom, the other arm straight out to its side
      if(/archer/i.test(name)){const u=smooth01(p.t),X=17*BK.s*u,mvx=(q,d)=>q&&[q[0]+d,q[1],q[2]];J.sh=mvx(J.sh,X);J.hip=mvx(J.hip,X*.55);
        J.L=Object.assign({},J.L,{sh:mvx([sw,J.sh[1],J.sh[2]],X),el:mvx(J.L.el,X*.5)});J.R=Object.assign({},J.R,{sh:mvx([-sw,J.sh[1],J.sh[2]],X)});const a=J.R.sh,b=J.R.wr;J.R.el=J.R.el.map((v,k)=>lerp(v,(a[k]+b[k])/2+(k===1?2:0),u));}
      // a cross-body curl brings the weight up across the body to the other side of the chest
      if(/cross-body/i.test(name)){const u=smooth01(p.t),w=J.L.wr;J.L=Object.assign({},J.L,{wr:[lerp(w[0],-sw*.15,u),w[1],w[2]+2*Math.sin(Math.PI*u)]});}
      // a racked kettlebell's hand comes in toward the breastbone, the elbow against the ribs
      let gk=1;if((o.f==="kbswing"&&/clean/.test(o.mode||""))||(o.f==="ohp"&&o.prop==="kb")){gk=1-.25*smooth01(1.15-Math.hypot(j.Wr.x-St.x-(o.f==="ohp"?13:17)*BK.s,j.Wr.y-St.y-(o.f==="ohp"?3:6)*BK.s)/(24*BK.s));(ONE3.test(name)?["L"]:["L","R"]).forEach(sd=>{const w=J[sd].wr;J[sd]=Object.assign({},J[sd],{wr:[w[0]*gk,w[1],w[2]]});});}
      const fa=(E,W)=>vn(vsub(P(W,0),P(E,0)));hands.push({q:j.Wr,at:P(j.Wr,/cross-body/i.test(name)?lerp(sw*g,-sw*.15,smooth01(p.t)):sw*g*gk).map((v,k)=>v+(rollE?rollE[k]:0)),sd:"L",fa:fa(j.E,j.Wr)});if(j.E2||!ONE3.test(name)) hands.push({q:j.E2?j.Wr2:j.Wr,at:P(j.E2?j.Wr2:j.Wr,-sw*g*gk),sd:"R",fa:j.E2?fa(j.E2,j.Wr2):fa(j.E,j.Wr)});lat=true;}
    J.L.grip=J.R.grip=gt;J.lie=LIE3(o)?1:0;
    if(o.f==="proneraise"){J.L.sh=[sw,J.sh[1],J.sh[2]];J.R.sh=[-sw,J.sh[1],J.sh[2]];}
    if(o.f==="standpress"&&o.mode==="svend") [["L",1],["R",-1]].forEach(([sd,e])=>{const w=J[sd].wr;J[sd]=Object.assign({},J[sd],{wr:[e*4.2,w[1],w[2]],flat:{F:[0,0,1],N:[-e,0,0],free:1}});});
    // battle ropes: each rope waves from its hand to the anchor post (drawn as a plain path), the two half a wave apart;
    // in 3D each runs from its hand in to the post at the body's middle
    if(o.f==="ropes"&&lat&&hands.length){const A=FAM.ropes.ANC,amp=10*BK.s;hands.forEach((h,i)=>{const W=h.q,phs=Math.PI*p.t+(i?Math.PI:0);let prev=h.at;
      for(let q=1;q<=18;q++){const u=q/18,pt=P3({x:lerp(W.x,A.x,u),y:lerp(W.y,A.y,u)+amp*Math.sin(u*Math.PI*3+phs)*(1-u)},h.at[0]*(1-u));props.push({k:"cyl",a:prev,b:pt,r:1.6,col:"bar"});prev=pt;}});}
    // the bar both hands hold: straight across; for a neutral grip a bar with two parallel handles; for a trap bar its
    // hexagonal frame round the lifter, a handle each side, the plates on short sleeves outside it
    const gripBar=(y,z,half,pl,fx)=>{if(gt!=="neutral"||hands.length<2) return bar3(y,z,half,pl,fx);
      const x=sw*g,hd=(sd,l)=>{const h=hands.find(q=>q.sd===sd),X=h?h.at[0]:0;return {k:"cyl",a:[X,y,z-l],b:[X,y,z+l],r:1.6,col:"bar",grp:"bb",grip:1,fixed:!!fx,mode:"neutral",side:sd};};
      if(/trap-bar/i.test(name)){const D=30,X2=46,rod=(a,b,r)=>({k:"cyl",a,b,r:r||1.6,col:"bar",grp:"bb"}),out=[hd("L",D),hd("R",D)];
        [-1,1].forEach(e=>{out.push(rod([-x,y,z+e*D],[x,y,z+e*D]));[-1,1].forEach(q=>out.push(rod([q*x,y,z+e*D],[q*X2,y,z])));out.push(rod([e*X2,y,z],[e*82,y,z],2),{k:"cyl",a:[e*54,y,z],b:[e*62,y,z],r:pl||22,col:"plate",grp:"bb"});});return out;}
      return bar3(y,z,half,pl,fx).map((q,i)=>i?q:Object.assign(q,{grip:0})).concat([hd("L",7),hd("R",7)]);};
    // the hands a drawn point belongs to (within 12 cm of their grip on the page): both when the far arm mirrors the near one
    const atHands=q=>(o.f==="row1"?hands.slice(0,1):hands).filter(h=>dist2(h.q,q)<12);   // (a one-arm row's weight is the working hand's alone, though the drawing has the other hand on the bench beside it)
    const depth=(w,h)=>w<=8&&h<=8?6:w>h?28:h>w&&w<=8?6:28;
    // gymnastic rings in the drawing: their straps are drawn again per hand
    const rg=shapes2(sc.back+sc.front).find(x=>x.t==="ring"&&atHands({x:x.x,y:x.y+x.r}).length),ringAt=rg?{x:rg.x,y:rg.y}:null,sh0r=rg?rg.r:0;let strapTop=null;
    rec.forEach(r=>{const q=r.w||r.c;
      if((r.t==="disc"&&r.r>=11)||r.t==="bar"||r.t==="backbar"||r.t==="curlbar"){const pc=r.c||r.w,pr=r.r||({bar:22,backbar:19,curlbar:14})[r.t],onSeg=l=>{const L2=Math.pow(dist2(l.a,l.b),2)||1,t=Math.max(0,Math.min(1,((pc.x-l.a.x)*(l.b.x-l.a.x)+(pc.y-l.a.y)*(l.b.y-l.a.y))/L2));return Math.hypot(pc.x-(l.a.x+(l.b.x-l.a.x)*t),pc.y-(l.a.y+(l.b.y-l.a.y)*t))<3;},lm=rec.find(l=>l.t==="line"&&l.w>=3&&onSeg(l));
        if(lm){const far=dist2(lm.a,pc)>dist2(lm.b,pc)?lm.a:lm.b,d=vn(vsub(P3(pc,0),P3(far,0))),c=P3(pc,0);props.push({k:"cyl",a:c.map((v,k)=>v-d[k]*2.5),b:c.map((v,k)=>v+d[k]*2.5),r:pr,col:"plate"});return;}}
      // a landmine (the Meadows row): the flat figure shows only the plate, the bar running toward the viewer; in 3D the bar
      // runs from the working hand out to its side and down to an anchor on the floor, the plate at the hand's end, held
      // a few centimetres down the sleeve from the hand, which holds its end alone (read as a crosswise barbell at the
      // plate, the other hand, on its knee, took hold of it)
      if(r.t==="disc"&&r.r>=14&&o.mode==="meadows"){const hs=atHands(q),h=hs[0]||{at:P3(q,0),sd:"M"},H=h.at,sg=Math.sign(H[0])||1,A=[H[0]+sg*170,4,H[2]],d=vn(vsub(H,A)),E1=H.map((v,k)=>v+d[k]*7);
        props.push({k:"cyl",a:A,b:E1,r:1.6,col:"bar",grp:"lm",grip:1,side:h.sd},{k:"cyl",a:H.map((v,k)=>v-d[k]*9),b:H.map((v,k)=>v-d[k]*6),r:r.r*.9,col:"plate",grp:"lm"});return;}
      if(r.t==="bar"||r.t==="backbar"||r.t==="curlbar"||(r.t==="disc"&&(r.r>=14||/jm press/i.test(name)))){const P0=P3(q,0);props.push(...gripBar(P0[1],P0[2],r.t==="curlbar"?62:110,r.t==="curlbar"?14:22,o.f==="pullup"||o.f==="muscleup"));if(o.rack==="zercher"){props.forEach(q=>{if(q.grp==="bb") q.grip=0;});J.crook=1;}return;}
      const hs=q?atHands(q):[];
      if(r.t==="db"||r.t==="dbAx"||r.t==="handle"||r.t==="kb"){let H2=hs.length?hs:[{at:P3(q,0),fa:[0,-1,0],sd:"M"}];
        // (a cable fly's hands each hold their own cable's handle, crossed or not: taken as one handle where they crossed,
        // a rear-delt fly's hand moved 10 cm in a frame as the shared handle let go)
        if(r.t!=="db"&&r.t!=="dbAx"&&o.f!=="cablefly"&&H2.length===2&&Math.hypot(...vsub(H2[0].at,H2[1].at))<14) H2=[{at:H2[0].at.map((v,k)=>(v+H2[1].at[k])/2),fa:vn(H2[0].fa.map((v,k)=>v+H2[1].fa[k])),sd:"B"}];
        // a goblet: the weight upright against the upper chest, a hand on each side of the dumbbell's upper head or on each
        // horn of the kettlebell, the palms facing, the forearms under it
        if(gob&&hands.length===2){const c=hands[0].at.map((v,k)=>(v+hands[1].at[k])/2),kb=r.t==="kb",hx=kb?5.6:6,at=d=>[c[0],c[1]+d,c[2]],grp="hB";
          hands.forEach(h=>{const X=Math.sign(h.at[0])*hx;props.push({k:"cyl",a:[X,c[1]-3.8,c[2]+3.2],b:[X,c[1]+3.8,c[2]-3.2],r:1.3,col:"bar",grp,grip:1,mode:"neutral",side:h.sd,hid:1});if(kb) props.push({k:"cyl",a:[X,c[1]-6,c[2]],b:[X,c[1]+4.5,c[2]],r:1.3,col:"bar",grp});});
          if(kb) props.push({k:"cyl",a:[-hx,c[1]+4.5,c[2]],b:[hx,c[1]+4.5,c[2]],r:1.3,col:"bar",grp},{k:"sph",c:at(-13.5),r:10,col:"plate",grp});
          else props.push({k:"cyl",a:at(2.5),b:at(-2.5),r:7,col:"plate",grp},{k:"cyl",a:at(-2.5),b:at(-14),r:1.6,col:"bar",grp},{k:"cyl",a:at(-14),b:at(-19),r:7,col:"plate",grp});return;}
        // one dumbbell in both hands: the palms round a short grip, the dumbbell hanging below them by its upper head
        if(two1&&(r.t==="db"||r.t==="dbAx")&&H2.length===2){const c=H2[0].at.map((v,k)=>(v+H2[1].at[k])/2),ax=handleAx(vn(H2[0].fa.map((v,k)=>v+H2[1].fa[k]))),dn=[0,-1,0],at=d=>c.map((v,k)=>v+dn[k]*d),grp="hB";
          props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*4.5),b:c.map((v,k)=>v+ax[k]*4.5),r:1.6,col:"bar",grp,grip:1,mode:gt,side:"B"},{k:"cyl",a:at(2.5),b:at(7.5),r:7,col:"plate",grp},{k:"cyl",a:at(7.5),b:at(19),r:1.6,col:"bar",grp},{k:"cyl",a:at(19),b:at(24),r:7,col:"plate",grp});return;}
        H2.forEach(h=>{let KH=null;const c=h.at,grp="h"+h.sd;
          // (a dumbbell drawn at an angle gives it in the side view's plane; a figure built in 3D, seen from another side (a
          // fly from above), has its handle across the forearm by its grip: read as the side view's, a fly's handle lay
          // nearly along the forearm and the wrist bent 100°)
          const ax=roll3!=null&&h.sd!=="M"&&h.sd!=="B"?rollAx(h.fa,h.sd,roll3):r.t==="dbAx"&&!j.v3?vn([0,-Math.sin(r.a),Math.cos(r.a)]):r.t==="kb"&&h.sd!=="B"&&h.sd!=="M"?(KH=kbHold(h.fa,c,[0,-1,0],h.sd)).ax:handleAx(h.fa),hl=r.t==="kb"?6:r.t==="handle"?6.5:7;
          props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*hl),b:c.map((v,k)=>v+ax[k]*hl),r:r.t==="kb"?1.3:1.6,col:"bar",grp,grip:1,mode:gt,side:h.sd,kind:r.t,thumb:KH?1:0,roll:KH?null:roll3});
          if(r.t==="db"||r.t==="dbAx") [-1,1].forEach(e=>props.push({k:"cyl",a:c.map((v,k)=>v+ax[k]*e*hl),b:c.map((v,k)=>v+ax[k]*e*(hl+5)),r:7,col:"plate",grp}));   // heads about a 10 kg dumbbell's
          if(r.t==="kb"){const dn=KH?KH.dn:[0,-1,0];props.push({k:"sph",c:c.map((v,k)=>v+dn[k]*13),r:9.5,col:"plate",grp});props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*hl),b:c.map((v,k)=>v-ax[k]*hl+dn[k]*7),r:1.2,col:"bar",grp},{k:"cyl",a:c.map((v,k)=>v+ax[k]*hl),b:c.map((v,k)=>v+ax[k]*hl+dn[k]*7),r:1.2,col:"bar",grp});}});return;}
      if(r.t==="kb2"){const hs2=atHands(r.w),H0=hs2.length===2?{at:hs2[0].at.map((v,k)=>(v+hs2[1].at[k])/2),fa:vn(hs2[0].fa.map((v,k)=>v+hs2[1].fa[k])),sd:"B"}:hs2[0]||{at:P3(r.w,0),fa:[0,-1,0],sd:"M"};
        const c=H0.at,b0=P3(r.c,c[0]),one=H0.sd==="L"||H0.sd==="R",kh=one?kbHold(H0.fa,c,vn(vsub(b0,c)),H0.sd):{ax:handleAx(H0.fa),dn:vn(vsub(b0,c))},ax=kh.ax,bd=kh.dn,bc=c.map((v,k)=>v+bd[k]*13),grp="h"+H0.sd;props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*6.5),b:c.map((v,k)=>v+ax[k]*6.5),r:1.3,col:"bar",grp,grip:1,mode:"over",side:H0.sd,thumb:one?1:0},{k:"sph",c:bc,r:9.5,col:"plate",grp},...[-1,1].map(e=>({k:"cyl",a:c.map((v,k)=>v+e*ax[k]*6.5),b:c.map((v,k)=>v+e*ax[k]*5.5+bd[k]*7),r:1.2,col:"bar",grp})));return;}
      if(r.t==="bag"){const c=P3({x:q.x,y:q.y+14},0);props.push({k:"obox",c,u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[14,13,10],col:"plate"});return;}
      if(r.t==="disc"){(o.f==="crunch"&&hs.length>1?[hs[0].at.map((v,k)=>(v+hs[1].at[k])/2)]:hs.length?hs.map(h=>h.at):[P3(r.c,0)]).forEach(c=>o.f==="crunch"?(n=>props.push({k:"cyl",a:c.map((v,k)=>v-n[k]*1.5),b:c.map((v,k)=>v+n[k]*1.5),r:r.r,col:"plate"}))(J.f):props.push({k:"cyl",a:[c[0]-1.5,c[1],c[2]],b:[c[0]+1.5,c[1],c[2]],r:r.r,col:"plate"}));return;}
      if(r.t==="stack"){const x=r.x+9,top=-r.p.y,yb=1+r.rise;props.push({k:"obox",c:P3({x,y:-62},0),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[9,62,9],col:"pad"},{k:"obox",c:P3({x,y:-(yb+8)},0),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[8,8,7],col:"plate"},
          {k:"sph",c:P3(r.p,0),r:3,col:"bar"},{k:"cyl",a:P3(r.p,0),b:P3({x,y:r.p.y},0),r:.6,col:"bar"},{k:"cyl",a:P3({x,y:r.p.y},0),b:P3({x,y:-(yb+16)},0),r:.6,col:"bar"});
        // a high pulley with no post drawn by it hangs from a beam, on a post behind the stack (the flat figure leaves it in the air)
        if(lat&&top>130){const sh=shapes2(sc.back+sc.front),cs=sh.filter(c=>c.t==="circ"&&Math.abs(-c.y-top)<6),px=cs.concat([r.p]).reduce((m,c)=>Math.abs(c.x-x)>Math.abs(m-x)?c.x:m,x);
          if(Math.abs(x-px)>6&&!sh.some(q=>q.t==="rect"&&q.w<=8&&q.h>150)){const e=Math.sign(x-px),xb=x+e*12,yt=top+8,x1=px-e*5;props.push({k:"obox",c:P3({x:xb,y:-yt/2},0),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[3.5,yt/2,2.5],col:"pad"},{k:"obox",c:P3({x:(xb+x1)/2,y:-yt},0),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[3.5,2,Math.abs(xb-x1)/2+2.5],col:"pad"});}}
        return;}
      if(r.t==="line"&&ringAt&&r.w<2&&(dist2(r.b,ringAt)<sh0r+5||dist2(r.a,ringAt)<sh0r+5)){strapTop=-Math.min(r.a.y,r.b.y);return;}
      if(r.t==="line"){const ha=atHands(r.a),hb=atHands(r.b),e1=ha.length===1?ha[0].at:P3(r.a,0),e2=hb.length===1?hb[0].at:P3(r.b,0),ta=ha.length===1?ha[0].sd:undefined,tb=hb.length===1?hb[0].sd:undefined;
        // a hand on the middle of a rope (not at a cable's end) grips it (the rope exercises only: elsewhere a hand near a
        // line is a cable passing by; t is the fraction along the line: taken in centimetres, no hand ever matched and the
        // climbing rope was never held)
        const L2=dist2(r.a,r.b)||1,mid=(o.f!=="rope"&&o.f!=="ropes")?[]:hands.filter(h=>{const t=((h.q.x-r.a.x)*(r.b.x-r.a.x)+(h.q.y-r.a.y)*(r.b.y-r.a.y))/(L2*L2);if(t*L2<5||t*L2>L2-5) return false;const px=r.a.x+(r.b.x-r.a.x)*t,py=r.a.y+(r.b.y-r.a.y)*t;return Math.hypot(h.q.x-px,h.q.y-py)<4;});
        if(lat&&r.c==="var(--fill)"&&Math.abs(r.a.x-r.b.x)<2&&Math.abs(r.a.y-r.b.y)>40&&hands.length&&hands.every(h=>Math.abs(h.q.x-r.a.x)<12)){
          hands.forEach(h=>{const X=h.at[0]+Math.sign(h.at[0]||1)*6;props.push({k:"cyl",a:P3(r.a,X),b:P3(r.b,X),r:Math.max(1,r.w/2),col:"pad"});});return;}   // a guide in line with the hands: one beside each hand
        // a machine's lever or cable to both hands (the far arm mirrors the near one): one per hand, in line with that
        // hand from its pivot (a single line to the body's middle went through the chest or the face)
        // a landmine's or a T-bar's one bar, at the body's middle and down to the floor (the drawing cuts it short): the hands
        // round its end (a landmine), or on a short handle across it (a T-bar row)
        if(lat&&(mine||tbar)&&(ha.length===2||hb.length===2)){const hs=ha.length===2?ha:hb,m=hs[0].at.map((v,k)=>(v+hs[1].at[k])/2),q0=P3(ha.length===2?r.b:r.a,0),d=vn(vsub(q0,m)),fl=d[1]<-.05?m.map((v,k)=>v+d[k]*(m[1]-3)/-d[1]):q0;
          if(tbar) props.push({k:"cyl",a:m.map((v,k)=>v-d[k]*22),b:fl,r:1.6,col:"bar"},{k:"cyl",a:[hs[0].at[0]+8,m[1],m[2]],b:[hs[1].at[0]-8,m[1],m[2]],r:1.6,col:"bar",grip:1,grp:"bb"});
          else props.push({k:"cyl",a:m.map((v,k)=>v+d[k]*9),b:fl,r:1.6,col:"bar",grp:"hB"},{k:"cyl",a:m.map((v,k)=>v-d[k]*9),b:m.map((v,k)=>v+d[k]*9),r:2.5,col:"bar",grp:"hB",grip:1,mode:"neutral",side:"B"});return;}
        if(lat&&!mid.length&&(ha.length===2||hb.length===2)&&!(ha.length&&hb.length)){const hs=ha.length===2?ha:hb,far=ha.length===2?r.b:r.a;const pul=r.c==="var(--l3)"&&rec.some(k=>k.t==="stack"&&dist2(k.p,far)<8||k.t==="stack"&&shapes2(sc.back+sc.front).some(c=>c.t==="circ"&&c.r>=3&&dist2(c,far)<6));   // pul: a cable off the stack's pulley, both hands' from the one point
          
          hs.forEach(h=>props.push(r.c==="var(--l3)"?{k:"cyl",tb:h.sd,a:P3(far,pul?Math.sign(h.at[0])*1.2:h.at[0]),b:h.at,r:Math.max(.6,r.w*.3),col:"bar"}:{k:"cyl",tb:h.sd,a:P3(far,h.at[0]),b:h.at,r:Math.max(1,r.w/2),col:r.c==="var(--fill)"?"pad":"plate"}));return;}
        if(r.c==="var(--l3)") props.push(mid.length?{k:"cyl",a:e1,b:e2,r:Math.max(1.6,r.w*.6),col:"bar",grip:1,fixed:hang3(o)&&o.f!=="rope"}:{k:"cyl",ta,tb,a:e1,b:e2,r:Math.max(.6,r.w*.3),col:"bar"});else props.push({k:"cyl",ta,tb,a:e1,b:e2,r:Math.max(1,r.w/2),col:r.c==="var(--fill)"?"pad":"plate"});}});
    // a Pallof press stands side-on to its cable: the drawing, seen from the side, can only have it behind the lifter; in 3D
    // the pulley and its stack stand to the lifter's side, level with the hands
    if(o.f==="pallof"){const X=95,m=hands.length>1?hands[0].at.map((v,k)=>(v+hands[1].at[k])/2):P3(j.Wr,0),z=J.hip[2]+18,y=J.sh[1]-10,gi=props.find(q=>q.grip),w0=F.pose(0,0,false,o).Wr,rise=Math.max(0,Math.hypot(X,j.Wr.x-z)-Math.hypot(X,w0.x-z));props.length=0;if(gi) props.push(gi);
      const bx=(c,h,col)=>props.push({k:"obox",c,u:[1,0,0],v:[0,1,0],w:[0,0,1],h,col});bx([X+16,62,z],[9,62,9],"pad");bx([X+16,9+rise,z],[8,8,7],"plate");bx([X+4,102,z],[2,102,2.5],"pad");
      props.push({k:"sph",c:[X,y,z],r:3,col:"bar"},{k:"cyl",a:[X,y,z],b:m,r:.6,col:"bar",tb:gi&&gi.side==="B"?"L":"L"},{k:"cyl",a:[X,y,z],b:[X+16,y+6,z],r:.6,col:"bar"},{k:"cyl",a:[X+16,y+6,z],b:[X+16,17+rise,z],r:.6,col:"bar"});}
    else
    // the flat figure's shapes: given depth (a side view's across the body, a front view's front to back)
    shapes2(sc.back+sc.front).forEach(sh=>{
      if(sh.t==="rect"&&sh.l3&&Math.min(sh.w,sh.h)<=5){   // a bar drawn as a thin grey bar: where hands hold it, they grip it
        const hs=hands.filter(h=>h.q.x>sh.x-5&&h.q.x<sh.x+sh.w+5&&h.q.y>sh.y-6&&h.q.y<sh.y+sh.h+6),fx=hang3(o);if(!hs.length&&!lat) return;
        if(lat){const c=hs.length?P3(hs[0].q,0):P3({x:sh.x+sh.w/2,y:sh.y+sh.h/2},0);props.push(...bar3(c[1],c[2],sw*g+16,0,fx));if(!hs.length) props[props.length-1].grip=0;return;}
        const y=-(sh.y+sh.h/2),z=hs[0].at[2];props.push({k:"cyl",a:[sh.x,y,z],b:[sh.x+sh.w,y,z],r:1.6,col:"bar",grip:1,fixed:fx,grp:"bb"});return;}
      // a hanging bar's frame (a pull-up station): its upright and the bracket out to the bar stand at both ends of the
      // bar, as a real station's do (drawn side-on at the body's middle, the bracket ran through the head)
      if(sh.t==="rect"&&lat&&hang3(o)&&!sh.l3&&(sh.w<=8||sh.h<=5)){const X=sw*g+16+(sh.w<=8?3:0);[-1,1].forEach(e=>props.push({k:"obox",c:P3({x:sh.x+sh.w/2,y:sh.y+sh.h/2},e*X),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[2,sh.h/2,sh.w/2],col:"pad"}));return;}
      if(sh.t==="rect"&&lat&&o.f==="shrug"&&o.mode==="machine"&&sh.w<=5&&sh.h>100&&hands.length){hands.forEach(h=>{const X=h.at[0]+Math.sign(h.at[0]||1)*9;props.push({k:"obox",c:P3({x:sh.x+sh.w/2,y:sh.y+sh.h/2},X),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[2,sh.h/2,sh.w/2],col:"pad"});});return;}   // a shrug machine's upright, beside each hand
      if(sh.t==="rect"&&lat&&/smith/i.test(name)&&sh.w<=5&&sh.h>100){[-1,1].forEach(e=>props.push({k:"obox",c:P3({x:sh.x+sh.w/2,y:sh.y+sh.h/2},e*62),u:[1,0,0],v:[0,1,0],w:[0,0,1],h:[2,sh.h/2,sh.w/2],col:"pad"}));return;}   // a Smith machine's rail: one at each end of the bar
      if(sh.t==="rect"){let pts=[[sh.x,sh.y],[sh.x+sh.w,sh.y],[sh.x+sh.w,sh.y+sh.h],[sh.x,sh.y+sh.h]];if(sh.rot){const [a,cx,cy]=sh.rot,cs=Math.cos(a*R),sn=Math.sin(a*R);pts=pts.map(([x,y])=>[cx+(x-cx)*cs-(y-cy)*sn,cy+(x-cx)*sn+(y-cy)*cs]);}
        if(top&&sh.h>60&&sh.w>30&&topOff(o)<=12) return;   // a floor mat seen from above
        // the prone T-raise's bench: a sloping pad under the trunk on two posts (as the chest-supported row's)
        if(o.f==="revfly"&&o.mode==="prone"){const u=vn(vsub(J.sh,J.hip)),n=J.f,L=Math.hypot(...vsub(J.sh,J.hip)),pt=(a,b)=>J.hip.map((v,k)=>v+u[k]*a+n[k]*b),A=[pt(2,13),pt(L+2,13),pt(L+2,18),pt(2,18)],set=(q,w)=>props.push({k:"prism",A:q.map(v=>[-w,v[1],v[2]]),B:q.map(v=>[w,v[1],v[2]]),col:"pad"});
          set(A,14);[8,L-8].forEach(a=>{const e=pt(a,16);set([[0,e[1],e[2]-2],[0,e[1],e[2]+2],[0,0,e[2]+2],[0,0,e[2]-2]],3);});return;}
        props.push({k:"prism",pts:pts.map(([x,y])=>({x,y})),d:depth(sh.w,sh.h),col:"pad"});}
      else if(sh.t==="poly"){const xs=sh.pts.map(q=>q[0]),ys=sh.pts.map(q=>q[1]);props.push({k:"prism",pts:sh.pts.map(([x,y])=>({x,y})),d:depth(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)),col:"pad"});}
      else if(sh.t==="circ"&&sh.r<4&&mine&&atHands({x:sh.x,y:sh.y}).length) return;   // the landmine's end, built with its bar
      else if(sh.t==="circ"&&sh.r<4&&atHands({x:sh.x,y:sh.y}).length&&lat){   // a bar or a handle where the hands hold on
        const hs=atHands({x:sh.x,y:sh.y}),c=P3({x:sh.x,y:sh.y},0),fx=hang3(o);
        if(hs.length>1) props.push(...gripBar(c[1],c[2],sw*g+16,0,fx));else{const a=hs[0].at;props.push({k:"cyl",a:[a[0]-6.5,a[1],a[2]],b:[a[0]+6.5,a[1],a[2]],r:1.6,col:"bar",grip:1,fixed:fx});}}
      else if(sh.t==="ring"){const hs=atHands({x:sh.x,y:sh.y+sh.r});if(!hs.length) return;
        hs.forEach(h=>{const g0=h.at,R0=9,c=[g0[0],g0[1]+R0,g0[2]],n=16,pt=i=>{const a=2*Math.PI*i/n;return [c[0],c[1]-Math.cos(a)*R0,c[2]+Math.sin(a)*R0];};
          for(let i=0;i<n;i++) props.push({k:"cyl",a:pt(i),b:pt(i+1),r:1.4,col:"bar"});
          props.push({k:"cyl",a:[g0[0],g0[1],g0[2]-5],b:[g0[0],g0[1],g0[2]+5],r:1.4,col:"bar",grip:1,fixed:1,side:h.sd,mode:"neutral"});
          const top=strapTop!=null?strapTop:c[1]+90;props.push({k:"cyl",a:[c[0],c[1]+R0,c[2]],b:[c[0]+(c[0]<0?-1:1)*(o.f==="dip"?.3:.12)*(top-c[1]-R0),top,c[2]],r:.8,col:"bar"});});}
      else if(sh.t==="circ"&&sh.r>=15){props.push({k:"sph",c:P3({x:sh.x,y:sh.y},0),r:sh.r,col:"pad"});}   // a big circle is a ball (a Swiss ball)
      else if(sh.t==="circ"){const c=P3({x:sh.x,y:sh.y},0);props.push(lat||top?{k:"cyl",a:[c[0]-(sh.r>6?14:3),c[1],c[2]],b:[c[0]+(sh.r>6?14:3),c[1],c[2]],r:sh.r,col:"pad"}:{k:"cyl",a:[c[0],c[1],c[2]-3],b:[c[0],c[1],c[2]+3],r:sh.r,col:"pad"});}});
    // equipment the flat figure draws in the accent colour as plain shapes (not through the recorder): a ball (a medicine
    // ball, a slam ball), a wheel or a plate held face-on (an ab wheel, Svend press plates), a roller pad on the shins
    // (leg extension, leg curl), a flat pad or plate (calf machine pads, a hip thrust pad, a plate on the back or the
    // forehead, a leg press's footplate, an ankle cuff). Dots under 5 (pivots, marks) are left out, and figures that build
    // their gear another way are skipped. Across the body (a side view) a pad spans both legs or the shoulders
    if(!top&&["hipmach","halo","kbswing","gripper"].indexOf(o.f)<0){const svg=(sc.back+sc.front).replace(/<!--q-->[\s\S]*?<!--\/q-->/g,""),at=(a,k)=>{const r=new RegExp('\\b'+k+'="([^"]*)"').exec(a);return r?r[1]:null;},G='fill="url(#figGear)"',disc=o.f==="plank"||o.f==="standpress",roll=o.f==="legext"||o.f==="legcurl";
      svg.replace(/<circle([^>]*)\/>/g,(m,a)=>{if(a.indexOf(G)<0) return;const r=+at(a,"r");if(!(r>=4.5)) return;const c=P3({x:+at(a,"cx")+(o.mode==="svend"?8:0),y:+at(a,"cy")},0);
        if(roll) props.push({k:"cyl",a:[c[0]-16,c[1],c[2]],b:[c[0]+16,c[1],c[2]],r,col:"plate"});
        else if(disc) props.push(lat?{k:"cyl",a:[c[0]-(o.f==="plank"?3:1.5),c[1],c[2]],b:[c[0]+(o.f==="plank"?3:1.5),c[1],c[2]],r,col:"plate"}:{k:"cyl",a:[c[0],c[1],c[2]-1.5],b:[c[0],c[1],c[2]+1.5],r,col:"plate"});
        else if(r>=7) props.push({k:"sph",c,r,col:"plate"});});
      const pad=(pts,w,h)=>props.push({k:"prism",pts,d:lat?Math.max(24,Math.min(44,w)):8,col:"plate",rest:o.f==="plank"?1:0});   // rest: laid on the body (a weighted plank's plate)
      svg.replace(/<rect([^>]*)\/>/g,(m,a)=>{if(a.indexOf(G)<0) return;const x=+at(a,"x"),y=+at(a,"y"),w=+at(a,"width"),h=+at(a,"height");if(Math.max(w,h)<5) return;
        if(+at(a,"rx")>=Math.min(w,h)/2-.1&&Math.abs(w-h)<2){const c=P3({x:x+w/2,y:y+h/2},0);props.push({k:"sph",c,r:w/2,col:"plate"});return;}   // a rounded square is a ball
        pad([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],o.f==="legpress"?44:36,h);});
      svg.replace(/<polygon([^>]*)\/>/g,(m,a)=>{if(a.indexOf(G)<0) return;const pts=at(a,"points").trim().split(/\s+/).map(q=>q.split(",").map(Number)).map(([x,y])=>({x,y}));const xs=pts.map(q=>q.x),ys=pts.map(q=>q.y);
        if(Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))<5) return;pad(pts,o.f==="legpress"?44:o.f==="neck"?24:36);});}
    // prisms: the page outline set out to both sides (side view: across the body; front: front to back; top: up from the floor)
    props.forEach(pr=>{if(pr.k!=="prism"||pr.A) return;const d=pr.d/2;
      if(top){const hgt=Math.max(4,topOff(o)-12);pr.A=pr.pts.map(q=>[q.x,0,q.y]);pr.B=pr.pts.map(q=>[q.x,hgt,q.y]);}
      else if(lat){pr.A=pr.pts.map(q=>P3(q,-d));pr.B=pr.pts.map(q=>P3(q,d));}
      else{const xs=pr.pts.map(q=>q.x),ys=pr.pts.map(q=>-q.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),hy=J.hip[1],sy=J.sh[1];
        // over the trunk (between the hips and the shoulders, within the shoulders' width, taller than wide): behind the back
        const backPad=x0>-sw-4&&x1<sw+4&&y1>hy+(sy-hy)*.5&&y0<hy+(sy-hy)*.5&&(y1-y0)>(x1-x0)*.8,zb=Math.min(J.sh[2],J.hip[2])-12;
        if(backPad){pr.A=pr.pts.map(q=>[q.x,-q.y,zb-8]);pr.B=pr.pts.map(q=>[q.x,-q.y,zb]);}
        else{pr.A=pr.pts.map(q=>[q.x,-q.y,-d]);pr.B=pr.pts.map(q=>[q.x,-q.y,d]);}}delete pr.pts;});
    // a bench leg that stops short under a sloping backrest (drawn as high as the flat seat) goes up to its underside
    if(lat){const pr=props.filter(q=>q.k==="prism"&&q.col==="pad"),ext=(q,i)=>[Math.min(...q.A.map(v=>v[i])),Math.max(...q.A.map(v=>v[i]))];
      pr.forEach(q=>{const [y0,y1]=ext(q,1),[z0,z1]=ext(q,2),zc=(z0+z1)/2;if(y0>2||z1-z0>8||y1<20||y1>60) return;let u=1e9;
        pr.forEach(k=>{if(k===q||ext(k,1)[1]<y1+2) return;k.A.forEach((a,i)=>{const b=k.A[(i+1)%k.A.length],t=(zc-a[2])/(b[2]-a[2]);if(t>=0&&t<=1) u=Math.min(u,a[1]+(b[1]-a[1])*t);});});
        if(u<1e9&&u>y1+2) [q.A,q.B].forEach(S=>S.forEach(v=>{if(v[1]>y1-1) v[1]=u+1.5;}));});}
    // the mistake's faulty part (the flat figure turns it red) as the avatar's muscle groups
    const fault=[];if(j.tc) fault.push("Core","Lower Back");if(j.uc) fault.push("Biceps","Triceps","Front Delts","Side Delts","Rear Delts");if(j.fc) fault.push("Forearms");if(j.nc) fault.push("Neck");
    J.hinge=(["hinge","deadlift","row"].indexOf(o.f)>=0||(o.f==="revfly"&&o.mode==="bent")||(o.f==="rowsup"&&(o.mode==="incline"||o.mode==="helms"||!o.mode)))&&!backBar;   // a trunk tipped forward with a flat back: hinges, rows, a bent-over fly, a chest-supported row
    J.arm=[SEG.ua,SEG.fa];J.soft=["lateral","revfly","cablefly","machfly","lyingfly"].indexOf(o.f)>=0?16:0;   // soft: a raise or a fly keeps a soft elbow
    J.pole=backBar?[.7,-1,-.3]:pole3(name,o,gt,g);if(o.f==="halo"){J.poleS={L:F.pole(p.t,1),R:F.pole(p.t,-1)};J.pole=J.poleS.L;}J.under=backBar||(o.f==="bench"&&!/tate|reverse|hex/i.test(name))||o.f==="ohp"||o.f==="thruster"||(o.f==="mpress"&&o.mode==="shoulder");
    J.rackF=o.f==="squat"&&o.rack==="front";   // a bar racked on the front of the shoulders: the 3D view sets the wrists back and the elbows forward
    // a thruster's arms hold the bar as a press does from the bottom on: the elbows under the bar, a little in front
    if(o.f==="thruster") [["L",1],["R",-1]].forEach(([sd,i])=>{const W=J[sd].wr,S=v3(i*sw,J.sh[1],J.sh[2]),E=ik3(S,v3(...W),SEG.ua,SEG.fa,v3(i*.25,-1,.45));J[sd]=Object.assign({},J[sd],{el:[E.x,E.y,E.z]});J.rackP=true;});
    J.press=o.f==="bench"||o.f==="ohp"||o.f==="thruster";   // a free-weight press: the 3D view stacks the forearms under the bar
    const T3=(o.tempo||F.tempo).reduce((a,b)=>a+b,0);   // cyc: where in the rep this is (seconds into its cycle of T)
    const box3=(c,h,col,u,v,w)=>props.push({k:"obox",c,u:u||[1,0,0],v:v||[0,1,0],w:w||[0,0,1],h,col}),mid2=()=>J.L.wr.map((x,k)=>(x+J.R.wr[k])/2),
      // a cable station at (x, z), its pulley at height y turned toward the body: the post, the stack raised by rise and the cable to the hand on side sd
      station=(x,y,z,rise,hand,sd)=>{const e=Math.sign(x)||1,xs=x+e*13;box3([xs,62,z],[8,62,9],"pad");box3([xs,9+rise,z],[7,8,7],"plate");box3([xs+e*11,107,z],[2.5,107,2.5],"pad");props.push({k:"sph",c:[x,y,z],r:3.4,col:"bar"},{k:"cyl",a:[x,y,z],b:[xs,y+5,z],r:.7,col:"bar"},{k:"cyl",a:[xs,y+5,z],b:[xs,17+rise,z],r:.6,col:"bar"},{k:"cyl",a:[x,y,z],b:hand,r:.6,col:"bar",tb:sd});};
    // two open hands either side of something (a ball, a bar's end), half apart cm from its middle, the palms on it
    const palms=half=>{const c=mid2(),ax=vn(vsub(J.L.wr,J.R.wr));[["L",1],["R",-1]].forEach(([sd,e])=>{const W=c.map((v,k)=>v+ax[k]*e*half),f=vn(vsub(c,J.sh)),F=vn(vsub(f,ax.map(x=>x*dt(f,ax))));J[sd]=Object.assign({},J[sd],{wr:W,flat:{F,N:ax.map(x=>-x*e),free:1}});});};
    if(o.f==="twist"&&o.mode!=="machine"){const q=props.find(r=>r.k==="sph"),c=mid2(),f=vn(vsub(c,J.sh));if(q){palms(11.4);q.r=10.5;q.c=c.map((v,k)=>v+f[k]*8);}}
    if(o.f==="chop"&&o.mode==="throw"){const q=props.find(r=>r.k==="sph"),c=mid2(),f=vn(vsub(c,J.sh));if(q){palms(12.2);q.c=c.map((v,k)=>v+f[k]*9);q.r=11;}}
    // a landmine swung from side to side: one bar from the hands to its end on the floor ahead, a plate below the hands
    if(o.f==="chop"&&o.mode==="mine"){const A=F.A3(),a=[A.x,A.y,A.z],hs=hands.map(h=>h.at),m=hs[0].map((v,k)=>(v+hs[1][k])/2),d=vn(vsub(a,m)),at=q=>m.map((v,k)=>v+d[k]*q);props.length=0;
      props.push({k:"cyl",a:at(-7),b:at(9),r:2.5,col:"bar"},{k:"cyl",a:at(9),b:a,r:1.6,col:"bar"},{k:"cyl",a:at(13),b:at(16.5),r:15,col:"plate"});palms(3.6);box3([a[0],1.5,a[2]],[16,1.5,16],"pad");}
    // a cable chest press: one pulley behind each shoulder (the side view's one pulley ran both cables through the chest)
    if(o.f==="standpress"&&(o.mode||"cable")==="cable"){const g3=props.filter(q=>q.grip),W0=F.pose(0,0,false,o).Wr,P=F.M.cable.P,ds=w=>Math.hypot(w.x-P.x,w.y-P.y),rise=Math.max(0,ds(j.Wr)-ds(W0));props.length=0;props.push(...g3);["L","R"].forEach(sd=>station((J[sd].wr[0]>0?1:-1)*78,-P.y,P.x,rise,J[sd].wr,sd));}
    // lying flies: a bench under the trunk, set to the trunk's own slope, on two posts, with a level seat on an incline
    if(o.f==="lyingfly"){for(let i=props.length-1;i>=0;i--) if(props[i].k==="prism"&&Math.abs(props[i].A[0][0]+props[i].A[2][0])<4) props.splice(i,1);
      const u=vn(vsub(J.sh,J.hip)),n=J.f,L=Math.hypot(...vsub(J.sh,J.hip)),pt=(a,b)=>J.hip.map((v,k)=>v+u[k]*a+n[k]*b),slab=(q,w)=>props.push({k:"prism",A:q.map(v=>[-w,v[1],v[2]]),B:q.map(v=>[w,v[1],v[2]]),col:"pad"}),inc=u[1]>.2,b0=inc?-6:-16;
      const e0=u[1]<-.2?-8.6:-12.6;slab([pt(b0,-12.6),pt(L+26,e0),pt(L+26,e0-5.4),pt(b0,-18)],14);if(inc){const s=pt(-4,-12.6);slab([[0,s[1]+1,s[2]-4],[0,s[1]+1,s[2]+24],[0,s[1]-4.5,s[2]+24],[0,s[1]-4.5,s[2]-4]],14);}
      [inc?-2:-6,L+12].forEach(a=>{const e=pt(a,-18+(e0+12.6)*(a-b0)/(L+26-b0)+1);slab([[0,e[1],e[2]-2.5],[0,e[1],e[2]+2.5],[0,0,e[2]+2.5],[0,0,e[2]-2.5]],3);slab([[0,3,e[2]-3],[0,3,e[2]+3],[0,0,e[2]+3],[0,0,e[2]-3]],20);});}
    // a fly machine: each arm turns about an upright axis over its shoulder, out above the arm and down to the handle (pec
    // deck: to a pad along the front of the forearm)
    if(o.f==="machfly"&&!F.M[o.mode||"deck"].cable){const m=F.M[o.mode||"deck"],bf=J.f[2]<0?-1:1;for(let i=props.length-1;i>=0;i--){const q=props[i];if(!q.grip&&(q.k==="cyl"||(q.k==="prism"&&Math.min(...q.A.map(v=>v[1]))>J.sh[1]+20))) props.splice(i,1);}
      const yT=J.sh[1]+(m.deck?SEG.fa+16:46),z0=J.sh[2]-bf*(m.rev?-22:18);box3([0,yT+4,z0],[34,3,4],"pad");box3([0,(yT+4)/2,z0+(m.rev?0:-bf*4)],[3.5,(yT+4)/2,3.5],"pad");
      ["L","R"].forEach(sd=>{const g=J[sd],S=g.sh||[g.wr[0],J.sh[1],J.sh[2]],W=g.wr,E=g.el,ax=[S[0],yT,S[2]];let T;
        props.push({k:"cyl",a:[S[0],yT+4,z0],b:ax,r:1.8,col:"bar"});
        if(m.deck){const r=vn([E[0]-S[0],0,E[2]-S[2]]),s=Math.sign(S[0])||1,tg=[-s*Math.abs(r[2]),0,bf*Math.abs(r[0])],off=q=>q.map((v,k)=>v+tg[k]*7.2);T=[off(E)[0],yT,off(E)[2]];props.push({k:"obox",c:off(E.map((v,k)=>v+(W[k]-E[k])*.52)),u:r,v:[0,1,0],w:tg,h:[6,SEG.fa*.42,2.2],col:"pad"},{k:"cyl",a:T,b:[T[0],E[1]+SEG.fa*.9,T[2]],r:1.6,col:"bar"});}
        else{T=[W[0],yT,W[2]];props.push({k:"cyl",a:T,b:[W[0],W[1]+7,W[2]],r:1.6,col:"bar",tb:sd});}
        props.push({k:"cyl",a:ax,b:T,r:1.8,col:"bar"});});}
    // shoulder pads: one on each shoulder, clear of the neck
    if(o.f==="calf"&&o.mode==="machine"){const i=props.findIndex(q=>q.k==="prism"&&q.col==="plate");if(i>=0){const y=J.sh[1]+7.5,z=J.sh[2]-1;props.splice(i,1);[-1,1].forEach(e=>{box3([e*15,y+2.5,z],[5.5,2.5,9],"plate");props.push({k:"cyl",a:[e*15,y+4,z-7],b:[e*15,y+4,z-34],r:1.8,col:"bar"});});["L","R"].forEach(sd=>{const W=J[sd].wr,x=W[0];props.push({k:"cyl",a:[x,W[1]-5,W[2]+7],b:[x,W[1]+5,W[2]+7],r:1.5,col:"bar",grip:1,fixed:1,side:sd,mode:"neutral"},{k:"cyl",a:[x,W[1]+5,W[2]+7],b:[Math.sign(x)*15,y+2,z+6],r:1.5,col:"bar"});});box3([0,y+4,z-34],[22,3,3],"pad");box3([0,(y+4)/2,z-37],[4,(y+4)/2,3],"pad");}}
    if(o.f==="curlseat"&&o.mode==="preacher") props.forEach(q=>{if(q.k==="prism"&&Math.min(...q.A.map(v=>v[1]))>48) ["A","B"].forEach(k=>{q[k]=q[k].map(v=>[Math.sign(v[0])*25,v[1],v[2]]);});});
    // bands: under the feet to each hand; round the knees or the ankles
    const bandOf=(a,b,sd)=>props.push({k:"cyl",a,b,r:.9,col:"band",tb:sd});
    if(o.f==="ohp"&&o.band) ["L","R"].forEach(sd=>{const A=J[sd].leg.an;bandOf([A[0],1,A[2]+8],J[sd].wr,sd);});
    if(o.f==="sidestep"){const at=sd=>{const g=J[sd].leg,K=g.kn,A=g.an;return j.band==="an"?A.map((v,k)=>v+(K[k]-A[k])*.16):K.map((v,k)=>v+(J.hip[k]-K[k])*.12);},l=at("L"),r=at("R"),w=j.band==="an"?5.2:7,e=Math.sign(l[0]-r[0])||1;for(let i=props.length-1;i>=0;i--) if(props[i].k==="cyl") props.splice(i,1);
      [-1,1].forEach(z=>bandOf([l[0]+e*2,l[1],l[2]+z*w],[r[0]-e*2,r[1],r[2]+z*w]));[[l,e],[r,-e]].forEach(([q,s2])=>[-1,1].forEach(z=>bandOf([q[0]+s2*2,q[1],q[2]+z*w],[q[0]+s2*(w+1),q[1],q[2]])));}
    if(o.f==="cablestand"&&o.mode==="band"){const P=F.anchor(o);for(let i=props.length-1;i>=0;i--) if(props[i].k==="cyl"&&!props[i].grip&&props[i].r<2) props.splice(i,1);["L","R"].forEach(sd=>{const e=Math.sign(J[sd].wr[0])||1;bandOf([e*1.5,-P.y,P.x+2],J[sd].wr,sd);});}
    // an upright row on the cable: one straight bar in both hands, one cable from its middle down to the pulley
    if(o.f==="upright"&&o.cable){const gs=props.filter(q=>q.grip),c=[0,1,2].map(k=>gs.reduce((x,q)=>x+(q.a[k]+q.b[k])/2,0)/gs.length),P={x:F.pose(0,0,false,o).Wr.x+28,y:-8};for(let i=props.length-1;i>=0;i--) if(props[i].grip||(props[i].k==="cyl"&&props[i].tb&&props[i].col==="bar")) props.splice(i,1);
      props.push(...gripBar(c[1],c[2],sw*g+12,0,0),{k:"cyl",a:[0,c[1],c[2]],b:P3(P,0),r:.7,col:"bar"});}
    // a row machine's levers hang from one crossbar on the post
    if(o.f==="rowsup"&&/^(iso|low|high)$/.test(o.mode||"")){const j0=F.pose(0,0,false,o),Pv=F.mpath(j0.H,j0.S,o.mode).pivot,c=P3(Pv,0),X=Math.max(...["L","R"].map(sd=>Math.abs(J[sd].wr[0])));props.push({k:"cyl",a:[-X-2,c[1],c[2]],b:[X+2,c[1],c[2]],r:2.4,col:"bar"});}
    // arms folded across the chest: each hand flat on it below the other shoulder, one forearm over the other
    if((o.f==="hipext"&&(o.mode||"hyper")==="hyper")||(o.f==="kneel"&&(o.mode==="ghr"||o.mode==="rev"))){const u=vn(vsub(J.sh,J.hip)),f=J.f;[["L",1],["R",-1]].forEach(([sd,e],i)=>{const S=[e*sw,J.sh[1],J.sh[2]],W=J.sh.map((v,k)=>v+f[k]*(16+i*5.5)-u[k]*(6+i*5)-(k?0:e*4)),E=ik3(v3(...S),v3(...W),SEG.ua,SEG.fa,v3(e*.35,-u[1]+f[1]*.55,-u[2]+f[2]*.55));
      J[sd]=Object.assign({},J[sd],{el:[E.x,E.y,E.z],wr:W,flat:{F:vn([-e*.85,u[1]*.5-f[1]*.12,u[2]*.5-f[2]*.12]),N:f.map(x=>-x),free:1,edge:1}});});}
    if(o.f==="hipext"&&o.mode==="kick"){const y=J.L.wr[1],z=J.L.wr[2]+4;props.push(...bar3(-j.Wr.y,j.Wr.x,sw*g+6,0,1));}
    // empty hands are open: the fingers on along the forearm, the palm down when the arm reaches forward, forward when it
    // reaches overhead, and to the floor when it lies beside the body (a fist reads as holding something)
    {const m=o.mode||"";if((o.f==="crunch"&&/^(situp|dsit|jack|rev)$/.test(m))||(o.f==="legraise"&&/^(|lying|flutter|hollow|hraise)$/.test(m))||(o.f==="plank"&&m==="deadbug")||(o.f==="hipext"&&m==="superman")||(o.f==="squat"&&o.rack==="none")||o.f==="hipthrust"&&/bridge/.test(m)&&!props.some(q=>q.grip)||(o.f==="bridgecurl")){const u=vn(vsub(J.sh,J.hip)),f=J.f;if(J.lie&&!J.pole) J.pole=[1,.1,.35];
      ["L","R"].forEach(sd=>{const g=J[sd];if(g.flat||props.some(q=>q.grip&&(q.side===sd||q.side==="B"))) return;const F0=vn(vsub(g.wr,g.el)),N=vn(u.map((v,k)=>f[k]*dt(F0,u)-v*dt(F0,f)));J[sd]=Object.assign({},g,{flat:{F:F0,N,free:1}});});}
      // a Nordic curl's hands wait in front of the chest, palms to the floor, ready to catch
      if(o.f==="kneel"&&(!m||m==="nordic")){const u=vn(vsub(J.sh,J.hip)),f=J.f;[["L",1],["R",-1]].forEach(([sd,e])=>{const S=[e*sw,J.sh[1],J.sh[2]],W=J.sh.map((v,k)=>v+f[k]*21-u[k]*9+(k?0:e*17)),E=ik3(v3(...S),v3(...W),SEG.ua,SEG.fa,v3(e*.35,-u[1]-f[1]*.4,-u[2]-f[2]*.4));J[sd]=Object.assign({},J[sd],{el:[E.x,E.y,E.z],wr:W,flat:{F:vn(u.map((v,k)=>v*.9+f[k]*.45)),N:vn(f.map((v,k)=>v*.9-u[k]*.45)),free:1}});});}}
    // a captain's chair: a pad behind the back, two pads under the forearms with a grip at the end of each, one frame
    if(o.f==="legraise"&&o.mode==="captain"){props.length=0;const u=vn(vsub(J.sh,J.hip)),f=J.f,at=(a,b)=>J.sh.map((v,k)=>v+f[k]*b-u[k]*a),e=J.L.el,w=J.L.wr,X=sw*g,yP=(e[1]+w[1])/2-5.4*BK.s;box3(at(20,-15.4),[13,25,3],"pad",[1,0,0],u,f);const bz=at(20,-20)[2];
      [-1,1].forEach(q=>{box3([q*X,yP,(e[2]+w[2])/2-1],[5,1.7,13],"pad");box3([q*X,yP-3,(bz+w[2])/2],[1.8,1.6,(w[2]-bz)/2],"pad");box3([q*X,yP/2-2,bz],[2.2,yP/2-2,2.2],"pad");box3([q*X,1.5,bz+16],[2.6,1.5,24],"pad");});box3([0,yP-3,bz],[X,2,2],"pad");box3([0,at(20,0)[1],bz],[2.4,20,2],"pad");
      ["L","R"].forEach(sd=>{const W=J[sd].wr,q=Math.sign(W[0]),h=hands.find(z=>z.sd===sd),c=h?h.at:W;props.push({k:"cyl",a:[c[0],c[1]-6,c[2]],b:[c[0],c[1]+5,c[2]],r:1.5,col:"bar",grip:1,fixed:1,side:sd,mode:"neutral"},{k:"cyl",a:[c[0],c[1]-6,c[2]],b:[q*X,yP,w[2]+8],r:1.4,col:"bar"});});}
    // an L-sit between two low handles, one under each hand
    if(o.f==="legraise"&&o.mode==="lsit"){props.length=0;hands.forEach(h=>{const [x,y,z]=h.at;props.push({k:"cyl",a:[x,y,z-13],b:[x,y,z+13],r:1.7,col:"bar",grip:1,fixed:1,side:h.sd,mode:"neutral"});[-1,1].forEach(e=>{props.push({k:"cyl",a:[x,y,z+e*13],b:[x,1.5,z+e*13],r:1.5,col:"bar"});box3([x,1.2,z+e*13],[9,1.2,2],"pad");});});}
    // dip bars: a long rail beside each hip, on its two posts
    if(o.f==="dip"&&o.prop!=="rings"){for(let i=props.length-1;i>=0;i--) if(props[i].grip||props[i].k!=="cyl"||props[i].col==="pad") props.splice(i,1);hands.forEach(h=>{const [x,y,z]=h.at;props.push({k:"cyl",a:[x,y,z-34],b:[x,y,z+34],r:1.7,col:"bar",grip:1,fixed:1,side:h.sd,mode:"neutral"});[-1,1].forEach(e=>box3([x,y/2,z+e*34],[2,y/2,2],"pad"));});}
    // a dip machine: a back pad as wide as the back, the two levers on one crossbar
    if(o.f==="mdip"){const c=P3(F.path(seg({x:0,y:-42-15*BK.s},SEG.torso,-4)).pivot,0),X=Math.max(Math.abs(J.L.wr[0]),Math.abs(J.R.wr[0]))+1;props.forEach(q=>{if(q.k==="prism"&&Math.max(...q.A.map(v=>v[1]))>c[1]+25) ["A","B"].forEach(n=>{q[n]=q[n].map(v=>[Math.max(-13,Math.min(13,v[0])),v[1],v[2]]);});});props.push({k:"cyl",a:[-X,c[1],c[2]],b:[X,c[1],c[2]],r:2.2,col:"bar"});}
    // a belt squat: the feet on two blocks, the weight on a pin hanging from the belt between them, the hands on a rail
    if(o.f==="machsquat"&&o.mode==="belt"){const gs=props.filter(q=>q.grip),W=hands[0].at,h=J.hip;props.length=0;props.push(...gripBar(W[1],W[2],sw*g+10,0,1));[-1,1].forEach(e=>box3([e*(sw*g+10),W[1]/2,W[2]],[2,W[1]/2,2],"pad"));
      ["L","R"].forEach(sd=>{const a=J[sd].leg.an,e=Math.sign(a[0])||1,H2=20*BK.s;box3([a[0]+e*4,H2/2,a[2]+5],[11.5,H2/2,17],"pad");});
      const T=[0,h[1]-19,h[2]+15],B=[0,h[1]-36*BK.s,h[2]+13],ut=vn(vsub(J.sh,h)),ft=[0,-ut[2],ut[1]],bp=a=>[Math.sin(a)*18.4*BK.hips,h[1]+ut[1]*11+ft[1]*(Math.cos(a)*15.5+1.5),h[2]+ut[2]*11+ft[2]*(Math.cos(a)*15.5+1.5)];for(let i=0;i<20;i++){const a=bp(i*Math.PI/10),b=bp((i+1)*Math.PI/10),w=vn(vsub(b,a)),v=ut,u=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]];box3(a.map((x,k)=>(x+b[k])/2),[.5,3.6,Math.hypot(...vsub(b,a))/2+.25],"rub",u,v,w);}[-1,1].forEach(e=>props.push({k:"cyl",a:bp(e*.55),b:T,r:.7,col:"bar"}));props.push({k:"cyl",a:T,b:B,r:1.1,col:"bar"},{k:"cyl",a:B,b:[0,B[1]-3.6,B[2]],r:11,col:"plate"},{k:"cyl",a:[0,B[1]-4,B[2]],b:[0,B[1]-7.6,B[2]],r:11,col:"plate"});}
    // a neck curl or extension: the plate lies on the head, wherever this body's head is, and the hands hold it there (the 3D view sets both)
    if(o.f==="neck"){for(let i=props.length-1;i>=0;i--) if(props[i].col!=="pad") props.splice(i,1);J.headPlate=o.mode==="ext"?-1:1;["L","R"].forEach(sd=>{J[sd]=Object.assign({},J[sd],{flat:{F:[0,0,1],N:[0,-1,0],free:1}});});J.pole=o.mode==="ext"?[1,.1,-.35]:[1,-.6,.2];}
    if(o.f==="walls"){const z=-14.5*BK.s;box3([0,118,z-2],[92,118,2],"pad");["L","R"].forEach(sd=>{const g=J[sd];J[sd]=Object.assign({},g,{flat:{F:vn(vsub(g.wr,g.el)),N:[0,0,1],free:1}});});}
    // a concentration curl's free hand rests on its own thigh, just above the knee
    if(o.f==="curlseat"&&o.mode==="conc"){const w=props.find(q=>q.grip),sd=w&&w.side==="R"?"L":"R",g=J[sd].leg,h=[g.kn[0]*.5,J.hip[1],J.hip[2]],d=vn(vsub(g.kn,h)),W=g.kn.map((v,k)=>v-d[k]*11+(k===1?10.5:0));J[sd]=Object.assign({},J[sd],{wr:W,flat:{F:vn([d[0]*.6-Math.sign(g.kn[0])*.25,d[1],d[2]]),N:[0,-1,0],free:1}});}
    // a single-leg hip thrust without a weight: the hands on the hips
    if(o.f==="hipthrust"&&o.mode==="single"){const u=vn(vsub(J.sh,J.hip)),f=J.f;[["L",1],["R",-1]].forEach(([sd,e])=>{const W=J.hip.map((v,k)=>v+u[k]*17+f[k]*9+(k?0:e*18.5));J[sd]=Object.assign({},J[sd],{wr:W,flat:{F:vn(u.map((v,k)=>-v*.75+f[k]*.15+(k?0:-e*.6))),N:vn(f.map((v,k)=>-v*.9+(k?0:-e*.35))),free:1}});});}
    if(o.f==="sidebend"&&o.mode==="heel") ["L","R"].forEach(sd=>{const g=J[sd];J[sd]=Object.assign({},g,{flat:{F:vn(vsub(g.wr,g.el)),N:[0,-1,0],free:1}});});
    // a lying leg curl: a handle under each side of the bench's head end for the hands; the roller lies on the backs of the ankles
    if(o.f==="legcurl"){const q=props.find(z=>z.k==="cyl"&&z.col==="plate"&&z.r>4&&z.r<6);if(q){const A=J.L.leg.an,K=J.L.leg.kn||A,d=vn([0,A[1]-K[1],A[2]-K[2]]),c=[0,(q.a[1]+q.b[1])/2,(q.a[2]+q.b[2])/2],v=vsub(c,[0,A[1],A[2]]),al=dt(v,d),n=vsub(v,d.map(x=>x*al)),nl=Math.hypot(...n)||1,sh=n.map(x=>-x/nl*(o.mode==="seated"?2.5:5.4));["a","b"].forEach(k=>{q[k]=q[k].map((x,i)=>x+(i?sh[i]:0));});}
      if(o.mode==="standing"&&hands.length){const W=hands[0].at;props.push(...bar3(W[1],W[2],sw*g+5,0,1));}
      if(!o.mode||o.mode==="lying") ["L","R"].forEach(sd=>{const h=hands.find(z=>z.sd===sd);if(!h) return;const [x,y,z]=h.at;props.push({k:"cyl",a:[x-6,y,z],b:[x+6,y,z],r:1.5,col:"bar",grip:1,fixed:1,side:sd,mode:"over"},{k:"cyl",a:[Math.sign(x)*8,y,z],b:[Math.sign(x)*8,J.sh[1]-13,z-8],r:1.5,col:"bar"},{k:"cyl",a:[Math.sign(x)*8,y,z],b:[x,y,z],r:1.5,col:"bar"});});}
    // a leg machine's lever: one arm each side of the legs from the knee's axis to the roller (one down the middle ran through the shins)
    if(o.f==="legcurl"||o.f==="legext"){const q=props.find(z=>z.k==="cyl"&&z.col==="plate"&&z.r>4&&z.r<6),K=J.L.leg.kn;if(q&&K){for(let i=props.length-1;i>=0;i--){const z=props[i];if(z!==q&&!z.grip&&(z.k==="cyl"||z.k==="sph")&&Math.abs((z.a||z.c)[1]-K[1])<4&&Math.abs((z.a||z.c)[2]-K[2])<4) props.splice(i,1);}
      [-1,1].forEach(e=>{const x=e*17;props.push({k:"cyl",a:[x,K[1],K[2]],b:[x,q.a[1],q.a[2]],r:1.5,col:"bar"},{k:"cyl",a:[x-1.5,K[1],K[2]],b:[x+1.5,K[1],K[2]],r:3.4,col:"pad"});});q.a=[-17,q.a[1],q.a[2]];q.b=[17,q.b[1],q.b[2]];}}
    // a hack squat, a pendulum, a V-squat: the hands hold a handle beside each shoulder pad
    if(o.f==="machsquat"&&/^(hack|pendulum|vsquat)$/.test(o.mode||"hack")){const u=vn(vsub(J.sh,J.hip)),f=J.f,at=(a,b,x)=>[x||0,J.sh[1]+u[1]*a+f[1]*b,J.sh[2]+u[2]*a+f[2]*b];
      for(let i=props.length-1;i>=0;i--) if(props[i].grip) props.splice(i,1);
      ["L","R"].forEach(sd=>{const e=Math.sign(J[sd].wr[0])||1,W=at(-1,9,e*23),S=[e*sw,J.sh[1],J.sh[2]],E=ik3(v3(...S),v3(...W),SEG.ua,SEG.fa,v3(e*.3,-u[1]+f[1]*.3,-u[2]+f[2]*.3)),fa=vn(vsub(W,[E.x,E.y,E.z])),c=W.map((v,k)=>v+fa[k]*6.5),ax=vn([0,fa[2],-fa[1]]);J[sd]=Object.assign({},J[sd],{el:[E.x,E.y,E.z],wr:W});
        props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*6),b:c.map((v,k)=>v+ax[k]*6),r:1.5,col:"rub",grip:1,fixed:1,side:sd,mode:"neutral"},{k:"cyl",a:c.map((v,k)=>v+ax[k]*6*(ax[2]>0?-1:1)),b:at(9,9,e*23),r:1.3,col:"bar"});});}
    // a leg press: the hands hold a grip beside each hip, across the forearm
    if(o.f==="legpress") hands.forEach(h=>{const [x,y,z]=h.at,X=Math.sign(x)*Math.max(Math.abs(x),21),fa=h.fa,ax=vn([0,fa[2],-fa[1]]),e=q=>[X,y+ax[1]*q,z+ax[2]*q];props.push({k:"cyl",a:e(-6),b:e(6),r:1.5,col:"rub",grip:1,fixed:1,side:h.sd,mode:"neutral"},{k:"cyl",a:e(ax[1]<0?6:-6),b:[X*.62,Math.max(4,y-15),z-2],r:1.4,col:"bar"});});
    // a pullover machine's bar in both hands; a rotary torso's handle in front of each shoulder, turning with the chest
    if(o.f==="pullover"&&o.mode==="machine"){for(let i=props.length-1;i>=0;i--) if(props[i].grip) props.splice(i,1);const h=hands.map(q=>q.at),c=mid2(),y=(h[0][1]+h[1][1])/2,z=(h[0][2]+h[1][2])/2;props.push({k:"cyl",a:[Math.abs(h[0][0])+12,y,z],b:[-Math.abs(h[0][0])-12,y,z],r:1.5,col:"bar",grp:"bb",grip:1,mode:"over",side:"B"});}
    if(o.f==="twist"&&o.mode==="machine"){for(let i=props.length-1;i>=0;i--) if(props[i].grip) props.splice(i,1);const f=J.f,lt=[f[2],0,-f[0]],e0=dt(vsub(J.L.sh||J.L.el,J.sh),lt)>=0?1:-1;
      [["L",e0],["R",-e0]].forEach(([sd,e])=>{const S=J[sd].sh||J.sh.map((v,k)=>v+lt[k]*e*sw),W=J.sh.map((v,k)=>v+lt[k]*e*(sw+3)+f[k]*25-(k===1?15:0)),E=ik3(v3(...S),v3(...W),SEG.ua,SEG.fa,v3(lt[0]*e*.45-f[0]*.3,-1,lt[2]*e*.45-f[2]*.3)),el=[E.x,E.y,E.z],fa=vn(vsub(W,el)),c=W.map((v,k)=>v+fa[k]*6.5);J[sd]=Object.assign({},J[sd],{el,wr:W});hands.forEach(h=>{if(h.sd===sd){h.at=c;h.fa=fa;}});
        const ax=vn(vsub([0,1,0],fa.map(x=>x*fa[1])));props.push({k:"cyl",a:c.map((v,k)=>v-ax[k]*7),b:c.map((v,k)=>v+ax[k]*7),r:1.6,col:"rub",grip:1,fixed:1,side:sd,mode:"neutral"});});J.pole=[.45,-1,-.3];}
    // an ab wheel on its axle, a hand on each end of it
    if(o.f==="plank"&&o.mode==="wheel"){const c=mid2(),h=hands[0].at,R0=9*BK.s;props.length=0;props.push({k:"cyl",a:[-3,h[1],h[2]],b:[3,h[1],h[2]],r:R0,col:"plate",grp:"bb"},{k:"cyl",a:[-19,h[1],h[2]],b:[19,h[1],h[2]],r:1.5,col:"bar",grip:1,grp:"bb"});}
    // a bicycle crunch turns the chest: one elbow toward the other side's knee, the hips staying square
    if(o.f==="bicycle"){const u=vn(vsub(J.sh,J.hip)),f0=J.f,ph1=(o.mode==="oblique"?0:lerp(-30,30,p.t))*R,c=Math.cos(ph1),sn=Math.sin(ph1);if(o.mode==="oblique") J.pf=vn([.58,f0[1]*.8,f0[2]*.8]);else{const rt=q=>{const d=vsub(q,J.sh),x=d[0],b=dt(d,f0),x2=x*c+b*sn,b2=b*c-x*sn;return q.map((v,k)=>v+(k?0:x2-x)+f0[k]*(b2-b));};
      J.pf=f0;J.f=f0.map((v,k)=>v*c+(k?0:sn));["L","R"].forEach(sd=>{J[sd]=Object.assign({},J[sd],{el:rt(J[sd].el),wr:rt(J[sd].wr)});});}}
    J.reach=(o.f==="plank"&&o.mode==="birddog")||o.f==="walls"?1:0;
    // a 45-degree back extension: two pads across the top of the thighs, the feet on a plate with a roller behind the ankles, one frame
    if(o.f==="hipext"&&(o.mode||"hyper")==="hyper"){for(let i=props.length-1;i>=0;i--) if(!props[i].grip) props.splice(i,1);const a=J.L.leg.an,h=J.hip,d=vn([0,h[1]-a[1],h[2]-a[2]]),n=[0,-d[2],d[1]],at=(l,k,x)=>[x||0,h[1]+d[1]*l+n[1]*k,h[2]+d[2]*l+n[2]*k],L=Math.hypot(h[1]-a[1],h[2]-a[2]),fr=J.f[1]*n[1]+J.f[2]*n[2]<0&&p.t<.5?1:1;
      const sg=J.f[2]>=0?1:-1,K=k=>k*(n[1]<0?1:-1);[-1,1].forEach(e=>box3(at(-11,K(13.5),e*8.5),[7,3.4,10],"pad",[1,0,0],n,d));
      const m0=at(-11,K(17)),b0=at(-L-3,K(17));props.push({k:"cyl",a:m0,b:b0,r:2.4,col:"bar"});box3([0,m0[1]/2,m0[2]],[2.5,m0[1]/2,2.5],"pad");box3([0,1.5,m0[2]],[22,1.5,3],"pad");box3([0,b0[1]/2,b0[2]],[2.5,b0[1]/2,2.5],"pad");box3([0,1.5,b0[2]],[22,1.5,3],"pad");
      box3(at(-L-8.5,K(4)),[17,1.4,13],"plate",[1,0,0],d,n);const r=at(-L+7,K(-6.8));props.push({k:"cyl",a:[-17,r[1],r[2]],b:[17,r[1],r[2]],r:3.4,col:"pad"});}
    // an ab machine's two levers turn on one crossbar
    if(o.f==="crunch"&&o.mode==="machine"){const c=P3({x:-21,y:j.H.y-24*BK.s},0),X=Math.max(Math.abs(J.L.wr[0]),Math.abs(J.R.wr[0]));props.push({k:"cyl",a:[-X-2,c[1],c[2]],b:[X+2,c[1],c[2]],r:2.2,col:"bar"});}
    // a decline bench's foot roller lies across both ankles
    if(o.f==="crunch"&&F.M[o.mode||"crunch"].dec) props.forEach(q=>{if(q.k==="cyl"&&Math.abs(q.r-4.5)<.1){q.a=[-16,q.a[1],q.a[2]];q.b=[16,q.b[1],q.b[2]];}});
    // a kettlebell held upside down by its horns (the halo): each hand round its own horn, upright, the palms facing, and
    // the handle across their tops (one short handle across both hands turned the wrists 100° and made the hands hunt)
    if(o.f==="halo"){const hz=["L","R"].map(sd=>hands.find(h=>h.sd===sd)).filter(Boolean),gi=props.findIndex(q=>q.grip&&q.side==="B");
      if(hz.length===2&&gi>=0){const grp=props[gi].grp,a=F.tip(p.t),q=(h,d)=>h.at.map((v,k)=>v+a[k]*d);props.splice(gi,1);hz.forEach(h=>props.push({k:"cyl",a:q(h,-5),b:q(h,5),r:1.3,col:"bar",grp,grip:1,mode:"neutral",side:h.sd,kind:"kb"}));
        props.push({k:"cyl",a:q(hz[0],-5),b:q(hz[1],-5),r:1.3,col:"bar",grp});}}
    rig3({props,o,name,J,F,p,t:p.t,j,hands,P3,sw,g});dress(props,o);
    // walls as wide as a person leaning on them, a bench as wide as the hands on it, and one block under each hand
    if(o.f==="pushup") props.filter(q=>q.k==="obox"&&q.col==="block").forEach(q=>{
      if(o.deficit){const c=q.c,h=q.h;["L","R"].forEach((sd,i)=>{const W=J[sd].wr,b=i?{k:"obox",u:q.u,v:q.v,w:q.w,col:q.col,e:q.e}:q;b.c=[W[0],c[1],W[2]+7];b.h=[10,h[1],13];if(i) props.push(b);});}
      else if(o.wall||o.hspu){q.h=[55,q.h[1],q.h[2]];q.wall=Math.sign(J.hip[2]-q.c[2])||1;}else if(o.hands) q.h=[44,q.h[1],q.h[2]];});
    if(o.f==="sissy"&&o.mode==="wall") props.forEach(q=>{if(q.k==="prism"&&Math.abs(q.A[0][1]-q.A[2][1])>150){q.A=q.A.map(v=>[55,v[1],v[2]]);q.B=q.B.map(v=>[-55,v[1],v[2]]);q.col="block";q.wall=Math.sign(J.hip[2]-q.A[0][2])||1;}});J.seat=o.f!=="rowsup"||/^(iso|low|high)$/.test(o.mode||"")?(()=>{const h=J.hip,t=J.L.leg.kn,u=vn(vsub(J.sh,J.hip));return t&&u[1]>.8&&Math.abs(t[1]-h[1])<16&&props.some(q=>(q.fit&&!q.fit.of&&q.v[1]>.9)||(q.col==="pad"&&q.k==="prism"&&Math.max(...q.A.map(v=>v[1]))<h[1]-4&&Math.max(...q.A.map(v=>v[1]))>h[1]-22&&Math.min(...q.A.map(v=>v[2]))<h[2]+4&&Math.max(...q.A.map(v=>v[2]))>h[2]+4))?1:0;})():0;
    // the flat figure's near side works (a one-arm row, a kickback); the 3D view opens on the person's right, so a side view
    // is mirrored: the working arm and leg are the near ones there too
    if(lat){const X=q=>q&&[-q[0],q[1],q[2]],W={L:"R",R:"L"},lm=L=>Object.assign({},L,{sh:X(L.sh),el:X(L.el),wr:X(L.wr),flat:L.flat&&Object.assign({},L.flat,{F:X(L.flat.F),N:X(L.flat.N)}),leg:Object.assign({},L.leg,{an:X(L.leg.an),toe:X(L.leg.toe),kn:X(L.leg.kn)})});
      const l=lm(J.L),r=lm(J.R);J.L=r;J.R=l;J.hip=X(J.hip);J.sh=X(J.sh);J.f=X(J.f);if(J.pf) J.pf=X(J.pf);if(J.ctrl) J.ctrl=X(J.ctrl);
      props.forEach(q=>{["a","b","c","u","v","w"].forEach(k=>{if(q[k]) q[k]=X(q[k]);});["A","B"].forEach(k=>{if(q[k]) q[k]=q[k].map(X);});["side","ta","tb"].forEach(k=>{if(W[q[k]]) q[k]=W[q[k]];});});}
    return {J,props,t:p.t,ph:p.ph,fault,cyc:((s%T3)+T3)%T3,T:T3,bad:!!bad};}
  // what each piece of equipment is made of: a narrow bar is painted steel tube, a slab off the floor is a cushion, and
  // what stands on the floor as a block (a step, a box, a wall) is neither
  const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],vn=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
  // ---- the machines' construction in 3D. The figure draws a machine as a few flat shapes; here each is built the way a gym's
  // is: square steel tube on a base with rubber feet, cushions on a backing board, a weight stack of separate plates that
  // rise on their guide rods as the cable or lever pulls, pulley wheels, and discs on horns where it is plate-loaded ----
  function rig3(C){const {props,o,name,J,F,p,j,hands,P3,sw,g}=C,f=o.f,m=o.mode||"",R3=[1,0,0];
    const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],add=(a,b,s)=>a.map((v,k)=>v+b[k]*(s===undefined?1:s)),mid=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*(t===undefined?.5:t));
    const box=(c,h,col,u,v,w,e)=>props.push({k:"obox",c,u:u||R3,v:v||[0,1,0],w:w||[0,0,1],h,col,e});
    const rod=(a,b,r,col,x)=>props.push(Object.assign({k:"cyl",a,b,r,col:col||"bar"},x||{}));
    // a square steel tube from a to b, w wide and h high, its ends run on by e so that two meet at a corner
    const tube=(a,b,w,h,e,col)=>{const d=vn(vsub(b,a)),L=Math.hypot(...vsub(b,a))/2+(e||0),u=Math.abs(d[1])>.94?R3:vn(cr([0,1,0],d)),v=cr(d,u);props.push({k:"obox",c:mid(a,b),u,v,w:d,h:[(w||4)/2,(h||w||4)/2,L],col:col||"frame"});};
    // a cushion about c (thin along v unless told), on its backing board, on the side dn (-1: below / behind)
    // (fit: the 3D view slides it, board and all, along its thickness until it carries the body, wherever this body's skin is)
    let fitN=0;const cush=(c,h,u,v,w,dn,fit)=>{const V=v||[0,1,0],g=++fitN;box(c,h,"pad",u,v,w);if(fit) props[props.length-1].fit={g,s:dn>0?-1:1,m:fit>1?fit:9};if(dn){box(add(c,V,dn*(h[1]+.6)),[h[0]*.9,.8,h[2]*.94],"block",u,v,w,.3);if(fit) props[props.length-1].fit={g,of:1};}};
    // the tube just built carries the cushion before it: its near end goes along when the cushion is fitted
    const arm=()=>{props[props.length-1].fit={g:fitN,of:1,arm:1};};
    // the pad the upper arms lie on, in front of the chest (a preacher bench, a triceps machine): a1..a2 cm down the arm
    const armPad=(a1,a2,X,th)=>{const E=[0,(J.L.el[1]+J.R.el[1])/2,(J.L.el[2]+J.R.el[2])/2],S=[0,J.sh[1],J.sh[2]],d=vn(vsub(E,S)),n=[0,d[2],-d[1]],c=add(add(S,d,(a1+a2)/2),n,-(4.6+(th||3)));cush(c,[X||22,th||2.6,(a2-a1)/2],R3,n,d,0,9);props[props.length-1].fit.on="arm";return {c,d,n,b:add(c,n,-(th||3)-1.4)};};
    // where a roller of radius r lies in the crease of the hips: on the front of the trunk and on the thighs at once
    const crease=r=>{const kn=mid(J.L.leg.kn,J.R.leg.kn),th=vn([0,kn[1]-J.hip[1],kn[2]-J.hip[2]]),tr=vn([0,J.hip[1]-J.sh[1],J.hip[2]-J.sh[2]]),n1=[0,tr[2],-tr[1]],n2=[0,th[2],-th[1]],bs=vn(add(n1,n2));return add(J.hip,bs,(12.2+r)/Math.max(.62,dt(bs,n1)));};
    // a tube across the floor with a rubber foot at each end
    const foot=(z,X,x0)=>{const c=x0||0;box([c,2.6,z],[X,1.9,2.7],"frame");[-1,1].forEach(e=>box([c+e*(X-1.2),2,z],[2,2,3.1],"rub",undefined,undefined,undefined,.5));};
    const rail=(a,b,w)=>tube([a[0],3,a[1]],[b[0],3,b[1]],w||5,4,1);
    const wheel=(c,ax,r)=>{const R=r||4.6;rod(add(c,ax,-1.1),add(c,ax,1.1),R,"rub");rod(add(c,ax,-1.7),add(c,ax,1.7),R*.42,"bar");};
    const cable=(a,b,tb)=>rod(a,b,.45,"rub",tb?{tb}:null);
    // discs on a sleeve that runs out from c along d
    const horn=(c,d,n,r,L)=>{const q=n||2,len=L||4+q*3.6;rod(c,add(c,d,len+3),1.5,"bar");for(let i=0;i<q;i++) rod(add(c,d,3+i*3.7),add(c,d,6.2+i*3.7),r||17,"plate");};
    // the weight stack: its broad face across ax, at (x, z), lifted by rise, in its own frame up to Ht
    const stack=(x,z,rise,Ht,ax,base)=>{const A=ax||R3,D=cr(A,[0,1,0]),at=(a,y,d)=>[x+A[0]*a+D[0]*(d||0),y,z+A[2]*a+D[2]*(d||0)],H=Ht||138,n=13,ph=3.3,sel=6,r=Math.max(0,Math.min(H-n*ph-26,rise));
      [-1,1].forEach(e=>{box(at(e*13.2,H/2),[1.7,H/2,3.4],"frame",A,[0,1,0],D);rod(at(e*6,4),at(e*6,H-2),.75,"bar");box(at(e*13.2,1.3),[2.2,1.3,8.5],"rub",A,[0,1,0],D,.5);});
      box(at(0,H-1),[14.9,2,3.4],"frame",A,[0,1,0],D);box(at(0,3),[13,1.6,5.4],"frame",A,[0,1,0],D);
      for(let i=0;i<n;i++){const up=i>=n-sel,y=5+ph*(i+.5)+(up?r:0);box(at(0,y),[9.6,ph/2-.16,5.6],i===n-1?"plate":"stack",A,[0,1,0],D,.35);if(i%2) box(at(-6.6,y,5.7),[1.3,.5,.12],"frame",A,[0,1,0],D,.05);}
      const yp=5+ph*(n-sel+.5)+r;rod(at(0,yp,5.4),at(0,yp,8.4),.6,"bar");const yt=5+ph*n+r;rod(at(0,yt),at(0,yt+5),1.5,"bar");return at(0,yt+5);};
    const drop=q=>{for(let i=props.length-1;i>=0;i--) if(q(props[i])) props.splice(i,1);};
    const isStack=q=>q.k==="obox"&&q.col==="pad"&&Math.abs(q.h[1]-62)<.1,isLift=q=>q.k==="obox"&&q.col==="plate"&&Math.abs(q.h[1]-8)<.1&&Math.abs(q.h[2]-7)<.1&&f!=="hipmach";
    const S=props.filter(isStack).map(b=>{const l=props.filter(isLift).sort((a,c)=>Math.hypot(a.c[0]-b.c[0],a.c[2]-b.c[2])-Math.hypot(c.c[0]-b.c[0],c.c[2]-b.c[2]))[0],s=props.filter(q=>q.k==="sph"&&q.col==="bar"&&q.r<4).sort((a,c)=>Math.hypot(a.c[0]-b.c[0],a.c[2]-b.c[2])-Math.hypot(c.c[0]-b.c[0],c.c[2]-b.c[2]))[0];return {x:b.c[0],z:b.c[2],rise:l?Math.max(0,l.c[1]-9):0,P:s?s.c.slice():[b.c[0],200,b.c[2]]};});
    const ext=(q,i)=>{if(q.k==="prism"){const v=q.A.concat(q.B).map(w=>w[i]);return [Math.min(...v),Math.max(...v)];}if(q.k==="obox"){const r=Math.abs(q.u[i])*q.h[0]+Math.abs(q.v[i])*q.h[1]+Math.abs(q.w[i])*q.h[2];return [q.c[i]-r,q.c[i]+r];}const a=q.a||q.c,b=q.b||q.c;return [Math.min(a[i],b[i])-(q.k==="sph"?q.r:0),Math.max(a[i],b[i])+(q.k==="sph"?q.r:0)];};
    const slabs=()=>props.filter(q=>(q.k==="prism"||q.k==="obox")&&q.col==="pad");
    // the figure's seat (a level slab) and the post under it, for a machine that gets its own
    const seatOf=()=>slabs().filter(q=>{const y=ext(q,1),z=ext(q,2);return y[1]-y[0]<8&&y[1]<60&&y[0]>20&&z[1]-z[0]>20;})[0],
      thin=q=>(q.k==="prism"||q.k==="obox")&&q.col==="pad"&&ext(q,0)[1]-ext(q,0)[0]<9&&ext(q,2)[1]-ext(q,2)[0]<9;
    // a seat on its post, on a rail along the floor from z0 to z1 with a foot at each end
    const chair=(z0,z1,X)=>{const s=seatOf();if(!s) return null;const y=ext(s,1),z=ext(s,2);if(["legext","legcurl","calf"].indexOf(f)>=0) z[1]=Math.min(z[1],J.L.leg.kn[2]-13);const zc=(z[0]+z[1])/2;drop(q=>q===s||(thin(q)&&ext(q,1)[0]<2&&ext(q,1)[1]<y[1]&&ext(q,2)[1]>z[0]-2&&ext(q,2)[0]<z[1]+2));
      cush([0,(y[0]+y[1])/2,zc],[Math.min(17,Math.max(14,(ext(s,0)[1]-ext(s,0)[0])/2)),(y[1]-y[0])/2,(z[1]-z[0])/2],0,0,0,-1,1);tube([0,3,zc],[0,y[0]+3,zc],6,7);if(z1!=null){rail([0,z0],[0,z1]);foot(z0,X||24);foot(z1,X||24);}return {y0:y[0],y1:y[1],z0:z[0],z1:z[1],zc};};
    // the backrest: the figure's sloping or upright slab as a cushion on its board, and a strut from it
    const backOf=()=>slabs().filter(q=>q.k==="prism"&&ext(q,1)[1]-ext(q,1)[0]>36&&ext(q,0)[1]-ext(q,0)[0]>18)[0];
    const backrest=(W,noDrop)=>{const b=backOf();if(!b) return null;const u=vn([0,J.sh[1]-J.hip[1],J.sh[2]-J.hip[2]]),q=b.A.map(v=>({a:v[1]*u[1]+v[2]*u[2],n:v[2]*u[1]-v[1]*u[2]})),a0=Math.min(...q.map(x=>x.a)),a1=Math.max(...q.map(x=>x.a)),n0=Math.min(...q.map(x=>x.n)),n1=Math.max(...q.map(x=>x.n));if(n1-n0>14) return null;
      const at=(a,n)=>[0,a*u[1]-n*u[2],a*u[2]+n*u[1]],fw=[0,-u[2],u[1]];if(!noDrop) drop(x=>x===b);cush(at((a0+a1)/2,(n0+n1)/2),[W||15,(n1-n0)/2,(a1-a0)/2],R3,fw,u,-1,!noDrop);return {at:(k,n)=>at(a0+(a1-a0)*k,n0+3-(n||0)),u,top:at(a1,n0-2),fw};};
    const pvOf=()=>{const q=props.find(x=>x.k==="cyl"&&x.tb&&!x.grip);if(!q) return null;const W=J[q.tb].wr,da=Math.hypot(...vsub(q.a,W)),db=Math.hypot(...vsub(q.b,W));return (da>=db?q.a:q.b).slice();};
    const grips=()=>props.filter(q=>q.grip),sgn=v=>Math.sign(v)||1,handAt=sd=>{const h=hands.find(x=>x.sd===sd);return h?h.at:J[sd].wr;};
    // the bearing a lever turns in: a steel hub on its axle
    const hub=(c,ax,r)=>{rod(add(c,ax,-3),add(c,ax,3),r||4,"frame");rod(add(c,ax,-3.6),add(c,ax,3.6),1.6,"bar");};
    // the two levers of a machine: from each pivot (x out by dx from the hand) to the hand's handle, with discs on a horn part of the way along
    const levers=(pv,o2)=>{const q=o2||{};["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]),X=Math.abs(W[0])+(q.dx===undefined?8.5:q.dx),a=[e*X,pv[1],pv[2]],b=[e*X,W[1],W[2]];tube(a,b,3.6,4.6,2);hub(a,R3,4.2);rod(b,[W[0],W[1],W[2]],1.5,"bar",{ta:sd,tb:sd});if(q.horn) horn(add(mid(a,b,q.horn),[e*2,0,0]),[e,0,0],q.n||2,q.r||15);});const X=Math.max(...["L","R"].map(sd=>Math.abs(handAt(sd)[0])))+(q.dx===undefined?8.5:q.dx);if(!q.open) rod([-X,pv[1],pv[2]],[X,pv[1],pv[2]],1.8,"bar");return X;};   // (open: no axle across, where the elbows are)


    // a column with the pulley P on its carriage, on the side d from the lifter, the stack behind it, the cable over the top
    const tower=(P,d,ax,rise,Ht)=>{const col=add(P,d,9),Sx=add(col,d,14.5),top=stack(Sx[0],Sx[2],rise,Ht,ax),side=cr(d,[0,1,0]);
        tube([col[0],0,col[2]],[col[0],Ht,col[2]],6,6);tube([col[0],Ht-1,col[2]],[Sx[0],Ht-1,Sx[2]],5,4,3);
        tube([col[0],3,col[2]],[Sx[0],3,Sx[2]],6,4,2);[-1,1].forEach(e=>tube(add([col[0],2.6,col[2]],side,e*3),add(add([col[0],2.6,col[2]],side,e*24),d,-7),5,4,1));[-1,1].forEach(e=>box(add(add([col[0],2,col[2]],side,e*24),d,-7),[2.6,2,3],"rub",0,0,0,.5));
        // the carriage on the column, the pulley in its fork
        box([col[0],P[1],col[2]],[4.4,6.5,4.4],"block",0,0,0,1);[-1,1].forEach(e=>tube(add([col[0],P[1],col[2]],side,e*2.2),add(P,side,e*2.2),1,4,1,"frame"));wheel(P,side,4.4);
        const tp=[col[0]-d[0]*4.6,Ht-6,col[2]-d[2]*4.6];if(P[1]<Ht-24) cable(add(P,d,2),tp);wheel(add(tp,d,3),side,3);const t2=[Sx[0],Ht-6,Sx[2]];cable(tp,t2);wheel(add(t2,[0,-2,0]),side,3);cable(t2,top);};
    // ---- cable stations: a column with the pulley on its carriage, the stack behind it, the cable over the top ----
    if(S.length&&["pulldown","mpress","cablerow"].indexOf(f)<0){const tall=props.some(q=>thin(q)&&ext(q,1)[1]>180);
      S.forEach(s=>{const P=s.P;
        // a crossover's towers stand outside the hands' widest reach, so the cable always pulls outward
        if((f==="cablefly"||f==="machfly")&&Math.abs(P[0])>40){const old=P.slice(),nx=sgn(P[0])*94,k=nx-P[0];P[0]=nx;s.x+=k;props.forEach(q=>{if(isStack(q)||isLift(q)){if(Math.abs(q.c[0]-(s.x-k))<1) q.c=add(q.c,[k,0,0]);}else if(q.k==="sph"){if(Math.hypot(...vsub(q.c,old))<1) q.c=P.slice();}else if(q.k==="cyl"&&!q.grip) ["a","b"].forEach(n=>{const v=q[n];if(Math.hypot(...vsub(v,old))<1) q[n]=P.slice();else if(Math.abs(v[0]-s.x+k)<1.5&&Math.abs(v[2]-s.z)<1.5||Math.abs(v[0]-old[0])<3.5&&Math.abs(v[1]-old[1])<1&&Math.abs(v[2]-old[2])<3.5) q[n]=add(v,[k,0,0]);});else if(thin(q)&&Math.abs((ext(q,0)[0]+ext(q,0)[1])/2-s.x+k)<20) q.A=q.A.map(v=>add(v,[k,0,0])),q.B=q.B.map(v=>add(v,[k,0,0]));});}
        const DZ={lateral:m==="y"?40:28,chop:36,extrot:18,cablefly:m==="rear"?-58:m==="cross"?26:0}[f]||0;if(DZ){const old=P.slice(),dz=DZ,near=v=>Math.hypot(...vsub(v,old))<1;P[2]+=dz;props.forEach(q=>{if(isStack(q)||isLift(q)){if(Math.abs(q.c[0]-s.x)<1) q.c=add(q.c,[0,0,dz]);}else if(q.k==="sph"){if(near(q.c)) q.c=P.slice();}else if(q.k==="cyl"&&!q.grip) ["a","b"].forEach(n=>{const v=q[n];if(near(v)||Math.abs(v[0]-s.x)<1.5&&Math.abs(v[2]-s.z)<1.5||Math.hypot(...vsub(v,old))<3.6) q[n]=add(v,[0,0,dz]);});else if(thin(q)&&Math.abs((ext(q,0)[0]+ext(q,0)[1])/2-s.x)<20) q.A=q.A.map(v=>add(v,[0,0,dz])),q.B=q.B.map(v=>add(v,[0,0,dz]));});s.z+=dz;}
        const dx=s.x-P[0],dz=s.z-P[2],d=Math.abs(dx)>Math.abs(dz)?[sgn(dx),0,0]:[0,0,sgn(dz)],ax=[Math.abs(d[2]),0,Math.abs(d[0])];
        drop(q=>(isStack(q)||isLift(q))&&Math.hypot(q.c[0]-s.x,q.c[2]-s.z)<1);
        drop(q=>q.k==="sph"&&q.col==="bar"&&Math.hypot(...vsub(q.c,P))<1);
        drop(q=>q.k==="cyl"&&!q.grip&&!q.tb&&!q.ta&&q.r<.75&&[q.a,q.b].some(v=>Math.hypot(v[0]-s.x,v[2]-s.z)<1.5));
        drop(q=>q.k==="cyl"&&q.col==="pad"&&q.r>=5&&q.r<=6&&Math.hypot(...vsub(q.a.map((v,k)=>(v+q.b[k])/2),P))<3);
        drop(q=>thin(q)&&ext(q,1)[1]>90&&Math.hypot((ext(q,0)[0]+ext(q,0)[1])/2-s.x,(ext(q,2)[0]+ext(q,2)[1])/2-s.z)<32);
        drop(q=>q.k==="obox"&&q.col==="pad"&&q.h[1]<4&&q.c[1]>190);
        tower(P,d,ax,s.rise,tall?Math.max(P[1]+15,212):Math.max(138,P[1]+20));});
      props.forEach(q=>{if(q.k==="cyl"&&!q.grip&&q.col==="bar"&&q.r<.75){q.r=.5;q.col="rub";}});
      // a curl, a pushdown, a front raise: both hands on one straight bar, one cable to its middle
      if(/rope|face pull|hammer/i.test(name)&&hands.length===2){const P=S[0].P,c=mid(J.L.wr,J.R.wr),d=vn(vsub(P,c)),K=add(c,d,Math.max(12,Math.abs(J.L.wr[0]-J.R.wr[0])*.5));drop(q=>q.k==="cyl"&&(q.tb||q.ta||Math.abs(q.r-1)<.05)&&!q.grip);cable(P,K,"L");rod(add(K,d,3),K,1.5,"bar",{ta:"L",tb:"L"});["L","R"].forEach(sd=>{const h=hands.find(x=>x.sd===sd),W=h.at,e=add(W,vn(vsub(W,K)),/rope/i.test(name)?3.5:8);rod(K,W,1.15,"block",{ta:"L",tb:sd});rod(W,e,1.15,"block",{ta:sd,tb:sd});rod(e,add(e,vn(vsub(W,K)),2.6),2.1,"rub",{ta:sd,tb:sd});if(/rope/i.test(name)&&!grips().some(q=>q.side===sd)){const v=vn(vsub(K,W));props.push({k:"cyl",a:add(W,v,-3.5),b:add(W,v,6),r:1.25,col:"block",grip:1,mode:"neutral",side:sd,grp:"rp"+sd,thumb:1});}});if(!/hammer/i.test(name)||true) grips().forEach(q=>{q.hid=1;});}
      const gs=grips(),P=S[0].P,cb=props.filter(q=>q.k==="cyl"&&q.tb&&q.col==="rub"&&q.r===.5);
      if(S.length===1&&!/rope|hammer|face|bayes|single|one-arm/i.test(name)){
        if(gs.length===2&&["curl","pushdown","frontraise","cablestand"].indexOf(f)>=0&&gs.every(q=>Math.abs(q.a[0]-q.b[0])>8)){const X=Math.max(...gs.map(q=>Math.max(Math.abs(q.a[0]),Math.abs(q.b[0]))))+4,c=mid(mid(gs[0].a,gs[0].b),mid(gs[1].a,gs[1].b)),md=gs[0].mode;drop(q=>gs.indexOf(q)>=0||cb.indexOf(q)>=0);props.push({k:"cyl",a:[X,c[1],c[2]],b:[-X,c[1],c[2]],r:1.4,col:"bar",grp:"bb",grip:1,mode:md,side:"B"});rod(add(c,vn(vsub(P,c)),5),c,1,"bar",{ta:"L",tb:"L"});cable(P,add(c,vn(vsub(P,c)),5),"L");}
        else if(cb.length===2&&gs.some(q=>Math.abs(q.a[0]-q.b[0])>40)){const q=gs.find(q=>Math.abs(q.a[0]-q.b[0])>40),c=mid(q.a,q.b);drop(x=>cb.indexOf(x)>=0);cable(P,c,"L");}}}
    // ---- a lat pulldown: the stack's frame carries a boom over the lifter; the cable drops to the middle of the bar ----
    if(f==="pulldown"){const s=S[0],one=!!J.one||hands.length<2;
      if(s){const pull=[0,221,3];const st=seatOf();drop(q=>!q.grip&&q!==st&&!(q.k==="cyl"&&q.grp==="bb"));
        const top=stack(0,84,s.rise,236);[-1,1].forEach(e=>tube([e*5.5,236,86],[e*5.5,236,-3],3.4,5,1));tube([-7,236,-3],[7,236,-3],4,5);
        const b=grips().length&&!one?[0,handAt("L")[1],handAt("L")[2]]:handAt(hands[0].sd);wheel([0,228,0],R3,5);wheel([0,228,72],R3,5);cable([0,233,0],[0,233,72]);cable([0,228,77],[0,228,84]);cable([0,228,84],top);cable([0,228,5],[b[0],b[1]+(one?3:4),b[2]],hands[0].sd);if(!one) rod([0,b[1]+4,b[2]],[0,b[1],b[2]],1.1,"bar",{ta:"L",tb:"L"});
        const c=chair(-22,84,26);const kn=J.L.leg.kn,ky=kn[1]+12.2,kz=kn[2]-5;tube([0,3,54],[0,ky+3,54],6,6);tube([0,ky+1,54],[0,ky+1,kz],4,4);rod([-21,ky,kz],[21,ky,kz],1.4,"bar");[-1,1].forEach(e=>rod([e*5,ky,kz],[e*20,ky,kz],5.5,"pad"));}
      else{ // plate-loaded: two levers from a frame in front, over the thighs
        const pv=[0,136,66],H=[...hands];const st=seatOf();drop(q=>!q.grip&&q!==st);const X=levers(pv,{});["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]),a=[e*X,pv[1],pv[2]],d=vn(vsub(a,[a[0],W[1],W[2]])),b=add(a,d,24);tube(a,b,3.6,4.6,2);horn(add(b,[e*2,0,0]),[e,0,0],2,15);tube([a[0],0,82],[a[0],pv[1]-3,pv[2]],4.5,5.5);});
        tube([-X,92,71],[X,92,71],4.5,4.5);chair(-22,82,X+3);const kn=J.L.leg.kn,ky=kn[1]+12.2,kz=kn[2]-5;tube([0,3,54],[0,70,54],6,6);rod([-21,ky,kz],[21,ky,kz],1.4,"bar");tube([0,ky+1,54],[0,ky+1,kz],4,4);[-1,1].forEach(e=>rod([e*5,ky,kz],[e*20,ky,kz],5.5,"pad"));tube([0,68,54],[0,92,70],4.5,4.5);}}
    // ---- a seated cable row: a long bench, a footplate under each foot, the low pulley between them ----
    if(f==="cablerow"&&S[0]){const s=S[0],P=[0,s.P[1],s.P[2]-6];drop(q=>!q.grip&&!(q.k==="cyl"&&q.tb));drop(q=>q.k==="cyl"&&q.tb);const top=stack(0,124,s.rise,140);
      cush([0,34.6,0],[14,3.4,28],0,0,0,-1);tube([0,28,-20],[0,28,100],6,6);tube([0,3,-20],[0,28,-20],6,6);tube([0,3,96],[0,28,96],6,6);foot(-20,22);foot(96,24);rail([0,96],[0,122]);
      ["L","R"].forEach(sd=>{const L=J[sd].leg,d=vn(vsub(L.toe,L.an)),kn=L.kn||J.hip,s0=vsub(kn,L.an),up=vn(add(s0,d,-dt(s0,d))),c=add(add(L.an,up,-8.6*BK.s),d,5);box(c,[7.5,1,14],"block",R3,up,d,.6);const e=sgn(L.an[0]);tube(add(c,up,-1.5),[0,28,Math.max(98,c[2]+6)],3.6,3.6,1);});
      tube([0,28,100],[0,P[1]+9,P[2]+3],5,5);wheel(P,R3,4.6);cable(add(P,[0,-4,0]),[0,P[1]-4,122]);wheel([0,P[1]-1,124],R3,3);cable([3,P[1],124],[3,132,124]);wheel([0,132,124],R3,3.4);cable([0,129,124],top);
      const hs=hands.map(h=>h.at),c=hs.length>1?mid(hs[0],hs[1]):hs[0],d=vn(vsub(P,c)),y=add(c,d,hs.length>1?9:4);hands.forEach(h=>{[-1,1].forEach(e=>rod(add(h.at,[0,e*6,e*2]),y,.8,"bar",{ta:h.sd,tb:h.sd}));});cable(P,y,hands[0].sd);}
    // ---- press machines: seat and backrest, two levers hung from a yoke over the shoulders (a shoulder press: from pivots behind them) ----
    if(f==="mpress"){const s=S[0],pv=pvOf(),b=backrest(15),keep=new Set(props.filter(q=>q.grip));const st=seatOf();drop(q=>!keep.has(q)&&q!==st&&!((q.k==="obox")&&(q.col==="pad"&&q.h[2]>20||q.col==="block")&&!isStack(q)));const zb=-54;
      const iso=m==="iso";if(m!=="shoulder"&&pv){const X=levers([0,pv[1],pv[2]],iso?{horn:.42,n:2,r:14}:{});[-1,1].forEach(e=>tube([e*X,pv[1]+2,pv[2]],[e*(X-6),pv[1]+2,zb],4,5,2));tube([-X+4,pv[1]+2,zb],[X-4,pv[1]+2,zb],5,5,2);tube([0,0,zb],[0,pv[1]+2,zb],7,7);if(!iso){const top=stack(0,zb-20,s.rise,150);wheel([0,146,zb-20],R3,3.6);cable([0,146,zb-16],[0,146,zb-3]);cable([0,143,zb-20],top);tube([0,148,zb-20],[0,148,zb],5,4,2);}else{[-1,1].forEach(e=>tube([e*X*.8,0,zb-6],[e*(X-6),pv[1]+2,zb],4.5,5));foot(zb-6,X);}}
      else if(m==="shoulder"){const y=118,z=zb+2;["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]),X=Math.abs(W[0])+9,a=[e*X,y,z],q=[e*X,W[1],W[2]];tube(a,q,4,5,2);hub(a,R3,4.4);rod(q,W,1.5,"bar",{ta:sd,tb:sd});});const X=Math.abs(handAt("L")[0])+9;tube([-X,y,z],[X,y,z],5,5);tube([0,0,z],[0,y+4,z],7,7);const top=stack(0,zb-20,s.rise,150);wheel([0,146,zb-20],R3,3.6);cable([0,143,zb-20],top);tube([0,120,zb-20],[0,120,z],5,4,2);}
      if(b){tube(b.at(.25),[0,b.at(.25)[1]-2,zb],4,4,1);tube(b.at(.8),[0,b.at(.8)[1],zb],4,4,1);}chair(18,zb-(iso?6:20),24);}
    // ---- row machines: a seat, a chest pad on its post, two plate-loaded levers ----
    if(f==="rowsup"&&/^(iso|low|high)$/.test(m)){const pv=P3(F.mpath(F.pose(0,0,false,o).H,F.pose(0,0,false,o).S,m).pivot,0),cp=props.find(q=>q.k==="cyl"&&q.col==="pad"&&Math.abs(q.r-3.5)<.1),cc=cp?mid(cp.a,cp.b):[0,92,15],st=seatOf();drop(q=>!q.grip&&q!==st);
      const zm=Math.max(pv[2]+(m==="high"?0:8),cc[2]+16);cush(cc,[13,3.2,13.5],R3,[0,0,-1],[0,1,0],-1,22);tube(add(cc,[0,0,4.2]),[0,cc[1],zm],4.5,4.5);arm();
      const X=levers(pv,{horn:m==="high"?0:.5,n:2,r:14});if(m==="high") ["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]),a=[e*X,pv[1],pv[2]],d=vn(vsub(a,[a[0],W[1],W[2]])),b=add(a,d,20);tube(a,b,3.6,4.6,2);horn(add(b,[e*2,0,0]),[e,0,0],2,14);});
      if(pv[1]>120){tube([0,0,zm],[0,pv[1],zm],7,7);tube([-X,pv[1],zm],[X,pv[1],zm],5,5,1);[-1,1].forEach(e=>tube([e*X,pv[1],pv[2]],[e*X,pv[1],zm],4,5,2));}else{[-1,1].forEach(e=>tube([e*X,0,zm+8],[e*X,pv[1],pv[2]],4.5,5.5));tube([0,0,zm],[0,Math.max(pv[1],cc[1]+4),zm],7,7);tube([-X,cc[1]-30,zm+3],[X,cc[1]-30,zm+3],4.5,4.5);}
      const c=chair(-20,zm+(pv[1]>120?16:8),X);if(c) ["L","R"].forEach(sd=>{const a=J[sd].leg.an;box([a[0],2.2,zm+3],[7,1,5],"block",0,0,0,.4);});if(pv[1]>120) tube([0,3,zm+15],[0,70,zm+2],5,5);}
    // ---- fly machines: seat, backrest or chest pad, the arms' overhead beam on a mast, the stack behind it ----
    if(f==="machfly"&&S.length===0){const bf=J.f[2]<0?-1:1,mast=props.find(q=>q.k==="obox"&&q.h[1]>60&&q.h[0]<5),beam=props.find(q=>q.k==="obox"&&q.h[0]>30&&q.h[1]<4);if(mast&&beam){const z=beam.c[2],y=beam.c[1];const zz=z-bf*(m==="rev"?-26:8);drop(q=>q===mast);tube([0,0,zz],[0,y+1,zz],7,7);tube([0,y,zz],[0,y,z],5,5,2);
        props.forEach(q=>{if(q.k==="cyl"&&Math.abs(q.r-1.8)<.05) q.r=2.3;else if(q.k==="cyl"&&q.tb&&Math.abs(q.r-1.6)<.05) q.b=add(q.b,[0,-9,0]);});
        if(m==="rev"){const c=[0,J.sh[1]-12,J.sh[2]+bf*17];cush(c,[13,3,15],R3,[0,0,-bf],[0,1,0],-1,1);tube([0,c[1],c[2]+bf*4],[0,c[1],zz],4.5,4.5);arm();}
        const t=C.t,zs=zz-bf*20*(m==="rev"?-1:1),top=stack(0,zs,18*(m==="deck"||m==="mfly"||m==="rev"?t:t),y+8);tube([0,y+7,zs],[0,y+7,zz],5,4,2);cable([0,y,zs],top);wheel([0,y,zs],R3,3.4);const b=backrest(15);if(b) [.25,.8].forEach(k=>tube(b.at(k),[0,b.at(k)[1],zz],4,4,1));chair(bf*20,zs,24);}}
    // ---- leg press: a carriage on two rails with discs on its horns, a wide footplate, the lifter's bucket seat ----
    if(f==="legpress"){const pl=props.find(q=>q.k==="prism"&&q.col==="plate"),g0=grips(),st=seatOf(),b=backrest(18);drop(q=>q!==st&&!q.grip&&!(q.k==="obox"&&(q.h[0]===18||q.col==="block"&&q.h[0]>16&&q.h[0]<17))&&q!==pl);
      const a=P3(F.pose(0,0,false,o).plate,0),z=P3(F.pose(m==="calf"?0:1,0,false,o).plate,0),P=P3(j.plate,0),d0=vsub(a,z),d=Math.hypot(...d0)>4?vn(d0):[0,Math.SQRT1_2,Math.SQRT1_2],n=cr(R3,d).map(v=>-v),dn=n[1]>0?n.map(v=>-v):n,sled=d[1]>.2;
      drop(q=>q===pl);const at=(c,al,dw,x)=>[x||0,c[1]+d[1]*al+dn[1]*dw,c[2]+d[2]*al+dn[2]*dw];
      box(at(P,2.4,0),[27,1.3,20],"block",R3,d,dn,1);
      for(let i=-3;i<=3;i++) box(at(P,1,i*5),[24,.35,.7],"stack",R3,d,dn,.2);
      if(sled){const T=at(a,26,24),B0=at(z,0,24),k=(B0[1]-4)/d[1],B=add(B0,d,-k);[-1,1].forEach(e=>{const X=e*31;tube([X,T[1],T[2]],[X,B[1],B[2]],4.5,6,2);rod([X,T[1]-dn[1]*4,T[2]-dn[2]*4],[X,B[1]-dn[1]*4,B[2]-dn[2]*4],1.4,"bar");tube([X,0,T[2]+2],[X,T[1],T[2]],5,5);box([X,2,T[2]+2],[3,2,4],"rub",0,0,0,.5);});tube([-31,T[1],T[2]],[31,T[1],T[2]],5,5);tube([-31,3,T[2]+2],[31,3,T[2]+2],5,4);tube([-31,B[1]+1,B[2]],[31,B[1]+1,B[2]],5,4);tube([0,3,B[2]],[0,3,T[2]+2],6,4);
        // the carriage
        [-1,1].forEach(e=>{tube(at(P,4,-14,e*24),at(P,6,20,e*31),4.5,4.5,1);tube(at(P,-6,19,e*31),at(P,22,19,e*31),4,4.5,1);tube(at(P,4,-14,e*24),at(P,22,19,e*31),4,4,1);horn(at(P,14,10,e*33),[e,0,0],3,20);});tube(at(P,5,-10,-24),at(P,5,-10,24),4,4);tube(at(P,5,12,-29),at(P,5,12,29),4,4);}
      else{const y=16;[-1,1].forEach(e=>{const X=e*20;tube([X,y,28],[X,y,a[2]+14],4,5,2);rod([X,y+3.6,28],[X,y+3.6,a[2]+14],1.2,"bar");tube([X,0,28],[X,y,28],4,4);tube([X,0,a[2]+14],[X,y,a[2]+14],4,4);tube([X,y+6,P[2]+4],[X*.8,P[1]+8,P[2]+4],4.5,4.5,1);tube([X,y+6,P[2]+18],[X*.8,P[1]+2,P[2]+4],3.6,3.6,1);box([X,y+5.5,P[2]+10],[3.4,2.4,12],"block",0,0,0,.8);});foot(28,24);foot(a[2]+14,24);tube([-20,y,a[2]+14],[20,y,a[2]+14],4,5);
        const top=stack(0,-66,(a[2]-P[2])*.7,140);cable([0,134,-66],top);wheel([0,134,-66],R3,3.4);if(b) [.2,.8].forEach(k=>tube(b.at(k),[0,b.at(k)[1],-59],4,4,1));}
      const c=chair(sled?-46:-30,28,24);if(b&&sled){const q=b.at(.75);tube(q,[0,3,q[2]+4],5,5);tube(b.at(.12),[0,22,-2],5,5);}
      if(c) [-1,1].forEach(e=>tube([e*12,c.y0-1.5,c.zc],[e*21,c.y0-1.5,c.zc],3.6,3.6,1));}
    // ---- hack squat, pendulum, V-squat: shoulder pads and a backrest on a carriage, discs on its horns, a sloped platform ----
    if(f==="machsquat"&&/^(hack|pendulum|vsquat)$/.test(m||"hack")){const M=m||"hack",u=vn(vsub(J.sh,J.hip)),fw=[0,-u[2],u[1]],at=(a,b,x)=>[x||0,J.sh[1]+u[1]*a+fw[1]*b,J.sh[2]+u[2]*a+fw[2]*b],T=Math.hypot(...vsub(J.sh,J.hip)),g0=grips();drop(q=>!q.grip);
      [-1,1].forEach(e=>{cush(at(8.6,-1,e*14.5),[5.2,2.8,9.5],R3,u,fw,1);tube(at(11,6,e*14.5),at(11,-17,e*14.5),3.6,3.6,1);tube(at(10,6,e*14.5),at(9,9,e*23),2.6,2.6,1);});tube(at(11,-17,-24),at(11,-17,24),4.5,4.5,1);
      if(M!=="vsquat"){cush(at(-T/2-2,-15.4),[15,3.2,T/2+7],R3,fw,u,-1);}
      const an=J.L.leg.an,pf=(z0,sl,y0)=>{const c=[0,y0,z0+5],w=[0,Math.sin(sl),Math.cos(sl)],v=[0,Math.cos(sl),-Math.sin(sl)];box(add(c,v,-1.4),[30,1.4,19],"block",R3,v,w,.6);for(let i=-3;i<=3;i++) box(add(c,w,i*5),[27,.3,.7],"stack",R3,v,w,.2);};
      if(M==="hack"){const a=P3(F.pose(0,0,false,o).H,0),b=P3(F.pose(1,0,false,o).H,0),d=vn(vsub(b,a)),dn=vn([0,-Math.abs(fw[1]),-fw[2]]),off=(c,k,w,x)=>[x||0,c[1]+d[1]*k+dn[1]*w,c[2]+d[2]*k+dn[2]*w];const T0=off(a,-60,25),B0=off(a,0,25),k=(B0[1]-3)/-d[1],B=off(a,k,25);
        [-1,1].forEach(e=>{const X=e*29;tube([X,T0[1],T0[2]],[X,B[1],B[2]],4.5,6,2);rod([X,T0[1]-dn[1]*4,T0[2]-dn[2]*4],[X,B[1]-dn[1]*4,B[2]-dn[2]*4],1.4,"bar");tube([X,0,T0[2]],[X,T0[1],T0[2]],5,5);box([X,2,T0[2]],[3,2,4],"rub",0,0,0,.5);const c=J.hip;tube(off(c,-T-6,21,X),off(c,6,21,X),4.2,4.4,1);horn(off(c,-T*.45,18,e*31),[e,0,0],3,20);});
        tube([-29,T0[1],T0[2]],[29,T0[1],T0[2]],5,5);tube([-29,3,T0[2]],[29,3,T0[2]],5,4);tube([0,3,T0[2]],[0,3,30],6,4);foot(30,28);[-T-4,-T*.4,4].forEach(q=>tube(off(J.hip,q,20,-29),off(J.hip,q,20,29),4,4));pf(0,0,8*BK.s);[-1,1].forEach(e=>tube([e*24,0,14],[e*24,8*BK.s-2,14],4,4));}
      else if(M==="pendulum"){const Pv=P3(F.path(F.M.pendulum,{x:0,y:-SEG.ankle}).pivot,0),y=Pv[1],z=Pv[2];[-1,1].forEach(e=>{const X=e*30;tube([X,0,z-26],[X,y,z],5,5);tube([X,0,z+22],[X,y,z],5,5);tube([X,3,z-28],[X,3,z+30],5,4);hub([e*25,y,z],R3,5);const h=[e*23,J.hip[1]+u[1]*6-fw[1]*19,J.hip[2]+u[2]*6-fw[2]*19],dd=vn(vsub([e*23,y,z],h));tube([e*23,y,z],h,4.5,5.5,2);tube(h,at(9,-19,e*23),4,4.5,1);const b=add([e*23,y,z],dd,26);tube([e*23,y,z],b,4.5,5.5,2);horn(add(b,[e*2,0,0]),[e,0,0],2,18);});rod([-33,y,z],[33,y,z],2.2,"bar");tube([-23,at(-T-2,-19)[1],at(-T-2,-19)[2]],[23,at(-T-2,-19)[1],at(-T-2,-19)[2]],4,4);tube([0,3,z+22],[0,3,24],6,4);tube([-30,3,z+22],[30,3,z+22],5,4);tube([-30,3,z-26],[30,3,z-26],5,4);foot(30,28);box([0,.6,5],[29,.6,19],"block",0,0,0,.4);}
      else{const Pv=P3(F.path(F.M.vsquat,{x:0,y:-SEG.ankle}).pivot,0),y=Pv[1],z=Pv[2]+6;[-1,1].forEach(e=>{const X=e*36;tube([X,0,z+20],[X,y,z],5,5);tube([X,0,z-16],[X,y,z],5,5);tube([X,3,z-22],[X,3,z+24],5,4);hub([e*31,y,z],R3,5);const q=at(6,-17,e*30),b=mid([e*30,y,z],q,.5);tube([e*30,y,z],q,4.5,5.5,2);tube(q,at(11,-17,e*24),4,4.5,1);horn(mid([e*32,y,z],[e*32,q[1],q[2]],.42),[e,0,0],2,15);});rod([-39,y,z],[39,y,z],2.2,"bar");tube([-36,3,z+20],[36,3,z+20],5,4);tube([-36,3,-26],[36,3,-26],5,4);[-1,1].forEach(e=>tube([e*36,3,-26],[e*36,3,z-16],5,4));}}
    // ---- a Smith machine: two steel guide rods, the frame behind them, a base and a top beam ----
    if(/smith/i.test(name)){const pr=props.filter(q=>q.k==="obox"&&q.col==="pad"&&q.h[0]===2&&q.h[1]>40);if(pr.length){const bar=props.find(q=>q.k==="cyl"&&q.grip),zb=bar?(bar.a[2]+bar.b[2])/2:pr[0].c[2],H=Math.max(...pr.map(q=>q.c[1]+q.h[1]));drop(q=>pr.indexOf(q)>=0);const Hf=f==="hipthrust"?150:Math.max(205,H),bk=-1;
        [-1,1].forEach(e=>{const X=e*62;rod([X,4,zb],[X,Hf-3,zb],1.5,"bar");tube([X,0,zb+bk*15],[X,Hf,zb+bk*15],6,6);tube([X,Hf-2,zb+4],[X,Hf-2,zb+bk*15],5,4,2);tube([X,3,zb+bk*34],[X,3,zb+36],6,4,1);[zb+bk*34,zb+36].forEach(z=>box([X,2,z],[3.6,2,3.6],"rub",0,0,0,.5));for(let y=30;y<Hf-14;y+=16) rod([X-e*2,y,zb+bk*15+3],[X-e*2,y,zb+bk*15+6.4],.9,"bar");if(bar){const y=(bar.a[1]+bar.b[1])/2;rod([X,y-5,zb],[X,y+5,zb],2.8,"frame");}});tube([-62,Hf,zb+bk*15],[62,Hf,zb+bk*15],6,5);tube([-62,3,zb+bk*34],[62,3,zb+bk*34],5,4);}}
    // ---- leg extension and leg curls ----
    if(f==="legext"||f==="legcurl"){props.forEach(q=>{if(q.k==="cyl"&&q.col==="plate"){q.col="pad";q.r=5.2*BK.s;}});const K=J.L.leg.kn,seated=f==="legext"||m==="seated";
      drop(q=>q.k==="cyl"&&!q.grip&&(q.col==="bar"&&Math.abs(q.r-1.5)<.01&&Math.abs(q.a[1]-K[1])<1&&Math.abs(q.a[2]-K[2])<1||q.col==="pad"&&Math.abs(q.r-3.4)<.01));const ro=props.find(q=>q.k==="cyl"&&q.col==="pad"&&Math.abs(q.r-5.2*BK.s)<.01);
      const alone=m==="standing";if(ro){const r=mid(ro.a,ro.b);(alone?[1]:[-1,1]).forEach(e=>{const X=e*20.5;tube([X,K[1],K[2]],[X,r[1],r[2]],3,4.4,2);hub([X,K[1],K[2]],R3,4.2);});ro.a[0]=alone?2.5:-18.5;ro.b[0]=18.5;rod([alone?2:-21,r[1],r[2]],[21,r[1],r[2]],1.3,"bar");}
      const t=C.t;if(seated){const b=backrest(15),zm=-46,c=(()=>{const s=seatOf();return s?{y0:ext(s,1)[0],y1:ext(s,1)[1]}:{y0:40,y1:46};})();const tp=props.filter(q=>q.k==="prism"&&q.col==="pad"&&ext(q,1)[0]>55&&ext(q,1)[1]<80)[0];chair(12,zm-18,24);const top=stack(0,zm-18,t*26,142);cable([0,136,zm-18],top);wheel([0,136,zm-18],R3,3.4);tube([0,0,zm],[0,118,zm],6,6);tube([0,116,zm],[0,116,zm-18],5,4,2);if(b) [.25,.8].forEach(k=>tube(b.at(k),[0,b.at(k)[1],zm],4,4,1));
          [-1,1].forEach(e=>{tube([e*20.5,c.y0-2,6],[e*20.5,K[1],K[2]],4,4.5,2);tube([e*20.5,0,30],[e*20.5,c.y0-2,30],4,4);box([e*20.5,1.6,30],[3,1.6,4],"rub",0,0,0,.5);});tube([-20.5,c.y0-2.4,12],[20.5,c.y0-2.4,12],4,4);
          if(tp){const y=(ext(tp,1)[0]+ext(tp,1)[1])/2,z=(ext(tp,2)[0]+ext(tp,2)[1])/2;drop(q=>q===tp);cush([0,y,z],[17,3.2,8],0,0,0,1);[-1,1].forEach(e=>{tube([e*20.5,c.y0,z],[e*20.5,y+4.6,z],3,3);});tube([-20.5,y+4.8,z],[20.5,y+4.8,z],3,3,1);}
          if(f==="legext") ["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]);rod([e*21,W[1],W[2]-7],[e*21,W[1],W[2]+7],1.5,"rub",{grip:0});tube([e*14,W[1]-1,W[2]-7],[e*21,W[1],W[2]-7],2.4,2.4,1);});}
      else if(m!=="standing"){const s=seatOf()||slabs()[0];if(s){const y=ext(s,1),z=ext(s,2);drop(q=>q===s||thin(q)&&ext(q,1)[0]<2);cush([0,(y[0]+y[1])/2,(z[0]+z[1])/2],[15,(y[1]-y[0])/2,(z[1]-z[0])/2],0,0,0,-1);tube([0,y[0]-4,z[0]+4],[0,y[0]-4,z[1]-6],5,6);[z[0]+10,z[1]-12].forEach(q=>{tube([0,3,q],[0,y[0]-4,q],5.5,6);foot(q,22);});rail([0,z[0]+10],[0,z[1]+22]);[-1,1].forEach(e=>tube([e*3,y[0]-4,z[0]+8],[e*20.5,K[1],K[2]],4,4.5,2));const zs=z[1]+24,top=stack(0,zs,t*26,142);cable([0,136,zs],top);wheel([0,136,zs],R3,3.4);}}
      else{const W=handAt("L"),z=W[2]+18;drop(q=>q.k==="prism");tube([0,0,z],[0,W[1]+2,z],7,7);tube([0,W[1],z],[0,W[1],W[2]],4.5,4.5);const kk=J.L.leg.kn,yk=(J.hip[1]+K[1])/2-8;cush([0,yk,K[2]+15],[17,3,9],R3,[0,0,-1],[0,1,0],0);tube([0,yk,K[2]+18],[0,yk,z],5,5,1);tube([20.5,K[1],K[2]],[20.5,K[1],z],3.6,4,2);tube([0,K[1],z],[20.5,K[1],z],4,4,1);foot(z,26);const top=stack(0,z+20,t*26,142);cable([0,136,z+20],top);wheel([0,136,z+20],R3,3.4);rail([0,z],[0,z+20]);}}
    // ---- calf machines ----
    if(f==="calf"&&(m==="machine"||m==="seated")){const st=props.find(q=>q.k==="prism"&&q.col==="pad"&&ext(q,1)[0]<1);if(m==="machine"){const sp=props.filter(q=>q.k==="obox"&&q.col==="plate"),y=sp[0]?sp[0].c[1]:165,z=sp[0]?sp[0].c[2]:8;drop(q=>q.k==="obox"||q.k==="cyl"&&!q.grip&&q.r>1.7);[-1,1].forEach(e=>{cush([e*15,y,z],[5.6,2.8,9.5],0,0,0,1);tube([e*15,y+4.5,z+6],[e*20,y+4.5,-46],4,5,2);hub([e*20,y+4.5,-46],R3,4.4);});tube([-20,y+4.5,-14],[20,y+4.5,-14],4,4);tube([0,0,-52],[0,y+8,-52],7,7);tube([-22,y+4.5,-50],[22,y+4.5,-50],5,5);
          const top=stack(0,-72,C.t*14,150);cable([0,144,-72],top);wheel([0,144,-72],R3,3.4);rail([0,-72],[0,20]);foot(-52,24);foot(24,24);}
        else{const pp=props.find(q=>q.k==="prism"&&q.col==="plate"),y=pp?(ext(pp,1)[0]+ext(pp,1)[1])/2:62;const kz=J.L.leg.kn[2];drop(q=>q===pp);cush([0,y,kz-6],[21,3,6.5],0,0,0,1,12);props.forEach(q=>{if(q.fit&&!q.fit.of&&q.fit.g===fitN) q.fit.on="thigh";});const pv=[0,34,46],a=[0,y+4.6,kz-6];[-1,1].forEach(e=>{tube([e*25,a[1],a[2]],[e*25,pv[1],pv[2]],4,4.5,2);hub([e*25,pv[1],pv[2]],R3,4);tube([e*25,0,pv[2]],[e*25,pv[1],pv[2]],4.5,4.5);});tube([-25,a[1],a[2]],[25,a[1],a[2]],4,4,1);tube([0,a[1],a[2]],[0,a[1]+10,a[2]+17],4,4,1);horn([0,a[1]+10,a[2]+17],vn([0,.75,.66]),2,15);
          ["L","R"].forEach(sd=>{const W=handAt(sd);});chair(-46,46,28);}}
    // ---- hip abduction and adduction: a pad on a swing arm at each knee ----
    if(f==="hipmach"){const kp=props.filter(q=>q.k==="obox"&&q.col==="plate");drop(q=>q.k==="cyl"&&!q.grip&&q.col==="bar"||kp.indexOf(q)>=0);kp.forEach(q=>{const e=sgn(q.c[0]),c=[q.c[0]+(m==="add"?-e*4.8:e*2.2),q.c[1],q.c[2]];if(m==="add") c[0]=e*Math.max(5.6,Math.abs(c[0]));const g=80+(e>0?1:0);props.push({k:"obox",c,u:[0,1,0],v:R3,w:[0,0,1],h:[8.5,2.6,8],col:"pad",fit:{g,s:m==="add"?e:-e,m:9,lo:-9}});box([c[0]+(m==="add"?-1:1)*e*3.2,c[1],c[2]],[.8,7.6,7],"block",0,0,0,.3);props[props.length-1].fit={g,of:1};const X=c[0]+(m==="add"?-1:1)*e*4;tube([X,c[1],c[2]],[X,27,c[2]],3.6,3.6,1);tube([X,27,c[2]],[e*9,27,-2],4,4.5,2);rod([e*9,22,-2],[e*9,34,-2],3.4,"frame");});
      const b=backrest(16),zm=-44;if(b) [.25,.8].forEach(k=>tube(b.at(k),[0,b.at(k)[1],zm],4,4,1));tube([0,0,zm],[0,112,zm],6,6);const c=chair(14,zm-20,24);tube([-10,27,-2],[10,27,-2],5,5);const top=stack(0,zm-20,C.t*18,142);cable([0,136,zm-20],top);wheel([0,136,zm-20],R3,3.4);tube([0,110,zm],[0,110,zm-20],5,4,2);["L","R"].forEach(sd=>{const W=handAt(sd);if(W[1]<75){const e=sgn(W[0]);W[0]=e*Math.max(23.5,Math.abs(W[0]));J[sd]=Object.assign({},J[sd],{wr:[e*23.5,J[sd].wr[1],J[sd].wr[2]]});rod([W[0],W[1]-1,W[2]-7],[W[0],W[1]-1,W[2]+7],1.5,"rub");tube([e*12,c?c.y0:36,W[2]-6],[W[0],W[1]-2,W[2]-6],2.6,2.6,1);}});}
    // ---- a dip machine, a triceps machine, a preacher curl machine, an ab machine, a rotary torso ----
    if(f==="mdip"||f==="mtri"){const pv=pvOf()||[0,50,60],st=seatOf(),b=f==="mdip"?backrest(14):null,arm3=f==="mtri"?slabs().filter(q=>q!==st&&ext(q,1)[0]>60)[0]:null;drop(q=>q.k==="cyl"&&!q.grip||thin(q)&&q!==st&&ext(q,1)[1]>40);
      if(f==="mdip"){const X=levers(pv,{horn:.45,n:2,r:14});[-1,1].forEach(e=>{tube([e*X,0,pv[2]+4],[e*X,pv[1],pv[2]],4.5,5);});tube([-X,3,pv[2]+4],[X,3,pv[2]+4],5,4);const zm=-42;if(b) [.25,.75].forEach(k=>tube(b.at(k),[0,b.at(k)[1],zm],4,4,1));tube([0,0,zm],[0,112,zm],6,6);chair(zm,pv[2]+4,X);}
      else{if(arm3) drop(q=>q===arm3);const ap=armPad(21,35,21);tube(ap.b,[0,pv[1]-14,pv[2]-4],4,4,1);const X=levers(pv,{dx:14,open:1});const zm=pv[2]+22,top=stack(0,zm+14,C.t*26,142);cable([0,136,zm+14],top);wheel([0,136,zm+14],R3,3.4);tube([0,0,zm],[0,pv[1]-14,zm],6,6);tube([0,pv[1]-14,zm],[0,pv[1]-14,pv[2]-8],5,5,2);[-1,1].forEach(e=>{tube([e*X,pv[1],pv[2]],[e*X,pv[1]-14,pv[2]+8],4,4,1);});tube([-X,pv[1]-14,pv[2]+8],[X,pv[1]-14,pv[2]+8],4,4,1);chair(-18,zm+14,24);}}
    if(f==="curlseat"&&m==="preacher"&&!/machine/i.test(name)){drop(q=>!q.grip&&q.grp!=="bb"&&!/^h/.test(q.grp||"")&&(q.k==="obox"||q.k==="prism")&&ext(q,1)[1]>62);const ap=armPad(25,37,23),b=add(ap.b,ap.d,2);tube(b,[0,3,b[2]],5,5);}
    if(f==="curlseat"&&m==="preacher"&&/machine/i.test(name)){const E=J.L.el,W=handAt("L"),X=Math.abs(W[0])+9,pv=[0,E[1]-2,E[2]],st=seatOf();drop(q=>!q.grip&&q!==st&&(q.k==="obox"||q.k==="prism")&&ext(q,1)[1]>48&&ext(q,1)[1]<125);const ap=armPad(21,35);levers(pv,{dx:14,open:1});tube(ap.b,[0,pv[1]-22,28],4,4,1);const zm=58,top=stack(0,zm+14,C.t*26,142);cable([0,136,zm+14],top);wheel([0,136,zm+14],R3,3.4);tube([0,0,zm],[0,pv[1]-22,zm],6,6);tube([0,pv[1]-22,zm],[0,pv[1]-22,28],5,5,2);[-1,1].forEach(e=>tube([e*X,pv[1],pv[2]],[e*X,pv[1]-22,30],4,4,1));tube([-X,pv[1]-22,30],[X,pv[1]-22,30],4,4,1);chair(-18,zm+14,24);}
    if(f==="crunch"&&m==="machine"){const pv=pvOf()||[0,81,-21];drop(q=>q.k==="cyl"&&!q.grip||thin(q)&&ext(q,1)[1]>90);const X=levers(pv,{}),zm=-40;[-1,1].forEach(e=>tube([e*X,pv[1],pv[2]],[e*X,pv[1],zm],4,4.5,2));tube([-X,pv[1],zm],[X,pv[1],zm],5,5);tube([0,0,zm],[0,118,zm],6,6);cush([0,88,-15.5],[13,3,15],R3,[0,0,1],[0,1,0],-1);tube([0,88,-19],[0,88,zm],4,4);const top=stack(0,zm-20,C.t*26,142);cable([0,136,zm-20],top);wheel([0,136,zm-20],R3,3.4);tube([0,116,zm],[0,116,zm-20],5,4,2);chair(14,zm-20,24);const a=J.L.leg.an;rod([-16,a[1]+6,a[2]+9],[16,a[1]+6,a[2]+9],4.2,"pad");tube([0,3,14],[0,a[1]+6,a[2]+9],4,4,1);}
    if(f==="twist"&&m==="machine"){const zm=-40;tube([0,0,zm],[0,136,zm],6,6);chair(16,zm-20,24);const f0=J.f,u=[0,1,0],lt=cr(u,f0),c=add(J.sh,f0,-15);cush([c[0],J.sh[1]-16,c[2]],[14,3,17],lt,f0,u,-1);tube([c[0]-f0[0]*4,J.sh[1]-16,c[2]-f0[2]*4],[0,J.sh[1]-16,-24],4.5,4.5,1);tube([0,J.sh[1]-16,-24],[0,J.sh[1]-16,zm],5,5,1);rod([0,J.sh[1]-24,-24],[0,J.sh[1]-8,-24],3.6,"frame");
      const gs=grips(),t0=add(c,f0,-5);gs.forEach(q=>{const a=mid(q.a,q.b),s0=dt(vsub(a,J.sh),lt)>0?1:-1,b=add(a,[0,-7,0]),o=add(b,lt,s0*(37-Math.abs(dt(vsub(a,J.sh),lt)))),k=add(t0,lt,s0*37);tube(b,[o[0],b[1],o[2]],3,3,1);tube([o[0],b[1],o[2]],[k[0],b[1],k[2]],3.4,4,1);tube([k[0],b[1],k[2]],[t0[0],b[1],t0[2]],3.6,4,1);});const top=stack(0,zm-20,Math.abs(C.t-.5)*36,150);cable([0,144,zm-20],top);wheel([0,144,zm-20],R3,3.4);tube([0,132,zm],[0,132,zm-20],5,4,2);["L","R"].forEach(sd=>{const k=J[sd].leg.kn,e=sgn(k[0]);});["L","R"].forEach(sd=>{const k=J[sd].leg.kn,e=sgn(k[0]),x=k[0]+e*8.6;box([x,k[1]+1,k[2]-7],[2.2,6.5,7],"pad");tube([x+e*3,k[1]+1,k[2]-7],[x+e*3,36,k[2]-7],3,3,1);tube([x+e*3,36,k[2]-7],[0,36,0],3.6,3.6,1);});}
    if(f==="lateral"&&m==="machine"){const b=backrest(15),zm=-44;props.forEach(q=>{if(q.k==="cyl"&&!q.grip){q.col=q.r>2?"frame":"bar";q.r=2;}});drop(q=>q.k==="cyl"&&!q.grip&&Math.abs(q.r-2)<.01);["L","R"].forEach(sd=>{const E=J[sd].el,W=handAt(sd),e=sgn(W[0]),S=[e*(sw+2),J.sh[1]-1,-20],d=vn([E[0]-S[0],E[1]-S[1],0]),n=[e*Math.abs(d[1]),Math.abs(d[0])*1,0],ua=Math.hypot(E[0]-S[0],E[1]-S[1]),B=add(add(S,d,ua-3),n,9),C2=[B[0],B[1],W[2]];tube(S,B,3.6,4,1);tube(B,C2,3.4,4,1);rod(C2,W,1.4,"bar",{tb:sd});box(add([B[0],B[1],E[2]+7],n,-2.6),[5,1.7,7],"pad",d,n,[0,0,1]);});if(b) [.25,.8].forEach(k=>tube(b.at(k),[0,b.at(k)[1],zm],4,4,1));tube([0,0,zm],[0,116,zm],6,6);const y=J.sh[1]-1;[-1,1].forEach(e=>{const X=e*(sw+2);tube([X,y,-22],[X,y,zm],4,4,1);rod([X,y,-20],[X,y,-10],3.6,"frame");});tube([-sw-2,y,zm],[sw+2,y,zm],5,5,1);chair(14,zm-20,24);const top=stack(0,zm-20,C.t*26,142);cable([0,136,zm-20],top);wheel([0,136,zm-20],R3,3.4);tube([0,114,zm],[0,114,zm-20],5,4,2);}
    // ---- a hip thrust machine, a machine shrug ----
    if(f==="hipthrust"&&m==="machine"){const pp=props.find(q=>q.k==="prism"&&q.col==="plate"),q0=props.find(q=>q.k==="cyl"&&q.tb),pv=[0,16,q0?q0.a[2]+4:92];if(pp){const y=ext(pp,1),z=ext(pp,2),c=crease(5.4);drop(q=>q===pp||q.k==="cyl");["L","R"].forEach(sd=>{const e=sgn(J[sd].wr[0]);J[sd]=Object.assign({},J[sd],{wr:[e*28,c[1],c[2]]});props.push({k:"cyl",a:[e*24,c[1],c[2]],b:[e*32,c[1],c[2]],r:1.6,col:"bar",grip:1,fixed:1,side:sd,mode:"over",hid:1});});rod([-22,c[1],c[2]],[22,c[1],c[2]],5.4,"pad");rod([-34,c[1],c[2]],[34,c[1],c[2]],1.6,"bar");[-1,1].forEach(e=>{tube([e*34,c[1],c[2]],[e*34,pv[1],pv[2]],4,5,2);hub([e*34,pv[1],pv[2]],R3,4.2);horn([e*36,c[1]*.55+pv[1]*.45,c[2]*.55+pv[2]*.45],[e,0,0],2,12.5);tube([e*34,3,-34],[e*34,3,pv[2]+4],5,4,1);tube([e*34,3,pv[2]],[e*34,pv[1],pv[2]],5,5);});tube([-34,3,pv[2]+4],[34,3,pv[2]+4],5,4);tube([-34,3,-34],[34,3,-34],5,4);["L","R"].forEach(sd=>{const a=J[sd].leg.an;});box([0,.9,J.L.leg.an[2]+6],[30,.9,16],"block",0,0,0,.4);}}
    if(f==="shrug"&&m==="machine"){const y0=props.filter(q=>q.k==="obox"&&q.h[1]>60);drop(q=>y0.indexOf(q)>=0||q.k==="cyl"&&!q.grip);const z=-46,y=62;["L","R"].forEach(sd=>{const W=handAt(sd),e=sgn(W[0]),X=e*(Math.abs(W[0])+9),b=[X,W[1]-2,W[2]+13];tube([X,y,z],[X,W[1]-9,W[2]+14],4,5,2);tube([X,W[1]-9,W[2]+14],[X,W[1],W[2]+14],3.4,3.4,1);rod([X,W[1],W[2]+9],[W[0],W[1],W[2]+9],1.4,"bar",{ta:sd,tb:sd});rod([X,W[1],W[2]-8],[W[0],W[1],W[2]-8],1.4,"bar",{ta:sd,tb:sd});tube([X,W[1],W[2]-8],[X,W[1],W[2]+14],3,3,1);hub([X,y,z],R3,4.4);horn([X+e*2,(y+W[1]-9)/2,(z+W[2])/2],[e,0,0],2,17);tube([X,0,z],[X,y,z],5,6);tube([X,3,z-14],[X,3,26],5,4,1);box([X,2,26],[3,2,3],"rub",0,0,0,.5);});const X=Math.abs(handAt("L")[0])+9;tube([-X,y-10,z],[X,y-10,z],5,5);tube([-X,3,z-14],[X,3,z-14],5,4);}
    // ---- an assisted pull-up: the knee pad on its lever, the stack behind, the bar's own frame ----
    if(f==="pullup"&&/assist/i.test(name)){const kp=props.find(q=>q.k==="prism"&&q.col==="pad"),lv=props.find(q=>q.k==="cyl"&&q.col==="pad");if(kp&&lv){const y=ext(kp,1),z=ext(kp,2),c=[0,(y[0]+y[1])/2,(z[0]+z[1])/2],fr=props.filter(q=>q.k==="obox"),zb=fr.length?Math.min(...fr.map(q=>q.c[2])):-63;drop(q=>q===kp||q===lv);cush(c,[17,3,(z[1]-z[0])/2],0,0,0,-1,12);props.forEach(q=>{if(q.fit&&!q.fit.of&&q.fit.g===fitN) q.fit.on="shin";});const pv=[0,62,58];[-1,1].forEach(e=>{tube([e*12,c[1]-5,c[2]+6],[e*12,pv[1],pv[2]],4,5,2);hub([e*12,pv[1],pv[2]],R3,4.2);});tube([-16,pv[1],pv[2]],[16,pv[1],pv[2]],5,5);tube([0,0,pv[2]+4],[0,pv[1],pv[2]+4],6,6);foot(pv[2]+4,26);const top=stack(0,pv[2]+22,(1-C.t)*24,150);cable([0,144,pv[2]+22],top);wheel([0,144,pv[2]+22],R3,3.4);rail([0,zb],[0,pv[2]+22]);tube([-50,3,zb],[50,3,zb],5,4);[-1,1].forEach(e=>{tube([e*50,3,zb-6],[e*50,3,24],6,4,1);[-6,24].forEach(q=>box([e*50,2,q<0?zb-6:24],[3.4,2,3.4],"rub",0,0,0,.5));});tube([-50,276,zb],[50,276,zb],5,5);}}
    // ---- free benches: feet across the floor, a rail between the posts; a bar bench gets its uprights with hooks ----
    if(["bench","lyingext","pullover","row1","hipthrust","rowsup","ohp","curlseat","benchdip","crunch","split","lyingfly","calf","wrist","raise","proneraise"].indexOf(f)>=0||props.some(thin)){const ps=props.filter(q=>q.k==="prism"&&thin(q)&&ext(q,1)[0]<2&&ext(q,1)[1]>20&&ext(q,1)[1]<104&&Math.abs(ext(q,0)[0]+ext(q,0)[1])<2&&(ext(q,0)[1]-ext(q,0)[0])<8);
      if(ps.length&&ps.length<4){const zs=ps.map(q=>(ext(q,2)[0]+ext(q,2)[1])/2),z0=Math.min(...zs),z1=Math.max(...zs),old=props.some(q=>q.k==="prism"&&q.col==="pad"&&ext(q,1)[1]<4&&ext(q,0)[1]>15);if(!old) zs.forEach(z=>foot(z,18));if(z1-z0>12) tube([0,Math.max(9,Math.min(...ps.map(q=>ext(q,1)[1]))-9),z0],[0,Math.max(9,Math.min(...ps.map(q=>ext(q,1)[1]))-9),z1],5,5);else if(ps.length===1){const s=seatOf();if(s&&ext(s,2)[1]-ext(s,2)[0]>28){const z=ext(s,2);}}}
      if(f==="bench"&&!/smith/i.test(name)&&!o.prop&&!o.floor&&props.some(q=>q.k==="cyl"&&q.grip&&Math.abs(q.a[0]-q.b[0])>150)){const zh=J.sh[2]-26,yh=J.sh[1]+36;[-1,1].forEach(e=>{const X=e*56;tube([X,0,zh],[X,yh+6,zh],6,6);tube([X,3,zh-16],[X,3,zh+26],6,4,1);[zh-16,zh+26].forEach(z=>box([X,2,z],[3.4,2,3.4],"rub",0,0,0,.5));box([X,yh-3,zh+5.6],[2.4,1.1,3.4],"bar",0,0,0,.4);box([X,yh,zh+8.4],[2.4,3.8,.9],"bar",0,0,0,.4);});tube([-56,16,zh],[56,16,zh],6,5);}}
    if(f==="machsquat"&&m==="belt"){const W=handAt("L"),X=sw*g+10;foot(W[2],X+4);[-1,1].forEach(e=>{tube([e*X,3,W[2]-26],[e*X,3,W[2]+10],5,4,1);box([e*X,2,W[2]-26],[3,2,3],"rub",0,0,0,.5);});}
    // ---- a pullover machine: a bar across both hands on two levers that turn at the shoulders ----
    if(f==="pullover"&&m==="machine"){const st=seatOf(),gs=grips(),Wl=handAt("L"),Wr=handAt("R"),c=mid(Wl,Wr),X=Math.max(Math.abs(Wl[0]),sw)+13,pv=[0,J.sh[1]+1,J.sh[2]],zm=-46;drop(q=>q!==st&&!q.grip);[-1,1].forEach(e=>{tube([e*X,pv[1],pv[2]],[e*X,c[1],c[2]],4,5,2);hub([e*X,pv[1],pv[2]],R3,4.4);tube([e*X,pv[1],pv[2]],[e*X,pv[1],zm],4,5,2);});rod([-X,c[1],c[2]],[X,c[1],c[2]],1.5,"bar");tube([-X,pv[1],zm],[X,pv[1],zm],5,5,1);tube([0,0,zm],[0,pv[1]+4,zm],7,7);
      const u=vn(vsub(J.sh,J.hip)),fw=[0,-u[2],u[1]],T=Math.hypot(...vsub(J.sh,J.hip)),bc=add(add(J.hip,u,T*.52),fw,-15);cush(bc,[15,3.4,T*.42],R3,fw,u,-1,14);[.2,.75].forEach(k=>{const q=add(add(J.hip,u,T*k),fw,-13);tube(q,[0,q[1],zm],4,4,1);});const top=stack(0,zm-20,C.t*30,150);cable([0,144,zm-20],top);wheel([0,144,zm-20],R3,3.4);tube([0,pv[1]+2,zm],[0,pv[1]+2,zm-20],5,4,2);chair(16,zm-20,24);}
    // ---- lying cable flies: a low pulley on a column at each side, well out from the bench ----
    if(f==="lyingfly"&&/^c/.test(m)){const z=J.sh[2];{drop(q=>!q.grip&&q.grp===undefined&&(q.k==="sph"||q.k==="cyl"||(q.k==="obox"||q.k==="prism")&&Math.min(Math.abs(ext(q,0)[0]),Math.abs(ext(q,0)[1]))>26));
      ["L","R"].forEach(sd=>{const e=sgn(J[sd].wr[0]),P=[e*116,24,z];tower(P,[e,0,0],[0,0,1],(1-C.t)*42,212);cable(P,handAt(sd),sd);});}}
    // ---- an inverted row: the bar in a rack, a post and a foot at each side; a towel row: a towel round a post ----
    if(f==="invrow"){const gs=grips(),W=mid(handAt("L"),handAt("R"));if(o.towel){const an=P3(F.geom(o).an,0),z=an[2]+5,y=an[1];drop(q=>true);tube([0,0,z],[0,212,z],7,7);foot(z,30);tube([0,3,z],[0,3,z+34],5,4,1);["L","R"].forEach(sd=>{const h=handAt(sd),e=sgn(h[0]),grp="t"+sd,q=[e*4.4,y,z];props.push({k:"cyl",a:add(h,[0,-6,0]),b:add(h,[0,6,0]),r:1.6,col:"cloth",grip:1,mode:"neutral",side:sd,grp,thumb:1});rod(add(h,[0,5.4,0]),q,1.4,"cloth",{ta:sd});rod(add(h,[0,-5.4,0]),add(h,[0,-15,-1]),1.4,"cloth",{ta:sd,tb:sd});});rod([-4.6,y,z+4.4],[4.6,y,z+4.4],1.4,"cloth");[-1,1].forEach(e=>rod([e*4.6,y,z-1],[e*4.6,y,z+4.4],1.4,"cloth"));J.keep=1;}
      else{const z=W[2],y=W[1];drop(q=>!q.grip);gs.forEach(q=>{if(Math.abs(q.a[0]-q.b[0])>40){q.a=[-66,q.a[1],q.a[2]];q.b=[66,q.b[1],q.b[2]];}});[-1,1].forEach(e=>{tube([e*66,0,z],[e*66,150,z],6,6);tube([e*66,3,z-30],[e*66,3,z+30],6,4,1);[-30,30].forEach(q=>box([e*66,2,z+q],[3.4,2,3.4],"rub",0,0,0,.5));box([e*66,y,z],[3.9,4,3.9],"block",0,0,0,.6);});tube([-66,148,z],[66,148,z],5,5);}}
    // ---- a back extension bench's two stands on one rail; a reverse hyper's table on four legs, with handles under its front ----
    if(f==="hipext"&&m==="hyper"){const hp=props.filter(q=>(q.k==="obox"||q.k==="prism")&&q.col==="pad"&&ext(q,1)[0]>40),j0=F.pose(0,0,false,o),h0=P3(j0.H,0);if(hp.length>1){const d=[0,Math.SQRT1_2,Math.SQRT1_2],n=[0,Math.SQRT1_2,-Math.SQRT1_2];const lo=props.filter(q=>q.k==="cyl"&&!q.grip&&q.col==="bar"&&q.r>2).map(q=>q.a[1]<q.b[1]?q.a:q.b)[0]||[0,25,-35],c=add(add(h0,d,-19),n,-17);drop(q=>hp.indexOf(q)>=0||q.k==="cyl"&&q.col==="bar"&&q.r>2||(q.k==="obox"||q.k==="prism")&&ext(q,1)[1]-ext(q,1)[0]>60);[-1,1].forEach(e=>{cush(add(c,R3,e*8.6),[7,3,8.5],R3,n,d,-1,14);props[props.length-2].fit.on="thigh";});const b=add(c,n,-10);box(add(c,n,-6),[14,1.2,3],"frame",R3,n,d);tube(add(c,n,-6),b,5,5);tube(b,lo,5,5,1);tube([0,3,b[2]],[0,b[1],b[2]],5,5);}const ft=props.filter(q=>(q.k==="obox"||q.k==="prism")&&ext(q,1)[0]<1&&ext(q,1)[1]<9);if(ft.length>1){const zs=ft.map(q=>(ext(q,2)[0]+ext(q,2)[1])/2);tube([0,3.4,Math.min(...zs)],[0,3.4,Math.max(...zs)],5,4);}}
    if(f==="hipext"&&m==="revhyper"){const tb=slabs().filter(q=>ext(q,2)[1]-ext(q,2)[0]>40)[0];if(tb){if(tb.c) tb.c=add(tb.c,[0,-3.5,0]);const y=ext(tb,1)[0],z=ext(tb,2);drop(q=>q!==tb&&!q.grip);const z0=z[0]+30,z1=z[1]-6;[z0,z1].forEach(q=>{[-1,1].forEach(e=>tube([e*15,y-3,q],[e*24,3,q],4.5,4.5,1));tube([-15,y-3,q],[15,y-3,q],4.5,4.5,1);foot(q,30);});[-1,1].forEach(e=>{tube([e*15,y-3,z0],[e*15,y-3,z1],4.5,4.5,1);tube([e*24,3,z0],[e*24,3,z1],4.5,4,1);});["L","R"].forEach(sd=>{const W=handAt(sd);rod([W[0],W[1]-7,W[2]],[W[0],W[1]+7,W[2]],1.5,"rub",{grip:1,mode:"neutral",side:sd,fixed:1,thumb:1});tube([W[0],W[1]+7,W[2]],[sgn(W[0])*15,y-3,z1],2.8,2.8,1);});}}
    // ---- a weight belt: a chain from each side of the hips to the plate hanging in front ----
    if((f==="pullup"||f==="dip")&&o.belt||/weighted (pull-up|dip|chin)/i.test(name)){const pl=props.find(q=>q.k==="cyl"&&q.col==="plate"&&Math.abs(q.r-11)<1.5);if(pl){const c0=mid(pl.a,pl.b),cd=props.filter(q=>q.k==="cyl"&&!q.grip&&q.r<1.6&&Math.min(Math.hypot(...vsub(q.a,c0)),Math.hypot(...vsub(q.b,c0)))<14),dz=13;drop(q=>cd.indexOf(q)>=0);["a","b"].forEach(n=>{pl[n]=add(pl[n],[0,0,dz]);});const t=add(c0,[0,10,dz]);[-1,1].forEach(e=>rod([e*14.5,J.hip[1]+5,J.hip[2]+8],t,.7,"bar"));}}
    // ---- a bar to hang from: a rig of two uprights with a beam and feet; a dip station's bars on rails along the floor ----
    if(hang3(o)&&f!=="rope"&&!/assist/i.test(name)&&o.prop!=="rings"){const b=props.find(q=>q.grip&&q.k==="cyl"&&Math.abs(q.a[0]-q.b[0])>50)||props.find(q=>q.k==="cyl"&&q.grp==="bb"&&Math.abs(q.a[0]-q.b[0])>50);if(b){if(!b.grip){b.a[2]=b.b[2]=-21;b.r=1.9;grips().forEach(q=>rod([q.a[0],q.a[1],-21],[q.a[0],q.a[1],Math.max(q.a[2],q.b[2])],1.55,"bar"));}const y=b.a[1],zb=-50,X=56,Hy=y+22;drop(q=>q.k==="obox"&&q.col==="pad"&&(q.h[1]>60||Math.abs(q.c[1]-y)<8));const s0=Math.sign(b.a[0]-b.b[0]);b.a=[s0*X,y,b.a[2]];b.b=[-s0*X,y,b.b[2]];
      [-1,1].forEach(e=>{tube([e*X,0,zb],[e*X,Hy,zb],6,6);tube([e*X,y,zb],[e*X,y,b.a[2]],5,5,2);tube([e*X,y-26,zb],[e*X,y-3,b.a[2]-22],3.6,3.6,1);tube([e*X,3,zb-22],[e*X,3,zb+66],6,4,1);[zb-22,zb+66].forEach(z=>box([e*X,2,z],[3.6,2,3.6],"rub",0,0,0,.5));});tube([-X,Hy,zb],[X,Hy,zb],6,6);tube([-X,3,zb],[X,3,zb],6,4);}}
    if(f==="dip"&&o.prop!=="rings"){const g=grips();if(g.length===2){const z0=Math.min(g[0].a[2],g[0].b[2]),z1=Math.max(g[0].a[2],g[0].b[2]);g.forEach(q=>{const x=q.a[0];tube([x,3,z0-8],[x,3,z1+8],5,4,1);[z0-8,z1+8].forEach(z=>box([x,2,z],[3.2,2,3.2],"rub",0,0,0,.5));});tube([g[0].a[0],3,z1],[g[1].a[0],3,z1],5,4);}}
    // ---- a weighted plank's plate, a backpack, a push sled ----
    if(f==="plank"&&/weighted/i.test(name)){const q=props.find(x=>x.col==="plate"&&(x.k==="prism"||x.k==="obox"));if(q){const y=ext(q,1),z=ext(q,2),r=(z[1]-z[0])/2+3,c=[0,(y[0]+y[1])/2,(z[0]+z[1])/2],n=vn([0,Math.abs(J.f[1]),-Math.sign(J.f[1])*J.f[2]]);drop(x=>x===q);props.push({k:"cyl",a:add(c,n,-2),b:add(c,n,2),r,col:"plate",rest:1});}}
    if(f==="row"&&m==="bag"){const q=props.find(x=>x.k==="obox"&&x.col==="plate");if(q){const c=q.c;drop(x=>x===q);const W=mid(handAt("L"),handAt("R")),cc=[0,W[1]-24,W[2]];box(cc,[13,19,8],"block",0,0,0,5);box(add(cc,[0,-5,8.6]),[9.5,10,2.6],"block",0,0,0,2);[-1,1].forEach(e=>{rod(add(cc,[e*7,17,-5]),add(cc,[e*8,-14,-9.5]),1.2,"rub");});["L","R"].forEach(sd=>{const h=handAt(sd),e=sgn(h[0]);rod(h,add(cc,[e*7.5,17,0]),1.1,"rub",{ta:sd});});}}
    if(f==="sled"){const pd=props.filter(q=>!q.grip);const W=mid(handAt("L"),handAt("R")),z=W[2],X=Math.max(20,Math.abs(handAt("L")[0]));drop(q=>pd.indexOf(q)>=0);const zs=z+2;[-1,1].forEach(e=>{tube([e*X,6,zs-14],[e*X,6,zs+74],6,5,1);tube([e*X,6,zs+74],[e*X,15,zs+84],6,4,1);tube([e*X,8,zs],[e*X,W[1]+16,zs],5,5);});[4,40,70].forEach(q=>tube([-X,8,zs+q],[X,8,zs+q],5,4));tube([-X,34,zs],[X,34,zs],4,4);tube([0,9,zs+38],[0,52,zs+38],4.4,4.4);for(let i=0;i<4;i++) rod([0,11+i*4.4,zs+38],[0,15+i*4.4,zs+38],21,"plate");}
    // ---- a T-bar row: the discs on the bar's end past the handle, its foot in a swivel on the floor ----
    if(f==="row"&&m==="tbar"){const b=props.find(q=>q.k==="cyl"&&!q.grip&&q.col==="bar"),pl=props.find(q=>q.k==="cyl"&&q.col==="plate");if(b&&pl){const e=b.a[1]>b.b[1]?b.a:b.b,fl=e===b.a?b.b:b.a,d=vn(vsub(e,fl)),W=mid(handAt("L"),handAt("R")),k=dt(vsub(W,fl),d),en=add(fl,d,k+36);drop(q=>q===b||q===pl);rod(fl,add(fl,d,k+8),1.5,"bar",{tb:"L"});rod(add(fl,d,k+8),en,2.5,"bar",{ta:"L",tb:"L"});for(let i=0;i<4;i++) rod(add(fl,d,k+15+i*4.2),add(fl,d,k+18.8+i*4.2),11.5,"plate",{ta:"L",tb:"L"});box([0,1,fl[2]-3],[13,1,11],"block",0,0,0,.4);rod([-4,3.6,fl[2]],[4,3.6,fl[2]],3.4,"frame");}}
    if(f==="standpress"&&m==="landmine"){const b=props.find(q=>q.grip),q=props.find(x=>x.col==="plate"&&x.k==="cyl");if(b&&q){const w=mid(b.a,b.b),far=props.filter(x=>x.k==="cyl"&&x!==b&&x!==q&&x.col==="bar").map(x=>x.a[1]<x.b[1]?x.a:x.b)[0];if(far){const d=vn(vsub(far,w));q.r=12;q.a=add(w,d,22);q.b=add(w,d,25.5);}}}
    if(f==="lateral"&&m==="lying"){const p=props.filter(q=>q.col==="pad"&&(q.k==="obox"||q.k==="prism")).sort((a,b)=>(ext(b,0)[1]-ext(b,0)[0])-(ext(a,0)[1]-ext(a,0)[0]))[0];if(p){const x=ext(p,0),y=ext(p,1),z=ext(p,2),up=p.k==="obox"?[p.u,p.v,p.w].map((v,k)=>[v,p.h[k]]).sort((a,b)=>b[1]-a[1])[0][0]:vn([x[1]-x[0],y[0]-y[1],0]),zc=(z[0]+z[1])/2,yAt=X=>{const c=[(x[0]+x[1])/2,(y[0]+y[1])/2];return c[1]+(X-c[0])*up[1]/up[0];};drop(q=>q!==p&&!q.grip&&(q.k==="obox"||q.k==="prism")&&ext(q,1)[0]<2);
      const a=x[0]+(x[1]-x[0])*.22,b=x[0]+(x[1]-x[0])*.74;const fit=q=>{props[props.length-1].fit=Object.assign({g:90,of:1},q);};const nu=up[0]>0?[-up[1],up[0],0]:[up[1],-up[0],0];drop(q=>q===p);const dw=up[1]>0?up.map(v=>-v):up,L=Math.hypot(x[1]-x[0],y[1]-y[0])/2-7;box([(x[0]+x[1])/2-dw[0]*7,(y[0]+y[1])/2-dw[1]*7,zc],[14,2.6,L],"pad",[0,0,1],nu,up);props[props.length-1].fit={g:90,s:1,m:16};   // the 3D view slides the cushion under the body, its rail and posts with it
      [a,b].forEach(X=>{tube([X,yAt(X)-9,zc],[X,3,zc],5.5,5.5);fit({arm:1});tube([X,yAt(X)-9,zc],[X,yAt(X)-3,zc],4,4);fit();box([X,2.6,zc],[2.7,1.9,22],"frame");[-1,1].forEach(e=>box([X,2,zc+e*21],[3.1,2,2],"rub",0,0,0,.5));});tube([a,3,zc],[b,3,zc],5,4);tube([a,yAt(a)-10,zc],[b,yAt(b)-10,zc],5,5,6);fit();}}
    // a decline bench ends short of the backs of the knees, its post under that end
    if(f==="crunch"&&/^(dsit|dcrunch|wdcrunch)$/.test(m)){const p=slabs().find(q=>q.k==="prism"&&ext(q,2)[1]-ext(q,2)[0]>60);if(p){const z=ext(p,2),hi=p.A.reduce((a,q)=>q[1]>a[1]?q:a),e=hi[2]>(z[0]+z[1])/2?1:-1,ze=e>0?z[1]:z[0],y=ext(p,1),sl=(y[1]-y[0]-6)/(z[1]-z[0]),cut=8,mv=q=>Math.abs(q[2]-ze)<3?[q[0],q[1]-cut*sl,q[2]-e*cut]:q;p.A=p.A.map(mv);p.B=p.B.map(mv);
      props.forEach(q=>{if(q===p||q.grip||q.k==="cyl"||ext(q,0)[1]-ext(q,0)[0]>12&&q.col==="pad") return;const zz=ext(q,2);if(q.k==="obox"&&zz[1]-zz[0]>40){const h=(cut+2)/2;q.h=q.h.map((v,k)=>Math.abs([q.u,q.v,q.w][k][2])>.8?v-h:v);q.c=add(q.c,[0,0,-e*h]);return;}if(Math.abs((zz[0]+zz[1])/2-ze)<8&&zz[1]-zz[0]<10){const d=[0,0,-e*(cut+2)];if(q.k==="prism"){const t=ext(q,1)[1],m2=v=>[v[0],v[1]>t-1?v[1]-cut*sl-3:v[1],v[2]+d[2]];q.A=q.A.map(m2);q.B=q.B.map(m2);}else if(q.c) q.c=add(q.c,d);}});}}
    if(f==="hipthrust"&&m!=="machine"&&!/smith/i.test(name)){const bb=props.filter(q=>q.grp==="bb"),b=bb.find(q=>q.k==="cyl"&&q.grip);if(b){const c=crease(5),dy=c[1]-b.a[1],dz=c[2]-b.a[2];bb.forEach(q=>["a","b"].forEach(k=>q[k]=add(q[k],[0,dy,dz])));["L","R"].forEach(sd=>{J[sd]=Object.assign({},J[sd],{wr:add(J[sd].wr,[0,dy,dz])});});props.push({k:"cyl",a:[-19,c[1],c[2]],b:[19,c[1],c[2]],r:4.6,col:"pad",grp:"bb"});}}
    if(f==="copen"){const p=slabs()[0];if(p){const x=ext(p,0),y=ext(p,1),z=ext(p,2),c=[(x[0]+x[1])/2,(y[0]+y[1])/2,(z[0]+z[1])/2];drop(q=>!q.grip&&(q.k==="obox"||q.k==="prism"));box(c,[13,(y[1]-y[0])/2,46],"pad");box(add(c,[0,-(y[1]-y[0])/2-.8,0]),[11,.8,44],"block",0,0,0,.3);const yb=y[0]-3.4;tube([c[0],yb,c[2]-40],[c[0],yb,c[2]+40],5,5);[-34,34].forEach(q=>{tube([c[0],3,c[2]+q],[c[0],yb,c[2]+q],5.5,5.5);box([c[0],2.6,c[2]+q],[17,1.9,2.7],"frame");[-1,1].forEach(e=>box([c[0]+e*16,2,c[2]+q],[2,2,3.1],"rub",0,0,0,.5));});}}
    // ---- a cable drawn from the front ends in the page: its hand end goes to the handle, wherever the hand is in depth ----
    {const gs=props.filter(q=>q.grip&&q.a),used=new Set();props.filter(q=>q.k==="cyl"&&!q.grip&&q.r<1.3&&(q.col==="rub"||q.col==="bar")&&!q.ta&&!q.tb).forEach(q=>["a","b"].forEach(n=>{const v=q[n],oth=q[n==="a"?"b":"a"];const c=gs.map(h=>({h,m:mid(h.a,h.b)})).filter(o=>Math.hypot(o.m[0]-v[0],o.m[1]-v[1])<9&&Math.abs(v[2])<2.5&&Math.abs(o.m[2]-v[2])>4).sort((a,b)=>Math.hypot(a.m[0]-v[0],a.m[1]-v[1])-Math.hypot(b.m[0]-v[0],b.m[1]-v[1]))[0];if(!c||Math.hypot(...vsub(v,oth))<12) return;q[n]=c.m.slice();if(c.h.side==="L"||c.h.side==="R") q["t"+n]=c.h.side;else q.grp=q.grp||undefined;}));}
    // a landmine squat: the bar turns about one place on the floor, a plate on its sleeve below the hands
    if(f==="squat"&&o.rack==="landmine"){const b=props.find(q=>q.k==="cyl"&&!q.grip&&q.col==="bar");if(b){if(b.a[1]<b.b[1]){const x=b.a;b.a=b.b;b.b=x;}b.b=[0,4,C.lm||172];const d=vn(vsub(b.b,b.a));props.push({k:"cyl",a:add(b.a,d,16),b:add(b.a,d,19.5),r:14,col:"plate",grp:b.grp});box([0,1,b.b[2]+3],[13,1,11],"block",0,0,0,.4);rod([-4,3.6,b.b[2]+3],[4,3.6,b.b[2]+3],3.4,"frame");}}
    // ---- a landmine: the bar's end in a swivel ----
    if(f==="standpress"&&m==="landmine"||f==="chop"&&m==="mine"||/landmine/i.test(name)){const q=props.find(x=>x.k==="cyl"&&x.col==="pad"&&x.a[1]<8);if(q){const c=mid(q.a,q.b);drop(x=>x===q);box([c[0],1,c[2]],[13,1,11],"block",0,0,0,.4);rod([c[0]-4,3.6,c[2]],[c[0]+4,3.6,c[2]],3.4,"frame");}}
  }
  function dress(props,o){props.forEach(p=>{if(p.col!=="pad"||(p.k!=="obox"&&p.k!=="prism")) return;let d,y0;
      if(p.k==="obox"){d=p.h.map(x=>x*2);y0=p.c[1]-Math.abs(p.u[1])*p.h[0]-Math.abs(p.v[1])*p.h[1]-Math.abs(p.w[1])*p.h[2];}
      else{const e=p.A.map((a,i)=>vsub(p.A[(i+1)%p.A.length],a)),ax=vsub(p.B[0],p.A[0]),w=vn(ax);let mn=1e9,mx=0;e.forEach((v,i)=>{const l=Math.hypot(...v);if(l<.3) return;const n=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]].map(x=>x/l),q=p.A.map(a=>dt(vsub(a,p.A[i]),n)),z=p.A.map(a=>dt(vsub(a,p.A[i]),v)/l);mn=Math.min(mn,Math.max(...q)-Math.min(...q));mx=Math.max(mx,Math.max(...z)-Math.min(...z));});d=[Math.hypot(...ax),mn,mx];y0=Math.min(...p.A.concat(p.B).map(q=>q[1]));}
      d.sort((a,b)=>a-b);p.col=d[1]<=9?"frame":y0<1.5||o.f==="walls"||o.wall||o.hspu?"block":"pad";});
    // (a cushion drawn as a slab's outline becomes a box, so the 3D view can fit it to the body)
    props.forEach(p=>{if(p.k!=="prism"||p.A.length!==4||(p.col!=="pad"&&p.col!=="block")) return;const e1=vsub(p.A[1],p.A[0]),e2=vsub(p.A[2],p.A[1]),x=vsub(p.B[0],p.A[0]),l1=Math.hypot(...e1),l2=Math.hypot(...e2),lx=Math.hypot(...x);if(l1<1||l2<1||Math.abs(dt(e1,e2))>.2*l1*l2) return;
      const lg=l1>=l2?e1:e2,L=Math.max(l1,l2),s=Math.min(l1,l2),w=vn(lg),u=vn(x),v=vn([w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]]),c=[0,1,2].map(k=>p.A.concat(p.B).reduce((a,q)=>a+q[k],0)/8);delete p.A;delete p.B;Object.assign(p,{k:"obox",c,u,v,w,h:[lx/2,s*Math.abs(dt(vn(l1>=l2?e2:e1),v))/2,L/2]});});}
  // every point of a 3D shape (for the view's box)
  const ppts=p=>p.k==="cyl"?[p.a,p.b]:p.k==="sph"?[p.c]:p.k==="obox"?[-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(c=>p.c.map((v,k)=>v+p.u[k]*a*p.h[0]+p.v[k]*b*p.h[1]+p.w[k]*c*p.h[2])))):p.A.concat(p.B);
  // the view for the 3D figure: the box the movement fills over the rep (every joint, the head, the equipment) and a turn
  // the side the 3D view opens from, where the usual three-quarter view hides the working muscle (the lats on a pull-up, the
  // hamstrings on a deadlift): of eight angles, the one that shows most of the main muscle over the rep, equipment in the
  // way counted, weighed against turning far from the flat figure's side. Radians; 1.1 is the usual view, past 1.57 is from behind
  const YAW3={};Object.entries({"0.35":["Bradford Press","Cable Chest Press","Cable Front Raise","Chest Press","Front Raise","Incline Machine Press","Kettlebell Clean & Press","Machine Chest Press","Overhead Press","Push Press","Svend Press"],
    "0.6":["Incline Press","Cable Abduction"],
    "2.05":["Handstand Push-Up","Wall Handstand Hold"],
    "0.85":["Archer Push-Up","Bent-Over Lateral Raise","Kettlebell Row","Knee Push-Up","One-Arm DB Row","Pendlay Row","Prone T-Raise","Push-Ups","Rear Delt Fly","Rear-Delt Fly","Seal Row","Wide Push-Up"],
    
    "0.4":["Banded Side Steps","Monster Walk"],
    "0.75":["Lateral Lunge"],
    "1.15":["Kettlebell Clean"],
    "1":["Cable Upright Row"],
    "0.7":["Wall Slide","Wall Slides","Scapular Wall Slide","Wall Angels"],
    "2.1":["Chair Dips","Leg Press","Single-Leg Leg Press","Leg-Press Calf Raise","Wall Push-Up","Neck Curl","Pike Push-Ups"],
    "1.9":["Machine Pullover"],
    "2.4":["Back Extension","Backpack Bent-Over Row","Band Pull-Apart","Band Pull-Aparts","Band Row","Barbell Shrug","Bench Dip","Bent-Over Row","Cable Adduction (inner)","Cable External Rotation","Cable Pull-Through","Cable Shrug","Cable Y-Raise","Calf Raises","Clamshell","Copenhagen Plank","Cuban Press","Curtsy Lunge","Deadlift","Decline Bench Press","Decline Cable Fly","Decline Dumbbell Fly","Deficit Deadlift","Donkey Calf Raise","Donkey Kick","Dumbbell Shrug","Face Pull","Face Pulls","Farmer's Carry","Glute Kickback","Glute-Ham Raise","Good Morning","Inverted / Backpack Row","Inverted Row","Iso-Lateral Pulldown","Iso-Lateral Row","Kettlebell Farmer's Carry","Kettlebell Halo","Kettlebell Romanian Deadlift","Kettlebell Snatch","Kickstand RDL","Kneeling High Cable Row","Lat Pulldown","Leaning Cable Lateral Raise","Low Row Machine","Machine Dip","Machine High Row","Machine Shrug","Neutral-Grip Lat Pulldown","Nordic Curl","One-Arm Kettlebell Swing","Prone Y-T-W","Rack Pull","Reverse-Grip Pushdown","Romanian Deadlift","Rope Climb","Rope Pushdown","Seated Row","Side-Lying Leg Raise","Single-Arm Cable Pushdown","Single-Arm Cable Row","Single-Arm Lat Pulldown","Single-Leg RDL","Smith Machine Calf Raise","Smith Machine Row","Standing Calf Raise","Standing Leg Curl","Stiff-Leg Deadlift","Straight-Arm Pulldown","Sumo Deadlift","T-Bar Row","Tibialis Raise","Towel Row","Triceps Pushdown","Two-Hand Kettlebell Swing","Underhand Lat Pulldown","Yates Row"],
    "2.9":["Assisted Pull-Up","Chin-Up","Muscle-Up","Negative Pull-Up","Neutral-Grip Pull-Up","Pull-Up","Pull-Ups","Scapular Pull-Up","Weighted Pull-Up","Wide-Grip Pull-Up"]}).forEach(([y,l])=>l.forEach(n=>{YAW3[n]=+y;}));
  function view3(name){const o=OF[name],F=FAM[o.f],tm=o.tempo||F.tempo,T=tm[0]+tm[1]+tm[2]+tm[3],lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],add=(q,r)=>{r=r||0;for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],q[i]-r);hi[i]=Math.max(hi[i],q[i]+r);}};
    for(let i=0;i<12;i++){const P=pose3(name,T*i/12,false),J=P.J,u=[J.sh[0]-J.hip[0],J.sh[1]-J.hip[1],J.sh[2]-J.hip[2]],ul=Math.hypot(...u)||1;
      add(J.hip,14);add(J.sh,16);add(J.sh.map((v,k)=>v+u[k]/ul*30),12);["L","R"].forEach(sd=>{add(J[sd].el,6);add(J[sd].wr,8);add(J[sd].leg.an,8);add(J[sd].leg.toe,6);});
      P.props.forEach(p=>ppts(p).forEach(q=>add(q,p.r&&p.r<12?p.r:0)));}
    lo[1]=Math.min(lo[1],0);const c=[0,1,2].map(i=>(lo[i]+hi[i])/2),h=[0,1,2].map(i=>(hi[i]-lo[i])/2);
    const j0=FAM[o.f].pose(0,0,false,o);return {c,h,yaw:YAW3[name]||(j0.v3&&!isTop(j0,o)?.35:1.1)};}
  // the muscles the exercise works, for the avatar's heat colours: the main group full, the rest lighter
  function tints3(name){const t={},SUB={Back:["Lats","Upper Back","Lower Back"],Shoulders:["Front Delts","Side Delts","Rear Delts"]};
    muscleFor(name).filter(m=>m!=="Other").forEach((m,i)=>(SUB[m]||[m]).forEach(g=>{t[g]=Math.max(t[g]||0,i?.45:1);}));return t;}
  // the 3D view is the default in the exercise sheet (where WebGL works); choosing the flat figure is remembered
  let CV3=null;   // the exercise sheet's one 3D canvas (kept across sheets: one WebGL context, not one per opening)
  let use3d=true;try{use3d=localStorage.getItem("yallaFig3d")!=="0";}catch(_){}
  let cur=null;   // the figure on screen: {name, el, cap, btn, raf, t0, held, run, bad, key}
  const still=()=>!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
  // an exercise's own cues and mistake when it has them; the family's when it has only the generic text
  const GENERIC=/^Move through a full range of motion/;
  function cuesFor(name){const o=OF[name],F=FAM[o.f],c=explainFor(name).cues||[];return c.length&&!GENERIC.test(c[0])?{c,caps:o.caps||[1,-1,2,0]}:{c:o.cues||F.cues||[],caps:F.caps||[0,1,2,-1]};}   // an exercise's own cues run setup, move, return
  function badFor(name){const o=OF[name],d=o.bad>=0?(DONTS[name]||[])[o.bad]:null;return d||o.badText||FAM[o.f].badText||"";}
  // whether the mistake is a movement of its own: some exercises have only its text (bad:-1), and the button would play the
  // good form in red. Joints and gear are compared over one repetition; half a centimetre anywhere counts.
  const SHOWN={};
  function showsBad(name){if(!badFor(name)) return false;if(name in SHOWN) return SHOWN[name];
    const o=OF[name],T=(o.tempo||FAM[o.f].tempo).reduce((a,b)=>a+b,0);
    const far=(a,b)=>typeof a==="number"?typeof b!=="number"||Math.abs(a-b)>.5:!!a&&typeof a==="object"&&(!b||typeof b!=="object"||Object.keys(a).some(k=>far(a[k],b[k])));
    for(let i=0;i<12;i++){const a=pose3(name,T*i/12,true),b=pose3(name,T*i/12,false);if(far(a.J,b.J)||far(a.props,b.props)) return SHOWN[name]=true;}
    return SHOWN[name]=false;}
  function caption(name,ph,bad){
    if(bad){const d=badFor(name);return d?"✕ "+d.replace(/\.$/,""):"";}
    const q=cuesFor(name),i=q.caps[ph];return i>=0&&q.c[i]?q.c[i].replace(/\.$/,""):"";}
  function paint(now){if(!cur) return;const F=FAM[OF[cur.name].f],s=(cur.run?now-cur.t0:cur.held)/1000,p=still()?{t:1,ph:1}:phase(OF[cur.name].tempo||F.tempo,s,F.wave);
    cur.el.innerHTML=frameSVG(cur.name,p.t,p.ph,cur.bad);
    const text=caption(cur.name,p.ph,cur.bad),key=(cur.bad?"!":"")+text;
    if(key!==cur.key){cur.key=key;cur.cap.classList.toggle("bad",cur.bad);if(text){cur.cap.textContent=text;cur.cap.classList.add("on");}else cur.cap.classList.remove("on");}
    if(cur.run) cur.raf=requestAnimationFrame(paint);}
  // full screen: the figure's own card, with its buttons, moves into a page over everything and back again, so the movement,
  // the 3D body and the mistake toggle simply go on
  let FS=null;
  function full(on){if(on===!!FS||on&&!cur) return;const host=on?cur.host:FS.host;
    if(on){const el=document.createElement("div"),mark=document.createComment("figure");el.className="figfull";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label",cur.name+", full screen");
      el.innerHTML='<div class="ff-hd"></div>';el.firstChild.textContent=cur.name;
      host.replaceWith(mark);el.appendChild(host);document.body.appendChild(el);FS={host,mark,el};}
    else{FS.mark.replaceWith(host);FS.el.remove();FS=null;}
    const b=host.querySelector(".fsbtn");if(b){b.setAttribute("aria-label",on?"Leave full screen":"Full screen");b.classList.toggle("on",on);b.focus({preventScroll:true});}
    if(cur&&cur.host===host){if(cur.d3){AV3.zoom(1);AV3.redraw();}else cur.flatZoom();}}
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&FS){e.preventDefault();e.stopPropagation();full(false);}},true);
  function stop(){full(false);const d=!!(cur&&cur.d3);if(cur&&cur.raf) cancelAnimationFrame(cur.raf);cur=null;return d;}   // true when the 3D view had the avatar
  // fills the host with the figure, its caption and the mistake toggle, and starts it; hides the host when the exercise
  // has no assessed figure yet
  function show(name,host){stop();if(!host) return;if(!OF[name]){host.hidden=true;host.innerHTML="";return;}
    const F=FAM[OF[name].f],hasBad=showsBad(name),d3ok=(host.id==="infoFig"||host.id==="peekFig")&&AV3.supported();host.hidden=false;   // 3D in the exercise sheet and the press-and-hold preview
    host.innerHTML='<button class="exfig-fig" type="button" aria-label="'+esc(name)+': how it moves. Tap to pause, pinch to zoom.">'
      +'<svg viewBox="'+(OF[name].vb||F.vb)+'" aria-hidden="true"><defs><linearGradient id="figGear" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--accent)"/><stop offset="1" style="stop-color:var(--accent-b)"/></linearGradient></defs><g></g></svg></button><button class="zoombtn" type="button"></button><button class="fsbtn" type="button" aria-label="Full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i" d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><path class="o" d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/></svg></button>'
      +'<div class="exfig-row"><span class="exfig-cap" aria-live="polite"></span>'+(d3ok?'<button class="exfig-3d" type="button" aria-pressed="false" aria-label="Show it on your 3D body">3D</button>':'')+(hasBad?'<button class="exfig-bad" type="button" aria-pressed="false">Common mistake</button>':'')+'</div>'
      +(tip(name)?'<div class="exfig-tip">'+esc(tip(name))+'</div>':'')+(own?'<div class="exfig-own">Drawn to your height and measurements.</div>':'');
    if(d3ok){if(!CV3){CV3=document.createElement("canvas");CV3.className="exfig-cv";CV3.setAttribute("aria-hidden","true");}CV3.hidden=true;host.querySelector(".exfig-fig").appendChild(CV3);}
    cur={name,host,el:host.querySelector("g"),cap:host.querySelector(".exfig-cap"),btn:host.querySelector(".exfig-bad"),raf:0,t0:performance.now(),held:0,run:!still(),bad:false,key:null,d3:false};
    host.querySelector(".fsbtn").onclick=e=>{e.stopPropagation();full(!FS);};   // (the card moves away under the tap: further up it would read as a tap beside the preview, and close it)
    const b3=host.querySelector(".exfig-3d");if(b3) b3.onclick=()=>set3d(!cur.d3);
    // the flat figure zooms by enlarging its drawing; one finger moves it once it is enlarged
    const box=host.querySelector(".exfig-fig"),svg=box.querySelector("svg"),zb=host.querySelector(".zoombtn");let vz={z:1,x:0,y:0},drag=null,slid=0;
    const flat=()=>!!cur&&cur.host===host&&!cur.d3,zset=v=>{vz=v;box.style.touchAction=v.z>1?"none":"";svg.style.transform=v.z>1?"translate("+f1(v.x*box.clientWidth/2)+"px,"+f1(-v.y*box.clientHeight/2)+"px) scale("+v.z.toFixed(3)+")":"";AV3.zlabel(zb,v.z);};
    const pinching=AV3.pinch(box,{on:flat,get:()=>vz,set:v=>{drag=null;zset(v);}});cur.flatZoom=()=>{zset({z:1,x:0,y:0});zb.onclick=()=>{const z=AV3.znext(vz.z);zset({z,x:0,y:0});};};cur.flatZoom();
    box.onpointerdown=e=>{slid=0;drag=flat()&&vz.z>1&&e.isPrimary?{x:e.clientX,y:e.clientY,v:vz}:null;};box.onpointerup=box.onpointercancel=()=>{drag=null;};
    box.onpointermove=e=>{if(!drag||!e.isPrimary||pinching()) return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y,m=vz.z-1,cl=a=>Math.max(-m,Math.min(m,a));if(Math.hypot(dx,dy)>6) slid=1;if(slid) zset({z:vz.z,x:cl(drag.v.x+2*dx/box.clientWidth),y:cl(drag.v.y-2*dy/box.clientHeight)});};
    box.onclick=()=>{if(!cur||still()||flat()&&(slid||pinching())) return;
      if(cur.run){cur.held=performance.now()-cur.t0;cur.run=false;cancelAnimationFrame(cur.raf);}else{cur.t0=performance.now()-cur.held;cur.run=true;cur.raf=requestAnimationFrame(paint);}};
    if(cur.btn) cur.btn.onclick=()=>{cur.bad=!cur.bad;cur.btn.setAttribute("aria-pressed",String(cur.bad));cur.btn.textContent=cur.bad?"Show it done right":"Common mistake";cur.t0=performance.now();cur.held=0;if(!cur.run) paint(performance.now());};
    paint(performance.now());if(b3&&use3d) set3d(true);}
  // the 3D view: the person's own avatar doing the movement, driven by this figure's joints at the same moment (the flat
  // figure keeps running underneath for the caption and the timing, so pausing and the mistake toggle work on both)
  function set3d(on){if(!cur) return;const me=cur,host=me.host,cv=host.querySelector(".exfig-cv"),svg=host.querySelector(".exfig-fig svg"),b=host.querySelector(".exfig-3d");
    me.d3=on;use3d=on;try{localStorage.setItem("yallaFig3d",on?"1":"0");}catch(_){}
    if(b){b.setAttribute("aria-pressed",String(on));b.setAttribute("aria-label",on?"Show the flat figure":"Show it on your 3D body");b.textContent=on?"2D":"3D";}
    if(!on){me.flatZoom();cv.hidden=true;svg.style.visibility="";host.classList.remove("is3d");return;}
    cv.hidden=false;const name=me.name,v=view3(name);me.flatZoom();
    AV3.show(cv,avatarBody(),tints3(name),()=>{},()=>{if(cur===me&&me.d3) set3d(true);},{zoom:host.querySelector(".zoombtn"),onTap:()=>host.querySelector(".exfig-fig").click(),
      fig:{vb:v,yaw:v.yaw,at:()=>cur===me?pose3(name,(me.run?performance.now()-me.t0:me.held)/1000,me.bad):null,sample:c=>pose3(name,c,me.bad)}})
      .then(()=>{if(cur===me&&me.d3){svg.style.visibility="hidden";host.classList.add("is3d");}}).catch(()=>{if(cur===me) set3d(false);});}
  // a person's body: lengths from height, sitting height, knee height and arm span, depths from girths, each against the
  // medians of the fit adults in ANSUR II (US Army, 2012; how they were chosen: AV_REF in app.js). Without measurements a woman gets the women's medians
  // (a slimmer neck and arms, a deeper chest, fuller hips and thighs for her height) and a man the reference at 180 cm.
  // The mid-thigh reference is the mean of the upper and lower thigh, the relaxed arm 0.92 of the flexed one.
  const REF={m:{H:175.5,sit:91.9,knee:55.2,span:182.1,neck:39.5,chest:101.4,waist:82.5,hips:97.7,thigh:50.1,calf:38.6,arm:33,cd:24,wd:20.6,bd:23},
             f:{H:162.6,sit:85.7,knee:50.8,span:165.4,neck:31.9,chest:87.9,waist:75.8,hips:95.3,thigh:47.5,calf:36,arm:26.1,cd:22.5,wd:18.4,bd:21.4}};
  let own=false;   // true when the figure is drawn to the person's own height or measurements; with no data it is a standard body
  function setBody(b){b=b||{};own=!!(b.H||b.sit||b.knee||b.span||b.waist||b.chest||b.hips||b.neck||b.arm||b.thigh||b.calf);   // sex alone picks the standard woman: not the person's own body
    const M=REF.m,sx=b.sex==="f"?"f":"m",F=REF[sx],H=b.H||(sx==="f"?F.H:180),s=H/180,r=H/F.H,cl=(v,a,c)=>Math.max(a,Math.min(c,v));
    const k180=180/M.H,seat=M.sit*k180-85,kneeOff=M.knee*k180-51,armRef=(M.span*k180-42.6)/2;   // the reference man at 180 cm: seat to hip joint, knee top above the joint, shoulder to fingertip
    const sit=b.sit||F.sit*r,knee=b.knee||F.knee*r,span=b.span||F.span*r,above=33*s,ankle=7*s;
    const torso=cl(sit-above-seat*s,41.6*s,62.4*s),shin=cl(knee-kneeOff*s-ankle,35.2*s,52.8*s),thigh=cl(H-above-torso-ankle-shin,35.2*s,52.8*s),ka=cl((span-42.6*s)/2/(armRef*s),.85,1.15);
    Object.assign(SEG,{ankle,shin,thigh,torso,ua:33.5*s*ka,fa:26.5*s*ka,grip:7*s*ka,heel:6.5*s,toe:20.5*s});MID=(SEG.toe-SEG.heel)/2;ARM=SEG.fa+SEG.grip;
    const rel=k=>b[k]?b[k]/H/(M[k]/M.H):sx==="f"?F[k]/F.H/(M[k]/M.H):1,dr=k=>F[k]/F.H/(M[k]/M.H),kk=v=>cl(v,.7,1.5);
    Object.assign(BK,{s,ka,sh:sx==="f"?.96:1,kl:(shin+thigh)/88,head:(sx==="f"?.95:1)*Math.sqrt(H/(sx==="f"?F.H:180)),neck:kk(rel("neck")),arm:kk(rel("arm")),thigh:kk(rel("thigh")),calf:kk(rel("calf")),
      chest:kk(b.chest?rel("chest"):sx==="f"?dr("cd"):1),waist:kk(b.waist?rel("waist"):sx==="f"?dr("wd"):1),hips:kk(b.hips?rel("hips"):sx==="f"?(dr("bd")+dr("hips"))/2:1)});}
  // setup tips from the person's proportions (mechanics are sound; evidence on growth outcomes is thin, so they stay tips)
  function tip(name){const o=OF[name];if(!own||!o) return "";
    if(o.f==="squat"){const lean=FAM.squat.pose(1,0,false,o).tb;if(lean>38) return "Your thighs are long for your torso, so a back squat leans you forward about "+Math.round(lean)+"°. A heel lift, a front squat or a goblet squat keeps you more upright.";}
    return "";}
  // the person's avatar: the figure's body standing at ease (arms hanging), each muscle group tinted by its share of the
  // weekly set target, as on the balance map
  function avatarSVG(tint){const j=FAM.curl.pose(0,3,false,{}),bands=Object.keys(tint||{}).filter(g=>tint[g]>0).map(g=>({m:g,op:1,alpha:+(.22+.78*Math.min(1,tint[g])).toFixed(2)}));
    const top=j.S.y-(33*BK.s+4),h=-top+4;
    return '<svg viewBox="'+f1(-34*BK.s-4)+' '+f1(top)+' '+f1(68*BK.s+8)+' '+f1(h)+'" role="img" aria-label="Your body">'+anat(j,bands)+'</svg>';}
  return {show, stop, full, setBody, tip, avatar:avatarSVG, pose3, _view3:view3, _bad:badFor, _showsBad:showsBad, _cues:cuesFor, get own(){return own;}, has:n=>!!OF[n], _fam:FAM, _of:OF, get _mid(){return MID;}, _frame:frameSVG, _com:com, _cop:cop, _head:headAt, _fv:{com3,cop3,headC,PJ,v3,vs,vl,vd,pull}, _stack:stackR, _seg:SEG, _surf:SURF, _bk:BK};
})();

// what the other files use from this one
export { FIG };
