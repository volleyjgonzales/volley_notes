import sys
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message

bag = sys.argv[1]
reader = rosbag2_py.SequentialReader()
reader.open(rosbag2_py.StorageOptions(uri=bag, storage_id="mcap"), rosbag2_py.ConverterOptions("", ""))
reader.set_filter(rosbag2_py.StorageFilter(topics=["/scheduler/plan/_service_event"]))
Event = get_message("interfaces/srv/Plan_Event")
start = None
requests = {}
n = 0
while reader.has_next():
    topic, data, t = reader.read_next()
    if topic != '/scheduler/plan/_service_event':
        continue
    start = start or t
    try:
        ev = deserialize_message(data, Event)
    except Exception as e:
        print(f'UNDECODABLE t={(t - start) / 1e9:9.1f}s size={len(data)}')
        continue
    seq = ev.info.sequence_number
    if ev.request:
        requests[seq] = (t, ev.request[0].request_data)
    if ev.response:
        resp = ev.response[0].response_data
        t0, req = requests.pop(seq, (t, None))
        jobs = ",".join(j.type_name or str(j.type) for j in req.pending_jobs) if req else "?"
        notes = {j.job.note for j in resp.scheduled_jobs if j.job.note}
        print(f"{n:4d} seq={seq} t={(t0 - start) / 1e9:9.1f}s ok={resp.success} pending=[{jobs}]"
              f" active={len(req.active_jobs) if req else '?'} planned={len(req.planned_jobs) if req else '?'}"
              f" | {resp.message[:90]} | {'; '.join(sorted(notes))[:160]}")
        n += 1
