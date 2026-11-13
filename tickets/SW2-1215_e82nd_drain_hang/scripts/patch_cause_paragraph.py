"""One-off: replace the "With #1036 the plan for t11 passes..." sentence in SW2-1215's live description.

Usage: python3 -I scripts/patch_cause_paragraph.py out/SW2-1215_before_edit.json out/ticket_description.adf.json \
           out/SW2-1215_patched.adf.json
Keeps every other block, the embedded images included, exactly as they are in Jira.
"""
import copy
import json
import sys

live_path, converted_path, out_path = sys.argv[1:4]
live = json.load(open(live_path))["fields"]["description"]
converted = json.load(open(converted_path))


def text(n):
    return n.get("text", "") + "".join(text(c) for c in n.get("content", []))


blocks = live["content"]
idx = next(i for i, b in enumerate(blocks) if b["type"] == "paragraph" and "the plan for t11 passes that check" in text(b))
old = blocks[idx]

# 1. Cut the live paragraph after "once the garage has room."
keep, cut_at = [], "once the garage has room."
for node in old["content"]:
    if cut_at in node.get("text", ""):
        head = copy.deepcopy(node)
        head["text"] = node["text"][: node["text"].index(cut_at) + len(cut_at)]
        keep.append(head)
        break
    keep.append(node)
else:
    sys.exit("cut point not found")
trimmed = {**old, "content": keep}

# 2. The new paragraph from the converted draft, ending at "(`03_plan_divergence.png`)."
new = copy.deepcopy(next(b for b in converted["content"] if text(b).startswith("#1036 (commit")))
out_nodes = []
for node in new["content"]:
    t = node.get("text", "")
    if t.startswith("). It takes t11"):
        out_nodes.append({**node, "text": ")."})
        break
    out_nodes.append(node)
else:
    sys.exit("end of new paragraph not found")
new["content"] = out_nodes

patched = {**live, "content": blocks[:idx] + [trimmed, new] + blocks[idx + 1:]}

# Checks: only block idx changed, one block inserted after it, media untouched.
assert patched["content"][:idx] == blocks[:idx]
assert patched["content"][idx + 2:] == blocks[idx + 1:]
count = lambda d, t: json.dumps(d).count(f'"type": "{t}"')
assert count(patched, "media") == count(live, "media") and count(patched, "mediaSingle") == count(live, "mediaSingle")
json.dump(patched, open(out_path, "w"), indent=1)
print(f"block {idx} trimmed, 1 block inserted; {count(patched, 'mediaSingle')} images kept")
print("trimmed:", text(trimmed)[-80:])
print("new:    ", text(new))
