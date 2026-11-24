import sys
from pathlib import Path
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py import message_to_yaml
from rosidl_runtime_py.utilities import get_message

bag, out_dir, wanted = sys.argv[1], Path(sys.argv[2]), {int(i) for i in sys.argv[3].split(",")}
out_dir.mkdir(parents=True, exist_ok=True)
reader = rosbag2_py.SequentialReader()
reader.open(rosbag2_py.StorageOptions(uri=bag, storage_id="mcap"), rosbag2_py.ConverterOptions("", ""))
Event = get_message("interfaces/srv/Plan_Event")
requests, n = {}, 0
while reader.has_next():
    topic, data, t = reader.read_next()
    if topic != "/scheduler/plan/_service_event":
        continue
    ev = deserialize_message(data, Event)
    seq = ev.info.sequence_number
    if ev.request:
        requests[seq] = ev.request[0].request_data
    if ev.response:
        req = requests.pop(seq, None)
        if n in wanted and req is not None:
            (out_dir / f"plan_{n:04d}_request.yaml").write_text(message_to_yaml(req))
            (out_dir / f"plan_{n:04d}_response.yaml").write_text(message_to_yaml(ev.response[0].response_data))
        n += 1
