import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(()=>{ FIG.setBody(null); const F=FIG._fam,O=FIG._of,C=FIG._com,SG=FIG._seg,N=80,T=[...Array(N+1)].map((_,i)=>i/N),ARM=SG.fa+SG.grip;
  const P=(n,t,bad)=>F[O[n].f].pose(t,bad?2:0,!!bad,O[n]),all=(n,fn)=>T.map(t=>fn(P(n,t),t)),mx=a=>Math.max(...a),mn=a=>Math.min(...a),f=v=>Math.round(v*100)/100,d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const n="Chin-Up",j1=P(n,1),h1=FIG._head(j1),G=j1.Wr;
  const out={under:f(mx(all(n,j=>Math.abs(C(j,0).x-j.Wr.x)))),lens:f(mx(all(n,j=>Math.max(Math.abs(d(j.S,j.E)-SG.ua),Math.abs(d(j.E,j.Wr)-ARM))))),chin:f(mx(h1.map(p=>p.y))-G.y),
    face:f(mn(all(n,j=>mn(FIG._head(j).map(p=>d(p,j.Wr)))))),front:f(mn(T.slice(40).map(t=>{const j=P(n,t),u={x:Math.sin(j.tb*Math.PI/180),y:-Math.cos(j.tb*Math.PI/180)},fw={x:-u.y,y:u.x};return (j.E.x-j.S.x)*fw.x+(j.E.y-j.S.y)*fw.y;}))),
    lean:f(j1.tb),pullLean:f(P("Pull-Up",1).tb),floor:f(mx(all(n,j=>Math.max(j.Ak.y,j.toe.y)))),pface:f(mn(all("Pull-Up",j=>mn(FIG._head(j).map(p=>d(p,j.Wr)))))),inc:!!O["Incline Press"]&&O["Incline Press"].f==="bench"};
  return out;});
ok('Chin-up: hangs true under the bar; arms keep their lengths; chin at or above the bar at the top; head never into the bar; elbows in front of the trunk in the top half; feet off the floor', r.under<.5&&r.lens<.05&&r.chin<3&&r.face>2.4&&r.front>0&&r.floor<-2, r);
ok('Pull-up: the head draws back enough to clear the bar', r.pface>2.4, r);
ok('Incline Press shows the incline bench figure', r.inc, r);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
