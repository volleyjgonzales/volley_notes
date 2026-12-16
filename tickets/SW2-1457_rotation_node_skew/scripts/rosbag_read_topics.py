import sys, math
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message
bag, patterns = sys.argv[1], sys.argv[2].split(',')
t0 = float(sys.argv[3]) if len(sys.argv) > 3 else 0
t1 = float(sys.argv[4]) if len(sys.argv) > 4 else 9e18
r = rosbag2_py.SequentialReader()
r.open(rosbag2_py.StorageOptions(uri=bag, storage_id='mcap'), rosbag2_py.ConverterOptions('', ''))
types = {t.name: t.type for t in r.get_all_topics_and_types()}
want = set(n for n in types if n in patterns)
print('topics:', {n: types[n] for n in want})
shown = False
while r.has_next():
    name, data, t = r.read_next()
    ts = t / 1e9
    if name not in want or ts < t0 or ts > t1:
        continue
    m = deserialize_message(data, get_message(types[name]))
    if name.endswith('node_accuracy'):
        if not shown:
            print('fields:', m.get_fields_and_field_types()); shown = True
        a = next((getattr(m, f) for f in m.get_fields_and_field_types() if hasattr(getattr(m, f), 'node_id')), m)
        hdr = getattr(m, 'header', None)
        st = f"{hdr.stamp.sec + hdr.stamp.nanosec/1e9:.3f}" if hdr else ''
        print(f"{ts:.3f} {name.split(chr(47))[2]} node={a.node_id} node_heading={a.node_heading_deg} x={a.x_offset_m*1000:.1f}mm({a.x_offset_valid}) y={a.y_offset_m*1000:.1f}mm({a.y_offset_valid}) yaw={math.degrees(a.yaw_offset_rad):.3f}deg({a.yaw_offset_valid}) msg='{a.message}'")
    else:
        print(f"{ts:.3f} {name} {str(m)[:1500]}")
