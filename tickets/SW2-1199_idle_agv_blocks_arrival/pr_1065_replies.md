# Replies to Dan on PR #1065 (drafts; not posted)

## 1. Line 61 (HashCombine), comment 4566539050

Good call, reusing the existing util.

## 2. Line 145 (named booleans), comment 4566566188

Agreed, decomposed for readability (with an `is_` prefix on the names)

## 3. Line 265 (.value), comment 4566571750

Fixed

## 4. Line 155 (dereference vs .value()), comment 4566577967

No strong opinion on my side. I'll avoid the dereference operator. For readability I prefer `->` over `.value().` inside an `if` that checks the optional, when it is only a couple of lines.
