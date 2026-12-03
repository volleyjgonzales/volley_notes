import gdb, os, signal, threading, time
out_dir = os.environ["SMP_OUT"]; warm = float(os.environ.get("SMP_WARM", "0")); n = int(os.environ.get("SMP_N", "100"))
interval = float(os.environ.get("SMP_INT", "0.1"))
os.makedirs(out_dir, exist_ok=True)
for cmd in ("set pagination off", "set confirm off", "set print thread-events off", "set debuginfod enabled off"):
    try: gdb.execute(cmd)
    except gdb.error: pass
go = threading.Event(); done = False; first = True
def killer():
    global first
    while not done:
        go.wait(); go.clear()
        time.sleep(warm if first else interval); first = False
        if done: break
        try:
            pid = gdb.selected_inferior().pid
            if pid: os.kill(pid, signal.SIGINT)
        except Exception: pass
threading.Thread(target=killer, daemon=True).start()
go.set()
gdb.execute("run %s > %s/run.log 2>&1" % (gdb.parameter("args"), out_dir))
count = 0
while count < n:
    try:
        gdb.execute("thread 1", to_string=True)
        s = gdb.execute("bt 70", to_string=True)
    except gdb.error:
        break
    count += 1
    open("%s/s_%d.txt" % (out_dir, count), "w").write(s)
    go.set()
    try: gdb.execute("continue", to_string=True)
    except gdb.error: break
done = True; go.set()
try: gdb.execute("kill")
except gdb.error: pass
print("samples", count)
