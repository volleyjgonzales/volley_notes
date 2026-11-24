import sys
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py import message_to_yaml
from rosidl_runtime_py.utilities import get_message

reader = rosbag2_py.SequentialReader()
reader.open(rosbag2_py.StorageOptions(uri=sys.argv[1], storage_id="mcap"), rosbag2_py.ConverterOptions("", ""))
types = {t.name: t.type for t in reader.get_all_topics_and_types()}
want = [t for t in types if "bay_readiness" in t or t.endswith("parameter_events")]
print(want)
start = None
while reader.has_next():
    topic, data, t = reader.read_next()
    start = start or t
    if topic in want:
        msg = deserialize_message(data, get_message(types[topic]))
        text = message_to_yaml(msg)
        if "readiness" in text or "bay_readiness" in topic:
            print(f"t={(t - start) / 1e9:.1f}s {topic}: {' '.join(text.split())[:300]}")
