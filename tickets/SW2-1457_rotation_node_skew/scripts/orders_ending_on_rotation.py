import re,sys,collections,datetime
L=open(sys.argv[1],errors='replace').read().split('\n')
hdr=re.compile(r"^\[proxy_node-2\] \[(\w+)\] \[(\d+\.\d+)\] \[hito_proxy\.(a\d+)\]: (.*)")
orders={}; cur={} ; lastagv=None; mode=None; blk=None
order_of={}
for i,l in enumerate(L):
    m=hdr.match(l)
    if m:
        lvl,t,agv,msg=m.groups(); t=float(t); lastagv=agv; mode=None
        mm=re.search(r"AGV has published order '(\w+)'",msg)
        if mm:
            cur[agv]=mm.group(1); orders[cur[agv]]=dict(agv=agv,t0=t,cmds=None,poses=[],done=None,after=[],events=[])
        o=orders.get(cur.get(agv))
        if o is None: continue
        if msg.startswith('Active Order Status'): mode='status'; blk=[]; o.setdefault('blks',[]).append(blk)
        elif msg.startswith('Waiting on order id'): mode='pose'; o['poses'].append([t,None,None])
        elif 'has completed' in msg and o['done'] is None: o['done']=t
        elif o['done'] is not None and len(o['after'])<6: o['after'].append((t,msg[:110]))
        if lvl in('ERROR','WARN') or 'Cancel' in msg: o['events'].append((t,msg[:140]))
    elif l.startswith('[proxy_node-2]') and lastagv and cur.get(lastagv) in orders:
        o=orders[cur[lastagv]]; body=l[len('[proxy_node-2] '):]
        if mode=='status' and body.strip().startswith('- '): blk.append(body.strip()[2:])
        if mode=='pose':
            d=re.search(r"driving=(\w+)",body)
            if d: o['poses'][-1][1]=d.group(1)
            h=re.search(r"heading=(-?\d+)",body)
            if h: o['poses'][-1][2]=int(h.group(1))
tot=0; rows=[]
for oid,o in orders.items():
    b=o.get('blks') or [[]]
    cmds=b[0]
    if not cmds: continue
    tot+=1
    if cmds[-1].startswith('Rotate'):
        rows.append((oid,o,cmds))
print('orders with a command list:',tot,' ending on a rotation:',len(rows))
for oid,o,cmds in rows:
    tgt=int(re.search(r"Rotate to (-?\d+)",cmds[-1]).group(1))
    dur=None if o['done'] is None else round(o['done']-o['t0'],1)
    print('\n',o['agv'],oid[:8],datetime.datetime.fromtimestamp(o["t0"], datetime.timezone.utc).strftime('%m-%d %H:%M:%S'),'cmds=',[c.split(' @')[0] for c in cmds],'target',tgt,'duration_s',dur)
    print('   poses (t+s, driving, heading):',[(round(p[0]-o['t0'],1),p[1],p[2]) for p in o['poses']])
    print('   after complete:',[(round(t-o['done'],2),m[:70]) for t,m in o['after'][:4]])
    if o['events']: print('   events:',o['events'])
