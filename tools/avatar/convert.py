# Packs the MakeHuman base mesh (CC0 1.0, makehumancommunity.org) into avatar.bin.gz for Yalla's 3D body on Me: the body
# (and eyes), triangles, morph targets as sparse int8 deltas, the measuring ring of each tape site, a muscle region per
# vertex, each vertex's share in the arm (for the relaxed-arms pose) and the nipple patch the app smooths.
# Usage: sh fetch.sh SRC && python3 convert.py SRC ../../avatar.bin.gz   (then bump ?v= in AV3's SRC in app.js)
import json, struct, sys, os, re, math, gzip
here=sys.argv[1]; OUT=sys.argv[2]; T=os.path.join(here,'t')
V=[]; faces=[]; grp=None
for line in open(os.path.join(here,'base.obj')):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): grp=line.split()[1].strip()
    elif line.startswith('f ') and grp in ('body','helper-l-eye','helper-r-eye'):
        idx=[int(p.split('/')[0])-1 for p in line.split()[1:]]
        faces.append((idx,grp))
used=sorted({i for f,g in faces for i in f}); remap={o:n for n,o in enumerate(used)}
tris=[]
for f,g in faces:
    f=[remap[i] for i in f]
    for k in range(1,len(f)-1): tris.append((f[0],f[k],f[k+1]))
P=[[c*10 for c in V[o]] for o in used]   # decimetres to centimetres
n=len(P); print('vertices',n,'triangles',len(tris))
# vertex normals of the base mesh (for front/back)
N=[[0,0,0] for _ in range(n)]
for a,b,c in tris:
    ax,ay,az=P[a];bx,by,bz=P[b];cx,cy,cz=P[c]
    ux,uy,uz=bx-ax,by-ay,bz-az; vx,vy,vz=cx-ax,cy-ay,cz-az
    nx,ny,nz=uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx
    for i in (a,b,c): N[i][0]+=nx;N[i][1]+=ny;N[i][2]+=nz
def readT(name):
    d={}
    for line in open(os.path.join(T,name+'.target')):
        if not line or line[0]=='#': continue
        p=line.split()
        if len(p)==4 and int(p[0]) in remap: d[remap[int(p[0])]]=[float(x)*10 for x in p[1:]]
    return d
def mean(ds):
    out={}
    for d in ds:
        for k,v in d.items(): o=out.setdefault(k,[0,0,0]); o[0]+=v[0]/len(ds);o[1]+=v[1]/len(ds);o[2]+=v[2]/len(ds)
    return out
targets={}
for sx in ('male','female'):
    targets[sx]=mean([readT(f'{e}-{sx}-young') for e in ('african','asian','caucasian')])
    for k,f in (('muscle+','maxmuscle-averageweight'),('muscle-','minmuscle-averageweight'),('weight+','averagemuscle-maxweight'),('weight-','averagemuscle-minweight')):
        targets[sx+':'+k]=readT(f'universal-{sx}-young-{f}')
sites=['neck-circ','upperarm-circ','bust-circ','underbust-circ','waist-circ','hips-circ','thigh-circ','calf-circ','upperleg-height','lowerleg-height','napetowaist-dist','upperarm-length','lowerarm-length','shoulder-dist']
for s in sites:
    for d in ('incr','decr'): targets[s+':'+d]=readT(f'measure-{s}-{d}')
# measuring rings, from MakeHuman's measurement plugin
src=open(os.path.join(here,'measure.py')).read(); rings={}
for m in re.finditer(r"Measures\['measure/measure-([a-z-]+)-decr\|incr'\]\s*=\s*\[([0-9,\s]+)\]",src):
    idx=[int(x) for x in m.group(2).replace(' ','').split(',') if x]
    if all(i in remap for i in idx): rings[m.group(1)]=[remap[i] for i in idx]
print('rings',sorted(rings))
# muscle region per vertex: the rig's dominant bone says which limb or trunk part a vertex belongs to; the joint centres
# (MakeHuman's joint helpers) and the measuring rings give the landmarks that split a part into muscle groups, and the
# surface normal says front or back
Vall=[];grp=None;JV={}
for line in open(os.path.join(here,'base.obj')):
    if line.startswith('v '): Vall.append([float(x)*10 for x in line.split()[1:4]])
    elif line.startswith('g '): grp=line.split()[1].strip()
    elif line.startswith('f ') and grp.startswith('joint-'):
        for p in line.split()[1:]: JV.setdefault(grp,set()).add(int(p.split('/')[0])-1)
JC={g[6:]:[sum(Vall[i][k] for i in s_)/len(s_) for k in range(3)] for g,s_ in JV.items()}
def jt(name,x): return JC[name.replace('?','l' if x>=0 else 'r')]
def ringY(name): r=rings[name]; return sum(P[i][1] for i in r)/len(r)
yUB=ringY('underbust-circ'); yW=ringY('waist-circ'); yN=JC['neck'][1]; yHip=JC['l-upper-leg'][1]; yIl=yHip+9; yFold=yHip-8
print('landmarks: underbust',round(yUB,1),'waist',round(yW,1),'neck',round(yN,1),'hip',round(yHip,1))
W=json.load(open(os.path.join(here,'default_weights.mhw')))['weights']; best=[(0,'') for _ in range(n)]
for bone,lst in W.items():
    for i,w in lst:
        if i in remap:
            j=remap[i]
            if w>best[j][0]: best[j]=(w,bone)
REG={'Chest':1,'Shoulders':2,'Biceps':3,'Triceps':4,'Core':5,'Back':6,'Glutes':7,'Quads':8,'Hamstrings':9,'Calves':10,'Forearms':11,'Lower Back':12}
def unit(v): l=math.sqrt(sum(c*c for c in v)) or 1; return [c/l for c in v]
def proj(p,a,b):   # 0 at a, 1 at b
    d=[b[k]-a[k] for k in range(3)]; L=sum(c*c for c in d); return sum((p[k]-a[k])*d[k] for k in range(3))/L
def axisless(nv,a,b):   # the normal with its component along a→b removed
    d=unit([b[k]-a[k] for k in range(3)]); t=sum(nv[k]*d[k] for k in range(3)); return unit([nv[k]-t*d[k] for k in range(3)])
TRUNK=('spine','pelvis','breast','clavicle','shoulder01','neck')
TW={}
for j in range(n):
    b_=re.sub(r'\.[LR]$','',best[j][1])
    if b_.startswith(TRUNK): k_=round(P[j][1]/2); a_,z_=TW.get(k_,(0,[])) if isinstance(TW.get(k_,(0,[]))[1],list) else (0,[]); TW[k_]=(max(a_,abs(P[j][0])),z_+[P[j][2]])
TW={k:(a,(min(z)+max(z))/2) for k,(a,z) in TW.items()}
region=[0]*n
for j in range(n):
    bone=re.sub(r'\.[LR]$','',best[j][1]); p=P[j]; x,y,z=p; nv=unit(N[j]); ax=abs(x)
    S,E,Hh=jt('?-shoulder',x),jt('?-elbow',x),jt('?-hand',x); K,A=jt('?-knee',x),jt('?-ankle',x)
    arm=bone.startswith(('upperarm','lowerarm','wrist','metacarpal','finger')) or (bone in ('shoulder01','clavicle') and ax>abs(S[0])-2 and proj(p,S,E)>-.25)
    r=0
    if arm:
        u=proj(p,S,E); f=proj(p,E,Hh)
        if bone.startswith(('metacarpal','finger')) or f>.9: r=0
        elif bone.startswith(('lowerarm','wrist')) or f>.02: r=REG['Forearms']
        elif u<.42: r=REG['Shoulders']
        else: r=REG['Biceps'] if axisless(nv,S,E)[2]>0 else REG['Triceps']
    elif bone.startswith(('upperleg','lowerleg','foot','toe')):
        if bone.startswith(('foot','toe')) or y<A[1]+7: r=0
        elif y<K[1]-3: r=REG['Calves'] if nv[2]<0 else 0
        elif y<K[1]+5: r=0
        elif y>yFold and nv[2]<0: r=REG['Glutes']
        else: r=REG['Quads'] if nv[2]>=0 else REG['Hamstrings']
    else:   # trunk, neck, head: a side-facing normal counts as the side only out at the flank (in the cleavage or the
        # spine's furrow it is still front or back), judged against the trunk's half-width and middle at that height
        hw,zc=TW.get(round(y/2),(20,0)); side=abs(nv[2])<=.3 and ax>.72*hw
        front=nv[2]>.3 or (not side and abs(nv[2])<=.3 and z>=zc); back=not front and not side
        if y>yN+3 or bone in ('head','jaw') or bone.startswith(('oris','oculi','orbicularis','risorius','levator','special','tongue','eye')): r=0
        elif y>JC['l-clavicle'][1]+1: r=REG['Back'] if back or (not front and y<yN) else 0     # the trapezius behind the neck
        elif front: r=REG['Chest'] if y>yUB-1 else (REG['Core'] if y>yHip-4 else 0)
        elif back: r=REG['Back'] if y>yUB-4 else (REG['Lower Back'] if y>yIl and ax<8 else (REG['Back'] if y>yIl else (REG['Glutes'] if y>yFold else 0)))
        else: r=REG['Back'] if y>yUB-1 else (REG['Core'] if y>yIl else (REG['Glutes'] if y>yHip-4 else 0))
    region[j]=r
from collections import Counter; print('regions',sorted(Counter(region).items()))
# relaxed arms: each vertex's share in the arm (the rig's arm-chain bone weights, a third of the shoulder bone's, which
# moves with the arm as the shoulder blade turns), so the app can swing the arms down from MakeHuman's A-pose about the
# shoulder joint; the joint after morphing is the middle of the skin around it plus a fixed offset
CHAIN=('upperarm','lowerarm','wrist','metacarpal','finger'); tot=[0.0]*n; armw=[0.0]*n
for bone,lst in W.items():
    b_=re.sub(r'\.[LR]$','',bone); f=1 if b_.startswith(CHAIN) else (.33 if b_=='shoulder01' else 0)
    for i,w in lst:
        if i in remap: j=remap[i]; tot[j]+=w; armw[j]+=w*f
arm=bytes(min(255,round(255*armw[j]/tot[j]))) if False else bytes([min(255,round(255*armw[j]/tot[j])) if tot[j]>0 else 0 for j in range(n)])
pivot={}
for sd in ('l','r'):
    Jc=JC[sd+'-shoulder']; ids=[j for j in range(n) if math.dist(P[j],Jc)<9]
    cen=[sum(P[j][k] for j in ids)/len(ids) for k in range(3)]; pivot[sd]={'ids':ids,'off':[round(Jc[k]-cen[k],3) for k in range(3)]}
    print('pivot',sd,len(ids),'offset',pivot[sd]['off'])
# the nipples: a small patch around each tip (found on the female body, where they stand out) that the app smooths flat,
# so the avatar reads as a mannequin
F=targets['female']; Pf=[[P[i][0]+F.get(i,[0,0,0])[0],P[i][1]+F.get(i,[0,0,0])[1],P[i][2]+F.get(i,[0,0,0])[2]] for i in range(n)]
smooth=[]
for side in (1,-1):
    cand=[i for i in range(n) if 4<side*Pf[i][0]<14 and 25<Pf[i][1]<50 and Pf[i][2]>0]
    tip=max(cand,key=lambda i:Pf[i][2]); print('nipple tip',side,[round(c,1) for c in Pf[tip]])
    smooth+=[i for i in range(n) if math.dist(Pf[i],Pf[tip])<3.2]
print('smooth patch',len(smooth))
# pack: header JSON, then base positions (float32), triangles (uint16), regions (uint8), then each target (uint16 idx, int8 xyz)
blobs=[]; tinfo=[]
def add(b):
    blobs.append(b); return sum(len(x) for x in blobs[:-1])
pos=struct.pack('<%df'%(3*n),*[c for p in P for c in p]); o_pos=add(pos)
tri=struct.pack('<%dH'%(3*len(tris)),*[i for t in tris for i in t]); o_tri=add(tri)
reg=bytes(region); o_reg=add(reg+b'\0'*((4-len(reg)%4)%4))
o_arm=add(arm+b'\0'*((4-len(arm)%4)%4))
for name,d in targets.items():
    ks=sorted(d); mx=max([abs(c) for k in ks for c in d[k]]+[1e-6]); sc=mx/127
    idx=struct.pack('<%dH'%len(ks),*ks); dl=struct.pack('<%db'%(3*len(ks)),*[max(-127,min(127,round(c/sc))) for k in ks for c in d[k]])
    b=idx+dl; b+=b'\0'*((4-len(b)%4)%4); off=add(b); tinfo.append({'name':name,'n':len(ks),'scale':sc,'off':off})
hdr=json.dumps({'v':1,'n':n,'tris':len(tris),'pos':o_pos,'tri':o_tri,'reg':o_reg,'arm':o_arm,'pivot':pivot,'targets':tinfo,'rings':rings,'regions':REG,'smooth':smooth,
  'source':'MakeHuman base mesh, targets and default rig weights (CC0 1.0), makehumancommunity.org'},separators=(',',':')).encode()
hdr+=b' '*((4-(len(hdr)+4)%4)%4)
out=struct.pack('<I',len(hdr))+hdr+b''.join(blobs)
gz=gzip.compress(out,9,mtime=0); open(OUT,'wb').write(gz)
print(OUT,len(out),'bytes; gzipped',len(gz))
# sanity: the base mesh's circumferences and height
ys=[p[1] for p in P]; print('height',round(max(ys)-min(ys),1),'cm; feet at',round(min(ys),1))
def ring(name):
    r=rings[name]; return sum(math.dist(P[r[i]],P[r[i+1]]) for i in range(len(r)-1))
for k in sorted(rings): print(' ',k,round(ring(k),1))
print('nose z',round(max(p[2] for p in P),1),'back z',round(min(p[2] for p in P),1))
