import sys, math
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message
bag, topic, t0, t1 = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
r = rosbag2_py.SequentialReader()
r.open(rosbag2_py.StorageOptions(uri=bag, storage_id='mcap'), rosbag2_py.ConverterOptions('', ''))
T = get_message({t.name: t.type for t in r.get_all_topics_and_types()}[topic])
prev = None
while r.has_next():
    name, data, t = r.read_next()
    ts = t / 1e9
    if name != topic or ts < t0 or ts > t1: continue
    m = deserialize_message(data, T)
    yaw = math.degrees(m.pose.yaw)
    key = (round(yaw, 2), m.is_moving, m.state_string, m.current_goal_type)
    if key != prev:
        print(f"{ts:.2f} yaw={yaw:8.2f} moving={m.is_moving} state={m.state_string} goal={m.current_goal_type}")
        prev = key
