# MakeHuman's default skeleton (CC0): joints as the middle of their marker vertices, bones in parent-first order
import json,os
import numpy as np
def base_verts(MH):
    V=[]
    for line in open(os.path.join(MH,'base.obj')):
        if line.startswith('v '): V.append([float(x)*10 for x in line.split()[1:4]])
    return np.array(V)
def skeleton(V,MH):
    d=json.load(open(os.path.join(MH,'default.mhskel'))); J=d['joints']; B=d['bones']
    jp={k:V[v].mean(0) for k,v in J.items()}
    names=list(B.keys())
    # parents before children
    order=[];seen=set()
    def visit(n):
        if n in seen: return
        p=B[n]['parent']
        if p: visit(p)
        seen.add(n); order.append(n)
    for n in names: visit(n)
    bones=[{'name':n,'parent':B[n]['parent'],'head':B[n]['head'],'tail':B[n]['tail'],'h':jp[B[n]['head']],'t':jp[B[n]['tail']]} for n in order]
    return bones,J
