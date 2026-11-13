import sys, re
txt = open(sys.argv[1]).read().split("output:")[1]
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 999
blocks = txt.split("        - guid:")[1:]
print(len(blocks), "action nodes")
for i, blk in enumerate(blocks[:limit]):
    g = lambda k: (re.search(rf"\b{k}: (\S+)", blk) or [None, ""])[1]
    poses = [p[0] for p in re.findall(r"pose: \{node_id: (\d+)(?:, heading: (-?\d+))?\}", blk)]
    par = re.search(r"parents: (\[[^\]]*\])", blk)
    print(i, "job", g("job_id"), "type", g("type"), "agv", g("agv_id"), "->".join(poses), "parents", par[1] if par else "[]")
states = re.findall(r"job:\n\s+guid: (\d+)[\s\S]*?state: (\d)", txt)
print("job states", states)
