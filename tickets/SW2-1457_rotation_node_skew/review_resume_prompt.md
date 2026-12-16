# Continue the SW2-1457 review, saving progress as you go

The previous turn stopped because the workspace ran out of credits. Credits are refilled, but they may run out again
before you finish. Work so that nothing found is lost if this turn is cut off at any moment.

The original brief still applies (`review_prompt.md` in this folder), including its output format and the rule that
the firmware, Volley and notes repositories are read-only. There is one exception: you may now create and append to
`codex_review_progress.md` in this folder. Write nowhere else.

## Do this first, before any other work

Your three sub-agents (rotation, interruptions, volley) each sent you interim messages before they failed. Write
everything they reported, and anything you established yourself, to `codex_review_progress.md` now. Keep it as plain
findings with `file:line` references, each marked *verified in code* or *inference*. Do not wait to polish it.

If you cannot write the file, do not stop: post the same content as a normal message in this conversation, starting
with the line `CHECKPOINT`, and use that method for every later checkpoint too.

## Then continue the review

- After each area you finish (a claim checked, a mechanism found, a judgement on the fix), append it to
  `codex_review_progress.md` straight away, or post a `CHECKPOINT` message if the file is not writable. Append small
  pieces often rather than one large piece at the end.
- The earlier sub-agents are gone. If you start new ones, tell them to send you their findings as they go, not only
  when they finish, and record what they send as soon as it arrives.
- Put the most valuable work first: corrections to the analysis and mechanisms it missed, then the judgement on the
  proposed fix, then alternatives.

## Finish

Your final message is the complete report in the format the original brief asks for. It should stand on its own and
include everything from the progress file.
