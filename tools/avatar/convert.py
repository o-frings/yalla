# Packs Yalla's 3D avatar into avatar.bin.gz: Quaternius's male and female Universal Base Characters (CC0 1.0,
# quaternius.com: smooth human bodies with eyes and brows) and the reaction clips from the Universal Animation Library 1
# and 2 (CC0 1.0). Both bodies and the clips share one 65-bone rig. Per model: positions (cm, y up, z forward),
# triangles, which part a vertex is on (0 the body, 2 an eye, 3 a brow), its four strongest bones and weights, and the
# muscle colouring (see regions). Clips are stored
# as each bone's world turn from the rest pose per frame (the app turns them into parent-relative turns); clips from
# library 1 (a Rigify rig with other bone names) are mapped onto this rig by name and carried over the same way.
# Usage: sh fetch.sh SRC (and the base characters by hand, see fetch.sh) && python3 -m venv v && v/bin/pip install numpy &&
# v/bin/python convert.py SRC ../../avatar.bin.gz
# (then bump ?v= in AV3's SRC in app.js)
import json, struct, sys, os, re, math, gzip
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from gltf import GLB, qmul, qinv, qrot, qnorm
SRC=sys.argv[1]; OUT=sys.argv[2]
M_GLB=os.path.join(SRC,'Superhero_Male_FullBody.gltf'); F_GLB=os.path.join(SRC,'Superhero_Female_FullBody.gltf'); U2=os.path.join(SRC,'ual2.glb'); U1=os.path.join(SRC,'ual1.glb')
REG={'Chest':1,'Shoulders':2,'Biceps':3,'Triceps':4,'Core':5,'Back':6,'Glutes':7,'Quads':8,'Hamstrings':9,'Calves':10,'Forearms':11,'Lower Back':12,'Neck':13}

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
    # the muscle colouring, drawn with smooth borders. Every border is a cut through the rest-pose body (a T-pose: arms
    # out along x): across the arms at set distances from the shoulder, across the trunk, head and legs at set heights.
    # A trunk cut sits at one height in front and another behind (the hip crease in front, the gluteal fold behind),
    # blended round the side; the neck's lower cut rises fast away from the midline so the shoulders stay off the neck.
    # Each triangle takes the cut nearest to it and names the regions on either side of it, in front and behind
    # (front-upper, front-lower, back-upper, back-lower; on the arms "upper" is the side toward the shoulder); each of
    # its corners carries s (signed distance past the cut: + upper) and t (+ front, - back). The GPU picks the colour
    # per pixel from those two values, so every border runs as a smooth curve across the faces; two neighbouring
    # triangles that take different cuts agree, since between two cuts both name the same region.
    B=md['bones']; name=[b['name'] for b in B]; bi={n:k for k,n in enumerate(name)}
    H=lambda n: np.array(B[bi[n]]['h'])
    P=np.array(md['pos']).reshape(-1,3); N=np.array(md['nrm']); T=np.array(md['tri']).reshape(-1,3); R=REG
    hipY=H('thigh_l')[1]; chestY=H('spine_03')[1]; neckY=H('neck_01')[1]; headY=H('Head')[1]; pelY=H('pelvis')[1]
    lowY=(H('spine_01')[1]+H('spine_02')[1])/2; kneeY=H('calf_l')[1]; ankY=H('foot_l')[1]
    ff=lambda nz: (lambda f: f*f*(3-2*f))(min(1,max(0,(nz+.3)/.6)))     # how far to the front a surface faces, 0 behind to 1 in front
    # trunk, head and legs: (height in front, height behind, change in height per cm from the midline beyond a given
    # distance), then the regions above (front, back) and below (front, back). The head's cut drops beside the neck so
    # the ears stay plain; the neck's lower cut rises beside it so the shoulders stay off the neck
    CUTS=[((headY-3,headY-.5,-3,5.5),(0,0),(R['Neck'],R['Neck'])),
          ((neckY-2,neckY+2,2.5,6),(R['Neck'],R['Neck']),(R['Chest'],R['Back'])),
          ((chestY-2,lowY,0,0),(R['Chest'],R['Back']),(R['Core'],R['Lower Back'])),
          ((hipY+2,pelY+3,0,0),(R['Core'],R['Lower Back']),(R['Quads'],R['Glutes'])),
          ((hipY-12,hipY-12,0,0),(R['Quads'],R['Glutes']),(R['Quads'],R['Hamstrings'])),
          ((kneeY+5,kneeY+1,0,0),(R['Quads'],R['Hamstrings']),(0,R['Calves'])),
          ((ankY+7,ankY+7,0,0),(0,R['Calves']),(0,0))]
    cutY=lambda c,x,nz: (lambda f: c[0][0]*f+c[0][1]*(1-f))(ff(nz))+c[0][2]*max(0,abs(x)-c[0][3])
    # which cuts a triangle may take, by its bone: the head only its own, the neck the two neck cuts, the rest all but the head's
    cand=lambda b: [0] if b=='Head' else [0,1] if b=='neck_01' else list(range(1,len(CUTS)))
    # front or back on the trunk: by how far in front of the spine's line a point is (the mid-line of the side), which
    # follows the body's shape better than which way the surface faces (a breast's underside faces down and out); on the
    # legs by which way the surface faces; blended across the hips
    sp=sorted([(H(n)[1],H(n)[2]) for n in ('pelvis','spine_01','spine_02','spine_03','neck_01')])
    zsp=lambda y: float(np.interp(y,[a for a,_ in sp],[b for _,b in sp]))
    def tval(p,nz):
        # the line runs 2 cm in front of the spine at the chest (the armpit's mid-line) and 3 cm behind it at the waist,
        # where the obliques (core) wrap round the flank and the lower back is only the strip beside the spine
        off=float(np.interp(p[1],[lowY,chestY-2],[-3,2]))
        w=min(1,max(0,(p[1]-(hipY-14))/18)); w=w*w*(3-2*w); return w*max(-1,min(1,(p[2]-zsp(p[1])-off)/8))+(1-w)*nz
    # arms, by distance along the arm from the shoulder joint: trunk | shoulder cap | upper arm | forearm | hand
    def arm_cuts(sd):
        S=H('upperarm_'+sd); E=H('lowerarm_'+sd); W=H('hand_'+sd); d=(W-S)/np.linalg.norm(W-S); le=np.linalg.norm(E-S)
        return S,d,[(-5,(R['Chest'],R['Back']),(R['Shoulders'],R['Shoulders'])),(.32*le,(R['Shoulders'],R['Shoulders']),(R['Biceps'],R['Triceps'])),
                     (le,(R['Biceps'],R['Triceps']),(R['Forearms'],R['Forearms'])),(np.linalg.norm(W-S)-2,(R['Forearms'],R['Forearms']),(0,0))]
    ARM={sd:arm_cuts(sd) for sd in 'lr'}
    armb=re.compile(r'^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_')
    from collections import Counter
    quads=[]; st=[]
    for f,tri in enumerate(T):
        b=name[Counter([md['jt'][4*v] for v in tri]).most_common(1)[0][0]]; c=P[tri].mean(0); sd='l' if c[0]>=0 else 'r'
        onarm=bool(armb.match(b)) or (b.startswith('clavicle') and abs(c[0])>abs(ARM[sd][0][0])-8)
        if md['part'][tri[0]]>1: quads.append((0,0,0,0)); st+=[0,0]*3; continue     # eyes and brows: their own colour
        if onarm:
            S,d,cuts=ARM[sd]; u=float(np.dot(c-S,d)); k=min(range(len(cuts)),key=lambda i: abs(u-cuts[i][0])); cu,up,lo=cuts[k]
            quads.append((up[0],lo[0],up[1],lo[1]))
            for v in tri: st+=[max(-30000,min(30000,round((cu-float(np.dot(P[v]-S,d)))*100))),round(float(N[v][2])*1000)]
        else:
            nzc=float(N[tri].mean(0)[2]); k=min(cand(b),key=lambda i: abs(c[1]-cutY(CUTS[i],c[0],nzc))); cu,up,lo=CUTS[k]
            quads.append((up[0],lo[0],up[1],lo[1]))
            for v in tri:
                nz=float(N[v][2]); t=tval(P[v],nz)
                st+=[max(-30000,min(30000,round((float(P[v][1])-cutY(CUTS[k],P[v][0],nz))*100))),max(-1000,min(1000,round(t*1000)))]
    return quads,st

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
M['q'],M['st']=regions(M); F['q'],F['st']=regions(F)
G2=GLB(U2); CLIPS=[(G2,'Yes',None,'yes'),(G2,'Idle_No_Loop',None,'no'),(GLB(U1),'Idle_Loop',ual1_names(),'idle'),(GLB(U1),'Hit_Chest',ual1_names(),'hitChest'),(GLB(U1),'Hit_Head',ual1_names(),'hitHead')]
blobs=[]
def add(b):
    b=b+b'\0'*((4-len(b)%4)%4); blobs.append(b); return sum(len(x) for x in blobs[:-1])
mods={}
for key,md in (('m',M),('f',F)):
    n=len(md['part']); print(key,'vertices',n,'triangles',len(md['tri'])//3)
    mods[key]={'n':n,'tris':len(md['tri'])//3,'bones':md['bones'],
      'pos':add(struct.pack('<%df'%len(md['pos']),*md['pos'])),'tri':add(struct.pack('<%dH'%len(md['tri']),*md['tri'])),
      'part':add(bytes(md['part'])),'jt':add(bytes(md['jt'])),'wt':add(bytes(md['wt'])),'quad':add(bytes([r for q in md['q'] for r in q])),'st':add(struct.pack('<%dh'%len(md['st']),*md['st']))}
clips=[]
for g,nm,ren,key in CLIPS:
    drv,q,tr,dur,nf=clip_delta(g,nm,names,ren)
    clips.append({'name':key,'src':nm,'fps':30,'frames':nf,'dur':round(dur,3),'bones':drv,
      'q':add(np.round(np.clip(q.reshape(-1),-1,1)*32767).astype('<i2').tobytes()),'tr':add(np.array(tr,dtype='<f4').reshape(-1).tobytes())})
    print('clip',key,nf,'frames',len(drv),'bones')
hdr=json.dumps({'v':5,'names':names,'models':mods,'clips':clips,'regions':REG,
  'source':'Quaternius Universal Base Characters and Universal Animation Library 1 and 2 (CC0 1.0), quaternius.com'},separators=(',',':')).encode()
hdr+=b' '*((4-(len(hdr)+4)%4)%4)
out=struct.pack('<I',len(hdr))+hdr+b''.join(blobs); gz=gzip.compress(out,9,mtime=0); open(OUT,'wb').write(gz)
print(OUT,len(out),'bytes; gzipped',len(gz))
from collections import Counter
for key,md in (('m',M),('f',F)): print(key,'faces by front-upper region',sorted(Counter(q[0] for q in md['q']).items()))
