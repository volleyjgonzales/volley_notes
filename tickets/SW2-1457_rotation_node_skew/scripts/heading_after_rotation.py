import re,sys
L=open(sys.argv[1],errors='replace').read().split('\n')
# rotations merged at the start of an order: reported heading samples vs target
i=0; out=[]
for n,l in enumerate(L):
    if l.startswith('[proxy_node-2] AgvCmdList:'):
        cm=[]; k=n+1
        while k<len(L) and L[k].startswith('[proxy_node-2] \t- '): cm.append(L[k].split('- ',1)[1]); k+=1
        if cm and cm[0].startswith('Rotate') and any(not c.startswith('Rotate') for c in cm):
            rots=[int(re.search(r'Rotate to (-?\d+)',c).group(1)) for c in cm if c.startswith('Rotate')]
            agv=re.search(r'hito_proxy\.(a\d+)',L[n-3] if 'hito_proxy' in L[n-3] else L[n-4] if 'hito_proxy' in L[n-4] else L[n-1])
            hs=[]
            for j in range(k,min(k+80,len(L))):
                if 'Current Pose' in L[j]:
                    h=int(re.search(r'heading=(-?\d+)',L[j]).group(1)); d=re.search(r'driving=(\w+)',L[j-1]); y=re.search(r'x=([\d.]+)m, y=([\d.]+)m',L[j]).groups()
                    hs.append((h,d.group(1) if d else '?',y))
                if 'has completed' in L[j]: break
            out.append((rots,hs))
seen=set()
for rots,hs in out:
    key=str(hs)
    if key in seen: continue
    seen.add(key)
    tgt=rots[-1]; xy0=hs[0][2] if hs else None
    near=[(h,d) for h,d,xy in hs if xy==xy0 and abs(((h-tgt+180)%360)-180)<=8]
    print('target',tgt,'samples at start node near target:',near)
