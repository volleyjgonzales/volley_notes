import sys
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message

reader = rosbag2_py.SequentialReader()
reader.open(rosbag2_py.StorageOptions(uri=sys.argv[1], storage_id="mcap"), rosbag2_py.ConverterOptions("", ""))
topics = {t.name: t.type for t in reader.get_all_topics_and_types()}
for topic in sys.argv[2:]:
    print(topic, topics.get(topic))
reader.set_filter(rosbag2_py.StorageFilter(topics=sys.argv[2:]))
seen = set()
while reader.has_next() and len(seen) < len(sys.argv[2:]):
    topic, data, t = reader.read_next()
    if topic in seen or topic not in sys.argv[2:]:
        continue
    seen.add(topic)
    try:
        msg = deserialize_message(data, get_message(topics[topic]))
        print("OK", topic, len(data))
    except Exception as e:
        print("FAIL", topic, len(data), e)
