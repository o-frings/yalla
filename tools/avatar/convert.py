# Packs Yalla's 3D avatar into avatar.bin.gz: Quaternius's male and female Universal Base Characters (CC0 1.0,
# quaternius.com: smooth human bodies with eyes and brows) and the reaction clips from the Universal Animation Library 1
# and 2 (CC0 1.0). Both bodies and the clips share one 65-bone rig. Per model: positions (cm, y up, z forward),
# triangles, which part a vertex is on (0 the body, 2 an eye, 3 a brow), its four strongest bones and weights, and the
# muscle colouring (see regions). Clips are stored
# as each bone's world turn from the rest pose per frame (the app turns them into parent-relative turns); clips from
# library 1 (a Rigify rig with other bone names) are mapped onto this rig by name and carried over the same way.
# Usage: sh fetch.sh SRC (and the base characters by hand, see fetch.sh) && python3 -m venv v && v/bin/pip install numpy &&
# v/bin/python convert.py SRC ../../avatar.bin.gz
# (then bump ?v= in AV3's SRC in av3.js)
import json, struct, sys, os, re, math, gzip
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from gltf import GLB, qmul, qinv, qrot, qnorm
SRC=sys.argv[1]; OUT=sys.argv[2]
M_GLB=os.path.join(SRC,'Superhero_Male_FullBody.gltf'); F_GLB=os.path.join(SRC,'Superhero_Female_FullBody.gltf'); U2=os.path.join(SRC,'ual2.glb'); U1=os.path.join(SRC,'ual1.glb')
# the muscle groups of the app's muscle map (its MGROUPS), numbered for the file
REG={n:i+1 for i,n in enumerate(['Chest','Lats','Upper Back','Lower Back','Front Delts','Side Delts','Rear Delts','Biceps','Triceps','Forearms','Quads','Adductors','Hamstrings','Glutes','Glute Med','Calves','Core','Neck'])}

def model(path):
    g=GLB(path); G=g.globals(); sk=g.j['skins'][0]; J=sk['joints']
    # bones in parent-first order (the skin's joint list), each with its parent and rest head
    order=[]; seen=set()
    def visit(ni):
        if ni in seen: return
        if ni in g.parent and g.parent[ni] in J: visit(g.parent[ni])
        seen.add(ni); order.append(ni)
    for ni in J: visit(ni)
    idx={ni:k for k,ni in enumerate(order)}; skin2ord=[idx[ni] for ni in J]
    bones=[{'name':g.nodes[ni].get('name'),'parent':idx.get(g.parent.get(ni),-1),'h':[round(float(c)*100,3) for c in G[ni][0]]} for ni in order]
    pos=[];tri=[];part=[];jt=[];wt=[];nrm=[]
    # every skinned mesh: the body, then the eyes and brows (drawn as features)
    meshes=sorted([n for n in g.nodes if 'mesh' in n],key=lambda n:0 if re.search('Eye',n.get('name',''),re.I) is None else 1)
    for mn in meshes:
     kind=3 if re.search('brow',mn.get('name',''),re.I) else 2 if re.search('Eye',mn.get('name',''),re.I) else 0
     for pr in g.j['meshes'][mn['mesh']]['primitives']:
        base=len(pos)//3; a=pr['attributes']
        P=g.acc(a['POSITION'])*100; Nn=g.acc(a['NORMAL']); Jo=g.acc(a['JOINTS_0']); Wo=g.acc(a['WEIGHTS_0'])
        if Wo.dtype!=np.float32: Wo=Wo.astype(np.float32)/(255 if Wo.dtype==np.uint8 else 65535)
        I=g.acc(pr['indices']).astype(int)
        mat=g.j['materials'][pr['material']]['name'] if 'material' in pr else ''
        joint=1 if re.search('Joint',mat,re.I) else kind
        for v in range(len(P)):
            pos+=[float(x) for x in P[v]]; nrm.append(Nn[v]); part.append(joint)
            w=[(float(Wo[v][k]),skin2ord[int(Jo[v][k])]) for k in range(4)]; w.sort(reverse=True); tot=sum(x for x,_ in w) or 1
            q=[round(255*x/tot) for x,_ in w]; q[0]+=255-sum(q); jt+=[b if q[k] else 0 for k,(_,b) in enumerate(w)]; wt+=q
        tri+=[int(i)+base for i in I]
    return {'bones':bones,'pos':pos,'tri':tri,'part':part,'jt':jt,'wt':wt,'nrm':nrm,'g':g,'G':G,'order':order}

def regions(md):
    # the muscle colouring, as on the app's muscle map: 18 groups, each its own patch with soft edges. Where each group
    # sits is a map over the rest-pose body (a T-pose, arms out along x), written below as a function of position
    # (region): on the trunk by height and the angle round the trunk's centre line (0 in front, 180 behind), on the legs
    # by height and the angle round each leg (0 in front, + toward the outside), on the arms by distance from the
    # shoulder joint and the angle round the arm (0 on top, + in front). The shapes follow the anatomy: the pectorals'
    # lower edge rising to the armpit, the trapezius a diamond down the upper back, the lats as wings tapering to the
    # waist, the erectors as two strips beside the spine, the glutes split by the cleft, the deltoid ending in a V, the
    # calves narrowing to the Achilles.
    # Each corner of the mesh then finds, by stepping across that map in 16 directions, how far it is to each group near
    # it; each triangle takes its own group and the nearest other one, and its corners carry s = (distance to the other)
    # − (distance to its own), which is + on its side and − past the border, at any angle. The GPU picks the group by the
    # sign and fades each patch out over the last 1.6 cm before the border, so borders run as smooth curves with a thin
    # grey gap between neighbouring muscles (where three meet, the gap hides the join). Head, hands and feet stay plain;
    # eyes and brows are drawn apart.
    B=md['bones']; name=[b['name'] for b in B]; bi={n:k for k,n in enumerate(name)}
    H=lambda n: np.array(B[bi[n]]['h'])
    P=np.array(md['pos']).reshape(-1,3); T=np.array(md['tri']).reshape(-1,3); R=REG; part=md['part']
    hipY=H('thigh_l')[1]; chestY=H('spine_03')[1]; neckY=H('neck_01')[1]; headY=H('Head')[1]; pelY=H('pelvis')[1]
    lowY=(H('spine_01')[1]+H('spine_02')[1])/2; kneeY=H('calf_l')[1]; ankY=H('foot_l')[1]; hipX=abs(H('thigh_l')[0])
    foldY=hipY-12; midY=(kneeY+ankY)/2; armre=re.compile(r'^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_')
    # the trunk's centre line (front to back) by height: the middle of each 2 cm slice of the body near the midline
    body=np.array([not armre.match(name[md['jt'][4*v]]) and part[v]==0 for v in range(len(P))])
    ys=np.arange(P[:,1].min(),P[:,1].max()+2,2.0); zc=[]
    for y in ys:
        m=body&(np.abs(P[:,1]-y)<1.5)&(np.abs(P[:,0])<10); zc.append((P[m,2].max()+P[m,2].min())/2 if m.sum()>3 else np.nan)
    zc=np.array(zc); ok=~np.isnan(zc); zc=np.interp(ys,ys[ok],zc[ok]); zcen=lambda y: float(np.interp(y,ys,zc))
    def legax(y,sd):
        j=[H('thigh_'+sd),H('calf_'+sd),H('foot_'+sd)]; yy=[j[2][1],j[1][1],j[0][1]]
        return float(np.interp(y,yy,[j[2][0],j[1][0],j[0][0]])),float(np.interp(y,yy,[j[2][2],j[1][2],j[0][2]]))
    ARM={}
    for sd in 'lr':
        S=H('upperarm_'+sd); E=H('lowerarm_'+sd); W=H('hand_'+sd); d=(W-S)/np.linalg.norm(W-S); ARM[sd]=(S,d,float(np.linalg.norm(E-S)),float(np.linalg.norm(W-S)))
    def ang(a): return (a+180)%360-180
    lin=lambda v,a0,a1,b0,b1: b0+(b1-b0)*min(1,max(0,(v-a0)/(a1-a0)))
    def body_region(x,y,z):
        ax=abs(x); a=abs(math.degrees(math.atan2(ax,z-zcen(y)))); fr=.5+.5*math.cos(math.radians(a))
        headcut=(headY-3)*fr+(headY-.5)*(1-fr)-3*max(0,ax-5.5); neckcut=(neckY-2)*fr+(neckY+2)*(1-fr)+2.5*max(0,ax-6)
        if ax<10 and y>headcut and y>neckY: return 0
        if y>neckcut and y>neckY-6: return R['Neck'] if a<110 else R['Upper Back']        # behind, the trapezius reaches the skull
        if y>pelY+6:
            if a<85:
                if y>neckY-3: return R['Upper Back']                                     # the trapezius' slope, seen from the front
                if y>chestY-6+9*(a/85)**1.5: return 0 if a<2.5 else R['Chest']           # the pectorals: their lower edge rises to the armpit; the sternum between
                return R['Core']
            tw=lin(y,lowY+4,neckY-3,0,80)                                                # the trapezius' half-width (degrees from the back midline) by height
            if a>180-tw or y>neckY-3: return R['Upper Back']
            if a>152 and y<lin(a,152,180,lowY-2,lowY+6): return R['Lower Back']          # the erectors beside the spine, tapering up
            ylo=lin(a,100,160,lowY+3,pelY+8)                                              # the lats' lower edge slants down toward the spine
            if y<chestY+3 and y>ylo and a>lin(y,chestY+3,ylo,92,112): return R['Lats']
            if a<105 and y>chestY: return R['Chest'] if a<93 else R['Upper Back']
            return R['Lower Back'] if a>150 else R['Core']
        if a<75 and y>hipY+2+5*(a/75): return R['Core']
        if y>foldY and a>=75:
            if a<120: return R['Glute Med'] if y>lin(a,75,120,hipY-1,hipY-6) and y<pelY+8 else (R['Quads'] if a<100 else R['Glutes'])
            if y>lin(a,120,175,pelY+6,pelY+1): return R['Lower Back'] if a>150 else R['Glute Med']
            return 0 if a>176 else R['Glutes']                                            # the gluteal cleft
        sd='l' if x>=0 else 'r'; lx,lz=legax(y,sd); lat=(x-lx)*(1 if sd=='l' else -1); th=math.degrees(math.atan2(lat,z-lz))
        if y>kneeY+1:
            if th>115 or th<-140: return R['Glutes'] if y>lin(th if th>0 else 360+th,115,220,foldY+5,foldY) else R['Hamstrings']
            if y<kneeY+lin(-th,-60,0,6,3) and th>-140: return 0                              # the kneecap
            if th<-55: return R['Adductors'] if y>kneeY+.45*(hipY-kneeY) else R['Quads']
            return R['Quads']
        if y>ankY+7: return R['Calves'] if abs(th)>lin(y,ankY+7,midY,128,95) else 0     # narrowing smoothly to the Achilles
        return 0
    def arm_region(sd,u,th,p):
        S,d,le,lw=ARM[sd]; at=abs(th)
        if u<-5: return body_region(*p)
        if u<lin(at,0,150,.46,.26)*le:                                                    # the deltoid, ending in a V on the outside of the arm
            if at>150: return 0
            return R['Front Delts'] if th>35 else R['Rear Delts'] if th<-35 else R['Side Delts']
        if u<le-1.5: return 0 if at<8 or at>172 else (R['Biceps'] if th>0 else R['Triceps'])
        if u<le+2: return R['Triceps'] if th<-20 and u<le else 0                         # the elbow
        if u<lw-2: return R['Forearms']
        return 0
    def to_uv(kind,sd,p):
        x,y,z=p
        if kind=='arm':
            S,d,le,lw=ARM[sd]; q=np.array(p)-S; u=float(q@d); w=q-d*u; return u,math.degrees(math.atan2(w[2],w[1])),max(1.5,float(math.hypot(w[1],w[2])))
        if kind=='leg':
            lx,lz=legax(y,sd); lat=(x-lx)*(1 if sd=='l' else -1); return y,math.degrees(math.atan2(lat,z-lz)),max(1.5,math.hypot(lat,z-lz))
        zz=zcen(y); return y,math.degrees(math.atan2(x,z-zz)),max(1.5,math.hypot(x,z-zz))
    def from_uv(kind,sd,u,v,r):
        c,s_=math.cos(math.radians(v)),math.sin(math.radians(v))
        if kind=='arm':
            S,d,le,lw=ARM[sd]; return tuple(S+d*u+np.array([0,c*r,s_*r]))
        if kind=='leg':
            lx,lz=legax(u,sd); sg=1 if sd=='l' else -1; return (lx+sg*s_*r,u,lz+c*r)
        zz=zcen(u); return (s_*r,u,zz+c*r)
    def reg(kind,sd,u,v,r):
        p=from_uv(kind,sd,u,v,r)
        if kind=='arm': return arm_region(sd,u,ang(v),p)
        return body_region(*p)
    REACH=8.0; STEP=.5; DIRS=[(math.cos(2*math.pi*k/16),math.sin(2*math.pi*k/16)) for k in range(16)]
    cache={}
    def near(vx,kind,sd):
        # this corner's group and how far (cm across the surface) to each other group within reach
        key=(vx,kind,sd)
        if key in cache: return cache[key]
        u0,v0,r0=to_uv(kind,sd,P[vx]); g0=reg(kind,sd,u0,v0,r0); D={g0:0.0}
        at=lambda du,dc: reg(kind,sd,u0+du,v0+math.degrees(dc/r0),r0)
        for cu,cv in DIRS:
            k=1
            while k*STEP<=REACH:
                g=at(cu*k*STEP,cv*k*STEP)
                if g!=g0:
                    a,b=(k-1)*STEP,k*STEP
                    for _ in range(5):
                        m=(a+b)/2
                        if at(cu*m,cv*m)==g0: a=m
                        else: b=m
                    dd=(a+b)/2
                    if dd<D.get(g,1e9): D[g]=dd
                    break
                k+=1
        cache[key]=(g0,D); return cache[key]
    quads=[]; st=[]; VR={}; VD={}
    from collections import Counter
    for f,tri in enumerate(T):
        if part[tri[0]]>1: quads.append((0,0,0,0)); st+=[0,0]*3; continue     # eyes and brows: their own colour
        b=name[Counter([md['jt'][4*v] for v in tri]).most_common(1)[0][0]]; c=P[tri].mean(0); sd='l' if c[0]>=0 else 'r'
        kind='arm' if (armre.match(b) or (b.startswith('clavicle') and abs(c[0])>abs(ARM[sd][0][0])-8)) else ('leg' if c[1]<=foldY else 'trunk')
        nn=[near(int(v),kind,sd) for v in tri]; own=Counter([g for g,_ in nn]).most_common(1)[0][0]
        # each corner's own group and how far inside it it lies (for sizing one muscle on its own)
        for v,(g,D) in zip(tri,nn):
            v=int(v)
            if v not in VR: VR[v]=g; VD[v]=min([dd for k,dd in D.items() if k!=g] or [REACH])
        others={}
        for g,D in nn:
            for k,dd in D.items():
                if k!=own: others[k]=min(others.get(k,1e9),dd)
        if not others: quads.append((own,)*4); st+=[9900,9900]*3; continue
        oth=min(others,key=others.get); quads.append((own,oth,own,oth))
        for g,D in nn:
            sv=D.get(oth,REACH)-D.get(own,REACH)
            st+=[max(-30000,min(30000,round(sv*100))),9900]
    n=len(P); vreg=[VR.get(v,0) for v in range(n)]; vdist=[min(255,round(VD.get(v,0)*20)) for v in range(n)]
    return quads,st,vreg,vdist
def clip_delta(g,name,bone_names,rename=None,fps=30):
    # each bone's world turn from rest per frame, and the pelvis's travel (cm)
    G0=g.globals(); ch,dur=g.anim(name); nf=max(2,int(round(float(dur)*fps))+1)
    src={ (rename or {}).get(nm,nm):i for nm,i in g.name.items() }
    drv=[k for k,nm in enumerate(bone_names) if nm in src]
    pel=src.get('pelvis'); q=[]; tr=[]
    for f in range(nf):
        G=g.globals(ch,min(float(dur),f/fps))
        for k in drv:
            i=src[bone_names[k]]; q.append(qnorm(qmul(G[i][1],qinv(G0[i][1]))))
        tr.append((G[pel][0]-G0[pel][0])*100)
    return drv,np.array(q),np.array(tr),float(dur),nf

def ual1_names():
    m={'DEF-hips':'pelvis','DEF-spine.001':'spine_01','DEF-spine.002':'spine_02','DEF-spine.003':'spine_03','DEF-neck':'neck_01','DEF-head':'Head'}
    for s,t in (('L','l'),('R','r')):
        m.update({f'DEF-shoulder.{s}':f'clavicle_{t}',f'DEF-upper_arm.{s}':f'upperarm_{t}',f'DEF-forearm.{s}':f'lowerarm_{t}',f'DEF-hand.{s}':f'hand_{t}',
                  f'DEF-thigh.{s}':f'thigh_{t}',f'DEF-shin.{s}':f'calf_{t}',f'DEF-foot.{s}':f'foot_{t}',f'DEF-toe.{s}':f'ball_{t}'})
        for a,b in (('f_index','index'),('f_middle','middle'),('f_ring','ring'),('f_pinky','pinky'),('thumb','thumb')):
            for k in '123': m[f'DEF-{a}.0{k}.{s}']=f'{b}_0{k}_{t}'
    return m

M=model(M_GLB); F=model(F_GLB)
assert [b['name'] for b in M['bones']]==[b['name'] for b in F['bones']], 'the two mannequins must share the rig'
names=[b['name'] for b in M['bones']]
M['q'],M['st'],M['vreg'],M['vdist']=regions(M); F['q'],F['st'],F['vreg'],F['vdist']=regions(F)
G2=GLB(U2); CLIPS=[(G2,'Yes',None,'yes'),(G2,'Idle_No_Loop',None,'no'),(GLB(U1),'Idle_Loop',ual1_names(),'idle'),(GLB(U1),'Hit_Chest',ual1_names(),'hitChest'),(GLB(U1),'Hit_Head',ual1_names(),'hitHead')]
# ---- hairstyles: Quaternius's CC0 hair meshes from the same pack (Hairstyles/Origin at 0/glTF), each refitted to the
# other body's head too (scaled about the head joint by the heads' heights, then pushed out wherever it would dip under
# the scalp); and the faded undercut (the "Peaky Blinders" cut with a fade), built from each head's own scalp: a thick
# layer on top, longest at the front and combed back, a thin layer on the sides and back that fades to skin above the
# ears. Each vertex carries a density (1 hair, 0 skin) that the app shades between the hair's tone and the skin's.
HAIR_DIR=os.path.join(SRC,'hair')
HAIR={'buzz':('Hair_Buzzed','Hair_BuzzedFemale'),'short':('Hair_SimpleParted','Hair_SimpleParted'),'long':('Hair_Long','Hair_Long'),'buns':('Hair_Buns','Hair_Buns'),'beard':('Hair_Beard','Hair_Beard')}
HAIR_SRC={'Hair_Buzzed':'m','Hair_SimpleParted':'m','Hair_Beard':'m','Hair_BuzzedFemale':'f','Hair_Long':'f','Hair_Buns':'f'}
def hair_mesh(name):
    g=GLB(os.path.join(HAIR_DIR,name+'.gltf')); G=g.globals(); P=[];T=[]
    for i,nd in enumerate(g.nodes):
        if 'mesh' not in nd: continue
        t,q,sc=G[i]
        for pr in g.j['meshes'][nd['mesh']]['primitives']:
            base=len(P); V=g.acc(pr['attributes']['POSITION'])
            for v in V: P.append((t+qrot(q,np.array(v,float)*sc))*100)
            T+= [int(x)+base for x in g.acc(pr['indices'])]
    return np.array(P),T
def head_of(md):
    B=md['bones']; bi={b['name']:k for k,b in enumerate(B)}; Pm=np.array(md['pos']).reshape(-1,3); hj=np.array(B[bi['Head']]['h'])
    hv=np.array([md['part'][v]==0 and md['jt'][4*v]==bi['Head'] for v in range(len(Pm))]); return Pm,hv,hj,Pm[hv,1].max()
def wrap(Pt,md,gap=.15):
    # push any point that sits inside the head (by direction from the head's middle) out to just above the scalp
    Pm,hv,hj,top=head_of(md); C=np.array([0,hj[1]+(top-hj[1])*.45,Pm[hv,2].mean()]); H=Pm[hv]-C
    th=np.arctan2(H[:,0],H[:,2]); ph=np.arcsin(np.clip(H[:,1]/np.linalg.norm(H,axis=1),-1,1)); R=np.linalg.norm(H,axis=1)
    NT,NP=48,24; grid=np.zeros((NT,NP))
    it=((th+np.pi)/(2*np.pi)*NT).astype(int)%NT; ip=np.clip(((ph+np.pi/2)/np.pi*NP).astype(int),0,NP-1)
    for a,b_,r in zip(it,ip,R): grid[a,b_]=max(grid[a,b_],r)
    out=[]
    for p in Pt:
        d=p-C; r=np.linalg.norm(d); t_=np.arctan2(d[0],d[2]); f_=np.arcsin(np.clip(d[1]/max(r,1e-6),-1,1))
        a=int((t_+np.pi)/(2*np.pi)*NT)%NT; b_=min(NP-1,max(0,int((f_+np.pi/2)/np.pi*NP)))
        g0=max(grid[(a+da)%NT,min(NP-1,max(0,b_+db))] for da in (-1,0,1) for db in (-1,0,1))
        out.append(C+d/r*(g0+gap) if 0<g0 and r<g0+gap else p)
    return np.array(out)
def refit(P,src,dst):
    _,_,hs,ts=head_of(src); _,_,hd,td=head_of(dst); k=(td-hd[1])/(ts-hs[1]); return hd+(P-hs)*k
def undercut(md):
    Pm,hv,hj,top=head_of(md); N=np.array(md['nrm']); Tm=np.array(md['tri']).reshape(-1,3)
    eyes=Pm[np.array(md['part'])==2]; ey=eyes[:,1].mean(); brow=Pm[np.array(md['part'])==3][:,1].mean() if (np.array(md['part'])==3).any() else ey+2.2
    zc=Pm[hv&(np.abs(Pm[:,1]-ey)<1.5),2].mean()
    sm=lambda u: (lambda v: v*v*(3-2*v))(min(1,max(0,u)))
    def line(p):
        fr=sm((p[2]-(zc+1))/5); bk=sm(((zc-2)-p[2])/5)
        return (brow+3.6)*fr+(ey-5)*bk+(ey+2.4)*(1-fr-bk)          # the hairline: the forehead, the temples above the ears, the nape
    mask=np.array([hv[v] and Pm[v,1]>line(Pm[v]) for v in range(len(Pm))])
    keep=[t for t in Tm if mask[t].all()]; vs=sorted(set(int(x) for t in keep for x in t)); idx={v:i for i,v in enumerate(vs)}
    P=[];D=[]
    for v in vs:
        p=Pm[v]; n=N[v]/max(1e-6,np.linalg.norm(N[v])); topness=sm((p[1]-(top-6.5))/1.0)    # the disconnected top: the top 6.5 cm of the head (a sharp line)
        side=sm((p[1]-line(p))/4.5)                                                       # the fade: skin at the hairline, full 4.5 cm above
        fr=sm((p[2]-zc)/7)
        thick=topness*(1.9+1.1*fr)+(1-topness)*.22*side                                   # long on top, longest at the front
        q=p+n*thick+np.array([0,.4*topness*fr,-.9*topness*fr])                             # the front lifted and combed back
        P.append(q); D.append(max(topness,.45*side))                                       # clipped sides read lighter than the long top
    return np.array(P),[idx[int(x)] for t in keep for x in t],D
def styles(md,key,other):
    out=[]
    for st,(mn,fn) in HAIR.items():
        nm=mn if key=='m' else fn; P,T=hair_mesh(nm)
        if HAIR_SRC[nm]!=key: P=refit(P,other,md)
        P=wrap(P,md,.12 if st!='beard' else .08); out.append((st,P,T,[1.0]*len(P)))
    P,T,D=undercut(md); out.append(('undercut',P,T,D))
    return out
blobs=[]
def add(b):
    b=b+b'\0'*((4-len(b)%4)%4); blobs.append(b); return sum(len(x) for x in blobs[:-1])
mods={}
for key,md in (('m',M),('f',F)):
    n=len(md['part']); print(key,'vertices',n,'triangles',len(md['tri'])//3)
    mods[key]={'n':n,'tris':len(md['tri'])//3,'bones':md['bones'],
      'pos':add(struct.pack('<%df'%len(md['pos']),*md['pos'])),'tri':add(struct.pack('<%dH'%len(md['tri']),*md['tri'])),
      'part':add(bytes(md['part'])),'jt':add(bytes(md['jt'])),'wt':add(bytes(md['wt'])),'quad':add(bytes([r for q in md['q'] for r in q])),'st':add(struct.pack('<%dh'%len(md['st']),*md['st'])),'vreg':add(bytes(md['vreg'])),'vdist':add(bytes(md['vdist']))}
    hs=[]
    for st,P,T,D in styles(md,key,F if key=='m' else M):
        fl=[float(x) for x in np.array(P).reshape(-1)]
        hs.append({'name':st,'n':len(P),'tris':len(T)//3,'pos':add(struct.pack('<%df'%len(fl),*fl)),'tri':add(struct.pack('<%dH'%len(T),*T)),'dens':add(bytes([max(0,min(255,round(d*255))) for d in D]))})
        print('  hair',st,len(P),'vertices',len(T)//3,'triangles')
    mods[key]['hair']=hs
clips=[]
for g,nm,ren,key in CLIPS:
    drv,q,tr,dur,nf=clip_delta(g,nm,names,ren)
    clips.append({'name':key,'src':nm,'fps':30,'frames':nf,'dur':round(dur,3),'bones':drv,
      'q':add(np.round(np.clip(q.reshape(-1),-1,1)*32767).astype('<i2').tobytes()),'tr':add(np.array(tr,dtype='<f4').reshape(-1).tobytes())})
    print('clip',key,nf,'frames',len(drv),'bones')
hdr=json.dumps({'v':8,'names':names,'models':mods,'clips':clips,'regions':REG,
  'source':'Quaternius Universal Base Characters and Universal Animation Library 1 and 2 (CC0 1.0), quaternius.com'},separators=(',',':')).encode()
hdr+=b' '*((4-(len(hdr)+4)%4)%4)
out=struct.pack('<I',len(hdr))+hdr+b''.join(blobs); gz=gzip.compress(out,9,mtime=0); open(OUT,'wb').write(gz)
print(OUT,len(out),'bytes; gzipped',len(gz))
from collections import Counter
for key,md in (('m',M),('f',F)): print(key,'faces by front-upper region',sorted(Counter(q[0] for q in md['q']).items()))
